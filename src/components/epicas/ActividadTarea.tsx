'use client'

/** «Información» y «Actividad» de una tarea: cuándo se creó, dónde vive, cuánto se ha trabajado y
 *  una línea de tiempo con TODO lo que le ha pasado. Mezcla tres fuentes:
 *   1. El historial que escribe la base (trigger de sql/epicas-26-actividad.sql): alta + cada campo
 *      que cambió, con su valor de antes y de después. Llega por /api/tareas/actividad.
 *   2. Los comentarios (y sus ediciones) que ya viven en la tarea.
 *   3. La bitácora de avance (días trabajados, minutos, % y nota) y los ciclos de una recurrente.
 *  Se monta en la ficha de Épicas (que también usan Roadmap y Mi día) y en el detalle de Tiempo. */

import { useEffect, useMemo, useState } from 'react'
import type { EpicaTask, EpicaFeature } from '@/lib/supabase'

type EpicaMini = { id: string; name: string; color: string; features?: EpicaFeature[] }
type Evento = { id: number; at: string; tipo: 'creada' | 'cambio'; campo: string | null; antes: unknown; despues: unknown; veces: number }
type Item = {
  key: string
  at: string          // ISO para ordenar
  sinHora?: boolean   // viene de un 'YYYY-MM-DD' (no sabemos la hora)
  grupo: 'cambios' | 'comentarios' | 'trabajo'
  icono: string
  color: string
  titulo: React.ReactNode
  detalle?: React.ReactNode
}

const INK = '#14233D'
const MUTED = 'rgba(20,35,61,0.55)'
const FAINT = 'rgba(20,35,61,0.42)'
const LINE = 'rgba(15,35,64,0.10)'

const CAMPO: Record<string, string> = {
  titulo: 'Título', estado: 'Estado', prioridad: 'Prioridad', dificultad: 'Dificultad', nota: 'Nota', resumen: 'Resumen',
  avance: 'Avance', plan: 'Día planeado', vence: 'Fecha límite', done_at: 'Fecha de terminada', epica_id: 'Épica',
  feature_id: 'Feature', iniciativa_id: 'Iniciativa', responsable: 'Responsable', persona_nombre: 'Persona',
  waiting_for: 'En espera', blocked_by_task_id: 'Depende de', est_min: 'Estimado', subtasks: 'Subtareas', links: 'Links',
  repeat_every: 'Repetición', repeat_unit: 'Repetición', repeat_until: 'Repetir hasta', remind_at: 'Recordatorio',
}
const ESPERA: Record<string, string> = { email: 'un correo', respuesta: 'una respuesta', comentario: 'un comentario', otro: 'algo', tarea: 'otra tarea' }
const PRIO: Record<string, string> = { alta: 'Alta', media: 'Media', baja: 'Baja' }
const DIF: Record<string, string> = { facil: 'Fácil', media: 'Media', dificil: 'Difícil' }
const ESTADO_COLOR: Record<string, string> = { Terminada: '#2E6E6E', 'En curso': '#2E5A9E', Esperando: '#A87A2C', 'Por hacer': '#5B6B86', Bloqueada: '#B0522E' }

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const fechaCorta = (d: string) => cap(new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''))
const fechaLarga = (d: string) => new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })
const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })
const isoDia = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const minutos = (m: number) => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${r} min` }
const sinHtml = (s: string) => s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n{3,}/g, '\n\n').trim()

function hace(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'hace un momento'
  if (s < 3600) return `hace ${Math.round(s / 60)} min`
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`
  const d = Math.round(s / 86400)
  if (d < 31) return `hace ${d} ${d === 1 ? 'día' : 'días'}`
  const m = Math.round(d / 30)
  return `hace ${m} ${m === 1 ? 'mes' : 'meses'}`
}

