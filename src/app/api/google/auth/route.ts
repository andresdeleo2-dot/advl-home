import { NextRequest, NextResponse } from 'next/server'
import { SCOPES, cliente, leerConexion, redirectUri } from '@/lib/gcal'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Solo rutas de esta misma app (nada de //otro-sitio ni ligas completas). */
const volverSeguro = (v: string | null) => (v && v.startsWith('/') && !v.startsWith('//') && !v.includes('\\') && v.length < 300 ? v : '/dia?modo=semana')

// Paso 1 del botón «Conectar Google Calendar» (Mi día › Semana): manda a la pantalla de permiso de Google.
// El cliente OAuth sale de Vercel (GOOGLE_OAUTH_CLIENT_ID/SECRET) o del que guardaste desde la página.
export async function GET(req: NextRequest) {
  const volver = volverSeguro(req.nextUrl.searchParams.get('volver'))
  const c = await leerConexion()
  const cl = cliente(c)
  if (!cl) {
    const u = new URL(volver, req.url); u.searchParams.set('google', 'falta-cliente')
    return NextResponse.redirect(u)
  }
  // state anti-CSRF: liga la respuesta de Google a ESTA petición. Sin esto, alguien podría iniciar
  // su PROPIO consentimiento, mandarte el link de vuelta con SU ?code=, y si lo abres logueado el
  // callback guardaría el acceso a SU calendario como si fuera el tuyo.
  const state = crypto.randomUUID()
  const params = new URLSearchParams({
    client_id: cl.id,
    redirect_uri: redirectUri(new URL(req.url).origin),
    response_type: 'code',
    scope: SCOPES,
    access_type: 'offline',   // refresh_token: la app sigue leyendo y guardando aunque no estés
    prompt: 'consent',        // siempre devuelve refresh_token, aunque ya hubieras dado permiso antes
    include_granted_scopes: 'true',
    state,
  })
  if (c.email) params.set('login_hint', c.email)
  const res = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`)
  const cookie = { httpOnly: true, secure: true, sameSite: 'lax' as const, maxAge: 600, path: '/api/google' }
  res.cookies.set('g_oauth_state', state, cookie)
  res.cookies.set('g_oauth_volver', volver, cookie)
  return res
}
