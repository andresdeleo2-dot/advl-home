import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { acceso, google, normalizar, type GEvento } from '@/lib/gcal'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/* Crear (POST), cambiar o mover (PATCH) y borrar (DELETE) eventos de tu Google Calendar desde Mi día › Semana.
   Necesita la conexión de Google (botón «Conectar» en la Semana); sin ella responde 409 «sin_conexion». */

type Cuerpo = {
  calendarId?: string; id?: string
  title?: string; start?: string; end?: string; allDay?: boolean
  location?: string; description?: string
  /** Crear con liga de Meet. */
  meet?: boolean
  /** Zona horaria del navegador (America/Mexico_City). */
  tz?: string
  /** Avisar por correo a los invitados del cambio o de que se canceló. */
  avisar?: boolean
  /** Pasar el evento a otro calendario. */
  moverA?: string
  /** Correos de los invitados: la lista completa como debe quedar (sin ti). */
  invitados?: string[]
}

const ISO = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/
const tzOk = (tz?: string) => !!tz && /^[A-Za-z_]+(\/[A-Za-z_+-]+){0,2}$/.test(tz)

/** Lo que manda Mi día → el cuerpo que espera Google. Solo los campos que vienen (PATCH parcial). */
function aGoogle(b: Cuerpo) {
  const g: Record<string, unknown> = {}
  if (b.title !== undefined) g.summary = b.title.trim().slice(0, 500) || 'Sin título'
  if (b.location !== undefined) g.location = b.location.slice(0, 500)
  if (b.description !== undefined) g.description = b.description.slice(0, 8000)
  if (b.start !== undefined || b.end !== undefined) {
    if (!b.start || !b.end || !ISO.test(b.start) || !ISO.test(b.end)) throw new Error('Fecha u hora inválida.')
    if (b.allDay) {
      // De todo el día: «date» y el fin es el día SIGUIENTE al último (así lo cuenta Google). Al pasar de una
      // junta con hora a todo el día hay que vaciar dateTime/timeZone, o Google mezcla los dos.
      const s = b.start.slice(0, 10), e = b.end.slice(0, 10)
      if (e <= s) throw new Error('El fin debe ser después del inicio.')
      g.start = { date: s, dateTime: null, timeZone: null }
      g.end = { date: e, dateTime: null, timeZone: null }
    } else {
      if (new Date(b.end).getTime() <= new Date(b.start).getTime()) throw new Error('La hora de fin debe ser después del inicio.')
      const tz = tzOk(b.tz) ? b.tz : undefined
      g.start = { dateTime: b.start, date: null, ...(tz ? { timeZone: tz } : {}) }
      g.end = { dateTime: b.end, date: null, ...(tz ? { timeZone: tz } : {}) }
    }
  }
  if (b.meet) g.conferenceData = { createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: 'hangoutsMeet' } } }
  return g
}

const CORREO = /^[^\s@<>,;()"]+@[^\s@<>,;()"]+\.[^\s@<>,;()".]{2,}$/
/** Correos limpios y sin repetir (sin importar mayúsculas). Lanza si alguno no es correo. */
function correosDe(lista: unknown): string[] | undefined {
  if (lista === undefined) return undefined
  if (!Array.isArray(lista)) throw new Error('Invitados inválidos.')
  const vistos = new Set<string>(), out: string[] = []
  for (const x of lista) {
    const c = String(x ?? '').trim(); if (!c) continue
    if (!CORREO.test(c)) throw new Error(`«${c.slice(0, 60)}» no es un correo.`)
    if (!vistos.has(c.toLowerCase())) { vistos.add(c.toLowerCase()); out.push(c) }
  }
  if (out.length > 100) throw new Error('Son demasiados invitados (máximo 100).')
  return out
}

/** Respuesta de error con lo que Mi día necesita para explicarlo. */
function falla(error: string, estado: number) {
  const motivo = estado === 401 ? 'vencida' : estado === 403 ? 'sin_permiso' : estado === 404 || estado === 410 ? 'no_existe' : 'falla'
  return NextResponse.json({ ok: false, error, motivo }, { status: estado >= 400 && estado < 600 ? estado : 500 })
}

async function conToken() {
  const a = await acceso()
  if (!a.token) {
    const res = NextResponse.json(
      { ok: false, motivo: a.problema === 'vencida' ? 'vencida' : 'sin_conexion', error: a.problema === 'vencida' ? 'Google pide que vuelvas a conectar tu calendario.' : 'Conecta tu Google Calendar para guardar desde aquí.' },
      { status: 409 })
    return { res } as const
  }
  return { token: a.token, c: a.c } as const
}

const cal = (id: string) => encodeURIComponent(id)

export async function POST(req: Request) {
  const t = await conToken(); if ('res' in t) return t.res
  let b: Cuerpo
  try { b = await req.json() } catch { return NextResponse.json({ ok: false, error: 'Cuerpo inválido.' }, { status: 400 }) }
  if (!b.start || !b.end) return NextResponse.json({ ok: false, error: 'Falta cuándo.' }, { status: 400 })
  let cuerpo: Record<string, unknown>, invitados: string[] | undefined
  try { cuerpo = aGoogle({ ...b, title: b.title ?? '' }); invitados = correosDe(b.invitados) } catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 }) }
  if (invitados?.length) cuerpo.attendees = invitados.map(email => ({ email }))
  // Con invitados y «Mandarles la invitación»: Google les manda el correo; sin eso, nadie se entera.
  const avisar = invitados?.length && b.avisar ? 'all' : 'none'
  const calendarId = b.calendarId || t.c.calendarioNuevo || t.c.email || 'primary'
  const r = await google(t.token, `/calendars/${cal(calendarId)}/events?conferenceDataVersion=1&sendUpdates=${avisar}`, { method: 'POST', body: cuerpo })
  if (!r.ok) return falla(r.error, r.estado)
  return NextResponse.json({ ok: true, evento: normalizar(r.data, calendarId, true) })
}

