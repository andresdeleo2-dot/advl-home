#!/usr/bin/env node
// captura.mjs — toma una captura (PNG) de una página de la app local con Chrome sin ventana y avisa de
// los errores de consola. Sin dependencias: habla con Chrome por su puerto de depuración (Node 22+).
// Pensado para la vista de solo lectura (`advl-home-lectura`, puerto 3230): ahí nada se puede guardar.
//
//   node scripts/captura.mjs --ruta '/epicas?v=dia' --out /tmp/hoy.png
//
//   --base http://127.0.0.1:3230   servidor (por omisión, el de solo lectura)
//   --ancho 1440 --alto 1000       tamaño de la ventana
//   --movil                        teléfono: 390×844, táctil
//   --sel '#backlog'               captura solo ese elemento (si no, lo que se ve en la ventana)
//   --completa                     toda la página (hasta --tope 9000 px de alto)
//   --clic 'selector'              clic antes de capturar; también --clic 'texto=Semana'. Se repite, en orden.
//   --scroll 'selector'            lleva ese elemento arriba de la ventana antes de capturar
//   --espera 2500                  ms de espera tras cargar (700 tras cada clic)
//   --js 'expresión'               la evalúa en la página e imprime el resultado en JSON. Se repite.
//   --escala 1                     0.5 = imagen a la mitad
//   Sin --out no guarda imagen (sirve para solo medir con --js o ver errores).

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const args = process.argv.slice(2)
const opt = { base: 'http://127.0.0.1:3230', ruta: '/epicas', ancho: 1440, alto: 1000, espera: 2500, escala: 1, tope: 9000, pasos: [], js: [] }
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  const v = () => { if (i + 1 >= args.length) { console.error(`falta el valor de ${a}`); process.exit(2) } return args[++i] }
  if (a === '--ruta') opt.ruta = v()
  else if (a === '--base') opt.base = v()
  else if (a === '--out') opt.out = v()
  else if (a === '--ancho') opt.ancho = Number(v())
  else if (a === '--alto') opt.alto = Number(v())
  else if (a === '--movil') { opt.movil = true; opt.ancho = 390; opt.alto = 844 }
  else if (a === '--sel') opt.sel = v()
  else if (a === '--completa') opt.completa = true
  else if (a === '--tope') opt.tope = Number(v())
  else if (a === '--clic') opt.pasos.push({ clic: v() })
  else if (a === '--scroll') opt.pasos.push({ scroll: v() })
  else if (a === '--espera') opt.espera = Number(v())
  else if (a === '--js') opt.js.push(v())
  else if (a === '--escala') opt.escala = Number(v())
  else { console.error(`opción desconocida: ${a}`); process.exit(2) }
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'captura-'))
const chrome = spawn(CHROME, [
  '--headless=new', `--user-data-dir=${perfil}`, '--remote-debugging-port=0', '--no-first-run',
  '--no-default-browser-check', '--hide-scrollbars', '--disable-gpu', `--window-size=${opt.ancho},${opt.alto}`, 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] })

let cerrado = false
const cerrar = (codigo) => {
  if (cerrado) return
  cerrado = true
  try { chrome.kill('SIGKILL') } catch {}
  try { fs.rmSync(perfil, { recursive: true, force: true }) } catch {}
  process.exit(codigo)
}
const limite = setTimeout(() => { console.error('se acabó el tiempo (150 s)'); cerrar(1) }, 150000)

const wsUrl = await new Promise((ok, mal) => {
  let buf = ''
  chrome.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) ok(m[1]) })
  chrome.on('exit', () => mal(new Error('Chrome se cerró antes de abrir')))
  setTimeout(() => mal(new Error('Chrome no abrió el puerto de depuración')), 20000)
}).catch((e) => { console.error(e.message); cerrar(1) })

const ws = new WebSocket(wsUrl)
await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = () => mal(new Error('no conectó con Chrome')) })
let n = 0
const pend = new Map()
const oyentes = []
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pend.has(m.id)) {
    const p = pend.get(m.id); pend.delete(m.id)
    if (m.error) p.mal(new Error(m.error.message)); else p.ok(m.result)
  } else if (m.method) for (const f of oyentes) f(m)
}
const cdp = (method, params = {}, sessionId) => new Promise((ok, mal) => {
  const id = ++n
  pend.set(id, { ok, mal })
  ws.send(JSON.stringify({ id, method, params, sessionId }))
})

