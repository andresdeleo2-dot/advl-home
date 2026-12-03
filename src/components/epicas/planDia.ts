import type { Epica, EpicaTask, EpicaDayPlan, EpicaLink } from '@/lib/supabase'
import { ARCHIVED, diasTrabajados, todayISO } from './core'
import { estMinOf } from './orden'

/* Salió de EpicasDashboard.tsx el 2026-12-03: no usa el estado del componente. */

// Salud de la épica: último día con actividad (avance/cierre/ciclo recurrente) en cualquiera de sus tareas.
export const epicLastActivity = (e: Epica): string => {
  let m = ''
  for (const t of e.tasks || []) {
    if (t.status === ARCHIVED) continue
    for (const l of t.progressLog || []) if (l.d > m) m = l.d
    if (t.doneAt && t.doneAt > m) m = t.doneAt
    for (const d of t.repeatDone || []) if (d > m) m = d
  }
  return m
}
export const planKey = (eId: string, t: EpicaTask) => `${eId}:${t.id}`
// ── Sesiones por día (dayPlans): helpers de LECTURA. Definidos ANTES de planItems porque los usa. ──
export const dayPlansOf = (t: EpicaTask): EpicaDayPlan[] => Array.isArray(t.dayPlans) ? t.dayPlans : []
export const dayPlanFor = (t: EpicaTask, day: string): EpicaDayPlan | undefined => dayPlansOf(t).find(d => d.day === day)
// Dificultad / estimado / "hecho" EFECTIVOS ese día (los del dayPlan si existen; si no, los generales).
export const difForDay = (t: EpicaTask, day: string): 'facil' | 'media' | 'dificil' | undefined => dayPlanFor(t, day)?.difficulty || t.difficulty
export const estMinForDay = (t: EpicaTask, day: string): number => { const dp = dayPlanFor(t, day); if (dp && typeof dp.estMin === 'number' && dp.estMin > 0) return dp.estMin; return estMinOf({ estMin: t.estMin, difficulty: difForDay(t, day) }) }
export const doneOnDay = (t: EpicaTask, day: string): boolean => !!dayPlanFor(t, day)?.done || (t.progressLog || []).some(x => x.d === day)
// Minutos reales invertidos (suma de la bitácora) y estimado por dificultad (feature "estimado vs real").
export const investedMinOf = (t: EpicaTask): number => (t.progressLog || []).reduce((s, l) => s + (typeof (l as { min?: number }).min === 'number' ? (l as { min?: number }).min! : 0), 0)
export const lastProgressDay = (t: EpicaTask): string => (t.progressLog || []).reduce((m, l) => (l.d > m ? l.d : m), '')
export const isMultiDay = (t: EpicaTask) => diasTrabajados(t) >= 2                                 // ⧗ trabajada en varios días
// Ventana de la tira: 6 días atrás + hoy + 13 adelante. Los días pasados
// importan para reprogramar lo que quedó pendiente sin abrir el calendario.
export const STRIP_BACK = 6
export const STRIP_LEN = 20
// Si la tarea queda planeada para HOY → estado "En curso" (recordando el previo); si sale → se revierte.
export const applyPlanStatus = (task: EpicaTask, newPlanDay: string) => {
  if (task.status === 'Terminada' || task.status === 'Esperando') return   // estados deliberados: no los pises con "En curso"
  if (newPlanDay === todayISO()) {
    if (task.status !== 'En curso') { if (task.planStatusPrev == null) task.planStatusPrev = task.status; task.status = 'En curso' }
  } else {
    if (task.status === 'En curso' && task.planStatusPrev != null) task.status = task.planStatusPrev
    delete task.planStatusPrev
  }
}
// Al mover una tarea de un día a otro hay que llevarse también su "Día de trabajo" (dayPlan) del
// día de origen; si no, un dayPlan PASADO ya trabajado sigue anclando la tarea a ese día (taskDays
// lo incluye) y "reaparece" en el día anterior por más que muevas el plan. Mueve/fusiona la sesión.
export const relocateDayPlan = (t: EpicaTask, fromDay: string, toDay: string) => {
  if (!fromDay || fromDay === toDay || !Array.isArray(t.dayPlans) || !t.dayPlans.some(dp => dp.day === fromDay)) return
  t.dayPlans = (t.dayPlans.some(dp => dp.day === toDay)
    ? t.dayPlans.filter(dp => dp.day !== fromDay)                                  // el destino ya tiene sesión → quita la del origen (no duplica)
    : t.dayPlans.map(dp => dp.day === fromDay ? { ...dp, day: toDay } : dp)         // si no, la reubica al destino
  ).sort((a, b) => a.day.localeCompare(b.day))
}
export const sameLink = (a: EpicaLink) => (b: EpicaLink) => a.url === b.url && a.l === b.l && a.type === b.type
/** Guarda contra el año a medio teclear. Editar el año de una fecha ya puesta pasa por estados
 *  completos pero absurdos (0202-09-07) y, como aquí se guarda al instante, cada uno sería un
 *  PATCH. Vacío sí pasa: es cómo se limpia una fecha. */
export const fechaSensata = (v: string) => !v || +v.slice(0, 4) >= 2000
// Llave de localStorage del borrador del editor de tarea (ver draftCacheRef en EpicasDashboard).
export const DRAFT_CACHE_KEY = 'advl_epicas_draftcache'
// Campos que el editor de tarea GESTIONA (para el dirty-check y para no pisar lo demás). Excluye
// volátiles (updatedAt/progressLog/comentarios/remindAt) que cambian por sync/sesión aunque no edites.
export const EDITOR_FIELDS: (keyof EpicaTask)[] = ['t', 'status', 'due', 'note', 'resumen', 'links', 'priority', 'difficulty', 'plan', 'subtasks', 'progress', 'repeat', 'repeatUntil', 'waitingFor']
export const editorSlice = (t: EpicaTask | null) => { if (!t) return ''; const o: Record<string, unknown> = {}; for (const k of EDITOR_FIELDS) if (t[k] !== undefined) o[k] = t[k]; return JSON.stringify(o) }
export const ACTIVE_ORDER = ['En curso', 'Esperando', 'Por hacer']
