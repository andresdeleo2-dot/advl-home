'use client'

import type { CSSProperties } from 'react'
import type { ObjetivoUnit, Iniciativa } from '@/lib/supabase'
import { flushSync } from 'react-dom'
import { type Plazo, hexA } from './core'

/* Salió de EpicasDashboard.tsx el 2026-12-03: no usa el estado del componente. */

/** Gesto que abre el prompt de una iniciativa: aplica `set` y enfoca su input, ya estuviera montado
 *  o no. Foco a mano (no autoFocus): un remontaje posterior sin gesto no vuelve a robar el teclado. */
export const abrirPaso = (iniId: string, set: () => void, centrar = false) => {
  // flushSync: el input existe dentro del mismo toque; sólo así iOS abre el teclado.
  flushSync(set)
  const el = document.getElementById(`paso-${iniId}`) as HTMLInputElement | null
  if (!el) return
  if (centrar) el.scrollIntoView({ block: 'center' })
  el.focus({ preventScroll: centrar })
}
// Paleta para el color auto-asignado de un Feature nuevo (misma paleta que las épicas semilla).
export const FEATURE_COLORS = ['#C2933A', '#3E8E8E', '#2E5A9E', '#7A6FB0', '#5B6B86', '#B07A56']
/* ─── Plazos y duraciones a la vista ────────────────────────────
   Toda fecha de la app debe decir, al lado, CUÁNTO falta o CUÁNTO dura — en días,
   semanas o meses según la magnitud. La regla vive en core (plazoLabel/duracionLabel);
   aquí sólo se pinta. Se le pasa SIEMPRE el `today` del estado (tickea cada 30 s) para
   que a medianoche el texto se recalcule solo y no dependa de la hora del servidor. */
export const renderPlazoChip = (p: Plazo, opts?: { corto?: boolean }) => {
  if (p.tono === 'ninguno' && !p.dias) return null
  return (
    <span title={p.detalle} style={{
      display: 'inline-flex', alignItems: 'center', flexShrink: 0, borderRadius: 99, padding: '2px 8px',
      font: '700 10.5px var(--font-ui)', whiteSpace: 'nowrap', color: p.c, background: p.bg, border: `1px solid ${p.border}`,
    }}>{opts?.corto ? p.corto : p.texto}</span>
  )
}
/** Fila "+ Objetivo" / "+ Iniciativa": mismo patrón de quick-add que Feature (nombre, Enter/✓ crea). */
export const renderQuickAddRow = (placeholder: string, active: boolean, name: string, setName: (v: string) => void, onOpen: () => void, onCommit: () => void, onCancel: () => void) => (
  active ? (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      <input autoFocus value={name} onChange={ev => setName(ev.target.value)}
        onKeyDown={ev => { if (ev.key === 'Enter') onCommit(); if (ev.key === 'Escape') { ev.stopPropagation(); onCancel() } }}
        placeholder={placeholder} style={{ border: '1px solid rgba(15,35,64,0.2)', borderRadius: 99, padding: '6px 11px', fontSize: 12, outline: 'none', width: 160 }} />
      <button type="button" title="Crear" onClick={onCommit} style={{ cursor: 'pointer', border: 'none', borderRadius: 99, padding: '7px 10px', fontSize: 12, fontWeight: 800, background: '#10233F', color: '#fff' }}>✓</button>
      <button type="button" title="Cancelar" onClick={onCancel} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.5)', fontSize: 13 }}>✕</button>
    </span>
  ) : (
    <button type="button" onClick={onOpen} style={addBtn}>{placeholder}</button>
  )
)
/* ─── Estilos compartidos ────────────────────────────────── */
export const lbl: CSSProperties = { display: 'block', font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)', marginBottom: 7, marginTop: 16 }
export const inpBig: CSSProperties = { width: '100%', boxSizing: 'border-box', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 11, padding: '11px 13px', fontSize: 15, color: '#14233D', background: '#fff', outline: 'none' }
export const inpSmall: CSSProperties = { flex: 1, minWidth: 0, boxSizing: 'border-box', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 9, padding: '8px 10px', fontSize: 13, color: '#14233D', background: '#fff', outline: 'none' }
export const inpNarrow: CSSProperties = { ...inpSmall, flex: '0 0 64px', width: 64 }
export const monoInp: CSSProperties = { ...inpSmall, fontFamily: 'ui-monospace,SFMono-Regular,Menlo,monospace', fontSize: 12 }
export const dateInp: CSSProperties = { border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '6px 8px', fontSize: 12.5, color: '#14233D', background: '#fff', outline: 'none' }
export const delBtn: CSSProperties = { flexShrink: 0, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.10)', background: '#fff', borderRadius: 8, height: 32, width: 32, color: 'rgba(20,35,61,0.5)', fontSize: 13 }
export const addBtn: CSSProperties = { cursor: 'pointer', border: '1px solid rgba(194,147,58,0.35)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 9, padding: '6px 11px', fontSize: 12, fontWeight: 700 }
export const UNIT_OPTS: [ObjetivoUnit, string][] = [
  ['pesos', 'MXN $'], ['usd', 'USD $'], ['dias', 'días'], ['meses', 'meses'], ['porcentaje', '%'],
  ['unidades', 'unidades'], ['kg', 'kg'], ['horas', 'horas'], ['otro', 'otro…'],
]
export const tipoChip = (on: boolean): CSSProperties => ({ cursor: 'pointer', borderRadius: 99, padding: '4px 11px', fontSize: 11, fontWeight: 700, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.55)' })
export const INICIATIVA_ESTADOS: [Iniciativa['estado'], string][] = [
  ['pendiente', 'Pendiente'], ['en_curso', 'En curso'], ['bloqueada', 'Bloqueada'], ['cerrada', 'Cerrada'], ['cancelada', 'Cancelada'],
]
// Etiquetita en mayúsculas que rotula un control suelto (Para, Desde, Responsable…)
export const objEyebrow: CSSProperties = { font: '700 9px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)', flexShrink: 0 }
// Rejilla compartida por TODAS las filas de tarea de la vista Objetivos: así las columnas
// (estado, prioridad, dificultad, fechas, plazo) quedan alineadas de arriba a abajo y se pueden
// recorrer con la vista al planear. En pantalla angosta se cae a una sola columna con wrap.
export const OBJ_TASK_COLS = 'minmax(180px,1fr) 104px 30px 30px 122px 122px auto 26px'
export const objChip = (on: boolean, c?: string): CSSProperties => ({
  cursor: 'pointer', borderRadius: 99, padding: '4px 11px', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap',
  border: on ? `1.5px solid ${c || '#10233F'}` : '1px solid rgba(15,35,64,0.12)',
  background: on ? (c ? hexA(c, 0.12) : '#10233F') : '#fff',
  color: on ? (c || '#fff') : 'rgba(20,35,61,0.55)',
})
export const cardEd: CSSProperties = { background: '#FBFAF6', border: '1px solid rgba(15,35,64,0.08)', borderRadius: 14, padding: '14px 15px', marginTop: 16 }
export const secHead: CSSProperties = { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }
