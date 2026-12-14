'use client'

// «Tu peso en el tiempo» (pestaña Hoy): TODO tu historial en una gráfica que se lee de un vistazo, con una sola métrica a
// la vez (peso, % de grasa, masa grasa o masa magra), los récords del rango y una tabla año por año. Los huecos largos
// (p. ej. 2021–2024 sin medirte) cortan la línea y se marcan, para que la gráfica no invente una bajada o subida recta.

import { useMemo, useState } from 'react'
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ReferenceArea,
} from 'recharts'
import type { PesoRecord } from '@/lib/peso'
import { pesoParaIMC } from '@/lib/peso-perfil'
import { usePerfil } from './perfil-context'
import { COLOR, Panel, Segmented } from './ui'
import { useReducirMovimiento } from './metricas'

type Metrica = 'peso' | 'grasa_pct' | 'grasa_kg' | 'magra_kg'
type Rango = 'todo' | '24' | '12' | '6'

const METRICAS: { value: Metrica; label: string; unidad: string; color: string; bajarEsBueno: boolean }[] = [
  { value: 'peso', label: 'Peso', unidad: 'kg', color: COLOR.navy, bajarEsBueno: true },
  { value: 'grasa_pct', label: '% grasa', unidad: '%', color: '#c2410c', bajarEsBueno: true },
  { value: 'grasa_kg', label: 'Grasa (kg)', unidad: 'kg', color: '#b45309', bajarEsBueno: true },
  { value: 'magra_kg', label: 'Masa magra (kg)', unidad: 'kg', color: '#15803d', bajarEsBueno: false },
]
const RANGOS: { value: Rango; label: string }[] = [
  { value: 'todo', label: 'Todo' }, { value: '24', label: '2 años' }, { value: '12', label: '1 año' }, { value: '6', label: '6 meses' },
]
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** Más de esto sin medirte = hueco: la línea se corta ahí y el hueco se dibuja angosto (ANCHO_HUECO días). */
const HUECO_DIAS = 180
const ANCHO_HUECO = 75
const DIA = 86_400_000

const t = (iso: string) => Date.parse(`${iso}T12:00:00`)
const mesAnio = (iso: string) => `${MESES[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
const diaMes = (iso: string) => `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1]} ${iso.slice(2, 4)}`
const f1 = (n: number) => n.toFixed(1)
const conSigno = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${f1(Math.abs(n))}`

function valor(r: PesoRecord, m: Metrica): number | null {
  if (r.peso == null) return null
  if (m === 'peso') return r.peso
  if (r.pct_grasa == null) return null
  if (m === 'grasa_pct') return r.pct_grasa
  const grasa = (r.peso * r.pct_grasa) / 100
  return m === 'grasa_kg' ? grasa : r.peso - grasa
}

type Punto = { x: number; t: number; fecha: string; v: number | null }

