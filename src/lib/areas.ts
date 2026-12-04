/* Áreas de vida: el nivel de arriba de la organización (Área → Épica → Feature → Tarea).
   El área de una épica es su campo `categoria`. Aquí vive lo que todas las pantallas comparten
   para pintarla igual: nombre, color, ícono y orden. Un área que no esté en la lista (una nueva
   que se escriba en el editor de la épica) se pinta gris con su propio nombre. */

export type Area = {
  id: string
  nombre: string
  color: string
  /** Trazos SVG (viewBox 24, línea) del ícono. */
  trazos: string[]
}

export const AREAS: Area[] = [
  {
    id: 'carrera', nombre: 'Carrera', color: '#2E5A9E',
    trazos: ['M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z', 'M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2', 'M3 13h18'],
  },
  {
    id: 'negocio', nombre: 'Negocio', color: '#2F8480',
    trazos: ['M4 9l1.5-5h13L20 9', 'M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7', 'M4 9a2.67 2.67 0 0 0 5.33 0 2.67 2.67 0 0 0 5.34 0A2.67 2.67 0 0 0 20 9', 'M10 20v-4h4v4'],
  },
  {
    id: 'patrimonio', nombre: 'Patrimonio', color: '#A87A2C',
    trazos: ['M3 21h18', 'M12 3 3 8v2h18V8l-9-5Z', 'M5.5 10v8', 'M10 10v8', 'M14 10v8', 'M18.5 10v8'],
  },
  {
    id: 'casa', nombre: 'Casa y familia', color: '#B0566B',
    trazos: ['M3 11.5 12 4l9 7.5', 'M5 10v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9', 'M10 20v-5h4v5'],
  },
  {
    id: 'salud', nombre: 'Salud', color: '#4E8F5F',
    trazos: ['M20.8 5.6a5.2 5.2 0 0 0-7.4 0L12 7l-1.4-1.4a5.2 5.2 0 0 0-7.4 7.4L12 21.8l8.8-8.8a5.2 5.2 0 0 0 0-7.4Z'],
  },
  {
    id: 'sistema', nombre: 'Sistema personal', color: '#6B5B95',
    trazos: ['M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z', 'M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z'],
  },
]

/** Épicas sin área (las bandejas del sistema: «Del diario» y «General»). */
export const SIN_AREA: Area = {
  id: 'sin-area', nombre: 'Sin área', color: '#6B7280',
  trazos: ['M4 13h4l1.5 3h5L16 13h4', 'M5.5 5h13L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5l1.5-8Z'],
}

const limpio = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/** Área de una épica a partir de su `categoria`. Sin categoría → SIN_AREA; una que no está en la lista → gris con su nombre. */
export function areaDe(categoria?: string | null): Area {
  const c = limpio(categoria || '')
  if (!c) return SIN_AREA
  const hit = AREAS.find(a => limpio(a.nombre) === c) || AREAS.find(a => c.split(/[\s/]+/)[0] === a.id)
  return hit || { id: `otra:${c}`, nombre: (categoria || '').trim(), color: '#5B6B86', trazos: ['M4 6h16', 'M4 12h16', 'M4 18h10'] }
}

/** Posición del área para ordenar: las 6 conocidas en su orden, luego las nuevas y al final «Sin área». */
export function ordenArea(a: Area): number {
  const i = AREAS.findIndex(x => x.id === a.id)
  if (i >= 0) return i
  return a.id === SIN_AREA.id ? 999 : 100
}

/** Estado de la épica en tres grupos: 0 = en curso (o en riesgo), 1 = al día, 2 = en pausa. */
export function rangoEstado(status?: string | null): 0 | 1 | 2 {
  const s = limpio(status || '')
  if (s === 'en pausa') return 2
  if (s === 'al dia') return 1
  return 0
}

/** Agrupa por área (en el orden de AREAS) y, dentro, primero lo que está en curso. Conserva el orden de entrada en cada rango.
 *  Con `porEstado = false` no reordena dentro del área (la tabla de épicas respeta ahí el orden manual). */
export function agruparPorArea<T extends { categoria?: string | null; status?: string | null }>(xs: T[], porEstado = true): { area: Area; items: T[] }[] {
  const m = new Map<string, { area: Area; items: T[] }>()
  for (const x of xs) {
    const a = areaDe(x.categoria)
    if (!m.has(a.id)) m.set(a.id, { area: a, items: [] })
    m.get(a.id)!.items.push(x)
  }
  const out = Array.from(m.values()).sort((p, q) => ordenArea(p.area) - ordenArea(q.area) || p.area.nombre.localeCompare(q.area.nombre, 'es'))
  if (porEstado) for (const g of out) {
    g.items = g.items.map((x, i) => ({ x, i })).sort((p, q) => rangoEstado(p.x.status) - rangoEstado(q.x.status) || p.i - q.i).map(p => p.x)
  }
  return out
}

/** Orden de las épicas según la organización: primero lo que está en curso, luego lo que va al día, lo que está
 *  en pausa y al final las bandejas (sin área). Dentro de cada grupo, por área y por su orden manual. */
export function compararEpicas<T extends { categoria?: string | null; status?: string | null; epic_order?: number | null }>(a: T, b: T): number {
  const grupo = (x: T) => (areaDe(x.categoria).id === SIN_AREA.id ? 3 : rangoEstado(x.status))
  return grupo(a) - grupo(b) || ordenArea(areaDe(a.categoria)) - ordenArea(areaDe(b.categoria)) || (a.epic_order ?? 0) - (b.epic_order ?? 0)
}

/** ¿Es uno de tus frentes? (en curso y con área). */
export function esFrente(e: { categoria?: string | null; status?: string | null }): boolean {
  return rangoEstado(e.status) === 0 && areaDe(e.categoria).id !== SIN_AREA.id
}
