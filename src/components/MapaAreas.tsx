'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { SIN_AREA, areaDe, agruparPorArea, rangoEstado } from '@/lib/areas'
import { esObsidian, nombreNota } from '@/lib/boveda'
import AreaIcon from './AreaIcon'

/* «Tus áreas»: el mapa del sistema en el inicio. Una tarjeta por área (Carrera, Negocio…) con
   sus épicas —primero las que están en curso—, cuántas tareas tiene abiertas cada una y sus
   accesos: la nota de Obsidian (📓), su tablero (↗) y el resto de sus ligas (⋯).
   Datos: /api/mapa (resumen ligero). Lo último que se vio se guarda en el navegador para que
   el mapa aparezca al instante y se refresque por detrás. */

type LinkMapa = { l: string; url: string; type: string; primary?: boolean }
type EpMapa = {
  id: string; name: string; color: string; status: string; categoria: string | null; fin: string | null
  links: LinkMapa[]; abiertas: number; vencidas: number; hoy: number; esperando: number
}
type Mapa = { hoy: string; epicas: EpMapa[] }

const CACHE = 'advl.mapa.v1'
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

function leerCache(): Mapa | null {
  try {
    const m = JSON.parse(localStorage.getItem(CACHE) || 'null')
    return m && Array.isArray(m.epicas) && typeof m.hoy === 'string' ? m : null
  } catch { return null }
}
const diasEntre = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000)
const fechaCorta = (iso: string) => { const [, m, d] = iso.split('-').map(Number); return `${d} ${MESES[(m || 1) - 1]}` }
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const sitio = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }
const etiqueta = (l: LinkMapa) => l.l?.trim() || (esObsidian(l.url) ? nombreNota(l.url) : sitio(l.url))

