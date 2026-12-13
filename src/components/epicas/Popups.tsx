'use client'

import { fmtEst } from './orden'
import { goldBtn } from './ui'
import { norm, daysUntil, dueTone, fmtDue, dateLabel, relShort, ARCHIVED, taskStyle, getRoutineWeek, mondayISO, clickable, relLong, pctOf, pendCount, statusStyle, doneCount, taskCount, milestoneProgress, milestoneDone, prioStyle, addDays, cap, hexA, routineStats, weekRangeLabel, dayNum } from './core'
import { planKey } from './planDia'
import { sanitizeHtml } from '@/lib/sanitize'
import { type Epica, type EpicaTask, type EpicaMilestone, type EpicaFeature } from '@/lib/supabase'
import { useState, useMemo, useEffect, useId, type ReactNode, type MouseEvent as ReactMouseEvent } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { useAbierta, BotonPlegar } from './plegar'
import type { EpicasDatos } from './useEpicas'
import type { AccionesTarea } from './useAccionesTarea'
import type { useFilasTarea } from './FilasTarea'
import type { useFocoEpicas } from './useFocoEpicas'
/* ─── Popups de Épicas: elegir épica, mover tareas, objetivo, día del burndown, vistazo, triage, objetivos, diario y rutina (paso 4.8 del plan) ───
   Salió de EpicasDashboard.tsx el 2026-12-03 tal cual (paso 4 de docs/plan-partir-epicas.md).
   Recibe datos, acciones, filasTarea y el estado de pantalla que lee o cambia (ui); el estado que sólo usa esta pieza vive aquí. */

/* ─── Piezas comunes de las hojas y popups (Cierre del día, Revisión semanal y los de aquí) ─── */

let bajoEnFondo = false
/** Props del fondo oscuro de un popup. Cierra sólo si el clic EMPEZÓ y TERMINÓ en el fondo: antes, seleccionar texto
 *  en un campo y soltar el ratón fuera de la hoja la cerraba. */
export const fondo = (cerrar: () => void) => ({
  onMouseDown: (e: ReactMouseEvent) => { bajoEnFondo = e.target === e.currentTarget },
  onClick: (e: ReactMouseEvent) => { const ok = bajoEnFondo && e.target === e.currentTarget; bajoEnFondo = false; if (ok) cerrar() },
})

const FOCALES = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
/** Una capa que se abre ENCIMA de otra hoja (vistazo de tarea, detalle): el foco entra al abrir, Tab no se sale de ella
 *  y, al cerrar, el foco regresa a donde estaba. `clave` = valor de su `data-capa`; null = cerrada. */
export function useFocoCapa(clave: string | null) {
  useEffect(() => {
    if (!clave) return
    const panel = document.querySelector<HTMLElement>(`[data-capa="${clave}"]`)
    if (!panel) return
    const previo = document.activeElement as HTMLElement | null
    const focales = () => Array.from(panel.querySelectorAll<HTMLElement>(FOCALES)).filter(el => el.offsetParent !== null)
    focales()[0]?.focus({ preventScroll: true })
    const onTab = (ev: KeyboardEvent) => {
      if (ev.key !== 'Tab') return
      const f = focales(); if (!f.length) return
      const a = f[0], z = f[f.length - 1]
      if (ev.shiftKey && document.activeElement === a) { ev.preventDefault(); z.focus({ preventScroll: true }) }
      else if (!ev.shiftKey && document.activeElement === z) { ev.preventDefault(); a.focus({ preventScroll: true }) }
    }
    panel.addEventListener('keydown', onTab)
    return () => {
      panel.removeEventListener('keydown', onTab)
      if (previo && previo !== document.body && document.contains(previo)) previo.focus({ preventScroll: true })
    }
  }, [clave])
}

/** Sección con título de una hoja: lleva arriba a la derecha el botón de plegar (igual que las de la página) y el navegador
 *  recuerda cómo quedó (`epicas.<id>.abierta.v1`). `extra` se ve siempre (conteos); `extraAbierta` sólo con la sección abierta (acciones). */
export function SeccionPlegable({ id, nombre, titulo, extra, extraAbierta, children, estiloTitulo, margen = 6 }: {
  id: string; nombre: string; titulo: ReactNode; extra?: ReactNode; extraAbierta?: ReactNode; children: ReactNode
  estiloTitulo?: React.CSSProperties; margen?: number
}) {
  const [abierta, alternar] = useAbierta(`epicas.${id}.abierta.v1`)
  const cuerpo = useId()
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: abierta ? margen : 0 }}>
        <span style={{ font: '700 10px/1.2 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)', minWidth: 0, ...estiloTitulo }}>{titulo}</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {extra}{abierta && extraAbierta}
          <BotonPlegar abierta={abierta} onClick={() => alternar()} nombre={nombre} controla={cuerpo} />
        </span>
      </div>
      {abierta && <div id={cuerpo}>{children}</div>}
    </div>
  )
}

