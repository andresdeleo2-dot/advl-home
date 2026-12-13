'use client'

import React, { useEffect, useRef, useState, type CSSProperties } from 'react'

/* Piezas de interfaz sin estado propio de Épicas (salieron de EpicasDashboard.tsx el 2026-12-03). */

export const goldBtn: CSSProperties = {
  border: 'none', cursor: 'pointer', borderRadius: 12, fontWeight: 800, color: '#1B1305',
  background: 'linear-gradient(135deg,#E7C56B,#C2933A)', boxShadow: '0 10px 20px -10px rgba(194,147,58,.9)',
  fontFamily: 'inherit', padding: '10px 16px', fontSize: 13,
}

/* ─── Slider de avance con estado LOCAL: pinta en vivo al arrastrar y sólo hace
      commit (setEpics + red) al soltar/teclear-fin, para no re-renderizar el
      dashboard entero en cada escalón. ─────────────────────────────────────── */
export function ProgressSlider({ value, color, onCommit, labelStyle, onHundred }: { value: number; color: string; onCommit: (v: number) => void; labelStyle?: CSSProperties; onHundred?: () => void }) {
  const [v, setV] = useState(value)
  useEffect(() => { setV(value) }, [value])
  const commit = (nv: number) => { if (nv !== value) onCommit(nv) }
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
        <span style={labelStyle}>Avance</span>
        <span style={{ fontSize: 12, fontWeight: 800, color: '#10233F' }}>{v}%</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <input type="range" min={0} max={100} step={5} value={v} aria-label="Avance"
          onChange={e => setV(Number(e.target.value))}
          onPointerUp={e => commit(Number((e.currentTarget as HTMLInputElement).value))}
          onKeyUp={e => commit(Number((e.currentTarget as HTMLInputElement).value))}
          onBlur={e => commit(Number((e.currentTarget as HTMLInputElement).value))}
          style={{ flex: 1, height: 6, cursor: 'pointer', accentColor: color }} />
        <button onClick={() => { setV(100); if (onHundred) onHundred(); else commit(100) }} style={{ cursor: 'pointer', border: '1px solid rgba(62,142,142,0.35)', background: 'rgba(62,142,142,0.10)', color: '#2E6E6E', borderRadius: 9, padding: '6px 11px', fontSize: 11.5, fontWeight: 700 }}>100%</button>
      </div>
    </div>
  )
}

/* ─── Editor de notas: negritas + viñetas (contenteditable) ─────── */
export function RichText({ value, onChange, placeholder, minHeight = 74 }: { value: string; onChange: (v: string) => void; placeholder?: string; minHeight?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    // No reescribir el HTML mientras el usuario está escribiendo aquí: reinyectar
    // innerHTML mueve el cursor al inicio (salto de caret al teclear/pegar). Sólo se
    // sincroniza desde `value` cuando el editor NO tiene el foco.
    if (document.activeElement === el) return
    if (el.innerHTML !== (value || '')) el.innerHTML = value || ''
  }, [value])
  const exec = (cmd: string) => {
    const el = ref.current; if (!el) return
    el.focus()
    document.execCommand(cmd, false)
    onChange(el.innerHTML)
  }
  const rtBtn: CSSProperties = { cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', borderRadius: 7, padding: '4px 9px', fontSize: 12, color: 'rgba(20,35,61,0.7)', lineHeight: 1 }
  return (
    <div style={{ border: '1px solid rgba(15,35,64,0.14)', borderRadius: 11, overflow: 'hidden', background: '#fff' }}>
      <div style={{ display: 'flex', gap: 5, padding: 6, borderBottom: '1px solid rgba(15,35,64,0.08)', background: '#FBFAF6' }}>
        <button type="button" aria-label="Negrita" title="Negrita" onMouseDown={e => { e.preventDefault(); exec('bold') }} style={{ ...rtBtn, fontWeight: 800 }}>B</button>
        <button type="button" aria-label="Cursiva" title="Cursiva" onMouseDown={e => { e.preventDefault(); exec('italic') }} style={{ ...rtBtn, fontStyle: 'italic' }}>I</button>
        <button type="button" aria-label="Viñetas" title="Viñetas" onMouseDown={e => { e.preventDefault(); exec('insertUnorderedList') }} style={rtBtn}>• Lista</button>
      </div>
      <div
        ref={ref}
        className="ep-rt"
        contentEditable
        suppressContentEditableWarning
        data-ph={placeholder}
        onInput={e => onChange((e.target as HTMLDivElement).innerHTML)}
        style={{ minHeight, maxHeight: 360, overflowY: 'auto', padding: '10px 12px', fontSize: 13.5, lineHeight: 1.5, color: '#14233D', outline: 'none' }}
      />
    </div>
  )
}

/* ─── Campo de fecha que no guarda fechas a medias ───────────────
   Un <input type="date"> avisa en cada tecla: al escribir el año pasa por 0002, 0020, 0202… Con
   value controlado y sin guardar esos pasos, React regresaba el campo a la fecha anterior y no se
   podía teclear el año; guardándolos, cada tecla escribía una fecha absurda. Aquí el campo lleva su
   propio valor y sólo avisa (onCommit) cuando la fecha ya es creíble; vacía, al salir del campo. */
