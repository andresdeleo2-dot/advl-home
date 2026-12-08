'use client'

/* Crear y editar eventos de tu Google Calendar desde Mi día › Semana, y el panel para conectarlo.
   - EventoEditor: una línea que entiende frases («Cena con Pao el viernes 9 pm», src/lib/interpretarEvento.ts) y los
     campos de siempre. Conectado, guarda directo en Google (/api/calendar/eventos); sin conexión abre Google Calendar
     con todo lleno.
   - PanelGoogle: conectar (OAuth, /api/google/auth), elegir qué calendarios ves y dónde van los nuevos, desconectar.
   - useGoogle: el estado de la conexión (/api/google/estado). */

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { interpretar } from '@/lib/interpretarEvento'
import { sumarDias } from '@/lib/dia'
import { CSS_AG, IcoVideo, MIN, dur, fechaDe, isoLocal, textoPlano, type Evento } from './Agenda'

export type Calendario = { id: string; nombre: string; color: string | null; escribir: boolean; principal: boolean }
export type EstadoGoogle = {
  ok: boolean; disponible: boolean; configurado: boolean; clienteEnVercel: boolean; conectado: boolean; vencida: boolean
  falla?: string; email: string | null; calendarios: Calendario[]; visibles: string[]; nuevo: string | null; redirectUri: string
}

export function useGoogle() {
  const [g, setG] = useState<EstadoGoogle | null>(null)
  const cargar = useCallback(async () => {
    try { const j = await (await fetch('/api/google/estado', { cache: 'no-store' })).json(); if (j?.ok) setG(j as EstadoGoogle) } catch { /* sin red: queda como estaba */ }
  }, [])
  useEffect(() => { cargar() }, [cargar])
  return { g, setG, cargar }
}

/** Ir al permiso de Google; regresa a la Semana ya conectado. */
export const irAConectar = () => { window.location.href = `/api/google/auth?volver=${encodeURIComponent('/dia?modo=semana')}` }

// ── Borrador de un evento ──
export type Borrador = {
  title: string; fecha: string; ini: number; fin: number; allDay: boolean; fechaFin: string
  location: string; description: string; meet: boolean; calendarId: string | null; avisar: boolean
  /** Sin ti. */
  invitados: Invitado[]
}
/** Un invitado: su correo, cómo se llama y qué respondió (accepted, declined, tentative, needsAction). */
export type Invitado = { email: string; nombre?: string; estado?: string; org?: boolean }
/** Alguien con quien ya te juntaste (sale de tus juntas): para sugerirlo como invitado. */
export type Persona = { email: string; nombre?: string }
/** Minutos desde las 00:00 de `dia` (pasa de 1440 si es al día siguiente). */
const minDesde = (ms: number, dia: string) => {
  const d = new Date(ms)
  return Math.round((fechaDe(isoLocal(ms)).getTime() - fechaDe(dia).getTime()) / (24 * 60 * MIN)) * 1440 + d.getHours() * 60 + d.getMinutes()
}
export function borradorNuevo(fecha: string, ini = 540, fin = ini + 60, allDay = false): Borrador {
  return { title: '', fecha, fechaFin: fecha, ini, fin, allDay, location: '', description: '', meet: false, calendarId: null, avisar: true, invitados: [] }
}
export function borradorDe(e: Evento): Borrador {
  const base = {
    title: e.title || '', location: e.location || '', description: textoPlano(e.description), meet: false, calendarId: e.calendarId || null, avisar: true,
    invitados: (e.attendees || []).filter(a => !a.self && a.email).map(a => ({ email: a.email!, nombre: a.name, estado: a.status, org: a.organizer })),
  }
  if (e.allDay) {
    const f = e.start.slice(0, 10), ff = e.end ? sumarDias(e.end.slice(0, 10), -1) : f
    return { ...base, fecha: f, fechaFin: ff < f ? f : ff, ini: 540, fin: 600, allDay: true }
  }
  const a = new Date(e.start).getTime(), b = e.end ? new Date(e.end).getTime() : a + 60 * MIN
  const fecha = isoLocal(a)
  return { ...base, fecha, fechaFin: fecha, ini: minDesde(a, fecha), fin: minDesde(b, fecha), allDay: false }
}

/** Zona horaria del navegador (America/Mexico_City), para que Google guarde la hora como la ves. */
export const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone } catch { return undefined } }
const enISO = (fecha: string, min: number) => { const [y, m, d] = fecha.split('-').map(Number); return new Date(y, m - 1, d, 0, min).toISOString() }
/** Lo que entiende /api/calendar/eventos para «cuándo». */
export function cuandoDe(b: Borrador) {
  return b.allDay
    ? { allDay: true, start: b.fecha, end: sumarDias(b.fechaFin < b.fecha ? b.fecha : b.fechaFin, 1) }
    : { allDay: false, start: enISO(b.fecha, b.ini), end: enISO(b.fecha, b.fin > b.ini ? b.fin : b.ini + 30), tz: tz() }
}

