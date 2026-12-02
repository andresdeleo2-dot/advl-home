'use client'

/* Tu agenda (Mi día): la próxima junta en grande, la barra del día y un popup con todo lo de la junta.
   Todo sale de /api/calendar (Google Calendar directo, sin IA). */

import { Fragment, useEffect, useRef, useState } from 'react'

export type Asistente = { email?: string; name?: string; status?: string; self?: boolean; organizer?: boolean }
export type Evento = {
  id?: string; title?: string; start: string; end?: string; allDay?: boolean
  location?: string; description?: string; htmlLink?: string; hangoutLink?: string; videoLink?: string
  attendees?: Asistente[]; organizer?: string
}

const DN = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MN = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const fechaDe = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d) }
const hora = (ms: number) => new Date(ms).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })
const horaCorta = (ms: number) => { const d = new Date(ms); const h = d.getHours() % 12 || 12; return d.getMinutes() ? `${h}:${String(d.getMinutes()).padStart(2, '0')}` : `${h}` }
const ampm = (ms: number) => (new Date(ms).getHours() < 12 ? 'a.m.' : 'p.m.')
const etiquetaHora = (h: number) => `${h % 12 || 12} ${h < 12 || h === 24 ? 'am' : 'pm'}`
const dur = (min: number) => (min < 60 ? `${min} min` : min % 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min / 60} h`)
const titulo = (e: Evento) => e.title?.trim() || 'Reunión'
const MIN = 60_000

/** «en 45 min», «en 1 h 20 min». */
const enCuanto = (ms: number) => { const m = Math.max(1, Math.round(ms / MIN)); return `en ${dur(m)}` }

const RX_URL = /https?:\/\/[^\s<>"')]+/g
const RX_VIDEO = /(meet\.google\.com|zoom\.us|teams\.microsoft\.com|teams\.live\.com|webex\.com|whereby\.com|gotomeeting\.com)/i

/** Texto plano de la descripción (Google la manda con HTML). DOMParser no ejecuta nada. */
function textoPlano(html?: string): string {
  if (!html) return ''
  const conSaltos = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n')
  let t = conSaltos
  if (typeof window !== 'undefined' && /<[a-z]/i.test(conSaltos)) t = new DOMParser().parseFromString(conSaltos, 'text/html').body.textContent || ''
  return t.replace(/\n{3,}/g, '\n\n').trim()
}

/** Liga para entrar a la videollamada: la de la conferencia, o la primera de Meet/Zoom/Teams en lugar o notas. */
function ligaVideo(e: Evento): string | null {
  if (e.videoLink) return e.videoLink
  if (e.hangoutLink) return e.hangoutLink
  for (const t of [e.location, textoPlano(e.description)]) {
    const u = (t?.match(RX_URL) || []).find(x => RX_VIDEO.test(x))
    if (u) return u
  }
  return null
}
const plataforma = (u: string) => (/meet\.google/i.test(u) ? 'Meet' : /zoom\.us/i.test(u) ? 'Zoom' : /teams\./i.test(u) ? 'Teams' : /webex/i.test(u) ? 'Webex' : 'la llamada')

type Estado = 'paso' | 'ahora' | 'pronto' | 'luego'
type EvDia = Evento & { a: number; b: number; carril: number; estado: Estado; video: string | null }
const estadoDe = (a: number, b: number, ahora: number): Estado => (b <= ahora ? 'paso' : a <= ahora ? 'ahora' : a - ahora <= 15 * MIN ? 'pronto' : 'luego')

/** Texto del estado: «Ahora · faltan 20 min», «En 10 min», «Ya pasó». */
function leyenda(e: EvDia, ahora: number): string {
  if (e.estado === 'paso') return 'Ya pasó'
  if (e.estado === 'ahora') return `Ahora · termina ${enCuanto(e.b - ahora)}`
  const falta = e.a - ahora
  return falta < 12 * 60 * MIN ? cap(enCuanto(falta)) : 'Más tarde'
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function Liguitas({ texto }: { texto: string }) {
  const partes = texto.split(/(https?:\/\/[^\s<>"')]+)/g)
  return <>{partes.map((p, i) => (i % 2 ? <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="ag-a">{p.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48)}{p.length > 56 ? '…' : ''}</a> : <Fragment key={i}>{p}</Fragment>))}</>
}

const IcoVideo = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="6" width="14" height="12" rx="2" /><path d="m16 10 6-3v10l-6-3" /></svg>

export default function Agenda({ eventos, hoy }: { eventos: Evento[] | null; hoy: string }) {
  const [ahora, setAhora] = useState(() => Date.now())
  const [abierta, setAbierta] = useState<number | null>(null)
  // Cuenta regresiva viva: se refresca cada 30 s (la página solo lo hace cada 5 min).
  useEffect(() => { const iv = setInterval(() => setAhora(Date.now()), 30_000); return () => clearInterval(iv) }, [])
  if (!eventos) return null

  const d0 = fechaDe(hoy).getTime(), d1 = d0 + 24 * 60 * MIN
  const conHora = eventos.filter(e => !e.allDay && e.start && e.end && new Date(e.end).getTime() > d0 && new Date(e.start).getTime() < d1)
    .map(e => ({ ...e, a: Math.max(d0, new Date(e.start).getTime()), b: Math.min(d1, new Date(e.end!).getTime()) }))
    .sort((x, y) => x.a - y.a)
  const todoElDia = eventos.filter(e => e.allDay && e.start && e.start.slice(0, 10) <= hoy && (e.end ? e.end.slice(0, 10) > hoy : e.start.slice(0, 10) === hoy))

  // La barra va de 8 a 21, y se estira si tienes algo más temprano o más tarde.
  const h0 = Math.min(8, ...conHora.map(e => new Date(e.a).getHours()))
  const h1 = Math.max(21, ...conHora.map(e => { const d = new Date(e.b); return d.getHours() + (d.getMinutes() ? 1 : 0) || 24 }))
  const ini = d0 + h0 * 60 * MIN, fin = d0 + h1 * 60 * MIN, total = fin - ini
  const pct = (t: number) => ((Math.min(fin, Math.max(ini, t)) - ini) / total) * 100

  // Reuniones que se enciman van en carriles.
  const finCarril: number[] = []
  const evs: EvDia[] = conHora.map(e => {
    let c = finCarril.findIndex(f => f <= e.a); if (c < 0) { c = finCarril.length; finCarril.push(0) }
    finCarril[c] = e.b
    return { ...e, carril: c, estado: estadoDe(e.a, e.b, ahora), video: ligaVideo(e) }
  })
  const carriles = Math.max(1, finCarril.length)
  const siguiente = evs.find(e => e.estado !== 'paso')
  const etiquetas: number[] = []
  for (let h = h0; h <= h1; h++) if (h === h0 || h === h1 || (h % 3 === 0 && h - h0 >= 2 && h1 - h >= 2)) etiquetas.push(h)

  return (
    <section className="ag">
      <style>{CSS_AG}</style>
      <div className="md-lbl"><span>Tu agenda</span><span>{evs.length ? `${evs.length} ${evs.length === 1 ? 'reunión' : 'reuniones'}` : 'sin reuniones'}</span></div>

      {todoElDia.length > 0 && (
        <div className="ag-todo">{todoElDia.map((e, i) => <span key={i} className="ag-todo-chip" title="Todo el día">{titulo(e)}</span>)}</div>
      )}

      {siguiente && (
        <div className="ag-prox" data-estado={siguiente.estado}>
          <button type="button" className="ag-prox-btn" onClick={() => setAbierta(evs.indexOf(siguiente))} aria-haspopup="dialog">
            <span className="ag-prox-hora"><b>{horaCorta(siguiente.a)}</b><small>{ampm(siguiente.a)}</small></span>
            <span className="ag-prox-txt">
              <span className="ag-prox-cuando">
                {siguiente.estado !== 'luego' && <i className="ag-punto" aria-hidden />}
                {siguiente.estado === 'luego' ? `Tu próxima junta · ${enCuanto(siguiente.a - ahora)}` : leyenda(siguiente, ahora)}
              </span>
              <span className="ag-prox-tit">{titulo(siguiente)}</span>
              <span className="ag-prox-meta">
                {hora(siguiente.a)} – {hora(siguiente.b)} · {dur(Math.round((siguiente.b - siguiente.a) / MIN))}
                {siguiente.video ? ` · ${plataforma(siguiente.video)}` : siguiente.location ? ` · ${siguiente.location}` : ''}
                {(siguiente.attendees?.length || 0) > 1 ? ` · ${siguiente.attendees!.length} personas` : ''}
              </span>
            </span>
          </button>
          {siguiente.video && (siguiente.estado === 'ahora' || siguiente.estado === 'pronto')
            ? <a className="ag-unirse" href={siguiente.video} target="_blank" rel="noopener noreferrer"><IcoVideo /> Unirse</a>
            : <button type="button" className="ag-ver" onClick={() => setAbierta(evs.indexOf(siguiente))}>Ver</button>}
        </div>
      )}
      {!siguiente && evs.length > 0 && <p className="md-meta ag-listo">Ya pasaron tus {evs.length === 1 ? 'reunión de hoy' : `${evs.length} reuniones de hoy`}. El resto del día es tuyo.</p>}

      <div className="ag-barra" style={{ height: carriles > 1 ? 30 * carriles + 8 : 46, ['--hora' as string]: `${100 / (h1 - h0)}%` }} aria-label={`Agenda de ${h0} a ${h1} h`}>
        {evs.map((e, i) => (
          <button type="button" key={i} className="ag-ev" data-estado={e.estado} onClick={() => setAbierta(i)}
            title={`${titulo(e)} · ${hora(e.a)} – ${hora(e.b)}`} aria-label={`${titulo(e)}, ${hora(e.a)}`}
            style={{ left: `${pct(e.a)}%`, width: `max(26px, ${pct(e.b) - pct(e.a)}%)`, top: `calc(4px + ${(e.carril / carriles) * 100}% - ${(e.carril / carriles) * 8}px)`, height: `calc(${100 / carriles}% - ${8 / carriles}px)` }}>
            <span>{titulo(e)}</span>
          </button>
        ))}
        {ahora > ini && ahora < fin && <div className="ag-ahora" style={{ left: `${pct(ahora)}%` }}><i /></div>}
      </div>
      <div className="ag-horas" aria-hidden>
        {etiquetas.map(h => <span key={h} style={{ left: `${((h - h0) / (h1 - h0)) * 100}%`, transform: h === h0 ? 'none' : h === h1 ? 'translateX(-100%)' : 'translateX(-50%)' }}>{etiquetaHora(h)}</span>)}
      </div>

      {evs.length > 0 && (
        <ul className="ag-lista">
          {evs.map((e, i) => (
            <li key={i}>
              <button type="button" className="ag-fila" data-estado={e.estado} onClick={() => setAbierta(i)} aria-haspopup="dialog">
                <span className="ag-fila-hora">{hora(e.a)}</span>
                <span className="ag-fila-tit">{titulo(e)}</span>
                {e.video && <span className="ag-fila-ico" title={plataforma(e.video)}><IcoVideo /></span>}
                <span className="ag-fila-est">{e.estado === 'paso' ? 'pasó' : e.estado === 'ahora' ? 'ahora' : enCuanto(e.a - ahora)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {abierta != null && evs[abierta] && (
        <JuntaPopup key={abierta} e={evs[abierta]} ahora={ahora} hoy={hoy} cerrar={() => setAbierta(null)}
          anterior={abierta > 0 ? () => setAbierta(abierta - 1) : undefined}
          siguiente={abierta < evs.length - 1 ? () => setAbierta(abierta + 1) : undefined}
          pos={`${abierta + 1} de ${evs.length}`} />
      )}
    </section>
  )
}

const RESP: Record<string, { t: string; c: string }> = {
  accepted: { t: 'Va', c: 'si' }, tentative: { t: 'Tal vez', c: 'quiza' }, declined: { t: 'No va', c: 'no' }, needsAction: { t: 'Sin responder', c: 'nada' },
}

function JuntaPopup({ e, ahora, hoy, cerrar, anterior, siguiente, pos }: {
  e: EvDia; ahora: number; hoy: string; cerrar: () => void; anterior?: () => void; siguiente?: () => void; pos: string
}) {
  const xRef = useRef<HTMLButtonElement>(null)
  const [todos, setTodos] = useState(false)
  const [copiado, setCopiado] = useState(false)
  useEffect(() => {
    const h = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') cerrar()
      else if (ev.key === 'ArrowLeft' && anterior) anterior()
      else if (ev.key === 'ArrowRight' && siguiente) siguiente()
    }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [cerrar, anterior, siguiente])
  useEffect(() => { const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; xRef.current?.focus(); return () => { document.body.style.overflow = o } }, [])

  const d = fechaDe(hoy)
  const min = Math.round((e.b - e.a) / MIN)
  const notas = textoPlano(e.description)
  const gente = [...(e.attendees || [])].sort((x, y) => Number(y.organizer) - Number(x.organizer) || Number(x.self) - Number(y.self))
  const van = gente.filter(a => a.status === 'accepted').length
  const yo = gente.find(a => a.self)
  const lugarEsLiga = !!e.location && /^https?:\/\//i.test(e.location.trim())
  const progreso = e.estado === 'ahora' ? Math.min(100, ((ahora - e.a) / (e.b - e.a)) * 100) : null
  const copiar = async () => { if (!e.video) return; try { await navigator.clipboard.writeText(e.video); setCopiado(true) } catch { /* sin portapapeles */ } }

  return (
    <div className="ag-velo" onClick={cerrar}>
      <div className="ag-pop" role="dialog" aria-modal="true" aria-label={titulo(e)} data-estado={e.estado} onClick={ev => ev.stopPropagation()}>
        <div className="ag-pop-cab">
          <span className="ag-pop-est" data-estado={e.estado}>{e.estado !== 'paso' && e.estado !== 'luego' && <i className="ag-punto" aria-hidden />}{leyenda(e, ahora)}</span>
          <button ref={xRef} type="button" className="md-icobtn" onClick={cerrar} aria-label="Cerrar">✕</button>
        </div>
        <h2 className="ag-pop-tit">{titulo(e)}</h2>
        <p className="ag-pop-cuando">{cap(DN[d.getDay()])} {d.getDate()} {MN[d.getMonth()]} · <b>{hora(e.a)} – {hora(e.b)}</b> · {dur(min)}</p>
        {progreso != null && <div className="ag-prog" aria-label={`Va en ${Math.round(progreso)}%`}><i style={{ width: `${progreso}%` }} /></div>}

        <div className="ag-pop-acc">
          {e.video && <a className="ag-unirse ag-unirse-g" href={e.video} target="_blank" rel="noopener noreferrer"><IcoVideo /> Unirse a {plataforma(e.video)}</a>}
          {e.video && <button type="button" className="md-btn md-btn-tenue" onClick={copiar}>{copiado ? 'Liga copiada ✓' : 'Copiar liga'}</button>}
          {e.htmlLink && <a className="md-btn md-btn-tenue" href={e.htmlLink} target="_blank" rel="noopener noreferrer">Abrir en Calendar ↗</a>}
        </div>

        {e.location && !(lugarEsLiga && e.location.trim() === e.video) && (
          <div className="ag-pop-sec">
            <div className="ag-pop-lbl">Dónde</div>
            {lugarEsLiga
              ? <a className="ag-a" href={e.location.trim()} target="_blank" rel="noopener noreferrer">{e.location.trim()}</a>
              : <a className="ag-a" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.location)}`} target="_blank" rel="noopener noreferrer">{e.location} ↗</a>}
          </div>
        )}

        {gente.length > 0 && (
          <div className="ag-pop-sec">
            <div className="ag-pop-lbl">
              {gente.length} {gente.length === 1 ? 'persona' : 'personas'}{van ? ` · ${van} ${van === 1 ? 'confirmó' : 'confirmaron'}` : ''}
              {yo?.status && yo.status !== 'accepted' && <span className="ag-yo"> · tú: {RESP[yo.status]?.t.toLowerCase() || yo.status}</span>}
            </div>
            <ul className="ag-gente">
              {(todos ? gente : gente.slice(0, 6)).map((a, i) => {
                const r = RESP[a.status || 'needsAction'] || RESP.needsAction
                const nombre = a.name || a.email?.split('@')[0] || 'Invitado'
                return (
                  <li key={i}>
                    <span className="ag-ini" aria-hidden>{nombre.charAt(0).toUpperCase()}</span>
                    <span className="ag-gente-n">{nombre}{a.self ? ' (tú)' : ''}{a.organizer ? <small> · organiza</small> : null}</span>
                    <span className="ag-resp" data-c={r.c}>{r.t}</span>
                  </li>
                )
              })}
            </ul>
            {gente.length > 6 && <button type="button" className="ag-mas" onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `Ver las ${gente.length - 6} restantes`}</button>}
          </div>
        )}
        {!gente.length && e.organizer && <div className="ag-pop-sec"><div className="ag-pop-lbl">Organiza</div><div>{e.organizer}</div></div>}

        {notas && (
          <div className="ag-pop-sec">
            <div className="ag-pop-lbl">Notas</div>
            <div className="ag-notas"><Liguitas texto={notas} /></div>
          </div>
        )}

        {(anterior || siguiente) && (
          <div className="ag-pop-nav">
            <button type="button" className="ag-mas" onClick={anterior} disabled={!anterior}>← Anterior</button>
            <span className="md-meta">{pos}</span>
            <button type="button" className="ag-mas" onClick={siguiente} disabled={!siguiente}>Siguiente →</button>
          </div>
        )}
      </div>
    </div>
  )
}