export default function MapaAreas() {
  const [mapa, setMapa] = useState<Mapa | null>(null)
  const [fallo, setFallo] = useState(false)
  const [abierta, setAbierta] = useState<string | null>(null)   // épica con sus ligas desplegadas
  const ultima = useRef(0)

  const cargar = useCallback(() => {
    ultima.current = Date.now()
    fetch('/api/mapa').then(r => r.json()).then(j => {
      if (!j?.ok || !Array.isArray(j.epicas)) throw new Error('mapa')
      const m: Mapa = { hoy: j.hoy, epicas: j.epicas }
      setMapa(m); setFallo(false)
      try { localStorage.setItem(CACHE, JSON.stringify(m)) } catch { /* sin almacenamiento */ }
    }).catch(() => setFallo(true))
  }, [])

  useEffect(() => {
    const c = leerCache()
    if (c) setMapa(c)
    cargar()
    // Al volver a la pestaña se refresca (si pasó más de un minuto): los conteos cambian en Mi día y Épicas.
    const alVolver = () => { if (Date.now() - ultima.current > 60_000) cargar() }
    window.addEventListener('focus', alVolver)
    return () => window.removeEventListener('focus', alVolver)
  }, [cargar])

  const { grupos, sueltas, resumen } = useMemo(() => {
    const todas = mapa?.epicas || []
    const conArea = todas.filter(e => areaDe(e.categoria).id !== SIN_AREA.id)
    const n = (r: 0 | 1 | 2) => conArea.filter(e => rangoEstado(e.status) === r).length
    return {
      grupos: agruparPorArea(conArea),
      sueltas: todas.filter(e => areaDe(e.categoria).id === SIN_AREA.id),
      resumen: { curso: n(0), alDia: n(1), pausa: n(2), abiertas: todas.reduce((s, e) => s + e.abiertas, 0), vencidas: todas.reduce((s, e) => s + e.vencidas, 0) },
    }
  }, [mapa])

  return (
    <section className="mb-7" aria-label="Tus áreas">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2.5">
        <div className="min-w-0">
          <h2 className="eyebrow">Tus áreas</h2>
          {mapa && (
            <p className="mt-2 text-[12.5px] leading-snug text-[rgba(20,35,61,0.62)]">
              <b className="font-bold text-[#14233D]">{resumen.curso}</b> {resumen.curso === 1 ? 'épica en curso' : 'épicas en curso'}
              {resumen.alDia > 0 && <> · {resumen.alDia} al día</>}
              {resumen.pausa > 0 && <> · {resumen.pausa} en pausa</>}
              {' · '}<b className="font-bold text-[#14233D]">{resumen.abiertas}</b> {resumen.abiertas === 1 ? 'tarea abierta' : 'tareas abiertas'}
              {resumen.vencidas > 0 && <> · <span className="font-semibold text-[#B0522E]">{plural(resumen.vencidas, 'vencida', 'vencidas')}</span></>}
            </p>
          )}
        </div>
        <div className="flex flex-shrink-0 items-center gap-2">
          <span className="mr-1 hidden items-center gap-3 text-[10.5px] font-semibold text-[rgba(20,35,61,0.45)] 2xl:flex" aria-hidden="true">
            <span className="inline-flex items-center gap-1.5"><span className="block h-[8px] w-[8px] rounded-full bg-[#16365F]" />en curso</span>
            <span className="inline-flex items-center gap-1"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#2E6E6E" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>al día</span>
            <span className="inline-flex items-center gap-1"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="rgba(20,35,61,0.4)" strokeWidth="3.4" strokeLinecap="round"><path d="M8 5v14M16 5v14" /></svg>en pausa</span>
          </span>
          <Link href="/dia" className="gold-fill rounded-[10px] px-3.5 py-2 text-[12px] font-bold no-underline">☀︎ Mi día</Link>
          <Link href="/epicas" className="rounded-[10px] border border-[rgba(15,35,64,0.12)] bg-white px-3.5 py-2 text-[12px] font-bold text-[#16365F] no-underline transition hover:border-[rgba(194,147,58,0.5)]">Épicas →</Link>
        </div>
      </div>

      {!mapa && !fallo && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="glass h-[132px] animate-pulse rounded-2xl" style={{ opacity: 0.6 }} />)}
        </div>
      )}

      {!mapa && fallo && (
        <div className="glass flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3">
          <span className="text-[12.5px] text-[rgba(20,35,61,0.6)]">No se pudo cargar el mapa de tus áreas.</span>
          <button onClick={cargar} className="ml-auto rounded-[9px] border border-[rgba(15,35,64,0.14)] bg-white px-3 py-1.5 text-[12px] font-bold text-[#16365F]">Reintentar</button>
        </div>
      )}

      {mapa && (
        <>
          <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {grupos.map(({ area, items }) => {
              const abiertas = items.reduce((s, e) => s + e.abiertas, 0)
              const partes = [
                plural(items.filter(e => rangoEstado(e.status) === 0).length, 'en curso', 'en curso'),
                plural(items.filter(e => rangoEstado(e.status) === 1).length, 'al día', 'al día'),
                plural(items.filter(e => rangoEstado(e.status) === 2).length, 'en pausa', 'en pausa'),
              ].filter(p => !p.startsWith('0 '))
              return (
                <article key={area.id} className="glass overflow-hidden rounded-2xl" style={{ borderTop: `3px solid ${area.color}` }}>
                  <header className="flex items-center gap-3 px-4 pb-2 pt-3.5">
                    <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[11px]" style={{ background: `${area.color}1C`, color: area.color }}>
                      <AreaIcon area={area} size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="serif truncate text-[#10233F]" style={{ fontSize: 21, fontWeight: 600, lineHeight: 1.05 }}>{area.nombre}</h3>
                      <p className="mt-1 truncate text-[11px] font-medium text-[rgba(20,35,61,0.5)]">{partes.join(' · ')}</p>
                    </div>
                    <div className="flex-shrink-0 text-right" title={plural(abiertas, 'tarea abierta', 'tareas abiertas')}>
                      <div className="serif text-[#10233F]" style={{ fontSize: 25, fontWeight: 600, lineHeight: 1, fontFeatureSettings: '"lnum" 1' }}>{abiertas}</div>
                      <div className="mt-0.5 text-[9.5px] font-bold uppercase tracking-[.12em] text-[rgba(20,35,61,0.38)]">por hacer</div>
                    </div>
                  </header>
                  <ul className="m-0 list-none px-2 pb-2.5">
                    {items.map(e => (
                      <FilaEpica key={e.id} e={e} hoy={mapa.hoy} color={area.color} abierta={abierta === e.id} alternar={() => setAbierta(a => (a === e.id ? null : e.id))} />
                    ))}
                  </ul>
                </article>
              )
            })}
          </div>
          {sueltas.length > 0 && (
            <p className="mt-2.5 text-[11.5px] text-[rgba(20,35,61,0.5)]">
              Bandejas:{' '}
              {sueltas.map((e, i) => (
                <span key={e.id}>
                  {i > 0 && ' · '}
                  <Link href={`/epicas?e=${encodeURIComponent(e.id)}&ir=epica`} className="font-semibold text-[#16365F] no-underline hover:underline">{e.name}</Link>
                  {e.abiertas > 0 && <span> ({e.abiertas})</span>}
                </span>
              ))}
            </p>
          )}
        </>
      )}
    </section>
  )
}

