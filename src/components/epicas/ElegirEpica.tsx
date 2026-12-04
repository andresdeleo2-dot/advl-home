'use client'
/* Elegir una épica con una tarjeta propia en vez del <select> nativo (en macOS salía un recuadro gris
   difícil de leer, sin color ni búsqueda).
   - PanelEpicas: la lista flotante. Agrupa por estado (frentes, al día, en pausa y bandejas); cada épica
     con su color, su área y cuántas tareas tiene abiertas. Buscador (con más de 7), flechas + Enter y Esc
     (Esc cierra sólo la lista, no la ficha de abajo). Se pinta en document.body (portal) con posición
     fija junto al botón que la abre, abajo o, si no cabe, arriba: dentro de la ficha o de las vistas de
     Épicas, las animaciones de entrada (.ep-modal, .ep-pop, .animate-fade) dejan un transform puesto y
     un `position: fixed` adentro se mediría desde ellas y no desde la pantalla. Sólo existe mientras
     está abierta, así que cada vez abre limpia.
   - SelectorEpica: botón + panel para mover una tarea de épica (encabezado de la ficha, edición del
     Backlog y barra de selección del plan).
   El filtro «Otras épicas» (MenuOtrasEpicas) abre el mismo panel. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { areaDe, rangoEstado, SIN_AREA } from '@/lib/areas'

export type EpicaMenu = { id: string; name: string; color: string; status?: string | null; categoria?: string | null; tasks?: { status: string }[] }

export const hexA = (hex: string, a: number) => {
  const h = hex.replace('#', '')
  if (h.length !== 6) return `rgba(107,114,128,${a})`
  return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`
}
const limpio = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const abiertas = (e: EpicaMenu) => (e.tasks || []).filter(t => t.status !== 'Terminada' && t.status !== 'Archivada').length

const GRUPOS = [
  { id: 'frente', titulo: 'Frentes' },
  { id: 'aldia', titulo: 'Al día' },
  { id: 'pausa', titulo: 'En pausa' },
  { id: 'bandeja', titulo: 'Bandejas' },
] as const
const grupoDe = (e: EpicaMenu) => areaDe(e.categoria).id === SIN_AREA.id ? 'bandeja' : (['frente', 'aldia', 'pausa'] as const)[rangoEstado(e.status)]

const ANCHO = 324

export function Flecha({ abierto }: { abierto: boolean }) {
  return (
    <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden style={{ flexShrink: 0, transform: abierto ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>
      <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

type Pos = { left: number; ancho: number; top?: number; bottom?: number; maxH: number }

export function PanelEpicas({ ancla, epicas, valor, etiqueta, encabezado, onElegir, onCerrar, pie }: {
  /** Botón que lo abre: el panel se pinta junto a él y tocarlo no cuenta como «tocar fuera». */
  ancla: RefObject<HTMLElement | null>
  epicas: EpicaMenu[]
  /** id de la épica marcada con ✓ (la actual o la del filtro). */
  valor?: string | null
  /** Nombre de la lista para lectores de pantalla. */
  etiqueta: string
  /** Título visible arriba de la lista. */
  encabezado?: string
  /** id de la épica tocada (también si es la marcada: el que llama decide qué hacer). */
  onElegir: (id: string) => void
  onCerrar: () => void
  /** Botón al pie, p. ej. «Quitar filtro». */
  pie?: { texto: string; alElegir: () => void }
}) {
  const [q, setQ] = useState('')
  const [pos, setPos] = useState<Pos | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const buscarRef = useRef<HTMLInputElement>(null)
  const conBuscador = epicas.length > 7

  const filtradas = useMemo(() => {
    const t = limpio(q.trim())
    return t ? epicas.filter(e => limpio(e.name).includes(t) || limpio(areaDe(e.categoria).nombre).includes(t)) : epicas
  }, [epicas, q])
  const grupos = useMemo(() => GRUPOS.map(g => ({ ...g, items: filtradas.filter(e => grupoDe(e) === g.id) })).filter(g => g.items.length), [filtradas])
  const plano = useMemo(() => grupos.flatMap(g => g.items), [grupos])
  const [activo, setActivo] = useState(() => Math.max(0, plano.findIndex(e => e.id === valor)))

  // Abajo del botón si cabe una lista decente (o si hay más lugar que arriba); si no, hacia arriba.
  const ubicar = () => {
    const r = ancla.current?.getBoundingClientRect()
    if (!r) return
    const vw = window.innerWidth, vh = window.innerHeight
    // Si el botón ya salió de la pantalla (desplazaste), la lista se cierra en vez de quedar flotando.
    if (r.bottom < 0 || r.top > vh) { onCerrar(); return }
    const ancho = Math.min(ANCHO, vw - 16)
    const left = Math.max(8, Math.min(r.left, vw - ancho - 8))
    const abajo = vh - r.bottom - 14, arriba = r.top - 14
    const p: Pos = abajo >= 280 || abajo >= arriba
      ? { left, ancho, top: r.bottom + 6, maxH: Math.min(460, abajo) }
      : { left, ancho, bottom: vh - r.top + 6, maxH: Math.min(460, arriba) }
    setPos(v => v && v.left === p.left && v.ancho === p.ancho && v.top === p.top && v.bottom === p.bottom && v.maxH === p.maxH ? v : p)
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { ubicar() }, [])
  useEffect(() => {
    const fuera = (ev: MouseEvent) => {
      const n = ev.target as Node
      if (panelRef.current?.contains(n) || ancla.current?.contains(n)) return
      onCerrar()
    }
    // Lo que se desplaza DENTRO de la lista no mueve el botón: no hace falta reubicar.
    const movio = (ev: Event) => { if (!panelRef.current?.contains(ev.target as Node)) ubicar() }
    document.addEventListener('mousedown', fuera)
    window.addEventListener('resize', ubicar)
    window.addEventListener('scroll', movio, true)
    // Con mouse el foco va directo al buscador; en táctil no, para no sacar el teclado encima de la lista.
    const fino = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches
    const t = setTimeout(() => (conBuscador && fino ? buscarRef.current : panelRef.current)?.focus({ preventScroll: true }), 0)
    return () => { clearTimeout(t); document.removeEventListener('mousedown', fuera); window.removeEventListener('resize', ubicar); window.removeEventListener('scroll', movio, true) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const listo = pos !== null
  useEffect(() => {
    if (listo) panelRef.current?.querySelector<HTMLElement>(`[data-i="${activo}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [activo, listo])

  const volver = () => { onCerrar(); ancla.current?.focus({ preventScroll: true }) }
  const elegir = (id: string) => { onElegir(id); volver() }
  const teclas = (ev: React.KeyboardEvent) => {
    // Esc cierra sólo la lista: stopPropagation para que la ficha o el modal de abajo no se cierren también.
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); volver() }
    else if (ev.key === 'ArrowDown') { ev.preventDefault(); setActivo(a => Math.min(Math.max(0, plano.length - 1), a + 1)) }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); setActivo(a => Math.max(0, a - 1)) }
    else if (ev.key === 'Enter' && plano[activo]) { ev.preventDefault(); elegir(plano[activo].id) }
    // Como un <select>: Tab cierra la lista y deja el foco en su botón (la lista vive fuera de la ficha).
    else if (ev.key === 'Tab') { ev.preventDefault(); volver() }
  }

  if (!pos) return null
  let n = -1
  // data-pop: los popovers de Épicas no se cierran por un clic dentro de esta lista.
  return createPortal(
    <div ref={panelRef} tabIndex={-1} onKeyDown={teclas} onClick={ev => ev.stopPropagation()} role="listbox" aria-label={etiqueta} data-pop
      style={{
        position: 'fixed', left: pos.left, width: pos.ancho, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxH, zIndex: 1000,
        display: 'flex', flexDirection: 'column', background: '#fff', borderRadius: 14, border: '1px solid rgba(15,35,64,0.10)', outline: 'none',
        boxShadow: '0 18px 40px -12px rgba(16,35,63,0.28), 0 4px 12px -4px rgba(16,35,63,0.10)', overflow: 'hidden',
        fontFamily: 'var(--font-ui)', textAlign: 'left', color: '#14233D', animation: 'panelEpicasIn .14s ease-out',
      }}>
      <style>{'@keyframes panelEpicasIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}'}</style>
      {(encabezado || conBuscador) && (
        <div style={{ padding: encabezado ? '12px 10px 6px' : '10px 10px 6px', flexShrink: 0 }}>
          {encabezado && <div style={{ padding: '0 4px 9px', fontSize: 9.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.5)' }}>{encabezado}</div>}
          {conBuscador && (
            <div style={{ position: 'relative' }}>
              <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'rgba(20,35,61,0.4)', pointerEvents: 'none' }}>
                <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="m20 20-3.5-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
              <input ref={buscarRef} value={q} onChange={e => { setQ(e.target.value); setActivo(0) }} placeholder="Buscar épica o área…" aria-label="Buscar épica o área"
                style={{ width: '100%', boxSizing: 'border-box', border: '1px solid rgba(15,35,64,0.12)', borderRadius: 9, padding: '7px 10px 7px 29px', fontSize: 12.5, color: '#14233D', outline: 'none', background: 'rgba(15,35,64,0.025)', fontFamily: 'inherit' }} />
            </div>
          )}
        </div>
      )}
      <div style={{ overflowY: 'auto', padding: encabezado || conBuscador ? '0 6px 6px' : 6 }}>
        {grupos.length === 0 && <div style={{ padding: '18px 10px', textAlign: 'center', fontSize: 12, color: 'rgba(20,35,61,0.45)' }}>Ninguna épica con «{q}»</div>}
        {grupos.map(g => (
          <div key={g.id}>
            <div style={{ padding: '10px 10px 4px', fontSize: 9.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.42)' }}>
              {g.titulo} <span style={{ fontWeight: 600, letterSpacing: 0 }}>· {g.items.length}</span>
            </div>
            {g.items.map(e => {
              n++
              const i = n
              const on = e.id === valor
              const act = i === activo
              const area = areaDe(e.categoria)
              const cuantas = abiertas(e)
              return (
                <button key={e.id} type="button" role="option" aria-selected={on} data-i={i}
                  onClick={() => elegir(e.id)} onMouseMove={() => setActivo(i)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', cursor: 'pointer', border: 'none', borderRadius: 9,
                    padding: '7px 10px', fontFamily: 'inherit',
                    background: on ? hexA(e.color, act ? 0.18 : 0.12) : act ? 'rgba(15,35,64,0.05)' : 'transparent',
                  }}>
                  <span style={{ width: 10, height: 10, borderRadius: 99, background: e.color, flexShrink: 0, boxShadow: `0 0 0 3px ${hexA(e.color, 0.16)}` }} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 13, fontWeight: 650, color: on ? e.color : '#14233D', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.name}</span>
                    {area.id !== SIN_AREA.id && limpio(area.nombre) !== limpio(e.name) && <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'rgba(20,35,61,0.45)', marginTop: 1 }}>{area.nombre}</span>}
                  </span>
                  <span title={`${cuantas} tarea${cuantas === 1 ? '' : 's'} abierta${cuantas === 1 ? '' : 's'}`}
                    style={{ fontSize: 10.5, fontWeight: 700, color: cuantas ? 'rgba(20,35,61,0.55)' : 'rgba(20,35,61,0.3)', background: 'rgba(15,35,64,0.05)', borderRadius: 99, padding: '2px 7px', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                    {cuantas}
                  </span>
                  {on && <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden style={{ flexShrink: 0 }}><path d="M3 7.2 5.8 10 11 4.5" fill="none" stroke={e.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      {pie && (
        <button type="button" onClick={() => { pie.alElegir(); volver() }}
          style={{ flexShrink: 0, border: 'none', borderTop: '1px solid rgba(15,35,64,0.08)', background: 'rgba(15,35,64,0.02)', padding: '9px 14px', fontSize: 11.5, fontWeight: 700, color: 'rgba(20,35,61,0.6)', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
          {pie.texto}
        </button>
      )}
    </div>,
    document.body,
  )
}

/** Botón para mover una tarea a otra épica. `ficha`: pastilla del color de la épica (encabezado de la
 *  ficha) · `campo`: como un input (tabla del Backlog en edición) · `oscuro`: sobre la barra oscura de
 *  selección del plan. */
export function SelectorEpica({ epicas, valor, onElegir, variante = 'ficha', texto = 'Elegir épica', titulo, etiqueta = 'Mover a otra épica' }: {
  epicas: EpicaMenu[]
  /** Épica actual: el botón la enseña y la lista la marca con ✓. Sin ella el botón dice `texto`. */
  valor?: string | null
  /** Sólo se llama si eliges una distinta de la actual. */
  onElegir: (id: string) => void
  variante?: 'ficha' | 'campo' | 'oscuro'
  texto?: string
  titulo?: string
  /** Título de la lista y nombre del botón para lectores de pantalla. */
  etiqueta?: string
}) {
  const [abierto, setAbierto] = useState(false)
  const [encima, setEncima] = useState(false)
  const btnRef = useRef<HTMLButtonElement>(null)
  const actual = epicas.find(e => e.id === valor)
  const c = actual?.color || '#5B6B86'
  const vivo = abierto || encima
  const base: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer', fontFamily: 'inherit', maxWidth: '100%', minWidth: 0, transition: 'background .12s, border-color .12s' }
  const estilo: CSSProperties = variante === 'ficha'
    ? { ...base, borderRadius: 99, padding: '4px 10px 4px 9px', fontSize: 12, fontWeight: 700, color: c, border: `1px solid ${hexA(c, vivo ? 0.5 : 0.3)}`, background: hexA(c, abierto ? 0.16 : encima ? 0.12 : 0.07) }
    : variante === 'campo'
      ? { ...base, width: '100%', boxSizing: 'border-box', borderRadius: 7, padding: '5px 7px', fontSize: 12, fontWeight: 600, color: '#14233D', background: '#fff', border: `1px solid ${abierto ? 'rgba(15,35,64,0.4)' : encima ? 'rgba(15,35,64,0.28)' : 'rgba(15,35,64,0.16)'}` }
      : { ...base, borderRadius: 8, padding: '6px 10px', fontSize: 11.5, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', border: '1px solid rgba(255,255,255,0.22)', background: vivo ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.10)' }
  return (
    <>
      <button ref={btnRef} type="button" onClick={() => setAbierto(a => !a)} onMouseEnter={() => setEncima(true)} onMouseLeave={() => setEncima(false)}
        aria-haspopup="listbox" aria-expanded={abierto} aria-label={actual ? `${etiqueta} · ahora en ${actual.name}` : etiqueta} title={titulo} style={estilo}>
        {actual && <span style={{ width: 8, height: 8, borderRadius: 99, background: actual.color, flexShrink: 0 }} />}
        <span style={{ flex: variante === 'campo' ? 1 : undefined, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'left' }}>{actual ? actual.name : texto}</span>
        <Flecha abierto={abierto} />
      </button>
      {abierto && (
        <PanelEpicas ancla={btnRef} epicas={epicas} valor={valor} etiqueta={etiqueta} encabezado={etiqueta}
          onElegir={id => { if (id !== valor) onElegir(id) }} onCerrar={() => setAbierto(false)} />
      )}
    </>
  )
}
