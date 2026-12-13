'use client'

import { mondayISO, addDays, ARCHIVED, taskWeight, Dif, difStyle, DifDots, getRoutineWeek, clickable, fmtDue, milestoneDone, DAYS, dayNum, dateLabel, PRIO_RANK, taskStyle, PrioBars, prioStyle, dueTone, relShort, weekRangeLabel, Donut, DAYNAMES, REPEAT_TONE, diasTrabajados, MULTIDIA_TONE } from './core'
import { planKey } from './planDia'
import { type EpicaTask, type Epica } from '@/lib/supabase'
import { useState } from 'react'
import { useAbierta, BotonPlegar } from './plegar'
import type { Dispatch, SetStateAction } from 'react'
import type { useFilasTarea } from './FilasTarea'
/* ─── Vista Resumen de la semana (salió de EpicasDashboard.tsx el 2026-12-03, paso 4.2 del plan) ───
   Salió de EpicasDashboard.tsx el 2026-12-03 tal cual (paso 4 de docs/plan-partir-epicas.md).
   Recibe filasTarea y el estado de pantalla que lee o cambia (ui); el estado que sólo usa esta pieza vive aquí. */

export type UiVistaResumen = {
  activeEpics: Epica[]
  dayScores: Record<string, number>
  setEpicPeek: Dispatch<SetStateAction<string | null>>
  setResumenDay: Dispatch<SetStateAction<string | null>>
  setTaskView: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  today: string
  viewDate: string
  weekEpica: string
  weekFeature: string
}