function FilaEpica({ e, hoy, color, abierta, alternar }: { e: EpMapa; hoy: string; color: string; abierta: boolean; alternar: () => void }) {
  const r = rangoEstado(e.status)
  const riesgo = e.status === 'En riesgo'
  const notas = e.links.filter(l => esObsidian(l.url))
  const web = e.links.filter(l => !esObsidian(l.url))
  const tablero = web.find(l => l.primary) || web.find(l => l.type === 'Dashboard') || null
  const nota = notas[0] || null
  const hayMas = e.links.length > (nota ? 1 : 0) + (tablero ? 1 : 0)
  const fin = e.fin ? e.fin.slice(0, 10) : null
  const d = fin && r !== 2 ? diasEntre(hoy, fin) : null
  const dias = d != null && Number.isFinite(d) ? d : null
  const estado = r === 1 ? 'Al día' : r === 2 ? 'En pausa' : riesgo ? 'En riesgo' : 'En curso'
  const hayAvisos = riesgo || e.vencidas > 0 || dias != null
  return (
    <li>
      <div className="mapa-fila flex items-start gap-2 rounded-[10px] px-2 py-[6px]">
        <span className="mt-[3px]"><Estado r={r} riesgo={riesgo} color={e.color} /></span>
        <div className="min-w-0 flex-1">
          <Link href={`/epicas?e=${encodeURIComponent(e.id)}&ir=epica`} title={`${e.name} · ${estado} · abrir en Épicas`}
            className="clamp-2 text-[13.5px] leading-[1.3] no-underline hover:underline"
            style={{ fontWeight: r === 0 ? 700 : 600, color: r === 2 ? 'rgba(20,35,61,0.5)' : '#14233D' }}>
            {e.name}
          </Link>
          {hayAvisos && (
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {riesgo && <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: 'rgba(176,82,46,0.10)', color: '#B0522E' }}>en riesgo</span>}
              {dias != null && (
                <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" title={`Termina el ${fechaCorta(fin!)}`}
                  style={dias < 0 ? { background: 'rgba(176,82,46,0.10)', color: '#B0522E' } : { background: 'rgba(194,147,58,0.14)', color: '#8A6520' }}>
                  {dias < 0 ? `terminaba el ${fechaCorta(fin!)}` : dias === 0 ? 'termina hoy' : dias === 1 ? 'falta 1 día' : `faltan ${dias} días`}
                </span>
              )}
              {e.vencidas > 0 && (
                <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: 'rgba(176,82,46,0.10)', color: '#B0522E' }} title={plural(e.vencidas, 'tarea con fecha de entrega vencida', 'tareas con fecha de entrega vencida')}>
                  {plural(e.vencidas, 'vencida', 'vencidas')}
                </span>
              )}
            </div>
          )}
        </div>
        <span className="mt-[2px] w-[22px] flex-shrink-0 text-right text-[12px] font-bold tabular-nums" style={{ color: e.abiertas > 0 ? (r === 0 ? color : 'rgba(20,35,61,0.55)') : 'rgba(20,35,61,0.25)' }}
          title={plural(e.abiertas, 'tarea abierta', 'tareas abiertas')}>
          {e.abiertas > 0 ? e.abiertas : '·'}
        </span>
        <span className="-mt-[2px] flex flex-shrink-0 items-center gap-0.5">
          {nota && <a href={nota.url} className="mapa-ico" title={`Nota en Obsidian: ${etiqueta(nota)}`} aria-label={`Abrir la nota ${etiqueta(nota)} en Obsidian`}>📓</a>}
          {tablero && <a href={tablero.url} target="_blank" rel="noopener noreferrer" className="mapa-ico" title={`Abrir ${etiqueta(tablero)}`} aria-label={`Abrir ${etiqueta(tablero)}`}>↗</a>}
          {hayMas && (
            <button type="button" onClick={alternar} className="mapa-ico" aria-expanded={abierta} title={abierta ? 'Ocultar sus ligas' : `Ver sus ${e.links.length} ligas`} aria-label={`Ligas de ${e.name}`}
              style={abierta ? { background: 'rgba(194,147,58,0.16)', color: '#8A6520' } : undefined}>⋯</button>
          )}
        </span>
      </div>
      {abierta && (
        <div className="animate-fade mb-1.5 ml-[26px] mr-2 mt-0.5 flex flex-col gap-2 rounded-[10px] bg-[#FBFAF6] px-2.5 py-2.5" style={{ border: '1px solid rgba(15,35,64,0.07)' }}>
          {notas.length > 0 && <Ligas titulo="Notas en Obsidian" xs={notas} obsidian />}
          {web.length > 0 && <Ligas titulo="Tableros y ligas" xs={web} />}
        </div>
      )}
    </li>
  )
}

