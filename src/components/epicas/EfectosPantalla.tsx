'use client'

import { DRAFT_CACHE_KEY } from './planDia'
import { type EpicDraft, todayISO, milestoneDone, monthLabel } from './core'
import { traerCalificaciones, juntarCalificaciones } from '@/lib/calificacionDia'
import { useEffect, useRef } from 'react'
import type { Dispatch, RefObject, SetStateAction } from 'react'
import type { FaltaPaso } from '@/lib/siguientePaso'
import type { EpicasDatos } from './useEpicas'
import type { Epica, EpicaTask } from '@/lib/supabase'
import type { FilaTarea, ObjSel } from './EpicaDestacada'
import type { FichaEmbebida } from '../EpicasDashboard'
import type { AccionesTarea } from './useAccionesTarea'
import type { useFichaTarea } from './FichaTarea'
import type { useFocoEpicas } from './useFocoEpicas'
/* ─── Efectos de pantalla: modales, teclado, foco, guardados locales y cierre de la ficha (paso 5 del plan) ───
   Salió de EpicasDashboard.tsx el 2026-12-03 tal cual (paso 5 de docs/plan-partir-epicas.md).
   Recibe datos, acciones, ficha_ y el estado de pantalla que lee o cambia (ui); el estado que sólo usa esta pieza vive aquí. */

export type UiEfectosPantalla = {
  calOpen: boolean
  dayCloseOpen: boolean
  dayStripRef: RefObject<HTMLDivElement | null>
  diaryOpen: boolean
  doneMonths: { label: string; items: FilaTarea[]; }[]
  doneSorted: FilaTarea[]
  draftCacheRef: RefObject<Record<string, { draft: EpicaTask; target: string; }>>
  editing: EpicDraft | null
  epicPeek: string | null
  epicTab: "tareas" | "objetivos"
  featured: Epica
  featuredId: string | null
  featureEditKey: string | null
  ficha: FichaEmbebida | undefined
  focus: ReturnType<typeof useFocoEpicas>
  milestonePick: { eId: string; mId: string; } | null
  movePick: { eId: string; tid: string; } | null
  objsOpen: boolean
  openTaskEditRef: RefObject<((epicId: string, tid: string) => void) | null>
  pendingFeatureRef: RefObject<string | null>
  pickerOpen: boolean
  prioMenu: string | null
  progressPending: RefObject<{ id: string; tasks: EpicaTask[]; } | null>
  progressTimer: RefObject<ReturnType<typeof setTimeout> | null>
  resumenDay: string | null
  routineStat: { eId: string; ri: number; } | null
  rowMenu: string | null
  setCalOpen: Dispatch<SetStateAction<boolean>>
  setDayClosed: Dispatch<SetStateAction<Record<string, string>>>
  setDayCloseOpen: Dispatch<SetStateAction<boolean>>
  setDayNotes: Dispatch<SetStateAction<Record<string, string>>>
  setDayScores: Dispatch<SetStateAction<Record<string, number>>>
  setDcClose: Dispatch<SetStateAction<boolean>>
  setDcCompare: Dispatch<SetStateAction<boolean>>
  setDcEpic: Dispatch<SetStateAction<string>>
  setDcSel: Dispatch<SetStateAction<Set<string>>>
  setDcShowAll: Dispatch<SetStateAction<boolean>>
  setDcSubsAll: Dispatch<SetStateAction<boolean>>
  setDiaryOpen: Dispatch<SetStateAction<boolean>>
  setEditing: Dispatch<SetStateAction<EpicDraft | null>>
  setEditMode: Dispatch<SetStateAction<"new" | "edit" | null>>
  setEpicBudgets: Dispatch<SetStateAction<Record<string, number>>>
  setEpicFeatureFilter: Dispatch<SetStateAction<string>>
  setEpicIniciativaFilter: Dispatch<SetStateAction<string>>
  setEpicObjFilter: Dispatch<SetStateAction<string>>
  setEpicPeek: Dispatch<SetStateAction<string | null>>
  setEpicTab: Dispatch<SetStateAction<"tareas" | "objetivos">>
  setFcOcultoDia: Dispatch<SetStateAction<string>>
  setFeatureEditKey: Dispatch<SetStateAction<string | null>>
  setMilestonePick: Dispatch<SetStateAction<{ eId: string; mId: string; } | null>>
  setMovePick: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  setNewSubtask: Dispatch<SetStateAction<string>>
  setObjSel: Dispatch<SetStateAction<ObjSel>>
  setObjsOpen: Dispatch<SetStateAction<boolean>>
  setPickerOpen: Dispatch<SetStateAction<boolean>>
  setPlanSel: Dispatch<SetStateAction<Set<string>>>
  setPrioMenu: Dispatch<SetStateAction<string | null>>
  setResumenDay: Dispatch<SetStateAction<string | null>>
  setRevisiones: Dispatch<SetStateAction<Record<string, string>>>
  setRevOcultoDia: Dispatch<SetStateAction<string>>
  setRoutineStat: Dispatch<SetStateAction<{ eId: string; ri: number; } | null>>
  setRowMenu: Dispatch<SetStateAction<string | null>>
  setSubPop: Dispatch<SetStateAction<{ eId: string; tid: string; sid: string; } | null>>
  setTaskLinksOpen: Dispatch<SetStateAction<boolean>>
  setTaskView: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  setTriageOpen: Dispatch<SetStateAction<boolean>>
  setWaitEditKey: Dispatch<SetStateAction<string | null>>
  setWaitTaskPickerKey: Dispatch<SetStateAction<string | null>>
  setWeekClosed: Dispatch<SetStateAction<Record<string, string>>>
  setWeekCloseOpen: Dispatch<SetStateAction<boolean>>
  setWeekNotes: Dispatch<SetStateAction<Record<string, string>>>
  setWeekScores: Dispatch<SetStateAction<Record<string, number>>>
  sinPasoFeatured: FaltaPaso[]
  sinPasoPorFeat: Map<string, number>
  subPop: { eId: string; tid: string; sid: string; } | null
  taskDraft: EpicaTask
  taskEdit: { epicId: string; tid: string | null; } | null
  taskEditTarget: string
  taskView: { eId: string; tid: string; } | null
  triageOpen: boolean
  viewDate: string
  waitEditKey: string | null
  weekCloseOpen: boolean
}

