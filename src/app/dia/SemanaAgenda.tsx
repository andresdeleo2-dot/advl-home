'use client'

/* «Tu semana» (Mi día › Semana): todas tus juntas de lunes a domingo. En la Mac, cuadrícula por horas (como Google
   Calendar); en el celular, o con «Lista», día por día. Sale de /api/calendar (Google Calendar directo, sin IA) y cada
   junta abre la misma ficha que «Tu agenda». Tocar un día lo abre en Mi día, con sus tareas y sus juntas. */

import { useEffect, useMemo, useState } from 'react'
import type { Epica } from '@/lib/supabase'
import { sumarDias } from '@/lib/dia'
import {
  CSS_AG, JuntaPopup, IcoVideo, MIN, dur, esCumple, etiquetaHora, etiquetaTodoDia, eventosDelDia, fechaDe, hora, horaCorta, isoLocal,
  minutosOcupados, plataforma, titulo, type EvDia, type Evento,
} from './Agenda'

const DN = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const DN3 = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MN = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const lunesDe = (iso: string) => sumarDias(iso, -((fechaDe(iso).getDay() + 6) % 7))
const corta = (iso: string) => { const d = fechaDe(iso); return `${d.getDate()} ${MN[d.getMonth()]}` }
/** «30 nov – 6 dic», «7 – 13 dic». */
const rango = (a: string, b: string) => (a.slice(0, 7) === b.slice(0, 7) ? `${fechaDe(a).getDate()} – ${corta(b)}` : `${corta(a)} – ${corta(b)}`)
/** Semanas que trae /api/calendar alrededor de la actual. */
const ATRAS = 2, ADELANTE = 5
const VISTA_KEY = 'dia.semana.vista.v1'
const ALTO = 46   // px por hora en la cuadrícula

type Vista = 'cal' | 'lista'
type DiaSem = { d: string; evs: EvDia[]; todo: Evento[]; min: number; n: number; tareas: number }

function useAngosto(max: number) {
  const [si, setSi] = useState(false)
  useEffect(() => {
    const m = window.matchMedia(`(max-width:${max}px)`); const f = () => setSi(m.matches); f()
    m.addEventListener('change', f); return () => m.removeEventListener('change', f)
  }, [max])
  return si
}

/** Tareas abiertas agendadas ese día (fecha «Hacer» o sesión del día). */
function tareasDelDia(epicas: Epica[] | null, d: string) {
  let n = 0
  for (const e of epicas || []) {
    if (e.archived) continue
    for (const t of e.tasks || []) {
      if (t.status === 'Terminada' || t.status === 'Archivada') continue
      if (t.plan === d || t.dayPlans?.some(x => x.day === d)) n++
    }
  }
  return n
}

/** Juntas encimadas, lado a lado: cada grupo de juntas que se tocan reparte el ancho entre sus carriles. */
function acomodar(evs: EvDia[]) {
  const out: { e: EvDia; col: number; cols: number }[] = []
  let grupo: { e: EvDia; col: number }[] = [], fines: number[] = [], finGrupo = -Infinity
  const cerrar = () => { for (const g of grupo) out.push({ ...g, cols: Math.max(1, fines.length) }); grupo = []; fines = [] }
  for (const e of evs) {
    if (e.a >= finGrupo) { cerrar(); finGrupo = e.b } else finGrupo = Math.max(finGrupo, e.b)
    let c = fines.findIndex(f => f <= e.a); if (c < 0) { c = fines.length; fines.push(0) }
    fines[c] = e.b
    grupo.push({ e, col: c })
  }
  cerrar()
  return out
}

const nJuntas = (n: number) => `${n} ${n === 1 ? 'junta' : 'juntas'}`

function Chip({ e }: { e: Evento }) {
  return e.htmlLink
    ? <a className="sa-chip" data-cumple={esCumple(e) || undefined} href={e.htmlLink} target="_blank" rel="noopener noreferrer" title={`${titulo(e)} · abrir en Calendar`}>{etiquetaTodoDia(e)}</a>
    : <span className="sa-chip" data-cumple={esCumple(e) || undefined} title={titulo(e)}>{etiquetaTodoDia(e)}</span>
}