export default function HistoriaPeso({ data }: { data: PesoRecord[] }) {
  const perfil = usePerfil()
  const reducir = useReducirMovimiento()
  const [metrica, setMetrica] = useState<Metrica>('peso')
  const [rango, setRango] = useState<Rango>('todo')
  const def = METRICAS.find(m => m.value === metrica)!

  const todos = useMemo(
    () => data.filter(r => r.peso != null).sort((a, b) => a.fecha.localeCompare(b.fecha)),
    [data],
  )
  const ultimaFecha = todos.at(-1)?.fecha ?? ''

  const enRango = useMemo(() => {
    if (rango === 'todo' || !ultimaFecha) return todos
    const d = new Date(`${ultimaFecha}T12:00:00`)
    d.setMonth(d.getMonth() - Number(rango))
    const desde = d.toISOString().slice(0, 10)
    return todos.filter(r => r.fecha >= desde)
  }, [todos, rango, ultimaFecha])

  // Puntos de la gráfica. `x` es el tiempo con los huecos largos encogidos a ANCHO_HUECO días (si no, 4 años sin
  // medirte se comen media gráfica); un null entre las dos mediciones corta la línea. Las marcas del eje son el 1.º de
  // ene/abr/jul/oct de cada tramo, puestas en la misma escala encogida.
  const { puntos, huecos, marcas } = useMemo(() => {
    const puntos: Punto[] = []
    const huecos: { de: number; a: number; dias: number }[] = []
    const tramos: { t0: number; t1: number; x0: number }[] = []
    let prev: Punto | null = null
    for (const r of enRango) {
      const v = valor(r, metrica)
      if (v == null) continue
      const tr = t(r.fecha)
      let x: number
      if (!prev) { x = tr; tramos.push({ t0: tr, t1: tr, x0: tr }) }
      else if (tr - prev.t > HUECO_DIAS * DIA) {
        x = prev.x + ANCHO_HUECO * DIA
        huecos.push({ de: prev.x, a: x, dias: Math.round((tr - prev.t) / DIA) })
        puntos.push({ x: (prev.x + x) / 2, t: (prev.t + tr) / 2, fecha: '', v: null })
        tramos.push({ t0: tr, t1: tr, x0: x })
      } else { x = prev.x + (tr - prev.t) }
      tramos[tramos.length - 1].t1 = tr
      const p = { x, t: tr, fecha: r.fecha, v }
      puntos.push(p)
      prev = p
    }
    // Marcas del eje: trimestres dentro de cada tramo (cada 6 meses si el rango es largo).
    const span = tramos.reduce((a, tr) => a + (tr.t1 - tr.t0), 0) / DIA
    const cada = span > 900 ? 6 : span > 300 ? 3 : 1
    const marcas: { x: number; label: string }[] = []
    for (const tr of tramos) {
      const d = new Date(tr.t0); d.setDate(1); d.setHours(12, 0, 0, 0)
      while (d.getTime() <= tr.t1) {
        if (d.getTime() >= tr.t0 && d.getMonth() % cada === 0) {
          marcas.push({ x: tr.x0 + (d.getTime() - tr.t0), label: `${MESES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` })
        }
        d.setMonth(d.getMonth() + 1)
      }
      if (!marcas.some(m => Math.abs(m.x - tr.x0) < 25 * DIA)) {
        const d0 = new Date(tr.t0)
        marcas.push({ x: tr.x0, label: `${MESES[d0.getMonth()]} ${String(d0.getFullYear()).slice(2)}` })
      }
    }
    marcas.sort((a, b) => a.x - b.x)
    return { puntos, huecos, marcas }
  }, [enRango, metrica])
  const etiquetaX = useMemo(() => new Map(marcas.map(m => [m.x, m.label])), [marcas])

  const conValor = puntos.filter((p): p is Punto & { v: number } => p.v != null)
  const primero = conValor[0]
  const ultimo = conValor.at(-1)
  const minimo = conValor.reduce<typeof primero | undefined>((a, p) => (!a || p.v < a.v ? p : a), undefined)
  const maximo = conValor.reduce<typeof primero | undefined>((a, p) => (!a || p.v > a.v ? p : a), undefined)
  const cambio = primero && ultimo ? ultimo.v - primero.v : null
  const imc25 = metrica === 'peso' ? Math.round(pesoParaIMC(perfil, 25) * 10) / 10 : null

  // Año por año (de la métrica elegida, con todas las mediciones; no depende del rango).
  const anios = useMemo(() => {
    const m = new Map<string, number[]>()
    for (const r of todos) {
      const v = valor(r, metrica)
      if (v == null) continue
      const y = r.fecha.slice(0, 4)
      m.set(y, [...(m.get(y) ?? []), v])
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([anio, vs]) => ({
      anio, n: vs.length, ini: vs[0], fin: vs[vs.length - 1], min: Math.min(...vs), max: Math.max(...vs),
    }))
  }, [todos, metrica])

  const tono = (delta: number) => {
    if (Math.abs(delta) < 0.05) return COLOR.muted
    const bueno = def.bajarEsBueno ? delta < 0 : delta > 0
    return bueno ? '#15803d' : '#b91c1c'
  }

  if (!todos.length) return null
  const u = def.unidad === '%' ? ' %' : ` ${def.unidad}`

  return (
    <Panel
      eyebrow="Tu historial" icon="📉" title="Tu peso en el tiempo" plegar="historia"
      subtitle={`${todos.length} mediciones · ${mesAnio(todos[0].fecha)} → ${mesAnio(ultimaFecha)}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented<Metrica> ariaLabel="Qué ver" value={metrica} onChange={setMetrica} options={METRICAS.map(m => ({ value: m.value, label: m.label }))} />
        <Segmented<Rango> ariaLabel="Periodo" value={rango} onChange={setRango} options={RANGOS} />
      </div>

      {/* Lo principal, en grande: dónde estás y cuánto cambió en el periodo */}
      {ultimo && (
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Cifra rotulo="Ahora" valor={`${f1(ultimo.v)}${u}`} pie={diaMes(ultimo.fecha)} />
          <Cifra rotulo={rango === 'todo' ? 'Cambio total' : 'Cambio en el periodo'} valor={cambio != null ? `${conSigno(cambio)}${u}` : '—'}
            pie={primero ? `desde ${diaMes(primero.fecha)}` : ''} color={cambio != null ? tono(cambio) : undefined} />
          {minimo && <Cifra rotulo="Más bajo" valor={`${f1(minimo.v)}${u}`} pie={diaMes(minimo.fecha)} />}
          {maximo && <Cifra rotulo="Más alto" valor={`${f1(maximo.v)}${u}`} pie={diaMes(maximo.fecha)} />}
        </div>
      )}

      <div className="mt-4" role="img"
        aria-label={`${def.label}: ${conValor.length} mediciones${ultimo ? `, la última ${f1(ultimo.v)}${u} el ${diaMes(ultimo.fecha)}` : ''}${minimo ? `, la más baja ${f1(minimo.v)}${u}` : ''}${maximo ? `, la más alta ${f1(maximo.v)}${u}` : ''}.`}>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={puntos} margin={{ top: 10, right: 10, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(15,35,64,0.08)" vertical={false} />
            <XAxis dataKey="x" type="number" domain={['dataMin', 'dataMax']} padding={{ left: 10, right: 10 }}
              ticks={marcas.map(m => m.x)} interval="preserveStartEnd" tickFormatter={(x: number) => etiquetaX.get(x) ?? ''}
              tick={{ fontSize: 11, fill: COLOR.muted }} tickLine={false} axisLine={{ stroke: COLOR.lineStrong }} minTickGap={18} />
            <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: COLOR.muted }} width={38} tickLine={false} axisLine={false}
              tickFormatter={(v: number) => String(Math.round(v))} />
            {huecos.map(h => (
              <ReferenceArea key={h.de} x1={h.de} x2={h.a} fill="rgba(15,35,64,0.045)" strokeOpacity={0}
                label={{ value: h.dias >= 540 ? `${Math.round(h.dias / 365)} años sin medir` : `${Math.round(h.dias / 30)} meses sin medir`, position: 'insideTop', fontSize: 10.5, fill: COLOR.muted }} />
            ))}
            {imc25 != null && (
              <ReferenceLine y={imc25} stroke="#b45309" strokeDasharray="3 4" ifOverflow="extendDomain"
                label={{ value: `IMC 25 · ${f1(imc25)} kg`, position: 'insideBottomRight', fontSize: 10.5, fill: '#b45309' }} />
            )}
            <Tooltip
              cursor={{ stroke: COLOR.lineStrong, strokeDasharray: '3 3' }}
              content={p => {
                const pt = p.payload?.[0]?.payload as Punto | undefined
                if (!p.active || !pt || pt.v == null) return null
                return (
                  <div className="rounded-lg px-3 py-2" style={{ background: '#fff', border: `1px solid ${COLOR.lineStrong}`, boxShadow: '0 8px 20px -12px rgba(15,35,64,.5)' }}>
                    <div style={{ fontSize: 11.5, color: COLOR.muted }}>{diaMes(pt.fecha)}</div>
                    <div className="tabular-nums" style={{ fontSize: 16, fontWeight: 700, color: COLOR.navy }}>{f1(pt.v)}{u}</div>
                  </div>
                )
              }}
            />
            <Line type="monotone" dataKey="v" stroke={def.color} strokeWidth={2.75} isAnimationActive={!reducir}
              dot={{ r: 3.5, fill: def.color, stroke: '#fff', strokeWidth: 1.5 }} activeDot={{ r: 6, stroke: '#fff', strokeWidth: 2 }} connectNulls={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {metrica !== 'peso' && conValor.length < enRango.length && (
        <p className="mt-1" style={{ fontSize: 12, color: COLOR.muted }}>Solo las mediciones con % de grasa ({conValor.length} de {enRango.length}).</p>
      )}

      {/* Año por año */}
      <details className="mt-4 group">
        <summary className="cursor-pointer select-none" style={{ fontSize: 13, fontWeight: 700, color: COLOR.navy }}>
          Año por año <span style={{ fontWeight: 500, color: COLOR.muted }}>· {def.label.toLowerCase()}</span>
        </summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full tabular-nums" style={{ fontSize: 13, borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ color: COLOR.muted, fontSize: 11.5, textAlign: 'right' }}>
                <th style={{ textAlign: 'left', padding: '6px 8px', fontWeight: 600 }}>Año</th>
                <th style={{ padding: '6px 8px', fontWeight: 600 }}>Mediciones</th>
                <th style={{ padding: '6px 8px', fontWeight: 600 }}>Empezó</th>
                <th style={{ padding: '6px 8px', fontWeight: 600 }}>Terminó</th>
                <th style={{ padding: '6px 8px', fontWeight: 600 }}>Cambio</th>
                <th style={{ padding: '6px 8px', fontWeight: 600 }}>Más bajo</th>
                <th style={{ padding: '6px 8px', fontWeight: 600 }}>Más alto</th>
              </tr>
            </thead>
            <tbody>
              {anios.map(a => (
                <tr key={a.anio} style={{ borderTop: `1px solid ${COLOR.line}`, textAlign: 'right' }}>
                  <td style={{ textAlign: 'left', padding: '7px 8px', fontWeight: 700, color: COLOR.navy }}>{a.anio}</td>
                  <td style={{ padding: '7px 8px', color: COLOR.muted }}>{a.n}</td>
                  <td style={{ padding: '7px 8px' }}>{f1(a.ini)}</td>
                  <td style={{ padding: '7px 8px' }}>{f1(a.fin)}</td>
                  <td style={{ padding: '7px 8px', fontWeight: 700, color: a.n > 1 ? tono(a.fin - a.ini) : COLOR.muted }}>{a.n > 1 ? conSigno(a.fin - a.ini) : '—'}</td>
                  <td style={{ padding: '7px 8px' }}>{f1(a.min)}</td>
                  <td style={{ padding: '7px 8px' }}>{f1(a.max)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Panel>
  )
}

function Cifra({ rotulo, valor, pie, color }: { rotulo: string; valor: string; pie: string; color?: string }) {
  return (
    <div className="rounded-xl px-3.5 py-2.5 min-w-0" style={{ background: COLOR.card2, border: `1px solid ${COLOR.line}` }}>
      <div style={{ font: '800 10.5px/1.2 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: COLOR.goldText }}>{rotulo}</div>
      <div className="serif tabular-nums mt-0.5" style={{ fontSize: 24, lineHeight: 1.1, fontWeight: 600, color: color ?? COLOR.navy }}>{valor}</div>
      <div className="mt-0.5 truncate" style={{ fontSize: 12, color: COLOR.muted }}>{pie}</div>
    </div>
  )
}
