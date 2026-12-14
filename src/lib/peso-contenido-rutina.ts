// Rutina de fábrica: «Plan de diciembre 2026» (reemplaza la de octubre, que pedía 6 días; la vieja queda en git).
// Es el punto de partida: lo que edites en la página se guarda aparte y gana sobre esto; «Volver al original» regresa aquí.
// Hecha con tus datos al 2026-12-14: 92.9 kg, 32.2 % de grasa, 63.0 kg de masa magra (bajó 0.8 kg desde julio),
// 4 días de entreno en tu perfil, nivel avanzado, gimnasio y el hombro «ya mejor».

import type { DocRutina, DiaRutina, EjercicioLib } from './peso-contenido'

// Solo ejercicios con ilustración (public/peso/ejercicios/<id>.jpg).
const ejercicios: EjercicioLib[] = [
  { id: 'press-piso', nombre: 'Press en piso con mancuernas, agarre neutro', clave: 'Codos a ~45° del cuerpo; el piso frena el rango y protege el hombro' },
  { id: 'press-inclinado', nombre: 'Press inclinado bajo (~30°) con mancuernas, agarre neutro', clave: 'Banco bajo; baja controlado y sin rebotar' },
  { id: 'cruce-poleas', nombre: 'Cruce de poleas a la altura del pecho', clave: 'Rango corto, sin estirar de más el hombro' },
  { id: 'elevacion-lateral', nombre: 'Elevación lateral con polea baja', clave: 'Hasta la altura del hombro, no más arriba' },
  { id: 'triceps-cuerda', nombre: 'Extensión de tríceps con cuerda en polea alta', clave: 'Codos fijos a los lados' },
  { id: 'face-pull', nombre: 'Face pull', clave: 'Jala hacia la frente abriendo las manos; es el seguro del hombro' },
  { id: 'rotacion-externa', nombre: 'Rotación externa en polea', clave: 'Ligero, codo pegado al cuerpo' },
  { id: 'dead-bug', nombre: 'Dead bug', clave: 'Mantén la espalda baja pegada al suelo' },
  { id: 'pallof-press', nombre: 'Pallof press en polea', clave: 'Mantén el core firme y evita la rotación' },
  { id: 'plancha-lateral', nombre: 'Plancha lateral', clave: 'Cadera arriba, en línea con hombros y tobillos' },
  { id: 'paseo-granjero', nombre: 'Paseo de granjero con kettlebell', clave: 'Hombros abajo y atrás; no te inclines' },
  { id: 'remo-mancuernas', nombre: 'Remo con mancuernas pecho apoyado en banco inclinado', clave: 'Pecho pegado al banco en todo momento' },
  { id: 'jalon-polea-alta', nombre: 'Jalón en polea alta, agarre neutro o supino', clave: 'Al pecho, nunca detrás de la nuca' },
  { id: 'remo-polea-baja', nombre: 'Remo sentado en polea baja', clave: 'Espalda recta; jala con los codos' },
  { id: 'curl-mancuernas', nombre: 'Curl con mancuernas', clave: 'Codos fijos a los lados, sin balancearte' },
  { id: 'sentadilla-barra', nombre: 'Sentadilla con barra, agarre ancho', clave: 'Si sostener la barra molesta el hombro: sentadilla goblet' },
  { id: 'peso-muerto-rumano', nombre: 'Peso muerto rumano con barra', clave: 'Espalda recta; empuja la cadera hacia atrás' },
  { id: 'sentadilla-bulgara', nombre: 'Sentadilla búlgara con mancuernas', clave: 'Baja la rodilla de atrás controlado' },
  { id: 'hip-thrust', nombre: 'Hip thrust con barra', clave: 'Empuja con los glúteos hasta la extensión completa' },
  { id: 'pull-through', nombre: 'Pull-through en polea baja', clave: 'Cadera hacia adelante y aprieta los glúteos arriba' },
  { id: 'pantorrilla-pie', nombre: 'Pantorrilla de pie con mancuernas', clave: 'Pausa de 1 s arriba' },
  { id: 'sentadilla-goblet', nombre: 'Sentadilla goblet', clave: 'Peso pegado al pecho y espalda erguida' },
  { id: 'swing-kettlebell', nombre: 'Swing con kettlebell', clave: 'La fuerza sale de la cadera, no de los brazos' },
]

