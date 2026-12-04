/* Presupuesto del día (sección /tiempo).
   Igual que un presupuesto de dinero: el «ingreso» son las horas libres del día (de que despiertas a
   que duermes, sin lo fijo: juntas y rutina protegida); se reparte entre tus actividades según su
   prioridad y su estimado, y lo que pide más cabeza se acomoda en tus mejores horas.
   Todo es puro (sin React ni red) y en MINUTOS DESDE MEDIANOCHE, igual que lib/tiempo. */

import type { EpicaTask, EpicaRoutine } from '@/lib/supabase'

export type PresKind = 'tarea' | 'rutina' | 'espera'

/** Algo que necesita tiempo ese día. `min` = lo que le toca (ya en múltiplos de 5). */
export type PresItem = {
  key: string              // estable: 'tarea:<taskId>' | 'rutina:<epicaId>:<rIdx>' | 'espera'
  kind: PresKind
  name: string
  min: number
  score: number            // prioridad: más alto = entra primero
  deep: number             // 0..1, cuánta cabeza pide (difícil 1 · media .6 · fácil .3)
  early?: boolean          // conviene temprano (revisar lo que esperas: las respuestas tardan)
}
export type PresFixed = { start: number; end: number }
export type PresBlock = { key: string; start: number; dur: number; why: string }
export type PresInput = {
  from: number; to: number           // ventana (si es hoy, ya empieza en «ahora»)
  fixed: PresFixed[]                 // juntas, rutina protegida y bloques que acomodaste tú: no se mueven
  items: PresItem[]
  energy: number[]                   // 24 valores 0..1 (tu curva por hora)
  capacity: number                   // tope de trabajo que te propongo (minutos)
  gap?: number                       // respiro entre bloques (min)
}
export type PresOut = {
  blocks: PresBlock[]
  given: Record<string, number>      // minutos que sí quedaron acomodados, por item
  left: { key: string; min: number }[]   // lo que no cupo (completo o el resto de una parte)
  free: number                       // minutos libres en la ventana
  budget: number                     // lo que se podía repartir (capacidad o 85% de lo libre)
}

export const STEP = 5
export const up5 = (m: number) => Math.ceil(m / STEP) * STEP
export const round15 = (m: number) => Math.max(15, Math.round(m / 15) * 15)
const MAX_CHUNK = 120      // un bloque de foco no pasa de 2h: lo más largo se parte
const MIN_CHUNK = 30       // si hay que partir, no menos de media hora

/** Huecos libres de [from,to] quitando lo fijo (que puede encimarse entre sí). */
export function huecosLibres(from: number, to: number, fixed: PresFixed[]): [number, number][] {
  const fx = fixed
    .filter(f => f.end > from && f.start < to && f.end > f.start)
    .map(f => [Math.max(from, f.start), Math.min(to, f.end)] as [number, number])
    .sort((a, b) => a[0] - b[0])
  const out: [number, number][] = []
  let cur = from
  for (const [s, e] of fx) { if (s > cur) out.push([cur, s]); cur = Math.max(cur, e) }
  if (cur < to) out.push([cur, to])
  return out.filter(([s, e]) => e - s >= 10)
}

/** Energía promedio (0..1) del tramo [s, e). */
function energiaTramo(energy: number[], s: number, e: number): number {
  let acc = 0, n = 0
  for (let m = s; m < e; m += 5) { acc += energy[Math.min(23, Math.max(0, Math.floor(m / 60)))] ?? 0.5; n++ }
  return n ? acc / n : 0.5
}

/** Parte `min` en bloques de foco de ≤2h (150 → 75+75; 240 → 120+120). */
function partes(min: number): number[] {
  if (min <= MAX_CHUNK) return [min]
  const n = Math.ceil(min / MAX_CHUNK)
  const base = Math.floor(min / n / STEP) * STEP
  const out = Array.from({ length: n }, () => base)
  let resto = min - base * n
  for (let i = 0; resto > 0; i = (i + 1) % n) { out[i] += STEP; resto -= STEP }
  return out
}

/** Arma el día: decide cuánto le toca a cada cosa (por prioridad, sin pasar de la capacidad) y a
 *  qué hora (lo que pide más cabeza escoge primero y se lleva tus mejores horas; lo rápido va a
 *  los huecos de menor energía; lo que esperas, temprano). Deja un respiro entre bloques. */