export default function SemanaAgenda({ eventos, error, hoy, epicas, calif, verDia }: {
  eventos: Evento[] | null; error?: boolean; hoy: string; epicas: Epica[] | null
  /** Calificación que le diste a cada día (para los días que ya pasaron). */
  calif: Map<string, number | null>
  /** Abre ese día en Mi día (la vista de la tira). */
  verDia: (d: string) => void
}) {
  const lunesHoy = lunesDe(hoy)
  const [lunes, setLunes] = useState(lunesHoy)
  const [ahora, setAhora] = useState(() => Date.now())
  const [vista, setVista] = useState<Vista>('cal')
  const [abierta, setAbierta] = useState<number | null>(null)
  const angosto = useAngosto(760)
  useEffect(() => { try { const v = localStorage.getItem(VISTA_KEY); if (v === 'cal' || v === 'lista') setVista(v) } catch { /* sin almacenamiento */ } }, [])
  useEffect(() => { const iv = setInterval(() => setAhora(Date.now()), 60_000); return () => clearInterval(iv) }, [])
  // Si cambia el día con la página abierta, «esta semana» se mueve con él.
  useEffect(() => { setLunes(lunesHoy) }, [lunesHoy])
  const elegirVista = (v: Vista) => { setVista(v); try { localStorage.setItem(VISTA_KEY, v) } catch { /* sin almacenamiento */ } }
  // En el celular siete columnas no se leen: va la lista.
  const ver: Vista = angosto ? 'lista' : vista
  const semanas = Math.round((fechaDe(lunes).getTime() - fechaDe(lunesHoy).getTime()) / (7 * 24 * 60 * MIN))
  const irA = (l: string) => { setLunes(l); setAbierta(null) }

  const dias = useMemo<DiaSem[]>(() => Array.from({ length: 7 }, (_, i) => {
    const d = sumarDias(lunes, i)
    const { evs, todoElDia } = eventosDelDia(eventos || [], d, ahora)
    const validas = evs.filter(e => !e.rechazada)
    return { d, evs, todo: todoElDia, min: minutosOcupados(validas), n: validas.length, tareas: tareasDelDia(epicas, d) }
  }), [eventos, lunes, ahora, epicas])
  const lista = useMemo(() => dias.flatMap(x => x.evs), [dias])
  const abrir = (e: EvDia) => setAbierta(lista.indexOf(e))

  // Resumen de la semana en una línea.
  const n = dias.reduce((s, x) => s + x.n, 0)
  const min = dias.reduce((s, x) => s + x.min, 0)
  const quedan = semanas === 0 ? lista.filter(e => !e.rechazada && e.estado !== 'paso').length : n
  const pico = n > 1 ? dias.reduce((m, x) => (x.min > m.min ? x : m), dias[0]) : null
  const nCumples = dias.reduce((s, x) => s + x.todo.filter(esCumple).length, 0)
  const finSemana = fechaDe(sumarDias(lunes, 7)).getTime()
  const siguienteFuera = n === 0 && semanas >= 0
    ? (eventos || []).filter(e => !e.allDay && !esCumple(e) && e.start && new Date(e.start).getTime() >= finSemana).sort((x, y) => new Date(x.start).getTime() - new Date(y.start).getTime())[0]
    : undefined
  const nombre = semanas === 0 ? 'Esta semana' : semanas === 1 ? 'La próxima semana' : semanas === -1 ? 'La semana pasada' : `Semana del ${corta(lunes)}`

  return (
    <section className="sa" aria-label="Tus juntas de la semana">
      <style>{CSS_AG + CSS_SA}</style>
      <div className="sa-nav">
        <button type="button" className="sa-flecha" onClick={() => irA(sumarDias(lunes, -7))} disabled={semanas <= -ATRAS} aria-label="Semana anterior" title="Semana anterior">‹</button>
        <div className="sa-nav-txt">
          <h1 className="sa-tit">{nombre}</h1>
          <p className="md-meta">{rango(lunes, sumarDias(lunes, 6))}{semanas !== 0 && <> · <button type="button" className="md-link" onClick={() => irA(lunesHoy)}>Volver a esta semana</button></>}</p>
        </div>
        <button type="button" className="sa-flecha" onClick={() => irA(sumarDias(lunes, 7))} disabled={semanas >= ADELANTE} aria-label="Semana siguiente" title={semanas >= ADELANTE ? 'Tu calendario aquí llega hasta esta semana' : 'Semana siguiente'}>›</button>
        {!angosto && (
          <div className="md-filtros sa-vista" role="group" aria-label="Cómo ver la semana">
            <button type="button" data-on={vista === 'cal'} onClick={() => elegirVista('cal')}>Calendario</button>
            <button type="button" data-on={vista === 'lista'} onClick={() => elegirVista('lista')}>Lista</button>
          </div>
        )}
      </div>

      <p className="sa-resumen">
        {n
          ? <><b>{nJuntas(n)}</b> · {dur(min)} en juntas{semanas === 0 && quedan < n ? <> · {quedan ? `te ${quedan === 1 ? 'queda' : 'quedan'} ${quedan}` : 'ya pasaron todas'}</> : null}
            {pico && pico.min > 0 && <> · el día más cargado es el {DN[fechaDe(pico.d).getDay()]} ({dur(pico.min)})</>}</>
          : <>{semanas < 0 ? 'Esa semana no tuviste juntas' : semanas === 0 ? 'Esta semana no tienes juntas' : 'Esa semana no tienes juntas (todavía)'}</>}
        {nCumples > 0 && <> · {nCumples} {nCumples === 1 ? 'cumpleaños' : 'cumpleaños'}</>}
        {siguienteFuera && <> · <button type="button" className="md-link" onClick={() => irA(lunesDe(isoLocal(new Date(siguienteFuera.start).getTime())))}>
          la siguiente: {DN3[new Date(siguienteFuera.start).getDay()]} {corta(isoLocal(new Date(siguienteFuera.start).getTime()))}, {hora(new Date(siguienteFuera.start).getTime())} →</button></>}
      </p>

      {error && <div className="md-card md-error">No pude leer tu Google Calendar. Tus juntas aparecen aquí en cuanto responda.</div>}
      {!eventos
        ? <div className="md-card md-sk" style={{ height: 340 }} />
        : ver === 'cal'
          ? <Cuadricula dias={dias} hoy={hoy} ahora={ahora} calif={calif} verDia={verDia} abrir={abrir} />
          : <ListaSemana dias={dias} hoy={hoy} calif={calif} verDia={verDia} abrir={abrir} estaSemana={semanas === 0} />}

      {abierta != null && lista[abierta] && (
        <JuntaPopup key={`${abierta}-${lista[abierta].a}`} e={lista[abierta]} ahora={ahora} cerrar={() => setAbierta(null)}
          anterior={abierta > 0 ? () => setAbierta(abierta - 1) : undefined}
          siguiente={abierta < lista.length - 1 ? () => setAbierta(abierta + 1) : undefined}
          pos={`${abierta + 1} de ${lista.length} esta semana`} />
      )}
    </section>
  )
}

function CabDia({ x, hoy, calif, verDia }: { x: DiaSem; hoy: string; calif: number | null | undefined; verDia: (d: string) => void }) {
  const f = fechaDe(x.d)
  const extra = x.d < hoy ? (calif != null ? `le diste ${calif}/10` : null) : x.tareas ? `${x.tareas} ${x.tareas === 1 ? 'tarea' : 'tareas'}` : null
  return (
    <button type="button" className="sa-dia" data-hoy={x.d === hoy || undefined} data-pasado={x.d < hoy || undefined} onClick={() => verDia(x.d)}
      title={`Ver el ${DN[f.getDay()]} ${f.getDate()} en Mi día`}>
      <span className="sa-dia-top"><span className="sa-dia-l">{DN3[f.getDay()]}</span><b>{f.getDate()}</b></span>
      <span className="sa-dia-m">{x.n ? `${nJuntas(x.n)} · ${dur(x.min)}` : 'libre'}</span>
      {extra && <span className="sa-dia-t">{extra}</span>}
    </button>
  )
}

function Cuadricula({ dias, hoy, ahora, calif, verDia, abrir }: {
  dias: DiaSem[]; hoy: string; ahora: number; calif: Map<string, number | null>; verDia: (d: string) => void; abrir: (e: EvDia) => void
}) {
  const todas = dias.flatMap(x => x.evs)
  // De 8 am a 8 pm, y se estira si tienes algo más temprano o más tarde.
  const h0 = Math.min(8, ...todas.map(e => new Date(e.a).getHours()))
  const h1 = Math.max(20, ...todas.map(e => { const d = new Date(e.b); return (d.getHours() + (d.getMinutes() ? 1 : 0)) || 24 }))
  const horas = Array.from({ length: h1 - h0 }, (_, i) => h0 + i)
  const hayTodoElDia = dias.some(x => x.todo.length)
  const hoyReal = isoLocal(ahora)
  return (
    <div className="sa-cal">
      <div className="sa-fila sa-cab">
        <span />
        {dias.map(x => <CabDia key={x.d} x={x} hoy={hoy} calif={calif.get(x.d)} verDia={verDia} />)}
      </div>
      {hayTodoElDia && (
        <div className="sa-fila sa-todo">
          <span className="sa-todo-l">todo el día</span>
          {dias.map(x => <div key={x.d} className="sa-todo-c" data-hoy={x.d === hoy || undefined}>{x.todo.map((e, i) => <Chip key={i} e={e} />)}</div>)}
        </div>
      )}
      {todas.length ? (
        <div className="sa-fila sa-cuerpo" style={{ height: (h1 - h0) * ALTO }}>
          <div className="sa-horas" aria-hidden>{horas.map(h => <span key={h} style={{ top: (h - h0) * ALTO }}>{etiquetaHora(h)}</span>)}</div>
          {dias.map(x => {
            const d0 = fechaDe(x.d).getTime(), base = d0 + h0 * 60 * MIN
            const y = (t: number) => ((t - base) / (60 * MIN)) * ALTO
            return (
              <div key={x.d} className="sa-col" data-hoy={x.d === hoy || undefined} data-pasado={x.d < hoy || undefined}>
                {acomodar(x.evs).map(({ e, col, cols }) => {
                  const alto = Math.max(20, y(e.b) - y(e.a) - 2)
                  return (
                    <button key={`${e.id}-${e.a}`} type="button" className="sa-ev" data-estado={e.estado} data-no={e.rechazada || undefined} data-corto={alto < 40 || undefined}
                      style={{ top: y(e.a) + 1, height: alto, left: `calc(${(col / cols) * 100}% + 2px)`, width: `calc(${100 / cols}% - 4px)` }}
                      onClick={() => abrir(e)} title={`${titulo(e)} · ${hora(e.a)} – ${hora(e.b)}${e.video ? ` · ${plataforma(e.video)}` : ''}`} aria-haspopup="dialog">
                      <span className="sa-ev-h">{horaCorta(e.a)}{e.video && <IcoVideo />}</span>
                      <span className="sa-ev-t">{titulo(e)}</span>
                    </button>
                  )
                })}
                {x.d === hoyReal && ahora > base && ahora < d0 + h1 * 60 * MIN && <div className="sa-ahora" style={{ top: y(ahora) }}><i /></div>}
              </div>
            )
          })}
        </div>
      ) : (
        <div className="sa-vacia">Sin juntas con hora esta semana: tienes la agenda libre.</div>
      )}
    </div>
  )
}

