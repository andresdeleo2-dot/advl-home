'use client'

import { useEffect, useRef, useState } from 'react'
import { atajosBoveda, hoyMx } from '@/lib/boveda'

/* «Bóveda» en el encabezado de todas las secciones: atajos que abren Obsidian en la nota de
   inicio, el diario de hoy, el inbox, por-revisar… Mismo patrón que el desplegable de Widgets
   (clic fuera lo cierra). Los links son obsidian://, así que abren la app en la Mac o el celular. */
export default function BovedaMenu() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const fuera = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', tecla) }
  }, [open])
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="menu" className="band-glass band-glass-hover" title="Abrir tu bóveda de Obsidian"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 10, padding: '8px 12px', fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.85)', cursor: 'pointer', border: 'none', whiteSpace: 'nowrap' }}>
        <span aria-hidden="true" style={{ fontSize: 12.5, lineHeight: 1 }}>📓</span> Bóveda
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" style={{ opacity: 0.6, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div role="menu" className="animate-fade bov-menu" style={{ position: 'absolute', right: 0, zIndex: 45, marginTop: 8, width: 290, maxWidth: '86vw', background: '#fff', borderRadius: 14, border: '1px solid rgba(15,35,64,0.10)', boxShadow: '0 24px 50px -22px rgba(8,18,36,.6)', padding: 6, color: '#14233D' }}>
          <div style={{ padding: '8px 10px 6px', font: '700 10px/1 var(--font-ui)', letterSpacing: '.18em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>Tu bóveda · Obsidian</div>
          {atajosBoveda(hoyMx()).map(a => (
            <a key={a.id} href={a.url} role="menuitem" className="bov-fila" onClick={() => setOpen(false)}
              style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, padding: '8px 10px', borderRadius: 9, textDecoration: 'none' }}>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: '#14233D', whiteSpace: 'nowrap' }}>{a.nombre}</span>
              <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.48)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'right' }}>{a.detalle}</span>
            </a>
          ))}
          <div style={{ margin: '4px 10px 6px', paddingTop: 7, borderTop: '1px solid rgba(15,35,64,0.08)', fontSize: 10.5, color: 'rgba(20,35,61,0.45)', lineHeight: 1.45 }}>
            Las notas de cada épica están en «Tus áreas» (inicio) y en su ficha de Épicas.
          </div>
        </div>
      )}
    </div>
  )
}