const dias: DiaRutina[] = [
  {
    id: 'lun', nombre: 'Lunes', foco: 'Torso A · fuerza', tipo: 'pesas', resumen: '6 ejercicios de torso · ~55 min + 10 min de bici',
    filas: [
      { ej: 'press-piso', nombre: 'Press en piso con mancuernas, agarre neutro', series: '4 × 6–8', nota: 'El ejercicio principal: aquí se sube peso' },
      { ej: 'remo-mancuernas', nombre: 'Remo con mancuernas pecho apoyado', series: '4 × 8–10' },
      { ej: 'jalon-polea-alta', nombre: 'Jalón en polea alta, agarre neutro', series: '3 × 10–12' },
      { ej: 'elevacion-lateral', nombre: 'Elevación lateral con polea baja', series: '3 × 12–15' },
      { ej: 'face-pull', nombre: 'Face pull', series: '2 × 15', nota: 'Obligatorio' },
      { ej: 'triceps-cuerda', nombre: 'Extensión de tríceps con cuerda', series: '2 × 12' },
      { nombre: 'Bici zona 2', series: '10 min', nota: 'Puedes hablar, no cantar', cardio: true },
    ],
    nota: 'Bloque 2 (desde el 11 ene): press en piso a 5 series.',
  },
  {
    id: 'mar', nombre: 'Martes', foco: 'Pierna A · sentadilla', tipo: 'pesas', resumen: '5 ejercicios de pierna y core · ~55 min',
    filas: [
      { ej: 'sentadilla-barra', nombre: 'Sentadilla con barra', series: '4 × 5–7', nota: 'Si la barra molesta el hombro: goblet 4 × 10–12' },
      { ej: 'peso-muerto-rumano', nombre: 'Peso muerto rumano con barra', series: '3 × 8–10' },
      { ej: 'sentadilla-bulgara', nombre: 'Sentadilla búlgara con mancuernas', series: '3 × 10 por pierna' },
      { ej: 'pantorrilla-pie', nombre: 'Pantorrilla de pie con mancuernas', series: '3 × 12–15' },
      { ej: 'dead-bug', nombre: 'Dead bug', series: '3 × 10 por lado' },
    ],
    nota: 'Bloque 2 (desde el 11 ene): sentadilla a 5 series.',
  },
  {
    id: 'mie', nombre: 'Miércoles', foco: 'Cardio suave + core', tipo: 'cardio', resumen: 'Caminar o bici zona 2 · 40 min + 2 ejercicios de core',
    filas: [
      { nombre: 'Caminar rápido o bici zona 2', series: '40 min', nota: 'Puede ser en la calle: cuenta igual', cardio: true },
      { ej: 'plancha-lateral', nombre: 'Plancha lateral', series: '3 × 30 s por lado' },
      { ej: 'pallof-press', nombre: 'Pallof press en polea', series: '3 × 10 por lado' },
    ],
    nota: 'Es el día que se puede saltar si la semana viene pesada. Los de pesas, no.',
  },
  {
    id: 'jue', nombre: 'Jueves', foco: 'Torso B · volumen', tipo: 'pesas', resumen: '7 ejercicios de torso · ~55 min + 10 min de bici',
    filas: [
      { ej: 'press-inclinado', nombre: 'Press inclinado bajo (~30°) con mancuernas', series: '4 × 8–10', nota: 'Si molesta el hombro: otra vez press en piso' },
      { ej: 'remo-polea-baja', nombre: 'Remo sentado en polea baja', series: '4 × 10–12' },
      { ej: 'cruce-poleas', nombre: 'Cruce de poleas a la altura del pecho', series: '3 × 12–15' },
      { ej: 'curl-mancuernas', nombre: 'Curl con mancuernas', series: '3 × 10–12' },
      { ej: 'elevacion-lateral', nombre: 'Elevación lateral con polea baja', series: '2 × 15' },
      { ej: 'face-pull', nombre: 'Face pull', series: '2 × 15', nota: 'Obligatorio' },
      { ej: 'rotacion-externa', nombre: 'Rotación externa en polea', series: '2 × 15', nota: 'Ligero' },
      { nombre: 'Bici zona 2', series: '10 min', cardio: true },
    ],
    nota: 'Bloque 2 (desde el 11 ene): press inclinado a 5 series.',
  },
  {
    id: 'vie', nombre: 'Viernes', foco: 'Pierna B · cadera', tipo: 'pesas', resumen: '6 ejercicios de pierna y core · ~55 min · y te pesas en la mañana',
    filas: [
      { ej: 'hip-thrust', nombre: 'Hip thrust con barra', series: '4 × 8–10' },
      { ej: 'sentadilla-goblet', nombre: 'Sentadilla goblet', series: '3 × 12' },
      { ej: 'pull-through', nombre: 'Pull-through en polea baja', series: '3 × 12' },
      { ej: 'pantorrilla-pie', nombre: 'Pantorrilla de pie con mancuernas', series: '3 × 15' },
      { ej: 'paseo-granjero', nombre: 'Paseo de granjero con kettlebell', series: '3 × 30 m por mano' },
      { ej: 'pallof-press', nombre: 'Pallof press en polea', series: '2 × 10 por lado' },
    ],
    nota: 'Antes de desayunar: báscula y anótalo aquí (+ Nueva medición).',
  },
  {
    id: 'sab', nombre: 'Sábado', foco: 'Actividad larga', tipo: 'cardio', resumen: 'Caminar, bici o deporte · 60 min (opcional: swing y goblet)',
    filas: [
      { nombre: 'Caminar, bici o deporte', series: '60 min', nota: 'Algo que disfrutes; sin reloj de por medio', cardio: true },
      { ej: 'swing-kettlebell', nombre: 'Opcional · swing con kettlebell', series: '3 × 15' },
      { ej: 'sentadilla-goblet', nombre: 'Opcional · sentadilla goblet', series: '3 × 12' },
    ],
  },
  {
    id: 'dom', nombre: 'Domingo', foco: 'Descanso', tipo: 'descanso', resumen: 'Descanso + preparar la comida de la semana',
    filas: [
      { nombre: 'Caminar suave', series: '30 min', nota: 'Si te late', cardio: true },
      { nombre: 'Preparar la semana', series: 'proteína y arroz cocidos', nota: 'Una hora el domingo = 4 comidas resueltas', cardio: true },
    ],
  },
]

