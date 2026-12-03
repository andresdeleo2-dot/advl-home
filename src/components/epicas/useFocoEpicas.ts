'use client'

import type { EpicaProgressEntry } from '@/lib/supabase'
import { useFocusSession } from '../FocusSession'
import { clone, mondayISO, prioFromDue, todayISO } from './core'
import { estMinOf } from './orden'
import { applyPlanStatus } from './planDia'
import type { EpicasDatos } from './useEpicas'
import type { AccionesTarea } from './useAccionesTarea'

/* ─── Sesión de foco de Épicas ──────────────────────────────────────────
   Conecta el widget de foco (el mismo de /tiempo) con las tareas: al terminar
   escribe el tiempo en la bitácora, marca rutinas y aplica los cambios del widget.
   Salió de EpicasDashboard.tsx el 2026-12-03 tal cual (paso 3c) para que la
   ficha suelta de Mi día y Roadmap use exactamente lo mismo. */
export function useFocoEpicas(datos: EpicasDatos, acciones: AccionesTarea) {
  const { epicsRef, patchEpic, showToast, comentariosReady, resumenReady, remindReady } = datos
  const { applyComplete, maxPlanOrderFor } = acciones
  return useFocusSession({
    onFinishTask: (epicaId, taskId, info) => {
      // Resolver por taskId en TODAS las épicas: la tarea pudo moverse de épica durante la sesión.
      const ep = epicsRef.current.find(e => e.tasks.some(t => t.id === taskId)); if (!ep) return
      const tasks = clone(ep.tasks)
      const ti = tasks.findIndex(t => t.id === taskId); if (ti < 0) return
      const entry = { d: info.day, note: info.note, pct: tasks[ti].progress, min: info.minutes, logId: info.logId } as EpicaProgressEntry
      tasks[ti].progressLog = [...(tasks[ti].progressLog || []), entry]
      if (info.markDone) applyComplete(tasks[ti])
      patchEpic(ep.id, { tasks })
    },
    onFinishRoutine: (epicaId, rIdx, day) => {
      const ep = epicsRef.current.find(e => e.id === epicaId); if (!ep) return
      const routines = clone(ep.routines); const r = routines[rIdx]; if (!r) return
      const monday = mondayISO(day); const di = (new Date(day + 'T00:00:00').getDay() + 6) % 7
      if (!r.weeks) r.weeks = {}
      const wk = (r.weeks[monday] && r.weeks[monday].length === 7) ? [...r.weeks[monday]] : [false, false, false, false, false, false, false]
      wk[di] = true            // idempotente: marcar hecho, nunca desmarcar
      r.weeks[monday] = wk
      if (monday === mondayISO(todayISO())) r.days = wk
      patchEpic(ep.id, { routines })
    },
    priorMinFor: (taskId) => {
      for (const e of epicsRef.current) {
        const t = e.tasks.find(x => x.id === taskId)
        if (t) return (t.progressLog || []).reduce((s, l) => s + (typeof (l as { min?: number }).min === 'number' ? (l as { min?: number }).min! : 0), 0)
      }
      return 0
    },
    todayMinFor: (taskId) => {
      const d0 = todayISO()
      for (const e of epicsRef.current) {
        const t = e.tasks.find(x => x.id === taskId)
        if (t) return (t.progressLog || []).reduce((s, l) => s + ((l.d === d0 && typeof (l as { min?: number }).min === 'number') ? (l as { min?: number }).min! : 0), 0)
      }
      return 0
    },
    plannedMinFor: (taskId) => {
      for (const e of epicsRef.current) { const t = e.tasks.find(x => x.id === taskId); if (t) return estMinOf(t) }
      return 0
    },
    taskFor: (taskId) => {
      for (const e of epicsRef.current) { const t = e.tasks.find(x => x.id === taskId); if (t) return t }
      return null
    },
    onPatchTask: (taskId, patch) => {
      // Gates: no escribir columnas cuya migración no esté corrida (un 500 revierte TODO el write).
      // Devuelve boolean: false = NO se aplicó (gate sin migración) → el widget no limpia el input.
      if ('comentarios' in patch && !comentariosReady.current) { showToast('Corre sql/epicas-07-comentarios.sql para usar comentarios', true); return false }
      if ('resumen' in patch && !resumenReady.current) { showToast('Corre la migración de `resumen` para editarlo aquí', true); return false }
      if ('remindAt' in patch && !remindReady.current) { showToast('Corre sql/epicas-06-remind.sql para recordatorios', true); return false }
      const ep = epicsRef.current.find(e => e.tasks.some(t => t.id === taskId)); if (!ep) return false
      const tasks = clone(ep.tasks)
      const ti = tasks.findIndex(t => t.id === taskId); if (ti < 0) return false
      tasks[ti] = { ...tasks[ti], ...patch }
      // Cambiar la fecha "Hacer" (plan) debe reasignar planOrder/priority/estado como las demás rutas.
      if ('plan' in patch) {
        const plan = patch.plan || ''
        if (plan) {
          if (!tasks[ti].priority) tasks[ti].priority = prioFromDue(tasks[ti].due)
          if (ep.tasks[ti].plan !== plan || tasks[ti].planOrder == null) tasks[ti].planOrder = maxPlanOrderFor(plan) + 1000
          applyPlanStatus(tasks[ti], plan)
        } else {
          delete tasks[ti].plan; delete tasks[ti].priority; delete tasks[ti].planOrder
          applyPlanStatus(tasks[ti], '')
        }
      }
      patchEpic(ep.id, { tasks })
      return true
    },
    onToast: (msg) => showToast(msg),
  })
}
