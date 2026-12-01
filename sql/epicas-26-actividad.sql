-- Historial de cada tarea («Actividad» en la ficha): cuándo se creó y qué se cambió después.
-- Lo escribe la BASE con un trigger, así queda registrado venga de donde venga el cambio (ficha y
-- editor de Épicas, Tiempo, Roadmap, Mi día, el cierre de las 3:00, la paleta ⌘K…).
--   · Alta → un renglón 'creada' con dónde nació (épica/feature/iniciativa) y su estado.
--   · Cambio → un renglón 'cambio' por campo, con el valor de antes y el de después.
--   · Los campos que se teclean (nota, título, subtareas…) se juntan: si el mismo campo vuelve a
--     cambiar en menos de 10 min, se actualiza ese renglón (antes = el original) en vez de crear otro;
--     si regresó al valor original, el renglón se borra (no hubo cambio).
-- Comentarios y bitácora de avance NO se registran aquí: ya traen su fecha en la tarea y la ficha los
-- mezcla en la misma línea de tiempo. Se puede correr las veces que sea.

create table if not exists public.tareas_actividad (
  id       bigserial primary key,
  tarea_id uuid not null references public.tareas(id) on delete cascade,
  at       timestamptz not null default now(),
  tipo     text not null check (tipo in ('creada', 'cambio')),
  campo    text,
  antes    jsonb,
  despues  jsonb,
  veces    integer not null default 1
);
create index if not exists tareas_actividad_tarea_idx on public.tareas_actividad (tarea_id, at desc);
-- Sin políticas: sólo la service key (las rutas /api) la lee.
alter table public.tareas_actividad enable row level security;

-- null, "", [] y {} cuentan como «vacío» (la app alterna entre ellos sin que nada cambie de verdad).
create or replace function public.tareas_act_norm(v jsonb) returns jsonb
language sql immutable as $$
  select case when v is null or v = 'null'::jsonb or v = '""'::jsonb or v = '[]'::jsonb or v = '{}'::jsonb then null else v end
$$;

create or replace function public.tareas_actividad_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  campos  text[] := array['titulo','estado','prioridad','dificultad','nota','resumen','avance','plan','vence','done_at',
                          'epica_id','feature_id','iniciativa_id','responsable','persona_nombre','waiting_for',
                          'blocked_by_task_id','est_min','subtasks','links','repeat_every','repeat_unit','repeat_until','remind_at'];
  juntar  text[] := array['titulo','nota','resumen','avance','responsable','est_min','subtasks','links'];
  c text; a jsonb; d jsonb; o jsonb; n jsonb; prev_id bigint; prev_antes jsonb;
begin
  if tg_op = 'INSERT' then
    insert into tareas_actividad (tarea_id, tipo, despues)
    values (new.id, 'creada', jsonb_strip_nulls(jsonb_build_object(
      'titulo', new.titulo, 'estado', new.estado, 'epica_id', new.epica_id, 'feature_id', new.feature_id,
      'iniciativa_id', new.iniciativa_id, 'plan', new.plan, 'vence', new.vence, 'prioridad', new.prioridad)));
    return null;
  end if;

  o := to_jsonb(old); n := to_jsonb(new);
  if (o - 'updated_at') = (n - 'updated_at') then return null; end if;

  foreach c in array campos loop
    a := tareas_act_norm(o -> c); d := tareas_act_norm(n -> c);
    continue when a is not distinct from d;
    -- Textos largos: basta con lo suficiente para ver qué cambió.
    if jsonb_typeof(a) = 'string' and length(a #>> '{}') > 3000 then a := to_jsonb(left(a #>> '{}', 3000) || '…'); end if;
    if jsonb_typeof(d) = 'string' and length(d #>> '{}') > 3000 then d := to_jsonb(left(d #>> '{}', 3000) || '…'); end if;

    prev_id := null; prev_antes := null;
    if c = any(juntar) then
      select id, antes into prev_id, prev_antes from tareas_actividad
       where tarea_id = new.id and tipo = 'cambio' and campo = c and at > now() - interval '10 minutes'
       order by at desc limit 1;
    end if;
    if prev_id is not null then
      if prev_antes is not distinct from d then
        delete from tareas_actividad where id = prev_id;
      else
        update tareas_actividad set despues = d, at = now(), veces = veces + 1 where id = prev_id;
      end if;
    else
      insert into tareas_actividad (tarea_id, tipo, campo, antes, despues) values (new.id, 'cambio', c, a, d);
    end if;
  end loop;
  return null;
end $$;

drop trigger if exists tareas_actividad_trg on public.tareas;
create trigger tareas_actividad_trg after insert or update on public.tareas
  for each row execute function public.tareas_actividad_log();
