'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Epica } from '@/lib/supabase'
import { parseCaptura, quitarToken, escaparToken, etiquetaFecha, normalizar, ICONO_TOKEN, type TokenCaptura, type Captura, type CapturaEpica } from '@/lib/captura'
import type { Prio } from './core'
import { goldBtn } from './ui'

/* ─── Captura rápida del Día ─────────────────────────────────── */
export type CapturaNueva = { epicaId: string; titulo: string; plan: string; featureId?: string; iniciativaId?: string; priority?: Prio; estMin?: number; due?: string }
/** Aviso bajo el input tras capturar. `oculta` = qué filtro del Día la esconde; `ver` lo quita. */
export type NotaCaptura = { msg: string; error?: boolean; deshacer?: () => void; oculta?: string; ver?: () => void; texto?: string }

// Lo que inline no puede (foco, móvil); React 19 lo sube al <head> una sola vez.
const CD_CSS = `
.cd-input:focus{border-color:rgba(194,147,58,.7)!important;background:#fff!important;box-shadow:0 0 0 3px rgba(194,147,58,.14)}
.cd-chip,.cd-btn{min-height:28px}
.cd-x{min-height:24px;min-width:24px}
.cd-x:focus-visible,.cd-btn:focus-visible{outline:2px solid #C2933A;outline-offset:2px}
@media (max-width:640px){
  .cd-chip{min-height:34px}
  .cd-btn{min-height:40px}
  .cd-x{min-height:40px;min-width:40px}
}
`
// Tocar un chip o "Agregar" no le quita el foco al input (en celular, tampoco el teclado).
const sinBlurCaptura = (ev: { preventDefault: () => void }) => ev.preventDefault()

/** Captura rápida en una línea arriba de la lista del Día ("Llamar notario @inm #eug mañana 30m !").
 *  Lleva su propio estado: teclear no vuelve a pintar todo el tablero. */