export const fechaCompleta = (v: string) => v === '' || /^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(v)
export function CampoFecha({ value, onCommit, style, ...rest }: { value: string; onCommit: (v: string) => void; style?: CSSProperties } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'style'>) {
  const [v, setV] = useState(value)
  const ref = useRef<HTMLInputElement>(null)
  // Si la fecha cambia por fuera (otra vista, deshacer), se refleja… salvo mientras la estás escribiendo.
  useEffect(() => { if (document.activeElement !== ref.current) setV(value) }, [value])
  return (
    <input {...rest} ref={ref} type="date" value={v} style={style}
      onChange={ev => { const n = ev.target.value; setV(n); if (n && fechaCompleta(n) && n !== value) onCommit(n) }}
      // Vacío (borraste un pedazo o la tachaste) se aplica al salir del campo, no a media edición.
      onBlur={ev => { const n = ev.target.value; if (!n) { if (value) onCommit('') } else if (!fechaCompleta(n)) setV(value); rest.onBlur?.(ev) }} />
  )
}

/* ─── Íconos ─────────────────────────────────────────────────── */
export function PencilIcon() {
  return <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
}
export function ArrowIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3"><path d="M7 17 17 7M7 7h10v10" /></svg>
}
export function RefreshIcon({ stroke = 'currentColor' }: { stroke?: string }) {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2.2"><path d="M23 4v6h-6M1 20v-6h6" /><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" /></svg>
}
export function DbIcon({ stroke = 'currentColor' }: { stroke?: string }) {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2"><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5" /><path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" /></svg>
}

/* ─── Aviso flotante (toast) de Épicas, con su botón opcional (p. ej. «Deshacer») ─── */
export function AvisoFlotante({ toast, setToast }: {
  toast: { msg: string; error?: boolean; action?: { label: string; fn: () => void } }
  setToast: (t: null) => void
}) {
  return (
    // width max-content + tope: con left 50% el ancho disponible era media pantalla y en el celular el aviso
    // se partía en una columna angosta de varios renglones.
    <div className="ep-abovenav ep-aviso" role={toast.error ? 'alert' : 'status'} aria-live={toast.error ? 'assertive' : 'polite'}
      style={{ position: 'fixed', bottom: 22, left: '50%', transform: 'translateX(-50%)', zIndex: 80, width: 'max-content', maxWidth: 'min(560px, calc(100vw - 24px))', boxSizing: 'border-box', background: toast.error ? '#B0522E' : '#16365F', color: '#fff', padding: '11px 18px', borderRadius: 12, fontSize: 13, fontWeight: 600, lineHeight: 1.35, boxShadow: '0 16px 30px -14px rgba(8,18,36,.6)', display: 'flex', alignItems: 'center', gap: 14 }}>
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{toast.msg}</span>
      {toast.action && (
        <button type="button" className="ep-aviso-accion" onClick={() => { const fn = toast.action!.fn; setToast(null); fn() }} style={{ flexShrink: 0, border: '1px solid rgba(231,197,107,0.45)', background: 'rgba(231,197,107,0.12)', color: '#E7C56B', fontWeight: 800, fontSize: 13, cursor: 'pointer', padding: '6px 12px', margin: '-6px -8px -6px 0', borderRadius: 9, fontFamily: 'inherit', whiteSpace: 'nowrap' }}>{toast.action.label}</button>
      )}
    </div>
  )
}

/* ─── Filtros del plan (Día, Detalle, Semana, 3 sem) ─────────────────────────
   Los tres de diario van como chips; los otros cuatro, en «Más filtros». Antes eran siete chips
   repetidos en cada vista y ocupaban un renglón entero. */
export type FiltroPlan = 'todas' | 'alta' | 'vencidas' | 'avance' | 'estancada' | 'multidia' | 'arrastre'
const FILTROS_A_LA_VISTA: [FiltroPlan, string][] = [['todas', 'Todas'], ['alta', 'Alta'], ['vencidas', 'Vencidas']]
const FILTROS_MAS: [FiltroPlan, string][] = [['avance', 'Con avance'], ['estancada', 'Estancadas'], ['multidia', 'De varios días'], ['arrastre', 'De días anteriores']]
export function FiltrosPlan({ value, onChange }: { value: FiltroPlan; onChange: (v: FiltroPlan) => void }) {
  const chip = (on: boolean): CSSProperties => ({ cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 600, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.55)' })
  const enMas = FILTROS_MAS.some(([k]) => k === value)
  return (
    <>
      {FILTROS_A_LA_VISTA.map(([k, label]) => <button type="button" key={k} className="ep-toque" onClick={() => onChange(k)} aria-pressed={value === k} style={chip(value === k)}>{label}</button>)}
      <select value={enMas ? value : ''} onChange={e => onChange((e.target.value || 'todas') as FiltroPlan)} title="Más filtros" aria-label="Más filtros" className="ep-toque" style={{ ...chip(enMas), padding: '4px 8px' }}>
        <option value="">Más filtros</option>
        {FILTROS_MAS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select>
    </>
  )
}
