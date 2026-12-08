import { NextResponse } from 'next/server'
import { CALENDARIOS_BASE, acceso, normalizar, type EventoNorm, type GEvento } from '@/lib/gcal'

// Depende de si conectaste tu Google Calendar (se lee en cada petición): nada de caché de la ruta.
export const dynamic = 'force-dynamic'

/* Tus eventos de Google Calendar para Mi día, Tiempo y el widget del inicio.
   - Con la conexión de Mi día › Semana (OAuth, src/lib/gcal.ts): lee como tú, con títulos reales (incluidos los
     privados), de los calendarios que elegiste, y marca cuáles puedes editar.
   - Sin conexión: la API key de siempre (solo lectura, títulos de lo que esté compartido con detalle). */
export async function GET() {
  const key = process.env.GOOGLE_CALENDAR_API_KEY
  const { token, c } = await acceso()
  if (!key && !token) return NextResponse.json({ error: 'no api key ni oauth' }, { status: 500 })

  const now = new Date()
  // Start from Monday of current week so the week view has full data
  const dayOfWeek = now.getDay()
  const daysFromMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1
  const startOfWeek = new Date(now)
  startOfWeek.setDate(now.getDate() - daysFromMonday)
  startOfWeek.setHours(0, 0, 0, 0)
  // Ventana amplia: 3 semanas atrás y 6 adelante (la semana actual y 5 más), para que el selector de día/semana
  // y «Tu semana» de Mi día (‹ › hasta 5 semanas adelante) muestren juntas de días pasados y futuros.
  const timeMin = new Date(startOfWeek.getTime() - 21 * 24 * 60 * 60 * 1000).toISOString()
  const timeMax = new Date(startOfWeek.getTime() + 42 * 24 * 60 * 60 * 1000).toISOString()

  // Con conexión: los calendarios que elegiste (o los de siempre más el principal de la cuenta conectada).
  const ids = token ? [...new Set(c.calendarios || [...CALENDARIOS_BASE, ...(c.email ? [c.email] : [])])] : CALENDARIOS_BASE

  type Resp = { items?: GEvento[]; accessRole?: string; error?: { message?: string } }
  const results = await Promise.all(
    ids.map(id => {
      const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(id)}/events?singleEvents=true&orderBy=startTime&timeMin=${timeMin}&timeMax=${timeMax}&maxResults=250`
      // Con OAuth: Bearer (títulos reales, siempre fresco: lo que acabas de crear aparece). Sin OAuth: la API key, 5 min de caché.
      const uri = token ? base : `${base}&key=${key}`
      const init: RequestInit = token ? { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' } : { next: { revalidate: 300 } }
      return fetch(uri, init).then(r => r.json() as Promise<Resp>)
        // Un fetch que RECHAZA (red/DNS/timeout) reventaba Promise.all y tumbaba TODA la ruta
        // (500), perdiendo también el calendario que sí respondió. Se aísla por calendario.
        .catch((err: unknown): Resp => ({ error: { message: String(err) } }))
    })
  )

  // Registra fallas de Google (llave inválida, cuota, calendario dejó de compartirse): antes
  // se tragaban y el endpoint devolvía [] indistinguible de "sin eventos".
  results.forEach((r, i) => { if (r.error) console.error('[calendar] error en', ids[i], '·', r.error.message || JSON.stringify(r.error)) })

  const events = results
    .flatMap((r, i) => (r.items ?? []).map(e => normalizar(e, ids[i], !!token && (r.accessRole === 'owner' || r.accessRole === 'writer'))))
    .sort((a, b) => new Date(a.start || 0).getTime() - new Date(b.start || 0).getTime())

  // Un evento puede estar en más de un calendario (invitación personal + entrada del calendario
  // de grupo) → mismo id. Se FUSIONAN prefiriendo la copia que puedes editar (para que mover o borrar
  // le pegue al calendario correcto) y, campo por campo, el valor no vacío de cualquiera de las copias
  // (la copia "solo libre/ocupado" llega SIN summary/lugar/descripción → antes salía "(sin título)").
  type Ev = EventoNorm
  const mergeEv = (a: Ev, b: Ev): Ev => {
    const [p, o] = b.editable && !a.editable ? [b, a] : [a, b]
    return {
      ...p,
      title: p.title || o.title,
      location: p.location || o.location,
      description: p.description || o.description,
      hangoutLink: p.hangoutLink || o.hangoutLink,
      videoLink: p.videoLink || o.videoLink,
      attendees: p.attendees.length ? p.attendees : o.attendees,
      organizer: p.organizer || o.organizer,
      htmlLink: p.htmlLink || o.htmlLink,
      color: p.color || o.color,
    }
  }
  // 1) Fusiona por id (misma entrada en 2 calendarios).
  const byId = new Map<string, Ev>()
  const sinId: Ev[] = []
  for (const e of events) {
    const id = String(e.id ?? '')
    if (!id) { sinId.push(e); continue }
    const prev = byId.get(id)
    byId.set(id, prev ? mergeEv(prev, e) : e)
  }
  // 2) Fusiona por MISMA hora exacta (la copia del calendario personal llega sin título
  //    pero con OTRO id que la del grupo; comparten start+end). Solo eventos con hora
  //    (NO día completo, para no colapsar dos cumpleaños del mismo día).
  const byTime = new Map<string, Ev>()
  const passthrough: Ev[] = []
  for (const e of [...byId.values(), ...sinId]) {
    if (e.allDay || !e.start) { passthrough.push(e); continue }
    const k = `${e.start}|${e.end ?? ''}`
    const prev = byTime.get(k)
    if (!prev) { byTime.set(k, e); continue }
    // Sólo es la MISMA reunión repartida en 2 calendarios si al menos una copia no tiene título (la
    // copia "solo libre/ocupado" lo omite) o comparten título. Si AMBAS ya tienen título propio y
    // DISTINTO, son 2 eventos reales que sólo coinciden en horario — no se fusionan, se quedan los 2.
    if (!prev.title || !e.title || prev.title === e.title) byTime.set(k, mergeEv(prev, e))
    else passthrough.push(e)
  }
  const deduped = [...byTime.values(), ...passthrough].sort((a, b) => new Date(a.start || 0).getTime() - new Date(b.start || 0).getTime())

  return NextResponse.json(deduped)
}
