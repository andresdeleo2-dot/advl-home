'use client'

import { Suspense, lazy, useEffect, useMemo, useState, type ComponentType, type DragEvent } from 'react'
import type { Epica, EpicaTask } from '@/lib/supabase'
import { useEpicas } from '@/components/epicas/useEpicas'
import { AvisoFlotante } from '@/components/epicas/ui'
import { ARCHIVED, addDays, clone, completeRecurring, todayISO, uid } from '@/components/epicas/core'
import { enOrden, mover, ordenAlFinal, reordenarSubconjunto } from '@/lib/ordenTareas'
import { parcheAgendar, parcheQuitar, rangoPrio } from '@/lib/planTarea'
import { markWaitSince } from '@/lib/waiting'
import { EPICA_ENGRANA, fecha } from '@/lib/engrana'

/* Las tareas de la épica Engrana, con todo a la mano: filtros, grupos, orden y arrastrar.
   Los datos y el guardado son los de Épicas (useEpicas.patchEpic): lo que se cambia aquí se ve allá y al revés,
   con su mismo «Deshacer» y su aviso de choque entre pestañas. La ficha también es la de Épicas. */

type FichaProps = { initialEpics: Epica[]; ficha: { eId: string; tid: string; onClose: (escrituras?: Promise<unknown>) => void } }
const Ficha = lazy<ComponentType<FichaProps>>(() => import('@/components/epicas/FichaSuelta').then(m => ({ default: m.default as unknown as ComponentType<FichaProps> })))

type Agrupar = 'frente' | 'estado' | 'prioridad' | 'fecha' | 'nada'
type Orden = 'manual' | 'fecha' | 'prioridad' | 'nombre'
type Filtros = { vista: 'lista' | 'columnas'; agrupar: Agrupar; orden: Orden; frentes: string[]; iniciativa: string; estado: string; prioridad: string; cuando: string; hechas: boolean }
const BASE: Filtros = { vista: 'lista', agrupar: 'frente', orden: 'manual', frentes: [], iniciativa: '', estado: '', prioridad: '', cuando: '', hechas: false }
const CLAVE = 'engrana.tareas.v1'

const ESTADOS = ['Por hacer', 'En curso', 'Esperando', 'Terminada']
const PRIOS: [string, string][] = [['alta', 'Alta'], ['media', 'Media'], ['baja', 'Baja']]
const CUANDO: [string, string][] = [['atrasada', 'Atrasadas'], ['hoy', 'Hoy'], ['semana', 'Próximos 7 días'], ['despues', 'Después'], ['sin', 'Sin fecha']]

type Grupo = { id: string; t: string; nota?: string; tareas: EpicaTask[]; soltar: boolean }

const cuandoDe = (t: EpicaTask, hoy: string) => (!t.plan ? 'sin' : t.plan < hoy ? 'atrasada' : t.plan === hoy ? 'hoy' : t.plan <= addDays(hoy, 7) ? 'semana' : 'despues')
const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Cambia el estado con las mismas reglas que Épicas: una que se repite se reprograma en vez de terminarse. */
function conEstado(t: EpicaTask, v: string, sigOrden: (d: string) => number): EpicaTask {
  if (v === t.status) return t
  if (v === 'Terminada') return t.repeat ? completeRecurring(t, todayISO(), sigOrden) : { ...t, planPrev: t.status, status: v, doneAt: t.doneAt || todayISO() }
  const n = { ...t, status: v }
  delete n.doneAt; delete n.planPrev
  return n
}