const CSS_AG = `
.ag-todo{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}
.ag-todo-chip{font-size:12px;padding:3px 10px;border-radius:999px;background:var(--md-suave);color:var(--md-tinta2)}
.ag-prox{display:flex;align-items:stretch;gap:0;background:#fff;border:1px solid var(--md-linea);border-left:4px solid var(--md-azul);border-radius:14px;margin:0 0 12px;overflow:hidden;transition:box-shadow .15s}
.ag-prox:hover{box-shadow:0 4px 14px -8px rgba(28,26,23,.25)}
.ag-prox[data-estado="pronto"]{border-color:var(--md-ambar);border-left-color:var(--md-ambar);background:var(--md-ambar-bg)}
.ag-prox[data-estado="ahora"]{background:var(--md-azul);border-color:var(--md-azul);color:#fff}
.ag-prox-btn{flex:1;min-width:0;display:flex;gap:14px;align-items:center;text-align:left;border:0;background:transparent;color:inherit;font:inherit;padding:12px 14px;cursor:pointer}
.ag-prox-hora{display:flex;flex-direction:column;align-items:center;min-width:46px;line-height:1}
.ag-prox-hora b{font-size:24px;font-weight:600;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.ag-prox-hora small{font-size:11px;opacity:.7;margin-top:3px}
.ag-prox-txt{display:flex;flex-direction:column;min-width:0;gap:1px}
.ag-prox-cuando{font-size:11.5px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--md-azul);display:flex;align-items:center;gap:6px}
.ag-prox[data-estado="pronto"] .ag-prox-cuando{color:var(--md-acento)}
.ag-prox[data-estado="ahora"] .ag-prox-cuando{color:#fff}
.ag-prox-tit{font-size:16px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ag-prox-meta{font-size:12.5px;color:var(--md-tinta2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ag-prox[data-estado="ahora"] .ag-prox-meta{color:rgba(255,255,255,.8)}
.ag-punto{width:8px;height:8px;border-radius:50%;background:currentColor;display:inline-block;animation:ag-late 1.6s ease-in-out infinite}
@keyframes ag-late{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(.75)}}
.ag-unirse{display:inline-flex;align-items:center;gap:7px;align-self:center;margin-right:12px;background:var(--md-azul);color:#fff;border-radius:10px;padding:10px 14px;font-weight:600;font-size:14px;text-decoration:none;white-space:nowrap;min-height:42px}
.ag-unirse:hover{filter:brightness(1.1)}
.ag-prox[data-estado="ahora"] .ag-unirse{background:#fff;color:var(--md-azul)}
.ag-ver{align-self:center;margin-right:12px;border:1px solid var(--md-linea);background:#fff;color:var(--md-tinta2);border-radius:10px;padding:8px 14px;font:500 13px inherit;cursor:pointer;min-height:40px}
.ag-ver:hover{color:var(--md-azul);border-color:var(--md-azul)}
.ag-listo{margin:0 2px 10px}
.ag-barra{position:relative;border-radius:10px;background-color:var(--md-verde-bg);background-image:repeating-linear-gradient(to right,transparent 0,transparent calc(var(--hora) - 1px),rgba(28,26,23,.06) calc(var(--hora) - 1px),rgba(28,26,23,.06) var(--hora));overflow:hidden}
.ag-ev{position:absolute;border:0;border-radius:6px;background:var(--md-azul);color:#fff;padding:0 7px;display:flex;align-items:center;overflow:hidden;cursor:pointer;font:600 11.5px inherit;box-shadow:0 1px 2px rgba(28,26,23,.15);transition:transform .1s,filter .1s}
.ag-ev:hover,.ag-ev:focus-visible{filter:brightness(1.12);transform:translateY(-1px);z-index:2}
.ag-ev span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ag-ev[data-estado="paso"]{background:#c9d3e4;color:#4a5a78;box-shadow:none}
.ag-ev[data-estado="pronto"]{background:var(--md-acento2)}
.ag-ev[data-estado="ahora"]{outline:2px solid var(--md-azul);outline-offset:1px}
.ag-ahora{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:var(--md-acento);z-index:3;pointer-events:none}
.ag-ahora i{position:absolute;top:-1px;left:-3px;width:8px;height:8px;border-radius:50%;background:var(--md-acento)}
.ag-horas{position:relative;height:16px;margin-top:4px;font-size:11.5px;color:var(--md-tenue)}
.ag-horas span{position:absolute;white-space:nowrap}
.ag-lista{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:2px}
.ag-fila{width:100%;display:flex;align-items:center;gap:10px;border:0;background:transparent;border-radius:8px;padding:7px 8px;font:inherit;font-size:13.5px;color:var(--md-tinta);cursor:pointer;text-align:left}
.ag-fila:hover{background:var(--md-azul-bg)}
.ag-fila-hora{min-width:68px;color:var(--md-tinta2);font-variant-numeric:tabular-nums;font-size:12.5px}
.ag-fila-tit{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ag-fila-ico{color:var(--md-azul);display:inline-flex}
.ag-fila-est{font-size:11.5px;color:var(--md-tenue);white-space:nowrap}
.ag-fila[data-estado="paso"]{color:var(--md-tenue)}.ag-fila[data-estado="paso"] .ag-fila-tit{text-decoration:line-through;text-decoration-color:var(--md-linea)}
.ag-fila[data-estado="ahora"] .ag-fila-est{color:var(--md-azul);font-weight:600}
.ag-fila[data-estado="pronto"] .ag-fila-est{color:var(--md-acento);font-weight:600}
.ag-a{color:var(--md-azul);text-decoration:underline;text-underline-offset:2px;word-break:break-word}
.ag-velo{position:fixed;inset:0;z-index:80;background:rgba(28,26,23,.45);display:flex;align-items:center;justify-content:center;padding:24px 14px;overflow:auto;animation:ag-entra .15s ease-out}
@keyframes ag-entra{from{opacity:0}to{opacity:1}}
.ag-pop{background:var(--md-papel);color:var(--md-tinta);border-radius:20px;width:100%;max-width:540px;max-height:calc(100vh - 48px);overflow:auto;padding:16px 22px 18px;box-shadow:0 30px 80px -30px rgba(0,0,0,.45);border-top:5px solid var(--md-azul);animation:ag-sube .18s ease-out}
.ag-pop[data-estado="pronto"]{border-top-color:var(--md-acento2)}
.ag-pop[data-estado="paso"]{border-top-color:var(--md-linea)}
@keyframes ag-sube{from{transform:translateY(10px);opacity:.6}to{transform:none;opacity:1}}
.ag-pop-cab{display:flex;justify-content:space-between;align-items:center;gap:10px}
.ag-pop-est{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;padding:4px 10px;border-radius:999px;background:var(--md-azul-bg);color:var(--md-azul)}
.ag-pop-est[data-estado="ahora"]{background:var(--md-azul);color:#fff}
.ag-pop-est[data-estado="pronto"]{background:var(--md-ambar-bg);color:var(--md-acento)}
.ag-pop-est[data-estado="paso"]{background:var(--md-suave);color:var(--md-tinta2)}
.ag-pop-tit{font-size:22px;line-height:1.25;font-weight:600;margin:12px 0 4px;letter-spacing:-.01em;word-break:break-word}
.ag-pop-cuando{margin:0;color:var(--md-tinta2);font-size:14px}
.ag-prog{height:4px;border-radius:4px;background:var(--md-azul-bg);margin-top:10px;overflow:hidden}.ag-prog i{display:block;height:100%;background:var(--md-azul)}
.ag-pop-acc{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0 4px}
.ag-pop-acc .ag-unirse{margin:0;min-height:44px}
.ag-pop-sec{border-top:1px solid var(--md-linea2);margin-top:14px;padding-top:12px;font-size:14px}
.ag-pop-lbl{font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--md-tenue);margin-bottom:6px}
.ag-yo{color:var(--md-acento);text-transform:none;letter-spacing:0}
.ag-gente{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.ag-gente li{display:flex;align-items:center;gap:10px;min-width:0}
.ag-ini{width:26px;height:26px;border-radius:50%;background:var(--md-azul-bg);color:var(--md-azul);display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;flex:none}
.ag-gente-n{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ag-gente-n small{color:var(--md-tenue)}
.ag-resp{font-size:11.5px;padding:2px 8px;border-radius:999px;white-space:nowrap}
.ag-resp[data-c="si"]{background:var(--md-verde-bg);color:var(--md-verde)}
.ag-resp[data-c="quiza"]{background:var(--md-ambar-bg);color:var(--md-acento)}
.ag-resp[data-c="no"]{background:var(--md-rojo-bg);color:var(--md-rojo)}
.ag-resp[data-c="nada"]{background:var(--md-suave);color:var(--md-tinta2)}
.ag-mas{border:0;background:transparent;color:var(--md-azul);font:500 13px inherit;cursor:pointer;padding:6px 0}
.ag-mas:disabled{color:var(--md-tenue);cursor:default}
.ag-notas{white-space:pre-wrap;word-break:break-word;color:var(--md-tinta2);max-height:220px;overflow:auto;font-size:13.5px;line-height:1.5}
.ag-pop-nav{display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--md-linea2);margin-top:14px;padding-top:8px}
@media(max-width:760px){
  .ag-velo{align-items:flex-end;padding:0}
  .ag-pop{border-radius:20px 20px 0 0;max-height:88vh;padding-bottom:calc(18px + env(safe-area-inset-bottom))}
  .ag-prox-btn{gap:10px;padding:11px 12px}
  .ag-prox-hora b{font-size:21px}
  .ag-unirse,.ag-ver{margin-right:10px;padding:9px 11px}
}
`