function Ligas({ titulo, xs, obsidian }: { titulo: string; xs: LinkMapa[]; obsidian?: boolean }) {
  return (
    <div>
      <div className="mb-1.5 text-[9.5px] font-bold uppercase tracking-[.12em] text-[rgba(20,35,61,0.42)]">{titulo}</div>
      <div className="flex flex-wrap gap-1.5">
        {xs.map((l, i) => (
          <a key={i} href={l.url} {...(obsidian ? {} : { target: '_blank', rel: 'noopener noreferrer' })} title={obsidian ? `Abrir en Obsidian: ${etiqueta(l)}` : l.url}
            className="mapa-liga inline-flex max-w-full items-center gap-1.5 rounded-full border bg-white px-2.5 py-1 text-[11.5px] font-semibold no-underline">
            <span aria-hidden="true" className="flex-shrink-0 text-[10.5px] opacity-70">{obsidian ? '📓' : '↗'}</span>
            <span className="truncate">{etiqueta(l)}</span>
          </a>
        ))}
      </div>
    </div>
  )
}

/** Marca del estado: punto del color de la épica (en curso), palomita (al día) o pausa. */
function Estado({ r, riesgo, color }: { r: 0 | 1 | 2; riesgo: boolean; color: string }) {
  const caja = 'flex h-4 w-4 flex-shrink-0 items-center justify-center'
  if (r === 1) return (
    <span className={caja} aria-hidden="true">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#2E6E6E" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
    </span>
  )
  if (r === 2) return (
    <span className={caja} aria-hidden="true">
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="rgba(20,35,61,0.38)" strokeWidth="3.2" strokeLinecap="round"><path d="M8 5v14M16 5v14" /></svg>
    </span>
  )
  const c = riesgo ? '#B0522E' : color
  return <span className={caja} aria-hidden="true"><span className="block h-[9px] w-[9px] rounded-full" style={{ background: c, boxShadow: `0 0 0 3px ${/^#[0-9a-f]{6}$/i.test(c) ? c + '24' : 'rgba(15,35,64,0.08)'}` }} /></span>
}
