-- Tablero de Engrana (/engrana): los dos clientes, sus pagos, los 20 módulos, costos y decisiones.
-- Las tareas NO se copian: la página lee las de la épica en vivo. Es idempotente.
-- Mismo candado que tablero_fichas y peso_*: RLS activado SIN políticas; solo la API con la service key.

create table if not exists engrana_clientes (
  id          text primary key,
  nombre      text not null,
  negocio     text,
  feature_id  text,                              -- feature de la épica con sus tareas (tareas.feature_id es text)
  app_nombre  text, app_url text, erp_url text,
  precio      numeric,                           -- acordado, al mes; null = sin acordar
  precio_nota text,
  dia_pago    smallint check (dia_pago between 1 and 31),
  forma_pago  text,
  cobra_desde date,                              -- primer mes que se cuenta; null = todavía no se cuenta
  camino      jsonb not null default '{}'::jsonb, -- {paso: 'AAAA-MM-DD'}
  uso_org     uuid,                              -- organización en Asistencia (se mide en vivo)
  uso_app     jsonb,                             -- {fecha, unidad, ultima, semanas:[{s,n}]} cuando la app vive en otra base
  uso_erp     jsonb,                             -- {fecha, ventas, productos, clientes, empleados, usuarios}
  notas       text,
  orden       int not null default 0,
  updated_at  timestamptz not null default now()
);

create table if not exists engrana_pagos (
  id         uuid primary key default gen_random_uuid(),
  cliente_id text not null references engrana_clientes(id) on delete cascade,
  mes        date not null check (extract(day from mes) = 1),
  monto      numeric not null check (monto > 0),
  pagado_el  date not null,
  forma      text,
  created_at timestamptz not null default now(),
  unique (cliente_id, mes)
);

create table if not exists engrana_costos (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null,
  monto      numeric not null check (monto >= 0),
  moneda     text not null default 'MXN' check (moneda in ('MXN', 'USD')),
  cada       text not null default 'mes' check (cada in ('mes', 'anio')),
  created_at timestamptz not null default now()
);

create table if not exists engrana_modulos (
  slug        text primary key,
  nombre      text not null,
  orden       int not null,
  falta       int,                               -- pendientes conocidos, de la nota engrana-erp-modulos
  estado      text not null default 'sin_revisar' check (estado in ('sin_revisar', 'detalles', 'listo')),
  nota        text,
  revisado_el date,
  sergio      text check (sergio in ('primero', 'despues', 'no')),
  fraustro    text check (fraustro in ('primero', 'despues', 'no')),
  tarea_id    uuid,                              -- subtarea de «Pruebas de módulos» que se palomea junto con el módulo
  subtarea_id text
);

create table if not exists engrana_decisiones (
  id          uuid primary key default gen_random_uuid(),
  titulo      text not null unique,
  contexto    text,
  sugerencia  text,
  decision    text,
  decidida_el date,
  orden       int not null default 100,
  created_at  timestamptz not null default now()
);

alter table engrana_clientes   enable row level security;
alter table engrana_pagos      enable row level security;
alter table engrana_costos     enable row level security;
alter table engrana_modulos    enable row level security;
alter table engrana_decisiones enable row level security;
revoke all on engrana_clientes, engrana_pagos, engrana_costos, engrana_modulos, engrana_decisiones from anon, authenticated;

-- Palomear una subtarea de una tarea sin pisar el resto de la lista (la épica la guarda como un solo jsonb).
create or replace function engrana_subtarea(p_tarea uuid, p_sub text, p_hecha boolean) returns boolean
language plpgsql set search_path = public as $fn$
declare n int;
begin
  update tareas t set updated_at = now(), subtasks = (
    select jsonb_agg(case when x->>'id' = p_sub
      then (x - 'doneAt') || jsonb_build_object('done', p_hecha) || case when p_hecha then jsonb_build_object('doneAt', now()) else '{}'::jsonb end
      else x end order by ord)
    from jsonb_array_elements(t.subtasks) with ordinality as s(x, ord))
  where t.id = p_tarea and exists (
    select 1 from jsonb_array_elements(t.subtasks) x
     where x->>'id' = p_sub and coalesce((x->>'done')::boolean, false) is distinct from p_hecha);
  get diagnostics n = row_count;
  return n > 0;
end $fn$;

create or replace function engrana_modulo_estado(p_slug text, p_estado text) returns void
language plpgsql set search_path = public as $fn$
declare m engrana_modulos%rowtype;
begin
  update engrana_modulos set estado = p_estado,
         revisado_el = case when p_estado = 'sin_revisar' then null else (now() at time zone 'America/Mexico_City')::date end
   where slug = p_slug returning * into m;
  if not found then raise exception 'No existe el módulo %', p_slug; end if;
  if m.tarea_id is not null and m.subtarea_id is not null then
    perform engrana_subtarea(m.tarea_id, m.subtarea_id, p_estado = 'listo');
  end if;
end $fn$;

-- Uso de Asistencia por semana (solo conteos): checadas y nóminas pagadas, últimas 12 semanas.
create or replace function engrana_uso_asistencia(p_org uuid) returns jsonb
language sql stable set search_path = public as $fn$
  with sem as (
    select generate_series(date_trunc('week', now() at time zone 'America/Mexico_City') - interval '11 weeks',
                           date_trunc('week', now() at time zone 'America/Mexico_City'), interval '1 week')::date s
  ), ev as (
    select date_trunc('week', occurred_at at time zone 'America/Mexico_City')::date s, count(*) n
      from asis_attendance_events where organization_id = p_org and occurred_at > now() - interval '13 weeks' group by 1
  )
  select jsonb_build_object(
    'unidad', 'checadas',
    'ultima', (select max(occurred_at at time zone 'America/Mexico_City')::date from asis_attendance_events where organization_id = p_org),
    'nomina', (select max(paid_at at time zone 'America/Mexico_City')::date from asis_payroll_runs where organization_id = p_org),
    'semanas', (select jsonb_agg(jsonb_build_object('s', sem.s, 'n', coalesce(ev.n, 0)) order by sem.s) from sem left join ev using (s)))
$fn$;

revoke all on function engrana_subtarea(uuid, text, boolean), engrana_modulo_estado(text, text), engrana_uso_asistencia(uuid) from public, anon, authenticated;
grant execute on function engrana_subtarea(uuid, text, boolean), engrana_modulo_estado(text, text), engrana_uso_asistencia(uuid) to service_role;
grant all on engrana_clientes, engrana_pagos, engrana_costos, engrana_modulos, engrana_decisiones to service_role;

notify pgrst, 'reload schema';
