-- Épicas cuyo tablero ya guarda en la base personal: aquí solo va la liga con su épica.
-- El resumen del cuadro «Del tablero» lo arma la API al momento (src/lib/fichasVivas.ts), así que `ficha` se queda vacía.
-- No cambia nada de lo que ya exista. La tabla ya tiene RLS sin políticas (sql/tableros-01.sql).
insert into tablero_fichas (tablero, epica_id, nombre, url)
select v.tablero, e.id, v.nombre, v.url
from (values
  ('inmuebles',  '58a212fb-4ddd-4062-aa32-90cd86d58e71'::uuid, 'Inmuebles',           'https://inmuebles-dashboard.vercel.app'),
  ('portafolio', '42f736c0-7086-4700-83fb-5df4013a43d7'::uuid, 'Portafolio',          'https://portafolio-dashboard-six.vercel.app'),
  ('flujo',      'c15dc715-109b-48a1-b996-64b8cffa0d53'::uuid, 'Flujo y presupuesto', 'https://dashboard-finanzas-liart.vercel.app'),
  ('salud',      'd704ccd0-801b-4c29-87bc-5db5947d536c'::uuid, 'Peso',                'https://advl-home.vercel.app/peso'),
  ('casa',       '43aba7d0-2f0f-424a-a9b0-094cc7689850'::uuid, 'Mi vida',             'https://mi-vida-neon.vercel.app/vida'),
  ('navidad',    '62d6aba1-cc1e-48c7-8b6c-9a318dd47a13'::uuid, 'Navidad',             'https://navidad-de-velasco.vercel.app')
) as v(tablero, epica_id, nombre, url)
join epicas e on e.id = v.epica_id
on conflict (tablero) do nothing;
