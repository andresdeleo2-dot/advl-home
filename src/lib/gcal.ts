/* Google Calendar de Andrés (solo servidor): la conexión OAuth que se hace con un clic en Mi día › Semana, y leer,
   crear, mover y borrar eventos. La conexión vive en Supabase (tabla google_conexion, sql/google-01-conexion.sql);
   el refresh token y el secreto del cliente van cifrados con AES-256-GCM (llave derivada de SUPABASE_SERVICE_KEY),
   así que leer la tabla por SQL no da acceso al calendario. Si GOOGLE_OAUTH_CLIENT_ID/SECRET están en Vercel, ganan
   sobre los que se guardan desde la página. */

import crypto from 'crypto'
import { supabase } from '@/lib/supabase'

/** Los calendarios que Mi día lee si no elegiste otros (y los únicos sin conexión, con la API key). */
export const CALENDARIOS_BASE = [
  'andres@a-dvl.com',
  'c_9a0b9f82cd2e9bd6c41a225430841a69e1435c5989659c9d70d9040b9bc629cb@group.calendar.google.com',
]
/** Ver los calendarios y ver/editar eventos. Nada de borrar calendarios ni de compartirlos. */
export const SCOPES = 'openid email https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events'
export const API = 'https://www.googleapis.com/calendar/v3'
const TABLA = 'google_conexion'
const FILA = 'advl-home'

// ── Cifrado ──
const llave = () => crypto.createHash('sha256').update(`advl-home/google/${process.env.SUPABASE_SERVICE_KEY || ''}`).digest()
export function cifrar(t: string): string {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', llave(), iv)
  const x = Buffer.concat([c.update(t, 'utf8'), c.final()])
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), x.toString('base64url')].join('.')
}
export function descifrar(s?: string | null): string | null {
  if (!s) return null
  try {
    const [v, iv, tag, x] = s.split('.')
    if (v !== 'v1') return null
    const d = crypto.createDecipheriv('aes-256-gcm', llave(), Buffer.from(iv, 'base64url'))
    d.setAuthTag(Buffer.from(tag, 'base64url'))
    return Buffer.concat([d.update(Buffer.from(x, 'base64url')), d.final()]).toString('utf8')
  } catch { return null }
}

// ── Conexión ──
export type Conexion = {
  /** La tabla existe y se pudo leer. */
  disponible: boolean
  email: string | null
  refresh: string | null
  /** Había un token guardado pero no se pudo descifrar (cambió la llave): hay que volver a conectar. */
  ilegible: boolean
  calendarios: string[] | null
  calendarioNuevo: string | null
  clientId: string | null
  clientSecret: string | null
}

export async function leerConexion(): Promise<Conexion> {
  const { data, error } = await supabase.from(TABLA).select('*').eq('id', FILA).maybeSingle()
  if (error) console.error('[gcal] no pude leer google_conexion:', error.message)
  const f = (data || {}) as Record<string, string | string[] | null>
  const refresh = descifrar(f.refresh_token as string | null)
  return {
    disponible: !error,
    email: (f.email as string) || null,
    refresh,
    ilegible: !!f.refresh_token && !refresh,
    calendarios: Array.isArray(f.calendarios) && f.calendarios.length ? f.calendarios : null,
    calendarioNuevo: (f.calendario_nuevo as string) || null,
    clientId: (f.client_id as string) || null,
    clientSecret: descifrar(f.client_secret as string | null),
  }
}

export type Cambios = Partial<{ email: string | null; refresh: string | null; scope: string | null; clientId: string | null; clientSecret: string | null; calendarios: string[] | null; calendarioNuevo: string | null }>
export async function guardarConexion(c: Cambios) {
  const fila: Record<string, unknown> = { id: FILA, actualizado: new Date().toISOString() }
  if ('email' in c) fila.email = c.email
  if ('refresh' in c) fila.refresh_token = c.refresh ? cifrar(c.refresh) : null
  if ('scope' in c) fila.scope = c.scope
  if ('clientId' in c) fila.client_id = c.clientId
  if ('clientSecret' in c) fila.client_secret = c.clientSecret ? cifrar(c.clientSecret) : null
  if ('calendarios' in c) fila.calendarios = c.calendarios
  if ('calendarioNuevo' in c) fila.calendario_nuevo = c.calendarioNuevo
  const { error } = await supabase.from(TABLA).upsert(fila, { onConflict: 'id' })
  if (error) throw new Error(error.message)
  cache = null
}

/** El cliente OAuth: el de Vercel si está, si no el que guardaste desde la página. */
export function cliente(c: Conexion) {
  const id = process.env.GOOGLE_OAUTH_CLIENT_ID || c.clientId
  const secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || c.clientSecret
  return id && secret ? { id, secret } : null
}

/** Dirección a la que Google regresa después del permiso (hay que registrarla tal cual en Google Cloud). */
export const redirectUri = (origen: string) => process.env.GOOGLE_OAUTH_REDIRECT || `${origen}/api/google/callback`

// ── Token de acceso (dura 1 h; se guarda en memoria de la instancia para no pedirlo en cada llamada) ──
let cache: { token: string; hasta: number; refresh: string } | null = null
export type Acceso = { token: string | null; c: Conexion; problema?: 'vencida' | 'falla' }