export function useEfectosPantalla(datos: EpicasDatos, acciones: AccionesTarea, ficha_: ReturnType<typeof useFichaTarea>, ui: UiEfectosPantalla) {
  const { epics, modalOpenRef, showToast, writeChain } = datos
  const { findTask, openTaskEdit, patchObjetivo } = acciones
  const { closeTaskEdit } = ficha_
  const { calOpen, dayCloseOpen, dayStripRef, diaryOpen, doneMonths, doneSorted, draftCacheRef, editing, epicPeek, epicTab, featured, featuredId, featureEditKey, ficha, focus, milestonePick, movePick, objsOpen, openTaskEditRef, pendingFeatureRef, pickerOpen, prioMenu, progressPending, progressTimer, resumenDay, routineStat, rowMenu, setCalOpen, setDayClosed, setDayCloseOpen, setDayNotes, setDayScores, setDcClose, setDcCompare, setDcEpic, setDcSel, setDcShowAll, setDcSubsAll, setDiaryOpen, setEditing, setEditMode, setEpicBudgets, setEpicFeatureFilter, setEpicIniciativaFilter, setEpicObjFilter, setEpicPeek, setEpicTab, setFcOcultoDia, setFeatureEditKey, setMilestonePick, setMovePick, setNewSubtask, setObjSel, setObjsOpen, setPickerOpen, setPlanSel, setPrioMenu, setResumenDay, setRevisiones, setRevOcultoDia, setRoutineStat, setRowMenu, setSubPop, setTaskLinksOpen, setTaskView, setTriageOpen, setWaitEditKey, setWaitTaskPickerKey, setWeekClosed, setWeekCloseOpen, setWeekNotes, setWeekScores, sinPasoFeatured, sinPasoPorFeat, subPop, taskDraft, taskEdit, taskEditTarget, taskView, triageOpen, viewDate, waitEditKey, weekCloseOpen } = ui
  const anyModal = !!(editing || taskEdit || taskView || routineStat || pickerOpen || focus.busy || dayCloseOpen || weekCloseOpen || triageOpen || objsOpen || diaryOpen)
  useEffect(() => { modalOpenRef.current = anyModal }, [anyModal])
  // Presupuesto semanal por épica (horas/semana). Si la columna week_budget existe (migración
  // corrida), se guarda en Supabase y SINCRONIZA entre dispositivos; si no, cae a localStorage.
  useEffect(() => { try { const raw = localStorage.getItem('advl_epicas_budget'); if (raw) setEpicBudgets(JSON.parse(raw)) } catch { /* noop */ } }, [])
  // Comentario libre por día (para el Cierre del día). Local por ahora (sin migración).
  useEffect(() => { try { const raw = localStorage.getItem('epicas.dayNotes.v1'); if (raw) setDayNotes(JSON.parse(raw)) } catch { /* noop */ } }, [])
  // Calificación del día (1-10, con decimales). Se guarda junto al comentario (mismo día).
  // Desde 2026-11-25 la fuente es Mi día (servidor, lib/calificacionDia): así Épicas, Tiempo y Mi día ven la misma.
  useEffect(() => {
    let local: Record<string, number> = {}
    try { const raw = localStorage.getItem('epicas.dayScores.v1'); if (raw) { local = JSON.parse(raw); setDayScores(local) } } catch { /* noop */ }
    if (ficha) return
    traerCalificaciones(todayISO()).then(srv => { if (Object.keys(srv).length) setDayScores(prev => juntarCalificaciones({ ...local, ...prev }, srv)) })
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  // Día cerrado: se marca al pulsar "Cerrar el día" (con confeti). Se puede reabrir/ver de nuevo.
  useEffect(() => { try { const raw = localStorage.getItem('epicas.dayClosed.v1'); if (raw) setDayClosed(JSON.parse(raw)) } catch { /* noop */ } }, [])
  // Comentario/calificación/cierre de la SEMANA — mismo molde que día, clave = lunes ISO de esa semana.
  useEffect(() => { try { const raw = localStorage.getItem('epicas.weekNotes.v1'); if (raw) setWeekNotes(JSON.parse(raw)) } catch { /* noop */ } }, [])
  useEffect(() => { try { const raw = localStorage.getItem('epicas.weekScores.v1'); if (raw) setWeekScores(JSON.parse(raw)) } catch { /* noop */ } }, [])
  useEffect(() => { try { const raw = localStorage.getItem('epicas.weekClosed.v1'); if (raw) setWeekClosed(JSON.parse(raw)) } catch { /* noop */ } }, [])
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem('epicas.revisionSemanal.v1') || 'null')
      if (v && typeof v === 'object' && !Array.isArray(v)) setRevisiones(v)
      setRevOcultoDia(localStorage.getItem('epicas.revisionSemanalOculto.v1') || '')
    } catch { /* noop */ }
  }, [])
  useEffect(() => { try { setFcOcultoDia(localStorage.getItem('epicas.fechasClaveOculto.v1') || '') } catch { /* noop */ } }, [])
  useEffect(() => { if (!dayCloseOpen) { setDcClose(false); setDcShowAll(false); setDcSel(new Set()); setDcEpic('todas'); setDcCompare(false); setDcSubsAll(false) } }, [dayCloseOpen])
  const lastFocus = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (!anyModal) {
      lastFocus.current?.focus?.({ preventScroll: true })
      lastFocus.current = null
      return
    }
    lastFocus.current = document.activeElement as HTMLElement | null
    const panel = document.querySelector('[role="dialog"]') as HTMLElement | null
    if (!panel) return
    const focusables = () => Array.from(panel.querySelectorAll<HTMLElement>(
      'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
    )).filter(el => el.offsetParent !== null)
    // preventScroll: sin esto, .focus() hace que el navegador salte al elemento — dentro del
    // editor de Épica eso es el input "Nombre" hasta arriba, así que cualquier cosa que dispare
    // este efecto de nuevo (con el modal ya abierto y desplazado) te mandaba de vuelta al inicio.
    focusables()[0]?.focus({ preventScroll: true })
    const onTab = (ev: KeyboardEvent) => {
      if (ev.key !== 'Tab') return
      const f = focusables()
      if (!f.length) return
      const first = f[0], last = f[f.length - 1]
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus({ preventScroll: true }) }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus({ preventScroll: true }) }
    }
    panel.addEventListener('keydown', onTab)
    return () => panel.removeEventListener('keydown', onTab)
  }, [anyModal])
  // Cómo estaba el borrador de la épica al abrir el editor (para que el Escape global no tire cambios sin preguntar).
  const editBase = useRef<{ id: string | null; json: string } | null>(null)
  useEffect(() => {
    if (!editing) { editBase.current = null; return }
    if (!editBase.current || editBase.current.id !== editing.id) editBase.current = { id: editing.id, json: JSON.stringify(editing) }
  }, [editing])
  // B abre "Agregar al plan" (⌘K es sólo de la búsqueda global); Escape cierra el overlay más superficial
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null
      const typing = el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA' || el?.tagName === 'SELECT' || el?.isContentEditable
      if ((e.key === 'b' || e.key === 'B') && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && !typing && !anyModal && !epicPeek
        && !resumenDay && !movePick && !milestonePick && !subPop && !rowMenu && !prioMenu && !calOpen) {
        e.preventDefault(); setPickerOpen(true)
      } else if (e.key === 'Escape') {
        // Ya lo atendió su componente (la revisión semanal y sus campos marcan preventDefault).
        if (e.defaultPrevented) return
        // De más superficial a más profundo: un solo Escape no debe cerrar el modal
        // completo si sólo había un popover encima.
        if (rowMenu || prioMenu || calOpen) { setRowMenu(null); setPrioMenu(null); setCalOpen(false); return }
        if (subPop) { setSubPop(null); return }
        if (milestonePick) { setMilestonePick(null); return }
        if (resumenDay) { setResumenDay(null); return }
        if (epicPeek) { setEpicPeek(null); return }
        if (movePick) { setMovePick(null); return }
        if (pickerOpen) { setPickerOpen(false); return }
        if (routineStat) { setRoutineStat(null); return }
        // La ficha y su editor se pintan ENCIMA de Diario, Objetivos, Triage y el Cierre del día (capas 82-95
        // contra 74-82): «Abrir completa» desde el vistazo del cierre, o abrir una tarea desde esos paneles, la pone
        // arriba. Por eso van antes que ellos; si no, el primer Escape cerraba el panel de atrás y la ficha seguía.
        // El editor completo SÍ cierra con Escape, pero pasando por closeTaskEdit() — igual que la X,
        // el fondo o "Cancelar" — para que si hay cambios sin guardar se cacheen como borrador
        // ("Borrador restaurado ↩" la próxima vez). Antes hacía setTaskEdit(null) directo: Escape,
        // el reflejo que el resto de la app entrena todo el tiempo, era la ÚNICA forma de perder
        // cambios en silencio.
        if (taskEdit) { closeTaskEdit(); return }
        // taskView y el editor inline de la épica pueden abrirse COMO OVERLAY encima de la vista
        // Objetivos (p.ej. tocar ⤢ en una fila de la mesa de revisión, o "Editar" en la épica
        // destacada) — así que van ANTES del check de epicTab: si no, un Escape cerraba Objetivos
        // por debajo mientras el overlay que el usuario está viendo se quedaba abierto encima.
        if (taskView) { setTaskView(null); return }
        if (diaryOpen) { setDiaryOpen(false); return }
        if (objsOpen) { setObjsOpen(false); return }
        if (triageOpen) { setTriageOpen(false); return }
        if (dayCloseOpen) { setDayCloseOpen(false); return }
        // Después del vistazo/editor: "Abrir" de la revisión semanal los pone ENCIMA de ella.
        if (weekCloseOpen) { setWeekCloseOpen(false); return }
        // El editor de la épica atiende su propio Escape (pregunta si hay cambios). Si el foco quedó fuera de él,
        // aquí se pregunta igual: antes este atajo tiraba lo escrito sin avisar.
        if (editing) {
          if (editBase.current && editBase.current.json !== JSON.stringify(editing) && !window.confirm('Tienes cambios sin guardar en la épica. ¿Descartarlos?')) return
          setEditing(null); setEditMode(null); return
        }
        // La vista Objetivos SÍ cierra con Escape (a diferencia de arriba): sus inputs de adentro
        // (título, "+ Objetivo"/"+ Iniciativa"/"+ Tarea") ya cortan la propagación en su propio
        // Escape, así que si este handler global llega a enterarse es porque no había nada más
        // superficial que cancelar y el usuario quiere salir de la pantalla completa.
        if (epicTab === 'objetivos') { setEpicTab('tareas'); setObjSel({ kind: 'epica' }); return }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
    // taskDraft/taskEditTarget entran aquí SÓLO por closeTaskEdit(): sin ellos, el handler de Escape
    // quedaría cerrado sobre el borrador de cuando se abrió el editor (taskEdit no cambia mientras
    // tecleas) y compararía contra ESE, no contra lo más reciente — perdiendo la edición en curso
    // igual que el bug que esto arregla, sólo que en silencio. Resuscribir el listener por cada
    // tecla es barato (addEventListener/removeEventListener no hacen nada pesado).
  }, [rowMenu, prioMenu, calOpen, movePick, pickerOpen, routineStat, taskEdit, taskView, editing, resumenDay, epicPeek, milestonePick, subPop, diaryOpen, objsOpen, weekCloseOpen, triageOpen, dayCloseOpen, taskDraft, taskEditTarget, epicTab, anyModal])
  // cierra menú ⋯ / popovers (prioridad, calendario, mover) al hacer clic fuera.
  // Detección por contención (data-pop) en vez de stopPropagation: así un clic en una flecha
  // del calendario no cierra el popover en el mousedown (lo que impedía navegar de mes/año).
  useEffect(() => {
    if (!rowMenu && !prioMenu && !calOpen && !movePick && !waitEditKey && !featureEditKey) return
    const onDoc = (ev: MouseEvent) => {
      if ((ev.target as HTMLElement | null)?.closest?.('[data-pop]')) return
      setRowMenu(null); setPrioMenu(null); setCalOpen(false); setMovePick(null)
      setWaitEditKey(null); setWaitTaskPickerKey(null); setFeatureEditKey(null)
    }
    // Los popovers de ⋯/prioridad/en espera/Feature se anclan por coordenadas de viewport
    // (portal): al hacer scroll dejarían de seguir a su botón, así que se cierran.
    const onScroll = () => { setRowMenu(null); setPrioMenu(null); setWaitEditKey(null); setWaitTaskPickerKey(null); setFeatureEditKey(null) }
    document.addEventListener('mousedown', onDoc)
    window.addEventListener('scroll', onScroll, true)
    return () => { document.removeEventListener('mousedown', onDoc); window.removeEventListener('scroll', onScroll, true) }
  }, [rowMenu, prioMenu, calOpen, movePick, waitEditKey, featureEditKey])
  // La selección son índices de tareas planeadas para el día en vista: al cambiar de día
  // dejan de tener sentido.
  useEffect(() => { setPlanSel(new Set()) }, [viewDate])
  // El filtro por objetivo pertenece a una épica: al cambiar de destacada, se limpia
  // Al cambiar de épica, los filtros que apuntan a ids de ESA épica quedarían colgando (un
  // featureId que ya no existe deja el panel de revisión vacío sin explicar por qué). El filtro
  // por día NO se limpia: ése es global a propósito.
  const objFilterMounted = useRef(false)
  useEffect(() => {
    // Se salta la PRIMERA corrida (montaje): featuredId también se fija ahí mismo, en el mismo
    // commit, al restaurar la épica desde la URL o las preferencias — sin este guard, este efecto
    // se ejecutaba DESPUÉS del que restaura objSel desde ?os= y lo pisaba con {kind:'epica'} antes
    // de que el usuario llegara a verlo.
    if (!objFilterMounted.current) { objFilterMounted.current = true; return }
    setEpicObjFilter('todas'); setEpicFeatureFilter('todas'); setEpicIniciativaFilter('todas'); setObjSel({ kind: 'epica' })
  }, [featuredId])
  // Objetivos que se cumplen solos (los medidos con tareas) quedan sellados con
  // su fecha, para poder celebrarlos en el resumen de la semana.
  useEffect(() => {
    for (const e of epics) {
      const m = (e.kpis || []).find(m => !m.doneAt && milestoneDone(m, e))
      if (!m) continue
      patchObjetivo(e.id, m.id, { done: true, doneAt: todayISO() })
      showToast(`✦ Objetivo cumplido: ${m.t}`)
      break   // uno por pasada; el siguiente render agarra el que siga
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [epics])
  // El dropdown de enlaces de la épica arranca cerrado cada vez que abres una tarea
  useEffect(() => { setTaskLinksOpen(true); setNewSubtask('') }, [taskView])
  // centra el chip del día seleccionado en la tira
  useEffect(() => {
    dayStripRef.current?.querySelector('[data-day-selected]')
      ?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [viewDate])
  // ?e=&fe= (desde /roadmap "Editar en Épicas ↗"): selecciona ese feature con su franja de links a la
  // vista. Va DESPUÉS del efecto que limpia filtros al cambiar de épica, para ganarle en el mismo commit.
  useEffect(() => {
    const fId = pendingFeatureRef.current
    if (!fId || !featured || !(featured.features || []).some(f => f.id === fId)) return
    pendingFeatureRef.current = null
    setEpicTab('tareas'); setEpicFeatureFilter(fId); setEpicIniciativaFilter('todas')
    setTimeout(() => document.getElementById('feature-links-strip')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250)
  }, [featured])
  /** `seed` prellena el borrador de una tarea nueva (p. ej. el día del plan
   *  desde el que se creó), para no tener que elegirlo a mano. */
  // ── Borrador del editor: si cierras por error una edición SIN guardar, se conserva
  // lo que estabas escribiendo (por tarea, en memoria + localStorage). Al reabrir
  // "Editar" se restaura para no empezar de cero. Al guardar/eliminar se descarta. ──
  useEffect(() => { try { const r = localStorage.getItem(DRAFT_CACHE_KEY); if (r) draftCacheRef.current = JSON.parse(r) } catch { /* noop */ } }, [])
  openTaskEditRef.current = (epicId, tid) => openTaskEdit(epicId, tid)
  sinPasoFeatured.forEach(x => sinPasoPorFeat.set(x.featureId, (sinPasoPorFeat.get(x.featureId) || 0) + 1))
  doneSorted.forEach(t => {
    const lab = monthLabel(t.doneAt || t.due || '')
    const g = doneMonths.find(x => x.label === lab)
    if (g) g.items.push(t); else doneMonths.push({ label: lab, items: [t] })
  })
  // Modo ficha: al cerrar el popup (y su editor) o si la tarea ya no existe, se avisa al Roadmap para que se desmonte.
  const fichaCerrada = useRef(false)
  useEffect(() => {
    if (!ficha || fichaCerrada.current) return
    if (!taskEdit && (!taskView || !findTask(taskView.eId, taskView.tid))) {
      fichaCerrada.current = true
      // Un avance a medio teclear se manda ya (no esperar al desmontaje) y entra en lo que el Roadmap espera.
      if (progressTimer.current) clearTimeout(progressTimer.current)
      const p = progressPending.current; progressPending.current = null
      const avance = p ? fetch('/api/tareas/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ epicaId: p.id, update: p.tasks }), keepalive: true }).catch(() => {}) : null
      ficha.onClose(Promise.all([...writeChain.current.values(), avance]))
    }
  }, [ficha, taskView, taskEdit, epics])

}
