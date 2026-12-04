'use client'

/* Piezas nuevas de la sección Tiempo (2026-12):
   - PresupuestoDia: el presupuesto de un día en el Planificador (horas libres → cuánto le toca a cada
     cosa → a qué hora), con «Armar mi día».
   - HoyAhora: lo que toca ahora y cómo vas contra tu plan (vista Hoy).
   - GuardiaSesion: el cronómetro lleva demasiado; ¿sigues o ya terminaste?
   - RegistrosSospechosos: registros de más de 10h que distorsionan tus números.
   La lógica (cuánto y cuándo) vive en src/lib/presupuesto.ts; aquí sólo se dibuja. */

import { useEffect, useState, type ReactNode } from 'react'
import { hm, clock } from '@/lib/tiempo'

const SERIF = 'var(--tiempo-serif), Georgia, serif'

export type PresSlot = { id: string; start: number; dur: number; auto: boolean; started: boolean; why?: string }
export type PresLinea = {
  key: string
  kind: 'tarea' | 'rutina' | 'espera' | 'libre'
  orden?: number          // lugar de la tarea en tu Enfoque de hoy (Épicas), 1 = la primera
  name: string
  sub: string
  color: string
  min: number             // lo que le toca ese día
  fuente?: string         // de dónde sale el número
  why: string[]           // razones: alta, vence hoy…
  slots: PresSlot[]       // sus horas en el plan
  real: number            // minutos registrados ese día (incluye la sesión en curso)
  running: boolean
  done: boolean
  editable: boolean       // se le puede cambiar el tiempo
  movable: boolean        // tarea que se puede pasar a otro día
  taskId?: string; epicaId?: string
  rutina?: { epicaId: string; rIdx: number }
}
export type PresSug = { key: string; name: string; sub: string; color: string; min: number; why: string[]; taskId: string; epicaId: string }
export type PresFijo = { name: string; start: number; dur: number; kind: 'junta' | 'rutina' }
export type PresResumen = {
  day: string
  titulo: string          // «Hoy», «Mañana», «Viernes 4 de dic»
  label: string           // «hoy», «mañana», «el viernes 4 de dic»
  isToday: boolean; isPast: boolean
  inicio: number; bed: number
  libre: number           // libre del día: de tu arranque a dormir, sin lo fijo
  libreAhora?: number     // hoy: de ahora a dormir, sin lo fijo
  capacidad: number; capDias: number
  fijos: PresFijo[]
  nAuto: number
  sinTiempo: { name: string; key: string }[]   // rutinas que marcaste «sin tiempo»
}

const slotsMin = (l: PresLinea) => l.slots.reduce((a, s) => a + s.dur, 0)
/** Lo que falta acomodar de una línea (en minutos). */
export const pendienteLinea = (l: PresLinea, isToday: boolean) => (l.done || l.kind === 'libre') ? 0 : Math.max(0, l.min - slotsMin(l) - (isToday ? l.real : 0))
/** Lo que una línea pesa en el presupuesto. */
const pesoLinea = (l: PresLinea) => l.done ? Math.max(l.real, slotsMin(l)) : Math.max(l.min, slotsMin(l))

const PASOS = [15, 30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300, 360, 420, 480]
function Paso({ value, min0 = false, onChange }: { value: number; min0?: boolean; onChange: (m: number) => void }) {
  const pasos = min0 ? [0, ...PASOS] : PASOS
  const menos = () => { const p = [...pasos].reverse().find(x => x < value); if (p != null) onChange(p) }
  const mas = () => { const p = pasos.find(x => x > value); if (p != null) onChange(p) }
  return (
    <div className="pres-step" role="group" aria-label="Tiempo que le das">
      <button type="button" onClick={menos} disabled={value <= pasos[0]} aria-label="Menos tiempo">−</button>
      <span>{value === 0 ? 'sin tiempo' : hm(value)}</span>
      <button type="button" onClick={mas} disabled={value >= pasos[pasos.length - 1]} aria-label="Más tiempo">+</button>
    </div>
  )
}

function Barra({ segs, total, cap }: { segs: { color: string; min: number; name: string }[]; total: number; cap: number }) {
  const sum = segs.reduce((a, s) => a + s.min, 0)
  const scale = Math.max(total, sum, 1)
  const capPct = Math.min(100, (cap / scale) * 100)
  const over = sum > total
  return (
    <div className="pres-bar-wrap">
      <div className="pres-bar" role="img" aria-label={`${hm(sum)} asignadas de ${hm(total)} libres`}>
        {segs.filter(s => s.min > 0).map((s, i) => <span key={i} title={`${s.name} · ${hm(s.min)}`} style={{ width: `${(s.min / scale) * 100}%`, background: s.color }} />)}
        {over && <span className="pres-bar-over" style={{ left: `${(total / scale) * 100}%` }} title={`Te pasas ${hm(sum - total)} de lo libre`} />}
      </div>
      {cap > 0 && cap < scale && <span className="pres-bar-cap" style={{ left: `${capPct}%` }} title={`Tu ritmo normal: ~${hm(cap)} de trabajo al día`} />}
    </div>
  )
}

function Progreso({ real, min, running }: { real: number; min: number; running: boolean }) {
  const pct = min > 0 ? Math.min(100, (real / min) * 100) : (real > 0 ? 100 : 0)
  const over = min > 0 && real > min * 1.1
  return (
    <div className="pres-prog">
      <div className="pres-prog-bar"><span style={{ width: `${pct}%`, background: over ? '#b4653a' : '#6f8256' }} className={running ? 'pres-run' : undefined} /></div>
      <span className="pres-prog-txt">{hm(real)}{min > 0 ? ` de ${hm(min)}` : ''}{over ? ` · +${hm(real - min)}` : ''}{running ? ' · en curso' : ''}</span>
    </div>
  )
}

