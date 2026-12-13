'use client'

import { type Dif, type PersonaOpt, ARCHIVED, clone, loadPrefs, Prefs, PREFS_KEY, PLAN_MODES, todayISO } from './core'
import { readWaitSince } from '@/lib/waiting'
import { useEffect, useRef, useState } from 'react'
import type { Dispatch, RefObject, SetStateAction } from 'react'
import type { EpicasDatos } from './useEpicas'
import type { SortSpec } from './orden'
import type { EpicaTask } from '@/lib/supabase'
import type { ObjSel } from './EpicaDestacada'
import type { FichaEmbebida } from '../EpicasDashboard'
/* ─── Efectos de carga: preferencias, URL, recordatorios y vigilancia de cambios (paso 5 del plan) ───
   Salió de EpicasDashboard.tsx el 2026-12-03 tal cual (paso 5 de docs/plan-partir-epicas.md).
   Recibe datos y el estado de pantalla que lee o cambia (ui); el estado que sólo usa esta pieza vive aquí. */

export type UiEfectosCarga = {
  backlogDone: boolean
  backlogFEpica: string
  backlogFPrio: string
  backlogFStatus: string
  backlogOpen: boolean
  backlogSort: SortSpec
  backlogView: "detalle" | "tabla" | "tablero" | "tarjetas"
  boardHideDone: boolean
  boardView: "tabla" | "tablero"
  catFilter: string
  compact: boolean
  dayCapacity: number
  dayView: "lista" | "tabla"
  epicFilter: "todas" | "alta" | "vencidas" | "estancada" | "multidia" | "arrastre" | "planeadas" | "sinplan"
  epicSort: "prioridad" | "entrega" | "feature" | "grupo" | "manual" | "hacer" | "progreso" | "nombre" | "creada"
  epicTab: "tareas" | "objetivos"
  epicView: "lista" | "tabla"
  estadoFilter: "activas" | "archivadas" | "todas"
  featuredId: string | null
  ficha: FichaEmbebida | undefined
  objSel: ObjSel
  openTaskEditRef: RefObject<((epicId: string, tid: string) => void) | null>
  pendingFeatureRef: RefObject<string | null>
  planFilter: "todas" | "avance" | "alta" | "vencidas" | "estancada" | "multidia" | "arrastre"
  planMode: "dia" | "semana" | "ajuste" | "2sem" | "3sem" | "mes" | "resumen" | "detalle"
  planSort: "plan" | "prioridad" | "entrega" | "avance" | "epica" | "roadmap" | "feature"
  progressPending: RefObject<{ id: string; tasks: EpicaTask[]; } | null>
  progressTimer: RefObject<ReturnType<typeof setTimeout> | null>
  routinesOpen: boolean
  setBacklogDone: Dispatch<SetStateAction<boolean>>
  setBacklogFEpica: Dispatch<SetStateAction<string>>
  setBacklogFPrio: Dispatch<SetStateAction<string>>
  setBacklogFStatus: Dispatch<SetStateAction<string>>
  setBacklogOpen: Dispatch<SetStateAction<boolean>>
  setBacklogSort: Dispatch<SetStateAction<SortSpec>>
  setBacklogView: Dispatch<SetStateAction<"detalle" | "tabla" | "tablero" | "tarjetas">>
  setBoardHideDone: Dispatch<SetStateAction<boolean>>
  setBoardSort: Dispatch<SetStateAction<"prioridad" | "roadmap">>
  setBoardView: Dispatch<SetStateAction<"tabla" | "tablero">>
  setCatFilter: Dispatch<SetStateAction<string>>
  setCompact: Dispatch<SetStateAction<boolean>>
  setDayCapacity: Dispatch<SetStateAction<number>>
  setDayView: Dispatch<SetStateAction<"lista" | "tabla">>
  setEpicFilter: Dispatch<SetStateAction<"todas" | "alta" | "vencidas" | "estancada" | "multidia" | "arrastre" | "planeadas" | "sinplan">>
  setEpicSort: Dispatch<SetStateAction<"prioridad" | "entrega" | "feature" | "grupo" | "manual" | "hacer" | "progreso" | "nombre" | "creada">>
  setEpicTab: Dispatch<SetStateAction<"tareas" | "objetivos">>
  setEpicView: Dispatch<SetStateAction<"lista" | "tabla">>
  setEstadoFilter: Dispatch<SetStateAction<"activas" | "archivadas" | "todas">>
  setFeaturedId: Dispatch<SetStateAction<string | null>>
  setFichaTamState: Dispatch<SetStateAction<"grande" | "chica">>
  setObjSel: Dispatch<SetStateAction<ObjSel>>
  setPersonas: Dispatch<SetStateAction<PersonaOpt[]>>
  setPlanFilter: Dispatch<SetStateAction<"todas" | "avance" | "alta" | "vencidas" | "estancada" | "multidia" | "arrastre">>
  setPlanMode: Dispatch<SetStateAction<"dia" | "semana" | "ajuste" | "2sem" | "3sem" | "mes" | "resumen" | "detalle">>
  setPlanSort: Dispatch<SetStateAction<"plan" | "prioridad" | "entrega" | "avance" | "epica" | "roadmap" | "feature">>
  setRoutinesOpen: Dispatch<SetStateAction<boolean>>
  setShowRowKpi: Dispatch<SetStateAction<boolean>>
  setSortBy: Dispatch<SetStateAction<"Pendientes" | "Progreso" | "Nombre">>
  setTaskView: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  setToday: Dispatch<SetStateAction<string>>
  setViewDate: Dispatch<SetStateAction<string>>
  setVistaOpen: Dispatch<SetStateAction<boolean>>
  setWaitSince: Dispatch<SetStateAction<Record<string, string>>>
  setWeekDif: Dispatch<SetStateAction<"todas" | Dif>>
  setWeekEpica: Dispatch<SetStateAction<string>>
  showRowKpi: boolean
  sortBy: "Pendientes" | "Progreso" | "Nombre"
  today: string
  viewDate: string
  vistaOpen: boolean
  weekDif: "todas" | Dif
  weekEpica: string
}

