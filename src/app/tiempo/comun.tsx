'use client'

/* Piezas compartidas de la sección Tiempo: fechas y días, estimados por tarea, avisos (beep/notify),
   estilos base (SERIF, card, LBL) y átomos de interfaz (Collapsible, QuickStart, íconos de prioridad…). */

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


// Paleta para el color auto-asignado de un Feature nuevo (misma paleta que EpicasDashboard).
export const FEATURE_COLORS = ['#C2933A', '#3E8E8E', '#2E5A9E', '#7A6FB0', '#5B6B86', '#B07A56']

export const TASK_STATUSES = ['Por hacer', 'En curso', 'Esperando', 'Terminada']
export const PRIOS = ['alta', 'media', 'baja'] as const
export const DIFFS = ['facil', 'media', 'dificil'] as const
export const PRIO_TONE: Record<string, string> = { alta: '#B0522E', media: '#A87A2C', baja: '#5B6B86' }
export type Filters = { epica: string | null; prio: Set<string>; diff: Set<string>; estado: Set<string> }

export const TS_KEY = KEY + '.ts'
// Minutos transcurridos de una sesión, tolerando cruce de medianoche (now se reinicia
// a minutos-del-día). Si la resta es fuertemente negativa (cruzó medianoche), +1440.
export const elapsedMin = (start: number, nowMin: number) => { let d = nowMin - start; if (d < -1) d += 1440; return d }
// Minutos transcurridos contando pausas: acumulado + segmento en curso (0 si está en pausa). Si la
// sesión trae `segAt` (ms), el segmento se mide con el RELOJ REAL — así una sesión que cruza medianoche
// o que se quedó corriendo >24h ya no da minutos erróneos (el modelo por minutos-del-día se envolvía).
export const sessionElapsed = (s: { start: number; pausedAccum?: number; pausedAt?: number; segAt?: number }, nowMin: number) => {
  const banked = s.pausedAccum || 0
  if (s.pausedAt != null) return banked
  if (s.segAt != null) return banked + Math.max(0, (Date.now() - s.segAt) / 60000)
  return banked + Math.max(0, elapsedMin(s.start, nowMin))
}
export const SERIF = 'var(--tiempo-serif), Georgia, serif'
// Luminancia de un color hex → elige texto claro/oscuro para etiquetas dentro de la barra.
export const lum = (hex: string) => { const h = hex.replace('#', ''); if (h.length < 6) return 1; const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16); return (0.299 * r + 0.587 * g + 0.114 * b) / 255 }
export const textOn = (hex: string) => lum(hex) > 0.62 ? '#4c4741' : '#faf7f1'
// Beep corto con WebAudio (sin assets); silencioso si el navegador lo bloquea.
export function beep() {
  try {
    const AC: typeof AudioContext | undefined = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    const ctx = new AC(); ctx.resume?.()
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.connect(g); g.connect(ctx.destination); o.type = 'sine'; o.frequency.value = 880
    g.gain.setValueAtTime(0.0001, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.55)
    o.start(); o.stop(ctx.currentTime + 0.55); o.onended = () => ctx.close()
  } catch {}
}
// Notificación del navegador (si el usuario dio permiso). No hace nada si no.
export function notify(title: string, body: string) {
  try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification(title, { body, icon: '/icon.png' }) } catch {}
}
export const card = (gap: number): CSSProperties => ({ background: '#faf7f1', border: '1px solid #e7dfd2', borderRadius: 28, padding: 32, display: 'flex', flexDirection: 'column', gap })
export const LBL: CSSProperties = { fontSize: 12, letterSpacing: '.12em', textTransform: 'uppercase', color: '#a49b90', fontWeight: 600 }

/** Tarea de hoy sacada de Épicas (plan === hoy o recurrente diaria). */
export type TodayTask = { epicaId: string; epicaName: string; color: string; task: EpicaTask; recurring?: boolean }
/** ¿la tarea recurrente aplica HOY? (soporta "cada día"; semanal/mensual usan plan). */
export function recurringDueToday(t: EpicaTask, today: string): boolean {
  if (!t.repeat || t.status === 'Archivada') return false
  if (t.repeatDone?.includes(today)) return false
  if (t.repeatUntil && today > t.repeatUntil) return false
  return t.repeat.unit === 'dia'
}
/** Reunión del calendario, en minutos desde medianoche + fecha local 'YYYY-MM-DD'. */
export type Meeting = { id: string; name: string; start: number; dur: number; date: string; location?: string; description?: string; htmlLink?: string; hangoutLink?: string }