function ListaSemana({ dias, hoy, calif, verDia, abrir, estaSemana }: {
  dias: DiaSem[]; hoy: string; calif: Map<string, number | null>; verDia: (d: string) => void; abrir: (e: EvDia) => void; estaSemana: boolean
}) {
  // En la semana actual, lo que ya pasó se pliega en una línea: lo que importa es lo que viene.
  const pasados = estaSemana ? dias.filter(x => x.d < hoy) : []
  const resto = estaSemana ? dias.filter(x => x.d >= hoy) : dias
  const nPasados = pasados.reduce((s, x) => s + x.n, 0)
  const fila = (x: DiaSem) => <DiaLista key={x.d} x={x} hoy={hoy} calif={calif.get(x.d)} verDia={verDia} abrir={abrir} />
  return (
    <div className="sa-lista">
      {pasados.length > 0 && (
        <details className="sa-pasados">
          <summary><span>Ya pasó · {pasados.length === 1 ? corta(pasados[0].d) : rango(pasados[0].d, pasados[pasados.length - 1].d)}</span><span className="md-meta">{nPasados ? nJuntas(nPasados) : 'sin juntas'}</span></summary>
          {pasados.map(fila)}
        </details>
      )}
      {resto.map(fila)}
    </div>
  )
}

function DiaLista({ x, hoy, calif, verDia, abrir }: { x: DiaSem; hoy: string; calif: number | null | undefined; verDia: (d: string) => void; abrir: (e: EvDia) => void }) {
  const f = fechaDe(x.d)
  const meta = [x.n ? `${nJuntas(x.n)} · ${dur(x.min)}` : 'libre', x.d >= hoy && x.tareas ? `${x.tareas} ${x.tareas === 1 ? 'tarea' : 'tareas'}` : null, x.d < hoy && calif != null ? `${calif}/10` : null].filter(Boolean).join(' · ')
  return (
    <div className="sa-ld" data-hoy={x.d === hoy || undefined} data-pasado={x.d < hoy || undefined} data-libre={(!x.evs.length && !x.todo.length) || undefined}>
      <button type="button" className="sa-ld-cab" onClick={() => verDia(x.d)} title="Ver ese día en Mi día">
        <span className="sa-ld-fecha"><b>{cap(DN[f.getDay()])} {f.getDate()}</b> {MN[f.getMonth()]}{x.d === hoy && <span className="sa-hoy">hoy</span>}</span>
        <span className="md-meta">{meta}</span>
      </button>
      {x.todo.length > 0 && <div className="sa-ld-todo">{x.todo.map((e, i) => <Chip key={i} e={e} />)}</div>}
      {x.evs.map(e => {
        const m = Math.round((e.b - e.a) / MIN)
        const det = [e.video ? plataforma(e.video) : e.location || null, (e.attendees?.length || 0) > 1 ? `${e.attendees!.length} personas` : null].filter(Boolean).join(' · ')
        return (
          <button key={`${e.id}-${e.a}`} type="button" className="sa-lev" data-estado={e.estado} data-no={e.rechazada || undefined} onClick={() => abrir(e)} aria-haspopup="dialog">
            <span className="sa-lev-h"><b>{hora(e.a)}</b><small>{dur(m)}</small></span>
            <span className="sa-lev-t"><span>{titulo(e)}</span>{det && <small>{det}</small>}</span>
            {e.video && <span className="sa-lev-ico" title={plataforma(e.video)}><IcoVideo /></span>}
            {e.rechazada ? <span className="sa-lev-est sa-lev-no">no vas</span> : e.estado === 'ahora' ? <span className="sa-lev-est">ahora</span> : null}
          </button>
        )
      })}
    </div>
  )
}

