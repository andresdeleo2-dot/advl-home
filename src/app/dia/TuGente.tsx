'use client'

/* «Tu gente · lo que viene» de Mi día: cumpleaños, aniversarios de momentos y planes de Mi Vida (misma base).
 * Tocar un renglón abre aquí mismo lo que verías en Mi Vida, sin salir de Mi día:
 *   momento → el lector del recuerdo (MomentoModal, igual que en el inicio), con ‹ › entre los que vienen;
 *   cumple  → la ficha de la persona (PersonaExpediente) y, arriba, las tareas tuyas ligadas a ella;
 *   plan    → el detalle del plan (como en Mi Vida › Planes, solo para ver), con sus personas tocables.
 * Cada uno trae su liga directa a Mi Vida. Datos: /api/panel (lista), /api/momentos, /api/persona/[id], /api/personas. */

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import MomentoModal from '@/components/MomentoModal'
import PersonaExpediente from '@/components/PersonaExpediente'
import type { Vida } from '@/lib/vida'
import type { Persona, Vida as VidaPersona } from '@/lib/persona-card'
import type { Epica, EpicaTask } from '@/lib/supabase'
import type { Gente, GentePlan } from '@/app/panel/PanelDia'
import { waNumero } from '@/lib/cumple'

const VIDA = 'https://mi-vida-neon.vercel.app/vida'
/** Dónde está cada cosa en Mi Vida (también sirve si no se pudo abrir aquí). */
const urlVida = (g: Gente) => !g.ref ? `${VIDA}?vista=${g.tipo === 'plan' ? 'planes' : 'personas'}`
  : g.tipo === 'momento' ? `${VIDA}?r=${g.ref}` : g.tipo === 'cumple' ? `${VIDA}?vista=personas&persona=${g.ref}` : `${VIDA}?vista=planes&plan=${g.ref}`

const DN = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MN = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const fechaDe = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d) }
const corta = (iso: string) => { const d = fechaDe(iso); return `${d.getDate()} ${MN[d.getMonth()].slice(0, 3)}` }
const fechaLarga = (iso: string) => { const d = fechaDe(iso); return `${DN[d.getDay()]} ${d.getDate()} de ${MN[d.getMonth()]} de ${d.getFullYear()}` }
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

/* Lo de Mi Vida se pide una sola vez por visita (es grande) y solo cuando tocas algo. */
type Momentos = { recuerdos: Vida[]; contexto: Vida[] }
let momentosP: Promise<Momentos> | null = null
const cargarMomentos = () => (momentosP ??= fetch('/api/momentos').then(r => r.json()).then(j => {
  if (!j?.ok) throw new Error(j?.error || 'No pude leer Mi Vida')
  return { recuerdos: (j.recuerdos || []) as Vida[], contexto: (j.contexto || []) as Vida[] }
}).catch(e => { momentosP = null; throw e }))
type PersonaCorta = { id: string; nombre: string }
let personasP: Promise<PersonaCorta[]> | null = null
const cargarPersonas = () => (personasP ??= fetch('/api/personas').then(r => r.json()).then(j => (j?.ok ? j.data || [] : []) as PersonaCorta[]).catch(() => { personasP = null; return [] }))

type Abierto =
  | { tipo: 'momento'; v: Vida; todos: Vida[]; m: Momentos }
  | { tipo: 'persona'; persona: Persona; recuerdos: VidaPersona[]; desde?: Gente }
  | { tipo: 'plan'; g: Gente }

const COLOR = { cumple: 'var(--md-verde)', plan: 'var(--md-azul)', momento: 'var(--md-ambar)' }
const QUE = { cumple: 'Ver su ficha', plan: 'Ver el plan', momento: 'Ver el recuerdo' }

