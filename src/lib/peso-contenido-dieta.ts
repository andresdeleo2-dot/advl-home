// Dieta de fábrica: «Plan de diciembre 2026» (reemplaza el menú de octubre de 5 comidas y ~1,935 kcal; el viejo queda
// en git). Punto de partida: lo que edites en la página se guarda aparte y gana sobre esto; «Volver al original» regresa aquí.
// Cuentas: gasto ≈ RMR de tu báscula 1,905 × 1.4 (sentado 10–12 h + 4 días de pesas) ≈ 2,650 kcal. Con ~2,000 kcal del menú
// (+ ~100 de salsas, café y aceite extra) el déficit queda en ~550–650 kcal/día ≈ 0.5 kg por semana. Proteína ~180 g
// = ~2 g por kg de tu peso meta (84–88 kg): la que hace falta para no perder masa magra mientras bajas.

import type { Comida, DocDieta, GrupoSuper } from './peso-contenido'

const comidas: Comida[] = [
  {
    id: 'desayuno', hora: '9:00', nombre: 'Desayuno', kcal: 575, prot: 44,
    items: [
      { t: '2 huevos + 150 g de claras' },
      { t: 'revueltos con 1 cdita de aceite y jitomate, cebolla, espinaca o nopal', k: 'nota' },
      { t: '3/4 de taza de frijol de olla (no refritos)' },
      { t: '2 tortillas de maíz' },
      { t: 'Salsa y café americano' },
    ],
  },
  {
    id: 'comida', hora: '14:00', nombre: 'Comida', kcal: 620, prot: 54,
    items: [
      { t: 'Elige una proteína (peso en crudo)', k: 'elige', ops: ['200 g de pechuga de pollo', '200 g de res magra (bola o aguayón)', '230 g de pescado blanco', '200 g de camarón'] },
      { t: 'Elige un carbohidrato', k: 'elige', ops: ['1 taza de arroz cocido', '3 tortillas de maíz', '1 papa mediana (250 g)', '1 taza de pasta cocida'] },
      { t: '2 tazas de verdura o ensalada' },
      { t: '1/4 de aguacate' },
      { t: '1 cdita de aceite' },
    ],
  },
  {
    id: 'colacion', hora: '17:30', nombre: 'Colación (antes de entrenar)', kcal: 335, prot: 44,
    items: [
      { t: '200 g de yogurt griego natural 0 %' },
      { t: '1 scoop de proteína whey, mezclado con el yogurt' },
      { t: '1 manzana o 1 taza de fresas' },
      { t: 'Día sin pesas: sin el whey (−120 kcal)', k: 'nota' },
    ],
  },
  {
    id: 'cena', hora: '20:30', nombre: 'Cena', kcal: 440, prot: 40, intro: 'Tacos o sándwich:',
    items: [
      { t: '2 tortillas de maíz o 2 rebanadas de pan integral' },
      { t: 'Elige el relleno', k: 'elige', ops: ['1 lata de atún en agua, drenada', '120 g de pechuga de pavo (máximo 4 noches)', '120 g de pollo cocido', '1 huevo + 150 g de claras'] },
      { t: '30 g de queso panela' },
      { t: 'lechuga, jitomate, pepino y salsa (libres)' },
    ],
  },
]

const superGrupos: GrupoSuper[] = [
  {
    nombre: 'Proteínas',
    items: [
      { n: 'Pollo o res magra (la comida)', cant: '1.4 kg', sub: 'combinando; si un día es pescado, 230 g ese día', cuenta: '200 g × 7 = 1,400 g' },
      { n: 'Pechuga de pavo', cant: '480 g', sub: '(4 cenas)', cuenta: '120 g × 4 = 480 g' },
      { n: 'Atún en agua', cant: '3 latas', sub: '(3 cenas)', cuenta: '1 lata × 3 = 3 latas' },
    ],
  },
  {
    nombre: 'Huevo y lácteos',
    items: [
      { n: 'Huevos', cant: '14', cuenta: '2 × 7 = 14' },
      { n: 'Claras de huevo', cant: '1 L', cuenta: '150 g × 7 = 1,050 g' },
      { n: 'Yogurt griego natural 0 %', cant: '1.4 kg', sub: 'que diga ~10 g de proteína por 100 g', cuenta: '200 g × 7 = 1,400 g' },
      { n: 'Queso panela', cant: '250 g', cuenta: '30 g × 7 = 210 g' },
    ],
  },
  {
    nombre: 'Despensa',
    items: [
      { n: 'Frijol', cant: '500 g crudo', sub: '(sale ~1.2 kg de olla)', cuenta: '3/4 taza × 7 ≈ 5 tazas de olla' },
      { n: 'Proteína whey', cant: '1 bote de 2 lb', sub: '(dura ~6 semanas)', cuenta: '1 scoop × 4 días de pesas = 4 scoops' },
      { n: 'Tortillas de maíz', cant: '1 kg', cuenta: '2 desayuno + 2 cena = 4 × 7 = 28 tortillas' },
      { n: 'Arroz', cant: '500 g crudo', cuenta: '1 taza cocida × 7 = 7 tazas' },
      { n: 'Pan integral', cant: '1 bolsa', sub: 'si alguna cena es sándwich' },
    ],
  },
  {
    nombre: 'Verdura y fruta',
    items: [
      { n: 'Verdura', lista: ['jitomate', 'cebolla', 'espinaca', 'nopal', 'lechuga', 'calabacita', 'brócoli', 'pepino'], cuenta: 'Verdura de la comida: 2 tazas × 7 = 14 tazas' },
      { n: 'Manzanas o fresas', cant: '7 porciones', cuenta: '1 × 7 = 7' },
      { n: 'Aguacate', cant: '2', cuenta: '1/4 × 7 = 1 3/4' },
    ],
  },
  {
    nombre: 'Básicos',
    items: [{ n: 'Aceite, salsas, mostaza, café, agua mineral', lista: ['aceite', 'salsas', 'mostaza', 'café', 'agua mineral', 'refresco cero'] }],
  },
]