export const RUTINA_DEFAULT: DocRutina = {
  id: 'rutina',
  etiqueta: 'Rutina · diciembre 2026',
  titulo: 'Torso y pierna · 4 días',
  sub: 'Lunes torso, martes pierna, jueves torso, viernes pierna. Miércoles y sábado, cardio suave; domingo, descanso. Cada sesión de pesas dura ~55 min.',
  cifras: [
    { v: '4', l: 'días de pesas (lun, mar, jue, vie)' },
    { v: '~55', u: 'min', l: 'por sesión' },
    { v: '1–2', l: 'repeticiones en reserva en cada serie' },
    { v: '8,000', l: 'pasos al día' },
  ],
  dias,
  ejercicios,
  secciones: [
    {
      id: 'semana', kicker: 'Lo que entrenas', titulo: 'Tu semana', tipo: 'dias',
      intro: 'Toca un día para ver sus ejercicios. Las series y los minutos se suman solos.', bloques: [],
    },
    {
      id: 'claves', kicker: 'Lo esencial', titulo: 'Cuatro reglas', tipo: 'bloques',
      bloques: [
        {
          k: 'tarjetas', cols: 2, items: [
            { n: '1', titulo: 'Pesado, pero con 1–2 en reserva', texto: 'Cada serie termina cuando te quedan 1 o 2 repeticiones limpias. Así cuidas la masa magra mientras bajas grasa: el peso de la barra no baja aunque comas menos.', tono: 'oro' },
            { n: '2', titulo: 'Sube el peso cuando llegues al tope', texto: 'Si haces TODAS las series en el número alto del rango (p. ej. 4 × 8 en «4 × 6–8»), la siguiente semana sube 1–2 kg por mancuerna o 2.5 kg en la barra.', tono: 'verde' },
            { n: '3', titulo: 'Los 4 días de pesas no se cambian por cardio', texto: 'El cardio quema algo; las pesas son lo que decide si lo que bajas es grasa o músculo. Si falta tiempo, se recorta el cardio.', tono: 'azul' },
            { n: '4', titulo: 'Semana difícil = el mínimo, no cero', texto: 'Viajes, fiestas o mucho trabajo: haz solo lunes (Torso A) y viernes (Pierna B), 40 min cada uno, y camina. La semana cuenta.', tono: 'rojo' },
          ],
        },
      ],
    },
    {
      id: 'hombro', kicker: 'Seguridad', titulo: 'Regla del hombro', tipo: 'bloques',
      bloques: [
        { k: 'texto', t: 'Califica el dolor del hombro de 0 a 10 mientras entrenas.' },
        {
          k: 'tarjetas', cols: 2, items: [
            { tono: 'verde', etiqueta: '0 a 3', titulo: 'Sigue', lista: ['Molestia leve mientras entrenas', 'Al día siguiente no está peor'] },
            { tono: 'rojo', etiqueta: 'Más de 3', titulo: 'Cambia el ejercicio', lista: ['Usa la alternativa de la nota', 'Dolor de noche o pérdida de fuerza: ve con un fisioterapeuta'] },
          ],
        },
        { k: 'lista', titulo: 'Por ahora fuera', chips: true, items: ['Press militar con barra', 'Fondos', 'Press detrás de nuca', 'Remo al mentón', 'Dominadas con peso'] },
      ],
    },
    {
      id: 'diario', kicker: 'Todos los días', titulo: 'Pasos y movimiento', tipo: 'bloques',
      bloques: [
        { k: 'cifras', items: [{ v: '8,000', l: 'pasos al día' }, { v: '3 × 10', u: 'min', l: 'caminatas en los descansos del trabajo (~3,000 pasos)' }, { v: '10,000', l: 'desde el 11 de enero' }] },
        { k: 'texto', t: 'Pasas 10–12 h sentado: las 3 caminatas de 10 min en los descansos son casi la mitad de la meta. Lo demás sale de los traslados y del cardio de miércoles y sábado.' },
      ],
    },
    {
      id: 'fases', kicker: 'Cómo avanza', titulo: 'Bloques de 4 semanas', tipo: 'bloques',
      intro: 'Cada 4 semanas se revisa: si subiste peso en la barra y bajaste en la báscula, se pasa al siguiente bloque.',
      bloques: [
        {
          k: 'tarjetas', cols: 3, items: [
            { n: '1', etiqueta: '14 dic – 10 ene', titulo: 'Regreso (con fiestas)', tono: 'azul', lista: ['La rutina tal cual', 'Repeticiones en reserva: 2–3', 'Meta: no faltar a ningún día de pesas'] },
            { n: '2', etiqueta: '11 ene – 7 feb', titulo: 'Empuje', tono: 'oro', lista: ['+1 serie al primer ejercicio de cada día de pesas', 'Repeticiones en reserva: 1–2', '10,000 pasos'] },
            { n: '3', etiqueta: '8 feb – 7 mar', titulo: 'Descarga y cierre', tono: 'verde', lista: ['Semana del 8 feb: mitad de series, mismo peso', 'Luego igual que el bloque 2', 'Mídete el 5 mar: meta 1'] },
          ],
        },
        { k: 'aviso', tono: 'atencion', titulo: 'Regla de retroceso', t: 'Si la fuerza cae 2 semanas seguidas o duermes menos de 6 h varios días, regresa una semana al bloque anterior.' },
      ],
    },
    { id: 'ejercicios', kicker: 'Ilustraciones', titulo: 'Cómo se hace cada ejercicio', tipo: 'galeria', intro: 'Toca una ilustración para verla grande, con su clave técnica y los días en que aparece.', bloques: [] },
  ],
}