export function useEfectosCarga(datos: EpicasDatos, ui: UiEfectosCarga) {
  const { epicsRef, patchEpic, showToast } = datos
  const { backlogDone, backlogFEpica, backlogFPrio, backlogFStatus, backlogOpen, backlogSort, backlogView, boardHideDone, boardView, catFilter, compact, dayCapacity, dayView, epicFilter, epicSort, epicTab, epicView, estadoFilter, featuredId, ficha, objSel, openTaskEditRef, pendingFeatureRef, planFilter, planMode, planSort, progressPending, progressTimer, routinesOpen, setBacklogDone, setBacklogFEpica, setBacklogFPrio, setBacklogFStatus, setBacklogOpen, setBacklogSort, setBacklogView, setBoardHideDone, setBoardSort, setBoardView, setCatFilter, setCompact, setDayCapacity, setDayView, setEpicFilter, setEpicSort, setEpicTab, setEpicView, setEstadoFilter, setFeaturedId, setFichaTamState, setObjSel, setPersonas, setPlanFilter, setPlanMode, setPlanSort, setRoutinesOpen, setShowRowKpi, setSortBy, setTaskView, setToday, setViewDate, setVistaOpen, setWaitSince, setWeekDif, setWeekEpica, showRowKpi, sortBy, today, viewDate, vistaOpen, weekDif, weekEpica } = ui
  const todayRef = useRef(today)
  useEffect(() => { try { const v = localStorage.getItem('epicas.fichaTam.v1'); if (v === 'chica' || v === 'grande') setFichaTamState(v) } catch { /* noop */ } }, [])
  // Deep-link ?e=<epicaId>&t=<taskId> (usado por Panel y la búsqueda ⌘K): abre esa tarea al llegar.
  // Antes el link existía (Panel ya lo mandaba) pero esta página nunca lo leía — no hacía nada.
  useEffect(() => {
    if (typeof window === 'undefined' || ficha) return
    const p = new URLSearchParams(window.location.search)
    const eId = p.get('e'), tid = p.get('t')
    if (eId && tid) {
      setTaskView({ eId, tid })
      setFeaturedId(eId)
      // Sólo se quita la tarea (para que recargar no la vuelva a abrir); vista, día y épica se quedan
      // para que el efecto de la URL de abajo los respete. Antes se borraba todo el query string.
      p.delete('t')
      const qs = p.toString()
      window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''))
    }
  }, [])
  useEffect(() => { setWaitSince(readWaitSince()) }, [])   // carga "esperando desde" tras montar (evita desajuste de hidratación)
  // Lista ligera de personas de "Mi Vida" (para ligar una tarea) — se pide una sola vez al montar
  useEffect(() => {
    fetch('/api/personas').then(r => r.json()).then(j => { if (j?.ok && Array.isArray(j.data)) setPersonas(j.data) }).catch(() => {})
  }, [])
  // Persiste un avance pendiente si el componente se desmonta a media edición
  useEffect(() => () => {
    if (progressTimer.current) clearTimeout(progressTimer.current)
    const p = progressPending.current
    if (p) fetch('/api/tareas/sync', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ epicaId: p.id, update: p.tasks }), keepalive: true,
    }).catch(() => {})
  }, [])
  // Recordatorios: cada minuto (y al abrir la app) revisa las tareas con remindAt
  // vencido; dispara notificación del navegador (si hay permiso) + aviso in-app y
  // limpia el recordatorio (una sola vez). remindedRef evita repetirlo en la sesión.
  const remindedRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (ficha) return   // los recordatorios los atiende Épicas; el Roadmap no dispara notificaciones
    const check = () => {
      const now = Date.now()
      epicsRef.current.forEach(e => (e.tasks || []).forEach(t => {
        if (!t.remindAt || t.status === 'Terminada' || t.status === ARCHIVED) return
        const due = new Date(t.remindAt).getTime()
        if (isNaN(due) || due > now) return
        const key = (t.id || '') + ':' + t.remindAt
        if (remindedRef.current.has(key)) return
        remindedRef.current.add(key)
        try { if ('Notification' in window && Notification.permission === 'granted') new Notification(`⏰ ${e.name}`, { body: t.t }) } catch { /* noop */ }
        showToast(`⏰ Recordatorio · ${t.t}`)
        const fresh = epicsRef.current.find(x => x.id === e.id)
        const ii = fresh ? fresh.tasks.findIndex(x => x.id === t.id) : -1
        if (fresh && ii >= 0) { const tasks = clone(fresh.tasks); tasks[ii].remindAt = ''; patchEpic(fresh.id, { tasks }) }
      }))
    }
    const id = setInterval(check, 60000)
    const t0 = setTimeout(check, 4000)   // primera pasada tras cargar
    return () => { clearInterval(id); clearTimeout(t0) }
  }, [])
  // Orden del tablero del backlog: 'roadmap' = el de Roadmap › Prioridad (`tareas.orden`, se acomoda arrastrando).
  useEffect(() => { try { const v = localStorage.getItem('epicas.board.orden.v1'); if (v === 'roadmap' || v === 'prioridad') setBoardSort(v) } catch { /* noop */ } }, [])
  // Preferencias de vista: se aplican DESPUÉS de montar (leer localStorage en el
  // initializer de useState provocaría un desajuste de hidratación con el SSR).
  // Estado (no ref): así el guardado corre hasta el SIGUIENTE pintado, ya con lo leído. Con un ref, el guardado
  // corría en el mismo montaje con los valores por omisión y pisaba lo guardado (en desarrollo, con el doble
  // montaje de React, las preferencias se perdían de verdad).
  const [prefsReady, setPrefsReady] = useState(false)
  useEffect(() => {
    if (ficha) return   // sin preferencias de vista: ni se leen ni se guardan (prefsReady queda en false)
    const p = loadPrefs()
    setSortBy(p.sortBy); setCompact(p.compact); setShowRowKpi(p.showRowKpi)
    setEstadoFilter(p.estadoFilter); setCatFilter(p.catFilter)
    setPlanSort(p.planSort); setPlanFilter(p.planFilter); setPlanMode(p.planMode === '2sem' || p.planMode === 'mes' ? '3sem' : p.planMode)
    setWeekEpica(p.weekEpica); setWeekDif(p.weekDif); setRoutinesOpen(p.routinesOpen); setBoardHideDone(p.boardHideDone); setDayView(p.dayView); setBoardView(p.boardView || 'tablero'); setEpicView(p.epicView); setDayCapacity(p.dayCapacity || 8)
    setEpicSort(p.epicSort); setEpicFilter(p.epicFilter)
    // Migración de una sola vez: 'due' (Vence) era el default VIEJO, guardado en localStorage aunque
    // nunca lo hayas elegido tú a propósito (se persistía solo). Como Vence casi nunca se llena, ese
    // orden se veía prácticamente al azar. Si sigue en el default viejo exacto, pásalo al nuevo
    // ('plan'/Hacer, el campo que sí usas) — si de verdad elegiste 'due' con otra dirección, se respeta.
    const savedSort = (p.backlogSort && p.backlogSort.key === 'due' && p.backlogSort.dir === 'asc') ? { key: 'plan', dir: 'asc' } as const : p.backlogSort
    setBacklogOpen(p.backlogOpen); setBacklogSort(savedSort); setBacklogDone(p.backlogDone)
    setBacklogView(p.backlogView)
    setBacklogFEpica(p.backlogFEpica); setBacklogFStatus(p.backlogFStatus); setBacklogFPrio(p.backlogFPrio)
    setVistaOpen(p.vistaOpen)
    // La épica destacada se restaura tal cual: loadEpics conserva el valor previo
    // si el id sigue existiendo, y si no cae en la primera de la lista.
    if (p.featuredId) setFeaturedId(p.featuredId)
    setPrefsReady(true)
  }, [])
  useEffect(() => {
    if (!prefsReady) return
    const prefs: Prefs = {
      sortBy, compact, showRowKpi, estadoFilter, catFilter, planSort, planFilter, planMode,
      weekEpica, weekDif, routinesOpen, boardHideDone, dayView, boardView, epicView, dayCapacity,
      epicSort, epicFilter, backlogOpen, backlogSort, backlogDone, backlogView,
      backlogFEpica, backlogFStatus, backlogFPrio, featuredId, vistaOpen,
    }
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)) } catch { /* noop */ }
  }, [sortBy, compact, showRowKpi, estadoFilter, catFilter, planSort, planFilter, planMode,
      weekEpica, weekDif, routinesOpen, boardHideDone, dayView, boardView, epicView, dayCapacity,
      epicSort, epicFilter, backlogOpen, backlogSort, backlogDone, backlogView,
      backlogFEpica, backlogFStatus, backlogFPrio, featuredId, vistaOpen, prefsReady])
  // Igual que prefsReady: la URL se reescribe hasta el pintado que ya trae lo leído de ella. Con un ref, en el
  // mismo montaje se escribía la dirección con los valores por omisión (otra épica, sin ?ep=); con el doble
  // montaje de React esa dirección pisada se volvía a leer y la liga a una épica abría otra.
  const [urlReady, setUrlReady] = useState(false)
  useEffect(() => {
    if (ficha) return   // la URL es del Roadmap: este componente no la lee ni la reescribe (urlReady queda en false)
    const applyFromUrl = () => {
      const q = new URLSearchParams(window.location.search)
      const v = q.get('v')
      if (v && (PLAN_MODES as string[]).includes(v)) setPlanMode((v === '2sem' || v === 'mes' ? '3sem' : v) as typeof planMode)
      else if (v === 'calendario' || v === 'timeline' || v === 'agenda') setPlanMode('semana')   // vistas retiradas (enlaces viejos)
      const d = q.get('d'); if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) setViewDate(d)
      const e = q.get('e'); if (e) setFeaturedId(e)
      const fe = q.get('fe'); if (fe && e) pendingFeatureRef.current = fe
      const tsk = q.get('t'); if (tsk && e) setTimeout(() => openTaskEditRef.current?.(e, tsk), 0)
      // ?ir=epica (desde el tablero de Mi día): bajar directo a «Elige una épica» con esa épica ya destacada.
      if (q.get('ir') === 'epica' && e) {
        let n = 0
        const bajar = () => { const el = document.getElementById('elige-epica'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); else if (n++ < 20) setTimeout(bajar, 150) }
        setTimeout(bajar, 250)
      }
      const f = q.get('f'); if (f && ['todas', 'alta', 'vencidas', 'avance', 'estancada', 'multidia', 'arrastre'].includes(f)) setPlanFilter(f as typeof planFilter)
      const ep = q.get('ep'); if (ep) setWeekEpica(ep)
      const df = q.get('df'); if (df && ['todas', 'facil', 'media', 'dificil'].includes(df)) setWeekDif(df as typeof weekDif)
      // et/os: pestaña Objetivos (pantalla completa) + en qué nodo estaba parado. Se leen
      // juntos porque os sin et==='obj' no significa nada (la pestaña Tareas no usa objSel).
      const et = q.get('et')
      if (et === 'obj') {
        setEpicTab('objetivos')
        const os = q.get('os')
        const parts = os ? os.split(':') : []
        if (parts[0] === 'f' && parts[1]) setObjSel({ kind: 'feature', fId: parts[1] })
        else if (parts[0] === 'i' && parts[1] && parts[2]) setObjSel({ kind: 'iniciativa', fId: parts[1], iniId: parts[2] })
        else if (parts[0] === 'si' && parts[1]) setObjSel({ kind: 'sinIniciativa', fId: parts[1] })
        else if (parts[0] === 'sf') setObjSel({ kind: 'sinFeature' })
        else setObjSel({ kind: 'epica' })
      } else {
        // Sin esto, un popstate (atrás/adelante del navegador) que aterriza en una URL sin
        // et=obj dejaba la vista Objetivos pegada en pantalla aunque la URL ya no la mencionara
        // — este efecto también corre en cada popstate, no sólo al montar.
        setEpicTab('tareas'); setObjSel({ kind: 'epica' })
      }
    }
    applyFromUrl()
    setUrlReady(true)
    window.addEventListener('popstate', applyFromUrl)
    return () => window.removeEventListener('popstate', applyFromUrl)
  }, [])
  useEffect(() => {
    if (!urlReady) return
    const q = new URLSearchParams()
    q.set('v', planMode)
    q.set('d', viewDate)
    if (featuredId) q.set('e', featuredId)
    if (planFilter !== 'todas') q.set('f', planFilter)
    if (weekEpica !== 'todas') q.set('ep', weekEpica)
    if (weekDif !== 'todas') q.set('df', weekDif)
    if (epicTab === 'objetivos') {
      q.set('et', 'obj')
      const os = objSel.kind === 'feature' ? `f:${objSel.fId}`
        : objSel.kind === 'iniciativa' ? `i:${objSel.fId}:${objSel.iniId}`
        : objSel.kind === 'sinIniciativa' ? `si:${objSel.fId}`
        : objSel.kind === 'sinFeature' ? 'sf'
        : ''
      if (os) q.set('os', os)
    }
    const next = `${window.location.pathname}?${q.toString()}`
    if (next !== window.location.pathname + window.location.search) window.history.replaceState(null, '', next)
  }, [planMode, viewDate, featuredId, planFilter, weekEpica, weekDif, epicTab, objSel, urlReady])
  // El día se recalcula solo: una pestaña abierta pasada la medianoche seguía
  // mostrando "Hoy" del día anterior y no recalculaba las arrastradas.
  useEffect(() => {
    const id = setInterval(() => {
      const d = todayISO()
      if (d === todayRef.current) return
      const prev = todayRef.current
      todayRef.current = d
      setToday(d)
      setViewDate(v => (v === prev ? d : v))   // si estabas viendo "hoy", sigues viendo hoy
    }, 30000)
    return () => clearInterval(id)
  }, [])

}