export function TuGente({ gente, hoy, epicas, abrirTarea, aviso }: {
  gente?: Gente[]; hoy: string; epicas: Epica[] | null; abrirTarea: (id: string) => void; aviso?: (texto: string) => void
}) {
  const [abierto, setAbierto] = useState<Abierto | null>(null)
  const [cargando, setCargando] = useState<string | null>(null)
  const cerrar = useCallback(() => setAbierto(null), [])

  const abrirPersona = useCallback(async (id: string, desde?: Gente) => {
    setCargando(id)
    try {
      const j = await fetch(`/api/persona/${encodeURIComponent(id)}`).then(r => r.json())
      if (!j?.ok) throw new Error('No la encontré en Mi Vida')
      setAbierto({ tipo: 'persona', persona: j.persona as Persona, recuerdos: (j.recuerdos || []) as VidaPersona[], desde })
    } catch (e) { aviso?.(`No pude abrir la ficha: ${e instanceof Error ? e.message : String(e)}`) }
    finally { setCargando(null) }
  }, [aviso])

  const abrir = async (g: Gente) => {
    if (!g.ref) { window.open(urlVida(g), '_blank', 'noopener,noreferrer'); return }
    if (g.tipo === 'plan') { setAbierto({ tipo: 'plan', g }); return }
    if (g.tipo === 'cumple') { abrirPersona(g.ref); return }
    setCargando(g.id)
    try {
      const m = await cargarMomentos()
      const de = (x: Gente) => m.recuerdos.find(r => String(r.id) === x.ref)
      const v = de(g)
      if (!v) throw new Error('ya no está en Mi Vida')
      // ‹ › recorre los recuerdos que vienen, en el orden de la lista.
      const todos = (gente || []).filter(x => x.tipo === 'momento').map(de).filter((x): x is Vida => !!x)
      setAbierto({ tipo: 'momento', v, todos, m })
    } catch (e) { aviso?.(`No pude abrir el recuerdo: ${e instanceof Error ? e.message : String(e)}`) }
    finally { setCargando(null) }
  }

  if (!gente) return null
  const cuando = (g: Gente) => g.dias === 0 ? 'hoy' : g.dias === 1 ? 'mañana' : g.dias < 7 ? DN[fechaDe(g.fecha).getDay()] : `${corta(g.fecha)} · en ${g.dias} días`

  return (
    <section>
      <div className="md-lbl"><span>Tu gente · lo que viene</span><a className="md-link" href={`${VIDA}?vista=personas`} target="_blank" rel="noopener noreferrer">Personas ↗</a></div>
      {gente.length === 0
        ? <div className="md-card"><p className="md-sub">Sin cumpleaños, aniversarios ni planes en las próximas semanas. <a className="md-link" href={`${VIDA}?vista=planes`} target="_blank" rel="noopener noreferrer">Armar un plan ↗</a></p></div>
        : (
          <div className="md-card md-lista">
            {gente.map(g => {
              const tel = g.tipo === 'cumple' ? waNumero(g.celular) : null
              const meta = [g.detalle, g.tipo === 'momento' ? g.tipoVida : null].filter(Boolean).join(' · ')
              return (
                <div key={g.id} className="md-row tg-fila" data-hoy={g.fecha === hoy}>
                  <button type="button" className="tg-abrir" onClick={() => abrir(g)} aria-busy={cargando === g.id || cargando === g.ref} title={QUE[g.tipo]}>
                    <span className="md-dot" style={{ background: COLOR[g.tipo] }} aria-hidden />
                    <span className="tg-txt">
                      <span className="tg-tit">{g.titulo}</span>
                      <span className="md-meta"><span className={g.dias <= 1 ? 'md-fuerte' : ''}>{cuando(g)}</span>{meta ? ` · ${meta}` : ''}</span>
                    </span>
                    <span className="tg-ir" aria-hidden>{cargando === g.id || cargando === g.ref ? '…' : '›'}</span>
                  </button>
                  {g.tipo === 'cumple' && g.dias <= 1 && <a className="md-btn md-chico" href={`https://wa.me/${tel || ''}?text=${encodeURIComponent('¡Feliz cumpleaños! 🎉')}`} target="_blank" rel="noopener noreferrer">{g.dias === 0 ? 'Felicitar' : 'Preparar'}</a>}
                </div>
              )
            })}
          </div>
        )}

      {abierto?.tipo === 'momento' && (
        <Capa>
          <MomentoModal recuerdo={abierto.v} todos={abierto.todos} allRecuerdos={abierto.m.recuerdos} contexto={abierto.m.contexto} onClose={cerrar} />
        </Capa>
      )}
      {abierto?.tipo === 'persona' && (
        <PersonaPop persona={abierto.persona} recuerdos={abierto.recuerdos} desde={abierto.desde} epicas={epicas} cerrar={cerrar}
          volver={abierto.desde ? () => setAbierto({ tipo: 'plan', g: abierto.desde! }) : undefined}
          abrirTarea={id => { cerrar(); abrirTarea(id) }} />
      )}
      {abierto?.tipo === 'plan' && (
        <PlanFicha g={abierto.g} cerrar={cerrar} abrirPersona={id => abrirPersona(id, abierto.g)} />
      )}
      {cargando && <Capa><div role="status" aria-live="polite" className="md-abriendo tg-abriendo">Abriendo…</div></Capa>}
      <style>{CSS_TG}</style>
    </section>
  )
}

