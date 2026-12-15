-- Datos de arranque del tablero de Engrana, sacados de la bóveda y de las bases el 2026-12-15. No pisa lo que ya exista.
insert into engrana_clientes (id, nombre, negocio, feature_id, app_nombre, app_url, erp_url, precio, precio_nota, cobra_desde, camino, uso_org, uso_app, uso_erp, orden) values
('sergio', 'Sergio Caballero', 'Ferrekasa', '825ebb88-a1fb-42ce-a6d4-d5af1cfa9ac3', 'Asistencia', 'https://asistencia-pymes-sergio.vercel.app', 'https://erp-vivo-tablero.vercel.app',
  1500, 'Sabe que lo debe; falta acordar cómo paga', '2026-10-01', '{"app":"2026-10-01"}',
  (select distinct organization_id from asis_attendance_events where organization_id::text like '4b10cd56%'), null,
  '{"fecha":"2026-12-01","ventas":0,"productos":0,"clientes":1,"empleados":28,"usuarios":2}', 1),
('fraustro', 'Rodolfo «Fofis» Fraustro', 'Decoluz', 'e9f40651-234a-4e5c-8d4f-9633af1d01a6', 'Instalaciones', 'https://instalaciones-decoluz.vercel.app', 'https://erp-decoluz-tablero.vercel.app/#/modulos',
  null, 'Se habló de $300 a $400 al mes', null, '{"app":"2026-09-28"}', null,
  '{"fecha":"2026-12-15","unidad":"instalaciones","ultima":"2026-12-11","semanas":[{"s":"2026-09-28","n":2},{"s":"2026-10-05","n":6},{"s":"2026-10-12","n":4},{"s":"2026-10-19","n":7},{"s":"2026-10-26","n":7},{"s":"2026-11-02","n":5},{"s":"2026-11-09","n":3},{"s":"2026-11-16","n":3},{"s":"2026-11-23","n":18},{"s":"2026-11-30","n":15},{"s":"2026-12-07","n":5}]}',
  '{"fecha":"2026-12-01","ventas":0,"productos":718,"clientes":0,"empleados":0,"usuarios":2}', 2)
on conflict (id) do nothing;

insert into engrana_modulos (slug, nombre, orden, falta) values
('pos','Punto de venta',1,8),('inventarios','Inventarios',2,4),('tiendas','Tiendas',3,6),('precios','Precios y promociones',4,4),('compras','Compras',5,6),
('finanzas','Finanzas',6,5),('clientes','Clientes',7,6),('tablero','Tablero',8,3),('maestro','Maestro de productos',9,3),('logistica','Logística',10,6),
('instalaciones','Instalaciones',11,5),('usuarios','Usuarios y permisos',12,5),('contabilidad','Contabilidad',13,7),('mensajes','Mensajes (WhatsApp)',14,4),('facturacion','Facturación',15,7),
('planeacion','Planeación de inventario',16,4),('proveedores','Proveedores',17,4),('corporativa','Página corporativa',18,5),('cotizaciones','Cotizaciones',19,3),('rh','Recursos humanos',20,7)
on conflict (slug) do nothing;

update engrana_modulos m set tarea_id = t.id, subtarea_id = s.x->>'id'
  from tareas t, lateral jsonb_array_elements(t.subtasks) s(x),
       (values ('clientes','Clientes'),('inventarios','Inventarios'),('tiendas','Tiendas'),('precios','Precios'),('compras','Compras'),('finanzas','Finanzas'),
               ('rh','Recursos humanos'),('tablero','Tablero'),('pos','Punto de Ventas')) as par(slug, sub)
 where t.epica_id = '3c828a8a-6d29-48b4-b9a9-2a1ff9ab3d45' and t.titulo = 'Pruebas de módulos'
   and par.slug = m.slug and s.x->>'t' = par.sub and m.subtarea_id is null;

insert into engrana_decisiones (titulo, contexto, sugerencia, orden) values
('Precio del ERP completo y qué incluye', 'No hay precio aprobado. Lo más concreto: $1,500 por empresa al mes + IVA, supuesto de los Excel de noviembre.', 'Mantener $1,500 con Sergio al pasarlo al ERP y fijar la lista cuando los dos lo usen.', 1),
('Quién paga Facturama ($1,650 al año)', 'Dos versiones guardadas: cada cliente con su cuenta, o una sola cuenta tuya y ellos compran sus folios.', 'Cada cliente con su cuenta: ya decidiste que paguen sus timbres y no guardar sus certificados.', 2),
('Desde dónde les facturas tú', 'Falta para cobrarles con factura. Fraustro la quiere.', 'Verlo con un contador antes del primer cobro.', 3),
('Contador que valide lo fiscal y la nómina', 'Cancelaciones, factura global, retenciones, aguinaldo, PTU y finiquito quedaron como borrador.', 'Preguntarle a Sergio quién es el suyo en la próxima junta.', 4),
('Qué se enciende en cada negocio', 'Lo nuevo viene apagado: monedero, avisos por correo, contabilizar cada día, candado de precio bajo costo, respuestas de WhatsApp.', 'Empezar con todo apagado y prender solo lo que pidan.', 5),
('Planeación: calcularla una vez al día', '«Traspasos» tarda de 7 a 15 s con 5,000 productos y la base corta a los 8.', 'Sí, calcularla de noche. Hoy no urge: Ferrekasa no tiene productos cargados.', 6),
('Una base por cliente o una compartida', 'Hoy cada negocio tiene su base y sus 20 apps. Sin decisión final.', 'Seguir con una por cliente mientras sean pocos: nadie puede ver datos de otro.', 7),
('Nombre final', 'Engrana es el nombre de momento.', null, 8)
on conflict (titulo) do nothing;

-- Conectar el tablero con su épica: sale el cuadro «Del tablero · Engrana» (la ficha la llena la página).
insert into tablero_fichas (tablero, epica_id, nombre, url)
values ('engrana', '3c828a8a-6d29-48b4-b9a9-2a1ff9ab3d45', 'Engrana', 'https://advl-home.vercel.app/engrana')
on conflict (tablero) do nothing;
