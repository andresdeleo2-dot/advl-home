'use client'

import { type Dif, addDays, ARCHIVED, clone, prioFromDue, mondayISO, daysUntil, PRIO_RANK, prioStyle, dueTone, fmtDue, DifDots, getRoutineWeek, DAYNAMES, dayNum, dateLabel, repeatLabel, REPEAT_TONE, difStyle, weekRangeLabel } from './core'
import { cmpRoadmap, cmpFeature } from '@/lib/ordenRoadmap'
import { FiltrosPlan } from './ui'
import { dayPlanFor, dayPlansOf, estMinForDay, relocateDayPlan, applyPlanStatus, isMultiDay, planKey, doneOnDay, difForDay } from './planDia'
import { type Epica, type EpicaTask } from '@/lib/supabase'
import { useState, useRef, useEffect } from 'react'
import { useAbierta, BotonPlegar } from './plegar'
import type { Dispatch, SetStateAction } from 'react'
import type { EpicasDatos } from './useEpicas'
import type { AccionesTarea } from './useAccionesTarea'
import type { useFilasTarea } from './FilasTarea'
/* ─── Vista Semana: planner, ajuste y sprint (paso 4.3 del plan) ───
   Salió de EpicasDashboard.tsx el 2026-12-03 tal cual (paso 4 de docs/plan-partir-epicas.md).
   Recibe datos, acciones, filasTarea y el estado de pantalla que lee o cambia (ui); el estado que sólo usa esta pieza vive aquí. */

export type UiVistaSemana = {
  activeEpics: Epica[]
  boardHideDone: boolean
  boardView: "tabla" | "tablero"
  dayCapacity: number
  dayTableEdit: boolean
  isCarried: (t: EpicaTask) => boolean
  isStuck: (t: EpicaTask) => boolean
  moveDayPlanDay: (e: Epica, ti: number, fromDay: string, toDay: string) => void
  planFilter: "todas" | "avance" | "alta" | "vencidas" | "estancada" | "multidia" | "arrastre"
  planSort: "plan" | "prioridad" | "entrega" | "avance" | "epica" | "roadmap" | "feature"
  routinesOpen: boolean
  setBoardHideDone: Dispatch<SetStateAction<boolean>>
  setBoardView: Dispatch<SetStateAction<"tabla" | "tablero">>
  setDayTableEdit: Dispatch<SetStateAction<boolean>>
  setPlanFilter: Dispatch<SetStateAction<"todas" | "avance" | "alta" | "vencidas" | "estancada" | "multidia" | "arrastre">>
  setPlanSort: Dispatch<SetStateAction<"plan" | "prioridad" | "entrega" | "avance" | "epica" | "roadmap" | "feature">>
  setRoutinesOpen: Dispatch<SetStateAction<boolean>>
  setRoutineStat: Dispatch<SetStateAction<{ eId: string; ri: number; } | null>>
  setTaskView: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  setWeekDif: Dispatch<SetStateAction<"todas" | Dif>>
  setWeekEpica: Dispatch<SetStateAction<string>>
  taskDays: (t: EpicaTask) => string[]
  today: string
  viewDate: string
  weekDif: "todas" | Dif
  weekEpica: string
  weekFeature: string
  weekIniciativa: string
  workFilter: "" | "plan" | "openworked" | "unworked"
}

