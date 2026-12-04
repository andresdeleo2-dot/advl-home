'use client'
/* Menú «Otras épicas»: las épicas que no van como chip (al día, en pausa y bandejas).
   Antes era un <select> nativo; en macOS salía un recuadro gris difícil de leer. Ahora es una
   tarjeta propia, agrupada por estado, con el color de cada épica, su área y cuántas tareas tiene
   abiertas. Se usa igual en Backlog, en las vistas de semana y en el Roadmap. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { areaDe, rangoEstado, SIN_AREA } from '@/lib/areas'

type EpicaMenu = { id: string; name: string; color: string; status?: string | null; categoria?: string | null; tasks?: { status: string }[] }

const hexA = (hex: string, a: number) => {
  const h = hex.replace('#', '')
  if (h.length !== 6) return `rgba(107,114,128,${a})`
  return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`
}
const limpio = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const abiertas = (e: EpicaMenu) => (e.tasks || []).filter(t => t.status !== 'Terminada' && t.status !== 'Archivada').length

const GRUPOS = [
  { id: 'aldia', titulo: 'Al día' },
  { id: 'pausa', titulo: 'En pausa' },
  { id: 'bandeja', titulo: 'Bandejas' },
] as const
const grupoDe = (e: EpicaMenu) => areaDe(e.categoria).id === SIN_AREA.id ? 'bandeja' : rangoEstado(e.status) === 2 ? 'pausa' : 'aldia'

export default function MenuOtrasEpicas({ otras, valor, onElegir }: {
  otras: EpicaMenu[]
  /** id de la épica elegida en el filtro (o 'todas' / una que no está en `otras`). */
  valor: string
  /** id elegido, o 'todas' para quitar el filtro. */
  onElegir: (id: string) => void
}) {
  const [abierto, setAbierto] = useState(false)
  const [q, setQ] = useState('')
  const [activo, setActivo] = useState(0)
  const [pos, setPos] = useState<{ top: number; left: number; maxH: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const buscarRef = useRef<HTMLInputElement>(null)
  const elegida = otras.find(e => e.id === valor)
  const conBuscador = otras.length > 7

  const filtradas = useMemo(() => {
    const t = limpio(q.trim())
    return t ? otras.filter(e => limpio(e.name).includes(t) || limpio(areaDe(e.categoria).nombre).includes(t)) : otras
  }, [otras, q])
  const grupos = useMemo(() => GRUPOS.map(g => ({ ...g, items: filtradas.filter(e => grupoDe(e) === g.id) })).filter(g => g.items.length), [filtradas])
  const plano = grupos.flatMap(g => g.items)

  // Posición fija bajo el botón: así no la recortan los contenedores con overflow.
  const ubicar = () => {
    const r = btnRef.current?.getBoundingClientRect()
    if (!r) return
    const ancho = 290
    const left = Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8))
    const abajo = window.innerHeight - r.bottom - 16
    setPos({ top: r.bottom + 6, left, maxH: Math.max(220, Math.min(460, abajo)) })
  }
  useLayoutEffect(() => { if (abierto) ubicar() }, [abierto])
  useEffect(() => {
    if (!abierto) return
    const fuera = (ev: MouseEvent) => {
      const n = ev.target as Node
      if (panelRef.current?.contains(n) || btnRef.current?.contains(n)) return
      setAbierto(false)
    }
    const cerrar = () => setAbierto(false)
    document.addEventListener('mousedown', fuera)
    window.addEventListener('resize', cerrar)
    window.addEventListener('scroll', ubicar, true)
    return () => { document.removeEventListener('mousedown', fuera); window.removeEventListener('resize', cerrar); window.removeEventListener('scroll', ubicar, true) }
  }, [abierto])
  useEffect(() => {
    if (!abierto) return
    setQ('')
    const i = elegida ? otras.indexOf(elegida) : 0
    setActivo(i < 0 ? 0 : i)
    setTimeout(() => (conBuscador ? buscarRef.current : panelRef.current)?.focus(), 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto])
  useEffect(() => { setActivo(0) }, [q])
  useEffect(() => {
    panelRef.current?.querySelector<HTMLElement>(`[data-i="${activo}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [activo])

  const elegir = (id: string) => { onElegir(id); setAbierto(false); btnRef.current?.focus() }
  const teclas = (ev: React.KeyboardEvent) => {
    if (ev.key === 'Escape') { ev.preventDefault(); setAbierto(false); btnRef.current?.focus() }
    else if (ev.key === 'ArrowDown') { ev.preventDefault(); setActivo(a => Math.min(plano.length - 1, a + 1)) }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); setActivo(a => Math.max(0, a - 1)) }
    else if (ev.key === 'Enter' && plano[activo]) { ev.preventDefault(); elegir(plano[activo].id) }
  }

  let n = -1
  return (
    <>
      <button ref={btnRef} type="button" onClick={() => setAbierto(a => !a)} aria-haspopup="listbox" aria-expanded={abierto}
        title="Épicas que van al día, en pausa y bandejas"
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 700, maxWidth: 220,
          border: elegida ? `1.5px solid ${elegida.color}` : abierto ? '1px solid rgba(15,35,64,0.35)' : '1px solid rgba(15,35,64,0.12)',
          background: elegida ? hexA(elegida.color, 0.12) : abierto ? 'rgba(15,35,64,0.04)' : '#fff',
          color: elegida ? elegida.color : 'rgba(20,35,61,0.6)', transition: 'background .12s, border-color .12s',
        }}>
        {elegida
          ? <><span style={{ width: 8, height: 8, borderRadius: 99, background: elegida.color, flexShrink: 0 }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{elegida.name}</span></>
          : <>Otras épicas <span style={{ fontWeight: 600, color: 'rgba(20,35,61,0.4)' }}>{otras.length}</span></>}
        <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden style={{ flexShrink: 0, transform: abierto ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>
          <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {abierto && pos && (
        <div ref={panelRef} tabIndex={-1} onKeyDown={teclas} role="listbox" aria-label="Otras épicas"
          style={{
            position: 'fixed', top: pos.top, left: pos.left, width: 290, maxHeight: pos.maxH, zIndex: 1000, display: 'flex', flexDirection: 'column',
            background: '#fff', borderRadius: 14, border: '1px solid rgba(15,35,64,0.10)', outline: 'none',
            boxShadow: '0 18px 40px -12px rgba(16,35,63,0.28), 0 4px 12px -4px rgba(16,35,63,0.10)', overflow: 'hidden',
            fontFamily: 'inherit', animation: 'menuOtrasIn .14s ease-out',
          }}>
          <style>{'@keyframes menuOtrasIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}'}</style>
          {conBuscador && (
            <div style={{ padding: '10px 10px 6px' }}>
              <input ref={buscarRef} value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar épica o área…"
                style={{ width: '100%', boxSizing: 'border-box', border: '1px solid rgba(15,35,64,0.12)', borderRadius: 9, padding: '7px 10px', fontSize: 12.5, color: '#14233D', outline: 'none', background: 'rgba(15,35,64,0.025)' }} />
            </div>
          )}
          <div style={{ overflowY: 'auto', padding: conBuscador ? '0 6px 6px' : 6 }}>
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
                      onClick={() => elegir(on ? 'todas' : e.id)} onMouseMove={() => setActivo(i)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', cursor: 'pointer', border: 'none', borderRadius: 9,
                        padding: '7px 10px', fontFamily: 'inherit',
                        background: on ? hexA(e.color, 0.12) : act ? 'rgba(15,35,64,0.05)' : 'transparent',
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
          {elegida && (
            <button type="button" onClick={() => elegir('todas')}
              style={{ border: 'none', borderTop: '1px solid rgba(15,35,64,0.08)', background: 'rgba(15,35,64,0.02)', padding: '9px 14px', fontSize: 11.5, fontWeight: 700, color: 'rgba(20,35,61,0.6)', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
              Quitar filtro · ver todas las épicas
            </button>
          )}
        </div>
      )}
    </>
  )
}
