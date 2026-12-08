import { NextRequest, NextResponse } from 'next/server'
import { CALENDARIOS_BASE, acceso, cliente, guardarConexion, leerConexion, listarCalendarios, redirectUri, type Calendario } from '@/lib/gcal'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/* Estado de la conexión con Google Calendar para Mi día › Semana, y sus ajustes:
   GET  → ¿hay cliente de Google?, ¿está conectado y con qué cuenta?, calendarios (cuáles ves y dónde van los nuevos).
   POST → { accion: 'cliente', clientId, clientSecret } guarda el cliente OAuth (cifrado) desde la página;
          { accion: 'calendarios', visibles?, nuevo? } guarda qué calendarios ves y dónde se crean los eventos;
          { accion: 'desconectar' } quita el permiso en Google y borra el token. */

async function estado(req: NextRequest) {
  const { token, c, problema } = await acceso()
  let calendarios: Calendario[] = []
  let errorCalendarios: string | undefined
  if (token) {
    try { calendarios = await listarCalendarios(token) } catch (e) { errorCalendarios = (e as Error).message }
  }
  const visibles = c.calendarios || [...new Set([...CALENDARIOS_BASE, ...(c.email ? [c.email] : [])])]
  // Sin conexión (o si la lista no respondió) van los de siempre, sin nombre ni color de Google.
  if (!calendarios.length) calendarios = visibles.map((id, i) => ({ id, nombre: i === 0 ? id : id.startsWith('c_') ? 'Calendario compartido' : id, color: null, escribir: false, principal: i === 0 }))
  return {
    ok: true,
    disponible: c.disponible,
    configurado: !!cliente(c),
    clienteEnVercel: !!process.env.GOOGLE_OAUTH_CLIENT_ID,
    conectado: !!token,
    vencida: problema === 'vencida' || c.ilegible,
    falla: problema === 'falla' ? 'Google no respondió; intenta en un momento.' : errorCalendarios,
    email: token ? c.email : null,
    calendarios,
    visibles,
    nuevo: c.calendarioNuevo || calendarios.find(x => x.principal && x.escribir)?.id || calendarios.find(x => x.escribir)?.id || null,
    redirectUri: redirectUri(new URL(req.url).origin),
  }
}

export async function GET(req: NextRequest) {
  return NextResponse.json(await estado(req))
}

export async function POST(req: NextRequest) {
  let b: { accion?: string; clientId?: string; clientSecret?: string; visibles?: unknown; nuevo?: unknown }
  try { b = await req.json() } catch { return NextResponse.json({ ok: false, error: 'Cuerpo inválido.' }, { status: 400 }) }
  try {
    if (b.accion === 'cliente') {
      const id = (b.clientId || '').trim(), secret = (b.clientSecret || '').trim()
      if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) return NextResponse.json({ ok: false, error: 'El ID de cliente termina en «.apps.googleusercontent.com».' }, { status: 400 })
      if (secret.length < 10 || /\s/.test(secret)) return NextResponse.json({ ok: false, error: 'El secreto del cliente no se ve completo.' }, { status: 400 })
      await guardarConexion({ clientId: id, clientSecret: secret })
    } else if (b.accion === 'calendarios') {
      const ok = (x: unknown): x is string => typeof x === 'string' && x.length > 3 && x.length < 300
      const cambios: Parameters<typeof guardarConexion>[0] = {}
      if (Array.isArray(b.visibles)) {
        const v = [...new Set(b.visibles.filter(ok))].slice(0, 20)
        if (!v.length) return NextResponse.json({ ok: false, error: 'Deja al menos un calendario.' }, { status: 400 })
        cambios.calendarios = v
      }
      if (ok(b.nuevo)) cambios.calendarioNuevo = b.nuevo
      await guardarConexion(cambios)
    } else if (b.accion === 'desconectar') {
      const c = await leerConexion()
      // Quita el permiso también del lado de Google (si falla, igual se borra aquí).
      if (c.refresh) await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(c.refresh)}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' } }).catch(() => {})
      await guardarConexion({ refresh: null, email: null, scope: null })
    } else {
      return NextResponse.json({ ok: false, error: 'Acción desconocida.' }, { status: 400 })
    }
  } catch (e) {
    return NextResponse.json({ ok: false, error: `No se pudo guardar: ${(e as Error).message}` }, { status: 500 })
  }
  return NextResponse.json(await estado(req))
}
