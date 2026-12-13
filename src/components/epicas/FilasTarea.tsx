'use client'

import { InsigniaTablero } from './FichaTablero'
import { ICONO_FECHA_CLAVE } from '@/lib/hitos'
import { MarcaSinPaso } from './SiguientePaso'
import { TIME_PRESETS, fmtCustom, parseEst, type SortSpec, sortRows, SORT_KEYS, fmtEst } from './orden'
import { clone, prioFromDue, Dif, Prio, todayISO, mondayISO, uid, hexA, normalize, EpicDraft, ARCHIVED, cap, dayNum, addMonth, DAYS, monthGrid, addDays, weekendISO, popoverStyle, DAYNAMES, TASK_STATUSES, PRIO_RANK, taskStyle, PICK_STATUSES, prioStyle, PrioBars, difStyle, DifDots, fmtDue, dueTone, weekRangeLabel, relLong, getRoutineWeek } from './core'
import { createPortal } from 'react-dom'
import { markWaitSince, readWaitSince, waitMeta, WAIT_REASONS } from '@/lib/waiting'
import { relocateDayPlan, applyPlanStatus, planKey, dayPlanFor, estMinForDay } from './planDia'
import { type CSSProperties, Fragment, useEffect } from 'react'
import { type Epica, type EpicaTask, type EpicaRoutine } from '@/lib/supabase'
import { SIN_AREA, areaDe, rangoEstado } from '@/lib/areas'
import type { Dispatch, RefObject, SetStateAction } from 'react'
import type { FaltaPaso } from '@/lib/siguientePaso'
import type { FechaClave } from '@/lib/hitos'
import type { EpicasDatos } from './useEpicas'
import type { AccionesTarea } from './useAccionesTarea'
import type { useFichaTarea } from './FichaTarea'
import type { useFocoEpicas } from './useFocoEpicas'
import MenuOtrasEpicas from '@/components/epicas/MenuOtrasEpicas'
import { CampoFecha, fechaCompleta } from './ui'
/* ─── Piezas de fila compartidas por las vistas (filas, chips, popovers, tablas, filtros) ───
   Salió de EpicasDashboard.tsx el 2026-12-03 tal cual (paso 4 de docs/plan-partir-epicas.md).
   Recibe datos, acciones, ficha_ y el estado de pantalla que lee o cambia (ui). */

export type UiFilasTarea = {
  activeEpics: Epica[]
  backlogFEpica: string
  backlogFFeature: string
  backlogFIniciativa: string
  calMonth: string
  chipMenuRect: DOMRect | null
  dayEpica: string
  dayFeature: string
  dayIniciativa: string
  dayTableEdit: boolean
  dayTableSort: { key: string; dir: "asc" | "desc"; }[]
  detShowRoutines: boolean
  edSessionRef: RefObject<{ snap: EpicDraft | null; previas?: string[] | undefined; fallidos?: string[] | undefined; } | null>
  estEditKey: string | null
  faltaPasoMap: Map<string, FaltaPaso>
  featured: Epica
  fechasClaveDia: Map<string, FechaClave[]>
  focus: ReturnType<typeof useFocoEpicas>
  inScope: (t: EpicaTask) => boolean
  mdDay: string
  mdMultiSel: Set<string>
  mdSel: { eId: string; tid: string; } | null
  orderSeq: string[]
  orderTapMode: boolean
  planCounts: Map<string, { total: number; done: number; }>
  planMode: "dia" | "semana" | "ajuste" | "2sem" | "3sem" | "mes" | "resumen" | "detalle"
  planSel: Set<string>
  removeUndoRef: RefObject<{ eId: string; tid: string; snap: Partial<EpicaTask>; } | null>
  setCalMonth: Dispatch<SetStateAction<string>>
  setChipMenuRect: Dispatch<SetStateAction<DOMRect | null>>
  setDayTableSort: Dispatch<SetStateAction<{ key: string; dir: "asc" | "desc"; }[]>>
  setEditing: Dispatch<SetStateAction<EpicDraft | null>>
  setEditInline: Dispatch<SetStateAction<boolean>>
  setEditMode: Dispatch<SetStateAction<"new" | "edit" | null>>
  setEstEditKey: Dispatch<SetStateAction<string | null>>
  setFeatureEditKey: Dispatch<SetStateAction<string | null>>
  setMdMultiSel: Dispatch<SetStateAction<Set<string>>>
  setMdSel: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  setOrderSeq: Dispatch<SetStateAction<string[]>>
  setOrderTapMode: Dispatch<SetStateAction<boolean>>
  setPlanSel: Dispatch<SetStateAction<Set<string>>>
  setPlanSort: Dispatch<SetStateAction<"plan" | "prioridad" | "entrega" | "avance" | "epica" | "roadmap" | "feature">>
  setRoutineStat: Dispatch<SetStateAction<{ eId: string; ri: number; } | null>>
  setRowMenu: Dispatch<SetStateAction<string | null>>
  setTaskView: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  setWaitEditKey: Dispatch<SetStateAction<string | null>>
  setWaitSince: Dispatch<SetStateAction<Record<string, string>>>
  setWaitTaskPickerKey: Dispatch<SetStateAction<string | null>>
  setWeekEpica: Dispatch<SetStateAction<string>>
  setWeekFeature: Dispatch<SetStateAction<string>>
  setWeekIniciativa: Dispatch<SetStateAction<string>>
  setWorkFilter: Dispatch<SetStateAction<"" | "plan" | "openworked" | "unworked">>
  taskDays: (t: EpicaTask) => string[]
  today: string
  waitEditKey: string | null
  waitTaskPickerKey: string | null
  weekEpica: string
  weekFeature: string
  weekIniciativa: string
  workFilter: "" | "plan" | "openworked" | "unworked"
}