export default function CapturaDia({ epicas, hoy, dia, epicaFiltro, featureFiltro, iniciativaFiltro, onCrear }: {
  epicas: Epica[]; hoy: string; dia: string
  epicaFiltro?: string; featureFiltro?: string; iniciativaFiltro?: string
  onCrear: (n: CapturaNueva, alFallar: () => void) => NotaCaptura | null
}) {
  const [texto, setTexto] = useState('')
  const [foco, setFoco] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [nota, setNota] = useState<NotaCaptura | null>(null)
  const [borrado, setBorrado] = useState<string | null>(null)   // lo último que se borró con Esc o ×, para recuperarlo
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!nota || nota.error) return
    const t = setTimeout(() => setNota(null), 6000)
    return () => clearTimeout(t)
  }, [nota])
  // "+ …" por costumbre de la paleta ⌘K: el "+" no va al título.
  const off = /^\s*\+\s*/.exec(texto)?.[0].length ?? 0
  // Destinos vivos para el #: sin features cerrados ni iniciativas cerradas/canceladas (igual que la Revisión semanal).
  const vivas = useMemo<CapturaEpica[]>(() => epicas.filter(e => !e.archived).map(e => ({
    id: e.id, name: e.name,
    features: (e.features || []).filter(f => f.estado !== 'cerrado').map(f => ({ id: f.id, t: f.t, iniciativas: (f.iniciativas || []).filter(i => i.estado !== 'cerrada' && i.estado !== 'cancelada') })),
  })), [epicas])
  const cap = useMemo(() => {
    const txt = texto.slice(off)
    const todas = parseCaptura(txt, { epicas: vivas, hoy })
    const pref = epicaFiltro ? vivas.find(e => e.id === epicaFiltro) : undefined
    if (!pref || todas.tokens.some(t => t.tipo === 'epica' && t.reconocido)) return todas
    // Sin @, el # se busca primero en la épica filtrada: si ahí lo encuentra, gana sobre las demás.
    const piezas = (c: Captura) => c.tokens.filter(t => (t.tipo === 'feature' || t.tipo === 'iniciativa') && t.reconocido).length
    const enPref = parseCaptura(txt, { epicas: [pref], hoy })
    return piezas(enPref) > 0 && piezas(enPref) >= piezas(todas) ? enPref : todas
  }, [texto, off, vivas, epicaFiltro, hoy])
  const activas = epicas.filter(e => !e.archived)
  const filtrada = epicaFiltro ? activas.find(e => e.id === epicaFiltro) : undefined
  const ep = cap.epicaId ? activas.find(e => e.id === cap.epicaId)
    : filtrada || activas.find(e => normalizar(e.name).trim() === 'general') || activas[0]
  // Sin #, hereda el feature/iniciativa filtrados: si no, la tarea nueva nacería oculta por el filtro.
  const featHer = !cap.featureId && ep && ep.id === filtrada?.id ? ep.features?.find(f => f.id === featureFiltro) : undefined
  const iniHer = featHer?.iniciativas?.find(i => i.id === iniciativaFiltro)
  const etq = etiquetaFecha(dia, hoy)
  const destino = ['hoy', 'mañana', 'pasado mañana', 'ayer'].includes(etq) ? etq : `el ${etq}`
  const hayTexto = texto.trim().length > 0

  const crear = () => {
    // Vacío: "Listo"/Enter suelta el campo (en celular, cierra el teclado).
    if (!hayTexto) { setAviso(null); inputRef.current?.blur(); return }
    inputRef.current?.focus()
    if (!cap.titulo) { setAviso('Falta el título: escribe qué hay que hacer.'); return }
    if (!ep) { setAviso('No tienes épicas activas donde crearla.'); return }
    const enviado = texto, titulo = cap.titulo
    // Si el guardado falla, la captura regresa al input (si sigue vacío) para no perder lo escrito.
    const alFallar = () => {
      setTexto(cur => (cur.trim() ? cur : enviado))
      setNota({ msg: `No se pudo guardar «${titulo}»`, error: true })
    }
    const res = onCrear({
      epicaId: ep.id, titulo, plan: cap.plan || dia,
      featureId: cap.featureId || featHer?.id, iniciativaId: cap.iniciativaId || iniHer?.id,
      priority: cap.prioridad, estMin: cap.estMin, due: cap.due,
    }, alFallar)
    if (!res) { setAviso('No se pudo crear la tarea.'); return }
    setTexto(''); setAviso(null); setBorrado(null); setNota({ ...res, texto: enviado })
  }
  const limpiar = () => { if (texto.trim()) setBorrado(texto); setTexto(''); setAviso(null); setNota(n => (n?.error ? null : n)) }
  const recuperar = () => { if (borrado == null) return; setTexto(borrado); setBorrado(null); inputRef.current?.focus() }
  // Deshacer regresa la línea al input (si está vacío) para corregir un @/# mal resuelto.
  const deshacer = () => {
    if (!nota) return
    nota.deshacer?.()
    if (!hayTexto && nota.texto) { setTexto(nota.texto); inputRef.current?.focus() }
    setNota(null)
  }
  // × = quitar el token; "es texto" = dejarlo literal en el título (falsos positivos: "mar", "1/2"…).
  const editarToken = (tk: TokenCaptura, como: 'quitar' | 'texto') => {
    setTexto(como === 'quitar' ? quitarToken(texto, tk, off) : escaparToken(texto, tk, off))
    inputRef.current?.focus()
  }

  const chip: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 5, boxSizing: 'border-box', maxWidth: '100%', borderRadius: 99, padding: '0 10px', font: '700 11.5px var(--font-ui)', whiteSpace: 'nowrap' }
  const chipDef: CSSProperties = { ...chip, background: 'rgba(15,35,64,0.05)', color: 'rgba(20,35,61,0.62)' }
  const chipBtn: CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', borderRadius: 99, padding: 0, fontFamily: 'inherit' }
  const punto = (c?: string) => <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 99, flexShrink: 0, background: c || 'rgba(15,35,64,0.3)' }} />
  const corto = (s: string) => <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 220 }}>{s}</span>
  // Prefijo visible de los chips por defecto (en celular no hay title que lo explique).
  const pre = (s: string) => <span style={{ fontWeight: 600, opacity: 0.75 }}>{s}</span>
  const k: CSSProperties = { color: '#16365F', fontWeight: 800 }

  return (
    <form onSubmit={ev => { ev.preventDefault(); crear() }} style={{ margin: '16px 0 0', fontFamily: 'var(--font-ui)' }}>
      <style href="advl-captura-dia" precedence="default">{CD_CSS}</style>
      <div style={{ position: 'relative' }}>
        <span aria-hidden="true" style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', font: '800 17px/1 var(--font-ui)', color: '#C2933A', pointerEvents: 'none' }}>+</span>
        <input ref={inputRef} className="cd-input" value={texto}
          onChange={ev => { setTexto(ev.target.value); if (aviso) setAviso(null); if (borrado != null) setBorrado(null) }}
          onKeyDown={ev => {
            if (ev.key !== 'Escape') return
            // Escape sólo limpia (o suelta) este campo: no debe llegar a los Escape globales que cierran capas.
            ev.preventDefault(); ev.stopPropagation()
            if (texto) limpiar(); else ev.currentTarget.blur()
          }}
          onFocus={() => setFoco(true)} onBlur={() => setFoco(false)}
          enterKeyHint="done" autoCapitalize="sentences" autoComplete="off" autoCorrect="off" spellCheck={false}
          aria-label={`Agregar tarea para ${destino}`} placeholder={`Agregar para ${destino}… (@épica #feature mañana 30m !)`}
          style={{ display: 'block', width: '100%', boxSizing: 'border-box', minHeight: 42, border: '1px solid rgba(15,35,64,0.14)', borderRadius: 11, padding: hayTexto ? '0 42px 0 32px' : '0 13px 0 32px', fontSize: 16, color: '#14233D', background: '#FBFAF6', outline: 'none', fontFamily: 'inherit', textOverflow: 'ellipsis' }} />
        {/* El "Esc" del celular. */}
        {hayTexto && (
          <button type="button" className="cd-x" onMouseDown={sinBlurCaptura} onClick={() => { limpiar(); inputRef.current?.focus() }} aria-label="Borrar la captura"
            style={{ ...chipBtn, position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', color: 'rgba(20,35,61,0.45)', fontSize: 18, fontWeight: 800 }}>×</button>
        )}
        {/* Flota (absolute) para que al soltar el foco no se recorra la lista bajo el clic. */}
        {foco && !hayTexto && !nota && (
          <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: 'calc(100% + 6px)', zIndex: 5, pointerEvents: 'none', background: '#fff', border: '1px solid rgba(15,35,64,0.10)', borderRadius: 10, boxShadow: '0 12px 24px -16px rgba(15,35,64,0.45)', padding: '7px 11px', fontSize: 11.5, lineHeight: 1.6, color: 'rgba(20,35,61,0.55)' }}>
            <b style={k}>@</b>épica · <b style={k}>#</b>feature o iniciativa · <b style={k}>mañana</b>, vie, 15/10 · <b style={k}>!</b> alta, !baja · <b style={k}>30m</b>, 1h30 · <b style={k}>vence:</b>20/10
            <span className="ep-hide-sm"> · <b style={k}>Esc</b> limpia</span>
          </div>
        )}
      </div>

      {hayTexto && (<>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13, fontWeight: 700, color: cap.titulo ? '#16365F' : 'rgba(20,35,61,0.45)' }}>
            {cap.titulo ? `«${cap.titulo}»` : 'Falta el título…'}
          </span>
          <button type="submit" className="cd-btn" onMouseDown={sinBlurCaptura}
            style={{ ...goldBtn, flexShrink: 0, borderRadius: 9, padding: '0 14px', fontSize: 12.5, boxShadow: 'none', whiteSpace: 'nowrap', opacity: cap.titulo ? 1 : 0.55 }}>
            Agregar<span className="ep-hide-sm"> ↵</span>
          </button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 }}>
          {!cap.epicaId && ep && (
            <span className="cd-chip" title={filtrada && ep.id === filtrada.id ? 'Épica del filtro · escribe @ para elegir otra' : 'Épica por defecto · escribe @ para elegir otra'} style={chipDef}>
              {pre('en')}{punto(ep.color)}{corto(ep.name)}
            </span>
          )}
          {featHer && (
            <span className="cd-chip" title="Del filtro · escribe # para elegir otro" style={chipDef}>
              {pre('del filtro:')}<span aria-hidden="true" style={{ opacity: 0.8 }}>{iniHer ? ICONO_TOKEN.iniciativa : ICONO_TOKEN.feature}</span>{corto(iniHer ? `${featHer.t} › ${iniHer.nombre}` : featHer.t)}
            </span>
          )}
          {!cap.plan && (
            <span className="cd-chip" title="El día que estás viendo · escribe mañana, vie, 15/10… para otro" style={chipDef}>
              <span aria-hidden="true" style={{ opacity: 0.8 }}>{ICONO_TOKEN.plan}</span>{pre('para')}{destino}
            </span>
          )}
          {cap.tokens.map(tk => {
            if (!tk.reconocido) return (
              <span key={`${tk.pos}-${tk.tipo}`} className="cd-chip" title="No lo reconocí: se queda en el título" style={{ ...chip, border: '1px dashed rgba(15,35,64,0.22)', color: 'rgba(20,35,61,0.5)' }}>
                ? {corto(tk.etiqueta)}
              </span>
            )
            const alta = tk.tipo === 'prioridad' && cap.prioridad === 'alta'
            return (
              <span key={`${tk.pos}-${tk.tipo}`} className="cd-chip" style={{ ...chip, padding: '0 2px 0 10px', gap: 4, background: alta ? 'rgba(176,82,46,0.12)' : 'rgba(194,147,58,0.15)', color: alta ? '#B0522E' : '#7A5A1E' }}>
                {tk.tipo === 'epica' ? punto(ep?.color) : <span aria-hidden="true" style={{ opacity: 0.8 }}>{ICONO_TOKEN[tk.tipo]}</span>}
                {corto(tk.etiqueta)}
                {(tk.tipo === 'plan' || tk.tipo === 'estimado') && (
                  <button type="button" className="cd-x" onMouseDown={sinBlurCaptura} onClick={() => editarToken(tk, 'texto')} aria-label={`Dejar «${tk.texto}» como texto del título`}
                    style={{ ...chipBtn, padding: '0 6px', fontSize: 10.5, fontWeight: 800, textDecoration: 'underline', textUnderlineOffset: 2 }}>es texto</button>
                )}
                <button type="button" className="cd-x" onMouseDown={sinBlurCaptura} onClick={() => editarToken(tk, 'quitar')} aria-label={`Quitar ${tk.etiqueta}`}
                  style={{ ...chipBtn, fontSize: 14, fontWeight: 800 }}>×</button>
              </span>
            )
          })}
        </div>
      </>)}
      {borrado != null && !hayTexto && !nota && (
        <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: 12, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>
          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Se borró lo que escribías.</span>
          <button type="button" className="cd-btn" onMouseDown={sinBlurCaptura} onClick={recuperar}
            style={{ ...chipBtn, padding: '0 8px', color: '#16365F', fontSize: 12, fontWeight: 800, textDecoration: 'underline', textUnderlineOffset: 2 }}>Recuperar</button>
        </div>
      )}
      {aviso && <div role="status" style={{ marginTop: 6, fontSize: 12, fontWeight: 700, color: '#B0522E' }}>{aviso}</div>}
      {nota && (
        <div role="status" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '2px 6px', marginTop: 6, fontSize: 12, fontWeight: 700, color: nota.error ? '#B0522E' : '#2E6E5A' }}>
          <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            {nota.error ? nota.msg : `✓ ${nota.msg}`}
            {nota.oculta && <span style={{ color: '#A87A2C' }}> · oculta por el filtro {nota.oculta}</span>}
          </span>
          {nota.ver && (
            <button type="button" className="cd-btn" onMouseDown={sinBlurCaptura} onClick={() => { nota.ver?.(); setNota({ ...nota, oculta: undefined, ver: undefined }) }}
              style={{ ...chipBtn, padding: '0 8px', color: '#A87A2C', fontSize: 12, fontWeight: 800, textDecoration: 'underline', textUnderlineOffset: 2 }}>Ver</button>
          )}
          {nota.deshacer && (
            <button type="button" className="cd-btn" onMouseDown={sinBlurCaptura} onClick={deshacer}
              style={{ ...chipBtn, padding: '0 8px', color: '#16365F', fontSize: 12, fontWeight: 800, textDecoration: 'underline', textUnderlineOffset: 2 }}>Deshacer</button>
          )}
        </div>
      )}
    </form>
  )
}