function Linea({ l, isToday, isPast, nextDayLabel, onMin, onStart, onOpen, onPasar, onQuitar }: {
  l: PresLinea; isToday: boolean; isPast: boolean; nextDayLabel: string
  onMin: (l: PresLinea, m: number) => void; onStart: (l: PresLinea) => void; onOpen: (l: PresLinea) => void
  onPasar: (l: PresLinea) => void; onQuitar: (l: PresLinea) => void
}) {
  const cuando = l.slots.length ? l.slots.slice().sort((a, b) => a.start - b.start).map(s => `${clock(s.start)}–${clock(s.start + s.dur)}`).join(' · ') : ''
  const porque = l.slots.find(s => s.why)?.why
  const pend = pendienteLinea(l, isToday)
  const tono = (w: string) => /vencid|vence hoy|vence ese|atrasad|riesgo/.test(w) ? 'rojo' : /alta|★|mañana|siguiente/.test(w) ? 'oro' : 'gris'
  return (
    <li className={`pres-line${l.done ? ' is-done' : ''}${l.running ? ' is-run' : ''}`}>
      {l.orden ? <span className="pres-orden" style={{ borderColor: l.color, color: l.done ? '#a49b90' : '#1c1a17' }} title={`La ${l.orden}ª de tu Enfoque de hoy en Épicas`}>{l.orden}</span>
        : <span className="pres-dot" style={{ background: l.color }} aria-hidden />}
      <div className="pres-main">
        <div className="pres-r1">
          <button type="button" className="pres-name" onClick={() => onOpen(l)} title={l.kind === 'tarea' ? 'Abrir la tarea' : l.name}>{l.done ? '✓ ' : ''}{l.name}</button>
          {l.why.slice(0, 3).map(w => <span key={w} className="pres-chip" data-tono={tono(w)}>{w}</span>)}
        </div>
        <div className="pres-r2">
          <span className="pres-sub">{l.sub}</span>
          {cuando ? <span className="pres-when">{cuando}{porque ? <em data-ojo={porque.startsWith('ojo') ? '1' : undefined}> · {porque}</em> : null}</span>
            : (!l.done && l.kind !== 'libre' && !isPast) ? <span className="pres-sinhora">sin hora</span> : null}
          {cuando && pend >= 10 && <span className="pres-sinhora">faltan {hm(pend)} por acomodar</span>}
        </div>
        {(isToday || isPast) && (l.real > 0 || l.running) && <Progreso real={l.real} min={l.done ? 0 : l.min} running={l.running} />}
      </div>
      <div className="pres-side">
        {l.editable && !l.done && !isPast ? <Paso value={l.min} min0={l.kind === 'rutina'} onChange={m => onMin(l, m)} />
          : <span className="pres-min" title={l.fuente}>{hm(l.done ? Math.max(l.real, slotsMin(l)) : l.min)}</span>}
        {!isPast && (
          <div className="pres-acts">
            {isToday && !l.done && !l.running && <button type="button" onClick={() => onStart(l)} title="Empezar ahora" aria-label={`Empezar ${l.name}`}>▶</button>}
            {l.movable && !l.done && <button type="button" onClick={() => onPasar(l)} title={`Pasar a ${nextDayLabel}`} aria-label={`Pasar a ${nextDayLabel}`}>↷</button>}
            {l.slots.some(s => !s.started) && <button type="button" onClick={() => onQuitar(l)} title="Quitarle la hora (sigue en tu lista)" aria-label="Quitarle la hora">×</button>}
          </div>
        )}
      </div>
      {l.fuente && l.editable && !l.done && !isPast && <span className="pres-fuente">{l.fuente}</span>}
    </li>
  )
}