try {
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await cdp('Target.attachToTarget', { targetId, flatten: true })
  const S = (m, p) => cdp(m, p, sessionId)
  const evalua = async (expression) => {
    const r = await S('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
    return r.result.value
  }

  const errores = []
  oyentes.push((m) => {
    if (m.sessionId !== sessionId) return
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails
      errores.push('EXCEPCIÓN: ' + String(d.exception?.description || d.text).slice(0, 500))
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errores.push('CONSOLA: ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 500))
    } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
      errores.push('RED: ' + String(m.params.entry.text).slice(0, 200) + ' ' + (m.params.entry.url || ''))
    }
  })

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable')
  const dsf = (opt.movil ? 2 : 1) * opt.escala
  await S('Emulation.setDeviceMetricsOverride', { width: opt.ancho, height: opt.alto, deviceScaleFactor: dsf, mobile: !!opt.movil })
  if (opt.movil) {
    await S('Emulation.setTouchEmulationEnabled', { enabled: true })
    await S('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' })
  }

  const url = opt.base.replace(/\/$/, '') + (opt.ruta.startsWith('/') ? opt.ruta : '/' + opt.ruta)
  const cargada = new Promise((ok) => oyentes.push((m) => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') ok(true) }))
  const nav = await S('Page.navigate', { url })
  if (nav.errorText) throw new Error(`no cargó ${url}: ${nav.errorText} (¿está prendido el servidor?)`)
  const llego = await Promise.race([cargada, dormir(90000).then(() => false)])
  if (!llego) console.log('aviso: la página no terminó de cargar en 90 s; se captura como esté')
  await dormir(opt.espera)
  // Sin animaciones: en una pestaña sin ventana se quedan a medias y la captura sale deslavada.
  await evalua(`(() => { const s = document.createElement('style'); s.textContent = '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important}'; document.head.appendChild(s); return 1 })()`)
  console.log(`página: ${await evalua('location.pathname + location.search')}`)

  const buscar = (q) => `(() => {
    const q = ${JSON.stringify(q)}
    let el = null
    if (q.startsWith('texto=')) {
      const t = q.slice(6).trim().toLowerCase()
      const xs = [...document.querySelectorAll('button,a,[role=button],[role=tab],summary,label,[data-clic]')].filter((e) => e.getClientRects().length)
      el = xs.find((e) => e.textContent.trim().toLowerCase() === t) || xs.find((e) => e.textContent.trim().toLowerCase().includes(t)) || xs.find((e) => (e.getAttribute('aria-label') || e.title || '').toLowerCase().includes(t))
    } else el = document.querySelector(q)
    return el
  })()`

  for (const paso of opt.pasos) {
    if (paso.scroll) {
      const r = await evalua(`(() => { const el = ${buscar(paso.scroll)}; if (!el) return 'NO ENCONTRADO'; el.scrollIntoView({ block: 'start' }); return 'ok' })()`)
      console.log(`scroll ${paso.scroll}: ${r}`)
      await dormir(400)
    } else {
      const p = await evalua(`(() => { const el = ${buscar(paso.clic)}; if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
      if (!p) { console.log(`clic ${paso.clic}: NO ENCONTRADO`); continue }
      await S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y })
      await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1 })
      await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 })
      console.log(`clic ${paso.clic}: ok`)
      await dormir(700)
    }
  }

  for (const j of opt.js) {
    try { console.log('js: ' + JSON.stringify(await evalua(j))) } catch (e) { console.log('js ERROR: ' + String(e.message).slice(0, 400)) }
  }

  if (opt.out) {
    let params = { format: 'png' }
    if (opt.sel) {
      const r = await evalua(`(() => { const el = ${buscar(opt.sel)}; if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.max(0, r.left + scrollX), y: Math.max(0, r.top + scrollY), width: Math.ceil(r.width), height: Math.ceil(r.height) } })()`)
      if (!r || !r.width || !r.height) throw new Error(`no encontré (o está vacío) el elemento ${opt.sel}`)
      if (r.height > opt.tope) { console.log(`aviso: ${opt.sel} mide ${r.height} px de alto; se recorta a ${opt.tope}`); r.height = opt.tope }
      params = { format: 'png', captureBeyondViewport: true, clip: { ...r, scale: 1 } }
    } else if (opt.completa) {
      const { cssContentSize: c } = await S('Page.getLayoutMetrics')
      const alto = Math.min(Math.ceil(c.height), opt.tope)
      if (c.height > opt.tope) console.log(`aviso: la página mide ${Math.ceil(c.height)} px de alto; se recorta a ${opt.tope}`)
      params = { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: Math.ceil(c.width), height: alto, scale: 1 } }
    }
    const { data } = await S('Page.captureScreenshot', params)
    fs.mkdirSync(path.dirname(path.resolve(opt.out)), { recursive: true })
    fs.writeFileSync(opt.out, Buffer.from(data, 'base64'))
    console.log(`captura: ${path.resolve(opt.out)}`)
  }

  const unicos = [...new Set(errores)]
  console.log(`errores de consola: ${unicos.length}`)
  for (const e of unicos.slice(0, 15)) console.log('  ' + e.replace(/\s+/g, ' '))
  clearTimeout(limite)
  cerrar(0)
} catch (e) {
  console.error('ERROR: ' + e.message)
  clearTimeout(limite)
  cerrar(1)
}