export function armarDia(inp: PresInput): PresOut {
  const gap = inp.gap ?? 10
  const free = huecosLibres(inp.from, inp.to, inp.fixed)
  const freeMin = free.reduce((a, [s, e]) => a + e - s, 0)
  const budget = Math.max(0, Math.min(inp.capacity, Math.floor(freeMin * 0.85 / STEP) * STEP))

  // 1) Cuánto: por prioridad hasta agotar el presupuesto. Si una tarea grande no cabe completa,
  //    avanza una parte (mínimo media hora) y el resto queda como «no cupo».
  const ranked = inp.items.filter(i => i.min > 0).slice().sort((a, b) => b.score - a.score)
  const want: Record<string, number> = {}
  const left: { key: string; min: number }[] = []
  let rest = budget
  for (const it of ranked) {
    if (it.min <= rest) { want[it.key] = it.min; rest -= it.min; continue }
    if (it.kind === 'tarea' && rest >= MIN_CHUNK && it.min >= 2 * MIN_CHUNK) {
      const g = Math.floor(rest / 15) * 15
      if (g >= MIN_CHUNK) { want[it.key] = g; rest -= g; left.push({ key: it.key, min: it.min - g }); continue }
    }
    left.push({ key: it.key, min: it.min })
  }

  // 2) Cuándo. Agenda COMPACTA: se recorre el día desde el arranque y en cada hueco entra lo que
  //    mejor le queda a esa hora (lo que pide más cabeza cuando tu energía está alta; lo rápido
  //    cuando baja), con lo más importante antes. Respiro entre bloques y pausa tras ~2.5h seguidas.
  type Pieza = { it: PresItem; dur: number }
  const piezas: Pieza[] = []
  for (const it of ranked) if (want[it.key] > 0) for (const dur of partes(want[it.key])) piezas.push({ it, dur })
  const maxScore = Math.max(1, ...piezas.map(p => p.it.score)), minScore = Math.min(0, ...piezas.map(p => p.it.score))
  const prio = (it: PresItem) => (it.score - minScore) / Math.max(1, maxScore - minScore)
  const blocks: PresBlock[] = []
  const given: Record<string, number> = {}
  const porque = (it: PresItem, s: number, dur: number) => {
    if (it.early) return 'temprano: las respuestas tardan'
    const en = energiaTramo(inp.energy, s, s + dur)
    if (it.deep >= 0.6 && en >= 0.72) return 'en tu mejor hora'
    if (it.deep >= 0.6) return 'bloque de foco'
    if (it.deep < 0.45 && en < 0.6) return 'rápida, cuando baja tu energía'
    if (it.deep < 0.45) return 'rápida'
    return ''
  }
  const poner = (p: Pieza, s: number, d: number) => {
    blocks.push({ key: p.it.key, start: s, dur: d, why: porque(p.it, s, d) })
    given[p.it.key] = (given[p.it.key] || 0) + d
  }
  let primero = true
  for (const [fs, fe] of free) {
    let t = up5(fs), seguido = 0, previo = ''
    while (piezas.length) {
      const room = fe - t
      if (room < 15) break
      let bi = -1, bv = -Infinity
      piezas.forEach((p, i) => {
        if (p.dur > room) return
        if (p.it.early) { const v = primero ? 10 : 2 - (t - inp.from) / 120; if (v > bv) { bv = v; bi = i } return }
        const en = energiaTramo(inp.energy, t, t + p.dur)
        const encaja = 1 - Math.abs(p.it.deep - en)              // cabeza ↔ energía de esa hora
        let v = 0.55 * encaja + 0.45 * prio(p.it)
        if (p.it.key === previo) v -= 0.5                          // no dos partes de lo mismo seguidas
        if (v > bv + 1e-9) { bv = v; bi = i }
      })
      if (bi < 0) {
        // Nada cabe completo: si hay una tarea grande, avanza el pedazo que quepa (≥ 30 min).
        const big = piezas.findIndex(p => p.it.kind === 'tarea' && p.dur >= MIN_CHUNK + 15)
        if (big >= 0 && room >= MIN_CHUNK) {
          const d = Math.floor(room / STEP) * STEP
          const p = piezas[big]
          poner(p, t, d); p.dur -= d
          t += d + gap; seguido += d; previo = p.it.key; primero = false
          continue
        }
        break
      }
      const p = piezas[bi]
      if (seguido > 0 && seguido + p.dur > 150) {                  // pausa de 15 min tras ~2.5h
        t = up5(t + 15); seguido = 0
        if (fe - t < p.dur) continue
      }
      poner(p, t, p.dur)
      piezas.splice(bi, 1)
      t = up5(t + p.dur + gap); seguido += p.dur + gap; previo = p.it.key; primero = false
    }
  }
  // Lo que no encontró lugar pasa a «no cupo».
  for (const p of piezas) {
    const prev = left.find(l => l.key === p.it.key)
    if (prev) prev.min += p.dur; else left.push({ key: p.it.key, min: p.dur })
  }
  blocks.sort((a, b) => a.start - b.start)
  return { blocks, given, left, free: freeMin, budget }
}

