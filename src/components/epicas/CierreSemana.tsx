'use client'

import RevisionSemanal, { type RevIni, type RevFeature, type RevObjetivo, type RevTarea, type RevSinFeature, type RevSinPaso } from './RevisionSemanal'
import { UNIT_OPTS } from './estilos'
import { epicLastActivity, relocateDayPlan, applyPlanStatus, lastProgressDay } from './planDia'
import { todayISO, fmtDue, addDays, clone, ARCHIVED, prioFromDue, dateLabel, milestoneDone, pendCount, mondayISO, hexA, weekRangeLabel, PRIO_RANK, Prio, norm } from './core'
import { type Epica, type Iniciativa, type EpicaTask, type EpicaMilestone, type EpicaFeature } from '@/lib/supabase'
import { useMemo } from 'react'
import { SeccionPlegable } from './Popups'
import type { Dispatch, SetStateAction } from 'react'
import type { FaltaPaso, CuandoPaso } from '@/lib/siguientePaso'
import type { EpicasDatos } from './useEpicas'
import type { AccionesTarea } from './useAccionesTarea'
/* ─── Cierre de la semana: hoja de la Revisión semanal y sus acciones (paso 4.7 del plan) ───
   Salió de EpicasDashboard.tsx el 2026-12-03 tal cual (paso 4 de docs/plan-partir-epicas.md).
   Recibe datos, acciones y el estado de pantalla que lee o cambia (ui); el estado que sólo usa esta pieza vive aquí. */

export type UiCierreSemana = {
  activeEpics: Epica[]
  celebrateClose: () => void
  crearPrimerPaso: (fp: FaltaPaso, titulo: string, cuando: CuandoPaso) => boolean
  daysSinceISO: (d: string) => number | null
  faltaPasoMap: Map<string, FaltaPaso>
  patchFeature: (epicaId: string, featureId: string, patch: Partial<EpicaFeature>) => void
  patchIniciativa: (epicaId: string, featureId: string, iniciativaId: string, patch: Partial<Iniciativa>) => void
  revisiones: Record<string, string>
  setFeaturedId: Dispatch<SetStateAction<string | null>>
  setPlanMode: Dispatch<SetStateAction<"dia" | "semana" | "ajuste" | "2sem" | "3sem" | "mes" | "resumen" | "detalle">>
  setRevisiones: Dispatch<SetStateAction<Record<string, string>>>
  setTaskView: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  setViewDate: Dispatch<SetStateAction<string>>
  setVistaOpen: Dispatch<SetStateAction<boolean>>
  setWeekClosed: Dispatch<SetStateAction<Record<string, string>>>
  setWeekCloseOpen: Dispatch<SetStateAction<boolean>>
  setWeekNotes: Dispatch<SetStateAction<Record<string, string>>>
  setWeekScores: Dispatch<SetStateAction<Record<string, number>>>
  sinFechaTasks: { e: Epica; t: EpicaTask; i: number; }[]
  stuckReason: (t: EpicaTask) => string | null
  taskEdit: { epicId: string; tid: string | null; } | null
  taskView: { eId: string; tid: string; } | null
  today: string
  weekClosed: Record<string, string>
  weekCloseOpen: boolean
  weekEpica: string
  weekNotes: Record<string, string>
  weekScores: Record<string, number>
  weekSummary: { mon: string; sun: string; committed: { e: Epica; t: EpicaTask; i: number; }[]; closed: { e: Epica; t: EpicaTask; }[]; closedN: number; }
}

