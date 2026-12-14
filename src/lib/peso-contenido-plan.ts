// Plan maestro de fábrica: «Plan de diciembre 2026» (reemplaza el de octubre, que buscaba 82 kg al 12 feb a 0.75 kg/sem;
// el viejo queda en git). Punto de partida: lo que edites en la página se guarda aparte y gana sobre esto; «Volver al
// original» regresa aquí. Los viernes de `semanas` alimentan la tabla de metas (con tu peso real de la báscula) y la gráfica.
// Datos al 2026-12-14: última medición 23 oct (92.9 kg, 32.2 % grasa, visceral 11); sin mediciones desde entonces.

import type { DocPlan, SemanaPlan } from './peso-contenido'

// 0.5 kg por semana (tu mejor racha real fue 0.47: mar–jun 2025). Las 2 semanas de fiestas son de mantener, y la primera
// semana después baja ~0.9 kg porque al principio se va agua.
const semanas: SemanaPlan[] = [
  { n: 1, fecha: '2026-12-18', meta: 92.9, nota: 'mídete: punto de partida' },
  { n: 2, fecha: '2026-12-25', meta: 92.9, nota: 'fiestas, mantener' },
  { n: 3, fecha: '2027-01-01', meta: 92.9, nota: 'fiestas, mantener' },
  { n: 4, fecha: '2027-01-08', meta: 92.0 },
  { n: 5, fecha: '2027-01-15', meta: 91.5, nota: 'empieza bloque 2' },
  { n: 6, fecha: '2027-01-22', meta: 91.0 },
  { n: 7, fecha: '2027-01-29', meta: 90.5 },
  { n: 8, fecha: '2027-02-05', meta: 90.0 },
  { n: 9, fecha: '2027-02-12', meta: 89.5, nota: 'semana de descarga' },
  { n: 10, fecha: '2027-02-19', meta: 89.0 },
  { n: 11, fecha: '2027-02-26', meta: 88.5 },
  { n: 12, fecha: '2027-03-05', meta: 88.0, nota: 'meta 1' },
  { n: 13, fecha: '2027-03-12', meta: 87.5 },
  { n: 14, fecha: '2027-03-19', meta: 87.0 },
  { n: 15, fecha: '2027-03-26', meta: 86.5 },
  { n: 16, fecha: '2027-04-02', meta: 86.0 },
  { n: 17, fecha: '2027-04-09', meta: 85.5 },
  { n: 18, fecha: '2027-04-16', meta: 85.0 },
  { n: 19, fecha: '2027-04-23', meta: 84.5 },
  { n: 20, fecha: '2027-04-30', meta: 84.0, nota: 'meta final' },
]

