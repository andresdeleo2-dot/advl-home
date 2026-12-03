'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { readWaitSince } from '@/lib/waiting'
import Confetti from '@/components/Confetti'
import type { Persona, Vida } from '@/lib/persona-card'
import type { Epica, EpicaMilestone, EpicaTask, EpicaFeature, Iniciativa } from '@/lib/supabase'
import { useRecienCreadas } from './epicas/SiguientePaso'
import { domingoDeSemana, mapaFaltaPaso, type CuandoPaso, type FaltaPaso } from '@/lib/siguientePaso'
import { cmpFeature } from '@/lib/ordenRoadmap'
import { fechasClave, fechasClavePorDia } from '@/lib/hitos'
import TopBar from './epicas/TopBar'
import { useEpicas, EpicasCtx } from './epicas/useEpicas'
import { useAccionesTarea } from './epicas/useAccionesTarea'
import { useFichaTarea } from './epicas/FichaTarea'
import { useFocoEpicas } from './epicas/useFocoEpicas'
import { useListaEpicas } from './epicas/ListaEpicas'
import { useEditorEpica } from './epicas/EditorEpica'
import { usePopups } from './epicas/Popups'
import { useCierreSemana } from './epicas/CierreSemana'
import { useCierreDia } from './epicas/CierreDia'
import { useEpicaDestacada, type ObjSel } from './epicas/EpicaDestacada'
import { useVistaHoy } from './epicas/VistaHoy'
import { useVistaSemana } from './epicas/VistaSemana'
import { useVistaResumen } from './epicas/VistaResumen'
import { useVistaBacklog } from './epicas/VistaBacklog'
import { useFilasTarea } from './epicas/FilasTarea'
import { dayPlansOf, dayPlanFor, investedMinOf, lastProgressDay, isMultiDay, applyPlanStatus, DRAFT_CACHE_KEY, ACTIVE_ORDER } from './epicas/planDia'
import { conNulos } from './epicas/sincronizar'
import { AvisoFlotante, goldBtn } from './epicas/ui'
import { type SortSpec } from './epicas/orden'
import { traerCalificaciones, juntarCalificaciones } from '@/lib/calificacionDia'
import BirthdayCelebration from './BirthdayCelebration'
import {
  ARCHIVED,
  DEFAULT_PREFS,
  calcCalibration,
  DIF_WEIGHT,
  Dif,
  EpicDraft,
  PREFS_KEY,
  PRIO_RANK,
  Prefs,
  PersonaOpt,
  addDays,
  clone,
  daysUntil,
  loadPrefs,
  PLAN_MODES,
  mondayISO,
  monthLabel,
  prioFromDue,
  relLong,
  taskStyle,
  milestoneProgress,
  milestoneDone,
  todayISO,
} from './epicas/core'


/** Modo «ficha»: el Roadmap monta este mismo componente SÓLO para mostrar el popup de una tarea (idéntico al de Épicas,
 *  con todas sus acciones). Sin la página, sin preferencias ni URL ni recordatorios: nada de lo que hace Épicas por su
 *  cuenta toca al Roadmap. `onClose` se llama cuando ya no queda ficha ni editor abiertos (o la tarea dejó de existir). */
/** onClose recibe una promesa que se cumple cuando las escrituras de la ficha ya llegaron al servidor: el Roadmap
 *  relee DESPUÉS de eso (si releía al instante, veía el valor viejo y su siguiente cambio a esa tarea chocaba). */
export type FichaEmbebida = { eId: string; tid: string; onClose: (escrituras?: Promise<unknown>) => void }