/** Presupuesto de un día (Planificador). */
export function PresupuestoDia({ r, lineas, sugerencias, nextDayLabel, armando, onArmar, onLimpiar, onMin, onStart, onOpen, onPasar, onQuitar, onAgregar, onDarTiempo }: {
  r: PresResumen
  lineas: PresLinea[]
  sugerencias: PresSug[]
  nextDayLabel: string
  armando: boolean
  onArmar: () => void
  onLimpiar: () => void
  onMin: (l: PresLinea, m: number) => void
  onStart: (l: PresLinea) => void
  onOpen: (l: PresLinea) => void
  onPasar: (l: PresLinea) => void
  onQuitar: (l: PresLinea) => void
  onAgregar: (s: PresSug) => void
  onDarTiempo: (key: string) => void
}) {
  const [verSug, setVerSug] = useState(false)
  const asignado = lineas.reduce((a, l) => a + pesoLinea(l), 0)
  const sinAsignar = r.libre - asignado
  const armado = lineas.some(l => l.slots.length > 0)
  const conHora = lineas.filter(l => l.slots.length > 0).length
  const pendientes = lineas.filter(l => pendienteLinea(l, r.isToday) >= 10)
  const segs = lineas.map(l => ({ color: l.color, min: pesoLinea(l), name: l.name }))
  const orden = lineas.slice().sort((a, b) => {
    const sa = a.slots.length ? Math.min(...a.slots.map(s => s.start)) : 9999, sb = b.slots.length ? Math.min(...b.slots.map(s => s.start)) : 9999
    return (Number(a.done) - Number(b.done)) || (sa - sb)
  })
  const puedeArmar = !r.isPast && (lineas.some(l => !l.done && l.kind !== 'libre') )
  const btn = !armado ? (r.isToday ? '✨ Armar mi día' : `✨ Armar ${r.label}`) : '↻ Rehacer en tu orden'
  return (
    <section className="pres t-card" aria-label={`Presupuesto de ${r.label}`}>
      <div className="pres-head">
        <div className="pres-head-txt">
          <span className="pres-lbl">Presupuesto · {r.titulo}</span>
          <div className="pres-big">
            <span className="pres-num" style={{ fontFamily: SERIF }}>{hm(asignado)}</span>
            <span className="pres-de">asignadas de <b>{hm(r.libre)}</b> libres</span>
            {sinAsignar >= 0
              ? <span className="pres-pill" data-tono="verde">{hm(sinAsignar)} sin asignar</span>
              : <span className="pres-pill" data-tono="rojo">te pasas {hm(-sinAsignar)}</span>}
          </div>
          <span className="pres-nota">
            Va en el orden de tu <a href={`/epicas?v=dia&d=${r.day}`} className="pres-liga" title="Ordénalo en Épicas (Ordenar tocando o arrastrando) y aquí se reacomoda solo">Enfoque de {r.isToday ? 'hoy' : 'ese día'} en Épicas ↗</a>: primero lo que esperas, luego tus tareas y al final tus rutinas.
            {' '}De {clock(r.inicio)} (cuando sueles empezar) a {clock(r.bed)} (media hora antes de dormir), sin contar lo que ya tiene hora.
            {r.isToday && r.libreAhora != null && <> Desde ahora te quedan <b>{hm(r.libreAhora)}</b> libres.</>}
            {' '}Tu ritmo normal: ~{hm(r.capacidad)} de trabajo{r.capDias >= 5 ? '' : ' (aún aprendiendo)'}.
          </span>
        </div>
        {!r.isPast && (
          <div className="pres-head-acts">
            <button type="button" className="pres-btn-main" onClick={onArmar} disabled={!puedeArmar || armando} title="Le doy a cada cosa su tiempo y la acomodo en tu día en el orden de tu Enfoque de hoy (Épicas), una tras otra alrededor de tus juntas y tu rutina, con respiros y pausas. Si cambias el orden en Épicas, se reacomoda solo. Rehacer vuelve a acomodar también lo que moviste; lo que agendaste a mano y lo ya empezado se queda.">
              {armando ? 'Acomodando…' : btn}
            </button>
            {r.nAuto > 0 && <button type="button" className="pres-btn-txt" onClick={onLimpiar} title="Quita sólo los bloques que acomodé yo; los tuyos se quedan">Quitar lo que acomodé ({r.nAuto})</button>}
          </div>
        )}
      </div>

      <Barra segs={segs} total={r.libre} cap={r.capacidad} />

      {r.fijos.length > 0 && (
        <div className="pres-fijos" aria-label="Lo que ya tiene hora">
          <span className="pres-fijos-lbl">Ya tiene hora</span>
          {r.fijos.slice().sort((a, b) => a.start - b.start).map((f, i) => (
            <span key={i} className="pres-fijo" data-kind={f.kind} title={`${f.name} · ${clock(f.start)}–${clock(f.start + f.dur)}`}>{f.kind === 'junta' ? '🗓' : '🛡'} {f.name} <b>{clock(f.start)}</b></span>
          ))}
        </div>
      )}

      {lineas.length === 0 ? (
        <div className="pres-vacio">
          <span style={{ fontFamily: SERIF, fontSize: 22 }}>Nada planeado para {r.label}.</span>
          <span>Agrega tareas desde Épicas o abajo en «Puedes adelantar», o arrastra algo al calendario.</span>
        </div>
      ) : (
        <ul className="pres-lines">
          {orden.map(l => <Linea key={l.key} l={l} isToday={r.isToday} isPast={r.isPast} nextDayLabel={nextDayLabel} onMin={onMin} onStart={onStart} onOpen={onOpen} onPasar={onPasar} onQuitar={onQuitar} />)}
        </ul>
      )}

      {!armado && lineas.length > 0 && !r.isPast && (
        <p className="pres-hint">Aún sin horas: ajusta los tiempos si quieres y toca <b>{btn}</b>. Las acomodo en este orden; para cambiarlo, ordénalas en tu Enfoque de {r.isToday ? 'hoy' : 'ese día'} en Épicas y aquí se reacomoda solo.</p>
      )}
      {armado && conHora > 0 && pendientes.length > 0 && !r.isPast && (
        <p className="pres-warn">No cupo lo último de tu orden: {pendientes.map(l => `${l.name} (${hm(pendienteLinea(l, r.isToday))})`).join(' · ')}. Dale menos tiempo a otra cosa, súbela en tu orden de Épicas o pásala a {nextDayLabel} con ↷.</p>
      )}

      {r.sinTiempo.length > 0 && !r.isPast && (
        <div className="pres-sintiempo">
          <span>Hábitos sin tiempo:</span>
          {r.sinTiempo.map(s => <button key={s.key} type="button" onClick={() => onDarTiempo(s.key)} title="Darle 15 min en tu día">{s.name} +</button>)}
        </div>
      )}

      {sugerencias.length > 0 && !r.isPast && (
        <div className="pres-sug">
          <button type="button" className="pres-sug-head" onClick={() => setVerSug(v => !v)} aria-expanded={verSug}>
            <span>{sinAsignar >= 60 ? `Te sobran ${hm(sinAsignar)}: puedes adelantar` : 'Puedes adelantar'} ({sugerencias.length})</span>
            <span aria-hidden>{verSug ? '▴' : '▾'}</span>
          </button>
          {verSug && (
            <ul className="pres-sug-list">
              {sugerencias.map(s => (
                <li key={s.key}>
                  <span className="pres-dot" style={{ background: s.color }} aria-hidden />
                  <div className="pres-main">
                    <span className="pres-sug-name">{s.name}</span>
                    <span className="pres-sub">{s.sub}{s.why.length ? ' · ' + s.why.slice(0, 2).join(' · ') : ''}</span>
                  </div>
                  <button type="button" className="pres-add" onClick={() => onAgregar(s)} title={`Pasarla a ${r.label} y darle tiempo`}>+ {hm(s.min)}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}

/* ── Vista Hoy: lo que toca ahora + cómo vas contra tu plan ───────────── */

export type AhoraSesion = { name: string; elapsed: number; planned: number; paused: boolean; taskId?: string; prior: number }
export type AhoraBloque = { name: string; start: number; dur: number; color: string; key?: string; id: string }

export function HoyAhora({ now, perdidos, onReacomodar, sesion, ahora, siguiente, proximos, lineas, fueraPlan, manana, onArmar, onStartBloque, onSaltar, onPause, onFinish, onFoco, onQuick, onRegistrar, onVerPlan, onPlanManana, onStartLinea, onOpenLinea }: {
  now: number
  perdidos: number                 // bloques de hoy que ya pasaron sin empezarse
  onReacomodar: () => void
  sesion: AhoraSesion | null
  ahora: AhoraBloque | null
  siguiente: AhoraBloque | null
  proximos: AhoraBloque[]
  lineas: PresLinea[]
  fueraPlan: { name: string; min: number }[]
  manana: { armado: boolean; n: number; min: number; tareas: number } | null
  onArmar: () => void
  onStartBloque: (b: AhoraBloque) => void
  onSaltar: (b: AhoraBloque) => void
  onPause: () => void
  onFinish: (done: boolean) => void
  onFoco: () => void
  onQuick: (name: string) => void
  onRegistrar: () => void
  onVerPlan: () => void
  onPlanManana: () => void
  onStartLinea: (l: PresLinea) => void
  onOpenLinea: (l: PresLinea) => void
}) {
  const [quick, setQuick] = useState('')
  const plan = lineas.reduce((a, l) => a + (l.done ? Math.max(l.real, l.min) : l.min), 0)
  const real = lineas.reduce((a, l) => a + l.real, 0) + fueraPlan.reduce((a, f) => a + f.min, 0)
  const realPlan = lineas.reduce((a, l) => a + Math.min(l.real, l.min || l.real), 0)
  const pct = plan > 0 ? Math.min(100, Math.round((realPlan / plan) * 100)) : 0
  const hechas = lineas.filter(l => l.done).length
  const tieneplan = lineas.some(l => l.slots.length > 0)
  const enMin = (b: AhoraBloque) => Math.max(0, Math.round(b.start - now))
  const goQuick = () => { onQuick(quick.trim()); setQuick('') }

  let hero: ReactNode
  if (sesion) {
    const p = sesion.planned > 0 ? Math.min(100, (sesion.elapsed / sesion.planned) * 100) : 0
    const pasado = sesion.planned > 0 && sesion.elapsed > sesion.planned
    hero = (
      <>
        <span className="ah-lbl">{sesion.paused ? 'En pausa' : 'En curso'}</span>
        <span className="ah-name" style={{ fontFamily: SERIF }}>{sesion.name}</span>
        <div className="ah-time">
          <span className="ah-clock" style={{ fontFamily: SERIF }}>{hm(sesion.elapsed)}</span>
          <span>{sesion.planned > 0 ? (pasado ? `te pasaste ${hm(sesion.elapsed - sesion.planned)} de ${hm(sesion.planned)}` : `de ${hm(sesion.planned)} · terminas a las ${clock(now + sesion.planned - sesion.elapsed)}`) : 'contador libre'}</span>
        </div>
        {sesion.planned > 0 && <div className="ah-bar"><span style={{ width: `${p}%`, background: pasado ? '#b4653a' : '#6f8256' }} /></div>}
        {sesion.prior > 0 && <span className="ah-meta">En total {hm(sesion.prior + sesion.elapsed)} en esta tarea</span>}
        <div className="ah-btns">
          <button type="button" className="ah-b" onClick={onPause}>{sesion.paused ? '▶ Seguir' : '⏸ Pausa'}</button>
          <button type="button" className="ah-b ah-b-main" onClick={() => onFinish(false)}>■ Terminar</button>
          {sesion.taskId && <button type="button" className="ah-b" onClick={() => onFinish(true)}>✓ Terminar y marcar hecha</button>}
          <button type="button" className="ah-b" onClick={onFoco}>🎯 Modo foco</button>
        </div>
      </>
    )
  } else if (ahora) {
    hero = (
      <>
        <span className="ah-lbl">Ahora toca · {clock(ahora.start)}–{clock(ahora.start + ahora.dur)}</span>
        <span className="ah-name" style={{ fontFamily: SERIF }}><i className="ah-dot" style={{ background: ahora.color }} />{ahora.name}</span>
        <span className="ah-meta">Te quedan {hm(Math.max(0, ahora.start + ahora.dur - now))} de este bloque</span>
        <div className="ah-btns">
          <button type="button" className="ah-b ah-b-main" onClick={() => onStartBloque(ahora)}>▶ Empezar</button>
          <button type="button" className="ah-b" onClick={() => onSaltar(ahora)}>Ahora no</button>
        </div>
      </>
    )
  } else if (siguiente) {
    hero = (
      <>
        <span className="ah-lbl">Lo siguiente · {enMin(siguiente) <= 0 ? 'ya' : `en ${hm(enMin(siguiente))}`}</span>
        <span className="ah-name" style={{ fontFamily: SERIF }}><i className="ah-dot" style={{ background: siguiente.color }} />{siguiente.name}</span>
        <span className="ah-meta">{clock(siguiente.start)}–{clock(siguiente.start + siguiente.dur)} · {hm(siguiente.dur)}</span>
        <div className="ah-btns">
          <button type="button" className="ah-b ah-b-main" onClick={() => onStartBloque(siguiente)}>▶ Empezar ya</button>
        </div>
      </>
    )
  } else if (!tieneplan && lineas.some(l => !l.done)) {
    hero = (
      <>
        <span className="ah-lbl">Tu día</span>
        <span className="ah-name" style={{ fontFamily: SERIF }}>Aún no tiene presupuesto</span>
        <span className="ah-meta">{lineas.filter(l => !l.done).length} cosas para hoy. Te digo cuánto darle a cada una y la acomodo en tu día.</span>
        <div className="ah-btns"><button type="button" className="ah-b ah-b-main" onClick={onArmar}>✨ Armar mi día</button></div>
      </>
    )
  } else {
    hero = (
      <>
        <span className="ah-lbl">Ahora</span>
        <span className="ah-name" style={{ fontFamily: SERIF }}>{tieneplan ? 'Terminaste lo planeado' : 'Día libre de plan'}</span>
        <span className="ah-meta">{tieneplan ? 'Lo que hagas de aquí en adelante es extra. Regístralo para que cuente.' : 'Empieza algo y el cronómetro lo registra.'}</span>
      </>
    )
  }

  const enHero = sesion ? null : (ahora || siguiente)
  const despues = proximos.filter(b => b.id !== enHero?.id).slice(0, 3)
  return (
    <div className="ah-grid">
      <section className="ah-card t-card" aria-label="Ahora">
        {hero}
        {perdidos > 0 && !sesion && (
          <div className="ah-perdidos">
            <span>Se {perdidos === 1 ? 'te pasó 1 bloque' : `te pasaron ${perdidos} bloques`} sin empezar.</span>
            <button type="button" onClick={onReacomodar}>↻ Reacomodar el resto del día</button>
          </div>
        )}
        {despues.length > 0 && (
          <div className="ah-despues">
            <span className="ah-lbl">Después</span>
            {despues.map(b => (
              <button key={b.id} type="button" className="ah-desp" onClick={() => onStartBloque(b)} title={`Empezar «${b.name}» ya`}>
                <span className="ah-desp-h">{clock(b.start)}</span>
                <i className="pres-dot" style={{ background: b.color }} />
                <span className="ah-desp-n">{b.name}</span>
                <span className="ah-desp-d">{hm(b.dur)}</span>
              </button>
            ))}
          </div>
        )}
        {!sesion && (
          <div className="ah-quick">
            <input value={quick} onChange={e => setQuick(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') goQuick() }} placeholder="¿Qué estás haciendo? (algo sin tarea)" aria-label="Empezar algo sin tarea" />
            <button type="button" onClick={goQuick} title="Empezar un cronómetro libre ahora">▶</button>
          </div>
        )}
        <button type="button" className="ah-link" onClick={onRegistrar}>+ Registrar algo que ya hice</button>
      </section>

      <section className="ah-card ah-plan t-card" aria-label="Plan contra real de hoy">
        <div className="ah-plan-head">
          <div>
            <span className="ah-lbl">Hoy · plan contra real</span>
            <div className="ah-plan-big">
              <span style={{ fontFamily: SERIF }}>{hm(real)}</span>
              <span>{plan > 0 ? <>de <b>{hm(plan)}</b> planeadas · {pct}%</> : 'registradas'}</span>
            </div>
          </div>
          <button type="button" className="ah-b" onClick={onVerPlan}>Ver el plan →</button>
        </div>
        {plan > 0 && <div className="ah-bar ah-bar-lg"><span style={{ width: `${pct}%`, background: '#6f8256' }} /></div>}
        {lineas.length === 0 && fueraPlan.length === 0 ? (
          <p className="ah-empty">Nada planeado ni registrado hoy todavía.</p>
        ) : (
          <ul className="ah-lines">
            {lineas.slice().sort((a, b) => (Number(a.done) - Number(b.done)) || ((a.slots[0]?.start ?? 9999) - (b.slots[0]?.start ?? 9999))).map(l => {
              const p2 = l.min > 0 ? Math.min(100, (l.real / l.min) * 100) : (l.real > 0 ? 100 : 0)
              const over = l.min > 0 && l.real > l.min * 1.1
              const estado = l.done ? '✓ hecha' : l.running ? '▶ en curso' : l.real <= 0 ? (l.slots[0] ? clock(l.slots[0].start) : 'sin hora') : over ? `+${hm(l.real - l.min)}` : `faltan ${hm(Math.max(0, l.min - l.real))}`
              return (
                <li key={l.key} className={l.done ? 'is-done' : undefined}>
                  <span className="pres-dot" style={{ background: l.color }} aria-hidden />
                  <div className="ah-line-main">
                    <button type="button" className="ah-line-name" onClick={() => onOpenLinea(l)} title={l.name}>{l.name}</button>
                    <div className="ah-line-bar" title={`${hm(l.real)} de ${hm(l.min)}`}><span style={{ width: `${p2}%`, background: over ? '#b4653a' : '#6f8256' }} /></div>
                  </div>
                  <span className="ah-line-num">{hm(l.real)}<em> / {hm(l.min)}</em></span>
                  <span className="ah-line-st" data-st={l.done ? 'ok' : l.running ? 'run' : over ? 'over' : 'p'}>{estado}</span>
                  {!l.done && !l.running && !sesion && <button type="button" className="ah-mini" onClick={() => onStartLinea(l)} title="Empezar" aria-label={`Empezar ${l.name}`}>▶</button>}
                </li>
              )
            })}
            {fueraPlan.length > 0 && (
              <li className="ah-fuera">
                <span>Fuera del plan:</span> {fueraPlan.slice(0, 4).map(f => `${f.name} ${hm(f.min)}`).join(' · ')}{fueraPlan.length > 4 ? ` · +${fueraPlan.length - 4}` : ''}
              </li>
            )}
          </ul>
        )}
        {hechas > 0 && <span className="ah-meta">{hechas} hecha{hechas === 1 ? '' : 's'} hoy</span>}
      </section>

      {manana && (
        <section className="ah-manana t-card" aria-label="Mañana">
          <div>
            <span className="ah-lbl">Mañana</span>
            <span className="ah-manana-txt">{manana.armado ? <>Ya está armado: <b>{manana.n} bloques · {hm(manana.min)}</b>. Revísalo antes de dormir.</> : manana.tareas > 0 ? <>{manana.tareas} cosas planeadas y aún sin presupuesto.</> : <>Nada planeado todavía.</>}</span>
          </div>
          <button type="button" className={manana.armado ? 'ah-b' : 'ah-b ah-b-main'} onClick={onPlanManana}>{manana.armado ? 'Ver mañana →' : '✨ Armar mañana'}</button>
        </section>
      )}
    </div>
  )
}

/* ── Cronómetro olvidado ─────────────────────────────────────────────── */

const pad = (n: number) => String(n).padStart(2, '0')
const localInput = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` }

export function GuardiaSesion({ name, elapsed, startedAt, planned, onSigo, onTermineA, onDescartar }: {
  name: string; elapsed: number; startedAt: number; planned: number
  onSigo: () => void; onTermineA: (endMs: number) => void; onDescartar: () => void
}) {
  const sugerido = startedAt + Math.max(15, planned > 0 ? planned : 60) * 60000
  const [fin, setFin] = useState(() => localInput(Math.min(Date.now(), sugerido)))
  useEffect(() => { setFin(localInput(Math.min(Date.now(), sugerido))) }, [startedAt]) // eslint-disable-line react-hooks/exhaustive-deps
  const finMs = new Date(fin).getTime()
  const valido = Number.isFinite(finMs) && finMs > startedAt && finMs <= Date.now() + 60000
  return (
    <div className="guardia t-card" role="alert">
      <span className="guardia-ico" aria-hidden>⏱</span>
      <div className="guardia-txt">
        <b>¿Sigues en «{name}»?</b>
        <span>El cronómetro lleva {hm(elapsed)}{planned > 0 ? ` (planeaste ${hm(planned)})` : ''}. Si se te olvidó pararlo, dime a qué hora terminaste y registro sólo eso.</span>
      </div>
      <div className="guardia-acts">
        <button type="button" className="ah-b" onClick={onSigo}>Sigo aquí</button>
        <label className="guardia-fin">Terminé
          <input type="datetime-local" value={fin} onChange={e => setFin(e.target.value)} max={localInput(Date.now())} />
        </label>
        <button type="button" className="ah-b ah-b-main" disabled={!valido} onClick={() => onTermineA(finMs)}>Registrar hasta ahí</button>
        <button type="button" className="pres-btn-txt" onClick={onDescartar}>Descartar</button>
      </div>
    </div>
  )
}

/* ── Registros de más de 10h ─────────────────────────────────────────── */

export function RegistrosSospechosos({ rows, onFix }: { rows: { idx: number; date: string; name: string; dur: number }[]; onFix: (idx: number) => void }) {
  const [abierto, setAbierto] = useState(false)
  if (!rows.length) return null
  const fecha = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }) }
  return (
    <div className="sosp t-card">
      <button type="button" className="sosp-head" onClick={() => setAbierto(v => !v)} aria-expanded={abierto}>
        <span>⚠ {rows.length} registro{rows.length === 1 ? '' : 's'} de más de 10h seguidas: parecen cronómetros olvidados e inflan tus totales.</span>
        <span className="sosp-ver">{abierto ? 'Ocultar' : 'Revisar'}</span>
      </button>
      {abierto && (
        <ul className="sosp-list">
          {rows.slice(0, 8).map(r => (
            <li key={r.idx}>
              <span className="sosp-f">{fecha(r.date)}</span>
              <span className="sosp-n">{r.name}</span>
              <b>{hm(r.dur)}</b>
              <button type="button" className="ah-b" onClick={() => onFix(r.idx)}>Corregir</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export const PRES_CSS = `
.pres { display: flex; flex-direction: column; gap: 14px; background: #faf7f1; border: 1px solid #e7dfd2; border-radius: 24px; padding: 22px 24px; }
.pres-head { display: flex; gap: 18px; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; }
.pres-head-txt { display: flex; flex-direction: column; gap: 6px; min-width: 0; flex: 1 1 420px; }
.pres-lbl, .ah-lbl { font-size: 11.5px; letter-spacing: .12em; text-transform: uppercase; color: #a49b90; font-weight: 600; }
.pres-big { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.pres-num { font-size: 40px; line-height: 1; color: #1c1a17; font-variant-numeric: tabular-nums; }
.pres-de { font-size: 15px; color: #6b645b; }
.pres-de b { color: #1c1a17; font-weight: 600; }
.pres-pill { font-size: 12.5px; font-weight: 600; border-radius: 999px; padding: 4px 11px; border: 1px solid; }
.pres-pill[data-tono=verde] { color: #4f6238; background: #eef1e7; border-color: #cfe0c4; }
.pres-pill[data-tono=rojo] { color: #8a3c2a; background: #f6e3dd; border-color: #e8cabf; }
.pres-nota { font-size: 13px; color: #8b8379; line-height: 1.5; }
.pres-nota b { color: #4c4741; font-weight: 600; }
.pres-head-acts { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
.pres-btn-main { border: none; background: #1c1a17; color: #faf7f1; border-radius: 14px; padding: 13px 20px; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap; box-shadow: 0 6px 18px -8px rgba(28,26,23,.55); transition: transform .12s, box-shadow .12s; font-family: inherit; }
.pres-btn-main:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 10px 22px -10px rgba(28,26,23,.6); }
.pres-btn-main:disabled { opacity: .45; cursor: default; }
.pres-btn-txt { border: none; background: transparent; color: #8a4b28; font-size: 12.5px; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; padding: 2px 0; font-family: inherit; }
.pres-bar-wrap { position: relative; padding: 4px 0 2px; }
.pres-bar { position: relative; display: flex; height: 16px; border-radius: 999px; overflow: hidden; background: repeating-linear-gradient(-45deg, #efe8dc, #efe8dc 6px, #f6f1e8 6px, #f6f1e8 12px); box-shadow: inset 0 0 0 1px #e7dfd2; }
.pres-bar > span { height: 100%; border-right: 2px solid #faf7f1; min-width: 3px; }
.pres-bar > span:last-child { border-right: none; }
.pres-bar-over { position: absolute; top: 0; bottom: 0; width: 2px; background: #8a3c2a; border: none !important; min-width: 0 !important; }
.pres-bar-cap { position: absolute; top: -2px; bottom: -4px; width: 0; border-left: 2px dashed #8b8379; }
.pres-fijos { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 12.5px; color: #6b645b; }
.pres-fijos-lbl { font-size: 11px; letter-spacing: .1em; text-transform: uppercase; color: #a49b90; font-weight: 600; margin-right: 2px; }
.pres-fijo { border: 1px solid #e7dfd2; background: #f5efe4; border-radius: 999px; padding: 3px 10px; white-space: nowrap; }
.pres-fijo[data-kind=junta] { background: #eaf0f7; border-color: #c9d7e8; color: #2E5A9E; }
.pres-fijo b { font-weight: 600; font-variant-numeric: tabular-nums; }
.pres-lines { list-style: none; margin: 0; padding: 0; columns: 2; column-gap: 14px; }
.pres-line { position: relative; display: flex; align-items: flex-start; gap: 10px; padding: 11px 12px; border-radius: 16px; background: #fff; border: 1px solid #eee6da; min-width: 0; break-inside: avoid; margin-bottom: 8px; }
.pres-line.is-done { background: #f7f4ee; }
.pres-line.is-done .pres-name { color: #8b8379; }
.pres-line.is-run { border-color: #b6cbab; box-shadow: 0 0 0 3px rgba(111,130,86,.12); }
.pres-dot { width: 10px; height: 10px; border-radius: 999px; flex-shrink: 0; margin-top: 5px; }
.pres-orden { width: 22px; height: 22px; border-radius: 999px; border: 2px solid; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; font-size: 11.5px; font-weight: 700; font-variant-numeric: tabular-nums; background: #fff; margin-top: 0; }
.pres-liga { color: #8a4b28; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
.pres-when em[data-ojo] { color: #b4653a; }
.pres-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.pres-r1 { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; min-width: 0; }
.pres-name { border: none; background: transparent; padding: 0; text-align: left; font: inherit; font-size: 14.5px; font-weight: 600; color: #1c1a17; cursor: pointer; line-height: 1.3; min-width: 0; overflow-wrap: anywhere; }
.pres-name:hover { color: #8a4b28; }
.pres-chip { font-size: 11px; font-weight: 600; border-radius: 999px; padding: 1px 8px; white-space: nowrap; }
.pres-chip[data-tono=rojo] { color: #8a3c2a; background: #f6e3dd; }
.pres-chip[data-tono=oro] { color: #8a5a1c; background: #f6ecd9; }
.pres-chip[data-tono=gris] { color: #6b645b; background: #f1ebe1; }
.pres-r2 { display: flex; gap: 6px; flex-wrap: wrap; font-size: 12.5px; color: #8b8379; line-height: 1.4; }
.pres-sub { color: #a49b90; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
.pres-when { color: #4c4741; font-weight: 500; font-variant-numeric: tabular-nums; }
.pres-when em { font-style: normal; color: #6f8256; font-weight: 500; }
.pres-sinhora { color: #b4653a; font-weight: 600; }
.pres-side { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; flex-shrink: 0; }
.pres-min { font-size: 14px; font-weight: 600; color: #4c4741; font-variant-numeric: tabular-nums; padding: 5px 2px; }
.pres-step { display: inline-flex; align-items: center; border: 1px solid #e2d9cb; border-radius: 999px; background: #faf7f1; overflow: hidden; }
.pres-step button { border: none; background: transparent; width: 28px; height: 28px; font-size: 16px; color: #6b645b; cursor: pointer; font-family: inherit; }
.pres-step button:hover:not(:disabled) { background: #f1e7da; color: #1c1a17; }
.pres-step button:disabled { opacity: .3; cursor: default; }
.pres-step span { min-width: 58px; text-align: center; font-size: 13px; font-weight: 600; color: #1c1a17; font-variant-numeric: tabular-nums; }
.pres-acts { display: flex; gap: 4px; }
.pres-acts button, .ah-mini { border: 1px solid #e7dfd2; background: #faf7f1; border-radius: 8px; min-width: 28px; height: 26px; padding: 0 7px; font-size: 12.5px; color: #6b645b; cursor: pointer; font-family: inherit; }
.pres-acts button:hover, .ah-mini:hover { border-color: #b4653a; color: #8a4b28; }
.pres-fuente { position: absolute; right: 12px; bottom: -8px; font-size: 10px; color: #a49b90; background: #fff; padding: 0 5px; border-radius: 6px; opacity: 0; transition: opacity .15s; pointer-events: none; }
.pres-line:hover .pres-fuente { opacity: 1; }
.pres-prog { display: flex; align-items: center; gap: 8px; margin-top: 4px; }
.pres-prog-bar { flex: 1; max-width: 220px; height: 6px; border-radius: 999px; background: #ece5d9; overflow: hidden; }
.pres-prog-bar span { display: block; height: 100%; border-radius: 999px; }
.pres-run { animation: presPulse 1.6s ease-in-out infinite; }
@keyframes presPulse { 50% { opacity: .55; } }
.pres-prog-txt { font-size: 11.5px; color: #6b645b; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pres-vacio { display: flex; flex-direction: column; gap: 4px; padding: 14px 4px; color: #8b8379; font-size: 13.5px; }
.pres-hint, .pres-warn { margin: 0; font-size: 13px; line-height: 1.5; border-radius: 12px; padding: 10px 14px; }
.pres-hint { color: #6b645b; background: #f5efe4; }
.pres-warn { color: #8a3c2a; background: #f8ebe6; border: 1px solid #ecd2c8; }
.pres-sintiempo { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 12.5px; color: #a49b90; }
.pres-sintiempo button { border: 1px dashed #d6ccbd; background: transparent; border-radius: 999px; padding: 3px 10px; font-size: 12.5px; color: #6b645b; cursor: pointer; font-family: inherit; }
.pres-sug { border-top: 1px solid #eee6da; padding-top: 10px; display: flex; flex-direction: column; gap: 8px; }
.pres-sug-head { display: flex; justify-content: space-between; align-items: center; border: none; background: transparent; padding: 2px 0; font: inherit; font-size: 13.5px; font-weight: 600; color: #8a4b28; cursor: pointer; text-align: left; }
.pres-sug-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 6px 14px; }
.pres-sug-list li { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 12px; border: 1px dashed #e2d9cb; min-width: 0; }
.pres-sug-name { font-size: 13.5px; font-weight: 500; color: #1c1a17; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pres-add { border: 1px solid #e6cfa4; background: #f7ece2; color: #8a4b28; border-radius: 999px; padding: 5px 11px; font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap; font-family: inherit; }
/* Vista Hoy */
.ah-grid { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 18px; align-items: stretch; width: 100%; }
.ah-card { display: flex; flex-direction: column; gap: 10px; background: #faf7f1; border: 1px solid #e7dfd2; border-radius: 24px; padding: 22px 24px; min-width: 0; }
.ah-card:first-child { background: linear-gradient(150deg, #fbf4ea 0%, #f3e6d5 100%); border-color: #e6cfa4; }
.ah-name { font-size: 30px; line-height: 1.12; color: #1c1a17; display: flex; align-items: baseline; gap: 10px; overflow-wrap: anywhere; }
.ah-dot { width: 12px; height: 12px; border-radius: 999px; display: inline-block; flex-shrink: 0; transform: translateY(-3px); }
.ah-meta { font-size: 13.5px; color: #6b645b; line-height: 1.45; }
.ah-time { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; font-size: 13.5px; color: #6b645b; }
.ah-clock { font-size: 46px; line-height: 1; color: #1c1a17; font-variant-numeric: tabular-nums; }
.ah-bar { height: 8px; border-radius: 999px; background: #ebe2d4; overflow: hidden; }
.ah-bar span { display: block; height: 100%; border-radius: 999px; transition: width .4s; }
.ah-bar-lg { height: 10px; }
.ah-btns { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
.ah-b { border: 1px solid #e2d9cb; background: #faf7f1; color: #4c4741; border-radius: 12px; padding: 9px 14px; font-size: 13.5px; font-weight: 500; cursor: pointer; white-space: nowrap; font-family: inherit; }
.ah-b:hover:not(:disabled) { border-color: #b4653a; color: #8a4b28; }
.ah-b:disabled { opacity: .45; cursor: default; }
.ah-b-main { background: #1c1a17; color: #faf7f1; border-color: #1c1a17; font-weight: 600; }
.ah-b-main:hover:not(:disabled) { background: #33302b; color: #fff; border-color: #33302b; }
.ah-quick { display: flex; gap: 8px; margin-top: auto; padding-top: 8px; }
.ah-quick input { flex: 1; min-width: 0; border: 1px solid #e2d9cb; background: #fff; border-radius: 12px; padding: 10px 12px; font-size: 14px; outline: none; }
.ah-quick input:focus { border-color: #b4653a; }
.ah-quick button { border: none; background: #1c1a17; color: #faf7f1; border-radius: 12px; width: 44px; font-size: 14px; cursor: pointer; }
.ah-link { align-self: flex-start; border: none; background: transparent; padding: 0; color: #8a4b28; font-size: 13px; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; font-family: inherit; }
.ah-plan-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
.ah-plan-big { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; font-size: 14px; color: #6b645b; }
.ah-plan-big > span:first-child { font-size: 40px; line-height: 1; color: #1c1a17; font-variant-numeric: tabular-nums; }
.ah-plan-big b { color: #1c1a17; font-weight: 600; }
.ah-empty { margin: 0; font-size: 13.5px; color: #a49b90; }
.ah-lines { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.ah-lines li { display: grid; grid-template-columns: 10px minmax(0, 1fr) auto 64px 28px; align-items: center; gap: 10px; padding: 8px 4px; border-bottom: 1px solid #f0e9de; font-size: 13.5px; }
.ah-line-main { min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.ah-lines li:last-child { border-bottom: none; }
.ah-lines li .pres-dot { margin-top: 0; }
.ah-lines li.is-done .ah-line-name { color: #8b8379; text-decoration: line-through; text-decoration-color: #cfc5b6; }
.ah-line-name { border: none; background: transparent; padding: 0; font: inherit; text-align: left; color: #1c1a17; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
.ah-perdidos { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-size: 13px; color: #8a3c2a; background: rgba(246,227,221,.7); border: 1px solid #ecd2c8; border-radius: 12px; padding: 8px 12px; }
.ah-perdidos button { border: none; background: transparent; color: #8a4b28; font-weight: 600; font-size: 13px; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; font-family: inherit; padding: 0; }
.ah-despues { display: flex; flex-direction: column; gap: 4px; padding-top: 10px; border-top: 1px solid rgba(214,196,170,.6); margin-top: 4px; }
.ah-desp { display: grid; grid-template-columns: 44px 10px minmax(0, 1fr) auto; align-items: center; gap: 8px; border: none; background: transparent; padding: 6px 4px; border-radius: 10px; cursor: pointer; font: inherit; text-align: left; color: #4c4741; }
.ah-desp:hover { background: rgba(255,255,255,.55); }
.ah-desp .pres-dot { margin-top: 0; }
.ah-desp-h { font-size: 12.5px; font-weight: 600; color: #8a4b28; font-variant-numeric: tabular-nums; }
.ah-desp-n { font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ah-desp-d { font-size: 12px; color: #a49b90; font-variant-numeric: tabular-nums; }
.ah-line-name:hover { color: #8a4b28; }
.ah-line-bar { height: 4px; border-radius: 999px; background: #ece5d9; overflow: hidden; max-width: 260px; }
.ah-line-bar span { display: block; height: 100%; border-radius: 999px; }
.ah-line-num { font-variant-numeric: tabular-nums; color: #1c1a17; font-weight: 600; white-space: nowrap; text-align: right; }
.ah-line-num em { font-style: normal; color: #a49b90; font-weight: 400; }
.ah-line-st { font-size: 12px; white-space: nowrap; color: #8b8379; text-align: right; }
.ah-line-st[data-st=ok] { color: #4f6238; font-weight: 600; }
.ah-line-st[data-st=run] { color: #6f8256; font-weight: 600; }
.ah-line-st[data-st=over] { color: #b4653a; font-weight: 600; }
.ah-lines li.ah-fuera { display: block; font-size: 12.5px; color: #8b8379; padding-top: 10px; }
.ah-fuera span { font-weight: 600; color: #6b645b; }
.ah-manana { grid-column: 1 / -1; display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; background: #f1ece3; border: 1px solid #e2d9cb; border-radius: 20px; padding: 14px 20px; }
.ah-manana > div { display: flex; flex-direction: column; gap: 3px; }
.ah-manana-txt { font-size: 14px; color: #4c4741; }
.ah-manana-txt b { font-weight: 600; }
/* Cronómetro olvidado y registros raros */
.guardia { width: 100%; max-width: 1180px; display: flex; align-items: center; gap: 14px; flex-wrap: wrap; background: #fbeee4; border: 1px solid #e8c6ad; border-radius: 18px; padding: 14px 18px; margin-bottom: 16px; box-sizing: border-box; }
.guardia-ico { font-size: 22px; }
.guardia-txt { display: flex; flex-direction: column; gap: 3px; flex: 1 1 320px; font-size: 13.5px; color: #6b4a33; line-height: 1.45; }
.guardia-txt b { color: #1c1a17; font-size: 15px; }
.guardia-acts { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.guardia-fin { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: #6b4a33; }
.guardia-fin input { border: 1px solid #e2d9cb; border-radius: 10px; padding: 6px 8px; background: #fff; font-size: 13px; }
.sosp { width: 100%; max-width: 1180px; background: #fbf3e9; border: 1px solid #ecd9c0; border-radius: 18px; padding: 10px 16px; margin-bottom: 16px; box-sizing: border-box; }
.sosp-head { width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 12px; border: none; background: transparent; padding: 4px 0; font: inherit; font-size: 13.5px; color: #6b4a33; cursor: pointer; text-align: left; }
.sosp-ver { color: #8a4b28; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; white-space: nowrap; }
.sosp-list { list-style: none; margin: 8px 0 4px; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.sosp-list li { display: flex; align-items: center; gap: 12px; font-size: 13.5px; color: #4c4741; }
.sosp-f { width: 92px; color: #a49b90; flex-shrink: 0; }
.sosp-n { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (max-width: 980px) {
  .ah-grid { grid-template-columns: 1fr; }
  .pres-lines { columns: 1; }
  .pres-sug-list { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .pres { padding: 16px !important; border-radius: 20px !important; gap: 12px; }
  .pres-num { font-size: 34px; }
  .pres-head-acts { width: 100%; align-items: stretch; }
  .pres-btn-main { width: 100%; }
  .pres-line { flex-wrap: wrap; }
  .pres-side { flex-direction: row; align-items: center; width: 100%; justify-content: space-between; padding-left: 20px; }
  .pres-fijos { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch; padding-bottom: 2px; }
  .pres-fijos::-webkit-scrollbar { display: none; }
  .ah-card { padding: 18px !important; border-radius: 20px !important; }
  .ah-name { font-size: 25px; }
  .ah-lines li { grid-template-columns: 10px minmax(0, 1fr) auto 28px; row-gap: 2px; }
  .ah-lines li .ah-line-st { grid-column: 2 / 4; grid-row: 2; text-align: left; }
  .ah-lines li .ah-mini { grid-column: 4; grid-row: 1; }
  .guardia-acts { width: 100%; }
}
`
