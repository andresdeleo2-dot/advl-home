'use client'
// Ficha del tablero externo conectado a una épica («Del tablero · Caso Eugenia») y la insignia
// «↗ tablero» de las tareas que vienen de él. Solo lectura: unas fichas las manda su tablero
// y otras las arma la API al momento (`vivo`); aquí se pide GET /api/tableros una sola vez (promesa compartida en el módulo).
import { useEffect, useState } from 'react'
import { useAbierta, BotonPlegar } from './plegar'
import { notaUrl } from '@/lib/boveda'

type Ficha = {
  url?: string; actualizado?: string; casoActualizado?: string; resumen?: string
  ahora?: { que?: string; cuando?: string; quien?: string }[]
  alertas?: string[]; porAclarar?: number
  proximas?: { id?: string; titulo?: string; fecha?: string; quien?: string }[]
  cifras?: { t?: string; v?: number; u?: string }[]
  semaforo?: 'verde' | 'amarillo' | 'rojo'
  vivo?: boolean // la arma la API al momento (src/lib/fichasVivas.ts): no es una copia guardada
  obsidian?: string // ruta en la bóveda de la nota-tablero del asunto (la manda el tablero)
}
type Fila = { tablero: string; epica_id: string | null; nombre: string | null; url: string | null; ficha: Ficha | null; actualizado: string | null }

// Nota-tablero de cada asunto en Obsidian, por si la ficha guardada todavía no la trae.
const NOTA_OBSIDIAN: Record<string, string> = { eugenia: '04-finanzas/inmuebles/eugenia' }
const btnTop = { fontSize: 11.5, fontWeight: 700, color: '#16365F', textDecoration: 'none', border: '1px solid rgba(15,35,64,0.18)', borderRadius: 8, padding: '4px 9px', background: '#fff', display: 'inline-flex', alignItems: 'center' }

let cache: Promise<Fila[]> | null = null
function cargarFichas(): Promise<Fila[]> {
  if (!cache) {
    cache = fetch('/api/tableros', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : []))
      .then(d => (Array.isArray(d) ? (d as Fila[]) : []))
      .catch(() => { cache = null; return [] })
  }
  return cache
}

