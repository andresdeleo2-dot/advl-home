'use client'

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { sanitizeHtml } from '@/lib/sanitize'
import { isAutoNote, fmtLogDate } from '@/lib/tareas'
import { readWaitSince, markWaitSince, waitAgeDays, waitAgeLabel, WAIT_NUDGE_DAYS, WAIT_REASONS, WAIT_REASONS_SIMPLE, waitMeta } from '@/lib/waiting'
import Confetti from '@/components/Confetti'
import TaskLinks from '@/components/TaskLinks'
import BreakButton from '@/components/BreakButton'
import PushReminders from '@/components/PushReminders'
import PersonaExpediente from '@/components/PersonaExpediente'
import type { Persona, Vida } from '@/lib/persona-card'
import Link from 'next/link'
import type { Epica, EpicaMilestone, EpicaRoutine, EpicaTask, EpicaLink, EpicaTaskLink, EpicaSubtask, EpicaProgressEntry, EpicaRepeat, EpicaDayPlan, EpicaFeature, Iniciativa, ObjetivoUnit } from '@/lib/supabase'
import { useFocusSession } from './FocusSession'
import { FeatureLinksStrip, LinkPillRow, linkDomain } from './epicas/FeatureLinks'
import SiguientePaso, { MarcaSinPaso, SiguientePasoStyles, useRecienCreadas } from './epicas/SiguientePaso'
import RevisionSemanal, { type RevFeature, type RevIni, type RevObjetivo, type RevSinFeature, type RevSinPaso, type RevTarea } from './epicas/RevisionSemanal'
import { domingoDeSemana, mapaFaltaPaso, type CuandoPaso, type FaltaPaso } from '@/lib/siguientePaso'
import { MAX_FEATURE_LINKS } from '@/lib/features'
import { iniEsDelFeature, cmpRoadmap, cmpFeature, ordenAlSoltar } from '@/lib/ordenRoadmap'
import { reordenarSubconjunto } from '@/lib/ordenTareas'
import { fechasClave, fechasClavePorDia, fechasClaveVisibles, plazoFechaClave, tonoFechaClave, ICONO_FECHA_CLAVE, type FechaClave } from '@/lib/hitos'
import { etiquetaFecha } from '@/lib/captura'
import CapturaDia, { type CapturaNueva, type NotaCaptura } from './epicas/CapturaDia'
import TopBar from './epicas/TopBar'
import { useEpicas, EpicasCtx } from './epicas/useEpicas'
import { useAccionesTarea } from './epicas/useAccionesTarea'
import { epicLastActivity, planKey, dayPlansOf, dayPlanFor, difForDay, estMinForDay, doneOnDay, investedMinOf, lastProgressDay, isMultiDay, STRIP_BACK, STRIP_LEN, applyPlanStatus, relocateDayPlan, sameLink, fechaSensata, DRAFT_CACHE_KEY, editorSlice, ACTIVE_ORDER } from './epicas/planDia'
import { conNulos, cambios, mergeById, syncFeaturesAndObjetivos } from './epicas/sincronizar'
import { FEATURE_COLORS, abrirPaso, renderPlazoChip, renderQuickAddRow, lbl, inpBig, inpSmall, inpNarrow, monoInp, dateInp, delBtn, addBtn, UNIT_OPTS, tipoChip, INICIATIVA_ESTADOS, objEyebrow, OBJ_TASK_COLS, objChip, cardEd, secHead } from './epicas/estilos'
import { goldBtn, ProgressSlider, RichText, PencilIcon, ArrowIcon, RefreshIcon, DbIcon } from './epicas/ui'
import { estMinOf, SORT_KEYS, nextSort, sortRows, TIME_PRESETS, fmtEst, fmtCustom, parseEst, type SortSpec } from './epicas/orden'
import ActividadTarea from './epicas/ActividadTarea'
import { subirCalificacion, traerCalificaciones, juntarCalificaciones } from '@/lib/calificacionDia'
import BirthdayCelebration from './BirthdayCelebration'
import {
  ARCHIVED,
  DAYNAMES,
  DAYS,
  DEFAULT_PREFS,
  calcCalibration,
  DIF_WEIGHT,
  effCalFactor,
  WEEK_EST_MIN,
  Dif,
  DifDots,
  EPIC_STATUSES,
  EpicDraft,
  GripIcon,
  LINK_TYPES,
  obsidianHeredadas,
  isObsidianUrl,
  linkTarget,
  PICK_STATUSES,
  PREFS_KEY,
  PRIO_RANK,
  Prefs,
  Prio,
  PrioBars,
  ProgressRing,
  PersonaOpt,
  PersonaPicker,
  REPEAT_TONE,
  SWATCHES,
  TASK_STATUSES,
  TS_ORDER,
  addDays,
  addMonth,
  addMonths,
  cap,
  clickable,
  clone,
  dateLabel,
  dayNum,
  daysUntil,
  difStyle,
  doneCount,
  dueTone,
  plazoLabel,
  duracionLabel,
  featureStyle,
  fmtDue,
  getRoutineWeek,
  greeting,
  loadPrefs,
  PLAN_MODES,
  mondayISO,
  monthGrid,
  monthLabel,
  monthWeekMondays,
  nextOccurrence,
  norm,
  normalize,
  pctOf,
  pendCount,
  popoverStyle,
  primaryDash,
  prioFromDue,
  prioStyle,
  progressDeltas,
  relLong,
  relShort,
  repeatLabel,
  routineStats,
  spanLabel,
  statusStyle,
  iniciativaStyle,
  taskCount,
  taskStyle,
  taskWeight,
  diasTrabajados,
  normalizeMilestone,
  milestoneOfTask,
  Donut,
  milestoneProgress,
  milestoneDone,
  MULTIDIA_TONE,
  todayISO,
  typeColor,
  hexA,
  isoToLocalInput,
  safeUrl,
  uid,
  upsertProgressPct,
  weekRangeLabel,
  weekdayAbbr,
  weekendISO,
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
    toast, setToast, showToast, patchEpic, snapshot, undoToast,
    writeChain, featLinksQ, featLinksClock, modalOpenRef, ordenReady, remindReady,
    comentariosReady, resumenReady, estMinReady, dayPlansReady, waitingReady, waitingTaskReady,
    weekBudgetReady, featuresReady, personaReady, blockedByReady, iniciativasTableReady, iniciativaIdReady,
  } = datos
  const [editing, setEditing] = useState<EpicDraft | null>(null)
  const [editMode, setEditMode] = useState<'new' | 'edit' | null>(null)
  const [sortBy, setSortBy] = useState<'Pendientes' | 'Progreso' | 'Nombre'>('Pendientes')
  const [compact, setCompact] = useState(false)
  const [showRowKpi, setShowRowKpi] = useState(true)
  const [showDone, setShowDone] = useState(false)
  const [showArchivedEpic, setShowArchivedEpic] = useState(false)   // ver archivadas dentro de la épica
  const [estadoFilter, setEstadoFilter] = useState<'activas' | 'archivadas' | 'todas'>('activas')
  const [catFilter, setCatFilter] = useState<string>('todas')
  const [taskEdit, setTaskEdit] = useState<{ epicId: string; tid: string | null } | null>(null)
  // Épica DESTINO del editor. Se guarda aparte de taskEdit.epicId (que es la de origen)
  // porque el índice de la tarea sólo tiene sentido dentro del array de su épica actual.
  const [taskEditTarget, setTaskEditTarget] = useState<string>('')
  const [taskView, setTaskView] = useState<{ eId: string; tid: string } | null>(ficha ? { eId: ficha.eId, tid: ficha.tid } : null) // vista de tarea (solo lectura)
  const [taskDraft, setTaskDraft] = useState<EpicaTask>({ t: '', status: 'Por hacer', due: '', note: '', links: [] })

  const [routineWeek, setRoutineWeek] = useState<string>(() => mondayISO(todayISO())) // lunes de la semana de rutinas en vista
  const [routineStat, setRoutineStat] = useState<{ eId: string; ri: number } | null>(null) // popup de info de rutina

  /* ─── Plan de hoy ─── */
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerQ, setPickerQ] = useState('')
  const [pickerEpica, setPickerEpica] = useState<string>('todas')
  const [prioMenu, setPrioMenu] = useState<string | null>(null)   // key con popover de prioridad abierto
  const [rowMenu, setRowMenu] = useState<string | null>(null)     // key con menú ⋯ abierto
  const [menuRect, setMenuRect] = useState<DOMRect | null>(null)  // ancla del popover (⋯ o prioridad) abierto
  const [chipMenuRect, setChipMenuRect] = useState<DOMRect | null>(null)  // ancla del popover de "en espera" o Feature (chip de fila)
  const [doneOpen, setDoneOpen] = useState(true)
  const [planSort, setPlanSort] = useState<'plan' | 'prioridad' | 'entrega' | 'avance' | 'epica' | 'roadmap' | 'feature'>('plan')  // orden del enfoque ('roadmap' = el de Roadmap › Prioridad)
  const [planFilter, setPlanFilter] = useState<'todas' | 'alta' | 'vencidas' | 'avance' | 'estancada' | 'multidia' | 'arrastre'>('todas')          // filtro del enfoque
  const [dayEpica, setDayEpica] = useState<string>('todas')                                                // filtro por épica en el enfoque de día
  const [tasksExpanded, setTasksExpanded] = useState(false)   // ver todas las tareas activas de la épica destacada
  const [epicSort, setEpicSort] = useState<'grupo' | 'manual' | 'feature' | 'prioridad' | 'entrega' | 'hacer' | 'progreso' | 'nombre' | 'creada'>('grupo')
  const [epicFilter, setEpicFilter] = useState<'todas' | 'planeadas' | 'sinplan' | 'vencidas' | 'alta' | 'estancada' | 'multidia' | 'arrastre'>('todas')
  const [epicObjFilter, setEpicObjFilter] = useState<string>('todas')  // filtro por objetivo dentro de la épica
  const [epicFeatureFilter, setEpicFeatureFilter] = useState<string>('todas')  // filtro por Feature dentro de la épica
  const [epicIniciativaFilter, setEpicIniciativaFilter] = useState<string>('todas')  // filtro por Iniciativa, un nivel más de cascada (sólo con epicFeatureFilter concreto)
  const [linkAltaPara, setLinkAltaPara] = useState<string | null>(null)  // feature cuyo "+ Link" de la tarjeta pidió abrir el alta en la franja
  const altaLinkAbierta = useCallback(() => setLinkAltaPara(null), [])
  const [epicDay, setEpicDay] = useState<string>('')                   // filtro GLOBAL por fecha "Hacer" (día ancla; '' = sin filtro)
  const [epicSpan, setEpicSpan] = useState<'dia' | 'semana'>('dia')    // el filtro global cubre un día o toda su semana
  const [backlogOpen, setBacklogOpen] = useState(false)
  // Colapsa el CONTENIDO de la vista activa del Enfoque (Día/Detalle/Ajuste/Semana/…) — mismo
  // interruptor para las 9, no uno distinto por vista. El interruptor de vista y los botones de
  // arriba (Cerrar día, +Nueva tarea…) se quedan SIEMPRE visibles; sólo se pliega lo de abajo.
  const [vistaOpen, setVistaOpen] = useState(true)
  const [backlogSort, setBacklogSort] = useState<SortSpec>({ key: 'plan', dir: 'asc' })
  // Orden de la lista Detalle del Enfoque ("Todas las actividades") — INDEPENDIENTE de backlogSort
  // (son secciones distintas; si compartieran el mismo estado, ordenar en una movería la otra sin
  // que la hubieras tocado). 'manual' = el comportamiento de siempre (planOrder + tocar para ordenar).
  const [enfSort, setEnfSort] = useState<SortSpec>({ key: 'manual', dir: 'asc' })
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
  const [mdRange, setMdRange] = useState<'todas' | 'semana' | '2sem' | 'mes'>('todas')  // rango de fecha en Detalle/Agenda del Enfoque
  const [mdDay, setMdDay] = useState<string>('')                    // filtro por día concreto (L-D) en Detalle/Agenda del Enfoque
  const [detShowRoutines, setDetShowRoutines] = useState(false)     // mostrar la tira de rutinas diarias en Detalle
  const [workFilter, setWorkFilter] = useState<'' | 'plan' | 'openworked' | 'unworked'>('')  // filtro por estado de trabajo del día (Día/Detalle): planeadas · trabajadas sin terminar · sin trabajar
  const [dayCloseOpen, setDayCloseOpen] = useState(false)          // modal "Cerrar el día" (retro rápida del día)
  const [dcPeek, setDcPeek] = useState<{ eId: string; tid: string } | null>(null)  // popup ligero de tarea DENTRO del cierre del día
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
  const [diaryEpica, setDiaryEpica] = useState<string>('todas')    // filtro de épica del diario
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
  const [boardDrag, setBoardDrag] = useState<string | null>(null)      // key de la tarjeta arrastrada
  const [boardOverCol, setBoardOverCol] = useState<string | null>(null)
  const [boardDropIdx, setBoardDropIdx] = useState(0)                  // cuántas tarjetas de la misma épica quedan arriba al soltar
  const [boardSort, setBoardSort] = useState<'roadmap' | 'prioridad'>('roadmap')   // orden dentro de cada columna del tablero
  const boardDragRef = useRef<{ key: string; x: number; y: number; moved: boolean } | null>(null)
  const [backlogSel, setBacklogSel] = useState<Set<string>>(new Set())
  const [backlogEdit, setBacklogEdit] = useState(false)        // edición inline tipo Excel en el backlog
  const [editCell, setEditCell] = useState<{ key: string; field: 'title' | 'progress'; val: string } | null>(null) // celda en edición (input controlado)
  const [logExpanded, setLogExpanded] = useState(false)        // ver toda la bitácora de avance
  const [logPop, setLogPop] = useState<string | null>(null)    // día de bitácora abierto en popup (por fecha)
  const [draggingKey, setDraggingKey] = useState<string | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const [planSel, setPlanSel] = useState<Set<string>>(new Set())   // selección múltiple del enfoque
  const [planMoveDay, setPlanMoveDay] = useState('')               // date input de la barra de acciones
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
  const [epicTableSort, setEpicTableSort] = useState<{ key: string; dir: 'asc' | 'desc' }>({ key: 'manual', dir: 'asc' })
  const [resumenDay, setResumenDay] = useState<string | null>(null) // popup del día en el burndown
  const [epicPeek, setEpicPeek] = useState<string | null>(null)     // popup rápido de una épica
  const [milestonePick, setMilestonePick] = useState<{ eId: string; mId: string } | null>(null) // elegir tareas de un objetivo
  const [epicDrag, setEpicDrag] = useState<string | null>(null)     // tarea arrastrada en el panel de la épica
  const [epicDropTo, setEpicDropTo] = useState<number | null>(null) // índice destino durante el arrastre
  const epicDragRef = useRef<{ id: string; y: number; moved: boolean } | null>(null)
  const epicListRef = useRef<HTMLDivElement>(null)
  const [editInline, setEditInline] = useState(false)              // editar la épica dentro del panel, no en modal
  const [edTasksOpen, setEdTasksOpen] = useState(false)            // lista de tareas del editor de épica (plegada)
  const [featOpenId, setFeatOpenId] = useState<string | null>(null)  // qué Feature está expandido en el editor de épica (acordeón)
  const [iniOpenFeatureId, setIniOpenFeatureId] = useState<string | null>(null)  // qué tarjeta de Feature muestra sus Iniciativas, en la página de la épica destacada
  const [featQuickAdd, setFeatQuickAdd] = useState(false)    // input de "+ Nuevo feature" abierto, en el selector de una tarea
  const [featQuickName, setFeatQuickName] = useState('')
  const [epicTab, setEpicTab] = useState<'tareas' | 'objetivos'>('tareas')   // pestaña de la épica destacada — NO se limpia al cambiar de épica (es un modo de vista, no un filtro de datos)
  const [quickObjOwner, setQuickObjOwner] = useState<string | null>(null)   // 'epica' o un featureId: de quién es el "+ Objetivo" con el input abierto
  const [quickObjName, setQuickObjName] = useState('')
  const [quickIniFeature, setQuickIniFeature] = useState<string | null>(null)   // featureId con el "+ Iniciativa" abierto
  const [quickIniName, setQuickIniName] = useState('')
  const pasoRecien = useRecienCreadas()
  const pasoUltimo = useRef(new Map<string, FaltaPaso>())   // la iniciativa tal cual estaba al crearle el paso (para sostener su prompt mientras dice "✓ Creada")
  // Vista "Objetivos" a pantalla completa. objSel ES el filtro: elegir un Feature o una Iniciativa
  // en la barra de arriba (o en el índice de la izquierda) enfoca la vista en ese nodo. NO se reusan
  // epicFeatureFilter/epicIniciativaFilter: ésos alimentan la pestaña Tareas, que sigue montada detrás.
  // "sinIniciativa" es una categoría de pleno derecho, igual que "sinFeature": el trabajo suelto
  // dentro de un Feature tiene que poder revisarse solo, no quedar escondido al final de la lista.
  type ObjSel =
    | { kind: 'epica' }
    | { kind: 'feature'; fId: string }
    | { kind: 'iniciativa'; fId: string; iniId: string }
    | { kind: 'sinIniciativa'; fId: string }
    | { kind: 'sinFeature' }
  const [objSel, setObjSel] = useState<ObjSel>({ kind: 'epica' })
  const [objDelConfirm, setObjDelConfirm] = useState<string | null>(null)   // id de objetivo/iniciativa en "¿Seguro? Sí/No"
  const [objEdit, setObjEdit] = useState(true)      // filas de tarea con todos los campos a la vista
  const [objTaskFilter, setObjTaskFilter] = useState<'abiertas' | 'todas' | 'hechas'>('abiertas')
  const [objQuickTask, setObjQuickTask] = useState<string | null>(null)   // clave `${fId}:${iniId ?? ''}` de la línea de alta activa
  const [objQuickTaskName, setObjQuickTaskName] = useState('')
  const [objNewTipo, setObjNewTipo] = useState<'metrica' | 'hito'>('metrica')
  const [edTaskRow, setEdTaskRow] = useState<number | null>(null)  // fila de tarea expandida en el editor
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
  const [ubicNuevo, setUbicNuevo] = useState<'feature' | 'iniciativa' | null>(null)   // dentro de ese popover: qué se está creando al vuelo
  const [ubicNuevoNombre, setUbicNuevoNombre] = useState('')
  const [waitSince, setWaitSince] = useState<Record<string, string>>({}) // taskId → fecha en que se marcó "en espera" (para "llevas N días esperando")
  const [newComment, setNewComment] = useState('')                 // input de comentario nuevo en el detalle
  const [editingComment, setEditingComment] = useState<{ at: string; text: string } | null>(null)  // comentario en edición (at = su id) + borrador
  const [faltanOpen, setFaltanOpen] = useState(true)                // seccion "Faltan por cerrar" plegable
  const [faltanView, setFaltanView] = useState<'lista' | 'tabla'>('lista')
  const [movidasOpen, setMovidasOpen] = useState(true)              // seccion "Se movieron / no se cumplieron"
  const [taskLinksOpen, setTaskLinksOpen] = useState(true)        // enlaces de la épica en la vista de tarea (abierto por defecto para que se vean)
  // Tamaño de la ficha de tarea: 'grande' (casi pantalla completa, con columna de Información y
  // Actividad) o 'chica' (panel angosto a la derecha). Se recuerda por equipo (localStorage 'epicas.fichaTam.v1').
  const [fichaTam, setFichaTamState] = useState<'grande' | 'chica'>('grande')
  useEffect(() => { try { const v = localStorage.getItem('epicas.fichaTam.v1'); if (v === 'chica' || v === 'grande') setFichaTamState(v) } catch { /* noop */ } }, [])
  const [weekDrag, setWeekDrag] = useState<string | null>(null)     // key de la tarjeta arrastrada en la vista semana
  const [sinFechaOpen, setSinFechaOpen] = useState(true)            // panel "sin fecha" (arrastrar al día) en la vista Semana
  const [weekMoveKey, setWeekMoveKey] = useState<string | null>(null) // tarjeta con el selector de día abierto (agendar por día con un toque)
  const [sinDiaOpen, setSinDiaOpen] = useState(false)                 // bandeja "Sin día" (backlog) en la vista Ajuste
  const [sprintCollapsed, setSprintCollapsed] = useState<Set<string>>(new Set()) // semanas colapsadas en Ajuste multi-semana
  const [weekOverDay, setWeekOverDay] = useState<string | null>(null)
  const weekDragRef = useRef<{ key: string; x: number; y: number; moved: boolean; fromDay?: string } | null>(null)
  const [sprintDrag, setSprintDrag] = useState<string | null>(null) // tarjeta arrastrada en la vista multi-semana
  const [sprintOverCol, setSprintOverCol] = useState<string | null>(null) // lunes de la semana bajo el drag
  const [sprintOverDay, setSprintOverDay] = useState<string | null>(null) // día concreto bajo el drag (mover a ese día)
  const sprintDragRef = useRef<{ key: string; x: number; y: number; moved: boolean } | null>(null)
  const [hideYesterday, setHideYesterday] = useState(false)
  const [fcOcultoDia, setFcOcultoDia] = useState('')     // día en que se ocultó la banda de fechas clave (localStorage 'epicas.fechasClaveOculto.v1')
  const [fcVerTodas, setFcVerTodas] = useState(false)    // banda de fechas clave: ver más de 3
  const [viewDate, setViewDate] = useState<string>(todayISO())               // día del plan en vista
  const [calOpen, setCalOpen] = useState(false)                              // popover de mes (masthead)
  const [calMonth, setCalMonth] = useState<string>(() => todayISO().slice(0, 7)) // 'YYYY-MM'
  const [movePick, setMovePick] = useState<{ eId: string; tid: string } | null>(null) // "Mover a otro día…"
  const [dragOverDay, setDragOverDay] = useState<string | null>(null)        // chip de la tira bajo el drag
  const dayStripRef = useRef<HTMLDivElement>(null)
  const calRef = useRef<HTMLDivElement>(null)
  const dragKeyRef = useRef<string | null>(null)
  const planListRef = useRef<HTMLDivElement>(null)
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
    setFichaTam, openPersona, findTask, findTaskById, findTaskRef, maxPlanOrderFor,
    diasCon, planTaskToDay, setPriority, setDifficulty, applyComplete, applyTaskStatus,
    setTaskStatus, setTaskDue, setTaskResumen, setTaskLinks, setTaskDoneAt, setTaskRemind,
    addComment, removeComment, editComment, setTaskTitle, setTaskNote, setTaskEstMin,
    setTaskWaiting, mutateDayPlans, addDayPlan, removeDayPlan, setDayPlanField, toggleDayPlanDone,
    splitIntoNDays, renderEstControl, setTaskRepeat, moveTaskToEpica, setTaskProgress, toggleSubtask,
    addSubtask, removeSubtask, moveSubtask, addProgressDay, removeProgressDay, setProgressNote,
    setProgressDate, setProgressPct, revertYAvisa, patchObjetivo, setTaskMilestone, setTaskUbicacion,
    setTaskFeature, setTaskIniciativa, setTaskResponsable, setTaskPersona, setTaskBlockedBy, setTaskFeatureMilestone,
    commitQuickFeature, renderFeatureChips, persistDrafts, openTaskEdit, setTaskPlan, effWaitingSince,
    waitingUpdates,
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
  const elegirBoardSort = (v: 'roadmap' | 'prioridad') => { setBoardSort(v); try { localStorage.setItem('epicas.board.orden.v1', v) } catch { /* noop */ } }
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
  const focus = useFocusSession({
    onFinishTask: (epicaId, taskId, info) => {
      // Resolver por taskId en TODAS las épicas: la tarea pudo moverse de épica durante la sesión.
      const ep = epicsRef.current.find(e => e.tasks.some(t => t.id === taskId)); if (!ep) return
      const tasks = clone(ep.tasks)
      const ti = tasks.findIndex(t => t.id === taskId); if (ti < 0) return
      const entry = { d: info.day, note: info.note, pct: tasks[ti].progress, min: info.minutes, logId: info.logId } as EpicaProgressEntry
      tasks[ti].progressLog = [...(tasks[ti].progressLog || []), entry]
      if (info.markDone) applyComplete(tasks[ti])
      patchEpic(ep.id, { tasks })
    },
    onFinishRoutine: (epicaId, rIdx, day) => {
      const ep = epicsRef.current.find(e => e.id === epicaId); if (!ep) return
      const routines = clone(ep.routines); const r = routines[rIdx]; if (!r) return
      const monday = mondayISO(day); const di = (new Date(day + 'T00:00:00').getDay() + 6) % 7
      if (!r.weeks) r.weeks = {}
      const wk = (r.weeks[monday] && r.weeks[monday].length === 7) ? [...r.weeks[monday]] : [false, false, false, false, false, false, false]
      wk[di] = true            // idempotente: marcar hecho, nunca desmarcar
      r.weeks[monday] = wk
      if (monday === mondayISO(todayISO())) r.days = wk
      patchEpic(ep.id, { routines })
    },
    priorMinFor: (taskId) => {
      for (const e of epicsRef.current) {
        const t = e.tasks.find(x => x.id === taskId)
        if (t) return (t.progressLog || []).reduce((s, l) => s + (typeof (l as { min?: number }).min === 'number' ? (l as { min?: number }).min! : 0), 0)
      }
      return 0
    },
    todayMinFor: (taskId) => {
      const d0 = todayISO()
      for (const e of epicsRef.current) {
        const t = e.tasks.find(x => x.id === taskId)
        if (t) return (t.progressLog || []).reduce((s, l) => s + ((l.d === d0 && typeof (l as { min?: number }).min === 'number') ? (l as { min?: number }).min! : 0), 0)
      }
      return 0
    },
    plannedMinFor: (taskId) => {
      for (const e of epicsRef.current) { const t = e.tasks.find(x => x.id === taskId); if (t) return estMinOf(t) }
      return 0
    },
    taskFor: (taskId) => {
      for (const e of epicsRef.current) { const t = e.tasks.find(x => x.id === taskId); if (t) return t }
      return null
    },
    onPatchTask: (taskId, patch) => {
      // Gates: no escribir columnas cuya migración no esté corrida (un 500 revierte TODO el write).
      // Devuelve boolean: false = NO se aplicó (gate sin migración) → el widget no limpia el input.
      if ('comentarios' in patch && !comentariosReady.current) { showToast('Corre sql/epicas-07-comentarios.sql para usar comentarios', true); return false }
      if ('resumen' in patch && !resumenReady.current) { showToast('Corre la migración de `resumen` para editarlo aquí', true); return false }
      if ('remindAt' in patch && !remindReady.current) { showToast('Corre sql/epicas-06-remind.sql para recordatorios', true); return false }
      const ep = epicsRef.current.find(e => e.tasks.some(t => t.id === taskId)); if (!ep) return false
      const tasks = clone(ep.tasks)
      const ti = tasks.findIndex(t => t.id === taskId); if (ti < 0) return false
      tasks[ti] = { ...tasks[ti], ...patch }
      // Cambiar la fecha "Hacer" (plan) debe reasignar planOrder/priority/estado como las demás rutas.
      if ('plan' in patch) {
        const plan = patch.plan || ''
        if (plan) {
          if (!tasks[ti].priority) tasks[ti].priority = prioFromDue(tasks[ti].due)
          if (ep.tasks[ti].plan !== plan || tasks[ti].planOrder == null) tasks[ti].planOrder = maxPlanOrderFor(plan) + 1000
          applyPlanStatus(tasks[ti], plan)
        } else {
          delete tasks[ti].plan; delete tasks[ti].priority; delete tasks[ti].planOrder
          applyPlanStatus(tasks[ti], '')
        }
      }
      patchEpic(ep.id, { tasks })
      return true
    },
    onToast: (msg) => showToast(msg),
  })

  const anyModal = !!(editing || taskEdit || taskView || routineStat || pickerOpen || focus.busy || dayCloseOpen || weekCloseOpen || triageOpen || objsOpen || diaryOpen)
  useEffect(() => { modalOpenRef.current = anyModal }, [anyModal])

  /* "¿Qué hago ahora?": elige la MEJOR siguiente tarea del día (vencidas primero, luego prioridad,
     entrega y orden manual) y arranca el cronómetro de foco en ella. Cierra el ciclo elegir→hacer. */
  const pickNextNow = () => {
    const pool = planPend.length ? planPend
      : activeEpics.flatMap(e => (e.tasks || []).map((t, i) => ({ e, t, i }))).filter(x => x.t.plan === today && x.t.status !== 'Terminada' && x.t.status !== ARCHIVED)
    if (!pool.length) { showToast('No hay tareas pendientes para hoy', true); return }
    const overdue = (t: EpicaTask) => { const d = daysUntil(t.due); return d != null && d < 0 ? 0 : 1 }
    const pick = [...pool].sort((a, b) =>
      overdue(a.t) - overdue(b.t)
      || (PRIO_RANK[a.t.priority || 'media'] - PRIO_RANK[b.t.priority || 'media'])
      || (a.t.due || '9999-99').localeCompare(b.t.due || '9999-99')
      || ((a.t.planOrder ?? 1e9) - (b.t.planOrder ?? 1e9))
    )[0]
    // El "por qué" la eligió: vencida > prioridad alta > entrega cercana > primera del orden.
    const dl = daysUntil(pick.t.due)
    const why = (dl != null && dl < 0) ? `venció hace ${-dl}d` : pick.t.priority === 'alta' ? 'prioridad alta' : (dl != null && dl <= 3) ? `vence ${relLong(pick.t.due).toLowerCase()}` : 'es lo siguiente en tu orden'
    if (focus.begin({ name: pick.t.t, epicaId: pick.e.id, taskId: pick.t.id!, dur: estMinOf(pick.t) })) showToast(`▶ «${pick.t.t}» · ${why}`)
  }
  // Break/desestrés: área 'ocio' (NO 'trabajo') — el total del día ya excluye esa área, así que
  // nunca infla "trabajado hoy" aunque el cronómetro esté corriendo. minutes=0 → libre.
  const startBreak = (minutes: number) => { focus.begin({ name: 'Break · desestrés', area: 'ocio', dur: minutes }) }
  // Presupuesto semanal por épica (horas/semana). Si la columna week_budget existe (migración
  // corrida), se guarda en Supabase y SINCRONIZA entre dispositivos; si no, cae a localStorage.
  useEffect(() => { try { const raw = localStorage.getItem('advl_epicas_budget'); if (raw) setEpicBudgets(JSON.parse(raw)) } catch { /* noop */ } }, [])
  // Comentario libre por día (para el Cierre del día). Local por ahora (sin migración).
  useEffect(() => { try { const raw = localStorage.getItem('epicas.dayNotes.v1'); if (raw) setDayNotes(JSON.parse(raw)) } catch { /* noop */ } }, [])
  const setDayNote = (day: string, text: string) => setDayNotes(prev => {
    const next = { ...prev }; if (text.trim()) next[day] = text; else delete next[day]
    try { localStorage.setItem('epicas.dayNotes.v1', JSON.stringify(next)) } catch { /* noop */ }
    return next
  })
  // Calificación del día (1-10, con decimales). Se guarda junto al comentario (mismo día).
  // Desde 2026-11-25 la fuente es Mi día (servidor, lib/calificacionDia): así Épicas, Tiempo y Mi día ven la misma.
  useEffect(() => {
    let local: Record<string, number> = {}
    try { const raw = localStorage.getItem('epicas.dayScores.v1'); if (raw) { local = JSON.parse(raw); setDayScores(local) } } catch { /* noop */ }
    if (ficha) return
    traerCalificaciones(todayISO()).then(srv => { if (Object.keys(srv).length) setDayScores(prev => juntarCalificaciones({ ...local, ...prev }, srv)) })
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const setDayScore = (day: string, score: number | null) => {
    subirCalificacion(day, score)
    setDayScores(prev => {
      const next = { ...prev }; if (score != null && score > 0) next[day] = score; else delete next[day]
      try { localStorage.setItem('epicas.dayScores.v1', JSON.stringify(next)) } catch { /* noop */ }
      return next
    })
  }
  // Día cerrado: se marca al pulsar "Cerrar el día" (con confeti). Se puede reabrir/ver de nuevo.
  useEffect(() => { try { const raw = localStorage.getItem('epicas.dayClosed.v1'); if (raw) setDayClosed(JSON.parse(raw)) } catch { /* noop */ } }, [])
  const markDayClosed = (day: string, closed: boolean, agendedNW?: Array<{ taskId: string; name: string; min: number }>) => {
    setDayClosed(prev => {
      const next = { ...prev }; if (closed) next[day] = new Date().toISOString(); else delete next[day]
      try { localStorage.setItem('epicas.dayClosed.v1', JSON.stringify(next)) } catch { /* noop */ }
      return next
    })
    // "Agendaste pero no trabajaste": historial compartido con /tiempo (mismo localStorage) — si el
    // cierre se hace aquí, en Épicas, tiene que quedar igual de registrado que si se cerrara desde
    // /tiempo, o el historial de "cierres anteriores" de Tiempo tiene un hueco para ese día.
    if (agendedNW) {
      try {
        const raw = localStorage.getItem('epicas.dayAgendedNW.v1')
        const all = raw ? JSON.parse(raw) : {}
        if (agendedNW.length > 0) all[day] = agendedNW; else delete all[day]
        localStorage.setItem('epicas.dayAgendedNW.v1', JSON.stringify(all))
      } catch { /* noop */ }
    }
  }
  // Comentario/calificación/cierre de la SEMANA — mismo molde que día, clave = lunes ISO de esa semana.
  useEffect(() => { try { const raw = localStorage.getItem('epicas.weekNotes.v1'); if (raw) setWeekNotes(JSON.parse(raw)) } catch { /* noop */ } }, [])
  const setWeekNote = (mon: string, text: string) => setWeekNotes(prev => {
    const next = { ...prev }; if (text.trim()) next[mon] = text; else delete next[mon]
    try { localStorage.setItem('epicas.weekNotes.v1', JSON.stringify(next)) } catch { /* noop */ }
    return next
  })
  useEffect(() => { try { const raw = localStorage.getItem('epicas.weekScores.v1'); if (raw) setWeekScores(JSON.parse(raw)) } catch { /* noop */ } }, [])
  const setWeekScore = (mon: string, score: number | null) => setWeekScores(prev => {
    const next = { ...prev }; if (score != null && score > 0) next[mon] = score; else delete next[mon]
    try { localStorage.setItem('epicas.weekScores.v1', JSON.stringify(next)) } catch { /* noop */ }
    return next
  })
  useEffect(() => { try { const raw = localStorage.getItem('epicas.weekClosed.v1'); if (raw) setWeekClosed(JSON.parse(raw)) } catch { /* noop */ } }, [])
  const markWeekClosed = (mon: string, closed: boolean) => setWeekClosed(prev => {
    const next = { ...prev }; if (closed) next[mon] = new Date().toISOString(); else delete next[mon]
    try { localStorage.setItem('epicas.weekClosed.v1', JSON.stringify(next)) } catch { /* noop */ }
    return next
  })
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem('epicas.revisionSemanal.v1') || 'null')
      if (v && typeof v === 'object' && !Array.isArray(v)) setRevisiones(v)
      setRevOcultoDia(localStorage.getItem('epicas.revisionSemanalOculto.v1') || '')
    } catch { /* noop */ }
  }, [])
  const guardarRevision = (mon: string) => setRevisiones(prev => {
    const next: Record<string, string> = { ...prev, [mon]: todayISO() }
    Object.keys(next).sort().slice(0, -26).forEach(k => delete next[k])   // medio año basta para saber si la semana ya se revisó
    try { localStorage.setItem('epicas.revisionSemanal.v1', JSON.stringify(next)) } catch { /* noop */ }
    return next
  })
  const ocultarAvisoRevision = (dia: string) => {
    setRevOcultoDia(dia)
    try { localStorage.setItem('epicas.revisionSemanalOculto.v1', dia) } catch { /* noop */ }
  }
  useEffect(() => { try { setFcOcultoDia(localStorage.getItem('epicas.fechasClaveOculto.v1') || '') } catch { /* noop */ } }, [])
  const ocultarFechasClave = (dia: string) => {
    setFcOcultoDia(dia)
    try { if (dia) localStorage.setItem('epicas.fechasClaveOculto.v1', dia); else localStorage.removeItem('epicas.fechasClaveOculto.v1') } catch { /* noop */ }
  }
  const celebrateClose = () => { setDcCelebrate(true); setTimeout(() => setDcCelebrate(false), 4000) }
  useEffect(() => { if (!dayCloseOpen) { setDcClose(false); setDcShowAll(false); setDcSel(new Set()); setDcEpic('todas'); setDcCompare(false); setDcSubsAll(false) } }, [dayCloseOpen])
  const budgetOf = (e: Epica): number => weekBudgetReady.current ? (e.week_budget || 0) : (epicBudgets[e.id] || 0)
  const setEpicBudget = (id: string, hours: number) => {
    const h = hours > 0 ? Math.round(hours) : 0
    if (weekBudgetReady.current) { patchEpic(id, { week_budget: h > 0 ? h : null }); return }
    setEpicBudgets(prev => {
      const next = { ...prev }; if (h > 0) next[id] = h; else delete next[id]
      try { localStorage.setItem('advl_epicas_budget', JSON.stringify(next)) } catch { /* noop */ }
      return next
    })
  }
  // Minutos invertidos esta semana (L-D) en las tareas de una épica (suma de la bitácora).
  const investedThisWeek = (e: Epica): number => {
    const mon = mondayISO(today), sun = addDays(mon, 6)
    return (e.tasks || []).reduce((s, t) => s + (t.progressLog || []).reduce((a, l) => a + ((l.d >= mon && l.d <= sun && typeof (l as { min?: number }).min === 'number') ? (l as { min?: number }).min! : 0), 0), 0)
  }
  const daysSinceISO = (d: string): number | null => d ? Math.max(0, Math.floor((new Date(today + 'T00:00:00').getTime() - new Date(d + 'T00:00:00').getTime()) / 86400000)) : null
  // Mueve una LISTA de tareas (por épica+índice) a un día, con planOrder corrido único entre épicas.
  const moveTasksTo = (list: { e: Epica; i: number }[], dayISO: string, fromDay?: string): number => {
    const byE = new Map<string, number[]>()
    list.forEach(x => { const a = byE.get(x.e.id) || []; a.push(x.i); byE.set(x.e.id, a) })
    let n = 0, base = maxPlanOrderFor(dayISO)
    byE.forEach((idxs, eId) => {
      const fresh = epicsRef.current.find(x => x.id === eId); if (!fresh) return
      const tasks = clone(fresh.tasks)
      idxs.forEach(i => { const t = tasks[i]; if (!t || t.status === 'Terminada') return; const prev = t.plan; t.plan = dayISO; if (!t.priority) t.priority = prioFromDue(t.due); base += 1000; t.planOrder = base; relocateDayPlan(t, fromDay ?? prev ?? '', dayISO); applyPlanStatus(t, dayISO); n++ })
      patchEpic(eId, { tasks })
    })
    return n
  }
  // Cierre del día: mueve las pendientes del día en vista a otro día.
  const moveTodayPendingTo = (dayISO: string) => {
    const n = moveTasksTo(planPend.map(x => ({ e: x.e, i: x.i })), dayISO, viewDate)
    setDayCloseOpen(false)
    if (n) showToast(`Moví ${n} ${n === 1 ? 'tarea' : 'tareas'} a ${relLong(dayISO).toLowerCase()}`)
  }
  // Cerrar días anteriores: mueve el ARRASTRE (pendientes de días pasados) a un día.
  const moveArrastradasTo = (dayISO: string) => {
    const n = moveTasksTo(arrastradas.map(x => ({ e: x.e, i: x.i })), dayISO)
    setDayCloseOpen(false)
    if (n) showToast(`Moví ${n} ${n === 1 ? 'arrastrada' : 'arrastradas'} a ${relLong(dayISO).toLowerCase()}`)
  }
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
  // Entradas del DIARIO: todas las notas de avance + comentarios de todas las tareas, cronológico.
  const diaryEntries = useMemo(() => {
    type D = { at: string; day: string; kind: 'nota' | 'comentario'; text: string; eId: string; eName: string; color: string; tid: string; tName: string }
    const out: D[] = []
    for (const e of activeEpics) for (const t of e.tasks || []) {
      if (!t.id) continue
      for (const l of t.progressLog || []) if (l.note && l.note.trim() && !l.note.startsWith('⏱')) out.push({ at: l.d + 'T12:00', day: l.d, kind: 'nota', text: l.note, eId: e.id, eName: e.name, color: e.color, tid: t.id, tName: t.t })
      for (const c of t.comentarios || []) { const cd = new Date(c.at); const day = isNaN(cd.getTime()) ? (c.at || '').slice(0, 10) : `${cd.getFullYear()}-${String(cd.getMonth() + 1).padStart(2, '0')}-${String(cd.getDate()).padStart(2, '0')}`; out.push({ at: c.at, day, kind: 'comentario', text: c.text, eId: e.id, eName: e.name, color: e.color, tid: t.id, tName: t.t }) }
    }
    return out.sort((a, b) => b.at.localeCompare(a.at))
  }, [activeEpics])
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
  // De viernes a lunes, sin revisión registrada de esa semana, la vista Día lo recuerda en una línea.
  const revPendiente = [5, 6, 0, 1].includes(new Date(today + 'T00:00:00').getDay()) && !revisiones[semanaRev] && !weekClosed[semanaRev]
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
  // Recap de la semana en texto plano, para copiar y pegar donde quieras.
  const buildWeekRecap = (staleEps: Epica[]) => {
    const lines = [`📅 Semana del ${fmtDue(weekSummary.mon)} al ${fmtDue(weekSummary.sun)}`, '']
    lines.push(`✓ Cerradas (${weekSummary.closed.length})`)
    if (weekSummary.closed.length) weekSummary.closed.forEach(({ e, t }) => lines.push(`- ${t.t} · ${e.name}`))
    else lines.push('- (ninguna)')
    lines.push('', `↻ Comprometidas sin cerrar (${weekSummary.committed.length})`)
    if (weekSummary.committed.length) weekSummary.committed.forEach(({ e, t }) => lines.push(`- ${t.t} · ${e.name}`))
    else lines.push('- (ninguna)')
    if (staleEps.length) {
      lines.push('', '⚠ Frentes desatendidos')
      staleEps.forEach(e => { const d = daysSinceISO(epicLastActivity(e)); lines.push(`- ${e.name}${d == null ? '' : ` · ${d}d sin actividad`}`) })
    }
    return lines.join('\n')
  }
  const copyWeekRecap = (staleEps: Epica[]) => {
    navigator.clipboard?.writeText(buildWeekRecap(staleEps)).then(
      () => showToast('Recap copiado — pégalo donde quieras'),
      () => showToast('No se pudo copiar', true),
    )
  }
  // TRIAGE: tareas activas SIN plan y SIN vencimiento (se pudren sin fecha). Más viejas primero.
  const sinFechaTasks = useMemo(() => {
    const out: { e: Epica; t: EpicaTask; i: number }[] = []
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
      if (t.status === ARCHIVED || t.status === 'Terminada') return
      if (!t.plan && !t.due) out.push({ e, t, i })
    }))
    return out.sort((a, b) => (a.t.createdAt || '9999').localeCompare(b.t.createdAt || '9999') || (PRIO_RANK[a.t.priority || 'media'] - PRIO_RANK[b.t.priority || 'media']))
  }, [activeEpics])
  // Revisión semanal (paso 2): mueve lo comprometido ATRASADO (plan < hoy; lo de hoy en adelante aún
  // tiene su día) al lunes siguiente, un patch por épica y por id, con Deshacer.
  const moveWeekPendingToNext = () => {
    const next = addDays(weekSummary.mon, 7)
    const byE = new Map<string, string[]>()
    weekSummary.committed.forEach(x => { if (!x.t.id || !x.t.plan || x.t.plan >= today) return; const a = byE.get(x.e.id) || []; a.push(x.t.id); byE.set(x.e.id, a) })
    const snaps = snapshot([...byE.keys()])
    let n = 0, base = maxPlanOrderFor(next)
    byE.forEach((tids, eId) => {
      const fresh = epicsRef.current.find(x => x.id === eId); if (!fresh) return
      const tasks = clone(fresh.tasks)
      tids.forEach(tid => {
        const t = tasks.find(x => x.id === tid); if (!t || t.status === 'Terminada' || t.status === ARCHIVED) return
        const prev = t.plan || ''
        t.plan = next; if (!t.priority) t.priority = prioFromDue(t.due); base += 1000; t.planOrder = base
        // El lunes el destino es hoy: pasarlas "a esta semana" no las vuelve todas "En curso" (se reparten en el Ajuste).
        relocateDayPlan(t, prev, next); if (next !== todayISO()) applyPlanStatus(t, next); n++
      })
      patchEpic(eId, { tasks })
    })
    if (n) undoToast(`Moví ${n} ${n === 1 ? 'tarea' : 'tareas'} a ${next > today ? 'la próxima semana' : 'esta semana'}`, snaps)
  }
  const archivedCount = useMemo(() => epics.filter(e => e.archived).length, [epics])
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
  const vencimientos = useMemo(() => {
    const items: { id: string; epica: string; color: string; task: string; due: string; dl: number }[] = []
    activeEpics.forEach(e => {
      (e.tasks || []).forEach(t => {
        if (t.status === 'Terminada' || t.status === ARCHIVED || !t.due) return
        const dl = daysUntil(t.due)
        if (dl == null || dl > 45) return
        items.push({ id: e.id, epica: e.name, color: e.color, task: t.t, due: t.due, dl })
      })
    })
    return items.sort((a, b) => a.dl - b.dl)
  }, [activeEpics])

  /* ─── Overview (sobre épicas activas, no archivadas) ─────────── */
  const overview = useMemo(() => {
    const src = activeEpics
    const total = src.length
    const activas = src.filter(e => e.status !== 'En pausa').length
    const tareasActivas = src.reduce((n, e) => n + pendCount(e), 0)
    const prom = total ? Math.round(src.reduce((n, e) => n + pctOf(e), 0) / total) : 0
    const riesgo = src.filter(e => e.status === 'En riesgo').length
    return [
      { label: 'Épicas activas', value: String(activas), hint: `de ${total}`, hintColor: 'rgba(20,35,61,0.45)' },
      { label: 'Tareas activas', value: String(tareasActivas), hint: 'por hacer', hintColor: 'rgba(20,35,61,0.45)' },
      { label: 'Progreso prom.', value: `${prom}%`, hint: 'global', hintColor: '#2E6E6E' },
      { label: 'En riesgo', value: String(riesgo), hint: riesgo ? 'requieren foco' : 'todo bien', hintColor: riesgo ? '#B0522E' : '#2E6E6E' },
    ]
  }, [activeEpics])

  const sourceCount = useMemo(
    () => epics.reduce((n, e) => n + (e.source_table ? 1 : 0) + (e.links?.length || 0), 0),
    [epics],
  )

  /* ─── Lista (resto, ordenada) ────────────────────────────── */
  const rest = useMemo(() => {
    // "Todas las épicas" muestra TODAS las visibles (incluida la destacada): antes se
    // excluía la destacada y una épica recién creada —que queda destacada— parecía no
    // aparecer en la lista. La destacada sólo se resalta arriba, pero también se lista.
    const sorted = [...visibleEpics]
    if (sortBy === 'Pendientes') sorted.sort((a, b) => pendCount(b) - pendCount(a))
    else if (sortBy === 'Progreso') sorted.sort((a, b) => pctOf(b) - pctOf(a))
    else sorted.sort((a, b) => a.name.localeCompare(b.name, 'es'))
    return sorted
  }, [visibleEpics, sortBy])

  /* ─── Plan de hoy: derivados ─────────────────────────────── */
  const isToday = viewDate === today
  /** Filtro por estado de trabajo:
   *  plan       = las que se trabajarán en `ref` (planeadas para ese día).
   *  openworked = "Trabajadas · sin terminar": se trabajó en ellas EL DÍA EN EL QUE
   *               ESTÁN (su propio día planeado) y siguen abiertas. NO cuenta si se
   *               trabajó en ellas otros días distintos a su día.
   *  unworked   = aún sin trabajar en su día, abiertas. '' = todas. */
  const passWork = (t: EpicaTask, ref: string) => {
    if (!workFilter) return true
    if (workFilter === 'plan') return t.plan === ref
    const workedOwnDay = !!t.plan && (t.progressLog || []).some(x => x.d === t.plan)
    return workFilter === 'openworked'
      ? (workedOwnDay && t.status !== 'Terminada')
      : (!workedOwnDay && t.status !== 'Terminada')   // unworked (sin trabajar en su día)
  }
  const renderWorkFilters = (ref: string) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', margin: '0 0 10px' }}>
      <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>{ref === today ? '⚡ Trabajo de hoy' : '⚡ Trabajo del día'}</span>
      {([['plan', '▶ Se trabajarán'], ['openworked', '◐ Trabajadas · sin terminar'], ['unworked', '○ Sin trabajar']] as const).map(([k, label]) => {
        const on = workFilter === k
        return <button key={k} onClick={() => setWorkFilter(on ? '' : k)} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 11px', fontSize: 11, fontWeight: 700, border: on ? '1.5px solid #2E6E6E' : '1px solid rgba(15,35,64,0.12)', background: on ? 'rgba(62,142,142,0.12)' : '#fff', color: on ? '#1F5A5A' : 'rgba(20,35,61,0.6)' }}>{label}</button>
      })}
      {workFilter && <button onClick={() => setWorkFilter('')} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#1F5A5A', fontSize: 11, fontWeight: 700 }}>Todas</button>}
    </div>
  )
  /** Parsea una clave "epicaId:taskId" a índice actual. */
  const keyToTask = (key: string) => {
    const c = key.lastIndexOf(':')
    return findTaskRef(key.slice(0, c), key.slice(c + 1))
  }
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
  const planPct = planTotal ? Math.round((planDone.length / planTotal) * 100) : 0
  const planAllDone = planTotal > 0 && planDone.length === planTotal
  // "🔔 En espera / Por revisar": bandeja PERSISTENTE, NO atada a un día. Una tarea marcada
  // 'Esperando' se queda aquí (en CUALQUIER día que abras) hasta que TÚ la quites ("ya llegó").
  // Antes se filtraba por el día del plan → al cambiar de día desaparecía. Por eso se saca aparte.
  const waitingAll = useMemo(() => {
    const arr: { e: Epica; t: EpicaTask; i: number }[] = []
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => { if (t.status === 'Esperando') arr.push({ e, t, i }) }))
    return arr.sort((a, b) => (a.t.waitingFor || 'zzz').localeCompare(b.t.waitingFor || 'zzz') || (a.t.plan || '').localeCompare(b.t.plan || ''))
  }, [activeEpics])
  // Actividad de HOY en CUALQUIER tarea: lo que TRABAJASTE (avance con fecha de hoy), CERRASTE hoy, o
  // marcaste hecho hoy en un "Día de trabajo" — aunque la tarea esté planeada para OTRO día. Así el
  // enfoque de hoy muestra "lo que hiciste hoy" aunque no tuvieras nada planeado para hoy.
  const activityToday = useMemo(() => {
    if (viewDate !== today) return [] as { e: Epica; t: EpicaTask; i: number; min: number; closed: boolean; dayDone: boolean }[]
    const out: { e: Epica; t: EpicaTask; i: number; min: number; closed: boolean; dayDone: boolean }[] = []
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
      if (t.status === ARCHIVED) return
      const logs = (t.progressLog || []).filter(x => x.d === today)
      const min = logs.reduce((s, x) => s + (typeof (x as { min?: number }).min === 'number' ? (x as { min?: number }).min! : 0), 0)
      const closed = t.status === 'Terminada' && t.doneAt === today
      const dayDone = !!dayPlanFor(t, today)?.done
      if (logs.length > 0 || closed || dayDone) out.push({ e, t, i, min, closed, dayDone })
    }))
    return out.sort((a, b) => (b.closed ? 1 : 0) - (a.closed ? 1 : 0) || b.min - a.min)
  }, [activeEpics, viewDate, today])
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
  const stripDays = useMemo(() => {
    const o = daysUntil(viewDate)
    const inBase = o != null && o >= -STRIP_BACK && o <= STRIP_LEN - STRIP_BACK - 1
    const start = inBase ? addDays(today, -STRIP_BACK) : addDays(viewDate, -STRIP_BACK)
    return Array.from({ length: STRIP_LEN }, (_, i) => addDays(start, i))
  }, [today, viewDate])
  // Fechas clave abiertas por día (sin horizonte: el calendario navega meses) para marcar tira/semana/calendario.
  const fechasClaveDia = useMemo(() => fechasClavePorDia(fechasClave(activeEpics, today, Infinity)), [activeEpics, today])
  // Banda de la vista Día (memo: con una sesión de foco activa el dashboard re-renderiza cada segundo).
  const fechasBanda = useMemo(() => fechasClave(activeEpics, viewDate, 3), [activeEpics, viewDate])

  /* ─── Plan de hoy: acciones (cada tarjeta = 1 patchEpic) ──── */
  // Reasigna planOrder=1000,2000,… agrupando por épica (1 patch por épica tocada).
  const applyPlanOrder = (ordered: { e: Epica; i: number }[]) => {
    const byEpic = new Map<string, { e: Epica; set: [number, number][] }>()
    ordered.forEach((x, pos) => {
      if (!byEpic.has(x.e.id)) byEpic.set(x.e.id, { e: x.e, set: [] })
      byEpic.get(x.e.id)!.set.push([x.i, (pos + 1) * 1000])
    })
    byEpic.forEach(({ e, set }) => {
      const tasks = clone(e.tasks)
      set.forEach(([i, o]) => { if (tasks[i]) tasks[i].planOrder = o })
      patchEpic(e.id, { tasks })
    })
  }
  const addToPlan = (e: Epica, i: number) => planTaskToDay(e, i, viewDate)
  const removeFromPlan = (e: Epica, i: number, withToast = true) => {
    const snap: Partial<EpicaTask> = { plan: e.tasks[i].plan, priority: e.tasks[i].priority, planOrder: e.tasks[i].planOrder }
    const tasks = clone(e.tasks)
    delete tasks[i].plan; delete tasks[i].priority; delete tasks[i].planOrder
    applyPlanStatus(tasks[i], '')
    patchEpic(e.id, { tasks })
    setRowMenu(null)
    if (withToast) {
      removeUndoRef.current = { eId: e.id, tid: e.tasks[i].id!, snap }
      showToast('Quitada del plan', false, {
        label: 'Deshacer', fn: () => {
          const u = removeUndoRef.current; if (!u) return
          const f = findTaskRef(u.eId, u.tid); if (!f) return   // la tarea ya no existe
          const tk = clone(f.e.tasks)
          tk[f.i].plan = u.snap.plan; tk[f.i].priority = u.snap.priority; tk[f.i].planOrder = u.snap.planOrder
          applyPlanStatus(tk[f.i], u.snap.plan || '')
          patchEpic(u.eId, { tasks: tk })
        },
      })
    }
  }
  // Cicla la dificultad sin abrir el editor: (sin) → fácil → media → difícil → (sin)
  const cycleDifficulty = (e: Epica, i: number) => {
    const order: (Dif | undefined)[] = [undefined, 'facil', 'media', 'dificil']
    const cur = e.tasks[i]?.difficulty
    const next = order[(order.indexOf(cur) + 1 + order.length) % order.length]
    const tasks = clone(e.tasks)
    if (next) tasks[i].difficulty = next; else delete tasks[i].difficulty
    patchEpic(e.id, { tasks })
  }
  const setDifficultyVal = (e: Epica, i: number, v: string) => {
    const tasks = clone(e.tasks); if (v) tasks[i].difficulty = v as Dif; else delete tasks[i].difficulty
    patchEpic(e.id, { tasks })
  }
  const setPriorityVal = (e: Epica, i: number, v: string) => {
    const tasks = clone(e.tasks); if (v) tasks[i].priority = v as Prio; else delete tasks[i].priority
    patchEpic(e.id, { tasks })
  }
  /** Completar desde el plan/tablero, con toast + deshacer para la recurrencia. */
  const completeFromPlan = (e: Epica, i: number) => {
    const snap = clone(e.tasks[i])
    const tasks = clone(e.tasks)
    const msg = applyComplete(tasks[i])
    patchEpic(e.id, { tasks })
    if (msg) {   // hubo recurrencia → ofrece deshacer
      const undo = () => {
        const ep = epicsRef.current.find(x => x.id === e.id); if (!ep) return
        const back = clone(ep.tasks)
        if (back[i]?.t !== snap.t) return             // el array cambió: no toques otra tarea
        back[i] = snap
        patchEpic(e.id, { tasks: back })
      }
      showToast(msg, false, { label: 'Deshacer', fn: undo })
    }
  }
  const uncompleteFromPlan = (e: Epica, i: number) => {
    const tasks = clone(e.tasks)
    const wasDone = tasks[i].doneAt
    tasks[i].status = tasks[i].planPrev || 'Por hacer'
    delete tasks[i].doneAt; delete tasks[i].planPrev
    // Reabrir un ciclo de una recurrente: saca ese día de repeatDone (no siga contando como cumplido).
    if (wasDone && Array.isArray(tasks[i].repeatDone)) {
      tasks[i].repeatDone = tasks[i].repeatDone!.filter(d => d !== wasDone)
      if (!tasks[i].repeatDone!.length) delete tasks[i].repeatDone
    }
    patchEpic(e.id, { tasks })
  }

  // Keys de las filas REALMENTE visibles (en orden), leídas del DOM: así el reorden
  // respeta cualquier filtro activo (dayEpica/planFilter) en vez de usar planPend crudo.
  const visiblePlanKeys = () =>
    (Array.from(planListRef.current?.querySelectorAll('[data-plan-row]') || []) as HTMLElement[])
      .map(r => r.getAttribute('data-key') || '').filter(Boolean)

  const movePlan = (key: string, dir: 'up' | 'down') => {
    const vis = visiblePlanKeys()
    const vi = vis.indexOf(key)
    if (vi < 0) return
    const swapVi = dir === 'up' ? vi - 1 : vi + 1
    if (swapVi < 0 || swapVi >= vis.length) return
    const neighbor = vis[swapVi]
    const full = planPend.map(x => ({ e: x.e, i: x.i, key: planKey(x.e.id, x.t) }))
    const fi = full.findIndex(x => x.key === key); if (fi < 0) return
    const without = full.filter((_, idx) => idx !== fi)
    let insertAt = without.findIndex(x => x.key === neighbor); if (insertAt < 0) return
    if (dir === 'down') insertAt += 1
    const reordered = [...without.slice(0, insertAt), full[fi], ...without.slice(insertAt)]
    applyPlanOrder(reordered.map(x => ({ e: x.e, i: x.i })))
    setRowMenu(null)
  }
  const commitReorder = (key: string, destIndex: number) => {
    const vis = visiblePlanKeys()                    // orden visible (filtrado), del DOM
    const full = planPend.map(x => ({ e: x.e, i: x.i, key: planKey(x.e.id, x.t) }))
    const fi = full.findIndex(x => x.key === key); if (fi < 0) return
    const without = full.filter((_, idx) => idx !== fi)
    // destIndex está en la escala VISIBLE. Traducirlo al índice real en la lista completa:
    // insertar la tarea justo antes de la fila visible en destIndex (o tras la última).
    const anchor = destIndex < vis.length ? vis[destIndex] : null
    let insertAt: number
    if (anchor == null) {
      const lastVis = vis[vis.length - 1]
      const li = lastVis ? without.findIndex(x => x.key === lastVis) : -1
      insertAt = li < 0 ? without.length : li + 1
    } else {
      insertAt = without.findIndex(x => x.key === anchor)
      if (insertAt < 0) insertAt = without.length
    }
    const reordered = [...without.slice(0, insertAt), full[fi], ...without.slice(insertAt)]
    applyPlanOrder(reordered.map(x => ({ e: x.e, i: x.i })))
  }
  // Fija el orden mostrado (vista ordenada) como el orden manual del plan
  const commitPlanOrder = (list: { e: Epica; i: number }[]) => {
    applyPlanOrder(list.map(x => ({ e: x.e, i: x.i })))
    setPlanSort('plan')
    showToast('Orden fijado')
  }
  /* ── "Ordenar tocando": vas tocando las tareas en el orden que las harás y se numeran 1,2,3… ── */
  const startTapOrder = () => { setPlanSort('plan'); setOrderSeq([]); setOrderTapMode(true) }
  const cancelTapOrder = () => { setOrderTapMode(false); setOrderSeq([]) }
  // Alterna una tarea en la secuencia de toques: la agrega al final, o la quita (renumerando el resto).
  const orderTapToggle = (key: string) => setOrderSeq(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key])
  /** Guarda el orden tocado: las tocadas (en ese orden) van primero; el resto conserva su orden actual.
   *  `full` (p.ej. planPend) conserva las tareas ocultas por el filtro. Reasigna planOrder. */
  const commitTapOrder = (visList: { e: Epica; t: EpicaTask; i: number }[], full?: { e: Epica; t: EpicaTask; i: number }[]) => {
    const base = full && full.length >= visList.length ? full : visList
    const seqSet = new Set(orderSeq)
    const tapped = orderSeq.map(k => base.find(x => planKey(x.e.id, x.t) === k)).filter((x): x is { e: Epica; t: EpicaTask; i: number } => !!x)
    const rest = base.filter(x => !seqSet.has(planKey(x.e.id, x.t)))
    if (tapped.length) applyPlanOrder([...tapped, ...rest].map(x => ({ e: x.e, i: x.i })))
    setOrderTapMode(false); setOrderSeq([])
    if (tapped.length) showToast(`Orden guardado · ${tapped.length} ${tapped.length === 1 ? 'tarea' : 'tareas'}`)
  }
  // Trae al plan de hoy TODAS las pendientes de días anteriores (reprograma plan=hoy).
  const bringOverdue = () => {
    let base = maxPlanOrderFor(today)
    const byEpic = new Map<string, { e: Epica; idx: number[] }>()
    arrastradas.forEach(x => { if (!byEpic.has(x.e.id)) byEpic.set(x.e.id, { e: x.e, idx: [] }); byEpic.get(x.e.id)!.idx.push(x.i) })
    byEpic.forEach(({ e, idx }) => {
      const tasks = clone(e.tasks)
      idx.forEach(i => {
        base += 1000; tasks[i].plan = today
        if (!tasks[i].priority) tasks[i].priority = prioFromDue(tasks[i].due)
        tasks[i].planOrder = base
        applyPlanStatus(tasks[i], today)   // igual que planTaskToDay: planear para hoy → "En curso"
      })
      patchEpic(e.id, { tasks })
    })
    showToast(`${arrastradas.length} ${arrastradas.length === 1 ? 'pendiente traída' : 'pendientes traídas'} a hoy`)
  }

  /* ─── Selección múltiple en el enfoque ───────────────────── */
  const togglePlanSel = (key: string) => setPlanSel(prev => {
    const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n
  })
  const planSelGroup = () => {
    const m = new Map<string, number[]>()
    planSel.forEach(key => {
      const f = keyToTask(key); if (!f) return    // la tarea ya no existe: se ignora
      if (!m.has(f.e.id)) m.set(f.e.id, []); m.get(f.e.id)!.push(f.i)
    })
    return m
  }
  /** Aplica una mutación a toda la selección: un patch por épica tocada. */
  const planBulk = (mutate: (t: EpicaTask) => void, msg: string) => {
    const count = planSel.size
    const group = planSelGroup()
    const snaps = snapshot([...group.keys()])
    group.forEach((idxs, eId) => {
      const ep = epicsRef.current.find(e => e.id === eId); if (!ep) return
      const tasks = clone(ep.tasks)
      idxs.forEach(i => { if (tasks[i]) mutate(tasks[i]) })
      patchEpic(eId, { tasks })
    })
    undoToast(`${count} ${msg}`, snaps); setPlanSel(new Set())
  }
  const planBulkMove = (day: string) => {
    if (!day) return
    const count = planSel.size
    let base = maxPlanOrderFor(day)
    const group = planSelGroup()
    const snaps = snapshot([...group.keys()])
    group.forEach((idxs, eId) => {
      const ep = epicsRef.current.find(e => e.id === eId); if (!ep) return
      const tasks = clone(ep.tasks)
      idxs.forEach(i => {
        const t = tasks[i]; if (!t) return
        base += 1000
        t.plan = day
        if (!t.priority) t.priority = prioFromDue(t.due)
        t.planOrder = base
        relocateDayPlan(t, viewDate, day)   // lleva la sesión del día en vista (no la deja anclada al día anterior)
        applyPlanStatus(t, day)
      })
      patchEpic(eId, { tasks })
    })
    setPlanSel(new Set())
    undoToast(`${count} ${count === 1 ? 'movida' : 'movidas'} a ${relLong(day).toLowerCase()}`, snaps)
  }
  const planBulkDone = () => planBulk(t => { applyComplete(t) }, 'completadas')
  const planBulkRemove = () => planBulk(t => {
    delete t.plan; delete t.priority; delete t.planOrder; applyPlanStatus(t, '')
  }, 'quitadas del plan')
  const planBulkPrio = (p: Prio) => planBulk(t => { t.priority = p }, `· prioridad ${p}`)
  const planBulkDif = (d: Dif) => planBulk(t => { t.difficulty = d }, `· dificultad ${difStyle(d).label.toLowerCase()}`)
  const planBulkProgress = (v: number) => planBulk(t => {
    if (v > 0) { t.progress = v; upsertProgressPct(t, v) }
    else { delete t.progress; const log = (t.progressLog || []).filter(x => !(x.d === todayISO() && !x.note)); if (log.length) t.progressLog = log; else delete t.progressLog }
  }, `· avance ${v}%`)
  const planBulkStatus = (s: string) => planBulk(t => {
    if (s === 'Terminada') { applyComplete(t) }   // reprograma las recurrentes en vez de terminarlas
    else { t.status = s; delete t.doneAt; delete t.planPrev }
  }, `· ${taskStyle(s).label.toLowerCase()}`)
  // Mueve toda la selección a otra épica (una a una, preservando sus campos de plan)
  const planBulkEpica = (toEId: string) => {
    const toE = epicsRef.current.find(e => e.id === toEId); if (!toE) return
    const count = planSel.size
    const group = planSelGroup()
    const snaps = snapshot([...group.keys(), toEId])
    const moving: EpicaTask[] = []
    group.forEach((idxs, eId) => {
      if (eId === toEId) return
      const ep = epicsRef.current.find(e => e.id === eId); if (!ep) return
      const keep = clone(ep.tasks).filter((_, idx) => !idxs.includes(idx))
      const salen: string[] = []
      idxs.forEach(i => {
        if (!ep.tasks[i]) return
        // El Feature/Iniciativa es de la ÉPICA VIEJA (mismo criterio que moveTaskToEpica).
        const m = clone(ep.tasks[i])
        if (m.featureId) m.featureId = ''
        if (m.iniciativaId) m.iniciativaId = ''
        moving.push(m)
        if (m.id) salen.push(m.id)
      })
      patchEpic(eId, { tasks: keep }, { moved: salen })
    })
    if (moving.length) patchEpic(toEId, { tasks: [...clone(toE.tasks), ...moving] }).then(ok => { if (!ok) loadEpics() })
    undoToast(`${count} ${count === 1 ? 'movida' : 'movidas'} a ${toE.name}`, snaps); setPlanSel(new Set())
  }

  /* ─── Tablero: arrastrar tarjetas entre columnas ──────────────
     Pointer events (no HTML5 drag) para que también funcione en táctil.
     Un umbral de 6px distingue "arrastrar" de "clic para abrir la tarea". */
  const onCardDown = (ev: React.PointerEvent, key: string) => {
    boardDragRef.current = { key, x: ev.clientX, y: ev.clientY, moved: false }
    try { (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId) } catch { /* noop */ }
  }
  const onCardMove = (ev: React.PointerEvent) => {
    const d = boardDragRef.current; if (!d) return
    if (!d.moved) {
      if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6) return
      d.moved = true; setBoardDrag(d.key)
    }
    const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null
    const colEl = el?.closest('[data-col]') as HTMLElement | null
    setBoardOverCol(colEl?.dataset.col ?? null)
    if (colEl) {
      // Lugar dentro de la columna: cuántas tarjetas de la MISMA épica (sin contar la arrastrada) quedan por encima del puntero.
      const eId = d.key.slice(0, d.key.lastIndexOf(':'))
      const mias = (Array.from(colEl.querySelectorAll('[data-card]')) as HTMLElement[]).filter(c => c.dataset.eid === eId && c.dataset.card !== d.key)
      setBoardDropIdx(mias.filter(c => { const r = c.getBoundingClientRect(); return ev.clientY > r.top + r.height / 2 }).length)
    }
  }
  /** `columna(estado)` = las tarjetas que se ven en esa columna, en su orden (la da renderBoard). */
  const onCardUp = (ev: React.PointerEvent, x: { e: Epica; t: EpicaTask; i: number }, columna?: (estado: string) => { e: Epica; t: EpicaTask; i: number }[]) => {
    const d = boardDragRef.current
    boardDragRef.current = null
    const col = boardOverCol, idx = boardDropIdx
    setBoardDrag(null); setBoardOverCol(null)
    if (!d) return
    if (!d.moved) { setTaskView({ eId: x.e.id, tid: x.t.id! }); return }   // fue un clic
    if (!col) return
    const cambia = col !== x.t.status
    // Soltar en "Terminada" pasa por el mismo camino que el check del plan,
    // para que una tarea recurrente se reprograme en vez de terminarse.
    if (col === 'Terminada') { if (cambia) completeFromPlan(x.e, x.i); return }
    // Acomodar: con el orden "Mi orden" la tarjeta queda donde se suelta y eso se guarda en `tareas.orden`,
    // el mismo de Roadmap › Prioridad. Cambiar de columna y acomodar es UNA sola escritura.
    const acomoda = boardSort === 'roadmap' && !!columna && !!x.t.id && x.t.status !== 'Terminada'
    if (!cambia && !acomoda) { if (boardSort !== 'roadmap') showToast('Para acomodarlas a mano, elige «Mi orden»'); return }
    const fresh = epicsRef.current.find(e => e.id === x.e.id) || x.e
    const tasks = clone(fresh.tasks)
    const ti = x.t.id ? tasks.findIndex(t => t.id === x.t.id) : x.i
    if (ti < 0 || !tasks[ti]) return
    const msgRec = cambia ? applyTaskStatus(tasks[ti], col) : null
    let acomodada = false
    if (acomoda) {
      if (!ordenReady.current) { if (!cambia) { showToast('Corre sql/epicas-04-orden-tareas.sql para guardar el orden', true); return } }
      else {
        const ids = ordenAlSoltar(columna!(col).map(y => ({ eId: y.e.id, id: y.t.id || '' })), { eId: fresh.id, id: x.t.id! }, idx)
        const cambios = reordenarSubconjunto(tasks, ids)
        tasks.forEach(t => { const o = t.id ? cambios.get(t.id) : undefined; if (o !== undefined) t.orden = o })
        acomodada = cambios.size > 0
      }
    }
    if (!cambia && !acomodada) { showToast('Ya estaba en ese lugar'); return }
    const snaps = snapshot([fresh.id])
    patchEpic(fresh.id, { tasks })
    if (msgRec) showToast(msgRec)
    else if (acomodada) undoToast(cambia ? `→ ${col} · acomodada` : 'Acomodada · mismo orden que Roadmap › Prioridad', snaps)
    void ev
  }
  const onCardCancel = () => { boardDragRef.current = null; setBoardDrag(null); setBoardOverCol(null) }

  /* ─── Vista semana: arrastrar tarjetas entre días ─────────────
     Mismo patrón que el tablero, pero la columna destino es un día
     y soltar reprograma la tarea (planTaskToDay), no cambia su estado. */
  const onWeekDown = (ev: React.PointerEvent, key: string, fromDay?: string) => {
    weekDragRef.current = { key, x: ev.clientX, y: ev.clientY, moved: false, fromDay }
    try { (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId) } catch { /* noop */ }
  }
  const onWeekMove = (ev: React.PointerEvent) => {
    const d = weekDragRef.current; if (!d) return
    if (!d.moved) {
      if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6) return
      d.moved = true; setWeekDrag(d.key)
    }
    const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null
    setWeekOverDay((el?.closest('[data-weekday]') as HTMLElement | null)?.dataset.weekday ?? null)
  }
  const onWeekUp = (x: { e: Epica; t: EpicaTask; i: number }) => {
    const d = weekDragRef.current
    weekDragRef.current = null
    const day = weekOverDay
    setWeekDrag(null); setWeekOverDay(null)
    if (!d) return
    if (!d.moved) { setTaskView({ eId: x.e.id, tid: x.t.id! }); return }   // fue un clic
    if (!day) return
    const fromDay = d.fromDay
    // Si arrastraste desde un "Día de trabajo" (aunque coincida con el plan), mueve ESE día
    // (moveDayPlanDay también reubica el plan si coincide). Si no, mueve el plan principal.
    const dp = fromDay ? dayPlanFor(x.t, fromDay) : undefined
    if (dp && fromDay) { if (day !== fromDay) moveDayPlanDay(x.e, x.i, fromDay, day); return }
    if (day !== x.t.plan) planTaskToDay(x.e, x.i, day, { toast: true })
  }
  const onWeekCancel = () => { weekDragRef.current = null; setWeekDrag(null); setWeekOverDay(null) }

  /* ─── Vista multi-semana (sprint): arrastrar tarjetas entre semanas ───
     Soltar en otra semana reprograma la tarea al MISMO día de la semana destino
     (lun→lun, mié→mié…), como mover una historia al siguiente sprint. */
  const onSprintDown = (ev: React.PointerEvent, key: string) => {
    sprintDragRef.current = { key, x: ev.clientX, y: ev.clientY, moved: false }
    try { (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId) } catch { /* noop */ }
  }
  const onSprintMove = (ev: React.PointerEvent) => {
    const d = sprintDragRef.current; if (!d) return
    if (!d.moved) {
      if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6) return
      d.moved = true; setSprintDrag(d.key)
    }
    const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null
    // Un día concreto tiene prioridad (mover a ESE día); si no, la semana (mismo día de la semana)
    setSprintOverDay((el?.closest('[data-sprintday]') as HTMLElement | null)?.dataset.sprintday ?? null)
    setSprintOverCol((el?.closest('[data-weekcol]') as HTMLElement | null)?.dataset.weekcol ?? null)
  }
  const onSprintUp = (x: { e: Epica; t: EpicaTask; i: number }) => {
    const d = sprintDragRef.current
    sprintDragRef.current = null
    const day = sprintOverDay, mon = sprintOverCol
    setSprintDrag(null); setSprintOverCol(null); setSprintOverDay(null)
    if (!d) return
    if (!d.moved) { setTaskView({ eId: x.e.id, tid: x.t.id! }); return }   // fue un clic
    if (!x.t.plan) return
    // Soltaste sobre un día → ese día exacto; sobre la columna → mismo día de esa semana
    let target = day
    if (!target && mon) { const wd = (new Date(x.t.plan + 'T00:00:00').getDay() + 6) % 7; target = addDays(mon, wd) }
    if (target && target !== x.t.plan) planTaskToDay(x.e, x.i, target, { toast: true })
  }
  const onSprintCancel = () => { sprintDragRef.current = null; setSprintDrag(null); setSprintOverCol(null); setSprintOverDay(null) }

  /* Drag por manija (pointer events; mouse + touch con setPointerCapture) */
  const computeDropIndex = (clientY: number) => {
    const rows = Array.from(planListRef.current?.querySelectorAll('[data-plan-row]') || []) as HTMLElement[]
    for (let idx = 0; idx < rows.length; idx++) {
      const r = rows[idx].getBoundingClientRect()
      if (clientY < r.top + r.height / 2) return idx
    }
    return rows.length
  }
  const onGripDown = (ev: React.PointerEvent, key: string) => {
    ev.preventDefault(); ev.stopPropagation()
    dragKeyRef.current = key
    setDraggingKey(key)
    try { (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId) } catch { /* noop */ }
  }
  const onGripMove = (ev: React.PointerEvent) => {
    if (!dragKeyRef.current) return
    // ¿el puntero está sobre un chip de la tira de días? → mover de día (no reordenar)
    const overEl = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null
    const over = overEl?.closest('[data-day]') as HTMLElement | null
    const day = over?.dataset.day ?? null
    setDragOverDay(day)
    setDropIndex(day && day !== viewDate ? null : computeDropIndex(ev.clientY))
  }
  const onGripUp = (ev: React.PointerEvent) => {
    const key = dragKeyRef.current
    if (!key) return
    const day = dragOverDay
    const di = computeDropIndex(ev.clientY)
    dragKeyRef.current = null
    setDraggingKey(null); setDropIndex(null); setDragOverDay(null)
    if (day && day !== viewDate) {
      // La key es `${eId}:${t.id}` (id = UUID), NO un índice. Resolver por keyToTask.
      const f = keyToTask(key)
      if (f) planTaskToDay(f.e, f.i, day, { toast: true })
    } else {
      commitReorder(key, di)
    }
  }
  // pointercancel (el navegador se lleva el puntero) libera el estado del drag SIN confirmar reorden
  const onGripCancel = () => {
    if (!dragKeyRef.current) return
    dragKeyRef.current = null
    setDraggingKey(null); setDropIndex(null); setDragOverDay(null)
  }

  /* ─── Interacciones inline en la destacada ───────────────── */
  // Aplica `mutate` a varias tareas con UN patchEpic por épica, partiendo del estado fresco (epicsRef):
  // un patch por tarea partía de la misma foto de la épica y cada uno pisaba al anterior.
  const patchTasksByEpic = (list: { e: Epica; t: EpicaTask }[], mutate: (t: EpicaTask) => void) => {
    const byE = new Map<string, string[]>()
    list.forEach(x => { if (!x.t.id) return; const a = byE.get(x.e.id) || []; a.push(x.t.id); byE.set(x.e.id, a) })
    byE.forEach((tids, eId) => {
      const fresh = epicsRef.current.find(x => x.id === eId); if (!fresh) return
      const tasks = clone(fresh.tasks)
      tids.forEach(tid => { const t = tasks.find(x => x.id === tid); if (t) mutate(t) })
      patchEpic(eId, { tasks })
    })
  }
  // "Dar seguimiento": la espera lleva mucho y hay que MOVERSE — quita la espera y la pone HOY, activa.
  // Todo en UNA sola escritura (si separara "quitar espera" y "mover a hoy" en dos patch, se pisarían).
  const followUpWaiting = (e: Epica, ti: number) => {
    const tasks = clone(e.tasks)
    const t = tasks[ti]; if (!t) return
    if (t.status === 'Esperando') t.status = 'En curso'
    delete t.planStatusPrev
    if (waitingReady.current || 'waitingFor' in t) t.waitingFor = ''
    const day = todayISO()
    t.plan = day
    if (!t.priority) t.priority = prioFromDue(t.due)
    t.planOrder = maxPlanOrderFor(day) + 1000
    applyPlanStatus(t, day)
    patchEpic(e.id, { tasks })
    if (t.id) { markWaitSince(t.id, false, day); setWaitSince(readWaitSince()) }
    setWaitEditKey(null)
    showToast('Movida a hoy para darle seguimiento')
  }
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
  // Auto-balancear la semana: mueve tareas de días SOBRECARGADOS (> capacidad) a los más ligeros,
  // usando el estimado por día. Solo mueve tareas de un solo día (no las multi-día ya repartidas).
  const balanceWeek = (monday: string) => {
    const days = Array.from({ length: 7 }, (_, k) => addDays(monday, k))
    const CAP = Math.max(60, (dayCapacity || 8) * 60)
    const items = epicsRef.current.flatMap(e => (e.tasks || []).map((t, i) => ({ e, i, t }))
      .filter(x => x.t.status !== ARCHIVED && x.t.status !== 'Terminada' && dayPlansOf(x.t).length === 0 && !!x.t.plan && days.includes(x.t.plan!))
      .map(x => ({ eId: e.id, e: x.e, i: x.i, orig: x.t.plan!, day: x.t.plan!, min: estMinForDay(x.t, x.t.plan!) })))
    const load: Record<string, number> = {}; days.forEach(d => (load[d] = 0)); items.forEach(x => (load[x.day] += x.min))
    let guard = 0
    while (guard++ < 300) {
      const heavy = days.reduce((a, b) => (load[b] > load[a] ? b : a), days[0])
      if (load[heavy] <= CAP) break
      const light = days.reduce((a, b) => (load[b] < load[a] ? b : a), days[0])
      if (light === heavy) break
      const cand = items.filter(x => x.day === heavy).sort((a, b) => a.min - b.min)[0]
      if (!cand || load[light] + cand.min >= load[heavy]) break   // sin candidato o no mejora
      load[heavy] -= cand.min; load[light] += cand.min; cand.day = light
    }
    const moves = items.filter(x => x.day !== x.orig)
    if (moves.length === 0) { showToast('La semana ya está balanceada 👌', false); return }
    // Un patch por ÉPICA (no por día destino): dos moveTasksTo seguidos clonaban la misma foto y se pisaban.
    const byE = new Map<string, typeof moves>()
    moves.forEach(m => { const a = byE.get(m.eId) || []; a.push(m); byE.set(m.eId, a) })
    const base: Record<string, number> = {}
    let n = 0
    byE.forEach((ms, eId) => {
      const fresh = epicsRef.current.find(x => x.id === eId); if (!fresh) return
      const tasks = clone(fresh.tasks)
      ms.forEach(m => {
        const t = tasks[m.i]; if (!t || t.status === 'Terminada') return
        base[m.day] = (base[m.day] ?? maxPlanOrderFor(m.day)) + 1000
        t.plan = m.day; if (!t.priority) t.priority = prioFromDue(t.due); t.planOrder = base[m.day]
        relocateDayPlan(t, m.orig, m.day); applyPlanStatus(t, m.day); n++
      })
      patchEpic(eId, { tasks })
    })
    showToast(`Balanceé la semana · moví ${n} ${n === 1 ? 'tarea' : 'tareas'}`)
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
  /** Edita campos de una subtarea por su id (título, %, nota, links, done). */
  const patchSubtask = (e: Epica, ti: number, sid: string, patch: Partial<EpicaSubtask>) => {
    const fresh = epicsRef.current.find(x => x.id === e.id) || e   // evita pisar cambios concurrentes (debounce)
    const tasks = clone(fresh.tasks); const st = tasks[ti]?.subtasks; if (!st) return
    const si = st.findIndex(x => x.id === sid); if (si < 0) return
    st[si] = { ...st[si], ...patch }
    patchEpic(fresh.id, { tasks })
  }
  // ── "General": épica/tarea catch-all para el trabajo misceláneo del día ─────────
  // Cuando en /tiempo trabajas SIN una tarea de épica (un bloque "General"), aquí puedes
  // convertirlo en una tarea real (con subtareas, nota, etc.) dentro de una épica "General".
  const ensureGeneralTask = async (): Promise<{ eId: string; tid: string } | null> => {
    const list = epicsRef.current.length ? epicsRef.current : epics
    const ge = list.find(e => (e.name || '').trim().toLowerCase() === 'general' && !e.archived)
    if (ge) {
      const gt = ge.tasks.find(t => (t.t || '').trim().toLowerCase() === 'general') || ge.tasks[0]
      if (gt?.id) return { eId: ge.id, tid: gt.id }
      const nt: EpicaTask = { id: uid(), t: 'General', status: 'En curso', due: '', note: '', createdAt: todayISO() }
      await patchEpic(ge.id, { tasks: [...clone(ge.tasks), nt] })
      return { eId: ge.id, tid: nt.id! }
    }
    const tid = uid()
    const payload = {
      name: 'General', color: '#6B7280', description: 'Trabajo general / misceláneo: lo que hiciste fuera de una tarea concreta.',
      status: 'En curso', categoria: null, archived: false, source_table: null, source_sync: null, epic_order: list.length,
      kpis: [], routines: [], tasks: [{ id: tid, t: 'General', status: 'En curso', due: '', note: '', createdAt: todayISO() }], links: [],
    }
    try {
      const r = await fetch('/api/epicas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const j = await r.json(); if (!j.ok) throw new Error(j.error)
      const created = normalize(j.data as Epica)
      setEpics(l => [...l, created])
      const ct = created.tasks.find(t => t.id === tid) || created.tasks[0]
      return ct?.id ? { eId: created.id, tid: ct.id } : null
    } catch { showToast('No se pudo crear General', true); return null }
  }
  // Abre un bloque "General/rutina" del cierre: si el nombre es una rutina, su estadística;
  // si no, la tarea "General" (creándola la primera vez) para describir qué hiciste.
  const openOtherBlock = async (name: string) => {
    const list = epicsRef.current.length ? epicsRef.current : epics
    const key = (name || '').trim().toLowerCase()
    for (const e of list) { const ri = e.routines.findIndex(r => (r.t || '').trim().toLowerCase() === key); if (ri >= 0) { setRoutineStat({ eId: e.id, ri }); return } }
    const g = await ensureGeneralTask(); if (g) setDcPeek(g)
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
  // Estimado de minutos/día de una rutina (se guarda en el jsonb de rutinas, sin migración).
  const setRoutineEstMin = (e: Epica, ri: number, min: number | null) => {
    const routines = clone(e.routines)
    if (!routines[ri]) return
    if (min != null && min > 0) routines[ri].estMin = Math.round(min); else delete routines[ri].estMin
    patchEpic(e.id, { routines })
  }
  // marca/desmarca una rutina en una semana y día concretos (vista semana del enfoque)
  const toggleRoutineWeekDay = (e: Epica, ri: number, monday: string, di: number) => {
    const routines = clone(e.routines)
    const r = routines[ri]
    if (!r.weeks) r.weeks = {}
    const wk = (r.weeks[monday] && r.weeks[monday].length === 7) ? r.weeks[monday] : [false, false, false, false, false, false, false]
    wk[di] = !wk[di]
    r.weeks[monday] = wk
    if (monday === mondayISO(todayISO())) r.days = wk   // mantiene `days` sincronizado con la semana actual
    patchEpic(e.id, { routines })
  }
  // marca/desmarca HOY para una rutina (usado en "Rutinas de hoy" del enfoque), sin depender de routineWeek
  const toggleRoutineToday = (e: Epica, ri: number) => {
    const monday = mondayISO(todayISO())
    const di = (new Date(todayISO() + 'T00:00:00').getDay() + 6) % 7
    const routines = clone(e.routines)
    const r = routines[ri]
    if (!r.weeks) r.weeks = {}
    const wk = (r.weeks[monday] && r.weeks[monday].length === 7) ? r.weeks[monday] : [false, false, false, false, false, false, false]
    wk[di] = !wk[di]
    r.weeks[monday] = wk
    r.days = wk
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


  /* ─── Objetivos: avance rápido y vínculo con tareas ──────── */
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
  /** Alta de tarea SIN abrir el modal, ya colgada de su Feature/Iniciativa. Va por patchEpic, que
   *  diffea contra el estado previo y manda sólo el alta a /api/tareas/sync. Los campos gateados
   *  se omiten (no se ponen en el objeto) para no mandar columnas que aún no existen.
   *  `opts.epicaId` la crea en otra épica (default: la destacada); `opts.plan` la deja planeada ese día;
   *  `opts.due` le pone fecha de entrega; `opts.estMin`, su estimado propio en minutos. */
  const addTaskInline = (featureId: string | null, iniciativaId: string | null, titulo: string, opts?: { epicaId?: string; plan?: string; priority?: Prio; due?: string; estMin?: number; alFallar?: () => void }): string | null => {
    const t = titulo.trim()
    const ep = opts?.epicaId ? epicsRef.current.find(e => e.id === opts.epicaId) : featured
    if (!t || !ep) return null
    const nt: EpicaTask = {
      id: uid(), t, status: 'Por hacer', due: opts?.due || '', note: '', createdAt: todayISO(),
      ...(featuresReady.current && featureId ? { featureId } : {}),
      ...(iniciativaIdReady.current && iniciativaId ? { iniciativaId } : {}),
      ...(estMinReady.current && opts?.estMin ? { estMin: opts.estMin } : {}),
    }
    if (opts?.plan) {
      nt.plan = opts.plan
      nt.priority = opts.priority || 'media'
      nt.planOrder = maxPlanOrderFor(opts.plan) + 1000
      applyPlanStatus(nt, opts.plan)
    }
    patchEpic(ep.id, { tasks: [...clone(ep.tasks), nt] }).then(ok => { if (!ok) opts?.alFallar?.() })
    return nt.id!
  }
  /** Alta desde la captura rápida del Día. Devuelve el aviso para mostrarlo junto al input (en celular
   *  un toast queda tapado por el teclado): dónde quedó, el día si no es el que ves, y si un filtro la oculta. */
  const crearDesdeCaptura = (n: CapturaNueva, alFallar: () => void): NotaCaptura | null => {
    const id = addTaskInline(n.featureId || null, n.iniciativaId || null, n.titulo, { epicaId: n.epicaId, plan: n.plan, priority: n.priority, due: n.due, estMin: n.estMin, alFallar })
    if (!id) return null
    const ep = epicsRef.current.find(e => e.id === n.epicaId)
    const f = featuresReady.current ? ep?.features?.find(x => x.id === n.featureId) : undefined
    const ini = iniciativaIdReady.current ? f?.iniciativas?.find(x => x.id === n.iniciativaId) : undefined
    const otroDia = n.plan !== viewDate ? ` · ${etiquetaFecha(n.plan, today)}` : ''
    // Mismos filtros que la lista del Día (passF/passE/passWork/passFeat): si no los pasa, lo dice en vez de "desaparecer".
    let oculta = ''
    if (n.plan === viewDate) {
      const t: EpicaTask = { id, t: n.titulo, status: 'Por hacer', due: n.due || '', note: '', createdAt: today, plan: n.plan, priority: n.priority || 'media',
        ...(f ? { featureId: f.id } : {}), ...(ini ? { iniciativaId: ini.id } : {}) }
      const dl = daysUntil(t.due)
      const passF = planFilter === 'alta' ? t.priority === 'alta' : planFilter === 'vencidas' ? dl != null && dl < 0 : planFilter === 'avance' ? false : planFilter === 'estancada' ? isStuck(t) : planFilter === 'multidia' ? isMultiDay(t) : planFilter === 'arrastre' ? isCarried(t) : true
      const effEp = dayEpica !== 'todas' && planItems.some(x => x.e.id === dayEpica) ? dayEpica : 'todas'
      const passFeat = (effEp === 'todas' || dayFeature === 'todas' || (dayFeature === 'sin' ? !t.featureId : t.featureId === dayFeature))
        && (dayIniciativa === 'todas' || (dayIniciativa === 'sin' ? !t.iniciativaId : t.iniciativaId === dayIniciativa))
      const PF: Record<string, string> = { alta: 'Alta', vencidas: 'Vencidas', avance: 'Con avance', estancada: 'Estancadas', multidia: 'Varios días', arrastre: 'Anteriores' }
      const WF: Record<string, string> = { plan: 'Se trabajarán', openworked: 'Trabajadas · sin terminar', unworked: 'Sin trabajar' }
      oculta = !passF ? `«${PF[planFilter]}»` : !passWork(t, viewDate) ? `«${WF[workFilter]}»`
        : effEp !== 'todas' && n.epicaId !== effEp ? 'de épica' : !passFeat ? (dayIniciativa !== 'todas' ? 'de iniciativa' : 'de feature') : ''
    }
    return {
      msg: `Creada en ${[ep?.name, f?.t, ini?.nombre].filter(Boolean).join(' › ')}${otroDia}`,
      deshacer: () => {
        const cur = epicsRef.current.find(e => e.id === n.epicaId)
        if (cur?.tasks.some(t => t.id === id)) patchEpic(cur.id, { tasks: cur.tasks.filter(t => t.id !== id) })
      },
      ...(oculta ? { oculta, ver: () => { setPlanFilter('todas'); setWorkFilter(''); setDayEpica('todas'); setDayFeature('todas'); setDayIniciativa('todas') } } : {}),
    }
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
  /** Banda de fechas clave (vista Día): marca un hito como logrado hoy, con Deshacer que restaura
   *  su estado previo tal cual (los undefined viajan como null y limpian la columna). */
  const marcarHitoLogrado = (fc: FechaClave) => {
    const cur = epicsRef.current.find(e => e.id === fc.epicaId)
    const prev = cur ? [...(cur.kpis || []), ...(cur.features || []).flatMap(f => f.kpis || [])].find(k => k.id === fc.id) : undefined
    if (!prev) return
    const hoy = todayISO()
    patchObjetivo(fc.epicaId, fc.id, { hitoEstado: 'logrado', fechaLogrado: hoy, done: true, doneAt: hoy })
    showToast(`⚑ Hito logrado: ${fc.titulo}`, false, {
      label: 'Deshacer',
      fn: () => patchObjetivo(fc.epicaId, fc.id, { hitoEstado: prev.hitoEstado, fechaLogrado: prev.fechaLogrado, done: prev.done, doneAt: prev.doneAt }),
    })
  }
  /** "+ Tarea" de una fecha clave: tarea de preparación planeada para `dia`, colgada de su
   *  feature/iniciativa, y abre su vistazo con el título seleccionado para renombrarla. */
  const crearTareaFechaClave = (fc: FechaClave, dia: string) => {
    const hoy = todayISO()
    // flushSync: el vistazo se monta dentro del mismo toque; sólo así iOS abre el teclado con el focus().
    const tid = flushSync(() => {
      const id = addTaskInline(fc.featureId || null, fc.kind === 'iniciativa' ? fc.id : null, `Preparar: ${fc.titulo}`, { epicaId: fc.epicaId, plan: dia < hoy ? hoy : dia, priority: fc.dias <= 1 ? 'alta' : 'media' })
      if (id) setTaskView({ eId: fc.epicaId, tid: id })
      return id
    })
    if (!tid) return
    const els = document.querySelectorAll<HTMLTextAreaElement>('textarea[aria-label="Título de la tarea"]')
    const el = els[els.length - 1]
    if (el) { el.focus(); el.setSelectionRange(0, el.value.length) }
  }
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
  /* ─── Revisión semanal: arreglos de un toque ─────────────────
     Resuelven la tarea por id contra lo más fresco (epicsRef) y siempre ofrecen Deshacer. */
  const tareaFresca = (eId: string, tid: string) => {
    const e = epicsRef.current.find(x => x.id === eId); if (!e) return null
    const i = (e.tasks || []).findIndex(t => t.id === tid)
    return i < 0 ? null : { e, i }
  }
  /** Planea la tarea a `dia` (mismas reglas que planTaskToDay) o, con '', la deja sin día. */
  const revPlanear = (eId: string, tid: string, dia: string) => {
    const f = tareaFresca(eId, tid); if (!f) return
    const snaps = snapshot([eId])
    const order = dia ? maxPlanOrderFor(dia) + 1000 : 0
    const tasks = clone(f.e.tasks)
    const t = tasks[f.i], prev = t.plan || ''
    if (dia) {
      t.plan = dia
      if (!t.priority) t.priority = prioFromDue(t.due)
      if (prev !== dia || t.planOrder == null) t.planOrder = order
      relocateDayPlan(t, prev, dia)
    } else { delete t.plan; delete t.planOrder }
    applyPlanStatus(t, dia)
    patchEpic(eId, { tasks })
    undoToast(!dia ? 'Quedó sin fecha' : dia === today ? 'Planeada para hoy' : `Movida al ${dateLabel(dia).toLowerCase()}`, snaps)
  }
  const revArchivar = (eId: string, tid: string) => {
    const f = tareaFresca(eId, tid); if (!f) return
    const snaps = snapshot([eId])
    const tasks = clone(f.e.tasks)
    applyTaskStatus(tasks[f.i], ARCHIVED)
    patchEpic(eId, { tasks })
    undoToast('Archivada', snaps)
  }
  const revAsignarFeature = (eId: string, tid: string, fId: string) => {
    const f = tareaFresca(eId, tid); if (!f) return
    const snaps = snapshot([eId])
    setTaskFeature(f.e, f.i, fId)
    if (featuresReady.current) undoToast(`Asignada a «${(f.e.features || []).find(x => x.id === fId)?.t || 'feature'}»`, snaps)
  }
  const revIniEstado = (x: RevIni, estado: Iniciativa['estado']) => {
    const prev = x.ini.estado
    patchIniciativa(x.eId, x.fId, x.ini.id, { estado })
    showToast(estado === 'cerrada' ? `Iniciativa cerrada: ${x.ini.nombre}` : `«${x.ini.nombre}» en curso`, false,
      { label: 'Deshacer', fn: () => patchIniciativa(x.eId, x.fId, x.ini.id, { estado: prev }) })
  }
  const revCerrarFeature = (x: RevFeature) => {
    const prev = x.f.estado
    patchFeature(x.eId, x.f.id, { estado: 'cerrado' })
    showToast(`Feature cerrado: ${x.f.t}`, false, { label: 'Deshacer', fn: () => patchFeature(x.eId, x.f.id, { estado: prev }) })
  }
  const revMeta = (x: RevObjetivo, meta: number) => {
    const { target, done, doneAt } = x.k
    const ep = epicsRef.current.find(e => e.id === x.eId)
    // Si la meta ya se cumple, el sello va en este patch: si no, el efecto de "cumplidos" pisa este toast y su Deshacer.
    const cumple = !!ep && milestoneDone({ ...x.k, target: meta }, ep)
    patchObjetivo(x.eId, x.k.id, cumple ? { target: meta, done: true, doneAt: todayISO() } : { target: meta })
    showToast(`Meta de «${x.k.t}»: ${meta}${x.unidad ? ' ' + x.unidad : ''}${cumple ? ' · ya cumplida ✦' : ''}`, false,
      { label: 'Deshacer', fn: () => patchObjetivo(x.eId, x.k.id, cumple ? { target, done, doneAt } : { target }) })
  }
  /** Fin de la revisión (también al saltar al Ajuste): la registra y da la semana por cerrada. */
  const terminarRevision = (mon: string) => {
    guardarRevision(mon)
    markWeekClosed(mon, true)
    celebrateClose()
    setWeekCloseOpen(false)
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
  /** Chips para FILTRAR por Feature (Backlog/Enfoque) — a diferencia de renderFeatureChips (que
   *  asigna), sólo tiene sentido acotado a UNA épica (los Features viven dentro de una). Devuelve
   *  sólo el CONTENIDO (sin contenedor): featureFilterRow / featureFilterInline deciden el wrapper
   *  según si la vista necesita una fila propia (backlog) o una continuación inline de la fila de
   *  filtros que ya está abierta (semana/3sem/calendario/timeline/resumen/día). */
  const featureFilterChipsInner = (epicaId: string, value: string, onChange: (v: string) => void) => {
    const feats = activeEpics.find(e => e.id === epicaId)?.features || []
    if (feats.length === 0) return null
    const chip = (on: boolean): CSSProperties => ({ cursor: 'pointer', borderRadius: 99, padding: '4px 11px', fontSize: 11, fontWeight: 700, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.55)' })
    return (
      <>
        <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>Feature</span>
        <button onClick={() => onChange('todas')} style={chip(value === 'todas')}>Todos</button>
        {feats.map(f => {
          const on = value === f.id; const fc = f.color || '#5B6B86'
          return (
            <button key={f.id} onClick={() => onChange(on ? 'todas' : f.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 700, border: on ? `1.5px solid ${fc}` : '1px solid rgba(15,35,64,0.12)', background: on ? hexA(fc, 0.12) : '#fff', color: on ? fc : 'rgba(20,35,61,0.6)' }}>
              <span style={{ width: 7, height: 7, borderRadius: 99, background: fc, flexShrink: 0 }} />{f.t}
            </button>
          )
        })}
        <button onClick={() => onChange(value === 'sin' ? 'todas' : 'sin')} style={chip(value === 'sin')}>Sin feature</button>
      </>
    )
  }
  /** Fila propia (con su propio padding) — para vistas donde el filtro de Feature vive solo en su
   *  línea (Backlog). */
  const renderFeatureFilterChips = (epicaId: string, value: string, onChange: (v: string) => void) => {
    const inner = featureFilterChipsInner(epicaId, value, onChange)
    if (!inner) return null
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 17px 10px', flexWrap: 'wrap' }}>
        {inner}
      </div>
    )
  }
  /** Continuación INLINE — para vistas donde el filtro de Feature debe sumarse a una fila de
   *  filtros que ya está abierta (semana/3sem/calendario/timeline/resumen/día), sin padding propio
   *  ni forzar salto de línea. */
  const renderFeatureFilterChipsInline = (epicaId: string, value: string, onChange: (v: string) => void) => {
    const inner = featureFilterChipsInner(epicaId, value, onChange)
    if (!inner) return null
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        {inner}
      </span>
    )
  }

  /** Filtro de Iniciativa: un nivel más de cascada, DENTRO de un Feature ya elegido (sin Feature
   *  no hay Iniciativa que ofrecer). Mismo molde inner/row/inline que Feature arriba. */
  const iniciativaFilterChipsInner = (epicaId: string, featureId: string, value: string, onChange: (v: string) => void) => {
    if (featureId === 'todas' || featureId === 'sin') return null
    const inis = (activeEpics.find(e => e.id === epicaId)?.features || []).find(f => f.id === featureId)?.iniciativas || []
    if (inis.length === 0) return null
    const chip = (on: boolean): CSSProperties => ({ cursor: 'pointer', borderRadius: 99, padding: '4px 11px', fontSize: 11, fontWeight: 700, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.55)' })
    return (
      <>
        <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>Iniciativa</span>
        <button onClick={() => onChange('todas')} style={chip(value === 'todas')}>Todas</button>
        {inis.map(ini => {
          const on = value === ini.id
          const fp = faltaPasoMap.get(ini.id)
          const sinPaso = !!fp && !fp.bloqueadaPor
          return (
            <button key={ini.id} onClick={() => onChange(on ? 'todas' : ini.id)} title={sinPaso ? 'Sin siguiente paso' : fp?.bloqueadaPor ? `Bloqueada · espera «${fp.bloqueadaPor.nombre}»` : undefined}
              style={{ ...chip(on), ...(sinPaso ? { display: 'inline-flex', alignItems: 'center', gap: 5 } : null) }}>
              {sinPaso && <MarcaSinPaso />}{ini.nombre}
            </button>
          )
        })}
        <button onClick={() => onChange(value === 'sin' ? 'todas' : 'sin')} style={chip(value === 'sin')}>Sin iniciativa</button>
      </>
    )
  }
  /** Fila propia (con su propio padding) — para vistas donde el filtro de Iniciativa vive solo en
   *  su línea (Backlog). */
  const renderIniciativaFilterChips = (epicaId: string, featureId: string, value: string, onChange: (v: string) => void) => {
    const inner = iniciativaFilterChipsInner(epicaId, featureId, value, onChange)
    if (!inner) return null
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 17px 10px', flexWrap: 'wrap' }}>
        {inner}
      </div>
    )
  }
  /** Continuación INLINE — para vistas donde el filtro de Iniciativa debe sumarse a una fila de
   *  filtros que ya está abierta (Semana/Ajuste/3sem/Calendario/Timeline/Resumen/Enfoque de hoy,
   *  vía renderEpicaChips), sin padding propio ni forzar salto de línea. */
  const renderIniciativaFilterChipsInline = (epicaId: string, featureId: string, value: string, onChange: (v: string) => void) => {
    const inner = iniciativaFilterChipsInner(epicaId, featureId, value, onChange)
    if (!inner) return null
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        {inner}
      </span>
    )
  }

  const toggleArchive = (e: Epica) => {
    patchEpic(e.id, { archived: !e.archived })
    showToast(e.archived ? 'Épica reactivada' : 'Épica archivada')
  }
  // Edición inline de campos simples de una épica (tabla de épicas)
  const patchEpicField = (id: string, changes: Partial<Epica>) => patchEpic(id, changes)
  // Mueve una épica arriba/abajo en la tabla, reasignando epic_order 10,20,30…
  const reorderEpicList = (ordered: Epica[], from: number, dir: 'up' | 'down') => {
    const to = dir === 'up' ? from - 1 : from + 1
    if (to < 0 || to >= ordered.length) return
    const arr = [...ordered]
    const [m] = arr.splice(from, 1)
    arr.splice(to, 0, m)
    arr.forEach((e, pos) => { const o = pos * 10; if (e.epic_order !== o) patchEpic(e.id, { epic_order: o }) })
  }
  /* ─── Popup de edición por tarea ─────────────────────────── */
  /** `seed` prellena el borrador de una tarea nueva (p. ej. el día del plan
   *  desde el que se creó), para no tener que elegirlo a mano. */
  // ── Borrador del editor: si cierras por error una edición SIN guardar, se conserva
  // lo que estabas escribiendo (por tarea, en memoria + localStorage). Al reabrir
  // "Editar" se restaura para no empezar de cero. Al guardar/eliminar se descarta. ──
  useEffect(() => { try { const r = localStorage.getItem(DRAFT_CACHE_KEY); if (r) draftCacheRef.current = JSON.parse(r) } catch { /* noop */ } }, [])
  const baselineDraft = (epicId: string, tid: string): EpicaTask | null => {
    const f = findTask(epicId, tid)
    return f ? { ...clone(f.t), links: f.t.links || [] } : null
  }
  openTaskEditRef.current = (epicId, tid) => openTaskEdit(epicId, tid)
  /** Épica destino por defecto al crear una tarea: si estás filtrando por una épica
   *  (en el backlog), esa; si no, la épica que tienes destacada. */
  const defaultEpicId = () => (backlogFEpica !== 'todas' ? backlogFEpica : (featured?.id || activeEpics[0]?.id))
  /** Feature e iniciativa que la tarea nueva hereda del filtro que estás viendo, para que nazca
   *  «dentro» de ese ambiente (y no desaparezca al guardarla por no pasar el filtro). Sólo si el
   *  filtro apunta a un feature/iniciativa concreto que de verdad existe en esa épica; «Todos» y
   *  «Sin feature» no heredan nada. */
  const ubicacionDeFiltro = (epicId: string, feat: string, ini: string): Partial<EpicaTask> => {
    const f = (activeEpics.find(e => e.id === epicId)?.features || []).find(x => x.id === feat)
    if (!f) return {}
    const i = (f.iniciativas || []).find(x => x.id === ini)
    return { featureId: f.id, ...(i ? { iniciativaId: i.id } : {}) }
  }
  /** Alta desde el Backlog: épica, feature e iniciativa del filtro del backlog. */
  const newTaskFromBacklog = (seed?: Partial<EpicaTask>) => {
    const target = defaultEpicId()
    if (!target) { showToast('Crea una épica primero', true); return }
    const ubic = target === backlogFEpica ? ubicacionDeFiltro(target, backlogFFeature, backlogFIniciativa) : {}
    openTaskEdit(target, null, { ...ubic, ...seed })
  }
  /** Crea una tarea ya planeada para el día que estás viendo en el enfoque. */
  const newTaskForDay = (day: string) => {
    // Si hay un filtro de épica activo en la vista actual, la nueva tarea nace en esa
    // épica (día → dayEpica; semana/sprint/mes → weekEpica). Si no, la épica por defecto.
    const filterEpic = planMode === 'dia' ? dayEpica : weekEpica
    const preferred = (filterEpic && filterEpic !== 'todas' && activeEpics.some(e => e.id === filterEpic)) ? filterEpic : null
    const target = preferred || defaultEpicId()
    if (!target) { showToast('Crea una épica primero', true); return }
    // …y también su feature/iniciativa filtrados (día → dayFeature; semana/sprint/mes → weekFeature).
    const ubic = preferred
      ? (planMode === 'dia' ? ubicacionDeFiltro(preferred, dayFeature, dayIniciativa) : ubicacionDeFiltro(preferred, weekFeature, weekIniciativa))
      : (target === backlogFEpica ? ubicacionDeFiltro(target, backlogFFeature, backlogFIniciativa) : {})
    openTaskEdit(target, null, { ...ubic, plan: day })
  }
  const closeTaskEdit = (opts?: { discard?: boolean }) => {
    const cur = taskEdit
    if (cur && cur.tid) {
      const key = `${cur.epicId}:${cur.tid}`
      if (opts && opts.discard === true) {
        delete draftCacheRef.current[key]   // se guardó/eliminó: descartar borrador
      } else {
        // Cierre "accidental": si hay cambios sin guardar EN CAMPOS DEL EDITOR, se conserva el
        // borrador. Compara sólo esos campos (no updatedAt/progressLog/comentarios/remindAt, que
        // cambian por sync o por la sesión de foco aunque no hayas editado → borrador espurio).
        const base = baselineDraft(cur.epicId, cur.tid)
        if (base && editorSlice(taskDraft) !== editorSlice(base)) draftCacheRef.current[key] = { draft: taskDraft, target: taskEditTarget }
        else delete draftCacheRef.current[key]
      }
      persistDrafts()
    }
    setTaskEdit(null)
  }
  const saveTask = () => {
    if (!taskEdit) return
    const e = epics.find(x => x.id === taskEdit.epicId); if (!e) { closeTaskEdit({ discard: true }); return }
    // Índice actual resuelto por id: nunca apunta a otra tarea aunque el array haya cambiado
    const cur = taskEdit.tid ? findTask(taskEdit.epicId, taskEdit.tid) : null
    const curIdx = cur?.i ?? null
    // Preserva campos del plan (plan/priority/planOrder/planPrev) al reescribir la tarea
    const orig: Partial<EpicaTask> = cur?.t || {}
    // ¿El EDITOR tocó este campo (vs cómo estaba al abrir)? Si NO, conserva el valor FRESCO de `orig`
    // (que ya trae los cambios hechos en paralelo desde el Modo foco). Evita pisar subtareas/links/
    // avance que marcaste en el overlay mientras el editor estaba abierto.
    const openSnap = editOpenSnapshotRef.current
    const draftChanged = (k: keyof EpicaTask) => !openSnap || JSON.stringify(taskDraft[k] ?? null) !== JSON.stringify(openSnap[k] ?? null)
    const links = draftChanged('links')
      ? (taskDraft.links || []).map(l => ({ label: (l.label || '').trim(), url: (l.url || '').trim() })).filter(l => l.label || l.url)
      : ((orig.links as EpicaTaskLink[] | undefined) || [])
    const t: EpicaTask = { ...orig, t: (taskDraft.t || '').trim(), status: orig.status || 'Por hacer', due: taskDraft.due || '', note: sanitizeHtml(taskDraft.note), links }
    // status/doneAt: sólo desde el borrador si el EDITOR los tocó; si no, conserva los frescos de
    // `orig` (el Modo foco pudo completar la tarea mientras el editor estaba abierto → no la revivas).
    if (draftChanged('status')) {
      t.status = taskDraft.status || 'Por hacer'
      if (t.status === 'Terminada') t.doneAt = taskDraft.doneAt || todayISO()
      else delete t.doneAt   // evita arrastrar una fecha de terminación obsoleta
    }
    // "En espera / Por revisar": el QUÉ esperas (waitingFor) vive sólo cuando el estado final es
    // 'Esperando'; en cualquier otro estado se limpia. Además registra "esperando desde" (seguimiento).
    if (t.status === 'Esperando') { if (waitingReady.current) t.waitingFor = taskDraft.waitingFor || '' }
    else if (waitingReady.current || 'waitingFor' in t) t.waitingFor = ''
    if (t.id && (orig.status === 'Esperando') !== (t.status === 'Esperando')) { markWaitSince(t.id, t.status === 'Esperando', todayISO()); setWaitSince(readWaitSince()) }
    // Resumen (sólo si la columna existe): se toma del borrador; '' limpia el campo (→ null).
    if (resumenReady.current) t.resumen = (taskDraft.resumen || '').trim()
    if (!t.t) { closeTaskEdit(); return }
    // Prioridad, dificultad y día del plan editados desde el modal
    if (taskDraft.priority) t.priority = taskDraft.priority; else delete t.priority
    if (taskDraft.difficulty) t.difficulty = taskDraft.difficulty; else delete t.difficulty
    // Sin el gate confirmado (carga inicial pendiente o fallida) estos campos no se tocan: `t` ya trae los de `orig`.
    // Feature: igual que waitingFor, '' (no delete) para que si lo quitas SÍ se limpie la columna.
    if (featuresReady.current) t.featureId = taskDraft.featureId || ''
    // Persona: mismo patrón — '' (no delete) para que si la quitas SÍ se limpie la columna.
    if (personaReady.current) { t.personaId = taskDraft.personaId || ''; t.personaNombre = taskDraft.personaId ? (taskDraft.personaNombre || '') : '' }
    // Depende de: mismo patrón.
    if (blockedByReady.current) t.blockedByTaskId = taskDraft.blockedByTaskId || ''
    // Iniciativa (dentro del Feature) + Responsable: mismo patrón gateado (misma migración, epicas-21).
    if (iniciativaIdReady.current) { t.iniciativaId = taskDraft.iniciativaId || ''; t.responsable = taskDraft.responsable || '' }
    const newPlan = (taskDraft.plan || '').trim()
    if (newPlan) {
      if (orig.plan !== newPlan || t.planOrder == null) t.planOrder = maxPlanOrderFor(newPlan) + 1000  // al final de ese día
      t.plan = newPlan
      if (!t.priority) t.priority = prioFromDue(t.due)
    } else { delete t.plan; delete t.planOrder }   // se despega del plan (conserva priority por si se re-planea)
    if (t.status !== 'Terminada') applyPlanStatus(t, newPlan)   // plan de hoy ⇒ En curso
    // Subtareas: sólo reescribe desde el borrador si el editor las tocó; si no, conserva las frescas
    // (con lo que hayas marcado en el Modo foco). PRESERVA id/progress/note/links de cada subtarea.
    if (draftChanged('subtasks')) {
      const subs = (taskDraft.subtasks || []).map(s => ({ ...s, t: (s.t || '').trim(), done: !!s.done })).filter(s => s.t)
      if (subs.length) t.subtasks = subs; else delete t.subtasks
    }   // else: t.subtasks ya viene de orig (fresco)
    // Avance: igual, sólo si el editor lo cambió.
    if (draftChanged('progress')) {
      if (typeof taskDraft.progress === 'number' && taskDraft.progress > 0) t.progress = Math.max(0, Math.min(100, taskDraft.progress)); else delete t.progress
      if ((orig.progress ?? 0) !== (t.progress ?? 0)) upsertProgressPct(t, t.progress ?? 0)   // registra el cambio de avance de hoy
    }
    // Recurrencia: se guarda sólo si sigue activa, y `hasta` sólo si hay recurrencia
    if (taskDraft.repeat) {
      t.repeat = { every: Math.max(1, Math.round(taskDraft.repeat.every || 1)), unit: taskDraft.repeat.unit }
      if (taskDraft.repeatUntil) t.repeatUntil = taskDraft.repeatUntil; else delete t.repeatUntil
    } else { delete t.repeat; delete t.repeatUntil }
    // Marcar "Terminada" en el editor una tarea recurrente = REPROGRAMAR la serie (no terminarla).
    // Va después del plan para ganarle: applyComplete fija plan=siguiente ocurrencia + estado de reposo.
    let recurMsg: string | null = null
    if (draftChanged('status') && t.repeat && taskDraft.status === 'Terminada' && orig.status !== 'Terminada') {
      t.status = 'Por hacer'; delete t.doneAt
      recurMsg = applyComplete(t)
    }
    if (curIdx == null) { t.id = t.id || uid(); if (!t.createdAt) t.createdAt = todayISO() }   // alta

    // Épica destino: puede diferir de la de origen si la cambiaste en el editor.
    const target = epics.find(x => x.id === taskEditTarget) || e
    const moved = curIdx != null && target.id !== e.id
    // Si se movió de épica, el Feature (si tenía) es de la ÉPICA VIEJA — no existe en la nueva.
    if ((moved || curIdx == null) && t.featureId && !(target.features || []).some(f => f.id === t.featureId)) t.featureId = ''
    // Misma razón: la Iniciativa vive dentro de un Feature de la épica vieja.
    if ((moved || curIdx == null) && t.iniciativaId && !(target.features || []).some(f => f.id === t.featureId && (f.iniciativas || []).some(ini => ini.id === t.iniciativaId))) t.iniciativaId = ''

    if (curIdx == null) {
      const tasks = clone(target.tasks); tasks.push(t)
      patchEpic(target.id, { tasks })
    } else if (moved) {
      // Cambiar de épica es sacar de un array y meter en otro: dos patches.
      const fromTasks = clone(e.tasks).filter((_, idx) => idx !== curIdx)
      const toTasks = clone(target.tasks); toTasks.push(t)
      patchEpic(e.id, { tasks: fromTasks }, { moved: [t.id] })
      patchEpic(target.id, { tasks: toTasks }).then(ok => { if (!ok) loadEpics() })
      setFeaturedId(target.id)   // para que no "desaparezca" de la vista
    } else {
      const tasks = clone(e.tasks)
      tasks[curIdx] = t
      patchEpic(e.id, { tasks })
    }
    closeTaskEdit({ discard: true })
    if (t.id) setTaskView({ eId: target.id, tid: t.id })   // tras guardar, abre el detalle de la tarea (no cierra en seco)
    if (moved) showToast(`Movida a ${target.name}`)
    else if (recurMsg) showToast(recurMsg)   // recurrencia reprogramada (gana sobre "planeada para…")
    else if (newPlan && newPlan !== viewDate && orig.plan !== newPlan) {
      showToast(`Planeada para ${relLong(newPlan).toLowerCase()}`, false, { label: 'Ver', fn: () => setViewDate(newPlan) })
    }
  }
  const deleteTask = () => {
    if (!taskEdit?.tid) { closeTaskEdit({ discard: true }); return }
    const found = findTask(taskEdit.epicId, taskEdit.tid)
    if (!found) { closeTaskEdit({ discard: true }); return }
    const { e, t, i: idx } = found
    if (!window.confirm(`¿Eliminar "${t.t}"? No se puede deshacer.`)) return
    const snap = clone(e.tasks)
    const tasks = snap.filter((_, i) => i !== idx)
    patchEpic(e.id, { tasks })
    // Con ids estables los índices ya no se invalidan: sólo limpiamos la selección
    // de la tarea borrada y ofrecemos deshacer.
    const k = planKey(e.id, t)
    setBacklogSel(prev => { if (!prev.has(k)) return prev; const n = new Set(prev); n.delete(k); return n })
    setPlanSel(prev => { if (!prev.has(k)) return prev; const n = new Set(prev); n.delete(k); return n })
    closeTaskEdit({ discard: true })
    showToast('Tarea eliminada', false, { label: 'Deshacer', fn: () => patchEpic(e.id, { tasks: snap }) })
  }

  /* ─── Modal ──────────────────────────────────────────────── */
  // Sesión del editor de épica. `snap` = la épica tal como estaba al abrir (null si es nueva): Guardar
  // manda sólo lo que el editor cambió respecto a ella, aplicado sobre el estado actual.
  // `previas`/`fallidos` (sólo épica nueva): ids que ya existían y nombres de intentos que fallaron, para no duplicar al reintentar.
  const edSessionRef = useRef<{ snap: EpicDraft | null; previas?: string[]; fallidos?: string[] } | null>(null)
  const edSavingRef = useRef(false)
  const [edSaving, setEdSaving] = useState(false)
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
  const openEdit = (id: string, inline = false) => {
    const e = epics.find(x => x.id === id); if (!e) return
    const draft = clone(normalize(e)) as EpicDraft
    edSessionRef.current = { snap: clone(draft) }
    // Las rutinas no tienen id: `_o` recuerda su índice original para mezclarlas al guardar.
    draft.routines = draft.routines.map((r, i) => ({ ...r, _o: i }) as EpicaRoutine)
    setEditMode('edit'); setEditing(draft); setEditInline(inline)
  }
  const closeEdit = () => { setEditing(null); setEditMode(null); setEditInline(false); setEdTasksOpen(false); setEdTaskRow(null) }
  const patchDraft = (fn: (d: EpicDraft) => EpicDraft) => setEditing(d => (d ? fn(clone(d)) : d))

  async function save() {
    if (!editing || edSavingRef.current) return
    const ses = edSessionRef.current
    const src = editing
    // Misma normalización para el borrador y para la foto: así compararlos no da diferencias falsas.
    const prep = (x: EpicDraft): EpicDraft => {
      x.name = (x.name || '').trim() || 'Nueva épica'
      x.kpis = (x.kpis || []).map(normalizeMilestone).filter(k => (k.t || '').trim())
      x.links = (x.links || []).filter(l => (l.l || '').trim() || (l.url || '').trim())
      x.links.forEach(l => { if (!l.type) l.type = 'Otro' })
      if (!x.links.some(l => l.primary) && x.links.length) x.links[0].primary = true
      x.features = (x.features || [])
        .map(f => ({
          ...f, t: (f.t || '').trim(), kpis: (f.kpis || []).map(normalizeMilestone).filter(k => (k.t || '').trim()),
          iniciativas: (f.iniciativas || []).map(ini => ({ ...ini, nombre: (ini.nombre || '').trim() })).filter(ini => ini.nombre),
        }))
        .filter(f => f.t)
      return x
    }
    const campos = (x: EpicDraft) => ({
      name: x.name, color: x.color, description: sanitizeHtml(x.description) || null, status: x.status,
      categoria: (x.categoria || '').trim() || null, archived: !!x.archived,
      source_table: x.source_table || null, source_sync: x.source_sync || null, epic_order: x.epic_order, links: x.links,
    })
    const d = prep(clone(src))
    // El editor se cierra sólo cuando el servidor confirma; si falla, queda abierto con lo escrito.
    const cerrar = () => { if (edSessionRef.current === ses) closeEdit() }
    edSavingRef.current = true; setEdSaving(true)
    try {
      if (editMode === 'new') {
        const routines = (d.routines || []).filter(r => (r.t || '').trim()).map(r => ({ t: r.t, days: r.days || [false, false, false, false, false, false, false], weeks: (r.weeks && typeof r.weeks === 'object') ? r.weeks : {} }))
        const tasks = (d.tasks || []).filter(t => (t.t || '').trim()).map((t, idx) => {
          const st = t.status || 'Por hacer'
          const out: EpicaTask = { ...t, id: t.id || uid(), ...(ordenReady.current ? { orden: idx * 10 } : {}), t: t.t, status: st, due: t.due || '', note: sanitizeHtml(t.note), links: t.links || [] }
          if (st === 'Terminada') out.doneAt = t.doneAt || todayISO()
          else delete out.doneAt   // evita arrastrar una fecha de terminación obsoleta
          return out
        })
        const payload = { ...campos(d), kpis: d.kpis, routines, tasks, features: d.features }
        const listo = (created: Epica, msg: string) => {
          setEpics(list => (list.some(e => e.id === created.id) ? list : [...list, created]))
          cerrar()
          // Bug "no se ve la épica nueva": si había un filtro de estado o categoría activo
          // que no coincidía con la recién creada, quedaba oculta. Se limpian los filtros
          // y se destaca para que siempre aparezca.
          setEstadoFilter('activas'); setCatFilter('todas')
          setFeaturedId(created.id)
          showToast(msg)
        }
        if (ses) ses.previas ??= epicsRef.current.map(e => e.id)
        // El alta NO es idempotente (inserta con id nuevo): si un intento anterior falló, pudo haber
        // entrado sin que llegara la respuesta. Antes de reintentar se busca, para no duplicarla.
        if (ses?.fallidos?.length) {
          let ya: Epica | undefined
          try {
            const j = await (await fetch('/api/epicas')).json()
            if (!j.ok || !Array.isArray(j.data)) throw new Error()
            ya = (j.data as Epica[]).find(e => !ses.previas!.includes(e.id) && ses.fallidos!.includes(e.name))
          } catch { showToast('Sin conexión · tu borrador sigue abierto', true); return }
          if (ya) {
            const e = normalize(ya)
            if (e.tasks.length >= tasks.length && (e.kpis || []).length >= payload.kpis.length && (e.features || []).length >= (payload.features || []).length) listo(e, 'La épica sí se había creado')
            else { setEpics(list => (list.some(x => x.id === e.id) ? list : [...list, e])); showToast(`«${e.name}» ya se creó, pero incompleta · pásale a mano lo que falte de este borrador`, true) }
            return
          }
        }
        try {
          const r = await fetch('/api/epicas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
          const j = await r.json()
          if (!j.ok) throw new Error(j.error)
          listo(normalize(j.data as Epica), 'Épica creada')
        } catch {
          if (ses) (ses.fallidos ??= []).push(payload.name)
          showToast('No se pudo crear · tu borrador sigue abierto', true)
        }
        return
      }
      if (!d.id) return
      const id = d.id
      const cur = epicsRef.current.find(e => e.id === id)
      if (!cur) { closeEdit(); showToast('Esa épica ya no existe', true); return }
      // Foto al abrir: Guardar manda SÓLO lo que el editor cambió respecto a ella, aplicado sobre el
      // estado ACTUAL. Antes mandaba la foto completa y borraba/revertía lo hecho mientras estaba abierto.
      const base = prep(clone(ses?.snap || (normalize(cur) as EpicDraft)))
      const changes = cambios(campos(base), campos(d)) as Partial<Epica>

      // Rutinas: sólo si el editor agregó, quitó o renombró; las existentes conservan lo vivo (días marcados, estMin).
      const origen = (r: EpicaRoutine) => (r as EpicaRoutine & { _o?: number })._o
      const dR = (d.routines || []).filter(r => (r.t || '').trim())
      const sR = base.routines || []
      if (dR.length !== sR.length || dR.some((r, i) => origen(r) !== i || r.t !== sR[i].t)) {
        const curR = cur.routines || []
        const fiable = curR.length === sR.length   // sólo este editor agrega/quita rutinas
        changes.routines = dR.map(r => {
          const o = origen(r), c = o != null && fiable ? curR[o] : undefined
          if (c) return { ...c, t: r.t }
          return { t: r.t, days: r.days || [false, false, false, false, false, false, false], weeks: (r.weeks && typeof r.weeks === 'object') ? r.weeks : {}, ...(typeof r.estMin === 'number' ? { estMin: r.estMin } : {}) }
        })
      }

      // Tareas: el editor sólo maneja título, estado, entrega, nota y Feature (más altas, bajas y orden).
      const edCampos = (t: EpicaTask) => ({ t: t.t, status: t.status || 'Por hacer', due: t.due || '', note: sanitizeHtml(t.note), featureId: t.featureId || '' })
      const sT = new Map(base.tasks.filter(t => t.id).map(t => [t.id!, t]))
      const dT = (d.tasks || []).filter(t => (t.t || '').trim()).map(t => (t.id ? t : { ...t, id: uid() }))
      const dIds = new Set(dT.map(t => t.id!))
      // Bajas: sólo las que estaban al abrir y el editor quitó; las creadas mientras tanto se quedan.
      let tasks = clone(cur.tasks).filter(t => !(t.id && sT.has(t.id) && !dIds.has(t.id)))
      for (const dt of dT) {
        const a = edCampos(dt), s = sT.get(dt.id!), b = s ? edCampos(s) : null
        const c = tasks.find(t => t.id === dt.id)
        if (!c) {
          if (s) continue   // la borraron o la movieron de épica mientras tanto: no se revive
          const nt: EpicaTask = { ...dt, ...a, links: dt.links || [] }
          if (!a.featureId) delete nt.featureId
          if (nt.status === 'Terminada') nt.doneAt = dt.doneAt || todayISO(); else delete nt.doneAt
          tasks.push(nt)
          continue
        }
        if (!b || a.t !== b.t) c.t = a.t
        if (!b || a.due !== b.due) c.due = a.due
        if (!b || a.note !== b.note) c.note = a.note
        if ((!b || a.featureId !== b.featureId) && (a.featureId || 'featureId' in c)) c.featureId = a.featureId
        if (!b || a.status !== b.status) { c.status = a.status; if (a.status === 'Terminada') c.doneAt = c.doneAt || todayISO(); else delete c.doneAt }
      }
      // `orden` sólo se renumera si el editor reordenó (↑/↓), altas incluidas; si no, altas y creadas mientras tanto van al final.
      const antes = [...base.tasks.map(t => t.id).filter(x => x && dIds.has(x)), ...dT.map(t => t.id).filter(x => !sT.has(x!))]
      const ahora = dT.map(t => t.id)
      if (antes.join() !== ahora.join()) {
        const pos = new Map(dT.map((t, k) => [t.id, k]))
        tasks = [...tasks.filter(t => pos.has(t.id)).sort((x, y) => pos.get(x.id)! - pos.get(y.id)!), ...tasks.filter(t => !pos.has(t.id))]
        if (ordenReady.current) tasks.forEach((t, k) => { t.orden = k * 10 })
      }
      if (JSON.stringify(tasks) !== JSON.stringify(cur.tasks)) changes.tasks = tasks

      const conEpica = Object.keys(changes).length > 0
      // Espera el resultado: antes se anunciaba "guardado" antes de saber si el PATCH
      // había fallado, y el usuario veía un éxito falso seguido del error real.
      const [epicOk, sync] = await Promise.all([
        conEpica ? patchEpic(id, changes) : Promise.resolve(true),
        syncFeaturesAndObjetivos(id, base, { kpis: d.kpis, features: d.features || [] }),
      ])
      const hecho = sync.applied
      if (JSON.stringify(hecho.kpis) !== JSON.stringify(base.kpis) || JSON.stringify(hecho.features) !== JSON.stringify(base.features)) {
        setEpics(list => list.map(e => (e.id !== id ? e : {
          ...e,
          kpis: mergeById(e.kpis || [], base.kpis, hecho.kpis),
          features: mergeById(e.features || [], base.features || [], hecho.features, ['kpis', 'iniciativas']),
        })))
      }
      if (ses?.snap) {
        // Si la parte de la épica entró, la foto avanza a lo enviado: el reintento manda sólo lo nuevo
        // (incluido regresar un campo a como estaba al abrir) y no re-aplica lo del primer intento.
        ses.snap = epicOk
          ? { ...d, routines: changes.routines ?? base.routines, tasks: dT, kpis: hecho.kpis, features: hecho.features }
          : { ...ses.snap, kpis: hecho.kpis, features: hecho.features }
        if (epicOk && changes.routines && edSessionRef.current === ses) {
          // `_o` del borrador pasa a apuntar a la foto nueva (la i-ésima rutina con nombre ↔ changes.routines[i]).
          const porPos: (number | undefined)[] = []; let k = 0
          for (const r of src.routines) porPos.push((r.t || '').trim() ? k++ : undefined)
          const porO = new Map<number, number>()
          dR.forEach((r, i) => { const o = origen(r); if (o != null) porO.set(o, i) })
          setEditing(x => x && {
            ...x,
            routines: x.routines.map((r, j) => {
              const o = origen(r)
              return { ...r, _o: x.routines.length === src.routines.length ? porPos[j] : (o != null ? porO.get(o) : undefined) } as EpicaRoutine
            }),
          })
        }
      }
      if (epicOk && sync.ok) { cerrar(); showToast('Cambios guardados') }
      else if (epicOk) showToast('Se guardó la épica, pero algo de Features/Objetivos no — tu borrador sigue abierto, intenta de nuevo', true)
      else showToast('No se pudo guardar · tu borrador sigue abierto', true)
    } finally {
      edSavingRef.current = false; setEdSaving(false)
    }
  }

  async function deleteEpic() {
    if (!editing?.id) { closeEdit(); return }
    const id = editing.id
    const prev = epics
    const next = epics.filter(e => e.id !== id)
    setEpics(next)
    setFeaturedId(cur => (cur === id ? (next[0]?.id ?? null) : cur))
    closeEdit()
    try {
      const r = await fetch(`/api/epicas/${id}`, { method: 'DELETE' })
      const j = await r.json()
      if (!j.ok) throw new Error(j.error)
      showToast('Épica eliminada')
    } catch {
      setEpics(prev)
      showToast('No se pudo eliminar', true)
    }
  }
  // Listas vivas de la Revisión semanal; memo (tras UNIT_OPTS) porque con foco activo se re-renderiza cada segundo.
  const revListas = useMemo(() => {
    if (!weekCloseOpen) return null
    const fila = (e: Epica, t: EpicaTask): RevTarea => ({ eId: e.id, eName: e.name, color: e.color, t })
    const prioN = (t: EpicaTask) => PRIO_RANK[(t.priority || 'media') as Prio] ?? 1
    const arrastre = weekSummary.committed.filter(x => x.t.id).map(x => fila(x.e, x.t))
    const estancadas = activeEpics
      .flatMap(e => (e.tasks || []).flatMap(t => { const m = t.id ? stuckReason(t) : null; return m ? [{ ...fila(e, t), motivo: m }] : [] }))
      .sort((a, b) => prioN(a.t) - prioN(b.t) || (lastProgressDay(a.t) || a.t.createdAt || '').localeCompare(lastProgressDay(b.t) || b.t.createdAt || ''))
    const sinFecha = sinFechaTasks.filter(x => x.t.id).map(x => fila(x.e, x.t))
      .sort((a, b) => prioN(a.t) - prioN(b.t) || (a.t.createdAt || '9999').localeCompare(b.t.createdAt || '9999'))
    const unidadDe = (k: EpicaMilestone) => k.unit === 'otro' ? (k.unitLabel || '') : (UNIT_OPTS.find(([u]) => u === k.unit)?.[1] || '')
    // Métrica sin meta: sin target (o 0), sin cumplir y sin "con tareas" (ésa saca la meta del conteo de tareas).
    const sinMeta = (k: EpicaMilestone) => (k.tipo || 'metrica') === 'metrica' && !k.done && k.auto !== 'tareas' && !k.target
    const enTitulo = (titulo: string, nombre: string) => {
      const n = norm(nombre).trim()
      const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return n.length >= 2 && new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`).test(norm(titulo))
    }
    const inisEnCurso: RevIni[] = [], inisCerrar: RevIni[] = [], objsSinMeta: RevObjetivo[] = [], sinFeature: RevSinFeature[] = []
    let featsVacios: RevFeature[] = []
    for (const e of activeEpics) {
      const vivas = (e.tasks || []).filter(t => t.status !== ARCHIVED)
      const feats = (e.features || []).filter(f => f.estado !== 'cerrado')
      for (const k of e.kpis || []) if (sinMeta(k)) objsSinMeta.push({ eId: e.id, eName: e.name, k, unidad: unidadDe(k) })
      for (const f of feats) {
        for (const k of f.kpis || []) if (sinMeta(k)) objsSinMeta.push({ eId: e.id, eName: e.name, fName: f.t, k, unidad: unidadDe(k) })
        if (!(f.iniciativas || []).length && !vivas.some(t => t.featureId === f.id)) featsVacios.push({ eId: e.id, eName: e.name, f, objetivos: (f.kpis || []).length })
        for (const ini of f.iniciativas || []) {
          if (ini.estado === 'cerrada' || ini.estado === 'cancelada') continue
          const ts = vivas.filter(t => t.iniciativaId === ini.id)
          const x: RevIni = { eId: e.id, eName: e.name, fId: f.id, fName: f.t, ini, total: ts.length, hechas: ts.filter(t => t.status === 'Terminada').length, enCurso: ts.filter(t => t.status === 'En curso').length }
          if (x.total && x.hechas === x.total) inisCerrar.push(x)
          else if (ini.estado === 'pendiente' && (x.enCurso || x.hechas)) inisEnCurso.push(x)
        }
      }
      if (!feats.length) continue
      const opts = feats.map(f => ({ id: f.id, t: f.t }))
      const porLargo = [...feats].sort((a, b) => b.t.length - a.t.length)   // "Ingreso pasivo" gana a "Ingreso"
      for (const t of vivas) {
        if (!t.id || t.featureId || t.status === 'Terminada') continue
        sinFeature.push({ ...fila(e, t), features: opts, sugerido: porLargo.find(f => enTitulo(t.t, f.t))?.id || '' })
      }
    }
    // Un feature que el título de una tarea suelta sugiere no está vacío: lo que toca es asignarle la tarea.
    const sugeridos = new Set(sinFeature.map(x => x.sugerido).filter(Boolean))
    featsVacios = featsVacios.filter(x => !sugeridos.has(x.f.id))
    // Una iniciativa con todo terminado se ofrece cerrar, no darle otro paso.
    const porCerrar = new Set(inisCerrar.map(x => x.ini.id))
    const inisSinPaso: RevSinPaso[] = [...faltaPasoMap.values()].filter(x => !x.bloqueadaPor && !porCerrar.has(x.ini.id)).map(x => {
      const e = activeEpics.find(ep => ep.id === x.epicaId)
      return { ...x, eName: e?.name || '', fName: (e?.features || []).find(f => f.id === x.featureId)?.t || '' }
    })
    const proxLunes = addDays(weekSummary.mon, 7), proxDomingo = addDays(proxLunes, 6)
    const proxPlaneadas = activeEpics.reduce((n, e) => n + (e.tasks || []).filter(t => t.status !== ARCHIVED && t.status !== 'Terminada' && !!t.plan && t.plan >= proxLunes && t.plan <= proxDomingo).length, 0)
    return { arrastre, estancadas, sinFecha, inisEnCurso, inisCerrar, inisSinPaso, featsVacios, objsSinMeta, sinFeature, proxLunes, proxPlaneadas }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stuckReason/lastProgressDay sólo leen `today` y la tarea
  }, [weekCloseOpen, activeEpics, faltaPasoMap, weekSummary, sinFechaTasks, today])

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

  const fSt = statusStyle(featured.status)
  const fPct = pctOf(featured)
  const fDone = doneCount(featured)
  const fTotal = taskCount(featured)

  // conteos por estado para chips
  const fStateCounts = TS_ORDER.map(s => ({ s, n: featured.tasks.filter(t => t.status === s).length })).filter(x => x.n > 0)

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
  // Pendientes de una épica dentro del alcance (para los conteos cuando el filtro está activo)
  const scopedPend = (e: Epica) => (e.tasks || []).filter(t => t.status !== 'Terminada' && t.status !== ARCHIVED && inScope(t)).length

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
  // Objetivos que aún tienen tareas bajo el filtro de chip activo (cascada)
  const objOptions = featured.kpis.filter(m => indexed.some(t => t.status !== ARCHIVED && (m.taskIds || []).includes(t.id || '') && passEpicChip(t)))
  const hasSinObj = indexed.some(t => t.status !== ARCHIVED && !objOfTask(t.id) && passEpicChip(t))
  // Features que aún tienen tareas bajo el filtro de chip activo (cascada)
  // El elegido se queda aunque no tenga tareas (p. ej. ?fe= de Roadmap a un feature nuevo): si no, ni tarjeta ni select lo muestran y no hay cómo quitar el filtro.
  const featureOptions = (featured.features || []).filter(f => f.id === epicFeatureFilter || indexed.some(t => t.status !== ARCHIVED && t.featureId === f.id && passEpicChip(t)))
  const hasSinFeature = indexed.some(t => t.status !== ARCHIVED && !t.featureId && passEpicChip(t))
  // El Feature elegido (tarjeta con borde o select "Todo feature"): su franja y fila de links
  const featSel = epicFeatureFilter !== 'todas' && epicFeatureFilter !== 'sin' ? (featured.features || []).find(f => f.id === epicFeatureFilter) || null : null
  // Iniciativas de la destacada sin siguiente paso (orden de pantalla) y cuántas hay por feature.
  const sinPasoFeatured = [...faltaPasoMap.values()].filter(x => x.epicaId === featured.id && !x.bloqueadaPor)
  const sinPasoPorFeat = new Map<string, number>()
  sinPasoFeatured.forEach(x => sinPasoPorFeat.set(x.featureId, (sinPasoPorFeat.get(x.featureId) || 0) + 1))
  // Sin chip de filtro salen todos los features abiertos, aunque no tengan tareas: desde la tarjeta se les ponen links y se ve qué está vacío.
  const featureCards = epicFilter === 'todas' ? (featured.features || []).filter(f => featureOptions.includes(f) || sinPasoPorFeat.has(f.id) || f.estado !== 'cerrado') : featureOptions
  const filteredGroups = taskGroups.map(g => ({ ...g, items: g.items.filter(passEpicFilter) })).filter(g => g.items.length > 0)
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
  const flatActive = epicSort === 'grupo' ? [] : [...filteredActive].sort(epicSortCmp)
  const totalActiveShown = filteredActive.length

  // Terminadas: por fecha (doneAt o due) desc, agrupadas por mes
  const doneItems = indexed.filter(t => t.status === 'Terminada')
  const archivedItems = indexed.filter(t => t.status === ARCHIVED)   // tareas archivadas de esta épica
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
  const renderTaskRow = (t: (typeof indexed)[number], dragCtx?: { ordered: { _i: number }[] }) => {
    const dragging = epicDrag === t.id
    const ts = taskStyle(t.status)
    const done = t.status === 'Terminada'
    const dt = dueTone(t.due, done)
    const subs = t.subtasks || []
    const subsDone = subs.filter(s => s.done).length
    const dateLbl: CSSProperties = { font: '700 10px/1 var(--font-ui)', letterSpacing: '.06em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.55)', width: 30, flexShrink: 0 }
    return (
      <div key={t._i} data-epic-row style={{ display: 'flex', alignItems: 'flex-start', gap: 9, padding: '8px 0', borderBottom: '1px solid rgba(15,35,64,0.06)', background: dragging ? '#FFFDF8' : 'transparent', borderRadius: dragging ? 10 : 0, boxShadow: dragging ? '0 14px 26px -16px rgba(15,35,64,0.45)' : 'none', opacity: epicDrag && !dragging ? 0.6 : 1, transition: 'opacity .12s' }}>
        {/* Manija de arrastre — sólo en orden manual */}
        {epicSort === 'manual' && dragCtx && (
          <span onPointerDown={ev => onEpicGripDown(ev, t.id!)} onPointerMove={onEpicGripMove} onPointerUp={ev => onEpicGripUp(ev, dragCtx.ordered)} onPointerCancel={onEpicGripCancel}
            title="Arrastra para reordenar" aria-label="Arrastra para reordenar"
            style={{ flexShrink: 0, marginTop: 2, color: 'rgba(20,35,61,0.5)', cursor: 'grab', touchAction: 'none', display: 'flex', alignItems: 'center' }}>
            <GripIcon />
          </span>
        )}
        {/* Columna de ubicación: el estado arriba y, debajo, Feature e Iniciativa (cambiables sin abrir la tarea) */}
        <div style={{ flexShrink: 0, marginTop: 1, width: 112, display: 'flex', flexDirection: 'column', gap: 5 }}>
          <select value={t.status} onChange={e => setTaskStatus(featured, t._i, e.target.value)} title="Cambiar estado" style={{ width: '100%', cursor: 'pointer', border: `1px solid ${ts.c}44`, background: ts.bg, color: ts.c, borderRadius: 8, padding: '4px 6px', fontSize: 11, fontWeight: 700, outline: 'none' }}>
            {PICK_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          {rowUbicacion('row:' + t.id, featured, t._i, t)}
        </div>
        <div {...clickable(() => setTaskView({ eId: featured.id, tid: t.id! }), `Ver tarea: ${t.t}`)} title="Ver tarea" style={{ minWidth: 0, flex: 1, cursor: 'pointer' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: done ? 'rgba(20,35,61,0.4)' : '#16365F', textDecoration: done ? 'line-through' : 'none' }}>{t.t}</div>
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
          {subs.some(s => s.done) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
              {subs.filter(s => s.done).slice(0, 5).map((s, si) => (
                <span key={si} title={s.t} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 600, color: '#2E6E6E', background: 'rgba(62,142,142,0.09)', border: '1px solid rgba(62,142,142,0.22)', borderRadius: 99, padding: '1px 8px', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>✓ {s.t || 'subtarea'}</span>
              ))}
              {subsDone > 5 && <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>+{subsDone - 5}</span>}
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 4 }} title="Cuándo lo harás (aparece en tu enfoque)">
                <span style={dateLbl}>Hacer</span>
                <input type="date" value={t.plan || ''} onChange={e => setTaskPlan(featured, t._i, e.target.value)} style={{ border: '1px solid rgba(46,90,158,0.35)', borderRadius: 8, padding: '4px 6px', fontSize: 11, fontWeight: 600, color: t.plan ? '#2E5A9E' : 'rgba(20,35,61,0.4)', background: t.plan ? 'rgba(46,90,158,0.06)' : '#fff', outline: 'none' }} />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 4 }} title={t.due ? `Vence ${fmtDue(t.due)} · ${dt.label}` : 'Fecha de entrega'}>
                <span style={dateLbl}>Vence</span>
                <input type="date" value={t.due} onChange={e => setTaskDue(featured, t._i, e.target.value)} style={{ border: `1px solid ${dt.border}`, borderRadius: 8, padding: '4px 6px', fontSize: 11, fontWeight: 600, color: dt.c, background: dt.bg, outline: 'none' }} />
              </label>
            </div>
          )}
      </div>
    )
  }

  /* ─── Plan de hoy: render ────────────────────────────────── */
  // Estos tres eran componentes declarados dentro del render: su identidad de tipo cambiaba
  // en cada render, así que React desmontaba y remontaba el subárbol (se perdía el foco y se
  // re-animaba todo). Como funciones que devuelven JSX se reconcilian normalmente.
  const insLine = <div style={{ height: 2, background: '#C2933A', borderRadius: 99, margin: '3px 0' }} />

  const renderPrioPopover = ({ current, onPick }: { current?: Prio; onPick: (p: Prio) => void }) => createPortal(
    <div data-pop className="animate-fade" style={{ ...popoverStyle(menuRect, 152, 156), background: '#fff', border: '1px solid rgba(15,35,64,0.12)', borderRadius: 12, boxShadow: '0 20px 40px -20px rgba(8,18,36,.5)', padding: 6 }}>
      {(['alta', 'media', 'baja'] as Prio[]).map(p => {
        const ps = prioStyle(p); const on = (current || 'media') === p
        return (
          <button key={p} onClick={() => onPick(p)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 9, padding: '8px 9px', border: 'none', borderRadius: 8, cursor: 'pointer', background: on ? 'rgba(194,147,58,0.10)' : 'transparent', color: '#16365F', fontSize: 12.5, fontWeight: 600 }}>
            <PrioBars p={p} /> {ps.label}
            {on && <span style={{ marginLeft: 'auto', color: '#C2933A' }}>✓</span>}
          </button>
        )
      })}
    </div>,
    document.body
  )

  const renderRowMenu = ({ x, pos, total }: { x: { e: Epica; t: EpicaTask; i: number }; pos: number; total: number }) => {
    const { e, t, i } = x
    const key = planKey(e.id, t)
    const mi = (label: string, fn: () => void, disabled = false, danger = false) => (
      <button disabled={disabled} onClick={fn} style={{ width: '100%', textAlign: 'left', padding: '8px 10px', border: 'none', borderRadius: 8, cursor: disabled ? 'default' : 'pointer', background: 'transparent', color: disabled ? 'rgba(20,35,61,0.3)' : danger ? '#B0522E' : '#16365F', fontSize: 12.5, fontWeight: 600 }}>{label}</button>
    )
    return createPortal(
      <div data-pop className="animate-fade" style={{ ...popoverStyle(menuRect, 208, 470), background: '#fff', border: '1px solid rgba(15,35,64,0.12)', borderRadius: 12, boxShadow: '0 20px 40px -20px rgba(8,18,36,.5)', padding: 6 }}>
        {planSort === 'plan' && <>
          {mi('↑  Subir', () => movePlan(key, 'up'), pos === 0)}
          {mi('↓  Bajar', () => movePlan(key, 'down'), pos === total - 1)}
          <div style={{ height: 1, background: 'rgba(15,35,64,0.08)', margin: '5px 4px' }} />
        </>}
        <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', padding: '4px 10px 6px' }}>Mover a</div>
        {mi('→  Posponer a mañana', () => { planTaskToDay(e, i, addDays(viewDate, 1), { toast: true, fromDay: viewDate }); setRowMenu(null) })}
        {mi('Mover a otro día…', () => { setRowMenu(null); setCalMonth((e.tasks[i]?.plan || viewDate).slice(0, 7)); setMovePick({ eId: e.id, tid: t.id! }) })}
        <div style={{ height: 1, background: 'rgba(15,35,64,0.08)', margin: '5px 4px' }} />
        <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', padding: '4px 10px 6px' }}>Prioridad</div>
        <div style={{ display: 'flex', gap: 5, padding: '0 8px 4px' }}>
          {(['alta', 'media', 'baja'] as Prio[]).map(p => {
            const ps = prioStyle(p); const on = (x.t.priority || 'media') === p
            return <button key={p} onClick={() => setPriority(e, i, p)} title={ps.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '7px 0', border: on ? `1px solid ${ps.c}` : '1px solid rgba(15,35,64,0.12)', borderRadius: 8, background: on ? 'rgba(194,147,58,0.08)' : '#fff', cursor: 'pointer' }}><PrioBars p={p} /><span style={{ fontSize: 10, fontWeight: 700, color: on ? ps.c : 'rgba(20,35,61,0.5)' }}>{ps.label}</span></button>
          })}
        </div>
        <div style={{ height: 1, background: 'rgba(15,35,64,0.08)', margin: '5px 4px' }} />
        {/* Dificultad rápida */}
        <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', padding: '4px 10px 6px' }}>Dificultad</div>
        <div style={{ display: 'flex', gap: 5, padding: '0 8px 4px' }}>
          {(['facil', 'media', 'dificil'] as Dif[]).map(d => {
            const ds = difStyle(d); const on = t.difficulty === d
            return <button key={d} onClick={() => setDifficultyVal(e, i, on ? '' : d)} title={ds.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '7px 0', border: on ? `1px solid ${ds.c}` : '1px solid rgba(15,35,64,0.12)', borderRadius: 8, background: on ? ds.bg : '#fff', cursor: 'pointer' }}><DifDots d={d} size={10} /><span style={{ fontSize: 10, fontWeight: 700, color: on ? ds.c : 'rgba(20,35,61,0.5)' }}>{ds.label}</span></button>
          })}
        </div>
        <div style={{ height: 1, background: 'rgba(15,35,64,0.08)', margin: '5px 4px' }} />
        {/* Avance rápido */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 10px 6px' }}>
          <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>Avance</span>
          <span style={{ fontSize: 11, fontWeight: 800, color: '#A87A2C' }}>{t.progress ?? 0}%</span>
        </div>
        <div style={{ display: 'flex', gap: 4, padding: '0 8px 6px' }}>
          {[0, 25, 50, 75, 100].map(p => {
            const on = (t.progress ?? 0) === p
            return <button key={p} onClick={() => setTaskProgress(e, i, p)} style={{ flex: 1, padding: '6px 0', border: on ? '1px solid #A87A2C' : '1px solid rgba(15,35,64,0.12)', borderRadius: 7, background: on ? 'rgba(194,147,58,0.12)' : '#fff', color: on ? '#A87A2C' : 'rgba(20,35,61,0.55)', fontSize: 10.5, fontWeight: 700, cursor: 'pointer' }}>{p}</button>
          })}
        </div>
        <div style={{ height: 1, background: 'rgba(15,35,64,0.08)', margin: '5px 4px' }} />
        {mi(t.status === ARCHIVED ? '↩  Desarchivar' : '🗄  Archivar', () => { setTaskStatus(e, i, t.status === ARCHIVED ? 'Por hacer' : ARCHIVED); setRowMenu(null) })}
        {mi('Quitar del plan', () => removeFromPlan(e, i), false, true)}
      </div>,
      document.body
    )
  }

  // Calendario mensual reutilizable (masthead y "Mover a otro día…")
  const renderMonthPopover = (value: string, onPick: (iso: string) => void) => {
    const arrow: CSSProperties = { height: 28, width: 28, borderRadius: 99, border: '1px solid rgba(15,35,64,0.12)', background: '#fff', cursor: 'pointer', color: '#10233F', fontSize: 16, lineHeight: 1 }
    const title = cap(new Date(calMonth + '-01T00:00:00').toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }))
    const cell = (cd: string) => {
      const inMonth = cd.slice(0, 7) === calMonth
      const sel = cd === value
      const isTd = cd === today
      const c = planCounts.get(cd)
      const dot = c ? (c.done === c.total ? '#2E6E6E' : '#C2933A') : null
      return (
        <button key={cd} onClick={() => onPick(cd)} style={{ position: 'relative', height: 36, borderRadius: 9, border: sel ? 'none' : isTd ? '1.5px solid rgba(194,147,58,0.6)' : '1px solid transparent', background: sel ? '#10233F' : 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span className="serif" style={{ fontSize: 15, fontWeight: 600, color: sel ? '#fff' : isTd ? '#A87A2C' : inMonth ? '#10233F' : 'rgba(20,35,61,0.3)' }}>{dayNum(cd)}</span>
          {dot && <span style={{ position: 'absolute', bottom: 4, width: 4, height: 4, borderRadius: 99, background: sel ? '#E7C56B' : dot }} />}
        </button>
      )
    }
    return (
      <div className="animate-fade" style={{ background: '#fff', border: '1px solid rgba(15,35,64,0.10)', borderRadius: 16, boxShadow: '0 24px 50px -30px rgba(15,35,64,0.5)', padding: 14, width: 'min(300px, calc(100vw - 40px))' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 4 }}>
          <div style={{ display: 'flex', gap: 4 }}>
            <button onClick={() => setCalMonth(m => addMonth(m, -12))} aria-label="Año anterior" title="Año anterior" style={arrow}>«</button>
            <button onClick={() => setCalMonth(m => addMonth(m, -1))} aria-label="Mes anterior" title="Mes anterior" style={arrow}>‹</button>
          </div>
          <span className="serif" style={{ fontWeight: 600, fontSize: 18, color: '#10233F', whiteSpace: 'nowrap' }}>{title}</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button onClick={() => setCalMonth(m => addMonth(m, 1))} aria-label="Mes siguiente" title="Mes siguiente" style={arrow}>›</button>
            <button onClick={() => setCalMonth(m => addMonth(m, 12))} aria-label="Año siguiente" title="Año siguiente" style={arrow}>»</button>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 2, marginBottom: 2 }}>
          {DAYS.map((d, i) => <span key={i} style={{ textAlign: 'center', font: '700 10px/1 var(--font-ui)', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', padding: '4px 0' }}>{d}</span>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 2 }}>{monthGrid(calMonth).map(cell)}</div>
        <div style={{ display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
          {([['Hoy', today], ['Mañana', addDays(today, 1)], ['Este finde', weekendISO(today)]] as [string, string][]).map(([lbl, iso]) => {
            const on = iso === value
            return <button key={lbl} onClick={() => onPick(iso)} style={{ borderRadius: 99, padding: '6px 12px', font: '700 11.5px var(--font-ui)', cursor: 'pointer', border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.6)' }}>{lbl}</button>
          })}
        </div>
      </div>
    )
  }

  // Puntito de fecha clave en un día: rojo si ya venció o vence hoy (sigue abierta), dorado si viene.
  const fcTitle = (d: string) => {
    const fcs = fechasClaveDia.get(d)
    return fcs ? fcs.map(f => `${ICONO_FECHA_CLAVE[f.kind]} ${f.titulo} · ${f.ruta}`).join('\n') : undefined
  }
  const fcDot = (d: string, extra?: CSSProperties) => {
    const n = fechasClaveDia.get(d)?.length || 0
    if (!n) return null
    return <span role="img" aria-label={`${n} ${n === 1 ? 'fecha clave' : 'fechas clave'}`} title={fcTitle(d)}
      style={{ width: 6, height: 6, borderRadius: 99, flexShrink: 0, background: d <= today ? '#B0522E' : '#C2933A', ...extra }} />
  }

  // Tira de días (navegación) + botón de calendario
  const renderDayStrip = () => (
    <div style={{ marginTop: 16, display: 'flex', gap: 8, alignItems: 'stretch', position: 'relative' }}>
      <button data-pop onClick={() => { setCalOpen(v => !v); setCalMonth(viewDate.slice(0, 7)) }} aria-label="Elegir fecha" title="Elegir fecha"
        style={{ flexShrink: 0, width: 46, minWidth: 46, height: 62, borderRadius: 14, border: calOpen ? '1px solid rgba(194,147,58,0.5)' : '1px solid rgba(15,35,64,0.12)', background: calOpen ? 'rgba(194,147,58,0.10)' : '#fff', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#10233F" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
        <span style={{ font: '700 10px/1 var(--font-ui)', textTransform: 'uppercase', color: '#A87A2C' }}>{cap(new Date(viewDate + 'T00:00:00').toLocaleDateString('es-MX', { month: 'short' }).replace('.', ''))}</span>
      </button>
      {calOpen && (
        <div ref={calRef} data-pop style={{ position: 'absolute', top: 68, left: 0, zIndex: 55 }}>
          {renderMonthPopover(viewDate, iso => { setViewDate(iso); setCalMonth(iso.slice(0, 7)); setCalOpen(false) })}
        </div>
      )}
      <div ref={dayStripRef} className="plan-daystrip" style={{ display: 'flex', gap: 7, overflowX: 'auto', paddingBottom: 4, scrollSnapType: 'x proximity' }}>
        {stripDays.map(d => {
          const sel = d === viewDate
          const isT = d === today
          const c = planCounts.get(d)
          const allDone = !!c && c.done === c.total
          const over = dragOverDay === d && !sel
          const past = d < today
          const pend = c ? c.total - c.done : 0
          const pastPend = past && pend > 0            // día pasado con tareas sin terminar
          const lblColor = sel ? '#E7C56B' : isT ? '#A87A2C' : pastPend ? '#B0522E' : 'rgba(20,35,61,0.5)'
          const numColor = sel ? '#F3EFE6' : pastPend ? '#B0522E' : ((c && c.total > 0) || isT ? '#10233F' : 'rgba(16,35,64,0.4)')
          return (
            <button key={d} data-day={d} data-day-selected={sel || undefined} onClick={() => { setViewDate(d); setCalMonth(d.slice(0, 7)) }} className="plan-day" title={fcTitle(d)}
              style={{ position: 'relative', flexShrink: 0, minWidth: 58, height: 62, padding: '0 6px', borderRadius: 14, border: over ? '1.5px solid #C2933A' : sel ? '1px solid #10233F' : isT ? '1px solid rgba(194,147,58,0.45)' : pastPend ? '1px solid rgba(176,82,46,0.35)' : '1px solid rgba(15,35,64,0.10)', background: over ? 'rgba(194,147,58,0.12)' : sel ? '#10233F' : pastPend ? 'rgba(176,82,46,0.05)' : '#fff', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, scrollSnapAlign: 'start', opacity: past && !sel && !pastPend && !fechasClaveDia.has(d) ? 0.55 : 1, boxShadow: sel ? '0 8px 18px -10px rgba(15,35,64,.55)' : 'none' }}>
              <span className="plan-day-lbl" style={{ font: '700 10px/1 var(--font-ui)', textTransform: 'uppercase', letterSpacing: '.06em', color: lblColor }}>{relShort(d)}</span>
              <span className="serif plan-day-num" style={{ fontSize: 22, fontWeight: 600, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: numColor }}>{dayNum(d)}</span>
              {c && c.total > 0
                ? <span title={pastPend ? `${pend} sin terminar` : undefined} style={{ height: 16, padding: '0 6px', borderRadius: 99, display: 'flex', alignItems: 'center', font: '700 10px/1 var(--font-ui)', background: allDone ? (sel ? 'rgba(231,197,107,0.22)' : 'rgba(62,142,142,0.14)') : pastPend && !sel ? 'rgba(176,82,46,0.14)' : (sel ? 'rgba(255,255,255,0.16)' : 'rgba(194,147,58,0.14)'), color: allDone ? (sel ? '#E7C56B' : '#2E6E6E') : pastPend && !sel ? '#B0522E' : (sel ? '#F3EFE6' : '#A87A2C') }}>{allDone ? '✓' : pastPend ? pend : c.total}</span>
                : <span style={{ width: 3, height: 3, borderRadius: 99, background: sel ? 'rgba(255,255,255,0.3)' : 'rgba(15,35,64,0.16)' }} />}
              {fcDot(d, { position: 'absolute', top: 6, right: 6, boxShadow: `0 0 0 1.5px ${sel ? '#10233F' : '#fff'}` })}
            </button>
          )
        })}
      </div>
    </div>
  )

  /** Número de "con qué empiezo". Normal: número de sólo lectura (01,02…). En modo "Ordenar tocando"
   *  (`tap`): un círculo tocable — al tocarlo toma el siguiente número (1,2,3…) en el orden de toques;
   *  tocarlo de nuevo lo quita. `big` = estilo grande del enfoque de Día. */
  const orderNum = (key: string, pos: number, tap: boolean, big = false) => {
    if (tap) {
      const idx = orderSeq.indexOf(key); const on = idx >= 0
      return (
        <button onClick={ev => { ev.stopPropagation(); orderTapToggle(key) }} onPointerDown={ev => ev.stopPropagation()}
          aria-label={on ? `Es la número ${idx + 1} · toca para quitarla` : 'Tócala en el orden que la harás'}
          title={on ? `Es la número ${idx + 1} · toca para quitarla` : 'Tócala en el orden que la harás'}
          style={{ cursor: 'pointer', flexShrink: 0, height: big ? 38 : 26, width: big ? 38 : 26, borderRadius: 99, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            border: on ? 'none' : '2px dashed rgba(194,147,58,0.65)', background: on ? '#C2933A' : 'rgba(194,147,58,0.08)',
            color: on ? '#fff' : 'rgba(168,122,44,0.75)', font: `800 ${big ? 16 : 12}px var(--font-ui)`, fontVariantNumeric: 'tabular-nums',
            boxShadow: on ? '0 4px 11px -4px rgba(194,147,58,0.8)' : 'none', transition: 'background .12s, box-shadow .12s' }}>
          {on ? idx + 1 : (big ? '＋' : '')}
        </button>
      )
    }
    const label = String(pos + 1).padStart(2, '0')
    return big
      ? <span className="serif plan-num" style={{ fontSize: 26, lineHeight: 1, fontWeight: 600, color: '#10233F', fontVariantNumeric: 'tabular-nums', minWidth: 30, textAlign: 'right' }}>{label}</span>
      : <span style={{ font: '800 11px var(--font-ui)', color: 'rgba(20,35,61,0.5)', fontVariantNumeric: 'tabular-nums' }}>{label}</span>
  }
  /** Chip de TIEMPO por fila (claro y tocable). Muestra ⏱ + el estimado (o "Tiempo" si no tiene).
   *  Al tocarlo abre un mini-selector con botones (30m,1h,1h30,2h,3h,4h) + "otro" + "quitar", SIN abrir
   *  la tarea. Escribe al dayPlan de ESE día si la tarea es de varios días, o al estimado propio. */
  const rowTimeChip = (key: string, e: Epica, i: number, t: EpicaTask, day: string, align: 'left' | 'right' = 'left') => {
    const dp = day ? dayPlanFor(t, day) : undefined
    const own = dp ? (dp.estMin ?? 0) : (t.estMin ?? 0)
    const shown = estMinForDay(t, day)
    const hasOwn = own > 0
    const setM = (m: number | null) => { if (dp) setDayPlanField(e, i, day, { estMin: m == null ? undefined : m }); else setTaskEstMin(e, i, m); setEstEditKey(null) }
    const hmm = (m: number) => m >= 60 ? `${Math.round(m / 60 * 10) / 10}h` : `${m}m`
    const open = estEditKey === key
    return (
      <span style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }} onClick={ev => ev.stopPropagation()}>
        <button onClick={ev => { ev.stopPropagation(); setEstEditKey(open ? null : key) }} onPointerDown={ev => ev.stopPropagation()}
          title={shown > 0 ? `Estimado ${hasOwn ? '' : '(por dificultad) '}${hmm(shown)} · toca para cambiarlo` : 'Ponle el tiempo que crees que te tomará'}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer', font: '800 10.5px var(--font-ui)', borderRadius: 99, padding: '3px 9px',
            border: `1px ${hasOwn ? 'solid rgba(194,147,58,0.55)' : 'dashed rgba(15,35,64,0.3)'}`,
            background: open ? 'rgba(194,147,58,0.2)' : hasOwn ? 'rgba(194,147,58,0.12)' : 'rgba(15,35,64,0.03)', color: hasOwn ? '#A87A2C' : 'rgba(20,35,61,0.62)' }}>
          ⏱ {shown > 0 ? (hasOwn ? hmm(shown) : `~${hmm(shown)}`) : 'Tiempo'}
        </button>
        {open && (
          <div onClick={ev => ev.stopPropagation()} style={{ position: 'absolute', top: 'calc(100% + 5px)', ...(align === 'right' ? { right: 0 } : { left: 0 }), zIndex: 40, display: 'flex', flexWrap: 'wrap', gap: 5, width: 206, padding: 9, background: '#fff', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 12, boxShadow: '0 20px 38px -18px rgba(15,35,64,0.62)' }}>
            <span style={{ flexBasis: '100%', font: '700 9px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.5)', marginBottom: 1 }}>¿Cuánto tiempo?</span>
            {TIME_PRESETS.map(([m, l]) => { const sel = own === m; return (
              <button key={m} onClick={ev => { ev.stopPropagation(); setM(m) }} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 10px', font: '700 12px var(--font-ui)', border: sel ? 'none' : '1px solid rgba(15,35,64,0.14)', background: sel ? '#C2933A' : '#fff', color: sel ? '#fff' : '#16365F' }}>{l}</button>
            )})}
            <input type="text" defaultValue={hasOwn && !TIME_PRESETS.some(([m]) => m === own) ? fmtCustom(own) : ''} placeholder="otro: 1h30 · 50m"
              onClick={ev => ev.stopPropagation()} onKeyDown={ev => { if (ev.key === 'Enter') (ev.currentTarget as HTMLInputElement).blur() }}
              onBlur={ev => { const v = ev.currentTarget.value.trim(); if (!v) return; const mm = parseEst(v); if (mm && mm > 0) setM(mm) }}
              style={{ flexBasis: '100%', border: '1px solid rgba(15,35,64,0.16)', borderRadius: 8, padding: '6px 9px', font: '600 12px var(--font-ui)', outline: 'none' }} />
            <div style={{ flexBasis: '100%', display: 'flex', alignItems: 'center', gap: 6, marginTop: 1 }}>
              {hasOwn && <button onClick={ev => { ev.stopPropagation(); setM(null) }} style={{ cursor: 'pointer', borderRadius: 8, padding: '4px 9px', font: '700 11px var(--font-ui)', border: '1px solid rgba(176,82,46,0.3)', background: 'rgba(176,82,46,0.06)', color: '#B0522E' }}>Quitar</button>}
              <button onClick={ev => { ev.stopPropagation(); setEstEditKey(null) }} style={{ marginLeft: 'auto', cursor: 'pointer', borderRadius: 8, padding: '4px 11px', font: '700 11px var(--font-ui)', border: 'none', background: '#10233F', color: '#fff' }}>Listo</button>
            </div>
          </div>
        )}
      </span>
    )
  }
  /** Chip "🔔 En espera / Por revisar": marca la tarea como algo que ESPERAS (email/respuesta/…) en vez
   *  de trabajarla. Al tocarlo abre un mini-selector para elegir QUÉ esperas o quitar la espera. */
  const rowWaitChip = (key: string, e: Epica, i: number, t: EpicaTask, align: 'left' | 'right' = 'left') => {
    const waiting = t.status === 'Esperando'
    const wm = waitMeta(t.waitingFor)
    const open = waitEditKey === key
    const picking = waitTaskPickerKey === key
    // Dependencia real: "esperas" puede apuntar a OTRA tarea en vez de sólo texto — se resuelve
    // aquí para poder mostrar su nombre y, sobre todo, avisar cuando YA se terminó.
    const dep = t.waitingFor === 'tarea' ? findTaskById(t.waitingTaskId) : null
    const depDone = !!dep && dep.t.status === 'Terminada'
    return (
      <span style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }} onClick={ev => ev.stopPropagation()}>
        <button data-pop onClick={ev => { ev.stopPropagation(); setChipMenuRect(ev.currentTarget.getBoundingClientRect()); setFeatureEditKey(null); setWaitTaskPickerKey(null); setWaitEditKey(open ? null : key) }} onPointerDown={ev => ev.stopPropagation()}
          title={depDone ? `Ya terminaste "${dep!.t.t}" — la tarea de la que dependías` : waiting ? `En espera${t.waitingFor ? ` · esperas ${wm.label.toLowerCase()}${dep ? `: ${dep.t.t}` : ''}` : ''} · toca para cambiar o quitar` : 'Marcar: no la trabajas, la revisas (esperas algo: email, respuesta, otra tarea…)'}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer', font: '800 10.5px var(--font-ui)', borderRadius: 99, padding: '3px 9px', maxWidth: 220,
            border: `1px ${depDone ? 'solid rgba(46,110,110,0.55)' : waiting ? 'solid rgba(168,122,44,0.6)' : 'dashed rgba(15,35,64,0.3)'}`,
            background: open ? 'rgba(194,147,58,0.22)' : depDone ? 'rgba(46,110,110,0.14)' : waiting ? 'rgba(194,147,58,0.16)' : 'rgba(15,35,64,0.03)', color: depDone ? '#2E6E6E' : waiting ? '#A87A2C' : 'rgba(20,35,61,0.6)' }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{depDone ? `✓ ${dep!.t.t} listo` : waiting ? (dep ? `${wm.icon} ${dep.t.t}` : `${wm.icon} ${wm.label}`) : '🔔 En espera'}</span>
        </button>
        {open && createPortal(
          <div data-pop onClick={ev => ev.stopPropagation()} style={{ ...popoverStyle(chipMenuRect, picking ? 240 : 208, 210), display: 'flex', flexWrap: 'wrap', gap: 5, padding: 9, background: '#fff', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 12, boxShadow: '0 20px 38px -18px rgba(15,35,64,0.62)' }}>
            {picking ? (<>
              <span style={{ flexBasis: '100%', font: '700 9px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.5)', marginBottom: 1 }}>¿De qué tarea depende?</span>
              <select autoFocus defaultValue={t.waitingTaskId || ''} onChange={ev => { const id = ev.target.value; if (id) { setTaskWaiting(e, i, 'tarea', id); setWaitEditKey(null); setWaitTaskPickerKey(null) } }}
                style={{ flexBasis: '100%', cursor: 'pointer', border: '1px solid rgba(15,35,64,0.16)', borderRadius: 8, padding: '7px 8px', fontSize: 12.5, color: '#16365F', outline: 'none' }}>
                <option value="">— Elige una tarea —</option>
                {activeEpics.map(ep => {
                  const opts = (ep.tasks || []).filter(x => x.id && x.id !== t.id && x.status !== ARCHIVED)
                  return opts.length ? <optgroup key={ep.id} label={ep.name}>{opts.map(x => <option key={x.id} value={x.id}>{x.t}{x.status === 'Terminada' ? ' ✓ terminada' : ''}</option>)}</optgroup> : null
                })}
              </select>
              <button onClick={ev => { ev.stopPropagation(); setWaitTaskPickerKey(null) }} style={{ flexBasis: '100%', cursor: 'pointer', borderRadius: 8, padding: '5px 9px', font: '700 11px var(--font-ui)', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: 'rgba(20,35,61,0.55)' }}>← otro motivo</button>
              {!waitingTaskReady.current && <span style={{ flexBasis: '100%', fontSize: 9.5, color: 'rgba(176,82,46,0.9)' }}>Corre sql/epicas-13-waiting-task.sql para guardar la dependencia.</span>}
            </>) : (<>
              <span style={{ flexBasis: '100%', font: '700 9px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.5)', marginBottom: 1 }}>¿Qué esperas?</span>
              {WAIT_REASONS.map(([val, ic, lbl]) => { const sel = waiting && t.waitingFor === val; return (
                <button key={val} onClick={ev => { ev.stopPropagation(); if (val === 'tarea') setWaitTaskPickerKey(key); else { setTaskWaiting(e, i, val); setWaitEditKey(null) } }} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 9px', font: '700 11.5px var(--font-ui)', border: sel ? 'none' : '1px solid rgba(15,35,64,0.14)', background: sel ? '#C2933A' : '#fff', color: sel ? '#fff' : '#16365F' }}>{ic} {lbl}</button>
              )})}
              {waiting && <button onClick={ev => { ev.stopPropagation(); setTaskWaiting(e, i, null); setWaitEditKey(null) }} style={{ flexBasis: '100%', marginTop: 2, cursor: 'pointer', borderRadius: 8, padding: '6px 9px', font: '800 11.5px var(--font-ui)', border: 'none', background: '#2E6E6E', color: '#fff' }}>✓ Ya llegó · quitar espera</button>}
              {waiting && <button onClick={ev => { ev.stopPropagation(); followUpWaiting(e, i) }} title="Ya llevas mucho esperando: tráela a hoy para moverte (mandar recordatorio, insistir…)" style={{ flexBasis: '100%', cursor: 'pointer', borderRadius: 8, padding: '6px 9px', font: '800 11.5px var(--font-ui)', border: '1px solid rgba(168,122,44,0.5)', background: 'rgba(194,147,58,0.12)', color: '#8a5a1a' }}>📌 Dar seguimiento · traer a hoy</button>}
              {!waitingReady.current && <span style={{ flexBasis: '100%', fontSize: 9.5, color: 'rgba(176,82,46,0.9)' }}>Para guardar QUÉ esperas corre sql/epicas-11-waiting-for.sql (la marca ya funciona).</span>}
            </>)}
          </div>,
          document.body
        )}
      </span>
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
          style={{ ...chip, border: feat ? `1px solid ${hexA(fc, 0.6)}` : '1px dashed rgba(15,35,64,0.3)', background: open ? hexA(fc, feat ? 0.22 : 0.1) : feat ? hexA(fc, 0.14) : 'rgba(15,35,64,0.03)', color: feat ? fc : 'rgba(20,35,61,0.55)' }}>
          {feat && <span aria-hidden style={{ width: 6, height: 6, borderRadius: 99, background: fc, flexShrink: 0 }} />}
          <span style={txt}>{feat ? feat.t : '+ Feature'}</span>{caret}
        </button>
        {(feat || epicaConInis) && (
          <button data-pop type="button" onClick={abrir} onPointerDown={ev => ev.stopPropagation()} aria-haspopup="dialog" aria-expanded={open}
            aria-label={ini ? `Iniciativa: ${ini.nombre}. Cambiar` : 'Asignar una iniciativa'}
            title={ini ? `Iniciativa: ${ini.nombre} · toca para cambiar o quitar` : 'Sin Iniciativa · toca para asignar'}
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

  const renderPlanRow = (x: { e: Epica; t: EpicaTask; i: number }, pos: number, noDrag = false, orderList?: { e: Epica; t: EpicaTask; i: number }[]) => {
    const { e, t, i } = x
    const key = planKey(e.id, t)
    const ps = prioStyle(t.priority)
    const dt = dueTone(t.due, false)
    const dragging = draggingKey === key
    const selected = planSel.has(key)
    return (
      <div key={key} data-plan-row data-key={key} className="plan-row"
        style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 6px', borderBottom: '1px solid rgba(15,35,64,0.06)', transition: 'background .18s, box-shadow .12s', borderRadius: dragging || selected ? 12 : 0, background: dragging ? '#FFFDF8' : selected ? 'rgba(16,35,64,0.045)' : 'transparent', boxShadow: dragging ? '0 18px 30px -18px rgba(15,35,64,0.45)' : 'none', opacity: draggingKey && !dragging ? 0.7 : 1 }}>
        <button onClick={() => togglePlanSel(key)} className="plan-sel" data-on={selected || undefined}
          aria-label={selected ? 'Quitar de la selección' : 'Seleccionar tarea'} title="Seleccionar (para acciones en lote)"
          style={{ flexShrink: 0, height: 20, width: 20, borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', border: selected ? 'none' : '1.5px solid rgba(15,35,64,0.25)', background: selected ? '#10233F' : '#fff', color: '#fff' }}>
          {selected && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}
        </button>
        {(() => { const dp = dayPlanFor(t, viewDate); const dayDone = doneOnDay(t, viewDate)
          return (
            <button onClick={ev => { if (ev.detail > 1) return; if (dp) toggleDayPlanDone(e, i, viewDate); else completeFromPlan(e, i) }} aria-label={dp ? 'Marcar trabajado este día' : 'Marcar terminada'} title={dp ? (dp.done ? 'Trabajado este día · clic para desmarcar' : 'Marcar: trabajé este día') : 'Marcar terminada'} className="plan-check"
              style={{ flexShrink: 0, height: 30, width: 30, borderRadius: 99, border: `1.5px solid ${dp && dayDone ? '#C2933A' : 'rgba(15,35,64,0.25)'}`, background: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: dp && dayDone ? '#C2933A' : 'transparent', transition: 'border-color .15s, color .15s' }}>
              {dp && dayDone ? <span style={{ fontSize: 15, lineHeight: 1 }}>◐</span> : <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}
            </button>
          )
        })()}
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexShrink: 0 }}>
          <span style={{ width: ps.accentW, height: 30, borderRadius: 99, background: ps.accent, flexShrink: 0 }} />
          {orderNum(key, pos, orderTapMode && !!orderList, true)}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          {pos === 0 && !orderTapMode && <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: '#A87A2C', marginBottom: 3 }}>Empieza aquí</div>}
          <div className="plan-title" onClick={() => { if (orderTapMode && orderList) orderTapToggle(key); else setTaskView({ eId: e.id, tid: t.id! }) }} title={orderTapMode && orderList ? 'Tócala en el orden que la harás' : 'Ver tarea'} style={{ fontSize: 15, fontWeight: 600, color: '#16365F', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 3 }}>
            <button onClick={() => setFeaturedId(e.id)} title={`Ver ${e.name}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, fontSize: 11, color: 'rgba(20,35,61,0.5)' }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />{e.name}
            </button>
            {t.featureId && (() => { const feat = (e.features || []).find(f => f.id === t.featureId); return feat ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: feat.color || '#5B6B86' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: feat.color || '#5B6B86' }} />{feat.t}</span> : null })()}
            <span style={{ padding: '2px 8px', borderRadius: 99, font: '700 10.5px var(--font-ui)', color: dt.c, background: dt.bg, border: `1px solid ${dt.border}` }}>{t.due ? fmtDue(t.due) : 'sin fecha'}</span>
            {t.difficulty && (() => { const ds = difStyle(t.difficulty); return (
              <button onClick={ev => { ev.stopPropagation(); cycleDifficulty(e, i) }} title={`Dificultad: ${ds.label} · clic para cambiar`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 99, font: '700 10px var(--font-ui)', color: ds.c, background: ds.bg, border: `1px solid ${ds.border}`, cursor: 'pointer' }}><DifDots d={t.difficulty} size={10} />{ds.label}</button>
            )})()}
            {/* Chip de tiempo (claro y tocable · sin abrir la tarea). */}
            {rowTimeChip(key, e, i, t, viewDate)}
            {/* Chip "🔔 En espera / Por revisar" (marcar/quitar · elegir qué esperas). */}
            {rowWaitChip(key, e, i, t)}
            {/* Tarea estancada: reprogramada muchas veces o días sin avanzar. */}
            {(() => { const r = stuckReason(t); if (!r) return null; return (
              <span title={r} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 800, color: '#A15B2E', background: 'rgba(176,110,58,0.12)', border: '1px solid rgba(176,110,58,0.4)', borderRadius: 99, padding: '1px 8px' }}>🐌 estancada</span>
            )})()}
            {t.plan && t.plan < today && (
              <span title={`Se planeó para el ${fmtDue(t.plan)} y sigue pendiente`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 800, color: '#B0522E', background: 'rgba(176,82,46,0.10)', border: '1px solid rgba(176,82,46,0.4)', borderRadius: 99, padding: '1px 8px' }}>⏳ de días anteriores</span>
            )}
            {diasCon(t) >= 1 && (
              <span title={`Llevas ${diasCon(t)} día${diasCon(t) === 1 ? '' : 's'} con esta tarea${t.createdAt ? ` (creada el ${fmtDue(t.createdAt)})` : ''}`} style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>🕐 {diasCon(t)}d</span>
            )}
            {t.repeat && (
              <span title={`Se repite ${repeatLabel(t.repeat)}${t.repeatUntil ? ` hasta el ${fmtDue(t.repeatUntil)}` : ''}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, color: REPEAT_TONE.c, background: REPEAT_TONE.bg, border: `1px solid ${REPEAT_TONE.border}`, borderRadius: 99, padding: '1px 8px' }}>↻ {repeatLabel(t.repeat)}</span>
            )}
            {t.remindAt && (
              <span title={`Recordatorio: ${new Date(t.remindAt).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 700, color: '#7A6FB0', background: 'rgba(122,111,176,0.10)', border: '1px solid rgba(122,111,176,0.3)', borderRadius: 99, padding: '1px 7px' }}>🔔 {new Date(t.remindAt).toLocaleString('es-MX', { hour: '2-digit', minute: '2-digit' })}</span>
            )}
            {diasTrabajados(t) >= 2 && (
              <span title={`La has trabajado en ${diasTrabajados(t)} días distintos — no se resuelve de una sentada`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, color: MULTIDIA_TONE.c, background: MULTIDIA_TONE.bg, border: `1px solid ${MULTIDIA_TONE.border}`, borderRadius: 99, padding: '1px 8px' }}>⧗ {diasTrabajados(t)} días de trabajo</span>
            )}
            {(t.progressLog || []).some(x => x.d === viewDate) && <span title="Avanzaste en esta tarea este día" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 700, color: '#A87A2C', background: 'rgba(194,147,58,0.10)', border: '1px solid rgba(194,147,58,0.28)', borderRadius: 99, padding: '1px 7px' }}>✎ avancé</span>}
            {(() => { const m = (t.progressLog || []).filter(x => x.d === viewDate).reduce((s, x) => s + (typeof (x as { min?: number }).min === 'number' ? (x as { min?: number }).min! : 0), 0); if (m <= 0) return null; const hh = Math.floor(m / 60), mm = m % 60; return <span title="Tiempo que le pusiste este día (desde la sección Tiempo)" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 800, color: '#2E6E6E', background: 'rgba(62,142,142,0.12)', border: '1px solid rgba(62,142,142,0.3)', borderRadius: 99, padding: '1px 8px' }}>⏱ {hh ? hh + 'h ' : ''}{mm}m</span> })()}
            {t.subtasks && t.subtasks.length > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, color: t.subtasks.every(s => s.done) ? '#2E6E6E' : 'rgba(20,35,61,0.5)' }}>☑ {t.subtasks.filter(s => s.done).length}/{t.subtasks.length} · {Math.round((t.subtasks.filter(s => s.done).length / t.subtasks.length) * 100)}%</span>}
            {typeof t.progress === 'number' && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, width: 80 }}>
                <span style={{ flex: 1, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${t.progress}%`, height: '100%', background: e.color }} /></span>
                <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span>
              </span>
            )}
          </div>
          {t.subtasks && t.subtasks.some(s => s.done) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5 }}>
              {t.subtasks.filter(s => s.done).slice(0, 6).map((s, si) => (
                <span key={si} title={s.t} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 600, color: '#2E6E6E', background: 'rgba(62,142,142,0.09)', border: '1px solid rgba(62,142,142,0.22)', borderRadius: 99, padding: '1px 8px', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>✓ {s.t || 'subtarea'}</span>
              ))}
              {t.subtasks.filter(s => s.done).length > 6 && <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>+{t.subtasks.filter(s => s.done).length - 6}</span>}
            </div>
          )}
          {t.links && t.links.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 5 }}>
              {t.links.map((l, li) => (
                <a key={li} href={safeUrl(l.url)} target={linkTarget(l.url)} rel="noreferrer" onClick={ev => ev.stopPropagation()} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, fontWeight: 600, color: '#A87A2C', background: 'rgba(194,147,58,0.10)', border: '1px solid rgba(194,147,58,0.28)', borderRadius: 99, padding: '2px 8px' }}>{isObsidianUrl(l.url) ? '📓' : '🔗'} {l.label || l.url}</a>
              ))}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, position: 'relative' }}>
          {/* Arrancar el cronómetro de foco directo desde la fila (misma sesión que /tiempo) */}
          {focus.session?.taskId === t.id
            ? <span title="Sesión en curso con esta tarea" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, font: '800 10px var(--font-ui)', color: '#2E6E6E', background: 'rgba(62,142,142,0.12)', border: '1px solid rgba(62,142,142,0.35)', borderRadius: 99, padding: '4px 9px', whiteSpace: 'nowrap' }}><span style={{ width: 7, height: 7, borderRadius: 99, background: '#2E6E6E', boxShadow: '0 0 0 3px rgba(62,142,142,0.2)' }} />en curso</span>
            : <button onClick={ev => { ev.stopPropagation(); focus.begin({ name: t.t, epicaId: e.id, taskId: t.id!, dur: estMinOf(t) }) }} aria-label="Empezar con cronómetro" title="Empezar ahora con cronómetro (el tiempo se registra en esta tarea)"
                style={{ height: 30, width: 30, border: '1px solid rgba(194,147,58,0.4)', background: 'rgba(194,147,58,0.10)', borderRadius: 8, cursor: 'pointer', color: '#A87A2C', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, lineHeight: 1 }}>▶</button>}
          {/* Cambiar la fecha "Hacer" con calendario, SIN abrir la tarea */}
          <button data-pop onClick={ev => { ev.stopPropagation(); setMenuRect(ev.currentTarget.getBoundingClientRect()); setCalMonth((t.plan || viewDate).slice(0, 7)); setMovePick(movePick && movePick.tid === t.id ? null : { eId: e.id, tid: t.id! }); setRowMenu(null); setPrioMenu(null) }} aria-label="Cambiar fecha" title="Cambiar el día (calendario)" style={{ height: 30, width: 30, border: '1px solid rgba(15,35,64,0.10)', background: '#fff', borderRadius: 8, cursor: 'pointer', color: 'rgba(20,35,61,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, lineHeight: 1 }}>📅</button>
          <button data-pop onClick={ev => { ev.stopPropagation(); setMenuRect(ev.currentTarget.getBoundingClientRect()); setPrioMenu(prioMenu === key ? null : key); setRowMenu(null) }} title={`Prioridad: ${ps.label}`} style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 4, display: 'flex', alignItems: 'center' }}>
            <PrioBars p={t.priority} />
          </button>
          {prioMenu === key && renderPrioPopover({ current: t.priority, onPick: p => setPriority(e, i, p) })}
          {!noDrag && <span className="plan-grip" onPointerDown={ev => onGripDown(ev, key)} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripCancel} title="Arrastra para reordenar" style={{ color: 'rgba(20,35,61,0.55)', cursor: 'grab', touchAction: 'none', display: 'flex', alignItems: 'center' }}><GripIcon /></span>}
          <button data-pop onClick={ev => { ev.stopPropagation(); setMenuRect(ev.currentTarget.getBoundingClientRect()); setRowMenu(rowMenu === key ? null : key); setPrioMenu(null) }} aria-label="Más acciones" title="Más acciones" style={{ height: 30, width: 30, border: '1px solid rgba(15,35,64,0.10)', background: '#fff', borderRadius: 8, cursor: 'pointer', color: 'rgba(20,35,61,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, lineHeight: 1 }}>⋯</button>
          {rowMenu === key && renderRowMenu({ x, pos, total: planPend.length })}
        </div>
      </div>
    )
  }
  /** Fila COMPACTA para la sección "🔔 Por revisar · en espera" del Día: no es para trabajarla,
   *  sólo para checar si ya llegó lo que esperas. Título abre la tarea; el chip permite cambiar qué
   *  esperas o marcar "ya llegó" (la regresa a trabajable). */
  const renderWaitRow = (x: { e: Epica; t: EpicaTask; i: number }) => {
    const { e, t, i } = x
    const key = planKey(e.id, t)
    const wm = waitMeta(t.waitingFor)
    const age = waitAgeDays(effWaitingSince(t), today)   // días que llevas esperando (si se registró)
    const nudge = age != null && age >= WAIT_NUDGE_DAYS             // ya es mucho → resáltala como recordatorio
    const ageLbl = waitAgeLabel(age)
    const updates = waitingUpdates(t)
    return (
      <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 11px', borderRadius: 12, border: `1px solid ${nudge ? 'rgba(176,82,46,0.45)' : 'rgba(194,147,58,0.3)'}`, background: nudge ? 'rgba(176,82,46,0.07)' : 'rgba(194,147,58,0.06)', borderLeft: `3px solid ${nudge ? '#B0522E' : '#C2933A'}` }}>
        <span style={{ flexShrink: 0, fontSize: 15, lineHeight: 1 }}>{wm.icon}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div onClick={() => setTaskView({ eId: e.id, tid: t.id! })} title="Ver tarea" style={{ fontSize: 14, fontWeight: 600, color: '#16365F', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
            <button onClick={() => setFeaturedId(e.id)} title={`Ver ${e.name}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, fontSize: 11, color: 'rgba(20,35,61,0.5)' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />{e.name}</button>
            {t.waitingFor && <span style={{ fontSize: 11, fontWeight: 700, color: '#A87A2C' }}>esperas {wm.label.toLowerCase()}</span>}
            {ageLbl && <span title="Tiempo total que llevas esperando" style={{ fontSize: 10.5, fontWeight: 700, color: nudge ? '#B0522E' : 'rgba(20,35,61,0.5)' }}>· {ageLbl}</span>}
            {updates.length > 0 && <span title={`Última actualización: "${updates[updates.length - 1].text}"`} style={{ fontSize: 10.5, fontWeight: 700, color: '#2E6E6E' }}>· 📝 {updates.length === 1 ? 'hubo 1 actualización' : `hubo ${updates.length} actualizaciones`} · sigue esperando</span>}
            {t.due && <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>· {fmtDue(t.due)}</span>}
          </div>
        </div>
        {nudge && <button onClick={() => followUpWaiting(e, i)} title="Llevas mucho esperando: tráela a hoy para darle seguimiento" style={{ flexShrink: 0, cursor: 'pointer', border: '1px solid rgba(176,82,46,0.5)', background: 'rgba(176,82,46,0.10)', color: '#B0522E', borderRadius: 99, padding: '4px 9px', font: '800 10.5px var(--font-ui)' }}>📌 Seguir</button>}
        {rowWaitChip(key, e, i, t, 'right')}
      </div>
    )
  }

  const renderDoneRow = (x: { e: Epica; t: EpicaTask; i: number }) => {
    const { e, t, i } = x
    return (
      <div key={planKey(e.id, t)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 6px', borderBottom: '1px solid rgba(15,35,64,0.05)' }}>
        <button onClick={() => uncompleteFromPlan(e, i)} aria-label="Marcar sin terminar" title="Marcar sin terminar" style={{ flexShrink: 0, height: 22, width: 22, borderRadius: 99, border: 'none', background: '#2E6E6E', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div onClick={() => setTaskView({ eId: e.id, tid: t.id! })} style={{ fontSize: 13.5, fontWeight: 600, color: 'rgba(20,35,61,0.55)', textDecoration: 'line-through', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} /><span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>{e.name}</span>
          </div>
        </div>
        <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 600, color: '#2E6E6E' }}>✓ {fmtDue(t.doneAt || viewDate)}</span>
      </div>
    )
  }

  /** Vista semanal tipo tablero: 7 columnas (Lun–Dom de la semana que contiene viewDate).
   *  Cada columna es un día; las tarjetas se arrastran entre días para reprogramar. */
  /** Interruptor Tablero | Tabla (+ botón editar en modo tabla) para las vistas
   *  semana / 2 sem / 3 sem / mes. Comparte la tabla con el enfoque de día. */
  const boardViewControls = (
    <>
      <div role="group" aria-label="Tablero o tabla" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 9, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)' }}>
        {([['tablero', 'Tablero'], ['tabla', 'Tabla']] as const).map(([v, label]) => {
          const onv = boardView === v
          return <button key={v} aria-pressed={onv} onClick={() => setBoardView(v)} style={{ cursor: 'pointer', border: 'none', borderRadius: 7, padding: '5px 11px', font: '700 11px var(--font-ui)', background: onv ? '#10233F' : 'transparent', color: onv ? '#F3EFE6' : 'rgba(20,35,61,0.55)' }}>{label}</button>
        })}
      </div>
      {boardView === 'tabla' && <button onClick={() => setDayTableEdit(v => !v)} title="Editar la tabla como hoja de cálculo" style={{ cursor: 'pointer', borderRadius: 9, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, border: dayTableEdit ? 'none' : '1px solid rgba(15,35,64,0.14)', ...(dayTableEdit ? { background: '#10233F', color: '#fff' } : { background: '#fff', color: 'rgba(20,35,61,0.65)' }) }}>{dayTableEdit ? '✓ Listo' : '✎ Editar tabla'}</button>}
      <span style={{ width: 1, height: 18, background: 'rgba(15,35,64,0.12)' }} />
    </>
  )

  /** Coincide con el filtro de Iniciativa compartido (weekIniciativa) — se combina con
   *  matchWeekFeat/matchHorFeat (o el chequeo inline equivalente) en cada vista de Semana/
   *  Ajuste/3sem/Calendario/Timeline/Resumen/Enfoque de hoy. */
  const matchWeekIni = (t: EpicaTask) => weekIniciativa === 'todas' || (weekIniciativa === 'sin' ? !t.iniciativaId : t.iniciativaId === weekIniciativa)

  /** Chips de épica (color por épica) para filtrar cualquier vista de tablero por
   *  épica. Comparten el estado weekEpica; sólo listan las épicas presentes en esa
   *  vista (cascada: si la épica activa no está, `eff` cae a 'todas'). */
  const renderEpicaChips = (epicsForView: Epica[], eff: string) => {
    if (epicsForView.length <= 1) return null
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <button onClick={() => { setWeekEpica('todas'); setWeekFeature('todas'); setWeekIniciativa('todas') }} style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 700, border: eff === 'todas' ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: eff === 'todas' ? '#10233F' : '#fff', color: eff === 'todas' ? '#fff' : 'rgba(20,35,61,0.55)' }}>Todas</button>
        {epicsForView.map(ep => {
          const on = eff === ep.id
          return (
            <button key={ep.id} onClick={() => { setWeekEpica(on ? 'todas' : ep.id); setWeekFeature('todas'); setWeekIniciativa('todas') }} title={`Sólo ${ep.name}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 700, transition: 'background .12s, border-color .12s',
                border: on ? `1.5px solid ${ep.color}` : '1px solid rgba(15,35,64,0.12)',
                background: on ? hexA(ep.color, 0.12) : '#fff',
                color: on ? ep.color : 'rgba(20,35,61,0.6)' }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: ep.color, flexShrink: 0 }} />{ep.name}
            </button>
          )
        })}
        {/* Sub-filtro por Feature, en cascada: sólo con una épica elegida arriba (los Features viven
            dentro de ella). Mismo estado (weekFeature) para todas las vistas que usan este componente. */}
        {eff !== 'todas' && renderFeatureFilterChipsInline(eff, weekFeature, v => { setWeekFeature(v); setWeekIniciativa('todas') })}
        {/* Sub-sub-filtro por Iniciativa, un nivel más de cascada (sólo con un Feature concreto). */}
        {eff !== 'todas' && renderIniciativaFilterChipsInline(eff, weekFeature, weekIniciativa, setWeekIniciativa)}
      </span>
    )
  }

  const renderPlanWeek = () => {
    const monday = mondayISO(viewDate)
    const sunday = addDays(monday, 6)
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
    const inWeek = (t: EpicaTask) => !!t.plan && t.status !== ARCHIVED && t.plan >= monday && t.plan <= sunday
    // Épicas con tareas ESTA semana: son las únicas que aparecen en el filtro por épica.
    const weekEpics = activeEpics.filter(e => (e.tasks || []).some(inWeek))
    // Si el filtro apunta a una épica que no tiene tareas esta semana, se comporta como
    // "todas" (sin resetear el estado: al volver a una semana con esa épica, se reactiva).
    const effWeekEpica = weekEpics.some(e => e.id === weekEpica) ? weekEpica : 'todas'
    // Feature (sólo aplica con una épica elegida arriba — los Features viven dentro de ella).
    const matchWeekFeat = (t: EpicaTask) => (effWeekEpica === 'todas' || weekFeature === 'todas' || (weekFeature === 'sin' ? !t.featureId : t.featureId === weekFeature)) && matchWeekIni(t)
    // Tareas planeadas de la semana, agrupadas por día. Las de días pasados sin terminar
    // se muestran en su día (quedaron ahí), para no perderlas de vista.
    const byDay = new Map<string, { e: Epica; t: EpicaTask; i: number }[]>()
    days.forEach(d => byDay.set(d, []))
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
      if (t.status === ARCHIVED) return
      if (effWeekEpica !== 'todas' && e.id !== effWeekEpica) return
      if (weekDif !== 'todas' && (t.difficulty || '') !== weekDif) return
      if (!matchWeekFeat(t)) return
      taskDays(t).forEach(d => { if (byDay.has(d)) byDay.get(d)!.push({ e, t, i }) })   // la misma tarea en cada Día de trabajo
    }))
    // Filtro y orden compartidos con la vista de día (planFilter / planSort)
    const passF = (t: EpicaTask) => (planFilter === 'alta' ? t.priority === 'alta'
      : planFilter === 'vencidas' ? (() => { const dl = daysUntil(t.due); return dl != null && dl < 0 })()
      : planFilter === 'avance' ? (t.progressLog || []).some(x => x.d === t.plan)
      : planFilter === 'estancada' ? isStuck(t)
      : planFilter === 'multidia' ? isMultiDay(t)
      : planFilter === 'arrastre' ? isCarried(t)
      : true) && passWork(t, today)
    type WeekRow = { e: Epica; t: EpicaTask; i: number }
    const cmp = (a: WeekRow, b: WeekRow) => {
      // terminadas siempre al fondo de su columna
      const df = (a.t.status === 'Terminada' ? 1 : 0) - (b.t.status === 'Terminada' ? 1 : 0)
      if (df) return df
      if (planSort === 'prioridad') return (PRIO_RANK[a.t.priority || 'media'] - PRIO_RANK[b.t.priority || 'media']) || ((daysUntil(a.t.due) ?? 1e9) - (daysUntil(b.t.due) ?? 1e9))
      if (planSort === 'entrega') return (a.t.due || '9999-99').localeCompare(b.t.due || '9999-99')
      if (planSort === 'avance') return (b.t.progress || 0) - (a.t.progress || 0)
      if (planSort === 'epica') return a.e.name.localeCompare(b.e.name, 'es')
      if (planSort === 'roadmap') return cmpRoadmap(a, b)
      if (planSort === 'feature') return cmpFeature(a, b)
      return (a.t.planOrder ?? 1e9) - (b.t.planOrder ?? 1e9)
    }

    return (
      <>
      {/* Filtros y orden — mismos controles que en la vista de día */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '6px 0 12px', flexWrap: 'wrap' }}>
        {boardViewControls}
        {boardView === 'tablero' && (
          <select value={planSort} onChange={e => setPlanSort(e.target.value as typeof planSort)} title="Ordenar dentro de cada día" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
            <option value="plan">Orden manual</option>
            <option value="prioridad">Prioridad</option>
            <option value="entrega">Entrega</option>
            <option value="avance">Avance</option>
            <option value="epica">Épica</option>
            <option value="roadmap">Orden Roadmap</option>
            <option value="feature">Feature › iniciativa</option>
          </select>
        )}
        {([['todas', 'Todas'], ['alta', 'Alta'], ['vencidas', 'Vencidas'], ['avance', 'Con avance'], ['estancada', '🐌 Estancadas'], ['multidia', '⧗ Varios días'], ['arrastre', '⏳ Anteriores']] as [typeof planFilter, string][]).map(([k, label]) => {
          const on = planFilter === k
          return <button key={k} onClick={() => setPlanFilter(k)} style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 600, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.55)' }}>{label}</button>
        })}
        <span style={{ width: 1, height: 18, background: 'rgba(15,35,64,0.12)' }} />
        {/* Filtro por épica */}
        {/* Sólo lista las épicas con tareas ESTA semana (o "sin épicas" si no hay ninguna) */}
        {renderEpicaChips(weekEpics, effWeekEpica)}
        {/* Filtro por dificultad */}
        <select value={weekDif} onChange={e => setWeekDif(e.target.value as typeof weekDif)} title="Filtrar por dificultad" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: weekDif !== 'todas' ? '#10233F' : 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
          <option value="todas">Toda dificultad</option>
          <option value="facil">Fácil</option>
          <option value="media">Media</option>
          <option value="dificil">Difícil</option>
        </select>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.6)', cursor: 'pointer' }} title="Ocultar tareas completadas">
          <input type="checkbox" checked={boardHideDone} onChange={e => setBoardHideDone(e.target.checked)} /> Ocultar completadas
        </label>
        {(planFilter !== 'todas' || effWeekEpica !== 'todas' || weekDif !== 'todas') && (
          <button onClick={() => { setPlanFilter('todas'); setWeekEpica('todas'); setWeekDif('todas') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11, fontWeight: 700 }}>Limpiar</button>
        )}
      </div>

      {/* Resumen de la semana: cuántas actividades, pendientes, dificultad y trabajo estimado */}
      {(() => {
        const all = [...byDay.values()].flat().filter(x => passF(x.t) && x.t.status !== 'Esperando')
        if (all.length === 0) return null
        const pend = all.filter(x => x.t.status !== 'Terminada')
        const uniqAll = new Map<string, { e: Epica; t: EpicaTask; i: number }>(); all.forEach(x => { if (x.t.id) uniqAll.set(x.t.id, x) })
        const uniqAllN = uniqAll.size || all.length
        const uniqPend = [...uniqAll.values()].filter(x => x.t.status !== 'Terminada')
        const dc = { facil: 0, media: 0, dificil: 0, sin: 0 }
        uniqPend.forEach(x => { const d = x.t.difficulty; if (d === 'facil') dc.facil++; else if (d === 'dificil') dc.dificil++; else if (d === 'media') dc.media++; else dc.sin++ })
        const totMin = days.reduce((sum, d) => sum + (byDay.get(d) || []).filter(x => x.t.status !== 'Terminada' && passF(x.t)).reduce((s, x) => s + estMinForDay(x.t, d), 0), 0)
        const hmw = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return h && r ? `${h}h ${r}m` : h ? `${h}h` : `${r}m` }
        const pill = (c: string, bg: string, label: string, n: number) => n > 0
          ? <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 99, padding: '3px 10px', font: '700 11.5px var(--font-ui)', color: c, background: bg }}><span style={{ width: 7, height: 7, borderRadius: 99, background: c }} />{label} {n}</span>
          : null
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', margin: '0 0 12px', padding: '11px 14px', borderRadius: 14, background: '#FBFAF6', border: '1px solid rgba(15,35,64,0.08)' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span className="serif" style={{ fontSize: 22, fontWeight: 600, lineHeight: 1, color: '#10233F' }}>{uniqAllN} <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}>{uniqAllN === 1 ? 'actividad' : 'actividades'}</span></span>
              <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.55)', marginTop: 2 }}>{uniqPend.length} pendientes · <b style={{ color: '#A87A2C' }}>~{hmw(totMin)}</b> de trabajo estimado</span>
            </div>
            <span style={{ width: 1, height: 30, background: 'rgba(15,35,64,0.1)' }} />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ font: '700 9.5px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.4)', marginRight: 2 }}>dificultad</span>
              {pill('#5f8a52', 'rgba(95,138,82,0.12)', 'Fácil', dc.facil)}
              {pill('#A87A2C', 'rgba(168,122,44,0.12)', 'Media', dc.media)}
              {pill('#B0522E', 'rgba(176,82,46,0.12)', 'Difícil', dc.dificil)}
              {dc.sin > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 99, padding: '3px 10px', font: '700 11.5px var(--font-ui)', color: 'rgba(20,35,61,0.5)', background: 'rgba(15,35,64,0.05)' }}>sin dificultad {dc.sin}</span>}
            </div>
          </div>
        )
      })()}

      {boardView === 'tabla' ? renderDayTable((() => { const m = new Map<string, { e: Epica; t: EpicaTask; i: number }>(); [...byDay.values()].flat().filter(x => passF(x.t) && !(boardHideDone && x.t.status === 'Terminada')).forEach(x => { if (x.t.id && !m.has(x.t.id)) m.set(x.t.id, x) }); return [...m.values()] })()) : (() => {
      // Rutinas ("las diarias") + tablero en UN solo contenedor, para que las celdas
      // de rutina cuadren columna a columna con los días de abajo. El riel izquierdo
      // nombra las rutinas; cada columna trae sus celdas de ese día arriba.
      const routines = activeEpics.flatMap(e => (e.routines || []).map((r, ri) => ({ e, r, ri })))
        .filter(x => effWeekEpica === 'todas' || x.e.id === effWeekEpica)   // respetan el filtro por épica
      const showRoutines = routines.length > 0 && routinesOpen
      const HEADER_H = 46, ROW_H = 30, railW = 132
      // Tareas SIN día (sin plan): se arrastran a un día para agendarlas. Respetan
      // los filtros de épica y dificultad de la vista.
      const unsch = activeEpics.flatMap(e => (e.tasks || []).map((t, i) => ({ e, t, i })))
        .filter(x => !x.t.plan && x.t.status !== ARCHIVED && x.t.status !== 'Terminada'
          && (effWeekEpica === 'todas' || x.e.id === effWeekEpica)
          && (weekDif === 'todas' || (x.t.difficulty || '') === weekDif)
          && matchWeekFeat(x.t))
      return (
      <>
      {unsch.length > 0 && (
        <div style={{ marginBottom: 10, border: '1px solid rgba(15,35,64,0.08)', borderRadius: 12, background: '#FBFAF6', padding: '8px 11px' }}>
          <button onClick={() => setSinFechaOpen(o => !o)} aria-expanded={sinFechaOpen} style={{ display: 'flex', alignItems: 'center', gap: 7, width: '100%', border: 'none', background: 'transparent', cursor: 'pointer', padding: 0 }}>
            <span style={{ height: 6, width: 6, borderRadius: 99, background: '#5B6B86' }} />
            <span style={{ font: '700 9px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>Sin fecha</span>
            <span style={{ fontSize: 9.5, fontWeight: 800, color: 'rgba(20,35,61,0.45)' }}>{unsch.length}</span>
            {sinFechaOpen && <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.42)' }}>· arrastra una a un día para agendarla</span>}
            <span style={{ flex: 1 }} />
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" style={{ color: 'rgba(20,35,61,0.45)', transform: sinFechaOpen ? 'none' : 'rotate(-90deg)', transition: 'transform .15s' }}><path d="m6 9 6 6 6-6" /></svg>
          </button>
          {sinFechaOpen && (
            <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingTop: 9 }}>
              {unsch.map(x => {
                const { e, t } = x; const k = planKey(e.id, t); const dragging = weekDrag === k; const ps = prioStyle(t.priority)
                return (
                  <div key={k} onPointerDown={ev => onWeekDown(ev, k)} onPointerMove={onWeekMove} onPointerUp={() => onWeekUp(x)} onPointerCancel={onWeekCancel}
                    title={`${t.t} — arrastra a un día para agendarla`}
                    style={{ flexShrink: 0, width: 178, background: '#fff', border: '1px solid rgba(15,35,64,0.09)', borderLeft: `3px solid ${ps.accent}`, borderRadius: 9, padding: '7px 9px', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none', boxShadow: dragging ? '0 16px 26px -16px rgba(15,35,64,0.5)' : '0 1px 2px rgba(15,35,64,0.04)', opacity: weekDrag && !dragging ? 0.5 : 1, transform: dragging ? 'rotate(-1.5deg)' : 'none', transition: 'opacity .15s, box-shadow .15s' }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: '#16365F', lineHeight: 1.25, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{t.t}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 5, flexWrap: 'wrap' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: e.color }} />{e.name}</span>
                      {t.featureId && (() => { const feat = (e.features || []).find(f => f.id === t.featureId); return feat ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, color: feat.color || '#5B6B86' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: feat.color || '#5B6B86' }} />{feat.t}</span> : null })()}
                      {t.due && <span style={{ font: '700 9.5px var(--font-ui)', color: dueTone(t.due, false).c }}>{fmtDue(t.due)}</span>}
                      {t.difficulty && <DifDots d={t.difficulty} size={9} />}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
      <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 6, alignItems: 'flex-start' }}>
        {/* RIEL: nombres de las rutinas, alineados con sus celdas en cada columna */}
        {routines.length > 0 && (
          <div style={{ flex: `0 0 ${railW}px`, width: railW, boxSizing: 'border-box', border: '1px solid transparent' }}>
            <button onClick={() => setRoutinesOpen(o => !o)} aria-expanded={routinesOpen} title={routinesOpen ? 'Ocultar rutinas' : 'Mostrar rutinas'}
              style={{ height: HEADER_H, width: '100%', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 6, borderBottom: '1px solid transparent', border: 'none', background: 'transparent', cursor: 'pointer', padding: 0 }}>
              <span style={{ height: 6, width: 6, borderRadius: 99, background: '#A87A2C' }} />
              <span style={{ font: '700 9px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>Rutinas</span>
              <span style={{ fontSize: 9.5, fontWeight: 800, color: 'rgba(20,35,61,0.4)' }}>{routines.length}</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" style={{ marginLeft: 'auto', color: 'rgba(20,35,61,0.45)', transform: routinesOpen ? 'none' : 'rotate(-90deg)', transition: 'transform .15s' }}><path d="m6 9 6 6 6-6" /></svg>
            </button>
            {routinesOpen && routines.map(({ e, r, ri }) => {
              const wk = getRoutineWeek(r, monday); const n = wk.filter(Boolean).length
              const nc = n >= 5 ? '#2E6E6E' : n >= 3 ? '#A87A2C' : 'rgba(20,35,61,0.42)'
              return (
                <button key={e.id + ':' + ri} onClick={() => setRoutineStat({ eId: e.id, ri })} title={`Ver estadísticas de ${r.t}`}
                  style={{ height: ROW_H, width: '100%', boxSizing: 'border-box', borderTop: '1px solid rgba(15,35,64,0.05)', borderLeft: 'none', borderRight: 'none', borderBottom: 'none', display: 'flex', alignItems: 'center', gap: 6, background: 'transparent', cursor: 'pointer', padding: '0 2px', textAlign: 'left' }}>
                  <span style={{ width: 8, height: 8, borderRadius: 99, background: e.color, flexShrink: 0 }} />
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.t}</span>
                  <span style={{ marginLeft: 'auto', fontSize: 9.5, fontWeight: 800, color: nc, flexShrink: 0 }}>{n}/7</span>
                </button>
              )
            })}
          </div>
        )}
        {days.map(d => {
          const full = byDay.get(d)!.filter(x => passF(x.t))
          const list = full.filter(x => !(boardHideDone && x.t.status === 'Terminada')).sort(cmp)
          const isTd = d === today
          const past = d < today
          const wd = (new Date(d + 'T00:00:00').getDay() + 6) % 7   // 0 = lunes
          const isWeekend = wd >= 5
          const over = weekOverDay === d && !!weekDrag
          const pend = full.filter(x => x.t.status !== 'Terminada').length
          const done = full.length - pend
          const allDone = full.length > 0 && pend === 0
          const dayMin = full.filter(x => x.t.status !== 'Terminada').reduce((s, x) => s + estMinForDay(x.t, d), 0)
          const dayHrs = dayMin >= 60 ? `${Math.round(dayMin / 60 * 10) / 10}h` : `${dayMin}m`
          const overloaded = dayMin > 480   // más de ~8h planeadas en un día
          return (
            <div key={d} data-weekday={d}
              style={{ flex: '1 1 150px', minWidth: 150, maxWidth: 320, boxSizing: 'border-box', borderRadius: 14, background: over ? 'rgba(194,147,58,0.08)' : isTd ? 'rgba(194,147,58,0.05)' : isWeekend ? 'rgba(15,35,64,0.02)' : '#FBFAF6', border: over ? '1.5px dashed #C2933A' : isTd ? '1.5px solid rgba(194,147,58,0.5)' : '1px solid rgba(15,35,64,0.08)', overflow: 'hidden', opacity: past && !over ? 0.85 : 1, transition: 'background .15s, border-color .15s' }}>
              {/* Cabecera del día — altura fija para que las rutinas cuadren con el riel */}
              <div style={{ height: HEADER_H, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 7, padding: '0 10px', borderBottom: '1px solid rgba(15,35,64,0.06)' }}>
                <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: isTd ? '#A87A2C' : 'rgba(20,35,61,0.55)' }}>{DAYNAMES[wd].slice(0, 3)}</span>
                <span className="serif" style={{ fontSize: 18, fontWeight: 600, lineHeight: 1, color: isTd ? '#A87A2C' : '#10233F', fontVariantNumeric: 'tabular-nums' }}>{dayNum(d)}</span>
                {fcDot(d)}
                {list.length > 0 && (
                  <span style={{ height: 15, padding: '0 6px', borderRadius: 99, display: 'inline-flex', alignItems: 'center', font: '700 9.5px/1 var(--font-ui)', background: allDone ? 'rgba(62,142,142,0.14)' : 'rgba(194,147,58,0.14)', color: allDone ? '#2E6E6E' : '#A87A2C' }}>{allDone ? '✓' : `${done}/${full.length}`}</span>
                )}
                {dayMin > 0 && (
                  <span title={`≈ ${dayHrs} de trabajo estimado por dificultad${overloaded ? ' · demasiado, reparte algunas' : ''}`} style={{ height: 15, padding: '0 6px', borderRadius: 99, display: 'inline-flex', alignItems: 'center', font: '700 9.5px/1 var(--font-ui)', background: overloaded ? 'rgba(176,82,46,0.14)' : 'rgba(15,35,64,0.06)', color: overloaded ? '#B0522E' : 'rgba(20,35,61,0.5)' }}>~{dayHrs}</span>
                )}
                <span style={{ flex: 1 }} />
                <button onClick={() => newTaskForDay(d)} aria-label={`Nueva tarea para ${dateLabel(d)}`} title="Nueva tarea este día"
                  style={{ height: 22, width: 22, borderRadius: 6, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.55)', fontSize: 14, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
              </div>

              {/* Rutinas de este día — una celda por rutina, alineada con el riel de nombres */}
              {showRoutines && (
                <div style={{ padding: '0 8px', background: isTd ? 'rgba(194,147,58,0.03)' : 'transparent' }}>
                  {routines.map(({ e, r, ri }) => {
                    const on = getRoutineWeek(r, monday)[wd]; const future = d > today
                    return (
                      <div key={e.id + ':' + ri} style={{ height: ROW_H, boxSizing: 'border-box', borderTop: '1px solid rgba(15,35,64,0.05)', display: 'flex', alignItems: 'center' }}>
                        <button onClick={() => toggleRoutineWeekDay(e, ri, monday, wd)} aria-label={`${r.t} · ${DAYNAMES[wd]} ${dayNum(d)}`} title={`${r.t} · ${DAYNAMES[wd]} ${dayNum(d)}${on ? ' · hecha' : ''}`}
                          style={{ flex: 1, height: 22, borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', border: on ? 'none' : isTd ? '1.5px solid rgba(194,147,58,0.5)' : '1px solid rgba(15,35,64,0.12)', background: on ? e.color : future ? 'rgba(15,35,64,0.015)' : '#fff', opacity: future && !on ? 0.55 : 1, color: '#fff', transition: 'background .12s' }}>
                          {on && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}
                        </button>
                      </div>
                    )
                  })}
                  <div style={{ height: 1, background: 'rgba(15,35,64,0.08)', margin: '7px 0 1px' }} />
                </div>
              )}

              {/* Tarjetas del día */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7, padding: '8px', minHeight: 64 }}>
                {list.length === 0 && (
                  <button onClick={() => newTaskForDay(d)} style={{ borderRadius: 10, border: '1px dashed rgba(15,35,64,0.14)', background: 'transparent', padding: '14px 8px', textAlign: 'center', fontSize: 11, fontWeight: 600, color: over ? '#A87A2C' : 'rgba(20,35,61,0.4)', cursor: 'pointer' }}>{over ? 'Soltar aquí' : '+ Agregar'}</button>
                )}
                {list.map(x => {
                    const { e, t, i } = x
                    const k = planKey(e.id, t)
                    const dragging = weekDrag === k
                    const tdone = t.status === 'Terminada'
                    const ps = prioStyle(t.priority)
                    const dt = dueTone(t.due, tdone)
                    const dpFor = dayPlanFor(t, d)                 // sesión de ESTE día (multi-día)
                    const dayW = !tdone && doneOnDay(t, d)          // trabajado/hecho este día (◐)
                    return (
                      <div key={`${k}:${d}`}
                        onPointerDown={ev => onWeekDown(ev, k, d)} onPointerMove={onWeekMove}
                        onPointerUp={() => onWeekUp(x)} onPointerCancel={onWeekCancel}
                        title={`${t.t} — arrastra a otro día para reprogramar`}
                        style={{ position: 'relative', background: dayW ? 'rgba(194,147,58,0.08)' : '#fff', border: '1px solid rgba(15,35,64,0.09)', borderLeft: `3px solid ${tdone ? '#2E6E6E' : dayW ? '#C2933A' : ps.accent}`, borderRadius: 9, padding: '8px 9px', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none', boxShadow: dragging ? '0 16px 26px -16px rgba(15,35,64,0.5)' : '0 1px 2px rgba(15,35,64,0.04)', opacity: weekDrag && !dragging ? 0.5 : 1, transform: dragging ? 'rotate(-1.5deg)' : 'none', transition: 'opacity .15s, box-shadow .15s' }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7 }}>
                          <button onClick={ev => { ev.stopPropagation(); if (dpFor) toggleDayPlanDone(e, i, d); else if (!tdone) completeFromPlan(e, i); else uncompleteFromPlan(e, i) }} onPointerDown={ev => ev.stopPropagation()}
                            aria-label={dpFor ? 'Marcar trabajado este día' : (tdone ? 'Marcar sin terminar' : 'Marcar terminada')} title={dpFor ? (dpFor.done ? 'Trabajado este día · clic para desmarcar' : 'Marcar: trabajé este día') : (tdone ? 'Marcar sin terminar' : 'Marcar terminada')}
                            style={{ flexShrink: 0, marginTop: 1, height: 18, width: 18, borderRadius: 99, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', border: tdone ? 'none' : dayW ? '1.5px solid #C2933A' : '1.5px solid rgba(15,35,64,0.25)', background: tdone ? '#2E6E6E' : '#fff', color: tdone ? '#fff' : '#C2933A' }}>
                            {tdone ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg> : dayW ? <span style={{ fontSize: 10, lineHeight: 1 }}>◐</span> : null}
                          </button>
                          <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.25, color: tdone ? 'rgba(20,35,61,0.45)' : '#16365F', textDecoration: tdone ? 'line-through' : 'none' }}>{t.t}{taskDays(t).length > 1 && <span title={`En ${taskDays(t).length} días`} style={{ marginLeft: 4, font: '700 8.5px var(--font-ui)', color: '#7A6FB0' }}>🗓{taskDays(t).length}</span>}</div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', marginTop: 6, paddingLeft: 25 }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: e.color }} />{e.name}</span>
                          {t.featureId && (() => { const feat = (e.features || []).find(f => f.id === t.featureId); return feat ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, color: feat.color || '#5B6B86' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: feat.color || '#5B6B86' }} />{feat.t}</span> : null })()}
                          {t.due && <span style={{ font: '700 9.5px var(--font-ui)', color: dt.c, background: dt.bg, border: `1px solid ${dt.border}`, borderRadius: 99, padding: '1px 6px' }}>{fmtDue(t.due)}</span>}
                          {t.repeat && <span title={`Se repite ${repeatLabel(t.repeat)}`} style={{ font: '700 9.5px var(--font-ui)', color: REPEAT_TONE.c }}>↻</span>}
                          {/* Dificultad editable en la tarjeta: clic cicla sin fácil → media → difícil */}
                          <button onClick={ev => { ev.stopPropagation(); cycleDifficulty(e, i) }} onPointerDown={ev => ev.stopPropagation()}
                            title={t.difficulty ? `Dificultad: ${difStyle(t.difficulty).label} · clic para cambiar` : 'Poner dificultad'}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 3, cursor: 'pointer', border: 'none', borderRadius: 99, padding: t.difficulty ? '1px 6px' : '1px 3px', background: t.difficulty ? difStyle(t.difficulty).bg : 'transparent', color: t.difficulty ? difStyle(t.difficulty).c : 'rgba(20,35,61,0.4)' }}>
                            <DifDots d={t.difficulty} size={9} />{t.difficulty && <span style={{ font: '700 9.5px var(--font-ui)' }}>{difStyle(t.difficulty).label}</span>}
                          </button>
                          {typeof t.progress === 'number' && <span style={{ fontSize: 9.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span>}
                          {estMinForDay(t, d) > 0 && <span title={dayPlanFor(t, d)?.estMin ? 'Tu estimado ese día' : 'Estimado'} style={{ font: '700 9px var(--font-ui)', color: 'rgba(20,35,61,0.4)' }}>~{Math.round(estMinForDay(t, d) / 60 * 10) / 10}h</span>}
                          <button onClick={ev => { ev.stopPropagation(); setWeekMoveKey(weekMoveKey === k ? null : k) }} onPointerDown={ev => ev.stopPropagation()} title="Mover a otro día de la semana" aria-label="Mover a otro día" style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', border: 'none', background: 'transparent', color: weekMoveKey === k ? '#A87A2C' : 'rgba(20,35,61,0.4)', cursor: 'pointer', fontSize: 12, padding: '0 2px' }}>📅</button>
                        </div>
                        {weekMoveKey === k && (
                          <div onPointerDown={ev => ev.stopPropagation()} style={{ display: 'flex', gap: 3, marginTop: 7, paddingLeft: 25 }}>
                            {days.map((dd, di) => { const cur = t.plan === dd; return (
                              <button key={dd} onClick={ev => { ev.stopPropagation(); setTaskPlan(e, i, dd); setWeekMoveKey(null) }} onPointerDown={ev => ev.stopPropagation()} title={`Mover a ${DAYNAMES[di]} ${dayNum(dd)}`} style={{ flex: 1, height: 24, borderRadius: 6, cursor: 'pointer', border: cur ? 'none' : '1px solid rgba(15,35,64,0.14)', background: cur ? '#10233F' : '#fff', color: cur ? '#fff' : 'rgba(20,35,61,0.6)', font: '700 10px var(--font-ui)' }}>{['L', 'M', 'X', 'J', 'V', 'S', 'D'][di]}</button>
                            ) })}
                          </div>
                        )}
                      </div>
                    )
                  })}
              </div>
            </div>
          )
        })}
      </div>
      </>
      )
      })()}
      </>
    )
  }

  // Chip compacto reusable (vista Ajuste y multi-semana). `weekDays` = los 7 días de SU semana
  // (para el popover 📅). `fromDay` != null si viene de un día (habilita "Sin día").
  const ajusteChip = (x: { e: Epica; t: EpicaTask; i: number }, weekDays: string[], fromDay: string | null) => {
    const { e, t, i } = x; const k = planKey(e.id, t); const done = t.status === 'Terminada'; const dragging = weekDrag === k
    const workedDay = !done && !!fromDay && doneOnDay(t, fromDay)
    const dpFor = fromDay ? dayPlanFor(t, fromDay) : undefined
    const nDays = taskDays(t).length
    const dfd = difForDay(t, fromDay || t.plan || '')
    const em = estMinForDay(t, fromDay || t.plan || '')
    return (
      <div key={fromDay ? `${k}:${fromDay}` : k} style={{ position: 'relative' }}>
        <div onPointerDown={ev => onWeekDown(ev, k, fromDay || undefined)} onPointerMove={onWeekMove} onPointerUp={() => onWeekUp(x)} onPointerCancel={onWeekCancel}
          title={`${t.t} — clic para abrir · arrástrala a otro día`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 7, maxWidth: '100%', background: done ? '#fff' : workedDay ? 'rgba(194,147,58,0.10)' : '#fff', border: '1px solid rgba(15,35,64,0.10)', borderLeft: `3px solid ${done ? '#2E6E6E' : workedDay ? '#C2933A' : prioStyle(t.priority).accent}`, borderRadius: 8, padding: '5px 8px', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none', opacity: done ? 0.6 : (weekDrag && !dragging ? 0.5 : 1), boxShadow: dragging ? '0 12px 22px -14px rgba(15,35,64,0.5)' : 'none' }}>
          <button onClick={ev => { ev.stopPropagation(); if (dpFor && fromDay) toggleDayPlanDone(e, i, fromDay); else if (!done) completeFromPlan(e, i); else uncompleteFromPlan(e, i) }} onPointerDown={ev => ev.stopPropagation()} title={dpFor ? (dpFor.done ? 'Marcar: no trabajado ese día' : 'Marcar: trabajé este día') : (done ? 'Marcar sin terminar' : 'Marcar terminada')} style={{ flexShrink: 0, height: 15, width: 15, borderRadius: 99, cursor: 'pointer', border: done ? 'none' : workedDay ? '1.5px solid #C2933A' : '1.5px solid rgba(15,35,64,0.28)', background: done ? '#2E6E6E' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: done ? '#fff' : '#C2933A' }}>{done ? <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5"><path d="M20 6 9 17l-5-5" /></svg> : workedDay ? <span style={{ fontSize: 9, lineHeight: 1 }}>◐</span> : null}</button>
          <span style={{ width: 7, height: 7, borderRadius: 99, background: e.color, flexShrink: 0 }} />
          <span style={{ fontSize: 12, fontWeight: 600, color: done ? 'rgba(20,35,61,0.45)' : '#16365F', textDecoration: done ? 'line-through' : 'none', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</span>
          {dfd && <span title={`Dificultad ${difStyle(dfd).label}${dpFor?.difficulty ? ' (ese día)' : ''}`} style={{ flexShrink: 0, display: 'inline-flex' }}><DifDots d={dfd} size={8} /></span>}
          {em > 0 && <span style={{ flexShrink: 0, font: '700 9.5px var(--font-ui)', color: 'rgba(20,35,61,0.4)' }} title={dpFor?.estMin ? 'Tu estimado ese día' : 'Estimado'}>~{Math.round(em / 60 * 10) / 10}h</span>}
          {nDays > 1 && <span title={`Agendada en ${nDays} días`} style={{ flexShrink: 0, font: '700 8.5px var(--font-ui)', color: '#7A6FB0' }}>🗓{nDays}</span>}
          <button onClick={ev => { ev.stopPropagation(); setWeekMoveKey(weekMoveKey === k ? null : k) }} onPointerDown={ev => ev.stopPropagation()} title="Mover a otro día" style={{ flexShrink: 0, border: 'none', background: 'transparent', color: weekMoveKey === k ? '#A87A2C' : 'rgba(20,35,61,0.35)', cursor: 'pointer', fontSize: 12, padding: 0 }}>📅</button>
        </div>
        {weekMoveKey === k && (
          <div onPointerDown={ev => ev.stopPropagation()} style={{ position: 'absolute', top: 'calc(100% + 3px)', left: 0, zIndex: 20, display: 'flex', gap: 3, padding: 6, background: '#fff', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 10, boxShadow: '0 16px 30px -18px rgba(15,35,64,0.6)' }}>
            {weekDays.map((dd, di) => { const cur = t.plan === dd; return <button key={dd} onClick={ev => { ev.stopPropagation(); planTaskToDay(e, i, dd, { toast: true }); setWeekMoveKey(null) }} title={`Mover a ${DAYNAMES[di]} ${dayNum(dd)}`} style={{ height: 26, width: 26, borderRadius: 6, cursor: 'pointer', border: cur ? 'none' : '1px solid rgba(15,35,64,0.14)', background: cur ? '#10233F' : '#fff', color: cur ? '#fff' : 'rgba(20,35,61,0.6)', font: '700 10px var(--font-ui)' }}>{['L', 'M', 'X', 'J', 'V', 'S', 'D'][di]}</button> })}
            {fromDay && <button onClick={ev => { ev.stopPropagation(); setTaskPlan(e, i, ''); setWeekMoveKey(null) }} title="Quitar de la semana (sin día)" style={{ height: 26, padding: '0 8px', borderRadius: 6, cursor: 'pointer', border: '1px solid rgba(176,82,46,0.3)', background: 'rgba(176,82,46,0.06)', color: '#B0522E', font: '700 10px var(--font-ui)' }}>Sin día</button>}
          </div>
        )}
      </div>
    )
  }
  // Un carril de día (ancho completo) con sus chips. `items` sin ordenar; se ordena aquí.
  const ajusteLane = (d: string, items: { e: Epica; t: EpicaTask; i: number }[], weekDays: string[]) => {
    const sorted = [...items].sort((a, b) => ((a.t.status === 'Terminada' ? 1 : 0) - (b.t.status === 'Terminada' ? 1 : 0)) || ((a.t.planOrder ?? 1e9) - (b.t.planOrder ?? 1e9)))
    const isTd = d === today; const past = d < today
    const wd = (new Date(d + 'T00:00:00').getDay() + 6) % 7
    const over = weekOverDay === d && !!weekDrag
    const pendN = sorted.filter(x => x.t.status !== 'Terminada').length
    const doneN = sorted.length - pendN
    const dayMin = sorted.filter(x => x.t.status !== 'Terminada').reduce((s, x) => s + estMinForDay(x.t, d), 0)
    const dayHrs = dayMin >= 60 ? `${Math.round(dayMin / 60 * 10) / 10}h` : `${dayMin}m`
    const overloaded = dayMin > 480
    return (
      <div key={d} data-weekday={d} style={{ display: 'flex', gap: 12, alignItems: 'stretch', borderRadius: 14, background: over ? 'rgba(194,147,58,0.08)' : isTd ? 'rgba(194,147,58,0.04)' : '#FBFAF6', border: over ? '1.5px dashed #C2933A' : isTd ? '1.5px solid rgba(194,147,58,0.45)' : '1px solid rgba(15,35,64,0.08)', opacity: past && !over ? 0.9 : 1, transition: 'background .15s' }}>
        <div style={{ flex: '0 0 96px', width: 96, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 3, padding: '11px 12px', borderRight: '1px solid rgba(15,35,64,0.06)' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: isTd ? '#A87A2C' : 'rgba(20,35,61,0.55)' }}>{DAYNAMES[wd].slice(0, 3)}</span>
            <span className="serif" style={{ fontSize: 18, fontWeight: 600, lineHeight: 1, color: isTd ? '#A87A2C' : '#10233F', fontVariantNumeric: 'tabular-nums' }}>{dayNum(d)}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
            {sorted.length > 0 && <span style={{ font: '700 9.5px var(--font-ui)', color: doneN === sorted.length ? '#2E6E6E' : '#A87A2C' }}>{doneN}/{sorted.length}</span>}
            {dayMin > 0 && <span title={`≈ ${dayHrs} estimado por dificultad${overloaded ? ' · demasiado, reparte' : ''}`} style={{ borderRadius: 99, padding: '0 6px', font: '700 9.5px var(--font-ui)', color: overloaded ? '#B0522E' : 'rgba(20,35,61,0.5)', background: overloaded ? 'rgba(176,82,46,0.12)' : 'rgba(15,35,64,0.05)' }}>~{dayHrs}</span>}
          </div>
          <button onClick={() => newTaskForDay(d)} title="Nueva tarea este día" style={{ marginTop: 2, alignSelf: 'flex-start', height: 22, padding: '0 8px', borderRadius: 6, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.55)', font: '700 11px var(--font-ui)' }}>+ tarea</button>
        </div>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'flex-start', alignContent: 'flex-start', padding: '11px 12px' }}>
          {sorted.length === 0
            ? <span style={{ fontSize: 11.5, color: over ? '#A87A2C' : 'rgba(20,35,61,0.35)', padding: '4px 0' }}>{over ? 'Soltar aquí' : 'Sin actividades · arrastra una o toca “+ tarea”'}</span>
            : sorted.map(x => ajusteChip(x, weekDays, d))}
        </div>
      </div>
    )
  }

  /** Vista "Ajuste": carriles horizontales por día (ancho completo) con chips compactos,
   *  para VER muchas actividades de un vistazo y REPARTIRLAS por la semana (arrastrar o 📅).
   *  Resuelve el problema de las columnas angostas donde todo se amontona en un día. */
  const renderPlanAjuste = () => {
    const monday = mondayISO(viewDate)
    const sunday = addDays(monday, 6)
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
    const inWeek = (t: EpicaTask) => !!t.plan && t.status !== ARCHIVED && t.plan >= monday && t.plan <= sunday
    const weekEpics = activeEpics.filter(e => (e.tasks || []).some(inWeek))
    const effWeekEpica = weekEpics.some(e => e.id === weekEpica) ? weekEpica : 'todas'
    const passF = (t: EpicaTask) => (planFilter === 'alta' ? t.priority === 'alta'
      : planFilter === 'vencidas' ? (() => { const dl = daysUntil(t.due); return dl != null && dl < 0 })()
      : planFilter === 'avance' ? (t.progressLog || []).some(x => x.d === t.plan)
      : planFilter === 'estancada' ? isStuck(t)
      : planFilter === 'multidia' ? isMultiDay(t)
      : planFilter === 'arrastre' ? isCarried(t)
      : true) && passWork(t, today)
    const matchWeekFeat = (t: EpicaTask) => (effWeekEpica === 'todas' || weekFeature === 'todas' || (weekFeature === 'sin' ? !t.featureId : t.featureId === weekFeature)) && matchWeekIni(t)
    const matchF = (e: Epica, t: EpicaTask) => (effWeekEpica === 'todas' || e.id === effWeekEpica) && (weekDif === 'todas' || (t.difficulty || '') === weekDif) && passF(t) && matchWeekFeat(t)
    const byDay = new Map<string, { e: Epica; t: EpicaTask; i: number }[]>()
    days.forEach(d => byDay.set(d, []))
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => { if (t.status !== ARCHIVED && matchF(e, t)) taskDays(t).forEach(d => { if (byDay.has(d)) byDay.get(d)!.push({ e, t, i }) }) }))
    // Carga TOTAL del día (todas las épicas, SIN filtro): para estimar la carga real
    // aunque estés filtrando por una épica y muevas actividades.
    const byDayTotal = new Map<string, { e: Epica; t: EpicaTask }[]>()
    days.forEach(d => byDayTotal.set(d, []))
    activeEpics.forEach(e => (e.tasks || []).forEach(t => { if (t.status !== ARCHIVED && t.status !== 'Esperando') taskDays(t).forEach(d => { if (byDayTotal.has(d)) byDayTotal.get(d)!.push({ e, t }) }) }))
    const filtering = effWeekEpica !== 'todas' || weekFeature !== 'todas' || weekIniciativa !== 'todas' || weekDif !== 'todas' || planFilter !== 'todas' || workFilter !== ''
    const cmp = (a: { t: EpicaTask }, b: { t: EpicaTask }) => ((a.t.status === 'Terminada' ? 1 : 0) - (b.t.status === 'Terminada' ? 1 : 0)) || ((a.t.planOrder ?? 1e9) - (b.t.planOrder ?? 1e9))
    const sinDia = activeEpics.flatMap(e => (e.tasks || []).map((t, i) => ({ e, t, i }))).filter(x => taskDays(x.t).length === 0 && x.t.status !== ARCHIVED && x.t.status !== 'Terminada' && x.t.status !== 'Esperando' && matchF(x.e, x.t))
    const all = [...byDay.values()].flat().filter(x => x.t.status !== 'Esperando')
    const pend = all.filter(x => x.t.status !== 'Terminada')
    // Únicas: una tarea multi-día cuenta UNA vez para "N actividades" y la dificultad (aunque salga en varios días).
    const uniqAll = new Map<string, { e: Epica; t: EpicaTask; i: number }>(); all.forEach(x => { if (x.t.id) uniqAll.set(x.t.id, x) })
    const uniqAllN = uniqAll.size || all.length
    const uniqPend = [...uniqAll.values()].filter(x => x.t.status !== 'Terminada')
    // Horas: suma el estimado POR DÍA de cada aparición (multi-día NO se cuenta de más).
    const totMin = days.reduce((sum, d) => sum + (byDay.get(d) || []).filter(x => x.t.status !== 'Terminada').reduce((s, x) => s + estMinForDay(x.t, d), 0), 0)
    const dc = { facil: 0, media: 0, dificil: 0, sin: 0 }; uniqPend.forEach(x => { const d = x.t.difficulty; if (d === 'facil') dc.facil++; else if (d === 'dificil') dc.dificil++; else if (d === 'media') dc.media++; else dc.sin++ })
    const hmw = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return h && r ? `${h}h ${r}m` : h ? `${h}h` : `${r}m` }

    const chip = (x: { e: Epica; t: EpicaTask; i: number }, fromDay: string | null, laneList?: { e: Epica; t: EpicaTask; i: number }[]) => {
      const { e, t, i } = x; const k = planKey(e.id, t); const done = t.status === 'Terminada'; const dragging = weekDrag === k
      // ¿Se trabajó ESTE día? (hay avance en la bitácora con la fecha del carril). Se pinta en dorado
      // aunque no esté terminada, para que se note que ese día sí le metiste mano.
      const workedMinDay = fromDay ? (t.progressLog || []).filter(p => p.d === fromDay).reduce((s, p) => s + (typeof (p as { min?: number }).min === 'number' ? (p as { min?: number }).min! : 0), 0) : 0
      const workedDay = !done && !!fromDay && doneOnDay(t, fromDay)
      const nDays = taskDays(t).length
      const dpFor = fromDay ? dayPlanFor(t, fromDay) : undefined   // sesión de ESTE día (si la tarea es multi-día)
      return (
        <div key={fromDay ? `${k}:${fromDay}` : k} style={{ position: 'relative' }}>
          <div onPointerDown={ev => onWeekDown(ev, k, fromDay || undefined)} onPointerMove={onWeekMove} onPointerUp={() => onWeekUp(x)} onPointerCancel={onWeekCancel}
            title={`${t.t} — clic para abrir · arrástrala a otro día${workedDay ? `\n◐ trabajada este día${workedMinDay > 0 ? ` · ${Math.round(workedMinDay)}m` : ''}` : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 7, maxWidth: '100%', background: done ? '#fff' : workedDay ? 'rgba(194,147,58,0.10)' : '#fff', border: '1px solid rgba(15,35,64,0.10)', borderLeft: `3px solid ${done ? '#2E6E6E' : workedDay ? '#C2933A' : prioStyle(t.priority).accent}`, borderRadius: 8, padding: '5px 8px', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none', opacity: done ? 0.6 : (weekDrag && !dragging ? 0.5 : 1), boxShadow: dragging ? '0 12px 22px -14px rgba(15,35,64,0.5)' : 'none' }}>
            <button onClick={ev => { ev.stopPropagation(); if (dpFor && fromDay) toggleDayPlanDone(e, i, fromDay); else if (!done) completeFromPlan(e, i); else uncompleteFromPlan(e, i) }} onPointerDown={ev => ev.stopPropagation()} title={dpFor ? (dpFor.done ? 'Marcar: no trabajado ese día' : 'Marcar: trabajé este día') : (done ? 'Marcar sin terminar' : 'Marcar terminada')} style={{ flexShrink: 0, height: 15, width: 15, borderRadius: 99, cursor: 'pointer', border: done ? 'none' : workedDay ? '1.5px solid #C2933A' : '1.5px solid rgba(15,35,64,0.28)', background: done ? '#2E6E6E' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: done ? '#fff' : '#C2933A' }}>{done ? <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5"><path d="M20 6 9 17l-5-5" /></svg> : workedDay ? <span style={{ fontSize: 9, lineHeight: 1 }}>◐</span> : null}</button>
            <span style={{ width: 7, height: 7, borderRadius: 99, background: e.color, flexShrink: 0 }} />
            {/* Número de orden ese día (sólo lectura; en Ajuste se reordena arrastrando entre días) */}
            {laneList && !done && (() => { const op = laneList.findIndex(y => planKey(y.e.id, y.t) === k); return op >= 0 ? <span style={{ flexShrink: 0, display: 'inline-flex' }}>{orderNum(k, op, false, false)}</span> : null })()}
            <span style={{ fontSize: 12, fontWeight: 600, color: done ? 'rgba(20,35,61,0.45)' : '#16365F', textDecoration: done ? 'line-through' : 'none', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</span>
            {(() => { const dfd = difForDay(t, fromDay || t.plan || ''); return dfd ? <span title={`Dificultad ${difStyle(dfd).label}${dayPlanFor(t, fromDay || '')?.difficulty ? ' (ese día)' : ''}`} style={{ flexShrink: 0, display: 'inline-flex' }}><DifDots d={dfd} size={8} /></span> : null })()}
            {/* Chip de tiempo (claro y tocable · sin abrir la tarea) */}
            {rowTimeChip(k, e, i, t, fromDay || t.plan || '')}
            {/* Marca "En espera" (sólo si ya lo está; se marca desde Día/Detalle/detalle) */}
            {t.status === 'Esperando' && rowWaitChip(k, e, i, t)}
            {nDays > 1 && <span title={`Agendada en ${nDays} días`} style={{ flexShrink: 0, font: '700 8.5px var(--font-ui)', color: '#7A6FB0' }}>🗓{nDays}</span>}
            <button onClick={ev => { ev.stopPropagation(); setWeekMoveKey(weekMoveKey === k ? null : k) }} onPointerDown={ev => ev.stopPropagation()} title="Mover a otro día" style={{ flexShrink: 0, border: 'none', background: 'transparent', color: weekMoveKey === k ? '#A87A2C' : 'rgba(20,35,61,0.35)', cursor: 'pointer', fontSize: 12, padding: 0 }}>📅</button>
          </div>
          {weekMoveKey === k && (
            <div onPointerDown={ev => ev.stopPropagation()} style={{ position: 'absolute', top: 'calc(100% + 3px)', left: 0, zIndex: 20, display: 'flex', gap: 3, padding: 6, background: '#fff', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 10, boxShadow: '0 16px 30px -18px rgba(15,35,64,0.6)' }}>
              {days.map((dd, di) => { const cur = t.plan === dd; return <button key={dd} onClick={ev => { ev.stopPropagation(); planTaskToDay(e, i, dd, { toast: true }); setWeekMoveKey(null) }} title={`Mover a ${DAYNAMES[di]} ${dayNum(dd)}`} style={{ height: 26, width: 26, borderRadius: 6, cursor: 'pointer', border: cur ? 'none' : '1px solid rgba(15,35,64,0.14)', background: cur ? '#10233F' : '#fff', color: cur ? '#fff' : 'rgba(20,35,61,0.6)', font: '700 10px var(--font-ui)' }}>{['L', 'M', 'X', 'J', 'V', 'S', 'D'][di]}</button> })}
              {fromDay && <button onClick={ev => { ev.stopPropagation(); setTaskPlan(e, i, ''); setWeekMoveKey(null) }} title="Quitar de la semana (sin día)" style={{ height: 26, padding: '0 8px', borderRadius: 6, cursor: 'pointer', border: '1px solid rgba(176,82,46,0.3)', background: 'rgba(176,82,46,0.06)', color: '#B0522E', font: '700 10px var(--font-ui)' }}>Sin día</button>}
            </div>
          )}
        </div>
      )
    }

    return (
      <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '6px 0 12px', flexWrap: 'wrap' }}>
        {renderEpicaChips(weekEpics, effWeekEpica)}
        <select value={weekDif} onChange={e => setWeekDif(e.target.value as typeof weekDif)} title="Filtrar por dificultad" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: weekDif !== 'todas' ? '#10233F' : 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
          <option value="todas">Toda dificultad</option><option value="facil">Fácil</option><option value="media">Media</option><option value="dificil">Difícil</option>
        </select>
        {(effWeekEpica !== 'todas' || weekDif !== 'todas' || planFilter !== 'todas') && <button onClick={() => { setPlanFilter('todas'); setWeekEpica('todas'); setWeekDif('todas') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11, fontWeight: 700 }}>Limpiar</button>}
      </div>

      {all.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', margin: '0 0 12px', padding: '11px 14px', borderRadius: 14, background: '#FBFAF6', border: '1px solid rgba(15,35,64,0.08)' }}>
          <span className="serif" style={{ fontSize: 22, fontWeight: 600, lineHeight: 1, color: '#10233F' }}>{uniqAllN} <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}>{uniqAllN === 1 ? 'actividad' : 'actividades'}</span></span>
          <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.55)' }} title="Horas = suma del estimado de cada día (una tarea en varios días suma sus porciones, no de más).">{uniqPend.length} pendientes · <b style={{ color: '#A87A2C' }}>~{hmw(totMin)}</b> estimado</span>
          <span style={{ width: 1, height: 26, background: 'rgba(15,35,64,0.1)' }} />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {dc.facil > 0 && <span style={{ borderRadius: 99, padding: '3px 9px', font: '700 11px var(--font-ui)', color: '#5f8a52', background: 'rgba(95,138,82,0.12)' }}>Fácil {dc.facil}</span>}
            {dc.media > 0 && <span style={{ borderRadius: 99, padding: '3px 9px', font: '700 11px var(--font-ui)', color: '#A87A2C', background: 'rgba(168,122,44,0.12)' }}>Media {dc.media}</span>}
            {dc.dificil > 0 && <span style={{ borderRadius: 99, padding: '3px 9px', font: '700 11px var(--font-ui)', color: '#B0522E', background: 'rgba(176,82,46,0.12)' }}>Difícil {dc.dificil}</span>}
            {dc.sin > 0 && <span style={{ borderRadius: 99, padding: '3px 9px', font: '700 11px var(--font-ui)', color: 'rgba(20,35,61,0.5)', background: 'rgba(15,35,64,0.05)' }}>sin dif {dc.sin}</span>}
          </div>
          <button onClick={() => balanceWeek(monday)} title={`Mueve tareas de días con más de ${dayCapacity || 8}h a los días más ligeros de la semana`} style={{ marginLeft: 'auto', cursor: 'pointer', borderRadius: 9, padding: '6px 12px', font: '700 12px var(--font-ui)', border: '1px solid rgba(122,111,176,0.4)', background: 'rgba(122,111,176,0.08)', color: '#5F5596', whiteSpace: 'nowrap' }}>⚖ Balancear</button>
        </div>
      )}

      {sinDia.length > 0 && (
        <div style={{ marginBottom: 12, borderRadius: 14, border: '1px dashed rgba(15,35,64,0.16)', background: 'rgba(15,35,64,0.015)', overflow: 'hidden' }}>
          <button onClick={() => setSinDiaOpen(o => !o)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', border: 'none', background: 'transparent', padding: '10px 14px' }}>
            <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.55)' }}>Sin día</span>
            <span style={{ font: '800 11px var(--font-ui)', color: '#A87A2C' }}>{sinDia.length}</span>
            <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.45)' }}>· mándalas a un día con 📅 o arrástralas</span>
            <span style={{ marginLeft: 'auto', fontSize: 12, color: 'rgba(20,35,61,0.45)', transform: sinDiaOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>▾</span>
          </button>
          {sinDiaOpen && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '0 14px 12px' }}>{sinDia.slice(0, 60).map(x => chip(x, null))}</div>}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {days.map(d => {
          const items = byDay.get(d)!.sort(cmp)
          const isTd = d === today; const past = d < today
          const wd = (new Date(d + 'T00:00:00').getDay() + 6) % 7
          const over = weekOverDay === d && !!weekDrag
          const pendN = items.filter(x => x.t.status !== 'Terminada').length
          const doneN = items.length - pendN
          const dayMin = items.filter(x => x.t.status !== 'Terminada').reduce((s, x) => s + estMinForDay(x.t, d), 0)
          const dayHrs = dayMin >= 60 ? `${Math.round(dayMin / 60 * 10) / 10}h` : `${dayMin}m`
          const overloaded = dayMin > 480
          return (
            <div key={d} data-weekday={d} style={{ display: 'flex', gap: 12, alignItems: 'stretch', borderRadius: 14, background: over ? 'rgba(194,147,58,0.08)' : isTd ? 'rgba(194,147,58,0.04)' : '#FBFAF6', border: over ? '1.5px dashed #C2933A' : isTd ? '1.5px solid rgba(194,147,58,0.45)' : '1px solid rgba(15,35,64,0.08)', opacity: past && !over ? 0.9 : 1, transition: 'background .15s' }}>
              <div style={{ flex: filtering ? '0 0 122px' : '0 0 96px', width: filtering ? 122 : 96, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 3, padding: '11px 12px', borderRight: '1px solid rgba(15,35,64,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                  <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: isTd ? '#A87A2C' : 'rgba(20,35,61,0.55)' }}>{DAYNAMES[wd].slice(0, 3)}</span>
                  <span className="serif" style={{ fontSize: 18, fontWeight: 600, lineHeight: 1, color: isTd ? '#A87A2C' : '#10233F', fontVariantNumeric: 'tabular-nums' }}>{dayNum(d)}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                  {/* Contador del día: SIEMPRE el total real del día (todas las épicas, incluidas las
                      hechas), aunque haya filtro. Al filtrar se añade cuántas coinciden con el filtro. */}
                  {(() => {
                    const tot = byDayTotal.get(d) || []
                    const totLen = tot.length || items.length
                    if (totLen === 0) return null
                    const totDone = tot.length ? tot.filter(x => x.t.status === 'Terminada').length : doneN
                    return <span title={filtering ? `${totDone} hechas de ${totLen} actividades ese día (total, todas las épicas). ${items.length} coinciden con el filtro.` : `${totDone} hechas de ${totLen}`} style={{ font: '700 9.5px var(--font-ui)', color: totDone === totLen ? '#2E6E6E' : '#A87A2C' }}>{totDone}/{totLen}{filtering && items.length !== totLen && <span style={{ color: 'rgba(20,35,61,0.4)' }}> · {items.length} filtr.</span>}</span>
                  })()}
                  {dayMin > 0 && <span title={`≈ ${dayHrs} estimado por dificultad${overloaded ? ' · demasiado, reparte' : ''}`} style={{ borderRadius: 99, padding: '0 6px', font: '700 9.5px var(--font-ui)', color: overloaded ? '#B0522E' : 'rgba(20,35,61,0.5)', background: overloaded ? 'rgba(176,82,46,0.12)' : 'rgba(15,35,64,0.05)' }}>~{dayHrs}</span>}
                </div>
                {/* Carga TOTAL del día (TODAS las épicas, sin filtro) — visible al filtrar. */}
                {filtering && (() => {
                  const totPend = byDayTotal.get(d)!.filter(x => x.t.status !== 'Terminada')
                  if (totPend.length === 0) return null
                  const withDif = totPend.filter(x => difForDay(x.t, d))
                  const tMin = withDif.reduce((s, x) => s + estMinForDay(x.t, d), 0)   // sólo las que tienen dificultad (ese día)
                  const tHrs = tMin >= 60 ? `${Math.round(tMin / 60 * 10) / 10}h` : `${tMin}m`
                  const tOver = tMin > 480
                  const nSin = totPend.length - withDif.length
                  const tdc = { facil: 0, media: 0, dificil: 0 }; withDif.forEach(x => { const dd = difForDay(x.t, d); if (dd === 'facil') tdc.facil++; else if (dd === 'dificil') tdc.dificil++; else tdc.media++ })
                  return (
                    <div title={`Carga TOTAL del día (todas las épicas): ${totPend.length} actividades pendientes.\n~${tHrs} estimado sólo de las que tienen dificultad (fácil 45m · media 2h · difícil 4h).${nSin ? `\n${nSin} sin dificultad (no se estiman).` : ''}`} style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', marginTop: 2, paddingTop: 3, borderTop: '1px dashed rgba(15,35,64,0.1)' }}>
                      <span style={{ font: '700 8px/1 var(--font-ui)', letterSpacing: '.05em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.4)' }}>Todo el día</span>
                      <span style={{ font: '800 11px var(--font-ui)', color: tOver ? '#B0522E' : '#10233F' }}>{totPend.length}</span>
                      {tdc.facil > 0 && <span title="Fácil" style={{ font: '700 8.5px var(--font-ui)', color: '#5f8a52' }}>F{tdc.facil}</span>}
                      {tdc.media > 0 && <span title="Media" style={{ font: '700 8.5px var(--font-ui)', color: '#A87A2C' }}>M{tdc.media}</span>}
                      {tdc.dificil > 0 && <span title="Difícil" style={{ font: '700 8.5px var(--font-ui)', color: '#B0522E' }}>D{tdc.dificil}</span>}
                      {nSin > 0 && <span title="Sin dificultad (no se estiman)" style={{ font: '700 8.5px var(--font-ui)', color: 'rgba(20,35,61,0.4)' }}>·{nSin} s/dif</span>}
                      {tMin > 0 && <span title="Estimado por dificultad" style={{ font: '700 9px var(--font-ui)', color: tOver ? '#B0522E' : 'rgba(20,35,61,0.45)' }}>~{tHrs}</span>}
                    </div>
                  )
                })()}
                <button onClick={() => newTaskForDay(d)} title="Nueva tarea este día" style={{ marginTop: 2, alignSelf: 'flex-start', height: 22, padding: '0 8px', borderRadius: 6, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.55)', font: '700 11px var(--font-ui)' }}>+ tarea</button>
              </div>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'flex-start', alignContent: 'flex-start', padding: '11px 12px' }}>
                {items.length === 0
                  ? <span style={{ fontSize: 11.5, color: over ? '#A87A2C' : 'rgba(20,35,61,0.35)', padding: '4px 0' }}>{over ? 'Soltar aquí' : 'Sin actividades · arrastra una o toca “+ tarea”'}</span>
                  : items.map(x => chip(x, d, items))}
              </div>
            </div>
          )
        })}
      </div>
      </>
    )
  }

  /** Vista "Ajuste" MULTI-SEMANA (2 y 3 semanas): por cada semana, un bloque colapsable con
   *  su resumen + los 7 carriles de día con chips compactos. Mismo enfoque que Ajuste, pero
   *  a través de varias semanas (para repartir con más horizonte). */
  const renderSprintAjuste = (weekMondays: string[]) => {
    const hStart = weekMondays[0]
    const hEnd = addDays(weekMondays[weekMondays.length - 1], 6)
    const inHorizon = (t: EpicaTask) => !!t.plan && t.status !== ARCHIVED && t.plan >= hStart && t.plan <= hEnd
    const horizonEpics = activeEpics.filter(e => (e.tasks || []).some(inHorizon))
    const effEpica = horizonEpics.some(e => e.id === weekEpica) ? weekEpica : 'todas'
    const passF = (t: EpicaTask) => (planFilter === 'alta' ? t.priority === 'alta'
      : planFilter === 'vencidas' ? (() => { const dl = daysUntil(t.due); return dl != null && dl < 0 })()
      : planFilter === 'avance' ? (t.progressLog || []).some(x => x.d === t.plan)
      : planFilter === 'estancada' ? isStuck(t)
      : planFilter === 'multidia' ? isMultiDay(t)
      : planFilter === 'arrastre' ? isCarried(t)
      : true) && passWork(t, today)
    const matchHorFeat = (t: EpicaTask) => (effEpica === 'todas' || weekFeature === 'todas' || (weekFeature === 'sin' ? !t.featureId : t.featureId === weekFeature)) && matchWeekIni(t)
    const matchF = (e: Epica, t: EpicaTask) => (effEpica === 'todas' || e.id === effEpica) && (weekDif === 'todas' || (t.difficulty || '') === weekDif) && passF(t) && matchHorFeat(t)
    const sinDia = activeEpics.flatMap(e => (e.tasks || []).map((t, i) => ({ e, t, i }))).filter(x => taskDays(x.t).length === 0 && x.t.status !== ARCHIVED && x.t.status !== 'Terminada' && x.t.status !== 'Esperando' && matchF(x.e, x.t))
    const firstWeekDays = Array.from({ length: 7 }, (_, k) => addDays(weekMondays[0], k))
    const hmw = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return h && r ? `${h}h ${r}m` : h ? `${h}h` : `${r}m` }
    const thisMon = mondayISO(today)
    return (
      <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '6px 0 12px', flexWrap: 'wrap' }}>
        {renderEpicaChips(horizonEpics, effEpica)}
        <select value={weekDif} onChange={e => setWeekDif(e.target.value as typeof weekDif)} title="Filtrar por dificultad" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: weekDif !== 'todas' ? '#10233F' : 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
          <option value="todas">Toda dificultad</option><option value="facil">Fácil</option><option value="media">Media</option><option value="dificil">Difícil</option>
        </select>
        {(effEpica !== 'todas' || weekDif !== 'todas' || planFilter !== 'todas') && <button onClick={() => { setPlanFilter('todas'); setWeekEpica('todas'); setWeekDif('todas') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11, fontWeight: 700 }}>Limpiar</button>}
      </div>

      {sinDia.length > 0 && (
        <div style={{ marginBottom: 12, borderRadius: 14, border: '1px dashed rgba(15,35,64,0.16)', background: 'rgba(15,35,64,0.015)', overflow: 'hidden' }}>
          <button onClick={() => setSinDiaOpen(o => !o)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', border: 'none', background: 'transparent', padding: '10px 14px' }}>
            <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.55)' }}>Sin día</span>
            <span style={{ font: '800 11px var(--font-ui)', color: '#A87A2C' }}>{sinDia.length}</span>
            <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.45)' }}>· mándalas a un día con 📅 (van a la 1ª semana) o arrástralas</span>
            <span style={{ marginLeft: 'auto', fontSize: 12, color: 'rgba(20,35,61,0.45)', transform: sinDiaOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>▾</span>
          </button>
          {sinDiaOpen && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '0 14px 12px' }}>{sinDia.slice(0, 60).map(x => ajusteChip(x, firstWeekDays, null))}</div>}
        </div>
      )}

      {weekMondays.map(wm => {
        const days = Array.from({ length: 7 }, (_, k) => addDays(wm, k))
        const byDay = new Map<string, { e: Epica; t: EpicaTask; i: number }[]>()
        days.forEach(d => byDay.set(d, []))
        activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => { if (t.status !== ARCHIVED && matchF(e, t)) taskDays(t).forEach(d => { if (byDay.has(d)) byDay.get(d)!.push({ e, t, i }) }) }))
        const all = [...byDay.values()].flat().filter(x => x.t.status !== 'Esperando'); const pend = all.filter(x => x.t.status !== 'Terminada')
        const uniqW = new Map<string, { e: Epica; t: EpicaTask; i: number }>(); all.forEach(x => { if (x.t.id) uniqW.set(x.t.id, x) })
        const uniqWN = uniqW.size || all.length
        const uniqWPend = [...uniqW.values()].filter(x => x.t.status !== 'Terminada').length
        const wMin = days.reduce((sum, d) => sum + (byDay.get(d) || []).filter(x => x.t.status !== 'Terminada').reduce((s, x) => s + estMinForDay(x.t, d), 0), 0)
        // Semanas con tareas: abiertas por defecto. Semanas VACÍAS: colapsadas por defecto
        // (para no mostrar 7 carriles vacíos). El clic invierte el default en ambos casos.
        const collapsed = all.length > 0 ? sprintCollapsed.has(wm) : !sprintCollapsed.has(wm)
        const isThisWeek = wm === thisMon
        return (
          <div key={wm} style={{ marginBottom: 14, border: `1px solid ${isThisWeek ? 'rgba(194,147,58,0.35)' : 'rgba(15,35,64,0.08)'}`, borderRadius: 16, overflow: 'hidden' }}>
            <button onClick={() => setSprintCollapsed(s => { const n = new Set(s); if (n.has(wm)) n.delete(wm); else n.add(wm); return n })} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', cursor: 'pointer', border: 'none', background: isThisWeek ? 'rgba(194,147,58,0.08)' : '#FBFAF6', padding: '11px 14px' }}>
              <span className="serif" style={{ fontSize: 16, fontWeight: 600, color: '#10233F' }}>{weekRangeLabel(wm)}</span>
              {isThisWeek && <span style={{ font: '700 9px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: '#A87A2C', border: '1px solid rgba(194,147,58,0.4)', borderRadius: 99, padding: '1px 7px' }}>Esta semana</span>}
              <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.55)' }}>{uniqWN} act · {uniqWPend} pend · <b style={{ color: '#A87A2C' }}>~{hmw(wMin)}</b></span>
              <span style={{ marginLeft: 'auto', fontSize: 12, color: 'rgba(20,35,61,0.45)', transform: collapsed ? 'rotate(-90deg)' : 'none', transition: 'transform .15s' }}>▾</span>
            </button>
            {!collapsed && <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10 }}>{days.map(d => ajusteLane(d, byDay.get(d)!, days))}</div>}
          </div>
        )
      })}
      </>
    )
  }

  /** Vista multi-semana (2 sem / 3 sem / mes) tipo sprint: una columna por semana,
   *  con las tareas agrupadas por día. Arrastra una tarjeta a otra semana para
   *  reprogramarla (mismo día de la semana). Comparte filtros con la vista semana. */
  const renderPlanSprint = (weekMondays: string[]) => {
    const hStart = weekMondays[0]
    const hEnd = addDays(weekMondays[weekMondays.length - 1], 6)
    const inHorizon = (t: EpicaTask) => !!t.plan && t.status !== ARCHIVED && t.plan >= hStart && t.plan <= hEnd
    const horizonEpics = activeEpics.filter(e => (e.tasks || []).some(inHorizon))
    const effEpica = horizonEpics.some(e => e.id === weekEpica) ? weekEpica : 'todas'
    const passF = (t: EpicaTask) => (planFilter === 'alta' ? t.priority === 'alta'
      : planFilter === 'vencidas' ? (() => { const dl = daysUntil(t.due); return dl != null && dl < 0 })()
      : planFilter === 'avance' ? (t.progressLog || []).some(x => x.d === t.plan)
      : planFilter === 'estancada' ? isStuck(t)
      : planFilter === 'multidia' ? isMultiDay(t)
      : planFilter === 'arrastre' ? isCarried(t)
      : true) && passWork(t, today)
    const matchHorFeat = (t: EpicaTask) => (effEpica === 'todas' || weekFeature === 'todas' || (weekFeature === 'sin' ? !t.featureId : t.featureId === weekFeature)) && matchWeekIni(t)
    type Row = { e: Epica; t: EpicaTask; i: number }
    const cmp = (a: Row, b: Row) => {
      const df = (a.t.status === 'Terminada' ? 1 : 0) - (b.t.status === 'Terminada' ? 1 : 0)
      if (df) return df
      if (planSort === 'prioridad') return (PRIO_RANK[a.t.priority || 'media'] - PRIO_RANK[b.t.priority || 'media']) || ((daysUntil(a.t.due) ?? 1e9) - (daysUntil(b.t.due) ?? 1e9))
      if (planSort === 'entrega') return (a.t.due || '9999-99').localeCompare(b.t.due || '9999-99')
      if (planSort === 'avance') return (b.t.progress || 0) - (a.t.progress || 0)
      if (planSort === 'epica') return a.e.name.localeCompare(b.e.name, 'es')
      if (planSort === 'roadmap') return cmpRoadmap(a, b)
      if (planSort === 'feature') return cmpFeature(a, b)
      return (a.t.planOrder ?? 1e9) - (b.t.planOrder ?? 1e9)
    }
    const cols = weekMondays.map(mon => {
      const sun = addDays(mon, 6)
      const items: Row[] = []
      activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
        if (!t.plan || t.status === ARCHIVED || t.plan < mon || t.plan > sun) return
        if (effEpica !== 'todas' && e.id !== effEpica) return
        if (weekDif !== 'todas' && (t.difficulty || '') !== weekDif) return
        if (!passF(t)) return
        if (!matchHorFeat(t)) return
        items.push({ e, t, i })
      }))
      return { mon, sun, items }
    })

    return (
      <>
      {/* Filtros — iguales que en la vista semana */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '6px 0 12px', flexWrap: 'wrap' }}>
        {boardViewControls}
        {boardView === 'tablero' && (
          <select value={planSort} onChange={e => setPlanSort(e.target.value as typeof planSort)} title="Ordenar dentro de cada día" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
            <option value="plan">Orden manual</option>
            <option value="prioridad">Prioridad</option>
            <option value="entrega">Entrega</option>
            <option value="avance">Avance</option>
            <option value="epica">Épica</option>
            <option value="roadmap">Orden Roadmap</option>
            <option value="feature">Feature › iniciativa</option>
          </select>
        )}
        {([['todas', 'Todas'], ['alta', 'Alta'], ['vencidas', 'Vencidas'], ['avance', 'Con avance'], ['estancada', '🐌 Estancadas'], ['multidia', '⧗ Varios días'], ['arrastre', '⏳ Anteriores']] as [typeof planFilter, string][]).map(([k, label]) => {
          const on = planFilter === k
          return <button key={k} onClick={() => setPlanFilter(k)} style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 600, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.55)' }}>{label}</button>
        })}
        <span style={{ width: 1, height: 18, background: 'rgba(15,35,64,0.12)' }} />
        {renderEpicaChips(horizonEpics, effEpica)}
        <select value={weekDif} onChange={e => setWeekDif(e.target.value as typeof weekDif)} title="Filtrar por dificultad" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: weekDif !== 'todas' ? '#10233F' : 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
          <option value="todas">Toda dificultad</option>
          <option value="facil">Fácil</option><option value="media">Media</option><option value="dificil">Difícil</option>
        </select>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.6)', cursor: 'pointer' }} title="Ocultar tareas completadas">
          <input type="checkbox" checked={boardHideDone} onChange={e => setBoardHideDone(e.target.checked)} /> Ocultar completadas
        </label>
        {(planFilter !== 'todas' || effEpica !== 'todas' || weekDif !== 'todas') && (
          <button onClick={() => { setPlanFilter('todas'); setWeekEpica('todas'); setWeekDif('todas') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11, fontWeight: 700 }}>Limpiar</button>
        )}
      </div>

      {boardView === 'tabla' ? renderDayTable(cols.flatMap(c => c.items).filter(x => !(boardHideDone && x.t.status === 'Terminada')), { groupByWeek: true }) : (() => {
      // Pocas semanas (2/3 sem): las columnas llenan el ancho. Muchas (mes): ancho
      // fijo y scroll horizontal, para que no se aplasten.
      const wide = cols.length <= 3
      return (
      <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 6, alignItems: 'flex-start' }}>
        {cols.map(({ mon, sun, items }) => {
          const hasToday = today >= mon && today <= sun
          const pend = items.filter(x => x.t.status !== 'Terminada').length
          const done = items.length - pend
          const allDone = items.length > 0 && pend === 0
          const over = sprintOverCol === mon && !sprintOverDay && !!sprintDrag
          // Tarjetas visibles (respetan "ocultar completadas"), agrupadas por día.
          const dayMap = new Map<string, Row[]>()
          items.filter(x => !(boardHideDone && x.t.status === 'Terminada'))
            .forEach(x => { const k = x.t.plan!; if (!dayMap.has(k)) dayMap.set(k, []); dayMap.get(k)!.push(x) })
          // Los 7 días de la semana como zonas de destino: los vacíos sólo aparecen al arrastrar.
          const weekDays = Array.from({ length: 7 }, (_, k) => addDays(mon, k))
          const shownDays = weekDays.filter(dk => (dayMap.get(dk)?.length || 0) > 0 || !!sprintDrag)
          const visibleCount = [...dayMap.values()].reduce((n, a) => n + a.length, 0)
          return (
            <div key={mon} data-weekcol={mon}
              style={{ flex: wide ? '1 1 0' : '0 0 320px', minWidth: wide ? 240 : 300, maxWidth: wide ? 640 : 380, boxSizing: 'border-box', borderRadius: 15, background: over ? 'rgba(194,147,58,0.07)' : hasToday ? 'rgba(194,147,58,0.04)' : '#FBFAF6', border: over ? '1.5px dashed #C2933A' : hasToday ? '1.5px solid rgba(194,147,58,0.5)' : '1px solid rgba(15,35,64,0.08)', overflow: 'hidden', transition: 'background .15s, border-color .15s' }}>
              {/* Cabecera de la semana (sprint) */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '11px 13px 9px', borderBottom: '1px solid rgba(15,35,64,0.06)' }}>
                {hasToday && <span title="Semana en curso" style={{ width: 7, height: 7, borderRadius: 99, background: '#A87A2C', flexShrink: 0 }} />}
                <span className="serif" style={{ fontStyle: 'italic', fontWeight: 600, fontSize: 15, color: hasToday ? '#A87A2C' : '#10233F' }}>{weekRangeLabel(mon)}</span>
                {items.length > 0 && (
                  <span style={{ height: 16, padding: '0 6px', borderRadius: 99, display: 'inline-flex', alignItems: 'center', font: '700 9.5px/1 var(--font-ui)', background: allDone ? 'rgba(62,142,142,0.14)' : 'rgba(194,147,58,0.14)', color: allDone ? '#2E6E6E' : '#A87A2C' }}>{allDone ? '✓' : `${done}/${items.length}`}</span>
                )}
                <span style={{ flex: 1 }} />
                <button onClick={() => newTaskForDay(hasToday ? today : mon)} aria-label={`Nueva tarea la semana de ${weekRangeLabel(mon)}`} title="Nueva tarea esta semana"
                  style={{ height: 22, width: 22, borderRadius: 6, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.55)', fontSize: 14, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '8px', minHeight: 70 }}>
                {visibleCount === 0 && !sprintDrag && (
                  <div style={{ borderRadius: 10, border: '1px dashed rgba(15,35,64,0.14)', padding: '16px 8px', textAlign: 'center', fontSize: 11, fontWeight: 600, color: over ? '#A87A2C' : 'rgba(20,35,61,0.4)' }}>{items.length > 0 ? 'Todo completado ✦' : 'Sin tareas'}</div>
                )}
                {shownDays.map(dk => {
                  const wd = (new Date(dk + 'T00:00:00').getDay() + 6) % 7
                  const isTd = dk === today
                  const dayItems = (dayMap.get(dk) || []).sort(cmp)
                  const dayOver = sprintOverDay === dk && !!sprintDrag
                  return (
                    <div key={dk} data-sprintday={dk}
                      style={{ borderRadius: 8, padding: dayOver ? 3 : 0, background: dayOver ? 'rgba(194,147,58,0.10)' : 'transparent', outline: dayOver ? '1.5px dashed #C2933A' : 'none', transition: 'background .1s' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 2px 4px' }}>
                        <span style={{ font: '800 9.5px/1 var(--font-ui)', letterSpacing: '.07em', textTransform: 'uppercase', color: isTd ? '#A87A2C' : dayItems.length ? 'rgba(20,35,61,0.55)' : 'rgba(20,35,61,0.3)' }}>{DAYNAMES[wd].slice(0, 3)} {dayNum(dk)}</span>
                        {isTd && <span style={{ font: '800 8px/1 var(--font-ui)', letterSpacing: '.06em', color: '#fff', background: '#A87A2C', borderRadius: 99, padding: '2px 6px' }}>HOY</span>}
                        {dayItems.length > 0 && <span style={{ font: '700 9px/1 var(--font-ui)', color: 'rgba(20,35,61,0.4)' }}>{dayItems.length}</span>}
                        <span style={{ height: 1, flex: 1, background: 'rgba(15,35,64,0.08)' }} />
                      </div>
                      {dayItems.length === 0 && sprintDrag && (
                        <div style={{ borderRadius: 8, border: '1px dashed rgba(15,35,64,0.16)', padding: '7px', textAlign: 'center', fontSize: 10, fontWeight: 600, color: dayOver ? '#A87A2C' : 'rgba(20,35,61,0.4)' }}>{dayOver ? 'Soltar aquí' : '—'}</div>
                      )}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {dayItems.map(x => {
                          const { e, t, i } = x
                          const k = planKey(e.id, t)
                          const dragging = sprintDrag === k
                          const tdone = t.status === 'Terminada'
                          const ps = prioStyle(t.priority)
                          const dt = dueTone(t.due, tdone)
                          return (
                            <div key={k}
                              onPointerDown={ev => onSprintDown(ev, k)} onPointerMove={onSprintMove}
                              onPointerUp={() => onSprintUp(x)} onPointerCancel={onSprintCancel}
                              title={`${t.t} — arrastra a otro día o semana para reprogramar`}
                              style={{ background: '#fff', border: '1px solid rgba(15,35,64,0.09)', borderLeft: `3px solid ${tdone ? '#2E6E6E' : ps.accent}`, borderRadius: 9, padding: '7px 9px', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none', boxShadow: dragging ? '0 16px 26px -16px rgba(15,35,64,0.5)' : '0 1px 2px rgba(15,35,64,0.04)', opacity: sprintDrag && !dragging ? 0.5 : 1, transform: dragging ? 'rotate(-1.5deg)' : 'none', transition: 'opacity .15s, box-shadow .15s' }}>
                              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7 }}>
                                <button onClick={ev => { ev.stopPropagation(); if (!tdone) completeFromPlan(e, i); else uncompleteFromPlan(e, i) }} onPointerDown={ev => ev.stopPropagation()}
                                  aria-label={tdone ? 'Marcar sin terminar' : 'Marcar terminada'} title={tdone ? 'Marcar sin terminar' : 'Marcar terminada'}
                                  style={{ flexShrink: 0, marginTop: 1, height: 18, width: 18, borderRadius: 99, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', border: tdone ? 'none' : '1.5px solid rgba(15,35,64,0.25)', background: tdone ? '#2E6E6E' : '#fff', color: '#fff' }}>
                                  {tdone && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}
                                </button>
                                <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.25, color: tdone ? 'rgba(20,35,61,0.45)' : '#16365F', textDecoration: tdone ? 'line-through' : 'none' }}>{t.t}</div>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', marginTop: 6, paddingLeft: 25 }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: e.color }} />{e.name}</span>
                                {t.featureId && (() => { const feat = (e.features || []).find(f => f.id === t.featureId); return feat ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, color: feat.color || '#5B6B86' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: feat.color || '#5B6B86' }} />{feat.t}</span> : null })()}
                                {t.due && <span style={{ font: '700 9.5px var(--font-ui)', color: dt.c, background: dt.bg, border: `1px solid ${dt.border}`, borderRadius: 99, padding: '1px 6px' }}>{fmtDue(t.due)}</span>}
                                {t.repeat && <span title={`Se repite ${repeatLabel(t.repeat)}`} style={{ font: '700 9.5px var(--font-ui)', color: REPEAT_TONE.c }}>↻</span>}
                                <button onClick={ev => { ev.stopPropagation(); cycleDifficulty(e, i) }} onPointerDown={ev => ev.stopPropagation()}
                                  title={t.difficulty ? `Dificultad: ${difStyle(t.difficulty).label} · clic para cambiar` : 'Poner dificultad'}
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 3, cursor: 'pointer', border: 'none', borderRadius: 99, padding: t.difficulty ? '1px 6px' : '1px 3px', background: t.difficulty ? difStyle(t.difficulty).bg : 'transparent', color: t.difficulty ? difStyle(t.difficulty).c : 'rgba(20,35,61,0.4)' }}>
                                  <DifDots d={t.difficulty} size={9} />{t.difficulty && <span style={{ font: '700 9.5px var(--font-ui)' }}>{difStyle(t.difficulty).label}</span>}
                                </button>
                                {typeof t.progress === 'number' && <span style={{ fontSize: 9.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span>}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      )
      })()}
      </>
    )
  }

  /** Tabla editable del enfoque de día (tipo hoja de cálculo): celdas modificables
   *  inline, encabezados ordenables y selección para acciones en lote. */
  const renderDayTable = (rows: { e: Epica; t: EpicaTask; i: number }[], opts?: { groupByWeek?: boolean }) => {
    const edit = dayTableEdit
    const sort = dayTableSort
    const manual = sort.length === 1 && sort[0].key === 'manual'
    const groupByWeek = !!opts?.groupByWeek   // divide la tabla por semana (vistas 2/3 sem, mes)
    const canMove = manual && !groupByWeek     // reordenar manual sólo tiene sentido sin agrupar
    // Día de la semana abreviado: "Lun", "Mar", … (0 = lunes)
    const dow = (iso: string) => DAYNAMES[(new Date(iso + 'T00:00:00').getDay() + 6) % 7].slice(0, 3)
    // Compara UN criterio; el signo lo pone la dirección de cada nivel.
    const cmpKey = (a: typeof rows[number], b: typeof rows[number], k: string) => {
      if (k === 't') return a.t.t.localeCompare(b.t.t, 'es')
      if (k === 'epica') return a.e.name.localeCompare(b.e.name, 'es')
      if (k === 'status') return TASK_STATUSES.indexOf(a.t.status) - TASK_STATUSES.indexOf(b.t.status)
      if (k === 'priority') return PRIO_RANK[a.t.priority || 'media'] - PRIO_RANK[b.t.priority || 'media']
      if (k === 'difficulty') return (a.t.difficulty ? ({ facil: 1, media: 2, dificil: 3 })[a.t.difficulty] : 0) - (b.t.difficulty ? ({ facil: 1, media: 2, dificil: 3 })[b.t.difficulty] : 0)
      if (k === 'progress') return (a.t.progress || 0) - (b.t.progress || 0)
      if (k === 'plan') return (a.t.plan || '9999-99').localeCompare(b.t.plan || '9999-99')
      if (k === 'due') return (a.t.due || '9999-99').localeCompare(b.t.due || '9999-99')
      return (a.t.planOrder ?? 1e9) - (b.t.planOrder ?? 1e9)   // manual
    }
    const cmp = (a: typeof rows[number], b: typeof rows[number]) => {
      if (manual) return cmpKey(a, b, 'manual')
      // Recorre los niveles: el primero que rompe el empate decide.
      for (const s of sort) { const r = cmpKey(a, b, s.key) * (s.dir === 'asc' ? 1 : -1); if (r) return r }
      return a.t.t.localeCompare(b.t.t, 'es')
    }
    const sorted = [...rows].sort(cmp)
    const move = (from: number, d: 'up' | 'down') => {
      const to = d === 'up' ? from - 1 : from + 1
      if (to < 0 || to >= sorted.length) return
      const arr = sorted.map(x => ({ e: x.e, i: x.i }))
      const [m] = arr.splice(from, 1); arr.splice(to, 0, m)
      applyPlanOrder(arr)
    }
    // Clic normal = ordena sólo por esa columna (alterna dirección si ya era la única).
    // Mayús+clic = agrega/quita esa columna como criterio adicional (segundo, tercero…).
    const setSort = (key: string, additive = false) => setDayTableSort(prev => {
      if (key === 'manual') return [{ key: 'manual', dir: 'asc' }]
      const base = prev.filter(s => s.key !== 'manual')   // 'manual' no combina con nada
      const at = base.findIndex(s => s.key === key)
      if (additive) {
        if (at >= 0) { const n = [...base]; n[at] = { key, dir: n[at].dir === 'asc' ? 'desc' : 'asc' }; return n }
        return [...base, { key, dir: 'asc' as const }]
      }
      if (base.length === 1 && base[0].key === key) return [{ key, dir: base[0].dir === 'asc' ? 'desc' : 'asc' }]
      return [{ key, dir: 'asc' }]
    })
    const multiSort = sort.filter(s => s.key !== 'manual').length > 1
    const th = (key: string, label: string) => {
      const pos = sort.findIndex(s => s.key === key)
      const on = pos >= 0 && !manual
      const s = on ? sort[pos] : null
      return (
        <th onClick={ev => setSort(key, ev.shiftKey)} title="Clic para ordenar · Mayús+clic para agregar como criterio adicional"
          style={{ cursor: 'pointer', textAlign: 'left', padding: '8px 10px', font: '700 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: on ? '#A87A2C' : 'rgba(15,35,64,0.5)', whiteSpace: 'nowrap', userSelect: 'none' }}>
          {on && multiSort && <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 13, height: 13, borderRadius: 99, background: '#A87A2C', color: '#fff', font: '800 8.5px/1 var(--font-ui)', marginRight: 4, verticalAlign: 'middle' }}>{pos + 1}</span>}
          {label}{on ? (s!.dir === 'asc' ? ' ▲' : ' ▼') : ''}
        </th>
      )
    }
    const allKeys = sorted.map(x => planKey(x.e.id, x.t))
    const allSel = allKeys.length > 0 && allKeys.every(k => planSel.has(k))
    const cellInp: CSSProperties = { width: '100%', boxSizing: 'border-box', border: '1px solid transparent', borderRadius: 6, padding: '5px 7px', fontSize: 12.5, fontWeight: 600, color: '#14233D', background: 'transparent', outline: 'none' }
    const sel: CSSProperties = { cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', borderRadius: 7, padding: '4px 6px', fontSize: 11.5, fontWeight: 700, background: '#fff', outline: 'none' }
    const dInp: CSSProperties = { border: '1px solid rgba(15,35,64,0.12)', borderRadius: 7, padding: '4px 6px', fontSize: 11.5, fontWeight: 600, color: '#14233D', background: '#fff', outline: 'none' }
    const arrow: CSSProperties = { height: 20, width: 20, borderRadius: 5, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.6)', fontSize: 11, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }
    const KLABEL: Record<string, string> = { t: 'Tarea', epica: 'Épica', status: 'Estado', priority: 'Prioridad', difficulty: 'Dificultad', progress: 'Avance', plan: 'Hacer', due: 'Vence' }
    return (
      <>
      {/* Pista/estado del orden: en manual invita a Mayús+clic; con orden activo lo
          resume en palabras ("Vence → Épica") y deja quitarlo de un clic. */}
      {manual
        ? (rows.length > 1 && <div style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)', margin: '0 2px 7px' }}>Clic en un encabezado ordena · <strong style={{ fontWeight: 700 }}>Mayús+clic</strong> agrega un segundo criterio (p. ej. Vence, luego Épica).</div>)
        : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '0 2px 7px' }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.45)' }}>Orden</span>
            {sort.map((s, i) => (
              <span key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                {i > 0 && <span style={{ color: 'rgba(20,35,61,0.35)', fontSize: 12 }}>→</span>}
                <button onClick={ev => setSort(s.key, ev.shiftKey)} title="Clic alterna dirección · Mayús+clic ajusta el nivel" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, border: '1px solid rgba(194,147,58,0.35)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 99, padding: '3px 9px', font: '700 11px var(--font-ui)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 12, height: 12, borderRadius: 99, background: '#A87A2C', color: '#fff', font: '800 8px/1 var(--font-ui)' }}>{i + 1}</span>
                  {KLABEL[s.key] || s.key} {s.dir === 'asc' ? '▲' : '▼'}
                </button>
              </span>
            ))}
            <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.4)' }}>· Mayús+clic en un encabezado para sumar otro</span>
            <button onClick={() => setSort('manual')} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', font: '700 11px var(--font-ui)', marginLeft: 'auto' }}>Quitar orden</button>
          </div>
        )}
      <div style={{ overflowX: 'auto', border: '1px solid rgba(15,35,64,0.08)', borderRadius: 12 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 880 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(15,35,64,0.10)', background: 'rgba(15,35,64,0.02)' }}>
              <th style={{ width: 34, padding: '8px 0 8px 12px' }}><input type="checkbox" checked={allSel} onChange={() => setPlanSel(allSel ? new Set() : new Set(allKeys))} title="Seleccionar todo" style={{ cursor: 'pointer' }} /></th>
              {!edit && <th style={{ width: 52, padding: '8px 6px', font: '700 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: manual ? '#A87A2C' : 'rgba(15,35,64,0.4)' }}>{manual ? 'Orden' : <button onClick={() => setSort('manual')} title="Orden manual" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(15,35,64,0.5)', font: 'inherit', textTransform: 'uppercase' }}>Manual</button>}</th>}
              {th('t', 'Tarea')}{th('epica', 'Épica')}{th('status', 'Estado')}{th('priority', 'Prioridad')}{th('difficulty', 'Dificultad')}{th('progress', 'Avance')}{th('plan', 'Hacer')}{th('due', 'Vence')}
            </tr>
          </thead>
          <tbody>
            {(() => {
              const colCount = edit ? 9 : 10
              const renderRow = ({ e, t, i }: typeof sorted[number], idx: number) => {
              const k = planKey(e.id, t)
              const on = planSel.has(k)
              const done = t.status === 'Terminada'
              const openView = () => setTaskView({ eId: e.id, tid: t.id! })
              return (
                <tr key={k} className="backlog-row" style={{ borderBottom: '1px solid rgba(15,35,64,0.06)', background: on ? 'rgba(194,147,58,0.06)' : 'transparent', cursor: edit ? 'default' : 'pointer' }}
                  onClick={edit ? undefined : ev => { if ((ev.target as HTMLElement).closest('input,button,select,a')) return; openView() }}>
                  <td style={{ padding: '0 0 0 12px' }}><input type="checkbox" checked={on} onClick={ev => ev.stopPropagation()} onChange={() => togglePlanSel(k)} style={{ cursor: 'pointer' }} /></td>
                  {!edit && (
                    <td style={{ padding: '4px 6px', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', gap: 3 }} onClick={ev => ev.stopPropagation()}>
                        <button onClick={() => move(idx, 'up')} disabled={!canMove || idx === 0} aria-label="Subir" title={canMove ? 'Subir' : groupByWeek ? 'Reordena en el Tablero' : 'Ordena en "Manual" para mover'} style={{ ...arrow, opacity: (!canMove || idx === 0) ? 0.35 : 1 }}>↑</button>
                        <button onClick={() => move(idx, 'down')} disabled={!canMove || idx === sorted.length - 1} aria-label="Bajar" title={canMove ? 'Bajar' : groupByWeek ? 'Reordena en el Tablero' : 'Ordena en "Manual" para mover'} style={{ ...arrow, opacity: (!canMove || idx === sorted.length - 1) ? 0.35 : 1 }}>↓</button>
                      </div>
                    </td>
                  )}
                  {/* Tarea */}
                  <td style={{ padding: '4px 6px', minWidth: 220 }}>
                    {edit
                      ? <input defaultValue={t.t} onBlur={ev => { const v = ev.target.value.trim(); if (v && v !== t.t) setTaskTitle(e, i, v) }} style={cellInp} />
                      : <span style={{ fontSize: 13, fontWeight: 600, color: done ? 'rgba(20,35,61,0.5)' : '#16365F', textDecoration: done ? 'line-through' : 'none' }}>{t.t}</span>}
                  </td>
                  {/* Épica */}
                  <td style={{ padding: '4px 6px', whiteSpace: 'nowrap' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'rgba(20,35,61,0.6)' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />{e.name}</span></td>
                  {/* Estado */}
                  <td style={{ padding: '4px 6px' }}>
                    {edit
                      ? <select value={t.status} onChange={ev => setTaskStatus(e, i, ev.target.value)} style={{ ...sel, color: taskStyle(t.status).c }}>{PICK_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}</select>
                      : <span style={{ font: '700 10.5px var(--font-ui)', color: taskStyle(t.status).c, background: taskStyle(t.status).bg, borderRadius: 99, padding: '3px 9px' }}>{taskStyle(t.status).label}</span>}
                  </td>
                  {/* Prioridad */}
                  <td style={{ padding: '4px 6px' }}>
                    {edit
                      ? <select value={t.priority || ''} onChange={ev => setPriorityVal(e, i, ev.target.value)} style={sel}><option value="">—</option>{(['alta', 'media', 'baja'] as Prio[]).map(p => <option key={p} value={p}>{prioStyle(p).label}</option>)}</select>
                      : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'rgba(20,35,61,0.6)' }}><PrioBars p={t.priority} size={12} />{prioStyle(t.priority).label}</span>}
                  </td>
                  {/* Dificultad */}
                  <td style={{ padding: '4px 6px' }}>
                    {edit
                      ? <select value={t.difficulty || ''} onChange={ev => setDifficultyVal(e, i, ev.target.value)} style={sel}><option value="">—</option>{(['facil', 'media', 'dificil'] as Dif[]).map(d => <option key={d} value={d}>{difStyle(d).label}</option>)}</select>
                      : (t.difficulty ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: difStyle(t.difficulty).c }}><DifDots d={t.difficulty} size={10} />{difStyle(t.difficulty).label}</span> : <span style={{ color: 'rgba(20,35,61,0.35)' }}>—</span>)}
                  </td>
                  {/* Avance */}
                  <td style={{ padding: '4px 6px' }}>
                    {edit
                      ? <input type="number" min={0} max={100} step={5} defaultValue={t.progress ?? 0} onBlur={ev => { const v = Math.max(0, Math.min(100, Number(ev.target.value) || 0)); if (v !== (t.progress ?? 0)) setTaskProgress(e, i, v) }} style={{ ...dInp, width: 62 }} />
                      : <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(20,35,61,0.6)' }}>{typeof t.progress === 'number' ? `${t.progress}%` : '—'}</span>}
                  </td>
                  {/* Hacer — con día de la semana (Lun/Mar…), también visible al editar */}
                  <td style={{ padding: '4px 6px', whiteSpace: 'nowrap' }}>
                    {edit
                      ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <input type="date" value={t.plan || ''} onChange={ev => setTaskPlan(e, i, ev.target.value)} style={{ ...dInp, color: t.plan ? '#2E5A9E' : 'rgba(20,35,61,0.5)' }} />
                          {t.plan && <span style={{ fontSize: 11, fontWeight: 800, color: '#2E5A9E' }}>{dow(t.plan)}</span>}
                        </span>
                      : <span style={{ fontSize: 12, fontWeight: 600, color: t.plan ? '#2E5A9E' : 'rgba(20,35,61,0.4)' }}>{t.plan ? `${dow(t.plan)} ${fmtDue(t.plan)}` : '—'}</span>}
                  </td>
                  {/* Vence */}
                  <td style={{ padding: '4px 6px', whiteSpace: 'nowrap' }}>
                    {edit
                      ? <input type="date" value={t.due || ''} onChange={ev => setTaskDue(e, i, ev.target.value)} style={dInp} />
                      : <span style={{ fontSize: 12, fontWeight: 600, color: dueTone(t.due, done).c }}>{t.due ? fmtDue(t.due) : '—'}</span>}
                  </td>
                </tr>
              )
              }
              // Índice real en `sorted` (para que las flechas de mover sigan bien).
              const keyIdx = new Map(sorted.map((r, i) => [planKey(r.e.id, r.t), i]))
              if (!groupByWeek) return sorted.map((r, idx) => renderRow(r, idx))
              // Divide por semana del día "Hacer"; las sin fecha van al final.
              const groups = new Map<string, typeof sorted>()
              for (const r of sorted) { const wk = r.t.plan ? mondayISO(r.t.plan) : ''; if (!groups.has(wk)) groups.set(wk, []); groups.get(wk)!.push(r) }
              const keys = [...groups.keys()].sort((a, b) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || a.localeCompare(b))
              return keys.map(wk => {
                const items = groups.get(wk)!
                const pend = items.filter(x => x.t.status !== 'Terminada').length
                return (
                  <Fragment key={wk || 'sinfecha'}>
                    <tr>
                      <td colSpan={colCount} style={{ padding: '10px 12px 6px', background: 'rgba(194,147,58,0.07)', borderBottom: '1px solid rgba(194,147,58,0.22)' }}>
                        <span style={{ font: '800 10.5px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: '#A87A2C' }}>{wk ? weekRangeLabel(wk) : 'Sin fecha'}</span>
                        <span style={{ marginLeft: 9, fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>{pend > 0 ? `${pend} por hacer · ${items.length}` : `${items.length} ${items.length === 1 ? 'tarea' : 'tareas'}`}</span>
                      </td>
                    </tr>
                    {items.map(r => renderRow(r, keyIdx.get(planKey(r.e.id, r.t))!))}
                  </Fragment>
                )
              })
            })()}
            {sorted.length === 0 && <tr><td colSpan={edit ? 9 : 10} style={{ padding: '18px', textAlign: 'center', fontSize: 12.5, color: 'rgba(20,35,61,0.55)' }}>Nada planeado para este día.</td></tr>}
          </tbody>
        </table>
      </div>
      </>
    )
  }

  /* ─── Fila de filtros compartida (épica/dificultad/completadas) ─── */
  const renderBoardFilters = (epicsForFilter: Epica[], effEpica: string) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '6px 0 12px', flexWrap: 'wrap' }}>
      {([['todas', 'Todas'], ['alta', 'Alta'], ['vencidas', 'Vencidas'], ['avance', 'Con avance'], ['estancada', '🐌 Estancadas'], ['multidia', '⧗ Varios días'], ['arrastre', '⏳ Anteriores']] as [typeof planFilter, string][]).map(([k, label]) => {
        const on = planFilter === k
        return <button key={k} onClick={() => setPlanFilter(k)} style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 600, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.55)' }}>{label}</button>
      })}
      <span style={{ width: 1, height: 18, background: 'rgba(15,35,64,0.12)' }} />
      {renderEpicaChips(epicsForFilter, effEpica)}
      <select value={weekDif} onChange={e => setWeekDif(e.target.value as typeof weekDif)} title="Filtrar por dificultad" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 600, color: weekDif !== 'todas' ? '#10233F' : 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
        <option value="todas">Toda dificultad</option><option value="facil">Fácil</option><option value="media">Media</option><option value="dificil">Difícil</option>
      </select>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.6)', cursor: 'pointer' }} title="Ocultar tareas completadas">
        <input type="checkbox" checked={boardHideDone} onChange={e => setBoardHideDone(e.target.checked)} /> Ocultar completadas
      </label>
      {(planFilter !== 'todas' || effEpica !== 'todas' || weekDif !== 'todas') && (
        <button onClick={() => { setPlanFilter('todas'); setWeekEpica('todas'); setWeekDif('todas') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11, fontWeight: 700 }}>Limpiar</button>
      )}
    </div>
  )
  const passPlanFilter = (t: EpicaTask) => (planFilter === 'alta' ? t.priority === 'alta'
    : planFilter === 'vencidas' ? (() => { const dl = daysUntil(t.due); return dl != null && dl < 0 })()
    : planFilter === 'avance' ? (t.progressLog || []).some(x => x.d === t.plan)
    : planFilter === 'estancada' ? isStuck(t)
    : planFilter === 'multidia' ? isMultiDay(t)
    : planFilter === 'arrastre' ? isCarried(t) : true) && passWork(t, today)



  /** Vista Resumen: dashboard de la semana. KPIs, burndown, logros y en qué se
   *  trabajó. Pensado como retro de sprint: qué se comprometió, qué se cerró y
   *  qué se está arrastrando. */
  const renderPlanResumen = () => {
    const mon = mondayISO(viewDate), sun = addDays(mon, 6)
    const days = Array.from({ length: 7 }, (_, k) => addDays(mon, k))
    const inWeek = (d?: string) => !!d && d >= mon && d <= sun

    // Filtro por épica (chips): comparte weekEpica con las demás vistas. Sólo lista las
    // épicas con actividad en la semana; cascada a 'todas' si la activa no está.
    const touchesWeek = (t: EpicaTask) => t.status !== ARCHIVED && (inWeek(t.plan) || inWeek(t.doneAt) || (t.progressLog || []).some(l => inWeek(l.d)) || (t.repeatDone || []).some(d => inWeek(d)) || inWeek(t.due) || (t.planHist || []).some(d => inWeek(d)))
    const resEpics = activeEpics.filter(e => (e.tasks || []).some(touchesWeek))
    const effResEpica = resEpics.some(e => e.id === weekEpica) ? weekEpica : 'todas'

    type R = { e: Epica; t: EpicaTask; i: number }
    const all: R[] = []
    activeEpics.forEach(e => {
      if (effResEpica !== 'todas' && e.id !== effResEpica) return
      ;(e.tasks || []).forEach((t, i) => {
        if (t.status === ARCHIVED) return
        if (effResEpica !== 'todas' && weekFeature !== 'todas' && (weekFeature === 'sin' ? t.featureId : t.featureId !== weekFeature)) return
        if (effResEpica !== 'todas' && weekFeature !== 'todas' && !matchWeekIni(t)) return
        all.push({ e, t, i })
      })
    })

    const committed = all.filter(x => inWeek(x.t.plan))                                   // lo planeado para la semana
    const doneWithDate = all.filter(x => inWeek(x.t.doneAt))                              // tareas cerradas (con doneAt) esta semana
    // Ciclos de tareas RECURRENTES cumplidos en la semana: no tienen doneAt (se borra al
    // reprogramarse), viven en repeatDone. Cada ciclo cuenta como un cierre.
    const cycles = all.flatMap(x => (x.t.repeat && Array.isArray(x.t.repeatDone))
      ? x.t.repeatDone.filter(d => d >= mon && d <= sun).map(() => x) : [])
    const completed = [...doneWithDate, ...cycles]                                        // todo lo cerrado (tareas + ciclos)
    const worked = all.filter(x => (x.t.progressLog || []).some(l => inWeek(l.d)))         // donde hubo avance
    const points = completed.reduce((n, x) => n + taskWeight(x.t), 0)
    const activeDays = days.filter(d => all.some(x => x.t.doneAt === d || (x.t.progressLog || []).some(l => l.d === d) || (x.t.repeatDone || []).includes(d)))
    // "Se están arrastrando": tareas NO terminadas que llevan varios días sin cerrarse
    // y están (o estuvieron) ligadas a esta semana, o venían arrastrándose de antes.
    // Señales de arrastre: trabajada en >1 día, su plan se movió (planHist), o ya venció.
    const dragSpan = (t: EpicaTask) => new Set<string>([...(t.progressLog || []).map(l => l.d), ...(t.planHist || []), ...(t.plan ? [t.plan] : [])])
    const arrastran = all.filter(x => {
      const t = x.t
      if (t.status === 'Terminada') return false
      const span = dragSpan(t)
      const touchedWeek = [...span].some(d => d >= mon && d <= sun)
      const cameFromBefore = !!t.plan && t.plan < mon          // sigue abierta y su plan quedó antes de esta semana
      if (!touchedWeek && !cameFromBefore) return false
      return span.size >= 2 || (t.planHist || []).length > 0 || (!!t.plan && t.plan < today)   // que de verdad se arrastre
    })
    const arrastraDias = (t: EpicaTask) => dragSpan(t).size   // días distintos en que ha estado en juego
    const pendientes = committed.filter(x => x.t.status !== 'Terminada').length
    const cumplimiento = committed.length ? Math.round(((committed.length - pendientes) / committed.length) * 100) : 0

    // Semana pasada (mismo cálculo, corrido 7 días) para comparar tendencia
    const lastMon = addDays(mon, -7), lastSun = addDays(mon, -1)
    const inLast = (d?: string) => !!d && d >= lastMon && d <= lastSun
    const lastCycles = all.flatMap(x => (x.t.repeat && Array.isArray(x.t.repeatDone))
      ? x.t.repeatDone.filter(d => d >= lastMon && d <= lastSun).map(() => x) : [])
    const lastCompleted = [...all.filter(x => inLast(x.t.doneAt)), ...lastCycles]
    const lastPoints = lastCompleted.reduce((n, x) => n + taskWeight(x.t), 0)
    const delta = (cur: number, prev: number) => {
      if (prev === 0) return { txt: cur > 0 ? `+${cur}` : '=', c: cur > 0 ? '#2E6E6E' : 'rgba(20,35,61,0.45)' }
      const d = cur - prev
      return { txt: d === 0 ? '=' : `${d > 0 ? '+' : ''}${d}`, c: d > 0 ? '#2E6E6E' : d < 0 ? '#B0522E' : 'rgba(20,35,61,0.45)' }
    }

    // Composición del pipeline (estado de lo comprometido esta semana)
    const estCount = (st: string) => committed.filter(x => x.t.status === st).length
    const estSegs = [
      { label: 'Terminada', value: estCount('Terminada'), color: '#2E6E6E' },
      { label: 'En curso', value: estCount('En curso'), color: '#2E5A9E' },
      { label: 'Esperando', value: estCount('Esperando'), color: '#A87A2C' },
      { label: 'Por hacer', value: estCount('Por hacer'), color: '#5B6B86' },
    ]
    // Tipo de trabajo cerrado (dificultad de lo completado) — leyenda con DifDots
    const difCount = (dd: Dif | 'sin') => completed.filter(x => (x.t.difficulty || 'sin') === dd).length
    const difSegs = [
      { label: 'Difícil', value: difCount('dificil'), color: difStyle('dificil').c, icon: <DifDots d="dificil" size={10} /> },
      { label: 'Media', value: difCount('media'), color: difStyle('media').c, icon: <DifDots d="media" size={10} /> },
      { label: 'Fácil', value: difCount('facil'), color: difStyle('facil').c, icon: <DifDots d="facil" size={10} /> },
      { label: 'Sin dif.', value: difCount('sin'), color: 'rgba(20,35,61,0.28)' },
    ]

    // Burndown: cuánto quedaba pendiente al cerrar cada día, contra la línea ideal
    const remaining = days.map(d => committed.filter(x => !(x.t.doneAt && x.t.doneAt <= d)).length)
    const ideal = days.map((_, k) => committed.length * (1 - k / 6))
    const maxY = Math.max(committed.length, 1)
    const W = 620, H = 150, PAD = 26
    const px = (k: number) => PAD + (k * (W - PAD * 2)) / 6
    const py = (v: number) => H - PAD - (v / maxY) * (H - PAD * 2)
    const line = (arr: number[]) => arr.map((v, k) => `${k ? 'L' : 'M'}${px(k)},${py(v)}`).join(' ')
    const hoyIdx = days.indexOf(today)

    // Rutinas de la semana
    const rut = activeEpics.flatMap(e => (e.routines || []).map(r => ({ e, r, n: getRoutineWeek(r, mon).filter(Boolean).length })))
    const rutTotal = rut.reduce((n, x) => n + x.n, 0), rutMax = rut.length * 7

    // ── Tiempo invertido (de la bitácora) y productividad (calificación del cierre) ──
    const minIn = (t: EpicaTask, a: string, b: string) => (t.progressLog || []).reduce((s, l) => s + (l.d >= a && l.d <= b && typeof (l as { min?: number }).min === 'number' ? (l as { min?: number }).min! : 0), 0)
    const weekMin = all.reduce((n, x) => n + minIn(x.t, mon, sun), 0)
    const lastWeekMin = all.reduce((n, x) => n + minIn(x.t, lastMon, lastSun), 0)
    const minPerEpica = (() => {
      const m = new Map<string, { e: Epica; min: number }>()
      activeEpics.forEach(e => { if (effResEpica !== 'todas' && e.id !== effResEpica) return; const mm = (e.tasks || []).reduce((n, t) => n + minIn(t, mon, sun), 0); if (mm > 0) m.set(e.id, { e, min: mm }) })
      return [...m.values()].sort((a, b) => b.min - a.min)
    })()
    const minPerDay = days.map(d => all.reduce((n, x) => n + minIn(x.t, d, d), 0))
    const maxDayMin = Math.max(1, ...minPerDay)
    const hmw = (m: number) => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m` }
    // Productividad: calificación 1-10 del cierre del día (localStorage), sólo los días de la semana que la tienen.
    const weekScores = days.map(d => dayScores[d]).filter((v): v is number => typeof v === 'number')
    const avgScore = weekScores.length ? Math.round((weekScores.reduce((a, b) => a + b, 0) / weekScores.length) * 10) / 10 : null
    const DNAMES = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

    const tile = (label: string, value: string, hint: string, color: string) => (
      <div key={label} className="glass" style={{ borderRadius: 15, padding: '14px 16px' }}>
        <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>{label}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, marginTop: 8 }}>
          <span className="serif" style={{ fontWeight: 600, fontSize: 30, lineHeight: .9, color: '#10233F' }}>{value}</span>
          <span style={{ fontSize: 11, fontWeight: 600, color }}>{hint}</span>
        </div>
      </div>
    )
    const secTitle = (txt: string, extra?: string) => (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 9 }}>
        <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.18em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>{txt}</span>
        {extra && <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)' }}>{extra}</span>}
      </div>
    )

    return (
      <div style={{ marginTop: 10 }}>
        {/* Filtro por épica (chips) — como en las demás vistas */}
        {resEpics.length > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
            <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.45)', marginRight: 2 }}>Épica</span>
            {renderEpicaChips(resEpics, effResEpica)}
          </div>
        )}
        {/* OBJETIVOS CUMPLIDOS ESTA SEMANA — lo más celebrable de la semana */}
        {(() => {
          const logrados = activeEpics.flatMap(e => (e.kpis || []).filter(m => inWeek(m.doneAt)).map(m => ({ e, m })))
          if (!logrados.length) return null
          return (
            <div style={{ marginBottom: 20, borderRadius: 18, overflow: 'hidden', border: '1px solid rgba(194,147,58,0.45)', boxShadow: '0 18px 40px -28px rgba(194,147,58,0.9)' }}>
              <div style={{ background: 'linear-gradient(135deg,#10233F 0%,#1B3A63 45%,#A87A2C 100%)', padding: '16px 20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 22, lineHeight: 1 }}>✦</span>
                  <span className="serif" style={{ fontStyle: 'italic', fontSize: 21, color: '#F3EFE6' }}>
                    {logrados.length === 1 ? 'Cumpliste un objetivo esta semana' : `Cumpliste ${logrados.length} objetivos esta semana`}
                  </span>
                </div>
              </div>
              <div style={{ background: 'rgba(194,147,58,0.07)', padding: '12px 20px 14px' }}>
                {logrados.map(({ e, m }) => (
                  <div key={m.id} {...clickable(() => setEpicPeek(e.id), `Ver ${e.name}`)}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', cursor: 'pointer' }}>
                    <span style={{ flexShrink: 0, height: 22, width: 22, borderRadius: 99, background: '#C2933A', color: '#1B1305', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '800 12px var(--font-ui)' }}>✦</span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 700, color: '#10233F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.t}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />
                      <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.6)' }}>{e.name}</span>
                    </span>
                    <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 700, color: '#A87A2C' }}>{fmtDue(m.doneAt!)}</span>
                  </div>
                ))}
              </div>
            </div>
          )
        })()}

        {/* KPIs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 11, marginBottom: 20 }}>
          {tile('Completadas', String(completed.length), `de ${committed.length} planeadas`, cumplimiento >= 70 ? '#2E6E6E' : '#A87A2C')}
          {tile('Puntos', String(points), 'esfuerzo cerrado', '#2E5A9E')}
          {tile('Cumplimiento', `${cumplimiento}%`, pendientes ? `${pendientes} sin cerrar` : 'todo cerrado', cumplimiento >= 70 ? '#2E6E6E' : '#B0522E')}
          {tile('Días activos', `${activeDays.length}/7`, 'con avance', activeDays.length >= 5 ? '#2E6E6E' : 'rgba(20,35,61,0.5)')}
          {tile('Rutinas', rutMax ? `${rutTotal}/${rutMax}` : '—', 'marcas de la semana', rutTotal >= rutMax * 0.7 ? '#2E6E6E' : '#A87A2C')}
          {(() => {
            const logr = activeEpics.flatMap(e => (e.kpis || []).filter(m => inWeek(m.doneAt))).length
            const abiertos = activeEpics.flatMap(e => (e.kpis || []).filter(m => !milestoneDone(m, e))).length
            return tile('Objetivos', String(logr), logr ? 'cumplidos ✦' : `${abiertos} abiertos`, logr ? '#C2933A' : 'rgba(20,35,61,0.5)')
          })()}
          {tile('Trabajado', weekMin > 0 ? hmw(weekMin) : '—', lastWeekMin > 0 ? `${hmw(lastWeekMin)} la semana previa` : 'de tu bitácora', '#2E5A9E')}
          {avgScore != null && tile('Productividad', `${avgScore}`, `/10 · ${weekScores.length} ${weekScores.length === 1 ? 'día calificado' : 'días calificados'}`, avgScore >= 7 ? '#2E6E6E' : avgScore >= 5 ? '#A87A2C' : '#B0522E')}
        </div>

        {/* ⏱ TIEMPO Y PRODUCTIVIDAD — cuánto trabajaste, en qué épicas y cómo te calificaste */}
        {(weekMin > 0 || avgScore != null) && (
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px', marginBottom: 20 }}>
            {secTitle('⏱ Tiempo y productividad', `${hmw(weekMin)} en la bitácora${avgScore != null ? ` · te calificaste ${avgScore}/10` : ''}`)}
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 62, marginBottom: minPerEpica.length ? 15 : 0 }}>
              {minPerDay.map((m, k) => {
                const isTd = days[k] === today
                return (
                  <div key={k} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                    <div title={hmw(m)} style={{ width: '100%', maxWidth: 30, height: 40, display: 'flex', alignItems: 'flex-end' }}>
                      <div style={{ width: '100%', height: `${m > 0 ? Math.max(8, Math.round((m / maxDayMin) * 40)) : 2}px`, borderRadius: 5, background: m > 0 ? (isTd ? '#C2933A' : '#2E5A9E') : 'rgba(15,35,64,0.08)' }} />
                    </div>
                    <span style={{ font: '700 9.5px var(--font-ui)', color: isTd ? '#A87A2C' : 'rgba(20,35,61,0.5)' }}>{DNAMES[k]}</span>
                  </div>
                )
              })}
            </div>
            {minPerEpica.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {minPerEpica.map(({ e, min }) => (
                  <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 99, background: e.color, flexShrink: 0 }} />
                    <span style={{ width: 116, flexShrink: 0, fontSize: 12, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.name}</span>
                    <div style={{ flex: 1, height: 8, borderRadius: 99, background: 'rgba(15,35,64,0.06)', overflow: 'hidden' }}>
                      <div style={{ width: `${weekMin ? Math.round((min / weekMin) * 100) : 0}%`, height: '100%', background: e.color }} />
                    </div>
                    <span style={{ width: 54, textAlign: 'right', flexShrink: 0, font: '800 11.5px var(--font-ui)', color: '#16365F' }}>{hmw(min)}</span>
                  </div>
                ))}
              </div>
            ) : weekMin === 0 && <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)' }}>No registraste tiempo esta semana. Ponle tiempo a las tareas o usa el Modo foco y aquí verás en qué se fue.</div>}
          </div>
        )}

        {/* Burndown */}
        <div className="glass" style={{ borderRadius: 16, padding: '15px 17px', marginBottom: 20 }}>
          {secTitle('Burndown de la semana', `${committed.length} tareas comprometidas · línea punteada = ritmo ideal`)}
          {committed.length === 0
            ? <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)', padding: '10px 0' }}>No planeaste tareas para esta semana.</div>
            : (
              <div style={{ overflowX: 'auto' }}>
                <svg width={W} height={H} style={{ display: 'block', minWidth: W }}>
                  {[0, 0.5, 1].map(f => <line key={f} x1={PAD} x2={W - PAD} y1={py(maxY * f)} y2={py(maxY * f)} stroke="rgba(15,35,64,0.08)" strokeWidth="1" />)}
                  {hoyIdx >= 0 && <line x1={px(hoyIdx)} x2={px(hoyIdx)} y1={PAD - 8} y2={H - PAD} stroke="rgba(194,147,58,0.5)" strokeWidth="1.5" strokeDasharray="3 3" />}
                  <path d={line(ideal)} fill="none" stroke="rgba(20,35,61,0.28)" strokeWidth="1.5" strokeDasharray="5 4" />
                  <path d={line(remaining)} fill="none" stroke="#C2933A" strokeWidth="2.5" strokeLinejoin="round" />
                  {remaining.map((v, k) => <circle key={k} cx={px(k)} cy={py(v)} r={3.5} fill={days[k] === today ? '#10233F' : '#C2933A'} />)}
                  {days.map((d, k) => <text key={d} x={px(k)} y={H - 8} textAnchor="middle" style={{ font: '700 9px var(--font-ui)', fill: d === today ? '#A87A2C' : 'rgba(20,35,61,0.45)' }}>{DAYS[k]} {dayNum(d)}</text>)}
                  {/* Zona clicable por día: abre el detalle de lo que pasó ese día */}
                  {days.map((d, k) => (
                    <rect key={'hit' + d} x={px(k) - (W - PAD * 2) / 12} y={0} width={(W - PAD * 2) / 6} height={H}
                      fill="transparent" style={{ cursor: 'pointer' }} onClick={() => setResumenDay(d)}>
                      <title>{`Ver qué pasó el ${dateLabel(d)}`}</title>
                    </rect>
                  ))}
                  <text x={PAD - 6} y={py(maxY) + 4} textAnchor="end" style={{ font: '700 9px var(--font-ui)', fill: 'rgba(20,35,61,0.4)' }}>{maxY}</text>
                  <text x={PAD - 6} y={py(0) + 4} textAnchor="end" style={{ font: '700 9px var(--font-ui)', fill: 'rgba(20,35,61,0.4)' }}>0</text>
                </svg>
              </div>
            )}
        </div>

        {/* PENDIENTES DE LA SEMANA — lo que falta por cerrar (lo más accionable) */}
        {(() => {
          const faltan = committed.filter(x => x.t.status !== 'Terminada')
          const rank = (x: typeof faltan[number]) => {
            const vencida = x.t.plan && x.t.plan < today ? 0 : 1        // arrastradas primero
            return [vencida, x.t.plan || '9999', PRIO_RANK[x.t.priority || 'media']] as const
          }
          const orden = [...faltan].sort((a, b) => { const A = rank(a), B = rank(b); return (A[0] - B[0]) || String(A[1]).localeCompare(String(B[1])) || (A[2] - B[2]) })
          return (
            <div className="glass" style={{ borderRadius: 16, padding: '15px 17px', marginBottom: 20, ...(faltan.length ? { border: '1px solid rgba(176,82,46,0.28)' } : {}) }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: faltanOpen ? 9 : 0, flexWrap: 'wrap' }}>
                <button onClick={() => setFaltanOpen(v => !v)} aria-expanded={faltanOpen} style={{ display: 'flex', alignItems: 'center', gap: 8, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0 }}>
                  <span style={{ height: 7, width: 7, borderRadius: 99, background: faltan.length ? '#B0522E' : '#2E6E6E' }} />
                  <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.18em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>Faltan por cerrar</span>
                  <span className="serif" style={{ fontStyle: 'italic', fontWeight: 600, fontSize: 15, color: faltan.length ? '#B0522E' : '#2E6E6E' }}>{faltan.length}</span>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" style={{ color: 'rgba(20,35,61,0.45)', transform: faltanOpen ? 'none' : 'rotate(-90deg)', transition: 'transform .15s' }}><path d="m6 9 6 6 6-6" /></svg>
                </button>
                <span style={{ flex: 1 }} />
                {faltanOpen && faltan.length > 0 && (
                  <div role="group" aria-label="Vista de faltantes" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 8, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)' }}>
                    {([['lista', 'Lista'], ['tabla', 'Tabla']] as const).map(([v, label]) => {
                      const on = faltanView === v
                      return <button key={v} aria-pressed={on} onClick={() => setFaltanView(v)} style={{ cursor: 'pointer', border: 'none', borderRadius: 6, padding: '4px 10px', font: '700 10.5px var(--font-ui)', background: on ? '#10233F' : 'transparent', color: on ? '#F3EFE6' : 'rgba(20,35,61,0.55)' }}>{label}</button>
                    })}
                  </div>
                )}
                {faltanOpen && faltan.length > 0 && (() => { const pts = faltan.reduce((n, x) => n + taskWeight(x.t), 0); return <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>{pts} pts restantes</span> })()}
              </div>
              {!faltanOpen ? null : faltan.length === 0
                ? <div style={{ fontSize: 13, color: '#2E6E6E', fontWeight: 600, padding: '4px 0' }}>Cerraste todo lo que planeaste esta semana ✦</div>
                : faltanView === 'tabla' ? (
                  <div style={{ overflowX: 'auto', border: '1px solid rgba(15,35,64,0.08)', borderRadius: 10 }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid rgba(15,35,64,0.10)', background: 'rgba(15,35,64,0.02)' }}>
                          {['Día', 'Tarea', 'Épica', 'Estado', 'Prioridad', 'Dificultad', 'Avance', 'Vence'].map(h => (
                            <th key={h} style={{ textAlign: 'left', padding: '8px 10px', font: '700 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)', whiteSpace: 'nowrap' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {orden.map(x => {
                          const { e, t } = x
                          const vencida = t.plan && t.plan < today && t.status !== 'Terminada'
                          return (
                            <tr key={planKey(e.id, t)} className="backlog-row" onClick={() => setTaskView({ eId: e.id, tid: t.id! })} style={{ borderBottom: '1px solid rgba(15,35,64,0.06)', cursor: 'pointer' }}>
                              <td style={{ padding: '7px 10px', whiteSpace: 'nowrap', font: '700 11px var(--font-ui)', color: vencida ? '#B0522E' : 'rgba(20,35,61,0.6)' }}>{t.plan ? fmtDue(t.plan) : '—'}{vencida ? ' ⏳' : ''}</td>
                              <td style={{ padding: '7px 10px', fontSize: 13, fontWeight: 600, color: '#16365F', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</td>
                              <td style={{ padding: '7px 10px', whiteSpace: 'nowrap' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'rgba(20,35,61,0.6)' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />{e.name}</span></td>
                              <td style={{ padding: '7px 10px' }}><span style={{ font: '700 10px var(--font-ui)', color: taskStyle(t.status).c, background: taskStyle(t.status).bg, borderRadius: 99, padding: '2px 8px', whiteSpace: 'nowrap' }}>{taskStyle(t.status).label}</span></td>
                              <td style={{ padding: '7px 10px' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'rgba(20,35,61,0.6)' }}><PrioBars p={t.priority} size={12} />{prioStyle(t.priority).label}</span></td>
                              <td style={{ padding: '7px 10px' }}>{t.difficulty ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: difStyle(t.difficulty).c }}><DifDots d={t.difficulty} size={10} />{difStyle(t.difficulty).label}</span> : <span style={{ color: 'rgba(20,35,61,0.35)' }}>—</span>}</td>
                              <td style={{ padding: '7px 10px', fontSize: 12, fontWeight: 700, color: 'rgba(20,35,61,0.6)' }}>{typeof t.progress === 'number' ? `${t.progress}%` : '—'}</td>
                              <td style={{ padding: '7px 10px', whiteSpace: 'nowrap', fontSize: 12, fontWeight: 600, color: dueTone(t.due, false).c }}>{t.due ? fmtDue(t.due) : '—'}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    {orden.map(x => {
                      const { e, t } = x
                      const vencida = t.plan && t.plan < today && t.status !== 'Terminada'
                      const dt = dueTone(t.due, false)
                      return (
                        <div key={planKey(e.id, t)} {...clickable(() => setTaskView({ eId: e.id, tid: t.id! }), `Ver ${t.t}`)}
                          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
                          <span title={t.plan ? `Planeada para ${fmtDue(t.plan)}` : 'Sin día'} style={{ flexShrink: 0, width: 52, textAlign: 'center', font: '700 10px var(--font-ui)', color: vencida ? '#B0522E' : 'rgba(20,35,61,0.55)', background: vencida ? 'rgba(176,82,46,0.10)' : 'rgba(15,35,64,0.04)', border: vencida ? '1px solid rgba(176,82,46,0.3)' : '1px solid transparent', borderRadius: 7, padding: '3px 0' }}>
                            {t.plan ? (relShort(t.plan) === 'Hoy' ? 'HOY' : `${DAYS[(new Date(t.plan + 'T00:00:00').getDay() + 6) % 7]} ${dayNum(t.plan)}`) : '—'}
                          </span>
                          <span style={{ width: prioStyle(t.priority).accentW, height: 22, borderRadius: 99, background: prioStyle(t.priority).accent, flexShrink: 0 }} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 2, flexWrap: 'wrap' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} />{e.name}</span>
                              <span style={{ font: '700 10px var(--font-ui)', color: taskStyle(t.status).c, background: taskStyle(t.status).bg, borderRadius: 99, padding: '1px 7px' }}>{taskStyle(t.status).label}</span>
                              {vencida && <span style={{ font: '700 10px var(--font-ui)', color: '#B0522E' }}>⏳ atrasada</span>}
                              {t.difficulty && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, font: '700 10px var(--font-ui)', color: difStyle(t.difficulty).c }}><DifDots d={t.difficulty} size={9} />{difStyle(t.difficulty).label}</span>}
                              {t.due && <span style={{ font: '700 10px var(--font-ui)', color: dt.c }}>vence {fmtDue(t.due)}</span>}
                            </div>
                          </div>
                          {typeof t.progress === 'number' && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0, width: 70 }}>
                              <span style={{ flex: 1, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${t.progress}%`, height: '100%', background: e.color }} /></span>
                              <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span>
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
            </div>
          )
        })()}

        {/* NO SE TERMINARON ESTA SEMANA — tareas que se tenían que terminar esta semana
            (con entrega en la semana, o que estuvieron planeadas aquí según el historial)
            y no se cerraron dentro de la semana. Excluye las que siguen en el plan de la
            semana (esas están en "Faltan por cerrar") y las que sí se cerraron aquí. */}
        {(() => {
          const noTermino = all.filter(x => {
            const t = x.t
            if (t.doneAt && t.doneAt < mon) return false                 // se terminó antes de la semana
            if (inWeek(t.doneAt)) return false                           // se terminó DENTRO de la semana → cumplida
            const pendingHere = inWeek(t.plan) && t.status !== 'Terminada'  // sigue en el plan de la semana → ya está en "Faltan por cerrar"
            if (pendingHere) return false
            // Se tenía que terminar esta semana: entrega (Vence) en la semana, o estuvo planeada aquí
            return inWeek(t.due) || (t.planHist || []).some(d => d >= mon && d <= sun)
          }).sort((a, b) => (a.t.due || a.t.plan || '9999').localeCompare(b.t.due || b.t.plan || '9999'))
          if (noTermino.length === 0) return null   // no ocupa espacio si no hay nada
          return (
            <div className="glass" style={{ borderRadius: 16, padding: '15px 17px', marginBottom: 20, border: '1px solid rgba(176,82,46,0.28)' }}>
              <button onClick={() => setMovidasOpen(v => !v)} aria-expanded={movidasOpen} style={{ display: 'flex', alignItems: 'center', gap: 8, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, marginBottom: movidasOpen ? 9 : 0 }}>
                <span style={{ height: 7, width: 7, borderRadius: 99, background: '#B0522E' }} />
                <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.18em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>No se terminaron esta semana</span>
                <span className="serif" style={{ fontStyle: 'italic', fontWeight: 600, fontSize: 15, color: '#B0522E' }}>{noTermino.length}</span>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" style={{ color: 'rgba(20,35,61,0.45)', transform: movidasOpen ? 'none' : 'rotate(-90deg)', transition: 'transform .15s' }}><path d="m6 9 6 6 6-6" /></svg>
              </button>
              {movidasOpen && (
                <>
                  <div style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.55)', marginBottom: 8 }}>Se tenían que terminar esta semana (por su entrega o porque estaban planeadas aquí) y quedaron sin cerrar: se movieron a otra semana, se quitaron del plan o siguen abiertas.</div>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    {noTermino.map(x => {
                      const { e, t } = x
                      const done = t.status === 'Terminada'                       // terminada, pero DESPUÉS de la semana
                      const destWeek = t.plan ? mondayISO(t.plan) : ''
                      const destSame = destWeek && destWeek === mondayISO(today)
                      return (
                        <div key={planKey(e.id, t)} {...clickable(() => setTaskView({ eId: e.id, tid: t.id! }), `Ver ${t.t}`)}
                          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
                          <span style={{ flexShrink: 0, width: 22, textAlign: 'center', color: done ? '#2E6E6E' : '#B0522E', fontSize: 14 }}>{done ? '✓' : '↪'}</span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 600, color: done ? 'rgba(20,35,61,0.5)' : '#16365F', textDecoration: done ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 2, flexWrap: 'wrap' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} />{e.name}</span>
                              {/* Por qué se esperaba esta semana */}
                              {inWeek(t.due) && <span style={{ font: '700 10px var(--font-ui)', color: '#B0522E' }}>vencía {fmtDue(t.due)}</span>}
                              {/* Qué pasó */}
                              {done
                                ? <span style={{ font: '700 10px var(--font-ui)', color: '#2E6E6E' }}>terminada {t.doneAt ? fmtDue(t.doneAt) : 'después'}</span>
                                : t.plan
                                  ? <span style={{ font: '700 10px var(--font-ui)', color: '#A87A2C', background: 'rgba(194,147,58,0.12)', border: '1px solid rgba(194,147,58,0.3)', borderRadius: 99, padding: '1px 8px' }}>→ {destSame ? 'esta semana' : weekRangeLabel(destWeek)}</span>
                                  : <span style={{ font: '700 10px var(--font-ui)', color: 'rgba(20,35,61,0.5)', background: 'rgba(15,35,64,0.05)', borderRadius: 99, padding: '1px 8px' }}>sin plan</span>}
                              {t.difficulty && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, font: '700 10px var(--font-ui)', color: difStyle(t.difficulty).c }}><DifDots d={t.difficulty} size={9} />{difStyle(t.difficulty).label}</span>}
                            </div>
                          </div>
                          {typeof t.progress === 'number' && <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span>}
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          )
        })()}

        {/* PASTELES + COMPARACIÓN — composición del trabajo y tendencia semanal */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 14, marginBottom: 20 }}>
          {/* Composición del pipeline */}
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px' }}>
            {secTitle('Composición del plan', `${committed.length} tareas de la semana`)}
            {committed.length === 0
              ? <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)', padding: '10px 0' }}>No planeaste tareas esta semana.</div>
              : <Donut segments={estSegs} centerTop={String(committed.length)} centerBottom="tareas" />}
          </div>

          {/* Tipo de trabajo cerrado (dificultad) */}
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px' }}>
            {secTitle('Trabajo cerrado', `${completed.length} completadas · por dificultad`)}
            {completed.length === 0
              ? <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)', padding: '10px 0' }}>Aún no cierras nada esta semana.</div>
              : <Donut segments={difSegs} centerTop={String(points)} centerBottom="puntos" />}
          </div>

          {/* Vs. semana pasada */}
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px' }}>
            {secTitle('Vs. semana pasada', weekRangeLabel(lastMon))}
            {[
              { l: 'Completadas', cur: completed.length, prev: lastCompleted.length },
              { l: 'Puntos de esfuerzo', cur: points, prev: lastPoints },
            ].map(row => {
              const d = delta(row.cur, row.prev)
              const max = Math.max(row.cur, row.prev, 1)
              return (
                <div key={row.l} style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
                    <span className="serif" style={{ fontSize: 26, fontWeight: 600, lineHeight: 1, color: '#10233F' }}>{row.cur}</span>
                    <span style={{ fontSize: 12, color: 'rgba(20,35,61,0.5)' }}>{row.l}</span>
                    <span style={{ flex: 1 }} />
                    <span style={{ font: '800 12px var(--font-ui)', color: d.c }}>{d.txt === '=' ? '=' : (d.txt.startsWith('+') ? '▲ ' : '▼ ') + d.txt.replace('+', '').replace('-', '')}</span>
                  </div>
                  {/* dos barras: esta semana (color) vs pasada (gris) */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ height: 7, borderRadius: 99, background: 'rgba(15,35,64,0.06)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${(row.cur / max) * 100}%`, height: '100%', background: '#C2933A' }} /></span>
                    <span style={{ height: 7, borderRadius: 99, background: 'rgba(15,35,64,0.06)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${(row.prev / max) * 100}%`, height: '100%', background: 'rgba(20,35,61,0.3)' }} /></span>
                  </div>
                </div>
              )
            })}
            <div style={{ display: 'flex', gap: 14, fontSize: 10.5, color: 'rgba(20,35,61,0.5)', marginTop: 2 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 10, height: 5, borderRadius: 99, background: '#C2933A' }} /> esta semana</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 10, height: 5, borderRadius: 99, background: 'rgba(20,35,61,0.3)' }} /> pasada</span>
            </div>
          </div>
        </div>

        {/* Tareas diarias (rutinas) de la semana */}
        {rut.length > 0 && (
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px', marginBottom: 20 }}>
            {secTitle('Tareas diarias', `${rutTotal} de ${rutMax} marcas`)}
            <div style={{ overflowX: 'auto' }}>
              <div style={{ minWidth: 380 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(120px,1.4fr) repeat(7,1fr) 46px', gap: 4, alignItems: 'center', paddingBottom: 5 }}>
                  <span />
                  {days.map((d, k) => (
                    <div key={d} style={{ textAlign: 'center' }}>
                      <div style={{ font: '700 9px/1 var(--font-ui)', color: d === today ? '#A87A2C' : 'rgba(20,35,61,0.42)' }}>{DAYS[k]}</div>
                      <div className="serif" style={{ fontSize: 12, fontWeight: 600, color: d === today ? '#A87A2C' : '#10233F' }}>{dayNum(d)}</div>
                    </div>
                  ))}
                  <span />
                </div>
                {activeEpics.flatMap(e => (e.routines || []).map((r, ri) => ({ e, r, ri }))).map(({ e, r, ri }) => {
                  const wk = getRoutineWeek(r, mon); const n = wk.filter(Boolean).length
                  const nc = n >= 5 ? '#2E6E6E' : n >= 3 ? '#A87A2C' : 'rgba(20,35,61,0.42)'
                  return (
                    <div key={e.id + ':' + ri} style={{ display: 'grid', gridTemplateColumns: 'minmax(120px,1.4fr) repeat(7,1fr) 46px', gap: 4, alignItems: 'center', padding: '3px 0', borderTop: '1px solid rgba(15,35,64,0.05)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <span style={{ width: 8, height: 8, borderRadius: 99, background: e.color, flexShrink: 0 }} />
                        <span style={{ fontSize: 11.5, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.t}</span>
                      </span>
                      {days.map((d, di) => {
                        const on = wk[di]
                        return (
                          <button key={d} onClick={() => toggleRoutineWeekDay(e, ri, mon, di)} title={`${r.t} · ${DAYNAMES[di]} ${dayNum(d)}`}
                            style={{ height: 22, borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', border: on ? 'none' : d === today ? '1.5px solid rgba(194,147,58,0.5)' : '1px solid rgba(15,35,64,0.12)', background: on ? e.color : '#fff', color: '#fff' }}>
                            {on && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}
                          </button>
                        )
                      })}
                      <span style={{ textAlign: 'right', font: '800 10px var(--font-ui)', color: nc }}>{n}/7</span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 14 }}>
          {/* Logros */}
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px' }}>
            {secTitle('Logros de la semana', completed.length ? 'lo más difícil primero' : undefined)}
            {(() => {
              // Deduplica por tarea (una recurrente puede cerrar varios ciclos en la semana);
              // la fecha mostrada usa doneAt o el último ciclo cumplido en la semana.
              const logros = Array.from(new Map(completed.map(x => [planKey(x.e.id, x.t), x])).values())
              if (logros.length === 0) return <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)' }}>Aún no cierras nada esta semana.</div>
              return logros.sort((a, b) => taskWeight(b.t) - taskWeight(a.t)).slice(0, 8).map(x => {
                const doneD = x.t.doneAt || (x.t.repeatDone || []).filter(d => d >= mon && d <= sun).slice(-1)[0] || ''
                return (
                  <div key={planKey(x.e.id, x.t)} {...clickable(() => setTaskView({ eId: x.e.id, tid: x.t.id! }), `Ver ${x.t.t}`)}
                    style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 0', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
                    <span style={{ flexShrink: 0, height: 17, width: 17, borderRadius: 99, background: '#2E6E6E', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>
                    </span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.t.t}{x.t.repeat && <span title="Recurrente" style={{ marginLeft: 6, font: '700 9.5px var(--font-ui)', color: REPEAT_TONE.c }}>↻</span>}</span>
                    {x.t.difficulty && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, font: '700 9.5px var(--font-ui)', color: difStyle(x.t.difficulty).c }}><DifDots d={x.t.difficulty} size={9} />{difStyle(x.t.difficulty).label}</span>}
                    <span style={{ flexShrink: 0, fontSize: 10.5, color: 'rgba(20,35,61,0.45)' }}>{fmtDue(doneD)}</span>
                  </div>
                )
              })
            })()}
          </div>

          {/* En qué trabajaste */}
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px' }}>
            {secTitle('En qué trabajaste', worked.length ? `${worked.length} tareas con avance` : undefined)}
            {worked.length === 0
              ? <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)' }}>Sin avances registrados esta semana.</div>
              : [...worked].sort((a, b) => diasTrabajados(b.t) - diasTrabajados(a.t)).slice(0, 8).map(x => {
                const dw = (x.t.progressLog || []).filter(l => inWeek(l.d)).length
                return (
                  <div key={planKey(x.e.id, x.t)} {...clickable(() => setTaskView({ eId: x.e.id, tid: x.t.id! }), `Ver ${x.t.t}`)}
                    style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 0', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
                    <span style={{ width: 8, height: 8, borderRadius: 99, background: x.e.color, flexShrink: 0 }} />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 600, color: x.t.status === 'Terminada' ? 'rgba(20,35,61,0.5)' : '#16365F', textDecoration: x.t.status === 'Terminada' ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.t.t}</span>
                    {typeof x.t.progress === 'number' && <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{x.t.progress}%</span>}
                    <span title={`${dw} día(s) de trabajo esta semana`} style={{ flexShrink: 0, font: '700 9.5px var(--font-ui)', color: MULTIDIA_TONE.c, background: MULTIDIA_TONE.bg, border: `1px solid ${MULTIDIA_TONE.border}`, borderRadius: 99, padding: '1px 7px' }}>⧗ {dw}d</span>
                  </div>
                )
              })}
          </div>

          {/* Se están arrastrando */}
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px' }}>
            {secTitle('Se están arrastrando', arrastran.length ? 'sin terminar, de esta semana y anteriores' : undefined)}
            {arrastran.length === 0
              ? <div style={{ fontSize: 12.5, color: '#2E6E6E', fontWeight: 600 }}>Nada se está atorando ✦</div>
              : [...arrastran].sort((a, b) => arrastraDias(b.t) - arrastraDias(a.t)).slice(0, 12).map(x => {
                const t = x.t
                const worked = new Set((t.progressLog || []).map(l => l.d)).size
                // Etiqueta: días trabajados, o "movida" (su plan cambió), o "atrasada" (ya venció)
                const tag = worked >= 2 ? { txt: `⧗ ${worked} días`, c: MULTIDIA_TONE.c }
                  : (t.planHist || []).length > 0 ? { txt: '↪ movida', c: '#A87A2C' }
                  : (t.plan && t.plan < today) ? { txt: '⏳ atrasada', c: '#B0522E' }
                  : { txt: `⧗ ${arrastraDias(t)} días`, c: MULTIDIA_TONE.c }
                return (
                  <div key={planKey(x.e.id, t)} {...clickable(() => setTaskView({ eId: x.e.id, tid: t.id! }), `Ver ${t.t}`)}
                    style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 0', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
                    <span style={{ width: 8, height: 8, borderRadius: 99, background: x.e.color, flexShrink: 0 }} />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</span>
                    <span style={{ flexShrink: 0, font: '700 9.5px var(--font-ui)', color: tag.c }}>{tag.txt}</span>
                  </div>
                )
              })}
          </div>

          {/* Por épica */}
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px' }}>
            {secTitle('Por épica', 'cerradas esta semana')}
            {(() => {
              const byEpic = activeEpics.map(e => ({
                e,
                done: completed.filter(x => x.e.id === e.id).length,
                plan: committed.filter(x => x.e.id === e.id).length,
              })).filter(g => g.plan > 0 || g.done > 0).sort((a, b) => b.done - a.done)
              if (!byEpic.length) return <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)' }}>Sin actividad por épica esta semana.</div>
              const max = Math.max(...byEpic.map(g => g.plan || g.done), 1)
              return byEpic.map(g => (
                <div key={g.e.id} {...clickable(() => setEpicPeek(g.e.id), `Ver ${g.e.name}`)} className="ep-venc-row" style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 0', cursor: 'pointer' }}>
                  <span style={{ width: 8, height: 8, borderRadius: 99, background: g.e.color, flexShrink: 0 }} />
                  <span style={{ flex: '0 0 120px', fontSize: 12, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.e.name}</span>
                  <span style={{ flex: 1, height: 7, borderRadius: 99, background: 'rgba(15,35,64,0.07)', overflow: 'hidden', minWidth: 40 }}>
                    <span style={{ display: 'block', width: `${(g.done / max) * 100}%`, height: '100%', background: g.e.color }} />
                  </span>
                  <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.6)' }}>{g.done}/{g.plan}</span>
                </div>
              ))
            })()}
          </div>
        </div>
      </div>
    )
  }

  const renderPlanToday = () => {
    const week = planMode === 'semana'
    const ajuste = planMode === 'ajuste'
    const multi = planMode === '2sem' || planMode === '3sem' || planMode === 'mes'
    const sprintLanes = planMode === '2sem' || planMode === '3sem'   // multi-semana con carriles (estilo Ajuste)
    const resumen = planMode === 'resumen'
    const detalle = planMode === 'detalle'   // Vista B: maestro/detalle (lista + detalle sin popup)
    const monthy = planMode === 'mes'   // navegación/etiqueta por mes
    const board = week || ajuste || multi || resumen || detalle
    const weekMonday = mondayISO(viewDate)
    const todayMonday = mondayISO(today)
    // Semanas del horizonte según el modo
    const weekMondays = monthy ? monthWeekMondays(viewDate)
      : Array.from({ length: planMode === '3sem' ? 3 : planMode === '2sem' ? 2 : 1 }, (_, k) => addDays(weekMonday, k * 7))
    const hStart = weekMondays[0]
    const hEnd = addDays(weekMondays[weekMondays.length - 1], 6)
    const horizonHasToday = today >= hStart && today <= hEnd
    const weekRel = weekMonday === todayMonday ? 'Esta semana'
      : weekMonday === addDays(todayMonday, 7) ? 'Próxima semana'
      : weekMonday === addDays(todayMonday, -7) ? 'Semana pasada'
      : weekRangeLabel(weekMonday)
    const monthName = cap(new Date(viewDate + 'T00:00:00').toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }))
    // Etiquetas del masthead
    const bigLabel = detalle ? 'Detalle' : monthy ? monthName : (week || ajuste || resumen) ? weekRangeLabel(weekMonday) : spanLabel(hStart, hEnd)
    const eyebrow = detalle ? 'Lista + detalle' : week ? 'Enfoque de la semana' : ajuste ? 'Ajuste de la semana' : resumen ? 'Resumen de la semana' : planMode === 'mes' ? 'Plan del mes' : `Sprint · ${weekMondays.length} semanas`
    const topLabel = detalle ? 'Todas las actividades' : (week || ajuste || resumen) ? weekRel
      : monthy ? (viewDate.slice(0, 7) === today.slice(0, 7) ? 'Este mes' : 'Otro mes')
      // "Próximas N semanas" sólo si la ventana arranca en la semana actual; si la
      // deslizaste hacia atrás (para ver semanas pasadas) muestra el rango real.
      : (hStart === todayMonday ? `Próximas ${weekMondays.length} semanas` : spanLabel(hStart, hEnd))
    // Progreso del horizonte
    let wTot = 0, wDone = 0
    if (board) activeEpics.forEach(e => (e.tasks || []).forEach(t => {
      if (t.plan && t.status !== ARCHIVED && t.plan >= hStart && t.plan <= hEnd) { wTot++; if (t.status === 'Terminada') wDone++ }
    }))
    // Semana/2 sem/3 sem: las flechas deslizan UNA semana (así puedes traer las
    // semanas pasadas al lado de la actual). Mes: navega mes a mes.
    const stepDays = multi ? 7 : weekMondays.length * 7
    const goPrev = () => setViewDate(monthy ? addMonths(viewDate, -1) : addDays(viewDate, -stepDays))
    const goNext = () => setViewDate(monthy ? addMonths(viewDate, 1) : addDays(viewDate, stepDays))
    const empty = planTotal === 0
    const suggestions: { e: Epica; i: number; t: EpicaTask }[] = []
    if (empty) {
      activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
        if (t.status === 'Terminada' || t.plan === viewDate) return
        if (!t.due) return
        const ok = isToday ? (daysUntil(t.due) ?? 1e9) <= 7 : t.due <= viewDate
        if (ok) suggestions.push({ e, i, t })
      }))
      suggestions.sort((a, b) => (a.t.due || '').localeCompare(b.t.due || ''))
    }
    return (
      <div className="ep-pop" style={{ background: '#fff', border: '1px solid rgba(15,35,64,0.10)', borderRadius: 20, boxShadow: '0 24px 50px -34px rgba(15,35,64,0.5)', overflow: 'hidden', marginBottom: 26 }}>
        <div style={{ height: 3, background: 'linear-gradient(90deg,#10233F 0%,#C2933A 55%,#E7C56B 100%)' }} />
        <div className="plan-body" style={{ padding: '26px 28px' }}>
          <div className="plan-mast" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <span className="serif" style={{ fontStyle: 'italic', fontSize: 14, color: '#A87A2C' }}>{board ? topLabel : isToday ? greeting() : relLong(viewDate)}</span>
              <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.22em', textTransform: 'uppercase', color: '#A87A2C' }}>{board ? eyebrow : isToday ? 'Enfoque de hoy' : 'Plan del día'}</span>
              {board
                ? <span className="serif plan-date" style={{ fontWeight: 600, fontSize: 30, lineHeight: 1, color: '#10233F' }}>{bigLabel}</span>
                : isToday && planAllDone
                  ? <span className="serif plan-date" style={{ fontStyle: 'italic', fontSize: 26, lineHeight: 1, color: '#A87A2C' }}>Enfoque cumplido ✦</span>
                  : <span className="serif plan-date" style={{ fontWeight: 600, fontSize: 30, lineHeight: 1, color: '#10233F' }}>{dateLabel(viewDate)}</span>}
            </div>
            {/* Plegado a fondo: cuando vistaOpen es false, esta flecha es lo ÚNICO que queda aparte
                del título — interruptor de vista, filtros y lista viven todos adentro de lo que
                se pliega, no sólo la lista como antes. */}
            <button onClick={() => setVistaOpen(v => !v)} aria-expanded={vistaOpen} aria-controls="vista-body" aria-label={vistaOpen ? 'Plegar' : 'Desplegar'}
              style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 14, flexShrink: 0, transform: vistaOpen ? 'none' : 'rotate(180deg)', transition: 'transform .15s' }}>▾</button>
          </div>

          {vistaOpen && (<div id="vista-body">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
              {/* Interruptor de horizonte: Día · Semana · 2 sem · 3 sem · Mes */}
              <div role="group" aria-label="Vista del enfoque" className="ep-modes" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 10, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)', flexWrap: 'wrap' }}>
                {([['dia', 'Día'], ['detalle', 'Detalle'], ['ajuste', 'Ajuste'], ['semana', 'Semana'], ['3sem', '3 sem'], ['resumen', 'Resumen']] as const).map(([m, label]) => {
                  const on = planMode === m
                  return <button key={m} aria-pressed={on} onClick={() => setPlanMode(m)} style={{ cursor: 'pointer', border: 'none', borderRadius: 8, padding: '6px 11px', font: '700 12px var(--font-ui)', background: on ? '#10233F' : 'transparent', color: on ? '#F3EFE6' : 'rgba(20,35,61,0.55)', transition: 'background .15s', whiteSpace: 'nowrap' }}>{label}</button>
                })}
              </div>
              {/* El calendario del mes y la línea de tiempo viven en el Roadmap (antes había copias aquí). */}
              <a href={`/roadmap?v=calendario&cz=${week || ajuste || resumen ? 'semana' : multi ? 'mes' : 'dia'}&d=${viewDate}${weekEpica !== 'todas' ? `&ep=${encodeURIComponent(weekEpica)}` : ''}`} title="El calendario del mes y la línea de tiempo están en Roadmap" style={{ font: '700 12px var(--font-ui)', color: '#A87A2C', textDecoration: 'none', whiteSpace: 'nowrap', padding: '6px 4px' }}>📅 Calendario en Roadmap ↗</a>
              {/* Navegación por horizonte, o "‹ Hoy" en modo día */}
              {board ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <button onClick={goPrev} aria-label={multi ? 'Una semana atrás' : 'Período anterior'} title={multi ? 'Una semana atrás (para ver semanas pasadas)' : undefined} style={{ height: 33, width: 33, borderRadius: 9, border: '1px solid rgba(15,35,64,0.12)', background: '#fff', cursor: 'pointer', color: '#10233F', fontSize: 15 }}>‹</button>
                  {!horizonHasToday && <button onClick={() => setViewDate(today)} style={{ border: '1px solid rgba(194,147,58,0.4)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 9, padding: '8px 12px', font: '700 12px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap' }}>{monthy ? 'Este mes' : (week || ajuste || resumen) ? 'Esta semana' : 'Ahora'}</button>}
                  <button onClick={goNext} aria-label={multi ? 'Una semana adelante' : 'Período siguiente'} title={multi ? 'Una semana adelante' : undefined} style={{ height: 33, width: 33, borderRadius: 9, border: '1px solid rgba(15,35,64,0.12)', background: '#fff', cursor: 'pointer', color: '#10233F', fontSize: 15 }}>›</button>
                </div>
              ) : !isToday && (
                <button onClick={() => setViewDate(today)} style={{ border: '1px solid rgba(194,147,58,0.4)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 10, padding: '9px 14px', font: '700 12.5px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap' }}>‹ Hoy</button>
              )}
              {/* Presupuesto del día: suma de pesos por dificultad de lo pendiente */}
              {!board && planPend.length > 0 && (() => {
                const load = planPend.reduce((n, x) => n + taskWeight(x.t), 0)
                // Horas estimadas del día (por dificultad), AJUSTADAS con tu calibración si hay datos.
                const calMin = planPend.reduce((n, x) => { const base = estMinForDay(x.t, viewDate); if (!base) return n; const d = difForDay(x.t, viewDate); const dp = dayPlanFor(x.t, viewDate); const custom = (typeof x.t.estMin === 'number' && x.t.estMin > 0) || (dp && typeof dp.estMin === 'number' && dp.estMin > 0); const f = custom ? 1 : effCalFactor(calibration, d); return n + base * f }, 0)
                const asH = (m: number) => m >= 60 ? `${Math.round(m / 60 * 10) / 10}h` : `${Math.round(m)}m`
                const pctLoad = dayCapacity > 0 ? load / dayCapacity : 0
                const c = pctLoad > 1 ? '#B0522E' : pctLoad > 0.85 ? '#A87A2C' : '#2E6E6E'
                const bg = pctLoad > 1 ? 'rgba(176,82,46,0.10)' : pctLoad > 0.85 ? 'rgba(194,147,58,0.12)' : 'rgba(62,142,142,0.10)'
                return (
                  <div title={`Carga del día: fácil 1 · media 2 · difícil 3. ${load} de ${dayCapacity} puntos.${pctLoad > 1 ? ' Vas sobrecargado.' : ''}`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 7, borderRadius: 99, padding: '5px 10px', background: bg, border: `1px solid ${c}44` }}>
                    <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: c }}>Carga</span>
                    <span style={{ width: 46, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.10)', overflow: 'hidden' }}>
                      <span style={{ display: 'block', width: `${Math.min(100, pctLoad * 100)}%`, height: '100%', background: c }} />
                    </span>
                    <span style={{ font: '800 11px var(--font-ui)', color: c, whiteSpace: 'nowrap' }}>{load}/{dayCapacity}</span>
                    {calMin > 0 && <span title={`≈ tiempo estimado del día por dificultad${calibration.totalN >= 3 ? ' · ajustado con tu calibración' : ''}`} style={{ font: '800 10.5px var(--font-ui)', color: c, whiteSpace: 'nowrap', opacity: .85 }}>· ≈{asH(calMin)}</span>}
                    <span style={{ display: 'inline-flex', gap: 2 }}>
                      <button onClick={() => setDayCapacity(v => Math.max(1, v - 1))} aria-label="Bajar presupuesto" style={{ height: 16, width: 16, borderRadius: 4, cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', color: c, fontSize: 11, lineHeight: 1 }}>−</button>
                      <button onClick={() => setDayCapacity(v => Math.min(40, v + 1))} aria-label="Subir presupuesto" style={{ height: 16, width: 16, borderRadius: 4, cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', color: c, fontSize: 11, lineHeight: 1 }}>+</button>
                    </span>
                  </div>
                )
              })()}
              {(board ? wTot > 0 : planTotal > 0) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <ProgressRing pct={board ? (wTot ? Math.round((wDone / wTot) * 100) : 0) : planPct} done={board ? wTot > 0 && wDone === wTot : planAllDone} />
                  <span style={{ fontSize: 12, color: 'rgba(20,35,61,0.55)', whiteSpace: 'nowrap' }}><span className="serif" style={{ fontSize: 18, color: '#10233F' }}>{board ? wDone : planDone.length}</span> de {board ? wTot : planTotal} hechas</span>
                </div>
              )}
              {/* Dos caminos distintos: traer algo que ya existe, o crear algo nuevo. */}
              {!board && planPend.length > 0 && !focus.active && (
                <button onClick={pickNextNow} title="Elige la mejor siguiente tarea de hoy y arranca el cronómetro" style={{ border: 'none', background: 'linear-gradient(135deg,#3E8E8E,#2E6E6E)', color: '#fff', borderRadius: 10, padding: '9px 15px', font: '800 12.5px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap' }}>⚡ ¿Qué ahora?</button>
              )}
              {!board && <BreakButton onStart={startBreak} />}
              {(planMode === 'dia' || ajuste || detalle) && viewDate <= today && (() => {
                const pastPend = viewDate < today && planPend.length > 0
                const warn = arrastradas.length > 0 || pastPend
                return (
                <button onClick={() => setDayCloseOpen(true)} title={pastPend ? 'Este día quedó sin cerrar — mueve sus pendientes a hoy u otro día' : 'Cierre del día: resumen, planeado vs trabajado, comentario y mover pendientes'} style={{ border: warn ? '1px solid rgba(176,82,46,0.4)' : '1px solid rgba(15,35,64,0.16)', background: warn ? 'rgba(176,82,46,0.06)' : '#fff', color: warn ? '#B0522E' : '#16365F', borderRadius: 10, padding: '9px 15px', font: '700 12.5px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap' }}>🌙 Cerrar día{pastPend ? ` · ${planPend.length} sin cerrar` : arrastradas.length > 0 ? ` · ${arrastradas.length} arrastre` : ''}</button>
                )
              })()}
              {/* Antes vivía suelto en el toolbar de "Todas las épicas" — lejos de las vistas
                  semanales donde de verdad se está revisando la semana. Mismo nivel que Cerrar día.
                  Sólo se muestra viendo la semana que se revisa (weekSummary.mon: la actual, o el
                  lunes la que acaba de cerrar) o la de hoy: la revisión siempre opera sobre weekSummary — mostrar
                  el botón mientras navegas ‹/› a otra semana (renderPlanResumen sí respeta viewDate)
                  invitaba a cerrar/calificar/comentar la semana equivocada sin que nada avisara del desfase.
                  El lunes, viendo la semana que empieza, la etiqueta dice que revisa la pasada. */}
              {(week || ajuste || resumen) && (mondayISO(viewDate) === weekSummary.mon || mondayISO(viewDate) === mondayISO(today)) && (() => {
                const wPend = weekSummary.committed.length
                const pasada = mondayISO(viewDate) !== weekSummary.mon
                return (
                  <button onClick={() => setWeekCloseOpen(true)} title={`Revisión semanal guiada (${weekRangeLabel(weekSummary.mon)}): la semana, lo que se arrastra, estancadas, sin fecha, estructura y la próxima semana`} style={{ border: wPend ? '1px solid rgba(176,82,46,0.4)' : '1px solid rgba(15,35,64,0.16)', background: wPend ? 'rgba(176,82,46,0.06)' : '#fff', color: wPend ? '#B0522E' : '#16365F', borderRadius: 10, padding: '9px 15px', font: '700 12.5px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap' }}>{pasada ? '📋 Revisión de la semana pasada' : '📋 Revisión semanal'}{wPend ? ` · ${wPend} sin cerrar` : ''}</button>
                )
              })()}
              <button onClick={() => setPickerOpen(true)} title="Traer al plan una tarea que ya existe (atajo: B)" style={{ border: '1px solid rgba(194,147,58,0.4)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 10, padding: '9px 15px', font: '700 12.5px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap' }}>Del backlog</button>
              <button onClick={() => newTaskForDay(board ? (horizonHasToday ? today : hStart) : viewDate)} title="Crear una tarea nueva" style={{ ...goldBtn, padding: '9px 15px', font: '700 12.5px var(--font-ui)', whiteSpace: 'nowrap' }}>+ Nueva tarea</button>
            </div>

          {/* Filtros por estado de trabajo del día — presentes en las vistas board (salvo Resumen,
              que es un digest semanal y filtrarlo por "trabajo de hoy" vaciaría sus KPIs). */}
          {board && !resumen && renderWorkFilters(today)}

          {detalle ? (() => {
            // Vistas Detalle / Agenda en el Enfoque: operan sobre TODAS las tareas activas,
            // con el filtro de épica (chips), dificultad, "ocultar completadas" y un rango
            // de fecha (esta semana / 2 sem / mes) por su día "Hacer".
            const rStart = mondayISO(today)
            const [ry, rm] = today.split('-').map(Number)
            const monthEnd = `${today.slice(0, 7)}-${String(new Date(ry, rm, 0).getDate()).padStart(2, '0')}`
            const rEnd = mdRange === 'semana' ? addDays(rStart, 6) : mdRange === '2sem' ? addDays(rStart, 13) : mdRange === 'mes' ? monthEnd : ''
            const rStartUse = mdRange === 'mes' ? today.slice(0, 7) + '-01' : rStart
            const inRange = (t: EpicaTask) => mdRange === 'todas' ? true : taskDays(t).some(d => d >= rStartUse && d <= rEnd)
            const weekDays = Array.from({ length: 7 }, (_, k) => addDays(rStart, k))   // L-D de esta semana
            // Filtro por estado del día (Alta/Vencidas/Con avance/Estancadas/…) aplicado en ESTA vista.
            const passPF = (t: EpicaTask) => planFilter === 'alta' ? t.priority === 'alta'
              : planFilter === 'vencidas' ? (() => { const dl = daysUntil(t.due); return dl != null && dl < 0 })()
              : planFilter === 'avance' ? (t.progressLog || []).some(x => mdDay ? x.d === mdDay : true)
              : planFilter === 'estancada' ? isStuck(t)
              : planFilter === 'multidia' ? isMultiDay(t)
              : planFilter === 'arrastre' ? isCarried(t)
              : true
            // Una tarea "cuenta" para el día/rango + filtros elegidos (para los chips de épica y las filas).
            const matchDR = (t: EpicaTask) => t.status !== ARCHIVED && (weekDif === 'todas' || (t.difficulty || '') === weekDif) && !(boardHideDone && t.status === 'Terminada') && (mdDay ? taskDays(t).includes(mdDay) : inRange(t)) && passWork(t, mdDay || today) && passPF(t)
            // Épicas con tareas EN ese día/rango+filtros: si filtras a un día, sólo salen las de ese día.
            const enfEpics = activeEpics.filter(e => (e.tasks || []).some(matchDR))
            const effEnf = enfEpics.some(e => e.id === weekEpica) ? weekEpica : 'todas'
            // Sub-filtro por Feature: comparte weekFeature con las demás vistas (renderEpicaChips,
            // llamado dentro de renderBoardFilters más abajo, ya dibuja sus chips) — un solo estado,
            // no hace falta uno propio de esta vista.
            const enfRows = activeEpics.flatMap(e => (e.tasks || []).map((t, i) => ({ e, t, i })))
              .filter(x => (effEnf === 'todas' || x.e.id === effEnf) && matchDR(x.t)
                && (effEnf === 'todas' || weekFeature === 'todas' || (weekFeature === 'sin' ? !x.t.featureId : x.t.featureId === weekFeature))
                && (effEnf === 'todas' || weekFeature === 'todas' || matchWeekIni(x.t)))
            const rangeChips = (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', margin: '0 0 8px' }}>
                  <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>📅 Rango</span>
                  {([['todas', 'Todas'], ['semana', 'Esta semana'], ['2sem', 'Próx. 2 sem'], ['mes', 'Este mes']] as const).map(([k, label]) => {
                    const on = mdRange === k && !mdDay
                    return <button key={k} onClick={() => { setMdRange(k); setMdDay('') }} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.6)' }}>{label}</button>
                  })}
                </div>
                {/* Filtro por día concreto (L-D de esta semana) */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', margin: '0 0 12px' }}>
                  <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>Día</span>
                  {weekDays.map(d => {
                    const on = mdDay === d; const isTd = d === today
                    const lbl = cap(new Date(d + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short' }).replace('.', '')) + ' ' + dayNum(d)
                    return <button key={d} onClick={() => setMdDay(on ? '' : d)} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 11px', fontSize: 11, fontWeight: 700, border: on ? '1.5px solid #C2933A' : isTd ? '1px solid rgba(194,147,58,0.45)' : '1px solid rgba(15,35,64,0.12)', background: on ? 'rgba(194,147,58,0.14)' : '#fff', color: on ? '#A87A2C' : isTd ? '#A87A2C' : 'rgba(20,35,61,0.6)' }}>{lbl}</button>
                  })}
                  {mdDay && <button onClick={() => setMdDay('')} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11, fontWeight: 700 }}>Todos</button>}
                  <span style={{ flex: 1 }} />
                  {detalle && <button onClick={() => setDetShowRoutines(v => !v)} title="Mostrar/ocultar las rutinas diarias" style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, border: detShowRoutines ? '1px solid #7A6FB0' : '1px solid rgba(15,35,64,0.12)', background: detShowRoutines ? 'rgba(122,111,176,0.12)' : '#fff', color: detShowRoutines ? '#5F5596' : 'rgba(20,35,61,0.6)' }}>🔁 Rutinas diarias</button>}
                </div>
              </>
            )
            // La tarjeta colapsable ya NO vive aquí adentro — ahora envuelve TODA vista (Día,
            // Detalle, Ajuste, Semana…) desde afuera, un solo interruptor para las 9, así que esto
            // vuelve a ser contenido plano como cualquier otra vista.
            return <>{renderBoardFilters(enfEpics, effEnf)}{rangeChips}{renderMasterDetail(enfRows, { order: true, sort: enfSort, onSortKey: key => setEnfSort(s => nextSort(s, key)) })}</>
          })()
          : week ? renderPlanWeek() : ajuste ? renderPlanAjuste() : sprintLanes ? renderSprintAjuste(weekMondays) : resumen ? renderPlanResumen() : multi ? renderPlanSprint(weekMondays) : (<>

          {renderDayStrip()}

          {/* Revisión semanal pendiente (vie–lun): una línea discreta, descartable por el día. */}
          {isToday && revPendiente && revOcultoDia !== today && (
            <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 4, minHeight: 40, borderRadius: 11, border: '1px dashed rgba(194,147,58,0.45)', padding: '2px 3px 2px 13px' }}>
              <span style={{ flex: 1, minWidth: 0, font: '700 12px var(--font-ui)', color: '#A87A2C', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                📋 Revisión semanal pendiente<span className="ep-hide-sm" style={{ fontWeight: 600, color: 'rgba(20,35,61,0.45)' }}> · {weekRangeLabel(semanaRev)}</span> ·
              </span>
              <button onClick={() => setWeekCloseOpen(true)} style={{ flexShrink: 0, minHeight: 34, cursor: 'pointer', border: '1px solid rgba(194,147,58,0.45)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 9, padding: '0 12px', font: '800 12px var(--font-ui)' }}>Empezar</button>
              <button onClick={() => ocultarAvisoRevision(today)} aria-label="Ocultar por hoy" title="Ocultar por hoy" style={{ flexShrink: 0, minHeight: 34, minWidth: 34, cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.4)', borderRadius: 9, fontSize: 13 }}>✕</button>
            </div>
          )}

          {/* Fechas clave (hitos, objetivos, iniciativas, features) vencidas o a ≤3 días del día que ves. */}
          {(() => {
            const fcs = fechasBanda
            if (!fcs.length) return null
            const nVenc = fcs.filter(f => f.dias < 0).length
            const tono = nVenc ? '#B0522E' : '#A87A2C'
            const resumen = `${fcs.length} ${fcs.length === 1 ? 'fecha clave' : 'fechas clave'}${nVenc ? ` · ${nVenc} ${nVenc === 1 ? 'vencida' : 'vencidas'}` : ''}`
            const actBtn: CSSProperties = { minHeight: 34, minWidth: 34, boxSizing: 'border-box', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 9, padding: '0 11px', font: '800 11.5px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap', textDecoration: 'none' }
            if (fcOcultoDia === today) return (
              <button onClick={() => ocultarFechasClave('')} title="Mostrar las fechas clave"
                style={{ ...actBtn, marginTop: 16, width: '100%', gap: 8, borderRadius: 11, border: '1px dashed rgba(194,147,58,0.45)', background: 'transparent', padding: '0 13px', color: tono, textAlign: 'left' }}>
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>⚑ {resumen}</span>
                <span style={{ fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>Mostrar ▾</span>
              </button>
            )
            const KIND_LBL = { hito: 'Hito', objetivo: 'Objetivo', iniciativa: 'Iniciativa', feature: 'Feature' } as const
            const shown = fcVerTodas ? fcs : fechasClaveVisibles(fcs, 3)
            return (
              <div style={{ marginTop: 16, borderRadius: 13, background: 'rgba(194,147,58,0.05)', border: `1px solid ${nVenc ? 'rgba(176,82,46,0.30)' : 'rgba(194,147,58,0.32)'}`, overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '2px 6px 2px 13px', background: nVenc ? 'rgba(176,82,46,0.06)' : 'rgba(194,147,58,0.09)' }}>
                  <span style={{ fontSize: 13, color: tono }}>⚑</span>
                  <span style={{ font: '800 10.5px/1 var(--font-ui)', letterSpacing: '.06em', textTransform: 'uppercase', color: tono }}>Fechas clave</span>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: 'rgba(20,35,61,0.45)' }}>{fcs.length}</span>
                  <span style={{ flex: 1 }} />
                  <button onClick={() => { ocultarFechasClave(today); setFcVerTodas(false) }} title="Plegar a una línea hasta mañana" style={{ ...actBtn, border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.5)', font: '700 11px var(--font-ui)', padding: '0 8px' }}>Ocultar por hoy</button>
                </div>
                <div style={{ padding: '2px 6px 4px' }}>
                  {shown.map((fc, k) => {
                    const tn = tonoFechaClave(fc.dias)
                    const pc = tn === 'vencido' ? { c: '#B0522E', bg: 'rgba(176,82,46,0.10)' } : tn === 'pronto' ? { c: '#A87A2C', bg: 'rgba(194,147,58,0.14)' } : { c: 'rgba(20,35,61,0.55)', bg: 'rgba(15,35,64,0.06)' }
                    // Viendo otro día, "vence hoy/mañana" engañaría: se muestra la fecha (el color sí es relativo a ese día).
                    const plazo = isToday ? plazoFechaClave(fc.dias) : `${fc.dias < 0 ? 'venció' : 'vence'} ${fmtDue(fc.fecha)}`
                    const href = `/roadmap?ep=${encodeURIComponent(fc.epicaId)}${fc.featureId ? `&f=${encodeURIComponent(fc.featureId)}` : ''}`
                    return (
                      <div key={fc.kind + ':' + fc.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '7px 8px', borderTop: k > 0 ? '1px solid rgba(15,35,64,0.06)' : 'none' }}>
                        <span role="img" aria-label={KIND_LBL[fc.kind]} title={KIND_LBL[fc.kind]} style={{ flexShrink: 0, width: 16, textAlign: 'center', fontSize: 13, color: fc.color }}>{ICONO_FECHA_CLAVE[fc.kind]}</span>
                        <div style={{ flex: '1 1 120px', minWidth: 0 }}>
                          <div title={fc.titulo} style={{ fontSize: 13, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fc.titulo}</div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 3 }}>
                            <span title={fc.ruta} style={{ minWidth: 0, fontSize: 10.5, color: 'rgba(20,35,61,0.5)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fc.ruta}</span>
                            <span title={fmtDue(fc.fecha)} style={{ flexShrink: 0, font: '800 10px/1 var(--font-ui)', padding: '3px 7px', borderRadius: 99, color: pc.c, background: pc.bg, whiteSpace: 'nowrap' }}>{plazo}</span>
                          </div>
                        </div>
                        {/* En celular (ep-hide-sm) las acciones quedan como íconos de 34px para que la fila no se parta. */}
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginLeft: 'auto' }}>
                          {fc.kind === 'hito' && <button onClick={() => marcarHitoLogrado(fc)} aria-label="Marcar como logrado" title="Marcar el hito como logrado hoy" style={{ ...actBtn, border: '1px solid rgba(62,142,142,0.4)', background: 'rgba(62,142,142,0.08)', color: '#2E6E6E' }}>✓<span className="ep-hide-sm">Logrado</span></button>}
                          <button onClick={() => crearTareaFechaClave(fc, viewDate)} aria-label="Crear tarea de preparación" title={`Crear «Preparar: ${fc.titulo}» para ${viewDate <= today ? 'hoy' : fmtDue(viewDate)}`} style={{ ...actBtn, border: '1px solid rgba(194,147,58,0.45)', background: '#fff', color: '#A87A2C' }}>+<span className="ep-hide-sm">Tarea</span></button>
                          <Link href={href} aria-label="Ver en Roadmap" title="Abrir el Roadmap filtrado a esta épica" style={{ ...actBtn, border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: '#16365F' }}><span className="ep-hide-sm">Ver en Roadmap</span>↗</Link>
                        </div>
                      </div>
                    )
                  })}
                  {fcs.length > 3 && (
                    <button onClick={() => setFcVerTodas(v => !v)} style={{ ...actBtn, border: 'none', background: 'transparent', color: '#A87A2C', padding: '0 8px' }}>{fcVerTodas ? '− menos' : `+${fcs.length - 3} más`}</button>
                  )}
                </div>
              </div>
            )
          })()}

          {/* Próximos recordatorios (los remindAt sólo suenan con la app abierta; aquí se VEN). */}
          {isToday && remindReady.current && (() => {
            const nowMs = Date.now()
            const rem = activeEpics.flatMap(e => (e.tasks || []).map((t, i) => ({ e, t, i })))
              .filter(x => x.t.remindAt && x.t.status !== ARCHIVED && x.t.status !== 'Terminada' && !isNaN(Date.parse(x.t.remindAt!)))
              .map(x => ({ ...x, ms: Date.parse(x.t.remindAt!) }))
              .filter(x => x.ms >= nowMs - 12 * 3600000)   // futuros + los de las últimas 12h (por si no sonaron)
              .sort((a, b) => a.ms - b.ms).slice(0, 5)
            if (!rem.length) return null
            return (
              <div style={{ marginTop: 16, borderRadius: 13, background: 'rgba(122,111,176,0.06)', border: '1px solid rgba(122,111,176,0.28)', padding: '9px 13px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <span style={{ font: '800 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: '#5E5490' }}>🔔 Próximos recordatorios</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {rem.map(({ e, t }) => { const d = new Date(t.remindAt!); const past = Date.parse(t.remindAt!) < nowMs
                    return (
                      <div key={planKey(e.id, t)} onClick={() => setTaskView({ eId: e.id, tid: t.id! })} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '5px 2px', cursor: 'pointer' }}>
                        <span style={{ flexShrink: 0, font: '800 11px var(--font-ui)', color: past ? '#B0522E' : '#5E5490', width: 88 }}>{cap(d.toLocaleString('es-MX', { weekday: 'short', hour: '2-digit', minute: '2-digit' }).replace('.', ''))}</span>
                        <span style={{ width: 6, height: 6, borderRadius: 99, background: e.color, flexShrink: 0 }} />
                        <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</span>
                        {past && <span style={{ flexShrink: 0, fontSize: 9.5, fontWeight: 800, color: '#B0522E' }}>vencido</span>}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })()}

          {isToday && (() => {
            const monday = mondayISO(today)
            const todayIdx = (new Date(today + 'T00:00:00').getDay() + 6) % 7
            const all = activeEpics.flatMap(e => (e.routines || []).map((r, ri) => ({ e, r, ri })))
            if (all.length === 0) return null
            return (
              <div style={{ marginTop: 16 }}>
                <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 8 }}>Rutinas de hoy</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                  {all.map(({ e, r, ri }) => {
                    const wk = getRoutineWeek(r, monday)
                    const on = wk[todayIdx]; const n = wk.filter(Boolean).length
                    const nc = n >= 5 ? '#2E6E6E' : n >= 3 ? '#A87A2C' : 'rgba(20,35,61,0.4)'
                    return (
                      <span key={e.id + ':' + ri} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, borderRadius: 99, padding: '5px 6px 5px 9px', border: on ? `1px solid ${e.color}` : '1px solid rgba(15,35,64,0.12)', background: on ? 'rgba(15,35,64,0.02)' : '#fff' }}>
                        <button onClick={() => toggleRoutineToday(e, ri)} title={on ? 'Hecha hoy' : 'Marcar hoy'} style={{ height: 18, width: 18, borderRadius: 5, cursor: 'pointer', border: on ? 'none' : '1.5px solid rgba(15,35,64,0.25)', background: on ? e.color : '#fff', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{on && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}</button>
                        <button onClick={() => setRoutineStat({ eId: e.id, ri })} aria-label="Ver estadísticas" title="Ver estadísticas" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0 }}>
                          <span style={{ fontSize: 12, fontWeight: 600, color: '#16365F' }}>{r.t}</span>
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: nc }}>{n}/7</span>
                        </button>
                      </span>
                    )
                  })}
                </div>
              </div>
            )
          })()}

          {isToday && arrastradas.length > 0 && !hideYesterday && (
            <div style={{ marginTop: 16, borderRadius: 13, background: 'rgba(176,82,46,0.06)', border: '1px solid rgba(176,82,46,0.28)', overflow: 'hidden' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 13px', background: 'rgba(176,82,46,0.08)' }}>
                <span style={{ fontSize: 14 }}>⏳</span>
                <span style={{ font: '800 10.5px/1 var(--font-ui)', letterSpacing: '.06em', textTransform: 'uppercase', color: '#B0522E' }}>De días anteriores</span>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: 'rgba(176,82,46,0.6)' }}>{arrastradas.length}</span>
                <span style={{ flex: 1 }} />
                <button onClick={bringOverdue} aria-label="Reprogramar todas para hoy" title="Reprogramar todas para hoy" style={{ border: 'none', background: 'transparent', color: '#B0522E', font: '800 11.5px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap' }}>Traer todas a hoy →</button>
                <button onClick={() => setHideYesterday(true)} aria-label="Ocultar por ahora" title="Ocultar por ahora" style={{ border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.55)', cursor: 'pointer', fontSize: 14, lineHeight: 1 }}>✕</button>
              </div>
              <div style={{ padding: '2px 6px 4px' }}>
                {arrastradas.map(({ e, t, i }) => {
                  const dc = diasCon(t)
                  const late = Math.round((new Date(today + 'T00:00:00').getTime() - new Date((t.plan || today) + 'T00:00:00').getTime()) / 86400000)
                  const dt = dueTone(t.due, false)
                  return (
                    <div key={planKey(e.id, t)} onClick={() => setTaskView({ eId: e.id, tid: t.id! })} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 8px', borderRadius: 9, cursor: 'pointer' }}
                      onMouseEnter={ev => (ev.currentTarget.style.background = 'rgba(176,82,46,0.05)')} onMouseLeave={ev => (ev.currentTarget.style.background = 'transparent')}>
                      <span style={{ flexShrink: 0, width: 8, height: 8, borderRadius: 99, background: e.color }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 3, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>{e.name}</span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: '#B0522E' }}>· se planeó hace {late}{late === 1 ? ' día' : ' días'}</span>
                          {dc >= 1 && <span title="Desde que empezaste con esta tarea" style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>· 🕐 {dc}{dc === 1 ? ' día' : ' días'} en esto</span>}
                          {t.due && <span style={{ fontSize: 10, fontWeight: 700, color: dt.c }}>· {fmtDue(t.due)}</span>}
                        </div>
                      </div>
                      <button onClick={ev => { ev.stopPropagation(); planTaskToDay(e, i, today) }} aria-label="Traer solo esta a hoy" title="Traer solo esta a hoy" style={{ flexShrink: 0, border: '1px solid rgba(176,82,46,0.4)', background: '#fff', color: '#B0522E', borderRadius: 8, padding: '4px 9px', font: '800 11px var(--font-ui)', cursor: 'pointer', whiteSpace: 'nowrap' }}>Hoy →</button>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Lo que TRABAJASTE / CERRASTE hoy aunque estuviera planeado para otro día (o nada planeado hoy). */}
          {isToday && (() => {
            const extra = activityToday.filter(x => !planItems.some(p => p.t.id === x.t.id))
            const hmm = (m: number) => m >= 60 ? `${Math.round(m / 60 * 10) / 10}h` : `${m}m`
            const dayTotal = focus.workedTodayMin || 0              // TOTAL de trabajo hoy (Tiempo): tareas + general + rutinas
            const taskMin = activityToday.reduce((s, x) => s + x.min, 0)   // sólo el tiempo en tareas de épica
            const otherMin = Math.max(0, dayTotal - taskMin)        // general + rutinas (no son tareas)
            if (extra.length === 0 && dayTotal === 0) return null
            return (
              <div style={{ marginTop: 16, borderRadius: 13, background: 'rgba(62,142,142,0.05)', border: '1px solid rgba(62,142,142,0.25)', overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 13px', background: 'rgba(62,142,142,0.08)' }}>
                  <span style={{ fontSize: 14 }}>🔆</span>
                  <span style={{ font: '800 10.5px/1 var(--font-ui)', letterSpacing: '.06em', textTransform: 'uppercase', color: '#2E6E6E' }}>Trabajaste hoy</span>
                  {dayTotal > 0 && <span style={{ fontSize: 11.5, fontWeight: 800, color: '#2E6E6E' }}>⏱ {hmm(dayTotal)}</span>}
                  {(focus.runningTodayMin || 0) > 0 && <span style={{ fontSize: 10, fontWeight: 700, color: '#6f8256' }}>▶ +{hmm(focus.runningTodayMin)} en curso</span>}
                  {(focus.breakTodayMin || 0) > 0 && <span title="Tiempo de break — no cuenta como trabajado" style={{ fontSize: 11.5, fontWeight: 800, color: '#2E6E5A' }}>☕ {hmm(focus.breakTodayMin)}</span>}
                  {(focus.runningBreakMin || 0) > 0 && <span style={{ fontSize: 10, fontWeight: 700, color: '#2E6E5A' }}>▶ +{hmm(focus.runningBreakMin)} en curso</span>}
                  <span style={{ flex: 1 }} />
                  <a href="/tiempo" style={{ fontSize: 10, fontWeight: 700, color: 'rgba(46,110,110,0.75)', textDecoration: 'none' }}>ver en Tiempo →</a>
                </div>
                <div style={{ padding: '2px 6px 4px' }}>
                  {extra.map(({ e, t, min, closed, dayDone }) => (
                    <div key={planKey(e.id, t)} onClick={() => setTaskView({ eId: e.id, tid: t.id! })} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 8px', borderRadius: 9, cursor: 'pointer' }}
                      onMouseEnter={ev => (ev.currentTarget.style.background = 'rgba(62,142,142,0.05)')} onMouseLeave={ev => (ev.currentTarget.style.background = 'transparent')}>
                      <span style={{ flexShrink: 0, width: 16, textAlign: 'center', fontSize: 12, color: closed ? '#2E6E6E' : '#A87A2C' }}>{closed ? '✓' : dayDone ? '◐' : '⏱'}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: closed ? 'line-through' : 'none' }}>{t.t}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 3, flexWrap: 'wrap' }}>
                          <span style={{ width: 7, height: 7, borderRadius: 99, background: e.color, flexShrink: 0 }} />
                          <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>{e.name}</span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: closed ? '#2E6E6E' : '#A87A2C' }}>· {closed ? `cerrada hoy${min > 0 ? ` · ${hmm(min)}` : ''}` : dayDone ? `trabajada hoy${min > 0 ? ` · ${hmm(min)}` : ''}` : `hoy ${hmm(min)}`}</span>
                          {t.plan && t.plan !== today && <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>· plan {fmtDue(t.plan)}</span>}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {/* Reconciliación con Tiempo: cuánto fue en tareas vs. en general/rutinas (que no son tareas). */}
                {otherMin > 0 && (
                  <div style={{ padding: '2px 13px 10px' }}>
                    <div style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)', marginBottom: (focus.todayOther?.length || 0) > 0 ? 5 : 0 }}>
                      ⏱ <b style={{ color: '#2E6E6E' }}>{hmm(taskMin)}</b> en tareas · <b style={{ color: '#A87A2C' }}>{hmm(otherMin)}</b> en general y rutinas <span style={{ color: 'rgba(20,35,61,0.4)' }}>(de Tiempo)</span>
                    </div>
                    {(focus.todayOther || []).length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {focus.todayOther.map(o => (
                          <span key={o.name} title={`${o.name} · ${hmm(o.min)} hoy`} style={{ font: '700 10px var(--font-ui)', color: '#A87A2C', background: 'rgba(168,122,44,0.10)', border: '1px solid rgba(168,122,44,0.25)', borderRadius: 99, padding: '2px 8px', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.name} · {hmm(o.min)}</span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })()}

          {/* El filtro de épica sólo cuenta si se ve (los chips sólo salen con esa épica en el plan del día). */}
          <CapturaDia epicas={epics} hoy={today} dia={viewDate}
            epicaFiltro={dayEpica !== 'todas' && planItems.some(x => x.e.id === dayEpica) ? dayEpica : undefined}
            featureFiltro={dayFeature} iniciativaFiltro={dayIniciativa} onCrear={crearDesdeCaptura} />

          {empty ? (
            <div style={{ padding: '28px 12px 12px', textAlign: 'center' }}>
              <div className="serif" style={{ fontSize: 27, color: '#10233F', margin: '4px 0 6px', lineHeight: 1.1 }}>{isToday ? 'Aún no defines tu enfoque de hoy.' : `Nada planeado para ${daysUntil(viewDate) === 1 ? 'mañana' : 'el ' + weekdayAbbr(viewDate).toLowerCase()}.`}</div>
              <div style={{ fontSize: 13.5, color: 'rgba(20,35,61,0.55)', maxWidth: 380, margin: '0 auto 18px' }}>{isToday ? 'Elige las pocas cosas que de verdad moverán la aguja hoy.' : 'Adelántate: agenda lo que quieras avanzar ese día.'}</div>
              <div style={{ display: 'flex', gap: 9, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button onClick={() => setPickerOpen(true)} title="Traer al plan una tarea que ya existe (atajo: B)" style={{ ...goldBtn, padding: '11px 22px' }}>Elegir del backlog</button>
                <button onClick={() => newTaskForDay(viewDate)} style={{ border: '1px solid rgba(15,35,64,0.16)', background: '#fff', color: '#16365F', borderRadius: 11, padding: '11px 20px', font: '700 13px var(--font-ui)', cursor: 'pointer' }}>+ Nueva tarea</button>
              </div>
              {suggestions.length > 0 && (
                <div style={{ marginTop: 20 }}>
                  <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 9 }}>{isToday ? 'Sugerencias para hoy' : 'Para ese día'}</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, justifyContent: 'center' }}>
                    {suggestions.slice(0, 4).map(s => {
                      const dt = dueTone(s.t.due, false)
                      return (
                        <button key={planKey(s.e.id, s.t)} onClick={() => addToPlan(s.e, s.i)} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', borderRadius: 99, padding: '6px 12px', fontSize: 12, fontWeight: 600, color: '#16365F' }}>
                          <span style={{ width: 7, height: 7, borderRadius: 99, background: s.e.color }} />{s.t.t}
                          <span style={{ fontSize: 10, fontWeight: 700, color: dt.c }}>{fmtDue(s.t.due)}</span>
                          <span style={{ color: '#A87A2C', fontWeight: 800 }}>+</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {isToday && arrastradas.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <button onClick={bringOverdue} style={{ border: 'none', background: 'transparent', color: '#B0522E', font: '700 12.5px var(--font-ui)', cursor: 'pointer' }}>Traer {arrastradas.length} {arrastradas.length === 1 ? 'pendiente' : 'pendientes'} de días anteriores →</button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div style={{ height: 1, background: 'rgba(15,35,64,0.08)', margin: '18px 0 8px' }} />
              {(() => {
                const passF = (t: EpicaTask) => planFilter === 'alta' ? t.priority === 'alta' : planFilter === 'vencidas' ? (() => { const dl = daysUntil(t.due); return dl != null && dl < 0 })() : planFilter === 'avance' ? (t.progressLog || []).some(x => x.d === viewDate) : planFilter === 'estancada' ? isStuck(t) : planFilter === 'multidia' ? isMultiDay(t) : planFilter === 'arrastre' ? isCarried(t) : true
                // Épicas presentes en el plan de hoy (para los chips de filtro por épica)
                const dayEpics = Array.from(new Map(planItems.map(x => [x.e.id, x.e])).values())
                const effDayEpica = dayEpics.some(e => e.id === dayEpica) ? dayEpica : 'todas'
                const passE = (ep: Epica) => effDayEpica === 'todas' || ep.id === effDayEpica
                // Feature (sólo aplica con una épica elegida arriba — los Features viven dentro de ella).
                const passFeat = (t: EpicaTask) => (effDayEpica === 'todas' || dayFeature === 'todas' || (dayFeature === 'sin' ? !t.featureId : t.featureId === dayFeature))
                  && (dayIniciativa === 'todas' || (dayIniciativa === 'sin' ? !t.iniciativaId : t.iniciativaId === dayIniciativa))
                const filtered = planPend.filter(x => passF(x.t) && passE(x.e) && passWork(x.t, viewDate) && passFeat(x.t))
                const cmp = (a: typeof planPend[number], b: typeof planPend[number]) => {
                  if (planSort === 'prioridad') return (PRIO_RANK[a.t.priority || 'media'] - PRIO_RANK[b.t.priority || 'media']) || ((daysUntil(a.t.due) ?? 1e9) - (daysUntil(b.t.due) ?? 1e9))
                  if (planSort === 'entrega') return (a.t.due || '9999-99').localeCompare(b.t.due || '9999-99')
                  if (planSort === 'avance') return (b.t.progress || 0) - (a.t.progress || 0)
                  if (planSort === 'epica') return a.e.name.localeCompare(b.e.name, 'es')
                  if (planSort === 'roadmap') return cmpRoadmap(a, b)
                  if (planSort === 'feature') return cmpFeature(a, b)
                  return 0
                }
                const manual = planSort === 'plan'
                const list = manual ? filtered : [...filtered].sort(cmp)
                const table = dayView === 'tabla'
                const tableRows = planItems.filter(x => passF(x.t) && passE(x.e) && passWork(x.t, viewDate) && passFeat(x.t))   // pend + hechas, para la tabla
                const visibleKeys = (table ? tableRows : list).map(x => planKey(x.e.id, x.t))
                return (
                  <>
                    {planItems.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                        {/* Vista Lista | Tabla del enfoque de día */}
                        <div role="group" aria-label="Vista del enfoque de día" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 9, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)' }}>
                          {([['lista', 'Lista'], ['tabla', 'Tabla']] as const).map(([v, label]) => {
                            const onv = dayView === v
                            return <button key={v} aria-pressed={onv} onClick={() => setDayView(v)} style={{ cursor: 'pointer', border: 'none', borderRadius: 7, padding: '5px 11px', font: '700 11px var(--font-ui)', background: onv ? '#10233F' : 'transparent', color: onv ? '#F3EFE6' : 'rgba(20,35,61,0.55)' }}>{label}</button>
                          })}
                        </div>
                        {!table && (
                          <select value={planSort} onChange={e => setPlanSort(e.target.value as typeof planSort)} title="Ordenar el enfoque" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
                            <option value="plan">Orden manual</option>
                            <option value="prioridad">Prioridad</option>
                            <option value="entrega">Entrega</option>
                            <option value="avance">Avance</option>
                            <option value="epica">Épica</option>
                            <option value="roadmap">Orden Roadmap</option>
                            <option value="feature">Feature › iniciativa</option>
                          </select>
                        )}
                        {([['todas', 'Todas'], ['alta', 'Alta'], ['vencidas', 'Vencidas'], ['avance', 'Con avance'], ['estancada', '🐌 Estancadas'], ['multidia', '⧗ Varios días'], ['arrastre', '⏳ Anteriores']] as [typeof planFilter, string][]).map(([k, label]) => {
                          const on = planFilter === k
                          return <button key={k} onClick={() => setPlanFilter(k)} style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 600, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.55)' }}>{label}</button>
                        })}
                        {/* Chips de épica: filtran el enfoque del día por épica (una a la vez) */}
                        {dayEpics.length > 1 && <span style={{ width: 1, height: 16, background: 'rgba(15,35,64,0.12)' }} />}
                        {dayEpics.length > 1 && dayEpics.map(ep => {
                          const on = effDayEpica === ep.id
                          return (
                            <button key={ep.id} onClick={() => { setDayEpica(on ? 'todas' : ep.id); setDayFeature('todas'); setDayIniciativa('todas') }} title={`Sólo ${ep.name}`}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 700, transition: 'background .12s, border-color .12s',
                                border: on ? `1.5px solid ${ep.color}` : '1px solid rgba(15,35,64,0.12)',
                                background: on ? hexA(ep.color, 0.12) : '#fff',
                                color: on ? ep.color : 'rgba(20,35,61,0.6)' }}>
                              <span style={{ width: 8, height: 8, borderRadius: 99, background: ep.color, flexShrink: 0 }} />{ep.name}
                            </button>
                          )
                        })}
                        {/* Sub-filtro por Feature, en cascada: sólo con una épica elegida arriba */}
                        {effDayEpica !== 'todas' && renderFeatureFilterChipsInline(effDayEpica, dayFeature, v => { setDayFeature(v); setDayIniciativa('todas') })}
                        {/* Sub-sub-filtro por Iniciativa, un nivel más de cascada */}
                        {effDayEpica !== 'todas' && renderIniciativaFilterChipsInline(effDayEpica, dayFeature, dayIniciativa, setDayIniciativa)}
                        {(effDayEpica !== 'todas' || dayFeature !== 'todas' || dayIniciativa !== 'todas') && <button onClick={() => { setDayEpica('todas'); setDayFeature('todas'); setDayIniciativa('todas') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11, fontWeight: 700 }}>Limpiar</button>}
                        <span style={{ flex: 1 }} />
                        {table && <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)' }}>{dayTableEdit ? 'Edita las celdas · las fechas abren calendario' : 'Clic en fila = ver/editar · flechas = mover · encabezado = ordenar'}</span>}
                        {table && <button onClick={() => setDayTableEdit(v => !v)} title="Editar la tabla como hoja de cálculo" style={{ cursor: 'pointer', borderRadius: 9, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, border: dayTableEdit ? 'none' : '1px solid rgba(15,35,64,0.14)', ...(dayTableEdit ? { background: '#10233F', color: '#fff' } : { background: '#fff', color: 'rgba(20,35,61,0.65)' }) }}>{dayTableEdit ? '✓ Listo' : '✎ Editar tabla'}</button>}
                        {!table && !manual && planFilter === 'todas' && list.length > 1 && <button onClick={() => commitPlanOrder(list)} aria-label="Guardar este orden como el orden manual" title="Guardar este orden como el orden manual" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', font: '700 11px var(--font-ui)' }}>Fijar este orden</button>}
                      </div>
                    )}
                    {planItems.length > 0 && renderWorkFilters(viewDate)}
                    {manual && !table && filtered.length > 1 && planSel.size === 0 && (
                      orderTapMode ? (
                        <div className="animate-fade" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: 'rgba(194,147,58,0.12)', border: '1px solid rgba(194,147,58,0.45)', borderRadius: 12, padding: '9px 12px', marginBottom: 8 }}>
                          <span style={{ font: '800 12px var(--font-ui)', color: '#A87A2C' }}>👆 Toca las tareas en el orden que las harás</span>
                          <span style={{ font: '700 11px var(--font-ui)', color: 'rgba(20,35,61,0.6)' }}>{orderSeq.length} numerada{orderSeq.length === 1 ? '' : 's'}</span>
                          <span style={{ flex: 1 }} />
                          {orderSeq.length > 0 && <button onClick={() => setOrderSeq([])} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 11px', font: '700 11.5px var(--font-ui)', border: '1px solid rgba(15,35,64,0.16)', background: '#fff', color: 'rgba(20,35,61,0.6)' }}>Reiniciar</button>}
                          <button onClick={cancelTapOrder} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 11px', font: '700 11.5px var(--font-ui)', border: '1px solid rgba(15,35,64,0.16)', background: '#fff', color: 'rgba(20,35,61,0.6)' }}>Cancelar</button>
                          <button onClick={() => commitTapOrder(list, planPend)} style={{ cursor: 'pointer', borderRadius: 9, padding: '6px 14px', font: '800 12px var(--font-ui)', border: 'none', background: '#10233F', color: '#fff' }}>✓ Listo</button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4, fontSize: 11.5, color: 'rgba(20,35,61,0.55)' }}>
                          <span>El 01 es por dónde empiezas.</span>
                          <button onClick={startTapOrder} title="Toca las tareas en el orden que las harás y se numeran solas" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 99, padding: '4px 11px', font: '800 11.5px var(--font-ui)', border: '1px solid rgba(194,147,58,0.5)', background: 'rgba(194,147,58,0.12)', color: '#A87A2C' }}>👆 Ordenar tocando</button>
                          <span>· o arrástralas · toca <b style={{ color: '#A87A2C' }}>⏱</b> para el tiempo.</span>
                        </div>
                      )
                    )}
                    {!table && list.length > 1 && planSel.size === 0 && (
                      <div style={{ fontSize: 11, color: 'rgba(20,35,61,0.45)', marginBottom: 6 }}>Selecciona varias con la casilla ☐ (izquierda) para editarlas en lote: mover de día, prioridad, dificultad, avance, épica…</div>
                    )}

                    {/* ACCIONES EN LOTE — aparece al seleccionar filas del enfoque */}
                    {planSel.size > 0 && (() => {
                      const listKeys = visibleKeys
                      const allSel = listKeys.length > 0 && listKeys.every(k => planSel.has(k))
                      const btn: CSSProperties = { cursor: 'pointer', border: '1px solid rgba(255,255,255,0.22)', background: 'rgba(255,255,255,0.10)', color: '#fff', borderRadius: 8, padding: '6px 10px', fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap' }
                      return (
                        <div className="animate-fade" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', background: '#10233F', borderRadius: 12, padding: '10px 12px', marginBottom: 10 }}>
                          <span style={{ font: '800 11.5px var(--font-ui)', color: '#E7C56B', whiteSpace: 'nowrap' }}>{planSel.size} {planSel.size === 1 ? 'seleccionada' : 'seleccionadas'}</span>
                          <button onClick={() => setPlanSel(allSel ? new Set() : new Set(listKeys))} style={btn}>{allSel ? 'Ninguna' : 'Todas'}</button>
                          <span style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,0.16)' }} />

                          <button onClick={() => planBulkMove(addDays(viewDate, 1))} style={btn}>→ Mañana</button>
                          {viewDate !== today && <button onClick={() => planBulkMove(today)} style={btn}>Hoy</button>}
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>Mover a</span>
                            <input type="date" value={planMoveDay} aria-label="Mover la selección a una fecha"
                              onChange={ev => { const v = ev.target.value; setPlanMoveDay(''); planBulkMove(v) }}
                              style={{ ...btn, cursor: 'pointer', colorScheme: 'dark' }} />
                          </label>
                          <span style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,0.16)' }} />

                          <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>Prioridad</span>
                          {(['alta', 'media', 'baja'] as Prio[]).map(p => (
                            <button key={p} onClick={() => planBulkPrio(p)} style={btn}>{prioStyle(p).label}</button>
                          ))}
                          <span style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,0.16)' }} />

                          <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>Dificultad</span>
                          {(['facil', 'media', 'dificil'] as Dif[]).map(d => (
                            <button key={d} onClick={() => planBulkDif(d)} style={btn}>{difStyle(d).label}</button>
                          ))}
                          <span style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,0.16)' }} />

                          <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>Avance</span>
                          {[0, 25, 50, 75, 100].map(p => (
                            <button key={p} onClick={() => planBulkProgress(p)} style={btn}>{p}%</button>
                          ))}
                          <span style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,0.16)' }} />

                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)' }}>Épica</span>
                            <select value="" aria-label="Mover la selección a otra épica" onChange={ev => { if (ev.target.value) planBulkEpica(ev.target.value) }} style={{ ...btn, cursor: 'pointer', colorScheme: 'dark' }}>
                              <option value="">Mover a…</option>
                              {activeEpics.map(ep => <option key={ep.id} value={ep.id}>{ep.name}</option>)}
                            </select>
                          </label>
                          <span style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,0.16)' }} />

                          <button onClick={planBulkDone} style={{ ...btn, border: '1px solid rgba(62,142,142,0.5)', background: 'rgba(62,142,142,0.25)' }}>✓ Terminar</button>
                          <button onClick={() => planBulkStatus(ARCHIVED)} style={btn}>🗄 Archivar</button>
                          <button onClick={planBulkRemove} style={{ ...btn, border: '1px solid rgba(176,82,46,0.5)', background: 'rgba(176,82,46,0.22)' }}>Quitar del plan</button>
                          <span style={{ flex: 1 }} />
                          <button onClick={() => setPlanSel(new Set())} aria-label="Limpiar selección" style={{ ...btn, padding: '6px 9px' }}>✕</button>
                        </div>
                      )
                    })()}
                    {table ? renderDayTable(tableRows) : (() => {
                      // Sólo lo TRABAJABLE. Lo que ESPERAS (estado 'Esperando') va en su propia bandeja
                      // persistente al pie del Día (abajo), no se mezcla con el trabajo de este día.
                      const listWork = list.filter(x => x.t.status !== 'Esperando')
                      return (
                        <div ref={planListRef}>
                          {listWork.map((x, pos) => (
                            <div key={planKey(x.e.id, x.t)}>
                              {manual && draggingKey && dropIndex === pos && insLine}
                              {renderPlanRow(x, pos, !manual, manual ? listWork : undefined)}
                            </div>
                          ))}
                          {manual && draggingKey && dropIndex === listWork.length && insLine}
                        </div>
                      )
                    })()}
                    {!table && filtered.length === 0 && <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.55)', padding: '6px 0' }}>Ninguna tarea del plan coincide con el filtro.</div>}
                  </>
                )
              })()}
              {dayView !== 'tabla' && planPend.length === 0 && planDone.length > 0 && (
                <div style={{ fontSize: 13, color: '#2E6E6E', fontWeight: 600, padding: '10px 6px' }}>{isToday ? 'Todo hecho por hoy ✦' : 'Todo hecho este día ✦'}</div>
              )}

              {/* TRABAJADAS — TODAS las tareas con avance/tiempo registrado este día (incl. las del plan) */}
              {(() => {
                const worked: { e: Epica; t: EpicaTask; i: number }[] = []
                activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
                  if (t.status !== ARCHIVED && (t.progressLog || []).some(x => x.d === viewDate)) worked.push({ e, t, i })
                }))
                if (worked.length === 0) return null
                return (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5, flexWrap: 'wrap' }}>
                      <span style={{ height: 7, width: 7, borderRadius: 99, background: '#A87A2C' }} />
                      <span style={{ font: '800 10.5px/1 var(--font-ui)', letterSpacing: '.06em', textTransform: 'uppercase', color: '#A87A2C' }}>{isToday ? 'Trabajadas hoy' : 'Trabajadas ese día'}</span>
                      <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{worked.length}</span>
                      <span style={{ flex: 1 }} />
                      <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.55)' }}>a lo que le pusiste avance o tiempo</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {worked.map(({ e, t, i }) => {
                        const done = t.status === 'Terminada'; const st = taskStyle(t.status)
                        return (
                          <div key={planKey(e.id, t)} onClick={() => setTaskView({ eId: e.id, tid: t.id! })} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 6px', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
                            <span style={{ flexShrink: 0, height: 18, width: 18, borderRadius: 5, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(194,147,58,0.14)', color: '#A87A2C', fontSize: 11 }}>✎</span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 13, fontWeight: 600, color: done ? 'rgba(20,35,61,0.45)' : '#16365F', textDecoration: done ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 2, flexWrap: 'wrap' }}>
                                <span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} />
                                <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>{e.name}</span>
                                <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 99, background: st.bg, color: st.c }}>{st.label}</span>
                                {(() => { const m = (t.progressLog || []).filter(x => x.d === viewDate).reduce((s, x) => s + (typeof (x as { min?: number }).min === 'number' ? (x as { min?: number }).min! : 0), 0); if (m <= 0) return null; const hh = Math.floor(m / 60), mm = m % 60; return <span title="Tiempo puesto este día" style={{ fontSize: 10, fontWeight: 800, color: '#2E6E6E', background: 'rgba(62,142,142,0.12)', border: '1px solid rgba(62,142,142,0.3)', borderRadius: 99, padding: '1px 7px' }}>⏱ {hh ? hh + 'h ' : ''}{mm}m</span> })()}
                                {t.plan && <span style={{ fontSize: 10, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}>· para {relShort(t.plan)}</span>}
                              </div>
                            </div>
                            {typeof t.progress === 'number' && <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span>}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })()}

              {/* SUBTAREAS COMPLETADAS este día (con su hora) — de cualquier tarea/épica */}
              {(() => {
                const rows: { e: Epica; t: EpicaTask; sub: string; at: number }[] = []
                activeEpics.forEach(e => (e.tasks || []).forEach(t => { if (t.status === ARCHIVED) return; (t.subtasks || []).forEach(s => {
                  if (!s.done || !s.doneAt) return
                  const d = new Date(s.doneAt); const ld = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
                  if (ld === viewDate) rows.push({ e, t, sub: s.t, at: d.getHours() * 60 + d.getMinutes() })
                }) }))
                if (!rows.length) return null
                rows.sort((a, b) => a.at - b.at)
                const clk = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
                return (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5, flexWrap: 'wrap' }}>
                      <span style={{ height: 7, width: 7, borderRadius: 99, background: '#2E6E6E' }} />
                      <span style={{ font: '800 10.5px/1 var(--font-ui)', letterSpacing: '.06em', textTransform: 'uppercase', color: '#2E6E6E' }}>{isToday ? 'Subtareas completadas hoy' : 'Subtareas completadas ese día'}</span>
                      <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{rows.length}</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {rows.map(({ e, t, sub, at }, ri) => (
                        <div key={ri} onClick={() => setTaskView({ eId: e.id, tid: t.id! })} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 6px', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
                          <span style={{ flexShrink: 0, height: 18, width: 18, borderRadius: 5, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(62,142,142,0.14)', color: '#2E6E6E', fontSize: 11 }}>✓</span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub || 'subtarea'}</div>
                            <div style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: 99, background: e.color, marginRight: 5 }} />subtarea de {t.t} · {e.name}</div>
                          </div>
                          <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)', fontVariantNumeric: 'tabular-nums' }}>{clk(at)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })()}

              {dayView !== 'tabla' && planDone.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <button onClick={() => setDoneOpen(v => !v)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.08)', background: '#fff', borderRadius: 10, padding: '9px 12px', font: '800 10.5px var(--font-ui)', letterSpacing: '.06em', color: '#2E6E6E', textTransform: 'uppercase' }}>
                    <span style={{ height: 7, width: 7, borderRadius: 99, background: '#2E6E6E' }} />
                    {isToday ? 'Hechas hoy' : 'Hechas este día'} <span style={{ color: 'rgba(20,35,61,0.55)' }}>{planDone.length}</span>
                    <span style={{ flex: 1 }} />
                    <span style={{ fontSize: 12, color: 'rgba(20,35,61,0.55)', transform: doneOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>▾</span>
                  </button>
                  {doneOpen && <div style={{ marginTop: 4 }}>{planDone.map(renderDoneRow)}</div>}
                </div>
              )}
            </>
          )}

          {/* 🔔 EN ESPERA / POR REVISAR — bandeja PERSISTENTE (no depende del día ni del plan).
              Se queda aquí en cualquier día hasta que marques "ya llegó · quitar espera". */}
          {(() => {
            const waits = waitingAll.filter(x => dayEpica === 'todas' || x.e.id === dayEpica)
            if (waits.length === 0) return null
            return (
              <div style={{ marginTop: 20, paddingTop: 15, borderTop: '1px solid rgba(15,35,64,0.08)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 9, flexWrap: 'wrap' }}>
                  <span style={{ height: 7, width: 7, borderRadius: 99, background: '#C2933A' }} />
                  <span style={{ font: '800 10.5px/1 var(--font-ui)', letterSpacing: '.06em', textTransform: 'uppercase', color: '#A87A2C' }}>🔔 Por revisar · en espera</span>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{waits.length}</span>
                  <span style={{ flex: 1 }} />
                  <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>no las trabajas — solo checa si ya llegó · se quedan hasta que las quites</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {waits.map(x => renderWaitRow(x))}
                </div>
              </div>
            )
          })()}
          </>)}
          </div>)}
        </div>
      </div>
    )
  }

  const renderPicker = () => {
    const q = norm(pickerQ)
    const pool: { e: Epica; t: EpicaTask; i: number }[] = []
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => { if (t.status !== 'Terminada') pool.push({ e, t, i }) }))
    const match = (x: { e: Epica; t: EpicaTask }) => {
      if (pickerEpica !== 'todas' && x.e.id !== pickerEpica) return false
      if (!q) return true
      return norm(x.t.t).includes(q) || norm(x.e.name).includes(q)
    }
    const filtered = pool.filter(match)
    const inPlan = (x: { t: EpicaTask }) => x.t.plan === viewDate
    const parV = filtered.filter(x => !inPlan(x)).filter(x => x.t.due && (isToday ? (daysUntil(x.t.due) ?? 1e9) <= 7 : x.t.due <= viewDate)).sort((a, b) => (a.t.due || '').localeCompare(b.t.due || ''))
    const groups = new Map<string, { e: Epica; items: typeof pool }>()
    filtered.forEach(x => { if (!groups.has(x.e.id)) groups.set(x.e.id, { e: x.e, items: [] }); groups.get(x.e.id)!.items.push(x) })
    const row = (x: { e: Epica; t: EpicaTask; i: number }) => {
      const on = inPlan(x); const dt = dueTone(x.t.due, false)
      const otherDay = !!x.t.plan && x.t.plan !== viewDate
      return (
        <button key={planKey(x.e.id, x.t)} onClick={ev => { if (ev.detail > 1) return; on ? removeFromPlan(x.e, x.i, false) : planTaskToDay(x.e, x.i, viewDate) }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left', padding: '10px 11px', borderRadius: 10, cursor: 'pointer', border: on ? '1px solid rgba(194,147,58,0.35)' : '1px solid transparent', background: on ? 'rgba(194,147,58,0.08)' : 'transparent', borderLeft: on ? '2px solid #C2933A' : '2px solid transparent' }}>
          <span style={{ flexShrink: 0, height: 20, width: 20, borderRadius: 99, border: on ? 'none' : '1.5px solid rgba(15,35,64,0.25)', background: on ? '#C2933A' : '#fff', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{on && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.t.t}</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 2 }}>
              <span style={{ width: 7, height: 7, borderRadius: 99, background: x.e.color }} />
              <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>{x.e.name}</span>
              {x.t.due && <span style={{ padding: '1px 6px', borderRadius: 99, font: '700 9.5px var(--font-ui)', color: dt.c, background: dt.bg, border: `1px solid ${dt.border}` }}>{fmtDue(x.t.due)}</span>}
              {otherDay && <span title={`Planeada para ${dateLabel(x.t.plan!)}`} style={{ padding: '1px 7px', borderRadius: 99, font: '700 10px var(--font-ui)', color: '#5A6B82', background: 'rgba(90,107,130,0.10)', border: '1px solid rgba(90,107,130,0.22)' }}>{relShort(x.t.plan!)}</span>}
            </span>
          </span>
        </button>
      )
    }
    return (
      <div onClick={() => setPickerOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 75, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
        <div role="dialog" aria-modal="true" aria-label="Buscar tarea" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 520, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
          <div style={{ height: 4, background: 'linear-gradient(90deg,#E7C56B,#C2933A)' }} />
          <div style={{ padding: '18px 22px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 5 }}>Agregar al plan</div>
                <div className="serif" style={{ fontWeight: 600, fontSize: 22, lineHeight: 1, color: '#10233F' }}>{isToday ? `Hoy · ${fmtDue(today)}` : dateLabel(viewDate)}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#A87A2C', whiteSpace: 'nowrap' }}>{planTotal} en el plan</span>
                <button aria-label="Cerrar buscador" onClick={() => setPickerOpen(false)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
              </div>
            </div>
            <input autoFocus value={pickerQ} onChange={e => setPickerQ(e.target.value)} placeholder="Buscar tarea o épica…" style={{ width: '100%', boxSizing: 'border-box', marginTop: 12, border: '1px solid rgba(15,35,64,0.15)', borderRadius: 10, padding: '10px 12px', fontSize: 16, color: '#14233D', background: '#fff', outline: 'none' }} />
            <div style={{ display: 'flex', gap: 7, overflowX: 'auto', paddingBottom: 2, marginTop: 10 }}>
              <button onClick={() => setPickerEpica('todas')} style={{ flexShrink: 0, cursor: 'pointer', borderRadius: 99, padding: '6px 11px', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', border: pickerEpica === 'todas' ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: pickerEpica === 'todas' ? '#10233F' : '#fff', color: pickerEpica === 'todas' ? '#fff' : 'rgba(20,35,61,0.6)' }}>Todas</button>
              {activeEpics.map(e => {
                const on = pickerEpica === e.id
                return <button key={e.id} onClick={() => setPickerEpica(e.id)} style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', borderRadius: 99, padding: '6px 11px', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.6)' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />{e.name}</button>
              })}
            </div>
          </div>
          <div className="ep-modal-body" style={{ padding: '4px 14px 8px', maxHeight: '56vh', overflow: 'auto' }}>
            {filtered.length === 0 && <div style={{ padding: '26px 10px', textAlign: 'center', fontSize: 13, color: 'rgba(20,35,61,0.5)' }}>{pickerQ ? <>Nada coincide con «{pickerQ}»</> : 'No hay tareas activas'}</div>}
            {!pickerQ && parV.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: '#B0522E', padding: '8px 11px 4px' }}>{isToday ? 'Para hoy · urgentes' : 'Vencen para esta fecha'}</div>
                {parV.slice(0, 6).map(row)}
                <div style={{ height: 1, background: 'rgba(15,35,64,0.07)', margin: '8px 8px 2px' }} />
              </div>
            )}
            {Array.from(groups.values()).map(g => (
              <div key={g.e.id} style={{ marginBottom: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 11px 4px' }}>
                  <span style={{ width: 8, height: 8, borderRadius: 99, background: g.e.color }} />
                  <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.6)' }}>{g.e.name}</span>
                  <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.55)' }}>{g.items.length}</span>
                </div>
                {g.items.map(row)}
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px', borderTop: '1px solid rgba(15,35,64,0.08)' }}>
            <span style={{ fontSize: 12, color: 'rgba(20,35,61,0.5)' }}>{planTotal} en el plan</span>
            <button onClick={() => setPickerOpen(false)} style={{ ...goldBtn, padding: '10px 20px' }}>Listo</button>
          </div>
        </div>
      </div>
    )
  }

  /** Tablero tipo Trello: una columna por estado, tarjetas arrastrables entre ellas.
   *  Comparte los filtros y la búsqueda del backlog; el filtro de estado se ignora
   *  aquí porque las columnas SON los estados. */
  const renderBoard = (rows: { e: Epica; t: EpicaTask; i: number }[]) => {
    const DONE_CAP = 12
    // Orden de cada columna. "Mi orden" = el de Roadmap › Prioridad (`tareas.orden`), el que se acomoda arrastrando;
    // "Prioridad y entrega" = el de antes. Las terminadas se acumulan sin fin: se muestran las más recientes.
    const porEstado = new Map<string, { e: Epica; t: EpicaTask; i: number }[]>()
    TASK_STATUSES.forEach(status => {
      const all = rows.filter(x => x.t.status === status)
      porEstado.set(status, status === 'Terminada'
        ? [...all].sort((a, b) => (b.t.doneAt || '').localeCompare(a.t.doneAt || ''))
        : boardSort === 'roadmap'
          ? [...all].sort(cmpRoadmap)
          : [...all].sort((a, b) =>
              (PRIO_RANK[a.t.priority || 'media'] - PRIO_RANK[b.t.priority || 'media']) ||
              ((a.t.due || '9999-99').localeCompare(b.t.due || '9999-99'))))
    })
    const columnaDe = (estado: string) => porEstado.get(estado) || []
    const dragEId = boardDrag ? boardDrag.slice(0, boardDrag.lastIndexOf(':')) : ''
    const roadmap = boardSort === 'roadmap'
    return (
      <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 17px 10px', flexWrap: 'wrap' }}>
        <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.45)' }}>Orden</span>
        {([['roadmap', 'Mi orden (Roadmap)'], ['prioridad', 'Prioridad y entrega']] as const).map(([v, label]) => {
          const on = boardSort === v
          return <button key={v} onClick={() => elegirBoardSort(v)} aria-pressed={on} style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 11px', font: '700 11px var(--font-ui)', border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.14)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.6)' }}>{label}</button>
        })}
        <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)' }}>{roadmap ? 'Arrastra una tarjeta arriba o abajo para acomodarla · es el mismo orden de Roadmap › Prioridad' : 'Ordenadas por prioridad y entrega · para acomodarlas a mano elige «Mi orden»'}</span>
      </div>
      <div style={{ display: 'flex', gap: 12, overflowX: 'auto', padding: '2px 17px 18px', alignItems: 'flex-start' }}>
        {TASK_STATUSES.map(status => {
          const ts = taskStyle(status)
          const sorted = columnaDe(status)
          const all = sorted
          const isDone = status === 'Terminada'
          const shown = isDone ? sorted.slice(0, DONE_CAP) : sorted
          const over = boardOverCol === status && !!boardDrag
          // Raya dorada del lugar donde caería la tarjeta: entre las tarjetas de SU épica (las de otras no cuentan).
          let raya: { k: string; pos: 'antes' | 'despues' } | null = null
          if (over && roadmap && !isDone) {
            const grupo = shown.filter(y => y.e.id === dragEId && (y.e.id + ':' + y.i) !== boardDrag)
            const actual = shown.filter(y => y.e.id === dragEId).findIndex(y => (y.e.id + ':' + y.i) === boardDrag)
            if (grupo.length && boardDropIdx !== actual) {
              const kk = (y: typeof grupo[number]) => y.e.id + ':' + y.i
              raya = boardDropIdx < grupo.length ? { k: kk(grupo[boardDropIdx]), pos: 'antes' } : { k: kk(grupo[grupo.length - 1]), pos: 'despues' }
            }
          }

          return (
            <div key={status} data-col={status}
              style={{ flex: '1 1 250px', minWidth: 250, maxWidth: 420, borderRadius: 15, background: over ? 'rgba(194,147,58,0.07)' : '#FBFAF6', border: over ? '1.5px dashed #C2933A' : '1px solid rgba(15,35,64,0.08)', overflow: 'hidden', transition: 'background .15s, border-color .15s' }}>
              <div style={{ height: 3, background: ts.c }} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '11px 13px 9px' }}>
                <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.16em', textTransform: 'uppercase', color: ts.c }}>{ts.label}</span>
                <span className="serif" style={{ fontStyle: 'italic', fontWeight: 600, fontSize: 14, color: 'rgba(20,35,61,0.5)' }}>{all.length}</span>
                <span style={{ flex: 1 }} />
                <button onClick={() => newTaskFromBacklog({ status })}
                  aria-label={`Nueva tarea en ${ts.label}`} title={`Nueva tarea en ${ts.label}`}
                  style={{ height: 24, width: 24, borderRadius: 7, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.55)', fontSize: 15, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '0 9px 11px', minHeight: 76 }}>
                {shown.length === 0 && (
                  <div style={{ borderRadius: 11, border: '1px dashed rgba(15,35,64,0.14)', padding: '18px 10px', textAlign: 'center', fontSize: 11.5, color: 'rgba(20,35,61,0.5)' }}>
                    {over ? 'Suelta aquí' : 'Sin tareas'}
                  </div>
                )}
                {shown.map(x => {
                  const { e, t, i } = x
                  const k = e.id + ':' + i
                  const dragging = boardDrag === k
                  const dt = dueTone(t.due, t.status === 'Terminada')
                  const ps = prioStyle(t.priority)
                  const subs = t.subtasks || []
                  return (
                    <div key={k} data-card={k} data-eid={e.id}
                      onPointerDown={ev => onCardDown(ev, k)} onPointerMove={onCardMove}
                      onPointerUp={ev => onCardUp(ev, x, columnaDe)} onPointerCancel={onCardCancel}
                      title={`${t.t} — arrastra para cambiar de estado${roadmap ? ' o para acomodarla' : ''}`}
                      style={{ position: 'relative', background: '#fff', border: '1px solid rgba(15,35,64,0.09)', borderLeft: `3px solid ${ps.accent}`, borderRadius: 11, padding: '10px 11px', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none', boxShadow: dragging ? '0 18px 30px -16px rgba(15,35,64,0.5)' : '0 1px 2px rgba(15,35,64,0.04)', opacity: boardDrag && !dragging ? 0.55 : 1, transform: dragging ? 'rotate(-1.2deg)' : 'none', transition: 'opacity .15s, box-shadow .15s' }}>
                      {raya && raya.k === k && <span aria-hidden data-raya={raya.pos} style={{ position: 'absolute', left: 4, right: 4, height: 3, borderRadius: 99, background: '#C2933A', pointerEvents: 'none', ...(raya.pos === 'antes' ? { top: -6 } : { bottom: -6 }) }} />}
                      <div style={{ fontSize: 13, fontWeight: 600, color: t.status === 'Terminada' ? 'rgba(20,35,61,0.5)' : '#16365F', textDecoration: t.status === 'Terminada' ? 'line-through' : 'none', lineHeight: 1.3 }}>{t.t}</div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 7 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, color: 'rgba(20,35,61,0.55)' }}>
                          <span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} />{e.name}
                        </span>
                        {t.featureId && (() => { const feat = (e.features || []).find(f => f.id === t.featureId); return feat ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, fontWeight: 700, color: feat.color || '#5B6B86' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: feat.color || '#5B6B86' }} />{feat.t}</span> : null })()}
                        {t.due && <span style={{ font: '700 10px var(--font-ui)', color: dt.c, background: dt.bg, border: `1px solid ${dt.border}`, borderRadius: 99, padding: '1px 7px' }}>{fmtDue(t.due)}</span>}
                        {t.plan && <span title={`Planeada para ${fmtDue(t.plan)}`} style={{ font: '700 10px var(--font-ui)', color: '#2E5A9E', background: 'rgba(46,90,158,0.08)', border: '1px solid rgba(46,90,158,0.28)', borderRadius: 99, padding: '1px 7px' }}>◷ {fmtDue(t.plan)}</span>}
                        {t.repeat && <span title={`Se repite ${repeatLabel(t.repeat)}`} style={{ font: '700 10px var(--font-ui)', color: REPEAT_TONE.c, background: REPEAT_TONE.bg, border: `1px solid ${REPEAT_TONE.border}`, borderRadius: 99, padding: '1px 7px' }}>↻ {repeatLabel(t.repeat)}</span>}
                        <button onClick={ev => { ev.stopPropagation(); cycleDifficulty(e, i) }} onPointerDown={ev => ev.stopPropagation()}
                          title={t.difficulty ? `Dificultad: ${difStyle(t.difficulty).label} · clic para cambiar` : 'Poner dificultad'}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer', font: '700 10px var(--font-ui)', color: t.difficulty ? difStyle(t.difficulty).c : 'rgba(20,35,61,0.4)', background: t.difficulty ? difStyle(t.difficulty).bg : 'transparent', border: t.difficulty ? `1px solid ${difStyle(t.difficulty).border}` : '1px solid transparent', borderRadius: 99, padding: '1px 7px' }}><DifDots d={t.difficulty} size={9} />{t.difficulty && difStyle(t.difficulty).label}</button>
                        {subs.length > 0 && <span style={{ fontSize: 10, fontWeight: 700, color: subs.every(s => s.done) ? '#2E6E6E' : 'rgba(20,35,61,0.5)' }}>☑ {subs.filter(s => s.done).length}/{subs.length}</span>}
                      </div>

                      {typeof t.progress === 'number' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 7 }}>
                          <span style={{ flex: 1, height: 4, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}>
                            <span style={{ display: 'block', width: `${t.progress}%`, height: '100%', background: e.color }} />
                          </span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span>
                        </div>
                      )}
                    </div>
                  )
                })}
                {isDone && all.length > DONE_CAP && (
                  <div style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)', padding: '2px 4px' }}>+ {all.length - DONE_CAP} más terminadas · véelas en la tabla</div>
                )}
              </div>
            </div>
          )
        })}
      </div>
      </>
    )
  }

  const renderBacklog = () => {
    const bq = norm(backlogQ.trim())
    const isBoard = backlogView === 'tablero'
    const rows: { e: Epica; t: EpicaTask; i: number }[] = []
    activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
      // Las archivadas sólo salen si se filtra explícitamente por ese estado
      // (nunca en el tablero, que es de trabajo activo).
      if (t.status === ARCHIVED && (isBoard || backlogFStatus !== ARCHIVED)) return
      // En el tablero las terminadas son una columna, así que siempre entran;
      // y el filtro de estado se ignora porque las columnas SON los estados.
      if (!backlogDone && !isBoard && t.status === 'Terminada') return
      if (backlogFEpica !== 'todas' && e.id !== backlogFEpica) return
      if (backlogFEpica !== 'todas' && backlogFFeature === 'sin' && t.featureId) return
      if (backlogFEpica !== 'todas' && backlogFFeature !== 'todas' && backlogFFeature !== 'sin' && t.featureId !== backlogFFeature) return
      // Iniciativa: sólo tiene sentido con un Feature concreto ya elegido (cascada).
      if (backlogFFeature !== 'todas' && backlogFFeature !== 'sin' && backlogFIniciativa === 'sin' && t.iniciativaId) return
      if (backlogFFeature !== 'todas' && backlogFFeature !== 'sin' && backlogFIniciativa !== 'todas' && backlogFIniciativa !== 'sin' && t.iniciativaId !== backlogFIniciativa) return
      if (!isBoard && backlogFStatus !== 'todas' && t.status !== backlogFStatus) return
      if (backlogFPrio !== 'todas' && (t.priority || '') !== backlogFPrio) return
      if (bq && !(norm(t.t).includes(bq) || norm(e.name).includes(bq)
        || norm(t.note || '').includes(bq)
        || (t.subtasks || []).some(s => norm(s.t).includes(bq)))) return
      if (!passWork(t, today)) return   // filtro por estado de trabajo de hoy
      rows.push({ e, t, i })
    }))
    const sorted = sortRows(rows, backlogSort)
    const setSort = (key: string) => setBacklogSort(s => nextSort(s, key))
    const th = (key: string, label: string) => (
      <th onClick={() => setSort(key)} style={{ cursor: 'pointer', textAlign: 'left', padding: '8px 10px', font: '700 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: backlogSort.key === key ? '#A87A2C' : 'rgba(15,35,64,0.5)', whiteSpace: 'nowrap', userSelect: 'none' }}>{label}{backlogSort.key === key ? (backlogSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</th>
    )
    const keyOf = (x: { e: Epica; t: EpicaTask }) => planKey(x.e.id, x.t)
    const allKeys = sorted.map(keyOf)
    const allSel = allKeys.length > 0 && allKeys.every(k => backlogSel.has(k))
    // SÓLO las seleccionadas que están VISIBLES (dentro del filtro actual): las acciones en lote nunca
    // tocan algo fuera de lo que ves. Evita borrar/mover tareas ocultas por un filtro.
    const visibleSel = new Set(allKeys.filter(k => backlogSel.has(k)))
    const someSel = visibleSel.size > 0
    const toggleAll = () => setBacklogSel(() => allSel ? new Set() : new Set(allKeys))
    const toggleOne = (k: string) => setBacklogSel(prev => { const n = new Set(prev); if (n.has(k)) n.delete(k); else n.add(k); return n })

    // Edición masiva: agrupa la selección VISIBLE por épica y aplica en un patch por épica
    const bulkGroup = () => {
      const m = new Map<string, number[]>()
      visibleSel.forEach(key => { const f = keyToTask(key); if (!f) return; if (!m.has(f.e.id)) m.set(f.e.id, []); m.get(f.e.id)!.push(f.i) })
      return m
    }
    const bulkField = (mutate: (t: EpicaTask) => void, msg: string) => {
      const count = visibleSel.size
      const g = bulkGroup(); const snaps = snapshot([...g.keys()])
      g.forEach((idxs, eId) => {
        const ep = epicsRef.current.find(e => e.id === eId); if (!ep) return
        const tasks = clone(ep.tasks)
        idxs.forEach(i => { if (tasks[i]) mutate(tasks[i]) })
        patchEpic(eId, { tasks })
      })
      undoToast(`${count} ${msg}`, snaps); setBacklogSel(new Set())
    }
    const bulkStatus = (v: string) => bulkField(t => { if (v === 'Terminada') { applyComplete(t); return } t.status = v; delete t.doneAt; delete t.planPrev }, `→ ${v}`)
    const bulkPrio = (v: Prio) => bulkField(t => { t.priority = v }, `· prioridad ${v}`)
    const bulkDue = (v: string) => bulkField(t => { t.due = v }, '· entrega')
    const bulkPlan = (v: string) => {
      const count = visibleSel.size
      let base = v ? maxPlanOrderFor(v) : 0
      const g = bulkGroup(); const snaps = snapshot([...g.keys()])
      g.forEach((idxs, eId) => {
        const ep = epicsRef.current.find(e => e.id === eId); if (!ep) return
        const tasks = clone(ep.tasks)
        idxs.forEach(i => { const t = tasks[i]; if (!t) return; if (v) { base += 1000; t.plan = v; if (!t.priority) t.priority = prioFromDue(t.due); t.planOrder = base } else { delete t.plan; delete t.planOrder }; applyPlanStatus(t, v) })
        patchEpic(eId, { tasks })
      })
      undoToast(`${count} · ${v ? 'planeadas' : 'sin planear'}`, snaps); setBacklogSel(new Set())
    }
    const bulkDelete = () => {
      const count = visibleSel.size
      if (count === 0) return
      if (!window.confirm(`¿Eliminar ${count} ${count === 1 ? 'tarea' : 'tareas'}?`)) return
      const g = bulkGroup(); const snaps = snapshot([...g.keys()])
      g.forEach((idxs, eId) => {
        const ep = epicsRef.current.find(e => e.id === eId); if (!ep) return
        const tasks = clone(ep.tasks)
        idxs.sort((a, b) => b - a).forEach(i => { if (tasks[i]) tasks.splice(i, 1) })
        patchEpic(eId, { tasks })
      })
      undoToast(`${count} tareas eliminadas`, snaps); setBacklogSel(new Set())
    }
    const bulkSelStyle: CSSProperties = { cursor: 'pointer', border: '1px solid rgba(255,255,255,0.22)', background: 'rgba(255,255,255,0.10)', color: '#fff', borderRadius: 8, padding: '6px 9px', fontSize: 11.5, fontWeight: 600, outline: 'none' }
    const filterSel: CSSProperties = { cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '5px 8px', fontSize: 11.5, fontWeight: 600, color: 'rgba(20,35,61,0.65)', background: '#fff', outline: 'none' }
    const editInp: CSSProperties = { width: '100%', boxSizing: 'border-box', border: '1px solid rgba(15,35,64,0.16)', borderRadius: 7, padding: '5px 7px', fontSize: 12, fontWeight: 600, color: '#14233D', background: '#fff', outline: 'none' }


    return (
      <div id="backlog" className="glass" style={{ borderRadius: 16, overflow: 'hidden', marginTop: 34, scrollMarginTop: 16 }}>
        {/* El interruptor de vista es interactivo, así que no puede ir DENTRO del
            botón que pliega: el encabezado es un contenedor con dos controles. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '15px 17px' }}>
          <button onClick={() => setBacklogOpen(v => !v)} aria-expanded={backlogOpen} aria-controls="backlog-body"
            style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', border: 'none', background: 'transparent', padding: 0, textAlign: 'left' }}>
            <span className="serif" style={{ fontStyle: 'italic', fontWeight: 600, fontSize: 14, color: '#B58B35' }}>{rows.length}</span>
            <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>Backlog · todas las tareas</span>
          </button>
          {backlogOpen && (
            <div role="group" aria-label="Vista del backlog" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 9, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)' }}>
              {([['tabla', 'Tabla'], ['tablero', 'Tablero'], ['tarjetas', 'Tarjetas'], ['detalle', 'Detalle']] as const).map(([v, label]) => {
                const on = backlogView === v
                return (
                  <button key={v} aria-pressed={on} onClick={() => setBacklogView(v)}
                    style={{ cursor: 'pointer', border: 'none', borderRadius: 7, padding: '5px 12px', font: '700 11px var(--font-ui)', background: on ? '#10233F' : 'transparent', color: on ? '#F3EFE6' : 'rgba(20,35,61,0.55)', transition: 'background .15s' }}>{label}</button>
                )
              })}
            </div>
          )}
          <button onClick={() => setBacklogOpen(v => !v)} aria-label={backlogOpen ? 'Plegar backlog' : 'Desplegar backlog'}
            style={{ cursor: 'pointer', border: 'none', background: 'transparent', padding: 4, fontSize: 12, color: 'rgba(20,35,61,0.55)', transform: backlogOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>▾</button>
        </div>
        {backlogOpen && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 17px 10px', flexWrap: 'wrap' }}>
              <input value={backlogQ} onChange={e => setBacklogQ(e.target.value)} aria-label="Buscar en el backlog"
                placeholder="Buscar tarea, épica, nota…"
                style={{ ...filterSel, cursor: 'text', minWidth: 190, flex: '1 1 190px', fontWeight: 500 }} />
              {backlogQ && (
                <button onClick={() => setBacklogQ('')} aria-label="Limpiar búsqueda"
                  style={{ ...filterSel, cursor: 'pointer', padding: '5px 9px' }}>✕</button>
              )}
              {/* El filtro por épica ahora son chips (fila de abajo) */}
              {/* En el tablero las columnas son los estados: el filtro sobraría */}
              {!isBoard && (
                <select value={backlogFStatus} onChange={e => setBacklogFStatus(e.target.value)} title="Filtrar por estado" style={filterSel}>
                  <option value="todas">Todo estado</option>
                  {PICK_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              )}
              <select value={backlogFPrio} onChange={e => setBacklogFPrio(e.target.value)} title="Filtrar por prioridad" style={filterSel}>
                <option value="todas">Toda prioridad</option>
                <option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option>
              </select>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'rgba(20,35,61,0.6)', cursor: 'pointer' }}>
                <input type="checkbox" checked={backlogDone} onChange={e => setBacklogDone(e.target.checked)} /> Terminadas
              </label>
              {(backlogFEpica !== 'todas' || backlogFStatus !== 'todas' || backlogFPrio !== 'todas') && (
                <button onClick={() => { setBacklogFEpica('todas'); setBacklogFFeature('todas'); setBacklogFIniciativa('todas'); setBacklogFStatus('todas'); setBacklogFPrio('todas') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11.5, fontWeight: 700 }}>Limpiar filtros</button>
              )}
              {/* La edición tipo hoja de cálculo sólo aplica a la tabla */}
              {!isBoard && (
                <button onClick={() => setBacklogEdit(v => !v)} aria-label="Editar la tabla como hoja de cálculo" title="Editar la tabla como hoja de cálculo" style={{ cursor: 'pointer', borderRadius: 9, padding: '6px 12px', fontSize: 11.5, fontWeight: 700, border: backlogEdit ? 'none' : '1px solid rgba(15,35,64,0.14)', ...(backlogEdit ? { background: '#10233F', color: '#fff' } : { background: '#fff', color: 'rgba(20,35,61,0.65)' }) }}>{backlogEdit ? '✓ Listo' : '✎ Editar tabla'}</button>
              )}
              <span style={{ flex: 1 }} />
              <span className="ep-hide-sm" style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>{isBoard ? 'Arrastra una tarjeta a otra columna para cambiar su estado · clic para abrirla' : backlogEdit ? 'Edita cualquier celda · las fechas abren calendario' : 'Clic en encabezado = ordenar · en fila = ver/editar · casilla = seleccionar'}</span>
              {/* Crear tarea desde el backlog: usa la épica del filtro si hay una */}
              <button onClick={() => newTaskFromBacklog()}
                title={backlogFEpica !== 'todas' ? `Nueva tarea en ${activeEpics.find(e => e.id === backlogFEpica)?.name || 'esta épica'}` : 'Nueva tarea'}
                style={{ ...goldBtn, padding: '7px 13px', fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap' }}>+ Nueva tarea</button>
            </div>

            {/* Chips de épica: filtran el backlog por épica (una a la vez) */}
            {activeEpics.length > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 17px 10px', flexWrap: 'wrap' }}>
                <button onClick={() => { setBacklogFEpica('todas'); setBacklogFFeature('todas'); setBacklogFIniciativa('todas') }} style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 11px', fontSize: 11, fontWeight: 700, border: backlogFEpica === 'todas' ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: backlogFEpica === 'todas' ? '#10233F' : '#fff', color: backlogFEpica === 'todas' ? '#fff' : 'rgba(20,35,61,0.55)' }}>Todas</button>
                {activeEpics.map(ep => {
                  const on = backlogFEpica === ep.id
                  return (
                    <button key={ep.id} onClick={() => { setBacklogFEpica(on ? 'todas' : ep.id); setBacklogFFeature('todas'); setBacklogFIniciativa('todas') }} title={`Sólo ${ep.name}`}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 700, transition: 'background .12s, border-color .12s',
                        border: on ? `1.5px solid ${ep.color}` : '1px solid rgba(15,35,64,0.12)',
                        background: on ? hexA(ep.color, 0.12) : '#fff',
                        color: on ? ep.color : 'rgba(20,35,61,0.6)' }}>
                      <span style={{ width: 8, height: 8, borderRadius: 99, background: ep.color, flexShrink: 0 }} />{ep.name}
                    </button>
                  )
                })}
              </div>
            )}
            {backlogFEpica !== 'todas' && renderFeatureFilterChips(backlogFEpica, backlogFFeature, v => { setBacklogFFeature(v); setBacklogFIniciativa('todas') })}
            {backlogFEpica !== 'todas' && renderIniciativaFilterChips(backlogFEpica, backlogFFeature, backlogFIniciativa, setBacklogFIniciativa)}
            {/* Con "Todas" las épicas a la vista, un feature es de UNA épica — no tiene sentido una
                fila de chips (colisionarían nombres/colores de épicas distintas). En vez de eso, un
                selector agrupado por épica: elegirlo aquí es un atajo que te mete a esa épica +
                feature de una vez (mismo resultado que picar el chip de la épica y luego el del
                feature, sin tener que adivinar en cuál épica vive). */}
            {backlogFEpica === 'todas' && (() => {
              const withFeats = activeEpics.filter(e => (e.features || []).length > 0)
              if (!withFeats.length) return null
              return (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 17px 10px', flexWrap: 'wrap' }}>
                  <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>Feature</span>
                  <select value="" onChange={ev => {
                    const id = ev.target.value; if (!id) return
                    const ep = withFeats.find(e => (e.features || []).some(f => f.id === id))
                    if (ep) { setBacklogFEpica(ep.id); setBacklogFFeature(id); setBacklogFIniciativa('todas') }
                  }} style={filterSel} title="Ir directo a un feature (de cualquier épica)">
                    <option value="">Ver por feature…</option>
                    {withFeats.map(ep => (
                      <optgroup key={ep.id} label={ep.name}>
                        {(ep.features || []).map(f => <option key={f.id} value={f.id}>{f.t}</option>)}
                      </optgroup>
                    ))}
                  </select>
                </div>
              )
            })()}

            {/* Filtros por estado de trabajo de hoy — también en el backlog */}
            <div style={{ padding: '0 17px 6px' }}>{renderWorkFilters(today)}</div>

            {someSel && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '0 12px 10px', padding: '9px 12px', borderRadius: 12, background: '#16365F', color: '#fff' }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap' }}>{visibleSel.size} seleccionada{visibleSel.size === 1 ? '' : 's'}</span>
                <span style={{ width: 1, height: 18, background: 'rgba(255,255,255,0.18)' }} />
                <select value="" onChange={e => e.target.value && bulkStatus(e.target.value)} style={bulkSelStyle}>
                  <option value="" disabled>Estado…</option>
                  {PICK_STATUSES.map(s => <option key={s} value={s} style={{ color: '#14233D' }}>{s}</option>)}
                </select>
                <select value="" onChange={e => e.target.value && bulkPrio(e.target.value as Prio)} style={bulkSelStyle}>
                  <option value="" disabled>Prioridad…</option>
                  <option value="alta" style={{ color: '#14233D' }}>Alta</option><option value="media" style={{ color: '#14233D' }}>Media</option><option value="baja" style={{ color: '#14233D' }}>Baja</option>
                </select>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 600 }}>Hacer <input type="date" value="" onChange={e => bulkPlan(e.target.value)} style={{ ...bulkSelStyle, colorScheme: 'dark' }} /></label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 600 }}>Vence <input type="date" value="" onChange={e => e.target.value && bulkDue(e.target.value)} style={{ ...bulkSelStyle, colorScheme: 'dark' }} /></label>
                <button onClick={() => bulkPlan('')} style={{ ...bulkSelStyle }}>Quitar plan</button>
                <button onClick={bulkDelete} style={{ cursor: 'pointer', border: '1px solid rgba(255,150,120,0.4)', background: 'rgba(255,120,90,0.18)', color: '#FFD9CC', borderRadius: 8, padding: '6px 11px', fontSize: 11.5, fontWeight: 700 }}>Eliminar</button>
                <span style={{ flex: 1 }} />
                <button onClick={() => setBacklogSel(new Set())} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(255,255,255,0.7)', fontSize: 11.5, fontWeight: 700 }}>Limpiar</button>
              </div>
            )}

            {/* Ordenar (no filtrar) lo que ya estás viendo — Tabla lo hace con clic en el encabezado;
                Tarjetas no tiene columnas, así que aquí van los mismos criterios como chips.
                (Detalle trae su propia fila de chips, compartida con la del Enfoque — renderMasterDetail). */}
            {(backlogView === 'tarjetas' || backlogView === 'tabla') && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 17px 10px', flexWrap: 'wrap' }}>
                <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.45)' }}>Ordenar por</span>
                {SORT_KEYS.map(([key, label]) => {
                  const on = backlogSort.key === key
                  return (
                    <button key={key} onClick={() => setSort(key)} aria-pressed={on} style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 11px', font: '700 11px var(--font-ui)', border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.14)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.6)' }}>{label}{on ? (backlogSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</button>
                  )
                })}
              </div>
            )}

            {isBoard ? renderBoard(rows) : backlogView === 'detalle' ? renderMasterDetail(rows, { sort: backlogSort, onSortKey: setSort }) : backlogView === 'tarjetas' ? (
            <div style={{ padding: '4px 12px 12px' }}>
              {sorted.length === 0
                ? <div style={{ padding: '26px 10px', textAlign: 'center', fontSize: 13, color: 'rgba(20,35,61,0.5)' }}>Nada coincide con los filtros.</div>
                : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(238px,1fr))', gap: 12 }}>
                    {sorted.map(({ e, t }) => {
                      const ts = taskStyle(t.status); const dt = dueTone(t.due, t.status === 'Terminada'); const ps = prioStyle(t.priority)
                      const k = keyOf({ e, t }); const sel = backlogSel.has(k); const done = t.status === 'Terminada'
                      return (
                        <div key={k} onClick={ev => { if ((ev.target as HTMLElement).closest('input,button,a')) return; setTaskView({ eId: e.id, tid: t.id! }) }}
                          className="glass glass-hover" style={{ position: 'relative', borderRadius: 14, padding: '13px 14px', cursor: 'pointer', borderLeft: `3px solid ${done ? '#2E6E6E' : ps.accent}`, background: sel ? 'rgba(194,147,58,0.06)' : undefined }}>
                          <input type="checkbox" checked={sel} onClick={ev => ev.stopPropagation()} onChange={() => toggleOne(k)} title="Seleccionar" style={{ position: 'absolute', top: 12, right: 12, cursor: 'pointer' }} />
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} />{e.name}</span>
                            {t.featureId && (() => { const feat = (e.features || []).find(f => f.id === t.featureId); return feat ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, fontWeight: 700, color: feat.color || '#5B6B86' }}><span style={{ width: 7, height: 7, borderRadius: 99, background: feat.color || '#5B6B86' }} />{feat.t}</span> : null })()}
                          </div>
                          <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.25, color: done ? 'rgba(20,35,61,0.5)' : '#16365F', textDecoration: done ? 'line-through' : 'none', marginBottom: 9, paddingRight: 20 }}>{t.t}</div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{ font: '700 10px var(--font-ui)', color: ts.c, background: ts.bg, borderRadius: 99, padding: '2px 8px' }}>{ts.label}</span>
                            {t.priority && <span title={`Prioridad ${prioStyle(t.priority).label}`}><PrioBars p={t.priority} size={11} /></span>}
                            {t.difficulty && <span title={`Dificultad ${difStyle(t.difficulty).label}`}><DifDots d={t.difficulty} size={9} /></span>}
                            {t.plan && <span style={{ font: '700 9.5px var(--font-ui)', color: '#2E5A9E' }}>📅 {fmtDue(t.plan)}</span>}
                            {t.due && <span style={{ font: '700 9.5px var(--font-ui)', color: dt.c }}>vence {fmtDue(t.due)}</span>}
                            {(t.subtasks?.length ?? 0) > 0 && <span style={{ font: '700 9.5px var(--font-ui)', color: 'rgba(20,35,61,0.5)' }}>☑ {t.subtasks!.filter(s => s.done).length}/{t.subtasks!.length}</span>}
                          </div>
                          {typeof t.progress === 'number' && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 9 }}>
                              <span style={{ flex: 1, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${t.progress}%`, height: '100%', background: e.color }} /></span>
                              <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              <div style={{ fontSize: 11, color: 'rgba(20,35,61,0.42)', marginTop: 11 }}>Clic en una tarjeta para abrir y editar todos sus campos.</div>
            </div>
            ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 700 }}>
                <thead>
                  <tr style={{ borderTop: '1px solid rgba(15,35,64,0.08)', borderBottom: '1px solid rgba(15,35,64,0.08)', background: 'rgba(15,35,64,0.02)' }}>
                    <th style={{ width: 34, padding: '8px 0 8px 12px' }}><input type="checkbox" checked={allSel} onChange={toggleAll} title="Seleccionar todo" style={{ cursor: 'pointer' }} /></th>
                    {th('t', 'Tarea')}{th('epica', 'Épica')}{th('status', 'Estado')}{th('priority', 'Prioridad')}{th('progress', 'Avance')}{th('plan', 'Hacer')}{th('due', 'Vence')}
                  </tr>
                </thead>
                <tbody>
                  {sorted.map(({ e, t, i }) => {
                    const ts = taskStyle(t.status); const dt = dueTone(t.due, t.status === 'Terminada'); const ps = prioStyle(t.priority)
                    const k = keyOf({ e, t }); const sel = backlogSel.has(k)
                    return (
                      <tr key={k} {...(backlogEdit ? {} : clickable(() => setTaskView({ eId: e.id, tid: t.id! }), `Ver tarea: ${t.t}`, true))} className="backlog-row" style={{ cursor: backlogEdit ? 'default' : 'pointer', borderBottom: '1px solid rgba(15,35,64,0.05)', background: sel ? 'rgba(194,147,58,0.10)' : undefined }}>
                        <td onClick={ev => ev.stopPropagation()} style={{ padding: '9px 0 9px 12px' }}><input type="checkbox" checked={sel} onChange={() => toggleOne(k)} style={{ cursor: 'pointer' }} /></td>
                        {backlogEdit ? (<>
                          <td style={{ padding: '6px 8px', minWidth: 200 }}>{(() => { const act = editCell?.key === k && editCell.field === 'title'; return <input value={act ? editCell!.val : t.t} onFocus={() => setEditCell({ key: k, field: 'title', val: t.t })} onChange={ev => setEditCell({ key: k, field: 'title', val: ev.target.value })} onBlur={() => { if (act) setTaskTitle(e, i, editCell!.val); setEditCell(null) }} style={editInp} /> })()}</td>
                          <td style={{ padding: '6px 8px', minWidth: 170 }}>
                            <select value={e.id} onChange={ev => moveTaskToEpica(e, i, ev.target.value)} title="Mover a otra épica" style={{ ...editInp, cursor: 'pointer' }}>{activeEpics.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                            {(e.features || []).length > 0 && (
                              <select value={t.featureId || ''} onChange={ev => setTaskFeature(e, i, ev.target.value || null)} title="Feature" style={{ ...editInp, cursor: 'pointer', marginTop: 3 }}>
                                <option value="">— Sin feature —</option>
                                {(e.features || []).map(f => <option key={f.id} value={f.id}>{f.t}</option>)}
                              </select>
                            )}
                            {t.featureId && (() => {
                              const inis = (e.features || []).find(f => f.id === t.featureId)?.iniciativas || []
                              if (!inis.length) return null
                              return (
                                <select value={t.iniciativaId || ''} onChange={ev => setTaskIniciativa(e, i, ev.target.value || null)} title="Iniciativa" style={{ ...editInp, cursor: 'pointer', marginTop: 3 }}>
                                  <option value="">— Sin iniciativa —</option>
                                  {inis.map(ini => <option key={ini.id} value={ini.id}>{ini.nombre}</option>)}
                                </select>
                              )
                            })()}
                          </td>
                          <td style={{ padding: '6px 8px' }}><select value={t.status} onChange={ev => setTaskStatus(e, i, ev.target.value)} style={{ ...editInp, cursor: 'pointer' }}>{PICK_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}</select></td>
                          <td style={{ padding: '6px 8px' }}><select value={t.priority || ''} onChange={ev => setPriorityVal(e, i, ev.target.value)} style={{ ...editInp, cursor: 'pointer' }}><option value="">—</option><option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option></select></td>
                          <td style={{ padding: '6px 8px' }}>{(() => { const act = editCell?.key === k && editCell.field === 'progress'; return <input type="number" min={0} max={100} step={5} value={act ? editCell!.val : String(t.progress ?? 0)} onFocus={() => setEditCell({ key: k, field: 'progress', val: String(t.progress ?? 0) })} onChange={ev => setEditCell({ key: k, field: 'progress', val: ev.target.value })} onBlur={() => { if (act) setTaskProgress(e, i, Math.max(0, Math.min(100, Number(editCell!.val) || 0))); setEditCell(null) }} style={{ ...editInp, width: 66 }} /> })()}</td>
                          <td style={{ padding: '6px 8px' }}><input type="date" value={t.plan || ''} onChange={ev => setTaskPlan(e, i, ev.target.value)} style={{ ...editInp, cursor: 'pointer' }} /></td>
                          <td style={{ padding: '6px 8px' }}><input type="date" value={t.due} onChange={ev => setTaskDue(e, i, ev.target.value)} style={{ ...editInp, cursor: 'pointer' }} /></td>
                        </>) : (<>
                          <td style={{ padding: '9px 10px', fontSize: 12.5, fontWeight: 600, color: t.status === 'Terminada' ? 'rgba(20,35,61,0.4)' : '#16365F', textDecoration: t.status === 'Terminada' ? 'line-through' : 'none', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</td>
                          <td style={{ padding: '9px 10px' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'rgba(20,35,61,0.7)', whiteSpace: 'nowrap' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />{e.name}</span>
                            {t.featureId && (() => { const feat = (e.features || []).find(f => f.id === t.featureId); return feat ? <div style={{ marginTop: 2, fontSize: 10, fontWeight: 700, color: feat.color || '#5B6B86', whiteSpace: 'nowrap' }}>· {feat.t}</div> : null })()}
                            {t.iniciativaId && (() => { const ini = (e.features || []).find(f => f.id === t.featureId)?.iniciativas?.find(x => x.id === t.iniciativaId); return ini ? <div style={{ marginTop: 1, fontSize: 9.5, fontWeight: 600, color: 'rgba(20,35,61,0.5)', whiteSpace: 'nowrap' }}>↳ {ini.nombre}</div> : null })()}
                          </td>
                          <td style={{ padding: '9px 10px' }}><span style={{ fontSize: 10.5, fontWeight: 700, padding: '3px 8px', borderRadius: 99, background: ts.bg, color: ts.c, whiteSpace: 'nowrap' }}>{ts.label}</span></td>
                          <td style={{ padding: '9px 10px' }}>{t.priority ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><PrioBars p={t.priority} size={12} /><span style={{ fontSize: 11, fontWeight: 600, color: ps.c }}>{ps.label}</span></span> : <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>—</span>}</td>
                          <td style={{ padding: '9px 10px' }}>{typeof t.progress === 'number' ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 44, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden', display: 'inline-block' }}><span style={{ display: 'block', width: `${t.progress}%`, height: '100%', background: e.color }} /></span><span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span></span> : <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>—</span>}</td>
                          <td style={{ padding: '9px 10px', fontSize: 11.5, fontWeight: 600, color: t.plan ? '#2E5A9E' : 'rgba(20,35,61,0.3)', whiteSpace: 'nowrap' }}>{t.plan ? fmtDue(t.plan) : '—'}</td>
                          <td style={{ padding: '9px 10px', fontSize: 11.5, fontWeight: 600, color: t.due ? dt.c : 'rgba(20,35,61,0.3)', whiteSpace: 'nowrap' }}>{t.due ? fmtDue(t.due) : '—'}</td>
                        </>)}
                      </tr>
                    )
                  })}
                  {sorted.length === 0 && <tr><td colSpan={8} style={{ padding: '20px', textAlign: 'center', fontSize: 12.5, color: 'rgba(20,35,61,0.55)' }}>No hay tareas que coincidan.</td></tr>}
                </tbody>
              </table>
            </div>
            )}
          </div>
        )}
      </div>
    )
  }

  /** Tabla editable de "Todas las épicas": celdas inline, encabezados ordenables
   *  y flechas para mover una épica arriba/abajo (orden manual = epic_order). */
  const renderEpicTable = (epicsIn: Epica[]) => {
    const manual = epicTableSort.key === 'manual'
    const dir = epicTableSort.dir === 'asc' ? 1 : -1
    const cmp = (a: Epica, b: Epica) => {
      const k = epicTableSort.key; let r = 0
      if (k === 't') r = a.name.localeCompare(b.name, 'es')
      else if (k === 'status') r = EPIC_STATUSES.indexOf(a.status) - EPIC_STATUSES.indexOf(b.status)
      else if (k === 'cat') r = (a.categoria || '~').localeCompare(b.categoria || '~', 'es')
      else if (k === 'tasks') r = pendCount(a) - pendCount(b)
      else if (k === 'progress') r = pctOf(a) - pctOf(b)
      else r = (a.epic_order ?? 1e9) - (b.epic_order ?? 1e9) || a.name.localeCompare(b.name, 'es')
      return manual ? r : (r * dir || a.name.localeCompare(b.name, 'es'))
    }
    const rows = [...epicsIn].sort(cmp)
    const setSort = (key: string) => setEpicTableSort(s => s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' })
    const th = (key: string, label: string) => (
      <th onClick={() => setSort(key)} style={{ cursor: 'pointer', textAlign: 'left', padding: '8px 10px', font: '700 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: epicTableSort.key === key ? '#A87A2C' : 'rgba(15,35,64,0.5)', whiteSpace: 'nowrap', userSelect: 'none' }}>{label}{epicTableSort.key === key ? (epicTableSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</th>
    )
    const cellInp: CSSProperties = { width: '100%', boxSizing: 'border-box', border: '1px solid transparent', borderRadius: 6, padding: '5px 7px', fontSize: 13, fontWeight: 600, color: '#14233D', background: 'transparent', outline: 'none' }
    const selSt: CSSProperties = { cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', borderRadius: 7, padding: '4px 6px', fontSize: 11.5, fontWeight: 700, background: '#fff', outline: 'none' }
    const arrow: CSSProperties = { height: 22, width: 22, borderRadius: 6, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.6)', fontSize: 12, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }
    return (
      <div style={{ overflowX: 'auto', border: '1px solid rgba(15,35,64,0.08)', borderRadius: 12 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 820 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(15,35,64,0.10)', background: 'rgba(15,35,64,0.02)' }}>
              <th style={{ width: 62, padding: '8px 6px 8px 12px', font: '700 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: manual ? '#A87A2C' : 'rgba(15,35,64,0.4)' }}>{manual ? 'Orden' : <button onClick={() => setSort('manual')} title="Volver al orden manual" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(15,35,64,0.5)', font: 'inherit', textTransform: 'uppercase' }}>Manual</button>}</th>
              {th('t', 'Épica')}{th('status', 'Estado')}{th('cat', 'Categoría')}{th('tasks', 'Tareas')}{th('progress', 'Progreso')}
              <th style={{ width: 54 }} />
            </tr>
          </thead>
          <tbody>
            {rows.map((e, idx) => {
              const pct = pctOf(e); const pend = epicDay ? scopedPend(e) : pendCount(e); const st = statusStyle(e.status)
              return (
                <tr key={e.id} className="backlog-row" style={{ borderBottom: '1px solid rgba(15,35,64,0.06)' }}>
                  <td style={{ padding: '4px 6px 4px 12px', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', gap: 3 }}>
                      <button onClick={() => reorderEpicList(rows, idx, 'up')} disabled={!manual || idx === 0} aria-label="Subir" title={manual ? 'Subir' : 'Ordena en "Manual" para mover'} style={{ ...arrow, opacity: (!manual || idx === 0) ? 0.35 : 1 }}>↑</button>
                      <button onClick={() => reorderEpicList(rows, idx, 'down')} disabled={!manual || idx === rows.length - 1} aria-label="Bajar" title={manual ? 'Bajar' : 'Ordena en "Manual" para mover'} style={{ ...arrow, opacity: (!manual || idx === rows.length - 1) ? 0.35 : 1 }}>↓</button>
                    </div>
                  </td>
                  <td style={{ padding: '4px 6px', minWidth: 200 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, width: '100%' }}>
                      <span style={{ width: 9, height: 9, borderRadius: 99, background: e.color, flexShrink: 0 }} />
                      <input defaultValue={e.name} onBlur={ev => { const v = ev.target.value.trim(); if (v && v !== e.name) patchEpicField(e.id, { name: v }) }} style={cellInp} />
                    </span>
                  </td>
                  <td style={{ padding: '4px 6px' }}>
                    <select value={e.status} onChange={ev => patchEpicField(e.id, { status: ev.target.value })} style={{ ...selSt, color: st.color }}>{EPIC_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}</select>
                  </td>
                  <td style={{ padding: '4px 6px' }}>
                    <input defaultValue={e.categoria || ''} placeholder="—" onBlur={ev => { const v = ev.target.value.trim(); if (v !== (e.categoria || '')) patchEpicField(e.id, { categoria: v || null }) }} style={{ ...cellInp, width: 130 }} />
                  </td>
                  <td style={{ padding: '4px 6px', whiteSpace: 'nowrap', fontSize: 12, color: 'rgba(20,35,61,0.6)' }}>{pend > 0 ? `${pend} activas` : 'Al corriente'}</td>
                  <td style={{ padding: '4px 10px', minWidth: 130 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ flex: 1, height: 6, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${pct}%`, height: '100%', background: e.color }} /></span>
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#10233F', minWidth: 30, textAlign: 'right' }}>{pct}%</span>
                    </div>
                  </td>
                  <td style={{ padding: '4px 10px 4px 6px', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button onClick={() => openEdit(e.id)} aria-label="Editar" title="Editar" style={arrow}><PencilIcon /></button>
                      <button onClick={() => setFeaturedId(e.id)} aria-label="Ver épica" title="Ver épica" style={{ ...arrow, background: 'rgba(194,147,58,0.12)', color: '#A87A2C', border: 'none' }}><ArrowIcon /></button>
                    </div>
                  </td>
                </tr>
              )
            })}
            {rows.length === 0 && <tr><td colSpan={7} style={{ padding: '18px', textAlign: 'center', fontSize: 12.5, color: 'rgba(20,35,61,0.55)' }}>No hay épicas.</td></tr>}
          </tbody>
        </table>
      </div>
    )
  }

  /** El editor de épica se usa en dos lugares con el MISMO contenido:
   *  como modal (alta, tabla de épicas) o embebido en el panel de la destacada. */
  function renderEditor(inline = false) {
    if (!editing) return null
    const d = editing
    const isEdit = editMode === 'edit'
    // Crea un Feature dentro del BORRADOR local (no escribe al servidor todavía — se guarda junto
    // con todo lo demás al picar "Guardar"). Para la lista de Tareas de este mismo editor.
    const addFeatureToDraft = (name: string): string | null => {
      const nm = name.trim(); if (!nm) return null
      const nf: EpicaFeature = { id: uid(), t: nm, color: FEATURE_COLORS[(d.features || []).length % FEATURE_COLORS.length] }
      patchDraft(x => ({ ...x, features: [...(x.features || []), nf] }))
      return nf.id
    }
    // Chips de Feature para una tarea de la lista compacta — lee `d.features` (el borrador, no lo ya
    // guardado) para que un Feature que acabas de crear en la tarjeta de arriba aparezca de inmediato.
    const renderFeatureChipsDraft = (current: string | undefined, onPick: (featureId: string | null) => void) => (
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {(d.features || []).map(f => {
          const on = current === f.id; const fc = f.color || '#5B6B86'
          return (
            <button key={f.id} type="button" onClick={() => onPick(on ? null : f.id)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', borderRadius: 99, padding: '5px 10px', fontSize: 11, fontWeight: 700, border: on ? `1.5px solid ${fc}` : '1px solid rgba(15,35,64,0.14)', background: on ? hexA(fc, 0.12) : '#fff', color: on ? fc : 'rgba(20,35,61,0.6)' }}>
              <span style={{ width: 7, height: 7, borderRadius: 99, background: fc, flexShrink: 0 }} />{f.t}
            </button>
          )
        })}
        {featQuickAdd ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={ev => ev.stopPropagation()}>
            <input autoFocus value={featQuickName} onChange={ev => setFeatQuickName(ev.target.value)}
              onKeyDown={ev => {
                if (ev.key === 'Enter') { const id = addFeatureToDraft(featQuickName); setFeatQuickAdd(false); setFeatQuickName(''); if (id) onPick(id) }
                if (ev.key === 'Escape') { setFeatQuickAdd(false); setFeatQuickName('') }
              }}
              placeholder="Nombre" style={{ border: '1px solid rgba(15,35,64,0.2)', borderRadius: 99, padding: '5px 9px', fontSize: 11, outline: 'none', width: 110 }} />
            <button type="button" title="Crear" onClick={() => { const id = addFeatureToDraft(featQuickName); setFeatQuickAdd(false); setFeatQuickName(''); if (id) onPick(id) }} style={{ cursor: 'pointer', border: 'none', borderRadius: 99, padding: '5px 8px', fontSize: 11, fontWeight: 800, background: '#10233F', color: '#fff' }}>✓</button>
            <button type="button" title="Cancelar" onClick={() => { setFeatQuickAdd(false); setFeatQuickName('') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.5)', fontSize: 12 }}>✕</button>
          </span>
        ) : (
          <button type="button" onClick={ev => { ev.stopPropagation(); setFeatQuickAdd(true); setFeatQuickName('') }} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 10px', fontSize: 11, fontWeight: 700, border: '1px dashed rgba(15,35,64,0.28)', background: '#fff', color: 'rgba(20,35,61,0.55)' }}>+ Nuevo</button>
        )}
      </div>
    )
    // Formulario de un KPI/objetivo (actual/inicio/meta/unidad/fecha/auto/cumplido). Reusado tanto
    // por los Objetivos de la Épica como por los de cada Feature — mismo tipo, un solo formulario.
    const renderKpisEditor = (kpis: EpicaMilestone[], onChange: (next: EpicaMilestone[]) => void) => (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
        {kpis.map((k, i) => {
          const set = (patch: Partial<EpicaMilestone>) => onChange(kpis.map((x, j) => (j === i ? { ...x, ...patch } : x)))
          const num = (v: string) => (v.trim() === '' ? undefined : Number(v))
          const esHito = k.tipo === 'hito'
          return (
            <div key={k.id || i} style={{ border: '1px solid rgba(15,35,64,0.10)', borderRadius: 11, padding: '10px 11px', background: '#fff' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button onClick={() => set(esHito ? { tipo: 'metrica' } : { tipo: 'hito' })} title="Cambiar tipo" style={{ ...tipoChip(false), flexShrink: 0 }}>{esHito ? '◆ Hito' : '▤ Métrica'}</button>
                <input value={k.t} onChange={e => set({ t: e.target.value })} placeholder={esHito ? 'Firmar el contrato' : 'Llegar a 80 kg'} style={inpSmall} />
                <button aria-label="Eliminar objetivo" onClick={() => onChange(kpis.filter((_, j) => j !== i))} style={delBtn}>✕</button>
              </div>
              {esHito ? (
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>
                    Para
                    <input type="date" value={k.due || ''} onChange={e => set({ due: e.target.value || undefined })} style={dateInp} />
                  </label>
                  <div style={{ display: 'flex', gap: 5 }}>
                    {([['pendiente', 'Pendiente'], ['en_curso', 'En curso'], ['logrado', '✓ Logrado']] as const).map(([st, lbl]) => {
                      const on = (k.hitoEstado || 'pendiente') === st
                      return (
                        <button key={st} onClick={() => set(st === 'logrado'
                          ? { hitoEstado: 'logrado', fechaLogrado: todayISO(), done: true, doneAt: todayISO() }
                          : { hitoEstado: st, fechaLogrado: undefined, done: undefined, doneAt: undefined })}
                          style={tipoChip(on)}>{lbl}</button>
                      )
                    })}
                  </div>
                </div>
              ) : (<>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>
                    Actual
                    <input type="number" value={k.auto ? '' : (k.current ?? '')} disabled={!!k.auto} onChange={e => set({ current: num(e.target.value) })}
                      placeholder={k.auto ? 'auto' : '85'} style={{ ...inpNarrow, flex: '0 0 70px', width: 70, opacity: k.auto ? .5 : 1 }} />
                  </label>
                  {k.lowerIsBetter && !k.auto && (
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'rgba(20,35,61,0.55)' }} title="Valor de partida: desde dónde empezaste (para medir el avance)">
                      Inicio
                      <input type="number" value={k.start ?? ''} onChange={e => set({ start: num(e.target.value) })} placeholder="85" style={{ ...inpNarrow, flex: '0 0 66px', width: 66 }} />
                    </label>
                  )}
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>
                    Meta
                    <input type="number" value={k.target ?? ''} onChange={e => set({ target: num(e.target.value) })} placeholder="80" style={{ ...inpNarrow, flex: '0 0 70px', width: 70 }} />
                  </label>
                  <select value={k.unit || ''} onChange={e => set({ unit: (e.target.value || undefined) as ObjetivoUnit | undefined, unitLabel: e.target.value === 'otro' ? k.unitLabel : undefined })} style={{ ...inpNarrow, flex: '0 0 88px', width: 88, cursor: 'pointer' }}>
                    <option value="">unidad…</option>
                    {UNIT_OPTS.map(([v, lbl]) => <option key={v} value={v}>{lbl}</option>)}
                  </select>
                  {k.unit === 'otro' && (
                    <input value={k.unitLabel || ''} onChange={e => set({ unitLabel: e.target.value || undefined })} placeholder="ej. libros" style={{ ...inpNarrow, flex: '0 0 90px', width: 90 }} />
                  )}
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>
                    Para
                    <input type="date" value={k.due || ''} onChange={e => set({ due: e.target.value || undefined })} style={dateInp} />
                  </label>
                </div>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'rgba(20,35,61,0.6)', cursor: 'pointer' }} title="El avance se calcula con las tareas cerradas">
                    <input type="checkbox" checked={k.auto === 'tareas'} onChange={e => set({ auto: e.target.checked ? 'tareas' : undefined })} /> Medir con tareas cerradas
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'rgba(20,35,61,0.6)', cursor: 'pointer' }} title="Para metas que bajan: peso, deuda, gastos…">
                    <input type="checkbox" checked={!!k.lowerIsBetter} onChange={e => set({ lowerIsBetter: e.target.checked || undefined, ...(e.target.checked && k.start == null && k.current != null ? { start: k.current } : {}) })} /> Menos es mejor
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: '#2E6E6E', cursor: 'pointer', fontWeight: 600 }}>
                    <input type="checkbox" checked={!!k.done} onChange={e => set({ done: e.target.checked || undefined, doneAt: e.target.checked ? todayISO() : undefined })} /> Cumplido
                  </label>
                </div>
              </>)}
            </div>
          )
        })}
      </div>
    )
    // OJO: nada de definir un componente aquí adentro. Antes envolvíamos en un
    // <Shell> declarado en el render y su identidad cambiaba en cada tecla, así
    // que React remontaba TODO el editor y el input perdía el foco (se "trababa").
    // Ahora el contenido se arma una vez y se envuelve con condicionales planos.
    const content = (
      <>
          <div style={{ height: 5, background: d.color }} />
          <div className="ep-modal-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 28px 16px', borderBottom: '1px solid rgba(15,35,64,0.08)' }}>
            <div>
              <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 5 }}>{isEdit ? 'Editar frente' : 'Nuevo frente'}</div>
              <h3 className="serif" style={{ fontWeight: 600, fontSize: 30, margin: 0, lineHeight: 1, color: '#10233F' }}>{d.name || 'Nueva épica'}</h3>
            </div>
            <button aria-label="Cerrar editor de épica" onClick={closeEdit} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 10, height: 36, width: 36, color: 'rgba(20,35,61,0.55)', fontSize: 17 }}>✕</button>
          </div>

          {/* Bloqueado mientras guarda: lo tecleado en esa ventana se perdía al cerrarse el editor con el éxito. */}
          <div className="ep-modal-body ep-editor-body" inert={edSaving} style={{ padding: '10px 28px 22px', maxHeight: inline ? 'none' : '72vh', overflow: inline ? 'visible' : 'auto' }}>
            <label style={lbl}>Nombre de la épica</label>
            <input value={d.name} onChange={e => patchDraft(x => ({ ...x, name: e.target.value }))} placeholder="Ej. Inmuebles" style={inpBig} />

            <label style={lbl}>Descripción</label>
            <RichText value={d.description || ''} onChange={v => patchDraft(x => ({ ...x, description: v }))} placeholder="Qué abarca esta épica… (negritas, cursiva, viñetas)" />

            <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', marginBottom: 6 }}>
              <div style={{ flex: '1 1 200px' }}>
                <label style={lbl}>Color</label>
                <div style={{ display: 'flex', gap: 9, marginTop: 2 }}>
                  {SWATCHES.map(c => (
                    <button key={c} onClick={() => patchDraft(x => ({ ...x, color: c }))} style={{ cursor: 'pointer', height: 30, width: 30, borderRadius: 8, background: c, border: d.color === c ? '2px solid #10233F' : '2px solid transparent', boxShadow: d.color === c ? '0 0 0 2px #fff inset' : 'none' }} />
                  ))}
                </div>
              </div>
              <div style={{ flex: '1 1 240px' }}>
                <label style={lbl}>Estado de la épica</label>
                <div style={{ display: 'flex', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
                  {EPIC_STATUSES.map(s => {
                    const on = d.status === s
                    return <button key={s} onClick={() => patchDraft(x => ({ ...x, status: s }))} style={{ cursor: 'pointer', borderRadius: 8, padding: '7px 11px', fontSize: 12, fontWeight: 700, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.14)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.6)' }}>{s}</button>
                  })}
                </div>
              </div>
              <div style={{ flex: '1 1 200px' }}>
                <label style={lbl}>Categoría</label>
                <input list="ep-cats" value={d.categoria || ''} onChange={e => patchDraft(x => ({ ...x, categoria: e.target.value }))} placeholder="Ej. Finanzas, Patrimonio…" style={inpBig} />
                <datalist id="ep-cats">{Object.keys(categorias).map(c => <option key={c} value={c} />)}</datalist>
              </div>
            </div>

            {/* Fuente de datos */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '16px 0 4px', padding: '12px 14px', borderRadius: 12, background: 'rgba(62,142,142,0.06)', border: '1px solid rgba(62,142,142,0.2)' }}>
              <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', height: 38, width: 38, borderRadius: 10, background: 'rgba(62,142,142,0.12)', color: '#2E6E6E' }}><DbIcon /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: '#2E6E6E', marginBottom: 6 }}>Fuente de datos · tabla Supabase</div>
                <input value={d.source_table || ''} onChange={e => patchDraft(x => ({ ...x, source_table: e.target.value }))} placeholder="nombre_de_tabla" style={{ ...monoInp, width: '100%' }} />
              </div>
            </div>

            <div className={inline ? 'ep-editor-cards' : undefined}>
            {/* OBJETIVOS (milestones medibles) */}
            <div style={cardEd}>
              <div style={secHead}>
                <label style={{ ...lbl, marginTop: 0 }}>Objetivos</label>
                <button onClick={() => patchDraft(x => ({ ...x, kpis: [...x.kpis, { id: uid(), t: '' }] }))} style={addBtn}>+ Objetivo</button>
              </div>
              <div style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)', marginTop: 6 }}>Qué quieres lograr y cómo se mide. Se resalta solo al alcanzar la meta.</div>
              {renderKpisEditor(d.kpis, next => patchDraft(x => ({ ...x, kpis: next })))}
            </div>

            {/* Rutinas */}
            <div style={cardEd}>
              <div style={secHead}>
                <div><label style={{ ...lbl, marginTop: 0 }}>Rutinas diarias</label><div style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)', marginTop: 3 }}>Tareas repetitivas que marcas cada día. Se cuentan por semana.</div></div>
                <button onClick={() => patchDraft(x => ({ ...x, routines: [...x.routines, { t: '', days: [false, false, false, false, false, false, false] }] }))} style={addBtn}>+ Rutina</button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
                {d.routines.map((r, i) => (
                  <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', height: 34, width: 34, borderRadius: 9, background: 'rgba(62,142,142,0.1)', color: '#2E6E6E' }}><RefreshIcon /></span>
                    <input value={r.t} onChange={e => patchDraft(x => { x.routines[i].t = e.target.value; return x })} placeholder="Ej. Revisar mensajes" style={inpSmall} />
                    <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.55)', whiteSpace: 'nowrap' }} title="Esta semana">{getRoutineWeek(r, mondayISO(todayISO())).filter(Boolean).length}/7</span>
                    <button aria-label="Eliminar rutina" onClick={() => patchDraft(x => ({ ...x, routines: x.routines.filter((_, j) => j !== i) }))} style={delBtn}>✕</button>
                  </div>
                ))}
              </div>
            </div>

            {/* Features (Épica → Feature → Tarea): agrupan tareas grandes; cada uno puede tener sus propios objetivos */}
            <div style={cardEd}>
              <div style={secHead}>
                <div><label style={{ ...lbl, marginTop: 0 }}>Features</label><div style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)', marginTop: 3 }}>Agrupa tareas grandes dentro de esta épica. Cada uno puede tener sus propios objetivos.</div></div>
                <button onClick={() => {
                  const next: EpicaFeature = { id: uid(), t: '', color: FEATURE_COLORS[(d.features || []).length % FEATURE_COLORS.length] }
                  patchDraft(x => ({ ...x, features: [...(x.features || []), next] }))
                  setFeatOpenId(next.id)
                }} style={addBtn}>+ Feature</button>
              </div>
              {!featuresReady.current && <div style={{ fontSize: 10.5, color: 'rgba(176,82,46,0.9)', marginTop: 6 }}>Corre sql/epicas-12-features.sql en Supabase para guardar Features.</div>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
                {(d.features || []).length === 0 && <div style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.5)' }}>Sin Features aún.</div>}
                {(d.features || []).map((f, fi) => {
                  const open = featOpenId === f.id
                  const taskN = d.tasks.filter(t => t.featureId === f.id).length
                  const kpiN = (f.kpis || []).length
                  const setFeat = (patch: Partial<EpicaFeature>) => patchDraft(x => ({ ...x, features: (x.features || []).map((y, j) => (j === fi ? { ...y, ...patch } : y)) }))
                  return (
                    <div key={f.id} style={{ border: '1px solid rgba(15,35,64,0.10)', borderRadius: 11, background: '#fff', overflow: 'hidden' }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '9px 10px' }}>
                        <span style={{ flexShrink: 0, height: 10, width: 10, borderRadius: 99, background: f.color || '#5B6B86' }} />
                        <input value={f.t} onChange={e => setFeat({ t: e.target.value })} placeholder="Nombre del feature" style={inpSmall} />
                        <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)', whiteSpace: 'nowrap' }}>{taskN} {taskN === 1 ? 'tarea' : 'tareas'} · {kpiN} KPIs</span>
                        <button onClick={() => setFeatOpenId(open ? null : f.id)} aria-expanded={open} title={open ? 'Ocultar objetivos' : 'Ver/editar objetivos'} style={{ flexShrink: 0, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', borderRadius: 8, height: 28, width: 28, color: 'rgba(20,35,61,0.5)' }}>
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><path d="m6 9 6 6 6-6" /></svg>
                        </button>
                        <button aria-label="Eliminar feature" title="Las tareas que tenía quedan sin Feature (no se borran)" onClick={() => {
                          patchDraft(x => ({
                            ...x,
                            features: (x.features || []).filter((_, j) => j !== fi),
                            tasks: x.tasks.map(t => (t.featureId === f.id ? { ...t, featureId: '' } : t)),
                          }))
                          if (open) setFeatOpenId(null)
                        }} style={delBtn}>✕</button>
                      </div>
                      {open && (
                        <div style={{ padding: '2px 10px 12px', borderTop: '1px solid rgba(15,35,64,0.08)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
                            <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.5)' }}>Objetivos del feature</span>
                            <button onClick={() => setFeat({ kpis: [...(f.kpis || []), { id: uid(), t: '' }] })} style={addBtn}>+ Objetivo</button>
                          </div>
                          {(f.kpis || []).length === 0
                            ? <div style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.5)', marginTop: 6 }}>Sin objetivos aún.</div>
                            : renderKpisEditor(f.kpis || [], next => setFeat({ kpis: next }))}

                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 }}>
                            <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.5)' }}>Iniciativas</span>
                            <button onClick={() => setFeat({ iniciativas: [...(f.iniciativas || []), { id: uid(), featureId: f.id, epicaId: d.id || '', nombre: '', estado: 'pendiente' }] })} style={addBtn}>+ Iniciativa</button>
                          </div>
                          {!iniciativasTableReady.current && <div style={{ fontSize: 10.5, color: 'rgba(176,82,46,0.9)', marginTop: 4 }}>Corre sql/epicas-20-iniciativas.sql en Supabase para guardar Iniciativas.</div>}
                          {(f.iniciativas || []).length === 0
                            ? <div style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.5)', marginTop: 6 }}>Sin iniciativas aún.</div>
                            : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
                                {(f.iniciativas || []).map((ini, ii) => {
                                  const setIni = (patch: Partial<Iniciativa>) => setFeat({ iniciativas: (f.iniciativas || []).map((y, j) => (j === ii ? { ...y, ...patch } : y)) })
                                  const tasksIni = d.tasks.filter(t => t.iniciativaId === ini.id)
                                  const doneIni = tasksIni.filter(t => t.status === 'Terminada').length
                                  return (
                                    <div key={ini.id} style={{ border: '1px solid rgba(15,35,64,0.10)', borderRadius: 10, padding: '8px 10px', background: '#FBFAF6' }}>
                                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                        <input value={ini.nombre} onChange={e => setIni({ nombre: e.target.value })} placeholder="Nombre de la iniciativa" style={inpSmall} />
                                        <button aria-label="Eliminar iniciativa" onClick={() => setFeat({ iniciativas: (f.iniciativas || []).filter((_, j) => j !== ii) })} style={delBtn}>✕</button>
                                      </div>
                                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 7 }}>
                                        {INICIATIVA_ESTADOS.map(([st, slbl]) => (
                                          <button key={st} onClick={() => setIni({ estado: st })} style={tipoChip(ini.estado === st)}>{slbl}</button>
                                        ))}
                                      </div>
                                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 7 }}>
                                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>
                                          Desde
                                          <input type="date" value={ini.fechaInicio || ''} onChange={e => setIni({ fechaInicio: e.target.value || undefined })} style={dateInp} />
                                        </label>
                                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>
                                          Para
                                          <input type="date" value={ini.fechaFinObjetivo || ''} onChange={e => setIni({ fechaFinObjetivo: e.target.value || undefined })} style={dateInp} />
                                        </label>
                                        <input value={ini.responsable || ''} onChange={e => setIni({ responsable: e.target.value || undefined })} placeholder="Responsable" style={{ ...inpNarrow, flex: '1 1 120px' }} />
                                        {tasksIni.length > 0 && <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{doneIni}/{tasksIni.length} tareas</span>}
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Tareas — plegadas por defecto; cada fila se expande sola */}
            <div style={cardEd}>
              <div style={secHead}>
                <button onClick={() => setEdTasksOpen(v => !v)} aria-expanded={edTasksOpen}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0 }}>
                  <label style={{ ...lbl, marginTop: 0, marginBottom: 0, cursor: 'pointer' }}>Tareas</label>
                  <span style={{ font: '700 11px var(--font-ui)', color: 'rgba(20,35,61,0.5)' }}>{d.tasks.length}</span>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" style={{ color: 'rgba(20,35,61,0.45)', transform: edTasksOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><path d="m6 9 6 6 6-6" /></svg>
                </button>
                <button onClick={() => { setEdTasksOpen(true); setEdTaskRow(d.tasks.length); patchDraft(x => ({ ...x, tasks: [...x.tasks, { id: uid(), t: '', status: 'Por hacer', due: '', note: '', createdAt: todayISO() }] })) }} style={addBtn}>+ Tarea</button>
              </div>
              {edTasksOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
                  {d.tasks.length === 0 && <div style={{ fontSize: 12, color: 'rgba(20,35,61,0.5)' }}>Sin tareas todavía.</div>}
                  {d.tasks.map((t, i) => {
                    const abierta = edTaskRow === i
                    const ts = taskStyle(t.status)
                    return (
                      <div key={t.id || i} style={{ background: '#fff', border: `1px solid ${abierta ? 'rgba(194,147,58,0.45)' : 'rgba(15,35,64,0.10)'}`, borderRadius: 11, overflow: 'hidden' }}>
                        {/* Renglón compacto: siempre visible */}
                        <div style={{ display: 'flex', gap: 7, alignItems: 'center', padding: '8px 9px' }}>
                          <button onClick={() => setEdTaskRow(abierta ? null : i)} aria-label={abierta ? 'Plegar' : 'Expandir'}
                            style={{ flexShrink: 0, height: 24, width: 24, borderRadius: 6, cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.05)', color: 'rgba(20,35,61,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" style={{ transform: abierta ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><path d="m6 9 6 6 6-6" /></svg>
                          </button>
                          <input value={t.t} onChange={e => patchDraft(x => { x.tasks[i].t = e.target.value; return x })} placeholder="Nombre de la tarea"
                            style={{ flex: 1, minWidth: 0, border: '1px solid transparent', borderRadius: 7, padding: '5px 7px', fontSize: 13, fontWeight: 600, color: '#14233D', background: 'transparent', outline: 'none' }} />
                          <span style={{ flexShrink: 0, font: '700 10px var(--font-ui)', color: ts.c, background: ts.bg, borderRadius: 99, padding: '3px 8px', whiteSpace: 'nowrap' }}>{ts.label}</span>
                          {t.due && <span style={{ flexShrink: 0, font: '700 10px var(--font-ui)', color: dueTone(t.due, t.status === 'Terminada').c }}>{fmtDue(t.due)}</span>}
                          <span style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                            <button aria-label="Subir" title="Subir" disabled={i === 0}
                              onClick={() => patchDraft(x => { const a2 = [...x.tasks]; const [mv] = a2.splice(i, 1); a2.splice(i - 1, 0, mv); setEdTaskRow(abierta ? i - 1 : null); return { ...x, tasks: a2 } })}
                              style={{ height: 22, width: 20, borderRadius: 5, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.6)', fontSize: 10, opacity: i === 0 ? 0.35 : 1 }}>↑</button>
                            <button aria-label="Bajar" title="Bajar" disabled={i === d.tasks.length - 1}
                              onClick={() => patchDraft(x => { const a2 = [...x.tasks]; const [mv] = a2.splice(i, 1); a2.splice(i + 1, 0, mv); setEdTaskRow(abierta ? i + 1 : null); return { ...x, tasks: a2 } })}
                              style={{ height: 22, width: 20, borderRadius: 5, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.6)', fontSize: 10, opacity: i === d.tasks.length - 1 ? 0.35 : 1 }}>↓</button>
                          </span>
                          <button aria-label="Eliminar tarea" onClick={() => { setEdTaskRow(null); patchDraft(x => ({ ...x, tasks: x.tasks.filter((_, j) => j !== i) })) }} style={{ ...delBtn, height: 26, width: 26 }}>✕</button>
                        </div>
                        {/* Detalle: sólo de la fila abierta */}
                        {abierta && (
                          <div style={{ borderTop: '1px solid rgba(15,35,64,0.07)', padding: '10px 11px', display: 'flex', flexDirection: 'column', gap: 9, background: '#FBFAF6' }}>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {PICK_STATUSES.map(sx => {
                                const on = t.status === sx; const t2 = taskStyle(sx)
                                return <button key={sx} onClick={() => patchDraft(x => { x.tasks[i].status = sx; return x })} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 10px', fontSize: 11.5, fontWeight: 700, border: on ? `1px solid ${t2.c}` : '1px solid rgba(15,35,64,0.12)', background: on ? t2.bg : '#fff', color: on ? t2.c : 'rgba(20,35,61,0.55)' }}>{t2.label}</button>
                              })}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}>Entrega</span>
                              <input type="date" value={t.due} onChange={e => patchDraft(x => { x.tasks[i].due = e.target.value; return x })} style={dateInp} />
                            </div>
                            {renderFeatureChipsDraft(t.featureId, id => patchDraft(x => { x.tasks[i].featureId = id || undefined; return x }))}
                            <RichText value={t.note || ''} onChange={v => patchDraft(x => { x.tasks[i].note = v; return x })} placeholder="Nota (negritas, cursiva, viñetas)…" />
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Conexiones */}
            <div style={cardEd}>
              <div style={secHead}>
                <div><label style={{ ...lbl, marginTop: 0 }}>Conexiones</label><div style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)', marginTop: 3 }}>Otras bases y dashboards. La ★ es el dashboard principal.</div></div>
                <button onClick={() => patchDraft(x => ({ ...x, links: [...x.links, { l: '', url: '', type: 'Otro', primary: false }] }))} style={addBtn}>+ Conexión</button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 10 }}>
                {d.links.map((l, i) => (
                  <div key={i} style={{ background: '#fff', border: '1px solid rgba(15,35,64,0.10)', borderRadius: 12, padding: 10, display: 'flex', flexDirection: 'column', gap: 7 }}>
                    <div style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
                      <button onClick={() => patchDraft(x => ({ ...x, links: x.links.map((y, j) => ({ ...y, primary: j === i })) }))} aria-label="Dashboard principal" title="Dashboard principal" style={{ cursor: 'pointer', flexShrink: 0, height: 32, width: 32, borderRadius: 8, border: l.primary ? '1px solid #C2933A' : '1px solid rgba(15,35,64,0.12)', background: l.primary ? 'rgba(194,147,58,0.14)' : '#fff', color: l.primary ? '#C2933A' : 'rgba(20,35,61,0.3)', fontSize: 14 }}>★</button>
                      <select value={l.type} onChange={e => patchDraft(x => { x.links[i].type = e.target.value; return x })} style={{ ...inpSmall, flex: '0 0 116px', cursor: 'pointer' }}>
                        {LINK_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <input value={l.l} onChange={e => patchDraft(x => { x.links[i].l = e.target.value; return x })} placeholder="Nombre" style={inpSmall} />
                      <button aria-label="Eliminar enlace" onClick={() => patchDraft(x => ({ ...x, links: x.links.filter((_, j) => j !== i) }))} style={delBtn}>✕</button>
                    </div>
                    <input value={l.url} onChange={e => patchDraft(x => { x.links[i].url = e.target.value; return x })} placeholder="https://…" style={{ ...monoInp, width: '100%' }} />
                  </div>
                ))}
              </div>
            </div>
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 18, paddingTop: 18, borderTop: '1px solid rgba(15,35,64,0.08)' }}>
              {isEdit && <button onClick={deleteEpic} style={{ cursor: 'pointer', border: '1px solid rgba(176,82,46,0.3)', background: 'rgba(176,82,46,0.08)', color: '#B0522E', borderRadius: 11, padding: '12px 16px', fontSize: 13, fontWeight: 700 }}>Eliminar</button>}
              <span style={{ flex: 1 }} />
              <button onClick={closeEdit} style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', borderRadius: 11, padding: '12px 18px', fontSize: 13, fontWeight: 700, color: 'rgba(20,35,61,0.6)' }}>Cancelar</button>
              <button onClick={save} disabled={edSaving} style={{ ...goldBtn, padding: '12px 24px', opacity: edSaving ? 0.6 : 1 }}>{edSaving ? 'Guardando…' : 'Guardar'}</button>
            </div>
          </div>
      </>
    )
    // Embebido en el panel (usa todo el ancho) o como modal centrado
    if (inline) return <div style={{ background: '#fff', borderRadius: 20, overflow: 'hidden' }}>{content}</div>
    return (
      <div onClick={closeEdit} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(10,22,42,0.55)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '28px 20px', overflow: 'auto' }}>
        <div role="dialog" aria-modal="true" aria-label="Editar épica" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 660, background: '#fff', borderRadius: 22, boxShadow: '0 50px 90px -30px rgba(8,18,36,.75)', overflow: 'hidden' }}>{content}</div>
      </div>
    )
  }

  const renderTaskDetail = (view: { eId: string; tid: string }, opts: { onClose: () => void; docked?: boolean }) => {
        const found = findTask(view.eId, view.tid)   // se resuelve en cada render: nunca apunta a otra tarea
        if (!found) return null
        const { e: ep, t, i } = found
        const dt = dueTone(t.due, t.status === 'Terminada')
        const eb: CSSProperties = { font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 9 }
        const openEditFromView = () => { opts.onClose(); openTaskEdit(view.eId, t.id!) }
        // Cambiar de épica sin abrir "Editar": mueve la tarea y reapunta el detalle a su nueva épica
        // (si no, findTask con la épica vieja daría null y el modal quedaría vacío).
        const changeEpica = (newEId: string) => {
          if (!newEId || newEId === ep.id) return
          moveTaskToEpica(ep, i, newEId)
          if (opts.docked) setMdSel({ eId: newEId, tid: t.id! }); else setTaskView({ eId: newEId, tid: t.id! })
        }
        // Acoplada (maestro/detalle) siempre se comporta como la chica: la Actividad va al final.
        const tam = opts.docked ? 'chica' : fichaTam
        const grande = tam === 'grande'
        const tamBtn = (v: 'grande' | 'chica', label: string, icon: ReactNode) => {
          const on = tam === v
          return (
            <button type="button" onClick={() => setFichaTam(v)} aria-pressed={on} title={label} aria-label={label}
              style={{ cursor: 'pointer', border: 'none', borderRadius: 7, height: 28, width: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: on ? '#fff' : 'transparent', color: on ? '#10233F' : 'rgba(20,35,61,0.45)', boxShadow: on ? '0 1px 3px rgba(15,35,64,0.16)' : 'none' }}>{icon}</button>
          )
        }
        const actividad = (
          <ActividadTarea task={t} variante={grande ? 'rail' : 'seccion'}
            epicas={epics.map(x => ({ id: x.id, name: x.name, color: x.color, features: x.features }))}
            nombreTarea={id => findTaskById(id)?.t.t} />
        )
    const card = (
            <div role="dialog" aria-modal="true" aria-label="Detalle de la tarea" onClick={e => e.stopPropagation()} className={opts.docked ? 'ep-modal' : grande ? 'ep-modal ep-ficha-grande' : 'ep-ficha-chica'} style={opts.docked ? { width: '100%', maxWidth: 'none', height: '100%', background: '#fff', borderRadius: 14, border: '1px solid rgba(15,35,64,0.10)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }
              : grande ? { width: '100%', maxWidth: 1320, height: 'calc(100dvh - 40px)', background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }
              : { width: '100%', maxWidth: 560, height: '100dvh', background: '#fff', borderRadius: '18px 0 0 18px', boxShadow: '-30px 0 60px -30px rgba(8,18,36,.55)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <div style={{ height: 4, background: ep.color, flexShrink: 0 }} />
              <div className="ep-modal-head" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '18px 26px 14px', borderBottom: '1px solid rgba(15,35,64,0.08)', flexShrink: 0 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'rgba(20,35,61,0.55)', marginBottom: 7 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 99, background: ep.color, flexShrink: 0 }} />
                      {activeEpics.length > 1
                        ? <select value={ep.id} onChange={e => changeEpica(e.target.value)} title="Mover esta actividad a otra épica" aria-label="Épica" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '3px 22px 3px 7px', fontSize: 12, fontWeight: 700, color: ep.color, background: '#fff', outline: 'none', maxWidth: 240 }}>{activeEpics.map(x => <option key={x.id} value={x.id} style={{ color: '#16365F' }}>{x.name}</option>)}</select>
                        : <span>{ep.name}</span>}
                    </div>
                    {/* Título editable que ENVUELVE a varias líneas (textarea auto-alto): usa todo el
                        ancho disponible en vez de recortar títulos largos. */}
                    <textarea key={`title:${t.id}`} defaultValue={t.t} rows={1} aria-label="Título de la tarea"
                      ref={el => { if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px' } }}
                      onInput={ev => { const el = ev.currentTarget; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px' }}
                      onKeyDown={ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.currentTarget.blur() } }}
                      onFocus={ev => { ev.currentTarget.style.background = '#fff'; ev.currentTarget.style.borderColor = 'rgba(15,35,64,0.18)' }}
                      onBlur={ev => { ev.currentTarget.style.background = 'transparent'; ev.currentTarget.style.borderColor = 'transparent'; const v = ev.currentTarget.value.trim().replace(/\s*\n\s*/g, ' '); if (v && v !== t.t) setTaskTitle(ep, i, v); else ev.currentTarget.value = t.t }}
                      className="serif" style={{ display: 'block', width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden', border: '1px solid transparent', borderRadius: 8, padding: '3px 7px', margin: '-3px -7px', fontWeight: 600, fontSize: 27, lineHeight: 1.15, color: '#10233F', background: 'transparent', outline: 'none', textDecoration: t.status === 'Terminada' ? 'line-through' : 'none' }} />
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 7 }}>
                      {t.createdAt && <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>Creada · {cap(new Date(t.createdAt + 'T00:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }))}</span>}
                      {t.updatedAt && <span title={new Date(t.updatedAt).toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short' })} style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>· Último cambio {new Date(t.updatedAt).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>}
                      {t.status !== 'Terminada' && diasCon(t) >= 1 && <span style={{ fontSize: 11, fontWeight: 700, color: '#A87A2C' }}>🕐 llevas {diasCon(t)} {diasCon(t) === 1 ? 'día' : 'días'} en esto</span>}
                      {t.plan && t.plan < today && t.status !== 'Terminada' && <span style={{ fontSize: 11, fontWeight: 700, color: '#B0522E' }}>⏳ pendiente de días anteriores</span>}
                      {diasTrabajados(t) >= 2 && <span title="Días distintos en que le has metido mano" style={{ fontSize: 11, fontWeight: 700, color: MULTIDIA_TONE.c }}>⧗ trabajada en {diasTrabajados(t)} días</span>}
                    </div>
                    {t.repeat && (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 9, padding: '6px 11px', borderRadius: 99, background: REPEAT_TONE.bg, border: `1px solid ${REPEAT_TONE.border}` }}>
                        <span style={{ font: '700 11.5px var(--font-ui)', color: REPEAT_TONE.c }}>↻ Se repite {repeatLabel(t.repeat)}</span>
                        {(t.repeatDone?.length ?? 0) > 0 && <span style={{ fontSize: 11, color: REPEAT_TONE.c }}>· {t.repeatDone!.length} {t.repeatDone!.length === 1 ? 'ciclo cumplido' : 'ciclos cumplidos'}</span>}
                        {t.repeatUntil && <span style={{ fontSize: 11, color: REPEAT_TONE.c }}>· hasta {fmtDue(t.repeatUntil)}</span>}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    {!opts.docked && (
                      <div className="ep-ficha-tam" role="group" aria-label="Tamaño de la ficha" style={{ display: 'inline-flex', gap: 2, padding: 3, borderRadius: 10, background: 'rgba(15,35,64,0.06)' }}>
                        {tamBtn('chica', 'Ficha chica (panel a la derecha)', <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M14 4v16" /><path d="M16.5 9h2M16.5 12h2" /></svg>)}
                        {tamBtn('grande', 'Ficha grande (con información y actividad)', <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>)}
                      </div>
                    )}
                    <button aria-label="Cerrar detalle de tarea" onClick={() => opts.onClose()} style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 34, width: 34, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                  </div>
                </div>

                <div className="ep-ficha-split" style={{ display: 'flex', flex: 1, minHeight: 0 }}>
                <div className="ep-modal-body" style={{ padding: grande ? '18px 30px 8px' : '16px 26px 8px', overflowY: 'auto', flex: 1, minWidth: 0 }}>

                {/* RESUMEN — editable aquí mismo (si existe la columna) */}
                {(resumenReady.current || t.resumen) && (
                  <div style={{ marginBottom: 16 }}>
                    <div style={eb}>Resumen</div>
                    {resumenReady.current
                      ? <textarea key={`res:${t.id}`} defaultValue={t.resumen || ''} onBlur={ev => { const v = ev.target.value; if (v.trim() !== (t.resumen || '')) setTaskResumen(ep, i, v) }} placeholder="¿Qué es esta actividad y qué quieres lograr?" rows={3}
                          style={{ width: '100%', boxSizing: 'border-box', resize: 'vertical', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 9, padding: '8px 10px', fontSize: 13.5, lineHeight: 1.5, color: '#14233D', background: '#fff', outline: 'none', fontFamily: 'inherit' }} />
                      : <div style={{ fontSize: 13.5, lineHeight: 1.55, color: '#14233D', whiteSpace: 'pre-wrap' }}>{t.resumen}</div>}
                  </div>
                )}

                {/* ENLACES DE LA ÉPICA — dropdown plegado por defecto con las conexiones de la épica */}
                {(() => {
                  const links = (ep.links || []).filter(l => l.url && l.url !== '#')
                  if (links.length === 0) return null
                  return (
                    <div style={{ marginBottom: 16, borderRadius: 12, border: '1px solid rgba(15,35,64,0.10)', overflow: 'hidden' }}>
                      <button onClick={() => setTaskLinksOpen(o => !o)} aria-expanded={taskLinksOpen}
                        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', border: 'none', background: '#FBFAF6', padding: '10px 12px' }}>
                        <span style={{ width: 7, height: 7, borderRadius: 99, background: ep.color, flexShrink: 0 }} />
                        <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.6)' }}>Enlaces de {ep.name}</span>
                        <span style={{ fontSize: 10.5, fontWeight: 800, color: 'rgba(20,35,61,0.45)' }}>{links.length}</span>
                        <span style={{ flex: 1 }} />
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" style={{ color: 'rgba(20,35,61,0.45)', transform: taskLinksOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><path d="m6 9 6 6 6-6" /></svg>
                      </button>
                      {taskLinksOpen && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '10px 12px', borderTop: '1px solid rgba(15,35,64,0.08)' }}>
                          {links.map((l, li) => {
                            const c = typeColor(l.type)
                            return (
                              <a key={li} href={safeUrl(l.url)} target={linkTarget(l.url)} rel="noopener noreferrer"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none', fontSize: 12, fontWeight: 600, color: '#16365F', background: '#fff', border: '1px solid rgba(15,35,64,0.12)', borderRadius: 99, padding: '5px 11px' }}>
                                <span style={{ width: 7, height: 7, borderRadius: 99, background: c, flexShrink: 0 }} />
                                {l.l || (l as { label?: string }).label || l.url}
                              </a>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })()}

                {/* Feature — justo debajo de la épica (que ya se elige arriba, en el encabezado),
                    para que Épica→Feature se sienta una sola decisión. */}
                <div style={{ marginBottom: 16 }}>
                  <div style={eb}>Feature</div>
                  {renderFeatureChips(ep.id, t.featureId, id => setTaskFeature(ep, i, id))}
                </div>

                {/* Iniciativa (dentro del Feature elegido) + Responsable — Feature → Iniciativa → Tarea */}
                <div style={{ marginBottom: 16, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                  {t.featureId && (() => {
                    const inis = (ep.features || []).find(f => f.id === t.featureId)?.iniciativas || []
                    if (!inis.length) return null
                    return (
                      <div>
                        <div style={eb}>Iniciativa</div>
                        <select value={t.iniciativaId || ''} onChange={ev => setTaskIniciativa(ep, i, ev.target.value || null)}
                          style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 9, padding: '7px 9px', fontSize: 12.5, fontWeight: 600, color: t.iniciativaId ? '#16365F' : 'rgba(20,35,61,0.5)', background: '#fff', outline: 'none', maxWidth: '100%' }}>
                          <option value="">— Ninguna —</option>
                          {inis.map(ini => <option key={ini.id} value={ini.id}>{ini.nombre}</option>)}
                        </select>
                        {t.iniciativaId && !iniciativaIdReady.current && <div style={{ fontSize: 9.5, color: 'rgba(176,82,46,0.9)', marginTop: 4 }}>Corre sql/epicas-21-tarea-iniciativa.sql para guardarlo.</div>}
                      </div>
                    )
                  })()}
                  <div style={{ flex: 1, minWidth: 160 }}>
                    <div style={eb}>Responsable</div>
                    <input value={t.responsable || ''} onChange={ev => setTaskResponsable(ep, i, ev.target.value)} placeholder="yo, abogado, contador…" style={inpSmall} />
                  </div>
                </div>

                {/* Objetivo DEL FEATURE al que contribuye (si la tarea pertenece a uno con sus propios KPIs) */}
                {(() => {
                  const feat = (ep.features || []).find(f => f.id === t.featureId)
                  if (!feat || !(feat.kpis || []).length) return null
                  const actualF = (feat.kpis || []).find(m => (m.taskIds || []).includes(t.id || ''))
                  const featEpica = { ...ep, tasks: ep.tasks.filter(x => x.featureId === feat.id) }
                  return (
                    <div style={{ marginBottom: 16 }}>
                      <div style={eb}>Contribuye a (del feature)</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <select value={actualF?.id || ''} onChange={ev => setTaskFeatureMilestone(ep, feat.id, t.id!, ev.target.value || null)}
                          style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 9, padding: '7px 9px', fontSize: 12.5, fontWeight: 600, color: actualF ? '#16365F' : 'rgba(20,35,61,0.5)', background: '#fff', outline: 'none', maxWidth: '100%' }}>
                          <option value="">— Ningún objetivo —</option>
                          {feat.kpis!.map(m => <option key={m.id} value={m.id}>{m.t}</option>)}
                        </select>
                        {actualF && (() => {
                          const mp = milestoneProgress(actualF, featEpica); const hecho = milestoneDone(actualF, featEpica)
                          return mp.hasMeta ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: hecho ? '#2E6E6E' : '#A87A2C' }}>
                              <span style={{ width: 54, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.10)', overflow: 'hidden', display: 'inline-block' }}>
                                <span style={{ display: 'block', width: `${mp.pct * 100}%`, height: '100%', background: hecho ? '#2E6E6E' : (feat.color || ep.color) }} />
                              </span>
                              {mp.cur}/{mp.target}{hecho ? ' ✦' : ''}
                            </span>
                          ) : null
                        })()}
                      </div>
                    </div>
                  )
                })()}

                {/* Persona — liga la tarea a alguien del archivo "Mi Vida" (mismo Supabase), ej. "Comprar regalo" → Mamá */}
                <div style={{ marginBottom: 16 }}>
                  <div style={eb}>Persona</div>
                  <PersonaPicker personas={personas} personaId={t.personaId} personaNombre={t.personaNombre} ready={personaReady.current}
                    loading={personaLoading === t.personaId} onPick={(id, nombre) => setTaskPersona(ep, i, id, nombre)} onOpenFicha={openPersona} />
                </div>

                {/* Depende de — secuenciar tu propio trabajo: primero termina esa, luego ésta. A
                    diferencia de "¿Qué esperas?" (arriba), no exige marcar la tarea 'Esperando'. */}
                <div style={{ marginBottom: 16 }}>
                  <div style={eb}>Depende de</div>
                  {(() => {
                    const dep = findTaskById(t.blockedByTaskId)
                    const depDone = !!dep && dep.t.status === 'Terminada'
                    return (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <select value={t.blockedByTaskId || ''} onChange={ev => setTaskBlockedBy(ep, i, ev.target.value || null)}
                          style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 9, padding: '7px 9px', fontSize: 12.5, fontWeight: 600, color: t.blockedByTaskId ? '#16365F' : 'rgba(20,35,61,0.5)', background: '#fff', outline: 'none', maxWidth: '100%' }}>
                          <option value="">— Ninguna —</option>
                          {activeEpics.map(otherEp => {
                            const opts = (otherEp.tasks || []).filter(x => x.id && x.id !== t.id && x.status !== ARCHIVED)
                            return opts.length ? <optgroup key={otherEp.id} label={otherEp.name}>{opts.map(x => <option key={x.id} value={x.id}>{x.t}{x.status === 'Terminada' ? ' ✓ terminada' : ''}</option>)}</optgroup> : null
                          })}
                        </select>
                        {dep && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: depDone ? '#2E6E6E' : '#B0522E' }}>
                            {depDone ? `✓ ${dep.t.t} lista — ya puedes empezar` : `🔗 primero: ${dep.t.t}`}
                          </span>
                        )}
                        {t.blockedByTaskId && !blockedByReady.current && <span style={{ flexBasis: '100%', fontSize: 9.5, color: 'rgba(176,82,46,0.9)' }}>Corre sql/epicas-16-blocked-by.sql para guardarlo.</span>}
                      </div>
                    )
                  })()}
                </div>

                {/* Cuerpo en dos columnas (como el detalle de Tiempo); se colapsa a una en pantallas angostas */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: '0 26px', alignItems: 'start' }}>
                <div style={{ minWidth: 0 }}>
                {/* Estado (editable) */}
                <div style={{ marginBottom: 16 }}>
                  <div style={eb}>Estado</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {PICK_STATUSES.map(s => { const on = t.status === s; const st2 = taskStyle(s); return <button key={s} onClick={() => { const wasW = t.status === 'Esperando', willW = s === 'Esperando'; setTaskStatus(ep, i, s); if (t.id && wasW !== willW) { markWaitSince(t.id, willW, todayISO()); setWaitSince(readWaitSince()) } }} style={{ cursor: 'pointer', borderRadius: 8, padding: '6px 11px', fontSize: 12, fontWeight: 700, border: on ? `1px solid ${st2.c}` : '1px solid rgba(15,35,64,0.14)', background: on ? st2.bg : '#fff', color: on ? st2.c : 'rgba(20,35,61,0.55)' }}>{st2.label}</button> })}
                  </div>
                  {/* Al elegir "Esperando": QUÉ esperas (email/respuesta/…), igual que en las otras vistas. */}
                  {t.status === 'Esperando' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', marginTop: 9, padding: '9px 11px', borderRadius: 10, border: '1px solid rgba(194,147,58,0.35)', background: 'rgba(194,147,58,0.07)' }}>
                      <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.04em', textTransform: 'uppercase', color: '#A87A2C' }}>🔔 ¿Qué esperas?</span>
                      {WAIT_REASONS_SIMPLE.map(([val, ic, lbl]) => { const sel = t.waitingFor === val; return (
                        <button key={val} onClick={() => setTaskWaiting(ep, i, val)} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 11px', font: '700 11.5px var(--font-ui)', border: sel ? 'none' : '1px solid rgba(168,122,44,0.4)', background: sel ? '#C2933A' : '#fff', color: sel ? '#fff' : '#8a5a1a' }}>{ic} {lbl}</button>
                      )})}
                      {t.waitingFor === 'tarea' && (() => { const dep = findTaskById(t.waitingTaskId); return dep ? <span style={{ flexBasis: '100%', fontSize: 11, color: dep.t.status === 'Terminada' ? '#2E6E6E' : '#8a5a1a', fontWeight: 700 }}>🔗 {dep.t.status === 'Terminada' ? `${dep.t.t} ya está lista ✓` : `esperas: ${dep.t.t}`} <span style={{ fontWeight: 500, color: 'rgba(20,35,61,0.5)' }}>· cambia la tarea desde la lista, no aquí</span></span> : null })()}
                      <button onClick={() => setTaskWaiting(ep, i, null)} title="La quitas de espera y vuelve a trabajable" style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 11px', font: '800 11.5px var(--font-ui)', border: 'none', background: '#2E6E6E', color: '#fff' }}>✓ Ya llegó · quitar espera</button>
                      {(() => {
                        const ageLbl2 = waitAgeLabel(waitAgeDays(effWaitingSince(t), todayISO()))
                        const updates2 = waitingUpdates(t)
                        if (!ageLbl2 && !updates2.length) return null
                        return (
                          <span style={{ flexBasis: '100%', fontSize: 11, fontWeight: 700, color: '#8a5a1a' }}>
                            {ageLbl2 && <>⏱ Esperando · {ageLbl2}</>}
                            {updates2.length > 0 && <span title={`Última: "${updates2[updates2.length - 1].text}"`} style={{ color: '#2E6E6E' }}>{ageLbl2 ? ' · ' : ''}📝 {updates2.length === 1 ? '1 actualización' : `${updates2.length} actualizaciones`} · sigue esperando</span>}
                          </span>
                        )
                      })()}
                      <span style={{ flexBasis: '100%', fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>No la trabajas: sólo checas si ya llegó. Aparece en la bandeja &quot;En espera · Por revisar&quot; con su &quot;hace N días&quot;. Si te llega algo pero sigues esperando, agrega un comentario abajo — cuenta como &quot;actualización&quot; sin quitarte de espera.</span>
                      {!waitingReady.current && <span style={{ flexBasis: '100%', fontSize: 9.5, color: 'rgba(176,82,46,0.9)' }}>Para guardar QUÉ esperas corre sql/epicas-11-waiting-for.sql (la marca ya funciona).</span>}
                    </div>
                  )}
                </div>

                {/* Objetivo al que contribuye */}
                {(ep.kpis || []).length > 0 && (() => {
                  const actual = milestoneOfTask(ep, t.id)
                  return (
                    <div style={{ marginBottom: 16 }}>
                      <div style={eb}>Contribuye a</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <select value={actual?.id || ''} onChange={ev => setTaskMilestone(ep, t.id!, ev.target.value || null)}
                          style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 9, padding: '7px 9px', fontSize: 12.5, fontWeight: 600, color: actual ? '#16365F' : 'rgba(20,35,61,0.5)', background: '#fff', outline: 'none', maxWidth: '100%' }}>
                          <option value="">— Ningún objetivo —</option>
                          {ep.kpis.map(m => <option key={m.id} value={m.id}>{m.t}</option>)}
                        </select>
                        {actual && (() => {
                          const mp = milestoneProgress(actual, ep); const hecho = milestoneDone(actual, ep)
                          return mp.hasMeta ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: hecho ? '#2E6E6E' : '#A87A2C' }}>
                              <span style={{ width: 54, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.10)', overflow: 'hidden', display: 'inline-block' }}>
                                <span style={{ display: 'block', width: `${mp.pct * 100}%`, height: '100%', background: hecho ? '#2E6E6E' : ep.color }} />
                              </span>
                              {mp.cur}/{mp.target}{hecho ? ' ✦' : ''}
                            </span>
                          ) : null
                        })()}
                      </div>
                    </div>
                  )
                })()}

                {/* Prioridad (editable) */}
                <div style={{ marginBottom: 16 }}>
                  <div style={eb}>Prioridad</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {(['alta', 'media', 'baja'] as Prio[]).map(p => { const on = t.priority === p; const ps2 = prioStyle(p); return <button key={p} onClick={() => setPriority(ep, i, p)} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '8px 0', borderRadius: 9, cursor: 'pointer', border: on ? `1px solid ${ps2.c}` : '1px solid rgba(15,35,64,0.12)', background: on ? 'rgba(194,147,58,0.08)' : '#fff' }}><PrioBars p={p} /><span style={{ font: '700 10px var(--font-ui)', color: on ? ps2.c : 'rgba(20,35,61,0.5)' }}>{ps2.label}</span></button> })}
                  </div>
                </div>

                {/* Dificultad (editable) */}
                <div style={{ marginBottom: 16 }}>
                  <div style={eb}>Dificultad</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {(['facil', 'media', 'dificil'] as Dif[]).map(dd => { const on = t.difficulty === dd; const dsy = difStyle(dd); return <button key={dd} onClick={() => setDifficulty(ep, i, dd)} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, padding: '8px 0', borderRadius: 9, cursor: 'pointer', border: on ? `1px solid ${dsy.c}` : '1px solid rgba(15,35,64,0.12)', background: on ? dsy.bg : '#fff' }}><DifDots d={dd} /><span style={{ font: '700 10px var(--font-ui)', color: on ? dsy.c : 'rgba(20,35,61,0.5)' }}>{dsy.label}</span></button> })}
                  </div>
                </div>

                {/* Estimado propio de tiempo: cuánto crees que te tomará. Dropdown de presets + campo
                    "Personalizado…" (acepta 90, 1h30, 1:30, 2h, 45m). Alimenta la carga del día ("~Xh"). */}
                <div style={{ marginBottom: 16 }}>
                  <div style={eb}>Estimado <span style={{ color: 'rgba(20,35,61,0.4)', fontWeight: 600, letterSpacing: 0, textTransform: 'none' }}>· cuánto crees que te tomará</span></div>
                  {estMinReady.current ? (() => {
                    const has = typeof t.estMin === 'number' && t.estMin > 0
                    const cur = has ? t.estMin! : 0
                    const defMin = WEEK_EST_MIN(t.difficulty)
                    return (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        {renderEstControl(t.id!, t.estMin, defMin, m => setTaskEstMin(ep, i, m))}
                        {has && <span style={{ fontSize: 12.5, fontWeight: 700, color: '#2E6E6E' }}>= {fmtEst(cur)}</span>}
                        {has
                          ? <button onClick={() => { setEstCustomId(null); setTaskEstMin(ep, i, null) }} title="Volver al estimado por dificultad" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11.5, fontWeight: 700 }}>usar dificultad</button>
                          : <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.45)' }}>{defMin ? `usando ~${fmtEst(defMin)}` : 'elige un tiempo o pon dificultad'}</span>}
                      </div>
                    )
                  })() : (
                    <div style={{ fontSize: 12, color: 'rgba(20,35,61,0.5)' }}>Corre <code>sql/epicas-09-est-min.sql</code> en Supabase para poner tu estimado propio.</div>
                  )}
                </div>

                {/* Avance (editable) — commit al soltar (no re-renderiza en cada escalón) */}
                <ProgressSlider value={t.progress ?? 0} color={ep.color} labelStyle={eb}
                  onCommit={v => setTaskProgress(ep, i, v)} onHundred={() => setTaskProgress(ep, i, 100)} />

                {/* Bitácora de avance (días trabajados + nota) */}
                {(() => {
                  const log = t.progressLog || []
                  const deltas = progressDeltas(log)
                  const todayLogged = log.some(x => x.d === todayISO())
                  // Tiempo invertido: suma de los minutos registrados desde la sección Tiempo (campo `min`).
                  const investedMin = log.reduce((s, x) => s + (typeof (x as { min?: number }).min === 'number' ? (x as { min?: number }).min! : 0), 0)
                  const daysWithTime = log.filter(x => typeof (x as { min?: number }).min === 'number' && (x as { min?: number }).min! > 0).length
                  const avgMin = daysWithTime > 0 ? investedMin / daysWithTime : 0
                  const fmtMin = (m: number) => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h && r ? `${h}h ${r}m` : h ? `${h}h` : `${r}m` }
                  return (
                    <div style={{ marginBottom: 16 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 9, flexWrap: 'wrap' }}>
                        <span style={eb}>Bitácora de avance{log.length > 0 && <span style={{ color: '#A87A2C', fontWeight: 800 }}> {log.length} {log.length === 1 ? 'día' : 'días'}</span>}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                          <input type="date" value="" onChange={e => addProgressDay(ep, i, e.target.value)} title="Registrar otro día" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 9, padding: '6px 8px', fontSize: 11.5, fontWeight: 600, color: 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }} />
                          <button onClick={() => addProgressDay(ep, i, todayISO())} disabled={todayLogged} style={{ cursor: todayLogged ? 'default' : 'pointer', borderRadius: 9, padding: '7px 13px', fontSize: 12, fontWeight: 800, border: todayLogged ? '1px solid rgba(62,142,142,0.35)' : 'none', ...(todayLogged ? { background: 'rgba(62,142,142,0.12)', color: '#2E6E6E' } : { background: 'linear-gradient(135deg,#E7C56B,#C2933A)', color: '#1B1305' }) }}>{todayLogged ? '✓ Avancé hoy' : 'Avancé hoy'}</button>
                        </div>
                      </div>
                      {investedMin > 0 && (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'baseline', marginBottom: 9, padding: '7px 10px', borderRadius: 9, background: 'rgba(62,110,110,0.07)' }}>
                          <span style={{ fontSize: 12.5, fontWeight: 800, color: '#2E6E6E' }}>⏱ {fmtMin(investedMin)} invertidas en total</span>
                          <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.5)' }}>· {daysWithTime} {daysWithTime === 1 ? 'día' : 'días'} con tiempo · ~{fmtMin(avgMin)}/día en promedio</span>
                        </div>
                      )}
                      {log.length === 0
                        ? <div style={{ fontSize: 12, color: 'rgba(20,35,61,0.55)' }}>Marca los días en que avanzaste en esta tarea, con una nota si quieres.</div>
                        : (() => {
                            const CAP = 4
                            const collapsed = log.length > CAP && !logExpanded
                            const ordered = log.slice().sort((a, b) => (b.d || '').localeCompare(a.d || ''))  // más reciente primero
                            const shown = collapsed ? ordered.slice(0, CAP) : ordered
                            return (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: logExpanded ? 260 : undefined, overflowY: logExpanded ? 'auto' : 'visible' }}>
                                {shown.map(entry => {
                                  const isTd = entry.d === todayISO()
                                  const dlt = deltas[entry.d]
                                  const min = (entry as { min?: number }).min
                                  const userNote = isAutoNote(entry.note) ? '' : (entry.note || '')
                                  return (
                                    <div key={entry.d} onClick={() => setLogPop(entry.d)} title="Editar este día (avance % y nota)" style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '8px 10px', borderRadius: 9, background: isTd ? 'rgba(194,147,58,0.09)' : 'rgba(15,35,64,0.03)', cursor: 'pointer', flexWrap: 'wrap' }}>
                                      <span style={{ flexShrink: 0, fontSize: 12, fontWeight: 700, color: isTd ? '#A87A2C' : '#16365F', whiteSpace: 'nowrap' }}>{fmtLogDate(entry.d)}</span>
                                      {min ? <span title="Tiempo trabajado ese día" style={{ flexShrink: 0, fontSize: 11, fontWeight: 800, color: '#2E6E6E', whiteSpace: 'nowrap' }}>⏱ {fmtMin(min)}</span> : null}
                                      {typeof entry.pct === 'number' ? <span title="Avance total al final de ese día" style={{ flexShrink: 0, fontSize: 11.5, fontWeight: 800, color: '#14233D', whiteSpace: 'nowrap' }}>{entry.pct}%</span> : null}
                                      {typeof dlt === 'number' && (
                                        <span title="Avanzaste esto ese día (vs. el día anterior con %)" style={{ flexShrink: 0, fontSize: 11, fontWeight: 800, color: dlt > 0 ? '#2E6E6E' : dlt < 0 ? '#B0522E' : 'rgba(20,35,61,0.4)' }}>{dlt > 0 ? '+' : ''}{dlt}%</span>
                                      )}
                                      <span style={{ flex: 1, minWidth: 90, fontSize: 12.5, color: userNote ? '#14233D' : 'rgba(20,35,61,0.4)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{userNote || '¿Qué hiciste ese día?'}</span>
                                      <span style={{ flexShrink: 0, fontSize: 15, color: 'rgba(20,35,61,0.3)' }}>›</span>
                                      <button onClick={ev => { ev.stopPropagation(); removeProgressDay(ep, i, entry.d) }} aria-label="Quitar día" title="Quitar día" style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.55)', fontSize: 13, lineHeight: 1 }}>✕</button>
                                    </div>
                                  )
                                })}
                                {log.length > CAP && (
                                  <button onClick={() => setLogExpanded(v => !v)} style={{ alignSelf: 'flex-start', cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11.5, fontWeight: 700, padding: '2px 0' }}>{collapsed ? `Ver ${log.length - CAP} días más ▾` : 'Ver menos ▴'}</button>
                                )}
                              </div>
                            )
                          })()
                      }
                      {/* Popup por día: avance % (contribución), tiempo trabajado y nota. Guarda en la tarea (Supabase). */}
                      {logPop != null && (() => {
                        const entry = log.find(x => x.d === logPop); if (!entry) return null
                        const min = (entry as { min?: number }).min
                        const dlt = deltas[entry.d]
                        const userNote = isAutoNote(entry.note) ? '' : (entry.note || '')
                        return (
                          <div onClick={() => setLogPop(null)} style={{ position: 'fixed', inset: 0, zIndex: 92, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
                            <div role="dialog" aria-modal="true" aria-label="Avance del día" onClick={ev => ev.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 460, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
                              <div style={{ height: 4, background: ep.color }} />
                              <div style={{ padding: '18px 22px 22px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 16 }}>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                                    <span style={{ fontSize: 18, fontWeight: 700, color: '#10233F', textTransform: 'capitalize' }}>{fmtLogDate(entry.d)}</span>
                                    {min ? <span style={{ fontSize: 12, fontWeight: 800, color: '#2E6E6E' }}>⏱ {fmtMin(min)} trabajado</span> : null}
                                  </div>
                                  <button aria-label="Cerrar" onClick={() => setLogPop(null)} style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                                </div>
                                <div style={{ ...eb, marginBottom: 6 }}>Fecha</div>
                                <input type="date" defaultValue={entry.d} onChange={e => { const nd = e.target.value; if (nd) { setProgressDate(ep, i, entry.d, nd); setLogPop(nd) } }} style={{ width: '100%', boxSizing: 'border-box', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 9, padding: '8px 10px', fontSize: 14, fontWeight: 600, color: '#14233D', outline: 'none', marginBottom: 16 }} />
                                <ProgressSlider value={typeof entry.pct === 'number' ? entry.pct : 0} color={ep.color} labelStyle={eb} onCommit={v => setProgressPct(ep, i, entry.d, v)} onHundred={() => setProgressPct(ep, i, entry.d, 100)} />
                                {typeof dlt === 'number' && <div style={{ marginTop: -8, marginBottom: 16, fontSize: 12, fontWeight: 700, color: dlt > 0 ? '#2E6E6E' : dlt < 0 ? '#B0522E' : 'rgba(20,35,61,0.5)' }}>Contribuiste {dlt > 0 ? '+' : ''}{dlt}% ese día (vs. el día anterior con %)</div>}
                                <div style={{ ...eb, marginBottom: 6 }}>¿Qué hiciste ese día?</div>
                                <textarea defaultValue={userNote} onBlur={e => setProgressNote(ep, i, entry.d, e.target.value)} rows={5} placeholder="Describe el avance de ese día…" style={{ width: '100%', boxSizing: 'border-box', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 9, padding: '10px 12px', fontSize: 13.5, lineHeight: 1.5, color: '#14233D', outline: 'none', resize: 'vertical', fontFamily: 'inherit' }} />
                                <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                                  <button onClick={() => { removeProgressDay(ep, i, entry.d); setLogPop(null) }} style={{ border: '1px solid rgba(176,82,46,0.35)', background: 'rgba(176,82,46,0.08)', color: '#B0522E', borderRadius: 10, padding: '11px 14px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Borrar día</button>
                                  <button onClick={() => setLogPop(null)} style={{ flex: 1, background: '#16365F', color: '#fff', border: 'none', borderRadius: 10, padding: 11, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Listo</button>
                                </div>
                              </div>
                            </div>
                          </div>
                        )
                      })()}
                    </div>
                  )
                })()}

                </div>
                <div style={{ minWidth: 0 }}>
                {/* Fechas (editables) */}
                <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: 16 }}>
                  {t.status === 'Terminada' && <div><div style={eb}>Terminada el</div><input type="date" value={t.doneAt || ''} onChange={e => setTaskDoneAt(ep, i, e.target.value)} style={{ border: '1px solid rgba(62,142,142,0.4)', borderRadius: 9, padding: '8px 10px', fontSize: 13, fontWeight: 600, color: t.doneAt ? '#2E6E6E' : 'rgba(20,35,61,0.4)', background: t.doneAt ? 'rgba(62,142,142,0.08)' : '#fff', outline: 'none' }} /></div>}
                  <div><div style={eb}>Hacer</div>
                    <input type="date" value={t.plan || ''} onChange={e => setTaskPlan(ep, i, e.target.value)} style={{ border: '1px solid rgba(46,90,158,0.35)', borderRadius: 9, padding: '8px 10px', fontSize: 13, fontWeight: 600, color: t.plan ? '#2E5A9E' : 'rgba(20,35,61,0.4)', background: t.plan ? 'rgba(46,90,158,0.06)' : '#fff', outline: 'none' }} />
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 7, flexWrap: 'wrap' }}>
                      <span style={{ font: '700 9px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.42)' }}>Posponer</span>
                      {([['+1 día', 1], ['+3 días', 3], ['+1 sem', 7]] as [string, number][]).map(([lbl, n]) => (
                        <button key={n} onClick={() => { const base = (t.plan && t.plan >= today) ? t.plan : today; planTaskToDay(ep, i, addDays(base, n), { toast: true, fromDay: t.plan || viewDate }) }} style={{ cursor: 'pointer', borderRadius: 8, padding: '4px 9px', font: '700 11px var(--font-ui)', border: '1px solid rgba(46,90,158,0.3)', background: 'rgba(46,90,158,0.06)', color: '#2E5A9E' }}>{lbl}</button>
                      ))}
                      {t.plan && <button onClick={() => setTaskPlan(ep, i, '')} title="Quitar la fecha (queda sin día)" style={{ cursor: 'pointer', borderRadius: 8, padding: '4px 9px', font: '700 11px var(--font-ui)', border: '1px solid rgba(176,82,46,0.3)', background: 'rgba(176,82,46,0.06)', color: '#B0522E' }}>Sin fecha</button>}
                    </div>
                  </div>
                  <div><div style={eb}>Vence</div><input type="date" value={t.due} onChange={e => setTaskDue(ep, i, e.target.value)} style={{ border: `1px solid ${dt.border}`, borderRadius: 9, padding: '8px 10px', fontSize: 13, fontWeight: 600, color: dt.c, background: dt.bg, outline: 'none' }} /></div>
                  {/* Recordatorio: dispara una notificación a esa hora (con la app abierta) */}
                  <div>
                    <div style={eb}>Recordarme 🔔</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input type="datetime-local" value={isoToLocalInput(t.remindAt)} onChange={e => setTaskRemind(ep, i, e.target.value)}
                        style={{ border: '1px solid rgba(122,111,176,0.4)', borderRadius: 9, padding: '8px 10px', fontSize: 13, fontWeight: 600, color: t.remindAt ? '#7A6FB0' : 'rgba(20,35,61,0.4)', background: t.remindAt ? 'rgba(122,111,176,0.08)' : '#fff', outline: 'none' }} />
                      {t.remindAt && <button onClick={() => setTaskRemind(ep, i, '')} title="Quitar recordatorio" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.5)', fontSize: 14 }}>✕</button>}
                    </div>
                    {/* Sin esto, el recordatorio sólo suena con la pestaña abierta — antes no había
                        forma de saber (ni de activarlo) desde aquí mismo. */}
                    {t.remindAt && <div style={{ marginTop: 6 }}><PushReminders /></div>}
                  </div>
                </div>

                {/* Repetición (editable inline) */}
                <div style={{ marginBottom: 16 }}>
                  <div style={eb}>Repetición</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {([['No se repite', null], ['Cada día', { every: 1, unit: 'dia' }], ['Cada semana', { every: 1, unit: 'semana' }], ['Cada mes', { every: 1, unit: 'mes' }]] as [string, EpicaRepeat | null][]).map(([lbl, rp]) => {
                      const on = rp ? (!!t.repeat && t.repeat.unit === rp.unit) : !t.repeat
                      return <button key={lbl} onClick={() => setTaskRepeat(ep, i, rp)} style={{ cursor: 'pointer', borderRadius: 8, padding: '6px 11px', fontSize: 12, fontWeight: 700, border: on ? '1px solid #7A6FB0' : '1px solid rgba(15,35,64,0.14)', background: on ? 'rgba(122,111,176,0.10)' : '#fff', color: on ? '#5F5596' : 'rgba(20,35,61,0.55)' }}>{lbl}</button>
                    })}
                  </div>
                  {t.repeat && ((t.repeat.every ?? 1) > 1 || t.repeatUntil) && (
                    <div style={{ marginTop: 6, fontSize: 11, color: '#7A6FB0', fontWeight: 600 }}>↻ {repeatLabel(t.repeat)}{t.repeatUntil ? ` · hasta ${fmtDue(t.repeatUntil)}` : ''} <span style={{ color: 'rgba(20,35,61,0.4)' }}>· frecuencia avanzada en “Editar”</span></div>
                  )}
                </div>

                {/* Días de trabajo (sesiones por día): la misma tarea agendada en varios días, cada uno
                    con SUS horas, SU dificultad y su propio "hecho ese día" (sin cerrar la tarea). */}
                <div style={{ marginBottom: 16 }}>
                  <div style={eb}>Días de trabajo <span style={{ color: 'rgba(20,35,61,0.4)', fontWeight: 600, letterSpacing: 0, textTransform: 'none' }}>· agéndala en varios días</span></div>
                  {dayPlansReady.current ? (() => {
                    const dps = dayPlansOf(t)
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {/* Repartir el estimado total en N días consecutivos de un toque */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>Repartir {estMinOf(t) > 0 ? `${fmtEst(estMinOf(t))} ` : ''}en:</span>
                          {[2, 3, 4, 5].map(n => (
                            <button key={n} onClick={() => splitIntoNDays(ep, i, n)} title={`Partir en ${n} días consecutivos, cada uno con su porción de horas`} style={{ cursor: 'pointer', borderRadius: 8, padding: '4px 10px', fontSize: 11.5, fontWeight: 700, border: '1px solid rgba(122,111,176,0.35)', background: 'rgba(122,111,176,0.08)', color: '#5F5596' }}>{n} días</button>
                          ))}
                          {dps.length > 0 && <button onClick={() => mutateDayPlans(ep, i, () => [])} title="Quitar todos los días de trabajo" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.5)', fontSize: 11, fontWeight: 700 }}>limpiar</button>}
                        </div>
                        {dps.length === 0 && <div style={{ fontSize: 12, color: 'rgba(20,35,61,0.45)' }}>Un solo día por ahora. Reparte arriba o agrega fechas abajo para trabajarla en varios días, cada uno con sus horas y dificultad.</div>}
                        {dps.map(dp => {
                          // Resuelve el día: cuánto trabajaste (bitácora) vs. lo estimado ese día.
                          const workedMin = (t.progressLog || []).filter(x => x.d === dp.day).reduce((s, x) => s + (typeof (x as { min?: number }).min === 'number' ? (x as { min?: number }).min! : 0), 0)
                          const est = (typeof dp.estMin === 'number' && dp.estMin > 0) ? dp.estMin : estMinOf(t)
                          const isPast = dp.day < today
                          const done = !!dp.done
                          const met = done || (est > 0 && workedMin >= est) || (workedMin > 0 && est === 0)
                          const partial = !met && workedMin > 0
                          const state = met ? 'met' : partial ? 'partial' : (isPast ? 'missed' : 'plan')
                          const bg = state === 'met' ? 'rgba(46,110,110,0.08)' : state === 'partial' ? 'rgba(194,147,58,0.10)' : state === 'missed' ? 'rgba(176,82,46,0.06)' : 'rgba(15,35,64,0.03)'
                          const bd = state === 'met' ? 'rgba(46,110,110,0.35)' : state === 'partial' ? 'rgba(194,147,58,0.4)' : state === 'missed' ? 'rgba(176,82,46,0.28)' : 'rgba(15,35,64,0.08)'
                          return (
                            <div key={dp.day} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', padding: '6px 8px', borderRadius: 9, background: bg, border: `1px solid ${bd}` }}>
                              <button onClick={() => toggleDayPlanDone(ep, i, dp.day)} title={done ? 'Marcar como no trabajado ese día' : 'Marcar: sí trabajé este día'} style={{ flexShrink: 0, height: 18, width: 18, borderRadius: 5, cursor: 'pointer', border: met ? 'none' : partial ? '1.5px solid #C2933A' : '1.5px solid rgba(15,35,64,0.25)', background: met ? '#2E6E6E' : '#fff', color: met ? '#fff' : '#C2933A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{met ? <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg> : partial ? <span style={{ fontSize: 10, lineHeight: 1 }}>◐</span> : null}</button>
                              <input type="date" value={dp.day} onChange={ev => { const nd = ev.target.value; if (nd && nd !== dp.day) setDayPlanField(ep, i, dp.day, { day: nd }) }} aria-label="Día" style={{ flexShrink: 0, border: '1px solid rgba(15,35,64,0.12)', borderRadius: 7, padding: '4px 6px', fontSize: 11.5, fontWeight: 700, color: '#16365F', background: '#fff', outline: 'none' }} />
                              {isPast ? (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <span style={{ font: '700 11.5px var(--font-ui)', color: state === 'met' ? '#2E6E6E' : state === 'partial' ? '#A87A2C' : '#B0522E' }}>{state === 'met' ? '✅ Cumplió' : state === 'partial' ? '◐ Parcial' : '○ No se trabajó'}</span>
                                  {workedMin > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{fmtEst(workedMin)}{est > 0 ? ` de ~${fmtEst(est)}` : ''}</span>}
                                  {workedMin === 0 && est > 0 && <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.45)' }}>eran ~{fmtEst(est)}</span>}
                                </span>
                              ) : (
                                <>
                                  {renderEstControl(`${t.id}:${dp.day}`, dp.estMin, estMinOf(t), m => setDayPlanField(ep, i, dp.day, { estMin: m == null ? undefined : m }), true)}
                                  <select value={dp.difficulty || ''} onChange={ev => setDayPlanField(ep, i, dp.day, { difficulty: (ev.target.value || undefined) as EpicaDayPlan['difficulty'] })} title="Dificultad ese día" aria-label="Dificultad ese día" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', borderRadius: 7, padding: '4px 5px', fontSize: 11, fontWeight: 700, color: dp.difficulty ? '#16365F' : 'rgba(20,35,61,0.5)', background: '#fff', outline: 'none' }}>
                                    <option value="">Dif ·</option><option value="facil">Fácil</option><option value="media">Media</option><option value="dificil">Difícil</option>
                                  </select>
                                </>
                              )}
                              <span style={{ flex: 1 }} />
                              <button onClick={() => removeDayPlan(ep, i, dp.day)} aria-label="Quitar día" title="Quitar día" style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.45)', fontSize: 13, lineHeight: 1 }}>✕</button>
                            </div>
                          )
                        })}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 2 }}>
                          <input type="date" value="" onChange={ev => { if (ev.target.value) addDayPlan(ep, i, ev.target.value) }} aria-label="Agregar día de trabajo" style={{ cursor: 'pointer', border: '1px dashed rgba(15,35,64,0.22)', borderRadius: 7, padding: '5px 7px', fontSize: 11.5, fontWeight: 700, color: 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }} />
                          <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.45)' }}>+ agregar un día para trabajarla</span>
                        </div>
                      </div>
                    )
                  })() : <div style={{ fontSize: 12, color: 'rgba(20,35,61,0.5)' }}>Corre <code>sql/epicas-10-day-plans.sql</code> en Supabase para agendarla en varios días.</div>}
                </div>

                {/* Subtareas — editables aquí mismo, sin abrir "Editar" */}
                {(() => {
                  const subs = t.subtasks || []
                  const hechas = subs.filter(s => s.done).length
                  const pend = subs.map((s, si) => ({ s, si })).filter(x => !x.s.done)
                  const done = subs.map((s, si) => ({ s, si })).filter(x => x.s.done)
                  const difRank = (d?: string) => d === 'dificil' ? 3 : d === 'media' ? 2 : d === 'facil' ? 1 : 0
                  const subCmp = (a: { s: EpicaSubtask }, b: { s: EpicaSubtask }) =>
                    subSort === 'prioridad' ? PRIO_RANK[a.s.priority || 'media'] - PRIO_RANK[b.s.priority || 'media']
                    : subSort === 'dificultad' ? difRank(b.s.difficulty) - difRank(a.s.difficulty)   // difícil primero
                    : subSort === 'dia' ? (a.s.plan || '9999-99').localeCompare(b.s.plan || '9999-99')
                    : 0
                  const pendShown = subSort === 'manual' ? pend : [...pend].sort(subCmp)
                  const row = (s: EpicaSubtask, si: number, arrows?: { up?: number; down?: number }) => (
                    <div key={s.id || si} className="ep-sub-row" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 0' }}>
                      <button onClick={() => toggleSubtask(ep, i, si)} aria-label={s.done ? 'Desmarcar' : 'Marcar'}
                        style={{ flexShrink: 0, height: 18, width: 18, borderRadius: 5, cursor: 'pointer', background: s.done ? '#2E6E6E' : '#fff', border: s.done ? 'none' : '1.5px solid rgba(15,35,64,0.25)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {s.done && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}
                      </button>
                      {/* El título abre el popup de la subtarea (nota, links, %) */}
                      <button onClick={() => s.id && setSubPop({ eId: ep.id, tid: t.id!, sid: s.id })} title="Abrir subtarea"
                        style={{ flex: 1, minWidth: 0, textAlign: 'left', border: 'none', background: 'transparent', cursor: 'pointer', padding: '4px 6px', fontSize: 13, color: s.done ? 'rgba(20,35,61,0.45)' : '#16365F', textDecoration: s.done ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {s.t || <span style={{ color: 'rgba(20,35,61,0.4)' }}>(sin título)</span>}
                      </button>
                      {/* Indicadores: día · prioridad · dificultad · %, nota, links */}
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        {s.plan && (() => { const over = !s.done && s.plan < today; return <span title={`Trabajar el ${fmtDue(s.plan)}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, font: '700 9.5px var(--font-ui)', color: over ? '#B0522E' : '#2E5A9E', background: over ? 'rgba(176,82,46,0.10)' : 'rgba(46,90,158,0.08)', border: `1px solid ${over ? 'rgba(176,82,46,0.3)' : 'rgba(46,90,158,0.2)'}`, borderRadius: 99, padding: '1px 7px' }}>📅 {cap(new Date(s.plan + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric' }).replace('.', ''))}</span> })()}
                        {s.priority && <span title={`Prioridad ${prioStyle(s.priority).label}`}><PrioBars p={s.priority} size={11} /></span>}
                        {s.difficulty && <span title={`Dificultad ${difStyle(s.difficulty).label}`}><DifDots d={s.difficulty} size={9} /></span>}
                        {typeof s.progress === 'number' && s.progress > 0 && <span style={{ font: '700 10px var(--font-ui)', color: 'rgba(20,35,61,0.5)' }}>{s.progress}%</span>}
                        {s.note && <span title="Tiene nota" style={{ fontSize: 11, color: 'rgba(20,35,61,0.4)' }}>✎</span>}
                        {(s.links?.length ?? 0) > 0 && <span title={`${s.links!.length} links`} style={{ font: '700 10px var(--font-ui)', color: '#A87A2C' }}>🔗{s.links!.length}</span>}
                      </span>
                      {arrows && (
                        <span className="ep-sub-del" style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                          <button onClick={() => arrows.up != null && moveSubtask(ep, i, si, arrows.up)} disabled={arrows.up == null} aria-label="Subir" style={{ height: 18, width: 18, borderRadius: 4, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.55)', fontSize: 9, lineHeight: 1, opacity: arrows.up == null ? 0.3 : 1 }}>↑</button>
                          <button onClick={() => arrows.down != null && moveSubtask(ep, i, si, arrows.down)} disabled={arrows.down == null} aria-label="Bajar" style={{ height: 18, width: 18, borderRadius: 4, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.55)', fontSize: 9, lineHeight: 1, opacity: arrows.down == null ? 0.3 : 1 }}>↓</button>
                        </span>
                      )}
                      <button className="ep-sub-del" onClick={() => removeSubtask(ep, i, si)} aria-label="Eliminar subtarea" title="Eliminar"
                        style={{ flexShrink: 0, height: 22, width: 22, borderRadius: 6, cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.4)', fontSize: 13 }}>✕</button>
                    </div>
                  )
                  return (
                    <div style={{ marginBottom: 16 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                        <span style={eb}>Subtareas {subs.length > 0 && <span style={{ color: '#2E6E6E', fontWeight: 800 }}>{hechas}/{subs.length} · {Math.round((hechas / subs.length) * 100)}%</span>}</span>
                        <span style={{ flex: 1 }} />
                        {pend.length > 1 && (
                          <select value={subSort} onChange={e => setSubSort(e.target.value as typeof subSort)} title="Ordenar subtareas" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 7, padding: '3px 6px', fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }}>
                            <option value="manual">Orden manual</option>
                            <option value="prioridad">Prioridad</option>
                            <option value="dificultad">Dificultad</option>
                            <option value="dia">Día</option>
                          </select>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {pendShown.map((x, k) => row(x.s, x.si, subSort === 'manual' ? { up: k > 0 ? pend[k - 1].si : undefined, down: k < pend.length - 1 ? pend[k + 1].si : undefined } : undefined))}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 2 }}>
                          <span style={{ flexShrink: 0, height: 18, width: 18, borderRadius: 5, border: '1.5px dashed rgba(15,35,64,0.22)' }} />
                          <input value={newSubtask} onChange={ev => setNewSubtask(ev.target.value)}
                            onKeyDown={ev => { if (ev.key === 'Enter' && newSubtask.trim()) { addSubtask(ep, i, newSubtask); setNewSubtask('') } }}
                            onBlur={() => { if (newSubtask.trim()) { addSubtask(ep, i, newSubtask); setNewSubtask('') } }}
                            placeholder="Agregar subtarea y Enter…"
                            style={{ flex: 1, minWidth: 0, border: '1px solid rgba(15,35,64,0.12)', borderRadius: 7, padding: '5px 8px', fontSize: 12.5, background: '#fff', outline: 'none', color: '#16365F' }} />
                        </div>
                      </div>
                      {done.length > 0 && (
                        <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(15,35,64,0.07)' }}>
                          <div style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: '#2E6E6E', marginBottom: 4 }}>Completadas · {done.length}</div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            {done.map(x => row(x.s, x.si))}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })()}

                <div style={{ marginBottom: 16 }}>
                  <div style={eb}>Nota</div>
                  <RichText key={`note:${t.id}`} value={t.note || ''} onChange={v => {
                    const key = t.id!
                    const pending = taskNoteTimers.current.get(key); if (pending) clearTimeout(pending)
                    taskNoteTimers.current.set(key, setTimeout(() => { taskNoteTimers.current.delete(key); setTaskNote(ep, i, v) }, 450))
                  }} placeholder="Nota (negritas, cursiva, viñetas)…" />
                </div>

                {/* LINKS — editables aquí mismo (agregar / editar / ordenar / quitar) */}
                <div style={{ marginBottom: 16 }}>
                  <TaskLinks links={t.links || []} onChange={ls => setTaskLinks(ep, i, ls)} heredadas={obsidianHeredadas(ep, t.featureId)} />
                </div>

                {/* COMENTARIOS — se agregan aquí mismo, sin abrir "Editar" */}
                <div style={{ marginBottom: 16 }}>
                  <div style={eb}>Comentarios {(t.comentarios?.length ?? 0) > 0 && <span style={{ color: '#A87A2C', fontWeight: 800 }}>{t.comentarios!.length}</span>}</div>
                  {(t.comentarios?.length ?? 0) > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 9 }}>
                      {[...t.comentarios!].sort((a, b) => b.at.localeCompare(a.at)).map(c => {
                        const editing = editingComment?.at === c.at
                        const fmtC = (s: string) => new Date(s).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
                        const edits = c.editedAt || []
                        return (
                        <div key={c.at} className="ep-sub-row" style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '8px 10px', borderRadius: 9, background: 'rgba(15,35,64,0.03)' }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            {editing ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                <textarea autoFocus value={editingComment!.text} onChange={ev => setEditingComment({ at: c.at, text: ev.target.value })}
                                  onKeyDown={ev => { if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey) && editingComment!.text.trim()) { editComment(ep, i, c.at, editingComment!.text); setEditingComment(null) } else if (ev.key === 'Escape') setEditingComment(null) }}
                                  rows={2} style={{ width: '100%', resize: 'vertical', border: '1px solid rgba(194,147,58,0.55)', borderRadius: 8, padding: '7px 9px', fontSize: 13, color: '#16365F', background: '#fff', outline: 'none', fontFamily: 'inherit' }} />
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <button onClick={() => { if (editingComment!.text.trim()) { editComment(ep, i, c.at, editingComment!.text); setEditingComment(null) } }} disabled={!editingComment!.text.trim()} style={{ cursor: editingComment!.text.trim() ? 'pointer' : 'default', borderRadius: 7, padding: '5px 12px', font: '800 11.5px var(--font-ui)', border: 'none', background: editingComment!.text.trim() ? '#2E6E6E' : 'rgba(15,35,64,0.08)', color: editingComment!.text.trim() ? '#fff' : 'rgba(20,35,61,0.4)' }}>Guardar</button>
                                  <button onClick={() => setEditingComment(null)} style={{ cursor: 'pointer', borderRadius: 7, padding: '5px 12px', font: '700 11.5px var(--font-ui)', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: 'rgba(20,35,61,0.6)' }}>Cancelar</button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div style={{ fontSize: 13, color: '#14233D', lineHeight: 1.45, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{c.text}</div>
                                <div style={{ fontSize: 10, color: 'rgba(20,35,61,0.45)', marginTop: 3 }}>
                                  {fmtC(c.at)}
                                  {edits.length > 0 && <span title={`Ediciones:\n${edits.map(fmtC).join('\n')}`} style={{ color: '#A87A2C', fontWeight: 700 }}> · editado {fmtC(edits[edits.length - 1])}{edits.length > 1 ? ` (${edits.length}×)` : ''}</span>}
                                </div>
                              </>
                            )}
                          </div>
                          {!editing && <button onClick={() => setEditingComment({ at: c.at, text: c.text })} aria-label="Editar comentario" title="Editar" style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.4)', fontSize: 12.5, lineHeight: 1 }}>✎</button>}
                          {!editing && <button className="ep-sub-del" onClick={() => removeComment(ep, i, c.at)} aria-label="Borrar comentario" title="Borrar" style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.4)', fontSize: 13, lineHeight: 1 }}>✕</button>}
                        </div>
                        )
                      })}
                    </div>
                  )}
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: 7 }}>
                    <textarea value={newComment} onChange={ev => setNewComment(ev.target.value)}
                      onKeyDown={ev => { if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey) && newComment.trim()) { addComment(ep, i, newComment); setNewComment('') } }}
                      placeholder="Escribe un comentario… (⌘/Ctrl+Enter para agregar)" rows={2}
                      style={{ flex: 1, minWidth: 0, resize: 'vertical', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 9, padding: '8px 10px', fontSize: 13, color: '#16365F', background: '#fff', outline: 'none', fontFamily: 'inherit' }} />
                    <button onClick={() => { if (newComment.trim()) { addComment(ep, i, newComment); setNewComment('') } }} disabled={!newComment.trim()}
                      style={{ flexShrink: 0, cursor: newComment.trim() ? 'pointer' : 'default', borderRadius: 9, padding: '9px 14px', fontSize: 12.5, fontWeight: 800, border: 'none', background: newComment.trim() ? 'linear-gradient(135deg,#E7C56B,#C2933A)' : 'rgba(15,35,64,0.08)', color: newComment.trim() ? '#1B1305' : 'rgba(20,35,61,0.4)' }}>Comentar</button>
                  </div>
                </div>
                </div>
                </div>

                {/* Ficha chica / acoplada: Información y Actividad al final, debajo de todo. */}
                {!grande && (
                  <div style={{ marginTop: 8, paddingTop: 18, borderTop: '1px solid rgba(15,35,64,0.08)', marginBottom: 12 }}>{actividad}</div>
                )}
                </div>
                {/* Ficha grande: columna propia (con su propio scroll) para Información y Actividad. */}
                {grande && (
                  <aside className="ep-ficha-rail" aria-label="Información y actividad de la tarea" style={{ width: 380, flexShrink: 0, borderLeft: '1px solid rgba(15,35,64,0.08)', background: '#FBFAF6', overflowY: 'auto', padding: '18px 22px 20px' }}>
                    {actividad}
                  </aside>
                )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '13px 26px', borderTop: '1px solid rgba(15,35,64,0.08)', flexWrap: 'wrap', flexShrink: 0, background: '#fff' }}>
                  <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)' }}>Todo se guarda solo ✓</span>
                  <span style={{ flex: 1 }} />
                  {/* Comenzar ahora: arranca el cronómetro ligado a esta tarea AQUÍ (widget de foco).
                      Es la misma sesión que /tiempo (estado compartido); el tiempo se registra en la tarea. */}
                  <button onClick={() => { if (focus.begin({ name: t.t, epicaId: ep.id, taskId: t.id!, dur: estMinOf(t) })) opts.onClose() }}
                    title="Empezar ahora con cronómetro (la misma sesión que en Tiempo; el tiempo se registra en esta tarea)"
                    style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 7, borderRadius: 11, padding: '11px 18px', fontSize: 13, fontWeight: 800, border: '1px solid rgba(194,147,58,0.45)', background: 'rgba(194,147,58,0.12)', color: '#8a5a12' }}>▶ Comenzar</button>
                  {/* Marcar terminada (o reabrir) — acción principal, siempre a la vista */}
                  {(() => {
                    const done = t.status === 'Terminada'
                    return (
                      <button onClick={() => setTaskStatus(ep, i, done ? (t.planPrev || 'En curso') : 'Terminada')}
                        title={done ? 'Reabrir la actividad' : 'Marcar la actividad como terminada'}
                        style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 7, borderRadius: 11, padding: '11px 20px', fontSize: 13, fontWeight: 800,
                          border: done ? '1px solid rgba(46,90,158,0.4)' : 'none',
                          background: done ? 'rgba(46,90,158,0.10)' : 'linear-gradient(135deg,#3E8E8E,#2E6E6E)',
                          color: done ? '#2E5A9E' : '#fff' }}>
                        {done
                          ? <>↩ Reabrir</>
                          : <><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg> Terminar</>}
                      </button>
                    )
                  })()}
                  {t.plan === today && t.status !== 'Terminada' && (
                    <button onClick={() => setTaskPlan(ep, i, '')} title="Quitar esta tarea del plan de hoy (no la borra ni la termina)" style={{ cursor: 'pointer', border: '1px solid rgba(176,82,46,0.3)', background: 'rgba(176,82,46,0.06)', color: '#B0522E', borderRadius: 11, padding: '11px 16px', fontSize: 13, fontWeight: 700 }}>Quitar de hoy</button>
                  )}
                  <button onClick={() => opts.onClose()} style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', borderRadius: 11, padding: '11px 18px', fontSize: 13, fontWeight: 700, color: 'rgba(20,35,61,0.6)' }}>Cerrar</button>
                  <button onClick={openEditFromView} title="Editor completo: repetición, resumen y más campos avanzados" style={{ ...goldBtn, display: 'inline-flex', alignItems: 'center', gap: 7, padding: '11px 22px' }}><PencilIcon /> Editar</button>
                </div>
            </div>
    )
    return opts.docked ? card : (
      <div onClick={opts.onClose} style={{ position: 'fixed', inset: 0, zIndex: 82, background: grande ? 'rgba(10,22,42,0.5)' : 'rgba(10,22,42,0.28)', backdropFilter: grande ? 'blur(3px)' : 'none', display: 'flex', alignItems: 'center', justifyContent: grande ? 'center' : 'flex-end', padding: grande ? '20px' : 0, overflow: 'auto' }}>
        {card}
      </div>
    )
  }

  // Vista MAESTRO/DETALLE: lista de tareas a la izquierda; al picar una, su detalle
  // completo editable al centro (SIN popup) reusando renderTaskDetail acoplado.
  const renderMasterDetail = (rows: { e: Epica; t: EpicaTask; i: number }[], opts?: { order?: boolean; sort?: SortSpec; onSortKey?: (key: string) => void }) => {
    // En el Enfoque (opts.order) el modo por defecto ("Manual") ORDENA por "con qué empiezo"
    // (planOrder) y cada fila deja teclear su número + su tiempo, sin abrir — pero si eliges otro
    // criterio en "Ordenar por" (Fecha/Prioridad/…), se ordena por ESE en vez de planOrder. En el
    // backlog no hay modo manual: siempre respeta el criterio elegido (opts.sort).
    const orderable = !!opts?.order
    const sort = opts?.sort
    const useManualOrder = orderable && (!sort || sort.key === 'manual')
    const ordRows = useManualOrder
      ? [...rows].sort((a, b) => ((a.t.status === 'Terminada' ? 1 : 0) - (b.t.status === 'Terminada' ? 1 : 0)) || ((a.t.planOrder ?? 1e9) - (b.t.planOrder ?? 1e9)))
      : sort ? sortRows(rows, sort) : rows
    const valid = mdSel && rows.some(x => x.e.id === mdSel.eId && x.t.id === mdSel.tid) ? mdSel : (rows[0] ? { eId: rows[0].e.id, tid: rows[0].t.id! } : null)
    // Selección múltiple (estado PROPIO mdMultiSel) para mover varias a un día de una. Se acota a
    // las filas VISIBLES: nunca mueve algo fuera del filtro actual.
    const keys = rows.map(x => planKey(x.e.id, x.t))
    const selRows = rows.filter(x => mdMultiSel.has(planKey(x.e.id, x.t)))
    const selCount = selRows.length
    const allSel = keys.length > 0 && selCount === keys.length
    const toggleOne = (k: string) => setMdMultiSel(prev => { const n = new Set(prev); if (n.has(k)) n.delete(k); else n.add(k); return n })
    const toggleAll = () => setMdMultiSel(prev => { const n = new Set(prev); if (allSel) keys.forEach(k => n.delete(k)); else keys.forEach(k => n.add(k)); return n })
    const doMove = (dayISO: string) => {
      if (selRows.length === 0) return
      if (!dayISO) {
        // Igual que setTaskPlan(…, ''), pero un solo patch por épica (si no, sólo quedaba la última).
        patchTasksByEpic(selRows, t => { delete t.plan; delete t.planOrder; applyPlanStatus(t, '') })
        setMdMultiSel(new Set()); showToast(`Quité ${selRows.length} del calendario`); return
      }
      const n = moveTasksTo(selRows.map(x => ({ e: x.e, i: x.i })), dayISO)
      setMdMultiSel(new Set())
      if (n) showToast(`Moví ${n} ${n === 1 ? 'tarea' : 'tareas'} a ${relLong(dayISO).toLowerCase()}`)
    }
    return (
      <div className="ep-md" style={{ display: 'flex', width: '100%', gap: 14, alignItems: 'stretch', minHeight: 420 }}>
        <div className="ep-md-list" style={{ flex: '0 0 320px', maxWidth: 360, maxHeight: 'calc(100dvh - 88px)', position: 'sticky', top: 12, alignSelf: 'flex-start', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4, paddingRight: 4 }}>
          <div style={{ position: 'sticky', top: 0, zIndex: 1, background: 'linear-gradient(#F6F1E7, #F6F1E7 70%, rgba(246,241,231,0))', padding: '1px 2px 6px', display: 'flex', alignItems: 'center', gap: 7 }}>
            {rows.length > 0 && <button onClick={toggleAll} title={allSel ? 'Quitar selección' : 'Seleccionar todas'} style={{ cursor: 'pointer', border: 'none', background: 'transparent', padding: 0, display: 'flex' }}><span style={{ height: 16, width: 16, borderRadius: 4, border: allSel ? 'none' : '1.5px solid rgba(15,35,64,0.28)', background: allSel ? '#10233F' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>{allSel && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}</span></button>}
            <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>{selCount > 0 ? `${selCount} de ${rows.length}` : `${rows.length} tarea${rows.length === 1 ? '' : 's'}`}</span>
          </div>
          {/* Ordenar (no filtrar) lo que se está viendo — mismos criterios que el backlog. En el
              Enfoque incluye "Manual" (el orden de "con qué empiezo" + tocar para renumerar). */}
          {sort && opts?.onSortKey && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', marginBottom: 4 }}>
              {(orderable ? [['manual', 'Manual'], ...SORT_KEYS] : SORT_KEYS).map(([key, label]) => {
                const on = sort.key === key
                return (
                  <button key={key} onClick={() => opts.onSortKey!(key)} aria-pressed={on} style={{ cursor: 'pointer', borderRadius: 99, padding: '3px 9px', font: '700 10.5px var(--font-ui)', border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.14)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.6)' }}>{label}{on && key !== 'manual' ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</button>
                )
              })}
            </div>
          )}
          {/* "Ordenar tocando": numerar las tareas en el orden que las tocas (sin arrastrar) — sólo
              tiene sentido en modo Manual (si hay un criterio activo, el orden ya lo decide ese). */}
          {useManualOrder && rows.length > 1 && selCount === 0 && (
            orderTapMode ? (
              <div className="animate-fade" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', background: 'rgba(194,147,58,0.12)', border: '1px solid rgba(194,147,58,0.45)', borderRadius: 11, padding: '8px 10px', marginBottom: 4 }}>
                <span style={{ font: '800 11px var(--font-ui)', color: '#A87A2C' }}>👆 Tócalas en orden</span>
                <span style={{ font: '700 10.5px var(--font-ui)', color: 'rgba(20,35,61,0.6)' }}>{orderSeq.length}</span>
                <span style={{ flex: 1 }} />
                {orderSeq.length > 0 && <button onClick={() => setOrderSeq([])} style={{ cursor: 'pointer', borderRadius: 7, padding: '4px 9px', font: '700 10.5px var(--font-ui)', border: '1px solid rgba(15,35,64,0.16)', background: '#fff', color: 'rgba(20,35,61,0.6)' }}>Reiniciar</button>}
                <button onClick={cancelTapOrder} style={{ cursor: 'pointer', borderRadius: 7, padding: '4px 9px', font: '700 10.5px var(--font-ui)', border: '1px solid rgba(15,35,64,0.16)', background: '#fff', color: 'rgba(20,35,61,0.6)' }}>Cancelar</button>
                <button onClick={() => commitTapOrder(ordRows)} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 11px', font: '800 11px var(--font-ui)', border: 'none', background: '#10233F', color: '#fff' }}>✓ Listo</button>
              </div>
            ) : (
              <button onClick={startTapOrder} title="Toca las tareas en el orden que las harás y se numeran solas" style={{ alignSelf: 'flex-start', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 99, padding: '4px 11px', marginBottom: 4, font: '800 11px var(--font-ui)', border: '1px solid rgba(194,147,58,0.5)', background: 'rgba(194,147,58,0.12)', color: '#A87A2C' }}>👆 Ordenar tocando</button>
            )
          )}
          {/* Barra flotante de acción: mover las seleccionadas a un día/fecha */}
          {selCount > 0 && (
            <div style={{ position: 'sticky', top: 24, zIndex: 3, background: '#10233F', color: '#fff', borderRadius: 11, padding: '9px 11px', marginBottom: 4, display: 'flex', flexDirection: 'column', gap: 8, boxShadow: '0 12px 26px -14px rgba(15,35,64,0.75)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ font: '800 12px var(--font-ui)' }}>{selCount} seleccionada{selCount === 1 ? '' : 's'}</span>
                <span style={{ flex: 1 }} />
                <button onClick={() => setMdMultiSel(new Set())} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(255,255,255,0.7)', fontSize: 11.5, fontWeight: 700 }}>Limpiar</button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.6)', fontWeight: 700 }}>Mover a:</span>
                {([['Hoy', today], ['Mañana', addDays(today, 1)]] as [string, string][]).map(([lbl, d]) => (
                  <button key={lbl} onClick={() => doMove(d)} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 11px', font: '700 11.5px var(--font-ui)', border: 'none', background: 'rgba(255,255,255,0.16)', color: '#fff' }}>{lbl}</button>
                ))}
                <input type="date" onChange={e => { if (e.target.value) doMove(e.target.value) }} title="Otra fecha" aria-label="Mover a otra fecha" style={{ cursor: 'pointer', borderRadius: 8, padding: '4px 7px', fontSize: 11.5, fontWeight: 700, border: 'none', background: '#fff', color: '#10233F', outline: 'none' }} />
                <button onClick={() => doMove('')} title="Quitar del calendario" style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 11px', font: '700 11.5px var(--font-ui)', border: '1px solid rgba(255,255,255,0.3)', background: 'transparent', color: 'rgba(255,255,255,0.85)' }}>Sin fecha</button>
              </div>
            </div>
          )}
          {/* Rutinas diarias como grupo ARRIBA de la lista (toggle 🔁 en la barra de arriba). */}
          {detShowRoutines && (() => {
            const rDay = mdDay || today
            const rMon = mondayISO(rDay)
            const rDi = (new Date(rDay + 'T00:00:00').getDay() + 6) % 7
            const routines = activeEpics.flatMap(e => (e.routines || []).map((r, ri) => ({ e, r, ri })))
            if (routines.length === 0) return <div style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.45)', padding: '2px 4px 8px' }}>Sin rutinas diarias. Agrégalas en una épica.</div>
            const doneN = routines.filter(({ r }) => getRoutineWeek(r, rMon)[rDi]).length
            return (
              <div style={{ marginBottom: 6, paddingBottom: 8, borderBottom: '1px solid rgba(15,35,64,0.08)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 2px 2px', font: '700 9px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: '#5F5596' }}>🔁 Rutinas · {mdDay ? cap(new Date(rDay + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric' }).replace('.', '')) : 'hoy'} <span style={{ color: 'rgba(95,85,150,0.7)', fontWeight: 800 }}>{doneN}/{routines.length}</span></div>
                {routines.map(({ e, r, ri }) => {
                  const on = getRoutineWeek(r, rMon)[rDi]
                  return (
                    <div key={'r' + e.id + ':' + ri} style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', borderRadius: 10, padding: '7px 9px', border: `1px solid ${on ? 'rgba(122,111,176,0.4)' : 'rgba(15,35,64,0.10)'}`, background: on ? 'rgba(122,111,176,0.10)' : 'rgba(255,255,255,0.6)', borderLeft: `3px solid ${e.color}` }}>
                      <button onClick={() => toggleRoutineWeekDay(e, ri, rMon, rDi)} title={on ? 'Marcar sin hacer' : 'Marcar hecha'} style={{ flexShrink: 0, height: 18, width: 18, borderRadius: 5, cursor: 'pointer', border: on ? 'none' : '1.5px solid rgba(15,35,64,0.25)', background: on ? e.color : '#fff', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{on && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}</button>
                      <button onClick={() => setRoutineStat({ eId: e.id, ri })} title="Ver racha y estadísticas" style={{ flex: '1 1 auto', minWidth: 0, textAlign: 'left', border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, fontSize: 12.5, fontWeight: 600, color: on ? '#5F5596' : '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.t}</button>
                      <span title="Rutina diaria" style={{ flexShrink: 0, fontSize: 9, fontWeight: 700, color: 'rgba(20,35,61,0.35)' }}>🔁</span>
                      {/* Tiempo dedicado (de tu registro en Tiempo, por nombre) + estimado editable por rutina */}
                      <div style={{ flexBasis: '100%', display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', paddingLeft: 26 }}>
                        {(() => { const ded = focus.minByNameOn(r.t, rDay); const est = r.estMin || 0; return (
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: ded > 0 ? '#2E6E6E' : 'rgba(20,35,61,0.45)' }}>⏱ {ded > 0 ? fmtEst(ded) : '0m'}{est > 0 ? ` de ~${fmtEst(est)}` : ''} <span style={{ fontWeight: 600, color: 'rgba(20,35,61,0.4)' }}>{mdDay ? 'ese día' : 'hoy'}</span></span>
                        ) })()}
                        {renderEstControl(`routine:${e.id}:${ri}`, r.estMin, 0, m => setRoutineEstMin(e, ri, m), true)}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })()}
          {rows.length === 0 && <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)', padding: '14px 6px' }}>Nada coincide con los filtros.</div>}
          {ordRows.map(({ e, t, i }, pos) => {
            const k = planKey(e.id, t)
            const on = !!valid && valid.eId === e.id && valid.tid === t.id
            const sel = mdMultiSel.has(k)
            const done = t.status === 'Terminada'; const ps = prioStyle(t.priority); const ts = taskStyle(t.status)
            const estDay = mdDay || t.plan || ''
            const editingChip = estEditKey === k || waitEditKey === k
            return (
              <div key={k} style={{ position: 'relative', flexShrink: 0, display: 'flex', alignItems: 'stretch', borderRadius: 10, border: on ? '1.5px solid #10233F' : sel ? '1.5px solid #C2933A' : '1px solid rgba(15,35,64,0.10)', background: sel ? 'rgba(194,147,58,0.08)' : on ? '#fff' : 'rgba(255,255,255,0.6)', borderLeft: `3px solid ${done ? '#2E6E6E' : t.status === 'Esperando' ? '#C2933A' : ps.accent}`, overflow: editingChip ? 'visible' : 'hidden', boxShadow: on ? '0 6px 16px -12px rgba(15,35,64,0.5)' : 'none' }}>
                <button onClick={() => toggleOne(k)} aria-label={sel ? 'Quitar de la selección' : 'Seleccionar tarea'} title="Seleccionar (para mover varias de una)" style={{ flexShrink: 0, width: 30, cursor: 'pointer', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ height: 18, width: 18, borderRadius: 5, border: sel ? 'none' : '1.5px solid rgba(15,35,64,0.28)', background: sel ? '#C2933A' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>{sel && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}</span>
                </button>
                {useManualOrder && <span style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', paddingRight: 4 }}>{orderNum(k, pos, orderTapMode && !done, false)}</span>}
                <button onClick={() => { if (useManualOrder && orderTapMode) orderTapToggle(k); else setMdSel({ eId: e.id, tid: t.id! }) }} style={{ flex: 1, minWidth: 0, textAlign: 'left', cursor: 'pointer', border: 'none', background: 'transparent', padding: '8px 4px 8px 2px' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: done ? 'rgba(20,35,61,0.5)' : '#16365F', textDecoration: done ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: e.color }} />{e.name}</span>
                    {t.featureId && (() => { const feat = (e.features || []).find(f => f.id === t.featureId); return feat ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, color: feat.color || '#5B6B86' }}><span style={{ width: 6, height: 6, borderRadius: 99, background: feat.color || '#5B6B86' }} />{feat.t}</span> : null })()}
                    <span style={{ font: '700 9px var(--font-ui)', color: ts.c, background: ts.bg, borderRadius: 99, padding: '1px 7px' }}>{ts.label}</span>
                    {t.plan && <span style={{ font: '700 9px var(--font-ui)', color: '#2E5A9E' }}>📅 {fmtDue(t.plan)}</span>}
                    {taskDays(t).length > 1 && <span title={`En ${taskDays(t).length} días`} style={{ font: '700 9px var(--font-ui)', color: '#7A6FB0' }}>🗓{taskDays(t).length}</span>}
                  </div>
                </button>
                <span style={{ flexShrink: 0, display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, justifyContent: 'center', paddingRight: 8 }}>{rowTimeChip(k, e, i, t, estDay, 'right')}{rowWaitChip(k, e, i, t, 'right')}</span>
              </div>
            )
          })}
        </div>
        <div className="ep-md-detail" style={{ flex: 1, minWidth: 0 }}>
          {valid
            ? renderTaskDetail(valid, { onClose: () => setMdSel(null), docked: true })
            : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: 420, borderRadius: 14, border: '1px dashed rgba(15,35,64,0.14)', color: 'rgba(20,35,61,0.45)', fontSize: 13 }}>Elige una tarea de la izquierda para ver y editar su detalle.</div>}
        </div>
      </div>
    )
  }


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

        {/* OVERVIEW */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginBottom: 26 }}>
          {overview.map((t, i) => (
            <div key={i} className="glass" style={{ borderRadius: 15, padding: '15px 17px' }}>
              <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.18em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>{t.label}</div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, marginTop: 9 }}>
                <span className="serif" style={{ fontWeight: 600, fontSize: 34, lineHeight: .9, color: '#10233F' }}>{t.value}</span>
                <span style={{ fontSize: 11, fontWeight: 600, color: t.hintColor }}>{t.hint}</span>
              </div>
            </div>
          ))}
        </div>

        {/* PRÓXIMOS VENCIMIENTOS */}
        {vencimientos.length > 0 && (
          <div className="glass" style={{ borderRadius: 16, padding: '15px 17px', marginBottom: 26 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 10 }}>
              <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>Próximos vencimientos</span>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {([['#B0522E', 'Vencida'], ['#C2410C', 'Esta semana'], ['#A87A2C', '≤3 sem'], ['#6F7F3E', 'Este mes'], ['#2E6E6E', 'Al día']] as const).map(([c, l]) => (
                  <span key={l} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'rgba(20,35,61,0.5)' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: c }} />{l}</span>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {vencimientos.slice(0, 8).map((v, i) => {
                const dt = dueTone(v.due, false)
                return (
                  <div key={i} {...clickable(() => setFeaturedId(v.id), `${v.epica}: ${v.task}`)} className="ep-venc-row" style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '8px 2px', borderBottom: '1px solid rgba(15,35,64,0.06)', cursor: 'pointer', fontSize: 13 }}>
                    <span style={{ width: 9, height: 9, borderRadius: 99, flexShrink: 0, background: dt.c }} />
                    <span className="ep-venc-epica" style={{ width: 150, flexShrink: 0, fontWeight: 600, color: '#16365F', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{v.epica}</span>
                    <span className="ep-venc-task" style={{ flex: 1, minWidth: 0, color: 'rgba(20,35,61,0.6)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{v.task}</span>
                    <span className="ep-venc-date" style={{ flexShrink: 0, fontWeight: 700, color: dt.c }}>{v.dl < 0 ? `Vencida · ${fmtDue(v.due)}` : v.dl === 0 ? 'Hoy' : `En ${v.dl} d · ${fmtDue(v.due)}`}</span>
                  </div>
                )
              })}
            </div>
            {vencimientos.length > 8 && (
              // Antes era un texto muerto: ahora lleva al backlog ordenado por entrega.
              <button
                onClick={() => {
                  setBacklogOpen(true); setBacklogSort({ key: 'due', dir: 'asc' })
                  setBacklogFEpica('todas'); setBacklogFStatus('todas'); setBacklogFPrio('todas'); setBacklogQ('')
                  requestAnimationFrame(() => document.getElementById('backlog')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
                }}
                style={{ marginTop: 9, cursor: 'pointer', border: 'none', background: 'transparent', padding: 0, fontSize: 12, fontWeight: 700, color: '#A87A2C', textDecoration: 'underline' }}>
                Ver las {vencimientos.length - 8} restantes en el backlog →
              </button>
            )}
          </div>
        )}

        {/* SELECTOR DE ÉPICA — elige el frente a ver (justo arriba de la destacada) */}
        <div id="elige-epica" style={{ marginBottom: 22, scrollMarginTop: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 9, flexWrap: 'wrap' }}>
            <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>Elige una épica</div>
            <button onClick={openNew} style={{ cursor: 'pointer', border: '1px dashed rgba(15,35,64,0.22)', background: 'transparent', borderRadius: 10, padding: '6px 12px', fontSize: 11.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>+ Nueva épica</button>
          </div>

          {/* FILTRO GLOBAL POR FECHA — filtra TODAS las épicas por día o semana (por fecha "Hacer") */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', margin: '0 0 12px' }}>
            <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>📅 Ver</span>
            {(() => {
              const m0 = mondayISO(today)
              const chip = (label: string, active: boolean, onClick: () => void) => (
                <button onClick={onClick} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, border: active ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: active ? '#10233F' : '#fff', color: active ? '#fff' : 'rgba(20,35,61,0.6)' }}>{label}</button>
              )
              return (
                <>
                  {chip('Todas', !epicDay, () => setEpicDay(''))}
                  {chip('Hoy', epicDay === today && epicSpan === 'dia', () => { setEpicDay(today); setEpicSpan('dia') })}
                  {chip('Mañana', epicDay === addDays(today, 1) && epicSpan === 'dia', () => { setEpicDay(addDays(today, 1)); setEpicSpan('dia') })}
                  {chip('Esta semana', !!epicDay && epicSpan === 'semana' && mondayISO(epicDay) === m0, () => { setEpicDay(today); setEpicSpan('semana') })}
                  {chip('Próxima semana', !!epicDay && epicSpan === 'semana' && mondayISO(epicDay) === addDays(m0, 7), () => { setEpicDay(addDays(today, 7)); setEpicSpan('semana') })}
                  <input type="date" value={epicDay} onChange={e => setEpicDay(e.target.value)} title="Elegir un día"
                    style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 7px', fontSize: 11.5, fontWeight: 600, color: epicDay ? '#A87A2C' : 'rgba(20,35,61,0.5)', background: '#fff', outline: 'none' }} />
                  {epicDay && (
                    <span role="group" aria-label="Alcance" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 8, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)' }}>
                      {(['dia', 'semana'] as const).map(s => (
                        <button key={s} onClick={() => setEpicSpan(s)} style={{ cursor: 'pointer', border: 'none', borderRadius: 6, padding: '4px 9px', font: '700 10.5px var(--font-ui)', background: epicSpan === s ? '#C2933A' : 'transparent', color: epicSpan === s ? '#fff' : 'rgba(20,35,61,0.55)' }}>{s === 'dia' ? 'Día' : 'Semana'}</button>
                      ))}
                    </span>
                  )}
                  {epicDay && (() => {
                    const total = activeEpics.reduce((n, e) => n + scopedPend(e), 0)
                    const lbl = epicSpan === 'semana' ? weekRangeLabel(mondayISO(epicDay)) : cap(new Date(epicDay + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''))
                    return <span style={{ fontSize: 11.5, fontWeight: 700, color: '#A87A2C' }}>{lbl} · {total} {total === 1 ? 'tarea' : 'tareas'}</span>
                  })()}
                  {epicDay && <button onClick={() => setEpicDay('')} title="Quitar filtro" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 12, fontWeight: 800 }}>✕</button>}
                </>
              )
            })()}
          </div>

          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
            {visibleEpics.map(e => {
              const on = !!featured && e.id === featured.id
              const pend = epicDay ? scopedPend(e) : pendCount(e)   // conteo dentro del alcance cuando el filtro está activo
              return (
                <button key={e.id} onClick={() => setFeaturedId(e.id)} title={epicDay ? `${e.name} · ${pend} en el rango` : e.name} style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', borderRadius: 12, padding: '9px 14px', fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', border: on ? `1.5px solid ${e.color}` : '1px solid rgba(15,35,64,0.12)', background: on ? '#fff' : 'rgba(255,255,255,0.55)', color: on ? '#10233F' : 'rgba(20,35,61,0.6)', boxShadow: on ? '0 6px 16px -10px rgba(15,35,64,0.5)' : 'none', opacity: epicDay && pend === 0 && !on ? 0.45 : 1 }}>
                  <span style={{ width: 9, height: 9, borderRadius: 99, background: e.color, flexShrink: 0 }} />
                  {e.name}
                  {pend > 0 && <span style={{ fontSize: 11, fontWeight: 700, color: on ? e.color : 'rgba(20,35,61,0.4)' }}>{pend}</span>}
                </button>
              )
            })}
          </div>
        </div>

        {/* DESTACADA */}
        <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.20em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 10 }}>Épica destacada</div>
        <div className="ep-pop" style={{ background: '#fff', border: '1px solid rgba(15,35,64,0.10)', borderRadius: 20, boxShadow: '0 24px 50px -34px rgba(15,35,64,0.5)', overflow: 'hidden', marginBottom: 34 }}>
          <div style={{ height: 4, background: featured.color }} />
          {editing && editInline && editing.id === featured.id ? renderEditor(true) : (
          <div style={{ display: 'flex', flexWrap: 'wrap' }}>
            {/* LEFT */}
            <div className="ep-featured-panel" style={{ flex: '1 1 360px', minWidth: 300, padding: '26px 28px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
                <span style={{ height: 11, width: 11, borderRadius: 99, background: featured.color }} />
                <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>Épica</span>
                <span style={{ fontSize: 10.5, fontWeight: 700, padding: '4px 10px', borderRadius: 99, background: fSt.bg, color: fSt.color }}>{featured.status}</span>
                {featured.categoria && <span style={{ fontSize: 10.5, fontWeight: 700, padding: '4px 10px', borderRadius: 99, background: 'rgba(15,35,64,0.06)', color: 'rgba(20,35,61,0.6)' }}>{featured.categoria}</span>}
                {featured.archived && <span style={{ fontSize: 10.5, fontWeight: 700, padding: '4px 10px', borderRadius: 99, background: 'rgba(20,35,61,0.08)', color: 'rgba(20,35,61,0.5)' }}>Archivada</span>}
                <button onClick={() => openEdit(featured.id, true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', border: '1px solid rgba(194,147,58,0.35)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 9, padding: '5px 10px', fontSize: 11, fontWeight: 700 }}><PencilIcon /> Editar</button>
                <button onClick={() => toggleArchive(featured)} style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: 'rgba(20,35,61,0.55)', borderRadius: 9, padding: '5px 10px', fontSize: 11, fontWeight: 700 }}>{featured.archived ? 'Desarchivar' : 'Archivar'}</button>
                {sinPasoFeatured.length > 0 && (<>
                  <SiguientePasoStyles />
                  <button type="button" className="sp-tap" onClick={() => irAPaso(sinPasoFeatured[0])}
                    title={`Plan sin acción: toca para darle su primer paso a «${sinPasoFeatured[0].ini.nombre}»`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 28, cursor: 'pointer', border: '1px dashed rgba(194,147,58,0.55)', background: 'rgba(194,147,58,0.08)', color: '#A87A2C', borderRadius: 99, padding: '4px 11px', font: '700 11px var(--font-ui)' }}>
                    <MarcaSinPaso />
                    {sinPasoFeatured.length} {sinPasoFeatured.length === 1 ? 'iniciativa' : 'iniciativas'} sin siguiente paso
                  </button>
                </>)}
              </div>
              <h1 className="serif ep-featured-title" style={{ fontWeight: 600, fontSize: 46, lineHeight: 1, margin: '0 0 8px', color: '#10233F' }}>{featured.name}</h1>
              {featured.description && <div className="ep-note" style={{ fontSize: 13.5, lineHeight: 1.5, color: 'rgba(20,35,61,0.6)', margin: '0 0 22px', maxWidth: 440 }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(featured.description) }} />}

              {/* Presupuesto semanal de horas: invertido esta semana (bitácora) vs meta editable. */}
              {(() => {
                const goalH = budgetOf(featured)
                const invMin = investedThisWeek(featured)
                const invH = invMin / 60
                const pct = goalH > 0 ? Math.min(100, (invH / goalH) * 100) : 0
                const over = goalH > 0 && invH > goalH
                const hmm = (m: number) => m >= 60 ? `${Math.round(m / 60 * 10) / 10}h` : `${m}m`
                // Tendencia: últimas 8 semanas de tiempo REAL invertido (histórico, de la bitácora).
                // La meta sólo se conoce HOY — se dibuja como referencia constante, no "la meta de
                // entonces" (eso no se guarda; no hay de dónde sacarlo).
                const weekMons = Array.from({ length: 8 }, (_, i) => mondayISO(addDays(today, -7 * (7 - i))))
                const trend = weekMons.map(mon => {
                  const sun = addDays(mon, 6)
                  const min = (featured.tasks || []).reduce((s, t) => s + (t.progressLog || []).reduce((a, l) => a + ((l.d >= mon && l.d <= sun && typeof (l as { min?: number }).min === 'number') ? (l as { min?: number }).min! : 0), 0), 0)
                  return { mon, h: min / 60 }
                })
                const maxH = Math.max(goalH, ...trend.map(w => w.h), 1)
                const hasTrend = trend.some(w => w.h > 0)
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, margin: '0 0 20px', padding: '11px 14px', borderRadius: 13, background: '#FBFAF6', border: '1px solid rgba(15,35,64,0.08)', maxWidth: 440 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 160 }}>
                        <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>Esta semana</span>
                        <span style={{ fontSize: 13, fontWeight: 700, color: over ? '#B0522E' : '#16365F' }}>{hmm(invMin)}{goalH > 0 ? <span style={{ color: 'rgba(20,35,61,0.5)', fontWeight: 600 }}> de {goalH}h</span> : ''}</span>
                        {goalH > 0 && <span style={{ height: 6, borderRadius: 99, background: 'rgba(15,35,64,0.1)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${Math.max(3, pct)}%`, height: '100%', background: over ? '#B0522E' : featured.color }} /></span>}
                      </div>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'rgba(20,35,61,0.55)' }}>Meta h/sem
                        <input type="number" min={0} max={80} value={goalH || ''} placeholder="—" onChange={ev => setEpicBudget(featured.id, Math.max(0, Number(ev.target.value) || 0))} style={{ width: 56, border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '5px 8px', fontSize: 12.5, fontWeight: 700, color: '#16365F', outline: 'none' }} />
                      </label>
                    </div>
                    {hasTrend && (
                      <div style={{ borderTop: '1px solid rgba(15,35,64,0.08)', paddingTop: 9 }}>
                        <span style={{ font: '700 9px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>últimas 8 semanas</span>
                        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, marginTop: 6, height: 40, position: 'relative' }}>
                          {goalH > 0 && <div title={`meta actual: ${goalH}h/sem`} style={{ position: 'absolute', left: 0, right: 0, bottom: `${Math.min(100, (goalH / maxH) * 100)}%`, borderTop: '1px dashed rgba(20,35,61,0.3)' }} />}
                          {trend.map((w, i) => (
                            <div key={w.mon} title={`semana del ${fmtDue(w.mon)} · ${hmm(Math.round(w.h * 60))}`} style={{ flex: 1, height: `${Math.max(2, (w.h / maxH) * 100)}%`, borderRadius: '3px 3px 0 0', background: i === trend.length - 1 ? featured.color : hexA(featured.color, 0.35) }} />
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
                      <div key={f.id} style={{ borderRadius: 12, background: on ? hexA(fc, 0.1) : 'rgba(15,35,64,0.02)', border: on ? `1.5px solid ${fc}` : '1px solid rgba(15,35,64,0.08)', overflow: 'hidden' }}>
                        <button type="button" onClick={pickFeature} title="Filtrar las tareas de abajo por este Feature"
                          style={{ width: '100%', textAlign: 'left', cursor: 'pointer', border: 'none', background: 'transparent', padding: '10px 12px 7px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                            <span style={{ height: 8, width: 8, borderRadius: 99, background: fc, flexShrink: 0 }} />
                            <span style={{ font: '700 11.5px var(--font-ui)', color: '#16365F', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.t}</span>
                            {inis.length > 0 && (
                              <span role="button" tabIndex={0} aria-expanded={iniOpen} title={iniOpen ? 'Ocultar iniciativas' : 'Ver iniciativas'}
                                onClick={ev => { ev.stopPropagation(); setIniOpenFeatureId(iniOpen ? null : f.id) }}
                                onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.stopPropagation(); ev.preventDefault(); setIniOpenFeatureId(iniOpen ? null : f.id) } }}
                                style={{ flexShrink: 0, cursor: 'pointer', fontSize: 9.5, fontWeight: 800, color: 'rgba(20,35,61,0.5)', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                                {inis.length}
                                <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ transform: iniOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><path d="m6 9 6 6 6-6" /></svg>
                              </span>
                            )}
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
                      <aside style={{ flex: '0 0 260px', minWidth: 240, position: 'sticky', top: 0, maxHeight: 'calc(100vh - 190px)', overflowY: 'auto', background: '#fff', border: '1px solid rgba(15,35,64,0.09)', borderRadius: 14, padding: 10 }}>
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

              {fStateCounts.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 18 }}>
                  {fStateCounts.map(({ s, n }) => {
                    const ts = taskStyle(s)
                    return <span key={s} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 99, padding: '5px 10px', background: ts.bg, color: ts.c, fontSize: 11.5, fontWeight: 600 }}><span style={{ height: 6, width: 6, borderRadius: 99, background: ts.c }} />{ts.label} <b>{n}</b></span>
                  })}
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{fDone} / {fTotal} tareas terminadas</span>
                <span style={{ fontSize: 12, fontWeight: 800, color: '#10233F' }}>{fPct}%</span>
              </div>
              <div style={{ height: 9, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden', marginBottom: 22 }}>
                <div style={{ width: `${fPct}%`, height: '100%', background: featured.color, transition: 'width .4s' }} />
              </div>

              {featured.source_table && (
                <div style={{ border: '1px solid rgba(62,142,142,0.28)', background: 'rgba(62,142,142,0.06)', borderRadius: 12, padding: '11px 13px', marginBottom: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="ep-live" style={{ height: 8, width: 8, borderRadius: 99, background: '#3E8E8E' }} />
                    <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.16em', textTransform: 'uppercase', color: '#2E6E6E' }}>Fuente de datos</span>
                    {featured.source_sync && <span style={{ marginLeft: 'auto', fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>sync {featured.source_sync}</span>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 9 }}>
                    <DbIcon stroke="#2E6E6E" />
                    <span style={{ fontFamily: 'ui-monospace,SFMono-Regular,Menlo,monospace', fontSize: 12.5, fontWeight: 600, color: '#16365F' }}>{featured.source_table}</span>
                    <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>· {featured.links.length} conexiones</span>
                  </div>
                </div>
              )}

              <a href={safeUrl(primaryDash(featured))} target={safeUrl(primaryDash(featured)).startsWith('http') ? '_blank' : undefined} rel="noreferrer" style={{ ...goldBtn, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 13, fontSize: 13.5 }}>
                Abrir dashboard <ArrowIcon />
              </a>
              {featured.links.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 11 }}>
                  {featured.links.map((ln, i) => {
                    const c = typeColor(ln.type); const u = safeUrl(ln.url)
                    return (
                      <a key={i} href={u} target={u.startsWith('http') ? '_blank' : undefined} rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#fff', border: `1px solid ${c}55`, borderRadius: 99, padding: '5px 11px', fontSize: 11.5, fontWeight: 600, color: '#14233D' }}>
                        <span style={{ height: 6, width: 6, borderRadius: 99, background: c }} />{ln.l || ln.type}
                        {ln.primary && <span style={{ color: '#C2933A', fontSize: 11 }}>★</span>}
                      </a>
                    )
                  })}
                </div>
              )}
            </div>

            {/* RIGHT */}
            <div className="ep-featured-panel ep-featured-right" style={{ flex: '1 1 360px', minWidth: 300, padding: '24px 26px', background: '#FBFAF6', borderLeft: '1px solid rgba(15,35,64,0.08)' }}>
              {featured.routines.length > 0 && (() => {
                const curMon = mondayISO(todayISO())
                const isCurWeek = routineWeek === curMon
                const todayIdx = isCurWeek ? (new Date(todayISO() + 'T00:00:00').getDay() + 6) % 7 : -1
                const weekArrow: CSSProperties = { cursor: 'pointer', height: 32, width: 32, borderRadius: 8, border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: '#10233F', fontSize: 15, lineHeight: 1 }
                return (
                <div style={{ marginBottom: 20 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 11, flexWrap: 'wrap' }}>
                    <RefreshIcon stroke="rgba(15,35,64,0.42)" />
                    <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>Rutinas diarias</span>
                    <span style={{ flex: 1 }} />
                    <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                      <button onClick={() => setRoutineWeek(w => addDays(w, -7))} aria-label="Semana anterior" title="Semana anterior" style={weekArrow}>‹</button>
                      <button onClick={() => setRoutineWeek(curMon)} title={isCurWeek ? 'Semana actual' : 'Volver a esta semana'} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 11px', font: '700 11px var(--font-ui)', whiteSpace: 'nowrap', border: isCurWeek ? '1px solid rgba(194,147,58,0.5)' : '1px solid rgba(15,35,64,0.12)', background: isCurWeek ? 'rgba(194,147,58,0.10)' : '#fff', color: isCurWeek ? '#A87A2C' : 'rgba(20,35,61,0.6)' }}>{isCurWeek ? 'Esta semana' : weekRangeLabel(routineWeek)}</button>
                      <button onClick={() => setRoutineWeek(w => addDays(w, 7))} aria-label="Semana siguiente" title="Semana siguiente" style={weekArrow}>›</button>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                    {featured.routines.map((r, ri) => {
                      const wk = getRoutineWeek(r, routineWeek)
                      const n = wk.filter(Boolean).length
                      const cc = n >= 5 ? '#2E6E6E' : n >= 3 ? '#A87A2C' : 'rgba(20,35,61,0.4)'
                      return (
                        <div key={ri} className="glass" style={{ borderRadius: 12, padding: '11px 12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <button onClick={() => setRoutineStat({ eId: featured.id, ri })} aria-label="Ver estadísticas de la rutina" title="Ver estadísticas de la rutina" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, minWidth: 0 }}>
                              <span style={{ fontSize: 13, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.t}</span>
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(20,35,61,0.35)" strokeWidth="2" style={{ flexShrink: 0 }}><path d="M18 20V10M12 20V4M6 20v-6" /></svg>
                            </button>
                            <span style={{ fontSize: 11, fontWeight: 800, color: cc, flexShrink: 0 }}>{n}/7</span>
                          </div>
                          <div style={{ display: 'flex', gap: 5, marginTop: 9 }}>
                            {wk.map((on, di) => (
                              <button key={di} onClick={() => toggleRoutineDay(featured, ri, di)} title={`${DAYNAMES[di]} ${dayNum(addDays(routineWeek, di))}`} style={{ flex: 1, height: 34, borderRadius: 7, border: di === todayIdx ? '1.5px solid rgba(194,147,58,0.7)' : '1px solid transparent', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1, background: on ? featured.color : 'rgba(15,35,64,0.06)', color: on ? '#fff' : 'rgba(20,35,61,0.4)' }}>
                                <span style={{ fontSize: 11, fontWeight: 700, lineHeight: 1 }}>{DAYS[di]}</span>
                                <span style={{ fontSize: 10, fontWeight: 600, lineHeight: 1, opacity: on ? 0.85 : 0.6 }}>{dayNum(addDays(routineWeek, di))}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
                )
              })()}

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 11 }}>
                <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>Tareas</span>
                <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>{pendCount(featured)} activas · {fDone} terminadas</span>
                <span style={{ flex: 1 }} />
                <button onClick={() => openTaskEdit(featured.id, null, ubicacionDeFiltro(featured.id, epicFeatureFilter, epicIniciativaFilter))} style={{ cursor: 'pointer', border: '1px solid rgba(194,147,58,0.35)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 8, padding: '5px 10px', fontSize: 11, fontWeight: 700 }}>+ Tarea</button>
              </div>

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
                  {([['todas', 'Todas'], ['planeadas', 'Planeadas'], ['sinplan', 'Sin plan'], ['vencidas', 'Vencidas'], ['alta', 'Alta'], ['estancada', '🐌 Estancadas'], ['multidia', '⧗ Varios días'], ['arrastre', '⏳ Anteriores']] as [typeof epicFilter, string][]).map(([k, label]) => {
                    const on = epicFilter === k
                    return <button key={k} onClick={() => setEpicFilter(k)} style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 600, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.55)' }}>{label}</button>
                  })}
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

              {/* TERMINADAS — colapsable, por mes */}
              {doneItems.length > 0 && (
                <div style={{ marginTop: 6 }}>
                  <button onClick={() => setShowDone(v => !v)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.08)', background: '#fff', borderRadius: 10, padding: '9px 12px', fontSize: 10.5, fontWeight: 800, letterSpacing: '.06em', color: '#2E6E6E', textTransform: 'uppercase' }}>
                    <span style={{ height: 7, width: 7, borderRadius: 99, background: '#2E6E6E' }} />
                    Terminadas <span style={{ color: 'rgba(20,35,61,0.55)' }}>{doneItems.length}</span>
                    <span style={{ flex: 1 }} />
                    <span style={{ fontSize: 12, color: 'rgba(20,35,61,0.55)', transform: showDone ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>▾</span>
                  </button>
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
                  <button onClick={() => setShowArchivedEpic(v => !v)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.08)', background: '#fff', borderRadius: 10, padding: '9px 12px', fontSize: 10.5, fontWeight: 800, letterSpacing: '.06em', color: 'rgba(20,35,61,0.55)', textTransform: 'uppercase' }}>
                    <span style={{ height: 7, width: 7, borderRadius: 99, background: 'rgba(20,35,61,0.4)' }} />
                    🗄 Archivadas <span style={{ color: 'rgba(20,35,61,0.5)' }}>{archivedItems.length}</span>
                    <span style={{ flex: 1 }} />
                    <span style={{ fontSize: 12, color: 'rgba(20,35,61,0.55)', transform: showArchivedEpic ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>▾</span>
                  </button>
                  {showArchivedEpic && (
                    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column' }}>
                      {archivedItems.map(t => renderTaskRow(t))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          )}
        </div>

        {/* LISTA */}
        {/* filtros: estado (activas/archivadas) + categoría */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 14px', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'inline-flex', background: 'rgba(15,35,64,0.05)', borderRadius: 11, padding: 3 }}>
            {([['activas', 'Activas', activeEpics.length], ['archivadas', 'Archivadas', archivedCount], ['todas', 'Todas', epics.length]] as const).map(([k, label, n]) => (
              <button key={k} onClick={() => setEstadoFilter(k)} style={{ border: 'none', cursor: 'pointer', borderRadius: 9, padding: '7px 13px', fontSize: 12.5, fontWeight: 600, background: estadoFilter === k ? '#fff' : 'transparent', color: estadoFilter === k ? '#10233F' : 'rgba(20,35,61,0.5)', boxShadow: estadoFilter === k ? '0 1px 2px rgba(15,35,64,0.1)' : 'none' }}>{label} <span style={{ opacity: .55, fontWeight: 500 }}>{n}</span></button>
            ))}
          </div>
          {Object.keys(categorias).length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, alignItems: 'center' }}>
              {([['todas', 'Todas']] as [string, string][]).concat(Object.keys(categorias).sort().map(c => [c, c] as [string, string])).map(([k, label]) => {
                const on = catFilter === k; const n = k === 'todas' ? null : categorias[k]
                return <button key={k} onClick={() => setCatFilter(k)} style={{ cursor: 'pointer', borderRadius: 99, padding: '6px 12px', fontSize: 12, fontWeight: 600, border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.14)', background: on ? '#10233F' : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.6)' }}>{label}{n != null ? ' · ' + n : ''}</button>
              })}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
          <span className="serif" style={{ fontStyle: 'italic', fontWeight: 600, fontSize: 14, color: '#B58B35' }}>{rest.length}</span>
          <h2 style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', margin: 0 }}>Todas las épicas</h2>
          {/* Calibración de estimados: cuánto sueles tardar vs lo estimado, por dificultad. */}
          {calibration.totalN >= 3 && (() => {
            const parts = ([['dificil', 'D'], ['media', 'M'], ['facil', 'F']] as const).filter(([d]) => calibration.n(d) >= 1 && calibration.factor(d) > 0)
            if (!parts.length) return null
            return (
              <span title="Real ÷ estimado sobre tus tareas terminadas. >1 = sueles tardar más." style={{ display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 99, padding: '3px 10px', background: 'rgba(194,147,58,0.10)', border: '1px solid rgba(194,147,58,0.28)' }}>
                <span style={{ font: '700 9px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: '#A87A2C' }}>Calibración</span>
                {parts.map(([d, lbl]) => { const f = calibration.factor(d); return <span key={d} style={{ fontSize: 10.5, fontWeight: 800, color: f > 1.15 ? '#B0522E' : f < 0.85 ? '#2E6E6E' : 'rgba(20,35,61,0.6)' }}>{lbl} {Math.round(f * 10) / 10}×</span> })}
              </span>
            )
          })()}
          {objetivosAll.length > 0 && <button onClick={() => setObjsOpen(true)} title="Objetivos de todas las épicas ordenados por riesgo" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: '#16365F', borderRadius: 9, padding: '6px 12px', font: '700 11.5px var(--font-ui)', whiteSpace: 'nowrap' }}>🎯 Objetivos{objetivosAll.some(o => o.days != null && o.days < 0) ? <span style={{ color: '#B0522E' }}> ●</span> : ''}</button>}
          {sinFechaTasks.length > 0 && <button onClick={() => setTriageOpen(true)} title="Tareas sin fecha (para no dejarlas pudrirse)" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: '#16365F', borderRadius: 9, padding: '6px 12px', font: '700 11.5px var(--font-ui)', whiteSpace: 'nowrap' }}>📥 Sin fecha {sinFechaTasks.length}</button>}
          <button onClick={() => setDiaryOpen(true)} title="Diario de trabajo: tus notas de avance y comentarios en orden" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: '#16365F', borderRadius: 9, padding: '6px 12px', font: '700 11.5px var(--font-ui)', whiteSpace: 'nowrap' }}>📖 Diario</button>
          <span style={{ height: 1, flex: 1, minWidth: 40, background: 'rgba(15,35,64,0.09)' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {/* Vista Lista | Tabla de las épicas */}
            <div role="group" aria-label="Vista de épicas" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 9, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)' }}>
              {([['lista', 'Lista'], ['tabla', 'Tabla']] as const).map(([v, label]) => {
                const onv = epicView === v
                return <button key={v} aria-pressed={onv} onClick={() => setEpicView(v)} style={{ cursor: 'pointer', border: 'none', borderRadius: 7, padding: '5px 11px', font: '700 11px var(--font-ui)', background: onv ? '#10233F' : 'transparent', color: onv ? '#F3EFE6' : 'rgba(20,35,61,0.55)' }}>{label}</button>
              })}
            </div>
            {epicView === 'lista' && <>
              <span style={{ width: 1, height: 14, background: 'rgba(15,35,64,0.12)' }} />
              {(['Pendientes', 'Progreso', 'Nombre'] as const).map(s => (
                <button key={s} onClick={() => setSortBy(s)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', fontSize: 11, fontWeight: 700, color: sortBy === s ? '#A87A2C' : 'rgba(20,35,61,0.4)' }}>{s}</button>
              ))}
              <span style={{ width: 1, height: 14, background: 'rgba(15,35,64,0.12)' }} />
              <button onClick={() => setCompact(v => !v)} aria-label="Compacto" title="Compacto" style={{ cursor: 'pointer', border: 'none', background: 'transparent', fontSize: 11, fontWeight: 700, color: compact ? '#A87A2C' : 'rgba(20,35,61,0.4)' }}>Compacto</button>
              <button onClick={() => setShowRowKpi(v => !v)} aria-label="Mostrar KPI" title="Mostrar KPI" style={{ cursor: 'pointer', border: 'none', background: 'transparent', fontSize: 11, fontWeight: 700, color: showRowKpi ? '#A87A2C' : 'rgba(20,35,61,0.4)' }}>KPI</button>
            </>}
          </div>
        </div>

        {epicView === 'tabla' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {renderEpicTable(visibleEpics)}
            <button onClick={openNew} style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', border: '1.5px dashed rgba(15,35,64,0.18)', background: 'transparent', borderRadius: 12, padding: '10px 16px', fontSize: 12.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}><span style={{ fontSize: 16, lineHeight: 1 }}>+</span> Nueva épica</button>
          </div>
        ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 8 : 10 }}>
          {rest.map(e => {
            const st = statusStyle(e.status); const pct = pctOf(e); const pend = epicDay ? scopedPend(e) : pendCount(e)
            const k0 = e.kpis[0]
            // Salud: días sin tocar el frente + horas de la semana vs presupuesto.
            const lastDays = daysSinceISO(epicLastActivity(e))
            const stale = pend > 0 && e.status !== 'En pausa' && (lastDays == null || lastDays >= 10)
            const weekMin = investedThisWeek(e); const budgetH = budgetOf(e)
            const wk = (m: number) => m >= 60 ? `${Math.round(m / 60 * 10) / 10}h` : `${m}m`
            return (
              <div key={e.id} {...clickable(() => setFeaturedId(e.id), `Ver épica ${e.name}`)} className="glass glass-hover ep-row" style={{ display: 'flex', alignItems: 'center', gap: 14, borderRadius: 14, padding: compact ? '11px 16px' : '15px 18px', cursor: 'pointer' }}>
                <span className="ep-row-bar" style={{ width: 4, alignSelf: 'stretch', borderRadius: 99, background: e.color, flexShrink: 0 }} />
                <div className="ep-row-name" style={{ flex: '0 0 210px', minWidth: 170 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="serif" style={{ fontWeight: 600, fontSize: 18, color: '#10233F', lineHeight: 1 }}>{e.name}</span>
                    <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 99, background: st.bg, color: st.color }}>{e.status}</span>
                    {e.categoria && <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 99, background: 'rgba(15,35,64,0.06)', color: 'rgba(20,35,61,0.55)' }}>{e.categoria}</span>}
                    {e.archived && <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 99, background: 'rgba(20,35,61,0.08)', color: 'rgba(20,35,61,0.5)' }}>Archivada</span>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 5, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)' }}>{pend > 0 ? `${pend} ${epicDay ? 'en el rango' : 'tareas activas'}` : (epicDay ? 'nada en el rango' : 'Al corriente')}</span>
                    {stale && <span title={lastDays == null ? 'Sin actividad registrada' : `Último avance hace ${lastDays} días`} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 800, color: '#B0522E', background: 'rgba(176,82,46,0.10)', border: '1px solid rgba(176,82,46,0.35)', borderRadius: 99, padding: '1px 8px' }}>🕸 {lastDays == null ? 'sin tocar' : `${lastDays}d sin tocar`}</span>}
                    {weekMin > 0 && <span title={`Invertido esta semana${budgetH > 0 ? ` · meta ${budgetH}h` : ''}`} style={{ fontSize: 10, fontWeight: 700, color: (budgetH > 0 && weekMin >= budgetH * 60) ? '#2E6E6E' : 'rgba(20,35,61,0.5)' }}>⏱ {wk(weekMin)}{budgetH > 0 ? `/${budgetH}h` : ''}</span>}
                    {e.routines.length > 0 && <span style={{ fontSize: 10.5, color: '#2E6E6E', fontWeight: 600 }}>↻ {e.routines.length} rutinas</span>}
                    {e.source_table && <><span style={{ height: 5, width: 5, borderRadius: 99, background: '#3E8E8E' }} /><span style={{ fontFamily: 'ui-monospace,SFMono-Regular,Menlo,monospace', fontSize: 10.5, color: 'rgba(20,35,61,0.55)' }}>{e.source_table}</span></>}
                  </div>
                </div>

                {showRowKpi && k0 && (() => {
                  const mp = milestoneProgress(k0, e); const hecho = milestoneDone(k0, e)
                  return (
                    <div className="ep-row-kpi" style={{ flex: '0 0 auto', display: 'flex', flexDirection: 'column', gap: 3, minWidth: 96, maxWidth: 150 }}>
                      <span style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                        <span className="serif" style={{ fontWeight: 600, fontSize: 20, color: hecho ? '#2E6E6E' : '#10233F', lineHeight: 1 }}>{mp.hasMeta ? `${mp.cur}/${mp.target}` : (mp.cur || '—')}</span>
                        {hecho && <span style={{ font: '700 9px var(--font-ui)', color: '#2E6E6E' }}>✦</span>}
                      </span>
                      <span style={{ font: '600 10px/1.2 var(--font-ui)', letterSpacing: '.04em', color: 'rgba(15,35,61,0.5)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k0.t}</span>
                      {mp.hasMeta && (
                        <span style={{ height: 4, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}>
                          <span style={{ display: 'block', width: `${mp.pct * 100}%`, height: '100%', background: hecho ? '#2E6E6E' : e.color }} />
                        </span>
                      )}
                    </div>
                  )
                })()}

                <div className="ep-row-progress" style={{ flex: 1, minWidth: 120 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                    <span style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}>{doneCount(e)} / {taskCount(e)}</span>
                    <span style={{ fontSize: 11.5, fontWeight: 800, color: '#10233F' }}>{pct}%</span>
                  </div>
                  <div style={{ height: 7, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: e.color, transition: 'width .4s' }} />
                  </div>
                </div>

                <button onClick={ev => { ev.stopPropagation(); openEdit(e.id) }} aria-label="Editar" title="Editar" className="ep-row-edit" style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', height: 34, width: 34, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.10)', background: '#fff', borderRadius: 10, color: 'rgba(20,35,61,0.5)' }}><PencilIcon /></button>
                <span className="ep-row-arrow" style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', height: 34, width: 34, borderRadius: 10, background: 'rgba(194,147,58,0.12)', color: '#A87A2C' }}><ArrowIcon /></span>
              </div>
            )
          })}

          <button onClick={openNew} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, cursor: 'pointer', border: '1.5px dashed rgba(15,35,64,0.18)', background: 'transparent', borderRadius: 14, padding: 16, fontSize: 13, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>
            <span style={{ fontSize: 18, lineHeight: 1 }}>+</span> Nueva épica
          </button>
        </div>
        )}
      </div>
      </>}

      {editing && !editInline && renderEditor()}

      {pickerOpen && renderPicker()}

      {movePick && (() => {
        const found = findTask(movePick.eId, movePick.tid)
        const cur = found?.t.plan || viewDate
        return (
          <div onClick={() => setMovePick(null)} style={{ position: 'fixed', inset: 0, zIndex: 78, background: 'rgba(10,22,42,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 20px' }}>
            <div data-pop onClick={e => e.stopPropagation()}>
              {renderMonthPopover(cur, iso => { if (found) planTaskToDay(found.e, found.i, iso, { toast: true }); setMovePick(null) })}
            </div>
          </div>
        )
      })()}

      {/* Elegir qué tareas cuentan para un objetivo */}
      {milestonePick && (() => {
        const e = epics.find(x => x.id === milestonePick.eId)
        const m = e?.kpis.find(x => x.id === milestonePick.mId)
        if (!e || !m) return null
        const ligadas = new Set(m.taskIds || [])
        const otros = (id: string) => e.kpis.some(o => o.id !== m.id && (o.taskIds || []).includes(id))
        return (
          <div onClick={() => setMilestonePick(null)} style={{ position: 'fixed', inset: 0, zIndex: 77, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '36px 20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Ligar tareas al objetivo" onClick={ev => ev.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 520, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
              <div style={{ height: 4, background: e.color }} />
              <div style={{ padding: '18px 24px 22px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 6 }}>
                  <div>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.18em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)', marginBottom: 5 }}>Tareas del objetivo</div>
                    <div className="serif" style={{ fontWeight: 600, fontSize: 22, lineHeight: 1.05, color: '#10233F' }}>{m.t}</div>
                  </div>
                  <button aria-label="Cerrar" onClick={() => setMilestonePick(null)} style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                </div>
                <div style={{ fontSize: 12, color: 'rgba(20,35,61,0.55)', marginBottom: 12 }}>
                  Marca las tareas que cuentan para este objetivo. Si además lo pones en “medir con tareas cerradas”, el avance saldrá de estas.
                </div>
                <div style={{ maxHeight: '46vh', overflowY: 'auto' }}>
                  {(e.tasks || []).filter(t => t.status !== ARCHIVED).map(t => {
                    const on = ligadas.has(t.id!)
                    const enOtro = !on && otros(t.id!)
                    return (
                      <label key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 2px', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer', opacity: enOtro ? 0.55 : 1 }}>
                        <input type="checkbox" checked={on} onChange={() => setTaskMilestone(e, t.id!, on ? null : m.id)} style={{ cursor: 'pointer' }} />
                        <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, color: t.status === 'Terminada' ? 'rgba(20,35,61,0.5)' : '#16365F', textDecoration: t.status === 'Terminada' ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</span>
                        <span style={{ flexShrink: 0, font: '700 10px var(--font-ui)', color: taskStyle(t.status).c, background: taskStyle(t.status).bg, borderRadius: 99, padding: '2px 8px' }}>{taskStyle(t.status).label}</span>
                        {enOtro && <span title="Ya cuenta para otro objetivo" style={{ flexShrink: 0, fontSize: 10, color: '#A87A2C' }}>en otro</span>}
                      </label>
                    )
                  })}
                  {(e.tasks || []).filter(t => t.status !== ARCHIVED).length === 0 && <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)', padding: '10px 0' }}>Esta épica no tiene tareas.</div>}
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
                  <button onClick={() => setMilestonePick(null)} style={{ ...goldBtn, padding: '10px 20px' }}>Listo</button>
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Detalle de un día del burndown: qué se cerró y en qué se avanzó */}
      {resumenDay && (() => {
        const d = resumenDay
        type R = { e: Epica; t: EpicaTask; i: number }
        const cerradas: R[] = [], avances: R[] = []
        activeEpics.forEach(e => (e.tasks || []).forEach((t, i) => {
          if (t.status === ARCHIVED) return
          if (t.doneAt === d) cerradas.push({ e, t, i })
          else if ((t.progressLog || []).some(l => l.d === d)) avances.push({ e, t, i })
        }))
        const rutinasHechas = activeEpics.flatMap(e => (e.routines || []).map((r, ri) => ({ e, r, ri })))
          .filter(({ r }) => getRoutineWeek(r, mondayISO(d))[(new Date(d + 'T00:00:00').getDay() + 6) % 7])
        const fila = (x: R, done: boolean) => {
          const nota = (x.t.progressLog || []).find(l => l.d === d)?.note
          return (
            <div key={planKey(x.e.id, x.t)} {...clickable(() => { setResumenDay(null); setTaskView({ eId: x.e.id, tid: x.t.id! }) }, `Ver ${x.t.t}`)}
              style={{ display: 'flex', alignItems: 'flex-start', gap: 9, padding: '8px 0', borderBottom: '1px solid rgba(15,35,64,0.05)', cursor: 'pointer' }}>
              <span style={{ flexShrink: 0, marginTop: 2, height: 16, width: 16, borderRadius: 99, background: done ? '#2E6E6E' : 'rgba(194,147,58,0.16)', color: done ? '#fff' : '#A87A2C', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10 }}>
                {done ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg> : '✎'}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: done ? 'rgba(20,35,61,0.55)' : '#16365F', textDecoration: done ? 'line-through' : 'none' }}>{x.t.t}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                  <span style={{ width: 7, height: 7, borderRadius: 99, background: x.e.color }} />
                  <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>{x.e.name}</span>
                  {typeof x.t.progress === 'number' && <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{x.t.progress}%</span>}
                </div>
                {nota && <div style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.6)', marginTop: 4, fontStyle: 'italic' }}>{nota}</div>}
              </div>
            </div>
          )
        }
        return (
          <div onClick={() => setResumenDay(null)} style={{ position: 'fixed', inset: 0, zIndex: 74, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '32px 20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Detalle del día" onClick={ev => ev.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 520, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
              <div style={{ height: 4, background: 'linear-gradient(90deg,#10233F,#C2933A)' }} />
              <div style={{ padding: '18px 24px 22px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
                  <div>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: '#A87A2C', marginBottom: 5 }}>{d === today ? 'Hoy' : relLong(d)}</div>
                    <div className="serif" style={{ fontWeight: 600, fontSize: 24, lineHeight: 1.05, color: '#10233F' }}>{dateLabel(d)}</div>
                  </div>
                  <button aria-label="Cerrar" onClick={() => setResumenDay(null)} style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                </div>
                {cerradas.length === 0 && avances.length === 0 && rutinasHechas.length === 0 && (
                  <div style={{ fontSize: 13, color: 'rgba(20,35,61,0.5)', padding: '8px 0' }}>No hay actividad registrada este día.</div>
                )}
                {cerradas.length > 0 && (
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: '#2E6E6E', marginBottom: 6 }}>Cerradas · {cerradas.length}</div>
                    {cerradas.map(x => fila(x, true))}
                  </div>
                )}
                {avances.length > 0 && (
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: '#A87A2C', marginBottom: 6 }}>Con avance · {avances.length}</div>
                    {avances.map(x => fila(x, false))}
                  </div>
                )}
                {rutinasHechas.length > 0 && (
                  <div>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)', marginBottom: 6 }}>Rutinas cumplidas · {rutinasHechas.length}</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {rutinasHechas.map(({ e, r, ri }) => (
                        <span key={e.id + ':' + ri} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 99, padding: '4px 10px', background: 'rgba(62,142,142,0.10)', border: '1px solid rgba(62,142,142,0.28)' }}>
                          <span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} />
                          <span style={{ fontSize: 11.5, fontWeight: 600, color: '#16365F' }}>{r.t}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      })()}

      {/* Vistazo rápido a una épica, con acceso directo a editarla */}
      {epicPeek && (() => {
        const e = epics.find(x => x.id === epicPeek)
        if (!e) return null
        const pct = pctOf(e), pend = pendCount(e)
        return (
          <div onClick={() => setEpicPeek(null)} style={{ position: 'fixed', inset: 0, zIndex: 76, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label={`Épica ${e.name}`} onClick={ev => ev.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 480, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
              <div style={{ height: 4, background: e.color }} />
              <div style={{ padding: '18px 24px 22px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="serif" style={{ fontWeight: 600, fontSize: 25, lineHeight: 1.05, color: '#10233F' }}>{e.name}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 7, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 99, background: statusStyle(e.status).bg, color: statusStyle(e.status).color }}>{e.status}</span>
                      {e.categoria && <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 99, background: 'rgba(15,35,64,0.06)', color: 'rgba(20,35,61,0.55)' }}>{e.categoria}</span>}
                      <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.55)' }}>{pend > 0 ? `${pend} activas` : 'Al corriente'}</span>
                    </div>
                  </div>
                  <button aria-label="Cerrar" onClick={() => setEpicPeek(null)} style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                </div>

                <div style={{ margin: '16px 0 6px', display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                  <span style={{ color: 'rgba(20,35,61,0.55)' }}>{doneCount(e)} de {taskCount(e)} tareas</span>
                  <span style={{ fontWeight: 800, color: '#10233F' }}>{pct}%</span>
                </div>
                <div style={{ height: 7, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: e.color }} />
                </div>

                {e.kpis.length > 0 && (
                  <div style={{ marginTop: 16 }}>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)', marginBottom: 8 }}>Objetivos</div>
                    {e.kpis.map((k, i) => {
                      const mp = milestoneProgress(k, e); const hecho = milestoneDone(k, e)
                      return (
                        <div key={k.id || i} style={{ marginBottom: 9 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}>
                            <span style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: 600, color: hecho ? '#2E6E6E' : '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k.t}</span>
                            {hecho && <span style={{ font: '700 9.5px var(--font-ui)', color: '#2E6E6E' }}>✦ Cumplido</span>}
                            {mp.hasMeta && <span style={{ font: '700 10.5px var(--font-ui)', color: 'rgba(20,35,61,0.55)' }}>{mp.cur}/{mp.target}{k.unit ? ' ' + k.unit : ''}</span>}
                          </div>
                          {mp.hasMeta && (
                            <div style={{ height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}>
                              <div style={{ width: `${mp.pct * 100}%`, height: '100%', background: hecho ? '#2E6E6E' : e.color }} />
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8, marginTop: 18, flexWrap: 'wrap' }}>
                  <button onClick={() => { setEpicPeek(null); setFeaturedId(e.id); setPlanMode('dia') }} style={{ border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: '#16365F', borderRadius: 10, padding: '9px 15px', font: '700 12.5px var(--font-ui)', cursor: 'pointer' }}>Ver épica</button>
                  <button onClick={() => { setEpicPeek(null); openEdit(e.id) }} style={{ ...goldBtn, padding: '9px 16px', font: '700 12.5px var(--font-ui)' }}>Editar épica</button>
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Popup de una subtarea: título, avance, nota y links */}
      {subPop && (() => {
        const found = findTask(subPop.eId, subPop.tid)
        const si = found ? (found.t.subtasks || []).findIndex(x => x.id === subPop.sid) : -1
        if (!found || si < 0) return null
        const { e: ep, i: ti } = found
        const s = found.t.subtasks![si]
        const patch = (p: Partial<EpicaSubtask>) => patchSubtask(ep, ti, subPop.sid, p)
        const eb2: CSSProperties = { font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }
        const links = s.links || []
        const setLink = (li: number, k: 'label' | 'url', v: string) => patch({ links: links.map((l, j) => j === li ? { ...l, [k]: v } : l) })
        return (
          <div onClick={() => setSubPop(null)} style={{ position: 'fixed', inset: 0, zIndex: 84, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Subtarea" onClick={ev => ev.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 480, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
              <div style={{ height: 4, background: s.done ? '#2E6E6E' : ep.color }} />
              <div style={{ padding: '18px 22px 22px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <button onClick={() => { toggleSubtask(ep, ti, si) }} aria-label={s.done ? 'Desmarcar' : 'Marcar hecha'} title={s.done ? 'Desmarcar' : 'Marcar hecha'}
                    style={{ flexShrink: 0, height: 24, width: 24, borderRadius: 6, cursor: 'pointer', background: s.done ? '#2E6E6E' : '#fff', border: s.done ? 'none' : '1.5px solid rgba(15,35,64,0.25)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {s.done && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}
                  </button>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ font: '700 9px/1 var(--font-ui)', letterSpacing: '.18em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)', marginBottom: 3 }}>Subtarea de {found.t.t}</div>
                    <input defaultValue={s.t} key={s.id + s.t} onBlur={ev => patch({ t: ev.target.value.trim() || s.t })} onKeyDown={ev => { if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur() }}
                      style={{ width: '100%', boxSizing: 'border-box', border: '1px solid rgba(15,35,64,0.12)', borderRadius: 9, padding: '8px 10px', fontSize: 16, fontWeight: 600, color: '#10233F', outline: 'none' }} />
                  </div>
                  <button aria-label="Cerrar" onClick={() => setSubPop(null)} style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                </div>

                {/* Avance — commit al soltar (evita red por cada escalón) */}
                <ProgressSlider value={s.progress ?? 0} color={ep.color} labelStyle={eb2}
                  onCommit={v => patch({ progress: v || undefined })} onHundred={() => patch({ progress: 100, done: true })} />

                {/* Prioridad · Dificultad · Día (como en las tareas) */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                  <div>
                    <div style={{ ...eb2, marginBottom: 6 }}>Prioridad</div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      {(['alta', 'media', 'baja'] as Prio[]).map(p => {
                        const on = s.priority === p; const ps = prioStyle(p)
                        return <button key={p} onClick={() => patch({ priority: on ? undefined : p })} title={ps.label} style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, cursor: 'pointer', borderRadius: 8, padding: '6px 4px', fontSize: 11, fontWeight: 700, border: on ? `1px solid ${ps.c}` : '1px solid rgba(15,35,64,0.14)', background: on ? 'rgba(194,147,58,0.08)' : '#fff', color: on ? ps.c : 'rgba(20,35,61,0.55)' }}><PrioBars p={p} size={11} />{ps.label}</button>
                      })}
                    </div>
                  </div>
                  <div>
                    <div style={{ ...eb2, marginBottom: 6 }}>Dificultad</div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      {(['facil', 'media', 'dificil'] as Dif[]).map(d => {
                        const on = s.difficulty === d; const ds = difStyle(d)
                        return <button key={d} onClick={() => patch({ difficulty: on ? undefined : d })} title={ds.label} style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, cursor: 'pointer', borderRadius: 8, padding: '6px 4px', fontSize: 11, fontWeight: 700, border: on ? `1px solid ${ds.c}` : '1px solid rgba(15,35,64,0.14)', background: on ? ds.bg : '#fff', color: on ? ds.c : 'rgba(20,35,61,0.55)' }}><DifDots d={d} size={9} />{ds.label}</button>
                      })}
                    </div>
                  </div>
                </div>
                {/* Día en que se trabajará la subtarea */}
                <div style={{ marginBottom: 16 }}>
                  <div style={{ ...eb2, marginBottom: 6 }}>Trabajar el día</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    {([['Hoy', today], ['Mañana', addDays(today, 1)]] as [string, string][]).map(([lbl, iso]) => {
                      const on = s.plan === iso
                      return <button key={lbl} onClick={() => patch({ plan: on ? undefined : iso })} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, border: on ? '1px solid #2E5A9E' : '1px solid rgba(15,35,64,0.14)', background: on ? 'rgba(46,90,158,0.10)' : '#fff', color: on ? '#2E5A9E' : 'rgba(20,35,61,0.6)' }}>{lbl}</button>
                    })}
                    <input type="date" value={s.plan || ''} onChange={ev => patch({ plan: ev.target.value || undefined })} title="Elegir un día"
                      style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '5px 8px', fontSize: 12, fontWeight: 600, color: s.plan ? '#2E5A9E' : 'rgba(20,35,61,0.5)', background: '#fff', outline: 'none' }} />
                    {s.plan && <button onClick={() => patch({ plan: undefined })} title="Quitar día" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 12, fontWeight: 800 }}>✕</button>}
                  </div>
                </div>

                {/* Nota */}
                <div style={{ ...eb2, marginBottom: 6 }}>Nota</div>
                <div style={{ marginBottom: 16 }}>
                  <RichText key={s.id || subPop.sid} value={s.note || ''} onChange={v => { if (subNoteTimer.current) clearTimeout(subNoteTimer.current); subNoteTimer.current = setTimeout(() => patch({ note: sanitizeHtml(v) || undefined }), 450) }} placeholder="Nota de la subtarea (negritas, viñetas)…" />
                </div>

                {/* Links */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={eb2}>Links</span>
                  <button onClick={() => patch({ links: [...links, { label: '', url: '' }] })} style={{ cursor: 'pointer', border: '1px solid rgba(194,147,58,0.35)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 9, padding: '5px 10px', fontSize: 11.5, fontWeight: 700 }}>+ Link</button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {links.length === 0 && <div style={{ fontSize: 12, color: 'rgba(20,35,61,0.45)' }}>Sin links.</div>}
                  {links.map((l, li) => (
                    <div key={li} style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
                      <input defaultValue={l.label} onBlur={ev => setLink(li, 'label', ev.target.value)} placeholder="Etiqueta" style={{ flex: '0 0 110px', width: 110, boxSizing: 'border-box', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '7px 9px', fontSize: 12.5, color: '#14233D', outline: 'none' }} />
                      <input defaultValue={l.url} onBlur={ev => setLink(li, 'url', ev.target.value)} placeholder="https://…" style={{ flex: 1, minWidth: 0, boxSizing: 'border-box', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '7px 9px', fontSize: 12.5, color: '#14233D', outline: 'none' }} />
                      {l.url && <a href={safeUrl(l.url)} target={linkTarget(l.url)} rel="noreferrer" title="Abrir" style={{ flexShrink: 0, textDecoration: 'none', color: '#A87A2C', fontSize: 14 }}>↗</a>}
                      <button aria-label="Quitar link" onClick={() => patch({ links: links.filter((_, j) => j !== li) })} style={{ flexShrink: 0, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.1)', background: '#fff', borderRadius: 8, height: 30, width: 30, color: 'rgba(20,35,61,0.5)' }}>✕</button>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(15,35,64,0.08)' }}>
                  <button onClick={() => { removeSubtask(ep, ti, si); setSubPop(null) }} style={{ cursor: 'pointer', border: '1px solid rgba(176,82,46,0.3)', background: 'rgba(176,82,46,0.08)', color: '#B0522E', borderRadius: 10, padding: '9px 14px', fontSize: 12.5, fontWeight: 700 }}>Eliminar</button>
                  <button onClick={() => setSubPop(null)} style={{ ...goldBtn, padding: '9px 20px', fontSize: 12.5 }}>Listo</button>
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      {taskView && renderTaskDetail(taskView, { onClose: () => setTaskView(null) })}

      {/* Ficha de persona (ida y vuelta: tarea → persona, y aquí de vuelta persona → sus tareas ligadas) */}
      {personaLoading && !personaDetail && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 95, background: 'rgba(10,22,42,0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ color: '#F3EFE6', font: '700 13px var(--font-ui)' }}>Cargando ficha…</div>
        </div>
      )}
      {personaDetail && (
        <div onClick={() => setPersonaDetail(null)} style={{ position: 'fixed', inset: 0, zIndex: 95, background: 'rgba(10,22,42,0.6)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '20px 14px', overflow: 'auto' }}>
          <div onClick={ev => ev.stopPropagation()} style={{ width: '100%', maxWidth: 960 }}>
            {(() => {
              const linked = activeEpics.flatMap(e => (e.tasks || []).filter(x => x.personaId === personaDetail.persona.id).map(x => ({ e, x })))
              if (!linked.length) return null
              return (
                <div style={{ marginBottom: 12, padding: '12px 16px', borderRadius: 12, background: '#fff', border: '1px solid rgba(15,35,64,0.12)' }}>
                  <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.5)', marginBottom: 8 }}>Tareas ligadas · {linked.length}</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {linked.map(({ e, x }) => (
                      <button key={x.id} onClick={() => { setPersonaDetail(null); setTaskView({ eId: e.id, tid: x.id! }) }}
                        style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', textAlign: 'left', border: 'none', background: 'rgba(15,35,64,0.03)', borderRadius: 8, padding: '7px 10px' }}>
                        <span style={{ width: 7, height: 7, borderRadius: 99, background: e.color, flexShrink: 0 }} />
                        <span style={{ flex: 1, fontSize: 12.5, fontWeight: 600, color: '#16365F', textDecoration: x.status === 'Terminada' ? 'line-through' : 'none', opacity: x.status === 'Terminada' ? 0.6 : 1 }}>{x.t}</span>
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>{e.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )
            })()}
            <PersonaExpediente persona={personaDetail.persona} recuerdos={personaDetail.recuerdos} onClose={() => setPersonaDetail(null)} />
          </div>
        </div>
      )}

      {taskEdit && (() => {
        const ep = epics.find(e => e.id === taskEdit.epicId)        // épica de origen
        const target = epics.find(e => e.id === taskEditTarget) || ep // épica destino (editable)
        const isNew = taskEdit.tid == null
        const willMove = !isNew && !!target && !!ep && target.id !== ep.id
        const dt = dueTone(taskDraft.due, taskDraft.status === 'Terminada')
        return (
          <div onClick={() => closeTaskEdit()} style={{ position: 'fixed', inset: 0, zIndex: 82, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Editar tarea" onClick={e => e.stopPropagation()} className="ep-modal ep-task-modal" style={{ width: '100%', maxWidth: 1160, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: 'calc(100dvh - 32px)' }}>
              <div style={{ height: 4, background: target?.color || ep?.color || '#2E5A9E', flexShrink: 0 }} />
              <div className="ep-modal-head" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '16px 26px 12px', borderBottom: '1px solid rgba(15,35,64,0.08)', flexShrink: 0 }}>
                  <div>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 5 }}>{isNew ? 'Nueva tarea' : 'Editar tarea'}</div>
                    {/* La épica es editable en ambos casos: al crear porque el enfoque cruza
                        todas, y al editar porque una tarea puede haber caído en la equivocada. */}
                    {activeEpics.length > 1
                      ? (
                        <div>
                          {/* Elegir épica con chips de un clic (color de cada épica), en vez del dropdown */}
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxHeight: 118, overflowY: 'auto', padding: 1 }}>
                            {activeEpics.map(x => {
                              const on = x.id === taskEditTarget
                              return (
                                <button key={x.id} type="button" onClick={() => { setTaskEditTarget(x.id); setTaskDraft(d => d.featureId && !(x.features || []).some(f => f.id === d.featureId) ? { ...d, featureId: undefined, iniciativaId: undefined } : d) }} aria-pressed={on} title={x.name}
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', borderRadius: 99, padding: '6px 11px', font: '700 12px var(--font-ui)', transition: 'background .12s, border-color .12s',
                                    border: on ? `1.5px solid ${x.color}` : '1px solid rgba(15,35,64,0.14)',
                                    background: on ? hexA(x.color, 0.12) : '#fff',
                                    color: on ? x.color : 'rgba(20,35,61,0.62)' }}>
                                  <span style={{ width: 9, height: 9, borderRadius: 99, background: x.color, flexShrink: 0, boxShadow: on ? `0 0 0 2px ${hexA(x.color, 0.25)}` : 'none' }} />
                                  <span style={{ maxWidth: 170, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.name}</span>
                                </button>
                              )
                            })}
                          </div>
                          {willMove && (
                            <span style={{ display: 'inline-block', marginTop: 7, font: '700 10.5px var(--font-ui)', color: '#A87A2C', background: 'rgba(194,147,58,0.10)', border: '1px solid rgba(194,147,58,0.32)', borderRadius: 99, padding: '2px 9px' }}>
                              se moverá desde {ep?.name}
                            </span>
                          )}
                        </div>
                      )
                      : <div style={{ fontSize: 12.5, fontWeight: 600, color: 'rgba(20,35,61,0.55)' }}>{ep?.name}</div>}
                  </div>
                  <button aria-label="Cerrar editor de tarea" onClick={() => closeTaskEdit()} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                </div>

                <div className="ep-modal-body" style={{ padding: '14px 26px 8px', overflowY: 'auto', flex: 1 }}>

                {/* Feature — justo debajo de la épica (arriba), para que Épica→Feature se sienta
                    una sola decisión: cambia la épica de arriba y esto muestra SUS features. */}
                {target && (
                  <div style={{ marginBottom: 16 }}>
                    <label style={lbl}>Feature</label>
                    {renderFeatureChips(target.id, taskDraft.featureId, id => setTaskDraft(d => ({ ...d, featureId: id || undefined, ...(d.iniciativaId && !iniEsDelFeature(target, id, d.iniciativaId) ? { iniciativaId: undefined } : {}) })))}
                  </div>
                )}

                {/* Iniciativa (dentro del Feature elegido) + Responsable — Feature → Iniciativa → Tarea */}
                <div style={{ marginBottom: 16, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                  {taskDraft.featureId && (() => {
                    const inis = (target?.features || []).find(f => f.id === taskDraft.featureId)?.iniciativas || []
                    if (!inis.length) return null
                    return (
                      <div>
                        <label style={lbl}>Iniciativa</label>
                        <select value={taskDraft.iniciativaId || ''} onChange={ev => setTaskDraft(d => ({ ...d, iniciativaId: ev.target.value || undefined }))}
                          style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 9, padding: '7px 9px', fontSize: 12.5, fontWeight: 600, color: taskDraft.iniciativaId ? '#16365F' : 'rgba(20,35,61,0.5)', background: '#fff', outline: 'none', maxWidth: '100%' }}>
                          <option value="">— Ninguna —</option>
                          {inis.map(ini => <option key={ini.id} value={ini.id}>{ini.nombre}</option>)}
                        </select>
                      </div>
                    )
                  })()}
                  <div style={{ flex: 1, minWidth: 160 }}>
                    <label style={lbl}>Responsable</label>
                    <input value={taskDraft.responsable || ''} onChange={ev => setTaskDraft(d => ({ ...d, responsable: ev.target.value || undefined }))} placeholder="yo, abogado, contador…" style={inpSmall} />
                  </div>
                </div>

                {/* Persona — liga la tarea a alguien del archivo "Mi Vida" (mismo Supabase) */}
                <div style={{ marginBottom: 16 }}>
                  <label style={lbl}>Persona</label>
                  <PersonaPicker personas={personas} personaId={taskDraft.personaId} personaNombre={taskDraft.personaNombre} ready={personaReady.current}
                    loading={personaLoading === taskDraft.personaId} onOpenFicha={openPersona}
                    onPick={(id, nombre) => setTaskDraft(d => ({ ...d, personaId: id || undefined, personaNombre: id ? nombre : undefined }))} />
                </div>

                {/* Depende de — secuenciar tu propio trabajo, en cualquier estado */}
                <div style={{ marginBottom: 16 }}>
                  <label style={lbl}>Depende de</label>
                  {(() => {
                    const dep = findTaskById(taskDraft.blockedByTaskId)
                    const depDone = !!dep && dep.t.status === 'Terminada'
                    return (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <select value={taskDraft.blockedByTaskId || ''} onChange={ev => setTaskDraft(d => ({ ...d, blockedByTaskId: ev.target.value || undefined }))}
                          style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 9, padding: '7px 9px', fontSize: 12.5, fontWeight: 600, color: taskDraft.blockedByTaskId ? '#16365F' : 'rgba(20,35,61,0.5)', background: '#fff', outline: 'none', maxWidth: '100%' }}>
                          <option value="">— Ninguna —</option>
                          {activeEpics.map(otherEp => {
                            const opts = (otherEp.tasks || []).filter(x => x.id && x.id !== taskDraft.id && x.status !== ARCHIVED)
                            return opts.length ? <optgroup key={otherEp.id} label={otherEp.name}>{opts.map(x => <option key={x.id} value={x.id}>{x.t}{x.status === 'Terminada' ? ' ✓ terminada' : ''}</option>)}</optgroup> : null
                          })}
                        </select>
                        {dep && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: depDone ? '#2E6E6E' : '#B0522E' }}>
                            {depDone ? `✓ ${dep.t.t} lista — ya puedes empezar` : `🔗 primero: ${dep.t.t}`}
                          </span>
                        )}
                      </div>
                    )
                  })()}
                </div>

                {/* ENLACES DE LA ÉPICA — mismo bloque plegable que el peek y Tiempo (paridad de editores).
                    Usa `target` (no `ep`): si cambias la épica arriba, muestra los links de la nueva. */}
                {(() => {
                  const links = (target?.links || []).filter(l => l.url && l.url !== '#')
                  if (links.length === 0) return null
                  return (
                    <div style={{ marginBottom: 16, borderRadius: 12, border: '1px solid rgba(15,35,64,0.10)', overflow: 'hidden' }}>
                      <button onClick={() => setTaskLinksOpen(o => !o)} aria-expanded={taskLinksOpen}
                        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', border: 'none', background: '#FBFAF6', padding: '10px 12px' }}>
                        <span style={{ width: 7, height: 7, borderRadius: 99, background: target?.color, flexShrink: 0 }} />
                        <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.6)' }}>Enlaces de {target?.name}</span>
                        <span style={{ fontSize: 10.5, fontWeight: 800, color: 'rgba(20,35,61,0.45)' }}>{links.length}</span>
                        <span style={{ flex: 1 }} />
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" style={{ color: 'rgba(20,35,61,0.45)', transform: taskLinksOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><path d="m6 9 6 6 6-6" /></svg>
                      </button>
                      {taskLinksOpen && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '10px 12px', borderTop: '1px solid rgba(15,35,64,0.08)' }}>
                          {links.map((l, li) => {
                            const c = typeColor(l.type)
                            return (
                              <a key={li} href={safeUrl(l.url)} target={linkTarget(l.url)} rel="noopener noreferrer"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none', fontSize: 12, fontWeight: 600, color: '#16365F', background: '#fff', border: '1px solid rgba(15,35,64,0.12)', borderRadius: 99, padding: '5px 11px' }}>
                                <span style={{ width: 7, height: 7, borderRadius: 99, background: c, flexShrink: 0 }} />
                                {l.l || (l as { label?: string }).label || l.url}
                              </a>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })()}

                <label style={lbl}>Tarea</label>
                <input autoFocus value={taskDraft.t} onChange={e => setTaskDraft(d => ({ ...d, t: e.target.value }))} placeholder="¿Qué hay que hacer?" style={inpBig} />

                <label style={lbl}>Resumen</label>
                {resumenReady.current
                  ? <textarea value={taskDraft.resumen || ''} onChange={e => setTaskDraft(d => ({ ...d, resumen: e.target.value }))} rows={3} placeholder="¿Qué es esta actividad y qué quieres lograr?" style={{ ...inpSmall, width: '100%', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 }} />
                  : <div style={{ ...inpSmall, width: '100%', color: 'rgba(20,35,61,0.5)', fontSize: 12 }}>Corre <code>sql/tareas-resumen.sql</code> en Supabase para activar este campo.</div>}

                <div className="td-grid" style={{ marginTop: 4 }}>
                <div className="td-col">
                <label style={lbl}>Estado</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {PICK_STATUSES.map(s => {
                    const on = taskDraft.status === s; const ts = taskStyle(s)
                    return <button key={s} onClick={() => setTaskDraft(d => ({ ...d, status: s }))} style={{ cursor: 'pointer', borderRadius: 8, padding: '7px 11px', fontSize: 12, fontWeight: 700, border: on ? `1px solid ${ts.c}` : '1px solid rgba(15,35,64,0.14)', background: on ? ts.bg : '#fff', color: on ? ts.c : 'rgba(20,35,61,0.55)' }}>{ts.label}</button>
                  })}
                </div>
                {/* Al marcar "Esperando": QUÉ esperas (email/respuesta/…), igual que el chip de las otras vistas. */}
                {taskDraft.status === 'Esperando' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', marginTop: 8, padding: '9px 11px', borderRadius: 10, border: '1px solid rgba(194,147,58,0.35)', background: 'rgba(194,147,58,0.07)' }}>
                    <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.04em', textTransform: 'uppercase', color: '#A87A2C' }}>🔔 ¿Qué esperas?</span>
                    {WAIT_REASONS_SIMPLE.map(([val, ic, lbl]) => { const sel = taskDraft.waitingFor === val; return (
                      <button key={val} onClick={() => setTaskDraft(d => ({ ...d, waitingFor: val }))} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 11px', font: '700 11.5px var(--font-ui)', border: sel ? 'none' : '1px solid rgba(168,122,44,0.4)', background: sel ? '#C2933A' : '#fff', color: sel ? '#fff' : '#8a5a1a' }}>{ic} {lbl}</button>
                    )})}
                    {taskDraft.waitingFor === 'tarea' && (() => { const dep = findTaskById(taskDraft.waitingTaskId); return dep ? <span style={{ flexBasis: '100%', fontSize: 11, color: dep.t.status === 'Terminada' ? '#2E6E6E' : '#8a5a1a', fontWeight: 700 }}>🔗 {dep.t.status === 'Terminada' ? `${dep.t.t} ya está lista ✓` : `esperas: ${dep.t.t}`} <span style={{ fontWeight: 500, color: 'rgba(20,35,61,0.5)' }}>· cambia la tarea desde la lista, no aquí</span></span> : null })()}
                    {(() => {
                      const ageLbl3 = waitAgeLabel(waitAgeDays(effWaitingSince(taskDraft), todayISO()))
                      const updates3 = waitingUpdates(taskDraft)
                      if (!ageLbl3 && !updates3.length) return null
                      return (
                        <span style={{ flexBasis: '100%', fontSize: 11, fontWeight: 700, color: '#8a5a1a' }}>
                          {ageLbl3 && <>⏱ Esperando · {ageLbl3}</>}
                          {updates3.length > 0 && <span title={`Última: "${updates3[updates3.length - 1].text}"`} style={{ color: '#2E6E6E' }}>{ageLbl3 ? ' · ' : ''}📝 {updates3.length === 1 ? '1 actualización' : `${updates3.length} actualizaciones`} · sigue esperando</span>}
                        </span>
                      )
                    })()}
                    <span style={{ flexBasis: '100%', fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>No la trabajas: sólo checas si ya llegó. Aparece en la bandeja &quot;En espera · Por revisar&quot;. Si te llega algo pero sigues esperando, agrega un comentario desde el peek de la tarea (no aquí) — cuenta como &quot;actualización&quot; sin quitarte de espera.</span>
                    {!waitingReady.current && <span style={{ flexBasis: '100%', fontSize: 9.5, color: 'rgba(176,82,46,0.9)' }}>Para guardar QUÉ esperas corre sql/epicas-11-waiting-for.sql (la marca ya funciona).</span>}
                  </div>
                )}

                <label style={lbl}>Avance</label>
                <div style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)', marginTop: -4, marginBottom: 9 }}>Qué tan completa la sientes. Arrastra la barra o fíjala al 100%.</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
                  <input type="range" min={0} max={100} step={5} value={taskDraft.progress ?? 0}
                    onChange={e => setTaskDraft(d => ({ ...d, progress: Number(e.target.value) }))}
                    style={{ flex: 1, height: 6, cursor: 'pointer', accentColor: target?.color || ep?.color || '#C2933A' }} />
                  <span className="serif" style={{ fontSize: 22, fontWeight: 600, color: '#10233F', minWidth: 52, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{taskDraft.progress ?? 0}%</span>
                  <button onClick={() => setTaskDraft(d => ({ ...d, progress: 100 }))} style={{ cursor: 'pointer', border: '1px solid rgba(62,142,142,0.35)', background: 'rgba(62,142,142,0.10)', color: '#2E6E6E', borderRadius: 9, padding: '8px 12px', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>100%</button>
                </div>

                <label style={lbl}>Planear para</label>
                <div style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)', marginTop: -4, marginBottom: 8 }}>El día en que aparecerá en tu enfoque.</div>
                <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
                  {([['Sin planear', ''], ['Hoy', todayISO()], ['Mañana', addDays(todayISO(), 1)]] as [string, string][]).map(([label, iso]) => {
                    const on = (taskDraft.plan || '') === iso
                    return <button key={label} onClick={() => setTaskDraft(d => ({ ...d, plan: iso }))} style={{ borderRadius: 99, padding: '8px 13px', font: '700 12.5px var(--font-ui)', cursor: 'pointer', border: on ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.14)', background: on ? '#10233F' : '#fff', color: on ? '#F3EFE6' : 'rgba(20,35,61,0.6)' }}>{label}</button>
                  })}
                  {(() => {
                    const custom = !!taskDraft.plan && taskDraft.plan !== todayISO() && taskDraft.plan !== addDays(todayISO(), 1)
                    return <input type="date" value={taskDraft.plan || ''} onChange={e => setTaskDraft(d => ({ ...d, plan: e.target.value }))} style={{ borderRadius: 99, padding: '7px 12px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', outline: 'none', border: custom ? '1px solid rgba(194,147,58,0.55)' : '1px solid rgba(15,35,64,0.14)', background: custom ? 'rgba(194,147,58,0.10)' : '#fff', color: custom ? '#A87A2C' : 'rgba(20,35,61,0.6)' }} />
                  })()}
                </div>

                {/* REPETIR — presets para lo común, personalizado para el resto */}
                <label style={lbl}>Repetir</label>
                <div style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)', marginTop: -4, marginBottom: 8 }}>
                  Al marcarla como hecha no se termina: vuelve sola a tu enfoque en la siguiente fecha.
                </div>
                {(() => {
                  const r = taskDraft.repeat
                  const presets: [string, EpicaRepeat | null][] = [
                    ['No se repite', null],
                    ['Cada día', { every: 1, unit: 'dia' }],
                    ['Cada semana', { every: 1, unit: 'semana' }],
                    ['Cada mes', { every: 1, unit: 'mes' }],
                  ]
                  const isPreset = (x: EpicaRepeat | null) =>
                    x === null ? !r : !!r && r.every === x.every && r.unit === x.unit
                  const custom = !!r && !presets.some(([, x]) => x !== null && isPreset(x))
                  return (
                    <>
                      <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
                        {presets.map(([label, x]) => {
                          const on = isPreset(x)
                          return (
                            <button key={label} onClick={() => setTaskDraft(d => {
                              const n = { ...d }
                              if (x) n.repeat = { ...x }; else { delete n.repeat; delete n.repeatUntil }
                              return n
                            })} style={{ borderRadius: 99, padding: '8px 13px', font: '700 12.5px var(--font-ui)', cursor: 'pointer', border: on ? `1px solid ${REPEAT_TONE.c}` : '1px solid rgba(15,35,64,0.14)', background: on ? REPEAT_TONE.c : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.6)' }}>{label}</button>
                          )
                        })}
                        <button onClick={() => setTaskDraft(d => ({ ...d, repeat: d.repeat ? { ...d.repeat, every: Math.max(2, d.repeat.every) } : { every: 2, unit: 'semana' } }))}
                          style={{ borderRadius: 99, padding: '8px 13px', font: '700 12.5px var(--font-ui)', cursor: 'pointer', border: custom ? `1px solid ${REPEAT_TONE.c}` : '1px solid rgba(15,35,64,0.14)', background: custom ? REPEAT_TONE.bg : '#fff', color: custom ? REPEAT_TONE.c : 'rgba(20,35,61,0.6)' }}>Personalizado…</button>
                      </div>

                      {r && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap', marginTop: 11, padding: '11px 13px', borderRadius: 12, background: REPEAT_TONE.bg, border: `1px solid ${REPEAT_TONE.border}` }}>
                          <span style={{ font: '700 12.5px var(--font-ui)', color: REPEAT_TONE.c }}>Cada</span>
                          <input type="number" min={1} max={99} value={r.every} aria-label="Cada cuántos"
                            onChange={ev => { const v = Math.max(1, Math.min(99, Number(ev.target.value) || 1)); setTaskDraft(d => (d.repeat ? { ...d, repeat: { ...d.repeat, every: v } } : d)) }}
                            style={{ width: 62, boxSizing: 'border-box', border: `1px solid ${REPEAT_TONE.border}`, borderRadius: 9, padding: '7px 9px', fontSize: 13, fontWeight: 700, color: '#14233D', background: '#fff', outline: 'none' }} />
                          <select value={r.unit} aria-label="Unidad de repetición"
                            onChange={ev => { const u = ev.target.value as EpicaRepeat['unit']; setTaskDraft(d => (d.repeat ? { ...d, repeat: { ...d.repeat, unit: u } } : d)) }}
                            style={{ cursor: 'pointer', border: `1px solid ${REPEAT_TONE.border}`, borderRadius: 9, padding: '7px 9px', fontSize: 13, fontWeight: 600, color: '#14233D', background: '#fff', outline: 'none' }}>
                            <option value="dia">{r.every === 1 ? 'día' : 'días'}</option>
                            <option value="semana">{r.every === 1 ? 'semana' : 'semanas'}</option>
                            <option value="mes">{r.every === 1 ? 'mes' : 'meses'}</option>
                          </select>
                          <span style={{ width: 1, alignSelf: 'stretch', background: REPEAT_TONE.border }} />
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                            <span style={{ font: '700 10px var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: REPEAT_TONE.c }}>Hasta</span>
                            <input type="date" value={taskDraft.repeatUntil || ''} aria-label="Fin de la serie (opcional)"
                              onChange={ev => setTaskDraft(d => { const v = ev.target.value; const n = { ...d }; if (v) n.repeatUntil = v; else delete n.repeatUntil; return n })}
                              style={{ border: `1px solid ${REPEAT_TONE.border}`, borderRadius: 9, padding: '6px 8px', fontSize: 12, fontWeight: 600, color: '#14233D', background: '#fff', outline: 'none' }} />
                          </label>
                          {taskDraft.plan && (
                            <span style={{ flexBasis: '100%', fontSize: 11.5, color: REPEAT_TONE.c }}>
                              Se repite <strong>{repeatLabel(r)}</strong> · la siguiente sería el {fmtDue(nextOccurrence(taskDraft.plan, r, taskDraft.plan))}
                            </span>
                          )}
                        </div>
                      )}
                    </>
                  )
                })()}

                </div>
                <div className="td-col">
                <label style={lbl}>Prioridad</label>
                {!taskDraft.priority && <div style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)', marginTop: -4, marginBottom: 8 }}>Sugerida por la fecha — toca para fijarla.</div>}
                <div style={{ display: 'flex', gap: 6 }}>
                  {(['alta', 'media', 'baja'] as Prio[]).map(p => {
                    const ps = prioStyle(p)
                    const on = taskDraft.priority === p
                    const suggested = !taskDraft.priority && prioFromDue(taskDraft.due) === p
                    return <button key={p} onClick={() => setTaskDraft(d => ({ ...d, priority: p }))} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '9px 0', borderRadius: 9, cursor: 'pointer', border: on ? `1px solid ${ps.c}` : suggested ? `1.5px dashed ${ps.c}` : '1px solid rgba(15,35,64,0.12)', background: on ? 'rgba(194,147,58,0.08)' : '#fff' }}><PrioBars p={p} /><span style={{ font: '700 10px var(--font-ui)', color: on || suggested ? ps.c : 'rgba(20,35,61,0.5)' }}>{ps.label}</span></button>
                  })}
                </div>

                <label style={lbl}>Dificultad</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(['facil', 'media', 'dificil'] as Dif[]).map(dd => {
                    const dsy = difStyle(dd); const on = taskDraft.difficulty === dd
                    return <button key={dd} onClick={() => setTaskDraft(d => ({ ...d, difficulty: d.difficulty === dd ? undefined : dd }))} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, padding: '9px 0', borderRadius: 9, cursor: 'pointer', border: on ? `1px solid ${dsy.c}` : '1px solid rgba(15,35,64,0.12)', background: on ? dsy.bg : '#fff' }}><DifDots d={dd} /><span style={{ font: '700 10px var(--font-ui)', color: on ? dsy.c : 'rgba(20,35,61,0.5)' }}>{dsy.label}</span></button>
                  })}
                </div>

                <label style={lbl}>Fecha de entrega</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <input type="date" value={taskDraft.due} onChange={e => setTaskDraft(d => ({ ...d, due: e.target.value }))} style={{ ...inpBig, flex: 1, fontWeight: 600, border: `1px solid ${dt.border}`, color: dt.c, background: dt.bg }} />
                  {taskDraft.due && <button onClick={() => setTaskDraft(d => ({ ...d, due: '' }))} style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', borderRadius: 9, padding: '9px 12px', fontSize: 12, fontWeight: 700, color: 'rgba(20,35,61,0.5)', whiteSpace: 'nowrap' }}>Quitar</button>}
                </div>

                {/* Estimado / Recordarme / Días de trabajo / Contribuye a objetivo — antes sólo se
                    podían tocar en el peek (renderTaskDetail); acá una tarea NUEVA todavía no existe
                    como fila en epics, así que estos controles siguen su mismo patrón de autoguardado
                    inmediato (patchEpic por campo) en vez de pasar por taskDraft/Guardar — sólo se
                    muestran editando una tarea que YA existe. */}
                {!isNew && (() => {
                  const found = findTask(taskEdit.epicId, taskEdit.tid!)
                  if (!found) return null
                  const { e: ep, t, i } = found
                  return (<>
                    <label style={lbl}>Estimado <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 600, color: 'rgba(20,35,61,0.4)' }}>· cuánto crees que te tomará</span></label>
                    {estMinReady.current ? (() => {
                      const has = typeof t.estMin === 'number' && t.estMin > 0
                      const cur = has ? t.estMin! : 0
                      const defMin = WEEK_EST_MIN(t.difficulty)
                      return (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          {renderEstControl(t.id!, t.estMin, defMin, m => setTaskEstMin(ep, i, m))}
                          {has && <span style={{ fontSize: 12.5, fontWeight: 700, color: '#2E6E6E' }}>= {fmtEst(cur)}</span>}
                          {has
                            ? <button onClick={() => { setEstCustomId(null); setTaskEstMin(ep, i, null) }} title="Volver al estimado por dificultad" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11.5, fontWeight: 700 }}>usar dificultad</button>
                            : <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.45)' }}>{defMin ? `usando ~${fmtEst(defMin)}` : 'elige un tiempo o pon dificultad'}</span>}
                        </div>
                      )
                    })() : <div style={{ fontSize: 12, color: 'rgba(20,35,61,0.5)' }}>Corre <code>sql/epicas-09-est-min.sql</code> en Supabase para poner tu estimado propio.</div>}

                    <label style={lbl}>Recordarme 🔔</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input type="datetime-local" value={isoToLocalInput(t.remindAt)} onChange={e => setTaskRemind(ep, i, e.target.value)} style={{ ...inpBig, flex: 1 }} />
                      {t.remindAt && <button onClick={() => setTaskRemind(ep, i, '')} title="Quitar recordatorio" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', borderRadius: 9, padding: '9px 12px', fontSize: 12, fontWeight: 700, color: 'rgba(20,35,61,0.5)', whiteSpace: 'nowrap' }}>Quitar</button>}
                    </div>

                    <label style={lbl}>Días de trabajo <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 600, color: 'rgba(20,35,61,0.4)' }}>· agéndala en varios días</span></label>
                    {dayPlansReady.current ? (() => {
                      const dps = dayPlansOf(t)
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>Repartir {estMinOf(t) > 0 ? `${fmtEst(estMinOf(t))} ` : ''}en:</span>
                            {[2, 3, 4, 5].map(n => (
                              <button key={n} onClick={() => splitIntoNDays(ep, i, n)} title={`Partir en ${n} días consecutivos, cada uno con su porción de horas`} style={{ cursor: 'pointer', borderRadius: 8, padding: '4px 10px', fontSize: 11.5, fontWeight: 700, border: '1px solid rgba(122,111,176,0.35)', background: 'rgba(122,111,176,0.08)', color: '#5F5596' }}>{n} días</button>
                            ))}
                            {dps.length > 0 && <button onClick={() => mutateDayPlans(ep, i, () => [])} title="Quitar todos los días de trabajo" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.5)', fontSize: 11, fontWeight: 700 }}>limpiar</button>}
                          </div>
                          {dps.length === 0 && <div style={{ fontSize: 12, color: 'rgba(20,35,61,0.45)' }}>Un solo día por ahora. Reparte arriba o agrega fechas abajo para trabajarla en varios días, cada uno con sus horas y dificultad.</div>}
                          {dps.map(dp => {
                            const workedMin = (t.progressLog || []).filter(x => x.d === dp.day).reduce((s, x) => s + (typeof (x as { min?: number }).min === 'number' ? (x as { min?: number }).min! : 0), 0)
                            const est = (typeof dp.estMin === 'number' && dp.estMin > 0) ? dp.estMin : estMinOf(t)
                            const isPast = dp.day < today
                            const done = !!dp.done
                            const met = done || (est > 0 && workedMin >= est) || (workedMin > 0 && est === 0)
                            const partial = !met && workedMin > 0
                            const state = met ? 'met' : partial ? 'partial' : (isPast ? 'missed' : 'plan')
                            const bg = state === 'met' ? 'rgba(46,110,110,0.08)' : state === 'partial' ? 'rgba(194,147,58,0.10)' : state === 'missed' ? 'rgba(176,82,46,0.06)' : 'rgba(15,35,64,0.03)'
                            const bd = state === 'met' ? 'rgba(46,110,110,0.35)' : state === 'partial' ? 'rgba(194,147,58,0.4)' : state === 'missed' ? 'rgba(176,82,46,0.28)' : 'rgba(15,35,64,0.08)'
                            return (
                              <div key={dp.day} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', padding: '6px 8px', borderRadius: 9, background: bg, border: `1px solid ${bd}` }}>
                                <button onClick={() => toggleDayPlanDone(ep, i, dp.day)} title={done ? 'Marcar como no trabajado ese día' : 'Marcar: sí trabajé este día'} style={{ flexShrink: 0, height: 18, width: 18, borderRadius: 5, cursor: 'pointer', border: met ? 'none' : partial ? '1.5px solid #C2933A' : '1.5px solid rgba(15,35,64,0.25)', background: met ? '#2E6E6E' : '#fff', color: met ? '#fff' : '#C2933A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{met ? <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg> : partial ? <span style={{ fontSize: 10, lineHeight: 1 }}>◐</span> : null}</button>
                                <input type="date" value={dp.day} onChange={ev => { const nd = ev.target.value; if (nd && nd !== dp.day) setDayPlanField(ep, i, dp.day, { day: nd }) }} aria-label="Día" style={{ flexShrink: 0, border: '1px solid rgba(15,35,64,0.12)', borderRadius: 7, padding: '4px 6px', fontSize: 11.5, fontWeight: 700, color: '#16365F', background: '#fff', outline: 'none' }} />
                                {isPast ? (
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    <span style={{ font: '700 11.5px var(--font-ui)', color: state === 'met' ? '#2E6E6E' : state === 'partial' ? '#A87A2C' : '#B0522E' }}>{state === 'met' ? '✅ Cumplió' : state === 'partial' ? '◐ Parcial' : '○ No se trabajó'}</span>
                                    {workedMin > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{fmtEst(workedMin)}{est > 0 ? ` de ~${fmtEst(est)}` : ''}</span>}
                                    {workedMin === 0 && est > 0 && <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.45)' }}>eran ~{fmtEst(est)}</span>}
                                  </span>
                                ) : (
                                  <>
                                    {renderEstControl(`${t.id}:${dp.day}`, dp.estMin, estMinOf(t), m => setDayPlanField(ep, i, dp.day, { estMin: m == null ? undefined : m }), true)}
                                    <select value={dp.difficulty || ''} onChange={ev => setDayPlanField(ep, i, dp.day, { difficulty: (ev.target.value || undefined) as EpicaDayPlan['difficulty'] })} title="Dificultad ese día" aria-label="Dificultad ese día" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', borderRadius: 7, padding: '4px 5px', fontSize: 11, fontWeight: 700, color: dp.difficulty ? '#16365F' : 'rgba(20,35,61,0.5)', background: '#fff', outline: 'none' }}>
                                      <option value="">Dif ·</option><option value="facil">Fácil</option><option value="media">Media</option><option value="dificil">Difícil</option>
                                    </select>
                                  </>
                                )}
                                <span style={{ flex: 1 }} />
                                <button onClick={() => removeDayPlan(ep, i, dp.day)} aria-label="Quitar día" title="Quitar día" style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.45)', fontSize: 13, lineHeight: 1 }}>✕</button>
                              </div>
                            )
                          })}
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 2 }}>
                            <input type="date" value="" onChange={ev => { if (ev.target.value) addDayPlan(ep, i, ev.target.value) }} aria-label="Agregar día de trabajo" style={{ cursor: 'pointer', border: '1px dashed rgba(15,35,64,0.22)', borderRadius: 7, padding: '5px 7px', fontSize: 11.5, fontWeight: 700, color: 'rgba(20,35,61,0.6)', background: '#fff', outline: 'none' }} />
                            <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.45)' }}>+ agregar un día para trabajarla</span>
                          </div>
                        </div>
                      )
                    })() : <div style={{ fontSize: 12, color: 'rgba(20,35,61,0.5)' }}>Corre <code>sql/epicas-10-day-plans.sql</code> en Supabase para agendarla en varios días.</div>}

                    {(ep.kpis || []).length > 0 && (() => {
                      const actual = milestoneOfTask(ep, t.id)
                      return (<>
                        <label style={lbl}>Contribuye a</label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <select value={actual?.id || ''} onChange={ev => setTaskMilestone(ep, t.id!, ev.target.value || null)} style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 9, padding: '7px 9px', fontSize: 12.5, fontWeight: 600, color: actual ? '#16365F' : 'rgba(20,35,61,0.5)', background: '#fff', outline: 'none', maxWidth: '100%' }}>
                            <option value="">— Ningún objetivo —</option>
                            {ep.kpis.map(m => <option key={m.id} value={m.id}>{m.t}</option>)}
                          </select>
                          {actual && (() => {
                            const mp = milestoneProgress(actual, ep); const hecho = milestoneDone(actual, ep)
                            return mp.hasMeta ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: hecho ? '#2E6E6E' : '#A87A2C' }}>
                                <span style={{ width: 54, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.10)', overflow: 'hidden', display: 'inline-block' }}><span style={{ display: 'block', width: `${mp.pct * 100}%`, height: '100%', background: hecho ? '#2E6E6E' : ep.color }} /></span>
                                {mp.cur}/{mp.target}{hecho ? ' ✦' : ''}
                              </span>
                            ) : null
                          })()}
                        </div>
                      </>)
                    })()}

                    {/* Objetivo DEL FEATURE: a propósito usa t.featureId (lo YA guardado), no
                        taskDraft.featureId — este control escribe de inmediato (setTaskFeatureMilestone
                        va derecho a Supabase, sin pasar por Guardar), así que si mostrara el feature
                        recién elegido en el draft pero sin confirmar, un pick aquí dejaría el vínculo
                        huérfano: la tarea seguiría apuntando al feature VIEJO hasta que alguien le
                        diera Guardar (o nunca, si cierras con Escape). */}
                    {(() => {
                      const feat = (ep.features || []).find(f => f.id === t.featureId)
                      if (!feat || !(feat.kpis || []).length) return null
                      const actualF = (feat.kpis || []).find(m => (m.taskIds || []).includes(t.id || ''))
                      const featEpica = { ...ep, tasks: ep.tasks.filter(x => x.featureId === feat.id) }
                      return (<>
                        <label style={lbl}>Contribuye a (del feature)</label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <select value={actualF?.id || ''} onChange={ev => setTaskFeatureMilestone(ep, feat.id, t.id!, ev.target.value || null)} style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 9, padding: '7px 9px', fontSize: 12.5, fontWeight: 600, color: actualF ? '#16365F' : 'rgba(20,35,61,0.5)', background: '#fff', outline: 'none', maxWidth: '100%' }}>
                            <option value="">— Ningún objetivo —</option>
                            {feat.kpis!.map(m => <option key={m.id} value={m.id}>{m.t}</option>)}
                          </select>
                          {actualF && (() => {
                            const mp = milestoneProgress(actualF, featEpica); const hecho = milestoneDone(actualF, featEpica)
                            return mp.hasMeta ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: hecho ? '#2E6E6E' : '#A87A2C' }}>
                                <span style={{ width: 54, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.10)', overflow: 'hidden', display: 'inline-block' }}><span style={{ display: 'block', width: `${mp.pct * 100}%`, height: '100%', background: hecho ? '#2E6E6E' : (feat.color || ep.color) }} /></span>
                                {mp.cur}/{mp.target}{hecho ? ' ✦' : ''}
                              </span>
                            ) : null
                          })()}
                        </div>
                      </>)
                    })()}
                  </>)
                })()}

                <TaskLinks links={taskDraft.links || []} onChange={ls => setTaskDraft(d => ({ ...d, links: ls }))} heredadas={obsidianHeredadas(epics.find(x => x.id === (taskEditTarget || taskEdit?.epicId)), taskDraft.featureId)} />

                {(() => { const st = taskDraft.subtasks || []; const done = st.filter(s => s.done).length; return (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <label style={lbl}>Subtareas{st.length > 0 && <span style={{ marginLeft: 7, color: '#2E6E6E', fontWeight: 800 }}>{done}/{st.length} · {Math.round((done / st.length) * 100)}%</span>}</label>
                    <button onClick={() => setTaskDraft(d => ({ ...d, subtasks: [...(d.subtasks || []), { t: '', done: false }] }))} style={{ cursor: 'pointer', border: '1px solid rgba(194,147,58,0.35)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 8, padding: '5px 10px', fontSize: 11, fontWeight: 700, marginTop: 16 }}>+ Subtarea</button>
                  </div>
                ) })()}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {(taskDraft.subtasks || []).map((s, i) => ({ s, i })).sort((a, b) => (a.s.done ? 1 : 0) - (b.s.done ? 1 : 0)).map(({ s, i }) => (
                    <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <button onClick={() => setTaskDraft(d => { const st = [...(d.subtasks || [])]; st[i] = { ...st[i], done: !st[i].done }; return { ...d, subtasks: st } })} title={s.done ? 'Hecha' : 'Marcar hecha'} style={{ flexShrink: 0, height: 22, width: 22, borderRadius: 6, cursor: 'pointer', border: s.done ? 'none' : '1.5px solid rgba(15,35,64,0.25)', background: s.done ? '#2E6E6E' : '#fff', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{s.done && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg>}</button>
                      <input value={s.t} onChange={e => setTaskDraft(d => { const st = [...(d.subtasks || [])]; st[i] = { ...st[i], t: e.target.value }; return { ...d, subtasks: st } })} placeholder="Paso o subtarea…" style={{ ...inpSmall, textDecoration: s.done ? 'line-through' : 'none', color: s.done ? 'rgba(20,35,61,0.4)' : '#14233D' }} />
                      <button aria-label="Eliminar subtarea" onClick={() => setTaskDraft(d => ({ ...d, subtasks: (d.subtasks || []).filter((_, j) => j !== i) }))} style={delBtn}>✕</button>
                    </div>
                  ))}
                </div>

                <label style={lbl}>Nota</label>
                <RichText value={taskDraft.note || ''} onChange={v => setTaskDraft(d => ({ ...d, note: v }))} placeholder="Negritas (B), cursiva (I) y viñetas (• Lista)…" minHeight={170} />
                </div>
                </div>

                {/* Información y Actividad de la tarea guardada (no del borrador): lo mismo que en su ficha. */}
                {!isNew && (() => {
                  const guardada = taskEdit.tid ? findTask(taskEdit.epicId, taskEdit.tid)?.t : undefined
                  return guardada ? (
                    <div style={{ marginTop: 18, paddingTop: 18, borderTop: '1px solid rgba(15,35,64,0.08)' }}>
                      <ActividadTarea task={guardada} variante="seccion" epicas={epics.map(x => ({ id: x.id, name: x.name, color: x.color, features: x.features }))} nombreTarea={id => findTaskById(id)?.t.t} />
                    </div>
                  ) : null
                })()}
                </div>

                <div style={{ display: 'flex', gap: 10, padding: '13px 26px', borderTop: '1px solid rgba(15,35,64,0.08)', flexShrink: 0, background: '#fff', flexWrap: 'wrap' }}>
                  {!isNew && <button onClick={deleteTask} style={{ cursor: 'pointer', border: '1px solid rgba(176,82,46,0.3)', background: 'rgba(176,82,46,0.08)', color: '#B0522E', borderRadius: 10, padding: '11px 14px', fontSize: 12.5, fontWeight: 700 }}>Eliminar</button>}
                  <span style={{ flex: 1 }} />
                  <button onClick={() => closeTaskEdit()} style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', borderRadius: 10, padding: '11px 16px', fontSize: 12.5, fontWeight: 700, color: 'rgba(20,35,61,0.6)' }}>Cancelar</button>
                  <button onClick={saveTask} style={{ ...goldBtn, padding: '11px 20px', fontSize: 12.5 }}>Guardar</button>
                </div>
            </div>
          </div>
        )
      })()}

      {triageOpen && (() => {
        return (
          <div onClick={() => setTriageOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 78, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Tareas sin fecha" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 560, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: 'calc(100dvh - 80px)' }}>
              <div style={{ height: 4, background: 'linear-gradient(90deg,#8b8379,#C2933A)' }} />
              <div style={{ padding: '18px 22px 12px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 5 }}>📥 Sin fecha</div>
                  <div className="serif" style={{ fontWeight: 600, fontSize: 22, lineHeight: 1, color: '#10233F' }}>Ponles un día antes de que se pudran</div>
                </div>
                <button aria-label="Cerrar" onClick={() => setTriageOpen(false)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
              </div>
              <div style={{ overflowY: 'auto', padding: '0 22px 20px' }}>
                {sinFechaTasks.map(({ e, t, i }) => { const dc = diasCon(t); const ps = prioStyle(t.priority)
                  return (
                    <div key={planKey(e.id, t)} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 4px', borderBottom: '1px solid rgba(15,35,64,0.05)' }}>
                      <span style={{ flexShrink: 0, width: 3, height: 28, borderRadius: 99, background: ps.accent }} />
                      <div onClick={() => { setTriageOpen(false); setTaskView({ eId: e.id, tid: t.id! }) }} style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}</div>
                        <div style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)', marginTop: 2 }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><span style={{ width: 6, height: 6, borderRadius: 99, background: e.color }} />{e.name}</span>{dc >= 1 ? ` · creada hace ${dc}d` : ''}</div>
                      </div>
                      <button onClick={() => planTaskToDay(e, i, today)} style={{ flexShrink: 0, cursor: 'pointer', border: '1px solid rgba(194,147,58,0.4)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 8, padding: '5px 10px', font: '700 11px var(--font-ui)' }}>Hoy</button>
                      <button onClick={() => planTaskToDay(e, i, addDays(today, 1))} style={{ flexShrink: 0, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: 'rgba(20,35,61,0.6)', borderRadius: 8, padding: '5px 10px', font: '700 11px var(--font-ui)' }}>Mañana</button>
                    </div>
                  )
                })}
                {sinFechaTasks.length === 0 && <div style={{ padding: '24px 4px', textAlign: 'center', fontSize: 13, color: '#2E6E6E', fontWeight: 600 }}>Todo tiene fecha ✦</div>}
              </div>
            </div>
          </div>
        )
      })()}
      {objsOpen && (() => {
        const riskTag = (o: typeof objetivosAll[number]) => o.days != null && o.days < 0 ? { t: `venció hace ${-o.days}d`, c: '#B0522E', bg: 'rgba(176,82,46,0.1)' } : o.days != null && o.days <= 14 ? { t: `en ${o.days}d`, c: '#A87A2C', bg: 'rgba(194,147,58,0.12)' } : o.days != null ? { t: fmtDue(o.k.due!), c: 'rgba(20,35,61,0.55)', bg: 'rgba(15,35,64,0.05)' } : { t: 'sin fecha', c: 'rgba(20,35,61,0.45)', bg: 'rgba(15,35,64,0.04)' }
        return (
          <div onClick={() => setObjsOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 78, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Objetivos en riesgo" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 560, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: 'calc(100dvh - 80px)' }}>
              <div style={{ height: 4, background: 'linear-gradient(90deg,#B0522E,#C2933A)' }} />
              <div style={{ padding: '18px 22px 12px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 5 }}>🎯 Objetivos</div>
                  <div className="serif" style={{ fontWeight: 600, fontSize: 22, lineHeight: 1, color: '#10233F' }}>Ordenados por riesgo</div>
                </div>
                <button aria-label="Cerrar" onClick={() => setObjsOpen(false)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
              </div>
              <div style={{ overflowY: 'auto', padding: '0 22px 20px' }}>
                {objetivosAll.map((o, i) => { const rt = riskTag(o)
                  return (
                    <div key={i} onClick={() => { setObjsOpen(false); setFeaturedId(o.e.id) }} style={{ display: 'flex', gap: 10, padding: '10px 4px', cursor: 'pointer', borderBottom: '1px solid rgba(15,35,64,0.05)' }}>
                      <span style={{ flexShrink: 0, width: 8, height: 8, borderRadius: 99, background: o.e.color, marginTop: 5 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 13.5, fontWeight: 600, color: '#16365F' }}>{o.k.t}</span>
                          <span style={{ fontSize: 10, fontWeight: 800, color: rt.c, background: rt.bg, borderRadius: 99, padding: '1px 8px' }}>{rt.t}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 5 }}>
                          <span style={{ flex: 1, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${o.pct * 100}%`, height: '100%', background: o.e.color }} /></span>
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)', whiteSpace: 'nowrap' }}>{o.hasMeta ? `${o.cur}/${o.target}` : `${Math.round(o.pct * 100)}%`}</span>
                          <span style={{ fontSize: 10, color: 'rgba(20,35,61,0.4)' }}>{o.e.name}{o.f ? ` · ${o.f.t}` : ''}</span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )
      })()}
      {weekCloseOpen && (() => {
        const mon = weekSummary.mon, sun = weekSummary.sun
        const pend = weekSummary.committed.length
        const staleEps = activeEpics.filter(e => pendCount(e) > 0 && e.status !== 'En pausa' && (() => { const d = daysSinceISO(epicLastActivity(e)); return d == null || d >= 10 })())
        // Respeta el mismo filtro de épica (chip) que ya usa renderPlanResumen (weekEpica) — sin
        // esto, cambiar el filtro ahí y luego abrir este modal mostraba un % y unos minutos
        // calculados sobre TODAS las épicas, distintos a lo que la pantalla de atrás ya mostraba.
        const weekScopedEpics = weekEpica !== 'todas' ? activeEpics.filter(e => e.id === weekEpica) : activeEpics
        // Cumplimiento: de lo que planeaste ESTA semana (plan cae en el rango), cuánto cerraste —
        // mismo criterio que usa renderPlanResumen, para que el % no "no cuadre" entre las dos vistas.
        const plannedThisWeek = weekScopedEpics.flatMap(e => (e.tasks || []).filter(t => t.status !== ARCHIVED && !!t.plan && t.plan >= mon && t.plan <= sun))
        const cumplimiento = plannedThisWeek.length ? Math.round(plannedThisWeek.filter(t => t.status === 'Terminada').length / plannedThisWeek.length * 100) : null
        // Minutos trabajados esta semana por épica — misma fuente (progressLog) que renderPlanResumen.
        const minPerEpica = weekScopedEpics
          .map(e => ({ e, min: (e.tasks || []).reduce((n, t) => n + (t.progressLog || []).reduce((s, l) => s + (l.d >= mon && l.d <= sun && typeof l.min === 'number' ? l.min : 0), 0), 0) }))
          .filter(x => x.min > 0).sort((a, b) => b.min - a.min)
        const weekMin = minPerEpica.reduce((s, x) => s + x.min, 0)
        const hmw = (m: number) => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m` }
        const sc = weekScores[mon] ?? null
        const scColor = sc == null ? '#94A3B8' : sc < 4 ? '#B0522E' : sc < 7 ? '#C2933A' : '#2E6E6E'
        const lbl = (txt: string, extra?: ReactNode) => (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, margin: '16px 0 6px' }}>
            <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>{txt}</span>
            {extra}
          </div>
        )
        const enSem = mon === mondayISO(today) ? 'esta semana' : 'esa semana'
        // Paso 1 de la revisión: el resumen que antes era el modal "Cerrar la semana" (mover el
        // arrastre vive ahora en el paso 2; cerrar la semana, en "Terminar revisión").
        const resumen = (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 10, marginTop: 6 }}>
              <div className="glass" style={{ borderRadius: 13, padding: '12px 13px' }}><span className="serif" style={{ fontSize: 26, color: '#2E6E6E' }}>✓ {weekSummary.closedN}</span><div style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.55)' }}>cerradas {enSem}</div></div>
              <div className="glass" style={{ borderRadius: 13, padding: '12px 13px' }}><span className="serif" style={{ fontSize: 26, color: pend ? '#A87A2C' : '#2E6E6E' }}>↻ {pend}</span><div style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.55)' }}>comprometidas sin cerrar</div></div>
            </div>
            {(cumplimiento != null || weekMin > 0) && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 10, marginTop: 10 }}>
                {cumplimiento != null && <div className="glass" style={{ borderRadius: 13, padding: '12px 13px' }}><span className="serif" style={{ fontSize: 26, color: cumplimiento >= 70 ? '#2E6E6E' : cumplimiento >= 40 ? '#C2933A' : '#B0522E' }}>{cumplimiento}%</span><div style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.55)' }}>cumplimiento de lo planeado</div></div>}
                {weekMin > 0 && <div className="glass" style={{ borderRadius: 13, padding: '12px 13px' }}><span className="serif" style={{ fontSize: 26, color: '#2E5A9E' }}>⏱ {hmw(weekMin)}</span><div style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.55)' }}>trabajadas {enSem}</div></div>}
              </div>
            )}
            {minPerEpica.length > 0 && (
              <div>
                {lbl('⏱ Minutos por épica')}
                <div style={{ borderRadius: 12, border: '1px solid rgba(15,35,64,0.09)', padding: '12px 13px', background: '#FBFAF6' }}>
                  {minPerEpica.map((x, k) => { const pct = weekMin > 0 ? Math.round(x.min / weekMin * 100) : 0; return (
                    <div key={x.e.id} style={{ marginBottom: k < minPerEpica.length - 1 ? 9 : 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11.5, marginBottom: 3 }}>
                        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#16365F' }}>{x.e.name}</span>
                        <span style={{ flexShrink: 0, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{pct}% · {hmw(x.min)}</span>
                      </div>
                      <div style={{ height: 7, borderRadius: 99, background: 'rgba(15,35,64,0.07)', overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: x.e.color }} /></div>
                    </div>
                  ) })}
                </div>
              </div>
            )}
            {staleEps.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: '#B0522E', marginBottom: 6 }}>Frentes desatendidos</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {staleEps.map(e => { const d = daysSinceISO(epicLastActivity(e)); return <button key={e.id} className="rv-chip" onClick={() => { setWeekCloseOpen(false); setFeaturedId(e.id) }} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', borderRadius: 99, padding: '4px 10px', minHeight: 30, fontSize: 11, fontWeight: 700, border: `1px solid ${hexA(e.color, 0.4)}`, background: hexA(e.color, 0.08), color: '#16365F' }}><span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} />{e.name}<span style={{ color: '#B0522E' }}>{d == null ? '·—' : `·${d}d`}</span></button> })}
                </div>
              </div>
            )}
            {pend === 0 && <div style={{ marginTop: 16, textAlign: 'center', fontSize: 13.5, color: '#2E6E6E', fontWeight: 600 }}>Cerraste todo lo comprometido ✦</div>}
            <button onClick={() => copyWeekRecap(staleEps)} style={{ cursor: 'pointer', width: '100%', marginTop: pend ? 16 : 8, padding: '10px', minHeight: 40, borderRadius: 11, border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: 'rgba(20,35,61,0.65)', fontSize: 12.5, fontWeight: 700 }}>📋 Copiar recap de la semana</button>
            <div>
              {lbl('⭐ Qué tan buena fue', sc != null ? <button className="rv-chip" onClick={() => setWeekScore(mon, null)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', minHeight: 30, font: '700 11px var(--font-ui)', color: 'rgba(20,35,61,0.45)' }}>quitar</button> : undefined)}
              <div style={{ borderRadius: 12, border: '1px solid rgba(15,35,64,0.09)', padding: '12px 14px', background: '#FBFAF6' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
                  <span className="serif" style={{ fontSize: 30, lineHeight: .9, fontWeight: 600, color: scColor }}>{sc == null ? '—' : sc.toFixed(1)}</span>
                  <span style={{ fontSize: 13, color: 'rgba(20,35,61,0.5)', fontWeight: 600 }}>/ 10</span>
                </div>
                <input type="range" min={1} max={10} step={0.1} value={sc ?? 5} onChange={e => setWeekScore(mon, Number(e.target.value))} style={{ width: '100%', accentColor: scColor, cursor: 'pointer' }} />
              </div>
            </div>
            <div>
              {lbl('✍️ Comentario de la semana')}
              <textarea className="rv-input" value={weekNotes[mon] || ''} onChange={e => setWeekNote(mon, e.target.value)} placeholder="¿Cómo fue la semana? Lo importante, qué quedó pendiente, qué cambiar la próxima…"
                style={{ width: '100%', minHeight: 90, resize: 'vertical', boxSizing: 'border-box', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 12, padding: '10px 12px', font: '400 13px/1.5 var(--font-ui)', color: '#16365F', background: '#FBFAF6', outline: 'none' }} />
            </div>
          </>
        )
        // Pasos 2–6: listas armadas en revListas (memo).
        if (!revListas) return null
        const { arrastre, estancadas, sinFecha, inisEnCurso, inisCerrar, inisSinPaso, featsVacios, objsSinMeta, sinFeature, proxLunes, proxPlaneadas } = revListas
        const cerradaLabel = weekClosed[mon]
          ? (() => { const dt = new Date(weekClosed[mon]); return `Semana cerrada${isNaN(dt.getTime()) ? '' : ` · ${dt.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}`}` })()
          : revisiones[mon] ? `Revisada · ${fmtDue(revisiones[mon])}` : undefined
        return (
          <RevisionSemanal
            semanaLabel={weekRangeLabel(mon)} cerradaLabel={cerradaLabel}
            hoy={today} proxLunes={proxLunes} lunesSiguiente={addDays(mondayISO(today), 7)}
            resumen={resumen}
            arrastre={arrastre} estancadas={estancadas} sinFecha={sinFecha}
            inisEnCurso={inisEnCurso} inisCerrar={inisCerrar} inisSinPaso={inisSinPaso}
            featsVacios={featsVacios} objsSinMeta={objsSinMeta} sinFeature={sinFeature}
            proxPlaneadas={proxPlaneadas}
            capaEncima={!!(taskView || taskEdit)}
            aviso={taskView || taskEdit ? null : toast}
            onAvisoAccion={() => { const fn = toast?.action?.fn; setToast(null); fn?.() }}
            onPlanear={revPlanear} onPasarTodas={moveWeekPendingToNext} onArchivar={revArchivar}
            onAbrir={(eId, tid) => setTaskView({ eId, tid })}
            onIniEstado={revIniEstado} onCrearPaso={crearPrimerPaso}
            onCerrarFeature={revCerrarFeature} onMeta={revMeta} onAsignarFeature={revAsignarFeature}
            onAjuste={() => { terminarRevision(mon); setPlanMode('ajuste'); setViewDate(proxLunes); setVistaOpen(true) }}
            onTerminar={() => terminarRevision(mon)}
            onClose={() => setWeekCloseOpen(false)}
          />
        )
      })()}
      {diaryOpen && (() => {
        const eps = Array.from(new Map(diaryEntries.map(d => [d.eId, { id: d.eId, name: d.eName, color: d.color }])).values())
        const rows = diaryEntries.filter(d => diaryEpica === 'todas' || d.eId === diaryEpica)
        const fmtDay = (day: string) => { const dd = daysSinceISO(day); return dd === 0 ? 'Hoy' : dd === 1 ? 'Ayer' : cap(new Date(day + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })) }
        let lastDay = ''
        return (
          <div onClick={() => setDiaryOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 78, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Diario de trabajo" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 560, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: 'calc(100dvh - 80px)' }}>
              <div style={{ height: 4, background: 'linear-gradient(90deg,#C2933A,#3E8E8E)' }} />
              <div style={{ padding: '18px 22px 10px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
                  <div>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 5 }}>📖 Diario de trabajo</div>
                    <div className="serif" style={{ fontWeight: 600, fontSize: 22, lineHeight: 1, color: '#10233F' }}>Tus notas y comentarios</div>
                  </div>
                  <button aria-label="Cerrar" onClick={() => setDiaryOpen(false)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                </div>
                {eps.length > 1 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button onClick={() => setDiaryEpica('todas')} style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 11px', fontSize: 11, fontWeight: 700, border: diaryEpica === 'todas' ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: diaryEpica === 'todas' ? '#10233F' : '#fff', color: diaryEpica === 'todas' ? '#fff' : 'rgba(20,35,61,0.55)' }}>Todas</button>
                    {eps.map(ep => { const on = diaryEpica === ep.id; return <button key={ep.id} onClick={() => setDiaryEpica(on ? 'todas' : ep.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 700, border: on ? `1.5px solid ${ep.color}` : '1px solid rgba(15,35,64,0.12)', background: on ? hexA(ep.color, 0.12) : '#fff', color: on ? ep.color : 'rgba(20,35,61,0.6)' }}><span style={{ width: 7, height: 7, borderRadius: 99, background: ep.color }} />{ep.name}</button> })}
                  </div>
                )}
              </div>
              <div style={{ overflowY: 'auto', padding: '0 22px 20px' }}>
                {rows.length === 0 && <div style={{ padding: '24px 4px', textAlign: 'center', fontSize: 13, color: 'rgba(20,35,61,0.5)' }}>Aún no hay notas ni comentarios. Escríbelos al avanzar en una tarea o desde el Modo foco.</div>}
                {rows.map((d, i) => {
                  const showDay = d.day !== lastDay; lastDay = d.day
                  return (
                    <div key={i}>
                      {showDay && <div style={{ font: '800 10px/1 var(--font-ui)', letterSpacing: '.06em', textTransform: 'uppercase', color: '#A87A2C', margin: '14px 0 6px' }}>{fmtDay(d.day)}</div>}
                      <div onClick={() => { setDiaryOpen(false); setTaskView({ eId: d.eId, tid: d.tid }) }} style={{ display: 'flex', gap: 9, padding: '8px 4px', cursor: 'pointer', borderBottom: '1px solid rgba(15,35,64,0.05)' }}>
                        <span style={{ flexShrink: 0, width: 7, height: 7, borderRadius: 99, background: d.color, marginTop: 5 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, color: '#14233D', lineHeight: 1.5 }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(d.text) }} />
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, fontSize: 10.5, color: 'rgba(20,35,61,0.5)', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 700, color: d.kind === 'comentario' ? '#7A6FB0' : '#2E6E6E' }}>{d.kind === 'comentario' ? '💬 comentario' : '✎ avance'}</span>
                            <span>· {d.tName}</span>
                            <span style={{ color: 'rgba(20,35,61,0.4)' }}>· {d.eName}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )
      })()}
      {dayCloseOpen && (() => {
        const refDay = viewDate                 // el día que se está cerrando (hoy o uno pasado)
        const refIsToday = refDay === today
        // TAREAS TRABAJADAS ese día — desde el HISTORIAL (misma fuente que /tiempo), no desde progressLog,
        // para que Épicas y /tiempo muestren lo MISMO y una tarea con tiempo hoy NO desaparezca al moverla.
        const worked = focus.workedTasksOnDay(refDay)
        const workedMinById = new Map(worked.map(w => [w.taskId, w.min]))
        const workedDoneById = new Map(worked.map(w => [w.taskId, w.done]))
        const workedSet = new Set(worked.map(w => w.taskId))
        const minToday = (t: EpicaTask) => (t.id && workedMinById.get(t.id)) || 0
        const cmpTaskById = new Map<string, { e: Epica; t: EpicaTask; i: number }>()
        epics.forEach(e => (e.tasks || []).forEach((t, i) => { if (t.id) cmpTaskById.set(t.id, { e, t, i }) }))
        // Filas de tareas trabajadas hoy (resueltas a su épica): terminadas vs avanzaste (sin cerrar).
        const workedRows = worked.map(w => cmpTaskById.get(w.taskId)).filter(Boolean) as { e: Epica; t: EpicaTask; i: number }[]
        const open = workedRows.filter(x => !(x.t.status === 'Terminada' || workedDoneById.get(x.t.id!)))
        const planDoneDay = workedRows.filter(x => x.t.status === 'Terminada' || workedDoneById.get(x.t.id!))
        // Sin tocar = planeadas hoy que NO tienen tiempo registrado hoy.
        const untouched = planPend.filter(x => !workedSet.has(x.t.id!))
        const totalMin = worked.reduce((s, w) => s + w.min, 0)
        const breakMinDay = focus.breakOnDay(refDay)
        const hmm = (m: number) => m >= 60 ? `${Math.round(m / 60 * 10) / 10}h` : `${m}m`
        const stat = (emoji: string, n: number, label: string, c: string) => (
          <div className="glass" style={{ borderRadius: 13, padding: '12px 13px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span className="serif" style={{ fontSize: 26, lineHeight: .9, color: c }}>{emoji} {n}</span>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.55)' }}>{label}</span>
          </div>
        )
        // Rutinas diarias (de todas las épicas) con su estado ESE día + tiempo dedicado (por nombre).
        const refMon = mondayISO(refDay)
        const refDi = (new Date(refDay + 'T00:00:00').getDay() + 6) % 7
        const routineRows: { e: Epica; ri: number; r: EpicaRoutine; done: boolean; min: number }[] = []
        for (const e of epics) (e.routines || []).forEach((r, ri) => { if ((r.t || '').trim()) routineRows.push({ e, ri, r, done: !!(r.weeks?.[refMon]?.[refDi]), min: focus.minByNameOn(r.t, refDay) }) })
        const shownRoutines = refIsToday ? routineRows : routineRows.filter(r => r.done || r.min > 0)
        const others = focus.otherOnDay(refDay)                 // general/rutinas por nombre (tiempo de /tiempo)
        const routineNames = new Set(routineRows.map(r => (r.r.t || '').trim().toLowerCase()))
        const generalRows = others.filter(o => !routineNames.has((o.name || '').trim().toLowerCase()))
        // % del tiempo por actividad (introspección): tareas (minToday) + general/rutinas (others).
        const breakdownAll = [
          ...workedRows.filter(x => minToday(x.t) > 0).map(x => ({ name: x.t.t, min: minToday(x.t), color: x.e.color, eId: x.e.id })),
          ...others.map(o => ({ name: o.name, min: o.min, color: '#94A3B8', eId: '' })),
        ].sort((a, b) => b.min - a.min)
        // Subtareas que marcaste hechas ESE día (para el resumen de logros del día).
        // OJO: doneAt se guarda en UTC (toISOString); hay que compararlo en día LOCAL, no cortar la cadena.
        const localDay = (isoStr?: string) => { if (!isoStr) return ''; const dt = new Date(isoStr); return isNaN(dt.getTime()) ? isoStr.slice(0, 10) : `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}` }
        const doneSubsAll: { task: string; sub: string; color: string; eId: string; tid: string }[] = []
        for (const e of epics) for (const t of e.tasks) for (const s of (t.subtasks || [])) if (s.done && localDay(s.doneAt) === refDay) doneSubsAll.push({ task: t.t, sub: s.t, color: e.color, eId: e.id, tid: t.id! })
        // FILTRO POR ÉPICA dentro del cierre: chips de las épicas presentes ese día.
        const dayEpicIds = new Set<string>(); planItems.forEach(x => dayEpicIds.add(x.e.id)); workedRows.forEach(x => dayEpicIds.add(x.e.id)); routineRows.forEach(r => dayEpicIds.add(r.e.id))
        const dayEpics = epics.filter(e => dayEpicIds.has(e.id))
        const epOK = (eId: string) => dcEpic === 'todas' || eId === dcEpic
        const fRoutines = shownRoutines.filter(r => epOK(r.e.id))
        const fOpen = open.filter(x => epOK(x.e.id))
        const fUntouched = untouched.filter(x => epOK(x.e.id))
        const fDone = planDoneDay.filter(x => epOK(x.e.id))
        const generalRowsF = dcEpic === 'todas' ? generalRows : []
        const breakdown = breakdownAll.filter(b => dcEpic === 'todas' || b.eId === dcEpic)
        const bdTotal = breakdown.reduce((s, b) => s + b.min, 0)
        const doneSubs = doneSubsAll.filter(s => epOK(s.eId))
        // PLANEADO vs TRABAJADO: "planeado" = lo que AGENDASTE en el Planificador de /tiempo (bloques
        // scheduled, vía focus.schedOnDay) — NO el estimado genérico de cada tarea. Solo aparecen las
        // tareas que agendaste o trabajaste ese día (no las 21 del backlog).
        const schedDay = focus.schedOnDay(refDay)
        // AGENDASTE PERO NO TRABAJASTE: bloques del Planificador con tarea que no registró tiempo ese
        // día. Paridad con /tiempo: mismo dato (focus.schedOnDay), mismo cálculo.
        const schedNW = (() => {
          const m = new Map<string, { taskId: string; name: string; min: number }>()
          for (const s of schedDay) {
            if (!s.taskId || workedSet.has(s.taskId)) continue
            const ref = cmpTaskById.get(s.taskId)
            if (ref && (ref.t.status === 'Terminada' || ref.t.status === ARCHIVED)) continue
            const cur = m.get(s.taskId) || { taskId: s.taskId, name: ref?.t.t || 'Tarea', min: 0 }
            cur.min += s.min; m.set(s.taskId, cur)
          }
          return [...m.values()].sort((a, b) => b.min - a.min)
        })()
        const schedNWF = schedNW.filter(x => epOK(cmpTaskById.get(x.taskId)?.e.id || ''))
        const schedByTask = (tid: string) => schedDay.filter(s => s.taskId === tid).reduce((a, b) => a + b.min, 0)
        const cmpIds = new Set<string>()
        schedDay.forEach(s => { if (s.taskId) cmpIds.add(s.taskId) })
        worked.forEach(w => cmpIds.add(w.taskId))
        const cmpRows = ([...cmpIds].map(tid => { const ref = cmpTaskById.get(tid); return ref ? { e: ref.e, t: ref.t, i: ref.i, est: schedByTask(tid), real: minToday(ref.t), done: ref.t.status === 'Terminada' || !!workedDoneById.get(tid) } : null }).filter(Boolean) as { e: Epica; t: EpicaTask; i: number; est: number; real: number; done: boolean }[]).filter(r => epOK(r.e.id)).sort((a, b) => (b.est + b.real) - (a.est + a.real))
        const otherMinDay = others.reduce((s, o) => s + o.min, 0)
        const genSchedPlan = schedDay.filter(s => !s.taskId).reduce((a, b) => a + b.min, 0)
        const showGenCmp = dcEpic === 'todas' && (genSchedPlan > 0 || otherMinDay > 0)
        const plannedMin = cmpRows.reduce((s, r) => s + r.est, 0) + (showGenCmp ? genSchedPlan : 0)
        const realTaskMin = cmpRows.reduce((s, r) => s + r.real, 0) + (showGenCmp ? otherMinDay : 0)
        const planPct = plannedMin > 0 ? Math.min(150, Math.round(realTaskMin / plannedMin * 100)) : 0
        const secLbl = (txt: string, extra?: ReactNode) => (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
            <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>{txt}</span>
            {extra}
          </div>
        )
        const box = (children: ReactNode) => <div style={{ borderRadius: 12, border: '1px solid rgba(15,35,64,0.09)', overflow: 'hidden' }}>{children}</div>
        // Fila de tarea con checkbox = Terminada (marcar/desmarcar), nombre (→ peek) y 📅 mover.
        const taskRow = (x: { e: Epica; t: EpicaTask; i: number }) => {
          const done = x.t.status === 'Terminada'; const mt = minToday(x.t)
          return (
            <div key={planKey(x.e.id, x.t)} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 10px', borderBottom: '1px solid rgba(15,35,64,0.05)' }}>
              <input type="checkbox" checked={done} onChange={() => setTaskStatus(x.e, x.i, done ? (x.t.planPrev || 'En curso') : 'Terminada')} title={done ? 'Reabrir' : 'Marcar terminada'} style={{ width: 16, height: 16, accentColor: x.e.color, cursor: 'pointer', flexShrink: 0 }} />
              <span style={{ width: 7, height: 7, borderRadius: 99, background: x.e.color, flexShrink: 0 }} />
              <span onClick={() => setDcPeek({ eId: x.e.id, tid: x.t.id! })} title="Ver la actividad" style={{ flex: 1, minWidth: 0, fontSize: 13, color: done ? 'rgba(20,35,61,0.45)' : '#16365F', textDecoration: done ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}>{x.t.t}</span>
              {mt > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, color: '#2E6E6E', flexShrink: 0 }}>⏱ {hmm(mt)}</span>}
              <label onClick={ev => ev.stopPropagation()} title="Cambiar el día de esta actividad" style={{ position: 'relative', flexShrink: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: 8, border: '1px solid rgba(15,35,64,0.14)', background: '#fff', fontSize: 13 }}>📅
                <input type="date" defaultValue={x.t.plan || refDay} aria-label="Cambiar día" onChange={e => { const d = e.target.value; if (d && d !== x.t.plan) moveOne(x.e, x.t.id!, d) }} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%', border: 'none', padding: 0 }} />
              </label>
            </div>
          )
        }
        // Fila de rutina con checkbox = hecha ESE día (marcar/desmarcar).
        const routineRow = (x: { e: Epica; ri: number; r: EpicaRoutine; done: boolean; min: number }) => (
          <div key={'r' + x.e.id + x.ri} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 10px', borderBottom: '1px solid rgba(15,35,64,0.05)' }}>
            <input type="checkbox" checked={x.done} onChange={() => toggleRoutineWeekDay(x.e, x.ri, refMon, refDi)} title={x.done ? 'Desmarcar' : 'Marcar hecha'} style={{ width: 16, height: 16, accentColor: x.e.color, cursor: 'pointer', flexShrink: 0 }} />
            <span style={{ width: 7, height: 7, borderRadius: 99, background: x.e.color, flexShrink: 0 }} />
            <span onClick={() => setRoutineStat({ eId: x.e.id, ri: x.ri })} title="Ver la rutina" style={{ flex: 1, minWidth: 0, fontSize: 13, color: x.done ? 'rgba(20,35,61,0.5)' : '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}>{x.r.t}</span>
            {x.min > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, color: '#2E6E6E', flexShrink: 0 }}>⏱ {hmm(x.min)}</span>}
          </div>
        )
        // Fila con casilla de SELECCIÓN (para mover varias a otro día) — usada en "No las tocaste".
        const dcSelRefs = () => [...dcSel].map(k => keyToTask(k)).filter(Boolean) as { e: Epica; t: EpicaTask; i: number }[]
        // Mueve las SELECCIONADAS a `day`. Resuelve por id (robusto) y mueve TAMBIÉN la sesión por día
        // (dayPlan) de refDay si existe — si no, la tarea seguiría apareciendo hoy y "no se movería".
        const moveSel = (day: string) => {
          const byE = new Map<string, string[]>()
          ;[...dcSel].forEach(k => { const c = k.lastIndexOf(':'); const eId = k.slice(0, c), tid = k.slice(c + 1); const a = byE.get(eId) || []; a.push(tid); byE.set(eId, a) })
          let n = 0
          byE.forEach((tids, eId) => {
            const fresh = epicsRef.current.find(x => x.id === eId); if (!fresh) return
            const tasks = clone(fresh.tasks)
            tids.forEach(tid => {
              const t = tasks.find(x => x.id === tid); if (!t || t.status === 'Terminada') return
              if (Array.isArray(t.dayPlans) && t.dayPlans.some(dp => dp.day === refDay)) { t.dayPlans = t.dayPlans.map(dp => dp.day === refDay ? { ...dp, day } : dp); if (t.plan === refDay || !t.plan) t.plan = day }
              else t.plan = day
              if (!t.priority) t.priority = prioFromDue(t.due)
              applyPlanStatus(t, day); n++
            })
            patchEpic(eId, { tasks })
          })
          setDcSel(new Set()); if (n) showToast(`Moví ${n} ${n === 1 ? 'tarea' : 'tareas'} a ${relLong(day).toLowerCase()}`)
        }
        // Mueve UNA tarea (por id) a `day` — también la sesión por día de refDay si existe.
        const moveOne = (e: Epica, tid: string, day: string) => {
          const fresh = epicsRef.current.find(x => x.id === e.id); if (!fresh) return
          const tasks = clone(fresh.tasks); const t = tasks.find(x => x.id === tid); if (!t) return
          if (Array.isArray(t.dayPlans) && t.dayPlans.some(dp => dp.day === refDay)) { t.dayPlans = t.dayPlans.map(dp => dp.day === refDay ? { ...dp, day } : dp); if (t.plan === refDay || !t.plan) t.plan = day }
          else t.plan = day
          if (!t.priority) t.priority = prioFromDue(t.due)
          applyPlanStatus(t, day); patchEpic(e.id, { tasks }); showToast(`Movida a ${relLong(day).toLowerCase()}`)
        }
        const selRow = (x: { e: Epica; t: EpicaTask; i: number }) => {
          const key = planKey(x.e.id, x.t); const sel = dcSel.has(key)
          return (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 10px', borderBottom: '1px solid rgba(15,35,64,0.05)', background: sel ? 'rgba(46,90,158,0.06)' : 'transparent' }}>
              <input type="checkbox" checked={sel} onChange={() => setDcSel(s => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n })} title="Seleccionar para mover" style={{ width: 16, height: 16, accentColor: '#2E5A9E', cursor: 'pointer', flexShrink: 0 }} />
              <span style={{ width: 7, height: 7, borderRadius: 99, background: x.e.color, flexShrink: 0 }} />
              <span onClick={() => setDcPeek({ eId: x.e.id, tid: x.t.id! })} title="Ver la actividad" style={{ flex: 1, minWidth: 0, fontSize: 13, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}>{x.t.t}</span>
              <label onClick={ev => ev.stopPropagation()} title="Cambiar el día de esta actividad" style={{ position: 'relative', flexShrink: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: 8, border: '1px solid rgba(15,35,64,0.14)', background: '#fff', fontSize: 13 }}>📅
                <input type="date" defaultValue={x.t.plan || refDay} aria-label="Cambiar día" onChange={e => { const d = e.target.value; if (d && d !== x.t.plan) moveOne(x.e, x.t.id!, d) }} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%', border: 'none', padding: 0 }} />
              </label>
            </div>
          )
        }
        return (
          <>
          <div onClick={() => setDayCloseOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 78, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '20px 16px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Cierre del día" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 1180, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
              <div style={{ height: 4, background: 'linear-gradient(90deg,#3E8E8E,#C2933A)' }} />
              <div style={{ padding: '18px 22px 22px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 16 }}>
                  <div>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 5 }}>Cierre del día</div>
                    <div className="serif" style={{ fontWeight: 600, fontSize: 24, lineHeight: 1, color: '#10233F' }}>{cap(new Date(refDay + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }))}</div>
                    {dayClosed[refDay]
                      ? <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 8, borderRadius: 99, padding: '3px 11px', background: 'rgba(46,110,110,0.12)', border: '1px solid rgba(46,110,110,0.35)', font: '800 11.5px var(--font-ui)', color: '#2E6E6E' }}>✓ Día cerrado{(() => { const dt = new Date(dayClosed[refDay]); return isNaN(dt.getTime()) ? '' : ` · ${dt.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}` })()}</div>
                      : (!refIsToday && <div style={{ marginTop: 6, fontSize: 11.5, color: '#B0522E', fontWeight: 700 }}>Este día quedó sin cerrar</div>)}
                    {refIsToday
                      ? (focus.workedTodayMin > 0 && (() => { const otherM = Math.max(0, focus.workedTodayMin - totalMin); return (
                          <div style={{ marginTop: 6, fontSize: 12.5, color: '#2E6E6E', fontWeight: 700 }}>⏱ {hmm(focus.workedTodayMin)} trabajadas hoy{otherM > 0 ? <span style={{ fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}> · {hmm(totalMin)} en tareas, {hmm(otherM)} general/rutinas</span> : null}</div>
                        ) })())
                      : (totalMin > 0 && <div style={{ marginTop: 6, fontSize: 12.5, color: '#2E6E6E', fontWeight: 700 }}>⏱ {hmm(totalMin)} de trabajo registrado ese día</div>)}
                    {refIsToday
                      ? (focus.breakTodayMin > 0 && <div style={{ marginTop: 3, fontSize: 12.5, color: '#2E6E5A', fontWeight: 700 }}>☕ {hmm(focus.breakTodayMin)} de break hoy</div>)
                      : (breakMinDay > 0 && <div style={{ marginTop: 3, fontSize: 12.5, color: '#2E6E5A', fontWeight: 700 }}>☕ {hmm(breakMinDay)} de break ese día</div>)}
                  </div>
                  <button aria-label="Cerrar" onClick={() => setDayCloseOpen(false)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
                  {stat('✓', fDone.length, 'terminadas', '#2E6E6E')}
                  {stat('◐', fOpen.length, 'sin terminar', '#A87A2C')}
                  {stat('○', fUntouched.length, 'sin tocar', 'rgba(20,35,61,0.55)')}
                </div>
                {/* FILTRO POR ÉPICA: ver solo las tareas/rutinas de una épica ese día. */}
                {dayEpics.length > 1 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
                    <button onClick={() => setDcEpic('todas')} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 12px', font: '700 11.5px var(--font-ui)', border: dcEpic === 'todas' ? 'none' : '1px solid rgba(15,35,64,0.14)', background: dcEpic === 'todas' ? '#16365F' : '#fff', color: dcEpic === 'todas' ? '#fff' : 'rgba(20,35,61,0.6)' }}>Todas</button>
                    {dayEpics.map(e => (
                      <button key={e.id} onClick={() => setDcEpic(e.id)} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 12px', font: '700 11.5px var(--font-ui)', border: dcEpic === e.id ? 'none' : '1px solid rgba(15,35,64,0.14)', background: dcEpic === e.id ? e.color : '#fff', color: dcEpic === e.id ? '#fff' : 'rgba(20,35,61,0.6)', display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 7, height: 7, borderRadius: 99, background: dcEpic === e.id ? '#fff' : e.color }} />{e.name}</button>
                    ))}
                  </div>
                )}
                {/* Cuerpo en 2 columnas: IZQ listas con checkbox (marcar/desmarcar) · DER introspección (% por actividad) + comentario. */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginTop: 18, alignItems: 'flex-start' }}>
                  <div style={{ flex: '1 1 360px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {fRoutines.length > 0 && (
                      <div>
                        {secLbl('Rutinas del día', <span style={{ fontSize: 10.5, fontWeight: 700, color: '#2E6E6E' }}>{fRoutines.filter(r => r.done).length}/{fRoutines.length} hechas</span>)}
                        {box(fRoutines.map(routineRow))}
                        <div style={{ marginTop: 5, fontSize: 10.5, color: 'rgba(20,35,61,0.45)' }}>Marca o desmarca lo que hiciste hoy.</div>
                      </div>
                    )}
                    {generalRowsF.length > 0 && (
                      <div>
                        {secLbl('General', <span style={{ fontSize: 10.5, fontWeight: 700, color: '#5B6B7A' }}>⏱ {hmm(generalRowsF.reduce((s, o) => s + o.min, 0))}</span>)}
                        {box(generalRowsF.map((o, k) => (
                          <div key={o.name + k} onClick={() => openOtherBlock(o.name)} title="Describir qué hiciste" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 11px', cursor: 'pointer', borderBottom: k < generalRowsF.length - 1 ? '1px solid rgba(15,35,64,0.05)' : 'none' }}>
                            <span style={{ width: 7, height: 7, borderRadius: 99, background: '#94A3B8', flexShrink: 0 }} />
                            <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.name}</span>
                            <span style={{ fontSize: 10.5, fontWeight: 800, color: '#2E6E6E', flexShrink: 0 }}>⏱ {hmm(o.min)}</span>
                            <span style={{ fontSize: 15, color: 'rgba(20,35,61,0.3)', flexShrink: 0 }}>›</span>
                          </div>
                        )))}
                        <div style={{ marginTop: 5, fontSize: 10.5, color: 'rgba(20,35,61,0.45)' }}>Clic para describir con subtareas/nota (tarea “General”).</div>
                      </div>
                    )}
                    {fDone.length > 0 && (<div>{secLbl('✓ Terminadas')}{box(fDone.map(taskRow))}</div>)}
                    {fOpen.length > 0 && (<div>{secLbl('◐ Avanzaste pero no cerraste')}{box(fOpen.map(taskRow))}</div>)}
                    {schedNWF.length > 0 && (
                      <div>
                        {secLbl('📅 Agendaste pero no trabajaste', <span style={{ fontSize: 10.5, fontWeight: 700, color: '#B0522E' }}>{schedNWF.length}</span>)}
                        {box(schedNWF.map(x => {
                          const ref = cmpTaskById.get(x.taskId)
                          return (
                            <div key={'snw:' + x.taskId} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 10px', borderBottom: '1px solid rgba(15,35,64,0.05)' }}>
                              <span style={{ width: 7, height: 7, borderRadius: 99, background: ref?.e.color || '#B0522E', flexShrink: 0 }} />
                              <span onClick={() => ref && setDcPeek({ eId: ref.e.id, tid: x.taskId })} title="Ver la tarea" style={{ flex: 1, minWidth: 0, fontSize: 13, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}>{x.name}</span>
                              <span title="Tiempo que agendaste y no trabajaste" style={{ fontSize: 10.5, fontWeight: 800, color: '#B0522E', flexShrink: 0 }}>⏱ {hmm(x.min)} sin trabajar</span>
                              {ref && <label onClick={ev => ev.stopPropagation()} title="Mover a otro día" style={{ position: 'relative', flexShrink: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: 8, border: '1px solid rgba(15,35,64,0.14)', background: '#fff', fontSize: 13 }}>📅
                                <input type="date" defaultValue={ref.t.plan || refDay} aria-label="Cambiar día" onChange={e => { const d = e.target.value; if (d && d !== ref.t.plan) moveOne(ref.e, x.taskId, d) }} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%', border: 'none', padding: 0 }} />
                              </label>}
                            </div>
                          )
                        }))}
                        <div style={{ marginTop: 5, fontSize: 10.5, color: 'rgba(20,35,61,0.45)' }}>Las agendaste en el Planificador pero no les registraste tiempo.</div>
                      </div>
                    )}
                    {fUntouched.length > 0 && (
                      <div>
                        {secLbl(refIsToday ? '○ No las tocaste hoy' : '○ Sin tocar', (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <button onClick={() => setDcSel(s => s.size >= fUntouched.length ? new Set() : new Set(fUntouched.map(x => planKey(x.e.id, x.t))))} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--font-ui)', color: 'rgba(20,35,61,0.5)' }}>{dcSel.size >= fUntouched.length && fUntouched.length ? 'ninguna' : 'todas'}</button>
                            {fUntouched.length > 8 && <button onClick={() => setDcShowAll(v => !v)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--font-ui)', color: '#2E5A9E' }}>{dcShowAll ? 'ver menos ▴' : `ver todas (${fUntouched.length}) ▾`}</button>}
                          </div>
                        ))}
                        {dcSel.size > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '8px 10px', marginBottom: 8, borderRadius: 10, background: 'rgba(46,90,158,0.08)', border: '1px solid rgba(46,90,158,0.22)' }}>
                            <span style={{ fontSize: 11.5, fontWeight: 800, color: '#2E5A9E' }}>{dcSel.size} seleccionadas</span>
                            <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>mover a</span>
                            {Array.from({ length: 5 }, (_, k) => addDays(today, k + (refIsToday ? 1 : 0))).map(d => {
                              const lbl = d === today ? 'Hoy' : d === addDays(today, 1) ? 'Mañana' : cap(new Date(d + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short' }).replace('.', '')) + ' ' + dayNum(d)
                              return <button key={d} onClick={() => moveSel(d)} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 10px', font: '700 11px var(--font-ui)', border: '1px solid rgba(46,90,158,0.3)', background: '#fff', color: '#2E5A9E' }}>{lbl}</button>
                            })}
                            <button onClick={() => { const msgs: string[] = []; patchTasksByEpic(dcSelRefs(), t => { const m = applyTaskStatus(t, 'Terminada'); if (m) msgs.push(m) }); setDcSel(new Set()); if (msgs.length) showToast(msgs[msgs.length - 1]) }} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 10px', font: '700 11px var(--font-ui)', border: 'none', background: '#2E6E6E', color: '#fff' }}>✓ Terminar</button>
                            <button onClick={() => setDcSel(new Set())} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '600 11px var(--font-ui)', color: 'rgba(20,35,61,0.5)' }}>Limpiar</button>
                          </div>
                        )}
                        {box((dcShowAll ? fUntouched : fUntouched.slice(0, 8)).map(selRow))}
                      </div>
                    )}
                    {fDone.length === 0 && fOpen.length === 0 && fUntouched.length === 0 && fRoutines.length === 0 && generalRowsF.length === 0 && <div style={{ fontSize: 13, color: 'rgba(20,35,61,0.5)', textAlign: 'center', padding: '10px 0' }}>Sin actividades este día.</div>}
                  </div>
                  <div style={{ flex: '1 1 280px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {plannedMin > 0 && (
                      <div>
                        {secLbl('🎯 Planeado vs trabajado', <button onClick={() => setDcCompare(true)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--font-ui)', color: '#2E5A9E' }}>ver detalle ▸</button>)}
                        <div style={{ borderRadius: 12, border: '1px solid rgba(15,35,64,0.09)', padding: '12px 14px', background: '#FBFAF6' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                            <div><div className="serif" style={{ fontSize: 22, color: '#2E6E6E', lineHeight: 1 }}>{hmm(realTaskMin)}</div><div style={{ fontSize: 10, color: 'rgba(20,35,61,0.5)' }}>trabajado</div></div>
                            <div style={{ fontSize: 18, color: 'rgba(15,35,64,0.25)' }}>/</div>
                            <div style={{ textAlign: 'right' }}><div className="serif" style={{ fontSize: 22, color: '#A87A2C', lineHeight: 1 }}>{hmm(plannedMin)}</div><div style={{ fontSize: 10, color: 'rgba(20,35,61,0.5)' }}>agendado</div></div>
                          </div>
                          <div style={{ height: 8, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}><div style={{ width: `${Math.min(100, planPct)}%`, height: '100%', background: planPct >= 100 ? '#2E6E6E' : planPct >= 60 ? '#C2933A' : '#B0522E' }} /></div>
                          <div style={{ marginTop: 5, fontSize: 11, color: 'rgba(20,35,61,0.55)', fontWeight: 600 }}>{planPct}% de lo que agendaste{realTaskMin >= plannedMin ? ' · ✓ cumpliste' : ` · faltan ${hmm(Math.max(0, plannedMin - realTaskMin))}`}</div>
                          <div style={{ marginTop: 3, fontSize: 10, color: 'rgba(20,35,61,0.4)' }}>Agendado = los bloques que pusiste en el Planificador de /tiempo.</div>
                        </div>
                      </div>
                    )}
                    <div>
                      {secLbl('⏱ Tu día en tiempo', bdTotal > 0 ? <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{hmm(bdTotal)}</span> : undefined)}
                      {breakdown.length > 0 ? (
                        <div style={{ borderRadius: 12, border: '1px solid rgba(15,35,64,0.09)', padding: '12px 13px', background: '#FBFAF6' }}>
                          {breakdown.map((b, k) => { const pct = bdTotal > 0 ? Math.round(b.min / bdTotal * 100) : 0; return (
                            <div key={b.name + k} style={{ marginBottom: k < breakdown.length - 1 ? 9 : 0 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11.5, marginBottom: 3 }}>
                                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#16365F' }}>{b.name}</span>
                                <span style={{ flexShrink: 0, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>{pct}% · {hmm(b.min)}</span>
                              </div>
                              <div style={{ height: 7, borderRadius: 99, background: 'rgba(15,35,64,0.07)', overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: b.color }} /></div>
                            </div>
                          )})}
                        </div>
                      ) : <div style={{ fontSize: 12, color: 'rgba(20,35,61,0.45)', padding: '8px 2px' }}>Aún no hay tiempo registrado este día. Regístralo en /tiempo para ver el desglose.</div>}
                    </div>
                    {doneSubs.length > 0 && (
                      <div>
                        {secLbl('✓ Subtareas que terminaste', <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span style={{ fontSize: 10.5, fontWeight: 700, color: '#2E6E6E' }}>{doneSubs.length}</span>{doneSubs.length > 4 && <button onClick={() => setDcSubsAll(v => !v)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--font-ui)', color: '#2E5A9E' }}>{dcSubsAll ? 'ver menos ▴' : 'ver todas ▾'}</button>}</div>)}
                        <div style={{ borderRadius: 12, border: '1px solid rgba(15,35,64,0.09)', overflow: 'hidden' }}>
                          {(dcSubsAll ? doneSubs : doneSubs.slice(0, 4)).map((s, k, arr) => (
                            <div key={k} onClick={() => setDcPeek({ eId: s.eId, tid: s.tid })} title="Ver la actividad" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 11px', cursor: 'pointer', borderBottom: k < arr.length - 1 ? '1px solid rgba(15,35,64,0.05)' : 'none' }}>
                              <span style={{ color: '#2E6E6E', fontSize: 12, flexShrink: 0 }}>✓</span>
                              <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.sub}<span style={{ color: 'rgba(20,35,61,0.4)' }}> · {s.task}</span></span>
                              <span style={{ width: 7, height: 7, borderRadius: 99, background: s.color, flexShrink: 0 }} />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {(() => { const sc = dayScores[refDay] ?? null; const scColor = sc == null ? '#94A3B8' : sc < 4 ? '#B0522E' : sc < 7 ? '#C2933A' : '#2E6E6E'; return (
                      <div>
                        {secLbl('⭐ Qué tan productivo fue', sc != null ? <button onClick={() => setDayScore(refDay, null)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--font-ui)', color: 'rgba(20,35,61,0.45)' }}>quitar</button> : undefined)}
                        <div style={{ borderRadius: 12, border: '1px solid rgba(15,35,64,0.09)', padding: '12px 14px', background: '#FBFAF6' }}>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
                            <span className="serif" style={{ fontSize: 34, lineHeight: .9, fontWeight: 600, color: scColor }}>{sc == null ? '—' : sc.toFixed(1)}</span>
                            <span style={{ fontSize: 13, color: 'rgba(20,35,61,0.5)', fontWeight: 600 }}>/ 10</span>
                          </div>
                          <input type="range" min={1} max={10} step={0.1} value={sc ?? 5} onChange={e => setDayScore(refDay, Number(e.target.value))} style={{ width: '100%', accentColor: scColor, cursor: 'pointer' }} />
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, color: 'rgba(20,35,61,0.4)', marginTop: 2 }}><span>1</span><span>5</span><span>10</span></div>
                        </div>
                      </div>
                    ) })()}
                    <div>
                      {secLbl('✍️ Comentario del día')}
                      <textarea value={dayNotes[refDay] || ''} onChange={e => setDayNote(refDay, e.target.value)} placeholder="¿Cómo te fue hoy? Lo importante, qué quedó pendiente, cómo te sentiste…"
                        style={{ width: '100%', minHeight: 120, resize: 'vertical', boxSizing: 'border-box', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 12, padding: '10px 12px', font: '400 13px/1.5 var(--font-ui)', color: '#16365F', background: '#FBFAF6', outline: 'none' }} />
                    </div>
                  </div>
                </div>
                {/* ARRASTRE: pendientes de días anteriores que no cerraste. Reasígnalas de un toque. */}
                {arrastradas.length > 0 && (
                  <div style={{ marginTop: 18, borderRadius: 12, background: 'rgba(176,82,46,0.05)', border: '1px solid rgba(176,82,46,0.25)', padding: '11px 13px' }}>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: '#B0522E', marginBottom: 8 }}>⏳ Arrastre de días anteriores · mover {arrastradas.length} a…</div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {Array.from({ length: 8 }, (_, k) => addDays(today, k)).map(d => {
                        const isTd = d === today
                        const lbl = isTd ? 'Hoy' : d === addDays(today, 1) ? 'Mañana' : cap(new Date(d + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short' }).replace('.', '')) + ' ' + dayNum(d)
                        return <button key={d} onClick={() => moveArrastradasTo(d)} style={{ cursor: 'pointer', borderRadius: 9, padding: '8px 12px', font: '700 12px var(--font-ui)', border: isTd ? 'none' : '1px solid rgba(176,82,46,0.3)', background: isTd ? 'linear-gradient(135deg,#c9713f,#B0522E)' : '#fff', color: isTd ? '#fff' : '#B0522E' }}>{lbl}</button>
                      })}
                    </div>
                  </div>
                )}
                {/* FOOTER: botón para cerrar el día. Si hay pendientes, pregunta a qué día moverlas TODAS. */}
                <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid rgba(15,35,64,0.08)' }}>
                  {!dcClose ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.6)', fontWeight: 600 }}>{planPend.length > 0 ? `${planPend.length} ${planPend.length === 1 ? 'pendiente' : 'pendientes'} sin cerrar` : 'Cerraste todo ✦'}</span>
                      <button onClick={() => { if (planPend.length > 0) setDcClose(true); else { markDayClosed(refDay, true, schedNW); celebrateClose(); setDayCloseOpen(false) } }} style={{ cursor: 'pointer', border: 'none', borderRadius: 11, padding: '11px 20px', font: '800 13.5px var(--font-ui)', background: 'linear-gradient(135deg,#3E8E8E,#2E6E6E)', color: '#fff', boxShadow: '0 8px 20px -8px rgba(46,110,110,.6)' }}>{dayClosed[refDay] ? '✓ Cerrar de nuevo' : '✓ Cerrar el día'}</button>
                    </div>
                  ) : (
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#10233F', marginBottom: 8 }}>¿Mover las {planPend.length} pendientes a otro día?</div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {Array.from({ length: 8 }, (_, k) => addDays(today, k + (refIsToday ? 1 : 0))).map(d => {
                          const first = d === addDays(today, refIsToday ? 1 : 0)
                          const lbl = d === today ? 'Hoy' : d === addDays(today, 1) ? 'Mañana' : cap(new Date(d + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short' }).replace('.', '')) + ' ' + dayNum(d)
                          return <button key={d} onClick={() => { moveTodayPendingTo(d); markDayClosed(refDay, true, schedNW); celebrateClose(); setDcClose(false) }} style={{ cursor: 'pointer', borderRadius: 9, padding: '8px 12px', font: '700 12px var(--font-ui)', border: first ? 'none' : '1px solid rgba(15,35,64,0.14)', background: first ? 'linear-gradient(135deg,#E7C56B,#C2933A)' : '#fff', color: first ? '#1B1305' : 'rgba(20,35,61,0.65)' }}>{lbl}</button>
                        })}
                      </div>
                      <div style={{ display: 'flex', gap: 16, marginTop: 12 }}>
                        <button onClick={() => { markDayClosed(refDay, true, schedNW); celebrateClose(); setDcClose(false); setDayCloseOpen(false) }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 12.5px var(--font-ui)', color: '#2E6E6E', padding: 0 }}>No mover · solo cerrar</button>
                        <button onClick={() => setDcClose(false)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '600 12.5px var(--font-ui)', color: 'rgba(20,35,61,0.5)', padding: 0 }}>Cancelar</button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
          {/* PEEK: popup ligero con la info de la tarea (sin salir del cierre). */}
          {dcPeek && (() => {
            const ref = findTask(dcPeek.eId, dcPeek.tid); if (!ref) return null
            const { e, t, i } = ref
            const subs = t.subtasks || []
            const subsDone = subs.filter(s => s.done).length
            const est = estMinOf({ estMin: t.estMin, difficulty: t.difficulty })
            const minOf = (arr: EpicaProgressEntry[] | undefined, day?: string) => (arr || []).filter(x => !day || x.d === day).reduce((s, x) => s + (typeof (x as { min?: number }).min === 'number' ? (x as { min?: number }).min! : 0), 0)
            const mins = minOf(t.progressLog, refDay), total = minOf(t.progressLog)
            return (
              <div onClick={() => setDcPeek(null)} style={{ position: 'fixed', inset: 0, zIndex: 79, background: 'rgba(10,22,42,0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 20px', overflow: 'auto' }}>
                <div role="dialog" aria-modal="true" aria-label="Info de la actividad" onClick={ev => ev.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 440, background: '#fff', borderRadius: 16, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden', maxHeight: 'calc(100dvh - 48px)', display: 'flex', flexDirection: 'column' }}>
                  <div style={{ height: 4, background: e.color }} />
                  <div style={{ padding: '16px 18px', overflow: 'auto' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'rgba(20,35,61,0.55)', marginBottom: 4 }}><span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />{e.name}</div>
                        <div className="serif" style={{ fontWeight: 600, fontSize: 19, lineHeight: 1.15, color: '#10233F' }}>{t.t}</div>
                      </div>
                      <button aria-label="Cerrar" onClick={() => setDcPeek(null)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 30, width: 30, color: 'rgba(20,35,61,0.55)', fontSize: 15, flexShrink: 0 }}>✕</button>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 800, borderRadius: 99, padding: '3px 9px', background: 'rgba(15,35,64,0.06)', color: '#16365F' }}>{t.status}</span>
                      {est > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, borderRadius: 99, padding: '3px 9px', background: 'rgba(194,147,58,0.14)', color: '#A87A2C' }}>~{Math.round(est / 60 * 10) / 10}h estimado</span>}
                      {mins > 0 && <span style={{ fontSize: 10.5, fontWeight: 800, borderRadius: 99, padding: '3px 9px', background: 'rgba(62,142,142,0.14)', color: '#2E6E6E' }}>⏱ {hmm(mins)} este día</span>}
                      {total > mins && <span style={{ fontSize: 10.5, fontWeight: 700, borderRadius: 99, padding: '3px 9px', background: 'rgba(15,35,64,0.05)', color: 'rgba(20,35,61,0.6)' }}>{hmm(total)} en total</span>}
                    </div>
                    {typeof t.progress === 'number' && t.progress > 0 && (
                      <div style={{ marginTop: 12 }}>
                        <div style={{ height: 7, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}><div style={{ width: `${Math.min(100, t.progress)}%`, height: '100%', background: e.color }} /></div>
                        <div style={{ marginTop: 3, fontSize: 10.5, color: 'rgba(20,35,61,0.5)', fontWeight: 700 }}>{Math.min(100, t.progress)}%</div>
                      </div>
                    )}
                    {!!(t.resumen && t.resumen.trim()) && <div style={{ marginTop: 12, fontSize: 12.5, color: 'rgba(20,35,61,0.7)', lineHeight: 1.5 }}>{t.resumen}</div>}
                    <div style={{ marginTop: 14 }}>
                      <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)', marginBottom: 6 }}>Subtareas{subs.length ? ` · ${subsDone}/${subs.length}` : ''}</div>
                      {subs.map((s, si) => (
                        <label key={s.id || si} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 2px', cursor: 'pointer' }}>
                          <input type="checkbox" checked={!!s.done} onChange={() => toggleSubtask(e, i, si)} style={{ width: 15, height: 15, accentColor: e.color, cursor: 'pointer' }} />
                          <span style={{ fontSize: 12.5, color: s.done ? 'rgba(20,35,61,0.4)' : '#16365F', textDecoration: s.done ? 'line-through' : 'none' }}>{s.t}</span>
                        </label>
                      ))}
                      <input placeholder="+ agregar subtarea…" onKeyDown={ev => { if (ev.key === 'Enter') { const v = ev.currentTarget.value; if (v.trim()) { addSubtask(e, i, v); ev.currentTarget.value = '' } } }}
                        style={{ width: '100%', boxSizing: 'border-box', marginTop: 4, border: '1px dashed rgba(15,35,64,0.2)', borderRadius: 9, padding: '7px 10px', fontSize: 12.5, color: '#16365F', background: 'transparent', outline: 'none' }} />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16 }}>
                      <button onClick={() => { setDcPeek(null); setTaskView({ eId: e.id, tid: t.id! }) }} style={{ flex: 1, cursor: 'pointer', border: 'none', borderRadius: 10, padding: '10px 12px', font: '700 12.5px var(--font-ui)', background: 'linear-gradient(135deg,#2E5A9E,#16365F)', color: '#fff' }}>Abrir completa</button>
                      <button onClick={() => { setDcPeek(null); openTaskEdit(e.id, t.id!) }} style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 10, padding: '10px 12px', font: '700 12.5px var(--font-ui)', background: '#fff', color: '#16365F' }}>Editar</button>
                      <label title="Cambiar el día de esta actividad" style={{ position: 'relative', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 40, height: 40, borderRadius: 10, border: '1px solid rgba(15,35,64,0.14)', background: '#fff', fontSize: 16, flexShrink: 0 }}>📅
                        <input type="date" defaultValue={t.plan || refDay} aria-label="Cambiar día" onChange={ev => { const d = ev.target.value; if (d && d !== t.plan) { planTaskToDay(e, i, d, { toast: true }); setDcPeek(null) } }} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%', border: 'none', padding: 0 }} />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            )
          })()}
          {/* POPUP: planeado vs trabajado, detalle por tarea del día. */}
          {dcCompare && (() => {
            const over = cmpRows.filter(r => r.est > 0 && r.real > r.est * 1.1).length
            return (
              <div onClick={() => setDcCompare(false)} style={{ position: 'fixed', inset: 0, zIndex: 82, background: 'rgba(10,22,42,0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '30px 20px', overflow: 'auto' }}>
                <div role="dialog" aria-modal="true" aria-label="Planeado vs trabajado" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 560, background: '#fff', borderRadius: 16, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
                  <div style={{ height: 4, background: 'linear-gradient(90deg,#3E8E8E,#C2933A)' }} />
                  <div style={{ padding: '18px 20px 20px' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
                      <div>
                        <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 4 }}>Planeado vs trabajado</div>
                        <div className="serif" style={{ fontSize: 21, color: '#10233F', lineHeight: 1 }}>{cap(new Date(refDay + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }))}</div>
                        <div style={{ marginTop: 6, fontSize: 12.5, color: 'rgba(20,35,61,0.6)' }}>Trabajaste <b style={{ color: '#2E6E6E' }}>{hmm(realTaskMin)}</b> de <b style={{ color: '#A87A2C' }}>{hmm(plannedMin)}</b> agendadas · <b>{planPct}%</b>{over > 0 ? ` · ${over} se pasaron` : ''}</div>
                        <div style={{ marginTop: 3, fontSize: 10.5, color: 'rgba(20,35,61,0.4)' }}>“Agendado” = los bloques que pusiste en el Planificador de /tiempo.</div>
                      </div>
                      <button aria-label="Cerrar" onClick={() => setDcCompare(false)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 30, width: 30, color: 'rgba(20,35,61,0.55)', fontSize: 15 }}>✕</button>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {(() => {
                        const cmpRow = (key: string, name: string, color: string, est: number, real: number, done: boolean, onClick: (() => void) | null) => {
                          const pct = est > 0 ? Math.min(140, Math.round(real / est * 100)) : (real > 0 ? 100 : 0)
                          const tone = real === 0 ? 'rgba(20,35,61,0.35)' : (est > 0 && real > est * 1.1) ? '#B0522E' : done ? '#2E6E6E' : '#C2933A'
                          const status = est === 0 && real > 0 ? '＋ sin agendar' : real === 0 ? '○ no trabajada' : (est > 0 && real > est * 1.1) ? '⚠ se pasó' : done ? '✓ hecha' : '◐ en curso'
                          return (
                            <div key={key} onClick={onClick || undefined} title={onClick ? 'Ver la actividad' : undefined} style={{ cursor: onClick ? 'pointer' : 'default' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                                <span style={{ width: 7, height: 7, borderRadius: 99, background: color, flexShrink: 0 }} />
                                <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: '#16365F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                                <span style={{ fontSize: 10.5, fontWeight: 700, color: tone, flexShrink: 0 }}>{hmm(real)} / {hmm(est)}</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <div style={{ flex: 1, height: 6, borderRadius: 99, background: 'rgba(15,35,64,0.07)', overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: tone }} /></div>
                                <span style={{ fontSize: 10, color: tone, fontWeight: 700, width: 88, textAlign: 'right', flexShrink: 0 }}>{status}</span>
                              </div>
                            </div>
                          )
                        }
                        return (<>
                          {cmpRows.map(r => cmpRow(r.t.id!, r.t.t, r.e.color, r.est, r.real, r.done, () => { setDcCompare(false); setDcPeek({ eId: r.e.id, tid: r.t.id! }) }))}
                          {showGenCmp && cmpRow('__gen', 'General / sin tarea', '#94A3B8', genSchedPlan, otherMinDay, true, null)}
                          {cmpRows.length === 0 && !showGenCmp && <div style={{ fontSize: 12.5, color: 'rgba(20,35,61,0.5)', textAlign: 'center', padding: '8px 0' }}>No agendaste nada este día en el Planificador.</div>}
                        </>)
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            )
          })()}
          </>
        )
      })()}
      {routineStat && (() => {
        const ep = epicsRef.current.find(x => x.id === routineStat.eId) || epics.find(x => x.id === routineStat.eId)
        const r = ep?.routines[routineStat.ri]
        if (!ep || !r) return null
        const s = routineStats(r)
        // Racha actual: días consecutivos con la rutina hecha, hasta hoy (o ayer si hoy aún no).
        const doneOn = (d: string) => { const mon = mondayISO(d); const di = (new Date(d + 'T00:00:00').getDay() + 6) % 7; return !!(r.weeks?.[mon]?.[di]) }
        let streak = 0
        for (let k = doneOn(today) ? 0 : 1; k < 400; k++) { if (doneOn(addDays(today, -k))) streak++; else break }
        // Heatmap tipo GitHub: últimas 10 semanas (columnas) × L-D (filas).
        const heatWeeks = Array.from({ length: 10 }, (_, i) => addDays(mondayISO(today), (i - 9) * 7))
        const tile = (label: string, value: string, sub?: string, hi?: boolean) => (
          <div className="glass" style={{ borderRadius: 13, padding: '13px 14px' }}>
            <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>{label}</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 8 }}>
              <span className="serif" style={{ fontWeight: 600, fontSize: 28, lineHeight: .9, color: hi ? '#A87A2C' : '#10233F' }}>{value}</span>
              {sub && <span style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.5)' }}>{sub}</span>}
            </div>
          </div>
        )
        return (
          <div onClick={() => setRoutineStat(null)} style={{ position: 'fixed', inset: 0, zIndex: 78, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
            <div role="dialog" aria-modal="true" aria-label="Estadísticas de la rutina" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 460, background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden' }}>
              <div style={{ height: 4, background: ep.color }} />
              <div style={{ padding: '18px 22px 22px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 16 }}>
                  <div>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 5 }}>Rutina diaria</div>
                    <div className="serif" style={{ fontWeight: 600, fontSize: 24, lineHeight: 1, color: '#10233F' }}>{r.t}</div>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: 12, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: ep.color }} />{ep.name}</div>
                    {streak > 0 && <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 8, borderRadius: 99, padding: '4px 11px', background: streak >= 7 ? 'rgba(176,82,46,0.12)' : 'rgba(194,147,58,0.14)', border: `1px solid ${streak >= 7 ? 'rgba(176,82,46,0.35)' : 'rgba(194,147,58,0.35)'}`, font: '800 12px var(--font-ui)', color: streak >= 7 ? '#B0522E' : '#A87A2C' }}>🔥 Racha: {streak} {streak === 1 ? 'día' : 'días'}</div>}
                  </div>
                  <button aria-label="Cerrar estadísticas" onClick={() => setRoutineStat(null)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 16 }}>✕</button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
                  {tile('Esta semana', `${s.week}/7`, undefined, true)}
                  {tile('Este mes', String(s.month), 'veces')}
                  {tile('Trimestre', String(s.quarter), 'veces')}
                  {tile('Este año', String(s.year), 'veces')}
                  {tile('Mejor semana', `${s.best}/7`)}
                  {tile('Total', String(s.total), `${s.activeWeeks} sem`)}
                </div>
                {/* Tiempo: estimado por día (editable) + total dedicado (de tu registro en Tiempo, por nombre) */}
                <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '11px 13px', borderRadius: 12, background: '#FBFAF6', border: '1px solid rgba(15,35,64,0.08)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ font: '700 9px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>Estimado por día</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{renderEstControl(`routineStat:${ep.id}:${routineStat.ri}`, r.estMin, 0, m => setRoutineEstMin(ep, routineStat.ri, m))}</div>
                  </div>
                  <span style={{ width: 1, height: 38, background: 'rgba(15,35,64,0.1)' }} />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ font: '700 9px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>Tiempo dedicado</span>
                    <span className="serif" style={{ fontSize: 24, fontWeight: 600, lineHeight: 1, color: '#2E6E6E' }}>{fmtEst(focus.totalMinByName(r.t))}</span>
                    <span style={{ fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>hoy {fmtEst(focus.minByNameOn(r.t, today))}</span>
                  </div>
                </div>
                {s.recent.length > 0 && (
                  <div style={{ marginTop: 18 }}>
                    <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 10 }}>Últimas semanas</div>
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 72 }}>
                      {[...s.recent].reverse().map(w => {
                        const h = 8 + (w.count / 7) * 56
                        return (
                          <div key={w.monday} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }} title={`${weekRangeLabel(w.monday)} · ${w.count}/7`}>
                            <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{w.count}</span>
                            <div style={{ width: '100%', maxWidth: 26, height: h, borderRadius: 6, background: w.count >= 5 ? '#2E6E6E' : w.count >= 3 ? '#C2933A' : 'rgba(15,35,64,0.18)' }} />
                            <span style={{ fontSize: 10, fontWeight: 600, color: 'rgba(20,35,61,0.55)' }}>{dayNum(w.monday)}/{cap(new Date(w.monday + 'T00:00:00').toLocaleDateString('es-MX', { month: 'short' }).replace('.', ''))}</span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
                {/* Heatmap tipo GitHub: últimas 10 semanas × L-D */}
                <div style={{ marginTop: 18 }}>
                  <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)', marginBottom: 10 }}>Mapa de constancia</div>
                  <div style={{ display: 'flex', gap: 3 }}>
                    {heatWeeks.map(mon => (
                      <div key={mon} style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1 }}>
                        {[0, 1, 2, 3, 4, 5, 6].map(di => {
                          const d = addDays(mon, di); const on = doneOn(d); const future = d > today
                          return <div key={di} title={`${cap(new Date(d + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''))}${on ? ' · hecha ✓' : future ? '' : ' · no'}`}
                            style={{ aspectRatio: '1', borderRadius: 3, background: on ? ep.color : future ? 'rgba(15,35,64,0.04)' : 'rgba(15,35,64,0.09)', opacity: on ? 1 : 1 }} />
                        })}
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>
                    <span>menos</span>
                    <span style={{ width: 11, height: 11, borderRadius: 3, background: 'rgba(15,35,64,0.09)' }} />
                    <span style={{ width: 11, height: 11, borderRadius: 3, background: hexA(ep.color, 0.5) }} />
                    <span style={{ width: 11, height: 11, borderRadius: 3, background: ep.color }} />
                    <span>más · 10 semanas</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      {dcCelebrate && <Confetti count={140} zIndex={9999} />}
      {/* Con la Revisión semanal arriba, el toast va dentro de su hoja (aquí taparía sus filas). */}
      {toast && !(weekCloseOpen && !taskView && !taskEdit) && (
        <div className="ep-abovenav" style={{ position: 'fixed', bottom: 22, left: '50%', transform: 'translateX(-50%)', zIndex: 80, background: toast.error ? '#B0522E' : '#16365F', color: '#fff', padding: '11px 18px', borderRadius: 12, fontSize: 13, fontWeight: 600, boxShadow: '0 16px 30px -14px rgba(8,18,36,.6)', display: 'flex', alignItems: 'center', gap: 14 }}>
          <span>{toast.msg}</span>
          {toast.action && (
            <button onClick={() => { const fn = toast.action!.fn; setToast(null); fn() }} style={{ border: 'none', background: 'transparent', color: '#E7C56B', fontWeight: 800, fontSize: 13, cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}>{toast.action.label}</button>
          )}
        </div>
      )}
    </div>
    </EpicasCtx.Provider>
  )
}
