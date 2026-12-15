'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import type { Epica, EpicaLink, EpicaTask } from '@/lib/supabase'
import { sameTask } from '@/lib/tareas'
import { clone, normalize } from './core'
import type { FichaEmbebida } from '../EpicasDashboard'

/* ─── Datos de Épicas: lo que comparten todas las vistas ───────────────────
   Las épicas, su carga y recarga, el único punto de escritura (patchEpic), el
   deshacer y los avisos. Salió de EpicasDashboard.tsx el 2026-12-03 tal cual
   (paso 2 de docs/plan-partir-epicas.md); las funciones de escritura ahora son
   estables (useCallback) porque sólo leen refs y setters. Las vistas que se
   separen después lo toman de EpicasCtx con useEpicasCtx(). */

export type Snap = { id: string; tasks: EpicaTask[] }

export function useEpicas({ initialEpics, ficha, setFeaturedId }: {
  initialEpics: Epica[]
  ficha?: FichaEmbebida
  setFeaturedId: Dispatch<SetStateAction<string | null>>
}) {
  const [epics, setEpics] = useState<Epica[]>(initialEpics.map(normalize))
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [toast, setToast] = useState<{ msg: string; error?: boolean; action?: { label: string; fn: () => void } } | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const epicsRef = useRef<Epica[]>(epics)
  const featLinksQ = useRef(new Map<string, { seq: number; pending: number; ok: EpicaLink[]; chain: Promise<void>; at: number }>())   // fila de guardados de links por feature
  const featLinksClock = useRef(0)   // tic por cada guardado de links (al salir y al volver): loadEpics no pisa los que se movieron durante su GET
  const planHistReady = useRef(false)   // true cuando la columna plan_hist existe (tras la migración)
  const ordenReady = useRef(false)       // true si la columna `orden` existe (lo dice el API); mismo patrón que plan_hist
  const remindReady = useRef(false)      // true si la columna remind_at existe (recordatorios)
  const comentariosReady = useRef(false) // true si la columna comentarios existe
  const resumenReady = useRef(false)     // true si la columna `resumen` existe (resumen de la tarea)
  const estMinReady = useRef(false)      // true si la columna est_min existe (estimado propio de horas por tarea)
  const dayPlansReady = useRef(false)    // true si la columna day_plans existe (sesiones por día)
  const waitingReady = useRef(false)     // true si la columna waiting_for existe ("qué esperas" de las tareas en espera)
  const waitingTaskReady = useRef(false) // true si la columna waiting_task_id existe (esperar a OTRA tarea, no sólo texto)
  const weekBudgetReady = useRef(false)  // true si la columna week_budget existe (presupuesto semanal por épica)
  const featuresReady = useRef(false)    // true si epicas.features + tareas.feature_id existen (Features dentro de la épica)
  const personaReady = useRef(false)     // true si la columna persona_id existe (tarea ligada a una persona de "Mi Vida")
  const blockedByReady = useRef(false)   // true si la columna blocked_by_task_id existe ("Depende de", en cualquier estado)
  const featuresTableReady = useRef(false)     // true si la tabla features (real) ya existe — sql/epicas-18-features.sql
  const objetivosTableReady = useRef(false)    // true si la tabla objetivos (real) ya existe — sql/epicas-19-objetivos.sql
  const iniciativasTableReady = useRef(false)  // true si la tabla iniciativas ya existe — sql/epicas-20-iniciativas.sql
  const iniciativaIdReady = useRef(false)      // true si tareas.iniciativa_id/responsable existen — sql/epicas-21-tarea-iniciativa.sql
  const modalOpenRef = useRef(false)     // hay un modal/editor abierto → no refrescar (no pisar una edición)
  const writeChain = useRef<Map<string, Promise<unknown>>>(new Map())  // cola de escrituras por épica (evita choques consigo misma)
  // Para que una recarga vieja no pise lo que acabas de guardar: cada GET lleva un número; si en lo que tardó hubo
  // (o hay) escrituras, su respuesta se tira y se vuelve a leer cuando terminan.
  const loadSeq = useRef(0)
  const writesPending = useRef(0)
  const writeEpoch = useRef(0)
  useEffect(() => { epicsRef.current = epics }, [epics])
  // refresca desde el server al montar (revalidate corto en el page)
  const loadEpics = useCallback((reintento = false) => {
    setLoading(true)
    const seq = ++loadSeq.current
    const epoch = writeEpoch.current
    const linksDesde = featLinksClock.current
    // Feature con guardado de links en vuelo o que se movió durante este GET: manda lo local (el GET pudo leer la BD antes).
    const conLinksLocales = (e: Epica): Epica => {
      const vivo = (fid: string) => { const q = featLinksQ.current.get(fid); return !!q && (q.pending > 0 || q.at > linksDesde) }
      if (!(e.features || []).some(f => vivo(f.id))) return e
      const local = epicsRef.current.find(x => x.id === e.id)?.features || []
      return { ...e, features: (e.features || []).map(f => {
        const lf = vivo(f.id) ? local.find(x => x.id === f.id) : undefined
        if (!lf) return f
        const { links: _srv, ...rest } = f; void _srv
        return lf.links?.length ? { ...rest, links: lf.links } : rest
      }) }
    }
    fetch('/api/epicas').then(r => r.json()).then(j => {
      if (!j.ok || !Array.isArray(j.data)) throw new Error(j.error || 'respuesta inválida')
      if (seq !== loadSeq.current) return   // ya salió otra lectura más nueva
      if (writesPending.current > 0 || writeEpoch.current !== epoch) {
        // Guardaste algo mientras se leía: esta foto puede ser de antes. Se relee al terminar las escrituras.
        if (!reintento) Promise.all([...writeChain.current.values()]).then(() => loadEpics(true))
        return
      }
      planHistReady.current = !!j.planHistReady
      ordenReady.current = !!j.ordenReady
      remindReady.current = !!j.remindReady
      comentariosReady.current = !!j.comentariosReady
      resumenReady.current = !!j.resumenReady
      estMinReady.current = !!j.estMinReady
      dayPlansReady.current = !!j.dayPlansReady
      waitingReady.current = !!j.waitingReady
      waitingTaskReady.current = !!j.waitingTaskReady
      weekBudgetReady.current = !!j.weekBudgetReady
      featuresReady.current = !!j.featuresReady
      personaReady.current = !!j.personaReady
      blockedByReady.current = !!j.blockedByReady
      featuresTableReady.current = !!j.featuresTableReady
      objetivosTableReady.current = !!j.objetivosTableReady
      iniciativasTableReady.current = !!j.iniciativasTableReady
      iniciativaIdReady.current = !!j.iniciativaIdReady
      // Ficha dentro del Roadmap: los datos ya vienen frescos del Roadmap (con lo que acabas de arrastrar). Esta
      // lectura sólo sirve para los «xReady»; reemplazarlos con ella mostraba la fecha vieja y el primer cambio chocaba.
      if (ficha && epicsRef.current.length) { setLoadError(null); return }
      {
        const raw = j.data as Epica[]
        const normed = raw.map(normalize).map(conLinksLocales)
        setEpics(normed)
        setFeaturedId(prev => (prev && normed.some(e => e.id === prev)) ? prev : (normed[0]?.id ?? null))
        // Persiste UNA vez la migración de rutinas legadas (days → weeks[semana actual]),
        // para que normalize no re-atribuya el progreso a la semana equivocada en futuras cargas.
        raw.forEach(e => {
          const ep = normed.find(n => n.id === e.id)
          if (!ep) return
          const body: Partial<Epica> = {}
          if ((e.routines || []).some(r => (!r.weeks || typeof r.weeks !== 'object') && Array.isArray(r.days) && r.days.some(Boolean))) body.routines = ep.routines
          // (Ya no migra KPIs viejos {v,l} aquí: desde sql/epicas-18/19-*.sql, kpis se arma en el
          // servidor a partir de la tabla objetivos vía rowToObjetivo, que siempre entrega la
          // forma nueva — y /api/epicas/[id] PATCH ya no acepta `kpis` en el body.)
          if (Object.keys(body).length) fetch(`/api/epicas/${e.id}`, {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
          }).catch(() => {})
        })
        setLoadError(null)
      }
    }).catch(() => {
      // Antes esto era `.catch(() => {})`: si Supabase fallaba se veían los datos rancios
      // del SSR sin ninguna señal. Ahora se avisa y se ofrece reintentar.
      setLoadError('No se pudieron cargar las épicas.')
    }).finally(() => { if (seq === loadSeq.current) setLoading(false) })
  }, [])
  useEffect(() => { loadEpics() }, [loadEpics])   // también en modo ficha: es lo que prende los «xReady» que deciden qué campos se guardan
  // Al volver a la pestaña de Épicas (tras editar en Tiempo u otra pestaña) se refresca solo,
  // salvo que haya un modal/editor abierto (para no pisar lo que estás editando). Mismo patrón que Tiempo.
  useEffect(() => {
    if (ficha) return   // en el Roadmap la ficha no se recarga sola (el Roadmap ya tiene sus datos)
    const can = () => document.visibilityState === 'visible' && !modalOpenRef.current
    // focus y visibilitychange llegan juntos al volver: una sola lectura.
    let t: ReturnType<typeof setTimeout> | null = null
    const onVis = () => { if (t) clearTimeout(t); t = setTimeout(() => { t = null; if (can()) loadEpics() }, 300) }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('focus', onVis)
    return () => { if (t) clearTimeout(t); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', onVis) }
  }, [loadEpics])
  const showToast = useCallback((msg: string, error?: boolean, action?: { label: string; fn: () => void }) => {
    setToast({ msg, error, action })
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), action ? 5000 : 2600)
  }, [])

  /* ─── Persistencia optimista ─────────────────────────────── */
  // `moved`: ids que salen de esta épica hacia otra. NO viajan en `remove`: el upsert de la destino ya
  // reasigna epica_id, y borrarlas aquí las perdía si el alta fallaba o chocaba (dos POST en paralelo).
  const patchEpic = useCallback(async (id: string, changes: Partial<Epica>, opts?: { moved?: ReadonlyArray<string | undefined> }): Promise<boolean> => {
    const movedOut = new Set(opts?.moved || [])
    // Revierte SOLO esta épica en caso de fallo (update funcional), para no pisar
    // los updates optimistas concurrentes de otras épicas del mismo tick (reorden multi-épica).
    const prevEpic = epicsRef.current.find(e => e.id === id)
    let { tasks: nextTasks } = changes
    const { tasks: _omit, ...epicFields } = changes; void _omit
    // Historial de días de plan: si el plan de una tarea cambió a otro día, guarda el
    // día viejo en planHist. Se hace aquí (punto único de escritura) para cubrir TODAS
    // las rutas de reprogramación: drag, posponer, editor, lote, etc. Sólo si la
    // columna plan_hist ya existe (gate), para no romper el guardado antes de migrar.
    if (nextTasks && planHistReady.current) {
      const beforePlan = new Map((prevEpic?.tasks || []).map(t => [t.id, t.plan || '']))
      nextTasks = nextTasks.map(t => {
        const prev = t.id ? beforePlan.get(t.id) : undefined
        if (prev && prev !== (t.plan || '')) {
          const hist = (t.planHist || []).filter(d => d !== prev)
          hist.push(prev)
          return { ...t, planHist: hist.slice(-40) }
        }
        return t
      })
      changes = { ...changes, tasks: nextTasks }
    }
    // Deshacer trae la foto de ANTES del cambio, con su sello viejo: si ese sello llega al estado, el server ve
    // la tarea como «cambiada en otra pestaña» y descarta el deshacer. Se queda siempre el sello más nuevo.
    if (nextTasks) {
      const sellos = new Map((prevEpic?.tasks || []).map(t => [t.id, t.updatedAt]))
      nextTasks = nextTasks.map(t => {
        const s = t.id ? sellos.get(t.id) : undefined
        return s && t.updatedAt && s > t.updatedAt ? { ...t, updatedAt: s } : t
      })
      changes = { ...changes, tasks: nextTasks }
    }
    setEpics(list => list.map(e => (e.id === id ? { ...e, ...changes } : e)))
    // Serializa la parte de RED por épica: la 2ª escritura espera a la 1ª (y a su sellado de
    // updated_at). Así dos ediciones rapidísimas a la misma tarea no chocan entre sí ni se
    // descartan; sin serializar, la 2ª mandaba un updated_at viejo y el server la rechazaba.
    const prevChain = writeChain.current.get(id) || Promise.resolve()
    writesPending.current++; writeEpoch.current++
    const run = (async () => {
      await prevChain.catch(() => {})
      // Campos de la épica (nombre, color, rutinas, links…)
      if (Object.keys(epicFields).length) {
        const r = await fetch(`/api/epicas/${id}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(epicFields),
        })
        const j = await r.json()
        if (!j.ok) throw new Error(j.error)
      }
      // Tareas: en vez de reescribir el array completo, se manda SÓLO el diff
      // (altas, cambios y bajas) contra el estado previo. Así dos pestañas no se
      // pisan y editar una tarea no toca a las demás.
      if (nextTasks) {
        const before = prevEpic?.tasks || []
        const beforeById = new Map(before.map(t => [t.id, t]))
        const afterById = new Map(nextTasks.map(t => [t.id, t]))
        // Sella cada tarea a enviar con el updated_at MÁS fresco conocido (tras la escritura
        // anterior ya encadenada), no el del snapshot del render → no choca consigo misma.
        const freshById = new Map((epicsRef.current.find(e => e.id === id)?.tasks || []).map(t => [t.id, t]))
        const create = nextTasks.filter(t => t.id && !beforeById.has(t.id))
        const update = nextTasks.filter(t => { const b = t.id ? beforeById.get(t.id) : null; return b && !sameTask(b, t) })
          .map(t => { const f = t.id ? freshById.get(t.id) : null; return f?.updatedAt ? { ...t, updatedAt: f.updatedAt } : t })
        const remove = before.filter(t => t.id && !afterById.has(t.id) && !movedOut.has(t.id)).map(t => t.id!)
        if (create.length || update.length || remove.length) {
          const r = await fetch('/api/tareas/sync', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ epicaId: id, create, update, remove }),
          })
          const j = await r.json()
          if (!j.ok) throw new Error(j.error)
          // Sella los updated_at frescos en memoria (estado + ref sincrónico para la próxima escritura)
          if (j.stamps && Object.keys(j.stamps).length) {
            const stamps = j.stamps as Record<string, string>
            const restamp = (t: EpicaTask) => (t.id && stamps[t.id]) ? { ...t, updatedAt: stamps[t.id] } : t
            setEpics(list => list.map(e => e.id !== id ? e : { ...e, tasks: e.tasks.map(restamp) }))
            epicsRef.current = epicsRef.current.map(e => e.id !== id ? e : { ...e, tasks: e.tasks.map(restamp) })
          }
          // El server limpió la iniciativa de tareas que no cuadraban con su feature: que la pantalla lo refleje
          if (Array.isArray(j.iniciativasLimpiadas) && j.iniciativasLimpiadas.length) {
            const lim = new Set<string>(j.iniciativasLimpiadas)
            const sinIni = (t: EpicaTask) => (t.id && lim.has(t.id) ? { ...t, iniciativaId: '' } : t)
            setEpics(list => list.map(e => e.id !== id ? e : { ...e, tasks: e.tasks.map(sinIni) }))
            epicsRef.current = epicsRef.current.map(e => e.id !== id ? e : { ...e, tasks: e.tasks.map(sinIni) })
          }
          // Choque con otra pestaña: avisa y recarga con lo más fresco de la BD
          if (j.conflicts && j.conflicts.length) {
            showToast('Esa tarea cambió en otra pestaña · recargando', true)
            loadEpics()
          }
        }
      }
    })()
    writeChain.current.set(id, run.catch(() => {}))
    run.catch(() => {}).finally(() => { writesPending.current = Math.max(0, writesPending.current - 1) })
    try {
      await run
      return true
    } catch {
      // Regresa SÓLO las claves de este cambio: la foto entera borraba features/links guardados mientras tanto.
      if (prevEpic) setEpics(list => list.map(e => {
        if (e.id !== id) return e
        const back: Record<string, unknown> = { ...e }
        for (const k of Object.keys(changes)) { const v = (prevEpic as unknown as Record<string, unknown>)[k]; if (v === undefined) delete back[k]; else back[k] = v }
        return back as unknown as Epica
      }))
      showToast('No se pudo guardar', true)
      return false
    }
  }, [])

  /* ─── Deshacer genérico ──────────────────────────────────────
     Toma una foto de las tareas de las épicas afectadas ANTES de mutar y la
     ofrece en el toast. Sirve igual para una tarea o para una acción en lote. */
  const snapshot = useCallback((epicIds: string[]): Snap[] => {
    const seen = new Set<string>()
    return epicIds.filter(id => !seen.has(id) && seen.add(id)).map(id => {
      const e = epicsRef.current.find(x => x.id === id)
      return e ? { id, tasks: clone(e.tasks) } : null
    }).filter(Boolean) as Snap[]
  }, [])
  const restore = useCallback((snaps: Snap[]) => {
    const vivasAhora = () => {
      const m = new Map<string, { eId: string; t: EpicaTask }>()
      for (const e of epicsRef.current) for (const t of e.tasks || []) if (t.id) m.set(t.id, { eId: e.id, t })
      return m
    }
    const enFoto = snaps.flatMap(s => s.tasks.map(t => t.id))
    const v0 = vivasAhora()   // cómo estaba todo al tocar Deshacer
    const aplicar = (trasEspera: boolean) => {
      const vivas = vivasAhora()
      // Deshacer un "mover a otra épica": la tarea regresa con el sello de donde vive ahora (si no,
      // el server la ve vieja y la descarta) y la épica de la que sale NO la borra (`moved`).
      const resellada = (t: EpicaTask, sId: string) => { const v = t.id ? vivas.get(t.id) : undefined; return v && v.eId !== sId && v.t.updatedAt ? { ...t, updatedAt: v.t.updatedAt } : t }
      snaps.forEach(s => {
        let tasks = s.tasks.map(t => resellada(t, s.id))
        if (trasEspera) {
          // Tras la espera NO se repone la foto entera (revertiría lo hecho mientras tanto): lo que la
          // acción no cambió (igual en la foto y al tocar Deshacer) se toma de lo VIVO; sólo vuelve a la
          // foto lo cambiado (las movidas). Las creadas aquí después se quedan.
          const enS = new Set(s.tasks.map(t => t.id))
          tasks = []
          for (const t of s.tasks) {
            const a = t.id ? v0.get(t.id) : undefined, v = t.id ? vivas.get(t.id) : undefined
            if (a && a.eId === s.id && sameTask(a.t, t)) { if (v && v.eId === s.id) tasks.push(v.t) }
            else tasks.push(resellada(t, s.id))
          }
          for (const t of epicsRef.current.find(e => e.id === s.id)?.tasks || []) if (!enS.has(t.id) && !enFoto.includes(t.id)) tasks.push(t)
        }
        patchEpic(s.id, { tasks }, { moved: enFoto })
      })
    }
    // Sólo el deshacer de un mover espera lo que siga en vuelo (para traer ese sello ya fresco); lo
    // demás se aplica al instante: patchEpic ya encadena la red por épica.
    const otras = new Set<string>()
    snaps.forEach(s => s.tasks.forEach(t => { const v = t.id ? v0.get(t.id) : undefined; if (v && v.eId !== s.id) otras.add(v.eId) }))
    if (!otras.size) { aplicar(false); return }
    showToast('Deshaciendo…')
    Promise.all([...snaps.map(s => s.id), ...otras].map(id => writeChain.current.get(id))).then(() => aplicar(true))
  }, [])
  const undoToast = useCallback((msg: string, snaps: Snap[]) =>
    showToast(msg, false, snaps.length ? { label: 'Deshacer', fn: () => restore(snaps) } : undefined), [showToast, restore])

  return {
    epics,
    setEpics,
    epicsRef,
    loading,
    loadError,
    setLoadError,
    loadEpics,
    toast,
    setToast,
    showToast,
    patchEpic,
    snapshot,
    restore,
    undoToast,
    writeChain,
    writesPending,
    featLinksQ,
    featLinksClock,
    modalOpenRef,
    planHistReady,
    ordenReady,
    remindReady,
    comentariosReady,
    resumenReady,
    estMinReady,
    dayPlansReady,
    waitingReady,
    waitingTaskReady,
    weekBudgetReady,
    featuresReady,
    personaReady,
    blockedByReady,
    featuresTableReady,
    objetivosTableReady,
    iniciativasTableReady,
    iniciativaIdReady,
  }
}

export type EpicasDatos = ReturnType<typeof useEpicas>

export const EpicasCtx = createContext<EpicasDatos | null>(null)

/** Datos de Épicas desde cualquier vista dentro de <EpicasCtx.Provider>. */
export function useEpicasCtx(): EpicasDatos {
  const v = useContext(EpicasCtx)
  if (!v) throw new Error('useEpicasCtx fuera de EpicasCtx.Provider')
  return v
}
