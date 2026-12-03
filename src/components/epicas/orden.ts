import type { Epica, EpicaTask } from '@/lib/supabase'
import { cmpRoadmap, cmpFeature } from '@/lib/ordenRoadmap'
import { PRIO_RANK, TASK_STATUSES, WEEK_EST_MIN } from './core'

/* Orden de filas y estimados de tiempo (salieron de EpicasDashboard.tsx el 2026-12-03). */

// WEEK_EST_MIN ahora vive en components/epicas/core.tsx (compartido con Tiempo).
// Estimado EFECTIVO de una tarea en minutos: tu estimado propio (estMin) si lo pusiste; si no,
// el default por dificultad. Es lo que alimenta la carga estimada del día ("~Xh") para planear.
export const estMinOf = (t: { estMin?: number; difficulty?: string }): number => (typeof t.estMin === 'number' && t.estMin > 0) ? t.estMin : WEEK_EST_MIN(t.difficulty)
/* ── Ordenar (no filtrar) una lista de tareas por un criterio — compartido entre Backlog y Enfoque
   para que las dos "Detalle" (y Tarjetas) usen EXACTAMENTE el mismo comparador. ── */
export type SortSpec = { key: string; dir: 'asc' | 'desc' }
// "Hacer" primero: es la fecha que de verdad se usa en toda la app (el 📅 de cada fila ES esta). El
// otro campo de fecha se llama "Vence" (no "Fecha") para que no se confundan — son cosas distintas
// y "Vence" casi nunca se llena, así que ordenar por ahí parece "no hacer nada" si no sabes cuál es cuál.
// "Roadmap" = el orden que fijaste en Roadmap › Prioridad (épica → orden); "Feature" agrupa épica → feature → iniciativa.
export const SORT_KEYS: [string, string][] = [['plan', 'Hacer'], ['due', 'Vence'], ['priority', 'Prioridad'], ['estMin', 'Tiempo'], ['progress', 'Avance'], ['roadmap', 'Roadmap'], ['feature', 'Feature']]
export const nextSort = (cur: SortSpec, key: string): SortSpec => cur.key === key ? { key, dir: cur.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }
export function sortRows<T extends { e: Epica; t: EpicaTask }>(rows: T[], sort: SortSpec): T[] {
  const dirMul = sort.dir === 'asc' ? 1 : -1
  const cmp = (a: T, b: T) => {
    const k = sort.key; let r = 0
    if (k === 't') r = a.t.t.localeCompare(b.t.t, 'es') * dirMul
    else if (k === 'epica') r = a.e.name.localeCompare(b.e.name, 'es') * dirMul
    else if (k === 'status') r = (TASK_STATUSES.indexOf(a.t.status) - TASK_STATUSES.indexOf(b.t.status)) * dirMul
    else if (k === 'priority') r = (PRIO_RANK[a.t.priority || 'media'] - PRIO_RANK[b.t.priority || 'media']) * dirMul
    else if (k === 'progress') r = ((a.t.progress || 0) - (b.t.progress || 0)) * dirMul
    else if (k === 'estMin') r = (estMinOf(a.t) - estMinOf(b.t)) * dirMul
    else if (k === 'manual') return 0   // "Manual": se deja el orden que ya traía la lista (planOrder u otro)
    else if (k === 'roadmap') return cmpRoadmap(a, b) * dirMul   // el orden de Roadmap › Prioridad
    else if (k === 'feature') return cmpFeature(a, b) * dirMul   // épica → feature → iniciativa → orden
    else {
      // 'plan' (Hacer) y el default 'due' (Fecha/Vence): las SIN esa fecha van SIEMPRE al final,
      // sea ascendente o descendente (no se multiplican por dirMul, a diferencia de todo lo demás).
      const av = k === 'plan' ? a.t.plan : a.t.due
      const bv = k === 'plan' ? b.t.plan : b.t.due
      if (!av && !bv) r = 0
      else if (!av) return 1
      else if (!bv) return -1
      else r = av.localeCompare(bv) * dirMul
    }
    return r || a.t.t.localeCompare(b.t.t, 'es')
  }
  return [...rows].sort(cmp)
}
// Presets del estimado (minutos) para el dropdown, con etiqueta bonita.
export const EST_PRESETS: [number, string][] = [[15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 h'], [90, '1 h 30'], [120, '2 h'], [150, '2 h 30'], [180, '3 h'], [240, '4 h'], [360, '6 h'], [480, '8 h']]
// Presets compactos (etiquetas cortas) para el chip de tiempo por fila.
export const TIME_PRESETS: [number, string][] = [[15, '15m'], [30, '30m'], [45, '45m'], [60, '1h'], [90, '1h30'], [120, '2h'], [180, '3h'], [240, '4h']]
// Minutos → etiqueta legible: 90 → "1 h 30", 45 → "45 min", 120 → "2 h".
export const fmtEst = (m: number): string => { m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60), r = m % 60; return h && r ? `${h} h ${r}` : h ? `${h} h` : `${r} min` }
// Minutos → forma compacta editable para el input personalizado: 90 → "1h30", 45 → "45m", 120 → "2h".
export const fmtCustom = (m: number): string => { m = Math.round(m); if (m % 60 === 0) return `${m / 60}h`; if (m < 60) return `${m}m`; return `${Math.floor(m / 60)}h${m % 60}` }
// Texto flexible → minutos. "1h30"/"1:30"→90, "2h"/"1.5h"→horas, "45m"/"45min"→minutos.
// Un número SUELTO chico se toma como HORAS (1→1h, 2→2h) y uno grande como minutos (90→90m, 45→45m).
export const parseEst = (s: string): number | null => {
  s = (s || '').trim().toLowerCase().replace(',', '.'); if (!s) return null
  let m = s.match(/^(\d+)\s*[:h]\s*(\d+)\s*m?$/); if (m) return (+m[1]) * 60 + (+m[2])       // 1:30 · 1h30
  m = s.match(/^(\d+(?:\.\d+)?)\s*h$/); if (m) return Math.round(+m[1] * 60)                  // 2h · 1.5h
  m = s.match(/^(\d+)\s*m(?:in)?$/); if (m) return +m[1]                                       // 45m · 45min
  const n = Number(s); if (isNaN(n) || n <= 0) return null
  if (!Number.isInteger(n)) return Math.round(n * 60)                                          // 1.5 = 1h30
  return n <= 12 ? n * 60 : Math.round(n)                                                       // 1→1h · 8→8h · 45→45m · 90→90m
}