const SEMAFORO: Record<string, { c: string; l: string }> = {
  verde: { c: '#2E6E6E', l: 'Todo en orden' },
  amarillo: { c: '#C2933A', l: 'Con pendientes' },
  rojo: { c: '#B0522E', l: 'Necesita atención' },
}
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const fechaCorta = (s?: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '')
  return m ? `${Number(m[3])} ${MESES[Number(m[2]) - 1]}` : (s || '')
}
const hace = (iso?: string) => {
  const t = iso ? Date.parse(iso) : NaN
  if (!isFinite(t)) return ''
  const min = Math.max(0, Math.round((Date.now() - t) / 60000))
  if (min < 2) return 'hace un momento'
  if (min < 60) return `hace ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.round(h / 24)
  return d === 1 ? 'hace 1 día' : `hace ${d} días`
}
const mxn = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 })
/** Solo el dinero (MXN, USD) lleva $; lo demás es una cuenta con su unidad: «4», «0 de 20», «92.9 kg». */
const cifra = (v: number, u?: string) => {
  if (u !== 'MXN' && u !== 'USD') return `${decimal.format(v)}${u ? ` ${u}` : ''}`
  const a = Math.abs(v)
  return `${v < 0 ? '−' : ''}$${a >= 1e6 ? `${(a / 1e6).toFixed(2)} M` : mxn.format(a)}${u === 'USD' ? ' USD' : ''}`
}
const lbl = { font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase' as const, color: 'rgba(20,35,61,0.5)' }
const btnLink = { cursor: 'pointer', border: 'none', background: 'transparent', padding: 0, color: '#A87A2C', fontSize: 11.5, fontWeight: 700 }

export function InsigniaTablero({ origen }: { origen?: string }) {
  if (!origen) return null
  return (
    <span title={'Viene del tablero del caso: la fecha límite y el "hecho" se ponen al día desde allá'}
      style={{ flexShrink: 0, display: 'inline-block', marginLeft: 6, verticalAlign: 'middle', fontSize: 10, fontWeight: 700, lineHeight: 1, padding: '3px 6px', borderRadius: 99, background: 'rgba(15,35,64,0.06)', color: 'rgba(20,35,61,0.55)', whiteSpace: 'nowrap' }}>
      ↗ tablero
    </span>
  )
}

export default function FichaTablero({ epicaId }: { epicaId: string }) {
  const [fila, setFila] = useState<Fila | null>(null)
  const [masResumen, setMasResumen] = useState(false)
  const [verAlertas, setVerAlertas] = useState(false)
  const [abierta, alternar] = useAbierta('epicas.tablero.abierta.v1')
  useEffect(() => {
    let vivo = true
    cargarFichas().then(fs => { if (vivo) setFila(fs.find(f => f.epica_id === epicaId) || null) })
    return () => { vivo = false }
  }, [epicaId])
  if (!fila) return null

  const f: Ficha = fila.ficha && typeof fila.ficha === 'object' ? fila.ficha : {}
  const vacia = Object.keys(f).length === 0
  const nombre = fila.nombre || 'Tablero'
  const url = [f.url, fila.url].find(u => typeof u === 'string' && u.startsWith('https://'))
  const notaObs = (typeof f.obsidian === 'string' && /^[^:?#]+$/.test(f.obsidian) ? f.obsidian : '') || NOTA_OBSIDIAN[fila.tablero] || ''
  const sem = f.semaforo ? SEMAFORO[f.semaforo] : undefined
  const hace_ = hace(f.actualizado || fila.actualizado || undefined)
  const cuando = f.vivo ? 'en vivo' : hace_ && `actualizado ${hace_}`
  const ahora = (Array.isArray(f.ahora) ? f.ahora : []).slice(0, 5)
  const alertas = Array.isArray(f.alertas) ? f.alertas.filter(a => typeof a === 'string') : []
  const cifras = (Array.isArray(f.cifras) ? f.cifras : []).filter(c => typeof c?.v === 'number').slice(0, 3)
  const resumen = typeof f.resumen === 'string' ? f.resumen : ''

  return (
    <div style={{ margin: '0 0 18px', maxWidth: 600, padding: '13px 15px', borderRadius: 13, border: '1px solid rgba(15,35,64,0.12)', background: 'rgba(15,35,64,0.025)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {sem && <span title={sem.l} aria-label={sem.l} style={{ width: 9, height: 9, borderRadius: 99, background: sem.c, flexShrink: 0 }} />}
        <span style={{ ...lbl, color: '#16365F' }}>Del tablero · {nombre}</span>
        {cuando && !vacia && <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)' }}>{cuando}</span>}
        <span style={{ flex: 1 }} />
        {notaObs && <a href={notaUrl(notaObs)} className="ep-dest-btn" title="Abre en Obsidian el tablero con todas las notas del asunto" style={btnTop}>Obsidian ↗</a>}
        {url && <a href={url} target="_blank" rel="noopener" className="ep-dest-btn" style={btnTop}>Abrir tablero ↗</a>}
        <BotonPlegar abierta={abierta} onClick={() => alternar()} nombre="Del tablero" />
      </div>

      {!abierta ? null : vacia ? (
        <p style={{ margin: '8px 0 0', fontSize: 12.5, color: 'rgba(20,35,61,0.6)' }}>Se llena cuando abres el tablero en la app de la Mac</p>
      ) : (<>
        {resumen && (
          <div style={{ marginTop: 9 }}>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: '#14233D', ...(masResumen ? {} : { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as const, overflow: 'hidden' }) }}>{resumen}</p>
            {(resumen.length > 140 || masResumen) && <button type="button" onClick={() => setMasResumen(v => !v)} className="ep-dest-link" style={{ ...btnLink, marginTop: 3 }}>{masResumen ? 'ver menos' : 'ver más'}</button>}
          </div>
        )}

        {ahora.length > 0 && (
          <div style={{ marginTop: 11 }}>
            <div style={{ ...lbl, marginBottom: 6 }}>Lo que toca ahora</div>
            {ahora.map((a, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '3px 0', fontSize: 12.5, color: '#16365F' }}>
                <span style={{ flex: 1, minWidth: 0, fontWeight: 600 }}>{a?.que}</span>
                {a?.cuando && <span style={{ flexShrink: 0, fontSize: 11.5, color: '#A87A2C', fontWeight: 700 }}>{fechaCorta(a.cuando)}</span>}
                {a?.quien && <span style={{ flexShrink: 0, fontSize: 11.5, color: 'rgba(20,35,61,0.55)' }}>{a.quien}</span>}
              </div>
            ))}
          </div>
        )}

        {(alertas.length > 0 || (f.porAclarar ?? 0) > 0) && (
          <div style={{ marginTop: 10, display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'baseline' }}>
            {alertas.length > 0 && (
              <button type="button" onClick={() => setVerAlertas(v => !v)} aria-expanded={verAlertas} className="ep-dest-link" style={{ ...btnLink, color: '#B0522E' }}>
                {verAlertas ? '▾' : '▸'} {alertas.length} {alertas.length === 1 ? 'alerta' : 'alertas'}
              </button>
            )}
            {(f.porAclarar ?? 0) > 0 && <span style={{ fontSize: 11.5, fontWeight: 700, color: 'rgba(20,35,61,0.6)' }}>Por aclarar: {f.porAclarar}</span>}
          </div>
        )}
        {verAlertas && alertas.length > 0 && (
          <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 12.5, lineHeight: 1.45, color: '#14233D' }}>
            {alertas.map((a, i) => <li key={i}>{a}</li>)}
          </ul>
        )}

        {cifras.length > 0 && (
          <div style={{ marginTop: 11, display: 'grid', gridTemplateColumns: `repeat(${cifras.length}, minmax(0, 1fr))`, gap: 8 }}>
            {cifras.map((c, i) => (
              <div key={i} style={{ padding: '8px 10px', borderRadius: 10, background: '#fff', border: '1px solid rgba(15,35,64,0.08)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div style={{ fontSize: 10.5, lineHeight: 1.3, color: 'rgba(20,35,61,0.55)', marginBottom: 3 }}>{c.t}</div>
                <div style={{ fontSize: 15, fontWeight: 700, color: '#10233F' }}>{cifra(c.v as number, c.u)}</div>
              </div>
            ))}
          </div>
        )}
      </>)}
    </div>
  )
}