export const durByDiff = (t?: EpicaTask) => t?.difficulty === 'facil' ? 30 : t?.difficulty === 'dificil' ? 120 : 60
// Duración inicial al arrastrar una tarea al calendario: TU estimado propio (estMin) si lo pusiste;
// si no, el default por dificultad (ajustado por `calFactor`, tu calibración real-vs-estimado —
// mismo factor que ya usa Épicas, ver core.tsx); si tampoco, 15 min.
export const estDurOf = (t?: EpicaTask, calFactor = 1) => (t && typeof t.estMin === 'number' && t.estMin > 0) ? t.estMin : (t?.difficulty ? Math.round(durByDiff(t) * calFactor) : 15)
// ── Sesiones por día (dayPlans) desde Tiempo ──
export const dayPlansOfT = (t?: EpicaTask) => (t && Array.isArray(t.dayPlans)) ? t.dayPlans : []
// ¿La tarea está agendada ese día? (su plan es ese día O tiene un "Día de trabajo" ese día).
export const taskOnDay = (t: EpicaTask, day: string) => t.plan === day || dayPlansOfT(t).some(d => d.day === day)
// ¿Marcaste ese "Día de trabajo" como hecho (◐)? Entonces no sale "por agendar" ese día.
export const dayPlanDoneT = (t: EpicaTask, day: string) => !!dayPlansOfT(t).find(d => d.day === day)?.done
// Duración al arrastrar en un día concreto: el estimado de ESE día (dayPlan) si existe; si no, el
// general (ambos ajustables por `calFactor`, opcional — ver estDurOf).
export const estDurForDay = (t: EpicaTask | undefined, day: string, calFactor = 1) => { const dp = dayPlansOfT(t).find(d => d.day === day); if (dp && typeof dp.estMin === 'number' && dp.estMin > 0) return dp.estMin; if (dp?.difficulty && !(t && typeof t.estMin === 'number' && t.estMin > 0)) return Math.round(durByDiff({ difficulty: dp.difficulty } as EpicaTask) * calFactor); return estDurOf(t, calFactor) }
export const isDateStr = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s)
// Al marcar terminada, la fecha de término es la fecha en que se IBA A HACER (plan) si existe;
// si no, el día que se pasa (hoy/día visto). Así "terminó" queda en la fecha que decía "hacer".
export const doneDayFor = (task: EpicaTask, fallback: string) => isDateStr(task.plan) ? task.plan! : fallback

// Helpers de fecha local (sin UTC) para el selector de día.
export const addDaysISO = (s: string, n: number) => { const [y, m, d] = s.split('-').map(Number); return iso(new Date(y, m - 1, d + n)) }
export const weekOfISO = (s: string) => { const [y, m, d] = s.split('-').map(Number); const dow = (new Date(y, m - 1, d).getDay() + 6) % 7; const mon = addDaysISO(s, -dow); return Array.from({ length: 7 }, (_, i) => addDaysISO(mon, i)) }
export const DOW_LETTER = ['D', 'L', 'M', 'X', 'J', 'V', 'S']
export const dowLetterOf = (s: string) => { const [y, m, d] = s.split('-').map(Number); return DOW_LETTER[new Date(y, m - 1, d).getDay()] }
export const longDayOf = (s: string) => { const [y, m, d] = s.split('-').map(Number); const dt = new Date(y, m - 1, d); const dn = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']; const mn = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']; return `${dn[dt.getDay()]} ${d} de ${mn[m - 1]}` }
export const mondayOfISO = (s: string) => weekOfISO(s)[0]
export const dayIdxMon = (s: string) => { const [y, m, d] = s.split('-').map(Number); return (new Date(y, m - 1, d).getDay() + 6) % 7 }  // 0=Lun…6=Dom

export function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}>
      <span style={{ color: '#6b645b' }}>{label}</span>
      <span style={{ fontWeight: 600 }}>{value}</span>
    </div>
  )
}
export function Legend({ c, children }: { c: string; children: React.ReactNode }) {
  return <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}><span style={{ width: 9, height: 9, borderRadius: 3, background: c, display: 'block' }} />{children}</span>
}