/** Google Calendar con el evento ya lleno (para cuando no está conectado): ahí solo le das Guardar. */
export function ligaGoogle(b: Borrador, cuenta?: string | null) {
  const p2 = (n: number) => String(n).padStart(2, '0')
  const f = (fecha: string, min: number) => { const [y, m, d] = fecha.split('-').map(Number); const t = new Date(y, m - 1, d, 0, min); return `${t.getFullYear()}${p2(t.getMonth() + 1)}${p2(t.getDate())}T${p2(t.getHours())}${p2(t.getMinutes())}00` }
  const dates = b.allDay ? `${b.fecha.replaceAll('-', '')}/${sumarDias(b.fechaFin < b.fecha ? b.fecha : b.fechaFin, 1).replaceAll('-', '')}` : `${f(b.fecha, b.ini)}/${f(b.fecha, b.fin)}`
  const q = new URLSearchParams({ action: 'TEMPLATE', text: b.title || 'Evento', dates })
  const zona = tz(); if (zona) q.set('ctz', zona)
  if (b.location) q.set('location', b.location)
  if (b.description) q.set('details', b.description)
  if (b.invitados.length) q.set('add', b.invitados.map(i => i.email).join(','))
  if (cuenta) q.set('authuser', cuenta)
  return `https://calendar.google.com/calendar/render?${q}`
}

// ── Llamadas ──
export type Resp = { ok: boolean; evento?: Evento; error?: string; motivo?: string }
async function pedir(url: string, method: string, body?: unknown): Promise<Resp> {
  try {
    const r = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
    const j = await r.json().catch(() => ({})) as Resp
    return { ...j, ok: r.ok && !!j.ok, error: j.error || (r.ok ? undefined : `Google respondió ${r.status}`) }
  } catch { return { ok: false, error: 'Sin conexión: revisa tu internet.' } }
}
export const apiEventos = {
  crear: (b: Borrador) => pedir('/api/calendar/eventos', 'POST', {
    title: b.title, ...cuandoDe(b), location: b.location || undefined, description: b.description || undefined, meet: b.meet || undefined, calendarId: b.calendarId || undefined,
    ...(b.invitados.length ? { invitados: b.invitados.map(i => i.email), avisar: b.avisar } : {}),
  }),
  cambiar: (e: Evento, campos: Record<string, unknown>) => pedir('/api/calendar/eventos', 'PATCH', { calendarId: e.calendarId, id: e.id, ...campos }),
  borrar: (e: Evento, avisar: boolean) => pedir(`/api/calendar/eventos?calendarId=${encodeURIComponent(e.calendarId || '')}&id=${encodeURIComponent(e.id || '')}${avisar ? '&avisar=1' : ''}`, 'DELETE'),
}
/** El error de Google en palabras de Mi día. */
export function mensajeDe(r: Resp) {
  return r.motivo === 'vencida' ? 'Google pide que vuelvas a conectar tu calendario.'
    : r.motivo === 'sin_permiso' ? 'No tienes permiso de cambiar ese evento (lo organiza otra persona).'
      : r.motivo === 'no_existe' ? 'Ese evento ya no existe en Google (¿lo borraste allá?).'
        : r.motivo === 'sin_conexion' ? 'Conecta tu Google Calendar para guardar desde aquí.'
          : `No se guardó en Google: ${r.error || 'error desconocido'}`
}

/** Solo lo que cambió, para no pisar lo que Google tiene (las notas con formato, por ejemplo). */
function cambiosDe(antes: Borrador, ahora: Borrador, habia: number) {
  const c: Record<string, unknown> = {}
  if (ahora.title !== antes.title) c.title = ahora.title
  if (ahora.allDay !== antes.allDay || ahora.fecha !== antes.fecha || (ahora.allDay ? ahora.fechaFin !== antes.fechaFin : ahora.ini !== antes.ini || ahora.fin !== antes.fin)) Object.assign(c, cuandoDe(ahora))
  if (ahora.location !== antes.location) c.location = ahora.location
  if (ahora.description !== antes.description) c.description = ahora.description
  if (ahora.calendarId && ahora.calendarId !== antes.calendarId) c.moverA = ahora.calendarId
  const correos = (x: Borrador) => x.invitados.map(i => i.email.toLowerCase()).sort().join(',')
  if (correos(ahora) !== correos(antes)) c.invitados = ahora.invitados.map(i => i.email)
  if (ahora.meet && !antes.meet) c.meet = true
  if ((habia > 0 || ahora.invitados.length > 0) && ahora.avisar) c.avisar = true
  return c
}

const DN3 = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MN = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const hhmm = (min: number) => `${String(Math.floor((min % 1440) / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const deHHMM = (v: string) => { const [h, m] = v.split(':').map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null }
const horaTxt = (min: number) => { const h = Math.floor((min % 1440) / 60), m = min % 60; return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'a.m.' : 'p.m.'}` }
/** «vie 11 dic · 9 p.m. – 10 p.m.», «sáb 12 dic · todo el día». */
export function cuandoTxt(b: Borrador) {
  const f = fechaDe(b.fecha), dia = `${DN3[f.getDay()]} ${f.getDate()} ${MN[f.getMonth()]}`
  if (b.allDay) { if (b.fechaFin > b.fecha) { const g = fechaDe(b.fechaFin); return `${dia} al ${DN3[g.getDay()]} ${g.getDate()} ${MN[g.getMonth()]}` } return `${dia} · todo el día` }
  return `${dia} · ${horaTxt(b.ini)} – ${horaTxt(b.fin)}${b.fin >= 1440 ? ' (día siguiente)' : ''}`
}

const IcoReloj = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
const IcoLugar = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
const IcoNotas = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 6h16M4 12h16M4 18h10" /></svg>
const IcoGente = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.6.8 2.7 2.5 3 5.2" /></svg>
export const IcoCal = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>

