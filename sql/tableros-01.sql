-- Tableros conectados con su épica (piloto: tablero del caso Eugenia en claude.ai, 2026-12-08).
-- El tablero deja su ficha (resumen, alertas, lo que toca ahora, cifras) y sus pasos con tablero_sync().
-- Cada paso se vuelve una tarea de la épica con origen '<tablero>:<id del paso>', así nunca se duplica.
-- Reglas: el tablero manda en la fecha límite y en «hecho»; la épica manda en el plan, el estado del día
-- a día, la feature y el título. Lo que cierras en ADVL Home regresa al tablero (lista «hechas»).

alter table tareas add column if not exists origen text;
create unique index if not exists tareas_origen_key on tareas (origen) where origen is not null;

create table if not exists tablero_fichas (
  tablero     text primary key,
  epica_id    uuid not null references epicas(id) on delete cascade,
  feature_id  text,                 -- feature donde caen los pasos nuevos (tareas.feature_id es text)
  nombre      text,
  url         text,
  ficha       jsonb not null default '{}'::jsonb,
  pasos       jsonb not null default '[]'::jsonb,
  actualizado timestamptz,
  created_at  timestamptz not null default now()
);
-- Sin políticas: solo la llave de servicio (API de ADVL Home y scripts de la Mac).
alter table tablero_fichas enable row level security;

create or replace function tablero_sync(p_tablero text, p_ficha jsonb, p_pasos jsonb)
returns jsonb
language plpgsql
as $fn$
declare
  cfg      tablero_fichas%rowtype;
  p        jsonb;
  t        tareas%rowtype;
  v_pasos  jsonb := coalesce(p_pasos, '[]'::jsonb);
  v_origen text;
  v_estado text;
  v_quien  text;
  v_vence  date;
  v_hecho  date;
  v_suyo   boolean;
  v_dep    text;
  creadas  jsonb := '[]'::jsonb;
  cerradas jsonb := '[]'::jsonb;
  hechas   jsonb := '[]'::jsonb;
  fechas   int := 0;
  v_hoy    date := (now() at time zone 'America/Mexico_City')::date;
begin
  select * into cfg from tablero_fichas where tablero = p_tablero;
  if not found then
    raise exception 'El tablero % no está conectado a ninguna épica', p_tablero;
  end if;
  if jsonb_typeof(v_pasos) <> 'array' then
    raise exception 'pasos debe ser una lista';
  end if;

  update tablero_fichas
     set ficha = coalesce(p_ficha, '{}'::jsonb), pasos = v_pasos, actualizado = now()
   where tablero = p_tablero;

  -- 1) Crear lo nuevo, cerrar lo hecho, poner fechas límite y juntar lo que cerraste aquí
  for p in select value from jsonb_array_elements(v_pasos) loop
    continue when coalesce(p->>'id', '') = '' or coalesce(btrim(p->>'titulo'), '') = '';
    v_origen := p_tablero || ':' || (p->>'id');
    v_estado := lower(coalesce(p->>'estado', 'pendiente'));
    v_quien  := nullif(btrim(p->>'quien'), '');
    v_vence  := case when (p->>'fechaLimite') ~ '^\d{4}-\d{2}-\d{2}$' then (p->>'fechaLimite')::date end;
    v_hecho  := case when (p->>'fechaHecho') ~ '^\d{4}-\d{2}-\d{2}$' then (p->>'fechaHecho')::date end;
    v_suyo   := v_quien is null or v_quien ~* 'andr[eé]s';

    select * into t from tareas where origen = v_origen;
    if not found then
      continue when v_estado = 'hecho';            -- un paso que ya está hecho no se crea
      insert into tareas (epica_id, feature_id, titulo, estado, prioridad, nota, vence, responsable,
                          waiting_for, waiting_since, origen, creada, subtasks, links, comentarios, orden)
      values (cfg.epica_id, cfg.feature_id, btrim(p->>'titulo'),
              case when v_estado = 'en curso' and not v_suyo then 'Esperando'
                   when v_estado = 'en curso' then 'En curso'
                   else 'Por hacer' end,
              'media',
              case when coalesce(p->>'nota', '') <> '' then '<p>' || replace(replace(replace(p->>'nota', '&', '&amp;'), '<', '&lt;'), '>', '&gt;') || '</p>' end,
              v_vence,
              case when v_suyo then null else v_quien end,
              case when v_estado = 'en curso' and not v_suyo then 'respuesta' end,
              case when v_estado = 'en curso' and not v_suyo then now() end,
              v_origen, v_hoy, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
              (select coalesce(max(orden), 0) + 1 from tareas where epica_id = cfg.epica_id));
      creadas := creadas || to_jsonb(p->>'id');
    elsif t.estado = 'Terminada' then
      if v_estado <> 'hecho' then                   -- la cerraste en ADVL Home: que el tablero la marque hecha
        hechas := hechas || jsonb_build_object('id', p->>'id', 'fecha', to_char(coalesce(t.done_at, v_hoy), 'YYYY-MM-DD'));
      end if;
    elsif t.estado = 'Archivada' then
      null;                                         -- archivada a mano: no se toca
    elsif v_estado = 'hecho' then
      update tareas set estado = 'Terminada', done_at = coalesce(v_hecho, v_hoy), updated_at = now() where id = t.id;
      cerradas := cerradas || to_jsonb(p->>'id');
    elsif v_vence is not null and t.vence is distinct from v_vence then
      update tareas set vence = v_vence, updated_at = now() where id = t.id;
      fechas := fechas + 1;
    end if;
  end loop;

  -- 2) «Depende de» en lo recién creado: el primer paso del que depende que siga abierto
  for p in select value from jsonb_array_elements(v_pasos) loop
    continue when not (creadas ? (p->>'id'));
    v_dep := null;
    select x.id::text into v_dep
      from jsonb_array_elements_text(case when jsonb_typeof(p->'depende') = 'array' then p->'depende' else '[]'::jsonb end) as d(hito)
      join tareas x on x.origen = p_tablero || ':' || d.hito
     where x.estado not in ('Terminada', 'Archivada')
     limit 1;
    if v_dep is not null then
      update tareas set blocked_by_task_id = v_dep where origen = p_tablero || ':' || (p->>'id');
    end if;
  end loop;

  return jsonb_build_object('ok', true, 'creadas', creadas, 'cerradas', cerradas, 'fechas', fechas, 'hechas', hechas);
end
$fn$;

-- Primer tablero: el caso Eugenia. Los pasos nuevos caen en «Ruta legal: salida o demanda».
insert into tablero_fichas (tablero, epica_id, feature_id, nombre, url)
select 'eugenia', e.id, f.id::text, 'Caso Eugenia', 'https://claude.ai/artifact/5WHZWhFrc66XNKBSZd2CEh'
  from epicas e
  join features f on f.epica_id = e.id and f.t = 'Ruta legal: salida o demanda'
 where e.name = 'Eugenia: depa libre'
on conflict (tablero) do nothing;