const CSS_SA = `
.sa-nav{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px}
.sa-flecha{width:38px;height:38px;border-radius:11px;border:1px solid var(--md-linea);background:#fff;color:var(--md-tinta2);font-size:21px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0 0 3px;flex:none}
.sa-flecha:hover:not(:disabled){color:var(--md-acento);border-color:var(--md-acento2)}
.sa-flecha:disabled{opacity:.35;cursor:default}
.sa-nav-txt{min-width:0;padding:0 6px}
.sa-tit{font-family:var(--dia-serif),Georgia,serif;font-weight:400;font-size:30px;line-height:1.05;margin:0}
.sa-nav-txt .md-meta{margin:3px 0 0}
.sa-vista{margin-left:auto}
.sa-resumen{margin:12px 2px 14px;font-size:14px;color:var(--md-tinta2);line-height:1.5}
.sa-resumen b{color:var(--md-tinta);font-weight:600}
.sa-resumen .md-link{font-size:14px}
.sa-cal{background:#fff;border:1px solid var(--md-linea);border-radius:16px;overflow:hidden}
.sa-fila{display:grid;grid-template-columns:54px repeat(7,minmax(0,1fr))}
.sa-cab{border-bottom:1px solid var(--md-linea)}
.sa-dia{border:0;border-left:1px solid var(--md-linea2);background:none;font:inherit;color:inherit;text-align:left;padding:10px 10px 9px;cursor:pointer;display:flex;flex-direction:column;gap:3px;min-width:0}
.sa-dia:hover{background:var(--md-papel)}
.sa-dia-top{display:flex;align-items:center;gap:6px}
.sa-dia-l{font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--md-tenue)}
.sa-dia b{font-size:20px;font-weight:600;line-height:1;min-width:28px;text-align:center;padding:3px 0;border-radius:8px}
.sa-dia[data-hoy] b{color:#fff;background:var(--md-acento)}
.sa-dia[data-hoy] .sa-dia-l{color:var(--md-acento);font-weight:600}
.sa-dia[data-pasado] b,.sa-dia[data-pasado] .sa-dia-l{color:var(--md-tenue)}
.sa-dia-m{font-size:11.5px;color:var(--md-tinta2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sa-dia-t{font-size:11px;color:var(--md-tenue);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sa-todo{border-bottom:1px solid var(--md-linea)}
.sa-todo-l{font-size:10px;color:var(--md-tenue);text-align:right;padding:9px 8px 0 0;line-height:1.15}
.sa-todo-c{border-left:1px solid var(--md-linea2);padding:5px 4px;display:flex;flex-direction:column;gap:3px;min-width:0}
.sa-todo-c[data-hoy]{background:#fdf8f0}
.sa-chip{display:block;font-size:11.5px;padding:3px 7px;border-radius:6px;background:var(--md-suave);color:var(--md-tinta2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-decoration:none;min-width:0}
.sa-chip[data-cumple]{background:var(--md-verde-bg);color:var(--md-verde)}
a.sa-chip:hover{filter:brightness(.96)}
.sa-cuerpo{position:relative}
.sa-horas{position:relative}
.sa-horas span{position:absolute;right:8px;font-size:10.5px;color:var(--md-tenue);white-space:nowrap;margin-top:3px}
.sa-col{position:relative;border-left:1px solid var(--md-linea2);background-image:repeating-linear-gradient(to bottom,var(--md-linea2) 0,var(--md-linea2) 1px,transparent 1px,transparent ${ALTO}px)}
.sa-col[data-hoy]{background-color:#fdf8f0}
.sa-col[data-pasado]{background-color:#fcfbf9}
.sa-ev{position:absolute;border:0;border-left:3px solid var(--md-azul);border-radius:6px;background:var(--md-azul-bg);color:var(--md-tinta);text-align:left;padding:3px 6px;font:inherit;cursor:pointer;overflow:hidden;display:flex;flex-direction:column;gap:1px;z-index:1;transition:box-shadow .12s}
.sa-ev:hover,.sa-ev:focus-visible{z-index:3;box-shadow:0 6px 16px -8px rgba(28,26,23,.45)}
.sa-ev-h{font-size:10.5px;font-weight:600;color:var(--md-azul);display:inline-flex;gap:4px;align-items:center;white-space:nowrap;flex:none}
.sa-ev-h svg{width:12px;height:12px}
.sa-ev-t{font-size:12px;font-weight:500;line-height:1.25;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;word-break:break-word}
.sa-ev[data-corto]{flex-direction:row;align-items:center;gap:5px;padding:0 6px}
.sa-ev[data-corto] .sa-ev-t{display:block;white-space:nowrap;text-overflow:ellipsis;min-width:0}
.sa-ev[data-estado="paso"]{background:#f1efea;border-left-color:#cbc4b8;color:var(--md-tenue)}
.sa-ev[data-estado="paso"] .sa-ev-h{color:var(--md-tenue)}
.sa-ev[data-estado="ahora"]{background:var(--md-azul);color:#fff}.sa-ev[data-estado="ahora"] .sa-ev-h{color:#fff}
.sa-ev[data-estado="pronto"]{background:var(--md-ambar-bg);border-left-color:var(--md-acento2)}.sa-ev[data-estado="pronto"] .sa-ev-h{color:var(--md-acento)}
.sa-ev[data-no]{background:repeating-linear-gradient(135deg,#f4f1ec 0 6px,#ece8e1 6px 12px);border-left-color:#cbc4b8;color:var(--md-tenue)}
.sa-ev[data-no] .sa-ev-t{text-decoration:line-through}
.sa-ahora{position:absolute;left:0;right:0;height:2px;background:var(--md-acento);z-index:2;pointer-events:none}
.sa-ahora i{position:absolute;left:-5px;top:-4px;width:10px;height:10px;border-radius:50%;background:var(--md-acento)}
.sa-vacia{padding:30px 20px;text-align:center;color:var(--md-tinta2);font-size:14.5px}
.sa-lista{display:flex;flex-direction:column;gap:8px}
.sa-ld{background:#fff;border:1px solid var(--md-linea);border-radius:14px;padding:2px 6px 4px}
.sa-ld[data-hoy]{border-color:var(--md-acento2);box-shadow:0 0 0 1px var(--md-acento2) inset}
.sa-ld[data-libre]{background:transparent;border-style:dashed;padding:0 6px}
.sa-ld-cab{width:100%;display:flex;justify-content:space-between;align-items:baseline;gap:10px;border:0;background:none;font:inherit;color:inherit;text-align:left;padding:9px 6px;cursor:pointer;border-radius:10px}
.sa-ld-cab:hover{background:var(--md-papel)}
.sa-ld-fecha{font-size:14.5px;display:inline-flex;gap:6px;align-items:baseline;color:var(--md-tinta2);white-space:nowrap}
.sa-ld-fecha b{color:var(--md-tinta);font-weight:600}
.sa-ld[data-pasado] .sa-ld-fecha b{color:var(--md-tinta2)}
.sa-ld[data-libre] .sa-ld-fecha b{font-weight:500;color:var(--md-tinta2)}
.sa-ld-cab .md-meta{text-align:right}
.sa-hoy{font-size:11px;font-weight:600;color:#fff;background:var(--md-acento);border-radius:999px;padding:1px 8px;letter-spacing:.02em;align-self:center}
.sa-ld-todo{display:flex;flex-wrap:wrap;gap:5px;padding:0 6px 8px}
.sa-ld-todo .sa-chip{display:inline-block;max-width:100%;border-radius:999px;padding:3px 10px;font-size:12px}
.sa-lev{width:100%;display:flex;align-items:center;gap:12px;border:0;border-top:1px solid var(--md-linea2);background:none;font:inherit;color:inherit;text-align:left;padding:10px 6px;cursor:pointer}
.sa-lev:hover{background:var(--md-azul-bg);border-radius:8px}
.sa-lev-h{display:flex;flex-direction:column;min-width:74px;line-height:1.25}
.sa-lev-h b{font-size:13.5px;font-weight:600;font-variant-numeric:tabular-nums}
.sa-lev-h small{font-size:11.5px;color:var(--md-tenue)}
.sa-lev-t{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.sa-lev-t span{font-size:14.5px;line-height:1.3;word-break:break-word}
.sa-lev-t small{font-size:12px;color:var(--md-tenue);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sa-lev-ico{color:var(--md-azul);display:inline-flex;flex:none}
.sa-lev-est{font-size:11px;font-weight:600;color:#fff;background:var(--md-azul);border-radius:999px;padding:2px 8px;flex:none}
.sa-lev-no{background:var(--md-suave);color:var(--md-tinta2)}
.sa-lev[data-estado="paso"] .sa-lev-t span,.sa-lev[data-estado="paso"] .sa-lev-h b{color:var(--md-tenue)}
.sa-lev[data-no] .sa-lev-t span{text-decoration:line-through;color:var(--md-tenue)}
.sa-pasados{border:1px dashed var(--md-linea);border-radius:14px;padding:0 6px}
.sa-pasados summary{display:flex;justify-content:space-between;gap:10px;padding:11px 6px;cursor:pointer;list-style:none;font-size:14px;color:var(--md-tinta2)}
.sa-pasados summary::-webkit-details-marker{display:none}
.sa-pasados summary span:first-child::before{content:'▸ ';color:var(--md-tenue)}
.sa-pasados[open] summary span:first-child::before{content:'▾ '}
.sa-pasados[open]{padding-bottom:6px}
.sa-pasados .sa-ld{margin-top:6px}
@media(max-width:760px){.sa-tit{font-size:25px}.sa-resumen{font-size:13.5px}.sa-lev-h{min-width:66px}}
@media(prefers-reduced-motion:reduce){.sa-ev{transition:none}}
`