export function useVistaResumen(filasTarea: ReturnType<typeof useFilasTarea>, ui: UiVistaResumen) {
  const { matchWeekIni, renderEpicaChips, toggleRoutineWeekDay } = filasTarea
  const { activeEpics, dayScores, setEpicPeek, setResumenDay, setTaskView, today, viewDate, weekEpica, weekFeature } = ui
  const [faltanOpen, alternarFaltan] = useAbierta('epicas.resumen-faltan.abierta.v1')      // sección "Faltan por cerrar"
  const [movidasOpen, alternarMovidas] = useAbierta('epicas.resumen-movidas.abierta.v1')    // sección "No se terminaron esta semana"
  const [logradosOpen, alternarLogrados] = useAbierta('epicas.resumen-objetivos.abierta.v1')
  const [tiempoOpen, alternarTiempo] = useAbierta('epicas.resumen-tiempo.abierta.v1')
  const [burnOpen, alternarBurn] = useAbierta('epicas.resumen-burndown.abierta.v1')
  const [planOpen, alternarPlan] = useAbierta('epicas.resumen-composicion.abierta.v1')
  const [cerradoOpen, alternarCerrado] = useAbierta('epicas.resumen-cerrado.abierta.v1')
  const [vsOpen, alternarVs] = useAbierta('epicas.resumen-vs.abierta.v1')
  const [diariasOpen, alternarDiarias] = useAbierta('epicas.resumen-diarias.abierta.v1')
  const [logrosOpen, alternarLogros] = useAbierta('epicas.resumen-logros.abierta.v1')
  const [trabajasteOpen, alternarTrabajaste] = useAbierta('epicas.resumen-trabajaste.abierta.v1')
  const [arrastrandoOpen, alternarArrastrando] = useAbierta('epicas.resumen-arrastrando.abierta.v1')
  const [porEpicaOpen, alternarPorEpica] = useAbierta('epicas.resumen-porepica.abierta.v1')
  const [faltanView, setFaltanView] = useState<'lista' | 'tabla'>('lista')
  /** Vista Resumen: dashboard de la semana. KPIs, burndown, logros y en qué se
   *  trabajó. Pensado como retro de sprint: qué se comprometió, qué se cerró y
   *  qué se está arrastrando. */
  const renderPlanResumen = () => {
    const mon = mondayISO(viewDate), sun = addDays(mon, 6)
    const days = Array.from({ length: 7 }, (_, k) => addDays(mon, k))
    const inWeek = (d?: string) => !!d && d >= mon && d <= sun

    // Filtro por épica (chips): comparte weekEpica con las demás vistas. Sólo lista las
    // épicas con actividad en la semana; cascada a 'todas' si la activa no está.
    const touchesWeek = (t: EpicaTask) => t.status !== ARCHIVED && (inWeek(t.plan) || inWeek(t.doneAt) || (t.progressLog || []).some(l => inWeek(l.d)) || (t.repeatDone || []).some(d => inWeek(d)) || inWeek(t.due) || (t.planHist || []).some(d => inWeek(d)))
    const resEpics = activeEpics.filter(e => (e.tasks || []).some(touchesWeek))
    const effResEpica = resEpics.some(e => e.id === weekEpica) ? weekEpica : 'todas'

    type R = { e: Epica; t: EpicaTask; i: number }
    const all: R[] = []
    activeEpics.forEach(e => {
      if (effResEpica !== 'todas' && e.id !== effResEpica) return
      ;(e.tasks || []).forEach((t, i) => {
        if (t.status === ARCHIVED) return
        if (effResEpica !== 'todas' && weekFeature !== 'todas' && (weekFeature === 'sin' ? t.featureId : t.featureId !== weekFeature)) return
        if (effResEpica !== 'todas' && weekFeature !== 'todas' && !matchWeekIni(t)) return
        all.push({ e, t, i })
      })
    })

    const committed = all.filter(x => inWeek(x.t.plan))                                   // lo planeado para la semana
    const doneWithDate = all.filter(x => inWeek(x.t.doneAt))                              // tareas cerradas (con doneAt) esta semana
    // Ciclos de tareas RECURRENTES cumplidos en la semana: no tienen doneAt (se borra al
    // reprogramarse), viven en repeatDone. Cada ciclo cuenta como un cierre.
    const cycles = all.flatMap(x => (x.t.repeat && Array.isArray(x.t.repeatDone))
      ? x.t.repeatDone.filter(d => d >= mon && d <= sun).map(() => x) : [])
    const completed = [...doneWithDate, ...cycles]                                        // todo lo cerrado (tareas + ciclos)
    const worked = all.filter(x => (x.t.progressLog || []).some(l => inWeek(l.d)))         // donde hubo avance
    const points = completed.reduce((n, x) => n + taskWeight(x.t), 0)
    const activeDays = days.filter(d => all.some(x => x.t.doneAt === d || (x.t.progressLog || []).some(l => l.d === d) || (x.t.repeatDone || []).includes(d)))
    // "Se están arrastrando": tareas NO terminadas que llevan varios días sin cerrarse
    // y están (o estuvieron) ligadas a esta semana, o venían arrastrándose de antes.
    // Señales de arrastre: trabajada en >1 día, su plan se movió (planHist), o ya venció.
    const dragSpan = (t: EpicaTask) => new Set<string>([...(t.progressLog || []).map(l => l.d), ...(t.planHist || []), ...(t.plan ? [t.plan] : [])])
    const arrastran = all.filter(x => {
      const t = x.t
      if (t.status === 'Terminada') return false
      const span = dragSpan(t)
      const touchedWeek = [...span].some(d => d >= mon && d <= sun)
      const cameFromBefore = !!t.plan && t.plan < mon          // sigue abierta y su plan quedó antes de esta semana
      if (!touchedWeek && !cameFromBefore) return false
      return span.size >= 2 || (t.planHist || []).length > 0 || (!!t.plan && t.plan < today)   // que de verdad se arrastre
    })
    const arrastraDias = (t: EpicaTask) => dragSpan(t).size   // días distintos en que ha estado en juego
    const pendientes = committed.filter(x => x.t.status !== 'Terminada').length
    const cumplimiento = committed.length ? Math.round(((committed.length - pendientes) / committed.length) * 100) : 0

    // Semana pasada (mismo cálculo, corrido 7 días) para comparar tendencia
    const lastMon = addDays(mon, -7), lastSun = addDays(mon, -1)
    const inLast = (d?: string) => !!d && d >= lastMon && d <= lastSun
    const lastCycles = all.flatMap(x => (x.t.repeat && Array.isArray(x.t.repeatDone))
      ? x.t.repeatDone.filter(d => d >= lastMon && d <= lastSun).map(() => x) : [])
    const lastCompleted = [...all.filter(x => inLast(x.t.doneAt)), ...lastCycles]
    const lastPoints = lastCompleted.reduce((n, x) => n + taskWeight(x.t), 0)
    const delta = (cur: number, prev: number) => {
      if (prev === 0) return { txt: cur > 0 ? `+${cur}` : '=', c: cur > 0 ? '#2E6E6E' : 'rgba(20,35,61,0.45)' }
      const d = cur - prev
      return { txt: d === 0 ? '=' : `${d > 0 ? '+' : ''}${d}`, c: d > 0 ? '#2E6E6E' : d < 0 ? '#B0522E' : 'rgba(20,35,61,0.45)' }
    }

    // Composición del pipeline (estado de lo comprometido esta semana)
    const estCount = (st: string) => committed.filter(x => x.t.status === st).length
    const estSegs = [
      { label: 'Terminada', value: estCount('Terminada'), color: '#2E6E6E' },
      { label: 'En curso', value: estCount('En curso'), color: '#2E5A9E' },
      { label: 'Esperando', value: estCount('Esperando'), color: '#A87A2C' },
      { label: 'Por hacer', value: estCount('Por hacer'), color: '#5B6B86' },
    ]
    // Tipo de trabajo cerrado (dificultad de lo completado) — leyenda con DifDots
    const difCount = (dd: Dif | 'sin') => completed.filter(x => (x.t.difficulty || 'sin') === dd).length
    const difSegs = [
      { label: 'Difícil', value: difCount('dificil'), color: difStyle('dificil').c, icon: <DifDots d="dificil" size={10} /> },
      { label: 'Media', value: difCount('media'), color: difStyle('media').c, icon: <DifDots d="media" size={10} /> },
      { label: 'Fácil', value: difCount('facil'), color: difStyle('facil').c, icon: <DifDots d="facil" size={10} /> },
      { label: 'Sin dif.', value: difCount('sin'), color: 'rgba(20,35,61,0.28)' },
    ]

    // Burndown: cuánto quedaba pendiente al cerrar cada día, contra la línea ideal
    // Solo hasta hoy: los días que aún no llegan no tienen dato (antes la línea seguía plana hacia el futuro).
    const remaining = days.map(d => committed.filter(x => !(x.t.doneAt && x.t.doneAt <= d)).length)
    const lastK = days.reduce((a, d, k) => (d <= today ? k : a), -1)
    const remainingVis = remaining.slice(0, lastK + 1)
    const ideal = days.map((_, k) => committed.length * (1 - k / 6))
    const maxY = Math.max(committed.length, 1)
    const W = 620, H = 150, PAD = 26
    const px = (k: number) => PAD + (k * (W - PAD * 2)) / 6
    const py = (v: number) => H - PAD - (v / maxY) * (H - PAD * 2)
    const line = (arr: number[]) => arr.map((v, k) => `${k ? 'L' : 'M'}${px(k)},${py(v)}`).join(' ')
    const hoyIdx = days.indexOf(today)

    // Rutinas de la semana
    const rut = activeEpics.flatMap(e => (e.routines || []).map(r => ({ e, r, n: getRoutineWeek(r, mon).filter(Boolean).length })))
    const rutTotal = rut.reduce((n, x) => n + x.n, 0), rutMax = rut.length * 7

    // ── Tiempo invertido (de la bitácora) y productividad (calificación del cierre) ──
    const minIn = (t: EpicaTask, a: string, b: string) => (t.progressLog || []).reduce((s, l) => s + (l.d >= a && l.d <= b && typeof (l as { min?: number }).min === 'number' ? (l as { min?: number }).min! : 0), 0)
    const weekMin = all.reduce((n, x) => n + minIn(x.t, mon, sun), 0)
    const lastWeekMin = all.reduce((n, x) => n + minIn(x.t, lastMon, lastSun), 0)
    const minPerEpica = (() => {
      const m = new Map<string, { e: Epica; min: number }>()
      activeEpics.forEach(e => { const mm = all.filter(x => x.e.id === e.id).reduce((n, x) => n + minIn(x.t, mon, sun), 0); if (mm > 0) m.set(e.id, { e, min: mm }) })   // misma base que el total (sin archivadas y con los filtros)
      return [...m.values()].sort((a, b) => b.min - a.min)
    })()
    const minPerDay = days.map(d => all.reduce((n, x) => n + minIn(x.t, d, d), 0))
    const maxDayMin = Math.max(1, ...minPerDay)
    const hmw = (m: number) => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m` }
    // Productividad: calificación 1-10 del cierre del día (localStorage), sólo los días de la semana que la tienen.
    const weekScores = days.map(d => dayScores[d]).filter((v): v is number => typeof v === 'number')
    const avgScore = weekScores.length ? Math.round((weekScores.reduce((a, b) => a + b, 0) / weekScores.length) * 10) / 10 : null
    const DNAMES = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

    const tile = (label: string, value: string, hint: string, color: string) => (
      <div key={label} className="glass" style={{ borderRadius: 15, padding: '14px 16px' }}>
        <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>{label}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, marginTop: 8 }}>
          <span className="serif" style={{ fontWeight: 600, fontSize: 30, lineHeight: .9, color: '#10233F' }}>{value}</span>
          <span style={{ fontSize: 11, fontWeight: 600, color }}>{hint}</span>
        </div>
      </div>
    )
    const secTitle = (txt: string, extra?: string, plegar?: { abierta: boolean; alternar: () => void }) => (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: !plegar || plegar.abierta ? 9 : 0, flexWrap: 'wrap' }}>
        <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.18em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>{txt}</span>
        {extra && (!plegar || plegar.abierta) && <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)' }}>{extra}</span>}
        {plegar && <span style={{ marginLeft: 'auto' }}><BotonPlegar abierta={plegar.abierta} onClick={plegar.alternar} nombre={txt} /></span>}
      </div>
    )

    return (
      <div style={{ marginTop: 10 }}>
        {/* Filtro por épica (chips) — como en las demás vistas */}
        {resEpics.length > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
            <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.45)', marginRight: 2 }}>Épica</span>
            {renderEpicaChips(resEpics, effResEpica)}
          </div>
        )}
        {/* OBJETIVOS CUMPLIDOS ESTA SEMANA — lo más celebrable de la semana */}
        {(() => {
          const logrados = activeEpics.flatMap(e => (e.kpis || []).filter(m => inWeek(m.doneAt)).map(m => ({ e, m })))
          if (!logrados.length) return null
          return (
            <div style={{ marginBottom: 20, borderRadius: 18, overflow: 'hidden', border: '1px solid rgba(194,147,58,0.45)', boxShadow: '0 18px 40px -28px rgba(194,147,58,0.9)' }}>
              <div style={{ background: 'linear-gradient(135deg,#10233F 0%,#1B3A63 45%,#A87A2C 100%)', padding: '16px 20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 22, lineHeight: 1 }}>✦</span>
                  <span className="serif" style={{ fontStyle: 'italic', fontSize: 21, color: '#F3EFE6' }}>
                    {logrados.length === 1 ? 'Cumpliste un objetivo esta semana' : `Cumpliste ${logrados.length} objetivos esta semana`}
                  </span>
                  <span style={{ marginLeft: 'auto' }}><BotonPlegar abierta={logradosOpen} onClick={() => alternarLogrados()} nombre="Objetivos cumplidos" style={{ background: 'rgba(255,255,255,0.16)', color: '#F3EFE6' }} /></span>
                </div>
              </div>
              {logradosOpen && <div style={{ background: 'rgba(194,147,58,0.07)', padding: '12px 20px 14px' }}>
                {logrados.map(({ e, m }) => (
                  <div key={m.id} {...clickable(() => setEpicPeek(e.id), `Ver ${e.name}`)}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', cursor: 'pointer' }}>
                    <span style={{ flexShrink: 0, height: 22, width: 22, borderRadius: 99, background: '#C2933A', color: '#1B1305', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '800 12px var(--font-ui)' }}>✦</span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 700, color: '#10233F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.t}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />
                      <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.6)' }}>{e.name}</span>
                    </span>
                    <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 700, color: '#A87A2C' }}>{fmtDue(m.doneAt!)}</span>
                  </div>
                ))}
              </div>}
            </div>
          )
        })()}

        {/* KPIs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 11, marginBottom: 20 }}>
          {tile('Completadas', String(completed.length), `de ${committed.length} planeadas`, cumplimiento >= 70 ? '#2E6E6E' : '#A87A2C')}
          {tile('Puntos', String(points), 'esfuerzo cerrado', '#2E5A9E')}
          {tile('Cumplimiento', `${cumplimiento}%`, pendientes ? `${pendientes} sin cerrar` : 'todo cerrado', cumplimiento >= 70 ? '#2E6E6E' : '#B0522E')}
          {tile('Días activos', `${activeDays.length}/7`, 'con avance', activeDays.length >= 5 ? '#2E6E6E' : 'rgba(20,35,61,0.5)')}
          {tile('Rutinas', rutMax ? `${rutTotal}/${rutMax}` : '—', 'marcas de la semana', rutTotal >= rutMax * 0.7 ? '#2E6E6E' : '#A87A2C')}
          {(() => {
            const logr = activeEpics.flatMap(e => (e.kpis || []).filter(m => inWeek(m.doneAt))).length
            const abiertos = activeEpics.flatMap(e => (e.kpis || []).filter(m => !milestoneDone(m, e))).length
            return tile('Objetivos', String(logr), logr ? 'cumplidos ✦' : `${abiertos} abiertos`, logr ? '#C2933A' : 'rgba(20,35,61,0.5)')
          })()}
          {tile('Trabajado', weekMin > 0 ? hmw(weekMin) : '—', lastWeekMin > 0 ? `${hmw(lastWeekMin)} la semana previa` : 'de tu bitácora', '#2E5A9E')}
          {avgScore != null && tile('Productividad', `${avgScore}`, `/10 · ${weekScores.length} ${weekScores.length === 1 ? 'día calificado' : 'días calificados'}`, avgScore >= 7 ? '#2E6E6E' : avgScore >= 5 ? '#A87A2C' : '#B0522E')}
        </div>

        {/* ⏱ TIEMPO Y PRODUCTIVIDAD — cuánto trabajaste, en qué épicas y cómo te calificaste */}
        {(weekMin > 0 || avgScore != null) && (
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px', marginBottom: 20 }}>
            {secTitle('⏱ Tiempo y productividad', `${hmw(weekMin)} en la bitácora${avgScore != null ? ` · te calificaste ${avgScore}/10` : ''}`, { abierta: tiempoOpen, alternar: () => alternarTiempo() })}
            {tiempoOpen && <><div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 62, marginBottom: minPerEpica.length ? 15 : 0 }}>
              {minPerDay.map((m, k) => {
                const isTd = days[k] === today
                return (
                  <div key={k} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                    <div title={hmw(m)} style={{ width: '100%', maxWidth: 30, height: 40, display: 'flex', alignItems: 'flex-end' }}>
                      <div style={{ width: '100%', height: `${m > 0 ? Math.max(8, Math.round((m / maxDayMin) * 40)) : 2}px`, borderRadius: 5, background: m > 0 ? (isTd ? '#C2933A' : '#2E5A9E') : 'rgba(15,35,64,0.08)' }} />
                    </div>
                    <span style={{ font: '700 9.5px var(--font-ui)', color: isTd ? '#A87A2C' : 'rgba(20,35,61,0.5)' }}>{DNAMES[k]}</span>
                  </div>
                )
              })}
            </div>
            {minPerEpica.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {minPerEpica.map(({ e, min }) => (
                  <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 99, background: e.color, flexShrink: 0 }} />
                    <span style={{ width: 116, flexShrink: 0, fontSize: 12, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.name}</span>
                    <div style={{ flex: 1, height: 8, borderRadius: 99, background: 'rgba(15,35,64,0.06)', overflow: 'hidden' }}>
                      <div style={{ width: `${weekMin ? Math.round((min / weekMin) * 100) : 0}%`, height: '100%', background: e.color }} />
                    </div>
                    <span style={{ width: 54, textAlign: 'right', flexShrink: 0, font: '800 11.5px var(--font-ui)', color: '#16365F' }}>{hmw(min)}</span>
                  </div>
                ))}
              </div>
            ) : weekMin === 0 && <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)' }}>No registraste tiempo esta semana. Ponle tiempo a las tareas o usa el Modo foco y aquí verás en qué se fue.</div>}</>}
          </div>
        )}

        {/* Burndown */}
        <div className="glass" style={{ borderRadius: 16, padding: '15px 17px', marginBottom: 20 }}>
          {secTitle('Burndown de la semana', `${committed.length} tareas comprometidas · línea punteada = ritmo ideal`, { abierta: burnOpen, alternar: () => alternarBurn() })}
          {!burnOpen ? null : committed.length === 0
            ? <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)', padding: '10px 0' }}>No planeaste tareas para esta semana.</div>
            : (
              <div style={{ overflowX: 'auto' }}>
                <svg width={W} height={H} style={{ display: 'block', minWidth: W }}>
                  {[0, 0.5, 1].map(f => <line key={f} x1={PAD} x2={W - PAD} y1={py(maxY * f)} y2={py(maxY * f)} stroke="rgba(15,35,64,0.08)" strokeWidth="1" />)}
                  {hoyIdx >= 0 && <line x1={px(hoyIdx)} x2={px(hoyIdx)} y1={PAD - 8} y2={H - PAD} stroke="rgba(194,147,58,0.5)" strokeWidth="1.5" strokeDasharray="3 3" />}
                  <path d={line(ideal)} fill="none" stroke="rgba(20,35,61,0.28)" strokeWidth="1.5" strokeDasharray="5 4" />
                  {remainingVis.length > 1 && <path d={line(remainingVis)} fill="none" stroke="#C2933A" strokeWidth="2.5" strokeLinejoin="round" />}
                  {remainingVis.map((v, k) => <circle key={k} cx={px(k)} cy={py(v)} r={3.5} fill={days[k] === today ? '#10233F' : '#C2933A'} />)}
                  {days.map((d, k) => <text key={d} x={px(k)} y={H - 8} textAnchor="middle" style={{ font: '700 9px var(--font-ui)', fill: d === today ? '#A87A2C' : 'rgba(20,35,61,0.45)' }}>{DAYS[k]} {dayNum(d)}</text>)}
                  {/* Zona clicable por día: abre el detalle de lo que pasó ese día */}
                  {days.map((d, k) => (
                    <rect key={'hit' + d} role="button" tabIndex={0} aria-label={`Ver qué pasó el ${dateLabel(d)}`} onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setResumenDay(d) } }} x={px(k) - (W - PAD * 2) / 12} y={0} width={(W - PAD * 2) / 6} height={H}
                      fill="transparent" style={{ cursor: 'pointer' }} onClick={() => setResumenDay(d)}>
                      <title>{`Ver qué pasó el ${dateLabel(d)}`}</title>
                    </rect>
                  ))}
                  <text x={PAD - 6} y={py(maxY) + 4} textAnchor="end" style={{ font: '700 9px var(--font-ui)', fill: 'rgba(20,35,61,0.4)' }}>{maxY}</text>
                  <text x={PAD - 6} y={py(0) + 4} textAnchor="end" style={{ font: '700 9px var(--font-ui)', fill: 'rgba(20,35,61,0.4)' }}>0</text>
                </svg>
              </div>
            )}
        </div>

        {/* PENDIENTES DE LA SEMANA — lo que falta por cerrar (lo más accionable) */}
        {(() => {
          const faltan = committed.filter(x => x.t.status !== 'Terminada')
          const rank = (x: typeof faltan[number]) => {
            const vencida = x.t.plan && x.t.plan < today ? 0 : 1        // arrastradas primero
            return [vencida, x.t.plan || '9999', PRIO_RANK[x.t.priority || 'media']] as const
          }
          const orden = [...faltan].sort((a, b) => { const A = rank(a), B = rank(b); return (A[0] - B[0]) || String(A[1]).localeCompare(String(B[1])) || (A[2] - B[2]) })
          return (
            <div className="glass" style={{ borderRadius: 16, padding: '15px 17px', marginBottom: 20, ...(faltan.length ? { border: '1px solid rgba(176,82,46,0.28)' } : {}) }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: faltanOpen ? 9 : 0, flexWrap: 'wrap' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ height: 7, width: 7, borderRadius: 99, background: faltan.length ? '#B0522E' : '#2E6E6E' }} />
                  <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.18em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>Faltan por cerrar</span>
                  <span className="serif" style={{ fontStyle: 'italic', fontWeight: 600, fontSize: 15, color: faltan.length ? '#B0522E' : '#2E6E6E' }}>{faltan.length}</span>
                </span>
                <span style={{ flex: 1 }} />
                {faltanOpen && faltan.length > 0 && (
                  <div role="group" aria-label="Vista de faltantes" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 8, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)' }}>
                    {([['lista', 'Lista'], ['tabla', 'Tabla']] as const).map(([v, label]) => {
                      const on = faltanView === v
                      return <button key={v} aria-pressed={on} onClick={() => setFaltanView(v)} style={{ cursor: 'pointer', border: 'none', borderRadius: 6, padding: '4px 10px', font: '700 10.5px var(--font-ui)', background: on ? '#10233F' : 'transparent', color: on ? '#F3EFE6' : 'rgba(20,35,61,0.55)' }}>{label}</button>
                    })}
                  </div>
                )}
                {faltanOpen && faltan.length > 0 && (() => { const pts = faltan.reduce((n, x) => n + taskWeight(x.t), 0); return <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>{pts} pts restantes</span> })()}
                <BotonPlegar abierta={faltanOpen} onClick={() => alternarFaltan()} nombre="Faltan por cerrar" />
              </div>
              {!faltanOpen ? null : faltan.length === 0
                ? <div style={{ fontSize: 13, color: '#2E6E6E', fontWeight: 600, padding: '4px 0' }}>Cerraste todo lo que planeaste esta semana ✦</div>
                : faltanView === 'tabla' ? (
                  <div style={{ overflowX: 'auto', border: '1px solid rgba(15,35,64,0.08)', borderRadius: 10 }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid rgba(15,35,64,0.10)', background: 'rgba(15,35,64,0.02)' }}>
                          {['Día', 'Tarea', 'Épica', 'Estado', 'Prioridad', 'Dificultad', 'Avance', 'Vence'].map(h => (
                            <th key={h} style={{ textAlign: 'left', padding: '8px 10px', font: '700 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)', whiteSpace: 'nowrap' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {orden.map(x => {
                          const { e, t } = x
                          const vencida = t.plan && t.plan < today && t.status !== 'Terminada'
                          return (
                            <tr key={planKey(e.id, t)} className="backlog-row" onClick={() => setTaskView({ eId: e.id, tid: t.id! })} style={{ borderBottom: '1px solid rgba(15,35,64,0.06)', cursor: 'pointer' }}>
                              <td style={{ padding: '7px 10px', whiteSpace: 'nowrap', font: '700 11px var(--font-ui)', color: vencida ? '#B0522E' : 'rgba(20,35,61,0.6)' }}>{t.plan ? fmtDue(t.plan) : '—'}{vencida ? ' ⏳' : ''}</td>
                              <td style={{ padding: '7px 10px', fontSize: 13, fontWeight: 600, color: '#16365F', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</td>
                              <td style={{ padding: '7px 10px', whiteSpace: 'nowrap' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'rgba(20,35,61,0.6)' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />{e.name}</span></td>
                              <td style={{ padding: '7px 10px' }}><span style={{ font: '700 10px var(--font-ui)', color: taskStyle(t.status).c, background: taskStyle(t.status).bg, borderRadius: 99, padding: '2px 8px', whiteSpace: 'nowrap' }}>{taskStyle(t.status).label}</span></td>
                              <td style={{ padding: '7px 10px' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'rgba(20,35,61,0.6)' }}><PrioBars p={t.priority} size={12} />{prioStyle(t.priority).label}</span></td>
                              <td style={{ padding: '7px 10px' }}>{t.difficulty ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: difStyle(t.difficulty).c }}><DifDots d={t.difficulty} size={10} />{difStyle(t.difficulty).label}</span> : <span style={{ color: 'rgba(20,35,61,0.35)' }}>—</span>}</td>
                              <td style={{ padding: '7px 10px', fontSize: 12, fontWeight: 700, color: 'rgba(20,35,61,0.6)' }}>{typeof t.progress === 'number' ? `${t.progress}%` : '—'}</td>
                              <td style={{ padding: '7px 10px', whiteSpace: 'nowrap', fontSize: 12, fontWeight: 600, color: dueTone(t.due, false).c }}>{t.due ? fmtDue(t.due) : '—'}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    {orden.map(x => {
                      const { e, t } = x
                      const vencida = t.plan && t.plan < today && t.status !== 'Terminada'
                      const dt = dueTone(t.due, false)
                      return (
                        <div key={planKey(e.id, t)} {...clickable(() => setTaskView({ eId: e.id, tid: t.id! }), `Ver ${t.t}`)}
                          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
                          <span title={t.plan ? `Planeada para ${fmtDue(t.plan)}` : 'Sin día'} style={{ flexShrink: 0, width: 52, textAlign: 'center', font: '700 10px var(--font-ui)', color: vencida ? '#B0522E' : 'rgba(20,35,61,0.55)', background: vencida ? 'rgba(176,82,46,0.10)' : 'rgba(15,35,64,0.04)', border: vencida ? '1px solid rgba(176,82,46,0.3)' : '1px solid transparent', borderRadius: 7, padding: '3px 0' }}>
                            {t.plan ? (relShort(t.plan) === 'Hoy' ? 'HOY' : `${DAYS[(new Date(t.plan + 'T00:00:00').getDay() + 6) % 7]} ${dayNum(t.plan)}`) : '—'}
                          </span>
                          <span style={{ width: prioStyle(t.priority).accentW, height: 22, borderRadius: 99, background: prioStyle(t.priority).accent, flexShrink: 0 }} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 2, flexWrap: 'wrap' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} />{e.name}</span>
                              <span style={{ font: '700 10px var(--font-ui)', color: taskStyle(t.status).c, background: taskStyle(t.status).bg, borderRadius: 99, padding: '1px 7px' }}>{taskStyle(t.status).label}</span>
                              {vencida && <span style={{ font: '700 10px var(--font-ui)', color: '#B0522E' }}>⏳ atrasada</span>}
                              {t.difficulty && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, font: '700 10px var(--font-ui)', color: difStyle(t.difficulty).c }}><DifDots d={t.difficulty} size={9} />{difStyle(t.difficulty).label}</span>}
                              {t.due && <span style={{ font: '700 10px var(--font-ui)', color: dt.c }}>vence {fmtDue(t.due)}</span>}
                            </div>
                          </div>
                          {typeof t.progress === 'number' && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0, width: 70 }}>
                              <span style={{ flex: 1, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${t.progress}%`, height: '100%', background: e.color }} /></span>
                              <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span>
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
            </div>
          )
        })()}

        {/* NO SE TERMINARON ESTA SEMANA — tareas que se tenían que terminar esta semana
            (con entrega en la semana, o que estuvieron planeadas aquí según el historial)
            y no se cerraron dentro de la semana. Excluye las que siguen en el plan de la
            semana (esas están en "Faltan por cerrar") y las que sí se cerraron aquí. */}
        {(() => {
          const noTermino = all.filter(x => {
            const t = x.t
            if (t.doneAt && t.doneAt < mon) return false                 // se terminó antes de la semana
            if (inWeek(t.doneAt)) return false                           // se terminó DENTRO de la semana → cumplida
            const pendingHere = inWeek(t.plan) && t.status !== 'Terminada'  // sigue en el plan de la semana → ya está en "Faltan por cerrar"
            if (pendingHere) return false
            // Se tenía que terminar esta semana: entrega (Vence) en la semana, o estuvo planeada aquí
            return inWeek(t.due) || (t.planHist || []).some(d => d >= mon && d <= sun)
          }).sort((a, b) => (a.t.due || a.t.plan || '9999').localeCompare(b.t.due || b.t.plan || '9999'))
          if (noTermino.length === 0) return null   // no ocupa espacio si no hay nada
          return (
            <div className="glass" style={{ borderRadius: 16, padding: '15px 17px', marginBottom: 20, border: '1px solid rgba(176,82,46,0.28)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: movidasOpen ? 9 : 0 }}>
                <span style={{ height: 7, width: 7, borderRadius: 99, background: '#B0522E' }} />
                <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.18em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>No se terminaron esta semana</span>
                <span className="serif" style={{ fontStyle: 'italic', fontWeight: 600, fontSize: 15, color: '#B0522E' }}>{noTermino.length}</span>
                <span style={{ marginLeft: 'auto' }}><BotonPlegar abierta={movidasOpen} onClick={() => alternarMovidas()} nombre="No se terminaron esta semana" /></span>
              </div>
              {movidasOpen && (
                <>
                  <div style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.55)', marginBottom: 8 }}>Se tenían que terminar esta semana (por su entrega o porque estaban planeadas aquí) y quedaron sin cerrar: se movieron a otra semana, se quitaron del plan o siguen abiertas.</div>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    {noTermino.map(x => {
                      const { e, t } = x
                      const done = t.status === 'Terminada'                       // terminada, pero DESPUÉS de la semana
                      const destWeek = t.plan ? mondayISO(t.plan) : ''
                      const destSame = destWeek && destWeek === mondayISO(today)
                      return (
                        <div key={planKey(e.id, t)} {...clickable(() => setTaskView({ eId: e.id, tid: t.id! }), `Ver ${t.t}`)}
                          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
                          <span style={{ flexShrink: 0, width: 22, textAlign: 'center', color: done ? '#2E6E6E' : '#B0522E', fontSize: 14 }}>{done ? '✓' : '↪'}</span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 600, color: done ? 'rgba(20,35,61,0.5)' : '#16365F', textDecoration: done ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 2, flexWrap: 'wrap' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} />{e.name}</span>
                              {/* Por qué se esperaba esta semana */}
                              {inWeek(t.due) && <span style={{ font: '700 10px var(--font-ui)', color: '#B0522E' }}>vencía {fmtDue(t.due)}</span>}
                              {/* Qué pasó */}
                              {done
                                ? <span style={{ font: '700 10px var(--font-ui)', color: '#2E6E6E' }}>terminada {t.doneAt ? fmtDue(t.doneAt) : 'después'}</span>
                                : t.plan
                                  ? <span style={{ font: '700 10px var(--font-ui)', color: '#A87A2C', background: 'rgba(194,147,58,0.12)', border: '1px solid rgba(194,147,58,0.3)', borderRadius: 99, padding: '1px 8px' }}>→ {destSame ? 'esta semana' : weekRangeLabel(destWeek)}</span>
                                  : <span style={{ font: '700 10px var(--font-ui)', color: 'rgba(20,35,61,0.5)', background: 'rgba(15,35,64,0.05)', borderRadius: 99, padding: '1px 8px' }}>sin plan</span>}
                              {t.difficulty && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, font: '700 10px var(--font-ui)', color: difStyle(t.difficulty).c }}><DifDots d={t.difficulty} size={9} />{difStyle(t.difficulty).label}</span>}
                            </div>
                          </div>
                          {typeof t.progress === 'number' && <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span>}
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          )
        })()}

        {/* PASTELES + COMPARACIÓN — composición del trabajo y tendencia semanal */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 14, marginBottom: 20 }}>
          {/* Composición del pipeline */}
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px' }}>
            {secTitle('Composición del plan', `${committed.length} tareas de la semana`, { abierta: planOpen, alternar: () => alternarPlan() })}
            {!planOpen ? null : committed.length === 0
              ? <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)', padding: '10px 0' }}>No planeaste tareas esta semana.</div>
              : <Donut segments={estSegs} centerTop={String(committed.length)} centerBottom="tareas" />}
          </div>

          {/* Tipo de trabajo cerrado (dificultad) */}
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px' }}>
            {secTitle('Trabajo cerrado', `${completed.length} completadas · por dificultad`, { abierta: cerradoOpen, alternar: () => alternarCerrado() })}
            {!cerradoOpen ? null : completed.length === 0
              ? <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)', padding: '10px 0' }}>Aún no cierras nada esta semana.</div>
              : <Donut segments={difSegs} centerTop={String(points)} centerBottom="puntos" />}
          </div>

          {/* Vs. semana pasada */}
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px' }}>
            {secTitle('Vs. semana pasada', weekRangeLabel(lastMon), { abierta: vsOpen, alternar: () => alternarVs() })}
            {vsOpen && <>{[
              { l: 'Completadas', cur: completed.length, prev: lastCompleted.length },
              { l: 'Puntos de esfuerzo', cur: points, prev: lastPoints },
            ].map(row => {
              const d = delta(row.cur, row.prev)
              const max = Math.max(row.cur, row.prev, 1)
              return (
                <div key={row.l} style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
                    <span className="serif" style={{ fontSize: 26, fontWeight: 600, lineHeight: 1, color: '#10233F' }}>{row.cur}</span>
                    <span style={{ fontSize: 12, color: 'rgba(20,35,61,0.5)' }}>{row.l}</span>
                    <span style={{ flex: 1 }} />
                    <span style={{ font: '800 12px var(--font-ui)', color: d.c }}>{d.txt === '=' ? '=' : (d.txt.startsWith('+') ? '▲ ' : '▼ ') + d.txt.replace('+', '').replace('-', '')}</span>
                  </div>
                  {/* dos barras: esta semana (color) vs pasada (gris) */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ height: 7, borderRadius: 99, background: 'rgba(15,35,64,0.06)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${(row.cur / max) * 100}%`, height: '100%', background: '#C2933A' }} /></span>
                    <span style={{ height: 7, borderRadius: 99, background: 'rgba(15,35,64,0.06)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${(row.prev / max) * 100}%`, height: '100%', background: 'rgba(20,35,61,0.3)' }} /></span>
                  </div>
                </div>
              )
            })}
            <div style={{ display: 'flex', gap: 14, fontSize: 10.5, color: 'rgba(20,35,61,0.5)', marginTop: 2 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 10, height: 5, borderRadius: 99, background: '#C2933A' }} /> esta semana</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 10, height: 5, borderRadius: 99, background: 'rgba(20,35,61,0.3)' }} /> pasada</span>
            </div></>}
          </div>
        </div>

        {/* Tareas diarias (rutinas) de la semana */}
        {rut.length > 0 && (
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px', marginBottom: 20 }}>
            {secTitle('Tareas diarias', `${rutTotal} de ${rutMax} marcas`, { abierta: diariasOpen, alternar: () => alternarDiarias() })}
            {diariasOpen && <div style={{ overflowX: 'auto' }}>
              <div style={{ minWidth: 380 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(120px,1.4fr) repeat(7,1fr) 46px', gap: 4, alignItems: 'center', paddingBottom: 5 }}>
                  <span />
                  {days.map((d, k) => (
                    <div key={d} style={{ textAlign: 'center' }}>
                      <div style={{ font: '700 9px/1 var(--font-ui)', color: d === today ? '#A87A2C' : 'rgba(20,35,61,0.42)' }}>{DAYS[k]}</div>
                      <div className="serif" style={{ fontSize: 12, fontWeight: 600, color: d === today ? '#A87A2C' : '#10233F' }}>{dayNum(d)}</div>
                    </div>
                  ))}
                  <span />
                </div>
                {activeEpics.flatMap(e => (e.routines || []).map((r, ri) => ({ e, r, ri }))).map(({ e, r, ri }) => {
                  const wk = getRoutineWeek(r, mon); const n = wk.filter(Boolean).length
                  const nc = n >= 5 ? '#2E6E6E' : n >= 3 ? '#A87A2C' : 'rgba(20,35,61,0.42)'
                  return (
                    <div key={e.id + ':' + ri} style={{ display: 'grid', gridTemplateColumns: 'minmax(120px,1.4fr) repeat(7,1fr) 46px', gap: 4, alignItems: 'center', padding: '3px 0', borderTop: '1px solid rgba(15,35,64,0.05)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <span style={{ width: 8, height: 8, borderRadius: 99, background: e.color, flexShrink: 0 }} />
                        <span style={{ fontSize: 11.5, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.t}</span>
                      </span>
                      {days.map((d, di) => {
                        const on = wk[di]
                        return (
                          <button key={d} onClick={() => toggleRoutineWeekDay(e, ri, mon, di)} aria-pressed={!!on} aria-label={`${r.t} · ${DAYNAMES[di]} ${dayNum(d)}`} title={`${r.t} · ${DAYNAMES[di]} ${dayNum(d)}`} className="ep-tocar"
                            style={{ height: 22, borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', border: on ? 'none' : d === today ? '1.5px solid rgba(194,147,58,0.5)' : '1px solid rgba(15,35,64,0.12)', background: on ? e.color : '#fff', color: '#fff' }}>
                            {on && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}
                          </button>
                        )
                      })}
                      <span style={{ textAlign: 'right', font: '800 10px var(--font-ui)', color: nc }}>{n}/7</span>
                    </div>
                  )
                })}
              </div>
            </div>}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 14 }}>
          {/* Logros */}
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px' }}>
            {secTitle('Logros de la semana', completed.length ? 'lo más difícil primero' : undefined, { abierta: logrosOpen, alternar: () => alternarLogros() })}
            {logrosOpen && (() => {
              // Deduplica por tarea (una recurrente puede cerrar varios ciclos en la semana);
              // la fecha mostrada usa doneAt o el último ciclo cumplido en la semana.
              const logros = Array.from(new Map(completed.map(x => [planKey(x.e.id, x.t), x])).values())
              if (logros.length === 0) return <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)' }}>Aún no cierras nada esta semana.</div>
              return logros.sort((a, b) => taskWeight(b.t) - taskWeight(a.t)).slice(0, 8).map(x => {
                const doneD = x.t.doneAt || (x.t.repeatDone || []).filter(d => d >= mon && d <= sun).slice(-1)[0] || ''
                return (
                  <div key={planKey(x.e.id, x.t)} {...clickable(() => setTaskView({ eId: x.e.id, tid: x.t.id! }), `Ver ${x.t.t}`)}
                    style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 0', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
                    <span style={{ flexShrink: 0, height: 17, width: 17, borderRadius: 99, background: '#2E6E6E', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>
                    </span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.t.t}{x.t.repeat && <span title="Recurrente" style={{ marginLeft: 6, font: '700 9.5px var(--font-ui)', color: REPEAT_TONE.c }}>↻</span>}</span>
                    {x.t.difficulty && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, font: '700 9.5px var(--font-ui)', color: difStyle(x.t.difficulty).c }}><DifDots d={x.t.difficulty} size={9} />{difStyle(x.t.difficulty).label}</span>}
                    <span style={{ flexShrink: 0, fontSize: 10.5, color: 'rgba(20,35,61,0.45)' }}>{fmtDue(doneD)}</span>
                  </div>
                )
              })
            })()}
          </div>

          {/* En qué trabajaste */}
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px' }}>
            {secTitle('En qué trabajaste', worked.length ? `${worked.length} tareas con avance` : undefined, { abierta: trabajasteOpen, alternar: () => alternarTrabajaste() })}
            {!trabajasteOpen ? null : worked.length === 0
              ? <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)' }}>Sin avances registrados esta semana.</div>
              : [...worked].sort((a, b) => diasTrabajados(b.t) - diasTrabajados(a.t)).slice(0, 8).map(x => {
                const dw = (x.t.progressLog || []).filter(l => inWeek(l.d)).length
                return (
                  <div key={planKey(x.e.id, x.t)} {...clickable(() => setTaskView({ eId: x.e.id, tid: x.t.id! }), `Ver ${x.t.t}`)}
                    style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 0', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
                    <span style={{ width: 8, height: 8, borderRadius: 99, background: x.e.color, flexShrink: 0 }} />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 600, color: x.t.status === 'Terminada' ? 'rgba(20,35,61,0.5)' : '#16365F', textDecoration: x.t.status === 'Terminada' ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.t.t}</span>
                    {typeof x.t.progress === 'number' && <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{x.t.progress}%</span>}
                    <span title={`${dw} día(s) de trabajo esta semana`} style={{ flexShrink: 0, font: '700 9.5px var(--font-ui)', color: MULTIDIA_TONE.c, background: MULTIDIA_TONE.bg, border: `1px solid ${MULTIDIA_TONE.border}`, borderRadius: 99, padding: '1px 7px' }}>⧗ {dw}d</span>
                  </div>
                )
              })}
          </div>

          {/* Se están arrastrando */}
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px' }}>
            {secTitle('Se están arrastrando', arrastran.length ? 'sin terminar, de esta semana y anteriores' : undefined, { abierta: arrastrandoOpen, alternar: () => alternarArrastrando() })}
            {!arrastrandoOpen ? null : arrastran.length === 0
              ? <div style={{ fontSize: 12.5, color: '#2E6E6E', fontWeight: 600 }}>Nada se está atorando ✦</div>
              : [...arrastran].sort((a, b) => arrastraDias(b.t) - arrastraDias(a.t)).slice(0, 12).map(x => {
                const t = x.t
                const worked = new Set((t.progressLog || []).map(l => l.d)).size
                // Etiqueta: días trabajados, o "movida" (su plan cambió), o "atrasada" (ya venció)
                const tag = worked >= 2 ? { txt: `⧗ ${worked} días`, c: MULTIDIA_TONE.c }
                  : (t.planHist || []).length > 0 ? { txt: '↪ movida', c: '#A87A2C' }
                  : (t.plan && t.plan < today) ? { txt: '⏳ atrasada', c: '#B0522E' }
                  : { txt: `⧗ ${arrastraDias(t)} días`, c: MULTIDIA_TONE.c }
                return (
                  <div key={planKey(x.e.id, t)} {...clickable(() => setTaskView({ eId: x.e.id, tid: t.id! }), `Ver ${t.t}`)}
                    style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 0', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
                    <span style={{ width: 8, height: 8, borderRadius: 99, background: x.e.color, flexShrink: 0 }} />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</span>
                    <span style={{ flexShrink: 0, font: '700 9.5px var(--font-ui)', color: tag.c }}>{tag.txt}</span>
                  </div>
                )
              })}
          </div>

          {/* Por épica */}
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px' }}>
            {secTitle('Por épica', 'cerradas esta semana', { abierta: porEpicaOpen, alternar: () => alternarPorEpica() })}
            {porEpicaOpen && (() => {
              const byEpic = activeEpics.map(e => ({
                e,
                done: completed.filter(x => x.e.id === e.id).length,
                plan: committed.filter(x => x.e.id === e.id).length,
              })).filter(g => g.plan > 0 || g.done > 0).sort((a, b) => b.done - a.done)
              if (!byEpic.length) return <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)' }}>Sin actividad por épica esta semana.</div>
              const max = Math.max(...byEpic.map(g => Math.max(g.plan, g.done)), 1)
              return byEpic.map(g => (
                <div key={g.e.id} {...clickable(() => setEpicPeek(g.e.id), `Ver ${g.e.name}`)} className="ep-venc-row" style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 0', cursor: 'pointer' }}>
                  <span style={{ width: 8, height: 8, borderRadius: 99, background: g.e.color, flexShrink: 0 }} />
                  <span style={{ flex: '0 0 120px', fontSize: 12, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.e.name}</span>
                  <span style={{ flex: 1, height: 7, borderRadius: 99, background: 'rgba(15,35,64,0.07)', overflow: 'hidden', minWidth: 40 }}>
                    <span style={{ display: 'block', width: `${(g.done / max) * 100}%`, height: '100%', background: g.e.color }} />
                  </span>
                  <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.6)' }}>{g.done}/{g.plan}</span>
                </div>
              ))
            })()}
          </div>
        </div>
      </div>
    )
  }

  return {
    renderPlanResumen,
  }
}