/* Empezar algo GENERAL al instante (revisar cosas, tareas sueltas sin épica): nombre opcional + ▶. */
export function QuickStart({ onStart }: { onStart: (name: string) => void }) {
  const [name, setName] = useState('')
  const go = () => { onStart(name); setName('') }
  return (
    <div style={{ border: '1px solid #ece3d5', background: '#fff', borderRadius: 16, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={{ fontSize: 10.5, letterSpacing: '.12em', textTransform: 'uppercase', color: '#a49b90' }}>empezar algo ahora · sin tarea</span>
      <div style={{ display: 'flex', gap: 8 }}>
        <input value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') go() }} placeholder="¿Qué estás haciendo? (revisar cosas, general…)" style={{ flex: 1, minWidth: 0, background: '#faf7f1', border: '1px solid #e2d9cb', borderRadius: 10, padding: '10px 12px', fontSize: 14, color: '#1c1a17', outline: 'none' }} />
        <button onClick={go} title="Empezar un cronómetro libre ahora" style={{ border: 'none', background: '#1c1a17', color: '#faf7f1', borderRadius: 10, padding: '10px 16px', fontSize: 13.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>▶ Empezar</button>
      </div>
    </div>
  )
}

export const dtBtn: CSSProperties = { border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '5px 11px', fontSize: 12.5, color: '#6b645b', cursor: 'pointer', flexShrink: 0, whiteSpace: 'nowrap' }

export const planBtn: CSSProperties = { border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 13, color: '#8b8379', width: 22, height: 22, borderRadius: 6, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }
export const weekNav: CSSProperties = { border: '1px solid #e7dfd2', background: '#faf7f1', borderRadius: 999, width: 32, height: 36, fontSize: 18, color: '#6b645b', cursor: 'pointer', flexShrink: 0, lineHeight: 1 }
// Botón cómodo para la barra de acciones flotante de tarjetas cortas (más grande = fácil de tocar).
export const actBtn: CSSProperties = { border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 8, minWidth: 30, height: 30, padding: '0 8px', fontSize: 14, color: '#6b645b', cursor: 'pointer', lineHeight: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap' }

/** Editor rápido de una tarea de hoy (rename, dificultad, marcar hecha, quitar de hoy). */
export function Tag({ c, bg, children }: { c: string; bg: string; children: React.ReactNode }) {
  return <span style={{ fontSize: 11, fontWeight: 600, color: c, background: bg, borderRadius: 999, padding: '2px 9px', textTransform: 'capitalize' }}>{children}</span>
}
export function NLbl({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 7, marginTop: 4 }}>{children}</div>
}
export function Collapsible({ title, count, defaultOpen, children }: { title: string; count?: string; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(!!defaultOpen)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: open ? 8 : 0, borderTop: '1px solid #eee6da', paddingTop: 10 }}>
      <button onClick={() => setOpen(o => !o)} style={{ display: 'flex', alignItems: 'center', gap: 8, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, width: '100%' }}>
        <span style={{ display: 'inline-block', transform: open ? 'rotate(90deg)' : 'none', transition: 'transform .15s', color: '#a49b90', fontSize: 12 }}>▸</span>
        <span style={{ ...LBL, letterSpacing: '.1em' }}>{title}</span>
        {count && <span style={{ fontSize: 12, color: '#a49b90' }}>{count}</span>}
      </button>
      {open && children}
    </div>
  )
}
export function PrioIcon({ p, on }: { p: string; on: boolean }) {
  const c = on ? PRIO_TONE[p] : '#a49b90'
  return <span style={{ display: 'inline-flex', alignItems: 'flex-end', gap: 2, height: 14 }}>{[6, 10, 14].map((h, i) => <span key={i} style={{ width: 3, height: h, background: c, borderRadius: 1, display: 'block' }} />)}</span>
}
export function DiffIcon({ n }: { n: number }) {
  return <span style={{ display: 'inline-flex', gap: 3, height: 14, alignItems: 'center' }}>{[0, 1, 2].map(i => <span key={i} style={{ width: 6, height: 6, borderRadius: 999, background: i < n ? '#B0522E' : '#d8cfc0', display: 'block' }} />)}</span>
}