export function useCierreSemana(datos: EpicasDatos, acciones: AccionesTarea, ui: UiCierreSemana) {
  const { epicsRef, featuresReady, patchEpic, setToast, showToast, snapshot, toast, undoToast } = datos
  const { applyTaskStatus, maxPlanOrderFor, patchObjetivo, setTaskFeature } = acciones
  const { activeEpics, celebrateClose, crearPrimerPaso, daysSinceISO, faltaPasoMap, patchFeature, patchIniciativa, revisiones, setFeaturedId, setPlanMode, setRevisiones, setTaskView, setViewDate, setVistaOpen, setWeekCloseOpen, setWeekClosed, setWeekNotes, setWeekScores, sinFechaTasks, stuckReason, taskEdit, taskView, today, weekCloseOpen, weekClosed, weekEpica, weekNotes, weekScores, weekSummary } = ui
  const setWeekNote = (mon: string, text: string) => setWeekNotes(prev => {
    const next = { ...prev }; if (text.trim()) next[mon] = text; else delete next[mon]
    try { localStorage.setItem('epicas.weekNotes.v1', JSON.stringify(next)) } catch { /* noop */ }
    return next
  })
  const setWeekScore = (mon: string, score: number | null) => setWeekScores(prev => {
    const next = { ...prev }; if (score != null && score > 0) next[mon] = score; else delete next[mon]
    try { localStorage.setItem('epicas.weekScores.v1', JSON.stringify(next)) } catch { /* noop */ }
    return next
  })
  const markWeekClosed = (mon: string, closed: boolean) => setWeekClosed(prev => {
    const next = { ...prev }; if (closed) next[mon] = new Date().toISOString(); else delete next[mon]
    try { localStorage.setItem('epicas.weekClosed.v1', JSON.stringify(next)) } catch { /* noop */ }
    return next
  })
  const guardarRevision = (mon: string) => setRevisiones(prev => {
    const next: Record<string, string> = { ...prev, [mon]: todayISO() }
    Object.keys(next).sort().slice(0, -26).forEach(k => delete next[k])   // medio año basta para saber si la semana ya se revisó
    try { localStorage.setItem('epicas.revisionSemanal.v1', JSON.stringify(next)) } catch { /* noop */ }
    return next
  })
  // Recap de la semana en texto plano, para copiar y pegar donde quieras.
  const buildWeekRecap = (staleEps: Epica[]) => {
    const lines = [`📅 Semana del ${fmtDue(weekSummary.mon)} al ${fmtDue(weekSummary.sun)}`, '']
    lines.push(`✓ Cerradas (${weekSummary.closed.length})`)
    if (weekSummary.closed.length) weekSummary.closed.forEach(({ e, t }) => lines.push(`- ${t.t} · ${e.name}`))
    else lines.push('- (ninguna)')
    lines.push('', `↻ Comprometidas sin cerrar (${weekSummary.committed.length})`)
    if (weekSummary.committed.length) weekSummary.committed.forEach(({ e, t }) => lines.push(`- ${t.t} · ${e.name}`))
    else lines.push('- (ninguna)')
    if (staleEps.length) {
      lines.push('', '⚠ Frentes desatendidos')
      staleEps.forEach(e => { const d = daysSinceISO(epicLastActivity(e)); lines.push(`- ${e.name}${d == null ? '' : ` · ${d}d sin actividad`}`) })
    }
    return lines.join('\n')
  }
  const copyWeekRecap = (staleEps: Epica[]) => {
    navigator.clipboard?.writeText(buildWeekRecap(staleEps)).then(
      () => showToast('Recap copiado — pégalo donde quieras'),
      () => showToast('No se pudo copiar', true),
    )
  }
  // Revisión semanal (paso 2): mueve lo comprometido ATRASADO (plan < hoy; lo de hoy en adelante aún
  // tiene su día) al lunes siguiente, un patch por épica y por id, con Deshacer.
  const moveWeekPendingToNext = () => {
    const next = addDays(weekSummary.mon, 7)
    const byE = new Map<string, string[]>()
    weekSummary.committed.forEach(x => { if (!x.t.id || !x.t.plan || x.t.plan >= today) return; const a = byE.get(x.e.id) || []; a.push(x.t.id); byE.set(x.e.id, a) })
    const snaps = snapshot([...byE.keys()])
    let n = 0, base = maxPlanOrderFor(next)
    byE.forEach((tids, eId) => {
      const fresh = epicsRef.current.find(x => x.id === eId); if (!fresh) return
      const tasks = clone(fresh.tasks)
      tids.forEach(tid => {
        const t = tasks.find(x => x.id === tid); if (!t || t.status === 'Terminada' || t.status === ARCHIVED) return
        const prev = t.plan || ''
        t.plan = next; if (!t.priority) t.priority = prioFromDue(t.due); base += 1000; t.planOrder = base
        // El lunes el destino es hoy: pasarlas "a esta semana" no las vuelve todas "En curso" (se reparten en el Ajuste).
        relocateDayPlan(t, prev, next); if (next !== todayISO()) applyPlanStatus(t, next); n++
      })
      patchEpic(eId, { tasks })
    })
    if (n) undoToast(`Moví ${n} ${n === 1 ? 'tarea' : 'tareas'} a ${next > today ? 'la próxima semana' : 'esta semana'}`, snaps)
  }
  const tareaFresca = (eId: string, tid: string) => {
    const e = epicsRef.current.find(x => x.id === eId); if (!e) return null
    const i = (e.tasks || []).findIndex(t => t.id === tid)
    return i < 0 ? null : { e, i }
  }
  /** Planea la tarea a `dia` (mismas reglas que planTaskToDay) o, con '', la deja sin día. */
  /* ─── Revisión semanal: arreglos de un toque ─────────────────
     Resuelven la tarea por id contra lo más fresco (epicsRef) y siempre ofrecen Deshacer. */
  const revPlanear = (eId: string, tid: string, dia: string) => {
    const f = tareaFresca(eId, tid); if (!f) return
    const snaps = snapshot([eId])
    const order = dia ? maxPlanOrderFor(dia) + 1000 : 0
    const tasks = clone(f.e.tasks)
    const t = tasks[f.i], prev = t.plan || ''
    if (dia) {
      t.plan = dia
      if (!t.priority) t.priority = prioFromDue(t.due)
      if (prev !== dia || t.planOrder == null) t.planOrder = order
      relocateDayPlan(t, prev, dia)
    } else { delete t.plan; delete t.planOrder }
    applyPlanStatus(t, dia)
    patchEpic(eId, { tasks })
    undoToast(!dia ? 'Quedó sin fecha' : dia === today ? 'Planeada para hoy' : `Movida al ${dateLabel(dia).toLowerCase()}`, snaps)
  }
  const revArchivar = (eId: string, tid: string) => {
    const f = tareaFresca(eId, tid); if (!f) return
    const snaps = snapshot([eId])
    const tasks = clone(f.e.tasks)
    applyTaskStatus(tasks[f.i], ARCHIVED)
    patchEpic(eId, { tasks })
    undoToast('Archivada', snaps)
  }
  const revAsignarFeature = (eId: string, tid: string, fId: string) => {
    const f = tareaFresca(eId, tid); if (!f) return
    const snaps = snapshot([eId])
    setTaskFeature(f.e, f.i, fId)
    if (featuresReady.current) undoToast(`Asignada a «${(f.e.features || []).find(x => x.id === fId)?.t || 'feature'}»`, snaps)
  }
  const revIniEstado = (x: RevIni, estado: Iniciativa['estado']) => {
    const prev = x.ini.estado
    patchIniciativa(x.eId, x.fId, x.ini.id, { estado })
    showToast(estado === 'cerrada' ? `Iniciativa cerrada: ${x.ini.nombre}` : `«${x.ini.nombre}» en curso`, false,
      { label: 'Deshacer', fn: () => patchIniciativa(x.eId, x.fId, x.ini.id, { estado: prev }) })
  }
  const revCerrarFeature = (x: RevFeature) => {
    const prev = x.f.estado
    patchFeature(x.eId, x.f.id, { estado: 'cerrado' })
    showToast(`Feature cerrado: ${x.f.t}`, false, { label: 'Deshacer', fn: () => patchFeature(x.eId, x.f.id, { estado: prev }) })
  }
  const revMeta = (x: RevObjetivo, meta: number) => {
    const { target, done, doneAt } = x.k
    const ep = epicsRef.current.find(e => e.id === x.eId)
    // Si la meta ya se cumple, el sello va en este patch: si no, el efecto de "cumplidos" pisa este toast y su Deshacer.
    const cumple = !!ep && milestoneDone({ ...x.k, target: meta }, ep)
    patchObjetivo(x.eId, x.k.id, cumple ? { target: meta, done: true, doneAt: todayISO() } : { target: meta })
    showToast(`Meta de «${x.k.t}»: ${meta}${x.unidad ? ' ' + x.unidad : ''}${cumple ? ' · ya cumplida ✦' : ''}`, false,
      { label: 'Deshacer', fn: () => patchObjetivo(x.eId, x.k.id, cumple ? { target, done, doneAt } : { target }) })
  }
  /** Fin de la revisión (también al saltar al Ajuste): la registra y da la semana por cerrada. */
  const terminarRevision = (mon: string) => {
    guardarRevision(mon)
    markWeekClosed(mon, true)
    celebrateClose()
    setWeekCloseOpen(false)
  }
  // Listas vivas de la Revisión semanal; memo (tras UNIT_OPTS) porque con foco activo se re-renderiza cada segundo.
  const revListas = useMemo(() => {
    if (!weekCloseOpen) return null
    const fila = (e: Epica, t: EpicaTask): RevTarea => ({ eId: e.id, eName: e.name, color: e.color, t })
    const prioN = (t: EpicaTask) => PRIO_RANK[(t.priority || 'media') as Prio] ?? 1
    const arrastre = weekSummary.committed.filter(x => x.t.id).map(x => fila(x.e, x.t))
    const estancadas = activeEpics
      .flatMap(e => (e.tasks || []).flatMap(t => { const m = t.id ? stuckReason(t) : null; return m ? [{ ...fila(e, t), motivo: m }] : [] }))
      .sort((a, b) => prioN(a.t) - prioN(b.t) || (lastProgressDay(a.t) || a.t.createdAt || '').localeCompare(lastProgressDay(b.t) || b.t.createdAt || ''))
    const sinFecha = sinFechaTasks.filter(x => x.t.id).map(x => fila(x.e, x.t))
      .sort((a, b) => prioN(a.t) - prioN(b.t) || (a.t.createdAt || '9999').localeCompare(b.t.createdAt || '9999'))
    const unidadDe = (k: EpicaMilestone) => k.unit === 'otro' ? (k.unitLabel || '') : (UNIT_OPTS.find(([u]) => u === k.unit)?.[1] || '')
    // Métrica sin meta: sin target (o 0), sin cumplir y sin "con tareas" (ésa saca la meta del conteo de tareas).
    const sinMeta = (k: EpicaMilestone) => (k.tipo || 'metrica') === 'metrica' && !k.done && k.auto !== 'tareas' && !k.target
    const enTitulo = (titulo: string, nombre: string) => {
      const n = norm(nombre).trim()
      const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return n.length >= 2 && new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`).test(norm(titulo))
    }
    const inisEnCurso: RevIni[] = [], inisCerrar: RevIni[] = [], objsSinMeta: RevObjetivo[] = [], sinFeature: RevSinFeature[] = []
    let featsVacios: RevFeature[] = []
    for (const e of activeEpics) {
      const vivas = (e.tasks || []).filter(t => t.status !== ARCHIVED)
      const feats = (e.features || []).filter(f => f.estado !== 'cerrado')
      for (const k of e.kpis || []) if (sinMeta(k)) objsSinMeta.push({ eId: e.id, eName: e.name, k, unidad: unidadDe(k) })
      for (const f of feats) {
        for (const k of f.kpis || []) if (sinMeta(k)) objsSinMeta.push({ eId: e.id, eName: e.name, fName: f.t, k, unidad: unidadDe(k) })
        if (!(f.iniciativas || []).length && !vivas.some(t => t.featureId === f.id)) featsVacios.push({ eId: e.id, eName: e.name, f, objetivos: (f.kpis || []).length })
        for (const ini of f.iniciativas || []) {
          if (ini.estado === 'cerrada' || ini.estado === 'cancelada') continue
          const ts = vivas.filter(t => t.iniciativaId === ini.id)
          const x: RevIni = { eId: e.id, eName: e.name, fId: f.id, fName: f.t, ini, total: ts.length, hechas: ts.filter(t => t.status === 'Terminada').length, enCurso: ts.filter(t => t.status === 'En curso').length }
          if (x.total && x.hechas === x.total) inisCerrar.push(x)
          else if (ini.estado === 'pendiente' && (x.enCurso || x.hechas)) inisEnCurso.push(x)
        }
      }
      if (!feats.length) continue
      const opts = feats.map(f => ({ id: f.id, t: f.t }))
      const porLargo = [...feats].sort((a, b) => b.t.length - a.t.length)   // "Ingreso pasivo" gana a "Ingreso"
      for (const t of vivas) {
        if (!t.id || t.featureId || t.status === 'Terminada') continue
        sinFeature.push({ ...fila(e, t), features: opts, sugerido: porLargo.find(f => enTitulo(t.t, f.t))?.id || '' })
      }
    }
    // Un feature que el título de una tarea suelta sugiere no está vacío: lo que toca es asignarle la tarea.
    const sugeridos = new Set(sinFeature.map(x => x.sugerido).filter(Boolean))
    featsVacios = featsVacios.filter(x => !sugeridos.has(x.f.id))
    // Una iniciativa con todo terminado se ofrece cerrar, no darle otro paso.
    const porCerrar = new Set(inisCerrar.map(x => x.ini.id))
    const inisSinPaso: RevSinPaso[] = [...faltaPasoMap.values()].filter(x => !x.bloqueadaPor && !porCerrar.has(x.ini.id)).map(x => {
      const e = activeEpics.find(ep => ep.id === x.epicaId)
      return { ...x, eName: e?.name || '', fName: (e?.features || []).find(f => f.id === x.featureId)?.t || '' }
    })
    const proxLunes = addDays(weekSummary.mon, 7), proxDomingo = addDays(proxLunes, 6)
    const proxPlaneadas = activeEpics.reduce((n, e) => n + (e.tasks || []).filter(t => t.status !== ARCHIVED && t.status !== 'Terminada' && !!t.plan && t.plan >= proxLunes && t.plan <= proxDomingo).length, 0)
    return { arrastre, estancadas, sinFecha, inisEnCurso, inisCerrar, inisSinPaso, featsVacios, objsSinMeta, sinFeature, proxLunes, proxPlaneadas }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stuckReason/lastProgressDay sólo leen `today` y la tarea
  }, [weekCloseOpen, activeEpics, faltaPasoMap, weekSummary, sinFechaTasks, today])
  const renderRevisionSemanal = () => (<>
      {weekCloseOpen && (() => {
        const mon = weekSummary.mon, sun = weekSummary.sun
        const pend = weekSummary.committed.length
        const staleEps = activeEpics.filter(e => pendCount(e) > 0 && e.status !== 'En pausa' && (() => { const d = daysSinceISO(epicLastActivity(e)); return d == null || d >= 10 })())
        // Respeta el mismo filtro de épica (chip) que ya usa renderPlanResumen (weekEpica) — sin
        // esto, cambiar el filtro ahí y luego abrir este modal mostraba un % y unos minutos
        // calculados sobre TODAS las épicas, distintos a lo que la pantalla de atrás ya mostraba.
        const weekScopedEpics = weekEpica !== 'todas' ? activeEpics.filter(e => e.id === weekEpica) : activeEpics
        // Cumplimiento: de lo que planeaste ESTA semana (plan cae en el rango), cuánto cerraste —
        // mismo criterio que usa renderPlanResumen, para que el % no "no cuadre" entre las dos vistas.
        const plannedThisWeek = weekScopedEpics.flatMap(e => (e.tasks || []).filter(t => t.status !== ARCHIVED && !!t.plan && t.plan >= mon && t.plan <= sun))
        const cumplimiento = plannedThisWeek.length ? Math.round(plannedThisWeek.filter(t => t.status === 'Terminada').length / plannedThisWeek.length * 100) : null
        // Minutos trabajados esta semana por épica — misma fuente (progressLog) que renderPlanResumen.
        const minPerEpica = weekScopedEpics
          .map(e => ({ e, min: (e.tasks || []).reduce((n, t) => n + (t.progressLog || []).reduce((s, l) => s + (l.d >= mon && l.d <= sun && typeof l.min === 'number' ? l.min : 0), 0), 0) }))
          .filter(x => x.min > 0).sort((a, b) => b.min - a.min)
        const weekMin = minPerEpica.reduce((s, x) => s + x.min, 0)
        const hmw = (m: number) => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m` }
        const sc = weekScores[mon] ?? null
        const scColor = sc == null ? '#94A3B8' : sc < 4 ? '#B0522E' : sc < 7 ? '#C2933A' : '#2E6E6E'
        const enSem = mon === mondayISO(today) ? 'esta semana' : 'esa semana'
        // Paso 1 de la revisión: el resumen que antes era el modal "Cerrar la semana" (mover el
        // arrastre vive ahora en el paso 2; cerrar la semana, en "Terminar revisión").
        const resumen = (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 10, marginTop: 6 }}>
              <div className="glass" style={{ borderRadius: 13, padding: '12px 13px' }}><span className="serif" style={{ fontSize: 26, color: '#2E6E6E' }}>✓ {weekSummary.closedN}</span><div style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.55)' }}>cerradas {enSem}</div></div>
              <div className="glass" style={{ borderRadius: 13, padding: '12px 13px' }}><span className="serif" style={{ fontSize: 26, color: pend ? '#A87A2C' : '#2E6E6E' }}>↻ {pend}</span><div style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.55)' }}>comprometidas sin cerrar</div></div>
            </div>
            {(cumplimiento != null || weekMin > 0) && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 10, marginTop: 10 }}>
                {cumplimiento != null && <div className="glass" style={{ borderRadius: 13, padding: '12px 13px' }}><span className="serif" style={{ fontSize: 26, color: cumplimiento >= 70 ? '#2E6E6E' : cumplimiento >= 40 ? '#C2933A' : '#B0522E' }}>{cumplimiento}%</span><div style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.55)' }}>cumplimiento de lo planeado</div></div>}
                {weekMin > 0 && <div className="glass" style={{ borderRadius: 13, padding: '12px 13px' }}><span className="serif" style={{ fontSize: 26, color: '#2E5A9E' }}>⏱ {hmw(weekMin)}</span><div style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.55)' }}>trabajadas {enSem}</div></div>}
              </div>
            )}
            {minPerEpica.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <SeccionPlegable id="semana.minutos" nombre="Minutos por épica" titulo="⏱ Minutos por épica" extra={<span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{hmw(weekMin)}</span>}>
                <div style={{ borderRadius: 12, border: '1px solid rgba(15,35,64,0.09)', padding: '12px 13px', background: '#FBFAF6' }}>
                  {minPerEpica.map((x, k) => { const pct = weekMin > 0 ? Math.round(x.min / weekMin * 100) : 0; return (
                    <div key={x.e.id} style={{ marginBottom: k < minPerEpica.length - 1 ? 9 : 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11.5, marginBottom: 3 }}>
                        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#16365F' }}>{x.e.name}</span>
                        <span style={{ flexShrink: 0, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{pct}% · {hmw(x.min)}</span>
                      </div>
                      <div style={{ height: 7, borderRadius: 99, background: 'rgba(15,35,64,0.07)', overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: x.e.color }} /></div>
                    </div>
                  ) })}
                </div>
                </SeccionPlegable>
              </div>
            )}
            {staleEps.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <SeccionPlegable id="semana.desatendidos" nombre="Frentes desatendidos" titulo="Frentes desatendidos" estiloTitulo={{ color: '#B0522E' }} extra={<span style={{ fontSize: 10.5, fontWeight: 700, color: '#B0522E' }}>{staleEps.length}</span>}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {staleEps.map(e => { const d = daysSinceISO(epicLastActivity(e)); return <button key={e.id} className="rv-chip" onClick={() => { setWeekCloseOpen(false); setFeaturedId(e.id) }} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', borderRadius: 99, padding: '4px 10px', minHeight: 30, fontSize: 11, fontWeight: 700, border: `1px solid ${hexA(e.color, 0.4)}`, background: hexA(e.color, 0.08), color: '#16365F' }}><span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} />{e.name}<span style={{ color: '#B0522E' }}>{d == null ? '·—' : `·${d}d`}</span></button> })}
                </div>
                </SeccionPlegable>
              </div>
            )}
            {pend === 0 && <div style={{ marginTop: 16, textAlign: 'center', fontSize: 13.5, color: '#2E6E6E', fontWeight: 600 }}>Cerraste todo lo comprometido ✦</div>}
            <button onClick={() => copyWeekRecap(staleEps)} style={{ cursor: 'pointer', width: '100%', marginTop: pend ? 16 : 8, padding: '10px', minHeight: 40, borderRadius: 11, border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: 'rgba(20,35,61,0.65)', fontSize: 12.5, fontWeight: 700 }}>📋 Copiar recap de la semana</button>
            <div style={{ marginTop: 16 }}>
              <SeccionPlegable id="semana.calificacion" nombre="Qué tan buena fue la semana" titulo="⭐ Qué tan buena fue" extra={sc != null ? <span style={{ fontSize: 10.5, fontWeight: 700, color: scColor }}>{sc.toFixed(1)}/10</span> : undefined} extraAbierta={sc != null ? <button type="button" className="rv-chip" onClick={() => setWeekScore(mon, null)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', minHeight: 30, font: '700 11px var(--font-ui)', color: 'rgba(20,35,61,0.45)' }}>quitar</button> : undefined}>
              <div style={{ borderRadius: 12, border: '1px solid rgba(15,35,64,0.09)', padding: '12px 14px', background: '#FBFAF6' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
                  <span className="serif" style={{ fontSize: 30, lineHeight: .9, fontWeight: 600, color: scColor }}>{sc == null ? '—' : sc.toFixed(1)}</span>
                  <span style={{ fontSize: 13, color: 'rgba(20,35,61,0.5)', fontWeight: 600 }}>/ 10</span>
                </div>
                <input type="range" className="cd-rango" aria-label="Qué tan buena fue la semana, de 1 a 10" aria-valuetext={sc == null ? 'sin calificar' : `${sc.toFixed(1)} de 10`} min={1} max={10} step={0.1} value={sc ?? 5} onChange={e => setWeekScore(mon, Number(e.target.value))} style={{ width: '100%', accentColor: scColor, cursor: 'pointer' }} />
              </div>
              </SeccionPlegable>
            </div>
            <div style={{ marginTop: 16 }}>
              <SeccionPlegable id="semana.comentario" nombre="Comentario de la semana" titulo="✍️ Comentario de la semana" extra={weekNotes[mon] ? <span aria-hidden="true" style={{ fontSize: 10.5, fontWeight: 700, color: '#2E6E6E' }}>escrito</span> : undefined}>
              <textarea className="rv-input" aria-label="Comentario de la semana" value={weekNotes[mon] || ''} onChange={e => setWeekNote(mon, e.target.value)} placeholder="¿Cómo fue la semana? Lo importante, qué quedó pendiente, qué cambiar la próxima…"
                style={{ width: '100%', minHeight: 90, resize: 'vertical', boxSizing: 'border-box', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 12, padding: '10px 12px', font: '400 13px/1.5 var(--font-ui)', color: '#16365F', background: '#FBFAF6', outline: 'none' }} />
              </SeccionPlegable>
            </div>
          </>
        )
        // Pasos 2–6: listas armadas en revListas (memo).
        if (!revListas) return null
        const { arrastre, estancadas, sinFecha, inisEnCurso, inisCerrar, inisSinPaso, featsVacios, objsSinMeta, sinFeature, proxLunes, proxPlaneadas } = revListas
        const cerradaLabel = weekClosed[mon]
          ? (() => { const dt = new Date(weekClosed[mon]); return `Semana cerrada${isNaN(dt.getTime()) ? '' : ` · ${dt.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}`}` })()
          : revisiones[mon] ? `Revisada · ${fmtDue(revisiones[mon])}` : undefined
        return (
          <RevisionSemanal
            semanaLabel={weekRangeLabel(mon)} cerradaLabel={cerradaLabel}
            hoy={today} proxLunes={proxLunes} lunesSiguiente={addDays(mondayISO(today), 7)}
            resumen={resumen}
            arrastre={arrastre} estancadas={estancadas} sinFecha={sinFecha}
            inisEnCurso={inisEnCurso} inisCerrar={inisCerrar} inisSinPaso={inisSinPaso}
            featsVacios={featsVacios} objsSinMeta={objsSinMeta} sinFeature={sinFeature}
            proxPlaneadas={proxPlaneadas}
            capaEncima={!!(taskView || taskEdit)}
            aviso={taskView || taskEdit ? null : toast}
            onAvisoAccion={() => { const fn = toast?.action?.fn; setToast(null); fn?.() }}
            onPlanear={revPlanear} onPasarTodas={moveWeekPendingToNext} onArchivar={revArchivar}
            onAbrir={(eId, tid) => setTaskView({ eId, tid })}
            onIniEstado={revIniEstado} onCrearPaso={crearPrimerPaso}
            onCerrarFeature={revCerrarFeature} onMeta={revMeta} onAsignarFeature={revAsignarFeature}
            onAjuste={() => { terminarRevision(mon); setPlanMode('ajuste'); setViewDate(proxLunes); setVistaOpen(true) }}
            onTerminar={() => terminarRevision(mon)}
            onClose={() => setWeekCloseOpen(false)}
          />
        )
      })()}
  </>)

  return {
    setWeekNote,
    setWeekScore,
    markWeekClosed,
    guardarRevision,
    buildWeekRecap,
    copyWeekRecap,
    moveWeekPendingToNext,
    tareaFresca,
    revPlanear,
    revArchivar,
    revAsignarFeature,
    revIniEstado,
    revCerrarFeature,
    revMeta,
    terminarRevision,
    renderRevisionSemanal,
  }
}