export async function acceso(c?: Conexion): Promise<Acceso> {
  c = c || await leerConexion()
  const cl = cliente(c)
  if (!c.refresh || !cl) return { token: null, c }
  if (cache && cache.refresh === c.refresh && cache.hasta > Date.now() + 60_000) return { token: cache.token, c }
  try {
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: cl.id, client_secret: cl.secret, refresh_token: c.refresh, grant_type: 'refresh_token' }),
      cache: 'no-store',
    })
    const j = await r.json() as { access_token?: string; expires_in?: number; error?: string; error_description?: string }
    if (!r.ok || !j.access_token) {
      console.error('[gcal] no se renovó el acceso:', j.error, j.error_description)
      // invalid_grant = quitaste el permiso en Google o el token caducó: hay que volver a conectar.
      return { token: null, c, problema: j.error === 'invalid_grant' || j.error === 'unauthorized_client' ? 'vencida' : 'falla' }
    }
    cache = { token: j.access_token, hasta: Date.now() + (j.expires_in || 3600) * 1000, refresh: c.refresh }
    return { token: j.access_token, c }
  } catch (e) {
    console.error('[gcal] sin red para renovar el acceso:', String(e))
    return { token: null, c, problema: 'falla' }
  }
}

// ── Eventos ──
type GAsistente = { email?: string; displayName?: string; responseStatus?: string; self?: boolean; resource?: boolean; organizer?: boolean }
export type GEvento = {
  id?: string; summary?: string; colorId?: string; location?: string; description?: string; htmlLink?: string; hangoutLink?: string
  start?: { date?: string; dateTime?: string }; end?: { date?: string; dateTime?: string }
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] }
  attendees?: GAsistente[]; organizer?: { email?: string; displayName?: string; self?: boolean }
  guestsCanModify?: boolean; recurringEventId?: string; eventType?: string; locked?: boolean; privateCopy?: boolean
}

/** Un evento de Google en la forma que usan Mi día, Tiempo y el widget. `escribir`: tienes permiso de editar ese calendario. */
export function normalizar(e: GEvento, calendarId: string, escribir: boolean) {
  const org = e.organizer
  return {
    id: e.id,
    title: e.summary,
    start: e.start?.dateTime ?? e.start?.date,
    end: e.end?.dateTime ?? e.end?.date,
    allDay: !e.start?.dateTime,
    color: e.colorId,
    location: e.location,
    description: e.description,
    htmlLink: e.htmlLink,
    hangoutLink: e.hangoutLink,
    // Liga de videollamada de Meet/Zoom/Teams cuando viene como conferencia (no solo hangoutLink).
    videoLink: (e.conferenceData?.entryPoints || []).find(p => p.entryPointType === 'video')?.uri,
    // Invitados para el popup de la junta (sin los cuartos/recursos).
    attendees: (e.attendees || []).filter(a => !a.resource)
      .map(a => ({ email: a.email, name: a.displayName, status: a.responseStatus, self: !!a.self, organizer: !!a.organizer })),
    organizer: org?.displayName || org?.email,
    calendarId,
    // Solo lo tuyo (o donde te dejan modificar) y solo eventos normales: los cumpleaños de Contactos, los de Gmail
    // o las juntas que organiza otro no se mueven desde aquí.
    editable: escribir && (!!org?.self || !!e.guestsCanModify) && (!e.eventType || e.eventType === 'default') && !e.locked && !e.privateCopy,
    recurring: !!e.recurringEventId,
  }
}
export type EventoNorm = ReturnType<typeof normalizar>

export type Calendario = { id: string; nombre: string; color: string | null; escribir: boolean; principal: boolean }
export async function listarCalendarios(token: string): Promise<Calendario[]> {
  const r = await fetch(`${API}/users/me/calendarList?minAccessRole=reader&maxResults=250`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
  const j = await r.json() as { items?: { id: string; summary?: string; summaryOverride?: string; backgroundColor?: string; accessRole?: string; primary?: boolean; hidden?: boolean }[]; error?: { message?: string } }
  if (!r.ok) throw new Error(j.error?.message || `calendarList ${r.status}`)
  return (j.items || []).filter(x => !x.hidden)
    .map(x => ({ id: x.id, nombre: x.summaryOverride || x.summary || x.id, color: x.backgroundColor || null, escribir: x.accessRole === 'owner' || x.accessRole === 'writer', principal: !!x.primary }))
    .sort((a, b) => Number(b.principal) - Number(a.principal) || Number(b.escribir) - Number(a.escribir) || a.nombre.localeCompare(b.nombre, 'es'))
}

/** Llamada a la API de Calendar con el token; los errores salen como { error, estado }. */
export async function google<T = GEvento>(token: string, ruta: string, init: { method?: string; body?: unknown } = {}): Promise<{ ok: true; data: T } | { ok: false; error: string; estado: number }> {
  try {
    const r = await fetch(`${API}${ruta}`, {
      method: init.method || 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(init.body ? { 'content-type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
    })
    if (r.status === 204) return { ok: true, data: undefined as T }
    const j = await r.json().catch(() => ({})) as T & { error?: { message?: string } }
    if (!r.ok) return { ok: false, error: j.error?.message || `Google respondió ${r.status}`, estado: r.status }
    return { ok: true, data: j }
  } catch (e) {
    return { ok: false, error: `Sin conexión con Google (${String(e)})`, estado: 502 }
  }
}
