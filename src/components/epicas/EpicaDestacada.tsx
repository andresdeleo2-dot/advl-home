'use client'

import Link from 'next/link'
import SiguientePaso, { MarcaSinPaso, SiguientePasoStyles } from './SiguientePaso'
import { MAX_FEATURE_LINKS } from '@/lib/features'
import { PencilIcon, DbIcon, goldBtn, ArrowIcon, RefreshIcon } from './ui'
import { abrirPaso, dateInp, renderPlazoChip, objEyebrow, inpNarrow, UNIT_OPTS, tipoChip, INICIATIVA_ESTADOS, inpSmall, OBJ_TASK_COLS, addBtn, renderQuickAddRow, objChip } from './estilos'
import { type EpicDraft, clone, mondayISO, todayISO, milestoneDone, uid, duracionLabel, plazoLabel, hexA, fmtDue, milestoneProgress, ARCHIVED, iniciativaStyle, taskStyle, dueTone, PICK_STATUSES, prioStyle, PrioBars, difStyle, DifDots, WEEK_EST_MIN, GripIcon, clickable, safeUrl, linkTarget, isObsidianUrl, tableroObsidian, popoverStyle, addDays, featureStyle, primaryDash, typeColor, weekRangeLabel, getRoutineWeek, DAYNAMES, dayNum, DAYS, pendCount, statusStyle, pctOf, doneCount, taskCount, TS_ORDER, obsidianNota, obsidianPista } from './core'
import { createPortal } from 'react-dom'
import { linkDomain, LinkPillRow, FeatureLinksStrip } from './FeatureLinks'
import { reordenarSubconjunto } from '@/lib/ordenTareas'
import { sameLink, fechaSensata } from './planDia'
import { sanitizeHtml } from '@/lib/sanitize'
import { areaDe } from '@/lib/areas'
import { siguienteDe } from '@/lib/dia'
import AreaIcon from '../AreaIcon'
import { useAbierta, BotonPlegar } from './plegar'
import FichaTablero, { InsigniaTablero } from './FichaTablero'
import { type CSSProperties, type MouseEvent as ReactMouseEvent, Fragment, type ReactNode, useState, useCallback, useRef } from 'react'
import { type Epica, type EpicaMilestone, type EpicaLink, type Iniciativa, type ObjetivoUnit, type EpicaTask, type EpicaFeature } from '@/lib/supabase'
import { type FaltaPaso, type CuandoPaso } from '@/lib/siguientePaso'
import type { Dispatch, JSX, RefObject, SetStateAction } from 'react'
import type { EpicasDatos } from './useEpicas'
import type { AccionesTarea } from './useAccionesTarea'
import type { useFilasTarea } from './FilasTarea'
/* ─── Épica destacada: objetivos, features, iniciativas, rutinas y tareas (paso 4.5 del plan) ───
   Salió de EpicasDashboard.tsx el 2026-12-03 tal cual (paso 4 de docs/plan-partir-epicas.md).
   Recibe datos, acciones, filasTarea y el estado de pantalla que lee o cambia (ui); el estado que sólo usa esta pieza vive aquí. */

/** Tarea de la épica con su índice en featured.tasks (como `indexed` en EpicasDashboard). */
export type FilaTarea = EpicaTask & { _i: number }
export type ObjSel =
  | { kind: 'epica' }
  | { kind: 'feature'; fId: string }
  | { kind: 'iniciativa'; fId: string; iniId: string }
  | { kind: 'sinIniciativa'; fId: string }
  | { kind: 'sinFeature' }

export type UiEpicaDestacada = {
  budgetOf: (e: Epica) => number
  chipMenuRect: DOMRect | null
  crearPrimerPaso: (fp: FaltaPaso, titulo: string, cuando: CuandoPaso) => boolean
  doneItems: FilaTarea[]
  doneMonths: { label: string; items: FilaTarea[]; }[]
  editing: EpicDraft | null
  editInline: boolean
  epicFeatureFilter: string
  epicFilter: "todas" | "alta" | "vencidas" | "estancada" | "multidia" | "arrastre" | "planeadas" | "sinplan"
  epicIniciativaFilter: string
  epicObjFilter: string
  epicSort: "prioridad" | "entrega" | "feature" | "grupo" | "manual" | "hacer" | "progreso" | "nombre" | "creada"
  epicSortCmp: (a: FilaTarea, b: FilaTarea) => number
  epicTab: "tareas" | "objetivos"
  faltaPasoMap: Map<string, FaltaPaso>
  featQuickAdd: boolean
  featQuickName: string
  featured: Epica
  featureEditKey: string | null
  featureOptions: EpicaFeature[]
  filteredActive: FilaTarea[]
  indexed: FilaTarea[]
  investedThisWeek: (e: Epica) => number
  linkAltaPara: string | null
  objOfTask: (tid?: string | undefined) => EpicaMilestone | undefined
  objSel: ObjSel
  pasoRecien: { tiene: (id: string) => boolean; marcar: (id: string) => void; }
  pasoUltimo: RefObject<Map<string, FaltaPaso>>
  passEpicChip: (t: FilaTarea) => boolean
  passEpicFilter: (t: FilaTarea) => boolean
  patchFeature: (epicaId: string, featureId: string, patch: Partial<EpicaFeature>) => void
  patchIniciativa: (epicaId: string, featureId: string, iniciativaId: string, patch: Partial<Iniciativa>) => void
  renderEditor: (inline?: boolean) => JSX.Element | null
  setChipMenuRect: Dispatch<SetStateAction<DOMRect | null>>
  setEpicBudgets: Dispatch<SetStateAction<Record<string, number>>>
  setEpicFeatureFilter: Dispatch<SetStateAction<string>>
  setEpicFilter: Dispatch<SetStateAction<"todas" | "alta" | "vencidas" | "estancada" | "multidia" | "arrastre" | "planeadas" | "sinplan">>
  setEpicIniciativaFilter: Dispatch<SetStateAction<string>>
  setEpicObjFilter: Dispatch<SetStateAction<string>>
  setEpicSort: Dispatch<SetStateAction<"prioridad" | "entrega" | "feature" | "grupo" | "manual" | "hacer" | "progreso" | "nombre" | "creada">>
  setEpicTab: Dispatch<SetStateAction<"tareas" | "objetivos">>
  setFeatQuickAdd: Dispatch<SetStateAction<boolean>>
  setFeatQuickName: Dispatch<SetStateAction<string>>
  setFeatureEditKey: Dispatch<SetStateAction<string | null>>
  setLinkAltaPara: Dispatch<SetStateAction<string | null>>
  setMilestonePick: Dispatch<SetStateAction<{ eId: string; mId: string; } | null>>
  setObjSel: Dispatch<SetStateAction<ObjSel>>
  setRoutineStat: Dispatch<SetStateAction<{ eId: string; ri: number; } | null>>
  setTaskView: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  setWaitEditKey: Dispatch<SetStateAction<string | null>>
  setWaitTaskPickerKey: Dispatch<SetStateAction<string | null>>
  sinPasoFeatured: FaltaPaso[]
  sinPasoPorFeat: Map<string, number>
  taskEdit: { epicId: string; tid: string | null; } | null
  taskGroups: { key: string; color: string; label: string; items: FilaTarea[]; }[]
  today: string
}