function etiquetaDia(dia: string, hoy: string): string {
  if (dia === hoy) return 'Hoy'
  const ayer = isoDia(new Date(new Date(hoy + 'T12:00:00').getTime() - 86400000).toISOString())
  if (dia === ayer) return 'Ayer'
  const d = new Date(dia + 'T12:00:00')
  const mismoAño = d.getFullYear() === new Date().getFullYear()
  return cap(d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', ...(mismoAño ? {} : { year: 'numeric' }) }))
}

const Chip = ({ children, color = INK, tachado }: { children: React.ReactNode; color?: string; tachado?: boolean }) => (
  <span style={{ display: 'inline-block', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', verticalAlign: 'bottom', padding: '1px 7px', borderRadius: 6, background: tachado ? 'rgba(15,35,64,0.04)' : 'rgba(15,35,64,0.06)', color: tachado ? FAINT : color, fontWeight: 700, fontSize: 11.5, textDecoration: tachado ? 'line-through' : 'none' }}>{children}</span>
)
const Vacio = () => <span style={{ color: FAINT, fontStyle: 'italic' }}>nada</span>

export default function ActividadTarea({ task, epicas, nombreTarea, variante = 'rail' }: {
  task: EpicaTask
  epicas: EpicaMini[]
  /** Para «Depende de»: el título de otra tarea por su id. */
  nombreTarea?: (id: string) => string | undefined
  /** 'rail' = columna lateral de la ficha grande; 'seccion' = bloque al final de la ficha chica. */
  variante?: 'rail' | 'seccion'
}) {
  const [eventos, setEventos] = useState<Evento[]>([])
  const [creadaAt, setCreadaAt] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [sinTabla, setSinTabla] = useState(false)
  const [filtro, setFiltro] = useState<'todo' | 'cambios' | 'comentarios' | 'trabajo'>('todo')
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set())
  const [verTodo, setVerTodo] = useState(false)

  // Se relee al abrir y cada vez que la tarea se guarda (updatedAt cambia); con pausa para no pedirlo
  // en cada tecla mientras se autoguarda.
  useEffect(() => {
    if (!task.id) { setCargando(false); return }
    let vivo = true
    const tm = setTimeout(async () => {
      try {
        const r = await fetch(`/api/tareas/actividad?id=${encodeURIComponent(task.id!)}`, { cache: 'no-store' })
        const j = await r.json()
        if (!vivo || !j.ok) return
        setEventos(j.eventos || []); setCreadaAt(j.createdAt || null); setSinTabla(!!j.sinTabla)
      } catch { /* sin red: se queda con lo que ya tenía */ }
      finally { if (vivo) setCargando(false) }
    }, eventosCargados(task.id) ? 700 : 0)
    return () => { vivo = false; clearTimeout(tm) }
  }, [task.id, task.updatedAt])

  const epicaDe = (id: unknown) => epicas.find(e => e.id === id)
  const featureDe = (id: unknown) => { for (const e of epicas) { const f = (e.features || []).find(x => x.id === id); if (f) return { e, f } } return null }
  const iniciativaDe = (id: unknown) => { for (const e of epicas) for (const f of e.features || []) { const i = (f.iniciativas || []).find(x => x.id === id); if (i) return i } return null }

  const valor = (campo: string, v: unknown): React.ReactNode => {
    if (v == null || v === '') return <Vacio />
    switch (campo) {
      case 'estado': return <Chip color={ESTADO_COLOR[String(v)] || INK}>{String(v)}</Chip>
      case 'prioridad': return <Chip>{PRIO[String(v)] || String(v)}</Chip>
      case 'dificultad': return <Chip>{DIF[String(v)] || String(v)}</Chip>
      case 'plan': case 'vence': case 'done_at': case 'repeat_until': return <Chip>{fechaCorta(String(v))}</Chip>
      case 'remind_at': return <Chip>{fechaCorta(String(v))}, {hora(String(v))}</Chip>
      case 'avance': return <Chip>{String(v)}%</Chip>
      case 'est_min': return <Chip>{minutos(Number(v))}</Chip>
      case 'epica_id': { const e = epicaDe(v); return e ? <Chip color={e.color}>{e.name}</Chip> : <Chip>otra épica</Chip> }
      case 'feature_id': { const r = featureDe(v); return r ? <Chip color={r.f.color || INK}>{r.f.t}</Chip> : <Chip tachado>feature borrado</Chip> }
      case 'iniciativa_id': { const i = iniciativaDe(v); return i ? <Chip>{i.nombre}</Chip> : <Chip tachado>iniciativa borrada</Chip> }
      case 'waiting_for': return <Chip color="#A87A2C">{ESPERA[String(v)] || String(v)}</Chip>
      case 'blocked_by_task_id': return <Chip>{nombreTarea?.(String(v)) || 'otra tarea'}</Chip>
      case 'repeat_unit': return <Chip>{({ dia: 'días', semana: 'semanas', mes: 'meses', año: 'años' } as Record<string, string>)[String(v)] || String(v)}</Chip>
      default: return <Chip>{String(v)}</Chip>
    }
  }

  /** Subtareas y links: qué se agregó, quitó, palomeó o despalomeó. */
  const diffLista = (campo: 'subtasks' | 'links', antes: unknown, despues: unknown): React.ReactNode => {
    type S = { id?: string; t?: string; done?: boolean; label?: string; url?: string }
    const A = (Array.isArray(antes) ? antes : []) as S[]
    const D = (Array.isArray(despues) ? despues : []) as S[]
    const llave = (x: S) => campo === 'subtasks' ? (x.id || x.t || '') : (x.url || x.label || '')
    const nombre = (x: S) => campo === 'subtasks' ? (x.t || '') : (x.label || x.url || '')
    const mA = new Map(A.map(x => [llave(x), x])), mD = new Map(D.map(x => [llave(x), x]))
    const partes: React.ReactNode[] = []
    const add = D.filter(x => !mA.has(llave(x))), del = A.filter(x => !mD.has(llave(x)))
    const hechas = campo === 'subtasks' ? D.filter(x => mA.has(llave(x)) && x.done && !mA.get(llave(x))!.done) : []
    const reabiertas = campo === 'subtasks' ? D.filter(x => mA.has(llave(x)) && !x.done && mA.get(llave(x))!.done) : []
    const renom = campo === 'subtasks' ? D.filter(x => mA.has(llave(x)) && (mA.get(llave(x))!.t || '') !== (x.t || '')) : []
    const fila = (sig: string, color: string, xs: S[], tachado = false) => xs.length > 0 && (
      <div key={sig} style={{ display: 'flex', gap: 6, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 800, color, fontSize: 11, minWidth: 12 }}>{sig}</span>
        {xs.slice(0, 6).map((x, k) => <Chip key={k} tachado={tachado}>{nombre(x)}</Chip>)}
        {xs.length > 6 && <span style={{ fontSize: 11, color: FAINT }}>y {xs.length - 6} más</span>}
      </div>
    )
    partes.push(fila('+', '#2E6E6E', add), fila('−', '#B0522E', del, true), fila('✓', '#2E6E6E', hechas), fila('↺', '#A87A2C', reabiertas), fila('✎', '#2E5A9E', renom))
    const hay = partes.filter(Boolean)
    if (!hay.length) return <span style={{ color: MUTED }}>se reacomodaron</span>
    return <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 3 }}>{hay}</div>
  }

  const items = useMemo<Item[]>(() => {
    const out: Item[] = []
    const tieneCreada = eventos.some(e => e.tipo === 'creada')
    for (const ev of eventos) {
      if (ev.tipo === 'creada') {
        const d = (ev.despues || {}) as Record<string, unknown>
        const e = epicaDe(d.epica_id), f = featureDe(d.feature_id)?.f, i = iniciativaDe(d.iniciativa_id)
        out.push({ key: `ev${ev.id}`, at: ev.at, grupo: 'cambios', icono: '✦', color: '#C2933A',
          titulo: <>Se creó la tarea</>,
          detalle: (e || f || i) ? <span style={{ color: MUTED }}>en {[e?.name, f?.t, i?.nombre].filter(Boolean).join(' › ')}{d.estado ? <> · {String(d.estado)}</> : null}</span> : undefined })
        continue
      }
      const c = ev.campo || ''
      const veces = ev.veces > 1 ? <span style={{ color: FAINT, fontWeight: 500 }}> · {ev.veces} ediciones</span> : null
      if (c === 'nota' || c === 'resumen') {
        const k = `ev${ev.id}`
        const a = typeof ev.antes === 'string' ? sinHtml(ev.antes) : '', d = typeof ev.despues === 'string' ? sinHtml(ev.despues) : ''
        const verbo = !a ? 'Se agregó' : !d ? 'Se borró' : 'Se editó'
        const abierto = abiertos.has(k)
        out.push({ key: k, at: ev.at, grupo: 'cambios', icono: '✎', color: '#2E5A9E',
          titulo: <>{verbo} {c === 'nota' ? 'la nota' : 'el resumen'}{veces}</>,
          detalle: (
            <div>
              {!abierto && <div style={{ color: MUTED, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', whiteSpace: 'pre-wrap' }}>{d || a}</div>}
              {abierto && (
                <div style={{ display: 'grid', gap: 6, marginTop: 4 }}>
                  {a && <div style={{ padding: '6px 8px', borderRadius: 7, background: 'rgba(176,82,46,0.06)', color: 'rgba(20,35,61,0.6)', whiteSpace: 'pre-wrap', textDecoration: d ? 'none' : 'line-through' }}><b style={{ fontSize: 10, letterSpacing: '.08em', color: '#B0522E' }}>ANTES</b><br />{a}</div>}
                  {d && <div style={{ padding: '6px 8px', borderRadius: 7, background: 'rgba(46,110,110,0.07)', color: INK, whiteSpace: 'pre-wrap' }}><b style={{ fontSize: 10, letterSpacing: '.08em', color: '#2E6E6E' }}>DESPUÉS</b><br />{d}</div>}
                </div>
              )}
              {(a || d) && <button type="button" onClick={() => setAbiertos(s => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n })} style={{ marginTop: 3, padding: 0, border: 'none', background: 'none', cursor: 'pointer', color: '#2E5A9E', fontSize: 11, fontWeight: 700 }}>{abierto ? 'Ocultar' : 'Ver antes y después'}</button>}
            </div>
          ) })
        continue
      }
      if (c === 'subtasks' || c === 'links') {
        out.push({ key: `ev${ev.id}`, at: ev.at, grupo: 'cambios', icono: c === 'subtasks' ? '☑' : '🔗', color: '#5B6B86',
          titulo: <>{CAMPO[c]}{veces}</>, detalle: diffLista(c, ev.antes, ev.despues) })
        continue
      }
      if (c === 'titulo') {
        out.push({ key: `ev${ev.id}`, at: ev.at, grupo: 'cambios', icono: '✎', color: '#2E5A9E',
          titulo: <>Se cambió el título{veces}</>,
          detalle: <span><span style={{ color: FAINT, textDecoration: 'line-through' }}>{String(ev.antes ?? '')}</span> → <span style={{ color: INK, fontWeight: 600 }}>{String(ev.despues ?? '')}</span></span> })
        continue
      }
      const esEstado = c === 'estado'
      const terminada = esEstado && ev.despues === 'Terminada'
      out.push({ key: `ev${ev.id}`, at: ev.at, grupo: 'cambios',
        icono: terminada ? '✓' : esEstado ? '●' : c === 'plan' || c === 'vence' ? '📅' : c === 'epica_id' || c === 'feature_id' || c === 'iniciativa_id' ? '↳' : '•',
        color: esEstado ? (ESTADO_COLOR[String(ev.despues)] || '#5B6B86') : '#5B6B86',
        titulo: terminada ? <>Se terminó</> : <>{CAMPO[c] || c}{veces}</>,
        detalle: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>{valor(c, ev.antes)}<span style={{ color: FAINT }}>→</span>{valor(c, ev.despues)}</span> })
    }
    // Tareas de antes del historial: el alta sale de created_at (con hora) o de createdAt (sólo día).
    if (!tieneCreada && (creadaAt || task.createdAt)) {
      const at = creadaAt || task.createdAt!
      out.push({ key: 'creada', at: at.length === 10 ? at + 'T00:00:00' : at, sinHora: !creadaAt, grupo: 'cambios', icono: '✦', color: '#C2933A', titulo: <>Se creó la tarea</> })
    }
    for (const cm of task.comentarios || []) {
      out.push({ key: `c${cm.at}`, at: cm.at, grupo: 'comentarios', icono: '💬', color: '#A87A2C', titulo: <>Comentario</>,
        detalle: <div style={{ padding: '6px 9px', borderRadius: 8, background: 'rgba(194,147,58,0.08)', color: INK, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{cm.text}</div> })
      for (const ed of cm.editedAt || []) out.push({ key: `ce${cm.at}${ed}`, at: ed, grupo: 'comentarios', icono: '✎', color: '#A87A2C', titulo: <>Se editó un comentario</>,
        detalle: <span style={{ color: MUTED, overflow: 'hidden', textOverflow: 'ellipsis', display: 'block', whiteSpace: 'nowrap' }}>{cm.text}</span> })
    }
    for (const p of task.progressLog || []) {
      const partes = [p.min ? minutos(p.min) : '', typeof p.pct === 'number' ? `avance ${p.pct}%` : ''].filter(Boolean).join(' · ')
      out.push({ key: `p${p.d}${p.logId || ''}`, at: p.d + 'T23:59:00', sinHora: true, grupo: 'trabajo', icono: '⏱', color: '#2E6E6E',
        titulo: <>Trabajaste en ella{partes ? <span style={{ color: MUTED, fontWeight: 500 }}> · {partes}</span> : null}</>,
        detalle: p.note ? <span style={{ color: MUTED, whiteSpace: 'pre-wrap' }}>{p.note}</span> : undefined })
    }
    for (const d of task.repeatDone || []) out.push({ key: `r${d}`, at: d + 'T23:58:00', sinHora: true, grupo: 'trabajo', icono: '↻', color: '#6B4FA0', titulo: <>Cumpliste el ciclo</> })
    // Terminada antes del historial: no hay renglón de estado que lo diga.
    if (task.doneAt && !eventos.some(e => e.campo === 'estado' && e.despues === 'Terminada')) {
      out.push({ key: 'done', at: task.doneAt + 'T23:57:00', sinHora: true, grupo: 'cambios', icono: '✓', color: '#2E6E6E', titulo: <>Se terminó</> })
    }
    return out.sort((a, b) => b.at.localeCompare(a.at))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventos, creadaAt, task.comentarios, task.progressLog, task.repeatDone, task.doneAt, task.createdAt, epicas, abiertos])

  const visibles = filtro === 'todo' ? items : items.filter(x => x.grupo === filtro)
  const LIMITE = variante === 'seccion' ? 8 : 40
  const mostrados = verTodo ? visibles : visibles.slice(0, LIMITE)
  const hoy = isoDia(new Date().toISOString())
  const porDia: { dia: string; xs: Item[] }[] = []
  for (const it of mostrados) {
    const dia = it.sinHora ? it.at.slice(0, 10) : isoDia(it.at)
    const g = porDia[porDia.length - 1]
    if (g && g.dia === dia) g.xs.push(it); else porDia.push({ dia, xs: [it] })
  }

  // ── Información ──
  const ep = epicas.find(e => (e.features || []).some(f => f.id === task.featureId)) || null
  const feat = ep ? (ep.features || []).find(f => f.id === task.featureId) : undefined
  const ini = feat ? (feat.iniciativas || []).find(i => i.id === task.iniciativaId) : undefined
  const minTot = (task.progressLog || []).reduce((s, p) => s + (p.min || 0), 0)
  const diasTrab = new Set((task.progressLog || []).map(p => p.d)).size
  const subs = task.subtasks || []
  const ultEstado = eventos.find(e => e.campo === 'estado')
  const creadaTxt = creadaAt ? `${fechaLarga(creadaAt)}, ${hora(creadaAt)}` : task.createdAt ? fechaLarga(task.createdAt) : null
  const nCambios = eventos.filter(e => e.tipo === 'cambio').length
  const filaInfo = (k: string, v: React.ReactNode, sub?: React.ReactNode) => (
    <div style={{ display: 'grid', gridTemplateColumns: '108px 1fr', gap: 8, padding: '7px 0', borderTop: `1px solid ${LINE}`, alignItems: 'baseline' }}>
      <span style={{ fontSize: 11, color: FAINT, fontWeight: 600 }}>{k}</span>
      <span style={{ fontSize: 12.5, color: INK, fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}>{v}{sub && <span style={{ display: 'block', fontSize: 11, fontWeight: 500, color: MUTED, marginTop: 1 }}>{sub}</span>}</span>
    </div>
  )
  const eyebrow: React.CSSProperties = { font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }
  const chip = (on: boolean): React.CSSProperties => ({ cursor: 'pointer', borderRadius: 99, padding: '4px 10px', font: '700 11px var(--font-ui)', border: on ? '1px solid #10233F' : `1px solid ${LINE}`, background: on ? '#10233F' : '#fff', color: on ? '#fff' : MUTED })
  const cuenta = (g: Item['grupo']) => items.filter(x => x.grupo === g).length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <section>
        <div style={{ ...eyebrow, marginBottom: 6 }}>Información</div>
        <div style={{ borderBottom: `1px solid ${LINE}` }}>
          {creadaTxt && filaInfo('Creada', creadaTxt, creadaAt || task.createdAt ? hace(creadaAt || task.createdAt + 'T12:00:00') : undefined)}
          {task.updatedAt && filaInfo('Último cambio', cap(hace(task.updatedAt)), `${fechaLarga(task.updatedAt)}, ${hora(task.updatedAt)}`)}
          {filaInfo('Estado', <span style={{ color: ESTADO_COLOR[task.status] || INK }}>{task.status}</span>, ultEstado ? `desde ${fechaCorta(ultEstado.at).toLowerCase()}, ${hora(ultEstado.at)}` : undefined)}
          {task.doneAt && filaInfo('Terminada', fechaLarga(task.doneAt))}
          {(feat || ini) && filaInfo('Ubicación', [feat?.t, ini?.nombre].filter(Boolean).join(' › '), ep?.name)}
          {filaInfo('Trabajo', minTot ? minutos(minTot) : diasTrab ? `${diasTrab} ${diasTrab === 1 ? 'día' : 'días'}` : 'Sin registrar', minTot && diasTrab ? `en ${diasTrab} ${diasTrab === 1 ? 'día' : 'días'}` : undefined)}
          {subs.length > 0 && filaInfo('Subtareas', `${subs.filter(s => s.done).length} de ${subs.length} hechas`)}
          {filaInfo('Registro', `${nCambios} ${nCambios === 1 ? 'cambio' : 'cambios'} · ${(task.comentarios || []).length} ${(task.comentarios || []).length === 1 ? 'comentario' : 'comentarios'}`)}
        </div>
      </section>

      <section>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 9 }}>
          <span style={eyebrow}>Actividad</span>
          <span style={{ fontSize: 11, fontWeight: 800, color: '#A87A2C' }}>{items.length || ''}</span>
        </div>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 12 }}>
          <button type="button" onClick={() => setFiltro('todo')} style={chip(filtro === 'todo')}>Todo</button>
          <button type="button" onClick={() => setFiltro('cambios')} style={chip(filtro === 'cambios')}>Cambios {cuenta('cambios') || ''}</button>
          <button type="button" onClick={() => setFiltro('comentarios')} style={chip(filtro === 'comentarios')}>Comentarios {cuenta('comentarios') || ''}</button>
          <button type="button" onClick={() => setFiltro('trabajo')} style={chip(filtro === 'trabajo')}>Trabajo {cuenta('trabajo') || ''}</button>
        </div>
        {cargando && !items.length && <div style={{ fontSize: 12, color: FAINT }}>Cargando…</div>}
        {!cargando && !visibles.length && <div style={{ fontSize: 12, color: FAINT }}>Nada en este filtro todavía.</div>}
        {porDia.map(g => (
          <div key={g.dia} style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: 'rgba(15,35,64,0.62)', marginBottom: 6 }}>{etiquetaDia(g.dia, hoy)}</div>
            <ol style={{ listStyle: 'none', margin: 0, padding: 0, position: 'relative' }}>
              {g.xs.map((it, k) => (
                <li key={it.key} style={{ display: 'grid', gridTemplateColumns: '20px 1fr', gap: 8, position: 'relative', paddingBottom: k === g.xs.length - 1 ? 0 : 10 }}>
                  {k < g.xs.length - 1 && <span aria-hidden style={{ position: 'absolute', left: 9.5, top: 20, bottom: 0, width: 1, background: LINE }} />}
                  <span aria-hidden style={{ width: 20, height: 20, borderRadius: 99, background: '#fff', border: `1.5px solid ${it.color}`, color: it.color, fontSize: 10, lineHeight: '17px', textAlign: 'center', fontWeight: 800 }}>{it.icono}</span>
                  <div style={{ minWidth: 0, fontSize: 12.5, lineHeight: 1.45, color: INK }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                      <span style={{ flex: 1, minWidth: 0, fontWeight: 700 }}>{it.titulo}</span>
                      {!it.sinHora && <span style={{ flexShrink: 0, fontSize: 10.5, color: FAINT, fontVariantNumeric: 'tabular-nums' }}>{hora(it.at)}</span>}
                    </div>
                    {it.detalle && <div style={{ marginTop: 2, fontSize: 12 }}>{it.detalle}</div>}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        ))}
        {visibles.length > LIMITE && (
          <button type="button" onClick={() => setVerTodo(v => !v)} style={{ border: `1px solid ${LINE}`, background: '#fff', borderRadius: 8, padding: '6px 12px', cursor: 'pointer', font: '700 11.5px var(--font-ui)', color: '#16365F' }}>
            {verTodo ? 'Ver menos' : `Ver todo (${visibles.length})`}
          </button>
        )}
        {sinTabla && <div style={{ fontSize: 10.5, color: 'rgba(176,82,46,0.9)', marginTop: 6 }}>El historial de cambios necesita sql/epicas-26-actividad.sql; mientras, sólo se ven comentarios y trabajo.</div>}
      </section>
    </div>
  )
}

// La primera carga de cada tarea va sin pausa; las siguientes (tras un guardado) esperan un poco.
const vistas = new Set<string>()
function eventosCargados(id: string): boolean { const ya = vistas.has(id); vistas.add(id); return ya }
