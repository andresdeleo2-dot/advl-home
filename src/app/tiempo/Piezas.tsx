'use client'

/* Piezas de la vista Hoy y del modo foco: lista de tareas del día, filtros, juntas, tabla del día,
   agendar a una hora y subtareas/enlaces/comentarios en foco. */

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
import { DIFFS, Filters, LBL, Meeting, PRIOS, PRIO_TONE, TASK_STATUSES, Tag, TodayTask, durByDiff } from './comun'

/* Panel de subtareas del Modo foco: marca las hechas y agrega nuevas sin salir del foco.
   Se muestra aunque la tarea aún no tenga subtareas (invita a dividirla en pasos). */
export function FocusSubtasks({ subs, done, onToggle, onAdd, onMove }: { subs: EpicaSubtask[]; done: number; onToggle: (key: string) => void; onAdd: (text: string) => void; onMove?: (key: string, dir: -1 | 1) => void }) {
  const [txt, setTxt] = useState('')
  const add = () => { const t = txt.trim(); if (!t) return; onAdd(t); setTxt('') }
  // Pendientes arriba (reordenables), terminadas al fondo.
  const pend = subs.filter(s => !s.done)
  const doneL = subs.filter(s => s.done)
  const canMove = !!onMove && pend.length > 1
  const arrowBtn: CSSProperties = { border: 'none', background: 'transparent', color: '#a49b90', cursor: 'pointer', fontSize: 9, lineHeight: 1, padding: '1px 3px' }
  const row = (sub: EpicaSubtask, arrows: { up: boolean; down: boolean } | null) => { const key = sub.id || sub.t; return (
    <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 4px', width: '100%' }}>
      <button onClick={() => onToggle(key)} title={sub.done ? 'desmarcar' : 'marcar hecha'} style={{ flexShrink: 0, width: 21, height: 21, borderRadius: 6, border: sub.done ? 'none' : '1.5px solid #5a534a', background: sub.done ? '#6f8256' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0f0d0a', cursor: 'pointer' }}>{sub.done && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2"><path d="M20 6 9 17l-5-5" /></svg>}</button>
      <span onClick={() => onToggle(key)} style={{ flex: 1, fontSize: 15, color: sub.done ? '#7d766c' : '#faf7f1', textDecoration: sub.done ? 'line-through' : 'none', cursor: 'pointer' }}>{sub.t || 'Subtarea'}</span>
      {arrows && (
        <span style={{ display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
          <button onClick={() => onMove!(key, -1)} disabled={arrows.up} aria-label="Subir" title="Subir" style={{ ...arrowBtn, opacity: arrows.up ? 0.3 : 1, cursor: arrows.up ? 'default' : 'pointer' }}>▲</button>
          <button onClick={() => onMove!(key, 1)} disabled={arrows.down} aria-label="Bajar" title="Bajar" style={{ ...arrowBtn, opacity: arrows.down ? 0.3 : 1, cursor: arrows.down ? 'default' : 'pointer' }}>▼</button>
        </span>
      )}
    </div>
  ) }
  return (
    <div style={{ width: 'min(520px, 92vw)', maxHeight: '34vh', overflowY: 'auto', background: 'rgba(255,255,255,0.04)', border: '1px solid #33302a', borderRadius: 18, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
        <span style={{ fontSize: 11, letterSpacing: '.12em', textTransform: 'uppercase', color: '#a49b90' }}>subtareas</span>
        {subs.length > 0 && <span style={{ fontSize: 12, color: done === subs.length ? '#a9c48c' : '#cdc4b8' }}>{done}/{subs.length} hechas</span>}
      </div>
      {subs.length === 0 && <span style={{ fontSize: 13.5, color: '#8b8379', padding: '0 4px 8px', lineHeight: 1.4 }}>Divide esta tarea en pasos para ir marcando qué haces.</span>}
      {pend.map((sub, k) => row(sub, canMove ? { up: k === 0, down: k === pend.length - 1 } : null))}
      {doneL.map(sub => row(sub, null))}
      <div style={{ display: 'flex', gap: 8, marginTop: 8, borderTop: '1px solid #2a2620', paddingTop: 10 }}>
        <input value={txt} onChange={e => setTxt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }} placeholder="+ agregar subtarea" style={{ flex: 1, minWidth: 0, background: 'rgba(0,0,0,0.25)', border: '1px solid #3a352e', borderRadius: 10, padding: '9px 12px', fontSize: 14, color: '#faf7f1', outline: 'none' }} />
        {txt.trim() && <button onClick={add} style={{ border: 'none', background: '#faf7f1', color: '#1c1a17', borderRadius: 10, padding: '9px 16px', fontSize: 13.5, fontWeight: 600, cursor: 'pointer', flexShrink: 0 }}>Agregar</button>}
      </div>
    </div>
  )
}

/* Fechas, enlaces y comentarios de la tarea en foco: editar sin salir del foco. */
export function FocusExtras({ due, plan, links, comentarios, onPatch, onAddLink, onAddComment }: { due: string; plan: string; links: EpicaTaskLink[]; comentarios: EpicaTaskComment[]; onPatch: (patch: Partial<EpicaTask>) => void; onAddLink: (label: string, url: string) => void; onAddComment: (text: string) => void }) {
  const [showLinkAdd, setShowLinkAdd] = useState(false)
  const [nlLabel, setNlLabel] = useState(''); const [nlUrl, setNlUrl] = useState('')
  const [comment, setComment] = useState('')
  const addLink = () => { if (!nlUrl.trim() && !nlLabel.trim()) return; onAddLink(nlLabel, nlUrl); setNlLabel(''); setNlUrl(''); setShowLinkAdd(false) }
  const addComment = () => { const t = comment.trim(); if (!t) return; onAddComment(t); setComment('') }
  const field: CSSProperties = { minWidth: 0, background: 'rgba(0,0,0,0.25)', border: '1px solid #3a352e', borderRadius: 10, padding: '9px 12px', fontSize: 14, color: '#faf7f1', outline: 'none' }
  const addBtn: CSSProperties = { border: 'none', background: '#faf7f1', color: '#1c1a17', borderRadius: 10, padding: '9px 16px', fontSize: 13.5, fontWeight: 600, cursor: 'pointer', flexShrink: 0 }
  const secLbl: CSSProperties = { fontSize: 11, letterSpacing: '.12em', textTransform: 'uppercase', color: '#a49b90' }
  return (
    <div style={{ width: 'min(520px, 92vw)', maxHeight: '38vh', overflowY: 'auto', background: 'rgba(255,255,255,0.04)', border: '1px solid #33302a', borderRadius: 18, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 14, marginTop: 4 }}>
      {/* Fechas: cuándo se hace (plan) y cuándo se termina (vence) — editables aquí mismo */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        <span style={secLbl}>fechas</span>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 130 }}>
            <span style={{ fontSize: 12, color: '#a49b90' }}>Hacer (plan)</span>
            <input type="date" value={plan} onChange={e => onPatch({ plan: e.target.value })} style={{ ...field, colorScheme: 'dark' }} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 130 }}>
            <span style={{ fontSize: 12, color: '#a49b90' }}>Vence (se termina)</span>
            <input type="date" value={due} onChange={e => onPatch({ due: e.target.value })} style={{ ...field, colorScheme: 'dark' }} />
          </label>
        </div>
      </div>

      {/* Enlaces */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={secLbl}>enlaces</span>
          <button onClick={() => setShowLinkAdd(v => !v)} style={{ border: '1px solid #4a443c', background: 'transparent', color: '#cdc4b8', borderRadius: 999, padding: '3px 10px', fontSize: 12, cursor: 'pointer' }}>{showLinkAdd ? 'cancelar' : '+ link'}</button>
        </div>
        {links.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
            {links.map((l, i) => (
              <a key={i} href={safeUrl(l.url)} target={linkTarget(l.url)} rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none', fontSize: 13, fontWeight: 500, color: '#E7C56B', background: 'rgba(231,197,107,0.10)', border: '1px solid #4a443c', borderRadius: 999, padding: '6px 12px', maxWidth: '100%' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{isObsidianUrl(l.url) ? '📓' : '🔗'} {l.label || l.url}</span>
              </a>
            ))}
          </div>
        )}
        {links.length === 0 && !showLinkAdd && <span style={{ fontSize: 13, color: '#8b8379' }}>Sin enlaces. Agrega uno con “+ link”.</span>}
        {showLinkAdd && (
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
            <input value={nlLabel} onChange={e => setNlLabel(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addLink() }} placeholder="Etiqueta" style={{ ...field, flex: '0 0 120px', width: 120 }} />
            <input value={nlUrl} onChange={e => setNlUrl(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addLink() }} placeholder="https://…" style={{ ...field, flex: 1 }} />
            <button onClick={addLink} style={addBtn}>Agregar</button>
          </div>
        )}
      </div>

      {/* Comentarios */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid #2a2620', paddingTop: 12 }}>
        <span style={secLbl}>comentarios</span>
        {comentarios.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {comentarios.map((c, i) => (
              <div key={i} style={{ fontSize: 13.5, color: '#e4ddd2', lineHeight: 1.5 }}><span style={{ color: '#8b8379' }}>{new Date(c.at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })} · {new Date(c.at).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })} · </span>{c.text}</div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <textarea value={comment} onChange={e => setComment(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); addComment() } }} placeholder="Escribe un comentario…  (⌘/Ctrl + Enter para enviar)" rows={3} style={{ ...field, width: '100%', minHeight: 76, resize: 'vertical', lineHeight: 1.5, fontFamily: 'inherit' }} />
          {comment.trim() && <button onClick={addComment} style={{ ...addBtn, alignSelf: 'flex-end' }}>Comentar</button>}
        </div>
      </div>
    </div>
  )
}

/** Descripción de una junta con sus LINKS clicables (soporta <a href> y URLs sueltas). */
export function MeetingDescription({ raw }: { raw: string }) {
  // Normaliza saltos y quita etiquetas EXCEPTO <a>…</a>; luego tokeniza links (anchors o URLs sueltas).
  const s = raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<(?!\/?a\b)[^>]+>/gi, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  const linkStyle: CSSProperties = { color: '#2E5A9E', fontWeight: 600, textDecoration: 'underline', wordBreak: 'break-all' }
  const tokenRe = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>|(https?:\/\/[^\s<]+)/gi
  const parts: React.ReactNode[] = []
  let last = 0, m: RegExpExecArray | null, key = 0
  while ((m = tokenRe.exec(s))) {
    if (m.index > last) parts.push(<span key={key++}>{s.slice(last, m.index)}</span>)
    const url = m[1] || m[3]
    const label = m[1] ? (m[2].replace(/<[^>]*>/g, '').trim() || m[1]) : m[3]
    parts.push(<a key={key++} href={safeUrl(url)} target={linkTarget(url)} rel="noopener noreferrer" style={linkStyle}>{label}</a>)
    last = m.index + m[0].length
  }
  if (last < s.length) parts.push(<span key={key++}>{s.slice(last)}</span>)
  return <div style={{ fontSize: 13.5, color: '#4c4741', lineHeight: 1.55, whiteSpace: 'pre-wrap', wordBreak: 'break-word', borderTop: '1px solid #eee6da', paddingTop: 10, maxHeight: 220, overflowY: 'auto' }}>{parts}</div>
}

/** Agendar en el día: elige una TAREA de Épicas (de hoy) o una actividad libre, a una hora.
 *  Al llegar la hora, la app pregunta si la quieres iniciar. */
/** Fila normalizada de la tabla del día (registro/hecho/subtarea). */
export type WorkedRow = {
  key: string; sortTime: number; timeLabel: string; color?: string; icon?: string
  name: string; sub?: string; durMin: number; durLabel: string
  statusRank: number; statusLabel: string; statusColor: string
  onClick?: () => void; actions?: ReactNode
}
export type WorkedCol = 'time' | 'name' | 'dur' | 'status'
/** Tabla ordenable de "lo que pasó en el día": encabezados clicables (Hora/Actividad/Duración/Estado). */
export function WorkedTable({ rows, compact = false, actionsLabel = 'acciones', defaultDir = -1 }: { rows: WorkedRow[]; compact?: boolean; actionsLabel?: string; defaultDir?: 1 | -1 }) {
  const [col, setCol] = useState<WorkedCol>('time')
  const [dir, setDir] = useState<1 | -1>(defaultDir)
  const click = (c: WorkedCol) => { if (c === col) setDir(d => (d === 1 ? -1 : 1)); else { setCol(c); setDir(c === 'time' ? -1 : 1) } }
  const sorted = [...rows].sort((a, b) => {
    let d = 0
    if (col === 'name') d = a.name.localeCompare(b.name, 'es')
    else if (col === 'dur') d = a.durMin - b.durMin
    else if (col === 'status') d = (a.statusRank - b.statusRank) || (a.sortTime - b.sortTime)
    else d = a.sortTime - b.sortTime
    return d * dir || a.sortTime - b.sortTime
  })
  const arrow = (c: WorkedCol) => col === c ? (dir === 1 ? ' ↑' : ' ↓') : ''
  const th: CSSProperties = { border: 'none', background: 'transparent', cursor: 'pointer', font: 'inherit', fontSize: 11, letterSpacing: '.08em', textTransform: 'uppercase', color: '#a49b90', fontWeight: 600, padding: 0, textAlign: 'left', whiteSpace: 'nowrap' }
  const timeW = compact ? 84 : 92, durW = compact ? 52 : 64, stW = compact ? 72 : 96, pad = compact ? '8px 0' : '13px 0', fs = compact ? 13.5 : 16
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {/* Encabezados */}
      <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 10 : 16, padding: compact ? '0 0 7px' : '0 0 9px', borderBottom: '1px solid #e7dfd2' }}>
        <button onClick={() => click('time')} style={{ ...th, width: timeW, flexShrink: 0 }}>Hora{arrow('time')}</button>
        {!compact && <span style={{ width: 8, flexShrink: 0 }} />}
        <button onClick={() => click('name')} style={{ ...th, flex: 1, minWidth: 0 }}>Actividad{arrow('name')}</button>
        <button onClick={() => click('dur')} style={{ ...th, width: durW, flexShrink: 0, textAlign: 'right' }}>Dur.{arrow('dur')}</button>
        <button onClick={() => click('status')} style={{ ...th, width: stW, flexShrink: 0, textAlign: 'right' }}>Estado{arrow('status')}</button>
        {!compact && <span style={{ fontSize: 11, letterSpacing: '.08em', textTransform: 'uppercase', color: '#c9c0b3', fontWeight: 600 }}>{actionsLabel}</span>}
      </div>
      {sorted.map(r => (
        <div key={r.key} onClick={r.onClick} title={r.onClick ? 'Abrir' : undefined}
          style={{ display: 'flex', alignItems: 'center', gap: compact ? 10 : 16, padding: pad, borderBottom: '1px solid #eee6da', cursor: r.onClick ? 'pointer' : 'default' }}>
          <span style={{ fontSize: compact ? 12.5 : 14, color: '#8b8379', width: timeW, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{r.timeLabel}</span>
          {!compact && (r.icon
            ? <span style={{ fontSize: 14, flexShrink: 0, color: r.color || '#8b8379', width: 8, textAlign: 'center' }}>{r.icon}</span>
            : <span style={{ width: 8, height: 8, borderRadius: 999, background: r.color || '#8b8379', display: 'block', flexShrink: 0 }} />)}
          <span style={{ fontSize: fs, flex: 1, minWidth: 0, color: '#6b645b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}{r.sub && <span style={{ fontSize: compact ? 12 : 13, color: '#a49b90' }}> · {r.sub}</span>}</span>
          <span style={{ fontSize: compact ? 12.5 : 14, color: '#a49b90', width: durW, flexShrink: 0, textAlign: 'right' }}>{r.durLabel}</span>
          <span style={{ fontSize: compact ? 12 : 13, fontWeight: 500, color: r.statusColor, width: stW, flexShrink: 0, textAlign: 'right' }}>{r.statusLabel}</span>
          {!compact && r.actions && <div onClick={e => e.stopPropagation()} style={{ display: 'flex', gap: 6, flexShrink: 0 }}>{r.actions}</div>}
        </div>
      ))}
    </div>
  )
}
export function ScheduleModal({ tasks, defaultStart, presetTaskId, presetName, existing = [], onSchedule, onClose }: {
  tasks: TodayTask[] | null; defaultStart: number; presetTaskId?: string | null; presetName?: string | null
  existing?: { name: string; start: number; dur: number }[]
  onSchedule: (b: ScheduledBlock, createInCal: boolean) => void; onClose: () => void
}) {
  const [inCal, setInCal] = useState(false)   // también crear el evento en Google Calendar
  const list = (tasks || [])
  const presetTask = presetTaskId ? list.find(t => t.task.id === presetTaskId) : undefined
  const [mode, setMode] = useState<'task' | 'free'>(presetTask ? 'task' : presetName ? 'free' : list.length ? 'task' : 'free')
  const [sel, setSel] = useState<string>(presetTask?.task.id || list[0]?.task.id || '')
  const [name, setName] = useState(presetName || 'Actividad')
  const [area, setArea] = useState<Area>(presetName ? 'trabajo' : 'ocio')
  const [startStr, setStartStr] = useState(clock(defaultStart))
  const [dur, setDur] = useState<number>(durByDiff((presetTask || list[0])?.task))
  // Campo de texto de duración independiente: permite BORRAR y teclear libremente (el número real
  // `dur` se actualiza al vuelo si es válido y se acota [5,600] al salir del campo). Antes el
  // `|| 5` en cada tecla lo forzaba a 5 y no se podía borrar.
  const [durStr, setDurStr] = useState(String(dur))
  const setDuration = (n: number) => { const c = Math.max(5, Math.min(600, Math.round(n))); setDur(c); setDurStr(String(c)) }
  const startMin = parse(startStr)
  const endStr = clock(startMin + dur)
  const areaOpts = (Object.keys(AREAS) as Area[]).filter(k => k !== 'sueno')
  const canSave = mode === 'task' ? !!sel : name.trim().length > 0
  const confirm = () => {
    if (!canSave) return
    const d = Math.max(5, Math.min(600, dur || 5))   // acota siempre, aunque teclee y dé Agendar sin salir del campo
    if (mode === 'task') {
      const t = list.find(x => x.task.id === sel); if (!t) return
      onSchedule({ id: uid(), name: t.task.t || 'Tarea', area: 'trabajo', start: startMin, dur: d, epicaId: t.epicaId, taskId: t.task.id }, inCal)
    } else {
      onSchedule({ id: uid(), name: name.trim() || 'Actividad', area, start: startMin, dur: d }, inCal)
    }
  }
  const field: CSSProperties = { background: '#faf7f1', border: '1px solid #e2d9cb', borderRadius: 12, padding: '10px 12px', fontSize: 14, fontVariantNumeric: 'tabular-nums' }
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(28,26,23,.34)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 92 }}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Agendar en tu día" style={{ width: 'min(460px,100%)', maxHeight: '90vh', overflowY: 'auto', background: '#faf7f1', border: '1px solid #e7dfd2', borderRadius: 24, padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={LBL}>agendar a las {clock(startMin)}</span>
          <button onClick={onClose} style={{ border: 'none', background: 'transparent', fontSize: 22, color: '#a49b90', cursor: 'pointer', lineHeight: 1 }}>×</button>
        </div>

        <div style={{ display: 'flex', gap: 4, background: '#e7dfd2', padding: 4, borderRadius: 999, alignSelf: 'flex-start' }}>
          {([['task', 'Tarea de Épicas'], ['free', 'Actividad libre']] as const).map(([k, lbl]) => {
            const on = mode === k
            return <button key={k} onClick={() => setMode(k)} style={{ border: 'none', cursor: 'pointer', padding: '7px 14px', borderRadius: 999, fontSize: 13, fontWeight: 500, background: on ? '#faf7f1' : 'transparent', color: on ? '#1c1a17' : '#6b645b' }}>{lbl}</button>
          })}
        </div>

        {mode === 'task' ? (
          list.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto', border: '1px solid #eee6da', borderRadius: 14, padding: 8 }}>
              {list.map(t => { const on = t.task.id === sel; return (
                <button key={t.task.id} onClick={() => { setSel(t.task.id!); setDuration(durByDiff(t.task)) }} style={{ display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', border: `1px solid ${on ? '#b4653a' : 'transparent'}`, background: on ? '#f5ece2' : 'transparent', borderRadius: 12, padding: '9px 11px', cursor: 'pointer' }}>
                  <span style={{ width: 8, height: 8, borderRadius: 999, background: t.color, display: 'block', flexShrink: 0 }} />
                  <span style={{ flex: 1, minWidth: 0, fontSize: 14.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.task.t || 'Tarea'}</span>
                  <span style={{ fontSize: 12, color: '#a49b90', flexShrink: 0 }}>{t.epicaName}</span>
                </button>
              ) })}
            </div>
          ) : <span style={{ fontSize: 13.5, color: '#a49b90', lineHeight: 1.5 }}>No tienes tareas para este día. Cambia a “Actividad libre” o plánealas en Épicas.</span>
        ) : (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="¿Qué vas a hacer?" style={{ ...field, flex: 1, minWidth: 180 }} />
            <select value={area} onChange={e => setArea(e.target.value as Area)} style={{ ...field, cursor: 'pointer' }}>
              {areaOpts.map(k => <option key={k} value={k}>{AREAS[k].label}</option>)}
            </select>
          </div>
        )}

        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={LBL}>a las</span>
            <input type="time" value={startStr} onChange={e => setStartStr(e.target.value)} style={field} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={LBL}>termina</span>
            <input type="time" value={endStr} onChange={e => { let end = parse(e.target.value); if (end <= startMin) end += 1440; setDuration(end - startMin) }} style={field} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={LBL}>duración</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input type="number" min={5} max={600} step={5} inputMode="numeric" value={durStr}
                onChange={e => { const v = e.target.value; setDurStr(v); const n = parseInt(v, 10); if (Number.isFinite(n) && n > 0) setDur(n) }}
                onBlur={() => { let n = parseInt(durStr, 10); if (!Number.isFinite(n) || n < 5) n = 5; if (n > 600) n = 600; setDur(n); setDurStr(String(n)) }}
                style={{ ...field, width: 78 }} />
              <span style={{ fontSize: 13, color: '#a49b90' }}>min</span>
            </div>
          </div>
        </div>
        {/* Presets rápidos de duración */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[15, 30, 45, 60, 90, 120].map(p => { const on = dur === p; return (
            <button key={p} onClick={() => setDuration(p)} style={{ cursor: 'pointer', border: `1px solid ${on ? '#c2933a' : '#e2d9cb'}`, background: on ? 'rgba(194,147,58,0.12)' : '#faf7f1', color: on ? '#8a4b28' : '#6b645b', borderRadius: 999, padding: '5px 12px', fontSize: 12.5, fontWeight: 600 }}>{hm(p)}</button>
          ) })}
        </div>
        <input type="range" min={15} max={300} step={15} value={Math.min(300, dur)} onChange={e => setDuration(Number(e.target.value))} aria-label="Duración" style={{ width: '100%', height: 24, accentColor: '#c2933a' }} />

        {(() => {
          const clash = existing.filter(b => startMin < b.start + b.dur && startMin + dur > b.start)
          if (!clash.length) return null
          return <div style={{ fontSize: 12.5, color: '#8a3c2a', background: '#f7ece2', border: '1px solid #ecd9cb', borderRadius: 12, padding: '9px 12px', lineHeight: 1.45 }}>⚠ Se encima con {clash.map(c => `«${c.name}» (${clock(c.start)}–${clock(c.start + c.dur)})`).join(', ')}. Puedes moverla más tarde.</div>
        })()}

        <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13.5, color: '#2E5A9E', cursor: 'pointer' }}>
          <input type="checkbox" checked={inCal} onChange={e => setInCal(e.target.checked)} />
          🗓 Crear también el evento en Google Calendar
        </label>

        <div style={{ display: 'flex', gap: 10, marginTop: 2 }}>
          <button disabled={!canSave} onClick={confirm} style={{ flex: 1, textAlign: 'center', background: canSave ? '#1c1a17' : '#c9c0b3', color: '#faf7f1', border: 'none', borderRadius: 999, padding: 14, fontSize: 15, fontWeight: 500, cursor: canSave ? 'pointer' : 'default' }}>Agendar a las {clock(startMin)}</button>
          <button onClick={onClose} style={{ border: '1px solid #ddd4c6', background: 'transparent', borderRadius: 999, padding: '14px 18px', fontSize: 14, cursor: 'pointer' }}>Cancelar</button>
        </div>
      </div>
    </div>
  )
}