const CORREOS = /[^\s@<>,;()"]+@[^\s@<>,;()"]+\.[^\s@<>,;()".]{2,}/g
const RESP_INV: Record<string, { t: string; c: string }> = {
  accepted: { t: 'va', c: 'si' }, declined: { t: 'no va', c: 'no' }, tentative: { t: 'tal vez', c: 'quiza' }, needsAction: { t: 'sin responder', c: 'pend' },
}
const sinAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Invitados: correo, o el nombre de alguien con quien ya te juntaste. Enter, coma o salir del campo los agregan. */
function CampoInvitados({ lista, cambiar, personas, pendiente }: {
  lista: Invitado[]; cambiar: (l: Invitado[]) => void; personas: Persona[]
  /** Lo escrito que todavía no es invitado: para no guardar sin esa persona. */
  pendiente: { current: string }
}) {
  const [txt, setTxt] = useState('')
  const [malo, setMalo] = useState<string | null>(null)
  const lid = useId()
  const ya = new Set(lista.map(i => i.email.toLowerCase()))
  const escribir = (v: string) => { setTxt(v); pendiente.current = v; setMalo(null) }
  const agregar = (texto: string) => {
    const t = texto.trim(); if (!t) { escribir(''); return true }
    let nuevos: Invitado[] = (t.match(CORREOS) || []).map(email => ({ email, nombre: personas.find(p => p.email.toLowerCase() === email.toLowerCase())?.nombre }))
    if (!nuevos.length) {
      const q = sinAcento(t), hall = personas.filter(p => p.nombre && sinAcento(p.nombre).includes(q))
      if (hall.length !== 1) { setMalo(hall.length ? `Hay ${hall.length} personas con «${t}»: elige una de la lista o escribe su correo.` : `«${t}» no es un correo.`); return false }
      nuevos = [{ email: hall[0].email, nombre: hall[0].nombre }]
    }
    const vistos = new Set(ya), van: Invitado[] = []
    for (const n of nuevos) { const k = n.email.toLowerCase(); if (!vistos.has(k)) { vistos.add(k); van.push(n) } }
    if (van.length) cambiar([...lista, ...van])
    escribir(''); return true
  }
  const cuenta = (c: string) => lista.filter(i => RESP_INV[i.estado || '']?.c === c).length
  const resumen = ([['si', 'va', 'van'], ['no', 'no va', 'no van'], ['quiza', 'tal vez', 'tal vez'], ['pend', 'sin responder', 'sin responder']] as const)
    .map(([c, uno, varios]) => [cuenta(c), uno, varios] as const).filter(([n]) => n > 0).map(([n, uno, varios]) => `${n} ${n === 1 ? uno : varios}`).join(' · ')
  return (
    <div className="ev-fila ev-arriba">
      <span className="ev-ico"><IcoGente /></span>
      <div className="ev-inv">
        {lista.length > 0 && (
          <ul className="ev-inv-l" aria-label="Invitados">
            {lista.map(i => {
              const r = RESP_INV[i.estado || '']
              return (
                <li key={i.email} className="ev-inv-i" title={`${i.nombre ? `${i.nombre} · ` : ''}${i.email}${r ? ` · ${r.t}` : ''}`}>
                  <span className={`ev-inv-av ev-inv-${r?.c || 'nuevo'}`} aria-hidden>{(i.nombre || i.email).trim()[0]?.toUpperCase()}</span>
                  <span className="ev-inv-n">{i.nombre || i.email}{i.org && <small> · organiza</small>}</span>
                  {!i.org && <button type="button" className="ev-inv-x" onClick={() => cambiar(lista.filter(x => x !== i))} aria-label={`Quitar a ${i.nombre || i.email}`}>×</button>}
                </li>
              )
            })}
          </ul>
        )}
        {resumen && <span className="ev-inv-res">{resumen}</span>}
        <input className="ev-in ev-largo" value={txt} list={lid} inputMode="email" autoComplete="off" spellCheck={false} aria-label="Agregar invitados"
          placeholder={lista.length ? 'Agregar a alguien más' : 'Agregar invitados (correo o nombre)'}
          onChange={ev => {
            const v = ev.target.value, it = (ev.nativeEvent as InputEvent).inputType
            // Lo elegiste de la lista: entra directo.
            if ((!it || it === 'insertReplacementText') && personas.some(p => p.email.toLowerCase() === v.trim().toLowerCase())) { agregar(v); return }
            escribir(v)
          }}
          onKeyDown={ev => {
            if (ev.key === 'Enter' || ev.key === ',' || ev.key === ';' || (ev.key === 'Tab' && !ev.shiftKey && txt.trim())) {
              if (txt.trim()) { ev.preventDefault(); ev.stopPropagation(); agregar(txt) }
              else if (ev.key === 'Enter' && !(ev.metaKey || ev.ctrlKey)) ev.preventDefault()
            }
          }}
          onBlur={() => { if (txt.trim()) agregar(txt) }} />
        <datalist id={lid}>
          {personas.filter(p => !ya.has(p.email.toLowerCase())).slice(0, 150).map(p => <option key={p.email} value={p.email}>{p.nombre || ''}</option>)}
        </datalist>
        {malo && <span className="ev-inv-malo" role="alert">{malo}</span>}
      </div>
    </div>
  )
}

/** Fondo con scroll bloqueado y Esc para cerrar, como la ficha de la junta. */
function useModal(cerrar: () => void) {
  useEffect(() => {
    const h = (ev: KeyboardEvent) => { if (ev.key === 'Escape') cerrar() }
    window.addEventListener('keydown', h)
    const o = document.body.style.overflow; document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = o }
  }, [cerrar])
}

