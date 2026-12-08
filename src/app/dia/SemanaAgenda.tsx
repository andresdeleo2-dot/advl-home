'use client'

/* «Tu semana» (Mi día › Semana): tu Google Calendar de lunes a domingo, para verlo y para moverlo. En la Mac,
   cuadrícula por horas (como Google Calendar); en el celular, o con «Lista», día por día.
   - Ver: /api/calendar. Cada junta abre la misma ficha que «Tu agenda»; tocar un día lo abre en Mi día.
   - Crear: «＋ Evento» (una línea que entiende «Cena con Pao el viernes 9 pm»), picar un hueco o arrastrar para elegir
     la hora, la fila «todo el día» o el «＋» de cada día en la lista.
   - Mover: arrastrar una junta tuya (o su borde de abajo para cambiar cuánto dura); editar y borrar desde su ficha.
   Todo se guarda directo en Google con la conexión del botón «Conectar Google Calendar» (EventoEditor.tsx). */

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react'
import type { Epica } from '@/lib/supabase'
import { sumarDias } from '@/lib/dia'
import {
  CSS_AG, JuntaPopup, IcoVideo, MIN, dur, esCumple, etiquetaHora, etiquetaTodoDia, eventosDelDia, fechaDe, hora, horaCorta, isoLocal,
  minutosOcupados, plataforma, titulo, type EvDia, type Evento,
} from './Agenda'
import {
  EventoEditor, IcoCal, PanelGoogle, apiEventos, borradorDe, borradorNuevo, cuandoTxt, irAConectar, mensajeDe, tz, useGoogle,
  type Borrador, type EstadoGoogle, type Persona,
} from './EventoEditor'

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
const SEMANA_MS = 7 * 24 * 60 * MIN
/** Colores de los calendarios cuando Google no manda el suyo (sin conexión). */
const PALETA = ['#2E5A9E', '#3f7d5a', '#b4653a', '#6b4e9b', '#a23e5c', '#2f7f8c']
/** «9 am», «9:30 pm», para lo que estás arrastrando. */
const etiquetaMin = (min: number) => { const h = Math.floor((min % 1440) / 60), m = min % 60; return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}` }

type Vista = 'cal' | 'lista'
type DiaSem = { d: string; evs: EvDia[]; todo: Evento[]; min: number; n: number; tareas: number }
type Aviso = { texto: string; deshacer?: () => void }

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
const otrosInvitados = (e: Evento) => (e.attendees || []).filter(a => !a.self).length
const mismo = (a: Evento, b: Evento) => a.id === b.id && a.calendarId === b.calendarId

function Chip({ e, color, editar }: { e: Evento; color: string; editar?: () => void }) {
  const st = { ['--c' as string]: color }
  if (editar) return <button type="button" className="sa-chip" style={st} data-cumple={esCumple(e) || undefined} onClick={editar} title={`${titulo(e)} · editar`}>{etiquetaTodoDia(e)}</button>
  return e.htmlLink
    ? <a className="sa-chip" style={st} data-cumple={esCumple(e) || undefined} href={e.htmlLink} target="_blank" rel="noopener noreferrer" title={`${titulo(e)} · abrir en Calendar`}>{etiquetaTodoDia(e)}</a>
    : <span className="sa-chip" style={st} data-cumple={esCumple(e) || undefined} title={titulo(e)}>{etiquetaTodoDia(e)}</span>
}

/** Borrar en dos toques (en la ficha de la junta). */
function BorrarBoton({ invitados, borrar }: { invitados: number; borrar: (avisar: boolean) => void }) {
  const [seguro, setSeguro] = useState(false)
  return seguro
    ? <button type="button" className="md-btn sa-borrar" onClick={() => borrar(invitados > 0)}>{invitados ? `Sí, cancelarla y avisar a ${invitados}` : 'Sí, borrar'}</button>
    : <button type="button" className="md-btn md-btn-tenue" onClick={() => setSeguro(true)}>Borrar</button>
}

function BotonGoogle({ g, abrir }: { g: EstadoGoogle | null; abrir: () => void }) {
  if (!g) return null
  if (g.conectado) return <button type="button" className="sa-g" data-ok onClick={abrir} title={`Conectado${g.email ? ` como ${g.email}` : ''} · calendarios y ajustes`}><i aria-hidden /> Google Calendar</button>
  return <button type="button" className="sa-g" data-alerta={g.vencida || undefined} onClick={abrir}><IcoCal /> {g.vencida ? 'Reconectar Google' : 'Conectar Google Calendar'}</button>
}

export default function SemanaAgenda({ eventos, error, hoy, epicas, calif, verDia, aviso, cambiar, recargar }: {
  eventos: Evento[] | null; error?: boolean; hoy: string; epicas: Epica[] | null
  /** Calificación que le diste a cada día (para los días que ya pasaron). */
  calif: Map<string, number | null>
  /** Abre ese día en Mi día (la vista de la tira). */
  verDia: (d: string) => void
  /** El aviso de abajo de Mi día (con «Deshacer»). */
  aviso?: (a: Aviso) => void
  /** Cambiar los eventos en pantalla al momento, sin esperar a Google. */
  cambiar?: (f: (evs: Evento[]) => Evento[]) => void
  /** Volver a leer /api/calendar. */
  recargar?: () => void
}) {
  const lunesHoy = lunesDe(hoy)
  const [lunes, setLunes] = useState(lunesHoy)
  const [ahora, setAhora] = useState(() => Date.now())
  const [vista, setVista] = useState<Vista>('cal')
  const [abierta, setAbierta] = useState<number | null>(null)
  const [editor, setEditor] = useState<{ b: Borrador; original?: Evento } | null>(null)
  const [panel, setPanel] = useState(false)
  // Lo que acabas de guardar: la cuadrícula se desliza hasta ahí para que lo veas.
  const [enfoque, setEnfoque] = useState<{ min: number; n: number } | null>(null)
  const enfocar = (e: Evento) => { if (!e.allDay) { const d = new Date(e.start); setEnfoque(x => ({ min: d.getHours() * 60 + d.getMinutes(), n: (x?.n || 0) + 1 })) } }
  const { g, setG, cargar: cargarG } = useGoogle()
  const angosto = useAngosto(760)
  useEffect(() => { try { const v = localStorage.getItem(VISTA_KEY); if (v === 'cal' || v === 'lista') setVista(v) } catch { /* sin almacenamiento */ } }, [])
  useEffect(() => { const iv = setInterval(() => setAhora(Date.now()), 60_000); return () => clearInterval(iv) }, [])
  // Si cambia el día con la página abierta, «esta semana» se mueve con él.
  useEffect(() => { setLunes(lunesHoy) }, [lunesHoy])
  const elegirVista = (v: Vista) => { setVista(v); try { localStorage.setItem(VISTA_KEY, v) } catch { /* sin almacenamiento */ } }
  // En el celular siete columnas no se leen: va la lista.
  const ver: Vista = angosto ? 'lista' : vista
  const semanasDe = (l: string) => Math.round((fechaDe(l).getTime() - fechaDe(lunesHoy).getTime()) / SEMANA_MS)
  const semanas = semanasDe(lunes)
  const irA = (l: string) => { setLunes(l); setAbierta(null) }

  const avisar = useCallback((texto: string, deshacer?: () => void) => { aviso?.({ texto, deshacer }) }, [aviso])
  // De regreso del permiso de Google (DiaClient guarda el ?google=… antes de limpiar la URL).
  useEffect(() => {
    let f: string | null = null
    try { f = sessionStorage.getItem('dia.google'); sessionStorage.removeItem('dia.google') } catch { /* sin almacenamiento */ }
    if (f === 'conectado') avisar('Listo: tu Google Calendar quedó conectado. Ya puedes crear y mover eventos desde aquí.')
    else if (f === 'falta-cliente') setPanel(true)
  }, [avisar])

  const conectado = !!g?.conectado
  // Gente con la que te juntas (de tus juntas cargadas), la más frecuente primero: para sugerirla como invitada.
  const personas = useMemo<Persona[]>(() => {
    const mias = new Set([...(g?.calendarios || []).map(c => c.id.toLowerCase()), (g?.email || '').toLowerCase()])
    const m = new Map<string, Persona & { n: number }>()
    for (const e of eventos || []) for (const a of e.attendees || []) {
      const k = (a.email || '').toLowerCase()
      if (!k || a.self || mias.has(k) || k.endsWith('calendar.google.com')) continue
      const p = m.get(k) || { email: a.email!, n: 0 }
      p.n++; if (!p.nombre && a.name) p.nombre = a.name
      m.set(k, p)
    }
    return [...m.values()].sort((x, y) => y.n - x.n || (x.nombre || x.email).localeCompare(y.nombre || y.email)).map(({ email, nombre }) => ({ email, nombre }))
  }, [eventos, g])
  const colorDe = useCallback((calId?: string) => {
    const c = g?.calendarios.find(x => x.id === calId)
    if (c?.color) return c.color
    const i = (g?.visibles || []).indexOf(calId || '')
    return PALETA[(i < 0 ? 0 : i) % PALETA.length]
  }, [g])
  const ctx = useMemo(() => ({ hoy, semana: lunes }), [hoy, lunes])

  const dias = useMemo<DiaSem[]>(() => Array.from({ length: 7 }, (_, i) => {
    const d = sumarDias(lunes, i)
    const { evs, todoElDia } = eventosDelDia(eventos || [], d, ahora)
    const validas = evs.filter(e => !e.rechazada)
    return { d, evs, todo: todoElDia, min: minutosOcupados(validas), n: validas.length, tareas: tareasDelDia(epicas, d) }
  }), [eventos, lunes, ahora, epicas])
  const lista = useMemo(() => dias.flatMap(x => x.evs), [dias])
  const abrir = (e: EvDia) => setAbierta(lista.indexOf(e))

  // ── Escribir en Google: al momento en pantalla; si Google dice que no, se regresa como estaba ──
  const crudo = (e: Evento): Evento => (eventos || []).find(x => mismo(x, e)) || e
  const reemplazar = (viejo: Evento | null, nuevo: Evento | null) => cambiar?.(evs => {
    const sin = viejo ? evs.filter(x => !mismo(x, viejo)) : evs
    return nuevo ? [...sin, nuevo].sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()) : sin
  })
  const releer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const recargarLuego = () => { if (releer.current) clearTimeout(releer.current); releer.current = setTimeout(() => recargar?.(), 1500) }

  const nuevo = (d?: string, ini?: number, fin?: number, allDay = false) => {
    const dia = d || (semanas === 0 ? hoy : lunes)
    let i = ini
    if (i == null) i = dia === isoLocal(Date.now()) ? Math.min(22 * 60, (new Date().getHours() + 1) * 60) : 9 * 60
    setAbierta(null)
    setEditor({ b: borradorNuevo(dia, i, fin ?? i + 60, allDay) })
  }
  const editar = (e: Evento) => { const c = crudo(e); setAbierta(null); setEditor({ b: borradorDe(c), original: c }) }

  const guardado = (e: Evento, antes?: Evento) => {
    reemplazar(antes ? crudo(antes) : null, e)
    const dia = e.allDay ? e.start.slice(0, 10) : isoLocal(new Date(e.start).getTime())
    const l = lunesDe(dia), s = semanasDe(l)
    if (l !== lunes && s >= -ATRAS && s <= ADELANTE) irA(l)
    enfocar(e)
    avisar(`${antes ? 'Guardado' : 'Agregado a tu calendario'}: «${titulo(e)}» · ${cuandoTxt(borradorDe(e))}`)
    recargarLuego()
  }
  const mover = async (e: Evento, a: number, b: number) => {
    const antes = crudo(e)
    const prov: Evento = { ...antes, start: new Date(a).toISOString(), end: new Date(b).toISOString() }
    reemplazar(antes, prov)
    const r = await apiEventos.cambiar(antes, { start: prov.start, end: prov.end, allDay: false, tz: tz() })
    if (!r.ok || !r.evento) { reemplazar(prov, antes); avisar(mensajeDe(r)); return }
    const listo = r.evento
    reemplazar(prov, listo)
    avisar(`«${titulo(listo)}» · ${cuandoTxt(borradorDe(listo))}`, async () => {
      reemplazar(listo, antes)
      const r2 = await apiEventos.cambiar(listo, { start: antes.start, end: antes.end, allDay: false, tz: tz() })
      if (!r2.ok || !r2.evento) { reemplazar(antes, listo); avisar(mensajeDe(r2)) } else reemplazar(antes, r2.evento)
    })
    recargarLuego()
  }
  const borrar = async (e: Evento, avisarInvitados: boolean) => {
    const antes = crudo(e)
    reemplazar(antes, null)
    const r = await apiEventos.borrar(antes, avisarInvitados)
    if (!r.ok) { reemplazar(null, antes); avisar(mensajeDe(r)); return }
    // Deshacer = volver a crearlo (sin invitados ni serie: eso no se puede rehacer igual).
    const sePuede = !antes.recurring && !otrosInvitados(antes)
    avisar(`Borraste «${titulo(antes)}»`, sePuede ? async () => {
      const r2 = await apiEventos.crear({ ...borradorDe(antes), calendarId: antes.calendarId || null })
      if (r2.ok && r2.evento) reemplazar(null, r2.evento); else avisar(mensajeDe(r2))
    } : undefined)
    recargarLuego()
  }
  const accionesDe = (e: EvDia) => {
    if (!conectado) return null
    if (e.editable) return (
      <>
        <button type="button" className="md-btn md-btn-tenue" onClick={() => editar(e)}>Editar</button>
        <BorrarBoton invitados={otrosInvitados(e)} borrar={av => { setAbierta(null); borrar(e, av) }} />
      </>
    )
    // Por qué no hay «Editar»: casi siempre es una junta que organizó otra persona.
    const org = e.attendees?.find(a => a.organizer && !a.self)
    return <span className="sa-solo">{org ? `La organiza ${org.name || org.email}: solo esa persona la puede cambiar.` : 'Este evento no se puede cambiar desde aquí.'}</span>
  }
  const abrirConexion = () => (g?.configurado && !g.conectado ? irAConectar() : setPanel(true))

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
  // De qué calendarios son los eventos de la semana (la leyenda sale si hay más de uno).
  const calsSemana = [...new Set(dias.flatMap(x => [...x.evs, ...x.todo].map(e => e.calendarId).filter(Boolean) as string[]))]
  const nombreCal = (id: string) => { const c = g?.calendarios.find(x => x.id === id)?.nombre || id; return c.includes('@') ? cap(c.split('@')[0]) : c }

  return (
    <section className="sa" aria-label="Tu semana en Google Calendar">
      <style>{CSS_AG + CSS_SA}</style>
      <div className="sa-nav">
        <button type="button" className="sa-flecha" onClick={() => irA(sumarDias(lunes, -7))} disabled={semanas <= -ATRAS} aria-label="Semana anterior" title="Semana anterior">‹</button>
        <div className="sa-nav-txt">
          <h1 className="sa-tit">{nombre}</h1>
          <p className="md-meta">{rango(lunes, sumarDias(lunes, 6))}{semanas !== 0 && <> · <button type="button" className="md-link" onClick={() => irA(lunesHoy)}>Volver a esta semana</button></>}</p>
        </div>
        <button type="button" className="sa-flecha" onClick={() => irA(sumarDias(lunes, 7))} disabled={semanas >= ADELANTE} aria-label="Semana siguiente" title={semanas >= ADELANTE ? 'Tu calendario aquí llega hasta esta semana' : 'Semana siguiente'}>›</button>
        <div className="sa-der">
          <BotonGoogle g={g} abrir={abrirConexion} />
          <button type="button" className="sa-mas" onClick={() => nuevo()} title="Nuevo evento en tu Google Calendar"><span aria-hidden>＋</span> Evento</button>
          {!angosto && (
            <div className="md-filtros sa-vista" role="group" aria-label="Cómo ver la semana">
              <button type="button" data-on={vista === 'cal'} onClick={() => elegirVista('cal')}>Calendario</button>
              <button type="button" data-on={vista === 'lista'} onClick={() => elegirVista('lista')}>Lista</button>
            </div>
          )}
        </div>
      </div>

      <p className="sa-resumen">
        {n
          ? <><b>{nJuntas(n)}</b> · {dur(min)} en juntas{semanas === 0 && quedan < n ? <> · {quedan ? `te ${quedan === 1 ? 'queda' : 'quedan'} ${quedan}` : 'ya pasaron todas'}</> : null}
            {pico && pico.min > 0 && <> · el día más cargado es el {DN[fechaDe(pico.d).getDay()]} ({dur(pico.min)})</>}</>
          : <>{semanas < 0 ? 'Esa semana no tuviste juntas' : semanas === 0 ? 'Esta semana no tienes juntas' : 'Esa semana no tienes juntas (todavía)'}</>}
        {nCumples > 0 && <> · {nCumples} {nCumples === 1 ? 'cumpleaños' : 'cumpleaños'}</>}
        {siguienteFuera && <> · <button type="button" className="md-link" onClick={() => irA(lunesDe(isoLocal(new Date(siguienteFuera.start).getTime())))}>
          la siguiente: {DN3[new Date(siguienteFuera.start).getDay()]} {corta(isoLocal(new Date(siguienteFuera.start).getTime()))}, {hora(new Date(siguienteFuera.start).getTime())} →</button></>}
        {calsSemana.length > 1 && <span className="sa-ley">{calsSemana.map(id => <span key={id}><i style={{ background: colorDe(id) }} />{nombreCal(id)}</span>)}</span>}
      </p>

      {error && <div className="md-card md-error">No pude leer tu Google Calendar. Tus juntas aparecen aquí en cuanto responda.</div>}
      {g?.vencida && <div className="md-card md-aviso sa-alerta">Google pide que vuelvas a conectar tu calendario para guardar desde aquí. <button type="button" className="md-link" onClick={irAConectar}>Reconectar</button></div>}
      {!eventos
        ? <div className="md-card md-sk" style={{ height: 340 }} />
        : ver === 'cal'
          ? <Cuadricula dias={dias} hoy={hoy} ahora={ahora} calif={calif} verDia={verDia} abrir={abrir} colorDe={colorDe} conectado={conectado} enfoque={enfoque}
              crear={(d, i, f, todo) => nuevo(d, i, f, todo)} mover={mover} editar={editar} />
          : <ListaSemana dias={dias} hoy={hoy} calif={calif} verDia={verDia} abrir={abrir} estaSemana={semanas === 0} colorDe={colorDe}
              nuevo={d => nuevo(d)} editar={conectado ? editar : undefined} />}
      {eventos && ver === 'cal' && <p className="sa-pista">Pica un hueco para agregar un evento o arrastra para elegir la hora{conectado ? ' · arrastra tus eventos para moverlos o su borde de abajo para alargarlos' : ''}.</p>}

      {abierta != null && lista[abierta] && (
        <JuntaPopup key={`${abierta}-${lista[abierta].a}`} e={lista[abierta]} ahora={ahora} cerrar={() => setAbierta(null)}
          anterior={abierta > 0 ? () => setAbierta(abierta - 1) : undefined}
          siguiente={abierta < lista.length - 1 ? () => setAbierta(abierta + 1) : undefined}
          pos={`${abierta + 1} de ${lista.length} esta semana`} acciones={accionesDe(lista[abierta])} />
      )}
      {editor && (
        <EventoEditor key={editor.original?.id || `${editor.b.fecha}-${editor.b.ini}`} inicial={editor.b} original={editor.original} g={g} ctx={ctx}
          cerrar={() => setEditor(null)} guardado={guardado} borrar={borrar} abrirPanel={() => { setEditor(null); setPanel(true) }} personas={personas} />
      )}
      {panel && <PanelGoogle g={g} setG={setG} cerrar={() => setPanel(false)} alCambiar={() => { cargarG(); recargar?.() }} />}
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

/** Lo que estás arrastrando en la cuadrícula: un hueco (crear), una junta (mover) o su borde de abajo (estirar). */
type Arrastre =
  | { k: 'crear'; col: number; m0: number; m1: number; x0: number; y0: number; movio: boolean }
  | { k: 'mover'; e: EvDia; col0: number; col: number; m0: number; m: number; off: number; dur: number; x0: number; y0: number; movio: boolean }
  | { k: 'estirar'; e: EvDia; col: number; m0: number; fin: number; fin0: number; y0: number; movio: boolean }

function Cuadricula({ dias, hoy, ahora, calif, verDia, abrir, colorDe, conectado, enfoque, crear, mover, editar }: {
  dias: DiaSem[]; hoy: string; ahora: number; calif: Map<string, number | null>; verDia: (d: string) => void; abrir: (e: EvDia) => void
  colorDe: (calId?: string) => string
  conectado: boolean
  /** Hora (minutos) de lo que acabas de guardar: si no se ve, la cuadrícula se desliza hasta ahí. */
  enfoque: { min: number; n: number } | null
  /** Picaste o arrastraste en un hueco (minutos desde las 00:00), o en la fila de todo el día. */
  crear: (d: string, ini: number, fin: number, todoElDia?: boolean) => void
  /** Soltaste una junta en otro lado (o le cambiaste lo que dura): nuevo inicio y fin. */
  mover: (e: Evento, a: number, b: number) => void
  editar: (e: Evento) => void
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const pegaRef = useRef<HTMLDivElement>(null)
  const cols = useRef<(HTMLDivElement | null)[]>([])
  const [arr, setArr] = useState<Arrastre | null>(null)
  const arrRef = useRef<Arrastre | null>(null)
  const recien = useRef(false)   // el clic que llega justo después de soltar no abre la ficha
  const vivo = useRef({ dias, crear, mover }); vivo.current = { dias, crear, mover }
  const todas = dias.flatMap(x => x.evs)
  const hoyReal = isoLocal(ahora)
  const hayTodoElDia = dias.some(x => x.todo.length)

  // Al abrir (y al cambiar de semana) la cuadrícula arranca a las 7, o en la primera junta si es más temprano.
  const primera = Math.min(7, ...todas.map(e => new Date(e.a).getHours()))
  useEffect(() => { const el = scrollRef.current; if (el) el.scrollTop = Math.max(0, (primera - 0.4) * ALTO) }, [dias[0]?.d]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = scrollRef.current; if (!el || !enfoque) return
    const y = (enfoque.min / 60) * ALTO, cab = pegaRef.current?.offsetHeight || 0
    if (y < el.scrollTop || y + ALTO > el.scrollTop + el.clientHeight - cab) el.scrollTo({ top: Math.max(0, y - 2 * ALTO), behavior: 'smooth' })
  }, [enfoque])

  const poner = (a: Arrastre | null) => { arrRef.current = a; setArr(a) }
  const minEn = (y: number, col: number) => {
    const r = cols.current[col]?.getBoundingClientRect(); if (!r) return 0
    return Math.max(0, Math.min(1440, Math.round(((y - r.top) / ALTO) * 4) * 15))
  }
  const colEn = (x: number) => { let c = 0; cols.current.forEach((el, i) => { if (el && x >= el.getBoundingClientRect().left) c = i }); return c }
  const minDe = (e: EvDia) => { const d = new Date(e.a); return d.getHours() * 60 + d.getMinutes() }
  // Solo las juntas tuyas, de un solo día y sin otros invitados se arrastran (con invitados: Editar, para avisarles).
  const puedeMover = (e: EvDia) => conectado && !!e.editable && !e.rechazada && !otrosInvitados(e)
    && e.a === new Date(e.start).getTime() && !!e.end && e.b === new Date(e.end).getTime()

  const seguir = () => {
    const mov = (ev: PointerEvent) => {
      const a = arrRef.current; if (!a) return
      const movio = a.movio || Math.hypot(ev.clientX - ('x0' in a ? a.x0 : ev.clientX), ev.clientY - a.y0) > 4
      // Cerca del borde, la cuadrícula se desliza sola.
      const sc = scrollRef.current
      if (sc && movio) {
        const arriba = pegaRef.current?.getBoundingClientRect().bottom ?? sc.getBoundingClientRect().top, abajo = sc.getBoundingClientRect().bottom
        if (ev.clientY < arriba + 24) sc.scrollTop -= 14; else if (ev.clientY > abajo - 24) sc.scrollTop += 14
      }
      if (a.k === 'crear') poner({ ...a, movio, m1: minEn(ev.clientY, a.col) })
      else if (a.k === 'mover') { const col = colEn(ev.clientX); poner({ ...a, movio, col, m: Math.max(0, Math.min(1440 - a.dur, Math.round((minEn(ev.clientY, col) - a.off) / 15) * 15)) }) }
      else poner({ ...a, movio, fin: Math.max(a.m0 + 15, minEn(ev.clientY, a.col)) })
    }
    const fin = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', mov); window.removeEventListener('pointerup', fin); window.removeEventListener('pointercancel', fin)
      const a = arrRef.current; poner(null)
      if (!a || ev.type === 'pointercancel') return
      const { dias: ds, crear: cr, mover: mv } = vivo.current
      const d = ds[a.col]?.d; if (!d) return
      const base = fechaDe(d).getTime()
      if (a.k === 'crear') {
        if (!a.movio) { const i = Math.min(1380, Math.floor(a.m0 / 30) * 30); cr(d, i, i + 60) }
        else { const i = Math.min(a.m0, a.m1), f = Math.max(a.m0, a.m1); cr(d, i, Math.max(f, i + 15)) }
        return
      }
      if (!a.movio) return
      recien.current = true; setTimeout(() => { recien.current = false }, 0)
      if (a.k === 'mover' && (a.col !== a.col0 || a.m !== a.m0)) mv(a.e, base + a.m * MIN, base + (a.m + a.dur) * MIN)
      else if (a.k === 'estirar' && a.fin !== a.fin0) mv(a.e, a.e.a, base + a.fin * MIN)
    }
    window.addEventListener('pointermove', mov); window.addEventListener('pointerup', fin); window.addEventListener('pointercancel', fin)
  }
  const empezarCrear = (ev: RPE, col: number) => {
    if (ev.button !== 0 || (ev.target as HTMLElement).closest('.sa-ev')) return
    const m = minEn(ev.clientY, col)
    poner({ k: 'crear', col, m0: m, m1: m, x0: ev.clientX, y0: ev.clientY, movio: false }); seguir()
  }
  const empezarMover = (ev: RPE, e: EvDia, col: number) => {
    if (ev.button !== 0 || ev.pointerType === 'touch') return
    ev.stopPropagation()
    const m0 = minDe(e)
    poner({ k: 'mover', e, col0: col, col, m0, m: m0, off: minEn(ev.clientY, col) - m0, dur: Math.round((e.b - e.a) / MIN), x0: ev.clientX, y0: ev.clientY, movio: false }); seguir()
  }
  const empezarEstirar = (ev: RPE, e: EvDia, col: number) => {
    if (ev.button !== 0 || ev.pointerType === 'touch') return
    ev.stopPropagation(); ev.preventDefault()
    const m0 = minDe(e), f0 = m0 + Math.round((e.b - e.a) / MIN)
    poner({ k: 'estirar', e, col, m0, fin: f0, fin0: f0, y0: ev.clientY, movio: false }); seguir()
  }

  /** La sombra de lo que estás arrastrando, en su columna. */
  const fantasma = (col: number) => {
    if (!arr || arr.col !== col || !arr.movio) return null
    if (arr.k === 'crear') {
      const i = Math.min(arr.m0, arr.m1), f = Math.max(Math.max(arr.m0, arr.m1), i + 15)
      return <div className="sa-fant sa-fant-nuevo" style={{ top: (i / 60) * ALTO, height: ((f - i) / 60) * ALTO }}><b>Nuevo</b> {etiquetaMin(i)} – {etiquetaMin(f)}</div>
    }
    const i = arr.k === 'mover' ? arr.m : arr.m0, f = arr.k === 'mover' ? arr.m + arr.dur : arr.fin
    return (
      <div className="sa-fant" style={{ top: (i / 60) * ALTO + 1, height: Math.max(20, ((f - i) / 60) * ALTO - 2), ['--c' as string]: colorDe(arr.e.calendarId) }}>
        <span className="sa-ev-h">{etiquetaMin(i)} – {etiquetaMin(f)}</span><span className="sa-ev-t">{titulo(arr.e)}</span>
      </div>
    )
  }

  return (
    <div className="sa-cal" ref={scrollRef} data-arrastrando={arr?.movio || undefined}>
      <div className="sa-pega" ref={pegaRef}>
        <div className="sa-fila sa-cab">
          <span />
          {dias.map(x => <CabDia key={x.d} x={x} hoy={hoy} calif={calif.get(x.d)} verDia={verDia} />)}
        </div>
        <div className="sa-fila sa-todo" data-vacia={!hayTodoElDia || undefined}>
          <span className="sa-todo-l">todo el día</span>
          {dias.map(x => (
            <div key={x.d} className="sa-todo-c" data-hoy={x.d === hoy || undefined} title="Pica para agregar un evento de todo el día"
              onClick={ev => { if (ev.target === ev.currentTarget) crear(x.d, 540, 600, true) }}>
              {x.todo.map((e, i) => <Chip key={i} e={e} color={colorDe(e.calendarId)} editar={conectado && e.editable ? () => editar(e) : undefined} />)}
            </div>
          ))}
        </div>
      </div>
      <div className="sa-fila sa-cuerpo" style={{ height: 24 * ALTO }}>
        <div className="sa-horas" aria-hidden>{Array.from({ length: 23 }, (_, i) => <span key={i} style={{ top: (i + 1) * ALTO }}>{etiquetaHora(i + 1)}</span>)}</div>
        {dias.map((x, ci) => {
          const d0 = fechaDe(x.d).getTime()
          const y = (t: number) => ((t - d0) / (60 * MIN)) * ALTO
          return (
            <div key={x.d} ref={el => { cols.current[ci] = el }} className="sa-col" data-hoy={x.d === hoy || undefined} data-pasado={x.d < hoy || undefined}
              onPointerDown={ev => empezarCrear(ev, ci)}>
              {acomodar(x.evs).map(({ e, col, cols: nc }) => {
                const alto = Math.max(20, y(e.b) - y(e.a) - 2)
                const mueve = puedeMover(e)
                const fuera = !!arr && arr.k !== 'crear' && arr.movio && mismo(arr.e, e)
                return (
                  <button key={`${e.id}-${e.calendarId}-${e.a}`} type="button" className="sa-ev" data-estado={e.estado} data-no={e.rechazada || undefined} data-corto={alto < 40 || undefined}
                    data-mueve={mueve || undefined} data-fuera={fuera || undefined}
                    style={{ top: y(e.a) + 1, height: alto, left: `calc(${(col / nc) * 100}% + 2px)`, width: `calc(${100 / nc}% - 4px)`, ['--c' as string]: colorDe(e.calendarId) }}
                    onPointerDown={mueve ? ev => empezarMover(ev, e, ci) : undefined}
                    onClick={() => { if (!recien.current) abrir(e) }}
                    title={`${titulo(e)} · ${hora(e.a)} – ${hora(e.b)}${e.video ? ` · ${plataforma(e.video)}` : ''}${mueve ? ' · arrastra para moverla' : ''}`} aria-haspopup="dialog">
                    <span className="sa-ev-h">{horaCorta(e.a)}{e.video && <IcoVideo />}</span>
                    <span className="sa-ev-t">{titulo(e)}</span>
                    {mueve && alto >= 30 && <span className="sa-ev-asa" onPointerDown={ev => empezarEstirar(ev, e, ci)} aria-hidden />}
                  </button>
                )
              })}
              {fantasma(ci)}
              {x.d === hoyReal && <div className="sa-ahora" style={{ top: y(ahora) }}><i /></div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function ListaSemana({ dias, hoy, calif, verDia, abrir, estaSemana, colorDe, nuevo, editar }: {
  dias: DiaSem[]; hoy: string; calif: Map<string, number | null>; verDia: (d: string) => void; abrir: (e: EvDia) => void; estaSemana: boolean
  colorDe: (calId?: string) => string; nuevo: (d: string) => void; editar?: (e: Evento) => void
}) {
  // En la semana actual, lo que ya pasó se pliega en una línea: lo que importa es lo que viene.
  const pasados = estaSemana ? dias.filter(x => x.d < hoy) : []
  const resto = estaSemana ? dias.filter(x => x.d >= hoy) : dias
  const nPasados = pasados.reduce((s, x) => s + x.n, 0)
  const fila = (x: DiaSem) => <DiaLista key={x.d} x={x} hoy={hoy} calif={calif.get(x.d)} verDia={verDia} abrir={abrir} colorDe={colorDe} nuevo={nuevo} editar={editar} />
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

function DiaLista({ x, hoy, calif, verDia, abrir, colorDe, nuevo, editar }: {
  x: DiaSem; hoy: string; calif: number | null | undefined; verDia: (d: string) => void; abrir: (e: EvDia) => void
  colorDe: (calId?: string) => string; nuevo: (d: string) => void; editar?: (e: Evento) => void
}) {
  const f = fechaDe(x.d)
  const meta = [x.n ? `${nJuntas(x.n)} · ${dur(x.min)}` : 'libre', x.d >= hoy && x.tareas ? `${x.tareas} ${x.tareas === 1 ? 'tarea' : 'tareas'}` : null, x.d < hoy && calif != null ? `${calif}/10` : null].filter(Boolean).join(' · ')
  return (
    <div className="sa-ld" data-hoy={x.d === hoy || undefined} data-pasado={x.d < hoy || undefined} data-libre={(!x.evs.length && !x.todo.length) || undefined}>
      <div className="sa-ld-top">
        <button type="button" className="sa-ld-cab" onClick={() => verDia(x.d)} title="Ver ese día en Mi día">
          <span className="sa-ld-fecha"><b>{cap(DN[f.getDay()])} {f.getDate()}</b> {MN[f.getMonth()]}{x.d === hoy && <span className="sa-hoy">hoy</span>}</span>
          <span className="md-meta">{meta}</span>
        </button>
        <button type="button" className="sa-ld-mas" onClick={() => nuevo(x.d)} aria-label={`Agregar un evento el ${DN[f.getDay()]} ${f.getDate()}`} title="Agregar un evento este día">＋</button>
      </div>
      {x.todo.length > 0 && <div className="sa-ld-todo">{x.todo.map((e, i) => <Chip key={i} e={e} color={colorDe(e.calendarId)} editar={editar && e.editable ? () => editar(e) : undefined} />)}</div>}
      {x.evs.map(e => {
        const m = Math.round((e.b - e.a) / MIN)
        const det = [e.video ? plataforma(e.video) : e.location || null, (e.attendees?.length || 0) > 1 ? `${e.attendees!.length} personas` : null].filter(Boolean).join(' · ')
        return (
          <button key={`${e.id}-${e.calendarId}-${e.a}`} type="button" className="sa-lev" data-estado={e.estado} data-no={e.rechazada || undefined} onClick={() => abrir(e)} aria-haspopup="dialog" style={{ ['--c' as string]: colorDe(e.calendarId) }}>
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
.sa-der{margin-left:auto;display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end}
.sa-solo{font-size:12.5px;color:var(--md-tenue);align-self:center;line-height:1.35;flex-basis:100%}
.sa-g{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 13px;border-radius:11px;border:1px solid var(--md-linea);background:#fff;color:var(--md-azul);font:500 13.5px var(--dia-ui),system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.sa-g:hover{border-color:var(--md-azul);background:var(--md-azul-bg)}
.sa-g[data-ok]{color:var(--md-tinta2)}
.sa-g[data-ok] i{width:8px;height:8px;border-radius:50%;background:#3f8f57;box-shadow:0 0 0 3px #e2f0e6}
.sa-g[data-ok]:hover{border-color:var(--md-linea);background:var(--md-papel)}
.sa-g[data-alerta]{color:var(--md-acento);border-color:var(--md-acento2);background:var(--md-ambar-bg)}
.sa-mas{display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 15px;border-radius:11px;border:0;background:var(--md-acento);color:#fff;font:600 13.5px var(--dia-ui),system-ui,sans-serif;cursor:pointer;white-space:nowrap;box-shadow:0 2px 6px -2px rgba(138,75,40,.45)}
.sa-mas span{font-size:16px;line-height:1;margin-top:-1px}
.sa-mas:hover{background:#74401f}
.sa-resumen{margin:12px 2px 14px;font-size:14px;color:var(--md-tinta2);line-height:1.5}
.sa-resumen b{color:var(--md-tinta);font-weight:600}
.sa-resumen .md-link{font-size:14px}
.sa-ley{display:inline-flex;flex-wrap:wrap;gap:4px 12px;margin-left:12px;font-size:12.5px;color:var(--md-tinta2);vertical-align:baseline}
.sa-ley span{display:inline-flex;align-items:center;gap:5px}
.sa-ley i{width:9px;height:9px;border-radius:3px;display:inline-block}
.sa-alerta{margin-bottom:12px;font-size:14px}
.sa-cal{background:#fff;border:1px solid var(--md-linea);border-radius:16px;overflow-y:auto;overflow-x:hidden;max-height:min(680px,calc(100vh - 120px));position:relative;user-select:none;-webkit-user-select:none}
.sa-cal[data-arrastrando]{cursor:grabbing}
.sa-pega{position:sticky;top:0;z-index:6;background:#fff;box-shadow:0 1px 0 var(--md-linea)}
.sa-fila{display:grid;grid-template-columns:54px repeat(7,minmax(0,1fr))}
.sa-cab{border-bottom:1px solid var(--md-linea2)}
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
.sa-todo-l{font-size:10px;color:var(--md-tenue);text-align:right;padding:9px 8px 0 0;line-height:1.15}
.sa-todo-c{border-left:1px solid var(--md-linea2);padding:4px;display:flex;flex-direction:column;gap:3px;min-width:0;min-height:30px;cursor:cell}
.sa-todo-c:hover{background:var(--md-papel)}
.sa-todo[data-vacia] .sa-todo-c{min-height:26px}
.sa-todo-c[data-hoy]{background:#fdf8f0}
.sa-chip{--c:#a49b90;display:block;font:inherit;font-size:11.5px;padding:3px 7px;border:0;border-left:3px solid var(--c);border-radius:6px;background:color-mix(in srgb,var(--c) 13%,#fff);color:var(--md-tinta);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-decoration:none;min-width:0;text-align:left;cursor:pointer}
.sa-chip[data-cumple]{background:var(--md-verde-bg);border-left-color:var(--md-verde);color:var(--md-verde)}
.sa-chip:hover{filter:brightness(.96)}
span.sa-chip{cursor:default}
.sa-cuerpo{position:relative}
.sa-horas{position:relative}
.sa-horas span{position:absolute;right:8px;font-size:10.5px;color:var(--md-tenue);white-space:nowrap;transform:translateY(-50%)}
.sa-col{position:relative;border-left:1px solid var(--md-linea2);background-image:repeating-linear-gradient(to bottom,var(--md-linea2) 0,var(--md-linea2) 1px,transparent 1px,transparent ${ALTO}px);cursor:cell;touch-action:pan-y}
.sa-col[data-hoy]{background-color:#fdf8f0}
.sa-col[data-pasado]{background-color:#fcfbf9}
.sa-ev{--c:var(--md-azul);position:absolute;border:0;border-left:3px solid var(--c);border-radius:6px;background:color-mix(in srgb,var(--c) 14%,#fff);color:var(--md-tinta);text-align:left;padding:3px 6px;font:inherit;cursor:pointer;overflow:hidden;display:flex;flex-direction:column;gap:1px;z-index:1;transition:box-shadow .12s,opacity .12s}
.sa-ev:hover,.sa-ev:focus-visible{z-index:3;box-shadow:0 6px 16px -8px rgba(28,26,23,.45)}
.sa-ev[data-mueve]{cursor:grab}
.sa-ev[data-fuera]{opacity:.3}
.sa-ev-h{font-size:10.5px;font-weight:600;color:color-mix(in srgb,var(--c) 78%,#1c1a17);display:inline-flex;gap:4px;align-items:center;white-space:nowrap;flex:none}
.sa-ev-h svg{width:12px;height:12px}
.sa-ev-t{font-size:12px;font-weight:500;line-height:1.25;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;word-break:break-word}
.sa-ev[data-corto]{flex-direction:row;align-items:center;gap:5px;padding:0 6px}
.sa-ev[data-corto] .sa-ev-t{display:block;white-space:nowrap;text-overflow:ellipsis;min-width:0}
.sa-ev-asa{position:absolute;left:0;right:0;bottom:0;height:7px;cursor:ns-resize}
.sa-ev-asa::after{content:'';position:absolute;left:50%;bottom:2px;width:16px;height:3px;margin-left:-8px;border-radius:2px;background:var(--c);opacity:0;transition:opacity .12s}
.sa-ev:hover .sa-ev-asa::after{opacity:.55}
.sa-ev[data-estado="paso"]{background:#f1efea;border-left-color:#cbc4b8;color:var(--md-tenue)}
.sa-ev[data-estado="paso"] .sa-ev-h{color:var(--md-tenue)}
.sa-ev[data-estado="ahora"]{background:color-mix(in srgb,var(--c) 30%,#fff);box-shadow:inset 0 0 0 1.5px var(--c)}
.sa-ev[data-estado="pronto"]{box-shadow:inset 0 0 0 1.5px var(--md-acento2)}
.sa-ev[data-no]{background:repeating-linear-gradient(135deg,#f4f1ec 0 6px,#ece8e1 6px 12px);border-left-color:#cbc4b8;color:var(--md-tenue)}
.sa-ev[data-no] .sa-ev-t{text-decoration:line-through}
.sa-fant{--c:var(--md-azul);position:absolute;left:2px;right:2px;border-radius:6px;border-left:3px solid var(--c);background:color-mix(in srgb,var(--c) 24%,#fff);box-shadow:0 10px 24px -10px rgba(28,26,23,.5);padding:3px 6px;z-index:5;pointer-events:none;display:flex;flex-direction:column;gap:1px;overflow:hidden}
.sa-fant-nuevo{border:1.5px dashed var(--md-acento2);background:color-mix(in srgb,var(--md-acento2) 14%,#fff);color:var(--md-acento);font-size:11px;box-shadow:none;display:block}
.sa-fant-nuevo b{font-weight:600}
.sa-ahora{position:absolute;left:0;right:0;height:2px;background:var(--md-acento);z-index:2;pointer-events:none}
.sa-ahora i{position:absolute;left:-5px;top:-4px;width:10px;height:10px;border-radius:50%;background:var(--md-acento)}
.sa-pista{margin:8px 4px 0;font-size:12px;color:var(--md-tenue)}
.sa-borrar{background:var(--md-rojo);border-color:var(--md-rojo);color:#fff}
.sa-borrar:hover{background:#71301f}
.sa-lista{display:flex;flex-direction:column;gap:8px}
.sa-ld{background:#fff;border:1px solid var(--md-linea);border-radius:14px;padding:2px 6px 4px}
.sa-ld[data-hoy]{border-color:var(--md-acento2);box-shadow:0 0 0 1px var(--md-acento2) inset}
.sa-ld[data-libre]{background:transparent;border-style:dashed;padding:0 6px}
.sa-ld-top{display:flex;align-items:center;gap:4px}
.sa-ld-cab{flex:1;min-width:0;display:flex;justify-content:space-between;align-items:baseline;gap:10px;border:0;background:none;font:inherit;color:inherit;text-align:left;padding:9px 6px;cursor:pointer;border-radius:10px}
.sa-ld-cab:hover{background:var(--md-papel)}
.sa-ld-mas{flex:none;width:34px;height:34px;border-radius:10px;border:1px solid var(--md-linea);background:#fff;color:var(--md-acento);font-size:17px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.sa-ld-mas:hover{border-color:var(--md-acento2);background:var(--md-suave)}
.sa-ld-fecha{font-size:14.5px;display:inline-flex;gap:6px;align-items:baseline;color:var(--md-tinta2);white-space:nowrap}
.sa-ld-fecha b{color:var(--md-tinta);font-weight:600}
.sa-ld[data-pasado] .sa-ld-fecha b{color:var(--md-tinta2)}
.sa-ld[data-libre] .sa-ld-fecha b{font-weight:500;color:var(--md-tinta2)}
.sa-ld-cab .md-meta{text-align:right}
.sa-hoy{font-size:11px;font-weight:600;color:#fff;background:var(--md-acento);border-radius:999px;padding:1px 8px;letter-spacing:.02em;align-self:center}
.sa-ld-todo{display:flex;flex-wrap:wrap;gap:5px;padding:0 6px 8px}
.sa-ld-todo .sa-chip{display:inline-block;max-width:100%;border-radius:999px;padding:3px 10px;font-size:12px}
.sa-lev{--c:var(--md-azul);width:100%;display:flex;align-items:center;gap:12px;border:0;border-top:1px solid var(--md-linea2);background:none;font:inherit;color:inherit;text-align:left;padding:10px 6px;cursor:pointer}
.sa-lev:hover{background:color-mix(in srgb,var(--c) 9%,#fff);border-radius:8px}
.sa-lev-h{display:flex;flex-direction:column;min-width:74px;line-height:1.25;border-left:3px solid var(--c);padding-left:8px}
.sa-lev-h b{font-size:13.5px;font-weight:600;font-variant-numeric:tabular-nums}
.sa-lev-h small{font-size:11.5px;color:var(--md-tenue)}
.sa-lev-t{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.sa-lev-t span{font-size:14.5px;line-height:1.3;word-break:break-word}
.sa-lev-t small{font-size:12px;color:var(--md-tenue);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sa-lev-ico{color:var(--c);display:inline-flex;flex:none}
.sa-lev-est{font-size:11px;font-weight:600;color:#fff;background:var(--c);border-radius:999px;padding:2px 8px;flex:none}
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
@media(max-width:760px){.sa-tit{font-size:25px}.sa-resumen{font-size:13.5px}.sa-lev-h{min-width:66px}.sa-der{width:100%;justify-content:flex-start}.sa-der .sa-mas{margin-left:auto}.sa-ley{display:flex;margin:6px 0 0}}
@media(prefers-reduced-motion:reduce){.sa-ev{transition:none}}
`
