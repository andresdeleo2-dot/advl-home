'use client'

import { InsigniaTablero } from './FichaTablero'
import BreakButton from '@/components/BreakButton'
import CapturaDia, { type CapturaNueva, type NotaCaptura } from './CapturaDia'
import Link from 'next/link'
import { ARCHIVED, daysUntil, PRIO_RANK, relLong, clone, prioFromDue, Prio, Dif, difStyle, upsertProgressPct, todayISO, taskStyle, mondayISO, popoverStyle, prioStyle, PrioBars, addDays, DifDots, cap, relShort, dayNum, dueTone, fmtDue, repeatLabel, REPEAT_TONE, diasTrabajados, MULTIDIA_TONE, safeUrl, linkTarget, isObsidianUrl, GripIcon, monthWeekMondays, weekRangeLabel, spanLabel, addMonths, greeting, dateLabel, taskWeight, effCalFactor, ProgressRing, getRoutineWeek, weekdayAbbr, hexA } from './core'
import { cmpRoadmap, cmpFeature } from '@/lib/ordenRoadmap'
import { estMinOf, nextSort, type SortSpec } from './orden'
import { etiquetaFecha } from '@/lib/captura'
import { flushSync, createPortal } from 'react-dom'
import { goldBtn, FiltrosPlan } from './ui'
import { useAbierta, BotonPlegar } from './plegar'
import { SelectorEpica } from './ElegirEpica'
import { planKey, applyPlanStatus, relocateDayPlan, isMultiDay, dayPlanFor, doneOnDay, estMinForDay, difForDay, STRIP_BACK, STRIP_LEN } from './planDia'
import { type CSSProperties, useState, useRef, useMemo } from 'react'
import { type EpicaTask, type Epica } from '@/lib/supabase'
import { type FechaClave, fechasClaveVisibles, tonoFechaClave, plazoFechaClave, ICONO_FECHA_CLAVE, fechasClave } from '@/lib/hitos'
import { waitMeta, waitAgeDays, WAIT_NUDGE_DAYS, waitAgeLabel } from '@/lib/waiting'
import type { Dispatch, JSX, RefObject, SetStateAction } from 'react'
import type { EpicasDatos } from './useEpicas'
import type { AccionesTarea } from './useAccionesTarea'
import type { useFilasTarea } from './FilasTarea'
import type { useFocoEpicas } from './useFocoEpicas'
/* ─── Vista Enfoque de hoy (paso 4.4 del plan) ───
   Salió de EpicasDashboard.tsx el 2026-12-03 tal cual (paso 4 de docs/plan-partir-epicas.md).
   Recibe datos, acciones, filasTarea y el estado de pantalla que lee o cambia (ui); el estado que sólo usa esta pieza vive aquí. */

export type UiVistaHoy = {
  activeEpics: Epica[]
  arrastradas: { e: Epica; t: EpicaTask; i: number; }[]
  boardHideDone: boolean
  calibration: { factor: (d: string) => number; n: (d: string) => number; totalN: number; }
  calOpen: boolean
  dayCapacity: number
  dayEpica: string
  dayFeature: string
  dayIniciativa: string
  dayStripRef: RefObject<HTMLDivElement | null>
  dayTableEdit: boolean
  dayView: "lista" | "tabla"
  detShowRoutines: boolean
  fcOcultoDia: string
  fechasClaveDia: Map<string, FechaClave[]>
  focus: ReturnType<typeof useFocoEpicas>
  isCarried: (t: EpicaTask) => boolean
  isStuck: (t: EpicaTask) => boolean
  isToday: boolean
  mdDay: string
  movePick: { eId: string; tid: string; } | null
  orderSeq: string[]
  orderTapMode: boolean
  planCounts: Map<string, { total: number; done: number; }>
  planDone: { e: Epica; t: EpicaTask; i: number; }[]
  planFilter: "todas" | "avance" | "alta" | "vencidas" | "estancada" | "multidia" | "arrastre"
  planItems: { e: Epica; t: EpicaTask; i: number; }[]
  planMode: "dia" | "semana" | "ajuste" | "2sem" | "3sem" | "mes" | "resumen" | "detalle"
  planPend: { e: Epica; t: EpicaTask; i: number; }[]
  planSel: Set<string>
  planSort: "plan" | "prioridad" | "entrega" | "avance" | "epica" | "roadmap" | "feature"
  planTotal: number
  prioMenu: string | null
  renderPlanAjuste: () => JSX.Element
  renderPlanResumen: () => JSX.Element
  renderPlanSprint: (weekMondays: string[]) => JSX.Element
  renderPlanWeek: () => JSX.Element
  renderSprintAjuste: (weekMondays: string[]) => JSX.Element
  revisiones: Record<string, string>
  revEnCurso: boolean
  revOcultoDia: string
  rowMenu: string | null
  semanaRev: string
  setBoardHideDone: Dispatch<SetStateAction<boolean>>
  setCalMonth: Dispatch<SetStateAction<string>>
  setCalOpen: Dispatch<SetStateAction<boolean>>
  setDayCapacity: Dispatch<SetStateAction<number>>
  setDayCloseOpen: Dispatch<SetStateAction<boolean>>
  setDayEpica: Dispatch<SetStateAction<string>>
  setDayFeature: Dispatch<SetStateAction<string>>
  setDayIniciativa: Dispatch<SetStateAction<string>>
  setDayTableEdit: Dispatch<SetStateAction<boolean>>
  setDayView: Dispatch<SetStateAction<"lista" | "tabla">>
  setDetShowRoutines: Dispatch<SetStateAction<boolean>>
  setFcOcultoDia: Dispatch<SetStateAction<string>>
  setFeaturedId: Dispatch<SetStateAction<string | null>>
  setMdDay: Dispatch<SetStateAction<string>>
  setMovePick: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  setOrderSeq: Dispatch<SetStateAction<string[]>>
  setPickerOpen: Dispatch<SetStateAction<boolean>>
  setPlanFilter: Dispatch<SetStateAction<"todas" | "avance" | "alta" | "vencidas" | "estancada" | "multidia" | "arrastre">>
  setPlanMode: Dispatch<SetStateAction<"dia" | "semana" | "ajuste" | "2sem" | "3sem" | "mes" | "resumen" | "detalle">>
  setPlanSel: Dispatch<SetStateAction<Set<string>>>
  setPlanSort: Dispatch<SetStateAction<"plan" | "prioridad" | "entrega" | "avance" | "epica" | "roadmap" | "feature">>
  setPrioMenu: Dispatch<SetStateAction<string | null>>
  setRevOcultoDia: Dispatch<SetStateAction<string>>
  setRoutineStat: Dispatch<SetStateAction<{ eId: string; ri: number; } | null>>
  setRowMenu: Dispatch<SetStateAction<string | null>>
  setTaskView: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  setViewDate: Dispatch<SetStateAction<string>>
  setVistaOpen: Dispatch<SetStateAction<boolean>>
  setWeekCloseOpen: Dispatch<SetStateAction<boolean>>
  setWeekDif: Dispatch<SetStateAction<"todas" | Dif>>
  setWeekEpica: Dispatch<SetStateAction<string>>
  setWorkFilter: Dispatch<SetStateAction<"" | "plan" | "openworked" | "unworked">>
  stuckReason: (t: EpicaTask) => string | null
  taskDays: (t: EpicaTask) => string[]
  today: string
  viewDate: string
  vistaOpen: boolean
  weekClosed: Record<string, string>
  weekDif: "todas" | Dif
  weekEpica: string
  weekFeature: string
  weekSummary: { mon: string; sun: string; committed: { e: Epica; t: EpicaTask; i: number; }[]; closed: { e: Epica; t: EpicaTask; }[]; closedN: number; }
  workFilter: "" | "plan" | "openworked" | "unworked"
}