export default function Tareas({ abrir, frente, onAbierta, onCambio }: { abrir: string | null; frente: string | null; onAbierta: () => void; onCambio: () => void }) {
  const [, setFeatured] = useState<string | null>(null)
  const datos = useEpicas({ initialEpics: SIN_EPICAS, setFeaturedId: setFeatured })
  const { epics, loadError, loadEpics, patchEpic, snapshot, undoToast, toast, setToast, modalOpenRef, planHistReady } = datos
  const [f, setF] = useState<Filtros>(BASE)
  const [q, setQ] = useState('')
  const [nueva, setNueva] = useState('')
  const [ficha, setFicha] = useState<string | null>(null)
  const [masFiltros, setMasFiltros] = useState(false)
  const [arrastra, setArrastra] = useState<string | null>(null)
  const [sobre, setSobre] = useState<string | null>(null)
  const hoy = todayISO()

  useEffect(() => { try { const g = JSON.parse(localStorage.getItem(CLAVE) || 'null'); if (g) setF({ ...BASE, ...g }) } catch { /* sin almacenamiento */ } }, [])
  const poner = (c: Partial<Filtros>) => setF(prev => { const n = { ...prev, ...c }; try { localStorage.setItem(CLAVE, JSON.stringify(n)) } catch { /* igual */ } return n })
  // Desde el Resumen: abrir una tarea o ver un solo frente.
  useEffect(() => { if (frente !== null) { setF({ ...BASE, frentes: [frente] }); setQ('') } }, [frente])
  const ep = epics.find(e => e.id === EPICA_ENGRANA)
  useEffect(() => { if (abrir && ep) { setFicha(abrir); onAbierta() } }, [abrir, ep, onAbierta])
  useEffect(() => { modalOpenRef.current = !!ficha }, [ficha, modalOpenRef])

  const feats = useMemo(() => ep?.features || [], [ep])
  const inis = useMemo(() => feats.flatMap(x => (x.iniciativas || []).map(i => ({ id: i.id, t: i.nombre, frente: x.id }))), [feats])
  const todas = useMemo(() => enOrden((ep?.tasks || []).filter(t => t.status !== ARCHIVED)), [ep])
  const nombreFrente = (id?: string) => feats.find(x => x.id === id)?.t || 'Sin frente'

  const pasa = (t: EpicaTask, sinFrente = false) =>
    (f.hechas || f.estado === 'Terminada' || t.status !== 'Terminada') &&
    (sinFrente || !f.frentes.length || f.frentes.includes(t.featureId || '')) &&
    (!f.iniciativa || t.iniciativaId === f.iniciativa) && (!f.estado || t.status === f.estado) &&
    (!f.prioridad || (t.priority || '') === f.prioridad) && (!f.cuando || cuandoDe(t, hoy) === f.cuando) &&
    (!q.trim() || normal(q).split(/\s+/).filter(Boolean).every(p => normal(`${t.t} ${t.resumen || ''} ${t.personaNombre || ''} ${(t.subtasks || []).map(s => s.t).join(' ')}`).includes(p)))
  const vistas = todas.filter(t => pasa(t))
  if (f.orden !== 'manual') vistas.sort((a, b) =>
    f.orden === 'fecha' ? (a.plan || '9999').localeCompare(b.plan || '9999') || rangoPrio(a.priority) - rangoPrio(b.priority)
      : f.orden === 'prioridad' ? rangoPrio(a.priority) - rangoPrio(b.priority) || (a.plan || '9999').localeCompare(b.plan || '9999')
        : a.t.localeCompare(b.t, 'es'))

  const armar = (defs: { id: string; t: string; nota?: string; soltar?: boolean }[], de: (t: EpicaTask) => string): Grupo[] =>
    defs.map(g => ({ ...g, soltar: g.soltar !== false, tareas: vistas.filter(t => de(t) === g.id) }))
  const grupos: Grupo[] = (
    f.agrupar === 'frente' ? armar([...feats.map(x => ({ id: x.id, t: x.t, nota: x.estado === 'en_pausa' ? 'en pausa' : undefined })), { id: '', t: 'Sin frente' }], t => (feats.some(x => x.id === t.featureId) ? t.featureId! : ''))
      : f.agrupar === 'estado' ? armar(ESTADOS.map(x => ({ id: x, t: x })), t => t.status)
        : f.agrupar === 'prioridad' ? armar([...PRIOS.map(([id, t]) => ({ id, t })), { id: '', t: 'Sin prioridad' }], t => t.priority || '')
          : f.agrupar === 'fecha' ? armar(CUANDO.map(([id, t]) => ({ id, t, soltar: id === 'hoy' || id === 'sin' })), t => cuandoDe(t, hoy))
            : [{ id: 'todo', t: '', tareas: vistas, soltar: true }]
  ).filter(g => g.tareas.length > 0 || (f.vista === 'columnas' && g.soltar && !(g.id === '' ) && !(g.id === 'Terminada' && !f.hechas) && !(f.agrupar === 'frente' && f.frentes.length > 0 && !f.frentes.includes(g.id))))

  /* ─── Guardar ─── */
  const sigOrden = (dia: string) => Math.max(0, ...epics.flatMap(e => e.tasks.filter(t => t.plan === dia).map(t => t.planOrder || 0))) + 1000
  const guardar = async (tasks: EpicaTask[], aviso?: string) => {
    const antes = snapshot([EPICA_ENGRANA])
    const p = patchEpic(EPICA_ENGRANA, { tasks })
    if (aviso) undoToast(aviso, antes)
    if (await p) onCambio()
  }
  const cambiar = (id: string, fn: (t: EpicaTask) => EpicaTask, aviso?: string) => { if (ep) guardar(clone(ep.tasks).map(t => (t.id === id ? fn(t) : t)), aviso) }
  const estado = (id: string, v: string) => {
    const t = todas.find(x => x.id === id); if (!t || t.status === v) return
    if ((t.status === 'Esperando') !== (v === 'Esperando')) markWaitSince(id, v === 'Esperando', hoy)
    cambiar(id, x => conEstado(x, v, sigOrden), v === 'Terminada' ? (t.repeat ? 'Hecha, vuelve en su siguiente fecha' : 'Tarea terminada') : `Pasó a ${v.toLowerCase()}`)
  }
  const agendar = (t: EpicaTask, dia: string) => ({ ...t, ...(dia
    ? parcheAgendar(t, dia, { hoy, planOrder: sigOrden(dia), prioPorDefecto: 'media', guardarHistorial: planHistReady.current })
    : parcheQuitar(t, { hoy, guardarHistorial: planHistReady.current })) } as EpicaTask)
  const ponerFecha = (id: string, dia: string) => cambiar(id, t => agendar(t, dia), dia ? `Agendada para ${dia === hoy ? 'hoy' : `el ${fecha(dia)}`}` : 'Sin fecha')
  // La iniciativa cuelga de un frente: al cambiar de frente se suelta la que ya no corresponde.
  const ponerFrente = (id: string, v: string) => cambiar(id, t => ({ ...t, featureId: v, iniciativaId: inis.some(i => i.id === t.iniciativaId && i.frente === v) ? t.iniciativaId : '' }), `Pasó a ${nombreFrente(v)}`)
  const ponerPrio = (id: string, v: string) => cambiar(id, t => ({ ...t, priority: (v || undefined) as EpicaTask['priority'] }))

  const acomodar = (g: Grupo, id: string, hacia: number) => {
    if (!ep) return
    const ids = g.tareas.map(t => t.id!), desde = ids.indexOf(id)
    if (desde < 0 || hacia < 0 || hacia >= ids.length || desde === hacia) return
    const orden = reordenarSubconjunto(ep.tasks.filter(t => t.status !== ARCHIVED), mover(ids, desde, hacia))
    if (orden.size) guardar(clone(ep.tasks).map(t => (t.id && orden.has(t.id) ? { ...t, orden: orden.get(t.id) } : t)), 'Orden cambiado')
  }
  /** Soltar una tarea: en su grupo la reacomoda; en otro, le cambia el frente, el estado, la prioridad o la fecha. */
  const soltar = (g: Grupo, antesDe: number | null) => {
    const id = arrastra; setArrastra(null); setSobre(null)
    if (!id) return
    const i = g.tareas.findIndex(t => t.id === id)
    if (i >= 0) { if (f.orden === 'manual' && antesDe !== null) acomodar(g, id, antesDe); return }
    if (!g.soltar) return
    if (f.agrupar === 'frente') ponerFrente(id, g.id)
    else if (f.agrupar === 'estado') estado(id, g.id)
    else if (f.agrupar === 'prioridad') ponerPrio(id, g.id)
    else if (f.agrupar === 'fecha') ponerFecha(id, g.id === 'hoy' ? hoy : '')
  }
  const crear = () => {
    const t = nueva.trim(); if (!t || !ep) return
    const ini = inis.find(i => i.id === f.iniciativa)
    const n: EpicaTask = { id: uid(), t, status: f.estado && f.estado !== 'Terminada' ? f.estado : 'Por hacer', due: '', note: '', links: [], createdAt: hoy, priority: (f.prioridad || 'media') as EpicaTask['priority'], featureId: ini?.frente || (f.frentes.length === 1 ? f.frentes[0] : '') || undefined, iniciativaId: ini?.id, orden: ordenAlFinal(ep.tasks.filter(x => x.status !== ARCHIVED)) }
    setNueva('')
    guardar([...clone(ep.tasks), n], `Agregada en ${nombreFrente(n.featureId)}`)
  }

  const conFiltro = f.frentes.length + (f.iniciativa ? 1 : 0) + (f.estado ? 1 : 0) + (f.prioridad ? 1 : 0) + (f.cuando ? 1 : 0) + (q.trim() ? 1 : 0)
  const limpiar = () => { setQ(''); poner({ frentes: [], iniciativa: '', estado: '', prioridad: '', cuando: '' }) }
  const cuenta = (id: string) => todas.filter(t => (t.featureId || '') === id && pasa(t, true)).length

  if (!ep) return <p className="eng-nota">{loadError ? <>No se pudieron cargar las tareas. <button type="button" className="eng-liga" onClick={() => loadEpics()}>Reintentar</button></> : 'Cargando tareas…'}</p>

  return (
    <section className="eng-sec eng-tareas" aria-label="Tareas de Engrana">
      <div className="et-barra">
        <input type="search" className="et-buscar" placeholder="Buscar tarea" aria-label="Buscar tarea" value={q} onChange={e => setQ(e.target.value)} />
        <label className={masFiltros ? '' : 'et-plegado'}>Agrupar<select value={f.agrupar} onChange={e => poner({ agrupar: e.target.value as Agrupar })}><option value="frente">Por frente</option><option value="estado">Por estado</option><option value="prioridad">Por prioridad</option><option value="fecha">Por fecha</option><option value="nada">Sin grupos</option></select></label>
        <label className={masFiltros ? '' : 'et-plegado'}>Ordenar<select value={f.orden} onChange={e => poner({ orden: e.target.value as Orden })}><option value="manual">A mi gusto</option><option value="fecha">Por fecha</option><option value="prioridad">Por prioridad</option><option value="nombre">Por nombre</option></select></label>
        <div className="eng-filtros et-vista" role="group" aria-label="Forma de verlas">
          <button type="button" aria-pressed={f.vista === 'lista'} onClick={() => poner({ vista: 'lista' })}>Lista</button>
          <button type="button" aria-pressed={f.vista === 'columnas'} onClick={() => poner({ vista: 'columnas' })}>Columnas</button>
        </div>
      </div>

      <div className="eng-filtros et-frentes" role="group" aria-label="Frentes">
        <button type="button" aria-pressed={!f.frentes.length} onClick={() => poner({ frentes: [], iniciativa: '' })}>Todos {todas.filter(t => pasa(t, true)).length}</button>
        {[...feats.map(x => ({ id: x.id, t: x.t })), { id: '', t: 'Sin frente' }].map(x => {
          const n = cuenta(x.id), on = f.frentes.includes(x.id)
          return (n > 0 || on) && <button type="button" key={x.id || 'sin'} aria-pressed={on} onClick={() => poner({ frentes: on ? f.frentes.filter(y => y !== x.id) : [...f.frentes, x.id], iniciativa: '' })}>{x.t} {n}</button>
        })}
      </div>

      <button type="button" className="eng-liga et-mas" aria-expanded={masFiltros} onClick={() => setMasFiltros(v => !v)}>{masFiltros ? 'Ocultar filtros' : `Filtrar y ordenar${conFiltro ? ` (${conFiltro})` : ''}`}</button>
      <div className={`et-barra et-sub${masFiltros ? ' is-abierto' : ''}`}>
        {inis.length > 0 && <label>Iniciativa<select value={f.iniciativa} onChange={e => poner({ iniciativa: e.target.value })}><option value="">Todas</option>{inis.filter(i => !f.frentes.length || f.frentes.includes(i.frente)).map(i => <option key={i.id} value={i.id}>{i.t}</option>)}</select></label>}
        <label>Estado<select value={f.estado} onChange={e => poner({ estado: e.target.value })}><option value="">Todos</option>{ESTADOS.map(x => <option key={x}>{x}</option>)}</select></label>
        <label>Prioridad<select value={f.prioridad} onChange={e => poner({ prioridad: e.target.value })}><option value="">Todas</option>{PRIOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
        <label>Para cuándo<select value={f.cuando} onChange={e => poner({ cuando: e.target.value })}><option value="">Todas</option>{CUANDO.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
        <label className="et-hechas"><input type="checkbox" checked={f.hechas} onChange={e => poner({ hechas: e.target.checked })} />Ver terminadas</label>
        {conFiltro > 0 && <button type="button" className="eng-liga" onClick={limpiar}>Quitar filtros</button>}
      </div>

      <form className="et-nueva" onSubmit={e => { e.preventDefault(); crear() }}>
        <input value={nueva} onChange={e => setNueva(e.target.value)} placeholder={f.frentes.length === 1 ? `Nueva tarea en ${nombreFrente(f.frentes[0])}` : 'Nueva tarea'} aria-label="Nueva tarea" />
        <button className="eng-btn" disabled={!nueva.trim()}>Agregar</button>
      </form>

      {grupos.length === 0 && <p className="eng-nota">Ninguna tarea con esos filtros. {conFiltro > 0 && <button type="button" className="eng-liga" onClick={limpiar}>Quitar filtros</button>}</p>}

      <div className={f.vista === 'columnas' ? 'et-cols' : 'et-lista'}>
        {grupos.map(g => (
          <div key={g.id || 'sin'} className={`et-grupo${arrastra && sobre === `g:${g.id}` ? ' is-sobre' : ''}`}
            onDragOver={(e: DragEvent) => { if (arrastra && (g.soltar || g.tareas.some(t => t.id === arrastra))) { e.preventDefault(); setSobre(`g:${g.id}`) } }}
            onDrop={(e: DragEvent) => { e.preventDefault(); soltar(g, null) }}>
            {g.t && <h3>{g.t} <small>{g.tareas.length}{g.nota ? ` · ${g.nota}` : ''}</small></h3>}
            {g.tareas.map((t, i) => (
              <Fila key={t.id} t={t} hoy={hoy} cols={f.vista === 'columnas'} frentes={feats.map(x => ({ id: x.id, t: x.t }))} iniciativa={inis.find(x => x.id === t.iniciativaId)?.t}
                verFrente={f.agrupar !== 'frente'} marcada={arrastra !== null && arrastra !== t.id && sobre === t.id}
                subir={f.orden === 'manual' && i > 0 ? () => acomodar(g, t.id!, i - 1) : undefined} bajar={f.orden === 'manual' && i < g.tareas.length - 1 ? () => acomodar(g, t.id!, i + 1) : undefined}
                onAbrir={() => setFicha(t.id!)} onEstado={v => estado(t.id!, v)} onPrio={v => ponerPrio(t.id!, v)} onFecha={v => ponerFecha(t.id!, v)} onFrente={v => ponerFrente(t.id!, v)}
                onArrastrar={() => setArrastra(t.id!)} onFin={() => { setArrastra(null); setSobre(null) }}
                onSobre={e => { if (arrastra && (g.soltar || g.tareas.some(x => x.id === arrastra))) { e.preventDefault(); e.stopPropagation(); setSobre(t.id!) } }}
                onSoltar={e => { e.preventDefault(); e.stopPropagation(); soltar(g, i) }} />
            ))}
          </div>
        ))}
      </div>
      <p className="eng-nota">{f.orden === 'manual' ? 'Arrastra del ⠿ para acomodarlas.' : 'Para acomodarlas a mano, elige Ordenar: A mi gusto.'} {f.agrupar !== 'nada' && 'Si la sueltas en otro grupo, se cambia de grupo.'} Son las mismas tareas de <a href={`/epicas?e=${EPICA_ENGRANA}`}>Épicas</a>.</p>

      {ficha && (
        <Suspense fallback={null}>
          <Ficha key={ficha} initialEpics={epics} ficha={{ eId: EPICA_ENGRANA, tid: ficha, onClose: esc => { setFicha(null); Promise.resolve(esc).catch(() => {}).then(() => { loadEpics(); onCambio() }) } }} />
        </Suspense>
      )}
      {toast && <AvisoFlotante toast={toast} setToast={setToast} />}
    </section>
  )
}
const SIN_EPICAS: Epica[] = []

function Fila({ t, hoy, cols, frentes, iniciativa, verFrente, marcada, subir, bajar, onAbrir, onEstado, onPrio, onFecha, onFrente, onArrastrar, onFin, onSobre, onSoltar }: {
  t: EpicaTask; hoy: string; cols: boolean; frentes: { id: string; t: string }[]; iniciativa?: string; verFrente: boolean; marcada: boolean
  subir?: () => void; bajar?: () => void; onAbrir: () => void; onEstado: (v: string) => void; onPrio: (v: string) => void; onFecha: (v: string) => void; onFrente: (v: string) => void
  onArrastrar: () => void; onFin: () => void; onSobre: (e: DragEvent) => void; onSoltar: (e: DragEvent) => void
}) {
  const hecha = t.status === 'Terminada', subs = t.subtasks || []
  const frente = frentes.find(x => x.id === t.featureId)?.t
  const meta = [verFrente && cols && frente, iniciativa, subs.length > 0 && `${subs.filter(s => s.done).length} de ${subs.length} pasos`, t.personaNombre, t.due && !hecha && `vence el ${fecha(t.due)}`].filter(Boolean).join(' · ')
  return (
    <div className={`et-fila${hecha ? ' is-hecha' : ''}${marcada ? ' is-sobre' : ''}${cols ? ' is-col' : ''}`} onDragOver={onSobre} onDrop={onSoltar}>
      <span className="et-asa" draggable aria-hidden="true" title="Arrastrar" onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.id || ''); const fila = (e.currentTarget as HTMLElement).parentElement; if (fila) e.dataTransfer.setDragImage(fila, 12, 12); onArrastrar() }} onDragEnd={onFin}>⠿</span>
      <input type="checkbox" checked={hecha} aria-label={hecha ? `Reabrir ${t.t}` : `Terminar ${t.t}`} onChange={() => onEstado(hecha ? 'Por hacer' : 'Terminada')} />
      <button type="button" className="et-titulo" onClick={onAbrir}><span>{t.t}</span>{meta && <small>{meta}</small>}</button>
      <div className="et-campos">
        {verFrente && !cols && <select className="et-frente" aria-label="Frente" value={frente ? t.featureId : ''} onChange={e => onFrente(e.target.value)}><option value="">Sin frente</option>{frentes.map(x => <option key={x.id} value={x.id}>{x.t}</option>)}</select>}
        <select aria-label="Estado" value={t.status} data-v={t.status} onChange={e => onEstado(e.target.value)}>{ESTADOS.map(x => <option key={x}>{x}</option>)}</select>
        <select aria-label="Prioridad" value={t.priority || ''} data-v={t.priority || ''} onChange={e => onPrio(e.target.value)}>{!t.priority && <option value="">Prioridad</option>}{PRIOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
        <label className={`et-fecha${t.plan && t.plan < hoy && !hecha ? ' is-atras' : ''}${t.plan ? '' : ' is-vacia'}`}><span>{t.plan ? (t.plan === hoy ? 'Hoy' : fecha(t.plan)) : 'Fecha'}</span><input type="date" aria-label={`Para cuándo: ${t.t}`} value={t.plan || ''} onChange={e => onFecha(e.target.value)} onClick={e => { try { e.currentTarget.showPicker() } catch { /* navegador viejo: se escribe */ } }} /></label>
      </div>
      <span className="et-mover">
        <button type="button" aria-label={`Subir ${t.t}`} disabled={!subir} onClick={subir}>↑</button>
        <button type="button" aria-label={`Bajar ${t.t}`} disabled={!bajar} onClick={bajar}>↓</button>
      </span>
    </div>
  )
}