/** Tareas del día (de Épicas): elegir una para trabajarla, editarla, o arrastrarla para reordenar. */
export function TaskPicker({ tasks, epicas, rank, stale, selId, draggable, onReorder, onQuick, onSchedule, onRemove, onPick, onEdit }: { tasks: TodayTask[] | null; epicas: { id: string; features?: EpicaFeature[] }[]; rank?: Record<string, number>; stale?: Record<string, number>; selId: string | null; draggable: boolean; onReorder: (ids: string[]) => void; onQuick: (t: TodayTask) => void; onSchedule: (t: TodayTask) => void; onRemove: (t: TodayTask) => void; onPick: (t: TodayTask) => void; onEdit: (t: TodayTask) => void }) {
  const [order, setOrder] = useState<string[] | null>(null)
  const [open, setOpen] = useState(true)
  const orderRef = useRef<string[] | null>(null)
  const dragId = useRef<string | null>(null)
  useEffect(() => { orderRef.current = order }, [order])
  useEffect(() => { setOrder(null) }, [tasks])

  if (tasks === null) return <span style={{ fontSize: 13, color: '#a49b90' }}>Cargando tus tareas…</span>
  if (!tasks.length) return (
    <div style={{ fontSize: 13.5, color: '#8b8379', lineHeight: 1.5 }}>No hay tareas para este día. Créala abajo o <a href="/epicas" style={{ color: '#8a4b28' }}>planéala en Épicas</a>.</div>
  )
  const display = (order && draggable) ? (order.map(id => tasks.find(t => t.task.id === id)).filter(Boolean) as TodayTask[]) : tasks

  const startDrag = (e: React.PointerEvent, id: string) => {
    e.preventDefault(); dragId.current = id; setOrder(tasks.map(t => t.task.id!))
    const move = (ev: PointerEvent) => {
      if (!dragId.current) return
      const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null
      const row = el?.closest('[data-taskid]') as HTMLElement | null
      if (!row) return
      const overId = row.getAttribute('data-taskid')!
      if (overId === dragId.current) return
      setOrder(prev => {
        const cur = prev || tasks.map(t => t.task.id!)
        const from = cur.indexOf(dragId.current!), to = cur.indexOf(overId)
        if (from < 0 || to < 0) return cur
        const next = cur.slice(); next.splice(from, 1); next.splice(to, 0, dragId.current!)
        return next
      })
    }
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up)
      const final = orderRef.current; dragId.current = null
      if (final) onReorder(final)
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }

  // Reordenar con botones ▲▼ (móvil: arrastrar el ⠿ es difícil al tocar).
  const moveRow = (id: string, dir: 1 | -1) => {
    const cur = (order && order.length ? order : tasks.map(t => t.task.id!))
    const i = cur.indexOf(id); if (i < 0) return
    const j = i + dir; if (j < 0 || j >= cur.length) return
    const next = cur.slice();[next[i], next[j]] = [next[j], next[i]]
    setOrder(next); onReorder(next)
  }
  const arrowBtn: CSSProperties = { border: 'none', background: 'transparent', color: '#a49b90', cursor: 'pointer', fontSize: 11, lineHeight: 1, padding: '3px 4px' }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <button onClick={() => setOpen(o => !o)} style={{ display: 'flex', alignItems: 'center', gap: 8, border: 'none', background: 'transparent', cursor: 'pointer', padding: '0 0 4px', width: '100%' }}>
        <span style={{ display: 'inline-block', transform: open ? 'rotate(90deg)' : 'none', transition: 'transform .15s', color: '#a49b90', fontSize: 12 }}>▸</span>
        <span style={{ ...LBL, letterSpacing: '.1em' }}>tus tareas del día</span>
        <span style={{ fontSize: 12, color: '#a49b90' }}>{display.length}{draggable ? ' · ▲▼ para reordenar' : ' · toca una'}</span>
      </button>
      {open && <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {display.map(t => {
        const on = t.task.id === selId
        const ts = taskStyle(t.task.status)
        const dragging = dragId.current === t.task.id
        const pos = display.findIndex(x => x.task.id === t.task.id); const n = display.length
        return (
          <div key={t.task.id} data-taskid={t.task.id} draggable onDragStart={e => { e.dataTransfer.setData('text/taskid', t.task.id!); e.dataTransfer.effectAllowed = 'copy' }} title="Arrástrala a la cinta “el día” para agendarla" style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 12px', borderRadius: 12, border: `1px solid ${on ? '#b4653a' : 'transparent'}`, background: dragging ? '#efe6d8' : on ? '#f7ece2' : 'transparent' }}>
            <div className="t-dayrow" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {draggable && (
                <span style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                  <span style={{ display: 'flex', flexDirection: 'column' }}>
                    <button onClick={() => moveRow(t.task.id!, -1)} disabled={pos === 0} aria-label="Subir" title="Subir" style={{ ...arrowBtn, opacity: pos === 0 ? 0.25 : 1, cursor: pos === 0 ? 'default' : 'pointer' }}>▲</button>
                    <button onClick={() => moveRow(t.task.id!, 1)} disabled={pos === n - 1} aria-label="Bajar" title="Bajar" style={{ ...arrowBtn, opacity: pos === n - 1 ? 0.25 : 1, cursor: pos === n - 1 ? 'default' : 'pointer' }}>▼</button>
                  </span>
                  <span onPointerDown={e => startDrag(e, t.task.id!)} title="Arrastrar para reordenar" style={{ cursor: 'grab', color: '#c2b9ab', fontSize: 15, touchAction: 'none', padding: '0 2px' }}>⠿</span>
                </span>
              )}
              <span onClick={() => onPick(t)} className="t-dayrow-name" style={{ display: 'flex', alignItems: 'flex-start', gap: 9, flex: 1, cursor: 'pointer', minWidth: 0 }}>
                {draggable && (() => { const num = rank?.[t.task.id!] ?? (pos + 1); return <span title={`Lugar ${num} en tu orden del día`} style={{ flexShrink: 0, width: 20, height: 20, borderRadius: 999, background: '#efe6d8', color: '#8a4b28', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums', marginTop: 1 }}>{num}</span> })()}
                <span style={{ width: 8, height: 8, borderRadius: 999, background: t.color, display: 'block', flexShrink: 0, marginTop: 5 }} />
                <span style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.3, color: '#1c1a17', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', wordBreak: 'break-word' }}>{t.task.t || 'Sin título'}</span>
              </span>
              <button onClick={() => onQuick(t)} title="Empezar ahora (contador libre)" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '5px 11px', fontSize: 12.5, color: '#8a4b28', cursor: 'pointer', flexShrink: 0 }}>▶</button>
              <button onClick={() => onSchedule(t)} title="Agendar a una hora del día" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '5px 11px', fontSize: 12.5, color: '#8a4b28', cursor: 'pointer', flexShrink: 0 }}>⏰</button>
              <button onClick={() => onEdit(t)} title="Ver / trabajar la tarea" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '5px 12px', fontSize: 12.5, color: '#6b645b', cursor: 'pointer', flexShrink: 0 }}>Ver</button>
              <button onClick={() => onRemove(t)} title="Quitar de tus tareas de hoy" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, width: 28, height: 28, fontSize: 15, color: '#a49b90', cursor: 'pointer', flexShrink: 0, lineHeight: 1 }}>×</button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, paddingLeft: draggable ? 28 : 20 }}>
              <Tag c={t.color} bg={t.color + '22'}>{t.epicaName}</Tag>
              {(() => { const feat = (epicas.find(e => e.id === t.epicaId)?.features || []).find(f => f.id === t.task.featureId); return feat ? <Tag c={feat.color || '#5B6B86'} bg={(feat.color || '#5B6B86') + '22'}>{feat.t}</Tag> : null })()}
              <Tag c={ts.c} bg={ts.bg}>{ts.label}</Tag>
              {t.recurring && <Tag c="#7A6FB0" bg="rgba(122,111,176,0.14)">diaria</Tag>}
              {stale?.[t.task.id!] != null && <span title={`La empezaste pero llevas ${stale[t.task.id!]} días sin avanzarla`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: '#8a3c2a', background: '#f6e3dd', border: '1px solid #e8cabf', borderRadius: 999, padding: '2px 8px' }}>⏳ {stale[t.task.id!]}d sin avanzar</span>}
              {t.task.priority && <Tag c={PRIO_TONE[t.task.priority]} bg={PRIO_TONE[t.task.priority] + '22'}>{t.task.priority}</Tag>}
              {t.task.difficulty && <Tag c="#5B6B86" bg="rgba(91,107,134,0.12)">{t.task.difficulty}</Tag>}
              {t.task.due && <Tag c="#A87A2C" bg="rgba(194,147,58,0.14)">vence {fmtDue(t.task.due)}</Tag>}
              {typeof t.task.progress === 'number' && t.task.progress > 0 && <Tag c="#2E6E6E" bg="rgba(62,142,142,0.14)">{t.task.progress}%</Tag>}
            </div>
          </div>
        )
      })}
      </div>}
    </div>
  )
}