/** Las fichas van directo en <body>: así ninguna columna ni animación de Mi día las recorta. */
function Capa({ children }: { children: React.ReactNode }) {
  return createPortal(<div className="md-root tg-capa">{children}</div>, document.body)
}

/** Cierra con Esc y no deja que se mueva la página de atrás. */
function useModal(cerrar: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar() }
    window.addEventListener('keydown', h)
    const o = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = o }
  }, [cerrar])
}

/* ── Persona: su ficha de Mi Vida y, arriba, lo que tienes pendiente con ella ── */
function PersonaPop({ persona, recuerdos, desde, epicas, cerrar, volver, abrirTarea }: {
  persona: Persona; recuerdos: VidaPersona[]; desde?: Gente; epicas: Epica[] | null
  cerrar: () => void; volver?: () => void; abrirTarea: (id: string) => void
}) {
  useModal(cerrar)
  const ligadas = (epicas || []).filter(e => !e.archived)
    .flatMap(e => (e.tasks || []).filter(t => t.id && t.personaId === persona.id && t.status !== 'Archivada').map(t => ({ e, t })))
    .sort((a, b) => Number(a.t.status === 'Terminada') - Number(b.t.status === 'Terminada'))
  const nombre = persona.apodo?.trim() || persona.nombre.split(' ')[0]
  return (
    <Capa>
      <div className="tg-velo tg-velo-alto" onClick={cerrar}>
        <div className="tg-persona" role="dialog" aria-modal="true" aria-label={persona.nombre} onClick={e => e.stopPropagation()}>
          {(volver || ligadas.length > 0) && (
            <div className="tg-extra">
              {volver && desde && <button type="button" className="tg-volver" onClick={volver}>← Volver a «{desde.titulo}»</button>}
              {ligadas.length > 0 && <>
                <p className="tg-kicker">Tus tareas con {nombre} · {ligadas.length}</p>
                <div className="tg-ligadas">
                  {ligadas.map(({ e, t }) => <TareaLigada key={t.id} e={e} t={t} abrir={() => abrirTarea(t.id!)} />)}
                </div>
              </>}
            </div>
          )}
          <PersonaExpediente persona={persona} recuerdos={recuerdos} onClose={cerrar} />
        </div>
      </div>
    </Capa>
  )
}

function TareaLigada({ e, t, abrir }: { e: Epica; t: EpicaTask; abrir: () => void }) {
  const hecha = t.status === 'Terminada'
  return (
    <button type="button" className="tg-ligada" data-hecha={hecha || undefined} onClick={abrir} title="Abrir la tarea">
      <i style={{ background: e.color || 'var(--md-acento2)' }} aria-hidden />
      <span className="tg-ligada-t">{t.t}</span>
      <span className="tg-ligada-m">{hecha ? 'terminada' : [e.name, t.plan ? `para el ${corta(t.plan)}` : null].filter(Boolean).join(' · ')}</span>
    </button>
  )
}

