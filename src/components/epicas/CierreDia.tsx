'use client'

import { estMinOf } from './orden'
import { planKey, applyPlanStatus } from './planDia'
import { relLong, uid, todayISO, clone, normalize, mondayISO, ARCHIVED, prioFromDue, cap, addDays, dayNum, clickable } from './core'
import { fondo, useFocoCapa, SeccionPlegable } from './Popups'
import { subirCalificacion } from '@/lib/calificacionDia'
import { type EpicaTask, type Epica, type EpicaRoutine, type EpicaProgressEntry } from '@/lib/supabase'
import { type ReactNode, useState, useEffect } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { EpicasDatos } from './useEpicas'
import type { AccionesTarea } from './useAccionesTarea'
import type { useFilasTarea } from './FilasTarea'
import type { useFocoEpicas } from './useFocoEpicas'
/* ─── Cierre del día: popup con vistazo, nota, calificación y pendientes (paso 4.6 del plan) ───
   Salió de EpicasDashboard.tsx el 2026-12-03 tal cual (paso 4 de docs/plan-partir-epicas.md).
   Recibe datos, acciones, filasTarea y el estado de pantalla que lee o cambia (ui); el estado que sólo usa esta pieza vive aquí. */

export type UiCierreDia = {
  arrastradas: { e: Epica; t: EpicaTask; i: number; }[]
  celebrateClose: () => void
  dayClosed: Record<string, string>
  dayCloseOpen: boolean
  dayNotes: Record<string, string>
  dayScores: Record<string, number>
  dcClose: boolean
  dcCompare: boolean
  dcEpic: string
  dcSel: Set<string>
  dcShowAll: boolean
  dcSubsAll: boolean
  focus: ReturnType<typeof useFocoEpicas>
  planItems: { e: Epica; t: EpicaTask; i: number; }[]
  planPend: { e: Epica; t: EpicaTask; i: number; }[]
  setDayClosed: Dispatch<SetStateAction<Record<string, string>>>
  setDayCloseOpen: Dispatch<SetStateAction<boolean>>
  setDayNotes: Dispatch<SetStateAction<Record<string, string>>>
  setDayScores: Dispatch<SetStateAction<Record<string, number>>>
  setDcClose: Dispatch<SetStateAction<boolean>>
  setDcCompare: Dispatch<SetStateAction<boolean>>
  setDcEpic: Dispatch<SetStateAction<string>>
  setDcSel: Dispatch<SetStateAction<Set<string>>>
  setDcShowAll: Dispatch<SetStateAction<boolean>>
  setDcSubsAll: Dispatch<SetStateAction<boolean>>
  setRoutineStat: Dispatch<SetStateAction<{ eId: string; ri: number; } | null>>
  setTaskView: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  today: string
  viewDate: string
}