export async function PATCH(req: Request) {
  const t = await conToken(); if ('res' in t) return t.res
  let b: Cuerpo
  try { b = await req.json() } catch { return NextResponse.json({ ok: false, error: 'Cuerpo inválido.' }, { status: 400 }) }
  if (!b.calendarId || !b.id) return NextResponse.json({ ok: false, error: 'Falta cuál evento.' }, { status: 400 })
  let cuerpo: Record<string, unknown>, invitados: string[] | undefined
  try { cuerpo = aGoogle(b); invitados = correosDe(b.invitados) } catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 }) }
  const avisar = b.avisar ? 'all' : 'none'
  let calendarId = b.calendarId
  // Cambiar de calendario: Google lo mueve con su propia llamada (conserva el id y los invitados).
  if (b.moverA && b.moverA !== calendarId) {
    const m = await google(t.token, `/calendars/${cal(calendarId)}/events/${cal(b.id)}/move?destination=${cal(b.moverA)}&sendUpdates=${avisar}`, { method: 'POST' })
    if (!m.ok) return falla(m.error, m.estado)
    calendarId = b.moverA
  }
  if (invitados) {
    // Google reemplaza la lista completa: los que se quedan van tal cual (con lo que respondieron), y tú y las salas
    // (que Mi día no enseña) se quedan siempre.
    const ahora = await google<GEvento>(t.token, `/calendars/${cal(calendarId)}/events/${cal(b.id)}`)
    if (!ahora.ok) return falla(ahora.error, ahora.estado)
    const actuales = ahora.data.attendees || []
    const quiero = new Set(invitados.map(c => c.toLowerCase())), tiene = new Set(actuales.map(a => (a.email || '').toLowerCase()))
    cuerpo.attendees = [
      ...actuales.filter(a => a.resource || a.self || quiero.has((a.email || '').toLowerCase())),
      ...invitados.filter(c => !tiene.has(c.toLowerCase())).map(email => ({ email })),
    ]
  }
  const r = Object.keys(cuerpo).length
    ? await google(t.token, `/calendars/${cal(calendarId)}/events/${cal(b.id)}?conferenceDataVersion=1&sendUpdates=${avisar}`, { method: 'PATCH', body: cuerpo })
    : await google(t.token, `/calendars/${cal(calendarId)}/events/${cal(b.id)}`)
  if (!r.ok) return falla(r.error, r.estado)
  return NextResponse.json({ ok: true, evento: normalizar(r.data as GEvento, calendarId, true) })
}

export async function DELETE(req: Request) {
  const t = await conToken(); if ('res' in t) return t.res
  const q = new URL(req.url).searchParams
  const calendarId = q.get('calendarId'), id = q.get('id')
  if (!calendarId || !id) return NextResponse.json({ ok: false, error: 'Falta cuál evento.' }, { status: 400 })
  const r = await google(t.token, `/calendars/${cal(calendarId)}/events/${cal(id)}?sendUpdates=${q.get('avisar') === '1' ? 'all' : 'none'}`, { method: 'DELETE' })
  // Ya no existía (lo borraste en Google): para Mi día es lo mismo.
  if (!r.ok && r.estado !== 410 && r.estado !== 404) return falla(r.error, r.estado)
  return NextResponse.json({ ok: true })
}