/** A qué hora sueles empezar a trabajar (mediana de tu primer registro de Trabajo en tus días
 *  trabajados de los últimos 45 días). Sin datos: una hora después de despertar. */
export function inicioAprendido(history: { date: string; area: string; start: number; dur: number }[], today: string, wake: number): { min: number; dias: number } {
  const desde = (() => { const [y, m, d] = today.split('-').map(Number); const dt = new Date(y, m - 1, d - 45); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}` })()
  const primero: Record<string, number> = {}
  for (const h of history) {
    if (h.area !== 'trabajo' || h.dur > MAX_REG_CONFIABLE || h.date >= today || h.date < desde || h.start < wake - 60) continue
    primero[h.date] = Math.min(primero[h.date] ?? 1440, h.start)
  }
  const vals = Object.values(primero).sort((a, b) => a - b)
  if (vals.length < 5) return { min: wake + 60, dias: vals.length }
  const med = Math.round(vals[Math.floor(vals.length / 2)] / 15) * 15
  return { min: Math.max(wake + 30, Math.min(13 * 60, med)), dias: vals.length }
}

/* ── Cuánto le toca a cada cosa ─────────────────────────────────────── */

const DIF_MIN: Record<string, number> = { facil: 30, media: 60, dificil: 120 }
const DIF_DEEP: Record<string, number> = { facil: 0.3, media: 0.6, dificil: 1 }

/** Minutos que le tocan a una tarea ESE día: tu estimado de ese día; si no, tu estimado general
 *  (repartido entre sus días o descontando lo que ya avanzaste); si no, por dificultad (ajustado a
 *  lo que de verdad te toman, `cal`); sin nada, media hora. */
export function minutosTarea(t: EpicaTask, day: string, cal: (dif?: string) => number = () => 1): { min: number; fuente: string } {
  const dps = Array.isArray(t.dayPlans) ? t.dayPlans : []
  const dp = dps.find(d => d.day === day)
  if (dp && typeof dp.estMin === 'number' && dp.estMin > 0) return { min: dp.estMin, fuente: 'tu estimado de ese día' }
  if (typeof t.estMin === 'number' && t.estMin > 0) {
    if (dps.length > 1) return { min: Math.max(15, up5(t.estMin / dps.length)), fuente: `tu estimado entre ${dps.length} días` }
    const p = typeof t.progress === 'number' ? t.progress : 0
    if (p > 0 && p < 100 && t.estMin >= 60) return { min: Math.max(15, up5(t.estMin * (1 - p / 100))), fuente: `lo que falta (llevas ${p}%)` }
    return { min: t.estMin, fuente: 'tu estimado' }
  }
  const dif = dp?.difficulty || t.difficulty
  if (dif && DIF_MIN[dif]) return { min: up5(DIF_MIN[dif] * cal(dif)), fuente: cal(dif) !== 1 ? `por dificultad, ajustado a lo que te toma` : 'por dificultad' }
  return { min: 30, fuente: 'sin estimado' }
}

/** Cuánta cabeza pide (0..1): por su dificultad; sin dificultad, por lo largo que es. */
export function cabezaTarea(t: EpicaTask, day: string, min: number): number {
  const dp = (t.dayPlans || []).find(d => d.day === day)
  const dif = dp?.difficulty || t.difficulty
  if (dif && DIF_DEEP[dif] != null) return DIF_DEEP[dif]
  return min >= 90 ? 0.8 : min >= 45 ? 0.55 : 0.3
}

const diasEntre = (a: string, b: string) => {
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000)
}

/** Prioridad de una tarea para ESE día, con sus razones en palabras. */
export function puntajeTarea(t: EpicaTask, ctx: { day: string; today: string; epicStatus?: string; mit?: boolean }): { score: number; why: string[] } {
  let s = 0
  const why: string[] = []
  const p = t.priority
  s += p === 'alta' ? 30 : p === 'media' ? 18 : p === 'baja' ? 8 : 14
  if (p === 'alta') why.push('alta')
  if (t.due && /^\d{4}-\d{2}-\d{2}$/.test(t.due)) {
    const d = diasEntre(ctx.day, t.due)
    const esHoy = ctx.day === ctx.today
    if (d < 0) { s += 26; why.push('vencida') }
    else if (d === 0) { s += 22; why.push(esHoy ? 'vence hoy' : 'vence ese día') }
    else if (d === 1) { s += 14; why.push(esHoy ? 'vence mañana' : 'vence al día siguiente') }
    else if (d <= 3) { s += 8; why.push(`vence en ${d} días`) }
    else if (d <= 7) s += 4
  }
  if (t.plan && /^\d{4}-\d{2}-\d{2}$/.test(t.plan) && t.plan < ctx.day) {
    const n = diasEntre(t.plan, ctx.day)
    s += Math.min(12, 3 + n); why.push(n === 1 ? 'viene de ayer' : `atrasada ${n} días`)
  }
  if (t.status === 'En curso') { s += 6; why.push('en curso') }
  if (ctx.mit) { s += 20; why.push('★ lo más importante') }
  if (ctx.epicStatus === 'En riesgo') { s += 8; why.push('épica en riesgo') }
  else if (ctx.epicStatus === 'En curso') s += 6
  else if (ctx.epicStatus === 'En pausa') { s -= 10; why.push('épica en pausa') }
  return { score: s, why }
}

/* ── Rutinas ─────────────────────────────────────────────────────────── */

/** Texto sin acentos ni mayúsculas, para comparar nombres («Ejersicio» ≈ «Ejercicio»). */
export const normal = (s: string) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
/** ¿El nombre de la rutina ya está cubierto por un bloque fijo (p. ej. «Ejercicio» en tu rutina protegida)? */
export function rutinaCubierta(nombre: string, fijos: string[]): boolean {
  const n = normal(nombre)
  if (n.length < 3) return false
  return fijos.some(f => { const x = normal(f); return x.length >= 3 && (x.startsWith(n.slice(0, 4)) || n.startsWith(x.slice(0, 4))) })
}
/** Minutos de una rutina: su estimado; 0 = «no necesita tiempo»; sin estimado, 20 min. */
export const minutosRutina = (r: EpicaRoutine) => typeof r.estMin === 'number' ? Math.max(0, r.estMin) : 20

/* ── Lo que aprende de tu historial ──────────────────────────────────── */

type Reg = { date: string; area: string; start: number; dur: number }
/** Un registro de más de 8h casi siempre es un cronómetro olvidado: no se usa para aprender. */
export const MAX_REG_CONFIABLE = 480

/** Tu capacidad normal de trabajo al día: la mediana de lo que registraste en Trabajo en tus
 *  días trabajados de los últimos 60 días (sin cronómetros olvidados). Con menos de 5 días, 6h. */
export function capacidadAprendida(history: Reg[], today: string): { min: number; dias: number } {
  const desde = (() => { const [y, m, d] = today.split('-').map(Number); const dt = new Date(y, m - 1, d - 60); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}` })()
  const porDia: Record<string, number> = {}
  for (const h of history) {
    if (h.area !== 'trabajo' || h.dur > MAX_REG_CONFIABLE || h.date >= today || h.date < desde) continue
    porDia[h.date] = (porDia[h.date] || 0) + h.dur
  }
  const vals = Object.values(porDia).filter(v => v >= 60).sort((a, b) => a - b)
  if (vals.length < 5) return { min: 360, dias: vals.length }
  const med = vals[Math.floor(vals.length / 2)]
  return { min: Math.max(180, Math.min(540, Math.round(med / 15) * 15)), dias: vals.length }
}