/* ── Plan: como el detalle de Mi Vida › Planes, solo para ver ── */
const TIPO_PLAN: Record<string, { label: string; icon: string; bg: string; color: string }> = {
  comida: { label: 'Comida', icon: '🍽', bg: 'rgba(178,63,63,.12)', color: '#9A2A2A' },
  cafe: { label: 'Café', icon: '☕️', bg: 'rgba(138,100,23,.14)', color: '#8A6417' },
  cita: { label: 'Cita', icon: '❤️', bg: 'rgba(178,63,63,.10)', color: '#B23F3F' },
  fiesta: { label: 'Fiesta', icon: '🎉', bg: 'rgba(199,154,58,.16)', color: '#8A6417' },
  viaje: { label: 'Viaje', icon: '✈️', bg: 'rgba(31,79,134,.12)', color: '#1F4F86' },
  actividad: { label: 'Actividad', icon: '🎭', bg: 'rgba(47,125,84,.12)', color: '#2F7D54' },
  reunion: { label: 'Reunión', icon: '💼', bg: 'rgba(31,79,134,.10)', color: '#1F4F86' },
  plan: { label: 'Plan', icon: '✦', bg: 'rgba(11,26,51,.08)', color: '#0B1A33' },
}
const ESTADO_PLAN: Record<string, { label: string; color: string }> = {
  idea: { label: 'Idea', color: '#8891A1' }, planeado: { label: 'Planeado', color: '#C79A3A' },
  confirmado: { label: 'Confirmado', color: '#2F7D54' }, hecho: { label: 'Hecho', color: '#4A5468' }, cancelado: { label: 'Cancelado', color: '#B23F3F' },
}
const pad = (n: number) => String(n).padStart(2, '0')
/** 'HH:MM' (24 h) → '3:00 p.m.' */
function fmtHora(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(m || 0)} ${h < 12 ? 'a.m.' : 'p.m.'}`
}
const sumaMin = (hhmm: string, min: number) => { const [h, m] = hhmm.split(':').map(Number); const t = h * 60 + m + min; return `${pad(Math.floor((t % 1440) / 60))}:${pad(t % 60)}` }
const diaSig = (iso: string) => { const d = fechaDe(iso); d.setDate(d.getDate() + 1); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}` }
/** Liga de Google Calendar ya llena (la misma que arma Mi Vida). */
function gcalUrl(titulo: string, fecha: string, p: GentePlan) {
  const q = new URLSearchParams({ action: 'TEMPLATE', text: titulo || 'Plan' })
  if (p.todo_el_dia || !p.hora_inicio) q.set('dates', `${fecha.replace(/-/g, '')}/${diaSig(fecha)}`)
  else {
    const f = fecha.replace(/-/g, '')
    q.set('dates', `${f}T${p.hora_inicio.replace(':', '')}00/${f}T${(p.hora_fin || sumaMin(p.hora_inicio, 60)).replace(':', '')}00`)
    q.set('ctz', 'America/Mexico_City')
  }
  const det = [p.notas, p.personas.length ? `Con: ${p.personas.join(', ')}` : ''].filter(Boolean).join('\n\n')
  if (det) q.set('details', det)
  const loc = p.lugar_ubicacion || p.lugar_nombre
  if (loc) q.set('location', loc)
  return `https://calendar.google.com/calendar/render?${q.toString()}`
}

