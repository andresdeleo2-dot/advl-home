'use client'

/* Pestaña Plan: calendario de un día (hecho a la izquierda, plan a la derecha) con arrastrar, estirar,
   editar horas y registrar lo ya hecho. El presupuesto del día llega como `budget` (Presupuesto.tsx). */

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react'
import { subirCalificacion, traerCalificaciones, juntarCalificaciones } from '@/lib/calificacionDia'
import SiteHeader from '@/components/SiteHeader'
import PushReminders from '@/components/PushReminders'
import {
  AREAS, ACTIVITIES, DAY_NAMES, KEY, defaults, hm, clock, parse, iso,
  DOW_CHIPS, blockActiveOn, daysLabel, DIRTY_KEY, rowKey, addRows, settleDirty, corregirInicio,
  type AppData, type Area, type ScheduledBlock, type Block, type HistoryRow, type ResultadoInicio,
  pickSession, sameJ, mergeLocal, reconciliar,
} from '@/lib/tiempo'
import HoraInicioInput from '@/components/HoraInicioInput'
import type { Epica, EpicaTask, EpicaSubtask, EpicaTaskLink, EpicaTaskComment, EpicaProgressEntry, EpicaMilestone, EpicaRoutine, EpicaLink, EpicaFeature } from '@/lib/supabase'
import { taskStyle, fmtDue, safeUrl, uid, isoToLocalInput, cap, typeColor, completeRecurring, hexA, calcCalibration, effCalFactor, PersonaPicker, obsidianHeredadas, linkTarget, isObsidianUrl, type PersonaOpt } from '@/components/epicas/core'
import PersonaExpediente from '@/components/PersonaExpediente'
import { armarDia, capacidadAprendida, curvaEnergia, inicioAprendido, minutosTarea, puntajeTarea, cabezaTarea, minutosRutina, rutinaCubierta, registrosSospechosos, huecosLibres, normal, type PresItem } from '@/lib/presupuesto'
import { PresupuestoDia, HoyAhora, GuardiaSesion, RegistrosSospechosos, PRES_CSS, pendienteLinea, type PresLinea, type PresSug, type PresResumen, type PresFijo, type AhoraBloque } from './Presupuesto'
import type { Persona, Vida } from '@/lib/persona-card'
import { sanitizeHtml } from '@/lib/sanitize'
import { readWaitSince, markWaitSince, waitAgeDays, waitAgeLabel, WAIT_NUDGE_DAYS, WAIT_REASONS_SIMPLE, waitMeta as waitMetaT } from '@/lib/waiting'
import { isAutoNote, fmtLogDate } from '@/lib/tareas'
import { fechasClave, fechasClaveVisibles, plazoFechaClave, tonoFechaClave } from '@/lib/hitos'
import Confetti from '@/components/Confetti'
import TaskLinks from '@/components/TaskLinks'
import BreakButton from '@/components/BreakButton'
import ActividadTarea from '@/components/epicas/ActividadTarea'
import { LBL, Meeting, QuickStart, SERIF, TodayTask, actBtn, addDaysISO, card, estDurForDay, longDayOf, planBtn, weekNav, weekOfISO } from './comun'

/** Plan de hoy: calendario de UN día. Se arrastran las tareas (columna derecha) a la rejilla
 *  de horas; ya colocadas se pueden mover y redimensionar (con popup en vivo de inicio–fin/duración). */
export type PlanRoutine = { name: string; epicaName: string; color: string; epicaId?: string; rIdx?: number; estMin?: number }
export type PlanSession = { name: string; start: number; dur: number; plannedDur: number; area: Area; taskId?: string; startedToday?: boolean }
export type PlanDrag =
  | { kind: 'new'; task: TodayTask; dur: number; moved: boolean; curMin: number | null; x: number; y: number }
  | { kind: 'newfree'; name: string; dur: number; moved: boolean; curMin: number | null; x: number; y: number }
  | { kind: 'move'; id: string; dur: number; grab: number; curMin: number; x: number; y: number }
  | { kind: 'resize'; id: string; start: number; curDur: number; x: number; y: number }
  | { kind: 'wresize'; idx: number; start: number; curDur: number; x: number; y: number }
  | { kind: 'session'; grab: number; start0: number; curMin: number; moved: boolean; x: number; y: number }