export function useEpicaDestacada(datos: EpicasDatos, acciones: AccionesTarea, filasTarea: ReturnType<typeof useFilasTarea>, ui: UiEpicaDestacada) {
  const { epicsRef, estMinReady, featLinksClock, featLinksQ, featuresReady, iniciativaIdReady, ordenReady, patchEpic, setEpics, showToast, snapshot, undoToast, weekBudgetReady } = datos
  const { commitQuickFeature, openTaskEdit, patchObjetivo, renderEstControl, revertYAvisa, setTaskDue, setTaskEstMin, setTaskFeature, setTaskIniciativa, setTaskPlan, setTaskStatus, setTaskTitle, setTaskUbicacion } = acciones
  const { addTaskInline, cycleDifficulty, openEdit, renderIniciativaFilterChipsInline, setPriorityVal, ubicacionDeFiltro } = filasTarea
  const { budgetOf, chipMenuRect, crearPrimerPaso, doneItems, doneMonths, editInline, editing, epicFeatureFilter, epicFilter, epicIniciativaFilter, epicObjFilter, epicSort, epicSortCmp, epicTab, faltaPasoMap, featQuickAdd, featQuickName, featureEditKey, featureOptions, featured, filteredActive, indexed, investedThisWeek, linkAltaPara, objOfTask, objSel, pasoRecien, pasoUltimo, passEpicChip, passEpicFilter, patchFeature, patchIniciativa, renderEditor, setChipMenuRect, setEpicBudgets, setEpicFeatureFilter, setEpicFilter, setEpicIniciativaFilter, setEpicObjFilter, setEpicSort, setEpicTab, setFeatQuickAdd, setFeatQuickName, setFeatureEditKey, setLinkAltaPara, setMilestonePick, setObjSel, setRoutineStat, setTaskView, setWaitEditKey, setWaitTaskPickerKey, sinPasoFeatured, sinPasoPorFeat, taskEdit, taskGroups, today } = ui
  const [showDone, alternarDone] = useAbierta('epicas.destacada.terminadas.abierta.v1', false)
  const [showArchivedEpic, alternarArchivadas] = useAbierta('epicas.destacada.archivadas.abierta.v1', false)   // ver archivadas dentro de la épica
  const [abTareas, alternarTareas] = useAbierta('epicas.destacada.tareas.abierta.v1')
  const [abRutinas, alternarRutinas] = useAbierta('epicas.destacada.rutinas.abierta.v1')
  const [abFuente, alternarFuente] = useAbierta('epicas.destacada.fuente.abierta.v1')
  const [routineWeek, setRoutineWeek] = useState<string>(() => mondayISO(todayISO())) // lunes de la semana de rutinas en vista
  const [tasksExpanded, setTasksExpanded] = useState(false)   // ver todas las tareas activas de la épica destacada
  const [ligasTodas, setLigasTodas] = useState(false)   // ver todas las ligas de la épica (se muestran 7)
  const [fechaEdit, setFechaEdit] = useState<string | null>(null)   // `${tareaId}:plan|due` con el campo de fecha abierto en la fila
  const altaLinkAbierta = useCallback(() => setLinkAltaPara(null), [])
  const [epicDrag, setEpicDrag] = useState<string | null>(null)     // tarea arrastrada en el panel de la épica
  const [epicDropTo, setEpicDropTo] = useState<number | null>(null) // índice destino durante el arrastre
  const epicDragRef = useRef<{ id: string; y: number; moved: boolean } | null>(null)
  const epicListRef = useRef<HTMLDivElement>(null)
  const [iniOpenFeatureId, setIniOpenFeatureId] = useState<string | null>(null)  // qué tarjeta de Feature muestra sus Iniciativas, en la página de la épica destacada
  const [quickObjOwner, setQuickObjOwner] = useState<string | null>(null)   // 'epica' o un featureId: de quién es el "+ Objetivo" con el input abierto
  const [quickObjName, setQuickObjName] = useState('')
  const [quickIniFeature, setQuickIniFeature] = useState<string | null>(null)   // featureId con el "+ Iniciativa" abierto
  const [quickIniName, setQuickIniName] = useState('')
  const [objDelConfirm, setObjDelConfirm] = useState<string | null>(null)   // id de objetivo/iniciativa en "¿Seguro? Sí/No"
  const [objTaskFilter, setObjTaskFilter] = useState<'abiertas' | 'todas' | 'hechas'>('abiertas')
  const [objQuickTask, setObjQuickTask] = useState<string | null>(null)   // clave `${fId}:${iniId ?? ''}` de la línea de alta activa
  const [objQuickTaskName, setObjQuickTaskName] = useState('')
  const [objNewTipo, setObjNewTipo] = useState<'metrica' | 'hito'>('metrica')
  const [ubicNuevo, setUbicNuevo] = useState<'feature' | 'iniciativa' | null>(null)   // dentro de ese popover: qué se está creando al vuelo
  const [ubicNuevoNombre, setUbicNuevoNombre] = useState('')
  const setEpicBudget = (id: string, hours: number) => {
    const h = hours > 0 ? Math.round(hours) : 0
    if (weekBudgetReady.current) { patchEpic(id, { week_budget: h > 0 ? h : null }); return }
    setEpicBudgets(prev => {
      const next = { ...prev }; if (h > 0) next[id] = h; else delete next[id]
      try { localStorage.setItem('advl_epicas_budget', JSON.stringify(next)) } catch { /* noop */ }
      return next
    })
  }
  const toggleRoutineDay = (e: Epica, ri: number, di: number) => {
    const routines = clone(e.routines)
    const r = routines[ri]
    if (!r.weeks) r.weeks = {}
    const wk = (r.weeks[routineWeek] && r.weeks[routineWeek].length === 7)
      ? r.weeks[routineWeek] : [false, false, false, false, false, false, false]
    wk[di] = !wk[di]
    r.weeks[routineWeek] = wk
    if (routineWeek === mondayISO(todayISO())) r.days = wk   // mantiene `days` sincronizado con la semana actual
    patchEpic(e.id, { routines })
  }
  /** Mueve una tarea dentro de su épica y reasigna el orden (10,20,30…).
   *  Requiere sql/epicas-04-orden-tareas.sql. */
  /** Reordena la tarea `id` a la posición `to` dentro del orden manual actual
   *  de la épica (la lista visible en el panel). Reasigna orden 10,20,30… */
  const dropTaskInEpic = (e: Epica, ordered: { _i: number }[], id: string, to: number) => {
    const from = ordered.findIndex(x => e.tasks[x._i]?.id === id)
    if (from < 0) return
    let ins = to > from ? to - 1 : to
    ins = Math.max(0, Math.min(ins, ordered.length - 1))
    if (ins === from) return
    const seq = ordered.map(x => e.tasks[x._i]) // orden visible actual
    const [m] = seq.splice(from, 1); seq.splice(ins, 0, m)
    // Sólo se reparten los lugares de las tareas VISIBLES (las que el filtro esconde no se mueven): antes se
    // renumeraba toda la épica como [visibles, …resto] y eso desordenaba Roadmap › Prioridad. Con «Deshacer».
    if (!ordenReady.current) return
    const cambios = reordenarSubconjunto(e.tasks, seq.map(t => t.id!).filter(Boolean))
    if (!cambios.size) return
    const snaps = snapshot([e.id])
    const tasks = clone(e.tasks)
    tasks.forEach(t => { const o = t.id ? cambios.get(t.id) : undefined; if (o !== undefined) t.orden = o })
    patchEpic(e.id, { tasks })
    undoToast(`Moviste «${m.t}»`, snaps)
  }
  /** Fija como el orden del Roadmap (`tareas.orden`) el orden con que se ve la lista: `ids` = las tareas visibles
   *  en ese orden. Las que el filtro esconde no se mueven (se reparten SUS lugares entre las visibles). */
  const fijarOrdenEpica = (e: Epica, ids: string[]) => {
    if (!ordenReady.current) { showToast('Corre sql/epicas-04-orden-tareas.sql para guardar el orden', true); return }
    const cambios = reordenarSubconjunto(e.tasks, ids)
    if (!cambios.size) { showToast('Ya estaban en ese orden'); return }
    const snaps = snapshot([e.id])
    const tasks = clone(e.tasks)
    tasks.forEach(t => { const o = t.id ? cambios.get(t.id) : undefined; if (o !== undefined) t.orden = o })
    patchEpic(e.id, { tasks })
    setEpicSort('manual')
    undoToast(`Orden fijado · ${ids.length} ${ids.length === 1 ? 'tarea' : 'tareas'}`, snaps)
  }
  // Drag por manija (pointer events) en el panel de la épica
  const onEpicGripDown = (ev: React.PointerEvent, id: string) => {
    ev.preventDefault(); ev.stopPropagation()
    epicDragRef.current = { id, y: ev.clientY, moved: false }
    setEpicDrag(id)
    try { (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId) } catch { /* noop */ }
  }
  const epicDropIndex = (clientY: number) => {
    const rows = Array.from(epicListRef.current?.querySelectorAll('[data-epic-row]') || []) as HTMLElement[]
    for (let k = 0; k < rows.length; k++) { const r = rows[k].getBoundingClientRect(); if (clientY < r.top + r.height / 2) return k }
    return rows.length
  }
  const onEpicGripMove = (ev: React.PointerEvent) => { if (!epicDragRef.current) return; epicDragRef.current.moved = true; setEpicDropTo(epicDropIndex(ev.clientY)) }
  const onEpicGripUp = (ev: React.PointerEvent, ordered: { _i: number }[]) => {
    const d = epicDragRef.current; epicDragRef.current = null
    const to = epicDropIndex(ev.clientY)
    setEpicDrag(null); setEpicDropTo(null)
    if (d?.moved) dropTaskInEpic(featured, ordered, d.id, to)
  }
  const onEpicGripCancel = () => { epicDragRef.current = null; setEpicDrag(null); setEpicDropTo(null) }
  /** Cambia el valor actual de CUALQUIER objetivo (de la épica o de un Feature — `scopeEpica` sólo
   *  importa para milestoneDone/Progress si se mide "con tareas cerradas"). Reemplaza a la vieja
   *  setMilestoneCurrent (que sólo indexaba e.kpis, no servía para objetivos de Feature). */
  const setObjetivoCurrent = (scopeEpica: Epica, m: EpicaMilestone, value: number) => {
    const current = Number.isFinite(value) ? value : undefined
    const antes = milestoneDone(m, scopeEpica)
    const ahora = milestoneDone({ ...m, current }, scopeEpica)
    const patch: Partial<EpicaMilestone> = { current }
    if (ahora && !antes) { patch.done = true; patch.doneAt = todayISO() }
    if (!ahora && antes && m.done && m.doneAt) { patch.done = false; patch.doneAt = undefined }
    patchObjetivo(scopeEpica.id, m.id, patch)
    if (ahora && !antes) showToast(`✦ Objetivo cumplido: ${m.t}`)
  }
  /** Crea un objetivo (métrica, por defecto — se puede pasar a hito con el toggle de la tarjeta)
   *  directo desde la vista "Objetivos" de la épica destacada, sin abrir el editor completo. Mismo
   *  criterio optimista + fire-and-forget que commitQuickFeature. */
  const commitQuickObjetivo = (epicaId: string, featureId: string | null, name: string, tipo: 'metrica' | 'hito' = 'metrica') => {
    const t = name.trim()
    if (!t) return
    const nk: EpicaMilestone = { id: uid(), t, tipo, ...(tipo === 'hito' ? { hitoEstado: 'pendiente' as const } : {}) }
    setEpics(list => list.map(e => {
      if (e.id !== epicaId) return e
      if (!featureId) return { ...e, kpis: [...(e.kpis || []), nk] }
      return { ...e, features: (e.features || []).map(f => (f.id === featureId ? { ...f, kpis: [...(f.kpis || []), nk] } : f)) }
    }))
    const revert = (e: Epica): Epica => {
      if (!featureId) return { ...e, kpis: (e.kpis || []).filter(k => k.id !== nk.id) }
      return { ...e, features: (e.features || []).map(f => (f.id === featureId ? { ...f, kpis: (f.kpis || []).filter(k => k.id !== nk.id) } : f)) }
    }
    fetch('/api/objetivos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: nk.id, epicaId: featureId ? undefined : epicaId, featureId: featureId || undefined, t, tipo, hitoEstado: tipo === 'hito' ? 'pendiente' : undefined }) })
      .then(r => r.json()).then(j => { if (!j.ok) revertYAvisa(epicaId, revert, 'No se pudo crear el objetivo') })
      .catch(() => revertYAvisa(epicaId, revert, 'No se pudo crear el objetivo'))
  }
  /** Links de UN feature. No usa patchFeature: cada guardado parte de los links VIVOS (epicsRef, que
   *  se adelanta aquí mismo) para que dos seguidos no se pisen, y la red va en fila por feature. Si
   *  uno falla se regresa SÓLO ese feature a lo último confirmado, salvo que ya venga otro guardado
   *  detrás: ése manda la lista completa y es el que decide. */
  const saveFeatureLinks = (epicaId: string, featureId: string, update: (links: EpicaLink[]) => EpicaLink[]) => {
    const feat = epicsRef.current.find(e => e.id === epicaId)?.features?.find(f => f.id === featureId)
    if (!feat) return
    const before = feat.links || []
    const next = update(before)
    if (JSON.stringify(next) === JSON.stringify(before)) return
    const put = (links: EpicaLink[]) => (e: Epica): Epica => (e.id !== epicaId ? e : {
      ...e, features: (e.features || []).map(f => {
        if (f.id !== featureId) return f
        const { links: _old, ...rest } = f; void _old
        return links.length ? { ...rest, links } : rest
      }),
    })
    const q = featLinksQ.current.get(featureId) || { seq: 0, pending: 0, ok: before, chain: Promise.resolve(), at: 0 }
    if (!q.pending) q.ok = before   // sin nada en vuelo, lo que se ve ES lo confirmado
    const seq = ++q.seq
    q.pending++
    q.at = ++featLinksClock.current
    featLinksQ.current.set(featureId, q)
    epicsRef.current = epicsRef.current.map(put(next))
    setEpics(list => list.map(put(next)))
    q.chain = q.chain.then(async () => {
      let falla: string | null = 'No se pudo guardar el link'
      try {
        const r = await fetch(`/api/features/${featureId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ links: next }) })
        const j = await r.json().catch(() => null)
        if (j?.ok) falla = null
        else if (j?.needsMigration) falla = 'Para guardar links corre sql/epicas-25-feature-links.sql en Supabase'
      } catch { /* sin red: cuenta como fallo */ }
      q.pending--
      q.at = ++featLinksClock.current
      if (!falla) { q.ok = next; return }
      if (q.seq !== seq) return
      epicsRef.current = epicsRef.current.map(put(q.ok))
      setEpics(list => list.map(put(q.ok)))
      showToast(falla, true)
    })
  }
  const addFeatureLink = (epicaId: string, featureId: string, link: EpicaLink) =>
    saveFeatureLinks(epicaId, featureId, ls => (ls.length >= MAX_FEATURE_LINKS ? ls : [...ls, link]))
  const editFeatureLink = (epicaId: string, featureId: string, prev: EpicaLink, link: EpicaLink) =>
    saveFeatureLinks(epicaId, featureId, ls => {
      const i = ls.findIndex(sameLink(prev))
      return i < 0 ? ls : ls.map((x, k) => (k === i ? link : x))
    })
  const removeFeatureLink = (epicaId: string, featureId: string, link: EpicaLink) => {
    const at = (epicsRef.current.find(e => e.id === epicaId)?.features?.find(f => f.id === featureId)?.links || []).findIndex(sameLink(link))
    if (at < 0) return
    saveFeatureLinks(epicaId, featureId, ls => { const i = ls.findIndex(sameLink(link)); return i < 0 ? ls : ls.filter((_, k) => k !== i) })
    showToast(`Quitaste «${link.l || linkDomain(link.url) || 'el link'}»`, false, {
      label: 'Deshacer',
      fn: () => saveFeatureLinks(epicaId, featureId, ls => (ls.some(sameLink(link)) || ls.length >= MAX_FEATURE_LINKS ? ls : [...ls.slice(0, at), link, ...ls.slice(at)])),
    })
  }
  /** Prompt de siguiente paso de una iniciativa (o su "Bloqueada · espera «X»"), si le falta paso
   *  o lo acaba de recibir (así se alcanza a ver el "✓ Creada"). null si no aplica. */
  const renderSiguientePaso = (iniId: string, style?: CSSProperties) => {
    const fp = faltaPasoMap.get(iniId) || (pasoRecien.tiene(iniId) ? pasoUltimo.current.get(iniId) : undefined)
    if (!fp) return null
    return (
      <SiguientePaso key={`paso:${iniId}`} nombre={fp.ini.nombre} hoy={today} inputId={`paso-${iniId}`}
        bloqueadaPor={fp.bloqueadaPor?.nombre} style={style}
        onCrear={(titulo, cuando) => crearPrimerPaso(fp, titulo, cuando)} />
    )
  }
  /** Lleva a la iniciativa (feature + chip en la pestaña Tareas) y abre su prompt con el teclado. */
  const irAPaso = (fp: FaltaPaso) => abrirPaso(fp.ini.id, () => {
    setEpicTab('tareas')
    setEpicFeatureFilter(fp.featureId)
    setEpicIniciativaFilter(fp.ini.id)
  }, true)
  /** Elimina un objetivo (de la épica o de cualquiera de sus features — se busca en ambos lados). */
  const deleteObjetivo = (epicaId: string, objetivoId: string) => {
    // Para poder devolverlo a su sitio si falla, hay que recordar DE DÓNDE lo borramos
    // (kpis de la épica, o de cuál feature) — no sólo cómo era.
    const cur = epicsRef.current.find(e => e.id === epicaId)
    const prevInEpic = cur ? (cur.kpis || []).find(k => k.id === objetivoId) : undefined
    const prevInFeature = !prevInEpic && cur ? (cur.features || []).find(f => (f.kpis || []).some(k => k.id === objetivoId)) : undefined
    const prevObjetivo = prevInEpic || prevInFeature?.kpis?.find(k => k.id === objetivoId)
    setEpics(list => list.map(e => (e.id !== epicaId ? e : {
      ...e,
      kpis: (e.kpis || []).filter(k => k.id !== objetivoId),
      features: (e.features || []).map(f => ({ ...f, kpis: (f.kpis || []).filter(k => k.id !== objetivoId) })),
    })))
    const revert = (e: Epica): Epica => {
      if (!prevObjetivo) return e
      if (prevInEpic) return { ...e, kpis: [...(e.kpis || []), prevObjetivo] }
      if (prevInFeature) return { ...e, features: (e.features || []).map(f => (f.id === prevInFeature.id ? { ...f, kpis: [...(f.kpis || []), prevObjetivo] } : f)) }
      return e
    }
    fetch(`/api/objetivos/${objetivoId}`, { method: 'DELETE' })
      .then(r => r.json()).then(j => { if (!j.ok) revertYAvisa(epicaId, revert, 'No se pudo eliminar el objetivo') })
      .catch(() => revertYAvisa(epicaId, revert, 'No se pudo eliminar el objetivo'))
  }
  /** Crea una Iniciativa dentro de un Feature directo desde "Objetivos" o desde el chip de ubicación de
   *  una tarea, sin el editor completo. Devuelve el id nuevo (o null) para poder asignarla de una vez. */
  const commitQuickIniciativa = (epicaId: string, featureId: string, name: string): string | null => {
    const nombre = name.trim()
    if (!nombre) return null
    const ni: Iniciativa = { id: uid(), featureId, epicaId, nombre, estado: 'pendiente' }
    setEpics(list => list.map(e => (e.id !== epicaId ? e : {
      ...e, features: (e.features || []).map(f => (f.id === featureId ? { ...f, iniciativas: [...(f.iniciativas || []), ni] } : f)),
    })))
    const revert = (e: Epica): Epica => ({ ...e, features: (e.features || []).map(f => (f.id === featureId ? { ...f, iniciativas: (f.iniciativas || []).filter(i => i.id !== ni.id) } : f)) })
    fetch('/api/iniciativas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: ni.id, featureId, epicaId, nombre }) })
      .then(r => r.json()).then(j => { if (!j.ok) revertYAvisa(epicaId, revert, 'No se pudo crear la iniciativa') })
      .catch(() => revertYAvisa(epicaId, revert, 'No se pudo crear la iniciativa'))
    return ni.id
  }
  const deleteIniciativa = (epicaId: string, featureId: string, iniciativaId: string) => {
    const prevIniciativa = epicsRef.current.find(e => e.id === epicaId)?.features?.find(f => f.id === featureId)?.iniciativas?.find(i => i.id === iniciativaId)
    setEpics(list => list.map(e => (e.id !== epicaId ? e : {
      ...e, features: (e.features || []).map(f => (f.id !== featureId ? f : { ...f, iniciativas: (f.iniciativas || []).filter(i => i.id !== iniciativaId) })),
    })))
    const revert = (e: Epica): Epica => {
      if (!prevIniciativa) return e
      return { ...e, features: (e.features || []).map(f => (f.id !== featureId ? f : { ...f, iniciativas: [...(f.iniciativas || []), prevIniciativa] })) }
    }
    fetch(`/api/iniciativas/${iniciativaId}`, { method: 'DELETE' })
      .then(r => r.json()).then(j => { if (!j.ok) revertYAvisa(epicaId, revert, 'No se pudo eliminar la iniciativa') })
      .catch(() => revertYAvisa(epicaId, revert, 'No se pudo eliminar la iniciativa'))
  }
  /** Par de fechas inicio→fin con su duración en vivo y, si está en curso, la barra de
   *  cuánto se lleva corrido. Una sola implementación para Feature, Iniciativa y Épica. */
  const renderRangoFechas = (desde: string | undefined | null, hasta: string | undefined | null, onDesde: (v: string) => void, onHasta: (v: string) => void, accent: string) => {
    const dur = duracionLabel(desde, hasta, today)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <input type="date" value={desde || ''} onChange={ev => { if (fechaSensata(ev.target.value)) onDesde(ev.target.value) }} title="Desde" style={dateInp} />
          <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.35)' }}>→</span>
          <input type="date" value={hasta || ''} onChange={ev => { if (fechaSensata(ev.target.value)) onHasta(ev.target.value) }} title="Para" style={dateInp} />
          <span title={dur.detalle} style={{
            display: 'inline-flex', alignItems: 'center', borderRadius: 99, padding: '2px 9px',
            font: '700 10.5px var(--font-ui)', whiteSpace: 'nowrap', color: dur.c, background: dur.bg, border: `1px solid ${dur.border}`,
          }}>⏱ {dur.texto}</span>
          {dur.fase === 'enCurso' && dur.restante && renderPlazoChip(dur.restante)}
        </div>
        {dur.nota && <span style={{ fontSize: 10, color: '#B0522E' }}>⚠ {dur.nota}</span>}
        {dur.fase === 'enCurso' && dur.avance != null && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <span style={{ flex: 1, height: 4, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden', maxWidth: 220 }}>
              <span style={{ display: 'block', width: `${dur.avance * 100}%`, height: '100%', background: accent }} />
            </span>
            <span style={{ fontSize: 10, color: 'rgba(20,35,61,0.5)', whiteSpace: 'nowrap' }}>{dur.transcurrido}</span>
          </div>
        )}
      </div>
    )
  }
  /** Tarjeta de UN objetivo — métrica o hito — para la vista "Objetivos" (y para la tarjeta de KPIs
   *  de la épica destacada, que reusa esta misma tarjeta). `scopeEpica` es `featured` para un
   *  objetivo de la épica, o `{...featured, tasks: featTasks}` para uno de un Feature — sólo afecta
   *  qué tareas cuentan si el objetivo se mide "con tareas cerradas". `accent` es el color de la
   *  barra de avance (el de la épica o el del Feature). Instant-save: cada cambio pega directo. */
  const renderObjetivoCard = (k: EpicaMilestone, scopeEpica: Epica, accent: string, onSetCurrent: (v: number) => void, onPatch: (patch: Partial<EpicaMilestone>) => void, onDelete: () => void, full = false) => {
    const esHito = k.tipo === 'hito'
    const unitLabel = k.unit === 'otro' ? (k.unitLabel || '') : (k.unit || '')
    // Vacío ⇒ null explícito: /api/objetivos/[id] convierte a null cualquier cosa que no sea
    // number, así que mandar el string crudo del input borraría el dato sin avisar.
    const num = (v: string) => (v.trim() === '' ? undefined : Number(v))
    const borrar = objDelConfirm === k.id
      ? (
        <span style={{ display: 'inline-flex', gap: 6, fontSize: 10.5, fontWeight: 700, flexShrink: 0 }}>
          <button onClick={() => { onDelete(); setObjDelConfirm(null) }} style={{ border: 'none', background: 'transparent', color: '#B0522E', cursor: 'pointer', fontWeight: 800 }}>Sí</button>
          <button onClick={() => setObjDelConfirm(null)} style={{ border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.5)', cursor: 'pointer' }}>No</button>
        </span>
      )
      : <button onClick={() => (full ? setObjDelConfirm(k.id) : onDelete())} aria-label="Eliminar objetivo" title="Eliminar" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.3)', fontSize: 13, flexShrink: 0 }}>✕</button>
    // Título: NUNCA value+onChange — cada setEpics re-renderiza el componente entero y el input
    // perdería el foco por tecla. Se siembra con defaultValue y se guarda en blur/Enter.
    const titulo = full
      ? (
        <input defaultValue={k.t} key={`obj:${k.id}:t`} aria-label="Nombre del objetivo"
          onKeyDown={ev => { if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur(); if (ev.key === 'Escape') { ev.stopPropagation(); (ev.target as HTMLInputElement).value = k.t; (ev.target as HTMLInputElement).blur() } }}
          onBlur={ev => { const v = ev.target.value.trim(); if (!v) { ev.target.value = k.t; return } if (v !== k.t) onPatch({ t: v }) }}
          style={{ flex: 1, minWidth: 0, border: '1px solid transparent', borderRadius: 7, padding: '3px 6px', font: '700 12.5px var(--font-ui)', color: '#16365F', background: 'transparent', outline: 'none' }} />
      )
      : <span style={{ font: '700 11.5px var(--font-ui)', color: '#16365F', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k.t}</span>

    if (esHito) {
      const st = k.hitoEstado || 'pendiente'
      const pz = plazoLabel(k.due, today, { hecho: st === 'logrado' })
      const c = st === 'logrado' ? '#2E6E6E' : pz.tono === 'vencido' ? '#B0522E' : '#A87A2C'
      return (
        <div key={k.id} style={{ borderRadius: 12, padding: full ? '13px 14px' : '11px 13px', background: st === 'logrado' ? 'rgba(62,142,142,0.08)' : full ? '#fff' : 'rgba(15,35,64,0.02)', border: st === 'logrado' ? '1px solid rgba(62,142,142,0.38)' : '1px solid rgba(15,35,64,0.10)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 7 }}>
            <button onClick={() => onPatch({ tipo: 'metrica' })} title="Es un hito · cambiar a métrica" style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'transparent', fontSize: 13, color: '#A87A2C' }}>◆</button>
            {titulo}
            {borrar}
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 7 }}>
            {(['pendiente', 'en_curso', 'logrado'] as const).map(s => {
              const on = st === s
              return (
                <button key={s} onClick={() => onPatch(s === 'logrado' ? { hitoEstado: 'logrado', fechaLogrado: todayISO(), done: true, doneAt: todayISO() } : { hitoEstado: s, fechaLogrado: undefined, done: undefined, doneAt: undefined })}
                  style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 10.5, fontWeight: 700, border: on ? `1px solid ${c}` : '1px solid rgba(15,35,64,0.12)', background: on ? hexA(c, 0.12) : '#fff', color: on ? c : 'rgba(20,35,61,0.55)' }}>
                  {s === 'pendiente' ? 'Pendiente' : s === 'en_curso' ? 'En curso' : '✓ Logrado'}
                </button>
              )
            })}
          </div>
          {full ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
              <span style={objEyebrow}>Para</span>
              <input type="date" value={k.due || ''} onChange={ev => { if (fechaSensata(ev.target.value)) onPatch({ due: ev.target.value || undefined }) }} style={dateInp} />
              {renderPlazoChip(pz)}
              {st === 'logrado' && (
                <>
                  <span style={objEyebrow}>Logrado</span>
                  <input type="date" value={k.fechaLogrado || ''} onChange={ev => { if (fechaSensata(ev.target.value)) onPatch({ fechaLogrado: ev.target.value || undefined }) }} style={dateInp} />
                </>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 10.5, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}>
                {st === 'logrado' ? `Logrado${k.fechaLogrado ? ' · ' + fmtDue(k.fechaLogrado) : ''}` : k.due ? `Para ${fmtDue(k.due)}` : 'Sin fecha'}
              </span>
              {st !== 'logrado' && renderPlazoChip(pz)}
            </div>
          )}
        </div>
      )
    }
    const { cur, target, pct, hasMeta } = milestoneProgress(k, scopeEpica)
    const hecho = milestoneDone(k, scopeEpica)
    const pz = plazoLabel(k.due, today, { hecho })
    const c = hecho ? '#2E6E6E' : pz.tono === 'vencido' ? '#B0522E' : '#A87A2C'
    return (
      <div key={k.id} title={k.auto ? 'Se mide con las tareas cerradas' : undefined}
        style={{ borderRadius: 12, padding: full ? '13px 14px' : '11px 13px', background: hecho ? 'rgba(62,142,142,0.08)' : full ? '#fff' : 'rgba(15,35,64,0.02)', border: hecho ? '1px solid rgba(62,142,142,0.38)' : '1px solid rgba(15,35,64,0.10)', ...(full ? { minHeight: 188 } : {}) }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 7 }}>
          <button onClick={() => onPatch({ tipo: 'hito' })} title="Es una métrica · cambiar a hito" style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'transparent', fontSize: 12, color: '#A87A2C' }}>▤</button>
          {titulo}
          {hecho && <span style={{ font: '700 9.5px var(--font-ui)', color: '#2E6E6E', background: 'rgba(62,142,142,0.16)', borderRadius: 99, padding: '2px 8px', whiteSpace: 'nowrap' }}>✦ Cumplido</span>}
          {!hecho && k.auto && <span style={{ font: '700 9px var(--font-ui)', color: 'rgba(20,35,61,0.45)' }}>auto</span>}
          {borrar}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6, flexWrap: 'wrap' }}>
          {k.auto ? (
            <span className="serif" style={{ fontWeight: 600, fontSize: 24, lineHeight: 1, color: '#10233F' }}>{cur}</span>
          ) : (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <button onClick={() => onSetCurrent((k.current ?? 0) - 1)} aria-label="Bajar avance" title="−1"
                style={{ height: 22, width: 22, borderRadius: 6, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.6)', fontSize: 13, lineHeight: 1 }}>−</button>
              <input type="number" defaultValue={cur} key={`${k.id}-${cur}`}
                onBlur={ev => { const v = Number(ev.target.value); if (v !== cur) onSetCurrent(v) }}
                onKeyDown={ev => { if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur() }}
                aria-label={`Avance de ${k.t}`}
                className="serif" style={{ width: 62, textAlign: 'center', fontWeight: 600, fontSize: 22, lineHeight: 1, color: '#10233F', border: '1px solid transparent', borderRadius: 7, padding: '2px 4px', background: 'transparent', outline: 'none' }} />
              <button onClick={() => onSetCurrent((k.current ?? 0) + 1)} aria-label="Subir avance" title="+1"
                style={{ height: 22, width: 22, borderRadius: 6, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.6)', fontSize: 13, lineHeight: 1 }}>+</button>
            </span>
          )}
          <span style={{ fontSize: 12, color: 'rgba(20,35,61,0.45)' }}>/</span>
          {full ? (
            <>
              <input type="number" placeholder="meta" defaultValue={k.target ?? ''} key={`obj:${k.id}:target`} aria-label="Meta"
                onKeyDown={ev => { if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur() }}
                onBlur={ev => { const v = num(ev.target.value); if (v !== k.target) onPatch({ target: v }) }}
                style={{ ...inpNarrow, flex: '0 0 66px', width: 66, fontSize: 12 }} />
              <select value={k.unit || ''} aria-label="Unidad"
                onChange={ev => onPatch({ unit: (ev.target.value || undefined) as ObjetivoUnit | undefined, unitLabel: ev.target.value === 'otro' ? k.unitLabel : undefined })}
                style={{ ...dateInp, cursor: 'pointer', minWidth: 92 }}>
                <option value="">unidad…</option>
                {UNIT_OPTS.map(([u, l]) => <option key={u} value={u}>{l}</option>)}
              </select>
              {k.unit === 'otro' && (
                <input placeholder="ej. clientes" defaultValue={k.unitLabel || ''} key={`obj:${k.id}:ul`} aria-label="Unidad libre"
                  onBlur={ev => { const v = ev.target.value.trim(); if (v !== (k.unitLabel || '')) onPatch({ unitLabel: v || undefined }) }}
                  style={{ ...inpNarrow, flex: '0 0 92px', width: 92, fontSize: 12 }} />
              )}
            </>
          ) : (
            <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.5)' }}>{target}{unitLabel ? ' ' + unitLabel : ''}</span>
          )}
          <span style={{ flex: 1 }} />
          <span style={{ font: '800 11px var(--font-ui)', color: c }}>{Math.round(pct * 100)}%</span>
        </div>
        {hasMeta && (
          <div style={{ height: 6, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden', marginBottom: 7 }}>
            <div style={{ width: `${pct * 100}%`, height: '100%', background: hecho ? '#2E6E6E' : accent, transition: 'width .4s' }} />
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 2, flexWrap: 'wrap' }}>
          {full
            ? <input type="date" value={k.due || ''} onChange={ev => { if (fechaSensata(ev.target.value)) onPatch({ due: ev.target.value || undefined }) }} aria-label="Fecha objetivo" style={dateInp} />
            : (k.due && <span style={{ fontSize: 10.5, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}>{hecho ? '✓ logrado' : 'Para ' + fmtDue(k.due)}</span>)}
          {renderPlazoChip(pz)}
          <span style={{ flex: 1 }} />
          <button onClick={() => setMilestonePick({ eId: scopeEpica.id, mId: k.id })}
            title="Elegir qué tareas cuentan para este objetivo"
            style={{ cursor: 'pointer', border: 'none', background: 'transparent', padding: 0, fontSize: 10.5, fontWeight: 700, color: (k.taskIds?.length ?? 0) > 0 ? 'rgba(20,35,61,0.55)' : '#A87A2C', textDecoration: 'underline' }}>
            🔗 {(k.taskIds?.length ?? 0) > 0 ? `${k.taskIds!.length} tareas` : 'Ligar tareas'}
          </button>
        </div>
        {full && (
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center', marginTop: 8, paddingTop: 8, borderTop: '1px solid rgba(15,35,64,0.06)' }}>
            <button onClick={() => onPatch({ auto: k.auto ? undefined : 'tareas' })} style={tipoChip(!!k.auto)} title="El avance lo calculan las tareas cerradas ligadas a este objetivo">⟳ Con tareas</button>
            {/* Sin `start`, milestoneProgress no sabe desde dónde bajas y la barra se queda clavada:
                al encender "menos es mejor" se siembra con el valor actual, como en el editor completo. */}
            <button onClick={() => onPatch(k.lowerIsBetter ? { lowerIsBetter: undefined } : { lowerIsBetter: true, start: k.start ?? k.current })} style={tipoChip(!!k.lowerIsBetter)} title="Para metas que bajan: peso, deuda, gastos…">↓ Menos es mejor</button>
            <button onClick={() => onPatch(k.done ? { done: false, doneAt: undefined } : { done: true, doneAt: todayISO() })} style={tipoChip(!!k.done)}>✦ Cumplido</button>
            {k.lowerIsBetter && !k.auto && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, color: 'rgba(20,35,61,0.55)' }} title="Valor de partida: desde dónde empezaste">
                Inicio
                <input type="number" defaultValue={k.start ?? ''} key={`obj:${k.id}:start`}
                  onBlur={ev => { const v = num(ev.target.value); if (v !== k.start) onPatch({ start: v }) }}
                  style={{ ...inpNarrow, flex: '0 0 58px', width: 58, fontSize: 12 }} />
              </label>
            )}
          </div>
        )}
      </div>
    )
  }
  /** Fila de UNA Iniciativa, editable al vuelo (nombre/estado/fechas/responsable), con su barra de
   *  avance calculada de sus propias tareas (% terminadas) — sin tocar la base de datos: es la
   *  métrica de una Iniciativa hoy. Para la vista "Objetivos". */
  const renderIniciativaRowEditable = (ini: Iniciativa, epicaId: string, featureId: string, accent: string) => {
    const iniTasks = featured.tasks.filter(t => t.iniciativaId === ini.id && t.status !== ARCHIVED)
    const doneIni = iniTasks.filter(t => t.status === 'Terminada').length
    const pct = iniTasks.length ? doneIni / iniTasks.length : 0
    const est = iniciativaStyle(ini.estado)
    const P = (patch: Partial<Iniciativa>) => patchIniciativa(epicaId, featureId, ini.id, patch)
    // "Bloqueada por" sólo puede apuntar a una hermana del mismo Feature (la FK es a iniciativas,
    // y cruzar features haría un roadmap imposible de leer). Se resuelve el nombre aquí mismo.
    const hermanas = ((featured.features || []).find(f => f.id === featureId)?.iniciativas || []).filter(i => i.id !== ini.id)
    return (
      <div key={ini.id} style={{ border: '1px solid rgba(15,35,64,0.10)', borderLeft: `3px solid ${accent}`, borderRadius: 10, padding: '10px 12px', background: '#fff' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {faltaPasoMap.has(ini.id) && !faltaPasoMap.get(ini.id)!.bloqueadaPor && <MarcaSinPaso />}
          {/* key SÓLO por id: si lleva el valor dentro, el eco del PATCH remonta el input y se come lo que estás tecleando */}
          <input defaultValue={ini.nombre} key={ini.id} aria-label="Nombre de la iniciativa"
            onKeyDown={ev => { if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur() }}
            onBlur={ev => { const v = ev.target.value.trim(); if (!v) { ev.target.value = ini.nombre; return } if (v !== ini.nombre) P({ nombre: v }) }}
            style={{ flex: 1, minWidth: 0, border: '1px solid transparent', borderRadius: 7, padding: '4px 6px', fontSize: 13, fontWeight: 700, color: '#16365F', background: 'transparent', outline: 'none' }} />
          <span style={{ flexShrink: 0, font: '700 9.5px var(--font-ui)', padding: '2px 8px', borderRadius: 99, background: est.bg, color: est.c }}>{est.label}</span>
          {iniTasks.length > 0 && <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{doneIni}/{iniTasks.length}</span>}
          {objDelConfirm === ini.id ? (
            <span style={{ display: 'inline-flex', gap: 6, fontSize: 10.5, fontWeight: 700, flexShrink: 0 }}>
              <button onClick={() => { deleteIniciativa(epicaId, featureId, ini.id); setObjDelConfirm(null); if (objSel.kind === 'iniciativa' && objSel.iniId === ini.id) setObjSel({ kind: 'feature', fId: featureId }) }} style={{ border: 'none', background: 'transparent', color: '#B0522E', cursor: 'pointer', fontWeight: 800 }}>Sí</button>
              <button onClick={() => setObjDelConfirm(null)} style={{ border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.5)', cursor: 'pointer' }}>No</button>
            </span>
          ) : (
            <button onClick={() => setObjDelConfirm(ini.id)} aria-label="Eliminar iniciativa" title="Eliminar" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.3)', fontSize: 13, flexShrink: 0 }}>✕</button>
          )}
        </div>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 7 }}>
          {INICIATIVA_ESTADOS.map(([st, lbl]) => (
            <button key={st} onClick={() => P({ estado: st })} style={tipoChip(ini.estado === st)}>{lbl}</button>
          ))}
        </div>
        <div style={{ marginTop: 8 }}>
          {renderRangoFechas(ini.fechaInicio, ini.fechaFinObjetivo, v => P({ fechaInicio: v || undefined }), v => P({ fechaFinObjetivo: v || undefined }), accent)}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
          <input defaultValue={ini.responsable || ''} key={`${ini.id}:resp`} placeholder="Responsable"
            onBlur={ev => { const v = ev.target.value.trim(); if (v !== (ini.responsable || '')) P({ responsable: v || undefined }) }}
            style={{ ...inpNarrow, flex: '0 0 130px', width: 130 }} />
          {hermanas.length > 0 && (
            <select value={ini.bloqueadaPor || ''} onChange={ev => P({ bloqueadaPor: ev.target.value || undefined })}
              title="Esta iniciativa no puede avanzar hasta que cierre la otra" style={{ ...dateInp, cursor: 'pointer', maxWidth: 210 }}>
              <option value="">Sin dependencia</option>
              {hermanas.map(h => <option key={h.id} value={h.id}>Depende de: {h.nombre}</option>)}
            </select>
          )}
        </div>
        <textarea defaultValue={ini.descripcion || ''} key={`${ini.id}:desc`} rows={2} placeholder="Descripción — qué es y cómo se ve terminada"
          onBlur={ev => { const v = ev.target.value.trim(); if (v !== (ini.descripcion || '')) P({ descripcion: v || undefined }) }}
          style={{ ...inpSmall, width: '100%', boxSizing: 'border-box', marginTop: 8, resize: 'vertical', fontSize: 12, lineHeight: 1.45 }} />
        {iniTasks.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8 }}>
            <span style={{ flex: 1, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}>
              <span style={{ display: 'block', width: `${pct * 100}%`, height: '100%', background: accent }} />
            </span>
            <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)', flexShrink: 0 }}>{doneIni}/{iniTasks.length} tareas · {Math.round(pct * 100)}%</span>
          </div>
        )}
      </div>
    )
  }
  /** Fila de tarea de la vista Objetivos: TODO editable sin abrir el modal (título, estado,
   *  prioridad, dificultad, estimado, hacer, vence) más el chip de plazo. Escribe SIEMPRE contra
   *  `featured` y `t._i` — pasarle una épica con las tareas filtradas escribiría sobre otra tarea. */
  const renderTaskRowRich = (t: (typeof indexed)[number], accent: string, asignar?: 'feature' | 'iniciativa' | null) => {
    const ts = taskStyle(t.status)
    const done = t.status === 'Terminada'
    const dt = dueTone(t.due, done, today)
    const pz = plazoLabel(t.due || t.plan, today, { hecho: done, verbo: t.due ? 'vence' : 'inicia' })
    // Si el modal está abierto sobre esta misma tarea, su guardado (que reconstruye campo a campo)
    // pisaría lo que se escriba aquí: se bloquea la fila mientras tanto.
    const bloqueada = taskEdit?.tid === t.id
    // Colocar una tarea suelta no debería costar abrir su ficha: cuando la fila vive en una lista de
    // "sin feature" o "sin iniciativa", debajo del título aparece el selector del nivel que le falta.
    const inisDelFeature = (featured.features || []).find(f => f.id === t.featureId)?.iniciativas || []
    const selUbic: CSSProperties = { cursor: 'pointer', border: '1px dashed rgba(194,147,58,0.55)', borderRadius: 7, padding: '2px 6px', font: '700 10.5px var(--font-ui)', color: '#A87A2C', background: 'rgba(194,147,58,0.07)', outline: 'none', maxWidth: '100%' }
    return (
      <div key={t.id ?? t._i} className="ep-obj-task" style={{
        display: 'grid', gridTemplateColumns: OBJ_TASK_COLS, alignItems: 'center', gap: 8,
        padding: '7px 8px', borderBottom: '1px solid rgba(15,35,64,0.06)', borderRadius: 8,
        opacity: done ? 0.6 : 1, background: bloqueada ? 'rgba(194,147,58,0.08)' : 'transparent',
      }}>
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <input defaultValue={t.t} key={`task:${t.id}:t`} disabled={bloqueada} aria-label="Título de la tarea"
            onKeyDown={ev => { if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur(); if (ev.key === 'Escape') { ev.stopPropagation(); (ev.target as HTMLInputElement).value = t.t; (ev.target as HTMLInputElement).blur() } }}
            onBlur={ev => { const v = ev.target.value.trim(); if (!v) { ev.target.value = t.t; return } if (v !== t.t) setTaskTitle(featured, t._i, v) }}
            style={{ minWidth: 0, border: '1px solid transparent', borderRadius: 7, padding: '4px 6px', fontSize: 13, fontWeight: 600, background: 'transparent', outline: 'none', color: done ? 'rgba(20,35,61,0.45)' : '#16365F', textDecoration: done ? 'line-through' : 'none' }} />
          {asignar === 'feature' && (featured.features || []).length > 0 && (
            <select value={t.featureId || ''} disabled={bloqueada} aria-label="Asignar a un feature" title="Mover esta tarea a un Feature"
              onChange={ev => setTaskFeature(featured, t._i, ev.target.value || null)} style={selUbic}>
              <option value="">＋ Asignar feature…</option>
              {(featured.features || []).map(f => <option key={f.id} value={f.id}>{f.t}</option>)}
            </select>
          )}
          {asignar === 'iniciativa' && inisDelFeature.length > 0 && (
            <select value={t.iniciativaId || ''} disabled={bloqueada} aria-label="Asignar a una iniciativa" title="Mover esta tarea a una Iniciativa de este Feature"
              onChange={ev => setTaskIniciativa(featured, t._i, ev.target.value || null)} style={selUbic}>
              <option value="">＋ Asignar iniciativa…</option>
              {inisDelFeature.map(ini => <option key={ini.id} value={ini.id}>{ini.nombre}</option>)}
            </select>
          )}
        </div>
        <select value={t.status} disabled={bloqueada} onChange={ev => setTaskStatus(featured, t._i, ev.target.value)} aria-label="Estado"
          style={{ cursor: 'pointer', border: `1px solid ${ts.c}44`, background: ts.bg, color: ts.c, borderRadius: 8, padding: '4px 6px', fontSize: 11, fontWeight: 700, outline: 'none', minWidth: 0 }}>
          {PICK_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <button onClick={() => setPriorityVal(featured, t._i, t.priority === 'alta' ? 'media' : t.priority === 'media' ? 'baja' : t.priority === 'baja' ? '' : 'alta')}
          title={`Prioridad: ${prioStyle(t.priority).label} · clic para cambiar`} aria-label="Prioridad"
          style={{ cursor: 'pointer', border: 'none', background: 'transparent', padding: 0, display: 'flex', justifyContent: 'center' }}><PrioBars p={t.priority} /></button>
        <button onClick={() => cycleDifficulty(featured, t._i)} title={`Dificultad: ${difStyle(t.difficulty).label} · clic para cambiar`} aria-label="Dificultad"
          style={{ cursor: 'pointer', border: 'none', background: 'transparent', padding: 0, display: 'flex', justifyContent: 'center' }}><DifDots d={t.difficulty} /></button>
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }} title="Cuándo lo harás">
          <span style={{ ...objEyebrow, fontSize: 8.5 }}>Hacer</span>
          <input type="date" value={t.plan || ''} disabled={bloqueada} onChange={ev => setTaskPlan(featured, t._i, ev.target.value)}
            style={{ minWidth: 0, width: '100%', border: '1px solid rgba(46,90,158,0.35)', borderRadius: 8, padding: '4px 5px', fontSize: 11, fontWeight: 600, color: t.plan ? '#2E5A9E' : 'rgba(20,35,61,0.4)', background: t.plan ? 'rgba(46,90,158,0.06)' : '#fff', outline: 'none' }} />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }} title={t.due ? `Vence ${fmtDue(t.due)} · ${dt.label}` : 'Fecha de entrega'}>
          <span style={{ ...objEyebrow, fontSize: 8.5 }}>Vence</span>
          <input type="date" value={t.due} disabled={bloqueada} onChange={ev => setTaskDue(featured, t._i, ev.target.value)}
            style={{ minWidth: 0, width: '100%', border: `1px solid ${dt.border}`, borderRadius: 8, padding: '4px 5px', fontSize: 11, fontWeight: 600, color: dt.c, background: dt.bg, outline: 'none' }} />
        </label>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          {renderPlazoChip(pz)}
          {estMinReady.current && renderEstControl(`obj:${t.id}`, t.estMin, WEEK_EST_MIN(t.difficulty), m => setTaskEstMin(featured, t._i, m), true)}
        </span>
        <button onClick={() => setTaskView({ eId: featured.id, tid: t.id! })} title="Abrir la ficha completa" aria-label="Abrir tarea"
          style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.4)', fontSize: 14 }}>⤢</button>
      </div>
    )
  }
  /** Línea de alta permanente al pie de cada Iniciativa/Feature: Enter crea la tarea YA colgada
   *  donde estás parado y CONSERVA el foco, para meter cinco seguidas sin tocar el ratón. */
  const renderTaskQuickAdd = (fId: string | null, iniId: string | null) => {
    const key = `${fId ?? ''}:${iniId ?? ''}`
    const activo = objQuickTask === key
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 8px 2px' }}>
        <span style={{ color: '#A87A2C', fontWeight: 800, fontSize: 14, flexShrink: 0 }}>＋</span>
        <input value={activo ? objQuickTaskName : ''} onFocus={() => { setObjQuickTask(key); setObjQuickTaskName('') }}
          onChange={ev => setObjQuickTaskName(ev.target.value)}
          onKeyDown={ev => {
            if (ev.key === 'Escape') { ev.stopPropagation(); setObjQuickTask(null); setObjQuickTaskName('') }
            if (ev.key !== 'Enter') return
            const v = objQuickTaskName.trim(); if (!v) return
            addTaskInline(fId, iniId, v)
            setObjQuickTaskName('')   // el foco se queda donde está: siguiente tarea sin tocar nada
          }}
          placeholder="Nueva tarea aquí… (Enter para crear)"
          style={{ flex: 1, minWidth: 0, border: '1px solid transparent', borderBottom: '1px dashed rgba(194,147,58,0.5)', borderRadius: 0, padding: '5px 2px', fontSize: 12.5, fontWeight: 600, color: '#16365F', background: 'transparent', outline: 'none' }} />
      </div>
    )
  }
  /** Alta de objetivo eligiendo YA si es métrica o hito (commitQuickObjetivo por defecto crea
   *  métrica; obligar a crear y luego convertir era un paso de más al planear). */
  const renderObjetivoQuickAdd = (featureId: string | null, label = '+ Objetivo') => {
    const owner = featureId || 'epica'
    const activo = quickObjOwner === owner
    const crear = () => { commitQuickObjetivo(featured.id, featureId, quickObjName, objNewTipo); setQuickObjOwner(null); setQuickObjName('') }
    if (!activo) return <button type="button" onClick={() => { setQuickObjOwner(owner); setQuickObjName('') }} style={addBtn}>{label}</button>
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
        <span style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 9, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)' }}>
          {([['metrica', '▤ Métrica'], ['hito', '◆ Hito']] as const).map(([v, l]) => (
            <button key={v} type="button" onClick={() => setObjNewTipo(v)}
              style={{ cursor: 'pointer', border: 'none', borderRadius: 7, padding: '4px 9px', font: '700 10.5px var(--font-ui)', background: objNewTipo === v ? '#10233F' : 'transparent', color: objNewTipo === v ? '#F3EFE6' : 'rgba(20,35,61,0.55)' }}>{l}</button>
          ))}
        </span>
        <input autoFocus value={quickObjName} onChange={ev => setQuickObjName(ev.target.value)}
          onKeyDown={ev => { if (ev.key === 'Enter') crear(); if (ev.key === 'Escape') { ev.stopPropagation(); setQuickObjOwner(null); setQuickObjName('') } }}
          placeholder={objNewTipo === 'hito' ? 'Firmar el contrato' : 'Llegar a 80 kg'}
          style={{ border: '1px solid rgba(15,35,64,0.2)', borderRadius: 99, padding: '6px 11px', fontSize: 12, outline: 'none', width: 190 }} />
        <button type="button" onClick={crear} title="Crear" style={{ cursor: 'pointer', border: 'none', borderRadius: 99, padding: '7px 10px', fontSize: 12, fontWeight: 800, background: '#10233F', color: '#fff' }}>✓</button>
        <button type="button" onClick={() => { setQuickObjOwner(null); setQuickObjName('') }} title="Cancelar" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.5)', fontSize: 13 }}>✕</button>
      </span>
    )
  }
  /** Objetivos de la ÉPICA (no de un Feature): la tarjeta de siempre + "+ Objetivo de la épica".
   *  Compartida entre la vista normal (compacta) y la de "Objetivos" (full = todo editable). */
  const renderEpicaObjetivosSection = (full = false) => (
    <>
      {featured.kpis.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit,minmax(${full ? 260 : 210}px,1fr))`, gap: 11, marginBottom: 12 }}>
          {featured.kpis.map(k => renderObjetivoCard(k, featured, featured.color,
            v => setObjetivoCurrent(featured, k, v),
            patch => patchObjetivo(featured.id, k.id, patch),
            () => deleteObjetivo(featured.id, k.id), full))}
        </div>
      )}
      {full
        ? renderObjetivoQuickAdd(null, '+ Objetivo de la épica')
        : renderQuickAddRow('+ Objetivo de la épica', quickObjOwner === 'epica', quickObjName, setQuickObjName,
          () => { setQuickObjOwner('epica'); setQuickObjName('') },
          () => { commitQuickObjetivo(featured.id, null, quickObjName); setQuickObjOwner(null); setQuickObjName('') },
          () => { setQuickObjOwner(null); setQuickObjName('') })}
    </>
  )
  const toggleArchive = (e: Epica) => {
    patchEpic(e.id, { archived: !e.archived })
    showToast(e.archived ? 'Épica reactivada' : 'Épica archivada')
  }
  const fSt = statusStyle(featured.status)
  const fPct = pctOf(featured)
  const fDone = doneCount(featured)
  const fTotal = taskCount(featured)
  // conteos por estado para chips
  const fStateCounts = TS_ORDER.map(s => ({ s, n: featured.tasks.filter(t => t.status === s).length })).filter(x => x.n > 0)
  // Objetivos que aún tienen tareas bajo el filtro de chip activo (cascada)
  const objOptions = featured.kpis.filter(m => indexed.some(t => t.status !== ARCHIVED && (m.taskIds || []).includes(t.id || '') && passEpicChip(t)))
  const hasSinObj = indexed.some(t => t.status !== ARCHIVED && !objOfTask(t.id) && passEpicChip(t))
  const hasSinFeature = indexed.some(t => t.status !== ARCHIVED && !t.featureId && passEpicChip(t))
  // El Feature elegido (tarjeta con borde o select "Todo feature"): su franja y fila de links
  const featSel = epicFeatureFilter !== 'todas' && epicFeatureFilter !== 'sin' ? (featured.features || []).find(f => f.id === epicFeatureFilter) || null : null
  // Sin chip de filtro salen todos los features abiertos, aunque no tengan tareas: desde la tarjeta se les ponen links y se ve qué está vacío.
  const featureCards = epicFilter === 'todas' ? (featured.features || []).filter(f => featureOptions.includes(f) || sinPasoPorFeat.has(f.id) || f.estado !== 'cerrado') : featureOptions
  const filteredGroups = taskGroups.map(g => ({ ...g, items: g.items.filter(passEpicFilter) })).filter(g => g.items.length > 0)
  const flatActive = epicSort === 'grupo' ? [] : [...filteredActive].sort(epicSortCmp)
  const totalActiveShown = filteredActive.length
  const archivedItems = indexed.filter(t => t.status === ARCHIVED)   // tareas archivadas de esta épica
  const renderTaskRow = (t: (typeof indexed)[number], dragCtx?: { ordered: { _i: number }[] }) => {
    const dragging = epicDrag === t.id
    const ts = taskStyle(t.status)
    const done = t.status === 'Terminada'
    const dt = dueTone(t.due, done)
    const subs = t.subtasks || []
    const subsDone = subs.filter(s => s.done).length
    const dateLbl: CSSProperties = { font: '700 10px/1 var(--font-ui)', letterSpacing: '.06em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.55)', width: 30, flexShrink: 0 }
    return (
      <div key={t._i} data-epic-row className="ep-trow" style={{ display: 'flex', alignItems: 'flex-start', gap: 9, padding: '8px 0', borderBottom: '1px solid rgba(15,35,64,0.06)', background: dragging ? '#FFFDF8' : 'transparent', borderRadius: dragging ? 10 : 0, boxShadow: dragging ? '0 14px 26px -16px rgba(15,35,64,0.45)' : 'none', opacity: epicDrag && !dragging ? 0.6 : 1, transition: 'opacity .12s' }}>
        {/* Manija de arrastre — sólo en orden manual */}
        {epicSort === 'manual' && dragCtx && (
          <span onPointerDown={ev => onEpicGripDown(ev, t.id!)} onPointerMove={onEpicGripMove} onPointerUp={ev => onEpicGripUp(ev, dragCtx.ordered)} onPointerCancel={onEpicGripCancel}
            title="Arrastra para reordenar" aria-label="Arrastra para reordenar"
            style={{ flexShrink: 0, marginTop: 2, color: 'rgba(20,35,61,0.5)', cursor: 'grab', touchAction: 'none', display: 'flex', alignItems: 'center' }}>
            <GripIcon />
          </span>
        )}
        {/* Columna de ubicación: el estado arriba y, debajo, Feature e Iniciativa (cambiables sin abrir la tarea) */}
        <div className="ep-trow-ubic" style={{ flexShrink: 0, marginTop: 1, width: 112, display: 'flex', flexDirection: 'column', gap: 5 }}>
          <select value={t.status} onChange={e => setTaskStatus(featured, t._i, e.target.value)} title="Cambiar estado" style={{ width: '100%', cursor: 'pointer', border: `1px solid ${ts.c}44`, background: ts.bg, color: ts.c, borderRadius: 8, padding: '4px 6px', fontSize: 11, fontWeight: 700, outline: 'none' }}>
            {PICK_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          {rowUbicacion('row:' + t.id, featured, t._i, t)}
        </div>
        <div {...clickable(() => setTaskView({ eId: featured.id, tid: t.id! }), `Ver tarea: ${t.t}`)} title="Ver tarea" className="ep-trow-tit" style={{ minWidth: 0, flex: 1, cursor: 'pointer' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: done ? 'rgba(20,35,61,0.4)' : '#16365F', textDecoration: done ? 'line-through' : 'none' }}>{t.t}<InsigniaTablero origen={t.origen} /></div>
          {(subs.length > 0 || typeof t.progress === 'number') && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 4 }}>
              {subs.length > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10.5, fontWeight: 700, color: subsDone === subs.length ? '#2E6E6E' : 'rgba(20,35,61,0.5)' }}>☑ {subsDone}/{subs.length} · {Math.round((subsDone / subs.length) * 100)}%</span>}
              {typeof t.progress === 'number' && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flex: 1, maxWidth: 140 }}>
                  <span style={{ flex: 1, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}>
                    <span style={{ display: 'block', width: `${t.progress}%`, height: '100%', background: featured.color }} />
                  </span>
                  <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span>
                </span>
              )}
            </div>
          )}
          {!done && subs.some(s => !s.done) && (
            <div title="La subtarea que sigue" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, fontSize: 11, color: 'rgba(20,35,61,0.6)', minWidth: 0 }}>
              <span aria-hidden="true" style={{ flexShrink: 0, height: 9, width: 9, borderRadius: 3, border: '1.5px solid rgba(20,35,61,0.35)' }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><b style={{ fontWeight: 700, color: 'rgba(20,35,61,0.72)' }}>Sigue:</b> {subs.find(s => !s.done)!.t || 'subtarea'}</span>
            </div>
          )}
          {t.note && <div className="ep-note" style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)', marginTop: 3, maxHeight: 32, overflow: 'hidden', WebkitMaskImage: 'linear-gradient(180deg,#000 60%,transparent)' }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(t.note) }} />}
          {t.links && t.links.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 5 }}>
              {t.links.map((l, li) => (
                <a key={li} href={safeUrl(l.url)} target={linkTarget(l.url)} rel="noreferrer" onClick={ev => ev.stopPropagation()} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, fontWeight: 600, color: '#A87A2C', background: 'rgba(194,147,58,0.10)', border: '1px solid rgba(194,147,58,0.28)', borderRadius: 99, padding: '2px 8px' }}>{isObsidianUrl(l.url) ? '📓' : '🔗'} {l.label || l.url}</a>
              ))}
            </div>
          )}
        </div>
        {done
          ? <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 600, color: '#2E6E6E', marginTop: 2 }}>{(t.doneAt || t.due) ? '✓ ' + fmtDue(t.doneAt || t.due) : '✓'}</span>
          : (
            <div className="ep-trow-fechas" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
              {/* Sin fecha, el campo es un botón discreto («+ Hacer»); con fecha (o al tocarlo) sale el selector. */}
              {(['plan', 'due'] as const).map(campo => {
                const esPlan = campo === 'plan'
                const val = esPlan ? (t.plan || '') : (t.due || '')
                const clave = `${t.id}:${campo}`
                const abierto = fechaEdit === clave
                if (!val && !abierto) return (
                  <button key={campo} type="button" className="ep-fecha-mas" onClick={() => setFechaEdit(clave)} title={esPlan ? 'Ponerle día para hacerla (aparece en tu enfoque)' : 'Ponerle fecha de entrega'}>
                    + {esPlan ? 'Hacer' : 'Vence'}
                  </button>
                )
                return (
                  <label key={campo} style={{ display: 'flex', alignItems: 'center', gap: 4 }} title={esPlan ? 'Cuándo lo harás (aparece en tu enfoque)' : (t.due ? `Vence ${fmtDue(t.due)} · ${dt.label}` : 'Fecha de entrega')}>
                    <span style={dateLbl}>{esPlan ? 'Hacer' : 'Vence'}</span>
                    <input type="date" value={val} autoFocus={abierto}
                      onFocus={abierto ? ev => { try { ev.currentTarget.showPicker?.() } catch { /* el navegador no lo abre solo */ } } : undefined}
                      onBlur={abierto ? () => setFechaEdit(null) : undefined}
                      onChange={e => { if (esPlan) setTaskPlan(featured, t._i, e.target.value); else setTaskDue(featured, t._i, e.target.value) }}
                      style={esPlan
                        ? { border: '1px solid rgba(46,90,158,0.35)', borderRadius: 8, padding: '4px 6px', fontSize: 11, fontWeight: 600, color: t.plan ? '#2E5A9E' : 'rgba(20,35,61,0.4)', background: t.plan ? 'rgba(46,90,158,0.06)' : '#fff', outline: 'none' }
                        : { border: `1px solid ${dt.border}`, borderRadius: 8, padding: '4px 6px', fontSize: 11, fontWeight: 600, color: dt.c, background: dt.bg, outline: 'none' }} />
                  </label>
                )
              })}
            </div>
          )}
      </div>
    )
  }
  /** Ubicación de la tarea en la cascada Feature → Iniciativa, editable SIN abrir la ficha. Son dos
   *  chips compactos (uno por nivel) que van debajo del estado y comparten UN popover (mismo patrón que
   *  rowWaitChip): elegir el Feature lo deja abierto para pasar directo a su Iniciativa; elegir la
   *  Iniciativa lo cierra. Sin Feature, las iniciativas se listan agrupadas por feature y elegir una
   *  asigna los DOS niveles de un toque. Ambos niveles se pueden crear al vuelo. Una referencia que ya
   *  no resuelve (feature/iniciativa borrados) se trata como "sin asignar". Todo escribe por
   *  setTaskUbicacion: una sola escritura, así que feature e iniciativa nunca quedan desfasados. */
  const rowUbicacion = (key: string, e: Epica, i: number, t: EpicaTask) => {
    const feats = e.features || []
    if (!feats.length) return null
    const feat = feats.find(f => f.id === t.featureId)
    const fc = feat?.color || '#5B6B86'
    const inisFeat = feat?.iniciativas || []
    const ini = inisFeat.find(x => x.id === t.iniciativaId)
    const epicaConInis = feats.some(f => (f.iniciativas || []).length > 0)
    const open = featureEditKey === key
    const abrir = (ev: ReactMouseEvent<HTMLButtonElement>) => {
      ev.stopPropagation()
      setChipMenuRect(ev.currentTarget.getBoundingClientRect()); setWaitEditKey(null); setWaitTaskPickerKey(null)
      setUbicNuevo(null); setUbicNuevoNombre('')
      setFeatureEditKey(open ? null : key)
    }
    const cerrar = () => { setFeatureEditKey(null); setUbicNuevo(null); setUbicNuevoNombre('') }
    // Escribe y avisa con «Deshacer» (la fila puede salir de la lista si hay un filtro por feature/iniciativa
    // activo: sin el aviso parecería que la tarea desapareció). Si la columna aún no existe, el toast de
    // "corre el SQL" de setTaskUbicacion es el que manda.
    const aplicar = (cambio: { featureId?: string | null; iniciativaId?: string | null }, msg: string) => {
      const snaps = snapshot([e.id])
      setTaskUbicacion(e, i, cambio)
      if ((!cambio.featureId || featuresReady.current) && (!cambio.iniciativaId || iniciativaIdReady.current)) undoToast(msg, snaps)
    }
    const chip: CSSProperties = { display: 'flex', alignItems: 'center', gap: 4, width: '100%', minWidth: 0, boxSizing: 'border-box', cursor: 'pointer', font: '700 10.5px var(--font-ui)', borderRadius: 99, padding: '3px 8px', textAlign: 'left' }
    const txt: CSSProperties = { minWidth: 0, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
    const caret = <span aria-hidden style={{ flexShrink: 0, fontSize: 8, opacity: 0.55 }}>▾</span>
    const eb: CSSProperties = { flexBasis: '100%', font: '700 9px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.5)' }
    const pick: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', borderRadius: 8, padding: '5px 9px', font: '700 11.5px var(--font-ui)', maxWidth: '100%' }
    const nuevoBtn: CSSProperties = { cursor: 'pointer', borderRadius: 8, padding: '5px 9px', font: '700 11.5px var(--font-ui)', border: '1px dashed rgba(15,35,64,0.28)', background: '#fff', color: 'rgba(20,35,61,0.55)' }
    // Alta al vuelo: nombre + Enter/✓ crea y asigna, Esc/✕ cancela.
    const nuevoRow = (placeholder: string, crear: (nombre: string) => void) => (
      <span style={{ flexBasis: '100%', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        <input autoFocus value={ubicNuevoNombre} onChange={ev => setUbicNuevoNombre(ev.target.value)} placeholder={placeholder}
          onKeyDown={ev => { if (ev.key === 'Enter') crear(ubicNuevoNombre); if (ev.key === 'Escape') { ev.stopPropagation(); setUbicNuevo(null); setUbicNuevoNombre('') } }}
          style={{ flex: 1, minWidth: 0, border: '1px solid rgba(15,35,64,0.2)', borderRadius: 99, padding: '5px 10px', fontSize: 12, outline: 'none' }} />
        <button type="button" title="Crear y asignar" onClick={() => crear(ubicNuevoNombre)} style={{ cursor: 'pointer', border: 'none', borderRadius: 99, padding: '6px 10px', fontSize: 12, fontWeight: 800, background: '#10233F', color: '#fff' }}>✓</button>
        <button type="button" title="Cancelar" onClick={() => { setUbicNuevo(null); setUbicNuevoNombre('') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.5)', fontSize: 13 }}>✕</button>
      </span>
    )
    const crearFeature = (nombre: string) => {
      if (!nombre.trim()) return
      commitQuickFeature(e.id, id => aplicar({ featureId: id }, `Feature «${nombre.trim()}» creado y asignado`), nombre)
      setUbicNuevo(null); setUbicNuevoNombre('')
    }
    const crearIniciativa = (nombre: string) => {
      if (!feat || !nombre.trim()) return
      const id = commitQuickIniciativa(e.id, feat.id, nombre)
      if (id) aplicar({ featureId: feat.id, iniciativaId: id }, `Iniciativa «${nombre.trim()}» creada y asignada`)
      cerrar()
    }
    const iniChip = (f: EpicaFeature, x: Iniciativa) => {
      const sel = t.iniciativaId === x.id
      return (
        <button key={x.id} type="button" onClick={ev => { ev.stopPropagation(); aplicar(sel ? { iniciativaId: null } : { featureId: f.id, iniciativaId: x.id }, sel ? 'Sin iniciativa' : `Ahora en «${f.t} › ${x.nombre}»`); cerrar() }}
          style={{ ...pick, border: sel ? 'none' : '1px solid rgba(15,35,64,0.14)', background: sel ? '#10233F' : '#fff', color: sel ? '#fff' : '#16365F' }}>
          <span style={txt}>{x.nombre}</span>{sel && <span aria-hidden>✓</span>}
        </button>
      )
    }
    return (
      <>
        <button data-pop type="button" onClick={abrir} onPointerDown={ev => ev.stopPropagation()} aria-haspopup="dialog" aria-expanded={open}
          aria-label={feat ? `Feature: ${feat.t}. Cambiar` : 'Asignar un feature'}
          title={feat ? `Feature: ${feat.t} · toca para cambiar o quitar` : 'Sin Feature · toca para asignar'}
          className={feat ? undefined : 'ep-ubic-vacio'}
          style={{ ...chip, border: feat ? `1px solid ${hexA(fc, 0.6)}` : '1px dashed rgba(15,35,64,0.3)', background: open ? hexA(fc, feat ? 0.22 : 0.1) : feat ? hexA(fc, 0.14) : 'rgba(15,35,64,0.03)', color: feat ? fc : 'rgba(20,35,61,0.55)' }}>
          {feat && <span aria-hidden style={{ width: 6, height: 6, borderRadius: 99, background: fc, flexShrink: 0 }} />}
          <span style={txt}>{feat ? feat.t : '+ Feature'}</span>{caret}
        </button>
        {(feat || epicaConInis) && (
          <button data-pop type="button" onClick={abrir} onPointerDown={ev => ev.stopPropagation()} aria-haspopup="dialog" aria-expanded={open}
            aria-label={ini ? `Iniciativa: ${ini.nombre}. Cambiar` : 'Asignar una iniciativa'}
            title={ini ? `Iniciativa: ${ini.nombre} · toca para cambiar o quitar` : 'Sin Iniciativa · toca para asignar'}
            className={ini ? undefined : 'ep-ubic-vacio'}
            style={{ ...chip, border: ini ? '1px solid rgba(15,35,64,0.22)' : '1px dashed rgba(194,147,58,0.55)', background: open ? 'rgba(15,35,64,0.1)' : ini ? 'rgba(15,35,64,0.05)' : 'rgba(194,147,58,0.07)', color: ini ? '#16365F' : '#A87A2C' }}>
            {ini && <span aria-hidden style={{ flexShrink: 0, opacity: 0.6 }}>↳</span>}
            <span style={txt}>{ini ? ini.nombre : '+ Iniciativa'}</span>{caret}
          </button>
        )}
        {open && createPortal(
          <div data-pop role="dialog" aria-label="Feature e iniciativa de la tarea" onClick={ev => ev.stopPropagation()}
            style={{ ...popoverStyle(chipMenuRect, 268, 300), display: 'flex', flexDirection: 'column', gap: 10, padding: 10, boxSizing: 'border-box', background: '#fff', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 12, boxShadow: '0 20px 38px -18px rgba(15,35,64,0.62)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              <span style={eb}>Feature</span>
              {feats.map(f => { const sel = t.featureId === f.id; const c = f.color || '#5B6B86'; return (
                <button key={f.id} type="button" onClick={ev => { ev.stopPropagation(); aplicar({ featureId: sel ? null : f.id }, sel ? 'Sin feature' : `Movida a «${f.t}»`); setUbicNuevo(null); setUbicNuevoNombre('') }}
                  style={{ ...pick, border: sel ? 'none' : '1px solid rgba(15,35,64,0.14)', background: sel ? c : '#fff', color: sel ? '#fff' : '#16365F' }}>
                  <span aria-hidden style={{ width: 6, height: 6, borderRadius: 99, background: sel ? '#fff' : c, flexShrink: 0 }} /><span style={txt}>{f.t}</span>
                </button>
              ) })}
              {ubicNuevo === 'feature' ? nuevoRow('Nombre del feature', crearFeature)
                : <button type="button" onClick={() => { setUbicNuevo('feature'); setUbicNuevoNombre('') }} style={nuevoBtn}>+ Nuevo</button>}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              <span style={eb}>Iniciativa{feat ? ` · ${feat.t}` : ''}</span>
              {feat ? (<>
                {inisFeat.map(x => iniChip(feat, x))}
                {!inisFeat.length && ubicNuevo !== 'iniciativa' && <span style={{ flexBasis: '100%', fontSize: 11, color: 'rgba(20,35,61,0.5)' }}>Este feature aún no tiene iniciativas.</span>}
                {ubicNuevo === 'iniciativa' ? nuevoRow('Nombre de la iniciativa', crearIniciativa)
                  : <button type="button" onClick={() => { setUbicNuevo('iniciativa'); setUbicNuevoNombre('') }} style={nuevoBtn}>+ Nueva</button>}
              </>) : (<>
                {feats.filter(f => (f.iniciativas || []).length > 0).map(f => (
                  <div key={f.id} style={{ flexBasis: '100%', display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                    <span style={{ fontSize: 10, fontWeight: 700, color: f.color || '#5B6B86', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <span aria-hidden style={{ width: 6, height: 6, borderRadius: 99, background: f.color || '#5B6B86' }} />{f.t}
                    </span>
                    {(f.iniciativas || []).map(x => iniChip(f, x))}
                  </div>
                ))}
                <span style={{ flexBasis: '100%', fontSize: 11, color: 'rgba(20,35,61,0.5)' }}>
                  {epicaConInis ? 'Elegir una iniciativa también asigna su feature.' : 'Elige un feature para crear su primera iniciativa.'}
                </span>
              </>)}
            </div>
            {!featuresReady.current && <span style={{ fontSize: 9.5, color: 'rgba(176,82,46,0.9)' }}>Corre sql/epicas-12-features.sql para guardar el Feature.</span>}
            {!iniciativaIdReady.current && <span style={{ fontSize: 9.5, color: 'rgba(176,82,46,0.9)' }}>Corre sql/epicas-21-tarea-iniciativa.sql para guardar la Iniciativa.</span>}
            <button type="button" onClick={ev => { ev.stopPropagation(); cerrar() }} style={{ alignSelf: 'flex-end', cursor: 'pointer', borderRadius: 8, padding: '4px 12px', font: '700 11px var(--font-ui)', border: 'none', background: '#10233F', color: '#fff' }}>Listo</button>
          </div>,
          document.body
        )}
      </>
    )
  }
  const renderDestacada = () => (<>
        <div id="epica-destacada" className="ep-pop" style={{ scrollMarginTop: 66, background: '#fff', border: '1px solid rgba(15,35,64,0.10)', borderRadius: 20, boxShadow: '0 24px 50px -34px rgba(15,35,64,0.5)', overflow: 'hidden', marginBottom: 34 }}>
          <div style={{ height: 4, background: featured.color }} />
          {editing && editInline && editing.id === featured.id ? renderEditor(true) : (
          <div style={{ display: 'flex', flexWrap: 'wrap' }}>
            {/* LEFT */}
            <div className="ep-featured-panel" style={{ flex: '1 1 360px', minWidth: 300, padding: '26px 28px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
                {(() => {
                  const ar = areaDe(featured.categoria)
                  return (
                    <span title="Área de la épica" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, padding: '5px 11px 5px 9px', borderRadius: 99, background: `${ar.color}1A`, color: ar.color }}>
                      <AreaIcon area={ar} size={13} />{ar.nombre}
                    </span>
                  )
                })()}
                <span style={{ fontSize: 10.5, fontWeight: 700, padding: '5px 10px', borderRadius: 99, background: fSt.bg, color: fSt.color }}>{featured.status}</span>
                {featured.archived && <span style={{ fontSize: 10.5, fontWeight: 700, padding: '5px 10px', borderRadius: 99, background: 'rgba(20,35,61,0.08)', color: 'rgba(20,35,61,0.5)' }}>Archivada</span>}
                {sinPasoFeatured.length > 0 && (<>
                  <SiguientePasoStyles />
                  <button type="button" className="sp-tap" onClick={() => irAPaso(sinPasoFeatured[0])}
                    title={`Plan sin acción: toca para darle su primer paso a «${sinPasoFeatured[0].ini.nombre}»`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 28, cursor: 'pointer', border: '1px dashed rgba(194,147,58,0.55)', background: 'rgba(194,147,58,0.08)', color: '#A87A2C', borderRadius: 99, padding: '4px 11px', font: '700 11px var(--font-ui)' }}>
                    <MarcaSinPaso />
                    {sinPasoFeatured.length} {sinPasoFeatured.length === 1 ? 'iniciativa' : 'iniciativas'} sin siguiente paso
                  </button>
                </>)}
                <span style={{ flex: 1 }} />
                {/* El tablero de la épica en Obsidian, a la vista (antes era una pastilla más entre las notas). */}
                {(() => {
                  const o = tableroObsidian(featured)
                  return o ? (
                    <a href={o} title="Abre en Obsidian el tablero de esta épica: todas sus notas en tarjetas, por grupo" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', fontSize: 11.5, fontWeight: 800, borderRadius: 9, textDecoration: 'none', color: '#fff', background: 'linear-gradient(135deg,#8B5CF6,#6D3FD1)', boxShadow: '0 10px 20px -10px rgba(109,63,209,.9)' }}>Notas en Obsidian <ArrowIcon /></a>
                  ) : null
                })()}
                {(() => {
                  const u = safeUrl(primaryDash(featured))
                  return u === '#' ? null : (
                    <a href={u} target={linkTarget(u)} rel="noreferrer" title="Abrir el tablero principal de la épica" style={{ ...goldBtn, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', fontSize: 11.5, borderRadius: 9, textDecoration: 'none' }}>Abrir tablero <ArrowIcon /></a>
                  )
                })()}
                <button onClick={() => openEdit(featured.id, true)} className="ep-dest-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: '#16365F', borderRadius: 9, padding: '6px 11px', fontSize: 11.5, fontWeight: 700 }}><PencilIcon /> Editar</button>
                <button onClick={() => toggleArchive(featured)} className="ep-dest-btn" title={featured.archived ? 'Regresarla a las épicas activas' : 'Sacarla de las épicas activas (no se borra)'} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.45)', padding: '6px 4px', fontSize: 11, fontWeight: 700 }}>{featured.archived ? 'Desarchivar' : 'Archivar'}</button>
              </div>
              <h1 className="serif ep-featured-title" style={{ fontWeight: 600, fontSize: 44, lineHeight: 1.02, margin: '0 0 12px', color: '#10233F' }}>{featured.name}</h1>

              {/* La descripción: si empieza con «Terminada cuando…», esa frase es la meta y va resaltada. */}
              {(() => {
                const d = (featured.description || '').trim()
                if (!d) return null
                // Texto llano (o envuelto sólo en div/p/br): se puede partir. Con formato (negritas, listas, ligas) se deja como está.
                const llano = d.replace(/<br\s*\/?>/gi, ' ').replace(/<\/?(div|p|span)[^>]*>/gi, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
                const m = /[<>]/.test(llano) ? null : /^Terminada cuando\s+([\s\S]+?[.!?])(?=\s|$)\s*([\s\S]*)$/i.exec(llano)
                if (!m) return <div className="ep-note" style={{ fontSize: 13.5, lineHeight: 1.5, color: 'rgba(20,35,61,0.6)', margin: '0 0 18px', maxWidth: 560 }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(d) }} />
                const dec = (t: string) => t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
                const meta = dec(m[1]); const resto = dec(m[2] || '')
                return (
                  <div style={{ margin: '0 0 18px', maxWidth: 600 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 11, padding: '11px 14px', borderRadius: 13, background: 'rgba(194,147,58,0.09)', border: '1px solid rgba(194,147,58,0.3)' }}>
                      <span aria-hidden="true" style={{ flexShrink: 0, marginTop: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', height: 24, width: 24, borderRadius: 99, background: 'linear-gradient(135deg,#E7C56B,#C2933A)', color: '#1B1305' }}>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 21V4" /><path d="M5 4h12l-2.5 4L17 12H5" /></svg>
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: '#8A6520', marginBottom: 5 }}>Terminada cuando</div>
                        <div style={{ fontSize: 14, lineHeight: 1.45, fontWeight: 600, color: '#14233D' }}>{meta}</div>
                      </div>
                    </div>
                    {resto && <p style={{ fontSize: 13, lineHeight: 1.5, color: 'rgba(20,35,61,0.6)', margin: '9px 2px 0' }}>{resto}</p>}
                  </div>
                )
              })()}

              <FichaTablero epicaId={featured.id} />

              {/* SIGUIENTE PASO — la tarea que toca (la misma regla que «Tus épicas» de Mi día). */}
              {(() => {
                const sig = siguienteDe(featured, today)
                const fila = sig ? indexed.find(t => t.id === sig.id) : undefined
                if (!sig || !sig.id || !fila) {
                  if (featured.archived || featured.status === 'En pausa' || featured.status === 'Al día') return null
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '11px 14px', borderRadius: 13, border: '1px dashed rgba(15,35,64,0.2)', margin: '0 0 18px', maxWidth: 600 }}>
                      <span style={{ flex: 1, minWidth: 160, fontSize: 12.5, color: 'rgba(20,35,61,0.6)' }}>{pendCount(featured) === 0 ? 'Esta épica no tiene siguiente paso.' : 'Todo lo abierto está esperando a alguien.'}</span>
                      <button onClick={() => openTaskEdit(featured.id, null, ubicacionDeFiltro(featured.id, epicFeatureFilter, epicIniciativaFilter))} style={{ cursor: 'pointer', border: '1px solid rgba(194,147,58,0.35)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 9, padding: '6px 12px', fontSize: 11.5, fontWeight: 700 }}>+ Tarea</button>
                    </div>
                  )
                }
                const ts = taskStyle(sig.status)
                const cuando = !sig.plan ? 'sin día para hacerla' : sig.plan === today ? 'agendada hoy' : sig.plan < today ? `se agendó el ${fmtDue(sig.plan)}` : `agendada el ${fmtDue(sig.plan)}`
                const abrir = () => setTaskView({ eId: featured.id, tid: sig.id! })
                return (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '12px 14px', borderRadius: 14, background: hexA(featured.color, 0.07), border: `1px solid ${hexA(featured.color, 0.28)}`, margin: '0 0 18px', maxWidth: 600 }}>
                    <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                      <div style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: featured.color, marginBottom: 6 }}>Siguiente paso</div>
                      <button type="button" onClick={abrir} title="Abrir la tarea" style={{ display: 'block', maxWidth: '100%', cursor: 'pointer', border: 'none', background: 'transparent', padding: 0, textAlign: 'left', fontSize: 15, lineHeight: 1.3, fontWeight: 700, color: '#10233F', fontFamily: 'inherit' }}>{sig.t}</button>
                      <div style={{ marginTop: 5, fontSize: 11.5, color: 'rgba(20,35,61,0.58)' }}>
                        <span style={{ fontWeight: 700, color: ts.c }}>{ts.label}</span> · {cuando}{sig.due ? <> · <span style={{ fontWeight: 700, color: sig.due < today ? '#B0522E' : 'inherit' }}>{sig.due < today ? 'venció' : 'vence'} el {fmtDue(sig.due)}</span></> : null}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 7, flexShrink: 0 }}>
                      {sig.plan !== today && <button type="button" onClick={() => setTaskPlan(featured, fila._i, today)} title="Agendarla para hoy (aparece en tu enfoque)" className="ep-dest-btn" style={{ cursor: 'pointer', border: 'none', borderRadius: 9, padding: '8px 13px', fontSize: 12, fontWeight: 800, color: '#1B1305', background: 'linear-gradient(135deg,#E7C56B,#C2933A)', fontFamily: 'inherit' }}>Hacer hoy</button>}
                      <button type="button" onClick={abrir} className="ep-dest-btn" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.16)', background: '#fff', color: '#16365F', borderRadius: 9, padding: '8px 13px', fontSize: 12, fontWeight: 700, fontFamily: 'inherit' }}>Abrir</button>
                    </div>
                  </div>
                )
              })()}

              {/* TRES CIFRAS: avance, abiertas por estado y tiempo de la semana (con su meta y las últimas 8 semanas). */}
              {(() => {
                const goalH = budgetOf(featured)
                const invMin = investedThisWeek(featured)
                const over = goalH > 0 && invMin / 60 > goalH
                const hmm = (m: number) => m >= 60 ? `${Math.round(m / 60 * 10) / 10}h` : `${m}m`
                // Últimas 8 semanas de tiempo REAL (bitácora). La meta sólo se conoce hoy.
                const weekMons = Array.from({ length: 8 }, (_, i) => mondayISO(addDays(today, -7 * (7 - i))))
                const trend = weekMons.map(mon => {
                  const sun = addDays(mon, 6)
                  const min = (featured.tasks || []).reduce((s, t) => s + (t.progressLog || []).reduce((a, l) => a + ((l.d >= mon && l.d <= sun && typeof (l as { min?: number }).min === 'number') ? (l as { min?: number }).min! : 0), 0), 0)
                  return { mon, h: min / 60 }
                })
                const maxH = Math.max(goalH, ...trend.map(w => w.h), 1)
                const abiertasPorEstado = fStateCounts.filter(x => x.s !== 'Terminada')
                const nAbiertas = pendCount(featured)
                const caja: CSSProperties = { borderRadius: 13, padding: '11px 13px 12px', background: '#FBFAF6', border: '1px solid rgba(15,35,64,0.08)', minWidth: 0 }
                const eb: CSSProperties = { font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }
                const num: CSSProperties = { fontWeight: 600, fontSize: 28, lineHeight: 1, color: '#10233F', fontFeatureSettings: '"lnum" 1' }
                const sub: CSSProperties = { fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }
                return (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, margin: '0 0 18px', maxWidth: 600 }}>
                    <div style={caja}>
                      <div style={eb}>Avance</div>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, margin: '8px 0 9px' }}>
                        <span className="serif" style={num}>{fPct}%</span>
                        <span style={sub}>{fDone} de {fTotal}</span>
                      </div>
                      <div style={{ height: 6, borderRadius: 99, background: 'rgba(15,35,64,0.09)', overflow: 'hidden' }}><div style={{ width: `${fPct}%`, height: '100%', background: featured.color, transition: 'width .4s' }} /></div>
                    </div>
                    <div style={caja}>
                      <div style={eb}>Abiertas</div>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, margin: '8px 0 7px' }}>
                        <span className="serif" style={num}>{nAbiertas}</span>
                        <span style={sub}>{nAbiertas === 1 ? 'tarea' : 'tareas'}</span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px 9px' }}>
                        {abiertasPorEstado.length === 0
                          ? <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.45)' }}>Nada pendiente</span>
                          : abiertasPorEstado.map(({ s, n }) => { const ts = taskStyle(s); return <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, fontWeight: 700, color: ts.c }}><span style={{ height: 6, width: 6, borderRadius: 99, background: ts.c }} />{ts.label} {n}</span> })}
                      </div>
                    </div>
                    <div style={caja}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <span style={{ ...eb, whiteSpace: 'nowrap' }}>Esta semana</span>
                        <label title="Meta de horas por semana para esta épica" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}>meta
                          <input key={`${featured.id}:${goalH}`} type="number" inputMode="numeric" min={0} max={80} defaultValue={goalH || ''} placeholder="—" aria-label="Meta de horas por semana"
                            onBlur={ev => { const n = Math.min(80, Math.max(0, Number(ev.target.value) || 0)); if (n !== goalH) setEpicBudget(featured.id, n) }}
                            onKeyDown={ev => { if (ev.key === 'Enter') ev.currentTarget.blur(); if (ev.key === 'Escape') { ev.stopPropagation(); ev.currentTarget.value = goalH ? String(goalH) : ''; ev.currentTarget.blur() } }} style={{ width: 40, border: '1px solid rgba(15,35,64,0.13)', borderRadius: 6, padding: '2px 4px', fontSize: 11, fontWeight: 700, color: '#16365F', outline: 'none', background: '#fff', textAlign: 'center' }} />h
                        </label>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10, marginTop: 8 }}>
                        <span style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                          <span className="serif" style={{ ...num, color: over ? '#B0522E' : '#10233F' }}>{hmm(invMin)}</span>
                          {goalH > 0 && <span style={sub}>de {goalH}h</span>}
                        </span>
                        <span title="Tiempo real de las últimas 8 semanas" style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 26, flex: '0 1 84px', minWidth: 48 }}>
                          {trend.map((w, i) => <span key={w.mon} title={`semana del ${fmtDue(w.mon)} · ${hmm(Math.round(w.h * 60))}`} style={{ flex: 1, height: `${Math.max(8, (w.h / maxH) * 100)}%`, borderRadius: '2px 2px 0 0', background: i === trend.length - 1 ? featured.color : hexA(featured.color, 0.3) }} />)}
                        </span>
                      </div>
                    </div>
                  </div>
                )
              })()}

              {/* ACCESOS — ligas (la principal con ★) y, aparte, las notas de Obsidian. */}
              {(() => {
                const links = (featured.links || []).filter(l => safeUrl(l.url) !== '#')
                if (!links.length) return null
                const tab = tableroObsidian(featured)   // ya tiene su botón arriba
                const notas = links.filter(l => isObsidianUrl(l.url) && (l.url || '').trim() !== tab)
                const web = links.filter(l => !isObsidianUrl(l.url)).sort((a, b) => Number(!!b.primary) - Number(!!a.primary))
                const TOPE = 7
                const eb: CSSProperties = { flexShrink: 0, width: 44, font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.45)' }
                const base: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 99, padding: '5px 11px', fontSize: 11.5, fontWeight: 600, textDecoration: 'none', maxWidth: '100%' }
                const corta: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, margin: '0 0 20px', maxWidth: 600 }}>
                    {web.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                        <span style={{ ...eb, marginTop: 9 }}>Ligas</span>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, minWidth: 0 }}>
                          {(ligasTodas ? web : web.slice(0, TOPE)).map((ln, i) => {
                            const c = typeColor(ln.type); const u = safeUrl(ln.url)
                            return (
                              <a key={i} href={u} target={linkTarget(u)} rel="noreferrer" title={ln.url} style={{ ...base, background: '#fff', border: `1px solid ${c}55`, color: '#14233D' }}>
                                <span style={{ height: 6, width: 6, borderRadius: 99, background: c, flexShrink: 0 }} /><span style={corta}>{ln.l || ln.type}</span>
                                {ln.primary && <span style={{ color: '#C2933A', fontSize: 11 }}>★</span>}
                              </a>
                            )
                          })}
                          {web.length > TOPE && <button type="button" onClick={() => setLigasTodas(v => !v)} style={{ ...base, cursor: 'pointer', border: '1px dashed rgba(15,35,64,0.22)', background: 'transparent', color: 'rgba(20,35,61,0.55)', fontFamily: 'inherit' }}>{ligasTodas ? 'Ver menos' : `+${web.length - TOPE} más`}</button>}
                        </div>
                      </div>
                    )}
                    {notas.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                        <span style={{ ...eb, marginTop: 9 }}>Notas</span>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, minWidth: 0 }}>
                          {notas.map((ln, i) => (
                            <a key={i} href={safeUrl(ln.url)} title={`Abrir en Obsidian · ${obsidianPista(ln.url)}`} style={{ ...base, background: 'rgba(124,77,219,0.06)', border: '1px solid rgba(124,77,219,0.26)', color: '#4B3A8C' }}>
                              <span aria-hidden="true" style={{ flexShrink: 0 }}>📓</span><span style={corta}>{ln.l || obsidianNota(ln.url)}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })()}

              <div style={{ marginBottom: 22 }}>
                {renderEpicaObjetivosSection()}
              </div>

              <div role="group" aria-label="Vista de la épica" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 9, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)', marginBottom: 14 }}>
                {([['tareas', 'Tareas'], ['objetivos', 'Objetivos']] as const).map(([v, label]) => {
                  const on = epicTab === v
                  return <button key={v} aria-pressed={on} onClick={() => setEpicTab(v)} style={{ cursor: 'pointer', border: 'none', borderRadius: 7, padding: '6px 14px', font: '700 12px var(--font-ui)', background: on ? '#10233F' : 'transparent', color: on ? '#F3EFE6' : 'rgba(20,35,61,0.55)' }}>{label}</button>
                })}
              </div>

              {epicTab === 'tareas' && (<>
              {(featureCards.length > 0 || hasSinFeature) && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 9, marginBottom: 18 }}>
                  {/* Sólo Features con tareas bajo el chip de estado activo (cascada, igual que el filtro de abajo) */}
                  {featureCards.map(f => {
                    const featTasks = featured.tasks.filter(t => t.featureId === f.id)
                    const featEpica = { ...featured, tasks: featTasks }
                    const doneN = featTasks.filter(t => t.status === 'Terminada').length
                    const measurable = (f.kpis || []).find(k => milestoneProgress(k, featEpica).hasMeta)
                    const mp = measurable ? milestoneProgress(measurable, featEpica) : null
                    const hecho = measurable ? milestoneDone(measurable, featEpica) : false
                    const on = epicFeatureFilter === f.id
                    const fc = f.color || '#5B6B86'
                    const inis = f.iniciativas || []
                    const iniOpen = iniOpenFeatureId === f.id
                    const pickFeature = () => { setEpicFeatureFilter(on ? 'todas' : f.id); setEpicIniciativaFilter('todas') }
                    const fLinks = f.links || []
                    const nSinPaso = sinPasoPorFeat.get(f.id) || 0
                    return (
                      <div key={f.id} style={{ borderRadius: 12, background: on ? hexA(fc, 0.1) : 'rgba(15,35,64,0.02)', border: on ? `1.5px solid ${fc}` : '1px solid rgba(15,35,64,0.08)', overflow: 'hidden', position: 'relative' }}>
                        <button type="button" onClick={pickFeature} title="Filtrar las tareas de abajo por este Feature"
                          style={{ width: '100%', textAlign: 'left', cursor: 'pointer', border: 'none', background: 'transparent', padding: '10px 12px 7px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                            <span style={{ height: 8, width: 8, borderRadius: 99, background: fc, flexShrink: 0 }} />
                            <span style={{ font: '700 11.5px var(--font-ui)', color: '#16365F', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.t}</span>
                            {inis.length > 0 && <span aria-hidden="true" style={{ flexShrink: 0, width: 30 }} />}
                          </div>
                          {mp?.hasMeta && (
                            <div style={{ height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden', marginBottom: 6 }}>
                              <div style={{ width: `${mp.pct * 100}%`, height: '100%', background: hecho ? '#2E6E6E' : fc }} />
                            </div>
                          )}
                          <span style={{ fontSize: 10.5, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}>{doneN}/{featTasks.length} {featTasks.length === 1 ? 'tarea' : 'tareas'}{mp?.hasMeta ? ` · ${Math.round(mp.pct * 100)}%` : ''}</span>
                          {nSinPaso > 0 && (
                            <span title="Iniciativas abiertas sin ninguna tarea abierta" style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 4, fontSize: 10.5, fontWeight: 700, color: '#A87A2C' }}>
                              <MarcaSinPaso size={6} />{nSinPaso} sin siguiente paso
                            </span>
                          )}
                        </button>
                        {inis.length > 0 && (
                          <button type="button" aria-expanded={iniOpen} aria-label={`${iniOpen ? 'Ocultar' : 'Ver'} las ${inis.length} iniciativas de ${f.t}`} title={iniOpen ? 'Ocultar iniciativas' : 'Ver iniciativas'}
                            onClick={() => setIniOpenFeatureId(iniOpen ? null : f.id)} className="ep-dest-ini"
                            style={{ position: 'absolute', top: 3, right: 5, cursor: 'pointer', border: 'none', background: 'transparent', minHeight: 28, minWidth: 34, padding: '0 6px', fontSize: 10.5, fontWeight: 800, color: 'rgba(20,35,61,0.55)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 3, fontFamily: 'inherit' }}>
                            {inis.length}
                            <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true" style={{ transform: iniOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><path d="m6 9 6 6 6-6" /></svg>
                          </button>
                        )}
                        {/* Fuera del <button>: un <a> no puede ir anidado dentro. El hueco alrededor de las pastillas también elige el feature (ellas cortan la propagación). */}
                        {(() => {
                          const irAFranja = () => setTimeout(() => document.getElementById('feature-links-strip')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60)
                          const nuevoLink = (ev: React.MouseEvent) => {
                            ev.stopPropagation()
                            if (!on) { setEpicFeatureFilter(f.id); setEpicIniciativaFilter('todas') }
                            setLinkAltaPara(f.id)
                            irAFranja()
                          }
                          return (
                            <div onClick={pickFeature} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', padding: '0 12px 10px' }}>
                              {fLinks.length > 0 && <LinkPillRow links={fLinks} max={3} onMore={() => { if (!on) pickFeature(); irAFranja() }} />}
                              <button type="button" onClick={nuevoLink} aria-label={`Agregar link a ${f.t}`} title={`Agregar un link (dashboard, hoja, carpeta…) a ${f.t}`}
                                style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: 28, padding: fLinks.length ? '3px 9px' : '3px 10px', borderRadius: 99, border: '1px dashed rgba(194,147,58,0.55)', background: 'rgba(194,147,58,0.06)', color: '#A87A2C', font: '700 10.5px/1 var(--font-ui)' }}>
                                <span aria-hidden>🔗</span>+{fLinks.length ? '' : ' Link'}
                              </button>
                            </div>
                          )
                        })()}
                        {iniOpen && inis.length > 0 && (
                          <div style={{ borderTop: '1px solid rgba(15,35,64,0.08)', padding: '8px 12px 10px', display: 'flex', flexDirection: 'column', gap: 7 }}>
                            {inis.map(ini => {
                              const iniTasks = featured.tasks.filter(t => t.iniciativaId === ini.id)
                              const doneIni = iniTasks.filter(t => t.status === 'Terminada').length
                              const est = iniciativaStyle(ini.estado)
                              return (
                                <div key={ini.id}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    {faltaPasoMap.has(ini.id) && !faltaPasoMap.get(ini.id)!.bloqueadaPor && <MarcaSinPaso size={6} />}
                                    <span style={{ fontSize: 11, fontWeight: 700, color: '#16365F', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ini.nombre}</span>
                                    <span style={{ flexShrink: 0, fontSize: 9.5, fontWeight: 700, padding: '2px 7px', borderRadius: 99, background: est.bg, color: est.c }}>{est.label}</span>
                                  </div>
                                  {(ini.fechaInicio || ini.fechaFinObjetivo || ini.responsable || iniTasks.length > 0) && (
                                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2, color: 'rgba(20,35,61,0.5)', fontSize: 10 }}>
                                      {(ini.fechaInicio || ini.fechaFinObjetivo) && <span>{ini.fechaInicio ? fmtDue(ini.fechaInicio) : '…'} → {ini.fechaFinObjetivo ? fmtDue(ini.fechaFinObjetivo) : '…'}</span>}
                                      {ini.responsable && <span>· {ini.responsable}</span>}
                                      {iniTasks.length > 0 && <span>· {doneIni}/{iniTasks.length} tareas</span>}
                                    </div>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })}
                  {/* "Sin feature": para llegar de un toque a las tareas de esta épica sin agrupar */}
                  {hasSinFeature && (() => {
                    const sinTasks = featured.tasks.filter(t => t.status !== ARCHIVED && !t.featureId)
                    const doneN = sinTasks.filter(t => t.status === 'Terminada').length
                    const on = epicFeatureFilter === 'sin'
                    return (
                      <button type="button" onClick={() => { setEpicFeatureFilter(on ? 'todas' : 'sin'); setEpicIniciativaFilter('todas') }} title="Filtrar las tareas de abajo sin Feature asignado"
                        style={{ textAlign: 'left', cursor: 'pointer', borderRadius: 12, padding: '10px 12px', background: on ? 'rgba(15,35,64,0.08)' : 'rgba(15,35,64,0.02)', border: on ? '1.5px solid rgba(15,35,64,0.35)' : '1px dashed rgba(15,35,64,0.2)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                          <span style={{ height: 8, width: 8, borderRadius: 99, border: '1.5px solid rgba(20,35,61,0.35)', flexShrink: 0 }} />
                          <span style={{ font: '700 11.5px var(--font-ui)', color: 'rgba(20,35,61,0.6)', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Sin feature</span>
                        </div>
                        <span style={{ fontSize: 10.5, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}>{doneN}/{sinTasks.length} {sinTasks.length === 1 ? 'tarea' : 'tareas'}</span>
                      </button>
                    )
                  })()}
                </div>
              )}
              {featSel && (
                <FeatureLinksStrip key={featSel.id} id="feature-links-strip" featureName={featSel.t} color={featSel.color} links={featSel.links || []}
                  abrirAlta={linkAltaPara === featSel.id} onAltaAbierta={altaLinkAbierta}
                  onAdd={l => addFeatureLink(featured.id, featSel.id, l)}
                  onEdit={(prev, l) => editFeatureLink(featured.id, featSel.id, prev, l)}
                  onRemove={l => removeFeatureLink(featured.id, featSel.id, l)} />
              )}
              {/* Sub-filtro por Iniciativa, en cascada: sólo con un Feature concreto elegido arriba */}
              {epicFeatureFilter !== 'todas' && epicFeatureFilter !== 'sin' && (() => {
                // La iniciativa elegida sin siguiente paso (o bloqueada) trae su prompt justo debajo de los chips.
                const paso = (featSel?.iniciativas || []).some(i => i.id === epicIniciativaFilter) ? renderSiguientePaso(epicIniciativaFilter, { marginBottom: 18 }) : null
                return (<>
                  <div style={{ display: 'flex', flexWrap: 'wrap', marginBottom: paso ? 10 : 18 }}>
                    {renderIniciativaFilterChipsInline(featured.id, epicFeatureFilter, epicIniciativaFilter, v => {
                      if (!faltaPasoMap.has(v)) { setEpicIniciativaFilter(v); return }
                      abrirPaso(v, () => setEpicIniciativaFilter(v))
                    })}
                  </div>
                  {paso}
                </>)
              })()}
              </>)}

              {/* ─── MESA DE REVISIÓN (pestaña "Objetivos", pantalla completa) ───────────────
                  Filtrar aquí ES navegar: los chips de Feature/Iniciativa y el índice de la
                  izquierda escriben el MISMO estado (objSel), y el panel derecho muestra sólo ese
                  nodo. Nunca se tocan epicFeatureFilter/epicIniciativaFilter: ésos alimentan la
                  pestaña Tareas, que sigue montada detrás. */}
              {epicTab === 'objetivos' && (() => {
                const feats = featured.features || []
                const fSelId = objSel.kind === 'feature' || objSel.kind === 'iniciativa' || objSel.kind === 'sinIniciativa' ? objSel.fId : null
                const fSel = fSelId ? feats.find(f => f.id === fSelId) || null : null
                const iniSel = objSel.kind === 'iniciativa' && fSel ? (fSel.iniciativas || []).find(i => i.id === objSel.iniId) || null : null
                const acc = fSel ? (fSel.color || '#5B6B86') : featured.color
                const vivas = indexed.filter(t => t.status !== ARCHIVED)
                const tareasFeature = (fId: string) => vivas.filter(t => t.featureId === fId)
                const tareasIni = (iniId: string) => vivas.filter(t => t.iniciativaId === iniId)
                const sueltasDe = (fId: string) => tareasFeature(fId).filter(t => !t.iniciativaId)
                const sinFeature = vivas.filter(t => !t.featureId)
                const pasaFiltro = (t: (typeof indexed)[number]) =>
                  objTaskFilter === 'todas' ? true : objTaskFilter === 'hechas' ? t.status === 'Terminada' : t.status !== 'Terminada'
                const cerradas = (rows: (typeof indexed)[number][]) => rows.filter(t => t.status === 'Terminada').length
                const sinPaso = (iniId: string) => { const fp = faltaPasoMap.get(iniId); return !!fp && !fp.bloqueadaPor }
                // Abrir una iniciativa sin paso es el gesto que enfoca su prompt.
                const abrirIni = (fId: string, iniId: string) => {
                  if (!faltaPasoMap.has(iniId)) { setObjSel({ kind: 'iniciativa', fId, iniId }); return }
                  abrirPaso(iniId, () => setObjSel({ kind: 'iniciativa', fId, iniId }))
                }

                /* Lista de tareas de un nodo + su línea de alta. El alta cuelga YA del
                   feature/iniciativa donde estás parado: planear no debería costar un modal.
                   `asignar` sale del contexto: en la lista "sin feature" cada fila ofrece elegir
                   feature, y en la de "sin iniciativa" ofrece elegir iniciativa. Donde la tarea ya
                   está colocada no se ofrece nada: sería ruido en todas las filas. */
                const listaTareas = (rows: (typeof indexed)[number][], accent: string, fId: string | null, iniId: string | null, sinAlta = false) => {
                  const vis = rows.filter(pasaFiltro)
                  const asignar: 'feature' | 'iniciativa' | null = fId === null ? 'feature' : iniId === null ? 'iniciativa' : null
                  return (
                    // overflowX propio: la rejilla de tareas tiene un ancho mínimo real (~620px).
                    // Sin esto, en móvil empujaría el body entero y toda la página scrollearía de lado.
                    <div style={{ overflowX: 'auto' }}>
                      {vis.length === 0
                        ? (sinAlta && !rows.length ? null : <div style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.42)', padding: '8px 8px 2px' }}>{rows.length ? 'Ninguna tarea con ese filtro.' : 'Sin tareas todavía.'}</div>)
                        : vis.map(t => renderTaskRowRich(t, accent, asignar))}
                      {!sinAlta && renderTaskQuickAdd(fId, iniId)}
                    </div>
                  )
                }

                const eyebrowSec: CSSProperties = { font: '700 10px/1 var(--font-ui)', letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }
                const bloque: CSSProperties = { background: '#fff', border: '1px solid rgba(15,35,64,0.09)', borderRadius: 14, padding: '16px 18px', marginBottom: 16 }

                /* ── Índice de la izquierda ── */
                const railBtn = (on: boolean, nivel: number, color: string): CSSProperties => ({
                  width: '100%', textAlign: 'left', cursor: 'pointer', borderRadius: 9,
                  border: on ? `1px solid ${color}` : '1px solid transparent',
                  background: on ? hexA(color, 0.10) : 'transparent',
                  padding: nivel === 0 ? '9px 10px' : '7px 10px 7px 22px', marginBottom: 2,
                  display: 'flex', alignItems: 'center', gap: 7,
                })
                const rail = (
                  <nav aria-label="Índice de la épica" style={{ display: 'flex', flexDirection: 'column' }}>
                    <button onClick={() => setObjSel({ kind: 'epica' })} style={railBtn(objSel.kind === 'epica', 0, featured.color)}>
                      <span style={{ width: 9, height: 9, borderRadius: 99, background: featured.color, flexShrink: 0 }} />
                      <span style={{ flex: 1, minWidth: 0, font: '700 12.5px var(--font-ui)', color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Toda la épica</span>
                      <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>{featured.kpis.length}</span>
                    </button>
                    {feats.map(f => {
                      const fc = f.color || '#5B6B86'
                      const rows = tareasFeature(f.id)
                      const hechas = cerradas(rows)
                      const pct = rows.length ? hechas / rows.length : 0
                      const abierto = fSelId === f.id
                      return (
                        <Fragment key={f.id}>
                          <button onClick={() => setObjSel({ kind: 'feature', fId: f.id })} style={railBtn(objSel.kind === 'feature' && objSel.fId === f.id, 0, fc)}>
                            <span style={{ width: 9, height: 9, borderRadius: 99, background: fc, flexShrink: 0 }} />
                            <span style={{ flex: 1, minWidth: 0 }}>
                              <span style={{ display: 'block', font: '700 12.5px var(--font-ui)', color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.t}</span>
                              {rows.length > 0 && (
                                <span style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 3 }}>
                                  <span style={{ flex: 1, height: 3, borderRadius: 99, background: 'rgba(15,35,64,0.10)', overflow: 'hidden' }}>
                                    <span style={{ display: 'block', width: `${pct * 100}%`, height: '100%', background: fc }} />
                                  </span>
                                  <span style={{ fontSize: 9.5, fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>{hechas}/{rows.length}</span>
                                </span>
                              )}
                            </span>
                            {(sinPasoPorFeat.get(f.id) || 0) > 0 && (
                              <span title={`${sinPasoPorFeat.get(f.id)} sin siguiente paso`} style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 9.5, fontWeight: 800, color: '#A87A2C' }}>
                                <MarcaSinPaso size={6} />{sinPasoPorFeat.get(f.id)}
                              </span>
                            )}
                          </button>
                          {abierto && (f.iniciativas || []).map(ini => {
                            const ir = tareasIni(ini.id)
                            const iest = iniciativaStyle(ini.estado)
                            return (
                              <button key={ini.id} onClick={() => abrirIni(f.id, ini.id)} style={railBtn(objSel.kind === 'iniciativa' && objSel.iniId === ini.id, 1, fc)}>
                                <span style={{ width: 6, height: 6, borderRadius: 99, background: iest.c, flexShrink: 0 }} />
                                <span style={{ flex: 1, minWidth: 0, fontSize: 11.5, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ini.nombre}</span>
                                {sinPaso(ini.id) && <MarcaSinPaso size={6} />}
                                {ir.length > 0 && <span style={{ fontSize: 9.5, fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>{cerradas(ir)}/{ir.length}</span>}
                              </button>
                            )
                          })}
                          {/* El trabajo suelto del feature es su propia categoría: existe en cuanto
                              hay algo dentro, y desde ahí cada tarea se puede colocar en una iniciativa. */}
                          {abierto && sueltasDe(f.id).length > 0 && (
                            <button onClick={() => setObjSel({ kind: 'sinIniciativa', fId: f.id })} style={railBtn(objSel.kind === 'sinIniciativa' && objSel.fId === f.id, 1, fc)}>
                              <span style={{ width: 6, height: 6, borderRadius: 99, border: '1.5px solid rgba(20,35,61,0.32)', flexShrink: 0 }} />
                              <span style={{ flex: 1, minWidth: 0, fontSize: 11.5, fontWeight: 600, color: 'rgba(20,35,61,0.62)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Sin iniciativa</span>
                              <span style={{ fontSize: 9.5, fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>{cerradas(sueltasDe(f.id))}/{sueltasDe(f.id).length}</span>
                            </button>
                          )}
                        </Fragment>
                      )
                    })}
                    {sinFeature.length > 0 && (
                      <button onClick={() => setObjSel({ kind: 'sinFeature' })} style={railBtn(objSel.kind === 'sinFeature', 0, '#5B6B86')}>
                        <span style={{ width: 9, height: 9, borderRadius: 99, border: '1.5px solid rgba(20,35,61,0.35)', flexShrink: 0 }} />
                        <span style={{ flex: 1, minWidth: 0, font: '700 12.5px var(--font-ui)', color: 'rgba(20,35,61,0.6)' }}>Sin feature</span>
                        <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>{sinFeature.length}</span>
                      </button>
                    )}
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(15,35,64,0.08)' }}>
                      {renderQuickAddRow('+ Feature', featQuickAdd, featQuickName, setFeatQuickName,
                        () => { setFeatQuickAdd(true); setFeatQuickName('') },
                        () => commitQuickFeature(featured.id, id => setObjSel({ kind: 'feature', fId: id })),
                        () => { setFeatQuickAdd(false); setFeatQuickName('') })}
                    </div>
                  </nav>
                )

                /* ── Migas + encabezado del nodo ── */
                const migas = (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 11.5, marginBottom: 10 }}>
                    <button onClick={() => setObjSel({ kind: 'epica' })} style={{ cursor: 'pointer', border: 'none', background: 'transparent', padding: 0, color: 'rgba(20,35,61,0.55)', fontWeight: 700 }}>{featured.name}</button>
                    {fSel && <><span style={{ color: 'rgba(20,35,61,0.3)' }}>›</span>
                      <button onClick={() => setObjSel({ kind: 'feature', fId: fSel.id })} style={{ cursor: 'pointer', border: 'none', background: 'transparent', padding: 0, color: (iniSel || objSel.kind === 'sinIniciativa') ? 'rgba(20,35,61,0.55)' : acc, fontWeight: 700 }}>{fSel.t}</button></>}
                    {iniSel && <><span style={{ color: 'rgba(20,35,61,0.3)' }}>›</span><span style={{ color: acc, fontWeight: 700 }}>{iniSel.nombre}</span></>}
                    {objSel.kind === 'sinIniciativa' && <><span style={{ color: 'rgba(20,35,61,0.3)' }}>›</span><span style={{ color: 'rgba(20,35,61,0.6)', fontWeight: 700 }}>Sin iniciativa</span></>}
                    {objSel.kind === 'sinFeature' && <><span style={{ color: 'rgba(20,35,61,0.3)' }}>›</span><span style={{ color: 'rgba(20,35,61,0.6)', fontWeight: 700 }}>Sin feature</span></>}
                  </div>
                )

                /* ── Detalle: qué se ve según el nodo elegido ── */
                let detalle: ReactNode = null
                if (objSel.kind === 'epica') {
                  detalle = (
                    <>
                      <div style={bloque}>
                        <div style={{ ...eyebrowSec, marginBottom: 12 }}>Objetivos de la épica</div>
                        {renderEpicaObjetivosSection(true)}
                      </div>
                      <div style={bloque}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                          <span style={eyebrowSec}>Features</span>
                          <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.45)' }}>toca uno para revisarlo a fondo</span>
                        </div>
                        {feats.length === 0 ? (
                          <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)' }}>Todavía no hay Features. Crea el primero con “+ Feature” en el índice de la izquierda.</div>
                        ) : (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 10 }}>
                            {feats.map(f => {
                              const fc = f.color || '#5B6B86'
                              const rows = tareasFeature(f.id)
                              const hechas = cerradas(rows)
                              const pct = rows.length ? hechas / rows.length : 0
                              const fst = featureStyle(f.estado)
                              const dur = duracionLabel(f.roadmapStart, f.roadmapEnd, today)
                              const nIni = (f.iniciativas || []).length
                              const nObj = (f.kpis || []).length
                              return (
                                <button key={f.id} onClick={() => setObjSel({ kind: 'feature', fId: f.id })}
                                  style={{ textAlign: 'left', cursor: 'pointer', borderRadius: 12, padding: '12px 13px', background: '#fff', border: '1px solid rgba(15,35,64,0.10)', borderLeft: `3px solid ${fc}` }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 7 }}>
                                    <span style={{ flex: 1, minWidth: 0, font: '700 12.5px var(--font-ui)', color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.t}</span>
                                    <span style={{ flexShrink: 0, font: '700 9px var(--font-ui)', padding: '2px 7px', borderRadius: 99, background: fst.bg, color: fst.c }}>{fst.label}</span>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 7 }}>
                                    <span style={{ flex: 1, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}>
                                      <span style={{ display: 'block', width: `${pct * 100}%`, height: '100%', background: fc }} />
                                    </span>
                                    <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{hechas}/{rows.length}</span>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>
                                    <span>{nObj} {nObj === 1 ? 'objetivo' : 'objetivos'}</span>
                                    <span>·</span>
                                    <span>{nIni} {nIni === 1 ? 'iniciativa' : 'iniciativas'}</span>
                                    {dur.fase !== 'vacio' && <span title={dur.detalle} style={{ marginLeft: 'auto', borderRadius: 99, padding: '1px 7px', font: '700 9.5px var(--font-ui)', color: dur.c, background: dur.bg, border: `1px solid ${dur.border}` }}>⏱ {dur.corto}</span>}
                                  </div>
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    </>
                  )
                } else if (objSel.kind === 'sinFeature') {
                  detalle = (
                    <div style={bloque}>
                      <div style={{ ...eyebrowSec, marginBottom: 4 }}>Tareas sin feature</div>
                      <div style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.5)', marginBottom: 10 }}>Cuelgan directo de la épica. Elige su Feature en el selector de cada fila.</div>
                      {listaTareas(sinFeature, featured.color, null, null)}
                    </div>
                  )
                } else if (objSel.kind === 'sinIniciativa' && fSel) {
                  const sueltas = sueltasDe(fSel.id)
                  detalle = (
                    <div style={bloque}>
                      <div style={{ ...eyebrowSec, marginBottom: 4 }}>Sin iniciativa · {fSel.t}</div>
                      <div style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.5)', marginBottom: 10 }}>Trabajo suelto dentro del feature: o lo agrupas en una iniciativa con el selector de cada fila, o se hace y ya.</div>
                      {listaTareas(sueltas, acc, fSel.id, null)}
                    </div>
                  )
                } else if (fSel && !iniSel) {
                  const rows = tareasFeature(fSel.id)
                  const sueltas = rows.filter(t => !t.iniciativaId)
                  const fst = featureStyle(fSel.estado)
                  detalle = (
                    <>
                      <div style={bloque}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 10 }}>
                          <span style={{ width: 13, height: 13, borderRadius: 99, background: acc, flexShrink: 0 }} />
                          <input defaultValue={fSel.t} key={`feat:${fSel.id}:t`} aria-label="Nombre del feature"
                            onKeyDown={ev => { if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur() }}
                            onBlur={ev => { const v = ev.target.value.trim(); if (!v) { ev.target.value = fSel.t; return } if (v !== fSel.t) patchFeature(featured.id, fSel.id, { t: v }) }}
                            className="serif" style={{ flex: 1, minWidth: 0, border: '1px solid transparent', borderRadius: 8, padding: '3px 7px', fontSize: 21, fontWeight: 600, color: '#16365F', background: 'transparent', outline: 'none' }} />
                          <span style={{ flexShrink: 0, font: '700 10px var(--font-ui)', padding: '3px 9px', borderRadius: 99, background: fst.bg, color: fst.c }}>{fst.label}</span>
                        </div>
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 10 }}>
                          {(['en_curso', 'al_dia', 'en_riesgo', 'en_pausa', 'cerrado'] as const).map(st => (
                            <button key={st} onClick={() => patchFeature(featured.id, fSel.id, { estado: st })} style={tipoChip((fSel.estado || 'en_curso') === st)}>{featureStyle(st).label}</button>
                          ))}
                        </div>
                        {renderRangoFechas(fSel.roadmapStart, fSel.roadmapEnd,
                          v => patchFeature(featured.id, fSel.id, { roadmapStart: v || undefined }),
                          v => patchFeature(featured.id, fSel.id, { roadmapEnd: v || undefined }), acc)}
                      </div>

                      <div style={bloque}>
                        <div style={{ ...eyebrowSec, marginBottom: 12 }}>Objetivos del feature</div>
                        {(fSel.kpis || []).length > 0 && (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 11, marginBottom: 12 }}>
                            {(fSel.kpis || []).map(k => {
                              const scope: Epica = { ...featured, tasks: rows }
                              return renderObjetivoCard(k, scope, acc,
                                v => setObjetivoCurrent(scope, k, v),
                                patch => patchObjetivo(featured.id, k.id, patch),
                                () => deleteObjetivo(featured.id, k.id), true)
                            })}
                          </div>
                        )}
                        {renderObjetivoQuickAdd(fSel.id)}
                      </div>

                      <div style={bloque}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                          <span style={eyebrowSec}>Iniciativas</span>
                          <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.45)' }}>toca una en el índice para revisarla sola</span>
                        </div>
                        {(fSel.iniciativas || []).length === 0
                          ? <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)', marginBottom: 10 }}>Sin iniciativas. Son los bloques de trabajo dentro del feature.</div>
                          : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 12 }}>
                              {(fSel.iniciativas || []).map(ini => {
                                const ir = tareasIni(ini.id)
                                return (
                                  <div key={ini.id}>
                                    {renderIniciativaRowEditable(ini, featured.id, fSel.id, acc)}
                                    <div style={{ marginLeft: 14, marginTop: 6, paddingLeft: 12, borderLeft: `2px solid ${hexA(acc, 0.25)}` }}>
                                      {listaTareas(ir, acc, fSel.id, ini.id)}
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        {renderQuickAddRow('+ Iniciativa', quickIniFeature === fSel.id, quickIniName, setQuickIniName,
                          () => { setQuickIniFeature(fSel.id); setQuickIniName('') },
                          () => { commitQuickIniciativa(featured.id, fSel.id, quickIniName); setQuickIniFeature(null); setQuickIniName('') },
                          () => { setQuickIniFeature(null); setQuickIniName('') })}
                      </div>

                      <div style={bloque}>
                        <div style={{ ...eyebrowSec, marginBottom: 4 }}>Tareas del feature sin iniciativa</div>
                        <div style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.45)', marginBottom: 8 }}>Trabajo suelto: o se agrupa en una iniciativa, o se hace y ya.</div>
                        {listaTareas(sueltas, acc, fSel.id, null)}
                      </div>
                    </>
                  )
                } else if (fSel && iniSel) {
                  const ir = tareasIni(iniSel.id)
                  const objsFeature = fSel.kpis || []
                  // Con el prompt de primer paso a la vista, ésa es la única vía de alta (no otra línea "+ Nueva tarea" debajo).
                  const paso = renderSiguientePaso(iniSel.id, { marginBottom: 10 })
                  const unaVia = !!paso && !faltaPasoMap.get(iniSel.id)?.bloqueadaPor
                  detalle = (
                    <>
                      <div style={bloque}>
                        {renderIniciativaRowEditable(iniSel, featured.id, fSel.id, acc)}
                      </div>
                      <div style={bloque}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                          <span style={eyebrowSec}>Tareas de la iniciativa</span>
                          <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>{cerradas(ir)}/{ir.length}</span>
                        </div>
                        {paso}
                        {listaTareas(ir, acc, fSel.id, iniSel.id, unaVia)}
                      </div>
                      {objsFeature.length > 0 && (
                        <div style={bloque}>
                          <div style={{ ...eyebrowSec, marginBottom: 4 }}>A qué le pega esta iniciativa</div>
                          <div style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.45)', marginBottom: 10 }}>Objetivos del feature «{fSel.t}» — el marcador contra el que se mide todo esto.</div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))', gap: 10 }}>
                            {objsFeature.map(k => {
                              const scope: Epica = { ...featured, tasks: tareasFeature(fSel.id) }
                              return renderObjetivoCard(k, scope, acc,
                                v => setObjetivoCurrent(scope, k, v),
                                patch => patchObjetivo(featured.id, k.id, patch),
                                () => deleteObjetivo(featured.id, k.id))
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )
                }

                return (
                  // Columna flex con cabecera fija y cuerpo scrolleable: así ni la cabecera ni el
                  // índice necesitan adivinar un `top` de sticky (que se rompe en cuanto la
                  // cabecera hace wrap en pantalla angosta).
                  <div style={{ position: 'fixed', inset: 0, zIndex: 60, background: '#FBFAF6', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ flexShrink: 0, background: '#FBFAF6' }}>
                    <div style={{ borderBottom: '1px solid rgba(15,35,64,0.08)', padding: '13px 24px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                      <span style={{ width: 12, height: 12, borderRadius: 99, background: featured.color, flexShrink: 0 }} />
                      <h1 className="serif" style={{ fontWeight: 600, fontSize: 21, margin: 0, color: '#10233F', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {featured.name} <span style={{ fontSize: 13.5, fontWeight: 500, color: 'rgba(20,35,61,0.5)' }}>· revisión</span>
                      </h1>
                      <span style={{ flex: 1 }} />
                      <span role="group" aria-label="Qué tareas mostrar" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 9, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)' }}>
                        {([['abiertas', 'Abiertas'], ['todas', 'Todas'], ['hechas', 'Hechas']] as const).map(([v, l]) => (
                          <button key={v} aria-pressed={objTaskFilter === v} onClick={() => setObjTaskFilter(v)}
                            style={{ cursor: 'pointer', border: 'none', borderRadius: 7, padding: '5px 11px', font: '700 11px var(--font-ui)', background: objTaskFilter === v ? '#10233F' : 'transparent', color: objTaskFilter === v ? '#F3EFE6' : 'rgba(20,35,61,0.55)' }}>{l}</button>
                        ))}
                      </span>
                      <button onClick={() => setEpicTab('tareas')} style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', borderRadius: 9, padding: '8px 16px', fontSize: 13, fontWeight: 700, color: '#16365F', flexShrink: 0 }}>✕ Cerrar</button>
                    </div>

                    {/* Barra de filtros: Feature y, en cascada, Iniciativa. Elegir aquí enfoca la vista. */}
                    <div style={{ padding: '9px 24px', background: fSel ? hexA(acc, 0.05) : '#FBFAF6', borderBottom: fSel ? `2px solid ${acc}` : '1px solid rgba(15,35,64,0.08)', display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                      <span style={objEyebrow}>Feature</span>
                      <button onClick={() => setObjSel({ kind: 'epica' })} style={objChip(objSel.kind === 'epica')}>Todos</button>
                      {feats.map(f => {
                        const fc = f.color || '#5B6B86'
                        const on = fSelId === f.id
                        const n = tareasFeature(f.id).length
                        return (
                          <button key={f.id} aria-pressed={on} onClick={() => setObjSel(on ? { kind: 'epica' } : { kind: 'feature', fId: f.id })}
                            style={{ ...objChip(on, fc), display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <span style={{ width: 7, height: 7, borderRadius: 99, background: fc, flexShrink: 0 }} />{f.t}
                            <span style={{ font: '800 9.5px var(--font-ui)', opacity: .7 }}>{n}</span>
                          </button>
                        )
                      })}
                      {sinFeature.length > 0 && <button onClick={() => setObjSel({ kind: 'sinFeature' })} style={objChip(objSel.kind === 'sinFeature')}>Sin feature</button>}
                      {fSel && ((fSel.iniciativas || []).length > 0 || sueltasDe(fSel.id).length > 0) && (
                        <>
                          <span style={{ width: 1, height: 18, background: 'rgba(15,35,64,0.12)' }} />
                          <span style={objEyebrow}>Iniciativa</span>
                          <button onClick={() => setObjSel({ kind: 'feature', fId: fSel.id })} style={objChip(objSel.kind === 'feature')}>Todas</button>
                          {(fSel.iniciativas || []).map(ini => {
                            const on = objSel.kind === 'iniciativa' && objSel.iniId === ini.id
                            const iest = iniciativaStyle(ini.estado)
                            return (
                              <button key={ini.id} aria-pressed={on} onClick={() => { if (on) setObjSel({ kind: 'feature', fId: fSel.id }); else abrirIni(fSel.id, ini.id) }}
                                title={sinPaso(ini.id) ? 'Sin siguiente paso' : undefined}
                                style={{ ...objChip(on, iest.c), display: 'inline-flex', alignItems: 'center', gap: 5, maxWidth: 210, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                <span style={{ width: 6, height: 6, borderRadius: 99, background: iest.c, flexShrink: 0 }} />
                                {sinPaso(ini.id) && <MarcaSinPaso size={6} />}{ini.nombre}
                              </button>
                            )
                          })}
                          {sueltasDe(fSel.id).length > 0 && (
                            <button aria-pressed={objSel.kind === 'sinIniciativa'} onClick={() => setObjSel(objSel.kind === 'sinIniciativa' ? { kind: 'feature', fId: fSel.id } : { kind: 'sinIniciativa', fId: fSel.id })}
                              style={{ ...objChip(objSel.kind === 'sinIniciativa'), display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              Sin iniciativa
                              <span style={{ font: '800 9.5px var(--font-ui)', opacity: .7 }}>{sueltasDe(fSel.id).length}</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    </div>

                    {/* Índice + detalle. flexWrap en vez de media query: en pantalla angosta el
                        índice queda arriba y el detalle debajo, sin CSS extra. */}
                    <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 18, maxWidth: 1440, width: '100%', margin: '0 auto', padding: '18px 24px 90px', boxSizing: 'border-box' }}>
                      <aside style={{ flex: '0 0 260px', minWidth: 240, position: 'sticky', top: 62, maxHeight: 'calc(100vh - 190px)', overflowY: 'auto', background: '#fff', border: '1px solid rgba(15,35,64,0.09)', borderRadius: 14, padding: 10 }}>
                        {rail}
                      </aside>
                      <section style={{ flex: '1 1 560px', minWidth: 320 }}>
                        {migas}
                        {detalle}
                      </section>
                    </div>
                  </div>
                )
              })()}

              {featured.source_table && (
                <div style={{ border: '1px solid rgba(62,142,142,0.28)', background: 'rgba(62,142,142,0.06)', borderRadius: 12, padding: '11px 13px', marginBottom: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="ep-live" style={{ height: 8, width: 8, borderRadius: 99, background: '#3E8E8E' }} />
                    <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.16em', textTransform: 'uppercase', color: '#2E6E6E' }}>Fuente de datos</span>
                    <span style={{ flex: 1 }} />
                    {featured.source_sync && <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>sync {featured.source_sync}</span>}
                    <BotonPlegar abierta={abFuente} onClick={() => alternarFuente()} nombre="Fuente de datos" />
                  </div>
                  {abFuente && <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 9 }}>
                    <DbIcon stroke="#2E6E6E" />
                    <span style={{ fontFamily: 'ui-monospace,SFMono-Regular,Menlo,monospace', fontSize: 12.5, fontWeight: 600, color: '#16365F' }}>{featured.source_table}</span>
                    <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>· {featured.links.length} conexiones</span>
                  </div>}
                </div>
              )}
            </div>

            {/* RIGHT */}
            <div className="ep-featured-panel ep-featured-right" style={{ flex: '1 1 360px', minWidth: 300, padding: '24px 26px', background: '#FBFAF6', borderLeft: '1px solid rgba(15,35,64,0.08)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 11 }}>
                <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>Tareas</span>
                <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>{pendCount(featured)} activas · {fDone} terminadas</span>
                <span style={{ flex: 1 }} />
                <button onClick={() => openTaskEdit(featured.id, null, ubicacionDeFiltro(featured.id, epicFeatureFilter, epicIniciativaFilter))} className="ep-dest-btn" style={{ cursor: 'pointer', border: '1px solid rgba(194,147,58,0.35)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 8, padding: '5px 10px', fontSize: 11, fontWeight: 700 }}>+ Tarea</button>
                <BotonPlegar abierta={abTareas} onClick={() => alternarTareas()} nombre="Tareas" controla="epica-tareas-cuerpo" />
              </div>
              {abTareas && (<div id="epica-tareas-cuerpo">

              {pendCount(featured) > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 11, flexWrap: 'wrap' }}>
                  <select value={epicSort} onChange={e => setEpicSort(e.target.value as typeof epicSort)} title="Ordenar tareas" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
                    <option value="grupo">Por estado</option>
                    <option value="manual">Orden Roadmap (mi orden)</option>
                    <option value="feature">Por feature › iniciativa</option>
                    <option value="prioridad">Prioridad</option>
                    <option value="entrega">Entrega</option>
                    <option value="hacer">Cuándo hacer</option>
                    <option value="progreso">Avance</option>
                    <option value="creada">Más recientes</option>
                    <option value="nombre">Nombre</option>
                  </select>
                  {/* Los cuatro filtros de diario van a la vista; los otros cuatro, en «Más filtros» (era una barra de dos renglones). */}
                  {([['todas', 'Todas'], ['planeadas', 'Planeadas'], ['sinplan', 'Sin plan'], ['vencidas', 'Vencidas']] as [typeof epicFilter, string][]).map(([k, label]) => {
                    const on = epicFilter === k
                    return <button key={k} onClick={() => setEpicFilter(k)} aria-pressed={on} style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 600, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.55)' }}>{label}</button>
                  })}
                  {(() => {
                    const MAS: [typeof epicFilter, string][] = [['alta', 'Prioridad alta'], ['estancada', 'Estancadas'], ['multidia', 'De varios días'], ['arrastre', 'De días anteriores']]
                    const on = MAS.some(([k]) => k === epicFilter)
                    return (
                      <select value={on ? epicFilter : ''} onChange={e => setEpicFilter((e.target.value || 'todas') as typeof epicFilter)} title="Más filtros"
                        style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 8px', fontSize: 11, fontWeight: 600, outline: 'none', border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.55)' }}>
                        <option value="">Más filtros</option>
                        {MAS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                      </select>
                    )
                  })()}
                  {/* (El filtro por día/semana ahora es GLOBAL: vive arriba, sobre "Elige una épica") */}
                  {/* Filtro por objetivo — sólo lista objetivos con tareas bajo el chip activo (cascada) */}
                  {(objOptions.length > 0 || (epicObjFilter !== 'todas')) && (
                    <select value={objOptions.some(m => m.id === epicObjFilter) || epicObjFilter === 'sin' ? epicObjFilter : 'todas'} onChange={e => setEpicObjFilter(e.target.value)}
                      title="Filtrar por objetivo" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: epicObjFilter !== 'todas' ? '#10233F' : 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none', maxWidth: 180 }}>
                      <option value="todas">Todo objetivo</option>
                      {objOptions.map(m => <option key={m.id} value={m.id}>🎯 {m.t}</option>)}
                      {hasSinObj && <option value="sin">Sin objetivo</option>}
                    </select>
                  )}
                  {/* Filtro por Feature — mismo patrón cascada que Objetivo */}
                  {(featureOptions.length > 0 || (epicFeatureFilter !== 'todas')) && (
                    <select value={featureOptions.some(f => f.id === epicFeatureFilter) || epicFeatureFilter === 'sin' ? epicFeatureFilter : 'todas'} onChange={e => { setEpicFeatureFilter(e.target.value); setEpicIniciativaFilter('todas') }}
                      title="Filtrar por Feature" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: epicFeatureFilter !== 'todas' ? '#10233F' : 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none', maxWidth: 180 }}>
                      <option value="todas">Todo feature</option>
                      {featureOptions.map(f => <option key={f.id} value={f.id}>{f.t}</option>)}
                      {hasSinFeature && <option value="sin">Sin feature</option>}
                    </select>
                  )}
                  {/* Filtro por Iniciativa — un nivel más de cascada, sólo con un Feature concreto elegido */}
                  {epicFeatureFilter !== 'todas' && epicFeatureFilter !== 'sin' && (() => {
                    const inis = (featured.features || []).find(f => f.id === epicFeatureFilter)?.iniciativas || []
                    if (!inis.length) return null
                    return (
                      <select value={epicIniciativaFilter} onChange={e => setEpicIniciativaFilter(e.target.value)}
                        title="Filtrar por Iniciativa" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: epicIniciativaFilter !== 'todas' ? '#10233F' : 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none', maxWidth: 180 }}>
                        <option value="todas">Toda iniciativa</option>
                        {inis.map(ini => <option key={ini.id} value={ini.id}>{ini.nombre}</option>)}
                        <option value="sin">Sin iniciativa</option>
                      </select>
                    )
                  })()}
                </div>
              )}

              {featSel && (featSel.links || []).length > 0 && (
                <LinkPillRow links={featSel.links || []} style={{ marginBottom: 11 }}
                  label={<span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.45)', marginRight: 2, flexShrink: 0 }}>Links:</span>} />
              )}

              {(() => {
                const CAP = 5
                const collapsed = totalActiveShown > CAP && !tasksExpanded
                const toggleBtn = totalActiveShown > CAP ? (
                  <button onClick={() => setTasksExpanded(v => !v)} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.10)', background: '#fff', borderRadius: 10, padding: '8px 12px', fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.55)', marginBottom: 6 }}>
                    {collapsed ? `Ver ${totalActiveShown - CAP} tareas más` : 'Ver menos'}
                    <span style={{ fontSize: 12, transform: collapsed ? 'none' : 'rotate(180deg)', transition: 'transform .15s' }}>▾</span>
                  </button>
                ) : null
                const emptyMsg = totalActiveShown === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.55)', padding: '4px 0 8px' }}>{pendCount(featured) === 0 && doneItems.length === 0 ? 'Sin tareas aún. Usa “+ Tarea”.' : 'Ninguna tarea activa coincide con el filtro.'}</div>
                ) : null
                if (epicSort === 'grupo') {
                  let budget = collapsed ? CAP : Infinity
                  return (
                    <>
                      {filteredGroups.map(g => {
                        if (budget <= 0) return null
                        const show = g.items.slice(0, budget)
                        budget -= show.length
                        return (
                          <div key={g.key} style={{ marginBottom: 14 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 5 }}>
                              <span style={{ height: 7, width: 7, borderRadius: 99, background: g.color }} />
                              <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.04em', color: g.color, textTransform: 'uppercase' }}>{g.label}</span>
                              <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{g.items.length}</span>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column' }}>{show.map(t => renderTaskRow(t))}</div>
                          </div>
                        )
                      })}
                      {emptyMsg}{toggleBtn}
                    </>
                  )
                }
                const show = collapsed ? flatActive.slice(0, CAP) : flatActive
                const dragEnabled = epicSort === 'manual' && flatActive.length > 1 && !collapsed
                const insLine2 = <div style={{ height: 2, background: '#C2933A', borderRadius: 99, margin: '2px 0' }} />
                return (
                  <>
                    {dragEnabled && flatActive.length > 1 && <div style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.55)', marginBottom: 6 }}>Arrastra la manija para reordenar · es el mismo orden de <Link href={`/roadmap?v=tareas&ep=${featured.id}${epicFeatureFilter !== 'todas' && epicFeatureFilter !== 'sin' ? `&f=${epicFeatureFilter}` : ''}`} style={{ color: '#A87A2C', fontWeight: 700, textDecoration: 'none' }}>Roadmap › Prioridad ↗</Link></div>}
                    {!dragEnabled && epicSort !== 'manual' && flatActive.length > 1 && ordenReady.current && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                        <button onClick={() => fijarOrdenEpica(featured, flatActive.map(x => x.id!).filter(Boolean))} title="Guarda el orden que ves como tu orden del Roadmap (las tareas que el filtro esconde no se mueven)"
                          style={{ cursor: 'pointer', border: '1px solid rgba(194,147,58,0.4)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 8, padding: '4px 10px', fontSize: 11, fontWeight: 700 }}>⤓ Fijar este orden</button>
                        <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)' }}>lo guarda como tu orden de Roadmap</span>
                      </div>
                    )}
                    <div ref={epicListRef} style={{ display: 'flex', flexDirection: 'column', marginBottom: 8 }}>
                      {show.map((t, pos) => (
                        <div key={t._i}>
                          {dragEnabled && epicDrag && epicDropTo === pos && insLine2}
                          {renderTaskRow(t, dragEnabled ? { ordered: show } : undefined)}
                        </div>
                      ))}
                      {dragEnabled && epicDrag && epicDropTo === show.length && insLine2}
                    </div>
                    {emptyMsg}{toggleBtn}
                  </>
                )
              })()}

              {/* RUTINAS — compactas y debajo de las tareas: una fila por rutina con sus 7 días. */}
              {featured.routines.length > 0 && (() => {
                const curMon = mondayISO(todayISO())
                const isCurWeek = routineWeek === curMon
                const todayIdx = isCurWeek ? (new Date(todayISO() + 'T00:00:00').getDay() + 6) % 7 : -1
                const weekArrow: CSSProperties = { cursor: 'pointer', height: 26, width: 26, borderRadius: 7, border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: '#10233F', fontSize: 14, lineHeight: 1 }
                return (
                <div style={{ marginTop: 14, borderRadius: 12, border: '1px solid rgba(15,35,64,0.08)', background: '#fff', padding: '11px 13px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 9, flexWrap: 'wrap' }}>
                    <RefreshIcon stroke="rgba(15,35,64,0.42)" />
                    <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>Rutinas</span>
                    <span style={{ flex: 1 }} />
                    <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                      <button onClick={() => setRoutineWeek(w => addDays(w, -7))} aria-label="Semana anterior" title="Semana anterior" className="ep-dest-mini" style={weekArrow}>‹</button>
                      <button onClick={() => setRoutineWeek(curMon)} title={isCurWeek ? 'Semana actual' : 'Volver a esta semana'} style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 10px', font: '700 10.5px var(--font-ui)', whiteSpace: 'nowrap', border: isCurWeek ? '1px solid rgba(194,147,58,0.5)' : '1px solid rgba(15,35,64,0.12)', background: isCurWeek ? 'rgba(194,147,58,0.10)' : '#fff', color: isCurWeek ? '#A87A2C' : 'rgba(20,35,61,0.6)' }}>{isCurWeek ? 'Esta semana' : weekRangeLabel(routineWeek)}</button>
                      <button onClick={() => setRoutineWeek(w => addDays(w, 7))} aria-label="Semana siguiente" title="Semana siguiente" className="ep-dest-mini" style={weekArrow}>›</button>
                    </div>
                    <BotonPlegar abierta={abRutinas} onClick={() => alternarRutinas()} nombre="Rutinas" />
                  </div>
                  {abRutinas && <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {featured.routines.map((r, ri) => {
                      const wk = getRoutineWeek(r, routineWeek)
                      const n = wk.filter(Boolean).length
                      const cc = n >= 5 ? '#2E6E6E' : n >= 3 ? '#A87A2C' : 'rgba(20,35,61,0.4)'
                      return (
                        <div key={ri} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                          <button onClick={() => setRoutineStat({ eId: featured.id, ri })} aria-label="Ver estadísticas de la rutina" title="Ver estadísticas de la rutina" style={{ flex: '1 1 110px', minWidth: 0, display: 'inline-flex', alignItems: 'center', gap: 5, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, textAlign: 'left' }}>
                            <span style={{ fontSize: 13, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.t}</span>
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="rgba(20,35,61,0.35)" strokeWidth="2" style={{ flexShrink: 0 }}><path d="M18 20V10M12 20V4M6 20v-6" /></svg>
                          </button>
                          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                            {wk.map((on, di) => (
                              <button key={di} onClick={() => toggleRoutineDay(featured, ri, di)} aria-pressed={on} aria-label={`${r.t}: ${DAYNAMES[di]} ${dayNum(addDays(routineWeek, di))}`} title={`${DAYNAMES[di]} ${dayNum(addDays(routineWeek, di))}`} className="ep-dest-dia"
                                style={{ width: 28, height: 28, borderRadius: 8, cursor: 'pointer', padding: 0, border: di === todayIdx ? '1.5px solid rgba(194,147,58,0.8)' : '1px solid transparent', background: on ? featured.color : 'rgba(15,35,64,0.06)', color: on ? '#fff' : 'rgba(20,35,61,0.45)', font: '700 10.5px/1 var(--font-ui)' }}>{DAYS[di]}</button>
                            ))}
                          </div>
                          <span style={{ width: 26, textAlign: 'right', fontSize: 11, fontWeight: 800, color: cc, flexShrink: 0 }}>{n}/7</span>
                        </div>
                      )
                    })}
                  </div>}
                </div>
                )
              })()}

              {/* TERMINADAS — colapsable, por mes */}
              {doneItems.length > 0 && (
                <div style={{ marginTop: 6 }}>
                  <div style={{ width: '100%', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 8, border: '1px solid rgba(15,35,64,0.08)', background: '#fff', borderRadius: 10, padding: '9px 12px', fontSize: 10.5, fontWeight: 800, letterSpacing: '.06em', color: '#2E6E6E', textTransform: 'uppercase' }}>
                    <span style={{ height: 7, width: 7, borderRadius: 99, background: '#2E6E6E' }} />
                    Terminadas <span style={{ color: 'rgba(20,35,61,0.55)' }}>{doneItems.length}</span>
                    <span style={{ flex: 1 }} />
                    <BotonPlegar abierta={showDone} onClick={() => alternarDone()} nombre="Terminadas" />
                  </div>
                  {showDone && (
                    <div style={{ marginTop: 8 }}>
                      {doneMonths.map(mg => (
                        <div key={mg.label} style={{ marginBottom: 10 }}>
                          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.55)', margin: '4px 0 2px' }}>{mg.label} · {mg.items.length}</div>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            {mg.items.map(t => renderTaskRow(t))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ARCHIVADAS — colapsable: las tareas archivadas de esta épica siguen visibles aquí */}
              {archivedItems.length > 0 && (
                <div style={{ marginTop: 6 }}>
                  <div style={{ width: '100%', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 8, border: '1px solid rgba(15,35,64,0.08)', background: '#fff', borderRadius: 10, padding: '9px 12px', fontSize: 10.5, fontWeight: 800, letterSpacing: '.06em', color: 'rgba(20,35,61,0.55)', textTransform: 'uppercase' }}>
                    <span style={{ height: 7, width: 7, borderRadius: 99, background: 'rgba(20,35,61,0.4)' }} />
                    🗄 Archivadas <span style={{ color: 'rgba(20,35,61,0.5)' }}>{archivedItems.length}</span>
                    <span style={{ flex: 1 }} />
                    <BotonPlegar abierta={showArchivedEpic} onClick={() => alternarArchivadas()} nombre="Archivadas" />
                  </div>
                  {showArchivedEpic && (
                    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column' }}>
                      {archivedItems.map(t => renderTaskRow(t))}
                    </div>
                  )}
                </div>
              )}
              </div>)}
            </div>
          </div>
          )}
        </div>
  </>)

  return {
    setEpicBudget,
    toggleRoutineDay,
    dropTaskInEpic,
    fijarOrdenEpica,
    onEpicGripDown,
    epicDropIndex,
    onEpicGripMove,
    onEpicGripUp,
    onEpicGripCancel,
    setObjetivoCurrent,
    commitQuickObjetivo,
    saveFeatureLinks,
    addFeatureLink,
    editFeatureLink,
    removeFeatureLink,
    renderSiguientePaso,
    irAPaso,
    deleteObjetivo,
    commitQuickIniciativa,
    deleteIniciativa,
    renderRangoFechas,
    renderObjetivoCard,
    renderIniciativaRowEditable,
    renderTaskRowRich,
    renderTaskQuickAdd,
    renderObjetivoQuickAdd,
    renderEpicaObjetivosSection,
    toggleArchive,
    renderTaskRow,
    rowUbicacion,
    renderDestacada,
  }
}