export function EventoEditor({ inicial, original, g, ctx, cerrar, guardado, borrar, abrirPanel, personas = [] }: {
  inicial: Borrador
  /** Si viene, es editar ese evento. */
  original?: Evento
  g: EstadoGoogle | null
  /** Para entender «viernes»: hoy y el lunes de la semana que estás viendo. */
  ctx: { hoy: string; semana: string }
  cerrar: () => void
  /** Ya quedó en Google: el evento como lo regresó Google (y el de antes, si era editar). */
  guardado: (e: Evento, antes?: Evento) => void
  borrar?: (e: Evento, avisar: boolean) => void
  abrirPanel: () => void
  /** Para sugerir invitados. */
  personas?: Persona[]
}) {
  const [b, setB] = useState(inicial)
  const [tocado, setTocado] = useState(false)       // cambiaste fecha u hora a mano: la frase ya no las mueve
  const [usarFrase, setUsarFrase] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmaBorrar, setConfirmaBorrar] = useState(false)
  const tRef = useRef<HTMLInputElement>(null)
  const pendiente = useRef('')   // lo escrito en «invitados» que aún no entra
  useModal(cerrar)
  useEffect(() => { tRef.current?.focus() }, [])

  const editar = !!original
  const conectado = !!g?.conectado
  const escribibles = (g?.calendarios || []).filter(c => c.escribir)
  const habia = (original?.attendees || []).filter(a => !a.self).length   // invitados que ya tenía

  // La frase solo se lee al crear, y hasta que muevas la fecha o la hora a mano.
  const frase = useMemo(() => (!editar && usarFrase && !tocado && b.title.trim() ? interpretar(b.title, ctx) : null), [b.title, editar, usarFrase, tocado, ctx])
  const entendio = !!frase?.frases.length
  const vista = useMemo<Borrador>(() => {
    if (!frase || !entendio) return b
    const x = { ...b }
    if (frase.fecha) { x.fecha = frase.fecha; x.fechaFin = frase.fecha }
    if (frase.todoElDia) { x.allDay = true; x.fechaFin = x.fecha }
    if (frase.ini != null) { x.allDay = false; x.ini = frase.ini; x.fin = frase.fin ?? frase.ini + 60 }
    return x
  }, [b, frase, entendio])
  const tituloFinal = (entendio ? frase!.titulo : vista.title).trim()

  /** Cambio a mano de fecha/hora: lo que la frase había entendido se queda fijo (y sale del título). */
  const poner = (p: Partial<Borrador>) => {
    setB(x => ({ ...(entendio && !tocado ? { ...vista, title: frase!.titulo } : x), ...p }))
    setTocado(true)
  }
  const campo = (p: Partial<Borrador>) => setB(x => ({ ...x, ...p }))

  const guardar = async () => {
    const fin: Borrador = { ...vista, title: tituloFinal }
    if (!fin.title) { setError('Ponle un nombre al evento.'); tRef.current?.focus(); return }
    if (!fin.allDay && fin.fin <= fin.ini) { setError('La hora de fin debe ser después del inicio.'); return }
    if (pendiente.current.trim()) { setError(`Falta agregar «${pendiente.current.trim()}»: escribe su correo completo o bórralo.`); return }
    if (!conectado) { window.open(ligaGoogle(fin, g?.email), '_blank', 'noopener'); cerrar(); return }
    setGuardando(true); setError(null)
    const r = editar
      ? await apiEventos.cambiar(original!, cambiosDe(inicial, fin, habia))
      : await apiEventos.crear({ ...fin, calendarId: fin.calendarId || g?.nuevo || null })
    setGuardando(false)
    if (!r.ok || !r.evento) { setError(mensajeDe(r)); return }
    guardado(r.evento, original)
    cerrar()
  }

  const duracion = vista.fin - vista.ini
  const yaEstaban = new Set((original?.attendees || []).map(a => (a.email || '').toLowerCase()))
  const nuevos = vista.invitados.filter(i => !yaEstaban.has(i.email.toLowerCase())).length
  const avisoTxt = habia === 0 ? 'Mandarles la invitación por correo'
    : nuevos > 0 ? 'Mandar la invitación a los nuevos y avisar del cambio a los demás'
      : `Avisar del cambio a ${habia === 1 ? 'tu invitado' : `tus ${habia} invitados`}`
  return (
    <div className="ag-velo" onMouseDown={ev => { if (ev.target === ev.currentTarget) cerrar() }}>
      <style>{CSS_AG + CSS_EV}</style>
      <form className="ag-pop ev" role="dialog" aria-modal="true" aria-label={editar ? 'Editar evento' : 'Nuevo evento'}
        onSubmit={ev => { ev.preventDefault(); guardar() }}
        onKeyDown={ev => { if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); guardar() } }}>
        <div className="ev-cab">
          <span className="ev-tipo">{editar ? 'Editar evento' : 'Nuevo evento'}</span>
          <button type="button" className="md-icobtn" onClick={cerrar} aria-label="Cerrar">✕</button>
        </div>
        <input ref={tRef} className="ev-tit" value={b.title} onChange={ev => { campo({ title: ev.target.value }); setError(null) }}
          placeholder={editar ? 'Título' : 'Cena con Pao el viernes 9 pm'} aria-label="Título (puedes escribir también cuándo)" maxLength={300} />
        {entendio
          ? <p className="ev-frase"><span className="ev-frase-l">Entendí</span>{frase!.frases.map((f, i) => <mark key={i}>{f}</mark>)}<span className="ev-frase-c">→ {cuandoTxt(vista)}</span>
              <button type="button" className="ev-frase-x" onClick={() => setUsarFrase(false)} title="No era una fecha: déjalo en el título">No</button></p>
          : !editar && <p className="ev-ayuda">Escribe qué y cuándo en una línea: «Dentista el 18 a las 4:30», «Junta de 10 a 11:30 mañana», «Posada pasado mañana todo el día».</p>}

        <div className="ev-fila ev-cuando">
          <span className="ev-ico"><IcoReloj /></span>
          <div className="ev-cuando-c">
            <input type="date" className="ev-in" value={vista.fecha} required
              onChange={ev => ev.target.value && poner({ fecha: ev.target.value, fechaFin: vista.fechaFin < ev.target.value || !vista.allDay ? ev.target.value : vista.fechaFin })} aria-label="Día" />
            {vista.allDay ? (
              <><span className="ev-sep">al</span>
                <input type="date" className="ev-in" value={vista.fechaFin} min={vista.fecha} onChange={ev => ev.target.value && poner({ fechaFin: ev.target.value })} aria-label="Último día" /></>
            ) : (
              <><input type="time" className="ev-in" step={900} value={hhmm(vista.ini)} aria-label="Empieza"
                  onChange={ev => { const v = deHHMM(ev.target.value); if (v != null) poner({ ini: v, fin: v + Math.max(15, duracion) }) }} />
                <span className="ev-sep">–</span>
                <input type="time" className="ev-in" step={900} value={hhmm(vista.fin)} aria-label="Termina"
                  onChange={ev => { const v = deHHMM(ev.target.value); if (v != null) poner({ fin: v <= vista.ini ? v + 1440 : v }) }} />
                <span className="ev-dur">{duracion > 0 ? dur(duracion) : ''}{vista.fin >= 1440 ? ' · termina al día siguiente' : ''}</span></>
            )}
          </div>
        </div>
        <div className="ev-fila ev-sub">
          <span className="ev-ico" />
          <div className="ev-rapidas">
            <label className="ev-check"><input type="checkbox" checked={vista.allDay} onChange={ev => poner({ allDay: ev.target.checked, fechaFin: vista.fecha })} /> Todo el día</label>
            {!vista.allDay && [30, 60, 90, 120].map(m => (
              <button key={m} type="button" data-on={duracion === m || undefined} onClick={() => poner({ fin: vista.ini + m })}>{m === 30 ? '30 min' : m === 90 ? '1½ h' : `${m / 60} h`}</button>
            ))}
          </div>
        </div>

        {conectado && escribibles.length > 1 && (
          <div className="ev-fila">
            <span className="ev-ico"><i className="ev-punto" style={{ background: escribibles.find(c => c.id === (vista.calendarId || g?.nuevo))?.color || 'var(--md-azul)' }} /></span>
            <select className="ev-in ev-sel" value={vista.calendarId || g?.nuevo || escribibles[0].id} onChange={ev => campo({ calendarId: ev.target.value })} aria-label="Calendario">
              {escribibles.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
        )}
        <CampoInvitados lista={vista.invitados} cambiar={l => campo({ invitados: l })} personas={personas} pendiente={pendiente} />
        <div className="ev-fila"><span className="ev-ico"><IcoLugar /></span><input className="ev-in ev-largo" value={vista.location} onChange={ev => campo({ location: ev.target.value })} placeholder="Lugar o liga" aria-label="Lugar" maxLength={500} /></div>
        {conectado && (!editar || !(original?.videoLink || original?.hangoutLink)) && (
          <label className="ev-fila ev-check-f"><span className="ev-ico"><IcoVideo /></span><input type="checkbox" checked={vista.meet} onChange={ev => campo({ meet: ev.target.checked })} /> Agregar videollamada de Meet</label>
        )}
        <div className="ev-fila ev-arriba"><span className="ev-ico"><IcoNotas /></span><textarea className="ev-in ev-largo" rows={2} value={vista.description} onChange={ev => campo({ description: ev.target.value })} placeholder="Notas" aria-label="Notas" /></div>

        {conectado && (habia > 0 || vista.invitados.length > 0) && <label className="ev-check ev-avisar"><input type="checkbox" checked={vista.avisar} onChange={ev => campo({ avisar: ev.target.checked })} /> {avisoTxt}</label>}
        {editar && original?.recurring && <p className="ev-nota">Es parte de una serie: el cambio aplica solo a esta vez.</p>}
        {!conectado && <p className="ev-nota ev-nota-g">Tu calendario no está conectado: se abre Google Calendar con todo lleno y ahí le das Guardar. <button type="button" className="md-link" onClick={abrirPanel}>Conectarlo para guardar desde aquí</button></p>}
        {error && <p className="ev-error" role="alert">{error}</p>}

        <div className="ev-pie">
          {editar && borrar && (confirmaBorrar
            ? <button type="button" className="md-btn ev-borrar" onClick={() => { borrar(original!, habia > 0 && vista.avisar); cerrar() }}>{habia > 0 ? 'Sí, cancelarlo' : 'Sí, borrar'}</button>
            : <button type="button" className="md-btn md-btn-tenue" onClick={() => setConfirmaBorrar(true)}>Borrar</button>)}
          <span className="ev-esp" />
          <button type="button" className="md-btn md-btn-tenue" onClick={cerrar}>Cancelar</button>
          <button type="submit" className="md-btn ev-guardar" disabled={guardando}>{guardando ? 'Guardando…' : !conectado ? 'Abrir en Google Calendar ↗' : editar ? 'Guardar cambios' : 'Guardar'}</button>
        </div>
      </form>
    </div>
  )
}