export function PlanDia({ budget, day, today, onPickDay, tasks, routines, scheduled, worked, onEditWorked, blocks, meetings, now, session, onSessionStart, allOpenTasks, onGeneral, onBreak, onStartRoutine, onAddDone, onOpenMeeting, onAdd, onSetEstMin, onRippleMove, onClone, chainDrag, onToggleChain, selBlocks, onToggleSel, onClearSel, onAddFree, onPatch, onRemove, onStart, onResume, onEdit, onStartTask, onOpenTask, onOpenRoutine, onNewTask, onWaiting, onFollowUp, waitingReady, waitSince, epicas }: {
  budget?: ReactNode   // presupuesto del día (va arriba del calendario)
  day: string; today: string; onPickDay: (d: string) => void
  epicas: { id: string; features?: EpicaFeature[] }[]
  tasks: TodayTask[] | null; routines: PlanRoutine[]; scheduled: ScheduledBlock[]; worked: (HistoryRow & { _idx: number })[]; blocks: Block[]; meetings: Meeting[]; now: number
  onEditWorked: (idx: number, patch: Partial<HistoryRow>) => void
  onAdd: (t: TodayTask, start: number, dur?: number) => void
  onSetEstMin: (epicaId: string, taskId: string, min: number, day?: string) => void
  onRippleMove: (id: string, newStart: number, chain: boolean) => void
  onClone: (id: string) => void
  chainDrag: boolean
  onToggleChain: () => void
  selBlocks: Set<string>
  onToggleSel: (id: string) => void
  onClearSel: () => void
  onAddFree: (name: string, start: number, dur?: number, area?: Area) => void
  onPatch: (id: string, patch: Partial<ScheduledBlock>) => void
  onRemove: (id: string) => void
  onStart: (s: ScheduledBlock) => void
  onResume: (row: HistoryRow) => void
  onEdit: (t: TodayTask) => void
  onStartTask: (t: TodayTask) => void
  onOpenTask: (taskId: string) => void
  onOpenRoutine: (ref: { epicaId: string; rIdx: number }) => void
  onNewTask: (epicaId?: string, featureId?: string, iniciativaId?: string) => void
  session: PlanSession | null
  onSessionStart: (startMin: number) => void
  allOpenTasks: TodayTask[] | null
  onGeneral: (name: string) => void
  onBreak: (minutes: number) => void
  onStartRoutine: (r: PlanRoutine) => void
  onAddDone: (p: { name: string; area: Area; start: number; dur: number; taskId?: string; epicaId?: string }) => void
  onOpenMeeting: (m: Meeting) => void
  onWaiting: (t: TodayTask, reason: string | null) => void
  onFollowUp: (t: TodayTask) => void
  waitingReady: boolean
  waitSince: Record<string, string>
}) {
  // Las instrucciones del Planificador van plegadas (ocupaban cuatro renglones arriba del calendario); se recuerda si las dejas abiertas.
  const [ayudaPlan, setAyudaPlan] = useState(false)
  useEffect(() => { try { if (localStorage.getItem('tiempo.plan.ayuda.v1') === '1') setAyudaPlan(true) } catch { /* sin almacenamiento */ } }, [])
  const cambiarAyudaPlan = (v: boolean) => { setAyudaPlan(v); try { localStorage.setItem('tiempo.plan.ayuda.v1', v ? '1' : '0') } catch { /* sin almacenamiento */ } }
  const [epFilter, setEpFilter] = useState<string | null>(null)
  const [featFilter, setFeatFilter] = useState<string | null>(null)   // featureId | '__none__' | null(=todos); sólo aplica con epFilter puesto (un feature es de UNA épica)
  const [iniciativaFilter, setIniciativaFilter] = useState<string | null>(null)   // iniciativaId | '__none__' | null(=todas); sólo aplica con un featFilter concreto puesto
  const pickEpFilter = (id: string | null) => { setEpFilter(id); setFeatFilter(null); setIniciativaFilter(null) }
  const pickFeatFilter = (v: string | null) => { setFeatFilter(v); setIniciativaFilter(null) }
  const [waitPick, setWaitPick] = useState<string | null>(null)   // fila en espera con el selector abierto
  const [doneAt, setDoneAt] = useState<number | null>(null)   // doble clic en el carril "hecho" (izquierda) → registrar algo ya hecho
  const [planEventAt, setPlanEventAt] = useState<number | null>(null)   // doble clic en el carril "plan" (derecha) → planear un evento (junta, cita, personal…)
  // Editor de hora (lápiz) de cualquier tarjeta del calendario: agendada, hecha o la sesión en curso.
  const [timeEdit, setTimeEdit] = useState<{ target: 'sched' | 'worked' | 'session'; ref: string; start: number; dur: number; live: boolean; name: string } | null>(null)
  // Barra de acciones flotante para tarjetas CORTAS (donde los botones no caben): aparece al pasar
  // el mouse / tocar, en tamaño cómodo, anclada a la tarjeta. Evita botones encimados en 15m/1m.
  const [actBar, setActBar] = useState<{ kind: 'sched' | 'worked' | 'session'; ref: string; top: number; lane: 'left' | 'right' } | null>(null)
  const actTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showActBar = (b: { kind: 'sched' | 'worked' | 'session'; ref: string; top: number; lane: 'left' | 'right' }) => { if (actTimer.current) clearTimeout(actTimer.current); setActBar(b) }
  const hideActBarSoon = () => { if (actTimer.current) clearTimeout(actTimer.current); actTimer.current = setTimeout(() => setActBar(null), 260) }
  // Registros VIEJOS (de antes de que el historial guardara routineRef) que vinieron de una rutina se
  // reconocen por NOMBRE (mismo criterio que ya usa el resto de /tiempo para agrupar "General"/rutinas).
  const routineByName = useMemo(() => {
    const m = new Map<string, { epicaId: string; rIdx: number }>()
    for (const r of routines) if (r.epicaId != null && r.rIdx != null) m.set(r.name.trim().toLowerCase(), { epicaId: r.epicaId, rIdx: r.rIdx })
    return m
  }, [routines])
  const isToday = day === today
  const week = weekOfISO(day)
  const DN = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
  const SNAP = 15
  // Zoom vertical del calendario (px por minuto): estira/encoge las horas para ver bien las tareas.
  const [pxm, setPxm] = useState(1.2)
  useEffect(() => { try { const v = Number(localStorage.getItem('advl.plan.pxm')); if (v >= 0.8 && v <= 4) setPxm(v) } catch {} }, [])
  const setZoom = (v: number) => { const c = Math.min(4, Math.max(0.8, Math.round(v * 10) / 10)); setPxm(c); try { localStorage.setItem('advl.plan.pxm', String(c)) } catch {} }
  const PXM = pxm
  const gridRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<PlanDrag | null>(null)
  const dragRef = useRef<PlanDrag | null>(null); dragRef.current = drag
  const [selTask, setSelTask] = useState<string | null>(null)
  const [selFree, setSelFree] = useState<string | null>(null)
  const [hover, setHover] = useState<{ x: number; y: number; txt: string } | null>(null)

  // Ventana visible de la rejilla: de la hora más temprana a la más tardía entre eventos, ahora y 7–22h.
  const [gridStart, gridEnd] = useMemo(() => {
    let minS = 7 * 60, maxE = 22 * 60
    const ev = [...scheduled, ...worked, ...meetings.map(m => ({ start: m.start, dur: m.dur })), ...blocks.map(b => ({ start: b.start, dur: b.dur }))]
    for (const e of ev) { if (e.start < minS) minS = e.start; if (e.start + e.dur > maxE) maxE = e.start + e.dur }
    if (session) minS = Math.min(minS, session.start)   // no recortar una sesión que empezó temprano
    if (isToday) { minS = Math.min(minS, Math.round(now) - 30); maxE = Math.max(maxE, Math.round(now) + 90) }
    return [Math.max(0, Math.floor(minS / 60) * 60), Math.min(1440, Math.ceil(maxE / 60) * 60)]
  }, [scheduled, worked, meetings, blocks, now, isToday, session])

  const snap = (m: number) => Math.round(m / SNAP) * SNAP
  const yToMin = (clientY: number) => { const r = gridRef.current?.getBoundingClientRect(); if (!r) return gridStart; return Math.max(gridStart, Math.min(gridEnd, gridStart + snap((clientY - r.top) / PXM))) }
  const overGrid = (clientX: number) => { const r = gridRef.current?.getBoundingClientRect(); return !!r && clientX >= r.left && clientX <= r.right }
  const topOf = (m: number) => (m - gridStart) * PXM
  const hOf = (d: number) => Math.max(SNAP * PXM, d * PXM)

  useEffect(() => {
    if (!drag) return
    const move = (e: PointerEvent) => {
      const m = yToMin(e.clientY)
      setDrag(d => {
        if (!d) return d
        if (d.kind === 'new' || d.kind === 'newfree') return { ...d, moved: true, curMin: overGrid(e.clientX) ? m : null, x: e.clientX, y: e.clientY }
        if (d.kind === 'move') return { ...d, curMin: Math.max(gridStart, Math.min(gridEnd - d.dur, m - d.grab)), x: e.clientX, y: e.clientY }
        if (d.kind === 'session') return { ...d, moved: true, curMin: Math.max(gridStart, Math.min(Math.round(now), m - d.grab)), x: e.clientX, y: e.clientY }
        return { ...d, curDur: Math.max(SNAP, Math.min(gridEnd - d.start, snap(m - d.start))), x: e.clientX, y: e.clientY }
      })
    }
    const up = () => {
      const d = dragRef.current
      if (d) {
        if (d.kind === 'new') { if (d.moved && d.curMin != null) onAdd(d.task, d.curMin, d.dur); else { setSelFree(null); setSelTask(p => p === d.task.task.id ? null : (d.task.task.id || null)) } }
        else if (d.kind === 'newfree') { if (d.moved && d.curMin != null) onAddFree(d.name, d.curMin, d.dur); else { setSelTask(null); setSelFree(p => p === d.name ? null : d.name) } }
        else if (d.kind === 'move') onRippleMove(d.id, d.curMin, chainDrag)
        else if (d.kind === 'wresize') onEditWorked(d.idx, { dur: d.curDur })
        else if (d.kind === 'session') { if (d.curMin !== d.start0) onSessionStart(d.curMin); else if (session?.taskId) onOpenTask(session.taskId) }
        else { onPatch(d.id, { dur: d.curDur }); const blk = scheduled.find(s => s.id === d.id); if (blk?.taskId && blk.epicaId) onSetEstMin(blk.epicaId, blk.taskId, d.curDur, blk.date || day) }
      }
      setDrag(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
  }, [drag !== null]) // eslint-disable-line react-hooks/exhaustive-deps

  const schedIds = new Set(scheduled.map(s => s.taskId).filter(Boolean))
  // Épicas presentes en las tareas por agendar (para el filtro).
  const planEpicas = [...new Map((tasks || []).filter(t => !schedIds.has(t.task.id)).map(t => [t.epicaId, { id: t.epicaId, name: t.epicaName, color: t.color }])).values()]
  // Features de la épica filtrada (para el sub-filtro en cascada). Un feature es de UNA épica, así
  // que sólo tiene sentido ofrecerlo una vez que ya elegiste esa épica arriba.
  const planFeatures = epFilter ? (epicas.find(e => e.id === epFilter)?.features || []) : []
  const matchFeat = (t: TodayTask) => !featFilter || (featFilter === '__none__' ? !t.task.featureId : t.task.featureId === featFilter)
  // Iniciativas del feature filtrado (cascada de un nivel más). Sólo tiene sentido con un feature
  // concreto ya elegido (no con 'todas' ni '__none__').
  const planIniciativas = (featFilter && featFilter !== '__none__') ? (planFeatures.find(f => f.id === featFilter)?.iniciativas || []) : []
  const matchIniciativa = (t: TodayTask) => !iniciativaFilter || (iniciativaFilter === '__none__' ? !t.task.iniciativaId : t.task.iniciativaId === iniciativaFilter)
  // Mismo orden que en Épicas: por planOrder (el acomodo manual del Día), no el orden crudo de llegada.
  const pending = (tasks || []).filter(t => !schedIds.has(t.task.id) && (!epFilter || t.epicaId === epFilter) && matchFeat(t) && matchIniciativa(t))
    .sort((a, b) => (a.task.planOrder ?? 1e9) - (b.task.planOrder ?? 1e9))
  // Las "en espera" (estado 'Esperando') NO se agendan: se separan de "por agendar" a su propia lista.
  const pendWork = pending.filter(t => t.task.status !== 'Esperando')
  // La bandeja "en espera" muestra TODAS las tareas 'Esperando' (como en Épicas), sin importar el
  // día: ni que estén agendadas (bloque en el planner) ni que su plan sea otro día o ninguno. Por
  // eso sale de `allOpenTasks` (SIN filtrar por `taskDay`) y no de `tasks`, que sólo trae las de
  // hoy — si no, una en espera sin agendar para hoy desaparecía de aquí aunque sí saliera en Épicas.
  const pendWait = (allOpenTasks || []).filter(t => t.task.status === 'Esperando' && (!epFilter || t.epicaId === epFilter) && matchFeat(t) && matchIniciativa(t))
  const colorFor = (s: ScheduledBlock) => (tasks || []).find(t => t.task.id === s.taskId)?.color || AREAS[s.area]?.color || '#8b8379'
  const hours: number[] = []; for (let h = gridStart; h <= gridEnd; h += 60) hours.push(h)
  const gridH = (gridEnd - gridStart) * PXM

  // Popup en vivo con la hora/duración mientras se arrastra o redimensiona.
  const dragLabel = (() => {
    if (!drag) return null
    if (drag.kind === 'new' || drag.kind === 'newfree') { if (drag.curMin == null) return null; return { x: drag.x, y: drag.y, txt: `${clock(drag.curMin)}–${clock(drag.curMin + drag.dur)} · ${hm(drag.dur)}` } }
    if (drag.kind === 'move') return { x: drag.x, y: drag.y, txt: `${clock(drag.curMin)}–${clock(drag.curMin + drag.dur)} · ${hm(drag.dur)}` }
    if (drag.kind === 'session') return { x: drag.x, y: drag.y, txt: `empezó ${clock(drag.curMin)} · ${hm(Math.max(0, Math.round(now) - drag.curMin))}` }
    return { x: drag.x, y: drag.y, txt: `${clock(drag.start)}–${clock(drag.start + drag.curDur)} · ${hm(drag.curDur)}` }
  })()

  const chip = (t: TodayTask, onDown: (e: ReactPointerEvent) => void) => {
    const sel = selTask === t.task.id
    return (
      <div key={t.task.id} onPointerDown={onDown}
        style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '11px 12px', borderRadius: 14, cursor: 'grab', touchAction: 'none',
          background: sel ? '#f5ece2' : '#faf7f1', border: `1px solid ${sel ? '#b4653a' : '#e7dfd2'}` }}>
        <span style={{ width: 9, height: 9, borderRadius: 999, background: t.color, flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, lineHeight: 1.3, wordBreak: 'break-word' }} title={t.task.t || 'Tarea'}>{t.task.t || 'Tarea'}</div>
          <div style={{ fontSize: 11.5, color: '#a49b90', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.epicaName}</div>
        </div>
        <button onPointerDown={e => e.stopPropagation()} onClick={() => onStartTask(t)} title="Comenzar esta tarea ahora" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '4px 9px', fontSize: 12, color: '#8a4b28', cursor: 'pointer', flexShrink: 0, alignSelf: 'flex-start' }}>▶</button>
        <button onPointerDown={e => e.stopPropagation()} onClick={() => onEdit(t)} title="Ver la actividad completa" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '4px 10px', fontSize: 12, color: '#6b645b', cursor: 'pointer', flexShrink: 0 }}>Ver</button>
        <span style={{ fontSize: 16, color: '#c9c0b3', flexShrink: 0 }}>⠿</span>
      </div>
    )
  }

  return (
    <div style={{ width: '100%', maxWidth: 1180, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ fontFamily: SERIF, fontSize: 30, lineHeight: 1.1 }}>Tu plan</span>
          <button type="button" onClick={() => cambiarAyudaPlan(!ayudaPlan)} aria-expanded={ayudaPlan} style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, color: '#8a4b28', textDecoration: 'underline', textUnderlineOffset: 3 }}>{ayudaPlan ? 'Ocultar la ayuda' : '¿Cómo se usa?'}</button>
        </div>
        {ayudaPlan && <span style={{ fontSize: 14, color: '#6b645b', lineHeight: 1.5, maxWidth: 640 }}>Arrastra una tarea o rutina a la hora en que la vas a hacer. Estira su borde inferior para fijar cuánto durará (por defecto 15 min). <b>Doble clic</b> a la <b>izquierda</b> registra algo que <b>ya hiciste</b>; doble clic a la <b>derecha</b> <b>planea un evento</b> (junta, cita, personal…) a esa hora.</span>}
        {(selTask || selFree) && <span style={{ fontSize: 14, fontWeight: 600, color: '#8a4b28', lineHeight: 1.5 }}>Toca una hora en el calendario para colocarla.</span>}
        {/* Selector de día de la semana */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button onClick={() => onPickDay(addDaysISO(week[0], -7))} title="Semana anterior" style={weekNav}>‹</button>
          <div className="plan-days">
            {week.map((d, i) => {
              const on = d === day, isTd = d === today
              return (
                <button key={d} onClick={() => onPickDay(d)} title={longDayOf(d)}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, minWidth: 40, padding: '6px 4px', borderRadius: 12, cursor: 'pointer',
                    border: `1px solid ${on ? '#b4653a' : isTd ? '#d9b48a' : '#e7dfd2'}`, background: on ? '#b4653a' : '#faf7f1', color: on ? '#faf7f1' : '#6b645b' }}>
                  <span style={{ fontSize: 10.5, opacity: .8 }}>{DN[i]}</span>
                  <span style={{ fontSize: 15, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{Number(d.slice(8, 10))}</span>
                </button>
              )
            })}
          </div>
          <button onClick={() => onPickDay(addDaysISO(week[0], 7))} title="Semana siguiente" style={weekNav}>›</button>
          {([[today, 'Hoy'], [addDaysISO(today, 1), 'Mañana']] as const).map(([d, l]) => (
            <button key={l} onClick={() => onPickDay(d)} aria-pressed={day === d} style={{ border: `1px solid ${day === d ? '#1c1a17' : '#ddd4c6'}`, background: day === d ? '#1c1a17' : 'transparent', borderRadius: 999, padding: '7px 14px', fontSize: 13, fontWeight: 600, color: day === d ? '#faf7f1' : '#6b645b', cursor: 'pointer' }}>{l}</button>
          ))}
          <span style={{ fontSize: 13.5, color: '#a49b90', marginLeft: 4, textTransform: 'capitalize' }}>{longDayOf(day)}</span>
        </div>
        {/* Leyenda de carriles + zoom vertical del calendario */}
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center', fontSize: 12, color: '#a49b90' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 11, height: 11, borderRadius: 3, background: '#e9f0e6', border: '1px solid #b6cbab' }} />hecho (izquierda)</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 11, height: 11, borderRadius: 3, background: '#fff', border: '1px solid #b4653a' }} />plan (derecha)</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 11, height: 11, borderRadius: 3, background: 'repeating-linear-gradient(45deg,#f2ece0,#f2ece0 4px,#efe8db 4px,#efe8db 8px)', border: '1px solid #e7dfd2' }} />rutina · 🗓 juntas</span>
          <button onClick={onToggleChain} title="Al mover un bloque, recorre también los siguientes por el mismo tiempo (empujar en cadena)" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', border: `1px solid ${chainDrag ? '#b4653a' : '#e2d9cb'}`, background: chainDrag ? 'rgba(180,101,58,0.08)' : '#faf7f1', color: chainDrag ? '#8a4b28' : '#6b645b', borderRadius: 999, padding: '4px 11px', fontSize: 11.5, fontWeight: 700 }}>⛓ Mover en cadena{chainDrag ? '' : ': off'}</button>
          {chainDrag && selBlocks.size > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, color: '#8a4b28' }}>solo {selBlocks.size} elegido{selBlocks.size === 1 ? '' : 's'} se moverá{selBlocks.size === 1 ? '' : 'n'} <button onClick={onClearSel} title="Quitar selección (vuelve a mover todos los siguientes)" style={{ border: 'none', background: 'transparent', color: '#8a4b28', cursor: 'pointer', fontSize: 11, fontWeight: 700, textDecoration: 'underline', padding: 0 }}>limpiar</button></span>}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }} title="Estirar o encoger el calendario (alto de las horas)">
            <span style={{ fontSize: 11.5 }}>alto del calendario</span>
            <button onClick={() => setZoom(pxm - 0.4)} disabled={pxm <= 0.8} aria-label="Encoger" style={{ ...weekNav, width: 28, height: 28, fontSize: 16, opacity: pxm <= 0.8 ? 0.4 : 1 }}>−</button>
            <button onClick={() => setZoom(pxm + 0.4)} disabled={pxm >= 4} aria-label="Estirar" style={{ ...weekNav, width: 28, height: 28, fontSize: 16, opacity: pxm >= 4 ? 0.4 : 1 }}>+</button>
            {Math.abs(pxm - 1.2) > 0.05 && <button onClick={() => setZoom(1.2)} style={{ border: 'none', background: 'transparent', color: '#8a4b28', fontSize: 11.5, cursor: 'pointer' }}>restablecer</button>}
          </div>
        </div>
      </div>

      {/* Presupuesto del día (horas libres → cuánto a cada cosa → a qué hora). Sustituye las tres cifras de antes. */}
      {budget}

      <div className="plan-wrap">
        {/* Rejilla de horas */}
        <div className="t-card" style={{ ...card(0), padding: 0, overflow: 'hidden', flex: 1, minWidth: 0 }}>
          <div ref={gridRef}
            onPointerDown={e => { setActBar(null); if (selTask) { const t = (tasks || []).find(x => x.task.id === selTask); if (t) { onAdd(t, yToMin(e.clientY)); setSelTask(null) } } else if (selFree) { const rm = routines.find(x => x.name === selFree)?.estMin; onAddFree(selFree, yToMin(e.clientY), (rm && rm > 0) ? rm : undefined); setSelFree(null) } }}
            onDoubleClick={e => {
              if (selTask || selFree) return
              const r = e.currentTarget.getBoundingClientRect()
              const min = yToMin(e.clientY)
              if (e.clientX - r.left < r.width / 2) setDoneAt(min)   // carril izquierdo (hecho)
              else setPlanEventAt(min)                                // carril derecho (plan): planear un evento
            }}
            title="Doble clic: izquierda registra algo que ya hiciste · derecha planea un evento (junta, cita, personal…)"
            style={{ position: 'relative', height: gridH, marginLeft: 52, borderLeft: '1px solid #eee6da', cursor: (selTask || selFree) ? 'copy' : 'default' }}>
            {/* Líneas de hora */}
            {hours.map(h => (
              <div key={h} style={{ position: 'absolute', left: 0, right: 0, top: topOf(h), height: 1, background: '#eee6da' }}>
                <span style={{ position: 'absolute', left: -50, top: -8, fontSize: 11.5, color: '#a49b90', fontVariantNumeric: 'tabular-nums' }}>{clock(h)}</span>
              </div>
            ))}
            {/* Fondo: bloques protegidos (rutina) */}
            {blocks.map(b => (
              <div key={'b' + b.id} title={b.name} style={{ position: 'absolute', left: 2, right: 6, top: topOf(b.start), height: hOf(b.dur), background: 'repeating-linear-gradient(45deg,#f2ece0,#f2ece0 6px,#efe8db 6px,#efe8db 12px)', border: '1px solid #e7dfd2', borderRadius: 8, padding: '3px 8px', overflow: 'hidden', pointerEvents: 'none' }}>
                <span style={{ fontSize: 11, color: '#a49b90' }}>🛡 {b.name} · {clock(b.start)}</span>
              </div>
            ))}
            {/* Reuniones del calendario (clic → detalle con lugar/links/Meet) */}
            {meetings.map(m => (
              <div key={'m' + m.id} onClick={() => onOpenMeeting(m)} title={`${m.name || 'Ocupado'} · clic para ver el detalle`} style={{ position: 'absolute', left: 2, right: 6, top: topOf(m.start), height: hOf(m.dur), background: 'rgba(46,90,158,.10)', border: '1px solid rgba(46,90,158,.28)', borderRadius: 8, padding: '3px 8px', overflow: 'hidden', cursor: 'pointer', zIndex: 3 }}>
                <span style={{ fontSize: 11, color: '#2E5A9E' }}>🗓 {m.name || 'Ocupado'} · {clock(m.start)}</span>
              </div>
            ))}
            {/* Divisor de carriles hecho | plan */}
            <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: '#f0e8db', pointerEvents: 'none' }} />
            {/* Actividades YA HECHAS ese día (registro real, carril izquierdo) */}
            {worked.map(w => {
              const col = AREAS[w.area]?.color || '#7a9e6a'
              const dur = drag?.kind === 'wresize' && drag.idx === w._idx ? drag.curDur : w.dur
              const tall = dur * PXM >= 40
              const future = isToday && w.start > now && !w.done
              const openable = !!w.taskId
              const routineRef = w.routineRef || (!w.taskId ? routineByName.get(w.name.trim().toLowerCase()) : undefined)
              const activeR = drag?.kind === 'wresize' && drag.idx === w._idx
              // Sesión con PAUSAS: se dibuja un bloque por intervalo trabajado (con el hueco de la
              // pausa libre) en vez de un bloque continuo que ocupaba también el tiempo en pausa.
              const segs = (w.segments && w.segments.length > 1 && !(drag?.kind === 'wresize' && drag.idx === w._idx)) ? w.segments : null
              if (segs) {
                return (
                  <Fragment key={'w' + w._idx}>
                    {segs.map(([ss, se], si) => { const sd = Math.max(1, se - ss); const first = si === 0; const big = sd * PXM >= 30
                      return (
                        <div key={si} title={`${w.name} · trabajado ${clock(ss)}–${clock(se)}${first ? ` · total ${hm(dur)}` : ''}`}
                          onPointerMove={ev => { if (!drag) setHover({ x: ev.clientX, y: ev.clientY, txt: `${w.name} · ${clock(ss)}–${clock(se)}` }) }} onPointerLeave={() => setHover(null)}
                          style={{ position: 'absolute', left: 2, width: 'calc(50% - 8px)', top: topOf(ss), height: hOf(sd), background: '#eef3ea', border: '1px solid #c1d4b6', borderLeft: `4px solid ${col}`, borderRadius: 8, padding: big ? '4px 8px' : '1px 8px', overflow: 'hidden', zIndex: 4 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                            <span style={{ fontSize: 11, color: '#5c7a4e', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>✓ {clock(ss)}–{clock(se)}</span>
                            {first && <div style={{ marginLeft: 'auto', display: 'flex', gap: 2, flexShrink: 0 }}>
                              <button onClick={ev => { ev.stopPropagation(); onResume(w) }} title="Volver a empezar" style={planBtn}>↻</button>
                              {openable && <button onClick={ev => { ev.stopPropagation(); onOpenTask(w.taskId!) }} title="Ver la tarea" style={planBtn}>👁</button>}
                              {routineRef && <button onClick={ev => { ev.stopPropagation(); onOpenRoutine(routineRef) }} title="Ver / marcar la rutina" style={planBtn}>👁</button>}
                            </div>}
                          </div>
                          {first && big && <div style={{ fontSize: 12.5, color: '#3f4a37', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{w.name}</div>}
                        </div>
                      )
                    })}
                  </Fragment>
                )
              }
              return (
                <div key={'w' + w._idx} title={`${w.name} · ${clock(w.start)}–${clock(w.start + dur)} · ${hm(dur)}`}
                  onPointerEnter={() => { if (!tall) showActBar({ kind: 'worked', ref: String(w._idx), top: topOf(w.start), lane: 'left' }) }}
                  onPointerMove={e => { if (!drag) setHover({ x: e.clientX, y: e.clientY, txt: `${w.name} · ${clock(w.start)}–${clock(w.start + dur)} · ${hm(dur)}` }) }}
                  onPointerLeave={() => { setHover(null); hideActBarSoon() }}
                  style={{ position: 'absolute', left: 2, width: 'calc(50% - 8px)', top: topOf(w.start), height: hOf(dur), background: future ? '#fbeeee' : '#eef3ea', border: `1px solid ${future ? '#e0a6a0' : '#c1d4b6'}`, borderLeft: `4px solid ${future ? '#c0392b' : col}`, borderRadius: 8, padding: tall ? '5px 8px' : '2px 8px', overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 2, boxShadow: activeR ? '0 6px 18px rgba(28,26,23,.16)' : 'none', zIndex: activeR ? 20 : 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    <span style={{ fontSize: 11, color: future ? '#c0392b' : '#5c7a4e', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{future ? '⚠ ' : '✓ '}{clock(w.start)}–{clock(w.start + dur)} · {hm(dur)}</span>
                    {tall && <div style={{ marginLeft: 'auto', display: 'flex', gap: 2, flexShrink: 0 }}>
                      <button onClick={e => { e.stopPropagation(); setTimeEdit({ target: 'worked', ref: String(w._idx), start: w.start, dur: w.dur, live: false, name: w.name }) }} title="Editar hora de inicio y fin" style={planBtn}>✎</button>
                      <button onClick={e => { e.stopPropagation(); onResume(w) }} title="Volver a empezar" style={planBtn}>↻</button>
                      {openable && <button onClick={e => { e.stopPropagation(); onOpenTask(w.taskId!) }} title="Ver la tarea" style={planBtn}>👁</button>}
                      {routineRef && <button onClick={e => { e.stopPropagation(); onOpenRoutine(routineRef) }} title="Ver / marcar la rutina" style={planBtn}>👁</button>}
                    </div>}
                  </div>
                  {tall && <div style={{ fontSize: 12.5, color: '#3f4a37', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{w.name}</div>}
                  {/* Asa para redimensionar (agrandar/disminuir) */}
                  <div onPointerDown={e => { e.stopPropagation(); setHover(null); setDrag({ kind: 'wresize', idx: w._idx, start: w.start, curDur: w.dur, x: e.clientX, y: e.clientY }) }}
                    style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 12, cursor: 'ns-resize', touchAction: 'none', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: 1 }}>
                    <span style={{ width: 26, height: 3, borderRadius: 3, background: col, opacity: .5 }} />
                  </div>
                </div>
              )
            })}
            {/* Línea de ahora (sólo hoy) */}
            {isToday && now >= gridStart && now <= gridEnd && (
              <div style={{ position: 'absolute', left: -6, right: 0, top: topOf(now), height: 2, background: '#c0392b', pointerEvents: 'none', zIndex: 5 }}>
                <span style={{ position: 'absolute', left: -46, top: -8, fontSize: 11, color: '#c0392b', fontWeight: 600 }}>{clock(Math.round(now))}</span>
              </div>
            )}
            {/* Actividad EN CURSO. La banda cubre la EXTENSIÓN PLANEADA (start→start+planeado) para
                ver "lo que estaba planificado"; adentro, relleno sólido de lo que ya llevas (start→ahora).
                Clic = abre el popup de la tarea · arrastrar = corrige la hora de inicio. */}
            {session && (() => {
              const start = drag?.kind === 'session' ? drag.curMin : session.start
              const nowM = Math.round(now)
              const plannedEnd = session.plannedDur > 0 ? start + session.plannedDur : nowM
              const endM = Math.max(start + SNAP, plannedEnd, nowM)   // llega a lo planeado o a ahora (si te pasaste)
              const doneH = Math.max(0, Math.min(endM, nowM) - start) // lo transcurrido dentro de la banda
              const tallS = (endM - start) * PXM >= 40
              return (
                <div onPointerEnter={() => { if (!tallS) showActBar({ kind: 'session', ref: 'session', top: topOf(start), lane: 'left' }) }}
                  onPointerDown={e => { setHover(null); e.stopPropagation(); setDrag({ kind: 'session', grab: yToMin(e.clientY) - session.start, start0: start, curMin: start, moved: false, x: e.clientX, y: e.clientY }) }}
                  onPointerMove={e => { if (!drag) setHover({ x: e.clientX, y: e.clientY, txt: `${session.name} · en curso · empezó ${clock(start)}${session.plannedDur > 0 ? ` · planeado ${hm(session.plannedDur)}` : ''} · llevas ${hm(session.dur)}` }) }}
                  onPointerLeave={() => { setHover(null); hideActBarSoon() }}
                  title="Actividad en curso — clic para abrir · arrastra para corregir la hora en que empezaste"
                  style={{ position: 'absolute', left: 2, width: 'calc(50% - 8px)', top: topOf(start), height: hOf(endM - start), background: 'rgba(192,57,43,.06)', border: '1.5px solid #c0392b', borderRadius: 10, cursor: 'grab', touchAction: 'none', zIndex: 26, overflow: 'hidden' }}>
                  {/* relleno de lo transcurrido */}
                  <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: hOf(doneH), background: 'rgba(192,57,43,.13)', pointerEvents: 'none' }} />
                  <div style={{ position: 'relative', padding: '5px 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.06em', color: '#c0392b', flexShrink: 0 }}>▶ EN CURSO</span>
                    <span style={{ fontSize: 11, color: '#8b8379', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{clock(start)} · {hm(session.dur)}</span>
                    <span style={{ fontSize: 12.5, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{session.name}</span>
                    {tallS && <button onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); setTimeEdit({ target: 'session', ref: 'session', start: session.start, dur: session.dur, live: true, name: session.name }) }} title="Editar la hora en que empezaste" style={{ ...planBtn, marginLeft: 'auto', color: '#c0392b', flexShrink: 0 }}>✎</button>}
                  </div>
                </div>
              )
            })()}
            {/* Bloques agendados (arrastrables) */}
            {scheduled.map(s => {
              const start = drag?.kind === 'move' && drag.id === s.id ? drag.curMin : s.start
              const dur = drag?.kind === 'resize' && drag.id === s.id ? drag.curDur : s.dur
              const col = colorFor(s); const tall = dur * PXM >= 46
              const active = drag && 'id' in drag && drag.id === s.id
              const sel = selBlocks.has(s.id)
              return (
                <div key={s.id}
                  onPointerEnter={() => { if (!tall) showActBar({ kind: 'sched', ref: s.id, top: topOf(start), lane: 'right' }) }}
                  onPointerDown={e => { setHover(null); e.stopPropagation(); setDrag({ kind: 'move', id: s.id, dur: s.dur, grab: yToMin(e.clientY) - s.start, curMin: s.start, x: e.clientX, y: e.clientY }) }}
                  onPointerMove={e => { if (!drag) setHover({ x: e.clientX, y: e.clientY, txt: `${s.name} · ${clock(s.start)}–${clock(s.start + s.dur)} · ${hm(s.dur)}` }) }}
                  onPointerLeave={() => { setHover(null); hideActBarSoon() }}
                  style={{ position: 'absolute', left: '50%', right: 6, top: topOf(start), height: hOf(dur), background: sel ? 'rgba(180,101,58,.07)' : s.started ? '#f7f4ee' : '#fff', border: `1px solid ${sel ? '#b4653a' : col}`, borderLeft: `4px solid ${col}`, borderRadius: 10, padding: tall ? '7px 10px' : '3px 10px', overflow: 'hidden', cursor: 'grab', touchAction: 'none', opacity: s.started ? 0.72 : 1, boxShadow: active ? '0 6px 18px rgba(28,26,23,.16)' : sel ? '0 0 0 2px rgba(180,101,58,.35)' : '0 1px 3px rgba(28,26,23,.06)', zIndex: active ? 20 : 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <button onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); onToggleSel(s.id) }} title={sel ? 'Quitar de la selección (mover en cadena)' : 'Elegir: al mover en cadena, mover SOLO los elegidos'} style={{ flexShrink: 0, height: 15, width: 15, borderRadius: 4, cursor: 'pointer', border: sel ? 'none' : '1.5px solid #ccc2b2', background: sel ? '#b4653a' : '#fff', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>{sel && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}</button>
                    <span style={{ fontSize: 11.5, color: '#a49b90', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{s.started ? '✓ ' : ''}{clock(start)}–{clock(start + dur)} · {hm(dur)}</span>
                    <span style={{ fontSize: 13.5, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}{s.started ? ' · plan' : ''}</span>
                    {tall && <div style={{ marginLeft: 'auto', display: 'flex', gap: 2, flexShrink: 0 }}>
                      <button onPointerDown={e => e.stopPropagation()} onClick={() => onStart(s)} title={s.started ? 'Volver a comenzar' : 'Comenzar ahora'} style={planBtn}>▶</button>
                      <button onPointerDown={e => e.stopPropagation()} onClick={() => setTimeEdit({ target: 'sched', ref: s.id, start: s.start, dur: s.dur, live: false, name: s.name })} title="Editar hora de inicio y fin" style={planBtn}>✎</button>
                      {s.taskId && <button onPointerDown={e => e.stopPropagation()} onClick={() => onOpenTask(s.taskId!)} title="Ver la tarea" style={planBtn}>👁</button>}
                      <button onPointerDown={e => e.stopPropagation()} onClick={() => onClone(s.id)} title="Duplicar: ponla otra vez hoy a otra hora" style={planBtn}>⧉</button>
                      <button onPointerDown={e => e.stopPropagation()} onClick={() => onRemove(s.id)} title="Quitar del plan" style={planBtn}>×</button>
                    </div>}
                  </div>
                  {/* Asa para redimensionar */}
                  <div onPointerDown={e => { e.stopPropagation(); setDrag({ kind: 'resize', id: s.id, start: s.start, curDur: s.dur, x: e.clientX, y: e.clientY }) }}
                    style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 12, cursor: 'ns-resize', touchAction: 'none', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: 1 }}>
                    <span style={{ width: 26, height: 3, borderRadius: 3, background: col, opacity: .5 }} />
                  </div>
                </div>
              )
            })}
            {/* Fantasma al arrastrar una tarjeta nueva */}
            {(drag?.kind === 'new' || drag?.kind === 'newfree') && drag.curMin != null && (
              <div style={{ position: 'absolute', left: '50%', right: 6, top: topOf(drag.curMin), height: hOf(drag.dur), background: 'rgba(180,101,58,.14)', border: '1.5px dashed #b4653a', borderRadius: 10, pointerEvents: 'none', zIndex: 30 }} />
            )}
            {/* Barra de acciones flotante para tarjetas cortas (aparece al pasar el mouse / tocar) */}
            {actBar && !drag && (() => {
              const s = actBar.kind === 'sched' ? scheduled.find(x => x.id === actBar.ref) : null
              const w = actBar.kind === 'worked' ? worked.find(x => String(x._idx) === actBar.ref) : null
              return (
                <div onPointerDown={e => e.stopPropagation()} onPointerEnter={() => { if (actTimer.current) clearTimeout(actTimer.current) }} onPointerLeave={hideActBarSoon}
                  style={{ position: 'absolute', top: Math.max(0, actBar.top - 34), ...(actBar.lane === 'right' ? { right: 8 } : { left: 'calc(50% - 8px)', transform: 'translateX(-100%)' }), zIndex: 40, display: 'flex', gap: 3, background: '#fff', border: '1px solid #e2d9cb', borderRadius: 999, padding: '4px 6px', boxShadow: '0 8px 22px -8px rgba(28,26,23,.4)' }}>
                  {s && (<>
                    <button onClick={() => onStart(s)} title={s.started ? 'Volver a comenzar' : 'Comenzar ahora'} style={actBtn}>▶</button>
                    <button onClick={() => setTimeEdit({ target: 'sched', ref: s.id, start: s.start, dur: s.dur, live: false, name: s.name })} title="Editar hora" style={actBtn}>✎</button>
                    {s.taskId && <button onClick={() => { onOpenTask(s.taskId!); setActBar(null) }} title="Ver la tarea" style={actBtn}>👁</button>}
                    <button onClick={() => { onClone(s.id); setActBar(null) }} title="Duplicar: ponla otra vez hoy a otra hora" style={actBtn}>⧉</button>
                    <button onClick={() => { onRemove(s.id); setActBar(null) }} title="Quitar del plan" style={actBtn}>×</button>
                  </>)}
                  {w && (<>
                    <button onClick={() => setTimeEdit({ target: 'worked', ref: String(w._idx), start: w.start, dur: w.dur, live: false, name: w.name })} title="Editar hora" style={actBtn}>✎</button>
                    <button onClick={() => onResume(w)} title="Volver a empezar" style={actBtn}>↻</button>
                    {w.taskId && <button onClick={() => onOpenTask(w.taskId!)} title="Ver la tarea" style={actBtn}>👁</button>}
                    {!w.taskId && (w.routineRef || routineByName.get(w.name.trim().toLowerCase())) && <button onClick={() => onOpenRoutine(w.routineRef || routineByName.get(w.name.trim().toLowerCase())!)} title="Ver / marcar la rutina" style={actBtn}>👁</button>}
                  </>)}
                  {actBar.kind === 'session' && session && (
                    <button onClick={() => setTimeEdit({ target: 'session', ref: 'session', start: session.start, dur: session.dur, live: true, name: session.name })} title="Editar la hora en que empezaste" style={{ ...actBtn, color: '#c0392b' }}>✎ inicio</button>
                  )}
                </div>
              )
            })()}
          </div>
        </div>

        {/* Columna: tareas por agendar + rutinas diarias */}
        <div className="t-card plan-side" style={{ ...card(12), padding: 18 }}>
          {/* Empezar algo GENERAL al instante (siempre disponible) */}
          <QuickStart onStart={onGeneral} />
          <div style={{ marginTop: -2 }}><BreakButton onStart={onBreak} /></div>
          {/* 🔔 RECORDATORIO hasta arriba: lo que ESPERAS (no se agenda, solo checas si ya llegó). */}
          {pendWait.length > 0 && (
            <>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, borderTop: '1px solid #eee6da', paddingTop: 12 }}>
                <span style={{ ...LBL, color: '#8a4b28' }}>🔔 en espera · por revisar</span>
                <span style={{ fontSize: 12, color: '#a49b90' }}>{pendWait.length}</span>
              </div>
              {pendWait.map(tt => {
                const wm = waitMetaT(tt.task.waitingFor)
                const open = waitPick === tt.task.id
                const age = waitAgeDays(tt.task.waitingSince || (tt.task.id ? waitSince[tt.task.id] : undefined), today)
                const nudge = age != null && age >= WAIT_NUDGE_DAYS   // ya llevas mucho esperando
                const ageLbl = waitAgeLabel(age)
                return (
                  <div key={tt.task.id} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 12px', borderRadius: 14, border: `1px solid ${nudge ? '#e0b09a' : '#ecd9b8'}`, borderLeft: `3px solid ${nudge ? '#b0522e' : '#c2933a'}`, background: nudge ? '#f6e3da' : '#f8efdc' }}>
                    {/* Título en SU PROPIA línea con todo el ancho — si compite con los botones de abajo
                        en una sola fila, en columnas angostas (barra lateral, móvil) casi no le queda
                        espacio y se corta a un par de letras. */}
                    <div onClick={() => onOpenTask(tt.task.id!)} title="Ver / trabajar la tarea" style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer' }}>
                      <span style={{ fontSize: 14, flexShrink: 0, lineHeight: 1 }}>{wm.icon}</span>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.3, color: '#1c1a17', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={tt.task.t}>{tt.task.t || 'Sin título'}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 11.5, color: '#a49b90', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tt.epicaName}{tt.task.waitingFor ? ` · esperas ${wm.label.toLowerCase()}` : ''}{ageLbl ? ` · ${ageLbl}` : ''}</span>
                      {nudge && <button onPointerDown={ev => ev.stopPropagation()} onClick={ev => { ev.stopPropagation(); onFollowUp(tt) }} title="Llevas mucho esperando: tráela a hoy para darle seguimiento" style={{ flexShrink: 0, cursor: 'pointer', border: '1px solid rgba(176,82,46,0.5)', background: 'rgba(176,82,46,0.10)', color: '#b0522e', borderRadius: 999, padding: '5px 10px', fontSize: 11.5, fontWeight: 800 }}>📌 Seguir</button>}
                      <button onPointerDown={ev => ev.stopPropagation()} onClick={ev => { ev.stopPropagation(); setWaitPick(open ? null : tt.task.id!) }} title="Cambiar qué esperas o quitar la espera" style={{ flexShrink: 0, border: '1px solid #e2b877', background: open ? '#f3e2c2' : '#fff', borderRadius: 999, padding: '5px 10px', fontSize: 12, fontWeight: 600, color: '#8a4b28', cursor: 'pointer' }}>{tt.task.waitingFor ? wm.label : 'En espera'} ▾</button>
                    </div>
                    {open && (
                      <div style={{ position: 'absolute', top: 'calc(100% - 2px)', right: 6, zIndex: 30, display: 'flex', flexWrap: 'wrap', gap: 5, width: 210, padding: 9, background: '#fff', border: '1px solid #e2d9cb', borderRadius: 12, boxShadow: '0 18px 34px -18px rgba(28,26,23,0.5)' }}>
                        <span style={{ flexBasis: '100%', fontSize: 10, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#a49b90' }}>¿Qué esperas?</span>
                        {WAIT_REASONS_SIMPLE.map(([val, ic, lbl]) => { const sel = tt.task.waitingFor === val; return (
                          <button key={val} onClick={() => { onWaiting(tt, val); setWaitPick(null) }} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 9px', fontSize: 12, fontWeight: 600, border: sel ? 'none' : '1px solid #e2d9cb', background: sel ? '#c2933a' : '#fff', color: sel ? '#fff' : '#1c1a17' }}>{ic} {lbl}</button>
                        )})}
                        <button onClick={() => { onWaiting(tt, null); setWaitPick(null) }} style={{ flexBasis: '100%', marginTop: 2, cursor: 'pointer', borderRadius: 8, padding: '6px 9px', fontSize: 12, fontWeight: 700, border: 'none', background: '#2E6E6E', color: '#fff' }}>✓ Ya llegó · quitar espera</button>
                        {!waitingReady && <span style={{ flexBasis: '100%', fontSize: 9.5, color: '#b0522e' }}>Corre sql/epicas-11-waiting-for.sql para guardar qué esperas.</span>}
                      </div>
                    )}
                  </div>
                )
              })}
            </>
          )}
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, borderTop: '1px solid #eee6da', paddingTop: 12 }}>
            <span style={LBL}>por agendar · {isToday ? 'hoy' : longDayOf(day)}</span>
            <span style={{ fontSize: 12, color: '#a49b90' }}>{pendWork.length}</span>
          </div>
          {/* Nueva tarea + filtro por épica */}
          <button onClick={() => onNewTask(epFilter || undefined, featFilter && featFilter !== '__none__' ? featFilter : undefined, iniciativaFilter && iniciativaFilter !== '__none__' ? iniciativaFilter : undefined)} style={{ alignSelf: 'flex-start', border: '1px dashed #ccc2b2', borderRadius: 999, padding: '8px 14px', fontSize: 13, color: '#8a4b28', cursor: 'pointer', background: 'transparent' }}>+ Nueva tarea{epFilter ? ` en ${planEpicas.find(e => e.id === epFilter)?.name || ''}` : ''}</button>
          {planEpicas.length > 1 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              <button onClick={() => pickEpFilter(null)} style={{ border: `1px solid ${!epFilter ? '#b4653a' : '#e7dfd2'}`, background: !epFilter ? '#f5ece2' : '#faf7f1', color: !epFilter ? '#8a4b28' : '#6b645b', borderRadius: 999, padding: '3px 10px', fontSize: 11.5, cursor: 'pointer' }}>Todas</button>
              {planEpicas.map(e => { const on = epFilter === e.id; return (
                <button key={e.id} onClick={() => pickEpFilter(on ? null : e.id)} title={e.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, border: `1px solid ${on ? '#b4653a' : '#e7dfd2'}`, background: on ? '#f5ece2' : '#faf7f1', color: on ? '#8a4b28' : '#6b645b', borderRadius: 999, padding: '3px 10px', fontSize: 11.5, cursor: 'pointer', maxWidth: 130 }}>
                  <span style={{ width: 7, height: 7, borderRadius: 999, background: e.color, flexShrink: 0 }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.name}</span>
                </button>
              ) })}
            </div>
          )}
          {/* Sub-filtro por feature, en cascada: sólo aparece con una épica elegida arriba */}
          {epFilter && planFeatures.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', paddingLeft: 4 }}>
              <span style={{ fontSize: 10, color: '#c2b9ab' }}>↳</span>
              <button onClick={() => pickFeatFilter(null)} style={{ border: `1px solid ${!featFilter ? '#c2933a' : '#e7dfd2'}`, background: !featFilter ? 'rgba(194,147,58,0.14)' : '#faf7f1', color: !featFilter ? '#a87a2c' : '#6b645b', borderRadius: 999, padding: '3px 9px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>Todas</button>
              {planFeatures.map(f => { const on = featFilter === f.id; const fc = f.color || '#5B6B86'; return (
                <button key={f.id} onClick={() => pickFeatFilter(on ? null : f.id)} title={f.t} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, border: on ? `1.5px solid ${fc}` : '1px solid #e7dfd2', background: on ? hexA(fc, 0.14) : '#faf7f1', color: on ? fc : '#6b645b', borderRadius: 999, padding: '3px 9px', fontSize: 11, fontWeight: 700, cursor: 'pointer', maxWidth: 130 }}>
                  <span style={{ width: 6, height: 6, borderRadius: 999, background: fc, flexShrink: 0 }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.t}</span>
                </button>
              ) })}
              <button onClick={() => pickFeatFilter(featFilter === '__none__' ? null : '__none__')} style={{ border: `1px solid ${featFilter === '__none__' ? '#c2933a' : '#e7dfd2'}`, background: featFilter === '__none__' ? 'rgba(194,147,58,0.14)' : '#faf7f1', color: featFilter === '__none__' ? '#a87a2c' : '#6b645b', borderRadius: 999, padding: '3px 9px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>Sin feature</button>
            </div>
          )}
          {/* Sub-sub-filtro por iniciativa, un nivel más de cascada: sólo con un feature concreto elegido */}
          {featFilter && featFilter !== '__none__' && planIniciativas.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', paddingLeft: 15 }}>
              <span style={{ fontSize: 10, color: '#c2b9ab' }}>↳</span>
              <button onClick={() => setIniciativaFilter(null)} style={{ border: `1px solid ${!iniciativaFilter ? '#c2933a' : '#e7dfd2'}`, background: !iniciativaFilter ? 'rgba(194,147,58,0.14)' : '#faf7f1', color: !iniciativaFilter ? '#a87a2c' : '#6b645b', borderRadius: 999, padding: '3px 9px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>Todas</button>
              {planIniciativas.map(ini => { const on = iniciativaFilter === ini.id; return (
                <button key={ini.id} onClick={() => setIniciativaFilter(on ? null : ini.id)} title={ini.nombre} style={{ border: on ? '1.5px solid #c2933a' : '1px solid #e7dfd2', background: on ? 'rgba(194,147,58,0.14)' : '#faf7f1', color: on ? '#a87a2c' : '#6b645b', borderRadius: 999, padding: '3px 9px', fontSize: 11, fontWeight: 700, cursor: 'pointer', maxWidth: 130, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ini.nombre}</button>
              ) })}
              <button onClick={() => setIniciativaFilter(iniciativaFilter === '__none__' ? null : '__none__')} style={{ border: `1px solid ${iniciativaFilter === '__none__' ? '#c2933a' : '#e7dfd2'}`, background: iniciativaFilter === '__none__' ? 'rgba(194,147,58,0.14)' : '#faf7f1', color: iniciativaFilter === '__none__' ? '#a87a2c' : '#6b645b', borderRadius: 999, padding: '3px 9px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>Sin iniciativa</button>
            </div>
          )}
          {pendWork.length ? pendWork.map(t => chip(t, e => setDrag({ kind: 'new', task: t, dur: estDurForDay(t.task, day), moved: false, curMin: null, x: e.clientX, y: e.clientY }))) : (
            <span style={{ fontSize: 13, color: '#a49b90', lineHeight: 1.5 }}>{epFilter ? `Sin tareas por agendar en ese filtro${featFilter ? ' (épica + feature)' : ''}.` : pendWait.length ? 'Nada por agendar — solo tienes cosas en espera arriba.' : 'No hay tareas planeadas para este día. Crea una con "+ Nueva tarea", cámbiala en Épicas, o arrastra una rutina de abajo.'}</span>
          )}
          {/* "En espera · por revisar" se muestra ARRIBA (recordatorio), justo debajo de "empezar algo ahora". */}
          {routines.length > 0 && (
            <>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, borderTop: '1px solid #eee6da', paddingTop: 12, marginTop: 4 }}>
                <span style={LBL}>rutinas diarias</span>
                <span style={{ fontSize: 12, color: '#a49b90' }}>{routines.length}</span>
              </div>
              {routines.map((r, i) => {
                const sel = selFree === r.name
                return (
                  <div key={'r' + i} onPointerDown={e => setDrag({ kind: 'newfree', name: r.name, dur: (r.estMin && r.estMin > 0) ? r.estMin : 15, moved: false, curMin: null, x: e.clientX, y: e.clientY })}
                    style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '10px 12px', borderRadius: 14, cursor: 'grab', touchAction: 'none', background: sel ? '#f5ece2' : '#faf7f1', border: `1px solid ${sel ? '#b4653a' : '#e7dfd2'}` }}>
                    <span style={{ fontSize: 13, flexShrink: 0 }}>🔁</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, lineHeight: 1.3, wordBreak: 'break-word' }} title={r.name}>{r.name}</div>
                      <div style={{ fontSize: 11.5, color: '#a49b90', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.epicaName}</div>
                    </div>
                    <button
                      onPointerDown={ev => ev.stopPropagation()}
                      onClick={ev => { ev.stopPropagation(); onStartRoutine(r) }}
                      title="Empezar ahora (al terminar se marca hecha hoy)"
                      style={{ flexShrink: 0, border: '1px solid #e2d9cb', background: '#fff', borderRadius: 999, width: 30, height: 30, display: 'grid', placeItems: 'center', fontSize: 12.5, color: '#8a4b28', cursor: 'pointer' }}
                    >▶</button>
                    <span style={{ fontSize: 16, color: '#c9c0b3', flexShrink: 0 }}>⠿</span>
                  </div>
                )
              })}
            </>
          )}
          {scheduled.length > 0 && <div style={{ borderTop: '1px solid #eee6da', paddingTop: 10, fontSize: 12, color: '#a49b90' }}>{scheduled.length} en el calendario · {hm(scheduled.reduce((a, s) => a + s.dur, 0))} planeadas</div>}
        </div>
      </div>

      {dragLabel && (
        <div style={{ position: 'fixed', left: dragLabel.x + 14, top: dragLabel.y + 14, zIndex: 99, background: '#1c1a17', color: '#faf7f1', fontSize: 12.5, fontWeight: 600, padding: '6px 10px', borderRadius: 8, pointerEvents: 'none', fontVariantNumeric: 'tabular-nums', boxShadow: '0 4px 14px rgba(0,0,0,.25)' }}>{dragLabel.txt}</div>
      )}
      {hover && !drag && (
        <div style={{ position: 'fixed', left: hover.x + 14, top: hover.y + 14, zIndex: 98, background: '#1c1a17', color: '#faf7f1', fontSize: 12, fontWeight: 500, padding: '6px 10px', borderRadius: 8, pointerEvents: 'none', maxWidth: 280, boxShadow: '0 4px 14px rgba(0,0,0,.25)' }}>{hover.txt}</div>
      )}
      {doneAt !== null && <PlanAddDone tasks={allOpenTasks} defaultStart={doneAt} onConfirm={p => { onAddDone(p); setDoneAt(null) }} onClose={() => setDoneAt(null)} />}
      {planEventAt !== null && <PlanAddEvent defaultStart={planEventAt} onConfirm={p => { onAddFree(p.name, p.start, p.dur, p.area); setPlanEventAt(null) }} onClose={() => setPlanEventAt(null)} />}
      {timeEdit && <PlanTimeEdit edit={timeEdit} nowMin={Math.round(now)} onSave={(start, dur) => {
        if (timeEdit.target === 'sched') onPatch(timeEdit.ref, { start, dur })
        else if (timeEdit.target === 'worked') onEditWorked(Number(timeEdit.ref), { start, dur })
        else onSessionStart(start)
        setTimeEdit(null)
      }} onClose={() => setTimeEdit(null)} />}
    </div>
  )
}
/** Editar hora de inicio y fin (o duración) de una tarjeta del calendario: agendada, hecha o la
 *  sesión en curso (en curso, el fin es "ahora" y sólo se ajusta el inicio). */
export function PlanTimeEdit({ edit, nowMin, onSave, onClose }: {
  edit: { target: 'sched' | 'worked' | 'session'; start: number; dur: number; live: boolean; name: string }
  nowMin: number; onSave: (start: number, dur: number) => void; onClose: () => void
}) {
  const endInit = edit.live ? nowMin : edit.start + edit.dur
  const [startStr, setStartStr] = useState(clock(edit.start))
  const [endStr, setEndStr] = useState(clock(endInit))
  const s = parse(startStr); let e = parse(endStr); if (e <= s) e += 1440
  const dur = Math.max(5, e - s)
  const save = () => onSave(s, dur)
  const field: CSSProperties = { background: '#faf7f1', border: '1px solid #e2d9cb', borderRadius: 12, padding: '10px 12px', fontSize: 15, fontVariantNumeric: 'tabular-nums' }
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(28,26,23,.34)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 96 }}>
      <div onClick={ev => ev.stopPropagation()} role="dialog" aria-modal="true" style={{ width: 'min(400px,100%)', background: '#faf7f1', border: '1px solid #e7dfd2', borderRadius: 22, padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          <span style={LBL}>editar hora</span>
          <button onClick={onClose} style={{ border: 'none', background: 'transparent', fontSize: 22, color: '#a49b90', cursor: 'pointer', lineHeight: 1 }}>×</button>
        </div>
        <span style={{ fontSize: 15, fontWeight: 500, color: '#1c1a17', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{edit.name}</span>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={LBL}>empezó</span><input type="time" value={startStr} onChange={ev => setStartStr(ev.target.value)} style={field} /></div>
          {edit.live
            ? <span style={{ fontSize: 13, color: '#a49b90', paddingBottom: 11 }}>termina: <b>ahora</b> ({clock(nowMin)}) · llevas {hm(dur)}</span>
            : <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={LBL}>terminó</span><input type="time" value={endStr} onChange={ev => setEndStr(ev.target.value)} style={field} /></div>}
        </div>
        {!edit.live && <span style={{ fontSize: 13, color: '#a49b90' }}>duración: <b>{hm(dur)}</b></span>}
        <div style={{ display: 'flex', gap: 10, marginTop: 2 }}>
          <button onClick={save} style={{ flex: 1, textAlign: 'center', background: '#1c1a17', color: '#faf7f1', border: 'none', borderRadius: 999, padding: 13, fontSize: 15, fontWeight: 500, cursor: 'pointer' }}>Guardar</button>
          <button onClick={onClose} style={{ border: '1px solid #ddd4c6', background: 'transparent', borderRadius: 999, padding: '13px 18px', fontSize: 14, cursor: 'pointer' }}>Cancelar</button>
        </div>
      </div>
    </div>
  )
}
/** Registrar una actividad YA HECHA en el Planificador (doble clic en la rejilla): elegir una tarea
 *  (buscable + filtro por épica) o "General" libre, hora y duración. */
export function PlanAddDone({ tasks, defaultStart, onConfirm, onClose }: {
  tasks: TodayTask[] | null; defaultStart: number
  onConfirm: (p: { name: string; area: Area; start: number; dur: number; taskId?: string; epicaId?: string }) => void
  onClose: () => void
}) {
  const list = (tasks || []).filter(t => t.task.status !== 'Terminada' && t.task.status !== 'Archivada')
  const [mode, setMode] = useState<'task' | 'free'>('task')
  const [q, setQ] = useState(''); const [epF, setEpF] = useState<string | null>(null)
  const [sel, setSel] = useState<string>('')
  const [name, setName] = useState(''); const [area, setArea] = useState<Area>('trabajo')
  const [startStr, setStartStr] = useState(clock(defaultStart))
  const [dur, setDur] = useState(30)
  const eps = [...new Map(list.map(t => [t.epicaId, { id: t.epicaId, name: t.epicaName, color: t.color }])).values()]
  const filtered = list.filter(t => (!epF || t.epicaId === epF) && (!q.trim() || (t.task.t || '').toLowerCase().includes(q.trim().toLowerCase())))
  const areaOpts = (Object.keys(AREAS) as Area[]).filter(k => k !== 'sueno')
  const canSave = mode === 'task' ? !!sel : name.trim().length > 0
  const save = () => {
    if (!canSave) return
    const start = parse(startStr), d = Math.max(5, Math.min(600, dur || 5))
    if (mode === 'task') { const t = list.find(x => x.task.id === sel); if (!t) return; onConfirm({ name: t.task.t || 'Tarea', area: 'trabajo', start, dur: d, taskId: t.task.id, epicaId: t.epicaId }) }
    else onConfirm({ name: name.trim() || 'Actividad', area, start, dur: d })
  }
  const field: CSSProperties = { background: '#faf7f1', border: '1px solid #e2d9cb', borderRadius: 12, padding: '10px 12px', fontSize: 14, fontVariantNumeric: 'tabular-nums' }
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(28,26,23,.34)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 95 }}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" style={{ width: 'min(460px,100%)', maxHeight: '90vh', overflowY: 'auto', background: '#faf7f1', border: '1px solid #e7dfd2', borderRadius: 24, padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={LBL}>registrar algo hecho · a las {clock(parse(startStr))}</span>
          <button onClick={onClose} style={{ border: 'none', background: 'transparent', fontSize: 22, color: '#a49b90', cursor: 'pointer', lineHeight: 1 }}>×</button>
        </div>
        <div style={{ display: 'flex', gap: 4, background: '#e7dfd2', padding: 4, borderRadius: 999, alignSelf: 'flex-start' }}>
          {([['task', 'Tarea de Épicas'], ['free', 'General / libre']] as const).map(([k, lbl]) => (
            <button key={k} onClick={() => setMode(k)} style={{ border: 'none', cursor: 'pointer', padding: '7px 14px', borderRadius: 999, fontSize: 13, fontWeight: 500, background: mode === k ? '#faf7f1' : 'transparent', color: mode === k ? '#1c1a17' : '#6b645b' }}>{lbl}</button>
          ))}
        </div>
        {mode === 'task' ? (
          list.length ? (<>
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar tarea…" style={field} />
            {eps.length > 1 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                <button onClick={() => setEpF(null)} style={{ border: `1px solid ${!epF ? '#b4653a' : '#e2d9cb'}`, background: !epF ? '#f5ece2' : '#faf7f1', color: !epF ? '#8a4b28' : '#6b645b', borderRadius: 999, padding: '3px 10px', fontSize: 11.5, cursor: 'pointer' }}>Todas</button>
                {eps.map(e => { const on = epF === e.id; return <button key={e.id} onClick={() => setEpF(on ? null : e.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, border: `1px solid ${on ? '#b4653a' : '#e2d9cb'}`, background: on ? '#f5ece2' : '#faf7f1', color: on ? '#8a4b28' : '#6b645b', borderRadius: 999, padding: '3px 10px', fontSize: 11.5, cursor: 'pointer', maxWidth: 140 }}><span style={{ width: 7, height: 7, borderRadius: 999, background: e.color, flexShrink: 0 }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.name}</span></button> })}
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto', border: '1px solid #eee6da', borderRadius: 14, padding: 8 }}>
              {filtered.length ? filtered.map(t => { const on = t.task.id === sel; return (
                <button key={t.task.id} onClick={() => setSel(t.task.id!)} style={{ display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', border: `1px solid ${on ? '#b4653a' : 'transparent'}`, background: on ? '#f5ece2' : 'transparent', borderRadius: 12, padding: '9px 11px', cursor: 'pointer' }}>
                  <span style={{ width: 8, height: 8, borderRadius: 999, background: t.color, flexShrink: 0 }} />
                  <span style={{ flex: 1, minWidth: 0, fontSize: 14.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.task.t || 'Tarea'}</span>
                  <span style={{ fontSize: 12, color: '#a49b90', flexShrink: 0 }}>{t.epicaName}</span>
                </button>
              ) }) : <span style={{ fontSize: 13, color: '#a49b90', padding: 8 }}>Sin coincidencias.</span>}
            </div>
          </>) : <span style={{ fontSize: 13.5, color: '#a49b90' }}>No hay tareas abiertas. Usa “General / libre”.</span>
        ) : (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="¿Qué hiciste? (general…)" style={{ ...field, flex: 1, minWidth: 180 }} />
            <select value={area} onChange={e => setArea(e.target.value as Area)} style={{ ...field, cursor: 'pointer' }}>{areaOpts.map(k => <option key={k} value={k}>{AREAS[k].label}</option>)}</select>
          </div>
        )}
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={LBL}>empezó</span><input type="time" value={startStr} onChange={e => setStartStr(e.target.value)} style={field} /></div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={LBL}>duró</span><div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="number" min={5} max={600} step={5} value={dur} onChange={e => setDur(Math.max(5, Math.min(600, Number(e.target.value) || 5)))} style={{ ...field, width: 78 }} /><span style={{ fontSize: 13, color: '#a49b90' }}>min</span></div></div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>{[15, 30, 45, 60, 90].map(p => <button key={p} onClick={() => setDur(p)} style={{ border: `1px solid ${dur === p ? '#c2933a' : '#e2d9cb'}`, background: dur === p ? 'rgba(194,147,58,.12)' : '#faf7f1', color: dur === p ? '#8a4b28' : '#6b645b', borderRadius: 999, padding: '5px 11px', fontSize: 12, cursor: 'pointer' }}>{hm(p)}</button>)}</div>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 2 }}>
          <button disabled={!canSave} onClick={save} style={{ flex: 1, textAlign: 'center', background: canSave ? '#1c1a17' : '#c9c0b3', color: '#faf7f1', border: 'none', borderRadius: 999, padding: 14, fontSize: 15, fontWeight: 500, cursor: canSave ? 'pointer' : 'default' }}>✓ Registrar como hecho</button>
          <button onClick={onClose} style={{ border: '1px solid #ddd4c6', background: 'transparent', borderRadius: 999, padding: '14px 18px', fontSize: 14, cursor: 'pointer' }}>Cancelar</button>
        </div>
      </div>
    </div>
  )
}
/** Planear un evento AD-HOC (junta, cita, personal…) a una hora — doble clic en el carril "plan"
 *  (derecha) de la rejilla. No es una tarea de Épicas (para eso ya existe arrastrar + ScheduleModal):
 *  sólo nombre + tipo (área) + hora + duración, y queda en el plan como cualquier bloque agendado
 *  (se puede mover, redimensionar, comenzar, etc. igual que uno ligado a una tarea). */
export function PlanAddEvent({ defaultStart, onConfirm, onClose }: {
  defaultStart: number
  onConfirm: (p: { name: string; area: Area; start: number; dur: number }) => void
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [area, setArea] = useState<Area>('trabajo')
  const [startStr, setStartStr] = useState(clock(defaultStart))
  const [dur, setDur] = useState(30)
  const areaOpts = (Object.keys(AREAS) as Area[]).filter(k => k !== 'sueno')
  const canSave = name.trim().length > 0
  const save = () => {
    if (!canSave) return
    const start = parse(startStr), d = Math.max(5, Math.min(600, dur || 5))
    onConfirm({ name: name.trim(), area, start, dur: d })
  }
  const field: CSSProperties = { background: '#faf7f1', border: '1px solid #e2d9cb', borderRadius: 12, padding: '10px 12px', fontSize: 14, fontVariantNumeric: 'tabular-nums' }
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(28,26,23,.34)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 95 }}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" style={{ width: 'min(420px,100%)', maxHeight: '90vh', overflowY: 'auto', background: '#faf7f1', border: '1px solid #e7dfd2', borderRadius: 24, padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={LBL}>planear un evento · a las {clock(parse(startStr))}</span>
          <button onClick={onClose} style={{ border: 'none', background: 'transparent', fontSize: 22, color: '#a49b90', cursor: 'pointer', lineHeight: 1 }}>×</button>
        </div>
        <input autoFocus value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && canSave) save() }} placeholder="¿Qué es? (ej. Junta con Fer, Cita doctor, Personal…)" style={field} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={LBL}>tipo</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {areaOpts.map(k => { const on = area === k; const c = AREAS[k].color; return (
              <button key={k} onClick={() => setArea(k)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', border: on ? `1.5px solid ${c}` : '1px solid #e2d9cb', background: on ? `${c}22` : '#faf7f1', color: on ? c : '#6b645b', borderRadius: 999, padding: '6px 12px', fontSize: 12.5, fontWeight: 600 }}>
                <span style={{ width: 7, height: 7, borderRadius: 999, background: c, flexShrink: 0 }} />{AREAS[k].label}
              </button>
            )})}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={LBL}>a las</span><input type="time" value={startStr} onChange={e => setStartStr(e.target.value)} style={field} /></div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={LBL}>dura</span><div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="number" min={5} max={600} step={5} value={dur} onChange={e => setDur(Math.max(5, Math.min(600, Number(e.target.value) || 5)))} style={{ ...field, width: 78 }} /><span style={{ fontSize: 13, color: '#a49b90' }}>min</span></div></div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>{[15, 30, 45, 60, 90].map(p => <button key={p} onClick={() => setDur(p)} style={{ border: `1px solid ${dur === p ? '#c2933a' : '#e2d9cb'}`, background: dur === p ? 'rgba(194,147,58,.12)' : '#faf7f1', color: dur === p ? '#8a4b28' : '#6b645b', borderRadius: 999, padding: '5px 11px', fontSize: 12, cursor: 'pointer' }}>{hm(p)}</button>)}</div>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 2 }}>
          <button disabled={!canSave} onClick={save} style={{ flex: 1, textAlign: 'center', background: canSave ? '#1c1a17' : '#c9c0b3', color: '#faf7f1', border: 'none', borderRadius: 999, padding: 14, fontSize: 15, fontWeight: 500, cursor: canSave ? 'pointer' : 'default' }}>📌 Agendar</button>
          <button onClick={onClose} style={{ border: '1px solid #ddd4c6', background: 'transparent', borderRadius: 999, padding: '14px 18px', fontSize: 14, cursor: 'pointer' }}>Cancelar</button>
        </div>
      </div>
    </div>
  )
}