function PlanFicha({ g, cerrar, abrirPersona }: { g: Gente; cerrar: () => void; abrirPersona: (id: string) => void }) {
  useModal(cerrar)
  const [personas, setPersonas] = useState<PersonaCorta[]>([])
  useEffect(() => { if (g.plan?.personas.length) cargarPersonas().then(setPersonas) }, [g])
  const p: GentePlan = g.plan || { tipo: 'plan', hora_inicio: null, hora_fin: null, todo_el_dia: true, lugar_nombre: null, lugar_ubicacion: null, personas: [], links: null, notas: null, estado: 'planeado' }
  const t = TIPO_PLAN[p.tipo || 'plan'] || TIPO_PLAN.plan
  const est = ESTADO_PLAN[p.estado || 'planeado'] || ESTADO_PLAN.planeado
  const dest = p.lugar_ubicacion || p.lugar_nombre
  const horario = p.todo_el_dia || !p.hora_inicio ? 'Todo el día' : p.hora_fin ? `${fmtHora(p.hora_inicio)} – ${fmtHora(p.hora_fin)}` : fmtHora(p.hora_inicio)
  const links = (p.links || []).filter(l => l?.url)
  const idDe = (n: string) => personas.find(x => norm(x.nombre) === norm(n))?.id
  const falta = g.dias === 0 ? 'Hoy' : g.dias === 1 ? 'Mañana' : `En ${g.dias} días`
  return (
    <Capa>
      <div className="tg-velo" onClick={cerrar}>
        <div className="tg-plan" role="dialog" aria-modal="true" aria-label={g.titulo} onClick={e => e.stopPropagation()}>
          <div className="tg-plan-cab" style={{ background: t.bg, borderBottomColor: t.color }}>
            <button type="button" className="tg-x" onClick={cerrar} aria-label="Cerrar">×</button>
            <div className="tg-plan-chips">
              <span className="tg-tipo" style={{ color: t.color }}>{t.icon} {t.label}</span>
              <span className="tg-estado" style={{ color: est.color }}><i style={{ background: est.color }} />{est.label}</span>
              <span className="tg-falta">{falta}</span>
            </div>
            <h2 className="tg-plan-tit">{g.titulo}</h2>
          </div>
          <div className="tg-plan-cuerpo">
            <div className="tg-linea"><span className="tg-ico" aria-hidden>🗓️</span><div className="tg-col"><b className="tg-cap">{fechaLarga(g.fecha)}</b><span className="tg-sub">{horario}</span></div></div>
            {p.lugar_nombre && (
              <div className="tg-linea"><span className="tg-ico" aria-hidden>📍</span><div className="tg-col">
                <b>{p.lugar_nombre}</b>{p.lugar_ubicacion && <span className="tg-sub">{p.lugar_ubicacion}</span>}
                {dest && <div className="tg-chips"><a className="tg-chip" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dest)}`} target="_blank" rel="noopener noreferrer">📍 Ver en Maps ↗</a></div>}
              </div></div>
            )}
            {p.personas.length > 0 && (
              <div className="tg-linea"><span className="tg-ico" aria-hidden>👥</span><div className="tg-chips tg-chips-solo">
                {p.personas.map(n => { const id = idDe(n); return id
                  ? <button key={n} type="button" className="tg-persona-chip" onClick={() => abrirPersona(id)} title={`Ver la ficha de ${n}`}>{n}</button>
                  : <span key={n} className="tg-persona-chip" data-fija>{n}</span> })}
              </div></div>
            )}
            {p.notas && <div className="tg-linea"><span className="tg-ico" aria-hidden>📝</span><div className="tg-notas">{p.notas}</div></div>}
            {links.length > 0 && (
              <div className="tg-linea"><span className="tg-ico" aria-hidden>🔗</span><div className="tg-chips tg-chips-solo">
                {links.map((l, i) => <a key={i} className="tg-chip" href={l.url} target="_blank" rel="noopener noreferrer">{l.label || 'Enlace'} ↗</a>)}
              </div></div>
            )}
            <div className="tg-plan-acc">
              <a className="tg-btn" href={gcalUrl(g.titulo, g.fecha, p)} target="_blank" rel="noopener noreferrer">📅 Google Calendar</a>
              <span className="tg-esp" />
              <a className="tg-btn tg-btn-pri" href={urlVida(g)} target="_blank" rel="noopener noreferrer">Ver en Mi Vida ↗</a>
            </div>
          </div>
        </div>
      </div>
    </Capa>
  )
}

const CSS_TG = `
.tg-fila{padding:0;align-items:center}
.tg-abrir{flex:1;min-width:0;display:flex;gap:12px;align-items:flex-start;background:none;border:0;font:inherit;color:inherit;text-align:left;cursor:pointer;padding:11px 8px;margin:0 -8px;border-radius:10px;transition:background .15s}
.tg-abrir:hover{background:var(--md-papel)}
.tg-abrir:hover .tg-tit{color:var(--md-acento)}
.tg-abrir:focus-visible{outline:2px solid var(--md-acento2);outline-offset:-2px}
.tg-abrir[aria-busy="true"]{opacity:.6}
.tg-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.tg-tit{line-height:1.35;transition:color .15s}
.tg-ir{flex:none;align-self:center;color:var(--md-tenue);font-size:20px;line-height:1;padding:0 2px;transition:transform .15s,color .15s}
.tg-abrir:hover .tg-ir{color:var(--md-acento);transform:translateX(2px)}
.tg-fila>.md-btn{margin-left:4px}
.tg-capa{position:relative;z-index:1000}
.tg-abriendo{z-index:1001}
.tg-velo{position:fixed;inset:0;z-index:1000;background:rgba(11,26,51,.5);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);display:flex;align-items:flex-start;justify-content:center;padding:24px 14px;overflow:auto;animation:md-aparece .15s ease-out}
.tg-persona{width:100%;max-width:960px}
.tg-extra{margin-bottom:12px;padding:12px 16px;border-radius:14px;background:#fff;border:1px solid rgba(15,35,64,.12)}
.tg-volver{border:0;background:none;padding:0 0 8px;font:600 13px var(--dia-ui),system-ui,sans-serif;color:#1F4F86;cursor:pointer}
.tg-volver:only-child{padding:0}
.tg-kicker{font:700 10.5px var(--dia-ui),system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:rgba(20,35,61,.5);margin:0 0 8px}
.tg-ligadas{display:flex;flex-direction:column;gap:5px}
.tg-ligada{display:flex;align-items:center;gap:9px;border:0;background:rgba(15,35,64,.035);border-radius:9px;padding:8px 11px;cursor:pointer;text-align:left;font:inherit}
.tg-ligada:hover{background:rgba(15,35,64,.07)}
.tg-ligada i{width:8px;height:8px;border-radius:50%;flex:none}
.tg-ligada-t{flex:1;min-width:0;font-size:13.5px;font-weight:600;color:#16365F}
.tg-ligada[data-hecha] .tg-ligada-t{text-decoration:line-through;opacity:.6}
.tg-ligada-m{flex:none;font-size:11.5px;font-weight:600;color:rgba(20,35,61,.45)}
.tg-plan{width:100%;max-width:560px;margin:auto 0;background:#FFFDF8;border-radius:20px;overflow:hidden;box-shadow:0 40px 90px -30px rgba(11,26,51,.7);color:#0B1A33;font-family:var(--dia-ui),system-ui,sans-serif}
.tg-plan-cab{position:relative;padding:22px 26px 18px;border-bottom:2px solid}
.tg-x{position:absolute;top:12px;right:14px;width:32px;height:32px;border-radius:50%;border:0;background:rgba(255,255,255,.6);font-size:20px;line-height:1;color:#0B1A33;cursor:pointer}
.tg-x:hover{background:#fff}
.tg-plan-chips{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding-right:36px}
.tg-tipo{font-size:12px;font-weight:700;padding:3px 11px;border-radius:999px;background:#fff}
.tg-estado{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700}
.tg-estado i{width:8px;height:8px;border-radius:50%}
.tg-falta{font-size:12px;font-weight:600;color:#4A5468;background:rgba(255,255,255,.55);padding:3px 10px;border-radius:999px}
.tg-plan-tit{margin:10px 0 0;font:600 28px/1.15 var(--dia-serif),Georgia,serif;color:#0B1A33}
.tg-plan-cuerpo{padding:20px 26px 22px}
.tg-linea{display:flex;gap:12px;align-items:flex-start;margin-bottom:14px}
.tg-ico{font-size:19px;flex:none;line-height:1.2;width:24px;text-align:center}
.tg-col{min-width:0;display:flex;flex-direction:column;gap:2px}
.tg-col b{font-size:15px;font-weight:700;color:#0B1A33}
.tg-sub{font-size:13.5px;color:#4A5468}
.tg-cap{text-transform:capitalize}
.tg-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:5px}
.tg-chips-solo{margin-top:1px}
.tg-chip{font-size:11.5px;font-weight:600;padding:4px 10px;border-radius:999px;text-decoration:none;display:inline-flex;align-items:center;gap:4px;background:rgba(31,79,134,.08);border:1px solid rgba(31,79,134,.2);color:#1F4F86}
.tg-chip:hover{background:rgba(31,79,134,.14)}
.tg-persona-chip{font:600 13px var(--dia-ui),system-ui,sans-serif;padding:4px 12px;border-radius:999px;border:1px solid #E4DCCB;background:#FFF7E8;color:#8A6417;cursor:pointer}
.tg-persona-chip:hover{border-color:#C79A3A}
.tg-persona-chip[data-fija]{cursor:default}
.tg-notas{font-size:14px;color:#4A5468;line-height:1.6;white-space:pre-wrap}
.tg-plan-acc{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:18px;padding-top:16px;border-top:1px solid #E4DCCB}
.tg-esp{flex:1}
.tg-btn{font-size:13px;font-weight:600;padding:9px 15px;border-radius:999px;border:1px solid #E4DCCB;background:#fff;color:#4A5468;text-decoration:none;display:inline-flex;align-items:center;gap:5px}
.tg-btn:hover{border-color:#C79A3A}
.tg-btn-pri{background:#0B1A33;border-color:#0B1A33;color:#F5F1E8;font-weight:700}
.tg-btn-pri:hover{background:#1F2D45}
@media(max-width:640px){
  .tg-velo{padding:0;align-items:flex-end}
  .tg-velo.tg-velo-alto{padding:10px 8px;align-items:flex-start}
  .tg-plan{border-radius:20px 20px 0 0;max-height:92vh;overflow-y:auto;margin:0}
  .tg-plan-cab{padding:18px 18px 16px}.tg-plan-cuerpo{padding:18px 18px calc(18px + env(safe-area-inset-bottom))}
  .tg-plan-tit{font-size:24px}
}
`