export const PLAN_DEFAULT: DocPlan = {
  id: 'plan',
  etiqueta: 'Plan · diciembre 2026',
  titulo: 'De 92.9 a 84 kg, sin prisa y sin parar',
  sub: 'Meta 1: 88 kg el 5 de marzo. Meta final: 84 kg (~25 % de grasa) el 30 de abril de 2027. A 0.5 kg por semana, con las fiestas en pausa.',
  cifras: [
    { v: '92.9', u: 'kg', l: 'último peso (23 oct)' },
    { v: '88', u: 'kg', l: 'meta 1 · 5 mar 2027' },
    { v: '84', u: 'kg', l: 'meta final · 30 abr 2027' },
    { v: '0.5', u: 'kg/sem.', l: 'ritmo' },
  ],
  ref: { inicio: 92.9, meta: 84, tol: 0.5 },
  semanas,
  secciones: [
    {
      id: 'viernes', kicker: 'El semáforo semanal', titulo: 'Meta de cada viernes', tipo: 'semanas',
      intro: 'Cada viernes, en ayunas, te pesas y se compara con la meta. El peso real sale solo de tus mediciones.',
      bloques: [
        { k: 'aviso', tono: 'regla', titulo: 'Regla del viernes', t: 'La báscula sube y baja con agua y sal: cuenta como cumplido si quedas a 0.5 kg o menos de la meta.' },
        { k: 'aviso', tono: 'tip', titulo: 'Si el 18 dic pesas distinto', t: 'Las metas parten de 92.9 kg (tu último dato). Si tu primer viernes sale muy distinto, edita las metas con «Editar» o pídeme que las recalcule.' },
      ],
    },
    {
      id: 'hoy', kicker: 'El punto de partida', titulo: 'Dónde estás', tipo: 'bloques',
      bloques: [
        { k: 'cifras', items: [{ v: '92.9', u: 'kg', l: 'Peso' }, { v: '32.2', u: '%', l: 'Grasa corporal' }, { v: '29.9', u: 'kg', l: 'Grasa' }, { v: '63.0', u: 'kg', l: 'Masa magra' }, { v: '11', l: 'Grasa visceral (alto)' }] },
        {
          k: 'pasos', titulo: 'Lo que dicen tus 22 mediciones', items: [
            { t: 'Desde junio de 2025 subiste 9.5 kg, y dos terceras partes fueron grasa.', sub: '83.4 kg (6 jun 2025) → 92.9 kg (23 oct 2026): +6.4 kg de grasa y +3.1 kg de masa magra. En el último año la masa magra casi no se movió.' },
            { t: 'Subes en los huecos, bajas cuando te mides.', sub: 'Las tres subidas grandes pasaron cuando dejaste de medirte: jul→nov 2025 (+3.7 kg en 128 días), feb→jun 2026 (+1.7 kg) y jul→oct 2026 (+1.6 kg). Hoy llevas otro hueco desde el 23 de octubre.' },
            { t: 'Ya sabes bajar a 0.5 kg por semana.', sub: 'Mar–jun 2025: de 89.1 a 83.4 kg, 5.7 kg en 84 días (0.47 kg/sem). Este plan pide ese mismo ritmo, no uno nuevo.' },
          ],
        },
      ],
    },
    {
      id: 'cambia', kicker: 'Qué cambia', titulo: 'Contra el plan de octubre', tipo: 'bloques',
      intro: 'El de octubre era bueno en papel, pero pedía todo a la vez (6 días de gym, 5 comidas, cero alcohol, 0.75 kg por semana). Desde el 23 de octubre no hay mediciones, así que este es más sencillo de sostener.',
      bloques: [
        {
          k: 'tabla', cols: ['', 'Octubre', 'Ahora'], filas: [
            ['Días de gym', '6 (3 pesas + 2 cardio + sábado)', '4 de pesas + 2 de cardio suave opcional'],
            ['Comidas', '5 al día', '4 al día'],
            ['Calorías', '~1,935 kcal', '~2,000–2,100 kcal'],
            ['Proteína', '~185 g', '~180 g'],
            ['Alcohol', 'Cero hasta la meta', 'Una noche por semana, máximo 2'],
            ['Ritmo', '0.75 kg/semana', '0.5 kg/semana'],
            ['Semana difícil', '—', 'El mínimo: 2 días de pesas y caminar'],
          ],
        },
      ],
    },
    {
      id: 'meta', kicker: 'La meta', titulo: 'Dos metas, una a la vez', tipo: 'bloques',
      bloques: [
        {
          k: 'tabla', cols: ['', 'Hoy', 'Meta 1 · 5 mar', 'Meta final · 30 abr'], filas: [
            ['Peso', '92.9 kg', '88.0 kg', '84.0 kg'],
            ['Grasa (si conservas la masa magra)', '29.9 kg · 32 %', '~25 kg · ~28 %', '~21 kg · ~25 %'],
            ['Masa magra', '63.0 kg', '63 kg o más', '63 kg o más'],
            ['Grasa visceral', '11', '10', '9'],
          ],
          nota: 'Con 63 kg de masa magra, 25 % de grasa = 63 ÷ 0.75 = 84 kg. IMC 25 a tu estatura es 81.9 kg: es el paso siguiente, no el de ahora.',
        },
        { k: 'aviso', tono: 'tip', titulo: 'Si la báscula no baja pero la cintura sí', t: 'Vas bien: estás cambiando grasa por músculo. Mide la cintura a la altura del ombligo cada 2 semanas.' },
      ],
    },
    {
      id: 'minimo', kicker: 'Lo que no se negocia', titulo: 'El mínimo de cada semana', tipo: 'bloques',
      intro: 'Si solo cumples esto, la semana cuenta.',
      bloques: [
        {
          k: 'pasos', items: [
            { t: '⚖️ Pesarte el viernes en ayunas', sub: 'Y anotarlo aquí con «+ Nueva medición». Es lo que más se relaciona con que bajes.' },
            { t: '🏋️ Al menos 2 días de pesas', sub: 'Lunes (Torso A) y viernes (Pierna B). Lo normal son 4.' },
            { t: '🍗 ~180 g de proteína al día', sub: 'Proteína primero en cada comida.' },
            { t: '🚶 8,000 pasos al día', sub: 'Las 3 caminatas de 10 min del trabajo son casi la mitad.' },
            { t: '🛏️ 7 horas de sueño', sub: 'Con menos, el hambre sube y la fuerza baja.' },
          ],
        },
      ],
    },
    {
      id: 'fiestas', kicker: '24 dic – 1 ene', titulo: 'Las fiestas', tipo: 'bloques',
      bloques: [
        { k: 'texto', grande: true, t: 'La meta de estas dos semanas es no subir, no bajar.' },
        {
          k: 'tarjetas', cols: 2, items: [
            { n: '1', titulo: 'Las cenas grandes son 4', texto: '24, 25, 31 y 1. Esas se disfrutan; los demás días, el menú.', tono: 'oro' },
            { n: '2', titulo: 'El día de la cena', texto: 'Desayuno y comida de puro menú (proteína y verdura). Llega a la cena sin hambre de más.', tono: 'verde' },
            { n: '3', titulo: 'Alcohol en esas noches', texto: 'Máximo 3 bebidas, destilado con agua mineral o refresco cero. Un vaso de agua entre una y otra.', tono: 'rojo' },
            { n: '4', titulo: 'El gym no se suspende', texto: 'Si no hay tiempo, el mínimo: 2 días de pesas de 40 min.', tono: 'azul' },
          ],
        },
      ],
    },
    {
      id: 'ajustar', kicker: 'Medir y corregir', titulo: 'Cuándo ajustar', tipo: 'bloques',
      intro: 'Desde el 15 de enero, mira el promedio de las últimas 2 semanas (no un viernes suelto).',
      bloques: [
        {
          k: 'tabla', cols: ['Si bajas…', 'Haz esto'], filas: [
            ['▼ Menos de 0.25 kg/semana', 'Quita ~150 kcal: la mitad del arroz de la comida y el aguacate. O sube a 10,000 pasos si aún no lo haces'],
            ['✓ 0.25–0.75 kg/semana', 'Nada, vas bien'],
            ['▲ Más de 0.75 kg/semana o pierdes fuerza 2 semanas', 'Agrega ~150 kcal: 1 tortilla más en la cena y 1 fruta'],
            ['! La masa magra baja más de 1 kg en un mes', 'Revisa la proteína (~180 g), que no estés bajando pesos en el gym y que duermas 7 h'],
          ],
        },
      ],
    },
  ],
}
