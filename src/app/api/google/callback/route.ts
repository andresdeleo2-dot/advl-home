import { NextRequest, NextResponse } from 'next/server'
import { cliente, guardarConexion, leerConexion, redirectUri } from '@/lib/gcal'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Paso 2 del botón «Conectar Google Calendar»: Google regresa aquí con ?code=… . Se canjea por el refresh token,
// se guarda CIFRADO en Supabase (google_conexion) y te regresa a Mi día › Semana ya conectado. Nada que copiar.
export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const err = url.searchParams.get('error')
  const volver = req.cookies.get('g_oauth_volver')?.value || '/dia?modo=semana'

  // Todo lo que viene de la URL o de Google se escapa: esta página corre en el origen de la app, así que
  // un ?error=<script> sin escapar ejecutaría código con la sesión de Andrés.
  const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!)
  const limpiar = (res: NextResponse) => { res.cookies.delete({ name: 'g_oauth_state', path: '/api/google' }); res.cookies.delete({ name: 'g_oauth_volver', path: '/api/google' }); return res }
  const page = (title: string, body: string) => limpiar(new NextResponse(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>` +
    `<body style="font:15px/1.6 system-ui,sans-serif;max-width:600px;margin:48px auto;padding:0 18px;color:#1c1a17;background:#faf7f1">` +
    `<h2 style="color:#8a3c2a;font-weight:600">${title}</h2>${body}` +
    `<p style="margin-top:28px"><a href="${esc(volver)}" style="color:#8a4b28">← Volver a Mi día</a></p></body>`,
    { status: 400, headers: { 'content-type': 'text/html; charset=utf-8' } }))

  // Anti-CSRF: el ?state= debe coincidir con el que se guardó al iniciar en /api/google/auth (cookie httpOnly).
  const cookieState = req.cookies.get('g_oauth_state')?.value
  if (err) return page('Google no dio el permiso', `<p>${err === 'access_denied' ? 'Cancelaste el permiso en Google.' : `Motivo: <code>${esc(err)}</code>.`} Puedes volver a intentarlo con el botón «Conectar» de la Semana.</p>`)
  if (!code) return page('Falta el código de Google', '<p>Vuelve a picar «Conectar» en Mi día › Semana.</p>')
  if (!state || !cookieState || state !== cookieState) return page('Enlace inválido o vencido', '<p>Este enlace no viene de un «Conectar» que hayas picado tú (o pasaron más de 10 minutos). Vuelve a intentarlo desde Mi día › Semana; nunca abras un enlace de este tipo que te llegue de otro lado.</p>')

  const c = await leerConexion()
  const cl = cliente(c)
  if (!cl) return page('Falta el cliente de Google', '<p>Guarda el ID y el secreto del cliente en Mi día › Semana › Conectar, y vuelve a intentarlo.</p>')
  const ru = redirectUri(url.origin)

  try {
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: cl.id, client_secret: cl.secret, redirect_uri: ru, grant_type: 'authorization_code' }),
      cache: 'no-store',
    })
    const j = await r.json() as { refresh_token?: string; id_token?: string; scope?: string; error?: string; error_description?: string }
    if (j.error) return page('Google rechazó la conexión', `<p><code>${esc(j.error)}</code>: ${esc(j.error_description)}</p><p>Revisa que en Google Cloud la dirección de regreso sea exactamente <code>${esc(ru)}</code> y que el secreto del cliente esté bien.</p>`)
    if (!j.refresh_token) return page('Google no mandó el acceso permanente', '<p>Ve a <a href="https://myaccount.google.com/permissions">tus permisos de Google</a>, quita el acceso de esta app y vuelve a picar «Conectar».</p>')
    if (!/calendar\.events/.test(j.scope || '')) return page('Falta el permiso de editar eventos', '<p>En la pantalla de Google hay que dejar marcada la casilla de ver y editar eventos. Vuelve a picar «Conectar» y márcala.</p>')
    // El correo de la cuenta viene en el id_token (llegó directo de Google por TLS: basta leerlo).
    let email: string | null = null
    try { email = (JSON.parse(Buffer.from((j.id_token || '').split('.')[1] || '', 'base64url').toString('utf8')) as { email?: string }).email || null } catch { /* sin correo */ }
    await guardarConexion({ refresh: j.refresh_token, email, scope: j.scope || null })
    const destino = new URL(volver, url.origin)
    destino.searchParams.set('google', 'conectado')
    return limpiar(NextResponse.redirect(destino))
  } catch (e) {
    return page('No se pudo terminar la conexión', `<p>${esc((e as Error).message)}</p>`)
  }
}
