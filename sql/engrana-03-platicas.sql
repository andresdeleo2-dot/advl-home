-- Lo que se ha hablado con cada cliente. Se escribe en /engrana o en la nota «engrana-tablero» de Obsidian;
-- engrana-sync.mjs (en la Mac) pasa lo de un lado al otro. Mismo candado que engrana-01.sql. Es idempotente.
create table if not exists engrana_platicas (
  id         uuid primary key default gen_random_uuid(),
  con        text not null default 'otro' check (con in ('sergio', 'fraustro', 'otro')),
  fecha      date not null,
  texto      text not null check (length(texto) between 1 and 8000),
  oculta     boolean not null default false,   -- borrada: no se vuelve a pasar a la nota
  en_nota    boolean not null default false,   -- ya está escrita en la nota de Obsidian
  created_at timestamptz not null default now()
);
alter table engrana_platicas drop constraint if exists engrana_platicas_texto_check;
alter table engrana_platicas add constraint engrana_platicas_texto_check check (length(texto) between 1 and 8000);
alter table engrana_platicas enable row level security;
revoke all on engrana_platicas from anon, authenticated;
grant all on engrana_platicas to service_role;

-- La decisión ya quedó anotada, con fecha, en la nota engrana-erp-decisiones.
alter table engrana_decisiones add column if not exists en_boveda boolean not null default false;

insert into engrana_platicas (con, fecha, texto)
select * from (values
  ('sergio', date '2026-11-26', 'Por lo que hablaron, no ha usado el ERP nuevo; sigue con el viejo.'),
  ('sergio', date '2026-12-03', 'Son $1,500 al mes por Asistencia desde octubre. Sabe que lo debe; falta acordar cómo paga.'),
  ('fraustro', date '2026-11-26', 'Idea para la junta: enseñarle sus inventarios ya subidos junto con los demás módulos.'),
  ('fraustro', date '2026-12-03', 'Se habló de $300 a $400 al mes por Instalaciones; falta acordarlo. También falta que diga qué sistema de facturas usan.')
) v(con, fecha, texto) where not exists (select 1 from engrana_platicas);
notify pgrst, 'reload schema';