export function useFilasTarea(datos: EpicasDatos, acciones: AccionesTarea, ficha_: ReturnType<typeof useFichaTarea>, ui: UiFilasTarea) {
  const { epics, epicsRef, estMinReady, featuresReady, iniciativaIdReady, patchEpic, showToast, waitingReady, waitingTaskReady } = datos
  const { applyComplete, findTaskById, findTaskRef, maxPlanOrderFor, openTaskEdit, renderEstControl, setDayPlanField, setTaskDue, setTaskEstMin, setTaskPlan, setTaskProgress, setTaskStatus, setTaskTitle, setTaskWaiting } = acciones
  const { renderTaskDetail } = ficha_
  const { activeEpics, backlogFEpica, backlogFFeature, backlogFIniciativa, calMonth, chipMenuRect, dayEpica, dayFeature, dayIniciativa, dayTableEdit, dayTableSort, detShowRoutines, edSessionRef, estEditKey, faltaPasoMap, featured, fechasClaveDia, focus, inScope, mdDay, mdMultiSel, mdSel, orderSeq, orderTapMode, planCounts, planMode, planSel, removeUndoRef, setCalMonth, setChipMenuRect, setDayTableSort, setEditInline, setEditMode, setEditing, setEstEditKey, setFeatureEditKey, setMdMultiSel, setMdSel, setOrderSeq, setOrderTapMode, setPlanSel, setPlanSort, setRoutineStat, setRowMenu, setTaskView, setWaitEditKey, setWaitSince, setWaitTaskPickerKey, setWeekEpica, setWeekFeature, setWeekIniciativa, setWorkFilter, taskDays, today, waitEditKey, waitTaskPickerKey, weekEpica, weekFeature, weekIniciativa, workFilter } = ui
  // Los selectores de los chips ⏱ (tiempo) y 🔔 (espera) se cierran con Escape y el de tiempo también con
  // un clic fuera (antes sólo se cerraba con «Listo» o tocando el chip otra vez). Escape va en captura y
  // marca el evento como atendido: así el Escape global no cierra además la ficha o la vista de abajo.
  useEffect(() => {
    if (!estEditKey && !waitEditKey) return
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || ev.defaultPrevented) return
      ev.preventDefault(); ev.stopPropagation()
      if (estEditKey) {
        // Escape = cancelar: lo escrito en «otro» no se guarda.
        const inp = document.querySelector<HTMLInputElement>('[data-est-pop] input')
        if (inp) inp.value = ''
        setEstEditKey(null)
      }
      if (waitEditKey) { setWaitTaskPickerKey(null); setWaitEditKey(null) }
    }
    const onDown = (ev: PointerEvent) => {
      if (!estEditKey) return
      if ((ev.target as HTMLElement | null)?.closest?.('[data-est-pop]')) return
      // Clic fuera = guardar lo escrito en «otro» (su onBlur lo guarda) y cerrar.
      const act = document.activeElement as HTMLElement | null
      if (act?.closest?.('[data-est-pop]')) act.blur()
      setEstEditKey(null)
    }
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onDown, true)
    return () => { document.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerdown', onDown, true) }
  }, [estEditKey, waitEditKey, setEstEditKey, setWaitEditKey, setWaitTaskPickerKey])
  // Mueve una LISTA de tareas (por épica+índice) a un día, con planOrder corrido único entre épicas.
  const moveTasksTo = (list: { e: Epica; i: number }[], dayISO: string, fromDay?: string): number => {
    const byE = new Map<string, number[]>()
    list.forEach(x => { const a = byE.get(x.e.id) || []; a.push(x.i); byE.set(x.e.id, a) })
    let n = 0, base = maxPlanOrderFor(dayISO)
    byE.forEach((idxs, eId) => {
      const fresh = epicsRef.current.find(x => x.id === eId); if (!fresh) return
      const tasks = clone(fresh.tasks)
      idxs.forEach(i => { const t = tasks[i]; if (!t || t.status === 'Terminada') return; const prev = t.plan; t.plan = dayISO; if (!t.priority) t.priority = prioFromDue(t.due); base += 1000; t.planOrder = base; relocateDayPlan(t, fromDay ?? prev ?? '', dayISO); applyPlanStatus(t, dayISO); n++ })
      patchEpic(eId, { tasks })
    })
    return n
  }
  /** Filtro por estado de trabajo:
   *  plan       = las que se trabajarán en `ref` (planeadas para ese día).
   *  openworked = "Trabajadas · sin terminar": se trabajó en ellas EL DÍA EN EL QUE
   *               ESTÁN (su propio día planeado) y siguen abiertas. NO cuenta si se
   *               trabajó en ellas otros días distintos a su día.
   *  unworked   = aún sin trabajar en su día, abiertas. '' = todas. */
  const passWork = (t: EpicaTask, ref: string) => {
    if (!workFilter) return true
    if (workFilter === 'plan') return t.plan === ref
    const workedOwnDay = !!t.plan && (t.progressLog || []).some(x => x.d === t.plan)
    return workFilter === 'openworked'
      ? (workedOwnDay && t.status !== 'Terminada')
      : (!workedOwnDay && t.status !== 'Terminada')   // unworked (sin trabajar en su día)
  }
  const renderWorkFilters = (ref: string) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', margin: '0 0 10px' }}>
      <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>{ref === today ? '⚡ Trabajo de hoy' : '⚡ Trabajo del día'}</span>
      {([['plan', '▶ Se trabajarán'], ['openworked', '◐ Trabajadas · sin terminar'], ['unworked', '○ Sin trabajar']] as const).map(([k, label]) => {
        const on = workFilter === k
        return <button type="button" key={k} className="ep-toque" aria-pressed={on} onClick={() => setWorkFilter(on ? '' : k)} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 11px', fontSize: 11, fontWeight: 700, border: on ? '1.5px solid #2E6E6E' : '1px solid rgba(15,35,64,0.12)', background: on ? 'rgba(62,142,142,0.12)' : '#fff', color: on ? '#1F5A5A' : 'rgba(20,35,61,0.6)' }}>{label}</button>
      })}
      {workFilter && <button type="button" className="ep-toque" onClick={() => setWorkFilter('')} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#1F5A5A', fontSize: 11, fontWeight: 700 }}>Quitar filtro</button>}
    </div>
  )
  /** Parsea una clave "epicaId:taskId" a índice actual. */
  const keyToTask = (key: string) => {
    const c = key.lastIndexOf(':')
    return findTaskRef(key.slice(0, c), key.slice(c + 1))
  }
  // Reasigna planOrder=1000,2000,… agrupando por épica (1 patch por épica tocada).
  const applyPlanOrder = (ordered: { e: Epica; i: number }[]) => {
    const byEpic = new Map<string, { e: Epica; set: [number, number][] }>()
    ordered.forEach((x, pos) => {
      if (!byEpic.has(x.e.id)) byEpic.set(x.e.id, { e: x.e, set: [] })
      byEpic.get(x.e.id)!.set.push([x.i, (pos + 1) * 1000])
    })
    byEpic.forEach(({ e, set }) => {
      const tasks = clone(e.tasks)
      set.forEach(([i, o]) => { if (tasks[i]) tasks[i].planOrder = o })
      patchEpic(e.id, { tasks })
    })
  }
  const removeFromPlan = (e: Epica, i: number, withToast = true) => {
    const snap: Partial<EpicaTask> = { plan: e.tasks[i].plan, priority: e.tasks[i].priority, planOrder: e.tasks[i].planOrder }
    const tasks = clone(e.tasks)
    delete tasks[i].plan; delete tasks[i].priority; delete tasks[i].planOrder
    applyPlanStatus(tasks[i], '')
    patchEpic(e.id, { tasks })
    setRowMenu(null)
    if (withToast) {
      removeUndoRef.current = { eId: e.id, tid: e.tasks[i].id!, snap }
      showToast('Quitada del plan', false, {
        label: 'Deshacer', fn: () => {
          const u = removeUndoRef.current; if (!u) return
          const f = findTaskRef(u.eId, u.tid); if (!f) return   // la tarea ya no existe
          const tk = clone(f.e.tasks)
          tk[f.i].plan = u.snap.plan; tk[f.i].priority = u.snap.priority; tk[f.i].planOrder = u.snap.planOrder
          applyPlanStatus(tk[f.i], u.snap.plan || '')
          patchEpic(u.eId, { tasks: tk })
        },
      })
    }
  }
  // Cicla la dificultad sin abrir el editor: (sin) → fácil → media → difícil → (sin)
  const cycleDifficulty = (e: Epica, i: number) => {
    const order: (Dif | undefined)[] = [undefined, 'facil', 'media', 'dificil']
    const cur = e.tasks[i]?.difficulty
    const next = order[(order.indexOf(cur) + 1 + order.length) % order.length]
    const tasks = clone(e.tasks)
    if (next) tasks[i].difficulty = next; else delete tasks[i].difficulty
    patchEpic(e.id, { tasks })
  }
  const setDifficultyVal = (e: Epica, i: number, v: string) => {
    const tasks = clone(e.tasks); if (v) tasks[i].difficulty = v as Dif; else delete tasks[i].difficulty
    patchEpic(e.id, { tasks })
  }
  const setPriorityVal = (e: Epica, i: number, v: string) => {
    const tasks = clone(e.tasks); if (v) tasks[i].priority = v as Prio; else delete tasks[i].priority
    patchEpic(e.id, { tasks })
  }
  /** Completar desde el plan/tablero, con toast + deshacer para la recurrencia. */
  const completeFromPlan = (e: Epica, i: number) => {
    const snap = clone(e.tasks[i])
    const tasks = clone(e.tasks)
    const msg = applyComplete(tasks[i])
    patchEpic(e.id, { tasks })
    if (msg) {   // hubo recurrencia → ofrece deshacer
      const undo = () => {
        const ep = epicsRef.current.find(x => x.id === e.id); if (!ep) return
        const back = clone(ep.tasks)
        if (back[i]?.t !== snap.t) return             // el array cambió: no toques otra tarea
        back[i] = snap
        patchEpic(e.id, { tasks: back })
      }
      showToast(msg, false, { label: 'Deshacer', fn: undo })
    }
  }
  const uncompleteFromPlan = (e: Epica, i: number) => {
    const tasks = clone(e.tasks)
    const wasDone = tasks[i].doneAt
    tasks[i].status = tasks[i].planPrev || 'Por hacer'
    delete tasks[i].doneAt; delete tasks[i].planPrev
    // Reabrir un ciclo de una recurrente: saca ese día de repeatDone (no siga contando como cumplido).
    if (wasDone && Array.isArray(tasks[i].repeatDone)) {
      tasks[i].repeatDone = tasks[i].repeatDone!.filter(d => d !== wasDone)
      if (!tasks[i].repeatDone!.length) delete tasks[i].repeatDone
    }
    patchEpic(e.id, { tasks })
  }
  /* ── "Ordenar tocando": vas tocando las tareas en el orden que las harás y se numeran 1,2,3… ── */
  const startTapOrder = () => { setPlanSort('plan'); setOrderSeq([]); setOrderTapMode(true) }
  const cancelTapOrder = () => { setOrderTapMode(false); setOrderSeq([]) }
  // Alterna una tarea en la secuencia de toques: la agrega al final, o la quita (renumerando el resto).
  const orderTapToggle = (key: string) => setOrderSeq(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key])
  /** Guarda el orden tocado: las tocadas (en ese orden) van primero; el resto conserva su orden actual.
   *  `full` (p.ej. planPend) conserva las tareas ocultas por el filtro. Reasigna planOrder. */
  const commitTapOrder = (visList: { e: Epica; t: EpicaTask; i: number }[], full?: { e: Epica; t: EpicaTask; i: number }[]) => {
    const base = full && full.length >= visList.length ? full : visList
    const seqSet = new Set(orderSeq)
    const tapped = orderSeq.map(k => base.find(x => planKey(x.e.id, x.t) === k)).filter((x): x is { e: Epica; t: EpicaTask; i: number } => !!x)
    const rest = base.filter(x => !seqSet.has(planKey(x.e.id, x.t)))
    if (tapped.length) applyPlanOrder([...tapped, ...rest].map(x => ({ e: x.e, i: x.i })))
    setOrderTapMode(false); setOrderSeq([])
    if (tapped.length) showToast(`Orden guardado · ${tapped.length} ${tapped.length === 1 ? 'tarea' : 'tareas'}`)
  }
  const togglePlanSel = (key: string) => setPlanSel(prev => {
    const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n
  })
  // Aplica `mutate` a varias tareas con UN patchEpic por épica, partiendo del estado fresco (epicsRef):
  // un patch por tarea partía de la misma foto de la épica y cada uno pisaba al anterior.
  const patchTasksByEpic = (list: { e: Epica; t: EpicaTask }[], mutate: (t: EpicaTask) => void) => {
    const byE = new Map<string, string[]>()
    list.forEach(x => { if (!x.t.id) return; const a = byE.get(x.e.id) || []; a.push(x.t.id); byE.set(x.e.id, a) })
    byE.forEach((tids, eId) => {
      const fresh = epicsRef.current.find(x => x.id === eId); if (!fresh) return
      const tasks = clone(fresh.tasks)
      tids.forEach(tid => { const t = tasks.find(x => x.id === tid); if (t) mutate(t) })
      patchEpic(eId, { tasks })
    })
  }
  // "Dar seguimiento": la espera lleva mucho y hay que MOVERSE — quita la espera y la pone HOY, activa.
  // Todo en UNA sola escritura (si separara "quitar espera" y "mover a hoy" en dos patch, se pisarían).
  const followUpWaiting = (e: Epica, ti: number) => {
    const tasks = clone(e.tasks)
    const t = tasks[ti]; if (!t) return
    if (t.status === 'Esperando') t.status = 'En curso'
    delete t.planStatusPrev
    if (waitingReady.current || 'waitingFor' in t) t.waitingFor = ''
    const day = todayISO()
    t.plan = day
    if (!t.priority) t.priority = prioFromDue(t.due)
    t.planOrder = maxPlanOrderFor(day) + 1000
    applyPlanStatus(t, day)
    patchEpic(e.id, { tasks })
    if (t.id) { markWaitSince(t.id, false, day); setWaitSince(readWaitSince()) }
    setWaitEditKey(null)
    showToast('Movida a hoy para darle seguimiento')
  }
  // Estimado de minutos/día de una rutina (se guarda en el jsonb de rutinas, sin migración).
  const setRoutineEstMin = (e: Epica, ri: number, min: number | null) => {
    const routines = clone(e.routines)
    if (!routines[ri]) return
    if (min != null && min > 0) routines[ri].estMin = Math.round(min); else delete routines[ri].estMin
    patchEpic(e.id, { routines })
  }
  // marca/desmarca una rutina en una semana y día concretos (vista semana del enfoque)
  const toggleRoutineWeekDay = (e: Epica, ri: number, monday: string, di: number) => {
    const routines = clone(e.routines)
    const r = routines[ri]
    if (!r.weeks) r.weeks = {}
    const wk = (r.weeks[monday] && r.weeks[monday].length === 7) ? r.weeks[monday] : [false, false, false, false, false, false, false]
    wk[di] = !wk[di]
    r.weeks[monday] = wk
    if (monday === mondayISO(todayISO())) r.days = wk   // mantiene `days` sincronizado con la semana actual
    patchEpic(e.id, { routines })
  }
  /** Alta de tarea SIN abrir el modal, ya colgada de su Feature/Iniciativa. Va por patchEpic, que
   *  diffea contra el estado previo y manda sólo el alta a /api/tareas/sync. Los campos gateados
   *  se omiten (no se ponen en el objeto) para no mandar columnas que aún no existen.
   *  `opts.epicaId` la crea en otra épica (default: la destacada); `opts.plan` la deja planeada ese día;
   *  `opts.due` le pone fecha de entrega; `opts.estMin`, su estimado propio en minutos. */
  const addTaskInline = (featureId: string | null, iniciativaId: string | null, titulo: string, opts?: { epicaId?: string; plan?: string; priority?: Prio; due?: string; estMin?: number; alFallar?: () => void }): string | null => {
    const t = titulo.trim()
    const ep = opts?.epicaId ? epicsRef.current.find(e => e.id === opts.epicaId) : featured
    if (!t || !ep) return null
    const nt: EpicaTask = {
      id: uid(), t, status: 'Por hacer', due: opts?.due || '', note: '', createdAt: todayISO(),
      ...(featuresReady.current && featureId ? { featureId } : {}),
      ...(iniciativaIdReady.current && iniciativaId ? { iniciativaId } : {}),
      ...(estMinReady.current && opts?.estMin ? { estMin: opts.estMin } : {}),
    }
    if (opts?.plan) {
      nt.plan = opts.plan
      nt.priority = opts.priority || 'media'
      nt.planOrder = maxPlanOrderFor(opts.plan) + 1000
      applyPlanStatus(nt, opts.plan)
    }
    patchEpic(ep.id, { tasks: [...clone(ep.tasks), nt] }).then(ok => { if (!ok) opts?.alFallar?.() })
    return nt.id!
  }
  /** Chips para FILTRAR por Feature (Backlog/Enfoque) — a diferencia de renderFeatureChips (que
   *  asigna), sólo tiene sentido acotado a UNA épica (los Features viven dentro de una). Devuelve
   *  sólo el CONTENIDO (sin contenedor): featureFilterRow / featureFilterInline deciden el wrapper
   *  según si la vista necesita una fila propia (backlog) o una continuación inline de la fila de
   *  filtros que ya está abierta (semana/3sem/calendario/timeline/resumen/día). */
  const featureFilterChipsInner = (epicaId: string, value: string, onChange: (v: string) => void) => {
    const feats = activeEpics.find(e => e.id === epicaId)?.features || []
    if (feats.length === 0) return null
    const chip = (on: boolean): CSSProperties => ({ cursor: 'pointer', borderRadius: 99, padding: '4px 11px', fontSize: 11, fontWeight: 700, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.55)' })
    return (
      <>
        <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>Feature</span>
        <button type="button" className="ep-toque" aria-pressed={value === 'todas'} onClick={() => onChange('todas')} style={chip(value === 'todas')}>Todos</button>
        {feats.map(f => {
          const on = value === f.id; const fc = f.color || '#5B6B86'
          return (
            <button type="button" key={f.id} className="ep-toque" aria-pressed={on} onClick={() => onChange(on ? 'todas' : f.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 700, border: on ? `1.5px solid ${fc}` : '1px solid rgba(15,35,64,0.12)', background: on ? hexA(fc, 0.12) : '#fff', color: on ? fc : 'rgba(20,35,61,0.6)' }}>
              <span style={{ width: 7, height: 7, borderRadius: 99, background: fc, flexShrink: 0 }} />{f.t}
            </button>
          )
        })}
        <button type="button" className="ep-toque" aria-pressed={value === 'sin'} onClick={() => onChange(value === 'sin' ? 'todas' : 'sin')} style={chip(value === 'sin')}>Sin feature</button>
      </>
    )
  }
  /** Continuación INLINE — para vistas donde el filtro de Feature debe sumarse a una fila de
   *  filtros que ya está abierta (semana/3sem/calendario/timeline/resumen/día), sin padding propio
   *  ni forzar salto de línea. */
  const renderFeatureFilterChipsInline = (epicaId: string, value: string, onChange: (v: string) => void) => {
    const inner = featureFilterChipsInner(epicaId, value, onChange)
    if (!inner) return null
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        {inner}
      </span>
    )
  }
  /** Filtro de Iniciativa: un nivel más de cascada, DENTRO de un Feature ya elegido (sin Feature
   *  no hay Iniciativa que ofrecer). Mismo molde inner/row/inline que Feature arriba. */
  const iniciativaFilterChipsInner = (epicaId: string, featureId: string, value: string, onChange: (v: string) => void) => {
    if (featureId === 'todas' || featureId === 'sin') return null
    const inis = (activeEpics.find(e => e.id === epicaId)?.features || []).find(f => f.id === featureId)?.iniciativas || []
    if (inis.length === 0) return null
    const chip = (on: boolean): CSSProperties => ({ cursor: 'pointer', borderRadius: 99, padding: '4px 11px', fontSize: 11, fontWeight: 700, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.55)' })
    return (
      <>
        <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>Iniciativa</span>
        <button type="button" className="ep-toque" aria-pressed={value === 'todas'} onClick={() => onChange('todas')} style={chip(value === 'todas')}>Todas</button>
        {inis.map(ini => {
          const on = value === ini.id
          const fp = faltaPasoMap.get(ini.id)
          const sinPaso = !!fp && !fp.bloqueadaPor
          return (
            <button type="button" key={ini.id} className="ep-toque" aria-pressed={on} onClick={() => onChange(on ? 'todas' : ini.id)} title={sinPaso ? 'Sin siguiente paso' : fp?.bloqueadaPor ? `Bloqueada · espera «${fp.bloqueadaPor.nombre}»` : undefined}
              style={{ ...chip(on), ...(sinPaso ? { display: 'inline-flex', alignItems: 'center', gap: 5 } : null) }}>
              {sinPaso && <MarcaSinPaso />}{ini.nombre}
            </button>
          )
        })}
        <button type="button" className="ep-toque" aria-pressed={value === 'sin'} onClick={() => onChange(value === 'sin' ? 'todas' : 'sin')} style={chip(value === 'sin')}>Sin iniciativa</button>
      </>
    )
  }
  /** Continuación INLINE — para vistas donde el filtro de Iniciativa debe sumarse a una fila de
   *  filtros que ya está abierta (Semana/Ajuste/3sem/Calendario/Timeline/Resumen/Enfoque de hoy,
   *  vía renderEpicaChips), sin padding propio ni forzar salto de línea. */
  const renderIniciativaFilterChipsInline = (epicaId: string, featureId: string, value: string, onChange: (v: string) => void) => {
    const inner = iniciativaFilterChipsInner(epicaId, featureId, value, onChange)
    if (!inner) return null
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        {inner}
      </span>
    )
  }
  /** Épica destino por defecto al crear una tarea: si estás filtrando por una épica
   *  (en el backlog), esa; si no, la épica que tienes destacada. */
  const defaultEpicId = () => (backlogFEpica !== 'todas' ? backlogFEpica : (featured?.id || activeEpics[0]?.id))
  /** Feature e iniciativa que la tarea nueva hereda del filtro que estás viendo, para que nazca
   *  «dentro» de ese ambiente (y no desaparezca al guardarla por no pasar el filtro). Sólo si el
   *  filtro apunta a un feature/iniciativa concreto que de verdad existe en esa épica; «Todos» y
   *  «Sin feature» no heredan nada. */
  const ubicacionDeFiltro = (epicId: string, feat: string, ini: string): Partial<EpicaTask> => {
    const f = (activeEpics.find(e => e.id === epicId)?.features || []).find(x => x.id === feat)
    if (!f) return {}
    const i = (f.iniciativas || []).find(x => x.id === ini)
    return { featureId: f.id, ...(i ? { iniciativaId: i.id } : {}) }
  }
  /** Crea una tarea ya planeada para el día que estás viendo en el enfoque. */
  const newTaskForDay = (day: string) => {
    // Si hay un filtro de épica activo en la vista actual, la nueva tarea nace en esa
    // épica (día → dayEpica; semana/sprint/mes → weekEpica). Si no, la épica por defecto.
    const filterEpic = planMode === 'dia' ? dayEpica : weekEpica
    const preferred = (filterEpic && filterEpic !== 'todas' && activeEpics.some(e => e.id === filterEpic)) ? filterEpic : null
    const target = preferred || defaultEpicId()
    if (!target) { showToast('Crea una épica primero', true); return }
    // …y también su feature/iniciativa filtrados (día → dayFeature; semana/sprint/mes → weekFeature).
    const ubic = preferred
      ? (planMode === 'dia' ? ubicacionDeFiltro(preferred, dayFeature, dayIniciativa) : ubicacionDeFiltro(preferred, weekFeature, weekIniciativa))
      : (target === backlogFEpica ? ubicacionDeFiltro(target, backlogFFeature, backlogFIniciativa) : {})
    openTaskEdit(target, null, { ...ubic, plan: day })
  }
  const openEdit = (id: string, inline = false) => {
    const e = epics.find(x => x.id === id); if (!e) return
    const draft = clone(normalize(e)) as EpicDraft
    edSessionRef.current = { snap: clone(draft) }
    // Las rutinas no tienen id: `_o` recuerda su índice original para mezclarlas al guardar.
    draft.routines = draft.routines.map((r, i) => ({ ...r, _o: i }) as EpicaRoutine)
    setEditMode('edit'); setEditing(draft); setEditInline(inline)
  }
  // Pendientes de una épica dentro del alcance (para los conteos cuando el filtro está activo)
  const scopedPend = (e: Epica) => (e.tasks || []).filter(t => t.status !== 'Terminada' && t.status !== ARCHIVED && inScope(t)).length
  // Calendario mensual reutilizable (masthead y "Mover a otro día…")
  const renderMonthPopover = (value: string, onPick: (iso: string) => void) => {
    const arrow: CSSProperties = { height: 28, width: 28, borderRadius: 99, border: '1px solid rgba(15,35,64,0.12)', background: '#fff', cursor: 'pointer', color: '#10233F', fontSize: 16, lineHeight: 1 }
    const title = cap(new Date(calMonth + '-01T00:00:00').toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }))
    const cell = (cd: string) => {
      const inMonth = cd.slice(0, 7) === calMonth
      const sel = cd === value
      const isTd = cd === today
      const c = planCounts.get(cd)
      const dot = c ? (c.done === c.total ? '#2E6E6E' : '#C2933A') : null
      return (
        <button type="button" key={cd} onClick={() => onPick(cd)} aria-pressed={sel} aria-current={isTd ? 'date' : undefined}
          aria-label={`${cap(new Date(cd + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }))}${isTd ? ' (hoy)' : ''}${c ? ` · ${c.done} de ${c.total} hechas` : ''}`}
          style={{ position: 'relative', height: 36, borderRadius: 9, border: sel ? 'none' : isTd ? '1.5px solid rgba(194,147,58,0.6)' : '1px solid transparent', background: sel ? '#10233F' : 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span className="serif" style={{ fontSize: 15, fontWeight: 600, color: sel ? '#fff' : isTd ? '#A87A2C' : inMonth ? '#10233F' : 'rgba(20,35,61,0.3)' }}>{dayNum(cd)}</span>
          {dot && <span style={{ position: 'absolute', bottom: 4, width: 4, height: 4, borderRadius: 99, background: sel ? '#E7C56B' : dot }} />}
        </button>
      )
    }
    return (
      <div className="animate-fade" style={{ background: '#fff', border: '1px solid rgba(15,35,64,0.10)', borderRadius: 16, boxShadow: '0 24px 50px -30px rgba(15,35,64,0.5)', padding: 14, width: 'min(300px, calc(100vw - 40px))' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 4 }}>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" onClick={() => setCalMonth(m => addMonth(m, -12))} aria-label="Año anterior" title="Año anterior" className="ep-cal-flecha" style={arrow}>«</button>
            <button type="button" onClick={() => setCalMonth(m => addMonth(m, -1))} aria-label="Mes anterior" title="Mes anterior" className="ep-cal-flecha" style={arrow}>‹</button>
          </div>
          <span className="serif" style={{ fontWeight: 600, fontSize: 18, color: '#10233F', whiteSpace: 'nowrap' }}>{title}</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" onClick={() => setCalMonth(m => addMonth(m, 1))} aria-label="Mes siguiente" title="Mes siguiente" className="ep-cal-flecha" style={arrow}>›</button>
            <button type="button" onClick={() => setCalMonth(m => addMonth(m, 12))} aria-label="Año siguiente" title="Año siguiente" className="ep-cal-flecha" style={arrow}>»</button>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 2, marginBottom: 2 }}>
          {DAYS.map((d, i) => <span key={i} style={{ textAlign: 'center', font: '700 10px/1 var(--font-ui)', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', padding: '4px 0' }}>{d}</span>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 2 }}>{monthGrid(calMonth).map(cell)}</div>
        <div style={{ display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
          {([['Hoy', today], ['Mañana', addDays(today, 1)], ['Este finde', weekendISO(today)]] as [string, string][]).map(([lbl, iso]) => {
            const on = iso === value
            return <button type="button" key={lbl} className="ep-toque" aria-pressed={on} onClick={() => onPick(iso)} style={{ borderRadius: 99, padding: '6px 12px', font: '700 11.5px var(--font-ui)', cursor: 'pointer', border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.6)' }}>{lbl}</button>
          })}
        </div>
      </div>
    )
  }
  // Puntito de fecha clave en un día: rojo si ya venció o vence hoy (sigue abierta), dorado si viene.
  const fcTitle = (d: string) => {
    const fcs = fechasClaveDia.get(d)
    return fcs ? fcs.map(f => `${ICONO_FECHA_CLAVE[f.kind]} ${f.titulo} · ${f.ruta}`).join('\n') : undefined
  }
  const fcDot = (d: string, extra?: CSSProperties) => {
    const n = fechasClaveDia.get(d)?.length || 0
    if (!n) return null
    return <span role="img" aria-label={`${n} ${n === 1 ? 'fecha clave' : 'fechas clave'}`} title={fcTitle(d)}
      style={{ width: 6, height: 6, borderRadius: 99, flexShrink: 0, background: d <= today ? '#B0522E' : '#C2933A', ...extra }} />
  }
  /** Número de "con qué empiezo". Normal: número de sólo lectura (01,02…). En modo "Ordenar tocando"
   *  (`tap`): un círculo tocable — al tocarlo toma el siguiente número (1,2,3…) en el orden de toques;
   *  tocarlo de nuevo lo quita. `big` = estilo grande del enfoque de Día. */
  const orderNum = (key: string, pos: number, tap: boolean, big = false) => {
    if (tap) {
      const idx = orderSeq.indexOf(key); const on = idx >= 0
      return (
        <button type="button" onClick={ev => { ev.stopPropagation(); orderTapToggle(key) }} onPointerDown={ev => ev.stopPropagation()}
          aria-label={on ? `Es la número ${idx + 1} · toca para quitarla` : 'Tócala en el orden que la harás'}
          title={on ? `Es la número ${idx + 1} · toca para quitarla` : 'Tócala en el orden que la harás'}
          style={{ cursor: 'pointer', flexShrink: 0, height: big ? 38 : 26, width: big ? 38 : 26, borderRadius: 99, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            border: on ? 'none' : '2px dashed rgba(194,147,58,0.65)', background: on ? '#C2933A' : 'rgba(194,147,58,0.08)',
            color: on ? '#fff' : 'rgba(168,122,44,0.75)', font: `800 ${big ? 16 : 12}px var(--font-ui)`, fontVariantNumeric: 'tabular-nums',
            boxShadow: on ? '0 4px 11px -4px rgba(194,147,58,0.8)' : 'none', transition: 'background .12s, box-shadow .12s' }}>
          {on ? idx + 1 : (big ? '＋' : '')}
        </button>
      )
    }
    const label = String(pos + 1).padStart(2, '0')
    return big
      ? <span className="serif plan-num" style={{ fontSize: 26, lineHeight: 1, fontWeight: 600, color: '#10233F', fontVariantNumeric: 'tabular-nums', minWidth: 30, textAlign: 'right' }}>{label}</span>
      : <span style={{ font: '800 11px var(--font-ui)', color: 'rgba(20,35,61,0.5)', fontVariantNumeric: 'tabular-nums' }}>{label}</span>
  }
  /** Chip de TIEMPO por fila (claro y tocable). Muestra ⏱ + el estimado (o "Tiempo" si no tiene).
   *  Al tocarlo abre un mini-selector con botones (30m,1h,1h30,2h,3h,4h) + "otro" + "quitar", SIN abrir
   *  la tarea. Escribe al dayPlan de ESE día si la tarea es de varios días, o al estimado propio. */
  const rowTimeChip = (key: string, e: Epica, i: number, t: EpicaTask, day: string, align: 'left' | 'right' = 'left') => {
    const dp = day ? dayPlanFor(t, day) : undefined
    const own = dp ? (dp.estMin ?? 0) : (t.estMin ?? 0)
    const shown = estMinForDay(t, day)
    const hasOwn = own > 0
    const setM = (m: number | null) => { if (dp) setDayPlanField(e, i, day, { estMin: m == null ? undefined : m }); else setTaskEstMin(e, i, m); setEstEditKey(null) }
    const hmm = (m: number) => m >= 60 ? `${Math.round(m / 60 * 10) / 10}h` : `${m}m`
    const open = estEditKey === key
    return (
      <span data-est-pop style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }} onClick={ev => ev.stopPropagation()}>
        <button type="button" onClick={ev => { ev.stopPropagation(); setEstEditKey(open ? null : key) }} onPointerDown={ev => ev.stopPropagation()}
          className={shown > 0 ? 'ep-chip-fila' : 'ep-chip-fila plan-vacio'} aria-expanded={open} aria-haspopup="dialog"
          aria-label={shown > 0 ? `Tiempo estimado: ${hasOwn ? '' : 'cerca de '}${hmm(shown)}. Cambiar` : 'Ponerle tiempo estimado'}
          title={shown > 0 ? `Estimado ${hasOwn ? '' : '(por dificultad) '}${hmm(shown)} · toca para cambiarlo` : 'Ponle el tiempo que crees que te tomará'}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer', font: '800 10.5px var(--font-ui)', borderRadius: 99, padding: '3px 9px',
            border: `1px ${hasOwn ? 'solid rgba(194,147,58,0.55)' : 'dashed rgba(15,35,64,0.3)'}`,
            background: open ? 'rgba(194,147,58,0.2)' : hasOwn ? 'rgba(194,147,58,0.12)' : 'rgba(15,35,64,0.03)', color: hasOwn ? '#A87A2C' : 'rgba(20,35,61,0.62)' }}>
          ⏱ {shown > 0 ? (hasOwn ? hmm(shown) : `~${hmm(shown)}`) : 'Tiempo'}
        </button>
        {open && (
          <div role="dialog" aria-label="Tiempo estimado" onClick={ev => ev.stopPropagation()} style={{ position: 'absolute', top: 'calc(100% + 5px)', ...(align === 'right' ? { right: 0 } : { left: 0 }), zIndex: 40, display: 'flex', flexWrap: 'wrap', gap: 5, width: 206, padding: 9, background: '#fff', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 12, boxShadow: '0 20px 38px -18px rgba(15,35,64,0.62)' }}>
            <span style={{ flexBasis: '100%', font: '700 9px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.5)', marginBottom: 1 }}>¿Cuánto tiempo?</span>
            {TIME_PRESETS.map(([m, l]) => { const sel = own === m; return (
              <button type="button" key={m} className="ep-toque" aria-pressed={sel} onClick={ev => { ev.stopPropagation(); setM(m) }} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 10px', font: '700 12px var(--font-ui)', border: sel ? 'none' : '1px solid rgba(15,35,64,0.14)', background: sel ? '#C2933A' : '#fff', color: sel ? '#fff' : '#16365F' }}>{l}</button>
            )})}
            <input type="text" defaultValue={hasOwn && !TIME_PRESETS.some(([m]) => m === own) ? fmtCustom(own) : ''} placeholder="otro: 1h30 · 50m" aria-label="Otro tiempo, por ejemplo 1h30 o 50m"
              onClick={ev => ev.stopPropagation()} onKeyDown={ev => { if (ev.key === 'Enter') (ev.currentTarget as HTMLInputElement).blur() }}
              onBlur={ev => { const v = ev.currentTarget.value.trim(); if (!v) return; const mm = parseEst(v); if (mm && mm > 0) setM(mm); else showToast(`No entendí «${v}»: escribe algo como 1h30 o 50m`, true) }}
              style={{ flexBasis: '100%', border: '1px solid rgba(15,35,64,0.16)', borderRadius: 8, padding: '6px 9px', font: '600 12px var(--font-ui)', outline: 'none' }} />
            <div style={{ flexBasis: '100%', display: 'flex', alignItems: 'center', gap: 6, marginTop: 1 }}>
              {hasOwn && <button type="button" className="ep-toque" onClick={ev => { ev.stopPropagation(); setM(null) }} style={{ cursor: 'pointer', borderRadius: 8, padding: '4px 9px', font: '700 11px var(--font-ui)', border: '1px solid rgba(176,82,46,0.3)', background: 'rgba(176,82,46,0.06)', color: '#B0522E' }}>Quitar</button>}
              <button type="button" className="ep-toque" onClick={ev => { ev.stopPropagation(); setEstEditKey(null) }} style={{ marginLeft: 'auto', cursor: 'pointer', borderRadius: 8, padding: '4px 11px', font: '700 11px var(--font-ui)', border: 'none', background: '#10233F', color: '#fff' }}>Listo</button>
            </div>
          </div>
        )}
      </span>
    )
  }
  /** Chip "🔔 En espera / Por revisar": marca la tarea como algo que ESPERAS (email/respuesta/…) en vez
   *  de trabajarla. Al tocarlo abre un mini-selector para elegir QUÉ esperas o quitar la espera. */
  const rowWaitChip = (key: string, e: Epica, i: number, t: EpicaTask, align: 'left' | 'right' = 'left') => {
    const waiting = t.status === 'Esperando'
    const wm = waitMeta(t.waitingFor)
    const open = waitEditKey === key
    const picking = waitTaskPickerKey === key
    // Dependencia real: "esperas" puede apuntar a OTRA tarea en vez de sólo texto — se resuelve
    // aquí para poder mostrar su nombre y, sobre todo, avisar cuando YA se terminó.
    const dep = t.waitingFor === 'tarea' ? findTaskById(t.waitingTaskId) : null
    const depDone = !!dep && dep.t.status === 'Terminada'
    return (
      <span style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }} onClick={ev => ev.stopPropagation()}>
        <button type="button" data-pop onClick={ev => { ev.stopPropagation(); setChipMenuRect(ev.currentTarget.getBoundingClientRect()); setFeatureEditKey(null); setWaitTaskPickerKey(null); setWaitEditKey(open ? null : key) }} onPointerDown={ev => ev.stopPropagation()}
          className={waiting || depDone ? 'ep-chip-fila' : 'ep-chip-fila plan-vacio'} aria-expanded={open} aria-haspopup="dialog"
          aria-label={depDone ? `Ya terminaste «${dep!.t.t}», de la que dependía. Cambiar espera` : waiting ? `En espera${t.waitingFor ? `: ${wm.label.toLowerCase()}${dep ? ` (${dep.t.t})` : ''}` : ''}. Cambiar o quitar` : 'Poner en espera (esperas un correo, una respuesta u otra tarea)'}
          title={depDone ? `Ya terminaste "${dep!.t.t}" — la tarea de la que dependías` : waiting ? `En espera${t.waitingFor ? ` · esperas ${wm.label.toLowerCase()}${dep ? `: ${dep.t.t}` : ''}` : ''} · toca para cambiar o quitar` : 'Marcar: no la trabajas, la revisas (esperas algo: email, respuesta, otra tarea…)'}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer', font: '800 10.5px var(--font-ui)', borderRadius: 99, padding: '3px 9px', maxWidth: 220,
            border: `1px ${depDone ? 'solid rgba(46,110,110,0.55)' : waiting ? 'solid rgba(168,122,44,0.6)' : 'dashed rgba(15,35,64,0.3)'}`,
            background: open ? 'rgba(194,147,58,0.22)' : depDone ? 'rgba(46,110,110,0.14)' : waiting ? 'rgba(194,147,58,0.16)' : 'rgba(15,35,64,0.03)', color: depDone ? '#2E6E6E' : waiting ? '#A87A2C' : 'rgba(20,35,61,0.6)' }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{depDone ? `✓ ${dep!.t.t} listo` : waiting ? (dep ? `${wm.icon} ${dep.t.t}` : `${wm.icon} ${wm.label}`) : '🔔 Esperar'}</span>
        </button>
        {open && createPortal(
          <div data-pop role="dialog" aria-label={picking ? '¿De qué tarea depende?' : '¿Qué esperas?'} onClick={ev => ev.stopPropagation()} style={{ ...popoverStyle(chipMenuRect, picking ? 240 : 208, 210), display: 'flex', flexWrap: 'wrap', gap: 5, padding: 9, background: '#fff', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 12, boxShadow: '0 20px 38px -18px rgba(15,35,64,0.62)' }}>
            {picking ? (<>
              <span style={{ flexBasis: '100%', font: '700 9px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.5)', marginBottom: 1 }}>¿De qué tarea depende?</span>
              <select autoFocus aria-label="Tarea de la que depende" defaultValue={t.waitingTaskId || ''} onChange={ev => { const id = ev.target.value; if (id) { setTaskWaiting(e, i, 'tarea', id); setWaitEditKey(null); setWaitTaskPickerKey(null) } }}
                style={{ flexBasis: '100%', cursor: 'pointer', border: '1px solid rgba(15,35,64,0.16)', borderRadius: 8, padding: '7px 8px', fontSize: 12.5, color: '#16365F', outline: 'none' }}>
                <option value="">— Elige una tarea —</option>
                {activeEpics.map(ep => {
                  const opts = (ep.tasks || []).filter(x => x.id && x.id !== t.id && x.status !== ARCHIVED)
                  return opts.length ? <optgroup key={ep.id} label={ep.name}>{opts.map(x => <option key={x.id} value={x.id}>{x.t}{x.status === 'Terminada' ? ' ✓ terminada' : ''}</option>)}</optgroup> : null
                })}
              </select>
              <button type="button" className="ep-toque" onClick={ev => { ev.stopPropagation(); setWaitTaskPickerKey(null) }} style={{ flexBasis: '100%', cursor: 'pointer', borderRadius: 8, padding: '5px 9px', font: '700 11px var(--font-ui)', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: 'rgba(20,35,61,0.55)' }}>← otro motivo</button>
              {!waitingTaskReady.current && <span style={{ flexBasis: '100%', fontSize: 9.5, color: 'rgba(176,82,46,0.9)' }}>Corre sql/epicas-13-waiting-task.sql para guardar la dependencia.</span>}
            </>) : (<>
              <span style={{ flexBasis: '100%', font: '700 9px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.5)', marginBottom: 1 }}>¿Qué esperas?</span>
              {WAIT_REASONS.map(([val, ic, lbl]) => { const sel = waiting && t.waitingFor === val; return (
                <button type="button" key={val} className="ep-toque" aria-pressed={sel} onClick={ev => { ev.stopPropagation(); if (val === 'tarea') setWaitTaskPickerKey(key); else { setTaskWaiting(e, i, val); setWaitEditKey(null) } }} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 9px', font: '700 11.5px var(--font-ui)', border: sel ? 'none' : '1px solid rgba(15,35,64,0.14)', background: sel ? '#C2933A' : '#fff', color: sel ? '#fff' : '#16365F' }}>{ic} {lbl}</button>
              )})}
              {waiting && <button type="button" className="ep-toque" onClick={ev => { ev.stopPropagation(); setTaskWaiting(e, i, null); setWaitEditKey(null) }} style={{ flexBasis: '100%', marginTop: 2, cursor: 'pointer', borderRadius: 8, padding: '6px 9px', font: '800 11.5px var(--font-ui)', border: 'none', background: '#2E6E6E', color: '#fff' }}>✓ Ya llegó · quitar espera</button>}
              {waiting && <button type="button" className="ep-toque" onClick={ev => { ev.stopPropagation(); followUpWaiting(e, i) }} title="Ya llevas mucho esperando: tráela a hoy para moverte (mandar recordatorio, insistir…)" style={{ flexBasis: '100%', cursor: 'pointer', borderRadius: 8, padding: '6px 9px', font: '800 11.5px var(--font-ui)', border: '1px solid rgba(168,122,44,0.5)', background: 'rgba(194,147,58,0.12)', color: '#8a5a1a' }}>📌 Dar seguimiento · traer a hoy</button>}
              {!waitingReady.current && <span style={{ flexBasis: '100%', fontSize: 9.5, color: 'rgba(176,82,46,0.9)' }}>Para guardar QUÉ esperas corre sql/epicas-11-waiting-for.sql (la marca ya funciona).</span>}
            </>)}
          </div>,
          document.body
        )}
      </span>
    )
  }
  /** Coincide con el filtro de Iniciativa compartido (weekIniciativa) — se combina con
   *  matchWeekFeat/matchHorFeat (o el chequeo inline equivalente) en cada vista de Semana/
   *  Ajuste/3sem/Calendario/Timeline/Resumen/Enfoque de hoy. */
  const matchWeekIni = (t: EpicaTask) => weekIniciativa === 'todas' || (weekIniciativa === 'sin' ? !t.iniciativaId : t.iniciativaId === weekIniciativa)
  /** Chips de épica (color por épica) para filtrar cualquier vista de tablero por
   *  épica. Comparten el estado weekEpica; sólo listan las épicas presentes en esa
   *  vista (cascada: si la épica activa no está, `eff` cae a 'todas'). */
  const renderEpicaChips = (epicsForView: Epica[], eff: string) => {
    if (epicsForView.length <= 1) return null
    // Con más de 6 épicas la fila de chips ocupaba dos renglones: las que están en curso van como chips
    // y las demás (al día, en pausa y bandejas) en una lista.
    const esFrente = (ep: Epica) => rangoEstado(ep.status) === 0 && areaDe(ep.categoria).id !== SIN_AREA.id
    const compacto = epicsForView.length > 6 && epicsForView.some(esFrente)
    const chips = compacto ? epicsForView.filter(esFrente) : epicsForView
    const otras = compacto ? epicsForView.filter(ep => !esFrente(ep)) : []
    const elegir = (id: string) => { setWeekEpica(id); setWeekFeature('todas'); setWeekIniciativa('todas') }
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" className="ep-toque" aria-pressed={eff === 'todas'} onClick={() => elegir('todas')} style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 700, border: eff === 'todas' ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: eff === 'todas' ? '#10233F' : '#fff', color: eff === 'todas' ? '#fff' : 'rgba(20,35,61,0.55)' }}>Todas</button>
        {chips.map(ep => {
          const on = eff === ep.id
          return (
            <button type="button" key={ep.id} className="ep-toque" aria-pressed={on} onClick={() => elegir(on ? 'todas' : ep.id)} title={on ? 'Ver todas las épicas' : `Sólo ${ep.name}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 700, transition: 'background .12s, border-color .12s',
                border: on ? `1.5px solid ${ep.color}` : '1px solid rgba(15,35,64,0.12)',
                background: on ? hexA(ep.color, 0.12) : '#fff',
                color: on ? ep.color : 'rgba(20,35,61,0.6)' }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: ep.color, flexShrink: 0 }} />{ep.name}
            </button>
          )
        })}
        {otras.length > 0 && (
          <MenuOtrasEpicas otras={otras} valor={eff} onElegir={elegir} />
        )}
        {/* Sub-filtro por Feature, en cascada: sólo con una épica elegida arriba (los Features viven
            dentro de ella). Mismo estado (weekFeature) para todas las vistas que usan este componente. */}
        {eff !== 'todas' && renderFeatureFilterChipsInline(eff, weekFeature, v => { setWeekFeature(v); setWeekIniciativa('todas') })}
        {/* Sub-sub-filtro por Iniciativa, un nivel más de cascada (sólo con un Feature concreto). */}
        {eff !== 'todas' && renderIniciativaFilterChipsInline(eff, weekFeature, weekIniciativa, setWeekIniciativa)}
      </span>
    )
  }
  /** Tabla editable del enfoque de día (tipo hoja de cálculo): celdas modificables
   *  inline, encabezados ordenables y selección para acciones en lote. */
  const renderDayTable = (rows: { e: Epica; t: EpicaTask; i: number }[], opts?: { groupByWeek?: boolean }) => {
    const edit = dayTableEdit
    const sort = dayTableSort
    const manual = sort.length === 1 && sort[0].key === 'manual'
    const groupByWeek = !!opts?.groupByWeek   // divide la tabla por semana (vistas 2/3 sem, mes)
    const canMove = manual && !groupByWeek     // reordenar manual sólo tiene sentido sin agrupar
    // Día de la semana abreviado: "Lun", "Mar", … (0 = lunes)
    const dow = (iso: string) => DAYNAMES[(new Date(iso + 'T00:00:00').getDay() + 6) % 7].slice(0, 3)
    // Compara UN criterio; el signo lo pone la dirección de cada nivel.
    const cmpKey = (a: typeof rows[number], b: typeof rows[number], k: string) => {
      if (k === 't') return a.t.t.localeCompare(b.t.t, 'es')
      if (k === 'epica') return a.e.name.localeCompare(b.e.name, 'es')
      if (k === 'status') return TASK_STATUSES.indexOf(a.t.status) - TASK_STATUSES.indexOf(b.t.status)
      if (k === 'priority') return PRIO_RANK[a.t.priority || 'media'] - PRIO_RANK[b.t.priority || 'media']
      if (k === 'difficulty') return (a.t.difficulty ? ({ facil: 1, media: 2, dificil: 3 })[a.t.difficulty] : 0) - (b.t.difficulty ? ({ facil: 1, media: 2, dificil: 3 })[b.t.difficulty] : 0)
      if (k === 'progress') return (a.t.progress || 0) - (b.t.progress || 0)
      if (k === 'plan') return (a.t.plan || '9999-99').localeCompare(b.t.plan || '9999-99')
      if (k === 'due') return (a.t.due || '9999-99').localeCompare(b.t.due || '9999-99')
      return (a.t.planOrder ?? 1e9) - (b.t.planOrder ?? 1e9)   // manual
    }
    const cmp = (a: typeof rows[number], b: typeof rows[number]) => {
      if (manual) return cmpKey(a, b, 'manual')
      // Recorre los niveles: el primero que rompe el empate decide.
      for (const s of sort) { const r = cmpKey(a, b, s.key) * (s.dir === 'asc' ? 1 : -1); if (r) return r }
      return a.t.t.localeCompare(b.t.t, 'es')
    }
    const sorted = [...rows].sort(cmp)
    const move = (from: number, d: 'up' | 'down') => {
      const to = d === 'up' ? from - 1 : from + 1
      if (to < 0 || to >= sorted.length) return
      const arr = sorted.map(x => ({ e: x.e, i: x.i }))
      const [m] = arr.splice(from, 1); arr.splice(to, 0, m)
      applyPlanOrder(arr)
    }
    // Clic normal = ordena sólo por esa columna (alterna dirección si ya era la única).
    // Mayús+clic = agrega/quita esa columna como criterio adicional (segundo, tercero…).
    const setSort = (key: string, additive = false) => setDayTableSort(prev => {
      if (key === 'manual') return [{ key: 'manual', dir: 'asc' }]
      const base = prev.filter(s => s.key !== 'manual')   // 'manual' no combina con nada
      const at = base.findIndex(s => s.key === key)
      if (additive) {
        if (at >= 0) { const n = [...base]; n[at] = { key, dir: n[at].dir === 'asc' ? 'desc' : 'asc' }; return n }
        return [...base, { key, dir: 'asc' as const }]
      }
      if (base.length === 1 && base[0].key === key) return [{ key, dir: base[0].dir === 'asc' ? 'desc' : 'asc' }]
      return [{ key, dir: 'asc' }]
    })
    const multiSort = sort.filter(s => s.key !== 'manual').length > 1
    const th = (key: string, label: string) => {
      const pos = sort.findIndex(s => s.key === key)
      const on = pos >= 0 && !manual
      const s = on ? sort[pos] : null
      return (
        <th onClick={ev => setSort(key, ev.shiftKey)} title="Clic para ordenar · Mayús+clic para agregar como criterio adicional"
          tabIndex={0} aria-sort={on ? (s!.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
          onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setSort(key, ev.shiftKey) } }}
          style={{ cursor: 'pointer', textAlign: 'left', padding: '8px 10px', font: '700 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: on ? '#A87A2C' : 'rgba(15,35,64,0.5)', whiteSpace: 'nowrap', userSelect: 'none' }}>
          {on && multiSort && <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 13, height: 13, borderRadius: 99, background: '#A87A2C', color: '#fff', font: '800 8.5px/1 var(--font-ui)', marginRight: 4, verticalAlign: 'middle' }}>{pos + 1}</span>}
          {label}{on ? (s!.dir === 'asc' ? ' ▲' : ' ▼') : ''}
        </th>
      )
    }
    const allKeys = sorted.map(x => planKey(x.e.id, x.t))
    const allSel = allKeys.length > 0 && allKeys.every(k => planSel.has(k))
    const cellInp: CSSProperties = { width: '100%', boxSizing: 'border-box', border: '1px solid transparent', borderRadius: 6, padding: '5px 7px', fontSize: 12.5, fontWeight: 600, color: '#14233D', background: 'transparent', outline: 'none' }
    const sel: CSSProperties = { cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', borderRadius: 7, padding: '4px 6px', fontSize: 11.5, fontWeight: 700, background: '#fff', outline: 'none' }
    const dInp: CSSProperties = { border: '1px solid rgba(15,35,64,0.12)', borderRadius: 7, padding: '4px 6px', fontSize: 11.5, fontWeight: 600, color: '#14233D', background: '#fff', outline: 'none' }
    const arrow: CSSProperties = { height: 20, width: 20, borderRadius: 5, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.6)', fontSize: 11, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }
    const KLABEL: Record<string, string> = { t: 'Tarea', epica: 'Épica', status: 'Estado', priority: 'Prioridad', difficulty: 'Dificultad', progress: 'Avance', plan: 'Hacer', due: 'Vence' }
    return (
      <>
      {/* Pista/estado del orden: en manual invita a Mayús+clic; con orden activo lo
          resume en palabras ("Vence → Épica") y deja quitarlo de un clic. */}
      {manual
        ? (rows.length > 1 && <div style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)', margin: '0 2px 7px' }}>Clic en un encabezado ordena · <strong style={{ fontWeight: 700 }}>Mayús+clic</strong> agrega un segundo criterio (p. ej. Vence, luego Épica).</div>)
        : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '0 2px 7px' }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.45)' }}>Orden</span>
            {sort.map((s, i) => (
              <span key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                {i > 0 && <span style={{ color: 'rgba(20,35,61,0.35)', fontSize: 12 }}>→</span>}
                <button type="button" onClick={ev => setSort(s.key, ev.shiftKey)} title="Clic alterna dirección · Mayús+clic ajusta el nivel" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, border: '1px solid rgba(194,147,58,0.35)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 99, padding: '3px 9px', font: '700 11px var(--font-ui)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 12, height: 12, borderRadius: 99, background: '#A87A2C', color: '#fff', font: '800 8px/1 var(--font-ui)' }}>{i + 1}</span>
                  {KLABEL[s.key] || s.key} {s.dir === 'asc' ? '▲' : '▼'}
                </button>
              </span>
            ))}
            <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.4)' }}>· Mayús+clic en un encabezado para sumar otro</span>
            <button type="button" onClick={() => setSort('manual')} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', font: '700 11px var(--font-ui)', marginLeft: 'auto' }}>Quitar orden</button>
          </div>
        )}
      <div style={{ overflowX: 'auto', border: '1px solid rgba(15,35,64,0.08)', borderRadius: 12 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 880 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(15,35,64,0.10)', background: 'rgba(15,35,64,0.02)' }}>
              <th style={{ width: 34, padding: '8px 0 8px 12px' }}><input type="checkbox" checked={allSel} onChange={() => setPlanSel(allSel ? new Set() : new Set(allKeys))} title="Seleccionar todo" aria-label={allSel ? 'Quitar la selección' : 'Seleccionar todas'} style={{ cursor: 'pointer' }} /></th>
              {!edit && <th style={{ width: 52, padding: '8px 6px', font: '700 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: manual ? '#A87A2C' : 'rgba(15,35,64,0.4)' }}>{manual ? 'Orden' : <button type="button" onClick={() => setSort('manual')} title="Volver al orden manual (el tuyo)" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(15,35,64,0.5)', font: 'inherit', textTransform: 'uppercase' }}>Manual</button>}</th>}
              {th('t', 'Tarea')}{th('epica', 'Épica')}{th('status', 'Estado')}{th('priority', 'Prioridad')}{th('difficulty', 'Dificultad')}{th('progress', 'Avance')}{th('plan', 'Hacer')}{th('due', 'Vence')}
            </tr>
          </thead>
          <tbody>
            {(() => {
              const colCount = edit ? 9 : 10
              const renderRow = ({ e, t, i }: typeof sorted[number], idx: number) => {
              const k = planKey(e.id, t)
              const on = planSel.has(k)
              const done = t.status === 'Terminada'
              const openView = () => setTaskView({ eId: e.id, tid: t.id! })
              return (
                <tr key={k} className="backlog-row" style={{ borderBottom: '1px solid rgba(15,35,64,0.06)', background: on ? 'rgba(194,147,58,0.06)' : 'transparent', cursor: edit ? 'default' : 'pointer' }}
                  onClick={edit ? undefined : ev => { if ((ev.target as HTMLElement).closest('input,button,select,a')) return; openView() }}>
                  <td style={{ padding: '0 0 0 12px' }}><input type="checkbox" checked={on} onClick={ev => ev.stopPropagation()} onChange={() => togglePlanSel(k)} aria-label={`Seleccionar «${t.t}»`} style={{ cursor: 'pointer' }} /></td>
                  {!edit && (
                    <td style={{ padding: '4px 6px', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', gap: 3 }} onClick={ev => ev.stopPropagation()}>
                        <button type="button" onClick={() => move(idx, 'up')} disabled={!canMove || idx === 0} aria-label="Subir" title={canMove ? 'Subir' : groupByWeek ? 'Reordena en el Tablero' : 'Ordena en "Manual" para mover'} style={{ ...arrow, opacity: (!canMove || idx === 0) ? 0.35 : 1 }}>↑</button>
                        <button type="button" onClick={() => move(idx, 'down')} disabled={!canMove || idx === sorted.length - 1} aria-label="Bajar" title={canMove ? 'Bajar' : groupByWeek ? 'Reordena en el Tablero' : 'Ordena en "Manual" para mover'} style={{ ...arrow, opacity: (!canMove || idx === sorted.length - 1) ? 0.35 : 1 }}>↓</button>
                      </div>
                    </td>
                  )}
                  {/* Tarea */}
                  <td style={{ padding: '4px 6px', minWidth: 220 }}>
                    {edit
                      ? <input defaultValue={t.t} aria-label="Título de la tarea" onKeyDown={ev => { if (ev.key === 'Enter') ev.currentTarget.blur(); if (ev.key === 'Escape') { ev.currentTarget.value = t.t; ev.currentTarget.blur() } }} onBlur={ev => { const v = ev.target.value.trim(); if (v && v !== t.t) setTaskTitle(e, i, v) }} style={cellInp} />
                      : <span style={{ fontSize: 13, fontWeight: 600, color: done ? 'rgba(20,35,61,0.5)' : '#16365F', textDecoration: done ? 'line-through' : 'none' }}>{t.t}<InsigniaTablero origen={t.origen} /></span>}
                  </td>
                  {/* Épica */}
                  <td style={{ padding: '4px 6px', whiteSpace: 'nowrap' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'rgba(20,35,61,0.6)' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />{e.name}</span></td>
                  {/* Estado */}
                  <td style={{ padding: '4px 6px' }}>
                    {edit
                      ? <select value={t.status} onChange={ev => setTaskStatus(e, i, ev.target.value)} style={{ ...sel, color: taskStyle(t.status).c }}>{PICK_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}</select>
                      : <span style={{ font: '700 10.5px var(--font-ui)', color: taskStyle(t.status).c, background: taskStyle(t.status).bg, borderRadius: 99, padding: '3px 9px' }}>{taskStyle(t.status).label}</span>}
                  </td>
                  {/* Prioridad */}
                  <td style={{ padding: '4px 6px' }}>
                    {edit
                      ? <select value={t.priority || ''} onChange={ev => setPriorityVal(e, i, ev.target.value)} style={sel}><option value="">—</option>{(['alta', 'media', 'baja'] as Prio[]).map(p => <option key={p} value={p}>{prioStyle(p).label}</option>)}</select>
                      : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'rgba(20,35,61,0.6)' }}><PrioBars p={t.priority} size={12} />{prioStyle(t.priority).label}</span>}
                  </td>
                  {/* Dificultad */}
                  <td style={{ padding: '4px 6px' }}>
                    {edit
                      ? <select value={t.difficulty || ''} onChange={ev => setDifficultyVal(e, i, ev.target.value)} style={sel}><option value="">—</option>{(['facil', 'media', 'dificil'] as Dif[]).map(d => <option key={d} value={d}>{difStyle(d).label}</option>)}</select>
                      : (t.difficulty ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: difStyle(t.difficulty).c }}><DifDots d={t.difficulty} size={10} />{difStyle(t.difficulty).label}</span> : <span style={{ color: 'rgba(20,35,61,0.35)' }}>—</span>)}
                  </td>
                  {/* Avance */}
                  <td style={{ padding: '4px 6px' }}>
                    {edit
                      ? <input type="number" min={0} max={100} step={5} defaultValue={t.progress ?? 0} aria-label="Avance en porcentaje" onKeyDown={ev => { if (ev.key === 'Enter') ev.currentTarget.blur() }} onBlur={ev => { const v = Math.max(0, Math.min(100, Number(ev.target.value) || 0)); if (v !== (t.progress ?? 0)) setTaskProgress(e, i, v) }} style={{ ...dInp, width: 62 }} />
                      : <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(20,35,61,0.6)' }}>{typeof t.progress === 'number' ? `${t.progress}%` : '—'}</span>}
                  </td>
                  {/* Hacer — con día de la semana (Lun/Mar…), también visible al editar */}
                  <td style={{ padding: '4px 6px', whiteSpace: 'nowrap' }}>
                    {edit
                      ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <CampoFecha value={t.plan || ''} aria-label="Día para hacerla" onCommit={v => setTaskPlan(e, i, v)} style={{ ...dInp, color: t.plan ? '#2E5A9E' : 'rgba(20,35,61,0.5)' }} />
                          {t.plan && <span style={{ fontSize: 11, fontWeight: 800, color: '#2E5A9E' }}>{dow(t.plan)}</span>}
                        </span>
                      : <span style={{ fontSize: 12, fontWeight: 600, color: t.plan ? '#2E5A9E' : 'rgba(20,35,61,0.4)' }}>{t.plan ? `${dow(t.plan)} ${fmtDue(t.plan)}` : '—'}</span>}
                  </td>
                  {/* Vence */}
                  <td style={{ padding: '4px 6px', whiteSpace: 'nowrap' }}>
                    {edit
                      ? <CampoFecha value={t.due || ''} aria-label="Fecha de entrega" onCommit={v => setTaskDue(e, i, v)} style={dInp} />
                      : <span style={{ fontSize: 12, fontWeight: 600, color: dueTone(t.due, done).c }}>{t.due ? fmtDue(t.due) : '—'}</span>}
                  </td>
                </tr>
              )
              }
              // Índice real en `sorted` (para que las flechas de mover sigan bien).
              const keyIdx = new Map(sorted.map((r, i) => [planKey(r.e.id, r.t), i]))
              if (!groupByWeek) return sorted.map((r, idx) => renderRow(r, idx))
              // Divide por semana del día "Hacer"; las sin fecha van al final.
              const groups = new Map<string, typeof sorted>()
              for (const r of sorted) { const wk = r.t.plan ? mondayISO(r.t.plan) : ''; if (!groups.has(wk)) groups.set(wk, []); groups.get(wk)!.push(r) }
              const keys = [...groups.keys()].sort((a, b) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || a.localeCompare(b))
              return keys.map(wk => {
                const items = groups.get(wk)!
                const pend = items.filter(x => x.t.status !== 'Terminada').length
                return (
                  <Fragment key={wk || 'sinfecha'}>
                    <tr>
                      <td colSpan={colCount} style={{ padding: '10px 12px 6px', background: 'rgba(194,147,58,0.07)', borderBottom: '1px solid rgba(194,147,58,0.22)' }}>
                        <span style={{ font: '800 10.5px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: '#A87A2C' }}>{wk ? weekRangeLabel(wk) : 'Sin fecha'}</span>
                        <span style={{ marginLeft: 9, fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>{pend > 0 ? `${pend} por hacer · ${items.length}` : `${items.length} ${items.length === 1 ? 'tarea' : 'tareas'}`}</span>
                      </td>
                    </tr>
                    {items.map(r => renderRow(r, keyIdx.get(planKey(r.e.id, r.t))!))}
                  </Fragment>
                )
              })
            })()}
            {sorted.length === 0 && <tr><td colSpan={edit ? 9 : 10} style={{ padding: '18px', textAlign: 'center', fontSize: 12.5, color: 'rgba(20,35,61,0.55)' }}>{groupByWeek ? 'Nada planeado en estas semanas con los filtros que tienes.' : 'Nada planeado para este día con los filtros que tienes.'}</td></tr>}
          </tbody>
        </table>
      </div>
      </>
    )
  }
  // Vista MAESTRO/DETALLE: lista de tareas a la izquierda; al picar una, su detalle
  // completo editable al centro (SIN popup) reusando renderTaskDetail acoplado.
  const renderMasterDetail = (rows: { e: Epica; t: EpicaTask; i: number }[], opts?: { order?: boolean; sort?: SortSpec; onSortKey?: (key: string) => void }) => {
    // En el Enfoque (opts.order) el modo por defecto ("Manual") ORDENA por "con qué empiezo"
    // (planOrder) y cada fila deja teclear su número + su tiempo, sin abrir — pero si eliges otro
    // criterio en "Ordenar por" (Fecha/Prioridad/…), se ordena por ESE en vez de planOrder. En el
    // backlog no hay modo manual: siempre respeta el criterio elegido (opts.sort).
    const orderable = !!opts?.order
    const sort = opts?.sort
    const useManualOrder = orderable && (!sort || sort.key === 'manual')
    const ordRows = useManualOrder
      ? [...rows].sort((a, b) => ((a.t.status === 'Terminada' ? 1 : 0) - (b.t.status === 'Terminada' ? 1 : 0)) || ((a.t.planOrder ?? 1e9) - (b.t.planOrder ?? 1e9)))
      : sort ? sortRows(rows, sort) : rows
    const valid = mdSel && rows.some(x => x.e.id === mdSel.eId && x.t.id === mdSel.tid) ? mdSel : (rows[0] ? { eId: rows[0].e.id, tid: rows[0].t.id! } : null)
    // Selección múltiple (estado PROPIO mdMultiSel) para mover varias a un día de una. Se acota a
    // las filas VISIBLES: nunca mueve algo fuera del filtro actual.
    const keys = rows.map(x => planKey(x.e.id, x.t))
    const selRows = rows.filter(x => mdMultiSel.has(planKey(x.e.id, x.t)))
    const selCount = selRows.length
    const allSel = keys.length > 0 && selCount === keys.length
    const toggleOne = (k: string) => setMdMultiSel(prev => { const n = new Set(prev); if (n.has(k)) n.delete(k); else n.add(k); return n })
    const toggleAll = () => setMdMultiSel(prev => { const n = new Set(prev); if (allSel) keys.forEach(k => n.delete(k)); else keys.forEach(k => n.add(k)); return n })
    const doMove = (dayISO: string) => {
      if (selRows.length === 0) return
      if (!dayISO) {
        // Igual que setTaskPlan(…, ''), pero un solo patch por épica (si no, sólo quedaba la última).
        patchTasksByEpic(selRows, t => { delete t.plan; delete t.planOrder; applyPlanStatus(t, '') })
        setMdMultiSel(new Set()); showToast(`Quité ${selRows.length} del calendario`); return
      }
      const n = moveTasksTo(selRows.map(x => ({ e: x.e, i: x.i })), dayISO)
      setMdMultiSel(new Set())
      if (n) showToast(`Moví ${n} ${n === 1 ? 'tarea' : 'tareas'} a ${relLong(dayISO).toLowerCase()}`)
    }
    return (
      <div className="ep-md" style={{ display: 'flex', width: '100%', gap: 14, alignItems: 'stretch', minHeight: 420 }}>
        <div className="ep-md-list" style={{ flex: '0 0 320px', maxWidth: 360, maxHeight: 'calc(100dvh - 138px)', position: 'sticky', top: 62, alignSelf: 'flex-start', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4, paddingRight: 4 }}>
          <div style={{ position: 'sticky', top: 0, zIndex: 1, background: 'linear-gradient(#F6F1E7, #F6F1E7 70%, rgba(246,241,231,0))', padding: '1px 2px 6px', display: 'flex', alignItems: 'center', gap: 7 }}>
            {rows.length > 0 && <button type="button" onClick={toggleAll} title={allSel ? 'Quitar selección' : 'Seleccionar todas'} aria-label={allSel ? 'Quitar la selección' : 'Seleccionar todas'} aria-pressed={allSel} style={{ cursor: 'pointer', border: 'none', background: 'transparent', padding: 0, display: 'flex' }}><span style={{ height: 16, width: 16, borderRadius: 4, border: allSel ? 'none' : '1.5px solid rgba(15,35,64,0.28)', background: allSel ? '#10233F' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>{allSel && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}</span></button>}
            <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>{selCount > 0 ? `${selCount} de ${rows.length}` : `${rows.length} tarea${rows.length === 1 ? '' : 's'}`}</span>
          </div>
          {/* Ordenar (no filtrar) lo que se está viendo — mismos criterios que el backlog. En el
              Enfoque incluye "Manual" (el orden de "con qué empiezo" + tocar para renumerar). */}
          {sort && opts?.onSortKey && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', marginBottom: 4 }}>
              {(orderable ? [['manual', 'Manual'], ...SORT_KEYS] : SORT_KEYS).map(([key, label]) => {
                const on = sort.key === key
                return (
                  <button type="button" key={key} className="ep-toque" onClick={() => opts.onSortKey!(key)} aria-pressed={on} style={{ cursor: 'pointer', borderRadius: 99, padding: '3px 9px', font: '700 10.5px var(--font-ui)', border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.14)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.6)' }}>{label}{on && key !== 'manual' ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</button>
                )
              })}
            </div>
          )}
          {/* "Ordenar tocando": numerar las tareas en el orden que las tocas (sin arrastrar) — sólo
              tiene sentido en modo Manual (si hay un criterio activo, el orden ya lo decide ese). */}
          {useManualOrder && rows.length > 1 && selCount === 0 && (
            orderTapMode ? (
              <div className="animate-fade" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', background: 'rgba(194,147,58,0.12)', border: '1px solid rgba(194,147,58,0.45)', borderRadius: 11, padding: '8px 10px', marginBottom: 4 }}>
                <span style={{ font: '800 11px var(--font-ui)', color: '#A87A2C' }}>👆 Tócalas en orden</span>
                <span style={{ font: '700 10.5px var(--font-ui)', color: 'rgba(20,35,61,0.6)' }}>{orderSeq.length}</span>
                <span style={{ flex: 1 }} />
                {orderSeq.length > 0 && <button type="button" onClick={() => setOrderSeq([])} style={{ cursor: 'pointer', borderRadius: 7, padding: '4px 9px', font: '700 10.5px var(--font-ui)', border: '1px solid rgba(15,35,64,0.16)', background: '#fff', color: 'rgba(20,35,61,0.6)' }}>Reiniciar</button>}
                <button type="button" onClick={cancelTapOrder} style={{ cursor: 'pointer', borderRadius: 7, padding: '4px 9px', font: '700 10.5px var(--font-ui)', border: '1px solid rgba(15,35,64,0.16)', background: '#fff', color: 'rgba(20,35,61,0.6)' }}>Cancelar</button>
                <button type="button" onClick={() => commitTapOrder(ordRows)} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 11px', font: '800 11px var(--font-ui)', border: 'none', background: '#10233F', color: '#fff' }}>✓ Listo</button>
              </div>
            ) : (
              <button type="button" className="ep-toque" onClick={startTapOrder} title="Toca las tareas en el orden que las harás y se numeran solas" style={{ alignSelf: 'flex-start', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 99, padding: '4px 11px', marginBottom: 4, font: '800 11px var(--font-ui)', border: '1px solid rgba(194,147,58,0.5)', background: 'rgba(194,147,58,0.12)', color: '#A87A2C' }}>👆 Ordenar tocando</button>
            )
          )}
          {/* Barra flotante de acción: mover las seleccionadas a un día/fecha */}
          {selCount > 0 && (
            <div style={{ position: 'sticky', top: 24, zIndex: 3, background: '#10233F', color: '#fff', borderRadius: 11, padding: '9px 11px', marginBottom: 4, display: 'flex', flexDirection: 'column', gap: 8, boxShadow: '0 12px 26px -14px rgba(15,35,64,0.75)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ font: '800 12px var(--font-ui)' }}>{selCount} seleccionada{selCount === 1 ? '' : 's'}</span>
                <span style={{ flex: 1 }} />
                <button type="button" className="ep-toque" onClick={() => setMdMultiSel(new Set())} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(255,255,255,0.7)', fontSize: 11.5, fontWeight: 700 }}>Limpiar</button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.6)', fontWeight: 700 }}>Mover a:</span>
                {([['Hoy', today], ['Mañana', addDays(today, 1)]] as [string, string][]).map(([lbl, d]) => (
                  <button type="button" key={lbl} className="ep-toque" onClick={() => doMove(d)} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 11px', font: '700 11.5px var(--font-ui)', border: 'none', background: 'rgba(255,255,255,0.16)', color: '#fff' }}>{lbl}</button>
                ))}
                <input type="date" onChange={e => { if (fechaCompleta(e.target.value) && e.target.value) doMove(e.target.value) }} title="Otra fecha" aria-label="Mover a otra fecha" style={{ cursor: 'pointer', borderRadius: 8, padding: '4px 7px', fontSize: 11.5, fontWeight: 700, border: 'none', background: '#fff', color: '#10233F', outline: 'none' }} />
                <button type="button" className="ep-toque" onClick={() => doMove('')} title="Quitar del calendario" style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 11px', font: '700 11.5px var(--font-ui)', border: '1px solid rgba(255,255,255,0.3)', background: 'transparent', color: 'rgba(255,255,255,0.85)' }}>Sin fecha</button>
              </div>
            </div>
          )}
          {/* Rutinas diarias como grupo ARRIBA de la lista (toggle 🔁 en la barra de arriba). */}
          {detShowRoutines && (() => {
            const rDay = mdDay || today
            const rMon = mondayISO(rDay)
            const rDi = (new Date(rDay + 'T00:00:00').getDay() + 6) % 7
            const routines = activeEpics.flatMap(e => (e.routines || []).map((r, ri) => ({ e, r, ri })))
            if (routines.length === 0) return <div style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.45)', padding: '2px 4px 8px' }}>Sin rutinas diarias. Agrégalas en una épica.</div>
            const doneN = routines.filter(({ r }) => getRoutineWeek(r, rMon)[rDi]).length
            return (
              <div style={{ marginBottom: 6, paddingBottom: 8, borderBottom: '1px solid rgba(15,35,64,0.08)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 2px 2px', font: '700 9px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: '#5F5596' }}>🔁 Rutinas · {mdDay ? cap(new Date(rDay + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric' }).replace('.', '')) : 'hoy'} <span style={{ color: 'rgba(95,85,150,0.7)', fontWeight: 800 }}>{doneN}/{routines.length}</span></div>
                {routines.map(({ e, r, ri }) => {
                  const on = getRoutineWeek(r, rMon)[rDi]
                  return (
                    <div key={'r' + e.id + ':' + ri} style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', borderRadius: 10, padding: '7px 9px', border: `1px solid ${on ? 'rgba(122,111,176,0.4)' : 'rgba(15,35,64,0.10)'}`, background: on ? 'rgba(122,111,176,0.10)' : 'rgba(255,255,255,0.6)', borderLeft: `3px solid ${e.color}` }}>
                      <button type="button" onClick={() => toggleRoutineWeekDay(e, ri, rMon, rDi)} title={on ? 'Marcar sin hacer' : 'Marcar hecha'} aria-label={`${r.t}: ${on ? 'marcar sin hacer' : 'marcar hecha'}`} aria-pressed={on} style={{ flexShrink: 0, height: 18, width: 18, borderRadius: 5, cursor: 'pointer', border: on ? 'none' : '1.5px solid rgba(15,35,64,0.25)', background: on ? e.color : '#fff', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{on && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}</button>
                      <button type="button" onClick={() => setRoutineStat({ eId: e.id, ri })} title="Ver racha y estadísticas" style={{ flex: '1 1 auto', minWidth: 0, textAlign: 'left', border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, fontSize: 12.5, fontWeight: 600, color: on ? '#5F5596' : '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.t}</button>
                      <span title="Rutina diaria" style={{ flexShrink: 0, fontSize: 9, fontWeight: 700, color: 'rgba(20,35,61,0.35)' }}>🔁</span>
                      {/* Tiempo dedicado (de tu registro en Tiempo, por nombre) + estimado editable por rutina */}
                      <div style={{ flexBasis: '100%', display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', paddingLeft: 26 }}>
                        {(() => { const ded = focus.minByNameOn(r.t, rDay); const est = r.estMin || 0; return (
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: ded > 0 ? '#2E6E6E' : 'rgba(20,35,61,0.45)' }}>⏱ {ded > 0 ? fmtEst(ded) : '0m'}{est > 0 ? ` de ~${fmtEst(est)}` : ''} <span style={{ fontWeight: 600, color: 'rgba(20,35,61,0.4)' }}>{mdDay ? 'ese día' : 'hoy'}</span></span>
                        ) })()}
                        {renderEstControl(`routine:${e.id}:${ri}`, r.estMin, 0, m => setRoutineEstMin(e, ri, m), true)}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })()}
          {rows.length === 0 && <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)', padding: '14px 6px' }}>Nada coincide con los filtros. Prueba quitando alguno de arriba.</div>}
          {ordRows.map(({ e, t, i }, pos) => {
            const k = planKey(e.id, t)
            const on = !!valid && valid.eId === e.id && valid.tid === t.id
            const sel = mdMultiSel.has(k)
            const done = t.status === 'Terminada'; const ps = prioStyle(t.priority); const ts = taskStyle(t.status)
            const estDay = mdDay || t.plan || ''
            const editingChip = estEditKey === k || waitEditKey === k
            return (
              <div key={k} className="ep-md-fila" style={{ position: 'relative', flexShrink: 0, display: 'flex', alignItems: 'stretch', borderRadius: 10, border: on ? '1.5px solid #10233F' : sel ? '1.5px solid #C2933A' : '1px solid rgba(15,35,64,0.10)', background: sel ? 'rgba(194,147,58,0.08)' : on ? '#fff' : 'rgba(255,255,255,0.6)', borderLeft: `3px solid ${done ? '#2E6E6E' : t.status === 'Esperando' ? '#C2933A' : ps.accent}`, overflow: editingChip ? 'visible' : 'hidden', boxShadow: on ? '0 6px 16px -12px rgba(15,35,64,0.5)' : 'none' }}>
                <button type="button" onClick={() => toggleOne(k)} aria-pressed={sel} aria-label={sel ? `Quitar «${t.t}» de la selección` : `Seleccionar «${t.t}»`} title="Seleccionar (para mover varias de una)" style={{ flexShrink: 0, width: 30, cursor: 'pointer', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ height: 18, width: 18, borderRadius: 5, border: sel ? 'none' : '1.5px solid rgba(15,35,64,0.28)', background: sel ? '#C2933A' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>{sel && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}</span>
                </button>
                {useManualOrder && <span style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', paddingRight: 4 }}>{orderNum(k, pos, orderTapMode && !done, false)}</span>}
                <button type="button" onClick={() => { if (useManualOrder && orderTapMode) orderTapToggle(k); else setMdSel({ eId: e.id, tid: t.id! }) }} style={{ flex: 1, minWidth: 0, textAlign: 'left', cursor: 'pointer', border: 'none', background: 'transparent', padding: '8px 4px 8px 2px' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: done ? 'rgba(20,35,61,0.5)' : '#16365F', textDecoration: done ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}<InsigniaTablero origen={t.origen} /></div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: e.color }} />{e.name}</span>
                    {t.featureId && (() => { const feat = (e.features || []).find(f => f.id === t.featureId); return feat ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, color: feat.color || '#5B6B86' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: feat.color || '#5B6B86' }} />{feat.t}</span> : null })()}
                    <span style={{ font: '700 9px var(--font-ui)', color: ts.c, background: ts.bg, borderRadius: 99, padding: '1px 7px' }}>{ts.label}</span>
                    {t.plan && <span style={{ font: '700 9px var(--font-ui)', color: '#2E5A9E' }}>📅 {fmtDue(t.plan)}</span>}
                    {taskDays(t).length > 1 && <span title={`En ${taskDays(t).length} días`} style={{ font: '700 9px var(--font-ui)', color: '#7A6FB0' }}>🗓{taskDays(t).length}</span>}
                  </div>
                </button>
                <span style={{ flexShrink: 0, display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, justifyContent: 'center', paddingRight: 8 }}>{rowTimeChip(k, e, i, t, estDay, 'right')}{rowWaitChip(k, e, i, t, 'right')}</span>
              </div>
            )
          })}
        </div>
        <div className="ep-md-detail" style={{ flex: 1, minWidth: 0 }}>
          {valid
            ? renderTaskDetail(valid, { onClose: () => setMdSel(null), docked: true })
            : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: 420, borderRadius: 14, border: '1px dashed rgba(15,35,64,0.14)', color: 'rgba(20,35,61,0.45)', fontSize: 13 }}>Elige una tarea de la izquierda para ver y editar su detalle.</div>}
        </div>
      </div>
    )
  }

  return {
    moveTasksTo,
    passWork,
    renderWorkFilters,
    keyToTask,
    applyPlanOrder,
    removeFromPlan,
    cycleDifficulty,
    setDifficultyVal,
    setPriorityVal,
    completeFromPlan,
    uncompleteFromPlan,
    startTapOrder,
    cancelTapOrder,
    orderTapToggle,
    commitTapOrder,
    togglePlanSel,
    patchTasksByEpic,
    followUpWaiting,
    setRoutineEstMin,
    toggleRoutineWeekDay,
    addTaskInline,
    featureFilterChipsInner,
    renderFeatureFilterChipsInline,
    iniciativaFilterChipsInner,
    renderIniciativaFilterChipsInline,
    defaultEpicId,
    ubicacionDeFiltro,
    newTaskForDay,
    openEdit,
    scopedPend,
    renderMonthPopover,
    fcTitle,
    fcDot,
    orderNum,
    rowTimeChip,
    rowWaitChip,
    matchWeekIni,
    renderEpicaChips,
    renderDayTable,
    renderMasterDetail,
  }
}