export default function EpicasDashboard({ initialEpics, ficha }: { initialEpics: Epica[]; ficha?: FichaEmbebida }) {
  const [today, setToday] = useState<string>(todayISO())
  const todayRef = useRef(today)
  const [featuredId, setFeaturedId] = useState<string | null>(ficha?.eId ?? initialEpics[0]?.id ?? null)
  const datos = useEpicas({ initialEpics, ficha, setFeaturedId })
  const {
    epics, setEpics, epicsRef, loading, loadError, loadEpics,
    toast, setToast, showToast, patchEpic,
    writeChain, modalOpenRef,
    dayPlansReady,
    weekBudgetReady, iniciativaIdReady,
  } = datos
  const [editing, setEditing] = useState<EpicDraft | null>(null)
  const [editMode, setEditMode] = useState<'new' | 'edit' | null>(null)
  const [sortBy, setSortBy] = useState<'Pendientes' | 'Progreso' | 'Nombre'>('Pendientes')
  const [compact, setCompact] = useState(false)
  const [showRowKpi, setShowRowKpi] = useState(true)
  const [estadoFilter, setEstadoFilter] = useState<'activas' | 'archivadas' | 'todas'>('activas')
  const [catFilter, setCatFilter] = useState<string>('todas')
  const [taskEdit, setTaskEdit] = useState<{ epicId: string; tid: string | null } | null>(null)
  // Épica DESTINO del editor. Se guarda aparte de taskEdit.epicId (que es la de origen)
  // porque el índice de la tarea sólo tiene sentido dentro del array de su épica actual.
  const [taskEditTarget, setTaskEditTarget] = useState<string>('')
  const [taskView, setTaskView] = useState<{ eId: string; tid: string } | null>(ficha ? { eId: ficha.eId, tid: ficha.tid } : null) // vista de tarea (solo lectura)
  const [taskDraft, setTaskDraft] = useState<EpicaTask>({ t: '', status: 'Por hacer', due: '', note: '', links: [] })
  const [routineStat, setRoutineStat] = useState<{ eId: string; ri: number } | null>(null) // popup de info de rutina

  /* ─── Plan de hoy ─── */
  const [pickerOpen, setPickerOpen] = useState(false)
  const [prioMenu, setPrioMenu] = useState<string | null>(null)   // key con popover de prioridad abierto
  const [rowMenu, setRowMenu] = useState<string | null>(null)     // key con menú ⋯ abierto
  const [chipMenuRect, setChipMenuRect] = useState<DOMRect | null>(null)  // ancla del popover de "en espera" o Feature (chip de fila)
  const [planSort, setPlanSort] = useState<'plan' | 'prioridad' | 'entrega' | 'avance' | 'epica' | 'roadmap' | 'feature'>('plan')  // orden del enfoque ('roadmap' = el de Roadmap › Prioridad)
  const [planFilter, setPlanFilter] = useState<'todas' | 'alta' | 'vencidas' | 'avance' | 'estancada' | 'multidia' | 'arrastre'>('todas')          // filtro del enfoque
  const [dayEpica, setDayEpica] = useState<string>('todas')                                                // filtro por épica en el enfoque de día
  const [epicSort, setEpicSort] = useState<'grupo' | 'manual' | 'feature' | 'prioridad' | 'entrega' | 'hacer' | 'progreso' | 'nombre' | 'creada'>('grupo')
  const [epicFilter, setEpicFilter] = useState<'todas' | 'planeadas' | 'sinplan' | 'vencidas' | 'alta' | 'estancada' | 'multidia' | 'arrastre'>('todas')
  const [epicObjFilter, setEpicObjFilter] = useState<string>('todas')  // filtro por objetivo dentro de la épica
  const [epicFeatureFilter, setEpicFeatureFilter] = useState<string>('todas')  // filtro por Feature dentro de la épica
  const [epicIniciativaFilter, setEpicIniciativaFilter] = useState<string>('todas')  // filtro por Iniciativa, un nivel más de cascada (sólo con epicFeatureFilter concreto)
  const [linkAltaPara, setLinkAltaPara] = useState<string | null>(null)  // feature cuyo "+ Link" de la tarjeta pidió abrir el alta en la franja
  const [epicDay, setEpicDay] = useState<string>('')                   // filtro GLOBAL por fecha "Hacer" (día ancla; '' = sin filtro)
  const [epicSpan, setEpicSpan] = useState<'dia' | 'semana'>('dia')    // el filtro global cubre un día o toda su semana
  const [backlogOpen, setBacklogOpen] = useState(false)
  // Colapsa el CONTENIDO de la vista activa del Enfoque (Día/Detalle/Ajuste/Semana/…) — mismo
  // interruptor para las 9, no uno distinto por vista. El interruptor de vista y los botones de
  // arriba (Cerrar día, +Nueva tarea…) se quedan SIEMPRE visibles; sólo se pliega lo de abajo.
  const [vistaOpen, setVistaOpen] = useState(true)
  const [backlogSort, setBacklogSort] = useState<SortSpec>({ key: 'plan', dir: 'asc' })
  const [backlogDone, setBacklogDone] = useState(false)
  const [backlogFEpica, setBacklogFEpica] = useState<string>('todas')
  const [backlogFFeature, setBacklogFFeature] = useState<string>('todas')  // sólo tiene sentido con backlogFEpica ≠ 'todas'
  const [backlogFIniciativa, setBacklogFIniciativa] = useState<string>('todas')  // sólo tiene sentido con backlogFFeature ≠ 'todas'/'sin'
  const [backlogFStatus, setBacklogFStatus] = useState<string>('todas')
  const [backlogFPrio, setBacklogFPrio] = useState<string>('todas')
  const [backlogQ, setBacklogQ] = useState('')                 // búsqueda de texto en el backlog
  const [backlogView, setBacklogView] = useState<Prefs['backlogView']>('tabla')
  const [backlogWeek, setBacklogWeek] = useState<string>('')        // lunes ancla de la vista Semana del backlog ('' = esta semana)
  const [mdSel, setMdSel] = useState<{ eId: string; tid: string } | null>(null)  // tarea seleccionada en la vista maestro/detalle
  const [mdMultiSel, setMdMultiSel] = useState<Set<string>>(new Set())            // selección MÚLTIPLE en la lista de Detalle (independiente del lote del backlog)
  const [mdDay, setMdDay] = useState<string>('')                    // filtro por día concreto (L-D) en Detalle/Agenda del Enfoque
  const [detShowRoutines, setDetShowRoutines] = useState(false)     // mostrar la tira de rutinas diarias en Detalle
  const [workFilter, setWorkFilter] = useState<'' | 'plan' | 'openworked' | 'unworked'>('')  // filtro por estado de trabajo del día (Día/Detalle): planeadas · trabajadas sin terminar · sin trabajar
  const [dayCloseOpen, setDayCloseOpen] = useState(false)          // modal "Cerrar el día" (retro rápida del día)
  const [dcShowAll, setDcShowAll] = useState(false)                // "ver todas" las tareas sin tocar en el cierre
  const [dcClose, setDcClose] = useState(false)                    // en el cierre: mostrando el selector "mover pendientes a…"
  const [dcSel, setDcSel] = useState<Set<string>>(new Set())       // selección múltiple de tareas en el cierre (para mover varias)
  const [dcEpic, setDcEpic] = useState<string>('todas')            // filtro por épica dentro del cierre del día
  const [dcCompare, setDcCompare] = useState(false)                // popup "planeado vs trabajado" (detalle por tarea)
  const [dcSubsAll, setDcSubsAll] = useState(false)                // ver TODAS las subtareas terminadas del día
  const [dayScores, setDayScores] = useState<Record<string, number>>({})  // calificación 1-10 del día (localStorage 'epicas.dayScores.v1')
  const [dayClosed, setDayClosed] = useState<Record<string, string>>({})  // días ya cerrados (localStorage 'epicas.dayClosed.v1'; valor = ISO del cierre)
  const [dcCelebrate, setDcCelebrate] = useState(false)            // dispara el confeti al cerrar el día
  const [dayNotes, setDayNotes] = useState<Record<string, string>>({})             // comentario libre por día (localStorage 'epicas.dayNotes.v1')
  const [epicBudgets, setEpicBudgets] = useState<Record<string, number>>({})  // presupuesto de horas/semana por épica (localStorage, sin migración)
  const [diaryOpen, setDiaryOpen] = useState(false)                // modal "Diario de trabajo" (feed de notas+comentarios)
  const [objsOpen, setObjsOpen] = useState(false)                  // modal "Objetivos en riesgo"
  const [weekCloseOpen, setWeekCloseOpen] = useState(false)        // "Revisión semanal" (stepper; su paso 1 es el viejo "Cerrar la semana")
  const [revisiones, setRevisiones] = useState<Record<string, string>>({})  // revisiones semanales terminadas: lunes ISO → día en que se terminó (localStorage 'epicas.revisionSemanal.v1')
  const [revOcultoDia, setRevOcultoDia] = useState('')             // día en que se ocultó el aviso "Revisión semanal pendiente"
  const [weekScores, setWeekScores] = useState<Record<string, number>>({})  // calificación 1-10 de la semana, por lunes ISO (localStorage 'epicas.weekScores.v1')
  const [weekNotes, setWeekNotes] = useState<Record<string, string>>({})    // comentario libre de la semana, por lunes ISO (localStorage 'epicas.weekNotes.v1')
  const [weekClosed, setWeekClosed] = useState<Record<string, string>>({})  // semanas ya cerradas, por lunes ISO (localStorage 'epicas.weekClosed.v1'; valor = ISO del cierre)
  const [triageOpen, setTriageOpen] = useState(false)              // modal "Triage" (tareas sin fecha)
  const [cpSinOpen, setCpSinOpen] = useState(true)                  // drop-down "Sin fecha" del panel
  const [cpAgOpen, setCpAgOpen] = useState(false)                   // drop-down "Agendadas" del panel
  const [boardSort, setBoardSort] = useState<'roadmap' | 'prioridad'>('roadmap')   // orden dentro de cada columna del tablero
  const [backlogSel, setBacklogSel] = useState<Set<string>>(new Set())
  const [logExpanded, setLogExpanded] = useState(false)        // ver toda la bitácora de avance
  const [logPop, setLogPop] = useState<string | null>(null)    // día de bitácora abierto en popup (por fecha)
  const [planSel, setPlanSel] = useState<Set<string>>(new Set())   // selección múltiple del enfoque
  const [planMode, setPlanMode] = useState<Prefs['planMode']>('dia') // horizonte del enfoque
  const [dayTableEdit, setDayTableEdit] = useState(false)          // edición inline de la tabla del día
  const [dayCapacity, setDayCapacity] = useState(8)                // presupuesto de carga del día (puntos)
  const [weekEpica, setWeekEpica] = useState<string>('todas')       // filtro por épica (semana/3sem/resumen/detalle)
  const [weekFeature, setWeekFeature] = useState<string>('todas')   // filtro por Feature en esas mismas vistas (sólo con una épica elegida vía weekEpica)
  const [weekIniciativa, setWeekIniciativa] = useState<string>('todas')   // filtro por Iniciativa, un nivel más de cascada (sólo con weekFeature concreto)
  const [dayFeature, setDayFeature] = useState<string>('todas')     // filtro por Feature en el Enfoque · Día (sólo con una épica elegida vía dayEpica)
  const [dayIniciativa, setDayIniciativa] = useState<string>('todas')   // filtro por Iniciativa, un nivel más de cascada (sólo con dayFeature concreto)
  const [weekDif, setWeekDif] = useState<'todas' | Dif>('todas')    // filtro por dificultad (vista semana)
  const [routinesOpen, setRoutinesOpen] = useState(true)           // rutinas de la semana plegables
  const [boardHideDone, setBoardHideDone] = useState(false)        // ocultar tareas completadas en semana/sprint
  const [dayView, setDayView] = useState<'lista' | 'tabla'>('lista') // vista de la lista del enfoque de día
  const [boardView, setBoardView] = useState<'tablero' | 'tabla'>('tablero') // columnas o tabla en semana/2sem/3sem/mes
  // Orden de la tabla como CADENA de criterios (primero por…, luego por…). El
  // primer elemento manda; los siguientes desempatan. 'manual' vive solo.
  const [dayTableSort, setDayTableSort] = useState<{ key: string; dir: 'asc' | 'desc' }[]>([{ key: 'manual', dir: 'asc' }])
  const [epicView, setEpicView] = useState<'lista' | 'tabla'>('lista') // vista de "Todas las épicas"
  const [resumenDay, setResumenDay] = useState<string | null>(null) // popup del día en el burndown
  const [epicPeek, setEpicPeek] = useState<string | null>(null)     // popup rápido de una épica
  const [milestonePick, setMilestonePick] = useState<{ eId: string; mId: string } | null>(null) // elegir tareas de un objetivo
  const [editInline, setEditInline] = useState(false)              // editar la épica dentro del panel, no en modal
  const [featQuickAdd, setFeatQuickAdd] = useState(false)    // input de "+ Nuevo feature" abierto, en el selector de una tarea
  const [featQuickName, setFeatQuickName] = useState('')
  const [epicTab, setEpicTab] = useState<'tareas' | 'objetivos'>('tareas')   // pestaña de la épica destacada — NO se limpia al cambiar de épica (es un modo de vista, no un filtro de datos)
  const pasoRecien = useRecienCreadas()
  const pasoUltimo = useRef(new Map<string, FaltaPaso>())   // la iniciativa tal cual estaba al crearle el paso (para sostener su prompt mientras dice "✓ Creada")
  // Vista "Objetivos" a pantalla completa. objSel ES el filtro: elegir un Feature o una Iniciativa
  // en la barra de arriba (o en el índice de la izquierda) enfoca la vista en ese nodo. NO se reusan
  // epicFeatureFilter/epicIniciativaFilter: ésos alimentan la pestaña Tareas, que sigue montada detrás.
  // "sinIniciativa" es una categoría de pleno derecho, igual que "sinFeature": el trabajo suelto
  // dentro de un Feature tiene que poder revisarse solo, no quedar escondido al final de la lista.
  const [objSel, setObjSel] = useState<ObjSel>({ kind: 'epica' })
  const [objEdit, setObjEdit] = useState(true)      // filas de tarea con todos los campos a la vista
  const [subPop, setSubPop] = useState<{ eId: string; tid: string; sid: string } | null>(null)  // popup de subtarea
  const [subSort, setSubSort] = useState<'manual' | 'prioridad' | 'dificultad' | 'dia'>('manual') // orden de subtareas
  const subNoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Debounce de la Nota editable en el peek de tarea — UNO por tarea (no un solo ref compartido):
  // si el usuario escribe en la tarea A y, antes de los 450ms, cierra y abre la tarea B y también
  // escribe ahí, un ref único cancelaría el guardado pendiente de A al programar el de B, perdiendo
  // en silencio lo que se acababa de teclear en A.
  const taskNoteTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const [newSubtask, setNewSubtask] = useState('')                 // input de subtarea nueva en el detalle
  const [estCustomId, setEstCustomId] = useState<string | null>(null)  // tarea con el Estimado en modo "Personalizado…" (input libre)
  const [orderTapMode, setOrderTapMode] = useState(false)               // "Ordenar tocando": numerar las tareas en el orden que las tocas (sin arrastrar ni teclear)
  const [orderSeq, setOrderSeq] = useState<string[]>([])                // keys en el orden tocado (1,2,3…) mientras dura el modo
  const [estEditKey, setEstEditKey] = useState<string | null>(null)     // fila con el selector de tiempo (chip ⏱) abierto
  const [waitEditKey, setWaitEditKey] = useState<string | null>(null)   // fila con el selector de "en espera / qué esperas" abierto
  const [waitTaskPickerKey, setWaitTaskPickerKey] = useState<string | null>(null)  // dentro de ese popover: eligiendo DE QUÉ TAREA depende
  const [featureEditKey, setFeatureEditKey] = useState<string | null>(null)   // fila con el selector de Feature + Iniciativa abierto (cambiarlos sin abrir la tarea)
  const [waitSince, setWaitSince] = useState<Record<string, string>>({}) // taskId → fecha en que se marcó "en espera" (para "llevas N días esperando")
  const [newComment, setNewComment] = useState('')                 // input de comentario nuevo en el detalle
  const [editingComment, setEditingComment] = useState<{ at: string; text: string } | null>(null)  // comentario en edición (at = su id) + borrador
  const [taskLinksOpen, setTaskLinksOpen] = useState(true)        // enlaces de la épica en la vista de tarea (abierto por defecto para que se vean)
  // Tamaño de la ficha de tarea: 'grande' (casi pantalla completa, con columna de Información y
  // Actividad) o 'chica' (panel angosto a la derecha). Se recuerda por equipo (localStorage 'epicas.fichaTam.v1').
  const [fichaTam, setFichaTamState] = useState<'grande' | 'chica'>('grande')
  useEffect(() => { try { const v = localStorage.getItem('epicas.fichaTam.v1'); if (v === 'chica' || v === 'grande') setFichaTamState(v) } catch { /* noop */ } }, [])
  const [fcOcultoDia, setFcOcultoDia] = useState('')     // día en que se ocultó la banda de fechas clave (localStorage 'epicas.fechasClaveOculto.v1')
  const [viewDate, setViewDate] = useState<string>(todayISO())               // día del plan en vista
  const [calOpen, setCalOpen] = useState(false)                              // popover de mes (masthead)
  const [calMonth, setCalMonth] = useState<string>(() => todayISO().slice(0, 7)) // 'YYYY-MM'
  const [movePick, setMovePick] = useState<{ eId: string; tid: string } | null>(null) // "Mover a otro día…"
  const dayStripRef = useRef<HTMLDivElement>(null)
  const pendingFeatureRef = useRef<string | null>(null)   // ?fe=<featureId> por aplicar cuando su épica esté destacada
  const [personas, setPersonas] = useState<PersonaOpt[]>([])
  const [personaDetail, setPersonaDetail] = useState<{ persona: Persona; recuerdos: Vida[] } | null>(null)  // ficha completa (popup), como en /panel
  const [personaLoading, setPersonaLoading] = useState<string | null>(null)
  const removeUndoRef = useRef<{ eId: string; tid: string; snap: Partial<EpicaTask> } | null>(null)
  const progressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const progressPending = useRef<{ id: string; tasks: EpicaTask[] } | null>(null)
  const activeEpics = useMemo(() => epics.filter(e => !e.archived), [epics])
  const draftCacheRef = useRef<Record<string, { draft: EpicaTask; target: string }>>({})
  const editOpenSnapshotRef = useRef<EpicaTask | null>(null)   // tarea tal cual estaba al ABRIR el editor (para saber qué campos tocó el editor y no pisar cambios concurrentes del Modo foco)
  const acciones = useAccionesTarea(datos, { activeEpics, draftCacheRef, editOpenSnapshotRef, estCustomId, featQuickAdd, featQuickName, progressPending, progressTimer, setBacklogSel, setEstCustomId, setFeatQuickAdd, setFeatQuickName, setFeaturedId, setFichaTamState, setPersonaDetail, setPersonaLoading, setPrioMenu, setRowMenu, setTaskDraft, setTaskEdit, setTaskEditTarget, setWaitSince, today, viewDate, waitSince })
  const {
    findTask, maxPlanOrderFor,
    revertYAvisa, patchObjetivo,
    openTaskEdit,
  } = acciones
  // Deep-link ?e=<epicaId>&t=<taskId> (usado por Panel y la búsqueda ⌘K): abre esa tarea al llegar.
  // Antes el link existía (Panel ya lo mandaba) pero esta página nunca lo leía — no hacía nada.
  useEffect(() => {
    if (typeof window === 'undefined' || ficha) return
    const p = new URLSearchParams(window.location.search)
    const eId = p.get('e'), tid = p.get('t')
    if (eId && tid) {
      setTaskView({ eId, tid })
      setFeaturedId(eId)
      window.history.replaceState(null, '', window.location.pathname)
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
  const prefsReady = useRef(false)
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
    prefsReady.current = true
  }, [])
  useEffect(() => {
    if (!prefsReady.current) return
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
      backlogFEpica, backlogFStatus, backlogFPrio, featuredId, vistaOpen])

  /* ─── Estado en la URL ───────────────────────────────────────
     Vista, día, épica y filtros viajan en el query string: el enlace es
     compartible y recargar te deja donde estabas. Se aplica DESPUÉS de las
     preferencias (la URL manda sobre lo guardado). */
  const urlReady = useRef(false)
  // Permite abrir el editor de una tarea desde otra sección (Tiempo) por deep-link (?e=&t=).
  const openTaskEditRef = useRef<((epicId: string, tid: string) => void) | null>(null)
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
    urlReady.current = true
    window.addEventListener('popstate', applyFromUrl)
    return () => window.removeEventListener('popstate', applyFromUrl)
  }, [])
  useEffect(() => {
    if (!urlReady.current) return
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
  }, [planMode, viewDate, featuredId, planFilter, weekEpica, weekDif, epicTab, objSel])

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

  // Gestión de foco de los modales: al abrir uno, el foco entra al panel y Tab queda
  // atrapado dentro; al cerrarlo, vuelve al elemento que lo abrió. Antes el foco se
  // quedaba detrás del backdrop y con Tab se navegaba el contenido tapado.
  /* ─── Sesión de foco (mismo widget/estado que /tiempo, aquí dentro de Épicas) ───
     La sesión vive en `margen.v1` (localStorage + /api/tiempo-estado): es LA MISMA que
     en /tiempo. Al terminar, escribimos el tiempo a la bitácora de la tarea (y la
     cerramos si "✓ y hecha") con las mismas rutas de Épicas.
     Se declara ANTES de anyModal para poder pausar el refresco mientras el Modo foco edita. */
  const focus = useFocoEpicas(datos, acciones)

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
  const celebrateClose = () => { setDcCelebrate(true); setTimeout(() => setDcCelebrate(false), 4000) }
  useEffect(() => { if (!dayCloseOpen) { setDcClose(false); setDcShowAll(false); setDcSel(new Set()); setDcEpic('todas'); setDcCompare(false); setDcSubsAll(false) } }, [dayCloseOpen])
  const budgetOf = (e: Epica): number => weekBudgetReady.current ? (e.week_budget || 0) : (epicBudgets[e.id] || 0)
  // Minutos invertidos esta semana (L-D) en las tareas de una épica (suma de la bitácora).
  const investedThisWeek = (e: Epica): number => {
    const mon = mondayISO(today), sun = addDays(mon, 6)
    return (e.tasks || []).reduce((s, t) => s + (t.progressLog || []).reduce((a, l) => a + ((l.d >= mon && l.d <= sun && typeof (l as { min?: number }).min === 'number') ? (l as { min?: number }).min! : 0), 0), 0)
  }
  const daysSinceISO = (d: string): number | null => d ? Math.max(0, Math.floor((new Date(today + 'T00:00:00').getTime() - new Date(d + 'T00:00:00').getTime()) / 86400000)) : null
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
        if (diaryOpen) { setDiaryOpen(false); return }
        if (objsOpen) { setObjsOpen(false); return }
        if (triageOpen) { setTriageOpen(false); return }
        if (dayCloseOpen) { setDayCloseOpen(false); return }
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
        // Después del vistazo/editor: "Abrir" de la revisión semanal los pone ENCIMA de ella.
        if (weekCloseOpen) { setWeekCloseOpen(false); return }
        if (editing) { setEditing(null); setEditMode(null); return }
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

  /* ─── Derivados de filtros (activas / archivadas / categoría) ─ */
  // Iniciativas abiertas sin tarea abierta (sin siguiente paso, o bloqueadas por otra abierta), por id.
  const faltaPasoMap = useMemo(() => mapaFaltaPaso(activeEpics), [activeEpics])
  // CALIBRACIÓN de estimados — lógica compartida con Tiempo (components/epicas/core.tsx), así los
  // dos leen el mismo factor real/estimado por dificultad en vez de que sólo Épicas lo calcule.
  const calibration = useMemo(() => calcCalibration(activeEpics.flatMap(e => e.tasks || [])), [activeEpics])
  // OBJETIVOS EN RIESGO: reúne los KPIs medibles de todas las épicas Y de sus Features (antes sólo
  // entraban los de la épica — los de Feature quedaban fuera del radar) y los ordena por riesgo
  // (vencidos primero, luego por cercanía de fecha y menor avance). Deja fuera los ya cumplidos.
  const objetivosAll = useMemo(() => {
    const out: { e: Epica; k: EpicaMilestone; f?: EpicaFeature; pct: number; cur: number; target: number; hasMeta: boolean; days: number | null; risk: number }[] = []
    const add = (e: Epica, k: EpicaMilestone, scope: Epica, f?: EpicaFeature) => {
      if (milestoneDone(k, scope)) return
      const mp = milestoneProgress(k, scope)
      const days = k.due ? daysUntil(k.due) : null
      // Riesgo: vencido y sin cumplir = 0 (peor); si no, "días para vencer − colchón por avance".
      const risk = (days != null && days < 0) ? -1000 + days : (days == null ? 900 - mp.pct * 200 : days + (1 - mp.pct) * -30)
      out.push({ e, k, f, pct: mp.pct, cur: mp.cur, target: mp.target, hasMeta: mp.hasMeta, days, risk })
    }
    for (const e of activeEpics) {
      for (const k of e.kpis || []) add(e, k, e)
      for (const f of e.features || []) {
        const featScope = { ...e, tasks: e.tasks.filter(t => t.featureId === f.id) }
        for (const k of f.kpis || []) add(e, k, featScope, f)
      }
    }
    return out.sort((a, b) => a.risk - b.risk)
  }, [activeEpics])
  // Semana que revisa la "Revisión semanal": el lunes, la que acaba de cerrar; los demás días, la actual.
  const semanaRev = useMemo(() => { const lun = mondayISO(today); return lun === today ? addDays(lun, -7) : lun }, [today])
  // Semana en revisión: comprometido, cerrado y lo que se arrastra.
  const weekSummary = useMemo(() => {
    const mon = semanaRev, sun = addDays(mon, 6)
    const inWk = (d?: string) => !!d && d >= mon && d <= sun
    const committed: { e: Epica; t: EpicaTask; i: number }[] = []
    const closed: { e: Epica; t: EpicaTask }[] = []
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
      if (t.status === ARCHIVED) return
      if (inWk(t.plan) && t.status !== 'Terminada') committed.push({ e, t, i })
      if (inWk(t.doneAt) || (t.repeatDone || []).some(d => inWk(d))) closed.push({ e, t })
    }))
    return { mon, sun, committed, closed, closedN: closed.length }
  }, [activeEpics, semanaRev])
  // TRIAGE: tareas activas SIN plan y SIN vencimiento (se pudren sin fecha). Más viejas primero.
  const sinFechaTasks = useMemo(() => {
    const out: { e: Epica; t: EpicaTask; i: number }[] = []
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
      if (t.status === ARCHIVED || t.status === 'Terminada') return
      if (!t.plan && !t.due) out.push({ e, t, i })
    }))
    return out.sort((a, b) => (a.t.createdAt || '9999').localeCompare(b.t.createdAt || '9999') || (PRIO_RANK[a.t.priority || 'media'] - PRIO_RANK[b.t.priority || 'media']))
  }, [activeEpics])
  const categorias = useMemo(() => {
    const m: Record<string, number> = {}
    activeEpics.forEach(e => { const c = (e.categoria || '').trim(); if (c) m[c] = (m[c] || 0) + 1 })
    return m
  }, [activeEpics])
  const visibleEpics = useMemo(() => epics.filter(e => {
    if (estadoFilter === 'activas' && e.archived) return false
    if (estadoFilter === 'archivadas' && !e.archived) return false
    if (catFilter !== 'todas' && (e.categoria || '') !== catFilter) return false
    return true
  }), [epics, estadoFilter, catFilter])

  const featured = useMemo(() => visibleEpics.find(e => e.id === featuredId) || visibleEpics[0] || epics[0] || null, [visibleEpics, featuredId, epics])
  // ?e=&fe= (desde /roadmap "Editar en Épicas ↗"): selecciona ese feature con su franja de links a la
  // vista. Va DESPUÉS del efecto que limpia filtros al cambiar de épica, para ganarle en el mismo commit.
  useEffect(() => {
    const fId = pendingFeatureRef.current
    if (!fId || !featured || !(featured.features || []).some(f => f.id === fId)) return
    pendingFeatureRef.current = null
    setEpicTab('tareas'); setEpicFeatureFilter(fId); setEpicIniciativaFilter('todas')
    setTimeout(() => document.getElementById('feature-links-strip')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250)
  }, [featured])

  /* ─── Próximos vencimientos (tareas con fecha ≤45d o vencidas) ─ */

  /* ─── Overview (sobre épicas activas, no archivadas) ─────────── */

  const sourceCount = useMemo(
    () => epics.reduce((n, e) => n + (e.source_table ? 1 : 0) + (e.links?.length || 0), 0),
    [epics],
  )

  /* ─── Lista (resto, ordenada) ────────────────────────────── */

  /* ─── Plan de hoy: derivados ─────────────────────────────── */
  const isToday = viewDate === today
  // Días en que la tarea está agendada = plan (día "primario") ∪ días de dayPlans. Para que la MISMA
  // tarea aparezca en CADA uno de esos días en las vistas Día/Ajuste/Semana.
  const taskDays = (t: EpicaTask): string[] => {
    // OJO: NO excluir 'Esperando' aquí — esta función decide en qué día se COLOCA la tarea
    // (Semana/Ajuste/Tablero/Detalle la necesitan para mostrarla en su día, con su propio chip de
    // espera). Los conteos/horas que NO deben inflarse con 'Esperando' (carga, "de N hechas", tira
    // de días) excluyen el status donde se agregan, no aquí — si no, la tarea desaparece de TODAS
    // las vistas que colocan por día, no solo de los conteos (regresión ya encontrada una vez).
    const s = new Set<string>()
    // Un "Día de trabajo" sigue "anclando" la tarea en las vistas si es HOY/FUTURO, o si es PASADO pero
    // ya se trabajó/marcó (◐, queda como registro). Un día pasado NO trabajado se resuelve como "no
    // cumplió" y ya NO retiene la tarea en esa semana/día (solo se ve en el detalle).
    dayPlansOf(t).forEach(d => { if (d.day && (d.day >= today || d.done || (t.progressLog || []).some(x => x.d === d.day))) s.add(d.day) })
    if (t.plan) s.add(t.plan)
    return [...s]
  }
  const planItems = useMemo(() => {
    const arr: { e: Epica; t: EpicaTask; i: number }[] = []
    // La tarea aparece en el día si su plan es ese día O si tiene un "Día de trabajo" (dayPlan) ese día.
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => { if (t.status !== ARCHIVED && t.status !== 'Esperando' && taskDays(t).includes(viewDate)) arr.push({ e, t, i }) }))
    return arr.sort((a, b) =>
      ((a.t.planOrder ?? 1e9) - (b.t.planOrder ?? 1e9)) ||
      ((daysUntil(a.t.due) ?? 1e9) - (daysUntil(b.t.due) ?? 1e9)))
  }, [activeEpics, viewDate])
  const planPend = useMemo(() => planItems.filter(x => x.t.status !== 'Terminada'), [planItems])
  const planDone = useMemo(() => planItems.filter(x => x.t.status === 'Terminada'), [planItems])
  const planTotal = planItems.length
  // TAREA ESTANCADA: no terminada y (reprogramada ≥3 veces  ·  o con avance previo pero ≥5 días sin
  // tocarla  ·  o simplemente ≥8 días desde su último avance/creación). Devuelve el motivo o null.
  const stuckReason = (t: EpicaTask): string | null => {
    if (t.status === 'Terminada' || t.status === ARCHIVED) return null
    const resched = new Set(t.planHist || []).size
    const last = lastProgressDay(t) || t.createdAt || ''
    const daysSince = last ? Math.floor((new Date(today + 'T00:00:00').getTime() - new Date(last + 'T00:00:00').getTime()) / 86400000) : 0
    const worked = investedMinOf(t) > 0 || (t.progressLog || []).length > 0
    if (resched >= 3) return `Reprogramada ${resched} veces — quizá conviene dividirla o soltarla`
    if (worked && daysSince >= 5) return `${daysSince} días sin avanzar desde el último toque`
    if (daysSince >= 8) return `${daysSince} días sin movimiento`
    return null
  }
  // Predicados de estado reutilizables por los filtros (Día, backlog y épicas).
  const isStuck = (t: EpicaTask) => stuckReason(t) != null                                   // 🐌 estancada
  const isCarried = (t: EpicaTask) => !!t.plan && t.plan < today && t.status !== 'Terminada' && t.status !== ARCHIVED && t.status !== 'Esperando'  // ⏳ de días anteriores (las "en espera" NO arrastran: viven en su bandeja)
  // ARRASTRADAS: tareas planeadas para un día YA PASADO y sin terminar → se muestran
  // en el enfoque de hoy (no se pierden), marcadas y con "desde hace N días".
  const arrastradas = useMemo(() => {
    if (viewDate !== today) return [] as { e: Epica; t: EpicaTask; i: number }[]
    const arr: { e: Epica; t: EpicaTask; i: number }[] = []
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => { if (t.plan && t.plan < today && t.status !== 'Terminada' && t.status !== ARCHIVED && t.status !== 'Esperando') arr.push({ e, t, i }) }))
    return arr.sort((a, b) => (a.t.plan || '').localeCompare(b.t.plan || ''))
  }, [activeEpics, viewDate, today])
  // conteo de tareas por día (para la tira y el calendario)
  const planCounts = useMemo(() => {
    const m = new Map<string, { total: number; done: number }>()
    activeEpics.forEach(e => (e.tasks || []).forEach(t => {
      if (t.status === ARCHIVED || t.status === 'Esperando') return
      // Cuenta en CADA día en que la tarea está agendada (plan + Días de trabajo), como las vistas.
      taskDays(t).forEach(d => {
        const c = m.get(d) || { total: 0, done: 0 }
        c.total++; if (t.status === 'Terminada' || !!dayPlanFor(t, d)?.done) c.done++
        m.set(d, c)
      })
    }))
    return m
  }, [activeEpics])
  // Fechas clave abiertas por día (sin horizonte: el calendario navega meses) para marcar tira/semana/calendario.
  const fechasClaveDia = useMemo(() => fechasClavePorDia(fechasClave(activeEpics, today, Infinity)), [activeEpics, today])

  /* ─── Plan de hoy: acciones (cada tarjeta = 1 patchEpic) ──── */

  /* ─── Selección múltiple en el enfoque ───────────────────── */

  /* ─── Tablero: arrastrar tarjetas entre columnas ──────────────
     Pointer events (no HTML5 drag) para que también funcione en táctil.
     Un umbral de 6px distingue "arrastrar" de "clic para abrir la tarea". */

  /* ─── Vista semana: arrastrar tarjetas entre días ─────────────
     Mismo patrón que el tablero, pero la columna destino es un día
     y soltar reprograma la tarea (planTaskToDay), no cambia su estado. */

  /* ─── Vista multi-semana (sprint): arrastrar tarjetas entre semanas ───
     Soltar en otra semana reprograma la tarea al MISMO día de la semana destino
     (lun→lun, mié→mié…), como mover una historia al siguiente sprint. */

  /* ─── Interacciones inline en la destacada ───────────────── */
  // Mueve un "Día de trabajo" de una fecha a otra (arrastrar el chip de ese día). Si el destino ya
  // existe, funde (quita el origen). Conserva horas/dificultad/hecho del día.
  const moveDayPlanDay = (e: Epica, ti: number, fromDay: string, toDay: string) => {
    if (!dayPlansReady.current) { showToast('Corre sql/epicas-10-day-plans.sql para agendar por día', true); return }
    const tasks = clone(e.tasks); const t = tasks[ti]; if (!t) return
    if (Array.isArray(t.dayPlans)) {
      t.dayPlans = (t.dayPlans.some(x => x.day === toDay) ? t.dayPlans.filter(x => x.day !== fromDay) : t.dayPlans.map(x => x.day === fromDay ? { ...x, day: toDay } : x)).sort((a, b) => a.day.localeCompare(b.day))
    }
    // Si ese día era también el plan principal, mueve el plan con él (no lo dejes huérfano en fromDay).
    if (t.plan === fromDay) { t.plan = toDay; if (!t.priority) t.priority = prioFromDue(t.due); t.planOrder = maxPlanOrderFor(toDay) + 1000; applyPlanStatus(t, toDay) }
    patchEpic(e.id, { tasks })
    showToast(`Moví ese día a ${relLong(toDay).toLowerCase()}`)
  }
  /* ─── Subtareas editables sin abrir el editor ─────────────── */
  const setSubtaskText = (e: Epica, ti: number, si: number, text: string) => {
    const v = text.trim()
    const tasks = clone(e.tasks); const st = tasks[ti].subtasks
    if (!st || !st[si] || st[si].t === v) return
    if (!v) { st.splice(si, 1); if (!st.length) delete tasks[ti].subtasks }
    else st[si].t = v
    patchEpic(e.id, { tasks })
  }


  /* ─── Objetivos: avance rápido y vínculo con tareas ──────── */
  /** Actualiza UN Feature (nombre, color, estado, fechas de roadmap) — no existía: hasta ahora los
   *  features sólo se editaban desde el draft del editor de épica o se creaban con commitQuickFeature.
   *  OJO: /api/features/[id] espera nombres de CLIENTE (roadmapStart/roadmapEnd), no los de la columna. */
  const patchFeature = (epicaId: string, featureId: string, patch: Partial<EpicaFeature>) => {
    const prevFeature = epicsRef.current.find(e => e.id === epicaId)?.features?.find(f => f.id === featureId)
    setEpics(list => list.map(e => (e.id !== epicaId ? e : {
      ...e, features: (e.features || []).map(f => (f.id === featureId ? { ...f, ...patch } : f)),
    })))
    // Regresa SÓLO las claves de este patch: la foto entera borraba links/iniciativas guardados mientras tanto.
    const revert = (e: Epica): Epica => ({ ...e, features: (e.features || []).map(f => {
      if (f.id !== featureId || !prevFeature) return f
      const back: Record<string, unknown> = { ...f }
      for (const k of Object.keys(patch)) { const v = (prevFeature as Record<string, unknown>)[k]; if (v === undefined) delete back[k]; else back[k] = v }
      return back as EpicaFeature
    }) })
    fetch(`/api/features/${featureId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(conNulos(patch)) })
      .then(r => r.json()).then(j => { if (!j.ok) revertYAvisa(epicaId, revert, 'No se pudo guardar el feature') })
      .catch(() => revertYAvisa(epicaId, revert, 'No se pudo guardar el feature'))
  }
  /** "Siguiente paso" de una iniciativa: su primera tarea abierta, colgada de su feature e
   *  iniciativa. Hoy = planeada hoy (En curso); Esta semana = sin día, vence el domingo. */
  const crearPrimerPaso = (fp: FaltaPaso, titulo: string, cuando: CuandoPaso): boolean => {
    // Sin la columna iniciativa_id la tarea nacería suelta y la iniciativa seguiría sin paso.
    if (!iniciativaIdReady.current) { showToast('Corre sql/epicas-21-tarea-iniciativa.sql para ligar tareas a iniciativas', true); return false }
    const hoy = todayISO()
    const id = addTaskInline(fp.featureId, fp.ini.id, titulo, {
      epicaId: fp.epicaId,
      ...(cuando === 'hoy' ? { plan: hoy } : cuando === 'semana' ? { due: domingoDeSemana(hoy) } : {}),
    })
    if (!id) return false
    pasoUltimo.current.set(fp.ini.id, fp)
    pasoRecien.marcar(fp.ini.id)
    return true
  }
  /** Actualiza UNA Iniciativa por su id — mismo patrón optimista que patchObjetivo. */
  const patchIniciativa = (epicaId: string, featureId: string, iniciativaId: string, patch: Partial<Iniciativa>) => {
    const prevIniciativa = epicsRef.current.find(e => e.id === epicaId)?.features?.find(f => f.id === featureId)?.iniciativas?.find(i => i.id === iniciativaId)
    setEpics(list => list.map(e => (e.id !== epicaId ? e : {
      ...e, features: (e.features || []).map(f => (f.id !== featureId ? f : { ...f, iniciativas: (f.iniciativas || []).map(i => (i.id === iniciativaId ? { ...i, ...patch } : i)) })),
    })))
    const revert = (e: Epica): Epica => ({ ...e, features: (e.features || []).map(f => (f.id !== featureId ? f : { ...f, iniciativas: (f.iniciativas || []).map(i => (i.id === iniciativaId ? (prevIniciativa || i) : i)) })) })
    fetch(`/api/iniciativas/${iniciativaId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(conNulos(patch)) })
      .then(r => r.json()).then(j => { if (!j.ok) revertYAvisa(epicaId, revert, 'No se pudo guardar la iniciativa') })
      .catch(() => revertYAvisa(epicaId, revert, 'No se pudo guardar la iniciativa'))
  }
  /* ─── Popup de edición por tarea ─────────────────────────── */
  /** `seed` prellena el borrador de una tarea nueva (p. ej. el día del plan
   *  desde el que se creó), para no tener que elegirlo a mano. */
  // ── Borrador del editor: si cierras por error una edición SIN guardar, se conserva
  // lo que estabas escribiendo (por tarea, en memoria + localStorage). Al reabrir
  // "Editar" se restaura para no empezar de cero. Al guardar/eliminar se descarta. ──
  useEffect(() => { try { const r = localStorage.getItem(DRAFT_CACHE_KEY); if (r) draftCacheRef.current = JSON.parse(r) } catch { /* noop */ } }, [])
  openTaskEditRef.current = (epicId, tid) => openTaskEdit(epicId, tid)

  /* ─── Modal ──────────────────────────────────────────────── */
  // Sesión del editor de épica. `snap` = la épica tal como estaba al abrir (null si es nueva): Guardar
  // manda sólo lo que el editor cambió respecto a ella, aplicado sobre el estado actual.
  // `previas`/`fallidos` (sólo épica nueva): ids que ya existían y nombres de intentos que fallaron, para no duplicar al reintentar.
  const edSessionRef = useRef<{ snap: EpicDraft | null; previas?: string[]; fallidos?: string[] } | null>(null)
  const editorEpica = useEditorEpica(datos, { categorias, edSessionRef, editMode, editing, featQuickAdd, featQuickName, setCatFilter, setEditInline, setEditMode, setEditing, setEstadoFilter, setFeatQuickAdd, setFeatQuickName, setFeaturedId })
  const {
    renderEditor,
  } = editorEpica
  const openNew = () => {
    edSessionRef.current = { snap: null }
    setEditMode('new')
    setEditing({
      id: null, name: '', color: '#2E5A9E', description: '', status: 'En curso',
      categoria: '', archived: false,
      source_table: '', source_sync: null, epic_order: epics.length,
      kpis: [], routines: [], tasks: [{ t: '', status: 'Por hacer', due: '', note: '', createdAt: todayISO() }],
      links: [{ l: 'Dashboard', url: '', primary: true, type: 'Dashboard' }],
    })
  }

  if (!featured) {
    return (
      <div style={{ minHeight: '100%' }}>
        <TopBar sourceCount={0} onNew={openNew} />
        <BirthdayCelebration />
        <div style={{ maxWidth: 1360, margin: '0 auto', padding: '60px 18px', textAlign: 'center', color: 'rgba(20,35,61,0.5)' }}>
          <p style={{ fontSize: 15, marginBottom: 18 }}>Aún no hay épicas. Crea tu primer gran frente.</p>
          <button onClick={openNew} style={goldBtn}>+ Nueva épica</button>
        </div>
        {editing && !editInline && renderEditor()}
      </div>
    )
  }

  // grupos de tareas activas (con índice original para editar)
  const indexed = featured.tasks.map((t, i) => ({ ...t, _i: i }))
  const taskGroups = ACTIVE_ORDER.map(s => {
    const ts = taskStyle(s)
    return { key: s, color: ts.c, label: ts.group, items: indexed.filter(t => t.status === s) }
  }).filter(g => g.items.length > 0)

  // ── Filtro GLOBAL por fecha "Hacer" (día o semana), a nivel de TODA la sección ──
  // Afecta la épica destacada, los conteos de los chips de arriba y la lista de épicas.
  const scopeRange: readonly [string, string] | null = !epicDay
    ? null
    : epicSpan === 'semana' ? [mondayISO(epicDay), addDays(mondayISO(epicDay), 6)] : [epicDay, epicDay]
  const inScope = (t: EpicaTask) => !scopeRange || (!!t.plan && t.plan >= scopeRange[0] && t.plan <= scopeRange[1])

  // Filtro + orden de tareas de la épica destacada
  // Filtro por "chip" (plan/vencidas/alta) y por objetivo — se combinan (AND)
  const passEpicChip = (t: (typeof indexed)[number]) => {
    if (epicFilter === 'planeadas') return !!t.plan
    if (epicFilter === 'sinplan') return !t.plan
    if (epicFilter === 'vencidas') { const dl = daysUntil(t.due); return dl != null && dl < 0 }
    if (epicFilter === 'alta') return t.priority === 'alta'
    if (epicFilter === 'estancada') return isStuck(t)
    if (epicFilter === 'multidia') return isMultiDay(t)
    if (epicFilter === 'arrastre') return isCarried(t)
    return true
  }
  const objOfTask = (tid?: string) => featured.kpis.find(m => (m.taskIds || []).includes(tid || ''))
  const passEpicObj = (t: (typeof indexed)[number]) => {
    if (epicObjFilter === 'todas') return true
    if (epicObjFilter === 'sin') return !objOfTask(t.id)
    return (featured.kpis.find(m => m.id === epicObjFilter)?.taskIds || []).includes(t.id || '')
  }
  const passEpicFeature = (t: (typeof indexed)[number]) => {
    if (epicFeatureFilter === 'todas') return true
    if (epicFeatureFilter === 'sin') return !t.featureId
    return t.featureId === epicFeatureFilter
  }
  const passEpicIniciativa = (t: (typeof indexed)[number]) => {
    if (epicIniciativaFilter === 'todas') return true
    if (epicIniciativaFilter === 'sin') return !t.iniciativaId
    return t.iniciativaId === epicIniciativaFilter
  }
  const passEpicFilter = (t: (typeof indexed)[number]) => passEpicChip(t) && passEpicObj(t) && passEpicFeature(t) && passEpicIniciativa(t) && inScope(t)
  // Features que aún tienen tareas bajo el filtro de chip activo (cascada)
  // El elegido se queda aunque no tenga tareas (p. ej. ?fe= de Roadmap a un feature nuevo): si no, ni tarjeta ni select lo muestran y no hay cómo quitar el filtro.
  const featureOptions = (featured.features || []).filter(f => f.id === epicFeatureFilter || indexed.some(t => t.status !== ARCHIVED && t.featureId === f.id && passEpicChip(t)))
  // Iniciativas de la destacada sin siguiente paso (orden de pantalla) y cuántas hay por feature.
  const sinPasoFeatured = [...faltaPasoMap.values()].filter(x => x.epicaId === featured.id && !x.bloqueadaPor)
  const sinPasoPorFeat = new Map<string, number>()
  sinPasoFeatured.forEach(x => sinPasoPorFeat.set(x.featureId, (sinPasoPorFeat.get(x.featureId) || 0) + 1))
  const filteredActive = indexed.filter(t => t.status !== 'Terminada' && t.status !== ARCHIVED && passEpicFilter(t))
  const epicSortCmp = (a: (typeof indexed)[number], b: (typeof indexed)[number]) => {
    if (epicSort === 'prioridad') return (PRIO_RANK[a.priority || 'media'] - PRIO_RANK[b.priority || 'media']) || ((daysUntil(a.due) ?? 1e9) - (daysUntil(b.due) ?? 1e9))
    if (epicSort === 'entrega') return (a.due || '9999-99').localeCompare(b.due || '9999-99')
    if (epicSort === 'hacer') return (a.plan || '9999-99').localeCompare(b.plan || '9999-99')
    if (epicSort === 'progreso') return (b.progress || 0) - (a.progress || 0)
    if (epicSort === 'manual') return (a.orden ?? 1e9) - (b.orden ?? 1e9) || a._i - b._i
    if (epicSort === 'feature') return cmpFeature({ e: featured, t: a, i: a._i }, { e: featured, t: b, i: b._i })
    if (epicSort === 'creada') return (b.createdAt || '').localeCompare(a.createdAt || '') || b._i - a._i
    return a.t.localeCompare(b.t, 'es')
  }

  // Terminadas: por fecha (doneAt o due) desc, agrupadas por mes
  const doneItems = indexed.filter(t => t.status === 'Terminada')
  const doneKey = (t: (typeof indexed)[number]) => {
    const s = t.doneAt || t.due
    if (!s) return -Infinity
    const d = new Date(s + 'T00:00:00'); return isNaN(d.getTime()) ? -Infinity : d.getTime()
  }
  const doneSorted = [...doneItems].sort((a, b) => doneKey(b) - doneKey(a))
  const doneMonths: { label: string; items: typeof doneSorted }[] = []
  doneSorted.forEach(t => {
    const lab = monthLabel(t.doneAt || t.due || '')
    const g = doneMonths.find(x => x.label === lab)
    if (g) g.items.push(t); else doneMonths.push({ label: lab, items: [t] })
  })

  /* ─── Plan de hoy: render ────────────────────────────────── */

  /* ─── Fila de filtros compartida (épica/dificultad/completadas) ─── */
  const passPlanFilter = (t: EpicaTask) => (planFilter === 'alta' ? t.priority === 'alta'
    : planFilter === 'vencidas' ? (() => { const dl = daysUntil(t.due); return dl != null && dl < 0 })()
    : planFilter === 'avance' ? (t.progressLog || []).some(x => x.d === t.plan)
    : planFilter === 'estancada' ? isStuck(t)
    : planFilter === 'multidia' ? isMultiDay(t)
    : planFilter === 'arrastre' ? isCarried(t) : true) && passWork(t, today)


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

  /* ─── Ficha de la tarea y sus popups (subtarea, persona, editor completo) ───
     Se pinta igual en Épicas y en el modo ficha (Mi día y Roadmap). */

  const ficha_ = useFichaTarea(datos, acciones, { activeEpics, draftCacheRef, editOpenSnapshotRef, editingComment, fichaTam, focus, logExpanded, logPop, newComment, newSubtask, personaDetail, personaLoading, personas, setBacklogSel, setEditingComment, setEstCustomId, setFeaturedId, setLogExpanded, setLogPop, setMdSel, setNewComment, setNewSubtask, setPersonaDetail, setPlanSel, setSubPop, setSubSort, setTaskDraft, setTaskEdit, setTaskEditTarget, setTaskLinksOpen, setTaskView, setViewDate, setWaitSince, subNoteTimer, subPop, subSort, taskDraft, taskEdit, taskEditTarget, taskLinksOpen, taskNoteTimers, taskView, today, viewDate })
  const { closeTaskEdit, renderFicha } = ficha_
  const filasTarea = useFilasTarea(datos, acciones, ficha_, { activeEpics, backlogFEpica, backlogFFeature, backlogFIniciativa, calMonth, chipMenuRect, dayEpica, dayFeature, dayIniciativa, dayTableEdit, dayTableSort, detShowRoutines, edSessionRef, estEditKey, faltaPasoMap, featured, fechasClaveDia, focus, inScope, mdDay, mdMultiSel, mdSel, orderSeq, orderTapMode, planCounts, planMode, planSel, removeUndoRef, setCalMonth, setChipMenuRect, setDayTableSort, setEditInline, setEditMode, setEditing, setEstEditKey, setFeatureEditKey, setMdMultiSel, setMdSel, setOrderSeq, setOrderTapMode, setPlanSel, setPlanSort, setRoutineStat, setRowMenu, setTaskView, setWaitEditKey, setWaitSince, setWaitTaskPickerKey, setWeekEpica, setWeekFeature, setWeekIniciativa, setWorkFilter, taskDays, today, waitEditKey, waitTaskPickerKey, weekEpica, weekFeature, weekIniciativa, workFilter })
  const {
    passWork,
    addTaskInline,
  } = filasTarea
  const listaEpicas = useListaEpicas(datos, filasTarea, { activeEpics, budgetOf, calibration, catFilter, categorias, compact, daysSinceISO, epicDay, epicSpan, epicView, estadoFilter, featured, investedThisWeek, objetivosAll, openNew, setBacklogFEpica, setBacklogFPrio, setBacklogFStatus, setBacklogOpen, setBacklogQ, setBacklogSort, setCatFilter, setCompact, setDiaryOpen, setEpicDay, setEpicSpan, setEpicView, setEstadoFilter, setFeaturedId, setObjsOpen, setShowRowKpi, setSortBy, setTriageOpen, showRowKpi, sinFechaTasks, sortBy, today, visibleEpics })
  const {
    renderPanorama, renderListaEpicas,
  } = listaEpicas
  const popups = usePopups(datos, acciones, filasTarea, { activeEpics, daysSinceISO, diaryOpen, epicPeek, focus, isToday, milestonePick, movePick, objetivosAll, objsOpen, planTotal, resumenDay, routineStat, setDiaryOpen, setEpicPeek, setFeaturedId, setMilestonePick, setMovePick, setObjsOpen, setPickerOpen, setPlanMode, setResumenDay, setRoutineStat, setTaskView, setTriageOpen, sinFechaTasks, today, triageOpen, viewDate })
  const {
    renderPicker, renderMovePick, renderMilestonePick, renderResumenDia, renderEpicPeek, renderTriage,
    renderObjetivosPopup, renderDiario, renderRutinaStat,
  } = popups
  const cierreDia = useCierreDia(datos, acciones, filasTarea, { arrastradas, celebrateClose, dayCloseOpen, dayClosed, dayNotes, dayScores, dcClose, dcCompare, dcEpic, dcSel, dcShowAll, dcSubsAll, focus, planItems, planPend, setDayCloseOpen, setDayClosed, setDayNotes, setDayScores, setDcClose, setDcCompare, setDcEpic, setDcSel, setDcShowAll, setDcSubsAll, setRoutineStat, setTaskView, today, viewDate })
  const {
    renderCierreDia,
  } = cierreDia
  const epicaDestacada = useEpicaDestacada(datos, acciones, filasTarea, { budgetOf, chipMenuRect, crearPrimerPaso, doneItems, doneMonths, editInline, editing, epicFeatureFilter, epicFilter, epicIniciativaFilter, epicObjFilter, epicSort, epicSortCmp, epicTab, faltaPasoMap, featQuickAdd, featQuickName, featureEditKey, featureOptions, featured, filteredActive, indexed, investedThisWeek, linkAltaPara, objOfTask, objSel, pasoRecien, pasoUltimo, passEpicChip, passEpicFilter, patchFeature, patchIniciativa, renderEditor, setChipMenuRect, setEpicBudgets, setEpicFeatureFilter, setEpicFilter, setEpicIniciativaFilter, setEpicObjFilter, setEpicSort, setEpicTab, setFeatQuickAdd, setFeatQuickName, setFeatureEditKey, setLinkAltaPara, setMilestonePick, setObjSel, setRoutineStat, setTaskView, setWaitEditKey, setWaitTaskPickerKey, sinPasoFeatured, sinPasoPorFeat, taskEdit, taskGroups, today })
  const {
    renderDestacada,
  } = epicaDestacada
  const vistaSemana = useVistaSemana(datos, acciones, filasTarea, { activeEpics, boardHideDone, boardView, dayCapacity, dayTableEdit, isCarried, isStuck, moveDayPlanDay, planFilter, planSort, routinesOpen, setBoardHideDone, setBoardView, setDayTableEdit, setPlanFilter, setPlanSort, setRoutineStat, setRoutinesOpen, setTaskView, setWeekDif, setWeekEpica, taskDays, today, viewDate, weekDif, weekEpica, weekFeature, weekIniciativa, workFilter })
  const {
    renderPlanWeek, renderPlanAjuste, renderSprintAjuste, renderPlanSprint,
  } = vistaSemana
  const vistaResumen = useVistaResumen(filasTarea, { activeEpics, dayScores, setEpicPeek, setResumenDay, setTaskView, today, viewDate, weekEpica, weekFeature })
  const {
    renderPlanResumen,
  } = vistaResumen
  const vistaHoy = useVistaHoy(datos, acciones, filasTarea, { activeEpics, arrastradas, boardHideDone, calOpen, calibration, dayCapacity, dayEpica, dayFeature, dayIniciativa, dayStripRef, dayTableEdit, dayView, detShowRoutines, fcOcultoDia, fechasClaveDia, focus, isCarried, isStuck, isToday, mdDay, movePick, orderSeq, orderTapMode, planCounts, planDone, planFilter, planItems, planMode, planPend, planSel, planSort, planTotal, prioMenu, renderPlanAjuste, renderPlanResumen, renderPlanSprint, renderPlanWeek, renderSprintAjuste, revOcultoDia, revisiones, rowMenu, semanaRev, setBoardHideDone, setCalMonth, setCalOpen, setDayCapacity, setDayCloseOpen, setDayEpica, setDayFeature, setDayIniciativa, setDayTableEdit, setDayView, setDetShowRoutines, setFcOcultoDia, setFeaturedId, setMdDay, setMovePick, setOrderSeq, setPickerOpen, setPlanFilter, setPlanMode, setPlanSel, setPlanSort, setPrioMenu, setRevOcultoDia, setRoutineStat, setRowMenu, setTaskView, setViewDate, setVistaOpen, setWeekCloseOpen, setWeekDif, setWeekEpica, setWorkFilter, stuckReason, taskDays, today, viewDate, vistaOpen, weekClosed, weekDif, weekEpica, weekFeature, weekSummary, workFilter })
  const {
    renderPlanToday,
  } = vistaHoy
  const vistaBacklog = useVistaBacklog(datos, acciones, filasTarea, { activeEpics, backlogDone, backlogFEpica, backlogFFeature, backlogFIniciativa, backlogFPrio, backlogFStatus, backlogOpen, backlogQ, backlogSel, backlogSort, backlogView, boardSort, setBacklogDone, setBacklogFEpica, setBacklogFFeature, setBacklogFIniciativa, setBacklogFPrio, setBacklogFStatus, setBacklogOpen, setBacklogQ, setBacklogSel, setBacklogSort, setBacklogView, setBoardSort, setTaskView, today })
  const {
    renderBacklog,
  } = vistaBacklog
  const cierreSemana = useCierreSemana(datos, acciones, { activeEpics, celebrateClose, crearPrimerPaso, daysSinceISO, faltaPasoMap, patchFeature, patchIniciativa, revisiones, setFeaturedId, setPlanMode, setRevisiones, setTaskView, setViewDate, setVistaOpen, setWeekCloseOpen, setWeekClosed, setWeekNotes, setWeekScores, sinFechaTasks, stuckReason, taskEdit, taskView, today, weekCloseOpen, weekClosed, weekEpica, weekNotes, weekScores, weekSummary })
  const {
    renderRevisionSemanal,
  } = cierreSemana
  return (
    <EpicasCtx.Provider value={datos}>
    <div style={{ minHeight: '100%' }}>
      {/* Envoltura sin caja: la Revisión semanal la oculta en pantallas donde taparía su pie. */}
      <div className="ep-focus-card" style={{ display: 'contents' }}>{focus.card}</div>
      {!ficha && <>
      <TopBar sourceCount={sourceCount} onNew={openNew} />
      <BirthdayCelebration />

      <div className="ep-shell" style={{ maxWidth: 1360, margin: '0 auto', padding: '22px 18px 60px' }}>
        {/* Aviso de carga fallida: antes el error se tragaba y se veían datos rancios del SSR */}
        {loadError && (
          <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16, borderRadius: 13, padding: '12px 15px', background: 'rgba(176,82,46,0.08)', border: '1px solid rgba(176,82,46,0.32)' }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#B0522E' }}>{loadError}</span>
            <span style={{ fontSize: 12, color: 'rgba(20,35,61,0.55)' }}>Lo que ves puede estar desactualizado.</span>
            <button onClick={() => loadEpics()} disabled={loading} style={{ marginLeft: 'auto', cursor: loading ? 'default' : 'pointer', border: '1px solid rgba(176,82,46,0.4)', background: '#fff', color: '#B0522E', borderRadius: 9, padding: '7px 14px', fontSize: 12, fontWeight: 700 }}>
              {loading ? 'Reintentando…' : 'Reintentar'}
            </button>
          </div>
        )}

        {/* PLAN DE HOY — enfoque del día, lo primero de la página */}
        {renderPlanToday()}

        {/* BACKLOG — justo después del enfoque de hoy */}
        {renderBacklog()}

        {renderPanorama()}

        {/* DESTACADA */}
        {renderDestacada()}

        {/* LISTA */}
        {renderListaEpicas()}
      </div>
      </>}

      {editing && !editInline && renderEditor()}

      {pickerOpen && renderPicker()}

      {renderMovePick()}

      {/* Elegir qué tareas cuentan para un objetivo */}
      {renderMilestonePick()}

      {/* Detalle de un día del burndown: qué se cerró y en qué se avanzó */}
      {renderResumenDia()}

      {/* Vistazo rápido a una épica, con acceso directo a editarla */}
      {renderEpicPeek()}

      {renderFicha()}

      {renderTriage()}
      {renderObjetivosPopup()}
      {renderRevisionSemanal()}
      {renderDiario()}
      {renderCierreDia()}
      {renderRutinaStat()}

      {dcCelebrate && <Confetti count={140} zIndex={9999} />}
      {/* Con la Revisión semanal arriba, el toast va dentro de su hoja (aquí taparía sus filas). */}
      {toast && !(weekCloseOpen && !taskView && !taskEdit) && <AvisoFlotante toast={toast} setToast={setToast} />}
    </div>
    </EpicasCtx.Provider>
  )
}