/** Reuniones de hoy del calendario: se pueden iniciar (con su duración) o mandar a una épica. */
export function MeetingsList({ meetings, selId, onPick, epicas, onAddEpica }: { meetings: Meeting[]; selId: string | null; onPick: (m: Meeting) => void; epicas: { id: string; name: string; color: string }[]; onAddEpica: (m: Meeting, epicaId: string) => void }) {
  const [openFor, setOpenFor] = useState<string | null>(null)
  const [added, setAdded] = useState<Record<string, boolean>>({})
  if (!meetings.length) return <span style={{ fontSize: 13.5, color: '#8b8379' }}>No hay reuniones en tu calendario para hoy.</span>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ ...LBL, letterSpacing: '.1em', paddingBottom: 4 }}>reuniones de hoy · toca una para iniciarla con su duración</span>
      {meetings.slice().sort((a, b) => a.start - b.start).map(m => {
        const on = m.id === selId
        return (
          <div key={m.id} style={{ borderBottom: '1px solid #eee6da', padding: '4px 0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 8px', borderRadius: 12, background: on ? '#f7ece2' : 'transparent', border: `1px solid ${on ? '#b4653a' : 'transparent'}` }}>
              <span onClick={() => onPick(m)} style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, cursor: 'pointer', minWidth: 0 }}>
                <span style={{ fontSize: 14, color: '#8b8379', width: 96, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{clock(m.start)}–{clock(m.start + m.dur)}</span>
                <span style={{ width: 8, height: 8, borderRadius: 999, background: '#8b8379', display: 'block', flexShrink: 0 }} />
                <span style={{ fontSize: 15, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</span>
                <span style={{ fontSize: 13, color: '#a49b90', flexShrink: 0 }}>{hm(m.dur)}</span>
              </span>
              <button onClick={() => setOpenFor(openFor === m.id ? null : m.id)} disabled={added[m.id]} title="Agregar a una épica" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '5px 12px', fontSize: 12.5, color: added[m.id] ? '#6f8256' : '#6b645b', cursor: added[m.id] ? 'default' : 'pointer', flexShrink: 0 }}>{added[m.id] ? '✓ en Épicas' : '→ Épica'}</button>
            </div>
            {openFor === m.id && !added[m.id] && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '8px 8px 6px 116px' }}>
                {epicas.length === 0 && <span style={{ fontSize: 12.5, color: '#a49b90' }}>No hay épicas.</span>}
                {epicas.map(e => (
                  <button key={e.id} onClick={() => { onAddEpica(m, e.id); setAdded(a => ({ ...a, [m.id]: true })); setOpenFor(null) }} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '6px 12px', fontSize: 12.5, cursor: 'pointer' }}>
                    <span style={{ width: 7, height: 7, borderRadius: 999, background: e.color, display: 'block' }} />{e.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** Barra de filtros de las tareas de hoy (por épica, prioridad, dificultad, estado). */
export function FilterBar({ epicas, filters, setFilters, sortBy, setSortBy }: { epicas: { id: string; name: string; color: string }[]; filters: Filters; setFilters: (f: (p: Filters) => Filters) => void; sortBy: string; setSortBy: (s: 'manual' | 'plan' | 'alfa' | 'prioridad' | 'dificultad') => void }) {
  const toggle = (dim: 'prio' | 'diff' | 'estado', val: string) => setFilters(f => { const s = new Set(f[dim]); s.has(val) ? s.delete(val) : s.add(val); return { ...f, [dim]: s } })
  const chip = (on: boolean, c: string) => ({ border: `1px solid ${on ? c : '#e2d9cb'}`, background: on ? c + '20' : 'transparent', color: on ? c : '#6b645b', borderRadius: 999, padding: '5px 11px', fontSize: 12, cursor: 'pointer', textTransform: 'capitalize' as const })
  const any = filters.epica || filters.prio.size || filters.diff.size || filters.estado.size
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '2px 2px 8px', borderBottom: '1px solid #eee6da' }}>
      {epicas.length > 1 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {epicas.map(e => <button key={e.id} onClick={() => setFilters(f => ({ ...f, epica: f.epica === e.id ? null : e.id }))} style={{ ...chip(filters.epica === e.id, e.color), display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 7, height: 7, borderRadius: 999, background: e.color, display: 'block' }} />{e.name}</button>)}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        {PRIOS.map(p => <button key={p} onClick={() => toggle('prio', p)} style={chip(filters.prio.has(p), PRIO_TONE[p])}>{p}</button>)}
        <span style={{ width: 1, height: 16, background: '#e2d9cb' }} />
        {DIFFS.map(d => <button key={d} onClick={() => toggle('diff', d)} style={chip(filters.diff.has(d), '#5B6B86')}>{d}</button>)}
        <span style={{ width: 1, height: 16, background: '#e2d9cb' }} />
        {TASK_STATUSES.map(s => { const ts = taskStyle(s); return <button key={s} onClick={() => toggle('estado', s)} style={chip(filters.estado.has(s), ts.c)}>{s}</button> })}
        {any && <button onClick={() => setFilters(() => ({ epica: null, prio: new Set(), diff: new Set(), estado: new Set() }))} style={{ border: 'none', background: 'transparent', color: '#a49b90', fontSize: 12, cursor: 'pointer' }}>limpiar</button>}
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginLeft: 'auto', fontSize: 12, color: '#a49b90' }}>orden
          <select value={sortBy} onChange={e => setSortBy(e.target.value as 'manual' | 'plan' | 'alfa' | 'prioridad' | 'dificultad')} style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '5px 10px', fontSize: 12, color: '#6b645b', cursor: 'pointer' }}>
            <option value="plan">Plan del día</option>
            <option value="manual">Manual</option>
            <option value="alfa">A–Z</option>
            <option value="prioridad">Prioridad</option>
            <option value="dificultad">Dificultad</option>
          </select>
        </label>
      </div>
    </div>
  )
}