export type UiPopups = {
  activeEpics: Epica[]
  daysSinceISO: (d: string) => number | null
  diaryOpen: boolean
  epicPeek: string | null
  focus: ReturnType<typeof useFocoEpicas>
  isToday: boolean
  milestonePick: { eId: string; mId: string; } | null
  movePick: { eId: string; tid: string; } | null
  objetivosAll: { e: Epica; k: EpicaMilestone; f?: EpicaFeature | undefined; pct: number; cur: number; target: number; hasMeta: boolean; days: number | null; risk: number; }[]
  objsOpen: boolean
  planTotal: number
  resumenDay: string | null
  routineStat: { eId: string; ri: number; } | null
  setDiaryOpen: Dispatch<SetStateAction<boolean>>
  setEpicPeek: Dispatch<SetStateAction<string | null>>
  setFeaturedId: Dispatch<SetStateAction<string | null>>
  setMilestonePick: Dispatch<SetStateAction<{ eId: string; mId: string; } | null>>
  setMovePick: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  setObjsOpen: Dispatch<SetStateAction<boolean>>
  setPickerOpen: Dispatch<SetStateAction<boolean>>
  setPlanMode: Dispatch<SetStateAction<"dia" | "semana" | "ajuste" | "2sem" | "3sem" | "mes" | "resumen" | "detalle">>
  setResumenDay: Dispatch<SetStateAction<string | null>>
  setRoutineStat: Dispatch<SetStateAction<{ eId: string; ri: number; } | null>>
  setTaskView: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  setTriageOpen: Dispatch<SetStateAction<boolean>>
  sinFechaTasks: { e: Epica; t: EpicaTask; i: number; }[]
  today: string
  triageOpen: boolean
  viewDate: string
}