export function useCierreDia(datos: EpicasDatos, acciones: AccionesTarea, filasTarea: ReturnType<typeof useFilasTarea>, ui: UiCierreDia) {
  const { epics, epicsRef, patchEpic, setEpics, showToast } = datos
  const { addSubtask, applyTaskStatus, findTask, openTaskEdit, planTaskToDay, setTaskStatus, toggleSubtask } = acciones
  const { keyToTask, moveTasksTo, patchTasksByEpic, toggleRoutineWeekDay } = filasTarea
  const { arrastradas, celebrateClose, dayCloseOpen, dayClosed, dayNotes, dayScores, dcClose, dcCompare, dcEpic, dcSel, dcShowAll, dcSubsAll, focus, planItems, planPend, setDayCloseOpen, setDayClosed, setDayNotes, setDayScores, setDcClose, setDcCompare, setDcEpic, setDcSel, setDcShowAll, setDcSubsAll, setRoutineStat, setTaskView, today, viewDate } = ui
  const [dcPeek, setDcPeek] = useState<{ eId: string; tid: string } | null>(null)  // popup ligero de tarea DENTRO del cierre del día
  // Al cerrarse el cierre del día no se queda abierto el vistazo de tarea para la próxima vez.
  useEffect(() => { if (!dayCloseOpen) setDcPeek(null) }, [dayCloseOpen])
  // Escape cierra SOLO la capa de más arriba (vistazo → detalle → pregunta de «¿mover las pendientes?»), y sólo después el cierre
  // completo (que atiende el Escape global). En captura y con stopPropagation: si no, el Escape global cerraba todo de golpe.
  useEffect(() => {
    if (!dayCloseOpen) return
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || ev.defaultPrevented) return
      if (dcPeek) setDcPeek(null)
      else if (dcCompare) setDcCompare(false)
      else if (dcClose) setDcClose(false)
      else return
      ev.preventDefault(); ev.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [dayCloseOpen, dcPeek, dcCompare, dcClose, setDcClose, setDcCompare])
  useFocoCapa(dayCloseOpen ? (dcCompare ? 'dc-detalle' : dcPeek ? 'dc-vistazo' : null) : null)
  const setDayNote = (day: string, text: string) => setDayNotes(prev => {
    const next = { ...prev }; if (text.trim()) next[day] = text; else delete next[day]
    try { localStorage.setItem('epicas.dayNotes.v1', JSON.stringify(next)) } catch { /* noop */ }
    return next
  })
  const setDayScore = (day: string, score: number | null) => {
    subirCalificacion(day, score)
    setDayScores(prev => {
      const next = { ...prev }; if (score != null && score > 0) next[day] = score; else delete next[day]
      try { localStorage.setItem('epicas.dayScores.v1', JSON.stringify(next)) } catch { /* noop */ }
      return next
    })
  }
  const markDayClosed = (day: string, closed: boolean, agendedNW?: Array<{ taskId: string; name: string; min: number }>) => {
    setDayClosed(prev => {
      const next = { ...prev }; if (closed) next[day] = new Date().toISOString(); else delete next[day]
      try { localStorage.setItem('epicas.dayClosed.v1', JSON.stringify(next)) } catch { /* noop */ }
      return next
    })
    // "Agendaste pero no trabajaste": historial compartido con /tiempo (mismo localStorage) — si el
    // cierre se hace aquí, en Épicas, tiene que quedar igual de registrado que si se cerrara desde
    // /tiempo, o el historial de "cierres anteriores" de Tiempo tiene un hueco para ese día.
    if (agendedNW) {
      try {
        const raw = localStorage.getItem('epicas.dayAgendedNW.v1')
        const all = raw ? JSON.parse(raw) : {}
        if (agendedNW.length > 0) all[day] = agendedNW; else delete all[day]
        localStorage.setItem('epicas.dayAgendedNW.v1', JSON.stringify(all))
      } catch { /* noop */ }
    }
  }
  // Cierre del día: mueve las pendientes del día en vista a otro día.
  const moveTodayPendingTo = (dayISO: string) => {
    const n = moveTasksTo(planPend.map(x => ({ e: x.e, i: x.i })), dayISO, viewDate)
    setDayCloseOpen(false)
    if (n) showToast(`Moví ${n} ${n === 1 ? 'tarea' : 'tareas'} a ${relLong(dayISO).toLowerCase()}`)
  }
  // Cerrar días anteriores: mueve el ARRASTRE (pendientes de días pasados) a un día.
  const moveArrastradasTo = (dayISO: string) => {
    const n = moveTasksTo(arrastradas.map(x => ({ e: x.e, i: x.i })), dayISO)
    setDayCloseOpen(false)
    if (n) showToast(`Moví ${n} ${n === 1 ? 'arrastrada' : 'arrastradas'} a ${relLong(dayISO).toLowerCase()}`)
  }
  // ── "General": épica/tarea catch-all para el trabajo misceláneo del día ─────────
  // Cuando en /tiempo trabajas SIN una tarea de épica (un bloque "General"), aquí puedes
  // convertirlo en una tarea real (con subtareas, nota, etc.) dentro de una épica "General".
  const ensureGeneralTask = async (): Promise<{ eId: string; tid: string } | null> => {
    const list = epicsRef.current.length ? epicsRef.current : epics
    const ge = list.find(e => (e.name || '').trim().toLowerCase() === 'general' && !e.archived)
    if (ge) {
      const gt = ge.tasks.find(t => (t.t || '').trim().toLowerCase() === 'general') || ge.tasks[0]
      if (gt?.id) return { eId: ge.id, tid: gt.id }
      const nt: EpicaTask = { id: uid(), t: 'General', status: 'En curso', due: '', note: '', createdAt: todayISO() }
      await patchEpic(ge.id, { tasks: [...clone(ge.tasks), nt] })
      return { eId: ge.id, tid: nt.id! }
    }
    const tid = uid()
    const payload = {
      name: 'General', color: '#6B7280', description: 'Trabajo general / misceláneo: lo que hiciste fuera de una tarea concreta.',
      status: 'En curso', categoria: null, archived: false, source_table: null, source_sync: null, epic_order: list.length,
      kpis: [], routines: [], tasks: [{ id: tid, t: 'General', status: 'En curso', due: '', note: '', createdAt: todayISO() }], links: [],
    }
    try {
      const r = await fetch('/api/epicas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const j = await r.json(); if (!j.ok) throw new Error(j.error)
      const created = normalize(j.data as Epica)
      setEpics(l => [...l, created])
      const ct = created.tasks.find(t => t.id === tid) || created.tasks[0]
      return ct?.id ? { eId: created.id, tid: ct.id } : null
    } catch { showToast('No se pudo crear General', true); return null }
  }
  // Abre un bloque "General/rutina" del cierre: si el nombre es una rutina, su estadística;
  // si no, la tarea "General" (creándola la primera vez) para describir qué hiciste.
  const openOtherBlock = async (name: string) => {
    const list = epicsRef.current.length ? epicsRef.current : epics
    const key = (name || '').trim().toLowerCase()
    for (const e of list) { const ri = e.routines.findIndex(r => (r.t || '').trim().toLowerCase() === key); if (ri >= 0) { setRoutineStat({ eId: e.id, ri }); return } }
    const g = await ensureGeneralTask(); if (g) setDcPeek(g)
  }
  const renderCierreDia = () => (<>
      {dayCloseOpen && (() => {
        const refDay = viewDate                 // el día que se está cerrando (hoy o uno pasado)
        const refIsToday = refDay === today
        // TAREAS TRABAJADAS ese día — desde el HISTORIAL (misma fuente que /tiempo), no desde progressLog,
        // para que Épicas y /tiempo muestren lo MISMO y una tarea con tiempo hoy NO desaparezca al moverla.
        const worked = focus.workedTasksOnDay(refDay)
        const workedMinById = new Map(worked.map(w => [w.taskId, w.min]))
        const workedDoneById = new Map(worked.map(w => [w.taskId, w.done]))
        const workedSet = new Set(worked.map(w => w.taskId))
        const minToday = (t: EpicaTask) => (t.id && workedMinById.get(t.id)) || 0
        const cmpTaskById = new Map<string, { e: Epica; t: EpicaTask; i: number }>()
        epics.forEach(e => (e.tasks || []).forEach((t, i) => { if (t.id) cmpTaskById.set(t.id, { e, t, i }) }))
        // Filas de tareas trabajadas hoy (resueltas a su épica): terminadas vs avanzaste (sin cerrar).
        const workedRows = worked.map(w => cmpTaskById.get(w.taskId)).filter(Boolean) as { e: Epica; t: EpicaTask; i: number }[]
        const open = workedRows.filter(x => !(x.t.status === 'Terminada' || workedDoneById.get(x.t.id!)))
        const planDoneDay = workedRows.filter(x => x.t.status === 'Terminada' || workedDoneById.get(x.t.id!))
        // Sin tocar = planeadas hoy que NO tienen tiempo registrado hoy.
        const untouched = planPend.filter(x => !workedSet.has(x.t.id!))
        const totalMin = worked.reduce((s, w) => s + w.min, 0)
        const breakMinDay = focus.breakOnDay(refDay)
        const hmm = (m: number) => m >= 60 ? `${Math.round(m / 60 * 10) / 10}h` : `${m}m`
        const stat = (emoji: string, n: number, label: string, c: string) => (
          <div className="glass" style={{ borderRadius: 13, padding: '12px 13px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span className="serif" style={{ fontSize: 26, lineHeight: .9, color: c }}>{emoji} {n}</span>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.55)' }}>{label}</span>
          </div>
        )
        // Rutinas diarias (de todas las épicas) con su estado ESE día + tiempo dedicado (por nombre).
        const refMon = mondayISO(refDay)
        const refDi = (new Date(refDay + 'T00:00:00').getDay() + 6) % 7
        const routineRows: { e: Epica; ri: number; r: EpicaRoutine; done: boolean; min: number }[] = []
        for (const e of epics) (e.routines || []).forEach((r, ri) => { if ((r.t || '').trim()) routineRows.push({ e, ri, r, done: !!(r.weeks?.[refMon]?.[refDi]), min: focus.minByNameOn(r.t, refDay) }) })
        const shownRoutines = refIsToday ? routineRows : routineRows.filter(r => r.done || r.min > 0)
        const others = focus.otherOnDay(refDay)                 // general/rutinas por nombre (tiempo de /tiempo)
        const routineNames = new Set(routineRows.map(r => (r.r.t || '').trim().toLowerCase()))
        const generalRows = others.filter(o => !routineNames.has((o.name || '').trim().toLowerCase()))
        // % del tiempo por actividad (introspección): tareas (minToday) + general/rutinas (others).
        const breakdownAll = [
          ...workedRows.filter(x => minToday(x.t) > 0).map(x => ({ name: x.t.t, min: minToday(x.t), color: x.e.color, eId: x.e.id })),
          ...others.map(o => ({ name: o.name, min: o.min, color: '#94A3B8', eId: '' })),
        ].sort((a, b) => b.min - a.min)
        // Subtareas que marcaste hechas ESE día (para el resumen de logros del día).
        // OJO: doneAt se guarda en UTC (toISOString); hay que compararlo en día LOCAL, no cortar la cadena.
        const localDay = (isoStr?: string) => { if (!isoStr) return ''; const dt = new Date(isoStr); return isNaN(dt.getTime()) ? isoStr.slice(0, 10) : `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}` }
        const doneSubsAll: { task: string; sub: string; color: string; eId: string; tid: string }[] = []
        for (const e of epics) for (const t of e.tasks) for (const s of (t.subtasks || [])) if (s.done && localDay(s.doneAt) === refDay) doneSubsAll.push({ task: t.t, sub: s.t, color: e.color, eId: e.id, tid: t.id! })
        // FILTRO POR ÉPICA dentro del cierre: chips de las épicas presentes ese día.
        const dayEpicIds = new Set<string>(); planItems.forEach(x => dayEpicIds.add(x.e.id)); workedRows.forEach(x => dayEpicIds.add(x.e.id)); routineRows.forEach(r => dayEpicIds.add(r.e.id))
        const dayEpics = epics.filter(e => dayEpicIds.has(e.id))
        const epOK = (eId: string) => dcEpic === 'todas' || eId === dcEpic
        const fRoutines = shownRoutines.filter(r => epOK(r.e.id))
        const fOpen = open.filter(x => epOK(x.e.id))
        const fUntouched = untouched.filter(x => epOK(x.e.id))
        const fDone = planDoneDay.filter(x => epOK(x.e.id))
        const generalRowsF = dcEpic === 'todas' ? generalRows : []
        const breakdown = breakdownAll.filter(b => dcEpic === 'todas' || b.eId === dcEpic)
        const bdTotal = breakdown.reduce((s, b) => s + b.min, 0)
        const doneSubs = doneSubsAll.filter(s => epOK(s.eId))
        // PLANEADO vs TRABAJADO: "planeado" = lo que AGENDASTE en el Planificador de /tiempo (bloques
        // scheduled, vía focus.schedOnDay) — NO el estimado genérico de cada tarea. Solo aparecen las
        // tareas que agendaste o trabajaste ese día (no las 21 del backlog).
        const schedDay = focus.schedOnDay(refDay)
        // AGENDASTE PERO NO TRABAJASTE: bloques del Planificador con tarea que no registró tiempo ese
        // día. Paridad con /tiempo: mismo dato (focus.schedOnDay), mismo cálculo.
        const schedNW = (() => {
          const m = new Map<string, { taskId: string; name: string; min: number }>()
          for (const s of schedDay) {
            if (!s.taskId || workedSet.has(s.taskId)) continue
            const ref = cmpTaskById.get(s.taskId)
            if (ref && (ref.t.status === 'Terminada' || ref.t.status === ARCHIVED)) continue
            const cur = m.get(s.taskId) || { taskId: s.taskId, name: ref?.t.t || 'Tarea', min: 0 }
            cur.min += s.min; m.set(s.taskId, cur)
          }
          return [...m.values()].sort((a, b) => b.min - a.min)
        })()
        const schedNWF = schedNW.filter(x => epOK(cmpTaskById.get(x.taskId)?.e.id || ''))
        const schedByTask = (tid: string) => schedDay.filter(s => s.taskId === tid).reduce((a, b) => a + b.min, 0)
        const cmpIds = new Set<string>()
        schedDay.forEach(s => { if (s.taskId) cmpIds.add(s.taskId) })
        worked.forEach(w => cmpIds.add(w.taskId))
        const cmpRows = ([...cmpIds].map(tid => { const ref = cmpTaskById.get(tid); return ref ? { e: ref.e, t: ref.t, i: ref.i, est: schedByTask(tid), real: minToday(ref.t), done: ref.t.status === 'Terminada' || !!workedDoneById.get(tid) } : null }).filter(Boolean) as { e: Epica; t: EpicaTask; i: number; est: number; real: number; done: boolean }[]).filter(r => epOK(r.e.id)).sort((a, b) => (b.est + b.real) - (a.est + a.real))
        const otherMinDay = others.reduce((s, o) => s + o.min, 0)
        const genSchedPlan = schedDay.filter(s => !s.taskId).reduce((a, b) => a + b.min, 0)
        const showGenCmp = dcEpic === 'todas' && (genSchedPlan > 0 || otherMinDay > 0)
        const plannedMin = cmpRows.reduce((s, r) => s + r.est, 0) + (showGenCmp ? genSchedPlan : 0)
        const realTaskMin = cmpRows.reduce((s, r) => s + r.real, 0) + (showGenCmp ? otherMinDay : 0)
        const planPct = plannedMin > 0 ? Math.min(150, Math.round(realTaskMin / plannedMin * 100)) : 0
        const box = (children: ReactNode) => <div style={{ borderRadius: 12, border: '1px solid rgba(15,35,64,0.09)', overflow: 'hidden' }}>{children}</div>
        // 📅 Cambiar el día de una actividad (campo de fecha invisible encima del botón: en el celular abre el selector del sistema).
        const fechaBtn = (e: Epica, tid: string, valor: string, planActual: string | undefined, nombre: string) => (
          <label onClick={ev => ev.stopPropagation()} title="Cambiar el día de esta actividad" className="cd-fecha" style={{ position: 'relative', flexShrink: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: 8, border: '1px solid rgba(15,35,64,0.14)', background: '#fff', fontSize: 13 }}>📅
            <input type="date" defaultValue={valor} aria-label={`Cambiar el día de ${nombre}`} onChange={ev => { const d = ev.target.value; if (d && d !== planActual) moveOne(e, tid, d) }} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%', border: 'none', padding: 0 }} />
          </label>
        )
        // Fila de tarea con checkbox = Terminada (marcar/desmarcar), nombre (→ peek) y 📅 mover.
        const taskRow = (x: { e: Epica; t: EpicaTask; i: number }) => {
          const done = x.t.status === 'Terminada'; const mt = minToday(x.t)
          return (
            <div key={planKey(x.e.id, x.t)} className="cd-fila" style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 10px', borderBottom: '1px solid rgba(15,35,64,0.05)' }}>
              <input type="checkbox" className="cd-chk" checked={done} onChange={() => setTaskStatus(x.e, x.i, done ? (x.t.planPrev || 'En curso') : 'Terminada')} aria-label={`${done ? 'Reabrir' : 'Marcar terminada'}: ${x.t.t}`} title={done ? 'Reabrir' : 'Marcar terminada'} style={{ width: 16, height: 16, accentColor: x.e.color, cursor: 'pointer', flexShrink: 0 }} />
              <span style={{ width: 7, height: 7, borderRadius: 99, background: x.e.color, flexShrink: 0 }} />
              <span {...clickable(() => setDcPeek({ eId: x.e.id, tid: x.t.id! }))} className="cd-click" title="Ver la actividad" style={{ flex: 1, minWidth: 0, fontSize: 13, color: done ? 'rgba(20,35,61,0.45)' : '#16365F', textDecoration: done ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}>{x.t.t}</span>
              {mt > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, color: '#2E6E6E', flexShrink: 0 }}>⏱ {hmm(mt)}</span>}
              {!done && fechaBtn(x.e, x.t.id!, x.t.plan || refDay, x.t.plan, x.t.t)}
            </div>
          )
        }
        // Fila de rutina con checkbox = hecha ESE día (marcar/desmarcar).
        const routineRow = (x: { e: Epica; ri: number; r: EpicaRoutine; done: boolean; min: number }) => (
          <div key={'r' + x.e.id + x.ri} className="cd-fila" style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 10px', borderBottom: '1px solid rgba(15,35,64,0.05)' }}>
            <input type="checkbox" className="cd-chk" checked={x.done} onChange={() => toggleRoutineWeekDay(x.e, x.ri, refMon, refDi)} aria-label={`${x.done ? 'Desmarcar' : 'Marcar hecha'}: ${x.r.t}`} title={x.done ? 'Desmarcar' : 'Marcar hecha'} style={{ width: 16, height: 16, accentColor: x.e.color, cursor: 'pointer', flexShrink: 0 }} />
            <span style={{ width: 7, height: 7, borderRadius: 99, background: x.e.color, flexShrink: 0 }} />
            <span {...clickable(() => setRoutineStat({ eId: x.e.id, ri: x.ri }))} className="cd-click" title="Ver la rutina" style={{ flex: 1, minWidth: 0, fontSize: 13, color: x.done ? 'rgba(20,35,61,0.5)' : '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}>{x.r.t}</span>
            {x.min > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, color: '#2E6E6E', flexShrink: 0 }}>⏱ {hmm(x.min)}</span>}
          </div>
        )
        // Fila con casilla de SELECCIÓN (para mover varias a otro día) — usada en "No las tocaste".
        const dcSelRefs = () => [...dcSel].map(k => keyToTask(k)).filter(Boolean) as { e: Epica; t: EpicaTask; i: number }[]
        // Mueve las SELECCIONADAS a `day`. Resuelve por id (robusto) y mueve TAMBIÉN la sesión por día
        // (dayPlan) de refDay si existe — si no, la tarea seguiría apareciendo hoy y "no se movería".
        const moveSel = (day: string) => {
          const byE = new Map<string, string[]>()
          ;[...dcSel].forEach(k => { const c = k.lastIndexOf(':'); const eId = k.slice(0, c), tid = k.slice(c + 1); const a = byE.get(eId) || []; a.push(tid); byE.set(eId, a) })
          let n = 0
          byE.forEach((tids, eId) => {
            const fresh = epicsRef.current.find(x => x.id === eId); if (!fresh) return
            const tasks = clone(fresh.tasks)
            tids.forEach(tid => {
              const t = tasks.find(x => x.id === tid); if (!t || t.status === 'Terminada') return
              if (Array.isArray(t.dayPlans) && t.dayPlans.some(dp => dp.day === refDay)) { t.dayPlans = t.dayPlans.map(dp => dp.day === refDay ? { ...dp, day } : dp); if (t.plan === refDay || !t.plan) t.plan = day }
              else t.plan = day
              if (!t.priority) t.priority = prioFromDue(t.due)
              applyPlanStatus(t, day); n++
            })
            patchEpic(eId, { tasks })
          })
          setDcSel(new Set()); if (n) showToast(`Moví ${n} ${n === 1 ? 'tarea' : 'tareas'} a ${relLong(day).toLowerCase()}`)
        }
        // Mueve UNA tarea (por id) a `day` — también la sesión por día de refDay si existe.
        const moveOne = (e: Epica, tid: string, day: string) => {
          const fresh = epicsRef.current.find(x => x.id === e.id); if (!fresh) return
          const tasks = clone(fresh.tasks); const t = tasks.find(x => x.id === tid); if (!t || t.status === 'Terminada') return   // lo terminado no se reprograma (igual que moveSel)
          if (Array.isArray(t.dayPlans) && t.dayPlans.some(dp => dp.day === refDay)) { t.dayPlans = t.dayPlans.map(dp => dp.day === refDay ? { ...dp, day } : dp); if (t.plan === refDay || !t.plan) t.plan = day }
          else t.plan = day
          if (!t.priority) t.priority = prioFromDue(t.due)
          applyPlanStatus(t, day); patchEpic(e.id, { tasks }); showToast(`Movida a ${relLong(day).toLowerCase()}`)
        }
        const selRow = (x: { e: Epica; t: EpicaTask; i: number }) => {
          const key = planKey(x.e.id, x.t); const sel = dcSel.has(key)
          return (
            <div key={key} className="cd-fila" style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 10px', borderBottom: '1px solid rgba(15,35,64,0.05)', background: sel ? 'rgba(46,90,158,0.06)' : 'transparent' }}>
              <input type="checkbox" className="cd-chk" checked={sel} onChange={() => setDcSel(s => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n })} aria-label={`Seleccionar para mover: ${x.t.t}`} title="Seleccionar para mover" style={{ width: 16, height: 16, accentColor: '#2E5A9E', cursor: 'pointer', flexShrink: 0 }} />
              <span style={{ width: 7, height: 7, borderRadius: 99, background: x.e.color, flexShrink: 0 }} />
              <span {...clickable(() => setDcPeek({ eId: x.e.id, tid: x.t.id! }))} className="cd-click" title="Ver la actividad" style={{ flex: 1, minWidth: 0, fontSize: 13, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}>{x.t.t}</span>
              {fechaBtn(x.e, x.t.id!, x.t.plan || refDay, x.t.plan, x.t.t)}
            </div>
          )
        }
        return (
          <>
          <div {...fondo(() => setDayCloseOpen(false))} style={{ position: 'fixed', inset: 0, zIndex: 78, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '20px 16px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Cierre del día" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 1180, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
              <div style={{ height: 4, background: 'linear-gradient(90deg,#3E8E8E,#C2933A)' }} />
              <div style={{ padding: '18px 22px 22px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 16 }}>
                  <div>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 5 }}>Cierre del día</div>
                    <div className="serif" style={{ fontWeight: 600, fontSize: 24, lineHeight: 1, color: '#10233F' }}>{cap(new Date(refDay + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }))}</div>
                    {dayClosed[refDay]
                      ? <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 8, borderRadius: 99, padding: '3px 11px', background: 'rgba(46,110,110,0.12)', border: '1px solid rgba(46,110,110,0.35)', font: '800 11.5px var(--font-ui)', color: '#2E6E6E' }}>✓ Día cerrado{(() => { const dt = new Date(dayClosed[refDay]); return isNaN(dt.getTime()) ? '' : ` · ${dt.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}` })()}</div>
                      : (!refIsToday && <div style={{ marginTop: 6, fontSize: 11.5, color: '#B0522E', fontWeight: 700 }}>Este día quedó sin cerrar</div>)}
                    {refIsToday
                      ? (focus.workedTodayMin > 0 && (() => { const otherM = Math.max(0, focus.workedTodayMin - totalMin); return (
                          <div style={{ marginTop: 6, fontSize: 12.5, color: '#2E6E6E', fontWeight: 700 }}>⏱ {hmm(focus.workedTodayMin)} trabajadas hoy{otherM > 0 ? <span style={{ fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}> · {hmm(totalMin)} en tareas, {hmm(otherM)} general/rutinas</span> : null}</div>
                        ) })())
                      : (totalMin > 0 && <div style={{ marginTop: 6, fontSize: 12.5, color: '#2E6E6E', fontWeight: 700 }}>⏱ {hmm(totalMin)} de trabajo registrado ese día</div>)}
                    {refIsToday
                      ? (focus.breakTodayMin > 0 && <div style={{ marginTop: 3, fontSize: 12.5, color: '#2E6E5A', fontWeight: 700 }}>☕ {hmm(focus.breakTodayMin)} de break hoy</div>)
                      : (breakMinDay > 0 && <div style={{ marginTop: 3, fontSize: 12.5, color: '#2E6E5A', fontWeight: 700 }}>☕ {hmm(breakMinDay)} de break ese día</div>)}
                  </div>
                  <button type="button" className="cd-x" aria-label="Cerrar el cierre del día" onClick={() => setDayCloseOpen(false)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
                  {stat('✓', fDone.length, 'terminadas', '#2E6E6E')}
                  {stat('◐', fOpen.length, 'sin terminar', '#A87A2C')}
                  {stat('○', fUntouched.length, 'sin tocar', 'rgba(20,35,61,0.55)')}
                </div>
                {/* FILTRO POR ÉPICA: ver solo las tareas/rutinas de una épica ese día. */}
                {dayEpics.length > 1 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
                    <button type="button" className="cd-btn" aria-pressed={dcEpic === 'todas'} onClick={() => setDcEpic('todas')} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 12px', font: '700 11.5px var(--font-ui)', border: dcEpic === 'todas' ? 'none' : '1px solid rgba(15,35,64,0.14)', background: dcEpic === 'todas' ? '#16365F' : '#fff', color: dcEpic === 'todas' ? '#fff' : 'rgba(20,35,61,0.6)' }}>Todas</button>
                    {dayEpics.map(e => (
                      <button type="button" className="cd-btn" aria-pressed={dcEpic === e.id} key={e.id} onClick={() => setDcEpic(e.id)} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 12px', font: '700 11.5px var(--font-ui)', border: dcEpic === e.id ? 'none' : '1px solid rgba(15,35,64,0.14)', background: dcEpic === e.id ? e.color : '#fff', color: dcEpic === e.id ? '#fff' : 'rgba(20,35,61,0.6)', display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 7, height: 7, borderRadius: 99, background: dcEpic === e.id ? '#fff' : e.color }} />{e.name}</button>
                    ))}
                  </div>
                )}
                {/* Cuerpo en 2 columnas: IZQ listas con checkbox (marcar/desmarcar) · DER introspección (% por actividad) + comentario. */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginTop: 18, alignItems: 'flex-start' }}>
                  <div style={{ flex: '1 1 360px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {fRoutines.length > 0 && (
                      <SeccionPlegable id="cierre.rutinas" nombre="Rutinas del día" titulo="Rutinas del día" extra={<span style={{ fontSize: 10.5, fontWeight: 700, color: '#2E6E6E' }}>{fRoutines.filter(r => r.done).length}/{fRoutines.length} hechas</span>}>
                        {box(fRoutines.map(routineRow))}
                        <div style={{ marginTop: 5, fontSize: 10.5, color: 'rgba(20,35,61,0.45)' }}>{refIsToday ? 'Marca o desmarca lo que hiciste hoy.' : 'Marca o desmarca lo que hiciste ese día.'}</div>
                      </SeccionPlegable>
                    )}
                    {generalRowsF.length > 0 && (
                      <SeccionPlegable id="cierre.general" nombre="General" titulo="General" extra={<span style={{ fontSize: 10.5, fontWeight: 700, color: '#5B6B7A' }}>⏱ {hmm(generalRowsF.reduce((s, o) => s + o.min, 0))}</span>}>
                        {box(generalRowsF.map((o, k) => (
                          <div key={o.name + k} {...clickable(() => { void openOtherBlock(o.name) })} className="cd-click" title="Describir qué hiciste" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 11px', cursor: 'pointer', borderBottom: k < generalRowsF.length - 1 ? '1px solid rgba(15,35,64,0.05)' : 'none' }}>
                            <span style={{ width: 7, height: 7, borderRadius: 99, background: '#94A3B8', flexShrink: 0 }} />
                            <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.name}</span>
                            <span style={{ fontSize: 10.5, fontWeight: 800, color: '#2E6E6E', flexShrink: 0 }}>⏱ {hmm(o.min)}</span>
                            <span style={{ fontSize: 15, color: 'rgba(20,35,61,0.3)', flexShrink: 0 }}>›</span>
                          </div>
                        )))}
                        <div style={{ marginTop: 5, fontSize: 10.5, color: 'rgba(20,35,61,0.45)' }}>Toca una fila para anotar qué hiciste (se guarda en la tarea «General»).</div>
                      </SeccionPlegable>
                    )}
                    {fDone.length > 0 && (<SeccionPlegable id="cierre.terminadas" nombre="Terminadas" titulo="✓ Terminadas" extra={<span style={{ fontSize: 10.5, fontWeight: 700, color: '#2E6E6E' }}>{fDone.length}</span>}>{box(fDone.map(taskRow))}</SeccionPlegable>)}
                    {fOpen.length > 0 && (<SeccionPlegable id="cierre.avanzaste" nombre="Avanzaste pero no cerraste" titulo="◐ Avanzaste pero no cerraste" extra={<span style={{ fontSize: 10.5, fontWeight: 700, color: '#A87A2C' }}>{fOpen.length}</span>}>{box(fOpen.map(taskRow))}</SeccionPlegable>)}
                    {schedNWF.length > 0 && (
                      <SeccionPlegable id="cierre.agendaste" nombre="Agendaste pero no trabajaste" titulo="📅 Agendaste pero no trabajaste" extra={<span style={{ fontSize: 10.5, fontWeight: 700, color: '#B0522E' }}>{schedNWF.length}</span>}>
                        {box(schedNWF.map(x => {
                          const ref = cmpTaskById.get(x.taskId)
                          return (
                            <div key={'snw:' + x.taskId} className="cd-fila" style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 10px', borderBottom: '1px solid rgba(15,35,64,0.05)' }}>
                              <span style={{ width: 7, height: 7, borderRadius: 99, background: ref?.e.color || '#B0522E', flexShrink: 0 }} />
                              <span {...clickable(() => { if (ref) setDcPeek({ eId: ref.e.id, tid: x.taskId }) })} className="cd-click" title="Ver la tarea" style={{ flex: 1, minWidth: 0, fontSize: 13, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}>{x.name}</span>
                              <span title="Tiempo que agendaste y no trabajaste" style={{ fontSize: 10.5, fontWeight: 800, color: '#B0522E', flexShrink: 0 }}>⏱ {hmm(x.min)} sin trabajar</span>
                              {ref && fechaBtn(ref.e, x.taskId, ref.t.plan || refDay, ref.t.plan, x.name)}
                            </div>
                          )
                        }))}
                        <div style={{ marginTop: 5, fontSize: 10.5, color: 'rgba(20,35,61,0.45)' }}>Las agendaste en el Planificador pero no les registraste tiempo.</div>
                      </SeccionPlegable>
                    )}
                    {fUntouched.length > 0 && (
                      <SeccionPlegable id="cierre.sintocar" nombre="Sin tocar" titulo={refIsToday ? '○ No las tocaste hoy' : '○ Sin tocar'} extra={<span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{fUntouched.length}</span>} extraAbierta={(
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <button type="button" className="cd-btn" onClick={() => setDcSel(s => s.size >= fUntouched.length ? new Set() : new Set(fUntouched.map(x => planKey(x.e.id, x.t))))} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--font-ui)', color: 'rgba(20,35,61,0.5)' }}>{dcSel.size >= fUntouched.length && fUntouched.length ? 'quitar selección' : 'elegir todas'}</button>
                            {fUntouched.length > 8 && <button type="button" className="cd-btn" onClick={() => setDcShowAll(v => !v)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--font-ui)', color: '#2E5A9E' }}>{dcShowAll ? 'ver menos ▴' : `ver todas (${fUntouched.length}) ▾`}</button>}
                          </div>
                        )}>
                        {dcSel.size > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '8px 10px', marginBottom: 8, borderRadius: 10, background: 'rgba(46,90,158,0.08)', border: '1px solid rgba(46,90,158,0.22)' }}>
                            <span style={{ fontSize: 11.5, fontWeight: 800, color: '#2E5A9E' }}>{dcSel.size} {dcSel.size === 1 ? 'seleccionada' : 'seleccionadas'}</span>
                            <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>mover a</span>
                            {Array.from({ length: 5 }, (_, k) => addDays(today, k + (refIsToday ? 1 : 0))).map(d => {
                              const lbl = d === today ? 'Hoy' : d === addDays(today, 1) ? 'Mañana' : cap(new Date(d + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short' }).replace('.', '')) + ' ' + dayNum(d)
                              return <button type="button" className="cd-btn" key={d} onClick={() => moveSel(d)} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 10px', font: '700 11px var(--font-ui)', border: '1px solid rgba(46,90,158,0.3)', background: '#fff', color: '#2E5A9E' }}>{lbl}</button>
                            })}
                            <button type="button" className="cd-btn" onClick={() => { const msgs: string[] = []; patchTasksByEpic(dcSelRefs(), t => { const m = applyTaskStatus(t, 'Terminada'); if (m) msgs.push(m) }); setDcSel(new Set()); if (msgs.length) showToast(msgs[msgs.length - 1]) }} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 10px', font: '700 11px var(--font-ui)', border: 'none', background: '#2E6E6E', color: '#fff' }}>✓ Terminar</button>
                            <button type="button" className="cd-btn" onClick={() => setDcSel(new Set())} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '600 11px var(--font-ui)', color: 'rgba(20,35,61,0.5)' }}>Limpiar</button>
                          </div>
                        )}
                        {box((dcShowAll ? fUntouched : fUntouched.slice(0, 8)).map(selRow))}
                      </SeccionPlegable>
                    )}
                    {fDone.length === 0 && fOpen.length === 0 && fUntouched.length === 0 && fRoutines.length === 0 && generalRowsF.length === 0 && <div style={{ fontSize: 13, color: 'rgba(20,35,61,0.5)', textAlign: 'center', padding: '10px 0' }}>Sin actividades este día.</div>}
                  </div>
                  <div style={{ flex: '1 1 280px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {plannedMin > 0 && (
                      <SeccionPlegable id="cierre.planeado" nombre="Planeado vs trabajado" titulo="🎯 Planeado vs trabajado" extraAbierta={<button type="button" className="cd-btn" onClick={() => setDcCompare(true)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--font-ui)', color: '#2E5A9E' }}>ver detalle ▸</button>}>
                        <div style={{ borderRadius: 12, border: '1px solid rgba(15,35,64,0.09)', padding: '12px 14px', background: '#FBFAF6' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                            <div><div className="serif" style={{ fontSize: 22, color: '#2E6E6E', lineHeight: 1 }}>{hmm(realTaskMin)}</div><div style={{ fontSize: 10, color: 'rgba(20,35,61,0.5)' }}>trabajado</div></div>
                            <div style={{ fontSize: 18, color: 'rgba(15,35,64,0.25)' }}>/</div>
                            <div style={{ textAlign: 'right' }}><div className="serif" style={{ fontSize: 22, color: '#A87A2C', lineHeight: 1 }}>{hmm(plannedMin)}</div><div style={{ fontSize: 10, color: 'rgba(20,35,61,0.5)' }}>agendado</div></div>
                          </div>
                          <div style={{ height: 8, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}><div style={{ width: `${Math.min(100, planPct)}%`, height: '100%', background: planPct >= 100 ? '#2E6E6E' : planPct >= 60 ? '#C2933A' : '#B0522E' }} /></div>
                          <div style={{ marginTop: 5, fontSize: 11, color: 'rgba(20,35,61,0.55)', fontWeight: 600 }}>{planPct}% de lo que agendaste{realTaskMin >= plannedMin ? ' · ✓ cumpliste' : ` · faltan ${hmm(Math.max(0, plannedMin - realTaskMin))}`}</div>
                          <div style={{ marginTop: 3, fontSize: 10, color: 'rgba(20,35,61,0.4)' }}>Agendado = los bloques que pusiste en el Planificador de la página Tiempo.</div>
                        </div>
                      </SeccionPlegable>
                    )}
                    <SeccionPlegable id="cierre.tiempo" nombre="Tu día en tiempo" titulo="⏱ Tu día en tiempo" extra={bdTotal > 0 ? <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{hmm(bdTotal)}</span> : undefined}>
                      {breakdown.length > 0 ? (
                        <div style={{ borderRadius: 12, border: '1px solid rgba(15,35,64,0.09)', padding: '12px 13px', background: '#FBFAF6' }}>
                          {breakdown.map((b, k) => { const pct = bdTotal > 0 ? Math.round(b.min / bdTotal * 100) : 0; return (
                            <div key={b.name + k} style={{ marginBottom: k < breakdown.length - 1 ? 9 : 0 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11.5, marginBottom: 3 }}>
                                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#16365F' }}>{b.name}</span>
                                <span style={{ flexShrink: 0, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{pct}% · {hmm(b.min)}</span>
                              </div>
                              <div style={{ height: 7, borderRadius: 99, background: 'rgba(15,35,64,0.07)', overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: b.color }} /></div>
                            </div>
                          )})}
                        </div>
                      ) : <div style={{ fontSize: 12, color: 'rgba(20,35,61,0.45)', padding: '8px 2px' }}>Aún no hay tiempo registrado este día. Regístralo en la página Tiempo para ver el desglose.</div>}
                    </SeccionPlegable>
                    {doneSubs.length > 0 && (
                      <SeccionPlegable id="cierre.subtareas" nombre="Subtareas que terminaste" titulo="✓ Subtareas que terminaste" extra={<span style={{ fontSize: 10.5, fontWeight: 700, color: '#2E6E6E' }}>{doneSubs.length}</span>} extraAbierta={doneSubs.length > 4 ? <button type="button" className="cd-btn" onClick={() => setDcSubsAll(v => !v)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--font-ui)', color: '#2E5A9E' }}>{dcSubsAll ? 'ver menos ▴' : 'ver todas ▾'}</button> : undefined}>
                        <div style={{ borderRadius: 12, border: '1px solid rgba(15,35,64,0.09)', overflow: 'hidden' }}>
                          {(dcSubsAll ? doneSubs : doneSubs.slice(0, 4)).map((s, k, arr) => (
                            <div key={k} {...clickable(() => setDcPeek({ eId: s.eId, tid: s.tid }))} className="cd-click" title="Ver la actividad" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 11px', cursor: 'pointer', borderBottom: k < arr.length - 1 ? '1px solid rgba(15,35,64,0.05)' : 'none' }}>
                              <span style={{ color: '#2E6E6E', fontSize: 12, flexShrink: 0 }}>✓</span>
                              <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.sub}<span style={{ color: 'rgba(20,35,61,0.4)' }}> · {s.task}</span></span>
                              <span style={{ width: 7, height: 7, borderRadius: 99, background: s.color, flexShrink: 0 }} />
                            </div>
                          ))}
                        </div>
                      </SeccionPlegable>
                    )}
                    {(() => { const sc = dayScores[refDay] ?? null; const scColor = sc == null ? '#94A3B8' : sc < 4 ? '#B0522E' : sc < 7 ? '#C2933A' : '#2E6E6E'; return (
                      <SeccionPlegable id="cierre.calificacion" nombre="Qué tan productivo fue" titulo="⭐ Qué tan productivo fue" extra={sc != null ? <span style={{ fontSize: 10.5, fontWeight: 700, color: scColor }}>{sc.toFixed(1)}/10</span> : undefined} extraAbierta={sc != null ? <button type="button" className="cd-btn" onClick={() => setDayScore(refDay, null)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--font-ui)', color: 'rgba(20,35,61,0.45)' }}>quitar</button> : undefined}>
                        <div style={{ borderRadius: 12, border: '1px solid rgba(15,35,64,0.09)', padding: '12px 14px', background: '#FBFAF6' }}>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
                            <span className="serif" style={{ fontSize: 34, lineHeight: .9, fontWeight: 600, color: scColor }}>{sc == null ? '—' : sc.toFixed(1)}</span>
                            <span style={{ fontSize: 13, color: 'rgba(20,35,61,0.5)', fontWeight: 600 }}>/ 10</span>
                          </div>
                          <input type="range" className="cd-rango" aria-label="Qué tan productivo fue el día, de 1 a 10" aria-valuetext={sc == null ? 'sin calificar' : `${sc.toFixed(1)} de 10`} min={1} max={10} step={0.1} value={sc ?? 5} onChange={e => setDayScore(refDay, Number(e.target.value))} style={{ width: '100%', accentColor: scColor, cursor: 'pointer' }} />
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, color: 'rgba(20,35,61,0.4)', marginTop: 2 }}><span>1</span><span>5</span><span>10</span></div>
                        </div>
                      </SeccionPlegable>
                    ) })()}
                    <SeccionPlegable id="cierre.comentario" nombre="Comentario del día" titulo="✍️ Comentario del día" extra={dayNotes[refDay] ? <span aria-hidden="true" style={{ fontSize: 10.5, fontWeight: 700, color: '#2E6E6E' }}>escrito</span> : undefined}>
                      <textarea aria-label="Comentario del día" value={dayNotes[refDay] || ''} onChange={e => setDayNote(refDay, e.target.value)} placeholder="¿Cómo te fue hoy? Lo importante, qué quedó pendiente, cómo te sentiste…"
                        style={{ width: '100%', minHeight: 120, resize: 'vertical', boxSizing: 'border-box', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 12, padding: '10px 12px', font: '400 13px/1.5 var(--font-ui)', color: '#16365F', background: '#FBFAF6', outline: 'none' }} />
                    </SeccionPlegable>
                  </div>
                </div>
                {/* ARRASTRE: pendientes de días anteriores que no cerraste. Reasígnalas de un toque. */}
                {arrastradas.length > 0 && (
                  <div style={{ marginTop: 18, borderRadius: 12, background: 'rgba(176,82,46,0.05)', border: '1px solid rgba(176,82,46,0.25)', padding: '11px 13px' }}>
                    <SeccionPlegable id="cierre.arrastre" nombre="Arrastre de días anteriores" titulo={`⏳ Arrastre de días anteriores · mover ${arrastradas.length} a…`} estiloTitulo={{ letterSpacing: '.1em', color: '#B0522E' }} margen={8}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {Array.from({ length: 8 }, (_, k) => addDays(today, k)).map(d => {
                        const isTd = d === today
                        const lbl = isTd ? 'Hoy' : d === addDays(today, 1) ? 'Mañana' : cap(new Date(d + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short' }).replace('.', '')) + ' ' + dayNum(d)
                        return <button type="button" className="cd-btn" key={d} onClick={() => moveArrastradasTo(d)} style={{ cursor: 'pointer', borderRadius: 9, padding: '8px 12px', font: '700 12px var(--font-ui)', border: isTd ? 'none' : '1px solid rgba(176,82,46,0.3)', background: isTd ? 'linear-gradient(135deg,#c9713f,#B0522E)' : '#fff', color: isTd ? '#fff' : '#B0522E' }}>{lbl}</button>
                      })}
                    </div>
                    </SeccionPlegable>
                  </div>
                )}
                {/* FOOTER: botón para cerrar el día. Si hay pendientes, pregunta a qué día moverlas TODAS. */}
                <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid rgba(15,35,64,0.08)' }}>
                  {!dcClose ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.6)', fontWeight: 600 }}>{planPend.length > 0 ? `${planPend.length} ${planPend.length === 1 ? 'pendiente' : 'pendientes'} sin cerrar` : 'Cerraste todo ✦'}</span>
                      <button type="button" onClick={() => { if (planPend.length > 0) setDcClose(true); else { markDayClosed(refDay, true, schedNW); celebrateClose(); setDayCloseOpen(false) } }} style={{ cursor: 'pointer', border: 'none', borderRadius: 11, padding: '11px 20px', font: '800 13.5px var(--font-ui)', background: 'linear-gradient(135deg,#3E8E8E,#2E6E6E)', color: '#fff', boxShadow: '0 8px 20px -8px rgba(46,110,110,.6)' }}>{dayClosed[refDay] ? '✓ Cerrar de nuevo' : '✓ Cerrar el día'}</button>
                    </div>
                  ) : (
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#10233F', marginBottom: 8 }}>¿Mover {planPend.length === 1 ? 'la pendiente' : `las ${planPend.length} pendientes`} a otro día?</div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {Array.from({ length: 8 }, (_, k) => addDays(today, k + (refIsToday ? 1 : 0))).map(d => {
                          const first = d === addDays(today, refIsToday ? 1 : 0)
                          const lbl = d === today ? 'Hoy' : d === addDays(today, 1) ? 'Mañana' : cap(new Date(d + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short' }).replace('.', '')) + ' ' + dayNum(d)
                          return <button type="button" className="cd-btn" key={d} onClick={() => { moveTodayPendingTo(d); markDayClosed(refDay, true, schedNW); celebrateClose(); setDcClose(false) }} style={{ cursor: 'pointer', borderRadius: 9, padding: '8px 12px', font: '700 12px var(--font-ui)', border: first ? 'none' : '1px solid rgba(15,35,64,0.14)', background: first ? 'linear-gradient(135deg,#E7C56B,#C2933A)' : '#fff', color: first ? '#1B1305' : 'rgba(20,35,61,0.65)' }}>{lbl}</button>
                        })}
                      </div>
                      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                        <button type="button" className="cd-btn" onClick={() => { markDayClosed(refDay, true, schedNW); celebrateClose(); setDcClose(false); setDayCloseOpen(false) }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 12.5px var(--font-ui)', color: '#2E6E6E', padding: 0 }}>No mover · solo cerrar</button>
                        <button type="button" className="cd-btn" onClick={() => setDcClose(false)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '600 12.5px var(--font-ui)', color: 'rgba(20,35,61,0.5)', padding: 0 }}>Cancelar</button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
          {/* PEEK: popup ligero con la info de la tarea (sin salir del cierre). */}
          {dcPeek && (() => {
            const ref = findTask(dcPeek.eId, dcPeek.tid); if (!ref) return null
            const { e, t, i } = ref
            const subs = t.subtasks || []
            const subsDone = subs.filter(s => s.done).length
            const est = estMinOf({ estMin: t.estMin, difficulty: t.difficulty })
            const minOf = (arr: EpicaProgressEntry[] | undefined, day?: string) => (arr || []).filter(x => !day || x.d === day).reduce((s, x) => s + (typeof (x as { min?: number }).min === 'number' ? (x as { min?: number }).min! : 0), 0)
            const mins = minOf(t.progressLog, refDay), total = minOf(t.progressLog)
            return (
              <div {...fondo(() => setDcPeek(null))} style={{ position: 'fixed', inset: 0, zIndex: 79, background: 'rgba(10,22,42,0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 20px', overflow: 'auto' }}>
                <div role="dialog" aria-modal="true" aria-label="Info de la actividad" data-capa="dc-vistazo" onClick={ev => ev.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 440, background: '#fff', borderRadius: 16, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden', maxHeight: 'calc(100dvh - 48px)', display: 'flex', flexDirection: 'column' }}>
                  <div style={{ height: 4, background: e.color }} />
                  <div style={{ padding: '16px 18px', overflow: 'auto' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'rgba(20,35,61,0.55)', marginBottom: 4 }}><span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />{e.name}</div>
                        <div className="serif" style={{ fontWeight: 600, fontSize: 19, lineHeight: 1.15, color: '#10233F' }}>{t.t}</div>
                      </div>
                      <button type="button" className="cd-x" aria-label="Cerrar" onClick={() => setDcPeek(null)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 30, width: 30, color: 'rgba(20,35,61,0.55)', fontSize: 15, flexShrink: 0 }}>✕</button>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, borderRadius: 99, padding: '3px 9px', background: 'rgba(15,35,64,0.06)', color: '#16365F' }}>{t.status}</span>
                      {est > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, borderRadius: 99, padding: '3px 9px', background: 'rgba(194,147,58,0.14)', color: '#A87A2C' }}>~{Math.round(est / 60 * 10) / 10}h estimado</span>}
                      {mins > 0 && <span style={{ fontSize: 10.5, fontWeight: 800, borderRadius: 99, padding: '3px 9px', background: 'rgba(62,142,142,0.14)', color: '#2E6E6E' }}>⏱ {hmm(mins)} este día</span>}
                      {total > mins && <span style={{ fontSize: 10.5, fontWeight: 700, borderRadius: 99, padding: '3px 9px', background: 'rgba(15,35,64,0.05)', color: 'rgba(20,35,61,0.6)' }}>{hmm(total)} en total</span>}
                    </div>
                    {typeof t.progress === 'number' && t.progress > 0 && (
                      <div style={{ marginTop: 12 }}>
                        <div style={{ height: 7, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}><div style={{ width: `${Math.min(100, t.progress)}%`, height: '100%', background: e.color }} /></div>
                        <div style={{ marginTop: 3, fontSize: 10.5, color: 'rgba(20,35,61,0.5)', fontWeight: 700 }}>{Math.min(100, t.progress)}%</div>
                      </div>
                    )}
                    {!!(t.resumen && t.resumen.trim()) && <div style={{ marginTop: 12, fontSize: 12.5, color: 'rgba(20,35,61,0.7)', lineHeight: 1.5 }}>{t.resumen}</div>}
                    <div style={{ marginTop: 14 }}>
                      <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)', marginBottom: 6 }}>Subtareas{subs.length ? ` · ${subsDone}/${subs.length}` : ''}</div>
                      {subs.map((s, si) => (
                        <label key={s.id || si} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 2px', cursor: 'pointer' }}>
                          <input type="checkbox" className="cd-chk" checked={!!s.done} onChange={() => toggleSubtask(e, i, si)} style={{ width: 15, height: 15, accentColor: e.color, cursor: 'pointer' }} />
                          <span style={{ fontSize: 12.5, color: s.done ? 'rgba(20,35,61,0.4)' : '#16365F', textDecoration: s.done ? 'line-through' : 'none' }}>{s.t}</span>
                        </label>
                      ))}
                      <input enterKeyHint="done" aria-label="Agregar una subtarea (Enter para guardarla)" placeholder="+ agregar subtarea…  (Enter)" onKeyDown={ev => { if (ev.key === 'Enter') { const v = ev.currentTarget.value; if (v.trim()) { addSubtask(e, i, v); ev.currentTarget.value = '' } } }}
                        style={{ width: '100%', boxSizing: 'border-box', marginTop: 4, border: '1px dashed rgba(15,35,64,0.2)', borderRadius: 9, padding: '7px 10px', fontSize: 12.5, color: '#16365F', background: 'transparent', outline: 'none' }} />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16 }}>
                      <button type="button" className="cd-btn" onClick={() => { setDcPeek(null); setTaskView({ eId: e.id, tid: t.id! }) }} style={{ flex: 1, cursor: 'pointer', border: 'none', borderRadius: 10, padding: '10px 12px', font: '700 12.5px var(--font-ui)', background: 'linear-gradient(135deg,#2E5A9E,#16365F)', color: '#fff' }}>Abrir completa</button>
                      <button type="button" className="cd-btn" onClick={() => { setDcPeek(null); openTaskEdit(e.id, t.id!) }} style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 10, padding: '10px 12px', font: '700 12.5px var(--font-ui)', background: '#fff', color: '#16365F' }}>Editar</button>
                      <label title="Cambiar el día de esta actividad" className="cd-fecha" style={{ position: 'relative', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 40, height: 40, borderRadius: 10, border: '1px solid rgba(15,35,64,0.14)', background: '#fff', fontSize: 16, flexShrink: 0 }}>📅
                        <input type="date" defaultValue={t.plan || refDay} aria-label="Cambiar día" onChange={ev => { const d = ev.target.value; if (d && d !== t.plan) { planTaskToDay(e, i, d, { toast: true }); setDcPeek(null) } }} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%', border: 'none', padding: 0 }} />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            )
          })()}
          {/* POPUP: planeado vs trabajado, detalle por tarea del día. */}
          {dcCompare && (() => {
            const over = cmpRows.filter(r => r.est > 0 && r.real > r.est * 1.1).length
            return (
              <div {...fondo(() => setDcCompare(false))} style={{ position: 'fixed', inset: 0, zIndex: 82, background: 'rgba(10,22,42,0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '30px 20px', overflow: 'auto' }}>
                <div role="dialog" aria-modal="true" aria-label="Planeado vs trabajado" data-capa="dc-detalle" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 560, background: '#fff', borderRadius: 16, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
                  <div style={{ height: 4, background: 'linear-gradient(90deg,#3E8E8E,#C2933A)' }} />
                  <div style={{ padding: '18px 20px 20px' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
                      <div>
                        <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 4 }}>Planeado vs trabajado</div>
                        <div className="serif" style={{ fontSize: 21, color: '#10233F', lineHeight: 1 }}>{cap(new Date(refDay + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }))}</div>
                        <div style={{ marginTop: 6, fontSize: 12.5, color: 'rgba(20,35,61,0.6)' }}>Trabajaste <b style={{ color: '#2E6E6E' }}>{hmm(realTaskMin)}</b> de <b style={{ color: '#A87A2C' }}>{hmm(plannedMin)}</b> agendadas · <b>{planPct}%</b>{over > 0 ? ` · ${over} se pasaron` : ''}</div>
                        <div style={{ marginTop: 3, fontSize: 10.5, color: 'rgba(20,35,61,0.4)' }}>«Agendado» = los bloques que pusiste en el Planificador de la página Tiempo.</div>
                      </div>
                      <button type="button" className="cd-x" aria-label="Cerrar" onClick={() => setDcCompare(false)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 30, width: 30, color: 'rgba(20,35,61,0.55)', fontSize: 15 }}>✕</button>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {(() => {
                        const cmpRow = (key: string, name: string, color: string, est: number, real: number, done: boolean, onClick: (() => void) | null) => {
                          const pct = est > 0 ? Math.min(140, Math.round(real / est * 100)) : (real > 0 ? 100 : 0)
                          const tone = real === 0 ? 'rgba(20,35,61,0.35)' : (est > 0 && real > est * 1.1) ? '#B0522E' : done ? '#2E6E6E' : '#C2933A'
                          const status = est === 0 && real > 0 ? '＋ sin agendar' : real === 0 ? '○ no trabajada' : (est > 0 && real > est * 1.1) ? '⚠ se pasó' : done ? '✓ hecha' : '◐ en curso'
                          return (
                            <div key={key} onClick={onClick || undefined} title={onClick ? 'Ver la actividad' : undefined} style={{ cursor: onClick ? 'pointer' : 'default' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                                <span style={{ width: 7, height: 7, borderRadius: 99, background: color, flexShrink: 0 }} />
                                <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                                <span style={{ fontSize: 10.5, fontWeight: 700, color: tone, flexShrink: 0 }}>{hmm(real)} / {hmm(est)}</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <div style={{ flex: 1, height: 6, borderRadius: 99, background: 'rgba(15,35,64,0.07)', overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: tone }} /></div>
                                <span style={{ fontSize: 10, color: tone, fontWeight: 700, width: 88, textAlign: 'right', flexShrink: 0 }}>{status}</span>
                              </div>
                            </div>
                          )
                        }
                        return (<>
                          {cmpRows.map(r => cmpRow(r.t.id!, r.t.t, r.e.color, r.est, r.real, r.done, () => { setDcCompare(false); setDcPeek({ eId: r.e.id, tid: r.t.id! }) }))}
                          {showGenCmp && cmpRow('__gen', 'General / sin tarea', '#94A3B8', genSchedPlan, otherMinDay, true, null)}
                          {cmpRows.length === 0 && !showGenCmp && <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)', textAlign: 'center', padding: '8px 0' }}>No agendaste nada este día en el Planificador.</div>}
                        </>)
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            )
          })()}
          </>
        )
      })()}
  </>)

  return {
    setDayNote,
    setDayScore,
    markDayClosed,
    moveTodayPendingTo,
    moveArrastradasTo,
    ensureGeneralTask,
    openOtherBlock,
    renderCierreDia,
  }
}