export function useVistaSemana(datos: EpicasDatos, acciones: AccionesTarea, filasTarea: ReturnType<typeof useFilasTarea>, ui: UiVistaSemana) {
  const { epicsRef, patchEpic, showToast } = datos
  const { maxPlanOrderFor, planTaskToDay, setTaskPlan, toggleDayPlanDone } = acciones
  const { completeFromPlan, cycleDifficulty, fcDot, matchWeekIni, newTaskForDay, orderNum, passWork, renderDayTable, renderEpicaChips, rowTimeChip, rowWaitChip, toggleRoutineWeekDay, uncompleteFromPlan } = filasTarea
  const { activeEpics, boardHideDone, boardView, dayCapacity, dayTableEdit, isCarried, isStuck, moveDayPlanDay, planFilter, planSort, routinesOpen, setBoardHideDone, setBoardView, setDayTableEdit, setPlanFilter, setPlanSort, setRoutineStat, setRoutinesOpen, setTaskView, setWeekDif, setWeekEpica, taskDays, today, viewDate, weekDif, weekEpica, weekFeature, weekIniciativa, workFilter } = ui
  const capMin = Math.max(60, (dayCapacity || 8) * 60)   // minutos por día antes de marcarlo como cargado
  const [weekDrag, setWeekDrag] = useState<string | null>(null)     // key de la tarjeta arrastrada en la vista semana
  const [sinFechaOpen, alternarSinFecha] = useAbierta('epicas.semana-sinfecha.abierta.v1')   // panel "sin fecha" (arrastrar al día) en la vista Semana
  const [weekMoveKey, setWeekMoveKey] = useState<string | null>(null) // tarjeta con el selector de día abierto (agendar por día con un toque)
  const [sinDiaOpen, alternarSinDia] = useAbierta('epicas.ajuste-sindia.abierta.v1', false)   // bandeja "Sin día" (backlog) en la vista Ajuste
  const [sprintCollapsed, setSprintCollapsed] = useState<Set<string>>(new Set()) // semanas colapsadas en Ajuste multi-semana
  const [weekOverDay, setWeekOverDay] = useState<string | null>(null)
  const weekDragRef = useRef<{ key: string; x: number; y: number; moved: boolean; fromDay?: string; over?: string | null } | null>(null)
  const [sprintDrag, setSprintDrag] = useState<string | null>(null) // tarjeta arrastrada en la vista multi-semana
  const [sprintOverCol, setSprintOverCol] = useState<string | null>(null) // lunes de la semana bajo el drag
  const [sprintOverDay, setSprintOverDay] = useState<string | null>(null) // día concreto bajo el drag (mover a ese día)
  const sprintDragRef = useRef<{ key: string; x: number; y: number; moved: boolean; day?: string | null; col?: string | null } | null>(null)
  // Escape cierra el selector de día abierto (lo escrito no se pierde: solo es un menú)
  useEffect(() => {
    if (!weekMoveKey) return
    const f = (ev: KeyboardEvent) => { if (ev.key === 'Escape') setWeekMoveKey(null) }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [weekMoveKey])
  const onWeekDown = (ev: React.PointerEvent, key: string, fromDay?: string) => {
    weekDragRef.current = { key, x: ev.clientX, y: ev.clientY, moved: false, fromDay }
    try { (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId) } catch { /* noop */ }
  }
  const onWeekMove = (ev: React.PointerEvent) => {
    const d = weekDragRef.current; if (!d) return
    if (!d.moved) {
      if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6) return
      d.moved = true; setWeekDrag(d.key)
    }
    const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null
    const over = (el?.closest('[data-weekday]') as HTMLElement | null)?.dataset.weekday ?? null
    d.over = over     // se guarda también aquí: si sueltas antes de que React repinte, el estado aún no lo sabe
    setWeekOverDay(over)
  }
  const onWeekUp = (x: { e: Epica; t: EpicaTask; i: number }) => {
    const d = weekDragRef.current
    weekDragRef.current = null
    const day = d && d.over !== undefined ? d.over : weekOverDay
    setWeekDrag(null); setWeekOverDay(null)
    if (!d) return
    if (!d.moved) { setTaskView({ eId: x.e.id, tid: x.t.id! }); return }   // fue un clic
    if (!day) return
    const fromDay = d.fromDay
    // Si arrastraste desde un "Día de trabajo" (aunque coincida con el plan), mueve ESE día
    // (moveDayPlanDay también reubica el plan si coincide). Si no, mueve el plan principal.
    const dp = fromDay ? dayPlanFor(x.t, fromDay) : undefined
    if (dp && fromDay) { if (day !== fromDay) moveDayPlanDay(x.e, x.i, fromDay, day); return }
    if (day !== x.t.plan) planTaskToDay(x.e, x.i, day, { toast: true })
  }
  const onWeekCancel = () => { weekDragRef.current = null; setWeekDrag(null); setWeekOverDay(null) }
  const onSprintDown = (ev: React.PointerEvent, key: string) => {
    sprintDragRef.current = { key, x: ev.clientX, y: ev.clientY, moved: false }
    try { (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId) } catch { /* noop */ }
  }
  const onSprintMove = (ev: React.PointerEvent) => {
    const d = sprintDragRef.current; if (!d) return
    if (!d.moved) {
      if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6) return
      d.moved = true; setSprintDrag(d.key)
    }
    const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null
    // Un día concreto tiene prioridad (mover a ESE día); si no, la semana (mismo día de la semana)
    d.day = (el?.closest('[data-sprintday]') as HTMLElement | null)?.dataset.sprintday ?? null
    d.col = (el?.closest('[data-weekcol]') as HTMLElement | null)?.dataset.weekcol ?? null
    setSprintOverDay(d.day); setSprintOverCol(d.col)
  }
  const onSprintUp = (x: { e: Epica; t: EpicaTask; i: number }) => {
    const d = sprintDragRef.current
    sprintDragRef.current = null
    const day = d && d.day !== undefined ? d.day : sprintOverDay, mon = d && d.col !== undefined ? d.col : sprintOverCol
    setSprintDrag(null); setSprintOverCol(null); setSprintOverDay(null)
    if (!d) return
    if (!d.moved) { setTaskView({ eId: x.e.id, tid: x.t.id! }); return }   // fue un clic
    if (!x.t.plan) return
    // Soltaste sobre un día → ese día exacto; sobre la columna → mismo día de esa semana
    let target = day
    if (!target && mon) { const wd = (new Date(x.t.plan + 'T00:00:00').getDay() + 6) % 7; target = addDays(mon, wd) }
    if (target && target !== x.t.plan) planTaskToDay(x.e, x.i, target, { toast: true })
  }
  const onSprintCancel = () => { sprintDragRef.current = null; setSprintDrag(null); setSprintOverCol(null); setSprintOverDay(null) }
  // Auto-balancear la semana: mueve tareas de días SOBRECARGADOS (> capacidad) a los más ligeros,
  // usando el estimado por día. Solo mueve tareas de un solo día (no las multi-día ya repartidas).
  const balanceWeek = (monday: string) => {
    const days = Array.from({ length: 7 }, (_, k) => addDays(monday, k))
    const CAP = capMin
    const items = epicsRef.current.flatMap(e => (e.tasks || []).map((t, i) => ({ e, i, t }))
      .filter(x => x.t.status !== ARCHIVED && x.t.status !== 'Terminada' && dayPlansOf(x.t).length === 0 && !!x.t.plan && days.includes(x.t.plan!))
      .map(x => ({ eId: e.id, e: x.e, i: x.i, orig: x.t.plan!, day: x.t.plan!, min: estMinForDay(x.t, x.t.plan!) })))
    const load: Record<string, number> = {}; days.forEach(d => (load[d] = 0)); items.forEach(x => (load[x.day] += x.min))
    let guard = 0
    while (guard++ < 300) {
      const heavy = days.reduce((a, b) => (load[b] > load[a] ? b : a), days[0])
      if (load[heavy] <= CAP) break
      const light = days.reduce((a, b) => (load[b] < load[a] ? b : a), days[0])
      if (light === heavy) break
      const cand = items.filter(x => x.day === heavy).sort((a, b) => a.min - b.min)[0]
      if (!cand || load[light] + cand.min >= load[heavy]) break   // sin candidato o no mejora
      load[heavy] -= cand.min; load[light] += cand.min; cand.day = light
    }
    const moves = items.filter(x => x.day !== x.orig)
    if (moves.length === 0) { showToast('La semana ya está balanceada 👌', false); return }
    // Un patch por ÉPICA (no por día destino): dos moveTasksTo seguidos clonaban la misma foto y se pisaban.
    const byE = new Map<string, typeof moves>()
    moves.forEach(m => { const a = byE.get(m.eId) || []; a.push(m); byE.set(m.eId, a) })
    const base: Record<string, number> = {}
    let n = 0
    byE.forEach((ms, eId) => {
      const fresh = epicsRef.current.find(x => x.id === eId); if (!fresh) return
      const tasks = clone(fresh.tasks)
      ms.forEach(m => {
        const t = tasks[m.i]; if (!t || t.status === 'Terminada') return
        base[m.day] = (base[m.day] ?? maxPlanOrderFor(m.day)) + 1000
        t.plan = m.day; if (!t.priority) t.priority = prioFromDue(t.due); t.planOrder = base[m.day]
        relocateDayPlan(t, m.orig, m.day); applyPlanStatus(t, m.day); n++
      })
      patchEpic(eId, { tasks })
    })
    showToast(`Balanceé la semana · moví ${n} ${n === 1 ? 'tarea' : 'tareas'}`)
  }
  /** Vista semanal tipo tablero: 7 columnas (Lun–Dom de la semana que contiene viewDate).
   *  Cada columna es un día; las tarjetas se arrastran entre días para reprogramar. */
  /** Interruptor Tablero | Tabla (+ botón editar en modo tabla) para las vistas
   *  semana / 2 sem / 3 sem / mes. Comparte la tabla con el enfoque de día. */
  const boardViewControls = (
    <>
      <div role="group" aria-label="Tablero o tabla" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 9, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)' }}>
        {([['tablero', 'Tablero'], ['tabla', 'Tabla']] as const).map(([v, label]) => {
          const onv = boardView === v
          return <button key={v} aria-pressed={onv} onClick={() => setBoardView(v)} style={{ cursor: 'pointer', border: 'none', borderRadius: 7, padding: '5px 11px', font: '700 11px var(--font-ui)', background: onv ? '#10233F' : 'transparent', color: onv ? '#F3EFE6' : 'rgba(20,35,61,0.55)' }}>{label}</button>
        })}
      </div>
      {boardView === 'tabla' && <button onClick={() => setDayTableEdit(v => !v)} title="Editar la tabla como hoja de cálculo" style={{ cursor: 'pointer', borderRadius: 9, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, border: dayTableEdit ? 'none' : '1px solid rgba(15,35,64,0.14)', ...(dayTableEdit ? { background: '#10233F', color: '#fff' } : { background: '#fff', color: 'rgba(20,35,61,0.65)' }) }}>{dayTableEdit ? '✓ Listo' : '✎ Editar tabla'}</button>}
      <span style={{ width: 1, height: 18, background: 'rgba(15,35,64,0.12)' }} />
    </>
  )
  const renderPlanWeek = () => {
    const monday = mondayISO(viewDate)
    const sunday = addDays(monday, 6)
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
    const inWeek = (t: EpicaTask) => !!t.plan && t.status !== ARCHIVED && t.plan >= monday && t.plan <= sunday
    // Épicas con tareas ESTA semana: son las únicas que aparecen en el filtro por épica.
    const weekEpics = activeEpics.filter(e => (e.tasks || []).some(inWeek))
    // Si el filtro apunta a una épica que no tiene tareas esta semana, se comporta como
    // "todas" (sin resetear el estado: al volver a una semana con esa épica, se reactiva).
    const effWeekEpica = weekEpics.some(e => e.id === weekEpica) ? weekEpica : 'todas'
    // Feature (sólo aplica con una épica elegida arriba — los Features viven dentro de ella).
    const matchWeekFeat = (t: EpicaTask) => (effWeekEpica === 'todas' || weekFeature === 'todas' || (weekFeature === 'sin' ? !t.featureId : t.featureId === weekFeature)) && matchWeekIni(t)
    // Tareas planeadas de la semana, agrupadas por día. Las de días pasados sin terminar
    // se muestran en su día (quedaron ahí), para no perderlas de vista.
    const byDay = new Map<string, { e: Epica; t: EpicaTask; i: number }[]>()
    days.forEach(d => byDay.set(d, []))
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
      if (t.status === ARCHIVED) return
      if (effWeekEpica !== 'todas' && e.id !== effWeekEpica) return
      if (weekDif !== 'todas' && (t.difficulty || '') !== weekDif) return
      if (!matchWeekFeat(t)) return
      taskDays(t).forEach(d => { if (byDay.has(d)) byDay.get(d)!.push({ e, t, i }) })   // la misma tarea en cada Día de trabajo
    }))
    // Filtro y orden compartidos con la vista de día (planFilter / planSort)
    const passF = (t: EpicaTask) => (planFilter === 'alta' ? t.priority === 'alta'
      : planFilter === 'vencidas' ? (() => { const dl = daysUntil(t.due); return dl != null && dl < 0 })()
      : planFilter === 'avance' ? (t.progressLog || []).some(x => x.d === t.plan)
      : planFilter === 'estancada' ? isStuck(t)
      : planFilter === 'multidia' ? isMultiDay(t)
      : planFilter === 'arrastre' ? isCarried(t)
      : true) && passWork(t, today)
    type WeekRow = { e: Epica; t: EpicaTask; i: number }
    const cmp = (a: WeekRow, b: WeekRow) => {
      // terminadas siempre al fondo de su columna
      const df = (a.t.status === 'Terminada' ? 1 : 0) - (b.t.status === 'Terminada' ? 1 : 0)
      if (df) return df
      if (planSort === 'prioridad') return (PRIO_RANK[a.t.priority || 'media'] - PRIO_RANK[b.t.priority || 'media']) || ((daysUntil(a.t.due) ?? 1e9) - (daysUntil(b.t.due) ?? 1e9))
      if (planSort === 'entrega') return (a.t.due || '9999-99').localeCompare(b.t.due || '9999-99')
      if (planSort === 'avance') return (b.t.progress || 0) - (a.t.progress || 0)
      if (planSort === 'epica') return a.e.name.localeCompare(b.e.name, 'es')
      if (planSort === 'roadmap') return cmpRoadmap(a, b)
      if (planSort === 'feature') return cmpFeature(a, b)
      return (a.t.planOrder ?? 1e9) - (b.t.planOrder ?? 1e9)
    }

    return (
      <>
      {/* Filtros y orden — mismos controles que en la vista de día */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '6px 0 12px', flexWrap: 'wrap' }}>
        {boardViewControls}
        {boardView === 'tablero' && (
          <select value={planSort} onChange={e => setPlanSort(e.target.value as typeof planSort)} title="Ordenar dentro de cada día" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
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
        <span style={{ width: 1, height: 18, background: 'rgba(15,35,64,0.12)' }} />
        {/* Filtro por épica */}
        {/* Sólo lista las épicas con tareas ESTA semana (o "sin épicas" si no hay ninguna) */}
        {renderEpicaChips(weekEpics, effWeekEpica)}
        {/* Filtro por dificultad */}
        <select value={weekDif} onChange={e => setWeekDif(e.target.value as typeof weekDif)} title="Filtrar por dificultad" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: weekDif !== 'todas' ? '#10233F' : 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
          <option value="todas">Toda dificultad</option>
          <option value="facil">Fácil</option>
          <option value="media">Media</option>
          <option value="dificil">Difícil</option>
        </select>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.6)', cursor: 'pointer' }} title="Ocultar tareas completadas">
          <input type="checkbox" checked={boardHideDone} onChange={e => setBoardHideDone(e.target.checked)} /> Ocultar completadas
        </label>
        {(planFilter !== 'todas' || effWeekEpica !== 'todas' || weekDif !== 'todas') && (
          <button onClick={() => { setPlanFilter('todas'); setWeekEpica('todas'); setWeekDif('todas') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11, fontWeight: 700 }}>Limpiar</button>
        )}
      </div>

      {/* Resumen de la semana: cuántas actividades, pendientes, dificultad y trabajo estimado */}
      {(() => {
        const all = [...byDay.values()].flat().filter(x => passF(x.t) && x.t.status !== 'Esperando')
        if (all.length === 0) return null
        const pend = all.filter(x => x.t.status !== 'Terminada')
        const uniqAll = new Map<string, { e: Epica; t: EpicaTask; i: number }>(); all.forEach(x => { if (x.t.id) uniqAll.set(x.t.id, x) })
        const uniqAllN = uniqAll.size || all.length
        const uniqPend = [...uniqAll.values()].filter(x => x.t.status !== 'Terminada')
        const dc = { facil: 0, media: 0, dificil: 0, sin: 0 }
        uniqPend.forEach(x => { const d = x.t.difficulty; if (d === 'facil') dc.facil++; else if (d === 'dificil') dc.dificil++; else if (d === 'media') dc.media++; else dc.sin++ })
        const totMin = days.reduce((sum, d) => sum + (byDay.get(d) || []).filter(x => x.t.status !== 'Terminada' && passF(x.t)).reduce((s, x) => s + estMinForDay(x.t, d), 0), 0)
        const hmw = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return h && r ? `${h}h ${r}m` : h ? `${h}h` : `${r}m` }
        const pill = (c: string, bg: string, label: string, n: number) => n > 0
          ? <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 99, padding: '3px 10px', font: '700 11.5px var(--font-ui)', color: c, background: bg }}><span style={{ width: 7, height: 7, borderRadius: 99, background: c }} />{label} {n}</span>
          : null
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', margin: '0 0 12px', padding: '11px 14px', borderRadius: 14, background: '#FBFAF6', border: '1px solid rgba(15,35,64,0.08)' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span className="serif" style={{ fontSize: 22, fontWeight: 600, lineHeight: 1, color: '#10233F' }}>{uniqAllN} <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}>{uniqAllN === 1 ? 'actividad' : 'actividades'}</span></span>
              <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.55)', marginTop: 2 }}>{uniqPend.length} pendientes · <b style={{ color: '#A87A2C' }}>~{hmw(totMin)}</b> de trabajo estimado</span>
            </div>
            <span style={{ width: 1, height: 30, background: 'rgba(15,35,64,0.1)' }} />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ font: '700 9.5px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.4)', marginRight: 2 }}>dificultad</span>
              {pill('#5f8a52', 'rgba(95,138,82,0.12)', 'Fácil', dc.facil)}
              {pill('#A87A2C', 'rgba(168,122,44,0.12)', 'Media', dc.media)}
              {pill('#B0522E', 'rgba(176,82,46,0.12)', 'Difícil', dc.dificil)}
              {dc.sin > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 99, padding: '3px 10px', font: '700 11.5px var(--font-ui)', color: 'rgba(20,35,61,0.5)', background: 'rgba(15,35,64,0.05)' }}>sin dificultad {dc.sin}</span>}
            </div>
          </div>
        )
      })()}

      {boardView === 'tabla' ? renderDayTable((() => { const m = new Map<string, { e: Epica; t: EpicaTask; i: number }>(); [...byDay.values()].flat().filter(x => passF(x.t) && !(boardHideDone && x.t.status === 'Terminada')).forEach(x => { if (x.t.id && !m.has(x.t.id)) m.set(x.t.id, x) }); return [...m.values()] })()) : (() => {
      // Rutinas ("las diarias") + tablero en UN solo contenedor, para que las celdas
      // de rutina cuadren columna a columna con los días de abajo. El riel izquierdo
      // nombra las rutinas; cada columna trae sus celdas de ese día arriba.
      const routines = activeEpics.flatMap(e => (e.routines || []).map((r, ri) => ({ e, r, ri })))
        .filter(x => effWeekEpica === 'todas' || x.e.id === effWeekEpica)   // respetan el filtro por épica
      const showRoutines = routines.length > 0 && routinesOpen
      const HEADER_H = 46, ROW_H = 30, railW = 132
      // Tareas SIN día (sin plan): se arrastran a un día para agendarlas. Respetan
      // los filtros de épica y dificultad de la vista.
      const unsch = activeEpics.flatMap(e => (e.tasks || []).map((t, i) => ({ e, t, i })))
        .filter(x => !x.t.plan && x.t.status !== ARCHIVED && x.t.status !== 'Terminada'
          && (effWeekEpica === 'todas' || x.e.id === effWeekEpica)
          && (weekDif === 'todas' || (x.t.difficulty || '') === weekDif)
          && matchWeekFeat(x.t))
      return (
      <>
      {unsch.length > 0 && (
        <div style={{ marginBottom: 10, border: '1px solid rgba(15,35,64,0.08)', borderRadius: 12, background: '#FBFAF6', padding: '8px 11px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <span style={{ height: 6, width: 6, borderRadius: 99, background: '#5B6B86' }} />
            <span style={{ font: '700 9px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>Sin fecha</span>
            <span style={{ fontSize: 9.5, fontWeight: 800, color: 'rgba(20,35,61,0.45)' }}>{unsch.length}</span>
            {sinFechaOpen && <span className="ep-sem-nota" style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.42)' }}>· arrastra una a un día para agendarla</span>}
            <span style={{ flex: 1 }} />
            <BotonPlegar abierta={sinFechaOpen} onClick={() => alternarSinFecha()} nombre="Sin fecha" />
          </div>
          {sinFechaOpen && (
            <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingTop: 9 }}>
              {unsch.map(x => {
                const { e, t } = x; const k = planKey(e.id, t); const dragging = weekDrag === k; const ps = prioStyle(t.priority)
                return (
                  <div key={k} onPointerDown={ev => onWeekDown(ev, k)} onPointerMove={onWeekMove} onPointerUp={() => onWeekUp(x)} onPointerCancel={onWeekCancel}
                    title={`${t.t} — arrastra a un día para agendarla`}
                    style={{ flexShrink: 0, width: 178, background: '#fff', border: '1px solid rgba(15,35,64,0.09)', borderLeft: `3px solid ${ps.accent}`, borderRadius: 9, padding: '7px 9px', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none', boxShadow: dragging ? '0 16px 26px -16px rgba(15,35,64,0.5)' : '0 1px 2px rgba(15,35,64,0.04)', opacity: weekDrag && !dragging ? 0.5 : 1, transform: dragging ? 'rotate(-1.5deg)' : 'none', transition: 'opacity .15s, box-shadow .15s' }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: '#16365F', lineHeight: 1.25, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{t.t}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 5, flexWrap: 'wrap' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: e.color }} />{e.name}</span>
                      {t.featureId && (() => { const feat = (e.features || []).find(f => f.id === t.featureId); return feat ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, color: feat.color || '#5B6B86' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: feat.color || '#5B6B86' }} />{feat.t}</span> : null })()}
                      {t.due && <span style={{ font: '700 9.5px var(--font-ui)', color: dueTone(t.due, false).c }}>{fmtDue(t.due)}</span>}
                      {t.difficulty && <DifDots d={t.difficulty} size={9} />}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
      <div className="ep-sem-tablero" style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 6, alignItems: 'flex-start' }}>
        {/* RIEL: nombres de las rutinas, alineados con sus celdas en cada columna */}
        {routines.length > 0 && (
          <div style={{ flex: `0 0 ${railW}px`, width: railW, boxSizing: 'border-box', border: '1px solid transparent' }}>
            <button onClick={() => setRoutinesOpen(o => !o)} aria-expanded={routinesOpen} title={routinesOpen ? 'Ocultar rutinas' : 'Mostrar rutinas'}
              style={{ height: HEADER_H, width: '100%', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 6, borderBottom: '1px solid transparent', border: 'none', background: 'transparent', cursor: 'pointer', padding: 0 }}>
              <span style={{ height: 6, width: 6, borderRadius: 99, background: '#A87A2C' }} />
              <span style={{ font: '700 9px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>Rutinas</span>
              <span style={{ fontSize: 9.5, fontWeight: 800, color: 'rgba(20,35,61,0.4)' }}>{routines.length}</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" style={{ marginLeft: 'auto', color: 'rgba(20,35,61,0.45)', transform: routinesOpen ? 'none' : 'rotate(-90deg)', transition: 'transform .15s' }}><path d="m6 9 6 6 6-6" /></svg>
            </button>
            {routinesOpen && routines.map(({ e, r, ri }) => {
              const wk = getRoutineWeek(r, monday); const n = wk.filter(Boolean).length
              const nc = n >= 5 ? '#2E6E6E' : n >= 3 ? '#A87A2C' : 'rgba(20,35,61,0.42)'
              return (
                <button key={e.id + ':' + ri} onClick={() => setRoutineStat({ eId: e.id, ri })} title={`Ver estadísticas de ${r.t}`}
                  style={{ height: ROW_H, width: '100%', boxSizing: 'border-box', borderTop: '1px solid rgba(15,35,64,0.05)', borderLeft: 'none', borderRight: 'none', borderBottom: 'none', display: 'flex', alignItems: 'center', gap: 6, background: 'transparent', cursor: 'pointer', padding: '0 2px', textAlign: 'left' }}>
                  <span style={{ width: 8, height: 8, borderRadius: 99, background: e.color, flexShrink: 0 }} />
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.t}</span>
                  <span style={{ marginLeft: 'auto', fontSize: 9.5, fontWeight: 800, color: nc, flexShrink: 0 }}>{n}/7</span>
                </button>
              )
            })}
          </div>
        )}
        {days.map(d => {
          const full = byDay.get(d)!.filter(x => passF(x.t))
          const list = full.filter(x => !(boardHideDone && x.t.status === 'Terminada')).sort(cmp)
          const isTd = d === today
          const past = d < today
          const wd = (new Date(d + 'T00:00:00').getDay() + 6) % 7   // 0 = lunes
          const isWeekend = wd >= 5
          const over = weekOverDay === d && !!weekDrag
          const pend = full.filter(x => x.t.status !== 'Terminada').length
          const done = full.length - pend
          const allDone = full.length > 0 && pend === 0
          const dayMin = full.filter(x => x.t.status !== 'Terminada').reduce((s, x) => s + estMinForDay(x.t, d), 0)
          const dayHrs = dayMin >= 60 ? `${Math.round(dayMin / 60 * 10) / 10}h` : `${dayMin}m`
          const overloaded = dayMin > capMin   // más de la capacidad del día (la misma con la que balancea)
          return (
            <div key={d} data-weekday={d} className="ep-sem-col"
              style={{ flex: '1 1 150px', minWidth: 150, maxWidth: 320, boxSizing: 'border-box', borderRadius: 14, background: over ? 'rgba(194,147,58,0.08)' : isTd ? 'rgba(194,147,58,0.05)' : isWeekend ? 'rgba(15,35,64,0.02)' : '#FBFAF6', border: over ? '1.5px dashed #C2933A' : isTd ? '1.5px solid rgba(194,147,58,0.5)' : '1px solid rgba(15,35,64,0.08)', overflow: 'hidden', opacity: past && !over ? 0.85 : 1, transition: 'background .15s, border-color .15s' }}>
              {/* Cabecera del día — altura fija para que las rutinas cuadren con el riel */}
              <div style={{ height: HEADER_H, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 7, padding: '0 10px', borderBottom: '1px solid rgba(15,35,64,0.06)' }}>
                <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: isTd ? '#A87A2C' : 'rgba(20,35,61,0.55)' }}>{DAYNAMES[wd].slice(0, 3)}</span>
                <span className="serif" style={{ fontSize: 18, fontWeight: 600, lineHeight: 1, color: isTd ? '#A87A2C' : '#10233F', fontVariantNumeric: 'tabular-nums' }}>{dayNum(d)}</span>
                {fcDot(d)}
                {list.length > 0 && (
                  <span style={{ height: 15, padding: '0 6px', borderRadius: 99, display: 'inline-flex', alignItems: 'center', font: '700 9.5px/1 var(--font-ui)', background: allDone ? 'rgba(62,142,142,0.14)' : 'rgba(194,147,58,0.14)', color: allDone ? '#2E6E6E' : '#A87A2C' }}>{allDone ? '✓' : `${done}/${full.length}`}</span>
                )}
                {dayMin > 0 && (
                  <span title={`≈ ${dayHrs} de trabajo estimado por dificultad${overloaded ? ' · demasiado, reparte algunas' : ''}`} style={{ height: 15, padding: '0 6px', borderRadius: 99, display: 'inline-flex', alignItems: 'center', font: '700 9.5px/1 var(--font-ui)', background: overloaded ? 'rgba(176,82,46,0.14)' : 'rgba(15,35,64,0.06)', color: overloaded ? '#B0522E' : 'rgba(20,35,61,0.5)' }}>~{dayHrs}</span>
                )}
                <span style={{ flex: 1 }} />
                <button onClick={() => newTaskForDay(d)} className="ep-tocar" aria-label={`Nueva tarea para ${dateLabel(d)}`} title="Nueva tarea este día"
                  style={{ height: 22, width: 22, borderRadius: 6, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.55)', fontSize: 14, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
              </div>

              {/* Rutinas de este día — una celda por rutina, alineada con el riel de nombres */}
              {showRoutines && (
                <div style={{ padding: '0 8px', background: isTd ? 'rgba(194,147,58,0.03)' : 'transparent' }}>
                  {routines.map(({ e, r, ri }) => {
                    const on = getRoutineWeek(r, monday)[wd]; const future = d > today
                    return (
                      <div key={e.id + ':' + ri} style={{ height: ROW_H, boxSizing: 'border-box', borderTop: '1px solid rgba(15,35,64,0.05)', display: 'flex', alignItems: 'center' }}>
                        <button onClick={() => toggleRoutineWeekDay(e, ri, monday, wd)} aria-label={`${r.t} · ${DAYNAMES[wd]} ${dayNum(d)}`} title={`${r.t} · ${DAYNAMES[wd]} ${dayNum(d)}${on ? ' · hecha' : ''}`}
                          style={{ flex: 1, height: 22, borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', border: on ? 'none' : isTd ? '1.5px solid rgba(194,147,58,0.5)' : '1px solid rgba(15,35,64,0.12)', background: on ? e.color : future ? 'rgba(15,35,64,0.015)' : '#fff', opacity: future && !on ? 0.55 : 1, color: '#fff', transition: 'background .12s' }}>
                          {on && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}
                        </button>
                      </div>
                    )
                  })}
                  <div style={{ height: 1, background: 'rgba(15,35,64,0.08)', margin: '7px 0 1px' }} />
                </div>
              )}

              {/* Tarjetas del día */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7, padding: '8px', minHeight: 64 }}>
                {list.length === 0 && (
                  <button onClick={() => newTaskForDay(d)} style={{ borderRadius: 10, border: '1px dashed rgba(15,35,64,0.14)', background: 'transparent', padding: '14px 8px', textAlign: 'center', fontSize: 11, fontWeight: 600, color: over ? '#A87A2C' : 'rgba(20,35,61,0.4)', cursor: 'pointer' }}>{over ? 'Soltar aquí' : '+ Agregar'}</button>
                )}
                {list.map(x => {
                    const { e, t, i } = x
                    const k = planKey(e.id, t)
                    const dragging = weekDrag === k
                    const tdone = t.status === 'Terminada'
                    const ps = prioStyle(t.priority)
                    const dt = dueTone(t.due, tdone)
                    const dpFor = dayPlanFor(t, d)                 // sesión de ESTE día (multi-día)
                    const dayW = !tdone && doneOnDay(t, d)          // trabajado/hecho este día (◐)
                    return (
                      <div key={`${k}:${d}`}
                        onPointerDown={ev => onWeekDown(ev, k, d)} onPointerMove={onWeekMove}
                        onPointerUp={() => onWeekUp(x)} onPointerCancel={onWeekCancel}
                        title={`${t.t} — arrastra a otro día para reprogramar`}
                        style={{ position: 'relative', background: dayW ? 'rgba(194,147,58,0.08)' : '#fff', border: '1px solid rgba(15,35,64,0.09)', borderLeft: `3px solid ${tdone ? '#2E6E6E' : dayW ? '#C2933A' : ps.accent}`, borderRadius: 9, padding: '8px 9px', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none', boxShadow: dragging ? '0 16px 26px -16px rgba(15,35,64,0.5)' : '0 1px 2px rgba(15,35,64,0.04)', opacity: weekDrag && !dragging ? 0.5 : 1, transform: dragging ? 'rotate(-1.5deg)' : 'none', transition: 'opacity .15s, box-shadow .15s' }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7 }}>
                          <button onClick={ev => { ev.stopPropagation(); if (dpFor) toggleDayPlanDone(e, i, d); else if (!tdone) completeFromPlan(e, i); else uncompleteFromPlan(e, i) }} onPointerDown={ev => ev.stopPropagation()}
                            className="ep-tocar" aria-label={dpFor ? 'Marcar trabajado este día' : (tdone ? 'Marcar sin terminar' : 'Marcar terminada')} title={dpFor ? (dpFor.done ? 'Trabajado este día · clic para desmarcar' : 'Marcar: trabajé este día') : (tdone ? 'Marcar sin terminar' : 'Marcar terminada')}
                            style={{ flexShrink: 0, marginTop: 1, height: 18, width: 18, borderRadius: 99, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', border: tdone ? 'none' : dayW ? '1.5px solid #C2933A' : '1.5px solid rgba(15,35,64,0.25)', background: tdone ? '#2E6E6E' : '#fff', color: tdone ? '#fff' : '#C2933A' }}>
                            {tdone ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg> : dayW ? <span style={{ fontSize: 10, lineHeight: 1 }}>◐</span> : null}
                          </button>
                          <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.25, color: tdone ? 'rgba(20,35,61,0.45)' : '#16365F', textDecoration: tdone ? 'line-through' : 'none' }}>{t.t}{taskDays(t).length > 1 && <span title={`En ${taskDays(t).length} días`} style={{ marginLeft: 4, font: '700 8.5px var(--font-ui)', color: '#7A6FB0' }}>🗓{taskDays(t).length}</span>}</div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', marginTop: 6, paddingLeft: 25 }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: e.color }} />{e.name}</span>
                          {t.featureId && (() => { const feat = (e.features || []).find(f => f.id === t.featureId); return feat ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, color: feat.color || '#5B6B86' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: feat.color || '#5B6B86' }} />{feat.t}</span> : null })()}
                          {t.due && <span style={{ font: '700 9.5px var(--font-ui)', color: dt.c, background: dt.bg, border: `1px solid ${dt.border}`, borderRadius: 99, padding: '1px 6px' }}>{fmtDue(t.due)}</span>}
                          {t.repeat && <span title={`Se repite ${repeatLabel(t.repeat)}`} style={{ font: '700 9.5px var(--font-ui)', color: REPEAT_TONE.c }}>↻</span>}
                          {/* Dificultad editable en la tarjeta: clic cicla sin fácil → media → difícil */}
                          <button onClick={ev => { ev.stopPropagation(); cycleDifficulty(e, i) }} onPointerDown={ev => ev.stopPropagation()}
                            title={t.difficulty ? `Dificultad: ${difStyle(t.difficulty).label} · clic para cambiar` : 'Poner dificultad'} aria-label={t.difficulty ? `Dificultad ${difStyle(t.difficulty).label}: cambiar` : 'Poner dificultad'} className="ep-tocar"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 3, cursor: 'pointer', border: 'none', borderRadius: 99, padding: t.difficulty ? '1px 6px' : '1px 3px', background: t.difficulty ? difStyle(t.difficulty).bg : 'transparent', color: t.difficulty ? difStyle(t.difficulty).c : 'rgba(20,35,61,0.4)' }}>
                            <DifDots d={t.difficulty} size={9} />{t.difficulty && <span style={{ font: '700 9.5px var(--font-ui)' }}>{difStyle(t.difficulty).label}</span>}
                          </button>
                          {typeof t.progress === 'number' && <span style={{ fontSize: 9.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span>}
                          {estMinForDay(t, d) > 0 && <span title={dayPlanFor(t, d)?.estMin ? 'Tu estimado ese día' : 'Estimado'} style={{ font: '700 9px var(--font-ui)', color: 'rgba(20,35,61,0.4)' }}>~{Math.round(estMinForDay(t, d) / 60 * 10) / 10}h</span>}
                          <button onClick={ev => { ev.stopPropagation(); setWeekMoveKey(weekMoveKey === k ? null : k) }} onPointerDown={ev => ev.stopPropagation()} title="Mover a otro día de la semana" aria-label={`Mover «${t.t}» a otro día`} className="ep-tocar" style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', border: 'none', background: 'transparent', color: weekMoveKey === k ? '#A87A2C' : 'rgba(20,35,61,0.4)', cursor: 'pointer', fontSize: 12, padding: '0 2px' }}>📅</button>
                        </div>
                        {weekMoveKey === k && (
                          <div onPointerDown={ev => ev.stopPropagation()} style={{ display: 'flex', gap: 3, marginTop: 7, paddingLeft: 25 }}>
                            {days.map((dd, di) => { const cur = t.plan === dd; return (
                              <button key={dd} onClick={ev => { ev.stopPropagation(); setTaskPlan(e, i, dd); setWeekMoveKey(null) }} onPointerDown={ev => ev.stopPropagation()} title={`Mover a ${DAYNAMES[di]} ${dayNum(dd)}`} style={{ flex: 1, height: 24, borderRadius: 6, cursor: 'pointer', border: cur ? 'none' : '1px solid rgba(15,35,64,0.14)', background: cur ? '#10233F' : '#fff', color: cur ? '#fff' : 'rgba(20,35,61,0.6)', font: '700 10px var(--font-ui)' }}>{['L', 'M', 'X', 'J', 'V', 'S', 'D'][di]}</button>
                            ) })}
                          </div>
                        )}
                      </div>
                    )
                  })}
              </div>
            </div>
          )
        })}
      </div>
      </>
      )
      })()}
      </>
    )
  }
  // Chip compacto reusable (vista Ajuste y multi-semana). `weekDays` = los 7 días de SU semana
  // (para el popover 📅). `fromDay` != null si viene de un día (habilita "Sin día").
  const ajusteChip = (x: { e: Epica; t: EpicaTask; i: number }, weekDays: string[], fromDay: string | null) => {
    const { e, t, i } = x; const k = planKey(e.id, t); const done = t.status === 'Terminada'; const dragging = weekDrag === k
    const workedDay = !done && !!fromDay && doneOnDay(t, fromDay)
    const dpFor = fromDay ? dayPlanFor(t, fromDay) : undefined
    const nDays = taskDays(t).length
    const dfd = difForDay(t, fromDay || t.plan || '')
    const em = estMinForDay(t, fromDay || t.plan || '')
    return (
      <div key={fromDay ? `${k}:${fromDay}` : k} className="ep-aj-chip" style={{ position: 'relative', maxWidth: '100%', minWidth: 0 }}>
        <div onPointerDown={ev => onWeekDown(ev, k, fromDay || undefined)} onPointerMove={onWeekMove} onPointerUp={() => onWeekUp(x)} onPointerCancel={onWeekCancel}
          title={`${t.t} — clic para abrir · arrástrala a otro día`}
          className="ep-aj-chip-in" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, maxWidth: '100%', boxSizing: 'border-box', background: done ? '#fff' : workedDay ? 'rgba(194,147,58,0.10)' : '#fff', border: '1px solid rgba(15,35,64,0.10)', borderLeft: `3px solid ${done ? '#2E6E6E' : workedDay ? '#C2933A' : prioStyle(t.priority).accent}`, borderRadius: 8, padding: '5px 8px', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none', opacity: done ? 0.6 : (weekDrag && !dragging ? 0.5 : 1), boxShadow: dragging ? '0 12px 22px -14px rgba(15,35,64,0.5)' : 'none' }}>
          <button onClick={ev => { ev.stopPropagation(); if (dpFor && fromDay) toggleDayPlanDone(e, i, fromDay); else if (!done) completeFromPlan(e, i); else uncompleteFromPlan(e, i) }} onPointerDown={ev => ev.stopPropagation()} title={dpFor ? (dpFor.done ? 'Marcar: no trabajado ese día' : 'Marcar: trabajé este día') : (done ? 'Marcar sin terminar' : 'Marcar terminada')} aria-label={dpFor ? (dpFor.done ? 'Marcar como no trabajada ese día' : 'Marcar como trabajada este día') : (done ? 'Marcar sin terminar' : 'Marcar terminada')} className="ep-tocar" style={{ flexShrink: 0, height: 15, width: 15, borderRadius: 99, cursor: 'pointer', border: done ? 'none' : workedDay ? '1.5px solid #C2933A' : '1.5px solid rgba(15,35,64,0.28)', background: done ? '#2E6E6E' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: done ? '#fff' : '#C2933A' }}>{done ? <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5"><path d="M20 6 9 17l-5-5" /></svg> : workedDay ? <span style={{ fontSize: 9, lineHeight: 1 }}>◐</span> : null}</button>
          <span style={{ width: 7, height: 7, borderRadius: 99, background: e.color, flexShrink: 0 }} />
          <span style={{ fontSize: 12, fontWeight: 600, color: done ? 'rgba(20,35,61,0.45)' : '#16365F', textDecoration: done ? 'line-through' : 'none', maxWidth: 180, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} className="ep-aj-tit">{t.t}</span>
          {dfd && <span title={`Dificultad ${difStyle(dfd).label}${dpFor?.difficulty ? ' (ese día)' : ''}`} style={{ flexShrink: 0, display: 'inline-flex' }}><DifDots d={dfd} size={8} /></span>}
          {em > 0 && <span style={{ flexShrink: 0, font: '700 9.5px var(--font-ui)', color: 'rgba(20,35,61,0.4)' }} title={dpFor?.estMin ? 'Tu estimado ese día' : 'Estimado'}>~{Math.round(em / 60 * 10) / 10}h</span>}
          {nDays > 1 && <span title={`Agendada en ${nDays} días`} style={{ flexShrink: 0, font: '700 8.5px var(--font-ui)', color: '#7A6FB0' }}>🗓{nDays}</span>}
          <button onClick={ev => { ev.stopPropagation(); setWeekMoveKey(weekMoveKey === k ? null : k) }} onPointerDown={ev => ev.stopPropagation()} title="Mover a otro día" aria-label={`Mover «${t.t}» a otro día`} className="ep-tocar" style={{ flexShrink: 0, border: 'none', background: 'transparent', color: weekMoveKey === k ? '#A87A2C' : 'rgba(20,35,61,0.35)', cursor: 'pointer', fontSize: 12, padding: 0 }}>📅</button>
        </div>
        {weekMoveKey === k && (
          <div onPointerDown={ev => ev.stopPropagation()} style={{ position: 'absolute', top: 'calc(100% + 3px)', left: 0, zIndex: 20, display: 'flex', gap: 3, padding: 6, background: '#fff', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 10, boxShadow: '0 16px 30px -18px rgba(15,35,64,0.6)' }}>
            {weekDays.map((dd, di) => { const cur = t.plan === dd; return <button key={dd} onClick={ev => { ev.stopPropagation(); planTaskToDay(e, i, dd, { toast: true }); setWeekMoveKey(null) }} title={`Mover a ${DAYNAMES[di]} ${dayNum(dd)}`} style={{ height: 26, width: 26, borderRadius: 6, cursor: 'pointer', border: cur ? 'none' : '1px solid rgba(15,35,64,0.14)', background: cur ? '#10233F' : '#fff', color: cur ? '#fff' : 'rgba(20,35,61,0.6)', font: '700 10px var(--font-ui)' }}>{['L', 'M', 'X', 'J', 'V', 'S', 'D'][di]}</button> })}
            {fromDay && <button onClick={ev => { ev.stopPropagation(); setTaskPlan(e, i, ''); setWeekMoveKey(null) }} title="Quitar de la semana (sin día)" style={{ height: 26, padding: '0 8px', borderRadius: 6, cursor: 'pointer', border: '1px solid rgba(176,82,46,0.3)', background: 'rgba(176,82,46,0.06)', color: '#B0522E', font: '700 10px var(--font-ui)' }}>Sin día</button>}
          </div>
        )}
      </div>
    )
  }
  // Un carril de día (ancho completo) con sus chips. `items` sin ordenar; se ordena aquí.
  const ajusteLane = (d: string, items: { e: Epica; t: EpicaTask; i: number }[], weekDays: string[]) => {
    const sorted = [...items].sort((a, b) => ((a.t.status === 'Terminada' ? 1 : 0) - (b.t.status === 'Terminada' ? 1 : 0)) || ((a.t.planOrder ?? 1e9) - (b.t.planOrder ?? 1e9)))
    const isTd = d === today; const past = d < today
    const wd = (new Date(d + 'T00:00:00').getDay() + 6) % 7
    const over = weekOverDay === d && !!weekDrag
    const pendN = sorted.filter(x => x.t.status !== 'Terminada').length
    const doneN = sorted.length - pendN
    const dayMin = sorted.filter(x => x.t.status !== 'Terminada').reduce((s, x) => s + estMinForDay(x.t, d), 0)
    const dayHrs = dayMin >= 60 ? `${Math.round(dayMin / 60 * 10) / 10}h` : `${dayMin}m`
    const overloaded = dayMin > capMin
    return (
      <div key={d} data-weekday={d} className="ep-aj-lane" style={{ display: 'flex', gap: 12, alignItems: 'stretch', borderRadius: 14, background: over ? 'rgba(194,147,58,0.08)' : isTd ? 'rgba(194,147,58,0.04)' : '#FBFAF6', border: over ? '1.5px dashed #C2933A' : isTd ? '1.5px solid rgba(194,147,58,0.45)' : '1px solid rgba(15,35,64,0.08)', opacity: past && !over ? 0.9 : 1, transition: 'background .15s' }}>
        <div className="ep-aj-dia" style={{ flex: '0 0 96px', width: 96, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 3, padding: '11px 12px', borderRight: '1px solid rgba(15,35,64,0.06)' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: isTd ? '#A87A2C' : 'rgba(20,35,61,0.55)' }}>{DAYNAMES[wd].slice(0, 3)}</span>
            <span className="serif" style={{ fontSize: 18, fontWeight: 600, lineHeight: 1, color: isTd ? '#A87A2C' : '#10233F', fontVariantNumeric: 'tabular-nums' }}>{dayNum(d)}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
            {sorted.length > 0 && <span style={{ font: '700 9.5px var(--font-ui)', color: doneN === sorted.length ? '#2E6E6E' : '#A87A2C' }}>{doneN}/{sorted.length}</span>}
            {dayMin > 0 && <span title={`≈ ${dayHrs} estimado por dificultad${overloaded ? ' · demasiado, reparte' : ''}`} style={{ borderRadius: 99, padding: '0 6px', font: '700 9.5px var(--font-ui)', color: overloaded ? '#B0522E' : 'rgba(20,35,61,0.5)', background: overloaded ? 'rgba(176,82,46,0.12)' : 'rgba(15,35,64,0.05)' }}>~{dayHrs}</span>}
          </div>
          <button onClick={() => newTaskForDay(d)} title="Nueva tarea este día" aria-label={`Nueva tarea para ${dateLabel(d)}`} className="ep-tocar" style={{ marginTop: 2, alignSelf: 'flex-start', height: 22, padding: '0 8px', borderRadius: 6, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.55)', font: '700 11px var(--font-ui)' }}>+ tarea</button>
        </div>
        <div className="ep-aj-cuerpo" style={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'flex-start', alignContent: 'flex-start', padding: '11px 12px' }}>
          {sorted.length === 0
            ? <span style={{ fontSize: 11.5, color: over ? '#A87A2C' : 'rgba(20,35,61,0.35)', padding: '4px 0' }}>{over ? 'Soltar aquí' : 'Sin actividades · arrastra una o toca “+ tarea”'}</span>
            : sorted.map(x => ajusteChip(x, weekDays, d))}
        </div>
      </div>
    )
  }
  /** Vista "Ajuste": carriles horizontales por día (ancho completo) con chips compactos,
   *  para VER muchas actividades de un vistazo y REPARTIRLAS por la semana (arrastrar o 📅).
   *  Resuelve el problema de las columnas angostas donde todo se amontona en un día. */
  const renderPlanAjuste = () => {
    const monday = mondayISO(viewDate)
    const sunday = addDays(monday, 6)
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
    const inWeek = (t: EpicaTask) => !!t.plan && t.status !== ARCHIVED && t.plan >= monday && t.plan <= sunday
    const weekEpics = activeEpics.filter(e => (e.tasks || []).some(inWeek))
    const effWeekEpica = weekEpics.some(e => e.id === weekEpica) ? weekEpica : 'todas'
    const passF = (t: EpicaTask) => (planFilter === 'alta' ? t.priority === 'alta'
      : planFilter === 'vencidas' ? (() => { const dl = daysUntil(t.due); return dl != null && dl < 0 })()
      : planFilter === 'avance' ? (t.progressLog || []).some(x => x.d === t.plan)
      : planFilter === 'estancada' ? isStuck(t)
      : planFilter === 'multidia' ? isMultiDay(t)
      : planFilter === 'arrastre' ? isCarried(t)
      : true) && passWork(t, today)
    const matchWeekFeat = (t: EpicaTask) => (effWeekEpica === 'todas' || weekFeature === 'todas' || (weekFeature === 'sin' ? !t.featureId : t.featureId === weekFeature)) && matchWeekIni(t)
    const matchF = (e: Epica, t: EpicaTask) => (effWeekEpica === 'todas' || e.id === effWeekEpica) && (weekDif === 'todas' || (t.difficulty || '') === weekDif) && passF(t) && matchWeekFeat(t)
    const byDay = new Map<string, { e: Epica; t: EpicaTask; i: number }[]>()
    days.forEach(d => byDay.set(d, []))
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => { if (t.status !== ARCHIVED && matchF(e, t)) taskDays(t).forEach(d => { if (byDay.has(d)) byDay.get(d)!.push({ e, t, i }) }) }))
    // Carga TOTAL del día (todas las épicas, SIN filtro): para estimar la carga real
    // aunque estés filtrando por una épica y muevas actividades.
    const byDayTotal = new Map<string, { e: Epica; t: EpicaTask }[]>()
    days.forEach(d => byDayTotal.set(d, []))
    activeEpics.forEach(e => (e.tasks || []).forEach(t => { if (t.status !== ARCHIVED && t.status !== 'Esperando') taskDays(t).forEach(d => { if (byDayTotal.has(d)) byDayTotal.get(d)!.push({ e, t }) }) }))
    const filtering = effWeekEpica !== 'todas' || weekFeature !== 'todas' || weekIniciativa !== 'todas' || weekDif !== 'todas' || planFilter !== 'todas' || workFilter !== ''
    const cmp = (a: { t: EpicaTask }, b: { t: EpicaTask }) => ((a.t.status === 'Terminada' ? 1 : 0) - (b.t.status === 'Terminada' ? 1 : 0)) || ((a.t.planOrder ?? 1e9) - (b.t.planOrder ?? 1e9))
    const sinDia = activeEpics.flatMap(e => (e.tasks || []).map((t, i) => ({ e, t, i }))).filter(x => taskDays(x.t).length === 0 && x.t.status !== ARCHIVED && x.t.status !== 'Terminada' && x.t.status !== 'Esperando' && matchF(x.e, x.t))
    const all = [...byDay.values()].flat().filter(x => x.t.status !== 'Esperando')
    const pend = all.filter(x => x.t.status !== 'Terminada')
    // Únicas: una tarea multi-día cuenta UNA vez para "N actividades" y la dificultad (aunque salga en varios días).
    const uniqAll = new Map<string, { e: Epica; t: EpicaTask; i: number }>(); all.forEach(x => { if (x.t.id) uniqAll.set(x.t.id, x) })
    const uniqAllN = uniqAll.size || all.length
    const uniqPend = [...uniqAll.values()].filter(x => x.t.status !== 'Terminada')
    // Horas: suma el estimado POR DÍA de cada aparición (multi-día NO se cuenta de más).
    const totMin = days.reduce((sum, d) => sum + (byDay.get(d) || []).filter(x => x.t.status !== 'Terminada').reduce((s, x) => s + estMinForDay(x.t, d), 0), 0)
    const dc = { facil: 0, media: 0, dificil: 0, sin: 0 }; uniqPend.forEach(x => { const d = x.t.difficulty; if (d === 'facil') dc.facil++; else if (d === 'dificil') dc.dificil++; else if (d === 'media') dc.media++; else dc.sin++ })
    const hmw = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return h && r ? `${h}h ${r}m` : h ? `${h}h` : `${r}m` }

    const chip = (x: { e: Epica; t: EpicaTask; i: number }, fromDay: string | null, laneList?: { e: Epica; t: EpicaTask; i: number }[]) => {
      const { e, t, i } = x; const k = planKey(e.id, t); const done = t.status === 'Terminada'; const dragging = weekDrag === k
      // ¿Se trabajó ESTE día? (hay avance en la bitácora con la fecha del carril). Se pinta en dorado
      // aunque no esté terminada, para que se note que ese día sí le metiste mano.
      const workedMinDay = fromDay ? (t.progressLog || []).filter(p => p.d === fromDay).reduce((s, p) => s + (typeof (p as { min?: number }).min === 'number' ? (p as { min?: number }).min! : 0), 0) : 0
      const workedDay = !done && !!fromDay && doneOnDay(t, fromDay)
      const nDays = taskDays(t).length
      const dpFor = fromDay ? dayPlanFor(t, fromDay) : undefined   // sesión de ESTE día (si la tarea es multi-día)
      return (
        <div key={fromDay ? `${k}:${fromDay}` : k} className="ep-aj-chip" style={{ position: 'relative', maxWidth: '100%', minWidth: 0 }}>
          <div onPointerDown={ev => onWeekDown(ev, k, fromDay || undefined)} onPointerMove={onWeekMove} onPointerUp={() => onWeekUp(x)} onPointerCancel={onWeekCancel}
            title={`${t.t} — clic para abrir · arrástrala a otro día${workedDay ? `\n◐ trabajada este día${workedMinDay > 0 ? ` · ${Math.round(workedMinDay)}m` : ''}` : ''}`}
            className="ep-aj-chip-in" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, maxWidth: '100%', boxSizing: 'border-box', background: done ? '#fff' : workedDay ? 'rgba(194,147,58,0.10)' : '#fff', border: '1px solid rgba(15,35,64,0.10)', borderLeft: `3px solid ${done ? '#2E6E6E' : workedDay ? '#C2933A' : prioStyle(t.priority).accent}`, borderRadius: 8, padding: '5px 8px', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none', opacity: done ? 0.6 : (weekDrag && !dragging ? 0.5 : 1), boxShadow: dragging ? '0 12px 22px -14px rgba(15,35,64,0.5)' : 'none' }}>
            <button onClick={ev => { ev.stopPropagation(); if (dpFor && fromDay) toggleDayPlanDone(e, i, fromDay); else if (!done) completeFromPlan(e, i); else uncompleteFromPlan(e, i) }} onPointerDown={ev => ev.stopPropagation()} title={dpFor ? (dpFor.done ? 'Marcar: no trabajado ese día' : 'Marcar: trabajé este día') : (done ? 'Marcar sin terminar' : 'Marcar terminada')} aria-label={dpFor ? (dpFor.done ? 'Marcar como no trabajada ese día' : 'Marcar como trabajada este día') : (done ? 'Marcar sin terminar' : 'Marcar terminada')} className="ep-tocar" style={{ flexShrink: 0, height: 15, width: 15, borderRadius: 99, cursor: 'pointer', border: done ? 'none' : workedDay ? '1.5px solid #C2933A' : '1.5px solid rgba(15,35,64,0.28)', background: done ? '#2E6E6E' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: done ? '#fff' : '#C2933A' }}>{done ? <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5"><path d="M20 6 9 17l-5-5" /></svg> : workedDay ? <span style={{ fontSize: 9, lineHeight: 1 }}>◐</span> : null}</button>
            <span style={{ width: 7, height: 7, borderRadius: 99, background: e.color, flexShrink: 0 }} />
            {/* Número de orden ese día (sólo lectura; en Ajuste se reordena arrastrando entre días) */}
            {laneList && !done && (() => { const op = laneList.findIndex(y => planKey(y.e.id, y.t) === k); return op >= 0 ? <span style={{ flexShrink: 0, display: 'inline-flex' }}>{orderNum(k, op, false, false)}</span> : null })()}
            <span style={{ fontSize: 12, fontWeight: 600, color: done ? 'rgba(20,35,61,0.45)' : '#16365F', textDecoration: done ? 'line-through' : 'none', maxWidth: 180, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} className="ep-aj-tit">{t.t}</span>
            {(() => { const dfd = difForDay(t, fromDay || t.plan || ''); return dfd ? <span title={`Dificultad ${difStyle(dfd).label}${dayPlanFor(t, fromDay || '')?.difficulty ? ' (ese día)' : ''}`} style={{ flexShrink: 0, display: 'inline-flex' }}><DifDots d={dfd} size={8} /></span> : null })()}
            {/* Chip de tiempo (claro y tocable · sin abrir la tarea) */}
            {rowTimeChip(k, e, i, t, fromDay || t.plan || '')}
            {/* Marca "En espera" (sólo si ya lo está; se marca desde Día/Detalle/detalle) */}
            {t.status === 'Esperando' && rowWaitChip(k, e, i, t)}
            {nDays > 1 && <span title={`Agendada en ${nDays} días`} style={{ flexShrink: 0, font: '700 8.5px var(--font-ui)', color: '#7A6FB0' }}>🗓{nDays}</span>}
            <button onClick={ev => { ev.stopPropagation(); setWeekMoveKey(weekMoveKey === k ? null : k) }} onPointerDown={ev => ev.stopPropagation()} title="Mover a otro día" aria-label={`Mover «${t.t}» a otro día`} className="ep-tocar" style={{ flexShrink: 0, border: 'none', background: 'transparent', color: weekMoveKey === k ? '#A87A2C' : 'rgba(20,35,61,0.35)', cursor: 'pointer', fontSize: 12, padding: 0 }}>📅</button>
          </div>
          {weekMoveKey === k && (
            <div onPointerDown={ev => ev.stopPropagation()} style={{ position: 'absolute', top: 'calc(100% + 3px)', left: 0, zIndex: 20, display: 'flex', gap: 3, padding: 6, background: '#fff', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 10, boxShadow: '0 16px 30px -18px rgba(15,35,64,0.6)' }}>
              {days.map((dd, di) => { const cur = t.plan === dd; return <button key={dd} onClick={ev => { ev.stopPropagation(); planTaskToDay(e, i, dd, { toast: true }); setWeekMoveKey(null) }} title={`Mover a ${DAYNAMES[di]} ${dayNum(dd)}`} style={{ height: 26, width: 26, borderRadius: 6, cursor: 'pointer', border: cur ? 'none' : '1px solid rgba(15,35,64,0.14)', background: cur ? '#10233F' : '#fff', color: cur ? '#fff' : 'rgba(20,35,61,0.6)', font: '700 10px var(--font-ui)' }}>{['L', 'M', 'X', 'J', 'V', 'S', 'D'][di]}</button> })}
              {fromDay && <button onClick={ev => { ev.stopPropagation(); setTaskPlan(e, i, ''); setWeekMoveKey(null) }} title="Quitar de la semana (sin día)" style={{ height: 26, padding: '0 8px', borderRadius: 6, cursor: 'pointer', border: '1px solid rgba(176,82,46,0.3)', background: 'rgba(176,82,46,0.06)', color: '#B0522E', font: '700 10px var(--font-ui)' }}>Sin día</button>}
            </div>
          )}
        </div>
      )
    }

    return (
      <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '6px 0 12px', flexWrap: 'wrap' }}>
        {renderEpicaChips(weekEpics, effWeekEpica)}
        <select value={weekDif} onChange={e => setWeekDif(e.target.value as typeof weekDif)} title="Filtrar por dificultad" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: weekDif !== 'todas' ? '#10233F' : 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
          <option value="todas">Toda dificultad</option><option value="facil">Fácil</option><option value="media">Media</option><option value="dificil">Difícil</option>
        </select>
        {(effWeekEpica !== 'todas' || weekDif !== 'todas' || planFilter !== 'todas') && <button onClick={() => { setPlanFilter('todas'); setWeekEpica('todas'); setWeekDif('todas') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11, fontWeight: 700 }}>Limpiar</button>}
      </div>

      {all.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', margin: '0 0 12px', padding: '11px 14px', borderRadius: 14, background: '#FBFAF6', border: '1px solid rgba(15,35,64,0.08)' }}>
          <span className="serif" style={{ fontSize: 22, fontWeight: 600, lineHeight: 1, color: '#10233F' }}>{uniqAllN} <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}>{uniqAllN === 1 ? 'actividad' : 'actividades'}</span></span>
          <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.55)' }} title="Horas = suma del estimado de cada día (una tarea en varios días suma sus porciones, no de más).">{uniqPend.length} pendientes · <b style={{ color: '#A87A2C' }}>~{hmw(totMin)}</b> estimado</span>
          <span style={{ width: 1, height: 26, background: 'rgba(15,35,64,0.1)' }} />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {dc.facil > 0 && <span style={{ borderRadius: 99, padding: '3px 9px', font: '700 11px var(--font-ui)', color: '#5f8a52', background: 'rgba(95,138,82,0.12)' }}>Fácil {dc.facil}</span>}
            {dc.media > 0 && <span style={{ borderRadius: 99, padding: '3px 9px', font: '700 11px var(--font-ui)', color: '#A87A2C', background: 'rgba(168,122,44,0.12)' }}>Media {dc.media}</span>}
            {dc.dificil > 0 && <span style={{ borderRadius: 99, padding: '3px 9px', font: '700 11px var(--font-ui)', color: '#B0522E', background: 'rgba(176,82,46,0.12)' }}>Difícil {dc.dificil}</span>}
            {dc.sin > 0 && <span style={{ borderRadius: 99, padding: '3px 9px', font: '700 11px var(--font-ui)', color: 'rgba(20,35,61,0.5)', background: 'rgba(15,35,64,0.05)' }}>sin dif {dc.sin}</span>}
          </div>
          <button onClick={() => balanceWeek(monday)} title={`Mueve tareas de días con más de ${dayCapacity || 8}h a los días más ligeros de la semana`} style={{ marginLeft: 'auto', cursor: 'pointer', borderRadius: 9, padding: '6px 12px', font: '700 12px var(--font-ui)', border: '1px solid rgba(122,111,176,0.4)', background: 'rgba(122,111,176,0.08)', color: '#5F5596', whiteSpace: 'nowrap' }}>⚖ Balancear</button>
        </div>
      )}

      {sinDia.length > 0 && (
        <div style={{ marginBottom: 12, borderRadius: 14, border: '1px dashed rgba(15,35,64,0.16)', background: 'rgba(15,35,64,0.015)', overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', flexWrap: 'wrap' }}>
            <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.55)' }}>Sin día</span>
            <span style={{ font: '800 11px var(--font-ui)', color: '#A87A2C' }}>{sinDia.length}</span>
            <span className="ep-sem-nota" style={{ fontSize: 11, color: 'rgba(20,35,61,0.45)' }}>· mándalas a un día con 📅 o arrástralas</span>
            <span style={{ marginLeft: 'auto' }}><BotonPlegar abierta={sinDiaOpen} onClick={() => alternarSinDia()} nombre="Sin día" /></span>
          </div>
          {sinDiaOpen && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '0 14px 12px' }}>{sinDia.slice(0, 60).map(x => chip(x, null))}</div>}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {days.map(d => {
          const items = byDay.get(d)!.sort(cmp)
          const isTd = d === today; const past = d < today
          const wd = (new Date(d + 'T00:00:00').getDay() + 6) % 7
          const over = weekOverDay === d && !!weekDrag
          const pendN = items.filter(x => x.t.status !== 'Terminada').length
          const doneN = items.length - pendN
          const dayMin = items.filter(x => x.t.status !== 'Terminada').reduce((s, x) => s + estMinForDay(x.t, d), 0)
          const dayHrs = dayMin >= 60 ? `${Math.round(dayMin / 60 * 10) / 10}h` : `${dayMin}m`
          const overloaded = dayMin > capMin
          return (
            <div key={d} data-weekday={d} className="ep-aj-lane" style={{ display: 'flex', gap: 12, alignItems: 'stretch', borderRadius: 14, background: over ? 'rgba(194,147,58,0.08)' : isTd ? 'rgba(194,147,58,0.04)' : '#FBFAF6', border: over ? '1.5px dashed #C2933A' : isTd ? '1.5px solid rgba(194,147,58,0.45)' : '1px solid rgba(15,35,64,0.08)', opacity: past && !over ? 0.9 : 1, transition: 'background .15s' }}>
              <div className="ep-aj-dia" style={{ flex: filtering ? '0 0 122px' : '0 0 96px', width: filtering ? 122 : 96, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 3, padding: '11px 12px', borderRight: '1px solid rgba(15,35,64,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                  <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: isTd ? '#A87A2C' : 'rgba(20,35,61,0.55)' }}>{DAYNAMES[wd].slice(0, 3)}</span>
                  <span className="serif" style={{ fontSize: 18, fontWeight: 600, lineHeight: 1, color: isTd ? '#A87A2C' : '#10233F', fontVariantNumeric: 'tabular-nums' }}>{dayNum(d)}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                  {/* Contador del día: SIEMPRE el total real del día (todas las épicas, incluidas las
                      hechas), aunque haya filtro. Al filtrar se añade cuántas coinciden con el filtro. */}
                  {(() => {
                    const tot = byDayTotal.get(d) || []
                    const totLen = tot.length || items.length
                    if (totLen === 0) return null
                    const totDone = tot.length ? tot.filter(x => x.t.status === 'Terminada').length : doneN
                    return <span title={filtering ? `${totDone} hechas de ${totLen} actividades ese día (total, todas las épicas). ${items.length} coinciden con el filtro.` : `${totDone} hechas de ${totLen}`} style={{ font: '700 9.5px var(--font-ui)', color: totDone === totLen ? '#2E6E6E' : '#A87A2C' }}>{totDone}/{totLen}{filtering && items.length !== totLen && <span style={{ color: 'rgba(20,35,61,0.4)' }}> · {items.length} filtr.</span>}</span>
                  })()}
                  {dayMin > 0 && <span title={`≈ ${dayHrs} estimado por dificultad${overloaded ? ' · demasiado, reparte' : ''}`} style={{ borderRadius: 99, padding: '0 6px', font: '700 9.5px var(--font-ui)', color: overloaded ? '#B0522E' : 'rgba(20,35,61,0.5)', background: overloaded ? 'rgba(176,82,46,0.12)' : 'rgba(15,35,64,0.05)' }}>~{dayHrs}</span>}
                </div>
                {/* Carga TOTAL del día (TODAS las épicas, sin filtro) — visible al filtrar. */}
                {filtering && (() => {
                  const totPend = byDayTotal.get(d)!.filter(x => x.t.status !== 'Terminada')
                  if (totPend.length === 0) return null
                  const withDif = totPend.filter(x => difForDay(x.t, d))
                  const tMin = withDif.reduce((s, x) => s + estMinForDay(x.t, d), 0)   // sólo las que tienen dificultad (ese día)
                  const tHrs = tMin >= 60 ? `${Math.round(tMin / 60 * 10) / 10}h` : `${tMin}m`
                  const tOver = tMin > capMin
                  const nSin = totPend.length - withDif.length
                  const tdc = { facil: 0, media: 0, dificil: 0 }; withDif.forEach(x => { const dd = difForDay(x.t, d); if (dd === 'facil') tdc.facil++; else if (dd === 'dificil') tdc.dificil++; else tdc.media++ })
                  return (
                    <div title={`Carga TOTAL del día (todas las épicas): ${totPend.length} actividades pendientes.\n~${tHrs} estimado sólo de las que tienen dificultad (fácil 45m · media 2h · difícil 4h).${nSin ? `\n${nSin} sin dificultad (no se estiman).` : ''}`} style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', marginTop: 2, paddingTop: 3, borderTop: '1px dashed rgba(15,35,64,0.1)' }}>
                      <span style={{ font: '700 8px/1 var(--font-ui)', letterSpacing: '.05em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.4)' }}>Todo el día</span>
                      <span style={{ font: '800 11px var(--font-ui)', color: tOver ? '#B0522E' : '#10233F' }}>{totPend.length}</span>
                      {tdc.facil > 0 && <span title="Fácil" style={{ font: '700 8.5px var(--font-ui)', color: '#5f8a52' }}>F{tdc.facil}</span>}
                      {tdc.media > 0 && <span title="Media" style={{ font: '700 8.5px var(--font-ui)', color: '#A87A2C' }}>M{tdc.media}</span>}
                      {tdc.dificil > 0 && <span title="Difícil" style={{ font: '700 8.5px var(--font-ui)', color: '#B0522E' }}>D{tdc.dificil}</span>}
                      {nSin > 0 && <span title="Sin dificultad (no se estiman)" style={{ font: '700 8.5px var(--font-ui)', color: 'rgba(20,35,61,0.4)' }}>·{nSin} s/dif</span>}
                      {tMin > 0 && <span title="Estimado por dificultad" style={{ font: '700 9px var(--font-ui)', color: tOver ? '#B0522E' : 'rgba(20,35,61,0.45)' }}>~{tHrs}</span>}
                    </div>
                  )
                })()}
                <button onClick={() => newTaskForDay(d)} title="Nueva tarea este día" aria-label={`Nueva tarea para ${dateLabel(d)}`} className="ep-tocar" style={{ marginTop: 2, alignSelf: 'flex-start', height: 22, padding: '0 8px', borderRadius: 6, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.55)', font: '700 11px var(--font-ui)' }}>+ tarea</button>
              </div>
              <div className="ep-aj-cuerpo" style={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'flex-start', alignContent: 'flex-start', padding: '11px 12px' }}>
                {items.length === 0
                  ? <span style={{ fontSize: 11.5, color: over ? '#A87A2C' : 'rgba(20,35,61,0.35)', padding: '4px 0' }}>{over ? 'Soltar aquí' : 'Sin actividades · arrastra una o toca “+ tarea”'}</span>
                  : items.map(x => chip(x, d, items))}
              </div>
            </div>
          )
        })}
      </div>
      </>
    )
  }
  /** Vista "Ajuste" MULTI-SEMANA (2 y 3 semanas): por cada semana, un bloque colapsable con
   *  su resumen + los 7 carriles de día con chips compactos. Mismo enfoque que Ajuste, pero
   *  a través de varias semanas (para repartir con más horizonte). */
  const renderSprintAjuste = (weekMondays: string[]) => {
    const hStart = weekMondays[0]
    const hEnd = addDays(weekMondays[weekMondays.length - 1], 6)
    const inHorizon = (t: EpicaTask) => !!t.plan && t.status !== ARCHIVED && t.plan >= hStart && t.plan <= hEnd
    const horizonEpics = activeEpics.filter(e => (e.tasks || []).some(inHorizon))
    const effEpica = horizonEpics.some(e => e.id === weekEpica) ? weekEpica : 'todas'
    const passF = (t: EpicaTask) => (planFilter === 'alta' ? t.priority === 'alta'
      : planFilter === 'vencidas' ? (() => { const dl = daysUntil(t.due); return dl != null && dl < 0 })()
      : planFilter === 'avance' ? (t.progressLog || []).some(x => x.d === t.plan)
      : planFilter === 'estancada' ? isStuck(t)
      : planFilter === 'multidia' ? isMultiDay(t)
      : planFilter === 'arrastre' ? isCarried(t)
      : true) && passWork(t, today)
    const matchHorFeat = (t: EpicaTask) => (effEpica === 'todas' || weekFeature === 'todas' || (weekFeature === 'sin' ? !t.featureId : t.featureId === weekFeature)) && matchWeekIni(t)
    const matchF = (e: Epica, t: EpicaTask) => (effEpica === 'todas' || e.id === effEpica) && (weekDif === 'todas' || (t.difficulty || '') === weekDif) && passF(t) && matchHorFeat(t)
    const sinDia = activeEpics.flatMap(e => (e.tasks || []).map((t, i) => ({ e, t, i }))).filter(x => taskDays(x.t).length === 0 && x.t.status !== ARCHIVED && x.t.status !== 'Terminada' && x.t.status !== 'Esperando' && matchF(x.e, x.t))
    const firstWeekDays = Array.from({ length: 7 }, (_, k) => addDays(weekMondays[0], k))
    const hmw = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return h && r ? `${h}h ${r}m` : h ? `${h}h` : `${r}m` }
    const thisMon = mondayISO(today)
    return (
      <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '6px 0 12px', flexWrap: 'wrap' }}>
        {renderEpicaChips(horizonEpics, effEpica)}
        <select value={weekDif} onChange={e => setWeekDif(e.target.value as typeof weekDif)} title="Filtrar por dificultad" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: weekDif !== 'todas' ? '#10233F' : 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
          <option value="todas">Toda dificultad</option><option value="facil">Fácil</option><option value="media">Media</option><option value="dificil">Difícil</option>
        </select>
        {(effEpica !== 'todas' || weekDif !== 'todas' || planFilter !== 'todas') && <button onClick={() => { setPlanFilter('todas'); setWeekEpica('todas'); setWeekDif('todas') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11, fontWeight: 700 }}>Limpiar</button>}
      </div>

      {sinDia.length > 0 && (
        <div style={{ marginBottom: 12, borderRadius: 14, border: '1px dashed rgba(15,35,64,0.16)', background: 'rgba(15,35,64,0.015)', overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', flexWrap: 'wrap' }}>
            <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.55)' }}>Sin día</span>
            <span style={{ font: '800 11px var(--font-ui)', color: '#A87A2C' }}>{sinDia.length}</span>
            <span className="ep-sem-nota" style={{ fontSize: 11, color: 'rgba(20,35,61,0.45)' }}>· mándalas a un día con 📅 (van a la 1ª semana) o arrástralas</span>
            <span style={{ marginLeft: 'auto' }}><BotonPlegar abierta={sinDiaOpen} onClick={() => alternarSinDia()} nombre="Sin día" /></span>
          </div>
          {sinDiaOpen && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '0 14px 12px' }}>{sinDia.slice(0, 60).map(x => ajusteChip(x, firstWeekDays, null))}</div>}
        </div>
      )}

      {weekMondays.map(wm => {
        const days = Array.from({ length: 7 }, (_, k) => addDays(wm, k))
        const byDay = new Map<string, { e: Epica; t: EpicaTask; i: number }[]>()
        days.forEach(d => byDay.set(d, []))
        activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => { if (t.status !== ARCHIVED && matchF(e, t)) taskDays(t).forEach(d => { if (byDay.has(d)) byDay.get(d)!.push({ e, t, i }) }) }))
        const all = [...byDay.values()].flat().filter(x => x.t.status !== 'Esperando'); const pend = all.filter(x => x.t.status !== 'Terminada')
        const uniqW = new Map<string, { e: Epica; t: EpicaTask; i: number }>(); all.forEach(x => { if (x.t.id) uniqW.set(x.t.id, x) })
        const uniqWN = uniqW.size || all.length
        const uniqWPend = [...uniqW.values()].filter(x => x.t.status !== 'Terminada').length
        const wMin = days.reduce((sum, d) => sum + (byDay.get(d) || []).filter(x => x.t.status !== 'Terminada').reduce((s, x) => s + estMinForDay(x.t, d), 0), 0)
        // Semanas con tareas: abiertas por defecto. Semanas VACÍAS: colapsadas por defecto
        // (para no mostrar 7 carriles vacíos). El clic invierte el default en ambos casos.
        const collapsed = all.length > 0 ? sprintCollapsed.has(wm) : !sprintCollapsed.has(wm)
        const isThisWeek = wm === thisMon
        return (
          <div key={wm} style={{ marginBottom: 14, border: `1px solid ${isThisWeek ? 'rgba(194,147,58,0.35)' : 'rgba(15,35,64,0.08)'}`, borderRadius: 16, overflow: 'hidden' }}>
            <button aria-expanded={!collapsed} aria-label={`${collapsed ? 'Abrir' : 'Cerrar'} la semana ${weekRangeLabel(wm)}`} onClick={() => setSprintCollapsed(s => { const n = new Set(s); if (n.has(wm)) n.delete(wm); else n.add(wm); return n })} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', cursor: 'pointer', border: 'none', background: isThisWeek ? 'rgba(194,147,58,0.08)' : '#FBFAF6', padding: '11px 14px' }}>
              <span className="serif" style={{ fontSize: 16, fontWeight: 600, color: '#10233F' }}>{weekRangeLabel(wm)}</span>
              {isThisWeek && <span style={{ font: '700 9px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: '#A87A2C', border: '1px solid rgba(194,147,58,0.4)', borderRadius: 99, padding: '1px 7px' }}>Esta semana</span>}
              <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.55)' }}>{uniqWN} act · {uniqWPend} pend · <b style={{ color: '#A87A2C' }}>~{hmw(wMin)}</b></span>
              <span style={{ marginLeft: 'auto', fontSize: 12, color: 'rgba(20,35,61,0.45)', transform: collapsed ? 'rotate(-90deg)' : 'none', transition: 'transform .15s' }}>▾</span>
            </button>
            {!collapsed && <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10 }}>{days.map(d => ajusteLane(d, byDay.get(d)!, days))}</div>}
          </div>
        )
      })}
      </>
    )
  }
  /** Vista multi-semana (2 sem / 3 sem / mes) tipo sprint: una columna por semana,
   *  con las tareas agrupadas por día. Arrastra una tarjeta a otra semana para
   *  reprogramarla (mismo día de la semana). Comparte filtros con la vista semana. */
  const renderPlanSprint = (weekMondays: string[]) => {
    const hStart = weekMondays[0]
    const hEnd = addDays(weekMondays[weekMondays.length - 1], 6)
    const inHorizon = (t: EpicaTask) => !!t.plan && t.status !== ARCHIVED && t.plan >= hStart && t.plan <= hEnd
    const horizonEpics = activeEpics.filter(e => (e.tasks || []).some(inHorizon))
    const effEpica = horizonEpics.some(e => e.id === weekEpica) ? weekEpica : 'todas'
    const passF = (t: EpicaTask) => (planFilter === 'alta' ? t.priority === 'alta'
      : planFilter === 'vencidas' ? (() => { const dl = daysUntil(t.due); return dl != null && dl < 0 })()
      : planFilter === 'avance' ? (t.progressLog || []).some(x => x.d === t.plan)
      : planFilter === 'estancada' ? isStuck(t)
      : planFilter === 'multidia' ? isMultiDay(t)
      : planFilter === 'arrastre' ? isCarried(t)
      : true) && passWork(t, today)
    const matchHorFeat = (t: EpicaTask) => (effEpica === 'todas' || weekFeature === 'todas' || (weekFeature === 'sin' ? !t.featureId : t.featureId === weekFeature)) && matchWeekIni(t)
    type Row = { e: Epica; t: EpicaTask; i: number }
    const cmp = (a: Row, b: Row) => {
      const df = (a.t.status === 'Terminada' ? 1 : 0) - (b.t.status === 'Terminada' ? 1 : 0)
      if (df) return df
      if (planSort === 'prioridad') return (PRIO_RANK[a.t.priority || 'media'] - PRIO_RANK[b.t.priority || 'media']) || ((daysUntil(a.t.due) ?? 1e9) - (daysUntil(b.t.due) ?? 1e9))
      if (planSort === 'entrega') return (a.t.due || '9999-99').localeCompare(b.t.due || '9999-99')
      if (planSort === 'avance') return (b.t.progress || 0) - (a.t.progress || 0)
      if (planSort === 'epica') return a.e.name.localeCompare(b.e.name, 'es')
      if (planSort === 'roadmap') return cmpRoadmap(a, b)
      if (planSort === 'feature') return cmpFeature(a, b)
      return (a.t.planOrder ?? 1e9) - (b.t.planOrder ?? 1e9)
    }
    const cols = weekMondays.map(mon => {
      const sun = addDays(mon, 6)
      const items: Row[] = []
      activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
        if (!t.plan || t.status === ARCHIVED || t.plan < mon || t.plan > sun) return
        if (effEpica !== 'todas' && e.id !== effEpica) return
        if (weekDif !== 'todas' && (t.difficulty || '') !== weekDif) return
        if (!passF(t)) return
        if (!matchHorFeat(t)) return
        items.push({ e, t, i })
      }))
      return { mon, sun, items }
    })

    return (
      <>
      {/* Filtros — iguales que en la vista semana */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '6px 0 12px', flexWrap: 'wrap' }}>
        {boardViewControls}
        {boardView === 'tablero' && (
          <select value={planSort} onChange={e => setPlanSort(e.target.value as typeof planSort)} title="Ordenar dentro de cada día" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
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
        <span style={{ width: 1, height: 18, background: 'rgba(15,35,64,0.12)' }} />
        {renderEpicaChips(horizonEpics, effEpica)}
        <select value={weekDif} onChange={e => setWeekDif(e.target.value as typeof weekDif)} title="Filtrar por dificultad" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: weekDif !== 'todas' ? '#10233F' : 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
          <option value="todas">Toda dificultad</option>
          <option value="facil">Fácil</option><option value="media">Media</option><option value="dificil">Difícil</option>
        </select>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.6)', cursor: 'pointer' }} title="Ocultar tareas completadas">
          <input type="checkbox" checked={boardHideDone} onChange={e => setBoardHideDone(e.target.checked)} /> Ocultar completadas
        </label>
        {(planFilter !== 'todas' || effEpica !== 'todas' || weekDif !== 'todas') && (
          <button onClick={() => { setPlanFilter('todas'); setWeekEpica('todas'); setWeekDif('todas') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11, fontWeight: 700 }}>Limpiar</button>
        )}
      </div>

      {boardView === 'tabla' ? renderDayTable(cols.flatMap(c => c.items).filter(x => !(boardHideDone && x.t.status === 'Terminada')), { groupByWeek: true }) : (() => {
      // Pocas semanas (2/3 sem): las columnas llenan el ancho. Muchas (mes): ancho
      // fijo y scroll horizontal, para que no se aplasten.
      const wide = cols.length <= 3
      return (
      <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 6, alignItems: 'flex-start' }}>
        {cols.map(({ mon, sun, items }) => {
          const hasToday = today >= mon && today <= sun
          const pend = items.filter(x => x.t.status !== 'Terminada').length
          const done = items.length - pend
          const allDone = items.length > 0 && pend === 0
          const over = sprintOverCol === mon && !sprintOverDay && !!sprintDrag
          // Tarjetas visibles (respetan "ocultar completadas"), agrupadas por día.
          const dayMap = new Map<string, Row[]>()
          items.filter(x => !(boardHideDone && x.t.status === 'Terminada'))
            .forEach(x => { const k = x.t.plan!; if (!dayMap.has(k)) dayMap.set(k, []); dayMap.get(k)!.push(x) })
          // Los 7 días de la semana como zonas de destino: los vacíos sólo aparecen al arrastrar.
          const weekDays = Array.from({ length: 7 }, (_, k) => addDays(mon, k))
          const shownDays = weekDays.filter(dk => (dayMap.get(dk)?.length || 0) > 0 || !!sprintDrag)
          const visibleCount = [...dayMap.values()].reduce((n, a) => n + a.length, 0)
          return (
            <div key={mon} data-weekcol={mon}
              style={{ flex: wide ? '1 1 0' : '0 0 320px', minWidth: wide ? 240 : 300, maxWidth: wide ? 640 : 380, boxSizing: 'border-box', borderRadius: 15, background: over ? 'rgba(194,147,58,0.07)' : hasToday ? 'rgba(194,147,58,0.04)' : '#FBFAF6', border: over ? '1.5px dashed #C2933A' : hasToday ? '1.5px solid rgba(194,147,58,0.5)' : '1px solid rgba(15,35,64,0.08)', overflow: 'hidden', transition: 'background .15s, border-color .15s' }}>
              {/* Cabecera de la semana (sprint) */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '11px 13px 9px', borderBottom: '1px solid rgba(15,35,64,0.06)' }}>
                {hasToday && <span title="Semana en curso" style={{ width: 7, height: 7, borderRadius: 99, background: '#A87A2C', flexShrink: 0 }} />}
                <span className="serif" style={{ fontStyle: 'italic', fontWeight: 600, fontSize: 15, color: hasToday ? '#A87A2C' : '#10233F' }}>{weekRangeLabel(mon)}</span>
                {items.length > 0 && (
                  <span style={{ height: 16, padding: '0 6px', borderRadius: 99, display: 'inline-flex', alignItems: 'center', font: '700 9.5px/1 var(--font-ui)', background: allDone ? 'rgba(62,142,142,0.14)' : 'rgba(194,147,58,0.14)', color: allDone ? '#2E6E6E' : '#A87A2C' }}>{allDone ? '✓' : `${done}/${items.length}`}</span>
                )}
                <span style={{ flex: 1 }} />
                <button onClick={() => newTaskForDay(hasToday ? today : mon)} className="ep-tocar" aria-label={`Nueva tarea la semana de ${weekRangeLabel(mon)}`} title="Nueva tarea esta semana"
                  style={{ height: 22, width: 22, borderRadius: 6, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.55)', fontSize: 14, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '8px', minHeight: 70 }}>
                {visibleCount === 0 && !sprintDrag && (
                  <div style={{ borderRadius: 10, border: '1px dashed rgba(15,35,64,0.14)', padding: '16px 8px', textAlign: 'center', fontSize: 11, fontWeight: 600, color: over ? '#A87A2C' : 'rgba(20,35,61,0.4)' }}>{items.length > 0 ? 'Todo completado ✦' : 'Sin tareas'}</div>
                )}
                {shownDays.map(dk => {
                  const wd = (new Date(dk + 'T00:00:00').getDay() + 6) % 7
                  const isTd = dk === today
                  const dayItems = (dayMap.get(dk) || []).sort(cmp)
                  const dayOver = sprintOverDay === dk && !!sprintDrag
                  return (
                    <div key={dk} data-sprintday={dk}
                      style={{ borderRadius: 8, padding: dayOver ? 3 : 0, background: dayOver ? 'rgba(194,147,58,0.10)' : 'transparent', outline: dayOver ? '1.5px dashed #C2933A' : 'none', transition: 'background .1s' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 2px 4px' }}>
                        <span style={{ font: '800 9.5px/1 var(--font-ui)', letterSpacing: '.07em', textTransform: 'uppercase', color: isTd ? '#A87A2C' : dayItems.length ? 'rgba(20,35,61,0.55)' : 'rgba(20,35,61,0.3)' }}>{DAYNAMES[wd].slice(0, 3)} {dayNum(dk)}</span>
                        {isTd && <span style={{ font: '800 8px/1 var(--font-ui)', letterSpacing: '.06em', color: '#fff', background: '#A87A2C', borderRadius: 99, padding: '2px 6px' }}>HOY</span>}
                        {dayItems.length > 0 && <span style={{ font: '700 9px/1 var(--font-ui)', color: 'rgba(20,35,61,0.4)' }}>{dayItems.length}</span>}
                        <span style={{ height: 1, flex: 1, background: 'rgba(15,35,64,0.08)' }} />
                      </div>
                      {dayItems.length === 0 && sprintDrag && (
                        <div style={{ borderRadius: 8, border: '1px dashed rgba(15,35,64,0.16)', padding: '7px', textAlign: 'center', fontSize: 10, fontWeight: 600, color: dayOver ? '#A87A2C' : 'rgba(20,35,61,0.4)' }}>{dayOver ? 'Soltar aquí' : '—'}</div>
                      )}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {dayItems.map(x => {
                          const { e, t, i } = x
                          const k = planKey(e.id, t)
                          const dragging = sprintDrag === k
                          const tdone = t.status === 'Terminada'
                          const ps = prioStyle(t.priority)
                          const dt = dueTone(t.due, tdone)
                          return (
                            <div key={k}
                              onPointerDown={ev => onSprintDown(ev, k)} onPointerMove={onSprintMove}
                              onPointerUp={() => onSprintUp(x)} onPointerCancel={onSprintCancel}
                              title={`${t.t} — arrastra a otro día o semana para reprogramar`}
                              style={{ background: '#fff', border: '1px solid rgba(15,35,64,0.09)', borderLeft: `3px solid ${tdone ? '#2E6E6E' : ps.accent}`, borderRadius: 9, padding: '7px 9px', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none', boxShadow: dragging ? '0 16px 26px -16px rgba(15,35,64,0.5)' : '0 1px 2px rgba(15,35,64,0.04)', opacity: sprintDrag && !dragging ? 0.5 : 1, transform: dragging ? 'rotate(-1.5deg)' : 'none', transition: 'opacity .15s, box-shadow .15s' }}>
                              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7 }}>
                                <button onClick={ev => { ev.stopPropagation(); if (!tdone) completeFromPlan(e, i); else uncompleteFromPlan(e, i) }} onPointerDown={ev => ev.stopPropagation()}
                                  className="ep-tocar" aria-label={tdone ? 'Marcar sin terminar' : 'Marcar terminada'} title={tdone ? 'Marcar sin terminar' : 'Marcar terminada'}
                                  style={{ flexShrink: 0, marginTop: 1, height: 18, width: 18, borderRadius: 99, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', border: tdone ? 'none' : '1.5px solid rgba(15,35,64,0.25)', background: tdone ? '#2E6E6E' : '#fff', color: '#fff' }}>
                                  {tdone && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}
                                </button>
                                <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.25, color: tdone ? 'rgba(20,35,61,0.45)' : '#16365F', textDecoration: tdone ? 'line-through' : 'none' }}>{t.t}</div>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', marginTop: 6, paddingLeft: 25 }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: e.color }} />{e.name}</span>
                                {t.featureId && (() => { const feat = (e.features || []).find(f => f.id === t.featureId); return feat ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, color: feat.color || '#5B6B86' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: feat.color || '#5B6B86' }} />{feat.t}</span> : null })()}
                                {t.due && <span style={{ font: '700 9.5px var(--font-ui)', color: dt.c, background: dt.bg, border: `1px solid ${dt.border}`, borderRadius: 99, padding: '1px 6px' }}>{fmtDue(t.due)}</span>}
                                {t.repeat && <span title={`Se repite ${repeatLabel(t.repeat)}`} style={{ font: '700 9.5px var(--font-ui)', color: REPEAT_TONE.c }}>↻</span>}
                                <button onClick={ev => { ev.stopPropagation(); cycleDifficulty(e, i) }} onPointerDown={ev => ev.stopPropagation()}
                                  title={t.difficulty ? `Dificultad: ${difStyle(t.difficulty).label} · clic para cambiar` : 'Poner dificultad'} aria-label={t.difficulty ? `Dificultad ${difStyle(t.difficulty).label}: cambiar` : 'Poner dificultad'} className="ep-tocar"
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 3, cursor: 'pointer', border: 'none', borderRadius: 99, padding: t.difficulty ? '1px 6px' : '1px 3px', background: t.difficulty ? difStyle(t.difficulty).bg : 'transparent', color: t.difficulty ? difStyle(t.difficulty).c : 'rgba(20,35,61,0.4)' }}>
                                  <DifDots d={t.difficulty} size={9} />{t.difficulty && <span style={{ font: '700 9.5px var(--font-ui)' }}>{difStyle(t.difficulty).label}</span>}
                                </button>
                                {typeof t.progress === 'number' && <span style={{ fontSize: 9.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span>}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      )
      })()}
      </>
    )
  }

  return {
    onWeekDown,
    onWeekMove,
    onWeekUp,
    onWeekCancel,
    onSprintDown,
    onSprintMove,
    onSprintUp,
    onSprintCancel,
    balanceWeek,
    renderPlanWeek,
    ajusteChip,
    ajusteLane,
    renderPlanAjuste,
    renderSprintAjuste,
    renderPlanSprint,
  }
}