export function useVistaHoy(datos: EpicasDatos, acciones: AccionesTarea, filasTarea: ReturnType<typeof useFilasTarea>, ui: UiVistaHoy) {
  const { epics, epicsRef, featuresReady, iniciativaIdReady, loadEpics, patchEpic, remindReady, showToast, snapshot, undoToast } = datos
  const { applyComplete, diasCon, effWaitingSince, maxPlanOrderFor, patchObjetivo, planTaskToDay, setPriority, setTaskProgress, setTaskStatus, toggleDayPlanDone, waitingUpdates } = acciones
  const { addTaskInline, applyPlanOrder, cancelTapOrder, commitTapOrder, completeFromPlan, cycleDifficulty, fcDot, fcTitle, followUpWaiting, keyToTask, matchWeekIni, newTaskForDay, orderNum, orderTapToggle, passWork, removeFromPlan, renderDayTable, renderEpicaChips, renderFeatureFilterChipsInline, renderIniciativaFilterChipsInline, renderMasterDetail, renderMonthPopover, renderWorkFilters, rowTimeChip, rowWaitChip, setDifficultyVal, startTapOrder, togglePlanSel, uncompleteFromPlan } = filasTarea
  const { activeEpics, arrastradas, boardHideDone, calOpen, calibration, dayCapacity, dayEpica, dayFeature, dayIniciativa, dayStripRef, dayTableEdit, dayView, detShowRoutines, fcOcultoDia, fechasClaveDia, focus, isCarried, isStuck, isToday, mdDay, movePick, orderSeq, orderTapMode, planCounts, planDone, planFilter, planItems, planMode, planPend, planSel, planSort, planTotal, prioMenu, renderPlanAjuste, renderPlanResumen, renderPlanSprint, renderPlanWeek, renderSprintAjuste, revEnCurso, revOcultoDia, revisiones, rowMenu, semanaRev, setBoardHideDone, setCalMonth, setCalOpen, setDayCapacity, setDayCloseOpen, setDayEpica, setDayFeature, setDayIniciativa, setDayTableEdit, setDayView, setDetShowRoutines, setFcOcultoDia, setFeaturedId, setMdDay, setMovePick, setOrderSeq, setPickerOpen, setPlanFilter, setPlanMode, setPlanSel, setPlanSort, setPrioMenu, setRevOcultoDia, setRoutineStat, setRowMenu, setTaskView, setViewDate, setVistaOpen, setWeekCloseOpen, setWeekDif, setWeekEpica, setWorkFilter, stuckReason, taskDays, today, viewDate, vistaOpen, weekClosed, weekDif, weekEpica, weekFeature, weekSummary, workFilter } = ui
  const [menuRect, setMenuRect] = useState<DOMRect | null>(null)  // ancla del popover (⋯ o prioridad) abierto
  // Cada sección con título se pliega con el mismo botón y el navegador recuerda cómo quedó.
  const [doneOpen, alternarDone] = useAbierta('epicas.hoy.hechas.abierta.v1')
  const [rutinasAbierta, alternarRutinas] = useAbierta('epicas.hoy.rutinas.abierta.v1')
  const [recordAbierta, alternarRecord] = useAbierta('epicas.hoy.recordatorios.abierta.v1')
  const [trabajadasAbierta, alternarTrabajadas] = useAbierta('epicas.hoy.trabajadas.abierta.v1')
  const [subtareasAbierta, alternarSubtareas] = useAbierta('epicas.hoy.subtareas.abierta.v1')
  const [trabajasteAbierta, alternarTrabajaste] = useAbierta('epicas.hoy.trabajaste.abierta.v1')
  const [esperaAbierta, alternarEspera] = useAbierta('epicas.hoy.espera.abierta.v1')
  const [trabajoAbierto, alternarTrabajo] = useAbierta('epicas.hoy.trabajo.abierta.v1', false)   // renglón «Trabajo de hoy» (secundario)
  // Orden de la lista Detalle del Enfoque ("Todas las actividades") — INDEPENDIENTE de backlogSort
  // (son secciones distintas; si compartieran el mismo estado, ordenar en una movería la otra sin
  // que la hubieras tocado). 'manual' = el comportamiento de siempre (planOrder + tocar para ordenar).
  const [enfSort, setEnfSort] = useState<SortSpec>({ key: 'manual', dir: 'asc' })
  const [mdRange, setMdRange] = useState<'todas' | 'semana' | '2sem' | 'mes'>('todas')  // rango de fecha en Detalle/Agenda del Enfoque
  const [draggingKey, setDraggingKey] = useState<string | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const [planMoveDay, setPlanMoveDay] = useState('')               // date input de la barra de acciones
  const [hideYesterday, setHideYesterday] = useState(false)
  const [arrastreAbierto, alternarArrastre] = useAbierta('epicas.hoy.arrastre.abierta.v1', false)   // «De días anteriores» va plegado a una línea; se abre al tocarla
  const [fcAbierto, setFcAbierto] = useState<boolean | null>(null)   // fechas clave: null = solas (abiertas si hay alguna por venir; plegadas si todas ya vencieron)
  const [fcVerTodas, setFcVerTodas] = useState(false)    // banda de fechas clave: ver más de 3
  const [dragOverDay, setDragOverDay] = useState<string | null>(null)        // chip de la tira bajo el drag
  const calRef = useRef<HTMLDivElement>(null)
  const dragKeyRef = useRef<string | null>(null)
  const planListRef = useRef<HTMLDivElement>(null)
  /* "¿Qué hago ahora?": elige la MEJOR siguiente tarea del día (vencidas primero, luego prioridad,
     entrega y orden manual) y arranca el cronómetro de foco en ella. Cierra el ciclo elegir→hacer. */
  const pickNextNow = () => {
    const pool = planPend.length ? planPend
      : activeEpics.flatMap(e => (e.tasks || []).map((t, i) => ({ e, t, i }))).filter(x => x.t.plan === today && x.t.status !== 'Terminada' && x.t.status !== ARCHIVED)
    if (!pool.length) { showToast('No hay tareas pendientes para hoy', true); return }
    const overdue = (t: EpicaTask) => { const d = daysUntil(t.due); return d != null && d < 0 ? 0 : 1 }
    const pick = [...pool].sort((a, b) =>
      overdue(a.t) - overdue(b.t)
      || (PRIO_RANK[a.t.priority || 'media'] - PRIO_RANK[b.t.priority || 'media'])
      || (a.t.due || '9999-99').localeCompare(b.t.due || '9999-99')
      || ((a.t.planOrder ?? 1e9) - (b.t.planOrder ?? 1e9))
    )[0]
    // El "por qué" la eligió: vencida > prioridad alta > entrega cercana > primera del orden.
    const dl = daysUntil(pick.t.due)
    const why = (dl != null && dl < 0) ? `venció hace ${-dl}d` : pick.t.priority === 'alta' ? 'prioridad alta' : (dl != null && dl <= 3) ? `vence ${relLong(pick.t.due).toLowerCase()}` : 'es lo siguiente en tu orden'
    if (focus.begin({ name: pick.t.t, epicaId: pick.e.id, taskId: pick.t.id!, dur: estMinOf(pick.t) })) showToast(`▶ «${pick.t.t}» · ${why}`)
  }
  // Break/desestrés: área 'ocio' (NO 'trabajo') — el total del día ya excluye esa área, así que
  // nunca infla "trabajado hoy" aunque el cronómetro esté corriendo. minutes=0 → libre.
  const startBreak = (minutes: number) => { focus.begin({ name: 'Break · desestrés', area: 'ocio', dur: minutes }) }
  const ocultarAvisoRevision = (dia: string) => {
    setRevOcultoDia(dia)
    try { localStorage.setItem('epicas.revisionSemanalOculto.v1', dia) } catch { /* noop */ }
  }
  const ocultarFechasClave = (dia: string) => {
    setFcOcultoDia(dia)
    try { if (dia) localStorage.setItem('epicas.fechasClaveOculto.v1', dia); else localStorage.removeItem('epicas.fechasClaveOculto.v1') } catch { /* noop */ }
  }
  // De viernes a lunes, sin revisión registrada de esa semana, la vista Día lo recuerda en una línea.
  const revPendiente = [5, 6, 0, 1].includes(new Date(today + 'T00:00:00').getDay()) && !revisiones[semanaRev] && !weekClosed[semanaRev]
  const planPct = planTotal ? Math.round((planDone.length / planTotal) * 100) : 0
  const planAllDone = planTotal > 0 && planDone.length === planTotal
  // "🔔 En espera / Por revisar": bandeja PERSISTENTE, NO atada a un día. Una tarea marcada
  // 'Esperando' se queda aquí (en CUALQUIER día que abras) hasta que TÚ la quites ("ya llegó").
  // Antes se filtraba por el día del plan → al cambiar de día desaparecía. Por eso se saca aparte.
  const waitingAll = useMemo(() => {
    const arr: { e: Epica; t: EpicaTask; i: number }[] = []
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => { if (t.status === 'Esperando') arr.push({ e, t, i }) }))
    return arr.sort((a, b) => (a.t.waitingFor || 'zzz').localeCompare(b.t.waitingFor || 'zzz') || (a.t.plan || '').localeCompare(b.t.plan || ''))
  }, [activeEpics])
  // Actividad de HOY en CUALQUIER tarea: lo que TRABAJASTE (avance con fecha de hoy), CERRASTE hoy, o
  // marcaste hecho hoy en un "Día de trabajo" — aunque la tarea esté planeada para OTRO día. Así el
  // enfoque de hoy muestra "lo que hiciste hoy" aunque no tuvieras nada planeado para hoy.
  const activityToday = useMemo(() => {
    if (viewDate !== today) return [] as { e: Epica; t: EpicaTask; i: number; min: number; closed: boolean; dayDone: boolean }[]
    const out: { e: Epica; t: EpicaTask; i: number; min: number; closed: boolean; dayDone: boolean }[] = []
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
      if (t.status === ARCHIVED) return
      const logs = (t.progressLog || []).filter(x => x.d === today)
      const min = logs.reduce((s, x) => s + (typeof (x as { min?: number }).min === 'number' ? (x as { min?: number }).min! : 0), 0)
      const closed = t.status === 'Terminada' && t.doneAt === today
      const dayDone = !!dayPlanFor(t, today)?.done
      if (logs.length > 0 || closed || dayDone) out.push({ e, t, i, min, closed, dayDone })
    }))
    return out.sort((a, b) => (b.closed ? 1 : 0) - (a.closed ? 1 : 0) || b.min - a.min)
  }, [activeEpics, viewDate, today])
  const stripDays = useMemo(() => {
    const o = daysUntil(viewDate)
    const inBase = o != null && o >= -STRIP_BACK && o <= STRIP_LEN - STRIP_BACK - 1
    const start = inBase ? addDays(today, -STRIP_BACK) : addDays(viewDate, -STRIP_BACK)
    return Array.from({ length: STRIP_LEN }, (_, i) => addDays(start, i))
  }, [today, viewDate])
  // Banda de la vista Día (memo: con una sesión de foco activa el dashboard re-renderiza cada segundo).
  const fechasBanda = useMemo(() => fechasClave(activeEpics, viewDate, 3), [activeEpics, viewDate])
  const addToPlan = (e: Epica, i: number) => planTaskToDay(e, i, viewDate)
  // Keys de las filas REALMENTE visibles (en orden), leídas del DOM: así el reorden
  // respeta cualquier filtro activo (dayEpica/planFilter) en vez de usar planPend crudo.
  const visiblePlanKeys = () =>
    (Array.from(planListRef.current?.querySelectorAll('[data-plan-row]') || []) as HTMLElement[])
      .map(r => r.getAttribute('data-key') || '').filter(Boolean)
  const movePlan = (key: string, dir: 'up' | 'down') => {
    const vis = visiblePlanKeys()
    const vi = vis.indexOf(key)
    if (vi < 0) return
    const swapVi = dir === 'up' ? vi - 1 : vi + 1
    if (swapVi < 0 || swapVi >= vis.length) return
    const neighbor = vis[swapVi]
    const full = planPend.map(x => ({ e: x.e, i: x.i, key: planKey(x.e.id, x.t) }))
    const fi = full.findIndex(x => x.key === key); if (fi < 0) return
    const without = full.filter((_, idx) => idx !== fi)
    let insertAt = without.findIndex(x => x.key === neighbor); if (insertAt < 0) return
    if (dir === 'down') insertAt += 1
    const reordered = [...without.slice(0, insertAt), full[fi], ...without.slice(insertAt)]
    applyPlanOrder(reordered.map(x => ({ e: x.e, i: x.i })))
    setRowMenu(null)
  }
  const commitReorder = (key: string, destIndex: number) => {
    const vis = visiblePlanKeys()                    // orden visible (filtrado), del DOM
    const full = planPend.map(x => ({ e: x.e, i: x.i, key: planKey(x.e.id, x.t) }))
    const fi = full.findIndex(x => x.key === key); if (fi < 0) return
    const without = full.filter((_, idx) => idx !== fi)
    // destIndex está en la escala VISIBLE. Traducirlo al índice real en la lista completa:
    // insertar la tarea justo antes de la fila visible en destIndex (o tras la última).
    const anchor = destIndex < vis.length ? vis[destIndex] : null
    let insertAt: number
    if (anchor == null) {
      const lastVis = vis[vis.length - 1]
      const li = lastVis ? without.findIndex(x => x.key === lastVis) : -1
      insertAt = li < 0 ? without.length : li + 1
    } else {
      insertAt = without.findIndex(x => x.key === anchor)
      if (insertAt < 0) insertAt = without.length
    }
    const reordered = [...without.slice(0, insertAt), full[fi], ...without.slice(insertAt)]
    applyPlanOrder(reordered.map(x => ({ e: x.e, i: x.i })))
  }
  // Fija el orden mostrado (vista ordenada) como el orden manual del plan
  const commitPlanOrder = (list: { e: Epica; i: number }[]) => {
    applyPlanOrder(list.map(x => ({ e: x.e, i: x.i })))
    setPlanSort('plan')
    showToast('Orden fijado')
  }
  // Trae al plan de hoy TODAS las pendientes de días anteriores (reprograma plan=hoy).
  const bringOverdue = () => {
    let base = maxPlanOrderFor(today)
    const byEpic = new Map<string, { e: Epica; ids: string[] }>()
    arrastradas.forEach(x => { if (!x.t.id) return; if (!byEpic.has(x.e.id)) byEpic.set(x.e.id, { e: x.e, ids: [] }); byEpic.get(x.e.id)!.ids.push(x.t.id) })
    const snaps = snapshot([...byEpic.keys()])
    byEpic.forEach(({ e: e0, ids }) => {
      const e = epicsRef.current.find(x => x.id === e0.id) || e0   // la versión más reciente, no la del último pintado
      const tasks = clone(e.tasks)
      ids.forEach(id => {
        const i = tasks.findIndex(q => q.id === id)   // por id: el orden de la lista pudo cambiar desde el último pintado
        if (i < 0) return
        base += 1000; tasks[i].plan = today
        if (!tasks[i].priority) tasks[i].priority = prioFromDue(tasks[i].due)
        tasks[i].planOrder = base
        applyPlanStatus(tasks[i], today)   // igual que planTaskToDay: planear para hoy → "En curso"
      })
      patchEpic(e.id, { tasks })
    })
    undoToast(`${arrastradas.length} ${arrastradas.length === 1 ? 'pendiente traída' : 'pendientes traídas'} a hoy`, snaps)
  }
  const planSelGroup = () => {
    const m = new Map<string, number[]>()
    planSel.forEach(key => {
      const f = keyToTask(key); if (!f) return    // la tarea ya no existe: se ignora
      if (!m.has(f.e.id)) m.set(f.e.id, []); m.get(f.e.id)!.push(f.i)
    })
    return m
  }
  /** Aplica una mutación a toda la selección: un patch por épica tocada. */
  const planBulk = (mutate: (t: EpicaTask) => void, msg: string) => {
    const count = planSel.size
    const group = planSelGroup()
    const snaps = snapshot([...group.keys()])
    group.forEach((idxs, eId) => {
      const ep = epicsRef.current.find(e => e.id === eId); if (!ep) return
      const tasks = clone(ep.tasks)
      idxs.forEach(i => { if (tasks[i]) mutate(tasks[i]) })
      patchEpic(eId, { tasks })
    })
    undoToast(`${count} ${msg}`, snaps); setPlanSel(new Set())
  }
  const planBulkMove = (day: string) => {
    if (!day) return
    const count = planSel.size
    let base = maxPlanOrderFor(day)
    const group = planSelGroup()
    const snaps = snapshot([...group.keys()])
    group.forEach((idxs, eId) => {
      const ep = epicsRef.current.find(e => e.id === eId); if (!ep) return
      const tasks = clone(ep.tasks)
      idxs.forEach(i => {
        const t = tasks[i]; if (!t) return
        base += 1000
        t.plan = day
        if (!t.priority) t.priority = prioFromDue(t.due)
        t.planOrder = base
        relocateDayPlan(t, viewDate, day)   // lleva la sesión del día en vista (no la deja anclada al día anterior)
        applyPlanStatus(t, day)
      })
      patchEpic(eId, { tasks })
    })
    setPlanSel(new Set())
    undoToast(`${count} ${count === 1 ? 'movida' : 'movidas'} a ${relLong(day).toLowerCase()}`, snaps)
  }
  const planBulkDone = () => planBulk(t => { applyComplete(t) }, 'completadas')
  const planBulkRemove = () => planBulk(t => {
    delete t.plan; delete t.priority; delete t.planOrder; applyPlanStatus(t, '')
  }, 'quitadas del plan')
  const planBulkPrio = (p: Prio) => planBulk(t => { t.priority = p }, `· prioridad ${p}`)
  const planBulkDif = (d: Dif) => planBulk(t => { t.difficulty = d }, `· dificultad ${difStyle(d).label.toLowerCase()}`)
  const planBulkProgress = (v: number) => planBulk(t => {
    if (v > 0) { t.progress = v; upsertProgressPct(t, v) }
    else { delete t.progress; const log = (t.progressLog || []).filter(x => !(x.d === todayISO() && !x.note)); if (log.length) t.progressLog = log; else delete t.progressLog }
  }, `· avance ${v}%`)
  const planBulkStatus = (s: string) => planBulk(t => {
    if (s === 'Terminada') { applyComplete(t) }   // reprograma las recurrentes en vez de terminarlas
    else { t.status = s; delete t.doneAt; delete t.planPrev }
  }, `· ${taskStyle(s).label.toLowerCase()}`)
  // Mueve toda la selección a otra épica (una a una, preservando sus campos de plan)
  const planBulkEpica = (toEId: string) => {
    const toE = epicsRef.current.find(e => e.id === toEId); if (!toE) return
    const count = planSel.size
    const group = planSelGroup()
    const snaps = snapshot([...group.keys(), toEId])
    const moving: EpicaTask[] = []
    group.forEach((idxs, eId) => {
      if (eId === toEId) return
      const ep = epicsRef.current.find(e => e.id === eId); if (!ep) return
      const keep = clone(ep.tasks).filter((_, idx) => !idxs.includes(idx))
      const salen: string[] = []
      idxs.forEach(i => {
        if (!ep.tasks[i]) return
        // El Feature/Iniciativa es de la ÉPICA VIEJA (mismo criterio que moveTaskToEpica).
        const m = clone(ep.tasks[i])
        if (m.featureId) m.featureId = ''
        if (m.iniciativaId) m.iniciativaId = ''
        moving.push(m)
        if (m.id) salen.push(m.id)
      })
      patchEpic(eId, { tasks: keep }, { moved: salen })
    })
    if (moving.length) patchEpic(toEId, { tasks: [...clone(toE.tasks), ...moving] }).then(ok => { if (!ok) loadEpics() })
    undoToast(`${count} ${count === 1 ? 'movida' : 'movidas'} a ${toE.name}`, snaps); setPlanSel(new Set())
  }
  /* Drag por manija (pointer events; mouse + touch con setPointerCapture) */
  const computeDropIndex = (clientY: number) => {
    const rows = Array.from(planListRef.current?.querySelectorAll('[data-plan-row]') || []) as HTMLElement[]
    for (let idx = 0; idx < rows.length; idx++) {
      const r = rows[idx].getBoundingClientRect()
      if (clientY < r.top + r.height / 2) return idx
    }
    return rows.length
  }
  const onGripDown = (ev: React.PointerEvent, key: string) => {
    ev.preventDefault(); ev.stopPropagation()
    dragKeyRef.current = key
    setDraggingKey(key)
    try { (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId) } catch { /* noop */ }
  }
  const onGripMove = (ev: React.PointerEvent) => {
    if (!dragKeyRef.current) return
    // ¿el puntero está sobre un chip de la tira de días? → mover de día (no reordenar)
    const overEl = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null
    const over = overEl?.closest('[data-day]') as HTMLElement | null
    const day = over?.dataset.day ?? null
    setDragOverDay(day)
    setDropIndex(day && day !== viewDate ? null : computeDropIndex(ev.clientY))
  }
  const onGripUp = (ev: React.PointerEvent) => {
    const key = dragKeyRef.current
    if (!key) return
    const day = dragOverDay
    const di = computeDropIndex(ev.clientY)
    dragKeyRef.current = null
    setDraggingKey(null); setDropIndex(null); setDragOverDay(null)
    if (day && day !== viewDate) {
      // La key es `${eId}:${t.id}` (id = UUID), NO un índice. Resolver por keyToTask.
      const f = keyToTask(key)
      if (f) planTaskToDay(f.e, f.i, day, { toast: true })
    } else {
      commitReorder(key, di)
    }
  }
  // pointercancel (el navegador se lleva el puntero) libera el estado del drag SIN confirmar reorden
  const onGripCancel = () => {
    if (!dragKeyRef.current) return
    dragKeyRef.current = null
    setDraggingKey(null); setDropIndex(null); setDragOverDay(null)
  }
  // marca/desmarca HOY para una rutina (usado en "Rutinas de hoy" del enfoque), sin depender de routineWeek
  const toggleRoutineToday = (e: Epica, ri: number) => {
    const monday = mondayISO(todayISO())
    const di = (new Date(todayISO() + 'T00:00:00').getDay() + 6) % 7
    const routines = clone(e.routines)
    const r = routines[ri]
    if (!r.weeks) r.weeks = {}
    const wk = (r.weeks[monday] && r.weeks[monday].length === 7) ? r.weeks[monday] : [false, false, false, false, false, false, false]
    wk[di] = !wk[di]
    r.weeks[monday] = wk
    r.days = wk
    patchEpic(e.id, { routines })
  }
  /** Alta desde la captura rápida del Día. Devuelve el aviso para mostrarlo junto al input (en celular
   *  un toast queda tapado por el teclado): dónde quedó, el día si no es el que ves, y si un filtro la oculta. */
  const crearDesdeCaptura = (n: CapturaNueva, alFallar: () => void): NotaCaptura | null => {
    const id = addTaskInline(n.featureId || null, n.iniciativaId || null, n.titulo, { epicaId: n.epicaId, plan: n.plan, priority: n.priority, due: n.due, estMin: n.estMin, alFallar })
    if (!id) return null
    const ep = epicsRef.current.find(e => e.id === n.epicaId)
    const f = featuresReady.current ? ep?.features?.find(x => x.id === n.featureId) : undefined
    const ini = iniciativaIdReady.current ? f?.iniciativas?.find(x => x.id === n.iniciativaId) : undefined
    const otroDia = n.plan !== viewDate ? ` · ${etiquetaFecha(n.plan, today)}` : ''
    // Mismos filtros que la lista del Día (passF/passE/passWork/passFeat): si no los pasa, lo dice en vez de "desaparecer".
    let oculta = ''
    if (n.plan === viewDate) {
      const t: EpicaTask = { id, t: n.titulo, status: 'Por hacer', due: n.due || '', note: '', createdAt: today, plan: n.plan, priority: n.priority || 'media',
        ...(f ? { featureId: f.id } : {}), ...(ini ? { iniciativaId: ini.id } : {}) }
      const dl = daysUntil(t.due)
      const passF = planFilter === 'alta' ? t.priority === 'alta' : planFilter === 'vencidas' ? dl != null && dl < 0 : planFilter === 'avance' ? false : planFilter === 'estancada' ? isStuck(t) : planFilter === 'multidia' ? isMultiDay(t) : planFilter === 'arrastre' ? isCarried(t) : true
      const effEp = dayEpica !== 'todas' && planItems.some(x => x.e.id === dayEpica) ? dayEpica : 'todas'
      const passFeat = (effEp === 'todas' || dayFeature === 'todas' || (dayFeature === 'sin' ? !t.featureId : t.featureId === dayFeature))
        && (dayIniciativa === 'todas' || (dayIniciativa === 'sin' ? !t.iniciativaId : t.iniciativaId === dayIniciativa))
      const PF: Record<string, string> = { alta: 'Alta', vencidas: 'Vencidas', avance: 'Con avance', estancada: 'Estancadas', multidia: 'Varios días', arrastre: 'Anteriores' }
      const WF: Record<string, string> = { plan: 'Se trabajarán', openworked: 'Trabajadas · sin terminar', unworked: 'Sin trabajar' }
      oculta = !passF ? `«${PF[planFilter]}»` : !passWork(t, viewDate) ? `«${WF[workFilter]}»`
        : effEp !== 'todas' && n.epicaId !== effEp ? 'de épica' : !passFeat ? (dayIniciativa !== 'todas' ? 'de iniciativa' : 'de feature') : ''
    }
    return {
      msg: `Creada en ${[ep?.name, f?.t, ini?.nombre].filter(Boolean).join(' › ')}${otroDia}`,
      deshacer: () => {
        const cur = epicsRef.current.find(e => e.id === n.epicaId)
        if (cur?.tasks.some(t => t.id === id)) patchEpic(cur.id, { tasks: cur.tasks.filter(t => t.id !== id) })
      },
      ...(oculta ? { oculta, ver: () => { setPlanFilter('todas'); setWorkFilter(''); setDayEpica('todas'); setDayFeature('todas'); setDayIniciativa('todas') } } : {}),
    }
  }
  /** Banda de fechas clave (vista Día): marca un hito como logrado hoy, con Deshacer que restaura
   *  su estado previo tal cual (los undefined viajan como null y limpian la columna). */
  const marcarHitoLogrado = (fc: FechaClave) => {
    const cur = epicsRef.current.find(e => e.id === fc.epicaId)
    const prev = cur ? [...(cur.kpis || []), ...(cur.features || []).flatMap(f => f.kpis || [])].find(k => k.id === fc.id) : undefined
    if (!prev) return
    const hoy = todayISO()
    patchObjetivo(fc.epicaId, fc.id, { hitoEstado: 'logrado', fechaLogrado: hoy, done: true, doneAt: hoy })
    showToast(`⚑ Hito logrado: ${fc.titulo}`, false, {
      label: 'Deshacer',
      fn: () => patchObjetivo(fc.epicaId, fc.id, { hitoEstado: prev.hitoEstado, fechaLogrado: prev.fechaLogrado, done: prev.done, doneAt: prev.doneAt }),
    })
  }
  /** "+ Tarea" de una fecha clave: tarea de preparación planeada para `dia`, colgada de su
   *  feature/iniciativa, y abre su vistazo con el título seleccionado para renombrarla. */
  const crearTareaFechaClave = (fc: FechaClave, dia: string) => {
    const hoy = todayISO()
    // flushSync: el vistazo se monta dentro del mismo toque; sólo así iOS abre el teclado con el focus().
    const tid = flushSync(() => {
      const id = addTaskInline(fc.featureId || null, fc.kind === 'iniciativa' ? fc.id : null, `Preparar: ${fc.titulo}`, { epicaId: fc.epicaId, plan: dia < hoy ? hoy : dia, priority: fc.dias <= 1 ? 'alta' : 'media' })
      if (id) setTaskView({ eId: fc.epicaId, tid: id })
      return id
    })
    if (!tid) return
    const els = document.querySelectorAll<HTMLTextAreaElement>('textarea[aria-label="Título de la tarea"]')
    const el = els[els.length - 1]
    if (el) { el.focus(); el.setSelectionRange(0, el.value.length) }
  }
  // Estos tres eran componentes declarados dentro del render: su identidad de tipo cambiaba
  // en cada render, así que React desmontaba y remontaba el subárbol (se perdía el foco y se
  // re-animaba todo). Como funciones que devuelven JSX se reconcilian normalmente.
  const insLine = <div style={{ height: 2, background: '#C2933A', borderRadius: 99, margin: '3px 0' }} />
  const renderPrioPopover = ({ current, onPick }: { current?: Prio; onPick: (p: Prio) => void }) => createPortal(
    <div data-pop className="animate-fade" style={{ ...popoverStyle(menuRect, 152, 156), background: '#fff', border: '1px solid rgba(15,35,64,0.12)', borderRadius: 12, boxShadow: '0 20px 40px -20px rgba(8,18,36,.5)', padding: 6 }}>
      {(['alta', 'media', 'baja'] as Prio[]).map(p => {
        const ps = prioStyle(p); const on = (current || 'media') === p
        return (
          <button key={p} onClick={() => onPick(p)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 9, padding: '8px 9px', border: 'none', borderRadius: 8, cursor: 'pointer', background: on ? 'rgba(194,147,58,0.10)' : 'transparent', color: '#16365F', fontSize: 12.5, fontWeight: 600 }}>
            <PrioBars p={p} /> {ps.label}
            {on && <span style={{ marginLeft: 'auto', color: '#C2933A' }}>✓</span>}
          </button>
        )
      })}
    </div>,
    document.body
  )
  const renderRowMenu = ({ x, pos, total }: { x: { e: Epica; t: EpicaTask; i: number }; pos: number; total: number }) => {
    const { e, t, i } = x
    const key = planKey(e.id, t)
    const mi = (label: string, fn: () => void, disabled = false, danger = false) => (
      <button disabled={disabled} onClick={fn} style={{ width: '100%', textAlign: 'left', padding: '8px 10px', border: 'none', borderRadius: 8, cursor: disabled ? 'default' : 'pointer', background: 'transparent', color: disabled ? 'rgba(20,35,61,0.3)' : danger ? '#B0522E' : '#16365F', fontSize: 12.5, fontWeight: 600 }}>{label}</button>
    )
    return createPortal(
      <div data-pop className="animate-fade" style={{ ...popoverStyle(menuRect, 208, 470), background: '#fff', border: '1px solid rgba(15,35,64,0.12)', borderRadius: 12, boxShadow: '0 20px 40px -20px rgba(8,18,36,.5)', padding: 6 }}>
        {planSort === 'plan' && <>
          {mi('↑  Subir', () => movePlan(key, 'up'), pos === 0)}
          {mi('↓  Bajar', () => movePlan(key, 'down'), pos === total - 1)}
          <div style={{ height: 1, background: 'rgba(15,35,64,0.08)', margin: '5px 4px' }} />
        </>}
        <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', padding: '4px 10px 6px' }}>Mover a</div>
        {mi('→  Posponer a mañana', () => { planTaskToDay(e, i, addDays(viewDate, 1), { toast: true, fromDay: viewDate }); setRowMenu(null) })}
        {mi('Mover a otro día…', () => { setRowMenu(null); setCalMonth((e.tasks[i]?.plan || viewDate).slice(0, 7)); setMovePick({ eId: e.id, tid: t.id! }) })}
        <div style={{ height: 1, background: 'rgba(15,35,64,0.08)', margin: '5px 4px' }} />
        <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', padding: '4px 10px 6px' }}>Prioridad</div>
        <div style={{ display: 'flex', gap: 5, padding: '0 8px 4px' }}>
          {(['alta', 'media', 'baja'] as Prio[]).map(p => {
            const ps = prioStyle(p); const on = (x.t.priority || 'media') === p
            return <button key={p} onClick={() => setPriority(e, i, p)} title={ps.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '7px 0', border: on ? `1px solid ${ps.c}` : '1px solid rgba(15,35,64,0.12)', borderRadius: 8, background: on ? 'rgba(194,147,58,0.08)' : '#fff', cursor: 'pointer' }}><PrioBars p={p} /><span style={{ fontSize: 10, fontWeight: 700, color: on ? ps.c : 'rgba(20,35,61,0.5)' }}>{ps.label}</span></button>
          })}
        </div>
        <div style={{ height: 1, background: 'rgba(15,35,64,0.08)', margin: '5px 4px' }} />
        {/* Dificultad rápida */}
        <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', padding: '4px 10px 6px' }}>Dificultad</div>
        <div style={{ display: 'flex', gap: 5, padding: '0 8px 4px' }}>
          {(['facil', 'media', 'dificil'] as Dif[]).map(d => {
            const ds = difStyle(d); const on = t.difficulty === d
            return <button key={d} onClick={() => setDifficultyVal(e, i, on ? '' : d)} title={ds.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '7px 0', border: on ? `1px solid ${ds.c}` : '1px solid rgba(15,35,64,0.12)', borderRadius: 8, background: on ? ds.bg : '#fff', cursor: 'pointer' }}><DifDots d={d} size={10} /><span style={{ fontSize: 10, fontWeight: 700, color: on ? ds.c : 'rgba(20,35,61,0.5)' }}>{ds.label}</span></button>
          })}
        </div>
        <div style={{ height: 1, background: 'rgba(15,35,64,0.08)', margin: '5px 4px' }} />
        {/* Avance rápido */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 10px 6px' }}>
          <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>Avance</span>
          <span style={{ fontSize: 11, fontWeight: 800, color: '#A87A2C' }}>{t.progress ?? 0}%</span>
        </div>
        <div style={{ display: 'flex', gap: 4, padding: '0 8px 6px' }}>
          {[0, 25, 50, 75, 100].map(p => {
            const on = (t.progress ?? 0) === p
            return <button key={p} onClick={() => setTaskProgress(e, i, p)} style={{ flex: 1, padding: '6px 0', border: on ? '1px solid #A87A2C' : '1px solid rgba(15,35,64,0.12)', borderRadius: 7, background: on ? 'rgba(194,147,58,0.12)' : '#fff', color: on ? '#A87A2C' : 'rgba(20,35,61,0.55)', fontSize: 10.5, fontWeight: 700, cursor: 'pointer' }}>{p}</button>
          })}
        </div>
        <div style={{ height: 1, background: 'rgba(15,35,64,0.08)', margin: '5px 4px' }} />
        {mi(t.status === ARCHIVED ? '↩  Desarchivar' : '🗄  Archivar', () => { setTaskStatus(e, i, t.status === ARCHIVED ? 'Por hacer' : ARCHIVED); setRowMenu(null) })}
        {mi('Quitar del plan', () => removeFromPlan(e, i), false, true)}
      </div>,
      document.body
    )
  }
  // Tira de días (navegación) + botón de calendario
  const renderDayStrip = () => (
    <div style={{ marginTop: 16, display: 'flex', gap: 8, alignItems: 'stretch', position: 'relative' }}>
      <button data-pop onClick={() => { setCalOpen(v => !v); setCalMonth(viewDate.slice(0, 7)) }} aria-label="Elegir fecha" title="Elegir fecha"
        style={{ flexShrink: 0, width: 46, minWidth: 46, height: 62, borderRadius: 14, border: calOpen ? '1px solid rgba(194,147,58,0.5)' : '1px solid rgba(15,35,64,0.12)', background: calOpen ? 'rgba(194,147,58,0.10)' : '#fff', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#10233F" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
        <span style={{ font: '700 10px/1 var(--font-ui)', textTransform: 'uppercase', color: '#A87A2C' }}>{cap(new Date(viewDate + 'T00:00:00').toLocaleDateString('es-MX', { month: 'short' }).replace('.', ''))}</span>
      </button>
      {calOpen && (
        <div ref={calRef} data-pop style={{ position: 'absolute', top: 68, left: 0, zIndex: 55 }}>
          {renderMonthPopover(viewDate, iso => { setViewDate(iso); setCalMonth(iso.slice(0, 7)); setCalOpen(false) })}
        </div>
      )}
      <div ref={dayStripRef} className="plan-daystrip" style={{ display: 'flex', gap: 7, overflowX: 'auto', paddingBottom: 4, scrollSnapType: 'x proximity' }}>
        {stripDays.map(d => {
          const sel = d === viewDate
          const isT = d === today
          const c = planCounts.get(d)
          const allDone = !!c && c.done === c.total
          const over = dragOverDay === d && !sel
          const past = d < today
          const pend = c ? c.total - c.done : 0
          const pastPend = past && pend > 0            // día pasado con tareas sin terminar
          const lblColor = sel ? '#E7C56B' : isT ? '#A87A2C' : pastPend ? '#B0522E' : 'rgba(20,35,61,0.5)'
          const numColor = sel ? '#F3EFE6' : pastPend ? '#B0522E' : ((c && c.total > 0) || isT ? '#10233F' : 'rgba(16,35,64,0.4)')
          return (
            <button key={d} data-day={d} data-day-selected={sel || undefined} onClick={() => { setViewDate(d); setCalMonth(d.slice(0, 7)) }} className="plan-day" title={fcTitle(d)}
              style={{ position: 'relative', flexShrink: 0, minWidth: 58, height: 62, padding: '0 6px', borderRadius: 14, border: over ? '1.5px solid #C2933A' : sel ? '1px solid #10233F' : isT ? '1px solid rgba(194,147,58,0.45)' : pastPend ? '1px solid rgba(176,82,46,0.35)' : '1px solid rgba(15,35,64,0.10)', background: over ? 'rgba(194,147,58,0.12)' : sel ? '#10233F' : pastPend ? 'rgba(176,82,46,0.05)' : '#fff', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, scrollSnapAlign: 'start', opacity: past && !sel && !pastPend && !fechasClaveDia.has(d) ? 0.55 : 1, boxShadow: sel ? '0 8px 18px -10px rgba(15,35,64,.55)' : 'none' }}>
              <span className="plan-day-lbl" style={{ font: '700 10px/1 var(--font-ui)', textTransform: 'uppercase', letterSpacing: '.06em', color: lblColor }}>{relShort(d)}</span>
              <span className="serif plan-day-num" style={{ fontSize: 22, fontWeight: 600, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: numColor }}>{dayNum(d)}</span>
              {c && c.total > 0
                ? <span title={pastPend ? `${pend} sin terminar` : undefined} style={{ height: 16, padding: '0 6px', borderRadius: 99, display: 'flex', alignItems: 'center', font: '700 10px/1 var(--font-ui)', background: allDone ? (sel ? 'rgba(231,197,107,0.22)' : 'rgba(62,142,142,0.14)') : pastPend && !sel ? 'rgba(176,82,46,0.14)' : (sel ? 'rgba(255,255,255,0.16)' : 'rgba(194,147,58,0.14)'), color: allDone ? (sel ? '#E7C56B' : '#2E6E6E') : pastPend && !sel ? '#B0522E' : (sel ? '#F3EFE6' : '#A87A2C') }}>{allDone ? '✓' : pastPend ? pend : c.total}</span>
                : <span style={{ width: 3, height: 3, borderRadius: 99, background: sel ? 'rgba(255,255,255,0.3)' : 'rgba(15,35,64,0.16)' }} />}
              {fcDot(d, { position: 'absolute', top: 6, right: 6, boxShadow: `0 0 0 1.5px ${sel ? '#10233F' : '#fff'}` })}
            </button>
          )
        })}
      </div>
    </div>
  )
  const renderPlanRow = (x: { e: Epica; t: EpicaTask; i: number }, pos: number, noDrag = false, orderList?: { e: Epica; t: EpicaTask; i: number }[]) => {
    const { e, t, i } = x
    const key = planKey(e.id, t)
    const ps = prioStyle(t.priority)
    const dt = dueTone(t.due, false)
    const dragging = draggingKey === key
    const selected = planSel.has(key)
    return (
      <div key={key} data-plan-row data-key={key} className="plan-row"
        style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 6px', borderBottom: '1px solid rgba(15,35,64,0.06)', transition: 'background .18s, box-shadow .12s', borderRadius: dragging || selected ? 12 : 0, background: dragging ? '#FFFDF8' : selected ? 'rgba(16,35,64,0.045)' : 'transparent', boxShadow: dragging ? '0 18px 30px -18px rgba(15,35,64,0.45)' : 'none', opacity: draggingKey && !dragging ? 0.7 : 1 }}>
        <button onClick={() => togglePlanSel(key)} className="plan-sel" data-on={selected || undefined}
          aria-label={selected ? 'Quitar de la selección' : 'Seleccionar tarea'} title="Seleccionar (para acciones en lote)"
          style={{ flexShrink: 0, height: 20, width: 20, borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', border: selected ? 'none' : '1.5px solid rgba(15,35,64,0.25)', background: selected ? '#10233F' : '#fff', color: '#fff' }}>
          {selected && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}
        </button>
        {(() => { const dp = dayPlanFor(t, viewDate); const dayDone = doneOnDay(t, viewDate)
          return (
            <button onClick={ev => { if (ev.detail > 1) return; if (dp) toggleDayPlanDone(e, i, viewDate); else completeFromPlan(e, i) }} aria-label={dp ? 'Marcar trabajado este día' : 'Marcar terminada'} title={dp ? (dp.done ? 'Trabajado este día · clic para desmarcar' : 'Marcar: trabajé este día') : 'Marcar terminada'} className="plan-check"
              style={{ flexShrink: 0, height: 30, width: 30, borderRadius: 99, border: `1.5px solid ${dp && dayDone ? '#C2933A' : 'rgba(15,35,64,0.25)'}`, background: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: dp && dayDone ? '#C2933A' : 'transparent', transition: 'border-color .15s, color .15s' }}>
              {dp && dayDone ? <span style={{ fontSize: 15, lineHeight: 1 }}>◐</span> : <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}
            </button>
          )
        })()}
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexShrink: 0 }}>
          <span style={{ width: ps.accentW, height: 30, borderRadius: 99, background: ps.accent, flexShrink: 0 }} />
          {orderNum(key, pos, orderTapMode && !!orderList, true)}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          {pos === 0 && !orderTapMode && <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: '#A87A2C', marginBottom: 3 }}>Empieza aquí</div>}
          <div className="plan-title" onClick={() => { if (orderTapMode && orderList) orderTapToggle(key); else setTaskView({ eId: e.id, tid: t.id! }) }} title={orderTapMode && orderList ? 'Tócala en el orden que la harás' : 'Ver tarea'} style={{ fontSize: 15, fontWeight: 600, color: '#16365F', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}<InsigniaTablero origen={t.origen} /></div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 3 }}>
            <button onClick={() => setFeaturedId(e.id)} title={`Ver ${e.name}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, fontSize: 11, color: 'rgba(20,35,61,0.5)' }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />{e.name}
            </button>
            {t.featureId && (() => { const feat = (e.features || []).find(f => f.id === t.featureId); return feat ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: feat.color || '#5B6B86' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: feat.color || '#5B6B86' }} />{feat.t}</span> : null })()}
            {t.due && <span title={`Fecha de entrega · ${dt.label}`} style={{ padding: '2px 8px', borderRadius: 99, font: '700 10.5px var(--font-ui)', color: dt.c, background: dt.bg, border: `1px solid ${dt.border}` }}>{fmtDue(t.due)}</span>}
            {t.difficulty && (() => { const ds = difStyle(t.difficulty); return (
              <button onClick={ev => { ev.stopPropagation(); cycleDifficulty(e, i) }} title={`Dificultad: ${ds.label} · clic para cambiar`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 99, font: '700 10px var(--font-ui)', color: ds.c, background: ds.bg, border: `1px solid ${ds.border}`, cursor: 'pointer' }}><DifDots d={t.difficulty} size={10} />{ds.label}</button>
            )})()}
            {/* Chip de tiempo (claro y tocable · sin abrir la tarea). */}
            {rowTimeChip(key, e, i, t, viewDate)}
            {/* Chip "🔔 En espera / Por revisar" (marcar/quitar · elegir qué esperas). */}
            {rowWaitChip(key, e, i, t)}
            {/* Tarea estancada: reprogramada muchas veces o días sin avanzar. */}
            {(() => { const r = stuckReason(t); if (!r) return null; return (
              <span title={r} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 800, color: '#A15B2E', background: 'rgba(176,110,58,0.12)', border: '1px solid rgba(176,110,58,0.4)', borderRadius: 99, padding: '1px 8px' }}>🐌 estancada</span>
            )})()}
            {t.plan && t.plan < today && (
              <span title={`Se planeó para el ${fmtDue(t.plan)} y sigue pendiente`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 800, color: '#B0522E', background: 'rgba(176,82,46,0.10)', border: '1px solid rgba(176,82,46,0.4)', borderRadius: 99, padding: '1px 8px' }}>⏳ de días anteriores</span>
            )}
            {diasCon(t) >= 1 && (
              <span title={`Llevas ${diasCon(t)} día${diasCon(t) === 1 ? '' : 's'} con esta tarea${t.createdAt ? ` (creada el ${fmtDue(t.createdAt)})` : ''}`} style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>🕐 {diasCon(t)}d</span>
            )}
            {t.repeat && (
              <span title={`Se repite ${repeatLabel(t.repeat)}${t.repeatUntil ? ` hasta el ${fmtDue(t.repeatUntil)}` : ''}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, color: REPEAT_TONE.c, background: REPEAT_TONE.bg, border: `1px solid ${REPEAT_TONE.border}`, borderRadius: 99, padding: '1px 8px' }}>↻ {repeatLabel(t.repeat)}</span>
            )}
            {t.remindAt && (
              <span title={`Recordatorio: ${new Date(t.remindAt).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 700, color: '#7A6FB0', background: 'rgba(122,111,176,0.10)', border: '1px solid rgba(122,111,176,0.3)', borderRadius: 99, padding: '1px 7px' }}>🔔 {new Date(t.remindAt).toLocaleString('es-MX', { hour: '2-digit', minute: '2-digit' })}</span>
            )}
            {diasTrabajados(t) >= 2 && (
              <span title={`La has trabajado en ${diasTrabajados(t)} días distintos — no se resuelve de una sentada`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, color: MULTIDIA_TONE.c, background: MULTIDIA_TONE.bg, border: `1px solid ${MULTIDIA_TONE.border}`, borderRadius: 99, padding: '1px 8px' }}>⧗ {diasTrabajados(t)} días de trabajo</span>
            )}
            {(t.progressLog || []).some(x => x.d === viewDate) && <span title="Avanzaste en esta tarea este día" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 700, color: '#A87A2C', background: 'rgba(194,147,58,0.10)', border: '1px solid rgba(194,147,58,0.28)', borderRadius: 99, padding: '1px 7px' }}>✎ avancé</span>}
            {(() => { const m = (t.progressLog || []).filter(x => x.d === viewDate).reduce((s, x) => s + (typeof (x as { min?: number }).min === 'number' ? (x as { min?: number }).min! : 0), 0); if (m <= 0) return null; const hh = Math.floor(m / 60), mm = m % 60; return <span title="Tiempo que le pusiste este día (desde la sección Tiempo)" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 800, color: '#2E6E6E', background: 'rgba(62,142,142,0.12)', border: '1px solid rgba(62,142,142,0.3)', borderRadius: 99, padding: '1px 8px' }}>⏱ {hh ? hh + 'h ' : ''}{mm}m</span> })()}
            {t.subtasks && t.subtasks.length > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, color: t.subtasks.every(s => s.done) ? '#2E6E6E' : 'rgba(20,35,61,0.5)' }}>☑ {t.subtasks.filter(s => s.done).length}/{t.subtasks.length} · {Math.round((t.subtasks.filter(s => s.done).length / t.subtasks.length) * 100)}%</span>}
            {typeof t.progress === 'number' && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, width: 80 }}>
                <span style={{ flex: 1, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${t.progress}%`, height: '100%', background: e.color }} /></span>
                <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span>
              </span>
            )}
          </div>
          {t.subtasks && t.subtasks.some(s => !s.done) && (
            <div title="La subtarea que sigue" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 5, fontSize: 11, color: 'rgba(20,35,61,0.6)', minWidth: 0 }}>
              <span aria-hidden="true" style={{ flexShrink: 0, height: 9, width: 9, borderRadius: 3, border: '1.5px solid rgba(20,35,61,0.35)' }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><b style={{ fontWeight: 700, color: 'rgba(20,35,61,0.72)' }}>Sigue:</b> {t.subtasks.find(s => !s.done)!.t || 'subtarea'}</span>
            </div>
          )}
          {t.links && t.links.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 5 }}>
              {t.links.map((l, li) => (
                <a key={li} href={safeUrl(l.url)} target={linkTarget(l.url)} rel="noreferrer" onClick={ev => ev.stopPropagation()} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, fontWeight: 600, color: '#A87A2C', background: 'rgba(194,147,58,0.10)', border: '1px solid rgba(194,147,58,0.28)', borderRadius: 99, padding: '2px 8px' }}>{isObsidianUrl(l.url) ? '📓' : '🔗'} {l.label || l.url}</a>
              ))}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, position: 'relative' }}>
          {/* Arrancar el cronómetro de foco directo desde la fila (misma sesión que /tiempo) */}
          {focus.session?.taskId === t.id
            ? <span title="Sesión en curso con esta tarea" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, font: '800 10px var(--font-ui)', color: '#2E6E6E', background: 'rgba(62,142,142,0.12)', border: '1px solid rgba(62,142,142,0.35)', borderRadius: 99, padding: '4px 9px', whiteSpace: 'nowrap' }}><span style={{ width: 7, height: 7, borderRadius: 99, background: '#2E6E6E', boxShadow: '0 0 0 3px rgba(62,142,142,0.2)' }} />en curso</span>
            : <button onClick={ev => { ev.stopPropagation(); focus.begin({ name: t.t, epicaId: e.id, taskId: t.id!, dur: estMinOf(t) }) }} aria-label="Empezar con cronómetro" title="Empezar ahora con cronómetro (el tiempo se registra en esta tarea)"
                style={{ height: 30, width: 30, border: '1px solid rgba(194,147,58,0.4)', background: 'rgba(194,147,58,0.10)', borderRadius: 8, cursor: 'pointer', color: '#A87A2C', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, lineHeight: 1 }}>▶</button>}
          {/* Cambiar la fecha "Hacer" con calendario, SIN abrir la tarea */}
          <button data-pop onClick={ev => { ev.stopPropagation(); setMenuRect(ev.currentTarget.getBoundingClientRect()); setCalMonth((t.plan || viewDate).slice(0, 7)); setMovePick(movePick && movePick.tid === t.id ? null : { eId: e.id, tid: t.id! }); setRowMenu(null); setPrioMenu(null) }} aria-label="Cambiar fecha" title="Cambiar el día (calendario)" style={{ height: 30, width: 30, border: '1px solid rgba(15,35,64,0.10)', background: '#fff', borderRadius: 8, cursor: 'pointer', color: 'rgba(20,35,61,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, lineHeight: 1 }}>📅</button>
          <button data-pop onClick={ev => { ev.stopPropagation(); setMenuRect(ev.currentTarget.getBoundingClientRect()); setPrioMenu(prioMenu === key ? null : key); setRowMenu(null) }} title={`Prioridad: ${ps.label}`} style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 4, display: 'flex', alignItems: 'center' }}>
            <PrioBars p={t.priority} />
          </button>
          {prioMenu === key && renderPrioPopover({ current: t.priority, onPick: p => setPriority(e, i, p) })}
          {!noDrag && <span className="plan-grip" onPointerDown={ev => onGripDown(ev, key)} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripCancel} title="Arrastra para reordenar" style={{ color: 'rgba(20,35,61,0.55)', cursor: 'grab', touchAction: 'none', display: 'flex', alignItems: 'center' }}><GripIcon /></span>}
          <button data-pop onClick={ev => { ev.stopPropagation(); setMenuRect(ev.currentTarget.getBoundingClientRect()); setRowMenu(rowMenu === key ? null : key); setPrioMenu(null) }} aria-label="Más acciones" title="Más acciones" style={{ height: 30, width: 30, border: '1px solid rgba(15,35,64,0.10)', background: '#fff', borderRadius: 8, cursor: 'pointer', color: 'rgba(20,35,61,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, lineHeight: 1 }}>⋯</button>
          {rowMenu === key && renderRowMenu({ x, pos, total: planPend.length })}
        </div>
      </div>
    )
  }
  /** Fila COMPACTA para la sección "🔔 Por revisar · en espera" del Día: no es para trabajarla,
   *  sólo para checar si ya llegó lo que esperas. Título abre la tarea; el chip permite cambiar qué
   *  esperas o marcar "ya llegó" (la regresa a trabajable). */
  const renderWaitRow = (x: { e: Epica; t: EpicaTask; i: number }) => {
    const { e, t, i } = x
    const key = planKey(e.id, t)
    const wm = waitMeta(t.waitingFor)
    const age = waitAgeDays(effWaitingSince(t), today)   // días que llevas esperando (si se registró)
    const nudge = age != null && age >= WAIT_NUDGE_DAYS             // ya es mucho → resáltala como recordatorio
    const ageLbl = waitAgeLabel(age)
    const updates = waitingUpdates(t)
    return (
      <div key={key} className="ep-hoy-espera" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 11px', borderRadius: 12, border: `1px solid ${nudge ? 'rgba(176,82,46,0.45)' : 'rgba(194,147,58,0.3)'}`, background: nudge ? 'rgba(176,82,46,0.07)' : 'rgba(194,147,58,0.06)', borderLeft: `3px solid ${nudge ? '#B0522E' : '#C2933A'}` }}>
        <span style={{ flexShrink: 0, fontSize: 15, lineHeight: 1 }}>{wm.icon}</span>
        <div className="ep-hoy-espera-txt" style={{ flex: 1, minWidth: 0 }}>
          <div onClick={() => setTaskView({ eId: e.id, tid: t.id! })} title="Ver tarea" style={{ fontSize: 14, fontWeight: 600, color: '#16365F', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
            <button onClick={() => setFeaturedId(e.id)} title={`Ver ${e.name}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, fontSize: 11, color: 'rgba(20,35,61,0.5)' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />{e.name}</button>
            {t.waitingFor && <span style={{ fontSize: 11, fontWeight: 700, color: '#A87A2C' }}>esperas {wm.label.toLowerCase()}</span>}
            {ageLbl && <span title="Tiempo total que llevas esperando" style={{ fontSize: 10.5, fontWeight: 700, color: nudge ? '#B0522E' : 'rgba(20,35,61,0.5)' }}>· {ageLbl}</span>}
            {updates.length > 0 && <span title={`Última actualización: "${updates[updates.length - 1].text}"`} style={{ fontSize: 10.5, fontWeight: 700, color: '#2E6E6E' }}>· 📝 {updates.length === 1 ? 'hubo 1 actualización' : `hubo ${updates.length} actualizaciones`} · sigue esperando</span>}
            {t.due && <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>· {fmtDue(t.due)}</span>}
          </div>
        </div>
        {nudge && <button onClick={() => followUpWaiting(e, i)} title="Llevas mucho esperando: tráela a hoy para darle seguimiento" style={{ flexShrink: 0, cursor: 'pointer', border: '1px solid rgba(176,82,46,0.5)', background: 'rgba(176,82,46,0.10)', color: '#B0522E', borderRadius: 99, padding: '4px 9px', font: '800 10.5px var(--font-ui)' }}>📌 Seguir</button>}
        {rowWaitChip(key, e, i, t, 'right')}
      </div>
    )
  }
  const renderDoneRow = (x: { e: Epica; t: EpicaTask; i: number }) => {
    const { e, t, i } = x
    return (
      <div key={planKey(e.id, t)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 6px', borderBottom: '1px solid rgba(15,35,64,0.05)' }}>
        <button onClick={() => uncompleteFromPlan(e, i)} aria-label="Marcar sin terminar" title="Marcar sin terminar" style={{ flexShrink: 0, height: 22, width: 22, borderRadius: 99, border: 'none', background: '#2E6E6E', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div onClick={() => setTaskView({ eId: e.id, tid: t.id! })} style={{ fontSize: 13.5, fontWeight: 600, color: 'rgba(20,35,61,0.55)', textDecoration: 'line-through', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} /><span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>{e.name}</span>
          </div>
        </div>
        <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 600, color: '#2E6E6E' }}>✓ {fmtDue(t.doneAt || viewDate)}</span>
      </div>
    )
  }
  const renderBoardFilters = (epicsForFilter: Epica[], effEpica: string) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '6px 0 12px', flexWrap: 'wrap' }}>
      <FiltrosPlan value={planFilter} onChange={setPlanFilter} />
      <span style={{ width: 1, height: 18, background: 'rgba(15,35,64,0.12)' }} />
      {renderEpicaChips(epicsForFilter, effEpica)}
      <select value={weekDif} onChange={e => setWeekDif(e.target.value as typeof weekDif)} title="Filtrar por dificultad" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: weekDif !== 'todas' ? '#10233F' : 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
        <option value="todas">Toda dificultad</option><option value="facil">Fácil</option><option value="media">Media</option><option value="dificil">Difícil</option>
      </select>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.6)', cursor: 'pointer' }} title="Ocultar tareas completadas">
        <input type="checkbox" checked={boardHideDone} onChange={e => setBoardHideDone(e.target.checked)} /> Ocultar completadas
      </label>
      {(planFilter !== 'todas' || effEpica !== 'todas' || weekDif !== 'todas') && (
        <button onClick={() => { setPlanFilter('todas'); setWeekEpica('todas'); setWeekDif('todas') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11, fontWeight: 700 }}>Limpiar</button>
      )}
    </div>
  )
  const renderPlanToday = () => {
    const week = planMode === 'semana'
    const ajuste = planMode === 'ajuste'
    const multi = planMode === '2sem' || planMode === '3sem' || planMode === 'mes'
    const sprintLanes = planMode === '2sem' || planMode === '3sem'   // multi-semana con carriles (estilo Ajuste)
    const resumen = planMode === 'resumen'
    const detalle = planMode === 'detalle'   // Vista B: maestro/detalle (lista + detalle sin popup)
    const monthy = planMode === 'mes'   // navegación/etiqueta por mes
    const board = week || ajuste || multi || resumen || detalle
    const weekMonday = mondayISO(viewDate)
    const todayMonday = mondayISO(today)
    // Semanas del horizonte según el modo
    const weekMondays = monthy ? monthWeekMondays(viewDate)
      : Array.from({ length: planMode === '3sem' ? 3 : planMode === '2sem' ? 2 : 1 }, (_, k) => addDays(weekMonday, k * 7))
    const hStart = weekMondays[0]
    const hEnd = addDays(weekMondays[weekMondays.length - 1], 6)
    const horizonHasToday = today >= hStart && today <= hEnd
    const weekRel = weekMonday === todayMonday ? 'Esta semana'
      : weekMonday === addDays(todayMonday, 7) ? 'Próxima semana'
      : weekMonday === addDays(todayMonday, -7) ? 'Semana pasada'
      : weekRangeLabel(weekMonday)
    const monthName = cap(new Date(viewDate + 'T00:00:00').toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }))
    // Etiquetas del masthead
    const bigLabel = detalle ? 'Detalle' : monthy ? monthName : (week || ajuste || resumen) ? weekRangeLabel(weekMonday) : spanLabel(hStart, hEnd)
    const eyebrow = detalle ? 'Lista + detalle' : week ? 'Enfoque de la semana' : ajuste ? 'Ajuste de la semana' : resumen ? 'Resumen de la semana' : planMode === 'mes' ? 'Plan del mes' : `Sprint · ${weekMondays.length} semanas`
    const topLabel = detalle ? 'Todas las actividades' : (week || ajuste || resumen) ? weekRel
      : monthy ? (viewDate.slice(0, 7) === today.slice(0, 7) ? 'Este mes' : 'Otro mes')
      // "Próximas N semanas" sólo si la ventana arranca en la semana actual; si la
      // deslizaste hacia atrás (para ver semanas pasadas) muestra el rango real.
      : (hStart === todayMonday ? `Próximas ${weekMondays.length} semanas` : spanLabel(hStart, hEnd))
    // Progreso del horizonte
    let wTot = 0, wDone = 0
    if (board) activeEpics.forEach(e => (e.tasks || []).forEach(t => {
      if (t.plan && t.status !== ARCHIVED && t.plan >= hStart && t.plan <= hEnd) { wTot++; if (t.status === 'Terminada') wDone++ }
    }))
    // Semana/2 sem/3 sem: las flechas deslizan UNA semana (así puedes traer las
    // semanas pasadas al lado de la actual). Mes: navega mes a mes.
    const stepDays = multi ? 7 : weekMondays.length * 7
    const goPrev = () => setViewDate(monthy ? addMonths(viewDate, -1) : addDays(viewDate, -stepDays))
    const goNext = () => setViewDate(monthy ? addMonths(viewDate, 1) : addDays(viewDate, stepDays))
    const empty = planTotal === 0
    const suggestions: { e: Epica; i: number; t: EpicaTask }[] = []
    if (empty) {
      activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
        if (t.status === 'Terminada' || t.plan === viewDate) return
        if (!t.due) return
        const ok = isToday ? (daysUntil(t.due) ?? 1e9) <= 7 : t.due <= viewDate
        if (ok) suggestions.push({ e, i, t })
      }))
      suggestions.sort((a, b) => (a.t.due || '').localeCompare(b.t.due || ''))
    }
    return (
      <div className="ep-pop" style={{ background: '#fff', border: '1px solid rgba(15,35,64,0.10)', borderRadius: 20, boxShadow: '0 24px 50px -34px rgba(15,35,64,0.5)', overflow: 'hidden', marginBottom: 26 }}>
        <div style={{ height: 3, background: 'linear-gradient(90deg,#10233F 0%,#C2933A 55%,#E7C56B 100%)' }} />
        <div className="plan-body" style={{ padding: '26px 28px' }}>
          <div className="plan-mast" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <span className="serif" style={{ fontStyle: 'italic', fontSize: 14, color: '#A87A2C' }}>{board ? topLabel : isToday ? greeting() : relLong(viewDate)}</span>
              <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.22em', textTransform: 'uppercase', color: '#A87A2C' }}>{board ? eyebrow : isToday ? 'Enfoque de hoy' : 'Plan del día'}</span>
              {board
                ? <span className="serif plan-date" style={{ fontWeight: 600, fontSize: 30, lineHeight: 1, color: '#10233F' }}>{bigLabel}</span>
                : isToday && planAllDone
                  ? <span className="serif plan-date" style={{ fontStyle: 'italic', fontSize: 26, lineHeight: 1, color: '#A87A2C' }}>Enfoque cumplido ✦</span>
                  : <span className="serif plan-date" style={{ fontWeight: 600, fontSize: 30, lineHeight: 1, color: '#10233F' }}>{dateLabel(viewDate)}</span>}
            </div>
            {/* Plegado a fondo: cuando vistaOpen es false, esta flecha es lo ÚNICO que queda aparte
                del título — interruptor de vista, filtros y lista viven todos adentro de lo que
                se pliega, no sólo la lista como antes. */}
            <BotonPlegar abierta={vistaOpen} onClick={() => setVistaOpen(v => !v)} nombre={board ? 'el plan' : 'el enfoque de hoy'} controla="vista-body" />
          </div>

          {vistaOpen && (<div id="vista-body">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
              {/* Interruptor de horizonte: Día · Semana · 2 sem · 3 sem · Mes */}
              <div role="group" aria-label="Vista del enfoque" className="ep-modes" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 10, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)', flexWrap: 'wrap' }}>
                {([['dia', 'Día'], ['detalle', 'Detalle'], ['ajuste', 'Ajuste'], ['semana', 'Semana'], ['3sem', '3 sem'], ['resumen', 'Resumen']] as const).map(([m, label]) => {
                  const on = planMode === m
                  return <button key={m} aria-pressed={on} onClick={() => setPlanMode(m)} style={{ cursor: 'pointer', border: 'none', borderRadius: 8, padding: '6px 11px', font: '700 12px var(--font-ui)', background: on ? '#10233F' : 'transparent', color: on ? '#F3EFE6' : 'rgba(20,35,61,0.55)', transition: 'background .15s', whiteSpace: 'nowrap' }}>{label}</button>
                })}
              </div>
              {/* El calendario del mes y la línea de tiempo viven en el Roadmap (antes había copias aquí). */}
              <a href={`/roadmap?v=calendario&cz=${week || ajuste || resumen ? 'semana' : multi ? 'mes' : 'dia'}&d=${viewDate}${weekEpica !== 'todas' ? `&ep=${encodeURIComponent(weekEpica)}` : ''}`} title="El calendario del mes y la línea de tiempo están en Roadmap" className="ep-hoy-tap" style={{ font: '700 12px var(--font-ui)', color: '#A87A2C', textDecoration: 'none', whiteSpace: 'nowrap', padding: '6px 4px' }}>📅 Calendario en Roadmap ↗</a>
              {/* Navegación por horizonte, o "‹ Hoy" en modo día */}
              {board ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <button onClick={goPrev} aria-label={multi ? 'Una semana atrás' : 'Período anterior'} title={multi ? 'Una semana atrás (para ver semanas pasadas)' : undefined} style={{ height: 33, width: 33, borderRadius: 9, border: '1px solid rgba(15,35,64,0.12)', background: '#fff', cursor: 'pointer', color: '#10233F', fontSize: 15 }}>‹</button>
                  {!horizonHasToday && <button onClick={() => setViewDate(today)} style={{ border: '1px solid rgba(194,147,58,0.4)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 9, padding: '8px 12px', font: '700 12px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap' }}>{monthy ? 'Este mes' : (week || ajuste || resumen) ? 'Esta semana' : 'Ahora'}</button>}
                  <button onClick={goNext} aria-label={multi ? 'Una semana adelante' : 'Período siguiente'} title={multi ? 'Una semana adelante' : undefined} style={{ height: 33, width: 33, borderRadius: 9, border: '1px solid rgba(15,35,64,0.12)', background: '#fff', cursor: 'pointer', color: '#10233F', fontSize: 15 }}>›</button>
                </div>
              ) : !isToday && (
                <button onClick={() => setViewDate(today)} style={{ border: '1px solid rgba(194,147,58,0.4)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 10, padding: '9px 14px', font: '700 12.5px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap' }}>‹ Hoy</button>
              )}
              {/* Las vistas quedan a la izquierda; la carga, el avance y las acciones forman su grupo a la derecha. */}
              <div className="ep-hoy-acc" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end', marginLeft: 'auto' }}>
              {/* Presupuesto del día: suma de pesos por dificultad de lo pendiente */}
              {!board && planPend.length > 0 && (() => {
                const load = planPend.reduce((n, x) => n + taskWeight(x.t), 0)
                // Horas estimadas del día (por dificultad), AJUSTADAS con tu calibración si hay datos.
                const calMin = planPend.reduce((n, x) => { const base = estMinForDay(x.t, viewDate); if (!base) return n; const d = difForDay(x.t, viewDate); const dp = dayPlanFor(x.t, viewDate); const custom = (typeof x.t.estMin === 'number' && x.t.estMin > 0) || (dp && typeof dp.estMin === 'number' && dp.estMin > 0); const f = custom ? 1 : effCalFactor(calibration, d); return n + base * f }, 0)
                const asH = (m: number) => m >= 60 ? `${Math.round(m / 60 * 10) / 10}h` : `${Math.round(m)}m`
                const pctLoad = dayCapacity > 0 ? load / dayCapacity : 0
                const c = pctLoad > 1 ? '#B0522E' : pctLoad > 0.85 ? '#A87A2C' : '#2E6E6E'
                const bg = pctLoad > 1 ? 'rgba(176,82,46,0.10)' : pctLoad > 0.85 ? 'rgba(194,147,58,0.12)' : 'rgba(62,142,142,0.10)'
                return (
                  <div title={`Carga del día: fácil 1 · media 2 · difícil 3. ${load} de ${dayCapacity} puntos.${pctLoad > 1 ? ' Vas sobrecargado.' : ''}`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 7, borderRadius: 99, padding: '5px 10px', background: bg, border: `1px solid ${c}44` }}>
                    <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: c }}>Carga</span>
                    <span style={{ width: 46, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.10)', overflow: 'hidden' }}>
                      <span style={{ display: 'block', width: `${Math.min(100, pctLoad * 100)}%`, height: '100%', background: c }} />
                    </span>
                    <span style={{ font: '800 11px var(--font-ui)', color: c, whiteSpace: 'nowrap' }}>{load}/{dayCapacity}</span>
                    {calMin > 0 && <span title={`≈ tiempo estimado del día por dificultad${calibration.totalN >= 3 ? ' · ajustado con tu calibración' : ''}`} style={{ font: '800 10.5px var(--font-ui)', color: c, whiteSpace: 'nowrap', opacity: .85 }}>· ≈{asH(calMin)}</span>}
                    <span style={{ display: 'inline-flex', gap: 2 }}>
                      <button onClick={() => setDayCapacity(v => Math.max(1, v - 1))} aria-label="Bajar presupuesto" title="Bajar el presupuesto del día" className="ep-hoy-cap" style={{ height: 16, width: 16, borderRadius: 4, cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', color: c, fontSize: 11, lineHeight: 1 }}>−</button>
                      <button onClick={() => setDayCapacity(v => Math.min(40, v + 1))} aria-label="Subir presupuesto" title="Subir el presupuesto del día" className="ep-hoy-cap" style={{ height: 16, width: 16, borderRadius: 4, cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', color: c, fontSize: 11, lineHeight: 1 }}>+</button>
                    </span>
                  </div>
                )
              })()}
              {(board ? wTot > 0 : planTotal > 0) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <ProgressRing pct={board ? (wTot ? Math.round((wDone / wTot) * 100) : 0) : planPct} done={board ? wTot > 0 && wDone === wTot : planAllDone} />
                  <span style={{ fontSize: 12, color: 'rgba(20,35,61,0.55)', whiteSpace: 'nowrap' }}><span className="serif" style={{ fontSize: 18, color: '#10233F' }}>{board ? wDone : planDone.length}</span> de {board ? wTot : planTotal} hechas</span>
                </div>
              )}
              {/* Dos caminos distintos: traer algo que ya existe, o crear algo nuevo. */}
              {!board && planPend.length > 0 && !focus.active && (
                <button onClick={pickNextNow} title="Elige la mejor siguiente tarea de hoy y arranca el cronómetro" style={{ border: 'none', background: 'linear-gradient(135deg,#3E8E8E,#2E6E6E)', color: '#fff', borderRadius: 10, padding: '9px 15px', font: '800 12.5px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap' }}>⚡ ¿Qué ahora?</button>
              )}
              {!board && <BreakButton onStart={startBreak} />}
              {(planMode === 'dia' || ajuste || detalle) && viewDate <= today && (() => {
                const pastPend = viewDate < today && planPend.length > 0
                const warn = arrastradas.length > 0 || pastPend
                return (
                <button onClick={() => setDayCloseOpen(true)} title={pastPend ? 'Este día quedó sin cerrar — mueve sus pendientes a hoy u otro día' : 'Cierre del día: resumen, planeado vs trabajado, comentario y mover pendientes'} style={{ border: warn ? '1px solid rgba(176,82,46,0.4)' : '1px solid rgba(15,35,64,0.16)', background: warn ? 'rgba(176,82,46,0.06)' : '#fff', color: warn ? '#B0522E' : '#16365F', borderRadius: 10, padding: '9px 15px', font: '700 12.5px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap' }}>🌙 Cerrar día{pastPend ? ` · ${planPend.length} sin cerrar` : arrastradas.length > 0 ? ` · ${arrastradas.length} arrastre` : ''}</button>
                )
              })()}
              {/* Antes vivía suelto en el toolbar de "Todas las épicas" — lejos de las vistas
                  semanales donde de verdad se está revisando la semana. Mismo nivel que Cerrar día.
                  Sólo se muestra viendo la semana que se revisa (weekSummary.mon: la actual, o el
                  lunes la que acaba de cerrar) o la de hoy: la revisión siempre opera sobre weekSummary — mostrar
                  el botón mientras navegas ‹/› a otra semana (renderPlanResumen sí respeta viewDate)
                  invitaba a cerrar/calificar/comentar la semana equivocada sin que nada avisara del desfase.
                  El lunes, viendo la semana que empieza, la etiqueta dice que revisa la pasada. */}
              {(week || ajuste || resumen) && (mondayISO(viewDate) === weekSummary.mon || mondayISO(viewDate) === mondayISO(today)) && (() => {
                const wPend = weekSummary.committed.length
                const pasada = mondayISO(viewDate) !== weekSummary.mon
                return (
                  <button onClick={() => setWeekCloseOpen(true)} title={`Revisión semanal guiada (${weekRangeLabel(weekSummary.mon)}): la semana, lo que se arrastra, estancadas, sin fecha, estructura y la próxima semana`} style={{ border: wPend ? '1px solid rgba(176,82,46,0.4)' : '1px solid rgba(15,35,64,0.16)', background: wPend ? 'rgba(176,82,46,0.06)' : '#fff', color: wPend ? '#B0522E' : '#16365F', borderRadius: 10, padding: '9px 15px', font: '700 12.5px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap' }}>{pasada ? '📋 Revisión de la semana pasada' : '📋 Revisión semanal'}{wPend ? ` · ${wPend} sin cerrar` : ''}</button>
                )
              })()}
              <button onClick={() => setPickerOpen(true)} title="Traer al plan una tarea que ya existe (atajo: B)" style={{ border: '1px solid rgba(194,147,58,0.4)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 10, padding: '9px 15px', font: '700 12.5px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap' }}>Del backlog</button>
              <button onClick={() => newTaskForDay(board ? (horizonHasToday ? today : hStart) : viewDate)} title="Crear una tarea nueva" style={{ ...goldBtn, padding: '9px 15px', font: '700 12.5px var(--font-ui)', whiteSpace: 'nowrap' }}>+ Nueva tarea</button>
              </div>
            </div>

          {/* Filtros por estado de trabajo del día — presentes en las vistas board (salvo Resumen,
              que es un digest semanal y filtrarlo por "trabajo de hoy" vaciaría sus KPIs). */}
          {board && !resumen && renderWorkFilters(today)}

          {detalle ? (() => {
            // Vistas Detalle / Agenda en el Enfoque: operan sobre TODAS las tareas activas,
            // con el filtro de épica (chips), dificultad, "ocultar completadas" y un rango
            // de fecha (esta semana / 2 sem / mes) por su día "Hacer".
            const rStart = mondayISO(today)
            const [ry, rm] = today.split('-').map(Number)
            const monthEnd = `${today.slice(0, 7)}-${String(new Date(ry, rm, 0).getDate()).padStart(2, '0')}`
            const rEnd = mdRange === 'semana' ? addDays(rStart, 6) : mdRange === '2sem' ? addDays(rStart, 13) : mdRange === 'mes' ? monthEnd : ''
            const rStartUse = mdRange === 'mes' ? today.slice(0, 7) + '-01' : rStart
            const inRange = (t: EpicaTask) => mdRange === 'todas' ? true : taskDays(t).some(d => d >= rStartUse && d <= rEnd)
            const weekDays = Array.from({ length: 7 }, (_, k) => addDays(rStart, k))   // L-D de esta semana
            // Filtro por estado del día (Alta/Vencidas/Con avance/Estancadas/…) aplicado en ESTA vista.
            const passPF = (t: EpicaTask) => planFilter === 'alta' ? t.priority === 'alta'
              : planFilter === 'vencidas' ? (() => { const dl = daysUntil(t.due); return dl != null && dl < 0 })()
              : planFilter === 'avance' ? (t.progressLog || []).some(x => mdDay ? x.d === mdDay : true)
              : planFilter === 'estancada' ? isStuck(t)
              : planFilter === 'multidia' ? isMultiDay(t)
              : planFilter === 'arrastre' ? isCarried(t)
              : true
            // Una tarea "cuenta" para el día/rango + filtros elegidos (para los chips de épica y las filas).
            const matchDR = (t: EpicaTask) => t.status !== ARCHIVED && (weekDif === 'todas' || (t.difficulty || '') === weekDif) && !(boardHideDone && t.status === 'Terminada') && (mdDay ? taskDays(t).includes(mdDay) : inRange(t)) && passWork(t, mdDay || today) && passPF(t)
            // Épicas con tareas EN ese día/rango+filtros: si filtras a un día, sólo salen las de ese día.
            const enfEpics = activeEpics.filter(e => (e.tasks || []).some(matchDR))
            const effEnf = enfEpics.some(e => e.id === weekEpica) ? weekEpica : 'todas'
            // Sub-filtro por Feature: comparte weekFeature con las demás vistas (renderEpicaChips,
            // llamado dentro de renderBoardFilters más abajo, ya dibuja sus chips) — un solo estado,
            // no hace falta uno propio de esta vista.
            const enfRows = activeEpics.flatMap(e => (e.tasks || []).map((t, i) => ({ e, t, i })))
              .filter(x => (effEnf === 'todas' || x.e.id === effEnf) && matchDR(x.t)
                && (effEnf === 'todas' || weekFeature === 'todas' || (weekFeature === 'sin' ? !x.t.featureId : x.t.featureId === weekFeature))
                && (effEnf === 'todas' || weekFeature === 'todas' || matchWeekIni(x.t)))
            const rangeChips = (
              <>
                {/* Rango y día en un solo renglón (eran dos). */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', margin: '0 0 12px' }}>
                  <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>📅 Rango</span>
                  {([['todas', 'Todas'], ['semana', 'Esta semana'], ['2sem', 'Próx. 2 sem'], ['mes', 'Este mes']] as const).map(([k, label]) => {
                    const on = mdRange === k && !mdDay
                    return <button key={k} onClick={() => { setMdRange(k); setMdDay('') }} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.6)' }}>{label}</button>
                  })}
                  {/* Filtro por día concreto (L-D de esta semana) */}
                  <span aria-hidden="true" style={{ width: 1, height: 18, background: 'rgba(15,35,64,0.12)', margin: '0 4px' }} />
                  <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>Día</span>
                  {weekDays.map(d => {
                    const on = mdDay === d; const isTd = d === today
                    const lbl = cap(new Date(d + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short' }).replace('.', '')) + ' ' + dayNum(d)
                    return <button key={d} onClick={() => setMdDay(on ? '' : d)} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 11px', fontSize: 11, fontWeight: 700, border: on ? '1.5px solid #C2933A' : isTd ? '1px solid rgba(194,147,58,0.45)' : '1px solid rgba(15,35,64,0.12)', background: on ? 'rgba(194,147,58,0.14)' : '#fff', color: on ? '#A87A2C' : isTd ? '#A87A2C' : 'rgba(20,35,61,0.6)' }}>{lbl}</button>
                  })}
                  {mdDay && <button onClick={() => setMdDay('')} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11, fontWeight: 700 }}>Todos</button>}
                  <span style={{ flex: 1 }} />
                  {detalle && <button onClick={() => setDetShowRoutines(v => !v)} title="Mostrar/ocultar las rutinas diarias" style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, border: detShowRoutines ? '1px solid #7A6FB0' : '1px solid rgba(15,35,64,0.12)', background: detShowRoutines ? 'rgba(122,111,176,0.12)' : '#fff', color: detShowRoutines ? '#5F5596' : 'rgba(20,35,61,0.6)' }}>🔁 Rutinas diarias</button>}
                </div>
              </>
            )
            // La tarjeta colapsable ya NO vive aquí adentro — ahora envuelve TODA vista (Día,
            // Detalle, Ajuste, Semana…) desde afuera, un solo interruptor para las 9, así que esto
            // vuelve a ser contenido plano como cualquier otra vista.
            return <>{renderBoardFilters(enfEpics, effEnf)}{rangeChips}{renderMasterDetail(enfRows, { order: true, sort: enfSort, onSortKey: key => setEnfSort(s => nextSort(s, key)) })}</>
          })()
          : week ? renderPlanWeek() : ajuste ? renderPlanAjuste() : sprintLanes ? renderSprintAjuste(weekMondays) : resumen ? renderPlanResumen() : multi ? renderPlanSprint(weekMondays) : (<>

          {renderDayStrip()}

          <div className="ep-hoy-avisos">
          {/* Revisión semanal pendiente (vie–lun): una línea discreta, descartable por el día. */}
          {isToday && revPendiente && revOcultoDia !== today && (
            <div style={{ flex: '1 1 300px', minWidth: 0, display: 'flex', alignItems: 'center', gap: 4, minHeight: 40, borderRadius: 11, border: '1px dashed rgba(194,147,58,0.45)', padding: '2px 3px 2px 13px' }}>
              <span style={{ flex: 1, minWidth: 0, font: '700 12px var(--font-ui)', color: '#A87A2C', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                📋 Revisión semanal pendiente<span className="ep-hide-sm" style={{ fontWeight: 600, color: 'rgba(20,35,61,0.45)' }}> · {weekRangeLabel(semanaRev)}</span> ·
              </span>
              <button onClick={() => setWeekCloseOpen(true)} style={{ flexShrink: 0, minHeight: 34, cursor: 'pointer', border: '1px solid rgba(194,147,58,0.45)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 9, padding: '0 12px', font: '800 12px var(--font-ui)' }}>{revEnCurso ? 'Continuar' : 'Empezar'}</button>
              <button onClick={() => ocultarAvisoRevision(today)} aria-label="Ocultar por hoy" title="Ocultar por hoy" style={{ flexShrink: 0, minHeight: 34, minWidth: 34, cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.4)', borderRadius: 9, fontSize: 13 }}>✕</button>
            </div>
          )}

          {/* De días anteriores: plegado a una línea (la lista de 10 empujaba el plan de hoy hasta abajo). */}
          {isToday && arrastradas.length > 0 && !hideYesterday && (
            <div style={{ flex: arrastreAbierto ? '1 1 100%' : '1 1 380px', minWidth: 0, alignSelf: 'flex-start', borderRadius: arrastreAbierto ? 13 : 11, background: arrastreAbierto ? 'rgba(176,82,46,0.06)' : 'transparent', border: arrastreAbierto ? '1px solid rgba(176,82,46,0.28)' : '1px dashed rgba(176,82,46,0.4)', overflow: 'hidden' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minHeight: 34, padding: '0 6px 0 13px', background: arrastreAbierto ? 'rgba(176,82,46,0.08)' : 'transparent' }}>
                <button type="button" onClick={() => alternarArrastre()} aria-expanded={arrastreAbierto} title={arrastreAbierto ? 'Plegar la lista' : 'Ver las tareas'}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flex: '1 1 200px', minWidth: 0, minHeight: 34, cursor: 'pointer', border: 'none', background: 'transparent', padding: 0, textAlign: 'left', font: '700 12px var(--font-ui)', color: '#B0522E' }}>
                  <span aria-hidden="true">⏳</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{arrastradas.length} {arrastradas.length === 1 ? 'tarea de días anteriores' : 'tareas de días anteriores'}</span>
                  <span aria-hidden="true" style={{ fontWeight: 700, color: 'rgba(20,35,61,0.45)', whiteSpace: 'nowrap' }}>{arrastreAbierto ? '' : 'Ver'}</span>
                </button>
                <button onClick={bringOverdue} aria-label="Reprogramar todas para hoy" title="Reprogramar todas para hoy" style={{ minHeight: 34, border: 'none', background: 'transparent', color: '#B0522E', font: '800 11.5px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap', padding: '0 6px' }}>Traer todas a hoy →</button>
                <button onClick={() => setHideYesterday(true)} aria-label="Ocultar por ahora" title="Ocultar por ahora" className="ep-hoy-tap" style={{ minHeight: 34, minWidth: 30, border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.55)', cursor: 'pointer', fontSize: 14, lineHeight: 1 }}>✕</button>
                <BotonPlegar abierta={arrastreAbierto} onClick={() => alternarArrastre()} nombre="tareas de días anteriores" />
              </div>
              {arrastreAbierto && (
              <div style={{ padding: '2px 6px 4px' }}>
                {arrastradas.map(({ e, t, i }) => {
                  const dc = diasCon(t)
                  const late = Math.round((new Date(today + 'T00:00:00').getTime() - new Date((t.plan || today) + 'T00:00:00').getTime()) / 86400000)
                  const dt = dueTone(t.due, false)
                  return (
                    <div key={planKey(e.id, t)} onClick={() => setTaskView({ eId: e.id, tid: t.id! })} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 8px', borderRadius: 9, cursor: 'pointer' }}
                      onMouseEnter={ev => (ev.currentTarget.style.background = 'rgba(176,82,46,0.05)')} onMouseLeave={ev => (ev.currentTarget.style.background = 'transparent')}>
                      <span style={{ flexShrink: 0, width: 8, height: 8, borderRadius: 99, background: e.color }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 3, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>{e.name}</span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: '#B0522E' }}>· se planeó hace {late}{late === 1 ? ' día' : ' días'}</span>
                          {dc >= 1 && <span title="Desde que empezaste con esta tarea" style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>· 🕐 {dc}{dc === 1 ? ' día' : ' días'} en esto</span>}
                          {t.due && <span style={{ fontSize: 10, fontWeight: 700, color: dt.c }}>· {fmtDue(t.due)}</span>}
                        </div>
                      </div>
                      <button onClick={ev => { ev.stopPropagation(); planTaskToDay(e, i, today) }} aria-label="Traer solo esta a hoy" title="Traer solo esta a hoy" style={{ flexShrink: 0, border: '1px solid rgba(176,82,46,0.4)', background: '#fff', color: '#B0522E', borderRadius: 8, padding: '4px 9px', font: '800 11px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap' }}>Hoy →</button>
                    </div>
                  )
                })}
              </div>
              )}
            </div>
          )}

          </div>
          {/* Fechas clave (hitos, objetivos, iniciativas, features) vencidas o a ≤3 días del día que ves. */}
          {(() => {
            const fcs = fechasBanda
            if (!fcs.length) return null
            const nVenc = fcs.filter(f => f.dias < 0).length
            const tono = nVenc ? '#B0522E' : '#A87A2C'
            const resumen = `${fcs.length} ${fcs.length === 1 ? 'fecha clave' : 'fechas clave'}${nVenc ? ` · ${nVenc} ${nVenc === 1 ? 'vencida' : 'vencidas'}` : ''}`
            const actBtn: CSSProperties = { minHeight: 34, minWidth: 34, boxSizing: 'border-box', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 9, padding: '0 11px', font: '800 11.5px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap', textDecoration: 'none' }
            // Vencidas hace semanas no son noticia: van en una línea. Si alguna está por venir (hoy o en ≤3 días), la banda sale abierta.
            const abiertas = fcAbierto ?? (fcOcultoDia !== today && fcs.some(f => f.dias >= 0))
            if (!abiertas) return (
              <button onClick={() => { ocultarFechasClave(''); setFcAbierto(true) }} title="Ver las fechas clave"
                style={{ ...actBtn, marginTop: 16, width: '100%', gap: 8, borderRadius: 11, border: '1px dashed rgba(194,147,58,0.45)', background: 'transparent', padding: '0 13px', color: tono, textAlign: 'left' }}>
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>⚑ {resumen}</span>
                <span style={{ fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>Ver ▾</span>
              </button>
            )
            const KIND_LBL = { hito: 'Hito', objetivo: 'Objetivo', iniciativa: 'Iniciativa', feature: 'Feature' } as const
            const shown = fcVerTodas ? fcs : fechasClaveVisibles(fcs, 3)
            return (
              <div style={{ marginTop: 16, borderRadius: 13, background: 'rgba(194,147,58,0.05)', border: `1px solid ${nVenc ? 'rgba(176,82,46,0.30)' : 'rgba(194,147,58,0.32)'}`, overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '2px 6px 2px 13px', background: nVenc ? 'rgba(176,82,46,0.06)' : 'rgba(194,147,58,0.09)' }}>
                  <span style={{ fontSize: 13, color: tono }}>⚑</span>
                  <span style={{ font: '800 10.5px/1 var(--font-ui)', letterSpacing: '.06em', textTransform: 'uppercase', color: tono }}>Fechas clave</span>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: 'rgba(20,35,61,0.45)' }}>{fcs.length}</span>
                  <span style={{ flex: 1 }} />
                  <span className="ep-hide-sm" style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.45)' }}>al plegar, se queda plegada hasta mañana</span>
                  <BotonPlegar abierta onClick={() => { ocultarFechasClave(today); setFcVerTodas(false); setFcAbierto(false) }} nombre="fechas clave" />
                </div>
                <div style={{ padding: '2px 6px 4px' }}>
                  {shown.map((fc, k) => {
                    const tn = tonoFechaClave(fc.dias)
                    const pc = tn === 'vencido' ? { c: '#B0522E', bg: 'rgba(176,82,46,0.10)' } : tn === 'pronto' ? { c: '#A87A2C', bg: 'rgba(194,147,58,0.14)' } : { c: 'rgba(20,35,61,0.55)', bg: 'rgba(15,35,64,0.06)' }
                    // Viendo otro día, "vence hoy/mañana" engañaría: se muestra la fecha (el color sí es relativo a ese día).
                    const plazo = isToday ? plazoFechaClave(fc.dias) : `${fc.dias < 0 ? 'venció' : 'vence'} ${fmtDue(fc.fecha)}`
                    const href = `/roadmap?ep=${encodeURIComponent(fc.epicaId)}${fc.featureId ? `&f=${encodeURIComponent(fc.featureId)}` : ''}`
                    return (
                      <div key={fc.kind + ':' + fc.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '7px 8px', borderTop: k > 0 ? '1px solid rgba(15,35,64,0.06)' : 'none' }}>
                        <span role="img" aria-label={KIND_LBL[fc.kind]} title={KIND_LBL[fc.kind]} style={{ flexShrink: 0, width: 16, textAlign: 'center', fontSize: 13, color: fc.color }}>{ICONO_FECHA_CLAVE[fc.kind]}</span>
                        <div style={{ flex: '1 1 120px', minWidth: 0 }}>
                          <div title={fc.titulo} style={{ fontSize: 13, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fc.titulo}</div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 3 }}>
                            <span title={fc.ruta} style={{ minWidth: 0, fontSize: 10.5, color: 'rgba(20,35,61,0.5)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fc.ruta}</span>
                            <span title={fmtDue(fc.fecha)} style={{ flexShrink: 0, font: '800 10px/1 var(--font-ui)', padding: '3px 7px', borderRadius: 99, color: pc.c, background: pc.bg, whiteSpace: 'nowrap' }}>{plazo}</span>
                          </div>
                        </div>
                        {/* En celular (ep-hide-sm) las acciones quedan como íconos de 34px para que la fila no se parta. */}
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginLeft: 'auto' }}>
                          {fc.kind === 'hito' && <button onClick={() => marcarHitoLogrado(fc)} aria-label="Marcar como logrado" title="Marcar el hito como logrado hoy" style={{ ...actBtn, border: '1px solid rgba(62,142,142,0.4)', background: 'rgba(62,142,142,0.08)', color: '#2E6E6E' }}>✓<span className="ep-hide-sm">Logrado</span></button>}
                          <button onClick={() => crearTareaFechaClave(fc, viewDate)} aria-label="Crear tarea de preparación" title={`Crear «Preparar: ${fc.titulo}» para ${viewDate <= today ? 'hoy' : fmtDue(viewDate)}`} style={{ ...actBtn, border: '1px solid rgba(194,147,58,0.45)', background: '#fff', color: '#A87A2C' }}>+<span className="ep-hide-sm">Tarea</span></button>
                          <Link href={href} aria-label="Ver en Roadmap" title="Abrir el Roadmap filtrado a esta épica" style={{ ...actBtn, border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: '#16365F' }}><span className="ep-hide-sm">Ver en Roadmap</span>↗</Link>
                        </div>
                      </div>
                    )
                  })}
                  {fcs.length > 3 && (
                    <button onClick={() => setFcVerTodas(v => !v)} style={{ ...actBtn, border: 'none', background: 'transparent', color: '#A87A2C', padding: '0 8px' }}>{fcVerTodas ? '− menos' : `+${fcs.length - 3} más`}</button>
                  )}
                </div>
              </div>
            )
          })()}

          {/* Próximos recordatorios (los remindAt sólo suenan con la app abierta; aquí se VEN). */}
          {isToday && remindReady.current && (() => {
            const nowMs = Date.now()
            const rem = activeEpics.flatMap(e => (e.tasks || []).map((t, i) => ({ e, t, i })))
              .filter(x => x.t.remindAt && x.t.status !== ARCHIVED && x.t.status !== 'Terminada' && !isNaN(Date.parse(x.t.remindAt!)))
              .map(x => ({ ...x, ms: Date.parse(x.t.remindAt!) }))
              .filter(x => x.ms >= nowMs - 12 * 3600000)   // futuros + los de las últimas 12h (por si no sonaron)
              .sort((a, b) => a.ms - b.ms).slice(0, 5)
            if (!rem.length) return null
            return (
              <div style={{ marginTop: 16, borderRadius: 13, background: 'rgba(122,111,176,0.06)', border: '1px solid rgba(122,111,176,0.28)', padding: '9px 13px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: recordAbierta ? 4 : 0 }}>
                  <span style={{ font: '800 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: '#5E5490' }}>🔔 Próximos recordatorios</span>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: 'rgba(20,35,61,0.45)' }}>{rem.length}</span>
                  <span style={{ flex: 1 }} />
                  <BotonPlegar abierta={recordAbierta} onClick={() => alternarRecord()} nombre="recordatorios" controla="hoy-recordatorios" />
                </div>
                {recordAbierta && <div id="hoy-recordatorios" style={{ display: 'flex', flexDirection: 'column' }}>
                  {rem.map(({ e, t }) => { const d = new Date(t.remindAt!); const past = Date.parse(t.remindAt!) < nowMs
                    return (
                      <div key={planKey(e.id, t)} onClick={() => setTaskView({ eId: e.id, tid: t.id! })} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '5px 2px', cursor: 'pointer' }}>
                        <span style={{ flexShrink: 0, font: '800 11px var(--font-ui)', color: past ? '#B0522E' : '#5E5490', width: 88 }}>{cap(d.toLocaleString('es-MX', { weekday: 'short', hour: '2-digit', minute: '2-digit' }).replace('.', ''))}</span>
                        <span style={{ width: 6, height: 6, borderRadius: 99, background: e.color, flexShrink: 0 }} />
                        <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</span>
                        {past && <span style={{ flexShrink: 0, fontSize: 9.5, fontWeight: 800, color: '#B0522E' }}>vencido</span>}
                      </div>
                    )
                  })}
                </div>}
              </div>
            )
          })()}

          {isToday && (() => {
            const monday = mondayISO(today)
            const todayIdx = (new Date(today + 'T00:00:00').getDay() + 6) % 7
            const all = activeEpics.flatMap(e => (e.routines || []).map((r, ri) => ({ e, r, ri })))
            if (all.length === 0) return null
            const hechasHoy = all.filter(({ r }) => getRoutineWeek(r, monday)[todayIdx]).length
            return (
              <div className="ep-hoy-rutinas" style={{ marginTop: 14, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 32, marginBottom: rutinasAbierta ? 4 : 0 }}>
                  <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>Rutinas de hoy</span>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: hechasHoy === all.length ? '#2E6E6E' : 'rgba(20,35,61,0.5)' }}>{hechasHoy} de {all.length} hechas</span>
                </div>
                {rutinasAbierta && <div id="hoy-rutinas" style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                  {all.map(({ e, r, ri }) => {
                    const wk = getRoutineWeek(r, monday)
                    const on = wk[todayIdx]; const n = wk.filter(Boolean).length
                    const nc = n >= 5 ? '#2E6E6E' : n >= 3 ? '#A87A2C' : 'rgba(20,35,61,0.4)'
                    return (
                      <span key={e.id + ':' + ri} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, borderRadius: 99, padding: '5px 6px 5px 9px', border: on ? `1px solid ${e.color}` : '1px solid rgba(15,35,64,0.12)', background: on ? 'rgba(15,35,64,0.02)' : '#fff' }}>
                        <button onClick={() => toggleRoutineToday(e, ri)} className="ep-hoy-chk" aria-pressed={!!on} aria-label={`${on ? 'Desmarcar' : 'Marcar'} «${r.t}» hoy`} title={on ? 'Hecha hoy · toca para desmarcar' : 'Marcar hoy'} style={{ height: 18, width: 18, borderRadius: 5, cursor: 'pointer', border: on ? 'none' : '1.5px solid rgba(15,35,64,0.25)', background: on ? e.color : '#fff', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{on && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}</button>
                        <button onClick={() => setRoutineStat({ eId: e.id, ri })} aria-label="Ver estadísticas" title="Ver estadísticas" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0 }}>
                          <span style={{ fontSize: 12, fontWeight: 600, color: '#16365F' }}>{r.t}</span>
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: nc }}>{n}/7</span>
                        </button>
                      </span>
                    )
                  })}
                </div>}
                </div>
                <BotonPlegar abierta={rutinasAbierta} onClick={() => alternarRutinas()} nombre="rutinas de hoy" controla="hoy-rutinas" />
              </div>
            )
          })()}

          {/* El filtro de épica sólo cuenta si se ve (los chips sólo salen con esa épica en el plan del día). */}
          <CapturaDia epicas={epics} hoy={today} dia={viewDate}
            epicaFiltro={dayEpica !== 'todas' && planItems.some(x => x.e.id === dayEpica) ? dayEpica : undefined}
            featureFiltro={dayFeature} iniciativaFiltro={dayIniciativa} onCrear={crearDesdeCaptura} />

          {empty ? (
            <div style={{ padding: '28px 12px 12px', textAlign: 'center' }}>
              <div className="serif" style={{ fontSize: 27, color: '#10233F', margin: '4px 0 6px', lineHeight: 1.1 }}>{isToday ? 'Aún no defines tu enfoque de hoy.' : `Nada planeado para ${daysUntil(viewDate) === 1 ? 'mañana' : 'el ' + weekdayAbbr(viewDate).toLowerCase()}.`}</div>
              <div style={{ fontSize: 13.5, color: 'rgba(20,35,61,0.55)', maxWidth: 380, margin: '0 auto 18px' }}>{isToday ? 'Elige las pocas cosas que de verdad moverán la aguja hoy.' : 'Adelántate: agenda lo que quieras avanzar ese día.'}</div>
              <div style={{ display: 'flex', gap: 9, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button onClick={() => setPickerOpen(true)} title="Traer al plan una tarea que ya existe (atajo: B)" style={{ ...goldBtn, padding: '11px 22px' }}>Elegir del backlog</button>
                <button onClick={() => newTaskForDay(viewDate)} style={{ border: '1px solid rgba(15,35,64,0.16)', background: '#fff', color: '#16365F', borderRadius: 11, padding: '11px 20px', font: '700 13px var(--font-ui)', cursor: 'pointer' }}>+ Nueva tarea</button>
              </div>
              {suggestions.length > 0 && (
                <div style={{ marginTop: 20 }}>
                  <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 9 }}>{isToday ? 'Sugerencias para hoy' : 'Para ese día'}</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, justifyContent: 'center' }}>
                    {suggestions.slice(0, 4).map(s => {
                      const dt = dueTone(s.t.due, false)
                      return (
                        <button key={planKey(s.e.id, s.t)} onClick={() => addToPlan(s.e, s.i)} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', borderRadius: 99, padding: '6px 12px', fontSize: 12, fontWeight: 600, color: '#16365F' }}>
                          <span style={{ width: 7, height: 7, borderRadius: 99, background: s.e.color }} />{s.t.t}
                          <span style={{ fontSize: 10, fontWeight: 700, color: dt.c }}>{fmtDue(s.t.due)}</span>
                          <span style={{ color: '#A87A2C', fontWeight: 800 }}>+</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {isToday && arrastradas.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <button onClick={bringOverdue} style={{ border: 'none', background: 'transparent', color: '#B0522E', font: '700 12.5px var(--font-ui)', cursor: 'pointer' }}>Traer {arrastradas.length} {arrastradas.length === 1 ? 'pendiente' : 'pendientes'} de días anteriores →</button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div style={{ height: 1, background: 'rgba(15,35,64,0.08)', margin: '18px 0 8px' }} />
              {(() => {
                const passF = (t: EpicaTask) => planFilter === 'alta' ? t.priority === 'alta' : planFilter === 'vencidas' ? (() => { const dl = daysUntil(t.due); return dl != null && dl < 0 })() : planFilter === 'avance' ? (t.progressLog || []).some(x => x.d === viewDate) : planFilter === 'estancada' ? isStuck(t) : planFilter === 'multidia' ? isMultiDay(t) : planFilter === 'arrastre' ? isCarried(t) : true
                // Épicas presentes en el plan de hoy (para los chips de filtro por épica)
                const dayEpics = Array.from(new Map(planItems.map(x => [x.e.id, x.e])).values())
                const effDayEpica = dayEpics.some(e => e.id === dayEpica) ? dayEpica : 'todas'
                const passE = (ep: Epica) => effDayEpica === 'todas' || ep.id === effDayEpica
                // Feature (sólo aplica con una épica elegida arriba — los Features viven dentro de ella).
                const passFeat = (t: EpicaTask) => (effDayEpica === 'todas' || dayFeature === 'todas' || (dayFeature === 'sin' ? !t.featureId : t.featureId === dayFeature))
                  && (dayIniciativa === 'todas' || (dayIniciativa === 'sin' ? !t.iniciativaId : t.iniciativaId === dayIniciativa))
                const filtered = planPend.filter(x => passF(x.t) && passE(x.e) && passWork(x.t, viewDate) && passFeat(x.t))
                const cmp = (a: typeof planPend[number], b: typeof planPend[number]) => {
                  if (planSort === 'prioridad') return (PRIO_RANK[a.t.priority || 'media'] - PRIO_RANK[b.t.priority || 'media']) || ((daysUntil(a.t.due) ?? 1e9) - (daysUntil(b.t.due) ?? 1e9))
                  if (planSort === 'entrega') return (a.t.due || '9999-99').localeCompare(b.t.due || '9999-99')
                  if (planSort === 'avance') return (b.t.progress || 0) - (a.t.progress || 0)
                  if (planSort === 'epica') return a.e.name.localeCompare(b.e.name, 'es')
                  if (planSort === 'roadmap') return cmpRoadmap(a, b)
                  if (planSort === 'feature') return cmpFeature(a, b)
                  return 0
                }
                const manual = planSort === 'plan'
                const list = manual ? filtered : [...filtered].sort(cmp)
                const table = dayView === 'tabla'
                const tableRows = planItems.filter(x => passF(x.t) && passE(x.e) && passWork(x.t, viewDate) && passFeat(x.t))   // pend + hechas, para la tabla
                const visibleKeys = (table ? tableRows : list).map(x => planKey(x.e.id, x.t))
                return (
                  <>
                    {planItems.length > 0 && (
                      <div className="ep-hoy-filtros" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                        {/* Vista Lista | Tabla del enfoque de día */}
                        <div role="group" aria-label="Vista del enfoque de día" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 9, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)' }}>
                          {([['lista', 'Lista'], ['tabla', 'Tabla']] as const).map(([v, label]) => {
                            const onv = dayView === v
                            return <button key={v} aria-pressed={onv} onClick={() => setDayView(v)} style={{ cursor: 'pointer', border: 'none', borderRadius: 7, padding: '5px 11px', font: '700 11px var(--font-ui)', background: onv ? '#10233F' : 'transparent', color: onv ? '#F3EFE6' : 'rgba(20,35,61,0.55)' }}>{label}</button>
                          })}
                        </div>
                        {!table && (
                          <select value={planSort} onChange={e => setPlanSort(e.target.value as typeof planSort)} title="Ordenar el enfoque" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
                            <option value="plan">Orden manual</option>
                            <option value="prioridad">Prioridad</option>
                            <option value="entrega">Entrega</option>
                            <option value="avance">Avance</option>
                            <option value="epica">Épica</option>
                            <option value="roadmap">Orden Roadmap</option>
                            <option value="feature">Feature › iniciativa</option>
                          </select>
                        )}
                        <FiltrosPlan value={planFilter} onChange={setPlanFilter} />
                        {/* Chips de épica: filtran el enfoque del día por épica (una a la vez) */}
                        {dayEpics.length > 1 && <span style={{ width: 1, height: 16, background: 'rgba(15,35,64,0.12)' }} />}
                        {dayEpics.length > 1 && dayEpics.map(ep => {
                          const on = effDayEpica === ep.id
                          return (
                            <button key={ep.id} onClick={() => { setDayEpica(on ? 'todas' : ep.id); setDayFeature('todas'); setDayIniciativa('todas') }} title={`Sólo ${ep.name}`}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 700, transition: 'background .12s, border-color .12s',
                                border: on ? `1.5px solid ${ep.color}` : '1px solid rgba(15,35,64,0.12)',
                                background: on ? hexA(ep.color, 0.12) : '#fff',
                                color: on ? ep.color : 'rgba(20,35,61,0.6)' }}>
                              <span style={{ width: 8, height: 8, borderRadius: 99, background: ep.color, flexShrink: 0 }} />{ep.name}
                            </button>
                          )
                        })}
                        {/* Sub-filtro por Feature, en cascada: sólo con una épica elegida arriba */}
                        {effDayEpica !== 'todas' && renderFeatureFilterChipsInline(effDayEpica, dayFeature, v => { setDayFeature(v); setDayIniciativa('todas') })}
                        {/* Sub-sub-filtro por Iniciativa, un nivel más de cascada */}
                        {effDayEpica !== 'todas' && renderIniciativaFilterChipsInline(effDayEpica, dayFeature, dayIniciativa, setDayIniciativa)}
                        {(effDayEpica !== 'todas' || dayFeature !== 'todas' || dayIniciativa !== 'todas') && <button onClick={() => { setDayEpica('todas'); setDayFeature('todas'); setDayIniciativa('todas') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11, fontWeight: 700 }}>Limpiar</button>}
                        {/* «Trabajo de hoy» es secundario: vive plegado en un chip y se abre solo si hay un filtro puesto. */}
                        <button type="button" onClick={() => alternarTrabajo()} aria-expanded={trabajoAbierto || !!workFilter} title={workFilter ? 'Hay un filtro de trabajo puesto' : 'Filtrar por lo que ya trabajaste hoy'}
                          style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 700, border: workFilter ? '1.5px solid #2E6E6E' : '1px solid rgba(15,35,64,0.12)', background: workFilter ? 'rgba(62,142,142,0.12)' : '#fff', color: workFilter ? '#1F5A5A' : 'rgba(20,35,61,0.6)' }}>
                          ⚡ {isToday ? 'Trabajo de hoy' : 'Trabajo del día'}{workFilter ? ' · filtrando' : ''} <span aria-hidden="true">{trabajoAbierto || workFilter ? '▴' : '▾'}</span>
                        </button>
                        <span style={{ flex: 1 }} />
                        {manual && !table && filtered.length > 1 && planSel.size === 0 && !orderTapMode && (
                          <button onClick={startTapOrder} title="Toca las tareas en el orden que las harás y se numeran solas. También puedes arrastrarlas con la manija, o marcar la casilla para cambiar varias a la vez." style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 99, padding: '4px 11px', font: '800 11.5px var(--font-ui)', border: '1px solid rgba(194,147,58,0.5)', background: 'rgba(194,147,58,0.12)', color: '#A87A2C' }}>👆 Ordenar tocando</button>
                        )}
                        {table && <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)' }}>{dayTableEdit ? 'Edita las celdas · las fechas abren calendario' : 'Clic en fila = ver/editar · flechas = mover · encabezado = ordenar'}</span>}
                        {table && <button onClick={() => setDayTableEdit(v => !v)} title="Editar la tabla como hoja de cálculo" style={{ cursor: 'pointer', borderRadius: 9, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, border: dayTableEdit ? 'none' : '1px solid rgba(15,35,64,0.14)', ...(dayTableEdit ? { background: '#10233F', color: '#fff' } : { background: '#fff', color: 'rgba(20,35,61,0.65)' }) }}>{dayTableEdit ? '✓ Listo' : '✎ Editar tabla'}</button>}
                        {!table && !manual && planFilter === 'todas' && list.length > 1 && <button onClick={() => commitPlanOrder(list)} aria-label="Guardar este orden como el orden manual" title="Guardar este orden como el orden manual" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', font: '700 11px var(--font-ui)' }}>Fijar este orden</button>}
                      </div>
                    )}
                    {planItems.length > 0 && (trabajoAbierto || !!workFilter) && renderWorkFilters(viewDate)}
                    {manual && !table && filtered.length > 1 && planSel.size === 0 && (
                      orderTapMode ? (
                        <div className="animate-fade" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: 'rgba(194,147,58,0.12)', border: '1px solid rgba(194,147,58,0.45)', borderRadius: 12, padding: '9px 12px', marginBottom: 8 }}>
                          <span style={{ font: '800 12px var(--font-ui)', color: '#A87A2C' }}>👆 Toca las tareas en el orden que las harás</span>
                          <span style={{ font: '700 11px var(--font-ui)', color: 'rgba(20,35,61,0.6)' }}>{orderSeq.length} numerada{orderSeq.length === 1 ? '' : 's'}</span>
                          <span style={{ flex: 1 }} />
                          {orderSeq.length > 0 && <button onClick={() => setOrderSeq([])} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 11px', font: '700 11.5px var(--font-ui)', border: '1px solid rgba(15,35,64,0.16)', background: '#fff', color: 'rgba(20,35,61,0.6)' }}>Reiniciar</button>}
                          <button onClick={cancelTapOrder} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 11px', font: '700 11.5px var(--font-ui)', border: '1px solid rgba(15,35,64,0.16)', background: '#fff', color: 'rgba(20,35,61,0.6)' }}>Cancelar</button>
                          <button onClick={() => commitTapOrder(list, planPend)} style={{ cursor: 'pointer', borderRadius: 9, padding: '6px 14px', font: '800 12px var(--font-ui)', border: 'none', background: '#10233F', color: '#fff' }}>✓ Listo</button>
                        </div>
                      ) : null
                    )}

                    {/* ACCIONES EN LOTE — aparece al seleccionar filas del enfoque */}
                    {planSel.size > 0 && (() => {
                      const listKeys = visibleKeys
                      const allSel = listKeys.length > 0 && listKeys.every(k => planSel.has(k))
                      const btn: CSSProperties = { cursor: 'pointer', border: '1px solid rgba(255,255,255,0.22)', background: 'rgba(255,255,255,0.10)', color: '#fff', borderRadius: 8, padding: '6px 10px', fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap' }
                      return (
                        <div className="animate-fade" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', background: '#10233F', borderRadius: 12, padding: '10px 12px', marginBottom: 10 }}>
                          <span style={{ font: '800 11.5px var(--font-ui)', color: '#E7C56B', whiteSpace: 'nowrap' }}>{planSel.size} {planSel.size === 1 ? 'seleccionada' : 'seleccionadas'}</span>
                          <button onClick={() => setPlanSel(allSel ? new Set() : new Set(listKeys))} style={btn}>{allSel ? 'Ninguna' : 'Todas'}</button>
                          <span style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,0.16)' }} />

                          <button onClick={() => planBulkMove(addDays(viewDate, 1))} style={btn}>→ Mañana</button>
                          {viewDate !== today && <button onClick={() => planBulkMove(today)} style={btn}>Hoy</button>}
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>Mover a</span>
                            <input type="date" value={planMoveDay} aria-label="Mover la selección a una fecha"
                              onChange={ev => { const v = ev.target.value; setPlanMoveDay(''); planBulkMove(v) }}
                              style={{ ...btn, cursor: 'pointer', colorScheme: 'dark' }} />
                          </label>
                          <span style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,0.16)' }} />

                          <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>Prioridad</span>
                          {(['alta', 'media', 'baja'] as Prio[]).map(p => (
                            <button key={p} onClick={() => planBulkPrio(p)} style={btn}>{prioStyle(p).label}</button>
                          ))}
                          <span style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,0.16)' }} />

                          <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>Dificultad</span>
                          {(['facil', 'media', 'dificil'] as Dif[]).map(d => (
                            <button key={d} onClick={() => planBulkDif(d)} style={btn}>{difStyle(d).label}</button>
                          ))}
                          <span style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,0.16)' }} />

                          <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>Avance</span>
                          {[0, 25, 50, 75, 100].map(p => (
                            <button key={p} onClick={() => planBulkProgress(p)} style={btn}>{p}%</button>
                          ))}
                          <span style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,0.16)' }} />

                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>Épica</span>
                            <SelectorEpica variante="oscuro" epicas={activeEpics} texto="Mover a…" etiqueta="Mover la selección a otra épica" onElegir={planBulkEpica} />
                          </span>
                          <span style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,0.16)' }} />

                          <button onClick={planBulkDone} style={{ ...btn, border: '1px solid rgba(62,142,142,0.5)', background: 'rgba(62,142,142,0.25)' }}>✓ Terminar</button>
                          <button onClick={() => planBulkStatus(ARCHIVED)} style={btn}>🗄 Archivar</button>
                          <button onClick={planBulkRemove} style={{ ...btn, border: '1px solid rgba(176,82,46,0.5)', background: 'rgba(176,82,46,0.22)' }}>Quitar del plan</button>
                          <span style={{ flex: 1 }} />
                          <button onClick={() => setPlanSel(new Set())} aria-label="Limpiar selección" style={{ ...btn, padding: '6px 9px' }}>✕</button>
                        </div>
                      )
                    })()}
                    {table ? renderDayTable(tableRows) : (() => {
                      // Sólo lo TRABAJABLE. Lo que ESPERAS (estado 'Esperando') va en su propia bandeja
                      // persistente al pie del Día (abajo), no se mezcla con el trabajo de este día.
                      const listWork = list.filter(x => x.t.status !== 'Esperando')
                      return (
                        <div ref={planListRef}>
                          {listWork.map((x, pos) => (
                            <div key={planKey(x.e.id, x.t)}>
                              {manual && draggingKey && dropIndex === pos && insLine}
                              {renderPlanRow(x, pos, !manual, manual ? listWork : undefined)}
                            </div>
                          ))}
                          {manual && draggingKey && dropIndex === listWork.length && insLine}
                        </div>
                      )
                    })()}
                    {!table && filtered.length === 0 && <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.55)', padding: '6px 0' }}>Ninguna tarea del plan coincide con el filtro.</div>}
                  </>
                )
              })()}
              {dayView !== 'tabla' && planPend.length === 0 && planDone.length > 0 && (
                <div style={{ fontSize: 13, color: '#2E6E6E', fontWeight: 600, padding: '10px 6px' }}>{isToday ? 'Todo hecho por hoy ✦' : 'Todo hecho este día ✦'}</div>
              )}

              {/* TRABAJADAS — TODAS las tareas con avance/tiempo registrado este día (incl. las del plan) */}
              {(() => {
                const worked: { e: Epica; t: EpicaTask; i: number }[] = []
                activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
                  if (t.status !== ARCHIVED && (t.progressLog || []).some(x => x.d === viewDate)) worked.push({ e, t, i })
                }))
                if (worked.length === 0) return null
                return (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: trabajadasAbierta ? 5 : 0, flexWrap: 'wrap' }}>
                      <span style={{ height: 7, width: 7, borderRadius: 99, background: '#A87A2C' }} />
                      <span style={{ font: '800 10.5px/1 var(--font-ui)', letterSpacing: '.06em', textTransform: 'uppercase', color: '#A87A2C' }}>{isToday ? 'Trabajadas hoy' : 'Trabajadas ese día'}</span>
                      <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{worked.length}</span>
                      <span style={{ flex: 1 }} />
                      <span className="ep-hide-sm" style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.55)' }}>a lo que le pusiste avance o tiempo</span>
                      <BotonPlegar abierta={trabajadasAbierta} onClick={() => alternarTrabajadas()} nombre={isToday ? 'trabajadas hoy' : 'trabajadas ese día'} controla="hoy-trabajadas" />
                    </div>
                    {trabajadasAbierta && <div id="hoy-trabajadas" style={{ display: 'flex', flexDirection: 'column' }}>
                      {worked.map(({ e, t, i }) => {
                        const done = t.status === 'Terminada'; const st = taskStyle(t.status)
                        return (
                          <div key={planKey(e.id, t)} onClick={() => setTaskView({ eId: e.id, tid: t.id! })} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 6px', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
                            <span style={{ flexShrink: 0, height: 18, width: 18, borderRadius: 5, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(194,147,58,0.14)', color: '#A87A2C', fontSize: 11 }}>✎</span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 13, fontWeight: 600, color: done ? 'rgba(20,35,61,0.45)' : '#16365F', textDecoration: done ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 2, flexWrap: 'wrap' }}>
                                <span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} />
                                <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>{e.name}</span>
                                <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 99, background: st.bg, color: st.c }}>{st.label}</span>
                                {(() => { const m = (t.progressLog || []).filter(x => x.d === viewDate).reduce((s, x) => s + (typeof (x as { min?: number }).min === 'number' ? (x as { min?: number }).min! : 0), 0); if (m <= 0) return null; const hh = Math.floor(m / 60), mm = m % 60; return <span title="Tiempo puesto este día" style={{ fontSize: 10, fontWeight: 800, color: '#2E6E6E', background: 'rgba(62,142,142,0.12)', border: '1px solid rgba(62,142,142,0.3)', borderRadius: 99, padding: '1px 7px' }}>⏱ {hh ? hh + 'h ' : ''}{mm}m</span> })()}
                                {t.plan && <span style={{ fontSize: 10, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}>· para {relShort(t.plan)}</span>}
                              </div>
                            </div>
                            {typeof t.progress === 'number' && <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span>}
                          </div>
                        )
                      })}
                    </div>}
                  </div>
                )
              })()}

              {/* SUBTAREAS COMPLETADAS este día (con su hora) — de cualquier tarea/épica */}
              {(() => {
                const rows: { e: Epica; t: EpicaTask; sub: string; at: number }[] = []
                activeEpics.forEach(e => (e.tasks || []).forEach(t => { if (t.status === ARCHIVED) return; (t.subtasks || []).forEach(s => {
                  if (!s.done || !s.doneAt) return
                  const d = new Date(s.doneAt); const ld = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
                  if (ld === viewDate) rows.push({ e, t, sub: s.t, at: d.getHours() * 60 + d.getMinutes() })
                }) }))
                if (!rows.length) return null
                rows.sort((a, b) => a.at - b.at)
                const clk = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
                return (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: subtareasAbierta ? 5 : 0, flexWrap: 'wrap' }}>
                      <span style={{ height: 7, width: 7, borderRadius: 99, background: '#2E6E6E' }} />
                      <span style={{ font: '800 10.5px/1 var(--font-ui)', letterSpacing: '.06em', textTransform: 'uppercase', color: '#2E6E6E' }}>{isToday ? 'Subtareas completadas hoy' : 'Subtareas completadas ese día'}</span>
                      <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{rows.length}</span>
                      <span style={{ flex: 1 }} />
                      <BotonPlegar abierta={subtareasAbierta} onClick={() => alternarSubtareas()} nombre="subtareas completadas" controla="hoy-subtareas" />
                    </div>
                    {subtareasAbierta && <div id="hoy-subtareas" style={{ display: 'flex', flexDirection: 'column' }}>
                      {rows.map(({ e, t, sub, at }, ri) => (
                        <div key={ri} onClick={() => setTaskView({ eId: e.id, tid: t.id! })} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 6px', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
                          <span style={{ flexShrink: 0, height: 18, width: 18, borderRadius: 5, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(62,142,142,0.14)', color: '#2E6E6E', fontSize: 11 }}>✓</span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub || 'subtarea'}</div>
                            <div style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: 99, background: e.color, marginRight: 5 }} />subtarea de {t.t} · {e.name}</div>
                          </div>
                          <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)', fontVariantNumeric: 'tabular-nums' }}>{clk(at)}</span>
                        </div>
                      ))}
                    </div>}
                  </div>
                )
              })()}

              {dayView !== 'tabla' && planDone.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, border: '1px solid rgba(15,35,64,0.08)', background: '#fff', borderRadius: 10, padding: '3px 6px 3px 12px' }}>
                    <button type="button" onClick={() => alternarDone()} aria-label={`${doneOpen ? 'Cerrar' : 'Abrir'} ${isToday ? 'hechas hoy' : 'hechas este día'}`} style={{ flex: 1, minWidth: 0, minHeight: 34, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', border: 'none', background: 'transparent', padding: 0, textAlign: 'left', font: '800 10.5px var(--font-ui)', letterSpacing: '.06em', color: '#2E6E6E', textTransform: 'uppercase' }}>
                      <span style={{ height: 7, width: 7, borderRadius: 99, background: '#2E6E6E' }} />
                      {isToday ? 'Hechas hoy' : 'Hechas este día'} <span style={{ color: 'rgba(20,35,61,0.55)' }}>{planDone.length}</span>
                    </button>
                    <BotonPlegar abierta={doneOpen} onClick={() => alternarDone()} nombre={isToday ? 'hechas hoy' : 'hechas este día'} controla="hoy-hechas" />
                  </div>
                  {doneOpen && <div id="hoy-hechas" style={{ marginTop: 4 }}>{planDone.map(renderDoneRow)}</div>}
                </div>
              )}
            </>
          )}

          {/* Lo que TRABAJASTE / CERRASTE hoy aunque estuviera planeado para otro día (o nada planeado hoy). */}
          {isToday && (() => {
            const extra = activityToday.filter(x => !planItems.some(p => p.t.id === x.t.id))
            const hmm = (m: number) => m >= 60 ? `${Math.round(m / 60 * 10) / 10}h` : `${m}m`
            const dayTotal = focus.workedTodayMin || 0              // TOTAL de trabajo hoy (Tiempo): tareas + general + rutinas
            const taskMin = activityToday.reduce((s, x) => s + x.min, 0)   // sólo el tiempo en tareas de épica
            const otherMin = Math.max(0, dayTotal - taskMin)        // general + rutinas (no son tareas)
            if (extra.length === 0 && dayTotal === 0) return null
            return (
              <div style={{ marginTop: 16, borderRadius: 13, background: 'rgba(62,142,142,0.05)', border: '1px solid rgba(62,142,142,0.25)', overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 9px', padding: '4px 6px 4px 13px', background: 'rgba(62,142,142,0.08)' }}>
                  <span style={{ fontSize: 14 }}>🔆</span>
                  <span style={{ font: '800 10.5px/1 var(--font-ui)', letterSpacing: '.06em', textTransform: 'uppercase', color: '#2E6E6E' }}>Trabajaste hoy</span>
                  {dayTotal > 0 && <span style={{ fontSize: 11.5, fontWeight: 800, color: '#2E6E6E' }}>⏱ {hmm(dayTotal)}</span>}
                  {(focus.runningTodayMin || 0) > 0 && <span style={{ fontSize: 10, fontWeight: 700, color: '#6f8256' }}>▶ +{hmm(focus.runningTodayMin)} en curso</span>}
                  {(focus.breakTodayMin || 0) > 0 && <span title="Tiempo de break — no cuenta como trabajado" style={{ fontSize: 11.5, fontWeight: 800, color: '#2E6E5A' }}>☕ {hmm(focus.breakTodayMin)}</span>}
                  {(focus.runningBreakMin || 0) > 0 && <span style={{ fontSize: 10, fontWeight: 700, color: '#2E6E5A' }}>▶ +{hmm(focus.runningBreakMin)} en curso</span>}
                  <span style={{ flex: 1 }} />
                  <a href="/tiempo" className="ep-hoy-tap" style={{ fontSize: 10, fontWeight: 700, color: 'rgba(46,110,110,0.75)', textDecoration: 'none' }}>ver en Tiempo →</a>
                  <BotonPlegar abierta={trabajasteAbierta} onClick={() => alternarTrabajaste()} nombre="trabajaste hoy" controla="hoy-trabajaste" />
                </div>
                {trabajasteAbierta && <div id="hoy-trabajaste">
                <div style={{ padding: '2px 6px 4px' }}>
                  {extra.map(({ e, t, min, closed, dayDone }) => (
                    <div key={planKey(e.id, t)} onClick={() => setTaskView({ eId: e.id, tid: t.id! })} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 8px', borderRadius: 9, cursor: 'pointer' }}
                      onMouseEnter={ev => (ev.currentTarget.style.background = 'rgba(62,142,142,0.05)')} onMouseLeave={ev => (ev.currentTarget.style.background = 'transparent')}>
                      <span style={{ flexShrink: 0, width: 16, textAlign: 'center', fontSize: 12, color: closed ? '#2E6E6E' : '#A87A2C' }}>{closed ? '✓' : dayDone ? '◐' : '⏱'}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: closed ? 'line-through' : 'none' }}>{t.t}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 3, flexWrap: 'wrap' }}>
                          <span style={{ width: 7, height: 7, borderRadius: 99, background: e.color, flexShrink: 0 }} />
                          <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>{e.name}</span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: closed ? '#2E6E6E' : '#A87A2C' }}>· {closed ? `cerrada hoy${min > 0 ? ` · ${hmm(min)}` : ''}` : dayDone ? `trabajada hoy${min > 0 ? ` · ${hmm(min)}` : ''}` : `hoy ${hmm(min)}`}</span>
                          {t.plan && t.plan !== today && <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>· plan {fmtDue(t.plan)}</span>}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {/* Reconciliación con Tiempo: cuánto fue en tareas vs. en general/rutinas (que no son tareas). */}
                {otherMin > 0 && (
                  <div style={{ padding: '2px 13px 10px' }}>
                    <div style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)', marginBottom: (focus.todayOther?.length || 0) > 0 ? 5 : 0 }}>
                      ⏱ <b style={{ color: '#2E6E6E' }}>{hmm(taskMin)}</b> en tareas · <b style={{ color: '#A87A2C' }}>{hmm(otherMin)}</b> en general y rutinas <span style={{ color: 'rgba(20,35,61,0.4)' }}>(de Tiempo)</span>
                    </div>
                    {(focus.todayOther || []).length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {focus.todayOther.map(o => (
                          <span key={o.name} title={`${o.name} · ${hmm(o.min)} hoy`} style={{ font: '700 10px var(--font-ui)', color: '#A87A2C', background: 'rgba(168,122,44,0.10)', border: '1px solid rgba(168,122,44,0.25)', borderRadius: 99, padding: '2px 8px', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.name} · {hmm(o.min)}</span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                </div>}
              </div>
            )
          })()}

          {/* 🔔 EN ESPERA / POR REVISAR — bandeja PERSISTENTE (no depende del día ni del plan).
              Se queda aquí en cualquier día hasta que marques "ya llegó · quitar espera". */}
          {(() => {
            const waits = waitingAll.filter(x => dayEpica === 'todas' || x.e.id === dayEpica)
            if (waits.length === 0) return null
            return (
              <div style={{ marginTop: 20, paddingTop: 15, borderTop: '1px solid rgba(15,35,64,0.08)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: esperaAbierta ? 9 : 0, flexWrap: 'wrap' }}>
                  <span style={{ height: 7, width: 7, borderRadius: 99, background: '#C2933A' }} />
                  <span style={{ font: '800 10.5px/1 var(--font-ui)', letterSpacing: '.06em', textTransform: 'uppercase', color: '#A87A2C' }}>🔔 Por revisar · en espera</span>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{waits.length}</span>
                  <span style={{ flex: 1 }} />
                  <span className="ep-hide-sm" style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>no las trabajas — solo checa si ya llegó · se quedan hasta que las quites</span>
                  <BotonPlegar abierta={esperaAbierta} onClick={() => alternarEspera()} nombre="tareas en espera" controla="hoy-espera" />
                </div>
                {esperaAbierta && <div id="hoy-espera" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {waits.map(x => renderWaitRow(x))}
                </div>}
              </div>
            )
          })()}
          </>)}
          </div>)}
        </div>
      </div>
    )
  }

  return {
    pickNextNow,
    startBreak,
    ocultarAvisoRevision,
    ocultarFechasClave,
    addToPlan,
    visiblePlanKeys,
    movePlan,
    commitReorder,
    commitPlanOrder,
    bringOverdue,
    planSelGroup,
    planBulk,
    planBulkMove,
    planBulkDone,
    planBulkRemove,
    planBulkPrio,
    planBulkDif,
    planBulkProgress,
    planBulkStatus,
    planBulkEpica,
    computeDropIndex,
    onGripDown,
    onGripMove,
    onGripUp,
    onGripCancel,
    toggleRoutineToday,
    crearDesdeCaptura,
    marcarHitoLogrado,
    crearTareaFechaClave,
    renderPrioPopover,
    renderRowMenu,
    renderDayStrip,
    renderPlanRow,
    renderWaitRow,
    renderDoneRow,
    renderBoardFilters,
    renderPlanToday,
  }
}
