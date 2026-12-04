'use client'

/* Pestaña Historial y gráficas de ritmo de la Semana: resumen por periodo, por área/épica/actividad,
   curva de desempeño por día y detalle de un día. */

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
import { LBL, SERIF, addDaysISO, card, longDayOf, weekOfISO } from './comun'

// Curva suave (Catmull-Rom → Bézier) para una serie de puntos {x,y}.
export function smoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length < 2) return pts.length ? `M ${pts[0].x} ${pts[0].y}` : ''
  let d = `M ${pts[0].x} ${pts[0].y}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2
    d += ` C ${p1.x + (p2.x - p0.x) / 6} ${p1.y + (p2.y - p0.y) / 6}, ${p2.x - (p3.x - p1.x) / 6} ${p2.y - (p3.y - p1.y) / 6}, ${p2.x} ${p2.y}`
  }
  return d
}

export type RWeek = { date: string; work: number; total: number; isToday: boolean; selected: boolean; future: boolean; num: number; letter: string }
export type RAct = { id: number; name: string; start: number; end: number; dur: number; area: Area; color: string; done: boolean; taskId?: string }
export type RDetail = { deep: number; total: number; sleep: number; tasksDone: number; subDone: number; sessions: number; areaRank: { area: Area; label: string; color: string; min: number; pct: number }[]; hours: number[]; hasHours: boolean; hFrom: number; hTo: number; firstStart: number | null; lastEnd: number | null; acts: RAct[] }

// Metadatos que cruzan los registros del historial (sólo traen epicaId/taskId) con las tareas/épicas.
export type HistMeta = {
  task: Record<string, { epicaId?: string; difficulty?: 'facil' | 'media' | 'dificil' }>
  epica: Record<string, { name: string; color: string }>
}
export const DIFF_META: Record<string, { label: string; color: string }> = {
  facil: { label: 'Fácil', color: '#5f8a52' }, media: { label: 'Media', color: '#A87A2C' }, dificil: { label: 'Difícil', color: '#B0522E' },
}

export const CHART_INK = '#1c1a17', CHART_MUT = '#8b8379', CHART_FAINT = '#a49b90', CHART_GRID = '#eee6da', CHART_LINE = '#b4653a', CHART_GOAL = '#6f8256'

/* Curva de desempeño (trabajo) por día de la semana. SELECCIONABLE: clic en un día lo elige y
   el detalle de abajo se actualiza. Serie única → sin leyenda; el título la nombra. */
export function WeekPerfChart({ weekly, maxWork, goal, onPickDay }: { weekly: RWeek[]; maxWork: number; goal: number; onPickDay: (d: string) => void }) {
  const [hw, setHw] = useState<number | null>(null)
  const VBW = 700, VBH = 190, padL = 12, padR = 12, padT = 20, padB = 30
  const innerW = VBW - padL - padR, innerH = VBH - padT - padB, baseY = padT + innerH
  const wx = (i: number) => padL + (weekly.length > 1 ? i * (innerW / (weekly.length - 1)) : innerW / 2)
  const wy = (v: number) => baseY - (v / maxWork) * innerH
  const wpts = weekly.map((w, i) => ({ x: wx(i), y: wy(w.work), ...w }))
  const worked = weekly.filter(w => !w.future && w.work > 0)
  const avg = worked.length ? Math.round(worked.reduce((s, w) => s + w.work, 0) / worked.length) : 0
  const idxFromX = (e: React.MouseEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); const vx = ((e.clientX - r.left) / r.width) * VBW; return Math.max(0, Math.min(weekly.length - 1, Math.round((vx - padL) / (innerW / (weekly.length - 1))))) }
  const axisLbl: CSSProperties = { fontSize: 10, fill: CHART_FAINT }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
        <span style={{ fontFamily: SERIF, fontSize: 20, color: CHART_INK }}>Tu desempeño por día</span>
        <span style={{ fontSize: 12.5, color: CHART_MUT }}>trabajo profundo · promedio {avg ? hm(avg) : '—'}{goal > 0 ? ` · meta ${hm(goal)}` : ''} · toca un día</span>
      </div>
      <svg viewBox={`0 0 ${VBW} ${VBH}`} role="group" aria-label={`Trabajo por día esta semana; promedio ${hm(avg)}.`} style={{ width: '100%', height: 'auto', display: 'block', cursor: 'pointer' }} onMouseMove={e => setHw(idxFromX(e))} onMouseLeave={() => setHw(null)} onClick={e => { const i = idxFromX(e); if (!weekly[i].future) onPickDay(weekly[i].date) }}>
        <defs><linearGradient id="rw-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={CHART_LINE} stopOpacity="0.22" /><stop offset="100%" stopColor={CHART_LINE} stopOpacity="0.02" /></linearGradient></defs>
        {[0.5, 1].map((f, i) => <line key={i} x1={padL} x2={VBW - padR} y1={wy(maxWork * f)} y2={wy(maxWork * f)} stroke={CHART_GRID} strokeWidth="1" />)}
        <line x1={padL} x2={VBW - padR} y1={baseY} y2={baseY} stroke={CHART_GRID} strokeWidth="1" />
        {goal > 0 && goal <= maxWork && <line x1={padL} x2={VBW - padR} y1={wy(goal)} y2={wy(goal)} stroke={CHART_GOAL} strokeWidth="1.5" strokeDasharray="5 5" opacity="0.7" />}
        {(() => { const shown = wpts.filter(p => !p.future); if (shown.length < 2) return null; const line = smoothPath(shown); return (<>
          <path d={`${line} L ${shown[shown.length - 1].x} ${baseY} L ${shown[0].x} ${baseY} Z`} fill="url(#rw-fill)" />
          <path d={line} fill="none" stroke={CHART_LINE} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>) })()}
        {/* Guía vertical del día seleccionado */}
        {wpts.filter(p => p.selected && !p.future).map((p, i) => <line key={'sel' + i} x1={p.x} x2={p.x} y1={padT - 4} y2={baseY} stroke="#C2933A" strokeWidth="1.5" opacity="0.55" />)}
        {wpts.map((p, i) => p.future ? null : (
          <circle key={i} cx={p.x} cy={p.y} r={p.selected ? 6 : 3.5} fill={p.selected ? '#C2933A' : '#faf7f1'} stroke={p.selected ? '#faf7f1' : CHART_LINE} strokeWidth="2" />
        ))}
        {wpts.map((p, i) => <text key={i} x={p.x} y={VBH - 10} textAnchor="middle" style={{ ...axisLbl, fill: p.selected ? '#8a4b28' : p.isToday ? '#b4653a' : CHART_FAINT, fontWeight: p.selected || p.isToday ? 700 : 400 }}>{p.letter}{' '}{p.num}{p.isToday && !p.selected ? ' •' : ''}</text>)}
        {hw != null && !wpts[hw].future && (() => { const p = wpts[hw]; const tw = 92, tx = Math.max(padL, Math.min(VBW - padR - tw, p.x - tw / 2)); const ty = Math.max(2, p.y - 42); return (
          <g>
            <line x1={p.x} x2={p.x} y1={padT} y2={baseY} stroke={CHART_FAINT} strokeWidth="1" strokeDasharray="3 3" />
            <circle cx={p.x} cy={p.y} r={4.5} fill={CHART_LINE} stroke="#faf7f1" strokeWidth="2" />
            <rect x={tx} y={ty} width={tw} height="34" rx="8" fill={CHART_INK} />
            <text x={tx + tw / 2} y={ty + 14} textAnchor="middle" style={{ fontSize: 10.5, fill: '#cdc4b8' }}>{p.letter} {p.num}</text>
            <text x={tx + tw / 2} y={ty + 27} textAnchor="middle" style={{ fontSize: 12.5, fontWeight: 700, fill: '#faf7f1' }}>{p.work ? hm(p.work) : 'sin registro'}</text>
          </g>
        ) })()}
      </svg>
      {/* Selector de día accesible por teclado (mismo que tocar la curva) */}
      <div role="group" aria-label="Elegir un día" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {weekly.map(w => (
          <button key={w.date} type="button" disabled={w.future} aria-pressed={w.selected} onClick={() => onPickDay(w.date)}
            title={w.future ? `${w.letter} ${w.num}` : `${w.letter} ${w.num} · ${w.work ? hm(w.work) : 'sin registro'}`}
            style={{ flex: '1 1 0', minWidth: 40, cursor: w.future ? 'default' : 'pointer', borderRadius: 10, padding: '6px 4px', fontSize: 12, fontWeight: 700,
              border: `1px solid ${w.selected ? '#C2933A' : '#e2d9cb'}`, background: w.selected ? 'linear-gradient(135deg,#f2e2bf,#e8cf9c)' : '#faf7f1',
              color: w.future ? '#c9c0b3' : w.selected ? '#8a4b28' : w.isToday ? '#b4653a' : '#6b645b', opacity: w.future ? 0.5 : 1 }}>
            {w.letter} {w.num}{w.isToday && !w.selected ? ' •' : ''}
          </button>
        ))}
      </div>
    </div>
  )
}

/* Detalle del DÍA seleccionado: KPIs + histograma por hora + reparto por área + actividades. */
export function DayDetail({ d, dayLabel }: { d: RDetail; dayLabel: string }) {
  const [hh, setHh] = useState<number | null>(null)
  const empty = d.sessions === 0 && d.tasksDone === 0 && d.subDone === 0
  const kpis = [
    { lbl: 'Trabajo profundo', val: d.deep ? hm(d.deep) : '—', c: '#8a4b28' },
    { lbl: 'Total activo', val: d.total ? hm(d.total) : '—', c: '#b4653a' },
    { lbl: 'Tareas terminadas', val: String(d.tasksDone), c: '#4f6238' },
    { lbl: 'Subtareas ✓', val: String(d.subDone), c: '#2E6E6E' },
    { lbl: 'Bloques', val: String(d.sessions), c: '#7A6FB0' },
    ...(d.sleep ? [{ lbl: 'Sueño', val: hm(d.sleep), c: '#1c1a17' }] : []),
  ]
  // Histograma por hora
  const HW = 700, HH = 158, hpadL = 30, hpadR = 8, hpadT = 12, hpadB = 22
  const hIW = HW - hpadL - hpadR, hIH = HH - hpadT - hpadB, hBase = hpadT + hIH
  const hrs: number[] = []; for (let h = d.hFrom; h <= d.hTo; h++) hrs.push(h)
  const bw = hIW / Math.max(1, hrs.length)
  const capH = (m: number) => (Math.min(60, m) / 60) * hIH
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, borderTop: '1px solid #eee6da', paddingTop: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
        <span style={{ fontFamily: SERIF, fontSize: 22, color: CHART_INK }}>Detalle de {dayLabel}</span>
        {!empty && d.firstStart != null && <span style={{ fontSize: 12.5, color: CHART_MUT }}>de {clock(d.firstStart)} a {clock(d.lastEnd!)}</span>}
      </div>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(116px,1fr))', gap: 10 }}>
        {kpis.map((k, i) => (
          <div key={i} style={{ background: '#f7f2e8', border: '1px solid #ece3d5', borderRadius: 14, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 10.5, color: '#a49b90', textTransform: 'uppercase', letterSpacing: '.05em' }}>{k.lbl}</span>
            <span style={{ fontFamily: SERIF, fontSize: 26, lineHeight: 1, color: k.c }}>{k.val}</span>
          </div>
        ))}
      </div>

      {empty ? (
        <div style={{ fontSize: 13.5, color: CHART_FAINT, padding: '16px 0', textAlign: 'center' }}>No registraste actividad {dayLabel}. Cronometra algo o marca tareas y verás aquí el detalle por hora.</div>
      ) : (
        <>
          {/* Histograma por hora (solo si hubo tiempo cronometrado ese día) */}
          {d.hasHours && <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={LBL}>en qué horas trabajaste · pasa el cursor para ver las actividades de esa hora</span>
            <div style={{ position: 'relative' }}>
            <svg viewBox={`0 0 ${HW} ${HH}`} role="img" aria-label="Minutos de actividad por hora" style={{ width: '100%', height: 'auto', display: 'block' }} onMouseLeave={() => setHh(null)}>
              {[0, 0.5, 1].map((f, i) => <line key={i} x1={hpadL} x2={HW - hpadR} y1={hBase - f * hIH} y2={hBase - f * hIH} stroke={CHART_GRID} strokeWidth="1" />)}
              {[[0, '0'], [0.5, '30m'], [1, '1h']].map(([f, lb], i) => <text key={i} x={hpadL - 6} y={hBase - (f as number) * hIH + 3} textAnchor="end" style={{ fontSize: 9.5, fill: CHART_FAINT }}>{lb}</text>)}
              {hrs.map((hr, i) => { const m = d.hours[hr] || 0; const bh = capH(m); const x = hpadL + i * bw; return (
                <g key={hr}>
                  {m > 0 && <rect x={x + 2} y={hBase - bh} width={Math.max(2, bw - 4)} height={bh} rx="3" fill={hh === hr ? '#8a4b28' : CHART_LINE} />}
                  <rect x={x} y={hpadT} width={bw} height={hIH} fill="transparent" onMouseEnter={() => setHh(hr)} />
                  {hr % 2 === 0 && <text x={x + bw / 2} y={HH - 7} textAnchor="middle" style={{ fontSize: 9.5, fill: CHART_FAINT }}>{String(hr).padStart(2, '0')}</text>}
                </g>
              ) })}
            </svg>
            {hh != null && (() => {
              const acts = d.acts.map(a => ({ ...a, ov: Math.min(a.end, hh * 60 + 60) - Math.max(a.start, hh * 60) })).filter(a => a.ov > 0).sort((x, y) => y.ov - x.ov)
              const i = hrs.indexOf(hh); if (i < 0) return null
              const leftPct = Math.max(16, Math.min(84, ((hpadL + i * bw + bw / 2) / HW) * 100))
              return (
                <div style={{ position: 'absolute', top: 2, left: `${leftPct}%`, transform: 'translateX(-50%)', background: CHART_INK, color: '#faf7f1', borderRadius: 10, padding: '8px 11px', minWidth: 150, maxWidth: 260, boxShadow: '0 12px 28px -10px rgba(0,0,0,.5)', pointerEvents: 'none', zIndex: 5 }}>
                  <div style={{ fontSize: 11, color: '#cdc4b8', marginBottom: acts.length ? 5 : 0 }}>{clock(hh * 60)}–{clock(hh * 60 + 60)} · {d.hours[hh] ? hm(d.hours[hh]) : 'sin actividad'}</div>
                  {acts.map((a, k) => (
                    <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, marginTop: 3 }}>
                      <span style={{ width: 7, height: 7, borderRadius: 999, background: a.color, flexShrink: 0 }} />
                      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</span>
                      <span style={{ color: '#cdc4b8', fontWeight: 700, flexShrink: 0 }}>{hm(a.ov)}</span>
                    </div>
                  ))}
                </div>
              )
            })()}
            </div>
          </div>}

          {/* Reparto por área */}
          {d.areaRank.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <span style={LBL}>en qué se te fue · {hm(d.total)}</span>
              <div style={{ display: 'flex', height: 16, borderRadius: 8, overflow: 'hidden', gap: 2 }}>
                {d.areaRank.map(a => <div key={a.area} title={`${a.label} · ${hm(a.min)} · ${a.pct}%`} style={{ width: `${a.pct}%`, background: a.color, minWidth: a.pct > 0 ? 4 : 0 }} />)}
              </div>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                {d.areaRank.map(a => <span key={a.area} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: '#6b645b' }}><span style={{ width: 9, height: 9, borderRadius: 3, background: a.color, display: 'block' }} />{a.label} · <b style={{ fontWeight: 600 }}>{hm(a.min)}</b> · {a.pct}%</span>)}
              </div>
            </div>
          )}

          {/* Actividades del día */}
          {d.acts.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <span style={LBL}>actividades · {d.acts.length} {d.acts.length === 1 ? 'bloque' : 'bloques'}</span>
              {d.acts.map(a => (
                <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
                  <span style={{ fontSize: 12.5, color: '#a49b90', fontVariantNumeric: 'tabular-nums', width: 96, flexShrink: 0 }}>{clock(a.start)}–{clock(a.end)}</span>
                  <span style={{ width: 8, height: 8, borderRadius: 999, background: a.color, display: 'block', flexShrink: 0 }} />
                  <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</span>
                  <span style={{ color: '#a49b90', flexShrink: 0 }}>{hm(a.dur)}</span>
                  <span style={{ fontWeight: 600, color: a.done ? '#4f6238' : '#8a4b28', width: 62, textAlign: 'right', fontSize: 12, flexShrink: 0 }}>{a.done ? 'hecho ✓' : 'trabajado'}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export const MON_ABBR = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const MON_FULL = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/* Resumen de TODAS las actividades de un periodo (semana o mes, navegable) con el total de tiempo
   de cada una, ordenado. Reemplaza la lista pobre del Historial con selector de fechas. */
export function PeriodSummary({ history }: { history: AppData['history'] }) {
  const [mode, setMode] = useState<'semana' | 'mes'>('semana')
  const [anchor, setAnchor] = useState(() => iso(new Date()))
  const [hideSleep, setHideSleep] = useState(false)
  const today = iso(new Date())
  const [ay, am] = anchor.split('-').map(Number)

  let start: string, end: string, label: string, isCurrent: boolean
  if (mode === 'semana') {
    const wk = weekOfISO(anchor); start = wk[0]; end = wk[6]
    const [sy, sm, sd] = start.split('-').map(Number); const [ey, em, ed] = end.split('-').map(Number)
    const yr = new Date().getFullYear()   // muestra el año sólo si la semana no es de este año (evita ambigüedad al navegar)
    const yrTag = (ey !== yr || sy !== yr) ? ` ${ey}` : ''
    label = (sm === em ? `${sd}–${ed} ${MON_ABBR[em - 1]}` : `${sd} ${MON_ABBR[sm - 1]}–${ed} ${MON_ABBR[em - 1]}`) + yrTag
    isCurrent = wk.includes(today)
  } else {
    const mm = String(am).padStart(2, '0')
    start = `${ay}-${mm}-01`
    end = `${ay}-${mm}-${String(new Date(ay, am, 0).getDate()).padStart(2, '0')}`
    label = `${MON_FULL[am - 1]} ${ay}`
    isCurrent = today.slice(0, 7) === `${ay}-${mm}`
  }

  const entries = history.filter(h => h.date >= start && h.date <= end && !(hideSleep && h.area === 'sueno'))
  // Agrupa por nombre (consistente con el resto de la app). El color se toma del ÁREA DOMINANTE
  // del grupo (la de más minutos), no de la primera entrada registrada (que dependía del orden).
  const byName: Record<string, { name: string; total: number; count: number; areaMin: Partial<Record<Area, number>> }> = {}
  entries.forEach(h => { const k = h.name || '—'; const g = byName[k] || (byName[k] = { name: k, total: 0, count: 0, areaMin: {} }); g.total += h.dur; g.count++; g.areaMin[h.area] = (g.areaMin[h.area] || 0) + h.dur })
  const list = Object.values(byName).map(g => {
    const domArea = (Object.entries(g.areaMin) as [Area, number][]).sort((a, b) => b[1] - a[1])[0]?.[0]
    return { name: g.name, total: g.total, count: g.count, color: (domArea && AREAS[domArea]?.color) || '#8b8379' }
  }).sort((a, b) => b.total - a.total)
  const totalAll = list.reduce((s, x) => s + x.total, 0)
  const maxT = Math.max(1, list.length ? list[0].total : 1)

  const move = (dir: 1 | -1) => {
    if (mode === 'semana') setAnchor(a => addDaysISO(a, dir * 7))
    else { let y = ay, m = am + dir; if (m < 1) { m = 12; y-- } if (m > 12) { m = 1; y++ } setAnchor(`${y}-${String(m).padStart(2, '0')}-01`) }
  }
  const btn = (on: boolean): CSSProperties => ({ cursor: 'pointer', border: `1px solid ${on ? '#1c1a17' : '#ddd4c6'}`, background: on ? '#1c1a17' : 'transparent', color: on ? '#faf7f1' : '#6b645b', borderRadius: 999, padding: '6px 14px', fontSize: 13, fontWeight: 600 })
  const navBtn: CSSProperties = { width: 34, height: 34, border: '1px solid #e2d9cb', background: 'transparent', borderRadius: 10, color: '#a49b90', cursor: 'pointer', fontSize: 16 }

  return (
    <div className="t-card" style={{ background: '#fff', border: '1px solid #ece3d5', borderRadius: 28, padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontFamily: SERIF, fontSize: 30, lineHeight: 1.1 }}>Resumen de actividad</span>
          <span style={{ fontSize: 13.5, color: '#8b8379' }}>todas las actividades del periodo y el tiempo total de cada una</span>
        </div>
        <div style={{ display: 'flex', gap: 6, background: '#f2ece0', padding: 3, borderRadius: 999 }}>
          {(['semana', 'mes'] as const).map(m => <button key={m} onClick={() => setMode(m)} style={btn(mode === m)}>{m === 'semana' ? 'Semana' : 'Mes'}</button>)}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <button onClick={() => move(-1)} title={mode === 'semana' ? 'Semana anterior' : 'Mes anterior'} style={navBtn}>‹</button>
        <span style={{ fontFamily: SERIF, fontSize: 20, color: '#1c1a17', textTransform: 'capitalize', minWidth: 120, textAlign: 'center' }}>{label}</span>
        <button onClick={() => move(1)} title={mode === 'semana' ? 'Semana siguiente' : 'Mes siguiente'} style={navBtn}>›</button>
        {!isCurrent && <button onClick={() => setAnchor(today)} style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '7px 13px', fontSize: 13, color: '#8a4b28', cursor: 'pointer' }}>{mode === 'semana' ? 'Esta semana' : 'Este mes'}</button>}
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 13, color: '#6b645b' }}>{hm(totalAll)} registradas</span>
        <button onClick={() => setHideSleep(s => !s)} title="Mostrar u ocultar el sueño" style={{ border: '1px solid #e2d9cb', background: hideSleep ? '#faf7f1' : '#eef1e7', borderRadius: 999, padding: '5px 11px', fontSize: 12, color: hideSleep ? '#a49b90' : '#4f6238', cursor: 'pointer' }}>{hideSleep ? 'sin sueño' : 'con sueño'}</button>
      </div>

      {list.length === 0 ? (
        <div style={{ fontSize: 13.5, color: '#a49b90', padding: '20px 0', textAlign: 'center' }}>No hay actividad registrada en {mode === 'semana' ? 'esta semana' : 'este mes'}.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          {list.map((a, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14.5 }}>
                <span style={{ width: 9, height: 9, borderRadius: 999, background: a.color, display: 'block', flexShrink: 0 }} />
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</span>
                <span style={{ fontSize: 11.5, color: '#a49b90', flexShrink: 0 }}>{a.count}×</span>
                <span style={{ fontWeight: 600, flexShrink: 0, fontVariantNumeric: 'tabular-nums', minWidth: 62, textAlign: 'right' }}>{hm(a.total)}</span>
                <span style={{ fontSize: 12, color: '#a49b90', flexShrink: 0, width: 40, textAlign: 'right' }}>{totalAll ? Math.round((a.total / totalAll) * 100) : 0}%</span>
              </div>
              <div style={{ height: 6, background: '#f0e8da', borderRadius: 999, overflow: 'hidden', marginLeft: 19 }}>
                <div style={{ width: `${Math.max(2, (a.total / maxT) * 100)}%`, height: '100%', background: a.color, borderRadius: 999 }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* HISTORIAL rediseñado: analítica por PERIODO (Semana o Mes, navegable) con banner-resumen,
   reparto por área, por actividad, por tarea (completada/solo tiempo) y racha + sueño. Un solo
   selector de periodo manda todo. Reemplaza el historial disperso y de periodo fijo. */
export function HistorialView({ history, meta, onLogSleep, onOpenTask }: { history: AppData['history']; meta: HistMeta; onLogSleep: (date: string, mins: number) => void; onOpenTask: (taskId: string) => void }) {
  const [mode, setMode] = useState<'dia' | 'semana' | 'mes'>('semana')
  const [anchor, setAnchor] = useState(() => iso(new Date()))
  const [areaFilter, setAreaFilter] = useState<Area | 'all'>('all')
  const [epicaFilter, setEpicaFilter] = useState<string>('all')   // epicaId | '__free__' | 'all'
  const [diffFilter, setDiffFilter] = useState<string>('all')     // 'facil' | 'media' | 'dificil' | 'all'
  const today = iso(new Date())
  const diffOf = useCallback((h: AppData['history'][number]) => (h.taskId ? meta.task[h.taskId]?.difficulty : undefined), [meta])
  const D = useMemo(() => {
    const [ay, am] = anchor.split('-').map(Number); const pad = (n: number) => String(n).padStart(2, '0')
    let start: string, end: string, days: string[], label: string, isCurrent: boolean
    if (mode === 'dia') {
      start = end = anchor; days = [anchor]
      label = anchor === today ? 'hoy' : longDayOf(anchor)
      isCurrent = anchor === today
    } else if (mode === 'semana') {
      const wk = weekOfISO(anchor); start = wk[0]; end = wk[6]; days = wk
      const [sy, sm, sd] = start.split('-').map(Number); const [ey, em, ed] = end.split('-').map(Number)
      const yr = new Date().getFullYear(); const yrTag = (ey !== yr || sy !== yr) ? ` ${ey}` : ''
      label = (sm === em ? `${sd}–${ed} ${MON_ABBR[em - 1]}` : `${sd} ${MON_ABBR[sm - 1]}–${ed} ${MON_ABBR[em - 1]}`) + yrTag
      isCurrent = wk.includes(today)
    } else {
      const lastD = new Date(ay, am, 0).getDate(); start = `${ay}-${pad(am)}-01`; end = `${ay}-${pad(am)}-${pad(lastD)}`
      days = Array.from({ length: lastD }, (_, i) => `${ay}-${pad(am)}-${pad(i + 1)}`)
      label = `${MON_FULL[am - 1]} ${ay}`; isCurrent = today.slice(0, 7) === `${ay}-${pad(am)}`
    }
    // Todo el análisis es sobre tiempo PRODUCTIVO (sin sueño; el sueño se registra aparte abajo).
    const prodAll = history.filter(h => h.date >= start && h.date <= end && h.area !== 'sueno')

    // Opciones de filtro (del periodo completo, para que los chips no desaparezcan al filtrar).
    const areaAll: Partial<Record<Area, number>> = {}; const epMin: Record<string, number> = {}; const diffMin: Record<string, number> = {}; let freeMin = 0
    prodAll.forEach(h => {
      areaAll[h.area] = (areaAll[h.area] || 0) + h.dur
      if (h.epicaId) epMin[h.epicaId] = (epMin[h.epicaId] || 0) + h.dur; else freeMin += h.dur
      const df = diffOf(h); if (df) diffMin[df] = (diffMin[df] || 0) + h.dur
    })
    const areaOpts = (Object.entries(areaAll) as [Area, number][]).sort((a, b) => b[1] - a[1]).map(([a]) => ({ key: a, label: AREAS[a]?.label || a, color: AREAS[a]?.color || '#8b8379' }))
    const epicaOpts = [
      ...Object.entries(epMin).sort((a, b) => b[1] - a[1]).map(([id]) => ({ key: id, label: meta.epica[id]?.name || 'Épica', color: meta.epica[id]?.color || '#8b8379' })),
      ...(freeMin > 0 ? [{ key: '__free__', label: 'Libre / sin épica', color: '#9a9187' }] : []),
    ]
    // Dificultad: siempre las tres (para que el filtro sea visible/pedible); las sin datos se grisan.
    const diffOpts = (['facil', 'media', 'dificil'] as const).map(d => ({ key: d as string, label: DIFF_META[d].label, color: DIFF_META[d].color, min: diffMin[d] || 0 }))
    const hasTaskActivity = Object.keys(epMin).length > 0   // hay tiempo ligado a tareas de Épicas

    // Filtros combinados (AND): afectan TODO (banner, reparto, épica, actividades).
    const match = (h: AppData['history'][number]) => {
      if (areaFilter !== 'all' && h.area !== areaFilter) return false
      if (epicaFilter !== 'all') { if (epicaFilter === '__free__') { if (h.epicaId) return false } else if (h.epicaId !== epicaFilter) return false }
      if (diffFilter !== 'all' && diffOf(h) !== diffFilter) return false
      return true
    }
    const fil = prodAll.filter(match)
    const total = fil.reduce((s, h) => s + h.dur, 0)

    // Reparto por ÁREA
    const byArea: Partial<Record<Area, number>> = {}; fil.forEach(h => { byArea[h.area] = (byArea[h.area] || 0) + h.dur })
    const areaStats = (Object.entries(byArea) as [Area, number][]).sort((a, b) => b[1] - a[1]).map(([a, m]) => ({ area: a, label: AREAS[a]?.label || a, color: AREAS[a]?.color || '#8b8379', min: m, pct: total ? Math.round((m / total) * 100) : 0 }))

    // Reparto por ÉPICA (lo que pidió: tiempo por épica, no sólo por tarea)
    const byEp: Record<string, { key: string; min: number; n: number }> = {}
    fil.forEach(h => { const k = h.epicaId || '__free__'; const g = byEp[k] || (byEp[k] = { key: k, min: 0, n: 0 }); g.min += h.dur; g.n++ })
    const epicaStats = Object.values(byEp).map(g => ({
      key: g.key, min: g.min, n: g.n, pct: total ? Math.round((g.min / total) * 100) : 0,
      label: g.key === '__free__' ? 'Libre / sin épica' : (meta.epica[g.key]?.name || 'Épica'),
      color: g.key === '__free__' ? '#9a9187' : (meta.epica[g.key]?.color || '#8b8379'),
    })).sort((a, b) => b.min - a.min)

    // Actividades UNIFICADO (por nombre): junta "por tarea" y "por actividad". Marca las de Épicas
    // (taskId para abrirlas + estado completada/solo-tiempo).
    const nameG: Record<string, { name: string; total: number; n: number; areaMin: Partial<Record<Area, number>>; taskId?: string; done: boolean }> = {}
    fil.forEach(h => { const k = h.name || '—'; const g = nameG[k] || (nameG[k] = { name: k, total: 0, n: 0, areaMin: {}, done: false }); g.total += h.dur; g.n++; g.areaMin[h.area] = (g.areaMin[h.area] || 0) + h.dur; if (h.taskId) { g.taskId = g.taskId || h.taskId; g.done = g.done || h.done === true } })
    const activities = Object.values(nameG).map(g => { const dom = (Object.entries(g.areaMin) as [Area, number][]).sort((a, b) => b[1] - a[1])[0]?.[0]; return { name: g.name, total: g.total, n: g.n, color: (dom && AREAS[dom]?.color) || '#8b8379', taskId: g.taskId, done: g.done } }).sort((a, b) => b.total - a.total)

    const dominant = areaStats[0]
    const activeDays = days.filter(d => fil.some(h => h.date === d && h.dur > 0)).length
    // Racha global de trabajo hasta hoy (independiente del periodo/filtros).
    let streak = 0
    for (let i = 0; i < 120; i++) { const d = addDaysISO(today, -i); const has = history.some(h => h.date === d && h.area === 'trabajo' && h.dur > 0); if (has) streak++; else if (i === 0) continue; else break }
    const maxAct = activities.length ? activities[0].total : 1
    const maxEp = epicaStats.length ? epicaStats[0].min : 1
    const filtered = areaFilter !== 'all' || epicaFilter !== 'all' || diffFilter !== 'all'
    const filterLabel = [
      areaFilter !== 'all' ? (AREAS[areaFilter as Area]?.label || areaFilter) : null,
      epicaFilter !== 'all' ? (epicaFilter === '__free__' ? 'libre' : (meta.epica[epicaFilter]?.name || 'épica')) : null,
      diffFilter !== 'all' ? DIFF_META[diffFilter]?.label : null,
    ].filter(Boolean).join(' · ')
    return { label, isCurrent, total, areaStats, epicaStats, activities, dominant, activeDays, nDays: days.length, days, streak, maxAct, maxEp, areaOpts, epicaOpts, diffOpts, hasTaskActivity, filtered, filterLabel }
  }, [history, mode, anchor, areaFilter, epicaFilter, diffFilter, meta, diffOf, today])

  // Sueño (noche anterior) vs. cuánto trabajaste al día siguiente — mismo historial que ya se
  // registra, nunca se habían cruzado. Compara el promedio de trabajo en días con sueño arriba vs.
  // abajo de tu propio promedio del periodo (no un umbral inventado).
  const sleepPerf = useMemo(() => {
    const rows = D.days.map(d => {
      const prev = addDaysISO(d, -1)
      const sleepMin = history.filter(h => h.date === prev && h.area === 'sueno').reduce((s, h) => s + h.dur, 0)
      const workMin = history.filter(h => h.date === d && h.area === 'trabajo').reduce((s, h) => s + h.dur, 0)
      return { d, sleepMin, workMin }
    }).filter(r => r.sleepMin > 0)
    if (rows.length < 3) return null
    const avgS = rows.reduce((s, r) => s + r.sleepMin, 0) / rows.length
    const avgWork = (arr: typeof rows) => arr.length ? arr.reduce((s, r) => s + r.workMin, 0) / arr.length : 0
    const low = rows.filter(r => r.sleepMin < avgS), high = rows.filter(r => r.sleepMin >= avgS)
    return { avgS, lowWork: avgWork(low), highWork: avgWork(high), lowN: low.length, highN: high.length }
  }, [D.days, history])

  const move = (dir: 1 | -1) => {
    const [ay, am] = anchor.split('-').map(Number)
    if (mode === 'dia') setAnchor(a => addDaysISO(a, dir))
    else if (mode === 'semana') setAnchor(a => addDaysISO(a, dir * 7))
    else { let y = ay, m = am + dir; if (m < 1) { m = 12; y-- } if (m > 12) { m = 1; y++ } setAnchor(`${y}-${String(m).padStart(2, '0')}-01`) }
  }
  const clearFilters = () => { setAreaFilter('all'); setEpicaFilter('all'); setDiffFilter('all') }
  const periodWord = mode === 'dia' ? 'el día' : mode === 'semana' ? 'la semana' : 'el mes'
  const resetWord = mode === 'dia' ? 'Hoy' : mode === 'semana' ? 'Esta semana' : 'Este mes'
  const card2: CSSProperties = { background: '#fff', border: '1px solid #ece3d5', borderRadius: 24, padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }
  const modeBtn = (on: boolean): CSSProperties => ({ cursor: 'pointer', border: 'none', background: on ? '#faf7f1' : 'transparent', color: on ? '#1c1a17' : '#6b645b', borderRadius: 999, padding: '7px 15px', fontSize: 13, fontWeight: 600 })
  const navBtn: CSSProperties = { width: 36, height: 36, border: '1px solid #e2d9cb', background: '#fff', borderRadius: 10, color: '#a49b90', cursor: 'pointer', fontSize: 16 }
  const filterChip = (on: boolean, color: string): CSSProperties => ({ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, border: `1px solid ${on ? color : '#e2d9cb'}`, background: on ? color + '22' : '#faf7f1', color: on ? '#1c1a17' : '#6b645b', borderRadius: 999, padding: '6px 12px', fontSize: 12.5, fontWeight: 600 })
  const rowLbl: CSSProperties = { fontSize: 11, letterSpacing: '.08em', textTransform: 'uppercase', color: '#a49b90', width: 62, flexShrink: 0, paddingTop: 7 }

  return (
    <div style={{ width: '100%', maxWidth: 1180, display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Banner resumen del periodo */}
      <div style={{ background: '#1c1a17', borderRadius: 24, padding: '22px 26px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ ...LBL, color: '#a49b90' }}>{periodWord} en una línea{D.filtered ? <span style={{ color: '#e7c56b', textTransform: 'none', letterSpacing: 0 }}> · filtrado: {D.filterLabel}</span> : ''}</span>
        <span style={{ fontFamily: SERIF, fontSize: 22, lineHeight: 1.4, color: '#faf7f1' }}>
          {D.total ? <>Registraste {hm(D.total)} en {D.label}{D.dominant ? <>, sobre todo en <span style={{ color: '#e7c56b' }}>{D.dominant.label.toLowerCase()}</span> ({D.dominant.pct}%)</> : ''}. </> : <>Sin actividad{D.filtered ? ' con esos filtros' : ' registrada'} en {D.label}. </>}
          {D.streak > 0 ? <><span style={{ color: '#e7c56b' }}>{D.streak}</span> {D.streak === 1 ? 'día' : 'días'} seguidos trabajando.</> : 'Aún sin racha.'}
        </span>
      </div>

      {/* Selector de periodo + filtros (área · épica · dificultad) que afectan TODO el historial */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 4, background: '#e7dfd2', padding: 4, borderRadius: 999 }}>
            {(['dia', 'semana', 'mes'] as const).map(m => <button key={m} onClick={() => setMode(m)} style={modeBtn(mode === m)}>{m === 'dia' ? 'Día' : m === 'semana' ? 'Semana' : 'Mes'}</button>)}
          </div>
          <button onClick={() => move(-1)} title="Anterior" style={navBtn}>‹</button>
          <span style={{ fontFamily: SERIF, fontSize: 22, textTransform: 'capitalize', minWidth: 130, textAlign: 'center' }}>{D.label}</span>
          <button onClick={() => move(1)} title="Siguiente" style={navBtn}>›</button>
          {!D.isCurrent && <button onClick={() => setAnchor(today)} style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '8px 14px', fontSize: 13, color: '#8a4b28', cursor: 'pointer' }}>{resetWord}</button>}
          <span style={{ flex: 1 }} />
          {mode !== 'dia' && <span style={{ fontSize: 13.5, color: '#6b645b' }}>{D.activeDays} de {D.nDays} días con actividad</span>}
        </div>
        {/* Filas de filtros: cada una aparece sólo si hay más de una opción */}
        {(D.areaOpts.length > 1 || D.epicaOpts.length > 1 || D.hasTaskActivity) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, background: '#fff', border: '1px solid #ece3d5', borderRadius: 18, padding: '14px 16px' }}>
            {D.areaOpts.length > 1 && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <span style={rowLbl}>Área</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button onClick={() => setAreaFilter('all')} style={filterChip(areaFilter === 'all', '#1c1a17')}>Todas</button>
                  {D.areaOpts.map(a => <button key={a.key} onClick={() => setAreaFilter(areaFilter === a.key ? 'all' : a.key)} style={filterChip(areaFilter === a.key, a.color)}><span style={{ width: 8, height: 8, borderRadius: 999, background: a.color, display: 'block' }} />{a.label}</button>)}
                </div>
              </div>
            )}
            {D.epicaOpts.length > 1 && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <span style={rowLbl}>Épica</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button onClick={() => setEpicaFilter('all')} style={filterChip(epicaFilter === 'all', '#1c1a17')}>Todas</button>
                  {D.epicaOpts.map(e => <button key={e.key} onClick={() => setEpicaFilter(epicaFilter === e.key ? 'all' : e.key)} style={filterChip(epicaFilter === e.key, e.color)}><span style={{ width: 8, height: 8, borderRadius: 999, background: e.color, display: 'block' }} />{e.label}</button>)}
                </div>
              </div>
            )}
            {D.hasTaskActivity && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <span style={rowLbl}>Dificultad</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button onClick={() => setDiffFilter('all')} style={filterChip(diffFilter === 'all', '#1c1a17')}>Todas</button>
                  {D.diffOpts.map(d => d.min > 0
                    ? <button key={d.key} onClick={() => setDiffFilter(diffFilter === d.key ? 'all' : d.key)} style={filterChip(diffFilter === d.key, d.color)}><span style={{ width: 8, height: 8, borderRadius: 999, background: d.color, display: 'block' }} />{d.label}</button>
                    : <span key={d.key} title="Sin tareas de esta dificultad en el periodo" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px dashed #e2d9cb', background: 'transparent', color: '#c3bbae', borderRadius: 999, padding: '6px 12px', fontSize: 12.5, fontWeight: 600 }}><span style={{ width: 8, height: 8, borderRadius: 999, background: '#e2d9cb', display: 'block' }} />{d.label}</span>)}
                  {D.diffOpts.every(d => d.min === 0) && <span style={{ fontSize: 12, color: '#a49b90', marginLeft: 4 }}>· asigna dificultad en Épicas para usar este filtro</span>}
                </div>
              </div>
            )}
            {D.filtered && <button onClick={clearFilters} style={{ alignSelf: 'flex-start', border: 'none', background: 'transparent', color: '#8a4b28', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', padding: '2px 0' }}>✕ limpiar filtros</button>}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        {/* Columna izquierda: reparto por área + por épica + racha */}
        <div style={{ flex: '1 1 300px', minWidth: 280, display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Reparto por área (toca una barra para filtrar por esa área) */}
        <div style={card2}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontFamily: SERIF, fontSize: 22 }}>Por área</span>
            <span style={{ fontSize: 12.5, color: '#a49b90' }}>{hm(D.total)}</span>
          </div>
          {D.areaStats.length ? D.areaStats.map((s, i) => (
            <div key={i} onClick={() => setAreaFilter(areaFilter === s.area ? 'all' : s.area)} title="Filtrar por esta área" style={{ display: 'flex', flexDirection: 'column', gap: 6, cursor: 'pointer' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 14.5 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ width: 9, height: 9, borderRadius: 999, background: s.color, display: 'block' }} />{s.label}</span>
                <span style={{ color: '#6b645b' }}>{hm(s.min)} · {s.pct}%</span>
              </div>
              <div style={{ height: 8, background: '#f0e8da', borderRadius: 999, overflow: 'hidden' }}><div style={{ width: `${Math.max(2, s.pct)}%`, height: '100%', background: s.color, borderRadius: 999 }} /></div>
            </div>
          )) : <span style={{ fontSize: 13.5, color: '#a49b90' }}>Sin datos en {periodWord}.</span>}
        </div>

        {/* Reparto por ÉPICA (toca para filtrar por esa épica) */}
        <div style={card2}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontFamily: SERIF, fontSize: 22 }}>Por épica</span>
            <span style={{ fontSize: 12.5, color: '#a49b90' }}>tiempo dedicado a cada épica</span>
          </div>
          {D.epicaStats.length ? D.epicaStats.map((s, i) => (
            <div key={i} onClick={() => setEpicaFilter(epicaFilter === s.key ? 'all' : s.key)} title="Filtrar por esta épica" style={{ display: 'flex', flexDirection: 'column', gap: 6, cursor: 'pointer' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, fontSize: 14.5 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}><span style={{ width: 9, height: 9, borderRadius: 999, background: s.color, display: 'block', flexShrink: 0 }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.label}</span></span>
                <span style={{ color: '#6b645b', flexShrink: 0 }}>{hm(s.min)} · {s.pct}%</span>
              </div>
              <div style={{ height: 8, background: '#f0e8da', borderRadius: 999, overflow: 'hidden' }}><div style={{ width: `${Math.max(2, (s.min / D.maxEp) * 100)}%`, height: '100%', background: s.color, borderRadius: 999 }} /></div>
            </div>
          )) : <span style={{ fontSize: 13.5, color: '#a49b90' }}>Sin actividad de épicas en {periodWord}.</span>}
        </div>

        {/* Racha */}
        <div style={card2}>
          <span style={{ fontFamily: SERIF, fontSize: 22 }}>Racha</span>
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontFamily: SERIF, fontSize: 36, lineHeight: 1, color: D.streak > 0 ? '#8a4b28' : '#a49b90' }}>{D.streak || '—'}</span>
              <span style={{ fontSize: 12, color: '#a49b90' }}>{D.streak === 1 ? 'día seguido' : 'días seguidos'} trabajando</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontFamily: SERIF, fontSize: 36, lineHeight: 1, color: '#1c1a17' }}>{D.activeDays}<span style={{ fontSize: 20, color: '#a49b90' }}>/{D.nDays}</span></span>
              <span style={{ fontSize: 12, color: '#a49b90' }}>días con actividad</span>
            </div>
          </div>
          <div style={{ borderTop: '1px solid #eee6da', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ ...LBL }}>registrar cuánto dormiste</span>
            <SleepLogger onLog={onLogSleep} />
          </div>
          {sleepPerf && (
            <div style={{ borderTop: '1px solid #eee6da', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ ...LBL }}>sueño vs. cuánto trabajaste al día siguiente</span>
              <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontFamily: SERIF, fontSize: 26, lineHeight: 1, color: '#8a4b28' }}>{hm(Math.round(sleepPerf.highWork))}</span>
                  <span style={{ fontSize: 11.5, color: '#a49b90' }}>tras dormir bien ({sleepPerf.highN}d)</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontFamily: SERIF, fontSize: 26, lineHeight: 1, color: '#a49b90' }}>{hm(Math.round(sleepPerf.lowWork))}</span>
                  <span style={{ fontSize: 11.5, color: '#a49b90' }}>tras dormir poco ({sleepPerf.lowN}d)</span>
                </div>
              </div>
              <span style={{ fontSize: 12, color: '#6b645b' }}>{sleepPerf.highWork > sleepPerf.lowWork ? `Duermes bien → trabajas ~${hm(Math.round(sleepPerf.highWork - sleepPerf.lowWork))} más al día siguiente.` : 'Con tus datos hasta ahora no se nota una diferencia clara.'}</span>
            </div>
          )}
        </div>
        </div>

        {/* Columna derecha: Actividades (junta "por tarea" y "por actividad") */}
        <div style={{ flex: '1.3 1 340px', minWidth: 300 }}>
          <div style={card2}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontFamily: SERIF, fontSize: 22 }}>Actividades</span>
              <span style={{ fontSize: 12.5, color: '#a49b90' }}>tiempo por actividad · toca una tarea de Épicas para abrirla</span>
            </div>
            {D.activities.length ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {D.activities.map((a, i) => { const clickable = !!a.taskId; return (
                  <div key={i} onClick={clickable ? () => onOpenTask(a.taskId!) : undefined} title={clickable ? 'Abrir la tarea' : undefined} style={{ display: 'flex', flexDirection: 'column', gap: 5, cursor: clickable ? 'pointer' : 'default' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 14.5 }}>
                      <span style={{ width: 9, height: 9, borderRadius: 999, background: a.color, display: 'block', flexShrink: 0, marginTop: 5 }} />
                      <span style={{ flex: 1, minWidth: 0, lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', wordBreak: 'break-word' }}>{a.name}</span>
                      {a.taskId && <span style={{ fontSize: 11, fontWeight: 700, color: a.done ? '#4f6238' : '#8a4b28', flexShrink: 0, whiteSpace: 'nowrap' }}>{a.done ? 'completada' : 'solo tiempo'}</span>}
                      <span style={{ fontSize: 11.5, color: '#a49b90', flexShrink: 0 }}>{a.n}×</span>
                      <span style={{ fontWeight: 600, flexShrink: 0, fontVariantNumeric: 'tabular-nums', minWidth: 58, textAlign: 'right' }}>{hm(a.total)}</span>
                    </div>
                    <div style={{ height: 6, background: '#f0e8da', borderRadius: 999, overflow: 'hidden', marginLeft: 19 }}><div style={{ width: `${Math.max(2, (a.total / D.maxAct) * 100)}%`, height: '100%', background: a.color, borderRadius: 999 }} /></div>
                  </div>
                ) })}
              </div>
            ) : <span style={{ fontSize: 13.5, color: '#a49b90' }}>Sin actividad{D.filtered ? ' con esos filtros' : ` registrada en ${periodWord}`}.</span>}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Registrar cuánto dormiste una noche (alimenta racha y deuda de sueño). */
export function SleepLogger({ onLog }: { onLog: (date: string, mins: number) => void }) {
  const [h, setH] = useState('')
  const [date, setDate] = useState(addDaysISO(iso(new Date()), -1))
  const field: CSSProperties = { background: '#faf7f1', border: '1px solid #e2d9cb', borderRadius: 999, padding: '7px 11px', fontSize: 13, color: '#1c1a17', boxSizing: 'border-box' }
  const submit = () => { const hrs = parseFloat(h.replace(',', '.')); if (!isNaN(hrs) && hrs >= 0 && hrs <= 24) { onLog(date, Math.round(hrs * 60)); setH('') } }
  return (
    <div style={{ borderTop: '1px solid #ebe3d6', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={{ ...LBL }}>registrar cuánto dormiste</span>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <input type="date" value={date} onChange={e => setDate(e.target.value)} style={{ ...field, fontVariantNumeric: 'tabular-nums' }} />
        <input type="number" min={0} max={24} step={0.25} value={h} placeholder="horas" onChange={e => setH(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') submit() }} style={{ ...field, width: 84 }} />
        <span style={{ fontSize: 13, color: '#a49b90' }}>h</span>
        <button onClick={submit} style={{ background: '#1c1a17', color: '#faf7f1', border: 'none', borderRadius: 999, padding: '7px 14px', fontSize: 13, fontWeight: 500, cursor: 'pointer' }}>Registrar</button>
      </div>
    </div>
  )
}