export const DIETA_DEFAULT: DocDieta = {
  id: 'dieta',
  etiqueta: 'Dieta · diciembre 2026',
  titulo: 'Cuatro comidas al día',
  sub: 'Lo que ya comías, en 4 comidas en vez de 5 y con un poco más de comida que el plan de octubre: así se aguanta el fin de semana. Pesos en crudo salvo que diga cocido.',
  cifras: [
    { v: '~2,000', u: 'kcal', l: 'al día (+ ~100 de salsas y café)' },
    { v: '~180', u: 'g', l: 'de proteína al día' },
    { v: '4', l: 'comidas · 9:00, 14:00, 17:30 y 20:30' },
    { v: '1', l: 'comida libre por semana' },
  ],
  comidas,
  super: superGrupos,
  secciones: [
    {
      id: 'dia', kicker: 'El menú', titulo: 'Tu día', tipo: 'comidas',
      intro: 'Cuatro comidas. Cada tarjeta trae sus kcal, su proteína y lo que lleva; donde dice «Elige», escoge una opción.',
      bloques: [{ k: 'aviso', tono: 'tip', titulo: 'Tip', t: 'Pesos en crudo salvo que diga cocido: 200 g de pollo crudo quedan en ~150 g ya cocido.' }],
    },
    {
      id: 'totales', kicker: 'Las cuentas', titulo: 'Totales del día', tipo: 'totales',
      intro: 'Calorías y proteína de cada comida y lo que suman. Se calculan solas con lo que tengas en «Tu día».',
      bloques: [
        {
          k: 'tabla', cols: ['Concepto', 'Día de pesas', 'Día sin pesas'], filas: [
            ['Calorías', '~2,000 kcal', '~1,850 kcal (sin el whey)'],
            ['Proteína', '~180 g', '~155 g'],
            ['Agua', '3 L', '3 L'],
            ['Pasos', '8,000 (10,000 desde el 11 ene)', 'igual'],
          ],
          nota: 'Tu gasto es de ~2,650 kcal al día (RMR de tu báscula 1,905 × 1.4). Comiendo ~2,000–2,100 el déficit es de ~550–650 kcal: ~0.5 kg por semana. Es estimación: con 3 viernes de báscula se ajusta.',
        },
      ],
    },
    {
      id: 'reglas', kicker: 'Para que funcione', titulo: 'Reglas que sí importan', tipo: 'bloques',
      bloques: [
        {
          k: 'tarjetas', cols: 2, items: [
            { n: '1', titulo: 'Proteína primero', texto: 'En cada comida, empieza por la proteína. Si un día solo cumples una cosa, que sea llegar a ~180 g.', tono: 'oro' },
            { n: '2', titulo: 'Una comida libre, no un día libre', texto: 'Sábado o domingo, una sola comida de ~900 kcal (4 tacos al pastor con refresco cero, una hamburguesa sencilla). El resto del día, el menú.', tono: 'verde' },
            { n: '3', titulo: 'Alcohol: una noche, máximo 2', texto: 'Una noche por semana, máximo 2 bebidas (destilado con agua mineral o refresco cero; nada de cerveza ni cocteles dulces). Esa noche la cena es proteína y verdura.', tono: 'rojo' },
            { n: '4', titulo: 'Hambre', lista: ['Primero verdura y agua', 'Si sigue: 100 g más de pollo o claras', 'Nunca más pan ni tortilla'], tono: 'azul' },
            { n: '5', titulo: 'Sodio', texto: 'Pavo y embutidos traen mucha sal: máximo 4 cenas a la semana con pavo; las demás, atún, pollo o huevo. Compra «pechuga de pavo», no «jamón de pavo».', tono: 'gris' },
            { n: '6', titulo: 'Café y agua', texto: 'Americano sin azúcar, el último antes de las 4 pm. 3 L de agua repartidos; agua mineral y refresco cero (máximo 1 al día) no cuentan.', tono: 'gris' },
          ],
        },
      ],
    },
    {
      id: 'cambios', kicker: 'Si te aburres', titulo: 'Cambios que valen lo mismo', tipo: 'bloques',
      bloques: [
        {
          k: 'tabla', cols: ['Si quieres cambiar…', 'Por esto (≈ mismas kcal)'], filas: [
            ['1 taza de arroz cocido', '3 tortillas · 1 papa mediana · 1 taza de pasta cocida'],
            ['3/4 de taza de frijol', '3/4 de taza de lentejas cocidas'],
            ['200 g de pollo', '200 g de res magra · 230 g de pescado blanco · 200 g de camarón · 180 g de salmón (ese día sin aguacate ni aceite)'],
            ['Yogurt + whey', '1 lata de atún + 1 manzana · 4 claras + 1 huevo + 1 fruta'],
          ],
        },
        { k: 'aviso', tono: 'tip', titulo: 'Comer fuera entre semana', t: 'Pide proteína a la plancha + verdura + un solo carbohidrato (arroz o tortillas, no los dos). Sin tortillas extra ni postre.' },
      ],
    },
    {
      id: 'super', kicker: 'Para ir al súper', titulo: 'Lista del súper semanal (tu porción)', tipo: 'super',
      intro: 'Es lo tuyo para 7 días. Las casillas son para marcar a mano (se guardan en este dispositivo).',
      bloques: [],
    },
  ],
}