/** Tu energía por hora (24 valores 0..1): una curva típica que se va pareciendo a las horas en que
 *  de verdad trabajas conforme registras (sin cronómetros olvidados). */
export function curvaEnergia(history: Reg[], aprendida = true): number[] {
  const prior = (h: number) => h < 7 ? 0.2 : h < 9 ? 0.42 : h < 12 ? 1 : h < 13 ? 0.8 : h < 15 ? 0.5 : h < 18 ? 0.78 : h < 20 ? 0.52 : h < 22 ? 0.36 : 0.24
  const work: number[] = Array(24).fill(0)
  let total = 0
  for (const r of history) {
    if (r.area !== 'trabajo' || r.dur > MAX_REG_CONFIABLE || r.dur <= 0) continue
    for (let h = Math.floor(r.start / 60); h <= Math.floor((r.start + r.dur - 1) / 60) && h < 24; h++) {
      if (h < 0) continue
      const ov = Math.max(0, Math.min((h + 1) * 60, r.start + r.dur) - Math.max(h * 60, r.start))
      work[h] += ov; total += ov
    }
  }
  const maxW = Math.max(1, ...work)
  const w = aprendida && total >= 240 ? Math.min(0.7, total / 2400) : 0
  return Array.from({ length: 24 }, (_, h) => (1 - w) * prior(h) + w * (work[h] / maxW))
}

/** Registros que parecen cronómetros olvidados (más de 10h seguidas, fuera de sueño). */
export function registrosSospechosos<T extends Reg>(history: T[]): { row: T; idx: number }[] {
  return history.map((row, idx) => ({ row, idx })).filter(x => x.row.area !== 'sueno' && x.row.dur > 600).sort((a, b) => b.row.date.localeCompare(a.row.date))
}