export function usePopups(datos: EpicasDatos, acciones: AccionesTarea, filasTarea: ReturnType<typeof useFilasTarea>, ui: UiPopups) {
  const { epics, epicsRef } = datos
  const { diasCon, findTask, planTaskToDay, renderEstControl, setTaskMilestone } = acciones
  const { openEdit, removeFromPlan, renderMonthPopover, setRoutineEstMin } = filasTarea
  const { activeEpics, daysSinceISO, diaryOpen, epicPeek, focus, isToday, milestonePick, movePick, objetivosAll, objsOpen, planTotal, resumenDay, routineStat, setDiaryOpen, setEpicPeek, setFeaturedId, setMilestonePick, setMovePick, setObjsOpen, setPickerOpen, setPlanMode, setResumenDay, setRoutineStat, setTaskView, setTriageOpen, sinFechaTasks, today, triageOpen, viewDate } = ui
  const [pickerQ, setPickerQ] = useState('')
  const [pickerEpica, setPickerEpica] = useState<string>('todas')
  const [diaryEpica, setDiaryEpica] = useState<string>('todas')    // filtro de épica del diario
  // Entradas del DIARIO: todas las notas de avance + comentarios de todas las tareas, cronológico.
  const diaryEntries = useMemo(() => {
    type D = { at: string; day: string; kind: 'nota' | 'comentario'; text: string; eId: string; eName: string; color: string; tid: string; tName: string }
    const out: D[] = []
    for (const e of activeEpics) for (const t of e.tasks || []) {
      if (!t.id) continue
      for (const l of t.progressLog || []) if (l.note && l.note.trim() && !l.note.startsWith('⏱')) out.push({ at: l.d + 'T12:00', day: l.d, kind: 'nota', text: l.note, eId: e.id, eName: e.name, color: e.color, tid: t.id, tName: t.t })
      for (const c of t.comentarios || []) { const cd = new Date(c.at); const day = isNaN(cd.getTime()) ? (c.at || '').slice(0, 10) : `${cd.getFullYear()}-${String(cd.getMonth() + 1).padStart(2, '0')}-${String(cd.getDate()).padStart(2, '0')}`; out.push({ at: c.at, day, kind: 'comentario', text: c.text, eId: e.id, eName: e.name, color: e.color, tid: t.id, tName: t.t }) }
    }
    return out.sort((a, b) => b.at.localeCompare(a.at))
  }, [activeEpics])
  const renderPicker = () => {
    const q = norm(pickerQ)
    const pool: { e: Epica; t: EpicaTask; i: number }[] = []
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => { if (t.status !== 'Terminada') pool.push({ e, t, i }) }))
    const match = (x: { e: Epica; t: EpicaTask }) => {
      if (pickerEpica !== 'todas' && x.e.id !== pickerEpica) return false
      if (!q) return true
      return norm(x.t.t).includes(q) || norm(x.e.name).includes(q)
    }
    const filtered = pool.filter(match)
    const inPlan = (x: { t: EpicaTask }) => x.t.plan === viewDate
    const parV = filtered.filter(x => !inPlan(x)).filter(x => x.t.due && (isToday ? (daysUntil(x.t.due) ?? 1e9) <= 7 : x.t.due <= viewDate)).sort((a, b) => (a.t.due || '').localeCompare(b.t.due || ''))
    const groups = new Map<string, { e: Epica; items: typeof pool }>()
    filtered.forEach(x => { if (!groups.has(x.e.id)) groups.set(x.e.id, { e: x.e, items: [] }); groups.get(x.e.id)!.items.push(x) })
    const row = (x: { e: Epica; t: EpicaTask; i: number }) => {
      const on = inPlan(x); const dt = dueTone(x.t.due, false)
      const otherDay = !!x.t.plan && x.t.plan !== viewDate
      return (
        <button type="button" className="cd-fila" aria-pressed={on} key={planKey(x.e.id, x.t)} onClick={ev => { if (ev.detail > 1) return; on ? removeFromPlan(x.e, x.i, false) : planTaskToDay(x.e, x.i, viewDate) }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left', padding: '10px 11px', borderRadius: 10, cursor: 'pointer', border: on ? '1px solid rgba(194,147,58,0.35)' : '1px solid transparent', background: on ? 'rgba(194,147,58,0.08)' : 'transparent', borderLeft: on ? '2px solid #C2933A' : '2px solid transparent' }}>
          <span style={{ flexShrink: 0, height: 20, width: 20, borderRadius: 99, border: on ? 'none' : '1.5px solid rgba(15,35,64,0.25)', background: on ? '#C2933A' : '#fff', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{on && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.t.t}</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 2 }}>
              <span style={{ width: 7, height: 7, borderRadius: 99, background: x.e.color }} />
              <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>{x.e.name}</span>
              {x.t.due && <span style={{ padding: '1px 6px', borderRadius: 99, font: '700 9.5px var(--font-ui)', color: dt.c, background: dt.bg, border: `1px solid ${dt.border}` }}>{fmtDue(x.t.due)}</span>}
              {otherDay && <span title={`Planeada para ${dateLabel(x.t.plan!)}`} style={{ padding: '1px 7px', borderRadius: 99, font: '700 10px var(--font-ui)', color: '#5A6B82', background: 'rgba(90,107,130,0.10)', border: '1px solid rgba(90,107,130,0.22)' }}>{relShort(x.t.plan!)}</span>}
            </span>
          </span>
        </button>
      )
    }
    return (
      <div {...fondo(() => setPickerOpen(false))} style={{ position: 'fixed', inset: 0, zIndex: 75, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
        <div role="dialog" aria-modal="true" aria-label="Buscar tarea" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 520, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
          <div style={{ height: 4, background: 'linear-gradient(90deg,#E7C56B,#C2933A)' }} />
          <div style={{ padding: '18px 22px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 5 }}>Agregar al plan</div>
                <div className="serif" style={{ fontWeight: 600, fontSize: 22, lineHeight: 1, color: '#10233F' }}>{isToday ? `Hoy · ${fmtDue(today)}` : dateLabel(viewDate)}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#A87A2C', whiteSpace: 'nowrap' }}>{planTotal} en el plan</span>
                <button type="button" className="cd-x" aria-label="Cerrar buscador" onClick={() => setPickerOpen(false)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
              </div>
            </div>
            <input autoFocus aria-label="Buscar tarea o épica" value={pickerQ} onChange={e => setPickerQ(e.target.value)} placeholder="Buscar tarea o épica…" style={{ width: '100%', boxSizing: 'border-box', marginTop: 12, border: '1px solid rgba(15,35,64,0.15)', borderRadius: 10, padding: '10px 12px', fontSize: 16, color: '#14233D', background: '#fff', outline: 'none' }} />
            <div style={{ display: 'flex', gap: 7, overflowX: 'auto', paddingBottom: 2, marginTop: 10 }}>
              <button type="button" className="cd-btn" aria-pressed={pickerEpica === 'todas'} onClick={() => setPickerEpica('todas')} style={{ flexShrink: 0, cursor: 'pointer', borderRadius: 99, padding: '6px 11px', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', border: pickerEpica === 'todas' ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: pickerEpica === 'todas' ? '#10233F' : '#fff', color: pickerEpica === 'todas' ? '#fff' : 'rgba(20,35,61,0.6)' }}>Todas</button>
              {activeEpics.map(e => {
                const on = pickerEpica === e.id
                return <button type="button" className="cd-btn" aria-pressed={on} key={e.id} onClick={() => setPickerEpica(e.id)} style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', borderRadius: 99, padding: '6px 11px', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.6)' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />{e.name}</button>
              })}
            </div>
          </div>
          <div className="ep-modal-body" style={{ padding: '4px 14px 8px', maxHeight: '56vh', overflow: 'auto' }}>
            {filtered.length === 0 && <div style={{ padding: '26px 10px', textAlign: 'center', fontSize: 13, color: 'rgba(20,35,61,0.5)' }}>{pickerQ ? <>Nada coincide con «{pickerQ}»</> : 'No hay tareas activas'}</div>}
            {!pickerQ && parV.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: '#B0522E', padding: '8px 11px 4px' }}>{isToday ? 'Para hoy · urgentes' : 'Vencen para esta fecha'}</div>
                {parV.slice(0, 6).map(row)}
                <div style={{ height: 1, background: 'rgba(15,35,64,0.07)', margin: '8px 8px 2px' }} />
              </div>
            )}
            {Array.from(groups.values()).map(g => (
              <div key={g.e.id} style={{ marginBottom: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 11px 4px' }}>
                  <span style={{ width: 8, height: 8, borderRadius: 99, background: g.e.color }} />
                  <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.6)' }}>{g.e.name}</span>
                  <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.55)' }}>{g.items.length}</span>
                </div>
                {g.items.map(row)}
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px', borderTop: '1px solid rgba(15,35,64,0.08)' }}>
            <span style={{ fontSize: 12, color: 'rgba(20,35,61,0.5)' }}>{planTotal} en el plan</span>
            <button type="button" onClick={() => setPickerOpen(false)} style={{ ...goldBtn, padding: '10px 20px' }}>Listo</button>
          </div>
        </div>
      </div>
    )
  }
  const renderMovePick = () => (<>
      {movePick && (() => {
        const found = findTask(movePick.eId, movePick.tid)
        const cur = found?.t.plan || viewDate
        return (
          <div {...fondo(() => setMovePick(null))} style={{ position: 'fixed', inset: 0, zIndex: 78, background: 'rgba(10,22,42,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 20px' }}>
            <div data-pop onClick={e => e.stopPropagation()}>
              {renderMonthPopover(cur, iso => { if (found) planTaskToDay(found.e, found.i, iso, { toast: true }); setMovePick(null) })}
            </div>
          </div>
        )
      })()}
  </>)
  const renderMilestonePick = () => (<>
      {milestonePick && (() => {
        const e = epics.find(x => x.id === milestonePick.eId)
        const m = e?.kpis.find(x => x.id === milestonePick.mId)
        if (!e || !m) return null
        const ligadas = new Set(m.taskIds || [])
        const otros = (id: string) => e.kpis.some(o => o.id !== m.id && (o.taskIds || []).includes(id))
        return (
          <div {...fondo(() => setMilestonePick(null))} style={{ position: 'fixed', inset: 0, zIndex: 77, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '36px 20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Ligar tareas al objetivo" onClick={ev => ev.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 520, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
              <div style={{ height: 4, background: e.color }} />
              <div style={{ padding: '18px 24px 22px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 6 }}>
                  <div>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.18em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)', marginBottom: 5 }}>Tareas del objetivo</div>
                    <div className="serif" style={{ fontWeight: 600, fontSize: 22, lineHeight: 1.05, color: '#10233F' }}>{m.t}</div>
                  </div>
                  <button type="button" className="cd-x" aria-label="Cerrar" onClick={() => setMilestonePick(null)} style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                </div>
                <div style={{ fontSize: 12, color: 'rgba(20,35,61,0.55)', marginBottom: 12 }}>
                  Marca las tareas que cuentan para este objetivo. Si además lo pones en “medir con tareas cerradas”, el avance saldrá de estas.
                </div>
                <div style={{ maxHeight: '46vh', overflowY: 'auto' }}>
                  {(e.tasks || []).filter(t => t.status !== ARCHIVED).map(t => {
                    const on = ligadas.has(t.id!)
                    const enOtro = !on && otros(t.id!)
                    return (
                      <label key={t.id} className="cd-fila" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 2px', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer', opacity: enOtro ? 0.55 : 1 }}>
                        <input type="checkbox" checked={on} onChange={() => setTaskMilestone(e, t.id!, on ? null : m.id)} style={{ cursor: 'pointer' }} />
                        <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, color: t.status === 'Terminada' ? 'rgba(20,35,61,0.5)' : '#16365F', textDecoration: t.status === 'Terminada' ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</span>
                        <span style={{ flexShrink: 0, font: '700 10px var(--font-ui)', color: taskStyle(t.status).c, background: taskStyle(t.status).bg, borderRadius: 99, padding: '2px 8px' }}>{taskStyle(t.status).label}</span>
                        {enOtro && <span title="Ya cuenta para otro objetivo" style={{ flexShrink: 0, fontSize: 10, color: '#A87A2C' }}>en otro</span>}
                      </label>
                    )
                  })}
                  {(e.tasks || []).filter(t => t.status !== ARCHIVED).length === 0 && <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)', padding: '10px 0' }}>Esta épica no tiene tareas.</div>}
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
                  <button onClick={() => setMilestonePick(null)} style={{ ...goldBtn, padding: '10px 20px' }}>Listo</button>
                </div>
              </div>
            </div>
          </div>
        )
      })()}
  </>)
  const renderResumenDia = () => (<>
      {resumenDay && (() => {
        const d = resumenDay
        type R = { e: Epica; t: EpicaTask; i: number }
        const cerradas: R[] = [], avances: R[] = []
        activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
          if (t.status === ARCHIVED) return
          if (t.doneAt === d) cerradas.push({ e, t, i })
          else if ((t.progressLog || []).some(l => l.d === d)) avances.push({ e, t, i })
        }))
        const rutinasHechas = activeEpics.flatMap(e => (e.routines || []).map((r, ri) => ({ e, r, ri })))
          .filter(({ r }) => getRoutineWeek(r, mondayISO(d))[(new Date(d + 'T00:00:00').getDay() + 6) % 7])
        const fila = (x: R, done: boolean) => {
          const nota = (x.t.progressLog || []).find(l => l.d === d)?.note
          return (
            <div key={planKey(x.e.id, x.t)} {...clickable(() => { setResumenDay(null); setTaskView({ eId: x.e.id, tid: x.t.id! }) }, `Ver ${x.t.t}`)} className="cd-click"
              style={{ display: 'flex', alignItems: 'flex-start', gap: 9, padding: '8px 0', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
              <span style={{ flexShrink: 0, marginTop: 2, height: 16, width: 16, borderRadius: 99, background: done ? '#2E6E6E' : 'rgba(194,147,58,0.16)', color: done ? '#fff' : '#A87A2C', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10 }}>
                {done ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg> : '✎'}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: done ? 'rgba(20,35,61,0.55)' : '#16365F', textDecoration: done ? 'line-through' : 'none' }}>{x.t.t}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                  <span style={{ width: 7, height: 7, borderRadius: 99, background: x.e.color }} />
                  <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>{x.e.name}</span>
                  {typeof x.t.progress === 'number' && <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{x.t.progress}%</span>}
                </div>
                {nota && <div style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.6)', marginTop: 4, fontStyle: 'italic' }}>{nota}</div>}
              </div>
            </div>
          )
        }
        return (
          <div {...fondo(() => setResumenDay(null))} style={{ position: 'fixed', inset: 0, zIndex: 74, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '32px 20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Detalle del día" onClick={ev => ev.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 520, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
              <div style={{ height: 4, background: 'linear-gradient(90deg,#10233F,#C2933A)' }} />
              <div style={{ padding: '18px 24px 22px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
                  <div>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: '#A87A2C', marginBottom: 5 }}>{d === today ? 'Hoy' : relLong(d)}</div>
                    <div className="serif" style={{ fontWeight: 600, fontSize: 24, lineHeight: 1.05, color: '#10233F' }}>{dateLabel(d)}</div>
                  </div>
                  <button type="button" className="cd-x" aria-label="Cerrar" onClick={() => setResumenDay(null)} style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                </div>
                {cerradas.length === 0 && avances.length === 0 && rutinasHechas.length === 0 && (
                  <div style={{ fontSize: 13, color: 'rgba(20,35,61,0.5)', padding: '8px 0' }}>No hay actividad registrada este día.</div>
                )}
                {cerradas.length > 0 && (
                  <div style={{ marginBottom: 14 }}>
                    <SeccionPlegable id="detalledia.cerradas" nombre="Cerradas" titulo={`Cerradas · ${cerradas.length}`} estiloTitulo={{ color: '#2E6E6E', letterSpacing: '.14em' }}>
                      {cerradas.map(x => fila(x, true))}
                    </SeccionPlegable>
                  </div>
                )}
                {avances.length > 0 && (
                  <div style={{ marginBottom: 14 }}>
                    <SeccionPlegable id="detalledia.avances" nombre="Con avance" titulo={`Con avance · ${avances.length}`} estiloTitulo={{ color: '#A87A2C', letterSpacing: '.14em' }}>
                      {avances.map(x => fila(x, false))}
                    </SeccionPlegable>
                  </div>
                )}
                {rutinasHechas.length > 0 && (
                  <SeccionPlegable id="detalledia.rutinas" nombre="Rutinas cumplidas" titulo={`Rutinas cumplidas · ${rutinasHechas.length}`} estiloTitulo={{ letterSpacing: '.14em' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {rutinasHechas.map(({ e, r, ri }) => (
                        <span key={e.id + ':' + ri} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 99, padding: '4px 10px', background: 'rgba(62,142,142,0.10)', border: '1px solid rgba(62,142,142,0.28)' }}>
                          <span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} />
                          <span style={{ fontSize: 11.5, fontWeight: 600, color: '#16365F' }}>{r.t}</span>
                        </span>
                      ))}
                    </div>
                  </SeccionPlegable>
                )}
              </div>
            </div>
          </div>
        )
      })()}
  </>)
  const renderEpicPeek = () => (<>
      {epicPeek && (() => {
        const e = epics.find(x => x.id === epicPeek)
        if (!e) return null
        const pct = pctOf(e), pend = pendCount(e)
        return (
          <div {...fondo(() => setEpicPeek(null))} style={{ position: 'fixed', inset: 0, zIndex: 76, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label={`Épica ${e.name}`} onClick={ev => ev.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 480, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
              <div style={{ height: 4, background: e.color }} />
              <div style={{ padding: '18px 24px 22px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="serif" style={{ fontWeight: 600, fontSize: 25, lineHeight: 1.05, color: '#10233F' }}>{e.name}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 7, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 99, background: statusStyle(e.status).bg, color: statusStyle(e.status).color }}>{e.status}</span>
                      {e.categoria && <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 99, background: 'rgba(15,35,64,0.06)', color: 'rgba(20,35,61,0.55)' }}>{e.categoria}</span>}
                      <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.55)' }}>{pend > 0 ? `${pend} activas` : 'Al corriente'}</span>
                    </div>
                  </div>
                  <button type="button" className="cd-x" aria-label="Cerrar" onClick={() => setEpicPeek(null)} style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                </div>

                <div style={{ margin: '16px 0 6px', display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                  <span style={{ color: 'rgba(20,35,61,0.55)' }}>{doneCount(e)} de {taskCount(e)} tareas</span>
                  <span style={{ fontWeight: 800, color: '#10233F' }}>{pct}%</span>
                </div>
                <div style={{ height: 7, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: e.color }} />
                </div>

                {e.kpis.length > 0 && (
                  <div style={{ marginTop: 16 }}>
                    <SeccionPlegable id="vistazoepica.objetivos" nombre="Objetivos" titulo="Objetivos" estiloTitulo={{ letterSpacing: '.14em' }} margen={8}>
                    {e.kpis.map((k, i) => {
                      const mp = milestoneProgress(k, e); const hecho = milestoneDone(k, e)
                      return (
                        <div key={k.id || i} style={{ marginBottom: 9 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}>
                            <span style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: 600, color: hecho ? '#2E6E6E' : '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k.t}</span>
                            {hecho && <span style={{ font: '700 9.5px var(--font-ui)', color: '#2E6E6E' }}>✦ Cumplido</span>}
                            {mp.hasMeta && <span style={{ font: '700 10.5px var(--font-ui)', color: 'rgba(20,35,61,0.55)' }}>{mp.cur}/{mp.target}{k.unit ? ' ' + k.unit : ''}</span>}
                          </div>
                          {mp.hasMeta && (
                            <div style={{ height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}>
                              <div style={{ width: `${mp.pct * 100}%`, height: '100%', background: hecho ? '#2E6E6E' : e.color }} />
                            </div>
                          )}
                        </div>
                      )
                    })}
                    </SeccionPlegable>
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8, marginTop: 18, flexWrap: 'wrap' }}>
                  <button type="button" className="cd-btn" onClick={() => { setEpicPeek(null); setFeaturedId(e.id); setPlanMode('dia') }} style={{ border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: '#16365F', borderRadius: 10, padding: '9px 15px', font: '700 12.5px var(--font-ui)', cursor: 'pointer' }}>Ver épica</button>
                  <button type="button" className="cd-btn" onClick={() => { setEpicPeek(null); openEdit(e.id) }} style={{ ...goldBtn, padding: '9px 16px', font: '700 12.5px var(--font-ui)' }}>Editar épica</button>
                </div>
              </div>
            </div>
          </div>
        )
      })()}
  </>)
  const renderTriage = () => (<>
      {triageOpen && (() => {
        return (
          <div {...fondo(() => setTriageOpen(false))} style={{ position: 'fixed', inset: 0, zIndex: 78, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Tareas sin fecha" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 560, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: 'calc(100dvh - 80px)' }}>
              <div style={{ height: 4, background: 'linear-gradient(90deg,#8b8379,#C2933A)' }} />
              <div style={{ padding: '18px 22px 12px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 5 }}>📥 Sin fecha</div>
                  <div className="serif" style={{ fontWeight: 600, fontSize: 22, lineHeight: 1, color: '#10233F' }}>Ponles un día antes de que se pudran</div>
                </div>
                <button type="button" className="cd-x" aria-label="Cerrar" onClick={() => setTriageOpen(false)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
              </div>
              <div style={{ overflowY: 'auto', padding: '0 22px 20px' }}>
                {sinFechaTasks.map(({ e, t, i }) => { const dc = diasCon(t); const ps = prioStyle(t.priority)
                  return (
                    <div key={planKey(e.id, t)} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 4px', borderBottom: '1px solid rgba(15,35,64,0.05)' }}>
                      <span style={{ flexShrink: 0, width: 3, height: 28, borderRadius: 99, background: ps.accent }} />
                      <div {...clickable(() => { setTriageOpen(false); setTaskView({ eId: e.id, tid: t.id! }) })} className="cd-click" style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
                        <div style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)', marginTop: 2 }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><span style={{ width: 6, height: 6, borderRadius: 99, background: e.color }} />{e.name}</span>{dc >= 1 ? ` · creada hace ${dc}d` : ''}</div>
                      </div>
                      <button type="button" className="cd-btn" onClick={() => planTaskToDay(e, i, today)} style={{ flexShrink: 0, cursor: 'pointer', border: '1px solid rgba(194,147,58,0.4)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 8, padding: '5px 10px', font: '700 11px var(--font-ui)' }}>Hoy</button>
                      <button type="button" className="cd-btn" onClick={() => planTaskToDay(e, i, addDays(today, 1))} style={{ flexShrink: 0, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: 'rgba(20,35,61,0.6)', borderRadius: 8, padding: '5px 10px', font: '700 11px var(--font-ui)' }}>Mañana</button>
                    </div>
                  )
                })}
                {sinFechaTasks.length === 0 && <div style={{ padding: '24px 4px', textAlign: 'center', fontSize: 13, color: '#2E6E6E', fontWeight: 600 }}>Todo tiene fecha ✦</div>}
              </div>
            </div>
          </div>
        )
      })()}
  </>)
  const renderObjetivosPopup = () => (<>
      {objsOpen && (() => {
        const riskTag = (o: typeof objetivosAll[number]) => o.days != null && o.days < 0 ? { t: `venció hace ${-o.days}d`, c: '#B0522E', bg: 'rgba(176,82,46,0.1)' } : o.days != null && o.days <= 14 ? { t: `en ${o.days}d`, c: '#A87A2C', bg: 'rgba(194,147,58,0.12)' } : o.days != null ? { t: fmtDue(o.k.due!), c: 'rgba(20,35,61,0.55)', bg: 'rgba(15,35,64,0.05)' } : { t: 'sin fecha', c: 'rgba(20,35,61,0.45)', bg: 'rgba(15,35,64,0.04)' }
        return (
          <div {...fondo(() => setObjsOpen(false))} style={{ position: 'fixed', inset: 0, zIndex: 78, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Objetivos en riesgo" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 560, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: 'calc(100dvh - 80px)' }}>
              <div style={{ height: 4, background: 'linear-gradient(90deg,#B0522E,#C2933A)' }} />
              <div style={{ padding: '18px 22px 12px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 5 }}>🎯 Objetivos</div>
                  <div className="serif" style={{ fontWeight: 600, fontSize: 22, lineHeight: 1, color: '#10233F' }}>Ordenados por riesgo</div>
                </div>
                <button type="button" className="cd-x" aria-label="Cerrar" onClick={() => setObjsOpen(false)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
              </div>
              <div style={{ overflowY: 'auto', padding: '0 22px 20px' }}>
                {objetivosAll.map((o, i) => { const rt = riskTag(o)
                  return (
                    <div key={i} {...clickable(() => { setObjsOpen(false); setFeaturedId(o.e.id) })} className="cd-click" style={{ display: 'flex', gap: 10, padding: '10px 4px', cursor: 'pointer', borderBottom: '1px solid rgba(15,35,64,0.05)' }}>
                      <span style={{ flexShrink: 0, width: 8, height: 8, borderRadius: 99, background: o.e.color, marginTop: 5 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 13.5, fontWeight: 600, color: '#16365F' }}>{o.k.t}</span>
                          <span style={{ fontSize: 10, fontWeight: 800, color: rt.c, background: rt.bg, borderRadius: 99, padding: '1px 8px' }}>{rt.t}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 5 }}>
                          <span style={{ flex: 1, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${o.pct * 100}%`, height: '100%', background: o.e.color }} /></span>
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)', whiteSpace: 'nowrap' }}>{o.hasMeta ? `${o.cur}/${o.target}` : `${Math.round(o.pct * 100)}%`}</span>
                          <span style={{ fontSize: 10, color: 'rgba(20,35,61,0.4)' }}>{o.e.name}{o.f ? ` · ${o.f.t}` : ''}</span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )
      })()}
  </>)
  const renderDiario = () => (<>
      {diaryOpen && (() => {
        const eps = Array.from(new Map(diaryEntries.map(d => [d.eId, { id: d.eId, name: d.eName, color: d.color }])).values())
        const rows = diaryEntries.filter(d => diaryEpica === 'todas' || d.eId === diaryEpica)
        const fmtDay = (day: string) => { const dd = daysSinceISO(day); return dd === 0 ? 'Hoy' : dd === 1 ? 'Ayer' : cap(new Date(day + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })) }
        let lastDay = ''
        return (
          <div {...fondo(() => setDiaryOpen(false))} style={{ position: 'fixed', inset: 0, zIndex: 78, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Diario de trabajo" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 560, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: 'calc(100dvh - 80px)' }}>
              <div style={{ height: 4, background: 'linear-gradient(90deg,#C2933A,#3E8E8E)' }} />
              <div style={{ padding: '18px 22px 10px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
                  <div>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 5 }}>📖 Diario de trabajo</div>
                    <div className="serif" style={{ fontWeight: 600, fontSize: 22, lineHeight: 1, color: '#10233F' }}>Tus notas y comentarios</div>
                  </div>
                  <button type="button" className="cd-x" aria-label="Cerrar" onClick={() => setDiaryOpen(false)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                </div>
                {eps.length > 1 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" className="cd-btn" aria-pressed={diaryEpica === 'todas'} onClick={() => setDiaryEpica('todas')} style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 11px', fontSize: 11, fontWeight: 700, border: diaryEpica === 'todas' ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: diaryEpica === 'todas' ? '#10233F' : '#fff', color: diaryEpica === 'todas' ? '#fff' : 'rgba(20,35,61,0.55)' }}>Todas</button>
                    {eps.map(ep => { const on = diaryEpica === ep.id; return <button type="button" className="cd-btn" aria-pressed={on} key={ep.id} onClick={() => setDiaryEpica(on ? 'todas' : ep.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 700, border: on ? `1.5px solid ${ep.color}` : '1px solid rgba(15,35,64,0.12)', background: on ? hexA(ep.color, 0.12) : '#fff', color: on ? ep.color : 'rgba(20,35,61,0.6)' }}><span style={{ width: 7, height: 7, borderRadius: 99, background: ep.color }} />{ep.name}</button> })}
                  </div>
                )}
              </div>
              <div style={{ overflowY: 'auto', padding: '0 22px 20px' }}>
                {rows.length === 0 && <div style={{ padding: '24px 4px', textAlign: 'center', fontSize: 13, color: 'rgba(20,35,61,0.5)' }}>Aún no hay notas ni comentarios. Aparecen aquí cuando anotas un avance o dejas un comentario en una tarea.</div>}
                {rows.map((d, i) => {
                  const showDay = d.day !== lastDay; lastDay = d.day
                  return (
                    <div key={i}>
                      {showDay && <div style={{ font: '800 10px/1 var(--font-ui)', letterSpacing: '.06em', textTransform: 'uppercase', color: '#A87A2C', margin: '14px 0 6px' }}>{fmtDay(d.day)}</div>}
                      <div {...clickable(() => { setDiaryOpen(false); setTaskView({ eId: d.eId, tid: d.tid }) })} className="cd-click" style={{ display: 'flex', gap: 9, padding: '8px 4px', cursor: 'pointer', borderBottom: '1px solid rgba(15,35,64,0.05)' }}>
                        <span style={{ flexShrink: 0, width: 7, height: 7, borderRadius: 99, background: d.color, marginTop: 5 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, color: '#14233D', lineHeight: 1.5 }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(d.text) }} />
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, fontSize: 10.5, color: 'rgba(20,35,61,0.5)', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 700, color: d.kind === 'comentario' ? '#7A6FB0' : '#2E6E6E' }}>{d.kind === 'comentario' ? '💬 comentario' : '✎ avance'}</span>
                            <span>· {d.tName}</span>
                            <span style={{ color: 'rgba(20,35,61,0.4)' }}>· {d.eName}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )
      })()}
  </>)
  const renderRutinaStat = () => (<>
      {routineStat && (() => {
        const ep = epicsRef.current.find(x => x.id === routineStat.eId) || epics.find(x => x.id === routineStat.eId)
        const r = ep?.routines[routineStat.ri]
        if (!ep || !r) return null
        const s = routineStats(r)
        // Racha actual: días consecutivos con la rutina hecha, hasta hoy (o ayer si hoy aún no).
        const doneOn = (d: string) => { const mon = mondayISO(d); const di = (new Date(d + 'T00:00:00').getDay() + 6) % 7; return !!(r.weeks?.[mon]?.[di]) }
        let streak = 0
        for (let k = doneOn(today) ? 0 : 1; k < 400; k++) { if (doneOn(addDays(today, -k))) streak++; else break }
        // Heatmap tipo GitHub: últimas 10 semanas (columnas) × L-D (filas).
        const heatWeeks = Array.from({ length: 10 }, (_, i) => addDays(mondayISO(today), (i - 9) * 7))
        const tile = (label: string, value: string, sub?: string, hi?: boolean) => (
          <div className="glass" style={{ borderRadius: 13, padding: '13px 14px' }}>
            <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>{label}</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 8 }}>
              <span className="serif" style={{ fontWeight: 600, fontSize: 28, lineHeight: .9, color: hi ? '#A87A2C' : '#10233F' }}>{value}</span>
              {sub && <span style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}>{sub}</span>}
            </div>
          </div>
        )
        return (
          <div {...fondo(() => setRoutineStat(null))} style={{ position: 'fixed', inset: 0, zIndex: 78, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Estadísticas de la rutina" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 460, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
              <div style={{ height: 4, background: ep.color }} />
              <div style={{ padding: '18px 22px 22px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 16 }}>
                  <div>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 5 }}>Rutina diaria</div>
                    <div className="serif" style={{ fontWeight: 600, fontSize: 24, lineHeight: 1, color: '#10233F' }}>{r.t}</div>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: 12, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: ep.color }} />{ep.name}</div>
                    {streak > 0 && <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 8, borderRadius: 99, padding: '4px 11px', background: streak >= 7 ? 'rgba(176,82,46,0.12)' : 'rgba(194,147,58,0.14)', border: `1px solid ${streak >= 7 ? 'rgba(176,82,46,0.35)' : 'rgba(194,147,58,0.35)'}`, font: '800 12px var(--font-ui)', color: streak >= 7 ? '#B0522E' : '#A87A2C' }}>🔥 Racha: {streak} {streak === 1 ? 'día' : 'días'}</div>}
                  </div>
                  <button type="button" className="cd-x" aria-label="Cerrar estadísticas" onClick={() => setRoutineStat(null)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
                  {tile('Esta semana', `${s.week}/7`, undefined, true)}
                  {tile('Este mes', String(s.month), 'veces')}
                  {tile('Trimestre', String(s.quarter), 'veces')}
                  {tile('Este año', String(s.year), 'veces')}
                  {tile('Mejor semana', `${s.best}/7`)}
                  {tile('Total', String(s.total), `${s.activeWeeks} sem`)}
                </div>
                {/* Tiempo: estimado por día (editable) + total dedicado (de tu registro en Tiempo, por nombre) */}
                <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '11px 13px', borderRadius: 12, background: '#FBFAF6', border: '1px solid rgba(15,35,64,0.08)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ font: '700 9px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>Estimado por día</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{renderEstControl(`routineStat:${ep.id}:${routineStat.ri}`, r.estMin, 0, m => setRoutineEstMin(ep, routineStat.ri, m))}</div>
                  </div>
                  <span style={{ width: 1, height: 38, background: 'rgba(15,35,64,0.1)' }} />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ font: '700 9px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>Tiempo dedicado</span>
                    <span className="serif" style={{ fontSize: 24, fontWeight: 600, lineHeight: 1, color: '#2E6E6E' }}>{fmtEst(focus.totalMinByName(r.t))}</span>
                    <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>hoy {fmtEst(focus.minByNameOn(r.t, today))}</span>
                  </div>
                </div>
                {s.recent.length > 0 && (
                  <div style={{ marginTop: 18 }}>
                    <SeccionPlegable id="rutina.semanas" nombre="Últimas semanas" titulo="Últimas semanas" estiloTitulo={{ letterSpacing: '.14em', color: 'rgba(15,35,64,0.55)' }} margen={10}>
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 72 }}>
                      {[...s.recent].reverse().map(w => {
                        const h = 8 + (w.count / 7) * 56
                        return (
                          <div key={w.monday} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }} title={`${weekRangeLabel(w.monday)} · ${w.count}/7`}>
                            <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{w.count}</span>
                            <div style={{ width: '100%', maxWidth: 26, height: h, borderRadius: 6, background: w.count >= 5 ? '#2E6E6E' : w.count >= 3 ? '#C2933A' : 'rgba(15,35,64,0.18)' }} />
                            <span style={{ fontSize: 10, fontWeight: 600, color: 'rgba(20,35,61,0.55)' }}>{dayNum(w.monday)}/{cap(new Date(w.monday + 'T00:00:00').toLocaleDateString('es-MX', { month: 'short' }).replace('.', ''))}</span>
                          </div>
                        )
                      })}
                    </div>
                    </SeccionPlegable>
                  </div>
                )}
                {/* Heatmap tipo GitHub: últimas 10 semanas × L-D */}
                <div style={{ marginTop: 18 }}>
                  <SeccionPlegable id="rutina.constancia" nombre="Mapa de constancia" titulo="Mapa de constancia" estiloTitulo={{ letterSpacing: '.14em', color: 'rgba(15,35,64,0.55)' }} margen={10}>
                  <div style={{ display: 'flex', gap: 3 }}>
                    {heatWeeks.map(mon => (
                      <div key={mon} style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1 }}>
                        {[0, 1, 2, 3, 4, 5, 6].map(di => {
                          const d = addDays(mon, di); const on = doneOn(d); const future = d > today
                          return <div key={di} title={`${cap(new Date(d + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''))}${on ? ' · hecha ✓' : future ? '' : ' · no'}`}
                            style={{ aspectRatio: '1', borderRadius: 3, background: on ? ep.color : future ? 'rgba(15,35,64,0.04)' : 'rgba(15,35,64,0.09)', opacity: on ? 1 : 1 }} />
                        })}
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>
                    <span>menos</span>
                    <span style={{ width: 11, height: 11, borderRadius: 3, background: 'rgba(15,35,64,0.09)' }} />
                    <span style={{ width: 11, height: 11, borderRadius: 3, background: hexA(ep.color, 0.5) }} />
                    <span style={{ width: 11, height: 11, borderRadius: 3, background: ep.color }} />
                    <span>más · 10 semanas</span>
                  </div>
                  </SeccionPlegable>
                </div>
              </div>
            </div>
          </div>
        )
      })()}
  </>)

  return {
    renderPicker,
    renderMovePick,
    renderMilestonePick,
    renderResumenDia,
    renderEpicPeek,
    renderTriage,
    renderObjetivosPopup,
    renderDiario,
    renderRutinaStat,
  }
}