/** Conectar Google Calendar (o ver con qué cuenta está y qué calendarios ves). */
export function PanelGoogle({ g, setG, cerrar, alCambiar }: {
  g: EstadoGoogle | null; setG: (g: EstadoGoogle) => void; cerrar: () => void
  /** Cambió qué calendarios ves (o se desconectó): hay que releer los eventos. */
  alCambiar: () => void
}) {
  useModal(cerrar)
  const [id, setId] = useState('')
  const [secreto, setSecreto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [cambiarCliente, setCambiarCliente] = useState(false)
  const [seguro, setSeguro] = useState(false)

  const post = async (body: Record<string, unknown>) => {
    setOcupado(true); setError(null)
    try {
      const j = await (await fetch('/api/google/estado', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json()
      if (j?.ok) { setG(j as EstadoGoogle); return true }
      setError(j?.error || 'No se pudo guardar.')
    } catch { setError('Sin conexión: revisa tu internet.') } finally { setOcupado(false) }
    return false
  }
  const copiar = async () => { if (!g) return; try { await navigator.clipboard.writeText(g.redirectUri); setCopiado(true) } catch { /* sin portapapeles */ } }
  const verCalendario = async (calId: string, ver: boolean) => {
    if (!g) return
    const v = ver ? [...g.visibles, calId] : g.visibles.filter(x => x !== calId)
    if (await post({ accion: 'calendarios', visibles: v })) alCambiar()
  }

  const pasos = g && (!g.configurado || cambiarCliente)
  return (
    <div className="ag-velo" onMouseDown={ev => { if (ev.target === ev.currentTarget) cerrar() }}>
      <style>{CSS_AG + CSS_EV}</style>
      <div className="ag-pop ev gp" role="dialog" aria-modal="true" aria-label="Google Calendar">
        <div className="ev-cab">
          <span className="ev-tipo">Google Calendar</span>
          <button type="button" className="md-icobtn" onClick={cerrar} aria-label="Cerrar">✕</button>
        </div>
        {!g ? <div className="md-sk" style={{ height: 120, borderRadius: 12 }} />
          : g.conectado && !cambiarCliente ? (
            <>
              <p className="gp-ok"><i aria-hidden /> Conectado{g.email ? <> como <b>{g.email}</b></> : null}</p>
              <p className="gp-txt">Lo que crees, muevas o borres en la Semana se guarda directo en tu Google Calendar, y lo que cambies allá aparece aquí.</p>
              {g.falla && <p className="ev-error">{g.falla}</p>}
              <div className="ag-pop-lbl gp-lbl">Calendarios que ves aquí</div>
              <ul className="gp-cals">
                {g.calendarios.map(c => (
                  <li key={c.id}>
                    <label>
                      <input type="checkbox" checked={g.visibles.includes(c.id)} disabled={ocupado || (g.visibles.length === 1 && g.visibles.includes(c.id))} onChange={ev => verCalendario(c.id, ev.target.checked)} />
                      <i className="ev-punto" style={{ background: c.color || 'var(--md-azul)' }} aria-hidden />
                      <span className="gp-cal-n">{c.nombre}</span>
                      {!c.escribir && <small>solo ver</small>}
                    </label>
                  </li>
                ))}
              </ul>
              {g.calendarios.some(c => c.escribir) && (
                <label className="gp-nuevo">Los eventos nuevos van a
                  <select className="ev-in ev-sel" value={g.nuevo || ''} disabled={ocupado} onChange={ev => post({ accion: 'calendarios', nuevo: ev.target.value })}>
                    {g.calendarios.filter(c => c.escribir).map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                  </select>
                </label>
              )}
              {error && <p className="ev-error">{error}</p>}
              <div className="ev-pie">
                {seguro
                  ? <button type="button" className="md-btn ev-borrar" disabled={ocupado} onClick={async () => { if (await post({ accion: 'desconectar' })) { setSeguro(false); alCambiar() } }}>Sí, desconectar</button>
                  : <button type="button" className="md-btn md-btn-tenue" onClick={() => setSeguro(true)}>Desconectar</button>}
                <span className="ev-esp" />
                <button type="button" className="md-btn ev-guardar" onClick={() => { alCambiar(); cerrar() }}>Listo</button>
              </div>
            </>
          ) : pasos ? (
            <>
              <p className="gp-txt">Para que la Semana pueda <b>crear, mover y borrar</b> eventos en tu calendario, Google pide una llave propia de esta app. Se hace <b>una sola vez</b> (unos 3 minutos) con la cuenta de Google de tu calendario.</p>
              <ol className="gp-pasos">
                <li>
                  <b>Crea la llave en Google Cloud</b>
                  <div className="gp-ligas">
                    <a href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com" target="_blank" rel="noopener noreferrer">Activar la API de Calendar ↗</a>
                    <a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noopener noreferrer">Pantalla de permiso ↗</a>
                    <a href="https://console.cloud.google.com/auth/clients/create" target="_blank" rel="noopener noreferrer">Crear el cliente ↗</a>
                  </div>
                  <ul className="gp-det">
                    <li>Pantalla de permiso: tipo <b>Interno</b> si te deja (así no caduca). Si solo hay «Externo», publícala «En producción».</li>
                    <li>Cliente tipo <b>Aplicación web</b>. En «URIs de redireccionamiento autorizados» agrega:
                      <span className="gp-uri"><code>{g.redirectUri}</code><button type="button" onClick={copiar}>{copiado ? 'Copiada ✓' : 'Copiar'}</button></span>
                    </li>
                  </ul>
                </li>
                <li>
                  <b>Pega aquí lo que te da Google</b>
                  <form className="gp-form" onSubmit={async ev => { ev.preventDefault(); if (await post({ accion: 'cliente', clientId: id, clientSecret: secreto })) { setId(''); setSecreto(''); setCambiarCliente(false) } }}>
                    <input className="ev-in" value={id} onChange={ev => setId(ev.target.value)} placeholder="ID de cliente (…apps.googleusercontent.com)" autoComplete="off" spellCheck={false} aria-label="ID de cliente" />
                    <input className="ev-in" type="password" value={secreto} onChange={ev => setSecreto(ev.target.value)} placeholder="Secreto del cliente" autoComplete="new-password" aria-label="Secreto del cliente" />
                    <button type="submit" className="md-btn ev-guardar" disabled={ocupado || !id.trim() || !secreto.trim()}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
                  </form>
                  <small className="gp-fino">Se guarda cifrado; nadie más lo ve.</small>
                </li>
                <li><b>Conecta</b>: aceptas el permiso en Google y regresas aquí ya conectado.</li>
              </ol>
              {error && <p className="ev-error">{error}</p>}
              {g.configurado && <div className="ev-pie"><span className="ev-esp" /><button type="button" className="md-btn md-btn-tenue" onClick={() => setCambiarCliente(false)}>Dejar el cliente que ya está</button></div>}
            </>
          ) : (
            <>
              {g.vencida
                ? <p className="ev-error">Google pide que vuelvas a conectar (quitaste el permiso o caducó).</p>
                : <p className="gp-txt">Conéctalo y desde la Semana podrás <b>crear, mover y borrar</b> eventos con un clic; se guardan directo en tu Google Calendar.</p>}
              <button type="button" className="md-btn ev-guardar gp-conectar" onClick={irAConectar}><IcoCal /> {g.vencida ? 'Volver a conectar' : 'Conectar con Google'}</button>
              {!g.clienteEnVercel && <button type="button" className="md-link gp-cambiar" onClick={() => setCambiarCliente(true)}>Cambiar la llave de Google Cloud</button>}
            </>
          )}
      </div>
    </div>
  )
}

const CSS_EV = `
.ev{max-width:560px;border-top-color:var(--md-acento2);padding-bottom:16px}
.ev-cab{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:6px}
.ev-tipo{font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--md-tenue);font-weight:600}
.ev-tit{width:100%;box-sizing:border-box;border:0;border-bottom:2px solid var(--md-linea);background:transparent;font:600 21px var(--dia-ui),system-ui,sans-serif;color:var(--md-tinta);padding:6px 2px 8px;outline:none;letter-spacing:-.01em}
.ev-tit:focus{border-bottom-color:var(--md-acento2)}
.ev-tit::placeholder{color:#cfc5b8;font-weight:500}
.ev-ayuda{margin:8px 2px 4px;font-size:12.5px;color:var(--md-tenue);line-height:1.45}
.ev-frase{margin:9px 0 2px;display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:13px;color:var(--md-tinta2)}
.ev-frase-l{font-size:11px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--md-verde)}
.ev-frase mark{background:var(--md-verde-bg);color:var(--md-verde);border-radius:6px;padding:1px 7px;font-weight:500}
.ev-frase-c{font-weight:600;color:var(--md-tinta)}
.ev-frase-x{border:1px solid var(--md-linea);background:#fff;border-radius:999px;font:500 11.5px inherit;color:var(--md-tinta2);padding:1px 9px;cursor:pointer}
.ev-frase-x:hover{color:var(--md-rojo);border-color:var(--md-rojo)}
.ev-fila{display:flex;align-items:center;gap:10px;margin-top:12px;min-width:0}
.ev-sub{margin-top:6px}
.ev-arriba{align-items:flex-start}.ev-arriba .ev-ico{padding-top:9px}
.ev-ico{width:22px;flex:none;display:inline-flex;justify-content:center;color:var(--md-tenue)}
.ev-cuando-c{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
.ev-in{border:1px solid var(--md-linea);border-radius:10px;padding:8px 10px;font:14px var(--dia-ui),system-ui,sans-serif;background:#fff;color:var(--md-tinta);min-height:38px;box-sizing:border-box}
.ev-in:focus{outline:2px solid #e6cfa4;outline-offset:0;border-color:#e6cfa4}
.ev-largo{flex:1;min-width:0;width:100%}
textarea.ev-in{resize:vertical;line-height:1.45}
.ev-sel{flex:1;min-width:0}
.ev-sep{color:var(--md-tenue);font-size:13px}
.ev-dur{font-size:12.5px;color:var(--md-tenue);margin-left:2px}
.ev-rapidas{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.ev-rapidas button{border:1px solid var(--md-linea);background:#fff;border-radius:999px;font:500 12px inherit;color:var(--md-tinta2);padding:4px 10px;cursor:pointer}
.ev-rapidas button[data-on]{background:var(--md-suave);border-color:var(--md-acento2);color:var(--md-acento)}
.ev-check{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--md-tinta2);cursor:pointer;margin-right:6px}
.ev-check-f{font-size:13.5px;color:var(--md-tinta2);cursor:pointer}
.ev-check-f input{margin:0}
.ev-avisar{margin:12px 0 0 32px}
.ev-inv{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}
.ev-inv-l{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px}
.ev-inv-i{display:inline-flex;align-items:center;gap:6px;max-width:100%;border:1px solid var(--md-linea);background:#fff;border-radius:999px;padding:2px 3px 2px 3px;font-size:12.5px;color:var(--md-tinta);min-width:0}
.ev-inv-av{width:20px;height:20px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font:600 10.5px var(--dia-ui),system-ui,sans-serif;color:#fff;background:#9a958c;flex:none}
.ev-inv-si{background:var(--md-verde)}.ev-inv-no{background:var(--md-rojo)}.ev-inv-quiza{background:var(--md-ambar)}.ev-inv-nuevo{background:var(--md-acento2)}
.ev-inv-n{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;padding-right:4px}
.ev-inv-n small{color:var(--md-tenue)}
.ev-inv-x{border:0;background:none;color:var(--md-tenue);font-size:16px;line-height:1;width:22px;height:22px;cursor:pointer;border-radius:50%;flex:none}
.ev-inv-x:hover{color:var(--md-rojo);background:var(--md-rojo-bg)}
.ev-inv-res{font-size:12px;color:var(--md-tenue)}
.ev-inv-malo{font-size:12.5px;color:var(--md-rojo)}
.ev-punto{width:11px;height:11px;border-radius:50%;display:inline-block;flex:none}
.ev-nota{margin:12px 0 0 32px;font-size:12.5px;color:var(--md-tinta2);line-height:1.45}
.ev-nota-g{background:var(--md-suave);border-radius:10px;padding:8px 11px;margin-left:0}
.ev-nota-g .md-link{font-size:12.5px}
.ev-error{margin:12px 0 0;font-size:13px;color:var(--md-rojo);background:var(--md-rojo-bg);border-radius:10px;padding:8px 11px}
.ev-pie{display:flex;align-items:center;gap:8px;margin-top:18px;flex-wrap:wrap}
.ev-pie .md-btn{min-height:40px;padding:8px 14px}
.ev-esp{flex:1}
.ev-guardar{background:var(--md-acento);border-color:var(--md-acento);color:#fff;font-weight:600}
.ev-guardar:hover{background:#74401f}
.ev-borrar{background:var(--md-rojo);border-color:var(--md-rojo);color:#fff}
.ev-borrar:hover{background:#71301f}
.gp-ok{display:flex;align-items:center;gap:8px;margin:4px 0 0;font-size:15px}
.gp-ok i{width:9px;height:9px;border-radius:50%;background:#3f8f57;box-shadow:0 0 0 3px #e2f0e6}
.gp-txt{margin:8px 0 0;font-size:14px;color:var(--md-tinta2);line-height:1.5}
.gp-lbl{margin-top:16px}
.gp-cals{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px}
.gp-cals label{display:flex;align-items:center;gap:9px;padding:7px 6px;border-radius:9px;cursor:pointer;font-size:14px;min-width:0}
.gp-cals label:hover{background:var(--md-suave)}
.gp-cal-n{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gp-cals small{font-size:11.5px;color:var(--md-tenue)}
.gp-nuevo{display:flex;align-items:center;gap:10px;margin-top:12px;font-size:13.5px;color:var(--md-tinta2);flex-wrap:wrap}
.gp-conectar{margin-top:16px;width:100%;min-height:48px;font-size:15px}
.gp-cambiar{display:block;margin:12px auto 0;font-size:12.5px}
.gp-pasos{margin:14px 0 0;padding-left:22px;display:flex;flex-direction:column;gap:14px;font-size:14px;list-style:decimal}
.gp-pasos>li::marker{font-weight:600;color:var(--md-acento)}
.gp-ligas{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 6px}
.gp-ligas a{font-size:12.5px;border:1px solid var(--md-linea);border-radius:999px;padding:4px 10px;color:var(--md-azul);text-decoration:none;background:#fff}
.gp-ligas a:hover{border-color:var(--md-azul)}
.gp-det{margin:0;padding-left:16px;list-style:disc;font-size:12.5px;color:var(--md-tinta2);display:flex;flex-direction:column;gap:5px;line-height:1.45}
.gp-uri{display:flex;align-items:center;gap:6px;margin-top:5px;flex-wrap:wrap}
.gp-uri code{font-size:11.5px;background:var(--md-suave);border-radius:6px;padding:3px 7px;word-break:break-all}
.gp-uri button{border:1px solid var(--md-linea);background:#fff;border-radius:8px;font:500 11.5px inherit;padding:3px 9px;cursor:pointer;color:var(--md-tinta2)}
.gp-form{display:flex;flex-direction:column;gap:7px;margin-top:8px}
.gp-form .md-btn{align-self:flex-start;min-height:38px;padding:7px 16px}
.gp-fino{display:block;margin-top:5px;font-size:11.5px;color:var(--md-tenue)}
@media(max-width:760px){.ev-tit{font-size:19px}.ev-avisar,.ev-nota{margin-left:0}.ev-pie .md-btn{flex:1}.ev-esp{display:none}}
`
