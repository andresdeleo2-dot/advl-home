'use client'

/* Sección Tiempo (/tiempo): estado, cálculos y orquestación de las pestañas Plan, Hoy, Semana, Historial
   y Mi rutina. Las piezas viven aparte: Presupuesto.tsx (presupuesto del día y vista Ahora), PlanDia.tsx,
   Historial.tsx, Editores.tsx, Piezas.tsx, comun.tsx y estilos.ts; la lógica de «Armar mi día» en
   src/lib/presupuesto.ts. */

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react'
import { subirCalificacion, traerCalificaciones, juntarCalificaciones } from '@/lib/calificacionDia'
import SiteHeader from '@/components/SiteHeader'
import PushReminders from '@/components/PushReminders'
import {
  AREAS, ACTIVITIES, DAY_NAMES, KEY, defaults, hm, clock, parse, iso,
  DOW_CHIPS, blockActiveOn, daysLabel, DIRTY_KEY, rowKey, addRows, settleDirty, corregirInicio,
  type AppData, type Area, type ScheduledBlock, type Block, type HistoryRow, type ResultadoInicio,
  pickSession, sameJ, mergeLocal, reconciliar,
} from '@/lib/tiempo'
import HoraInicioInput from '@/components/HoraInicioInput'
import type { Epica, EpicaTask, EpicaSubtask, EpicaTaskLink, EpicaTaskComment, EpicaProgressEntry, EpicaMilestone, EpicaRoutine, EpicaLink, EpicaFeature } from '@/lib/supabase'
import { taskStyle, fmtDue, safeUrl, uid, isoToLocalInput, cap, typeColor, completeRecurring, hexA, calcCalibration, effCalFactor, PersonaPicker, obsidianHeredadas, linkTarget, isObsidianUrl, type PersonaOpt } from '@/components/epicas/core'
import PersonaExpediente from '@/components/PersonaExpediente'
import { armarDia, capacidadAprendida, curvaEnergia, inicioAprendido, minutosTarea, puntajeTarea, cabezaTarea, minutosRutina, rutinaCubierta, registrosSospechosos, huecosLibres, normal, type PresItem } from '@/lib/presupuesto'
import { PresupuestoDia, HoyAhora, GuardiaSesion, RegistrosSospechosos, PRES_CSS, pendienteLinea, type PresLinea, type PresSug, type PresResumen, type PresFijo, type AhoraBloque } from './Presupuesto'
import type { Persona, Vida } from '@/lib/persona-card'
import { sanitizeHtml } from '@/lib/sanitize'
import { readWaitSince, markWaitSince, waitAgeDays, waitAgeLabel, WAIT_NUDGE_DAYS, WAIT_REASONS_SIMPLE, waitMeta as waitMetaT } from '@/lib/waiting'
import { isAutoNote, fmtLogDate } from '@/lib/tareas'
import { fechasClave, fechasClaveVisibles, plazoFechaClave, tonoFechaClave } from '@/lib/hitos'
import Confetti from '@/components/Confetti'
import TaskLinks from '@/components/TaskLinks'
import BreakButton from '@/components/BreakButton'
import ActividadTarea from '@/components/epicas/ActividadTarea'
import { HistoryEditor, TaskDetail } from './Editores'
import { DayDetail, HistMeta, HistorialView, PeriodSummary, WeekPerfChart } from './Historial'
import { FilterBar, FocusExtras, FocusSubtasks, MeetingDescription, MeetingsList, ScheduleModal, TaskPicker, WorkedRow, WorkedTable } from './Piezas'
import { PlanDia } from './PlanDia'
import { Collapsible, FEATURE_COLORS, Filters, LBL, Legend, Meeting, Row, SERIF, TS_KEY, Tag, TodayTask, addDaysISO, beep, card, dayIdxMon, dayPlanDoneT, dowLetterOf, dtBtn, durByDiff, elapsedMin, estDurForDay, isDateStr, longDayOf, mondayOfISO, notify, recurringDueToday, sessionElapsed, taskOnDay, textOn, weekOfISO } from './comun'
import { MARGEN_CSS } from './estilos'

export default function TiempoClient() {
  const [now, setNow] = useState(0)
  const [view, setView] = useState<'plan' | 'hoy' | 'semana' | 'rutina' | 'historial'>('plan')   // abre en Planificador por defecto
  const [hoyPanel, setHoyPanel] = useState<'both' | 'resumen' | 'tareas'>('tareas')   // vista Hoy: ambos paneles, o uno maximizado
  const [dayCloseT, setDayCloseT] = useState(false)                    // modal "Cerrar el día" (retro del día, igual que en Épicas)
  const [dcShowAllT, setDcShowAllT] = useState(false)                  // "ver todas" las tareas sin tocar en el cierre
  const [dcCloseT, setDcCloseT] = useState(false)                      // en el cierre: mostrando el selector "mover pendientes a…"
  const [dcSelT, setDcSelT] = useState<Set<string>>(new Set())         // selección múltiple de tareas en el cierre (para mover varias)
  const [dcEpicT, setDcEpicT] = useState<string>('todas')              // filtro por épica dentro del cierre del día
  const [dayScoresT, setDayScoresT] = useState<Record<string, number>>({})  // calificación 1-10 del día (localStorage 'epicas.dayScores.v1')
  const [routinePopT, setRoutinePopT] = useState<{ epicaId: string; rIdx: number } | null>(null)  // popup de rutina (paridad con Épicas)
  const [dcCompareT, setDcCompareT] = useState(false)                  // popup "planeado vs trabajado" (detalle por tarea)
  const [dcSubsAllT, setDcSubsAllT] = useState(false)                  // ver TODAS las subtareas terminadas del día
  const [dayClosedT, setDayClosedT] = useState<Record<string, string>>({})  // días ya cerrados (localStorage 'epicas.dayClosed.v1', compartido)
  const [dcCelebrateT, setDcCelebrateT] = useState(false)              // confeti al cerrar el día
  const [dayNotesT, setDayNotesT] = useState<Record<string, string>>({})  // comentario por día (localStorage compartido con Épicas)
  const [dayAgendedNW, setDayAgendedNW] = useState<Record<string, Array<{ taskId: string; name: string; min: number }>>>({})  // histórico de "agendaste pero no trabajaste" por día
  const [dcHistOpen, setDcHistOpen] = useState(false)                  // "cierres anteriores": lista completa vs. los últimos
  const [dur, setDur] = useState(90)
  const [act, setAct] = useState('Trabajo profundo')
  const [data, setData] = useState<AppData>(() => defaults())
  const [loaded, setLoaded] = useState(false)
  const [allTasks, setAllTasks] = useState<TodayTask[] | null>(null)   // null = cargando; TODAS las tareas abiertas
  const [taskDay, setTaskDay] = useState(iso(new Date()))              // día que se está viendo/planeando
  // Día que se planifica. Desde las 6 pm abre en MAÑANA: el día se arma desde la víspera.
  const [planDay, setPlanDay] = useState(() => { const d = new Date(); return d.getHours() >= 18 ? iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) : iso(d) })
  const [chainDrag, setChainDrag] = useState(true)                     // al mover un bloque, recorrer los siguientes (arrastre en cadena)
  const [planSel, setPlanSel] = useState<Set<string>>(new Set())       // bloques elegidos: al mover en cadena SOLO estos se recorren (vacío = todos los siguientes)
  const [epicasList, setEpicasList] = useState<{ id: string; name: string; color: string; status?: string; kpis: EpicaMilestone[]; routines: EpicaRoutine[]; links: EpicaLink[]; features: EpicaFeature[] }[]>([])
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [meetingsOk, setMeetingsOk] = useState(false)   // ya respondió el calendario (bien o mal): «Armar solo» espera a saber tus juntas
  const [selTaskId, setSelTaskId] = useState<string | null>(null)
  const [waitPickId, setWaitPickId] = useState<string | null>(null)   // fila "en espera" con el selector de "qué esperas" abierto
  const [waitSince, setWaitSince] = useState<Record<string, string>>({}) // taskId → fecha en que se marcó "en espera" (para "llevas N días esperando")
  const [selMeetingId, setSelMeetingId] = useState<string | null>(null)
  const [editTask, setEditTask] = useState<{ epicaId: string; epicaName: string; color: string; task: EpicaTask; creating?: boolean } | null>(null)
  const [histIdx, setHistIdx] = useState<number | null>(null)
  const [barPick, setBarPick] = useState<string>('')
  const [energyLearned, setEnergyLearned] = useState(true)   // curva aprendida vs. típica
  const [costOpen, setCostOpen] = useState(false)            // popup "el costo de empezar ahora"
  const [meetView, setMeetView] = useState<Meeting | null>(null)   // popup con el detalle de una junta
  const [scheduleAt, setScheduleAt] = useState<number | null>(null)   // hora (min) para agendar una tarea; abre el selector
  const [scheduleName, setScheduleName] = useState<string | null>(null)   // nombre preseleccionado (agendar una rutina como actividad libre)
  const [schedulePreset, setSchedulePreset] = useState<string | null>(null)  // tarea preseleccionada al agendar desde su fila
  const [promptedSched, setPromptedSched] = useState<Set<string>>(() => new Set())  // agendados ya preguntados esta sesión
  const [notifOn, setNotifOn] = useState(false)              // permiso de notificaciones del navegador
  const [saveErr, setSaveErr] = useState(false)              // último guardado falló (sin red / error)
  const [saveErrMsg, setSaveErrMsg] = useState('')           // mensaje exacto del error (diagnóstico)
  const [undo, setUndo] = useState<{ msg: string; fn: () => void } | null>(null)  // toast "deshacer"
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [syncNote, setSyncNote] = useState(false)            // aviso "cargando tu estado" (aparte: no pisa un "deshacer" pendiente)
  const syncNoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [pendingStart, setPendingStart] = useState<string | null>(null)  // ?start=<taskId> desde Épicas
  const [focusOpen, setFocusOpen] = useState(false)          // Modo foco: overlay a pantalla completa de la sesión
  const [workedOpen, setWorkedOpen] = useState(false)        // dropdown "ya trabajadas hoy" bajo las tareas del día (cerrado por defecto)
  const [sessionMin, setSessionMin] = useState(false)        // popup de sesión minimizado a pastilla (clic para reabrir)
  const [pomoOn, setPomoOn] = useState(false)                // Pomodoro dentro del modo foco (25 trabajo / 5 descanso)
  const pomoNotified = useRef<Set<string>>(new Set())        // transiciones de pomodoro ya avisadas (una vez c/u)
  const endNotifiedFor = useRef<number | null>(null)         // session.start ya avisado por "fin de bloque"
  const dueNotifiedRef = useRef<string | null>(null)         // id de agendado ya notificado (llegó la hora)
  const remindNotified = useRef<Set<string>>(new Set())      // recordatorios (remindAt) ya avisados
  const meetNotified = useRef<Set<string>>(new Set())        // juntas ya avisadas (10 min antes / al empezar)
  const [filters, setFilters] = useState<Filters>({ epica: null, prio: new Set(), diff: new Set(), estado: new Set() })
  const [sortBy, setSortBy] = useState<'manual' | 'plan' | 'alfa' | 'prioridad' | 'dificultad'>('plan')
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingPush = useRef<AppData | null>(null)
  const pushFallos = useRef(0)   // reintentos seguidos del PUT fallido (espera creciente)
  // Versión del servidor desde la que guarda este equipo, y cómo era (base para juntar si alguien guardó antes).
  const serverTsRef = useRef(0)
  const confirmadoRef = useRef<AppData | null>(null)
  // Hasta la PRIMERA lectura válida del servidor no se sube nada: un blob viejo o recién creado
  // en este dispositivo pisaría el historial real (y los demás dispositivos lo adoptarían).
  const syncedRef = useRef(false)
  const dirtyRef = useRef(false)   // hubo cambios locales antes de esa lectura (se suben si el server no traía algo más nuevo)
  const baseRef = useRef<AppData | null>(null)   // copia de lo local al cerrar la subida: contra ella se mide qué se editó aquí sin sincronizar
  const pendRowsRef = useRef<HistoryRow[]>([])   // renglones de historial creados sin sincronizar y aún no confirmados en el server (se conservan aunque gane el server)
  const repullRef = useRef<() => void>(() => {}) // relanza la lectura inicial (con reintentos) tras re-cerrar la subida
  const lastOkRef = useRef(0)      // última lectura/escritura confirmada con el server: si es vieja, lo local puede estar viejo
  const aliveRef = useRef(true)    // montado: una respuesta que llega tras desmontar NO escribe KEY/TS_KEY ni sube nada
  const pushingRef = useRef(false) // hay un PUT propio en vuelo: una lectura que llegue mientras tanto no lo refleja aún (no se adopta)
  const tasksRef = useRef<TodayTask[]>([])
  useEffect(() => { tasksRef.current = allTasks || [] }, [allTasks])
  // Espejo siempre-fresco de `data`: save() mezcla sobre ESTE (no sobre el `data` capturado por
  // closure), para que un "deshacer" diferido (toast 6s) restaure sólo su slice sin revertir
  // otros cambios hechos entre tanto.
  const dataRef = useRef<AppData>(data)
  useEffect(() => { dataRef.current = data }, [data])
  // Reintentos de sincronización de tarea que fallaron (para el botón "Reintentar").
  const pendingSync = useRef<Map<string, { epicaId: string; task: EpicaTask }>>(new Map())

  useEffect(() => {
    let d = defaults(), base: AppData | null = null
    try { const raw = localStorage.getItem(KEY); if (raw) d = Object.assign(defaults(), JSON.parse(raw)) } catch {}
    try {
      const m = localStorage.getItem(DIRTY_KEY)
      if (m) {
        dirtyRef.current = true
        const mk = JSON.parse(m)
        if (Array.isArray(mk?.rows)) { pendRowsRef.current = mk.rows; d = { ...d, history: addRows(d.history, mk.rows) } }
        // KEY ya trae lo editado sin sincronizar en un montaje anterior: se mide contra la base guardada con la marca.
        if (mk?.base) base = Object.assign(defaults(), mk.base) as AppData
      }
    } catch {}
    const tick = () => { const x = new Date(); setNow(x.getHours() * 60 + x.getMinutes() + x.getSeconds() / 60) }
    dataRef.current = d; baseRef.current = base || d; setData(d); setLoaded(true); tick()
    // Flush del último push pendiente al ocultarse, salir o cerrar, para no perder la última edición
    // si se desmonta o se cierra la pestaña dentro de la ventana del debounce.
    const flush = () => pushNow(true)
    // El ritmo del reloj lo maneja otro efecto (1s en sesión activa, 15s en reposo). Al ocultarse se sube ya
    // lo pendiente: iOS congela el JS sin pagehide y el debounce saldría al volver, con datos viejos.
    const onVis = () => { if (document.visibilityState === 'visible') tick(); else flush() }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', flush)
    // Estado durable en Supabase (ver pullState). Si la lectura falla se sigue en local, sin subir,
    // y se reintenta con espera creciente (también al volver a la pestaña, en adopt()).
    let alive = true, retryT: ReturnType<typeof setTimeout> | null = null, delay = 3000, inFlight = false
    aliveRef.current = true
    const firstPull = () => {
      if (!alive || syncedRef.current || inFlight) return
      inFlight = true
      pullState().then(() => { inFlight = false }, () => {
        inFlight = false
        if (!alive || syncedRef.current) return
        // Sólo si de verdad hay cambios sin subir (si no, el aviso de "no se pudo guardar" sería falso).
        if (dirtyRef.current) { setSaveErr(true); setSaveErrMsg('Sin conexión con el servidor: tus cambios se guardan sólo en este dispositivo hasta reconectar.') }
        retryT = setTimeout(firstPull, delay); delay = Math.min(delay * 2, 60000)
      })
    }
    repullRef.current = () => { if (retryT) clearTimeout(retryT); retryT = null; delay = 3000; firstPull() }
    firstPull()
    return () => { alive = false; aliveRef.current = false; if (retryT) clearTimeout(retryT); if (pushTimer.current) clearTimeout(pushTimer.current); flush(); window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', onVis) }
  }, [])

  // Lee el estado del servidor. La PRIMERA lectura válida reconcilia y abre la subida (syncedRef):
  // se toma lo más nuevo (el server si su ts es mayor; si no, lo guardado en este navegador) y ENCIMA
  // se aplica lo editado aquí sin sincronizar + los renglones pendientes; luego se sube si hace falta.
  function pullState(): Promise<void> {
    // Con tope de tiempo: una petición colgada (conexión muerta tras cambiar de red) dejaría inFlight sin reintentos.
    return fetch('/api/tiempo-estado', { signal: AbortSignal.timeout?.(10000) }).then(r => r.json()).then(j => {
      if (!j?.ok || !j.ready) throw new Error('estado del servidor no disponible')
      if (!aliveRef.current || syncedRef.current) return   // desmontado (no escribas desde una instancia muerta) o ya reconciliado
      const serverTs = Number(j.ts) || 0
      // Re-lee el ts local AHORA (antes de sincronizar save() no lo toca: describe lo guardado en KEY).
      const curTs = Number(localStorage.getItem(TS_KEY) || 0)
      const fromServer = serverTs > curTs && !!j.data && Object.keys(j.data).length > 0
      const local = dataRef.current, base = baseRef.current, wasDirty = dirtyRef.current
      // Contra qué se reconcilia: el server si es más nuevo; si no, KEY (lo que TS_KEY describe: otra
      // pestaña o instancia pudo adelantarlo sin que esta memoria lo viera).
      let other: AppData = local
      if (fromServer) other = Object.assign(defaults(), j.data) as AppData
      else try { const raw = localStorage.getItem(KEY); if (raw) other = Object.assign(defaults(), JSON.parse(raw)) as AppData } catch {}
      const m = wasDirty && base ? mergeLocal(base, local, other) : other
      const history = addRows(m.history, pendRowsRef.current)
      const merged: AppData = { ...m, history, session: pickSession(local.session, other) }
      // El editor de registro va por índice: si cambiaron los renglones u orden, apuntaría a otro → se cierra.
      if (!sameJ(merged.history.map(rowKey), local.history.map(rowKey))) setHistIdx(null)
      dataRef.current = merged; setData(merged)
      try { localStorage.setItem(KEY, JSON.stringify(merged)); if (fromServer) localStorage.setItem(TS_KEY, String(serverTs)) } catch {}
      serverTsRef.current = serverTs; confirmadoRef.current = j.data && Object.keys(j.data).length ? Object.assign(defaults(), j.data) as AppData : null
      syncedRef.current = true; dirtyRef.current = false; lastOkRef.current = Date.now(); setSyncNote(false)
      setSaveErr(pendingSync.current.size > 0); if (pendingSync.current.size === 0) setSaveErrMsg('')
      // Se sube si aquí hubo cambios, si se rescataron renglones o la sesión de aquí, o si lo local es más
      // nuevo que el server (migración). La marca DIRTY_KEY se borra cuando ese PUT se confirma.
      // Sesión por identidad, no por JSON: jsonb reordena las llaves y daría "distinta" (un PUT de más) siendo la misma.
      const ms = merged.session, os = other.session
      const sameSess = ms === os || (!!ms && !!os && ms.startedAt === os.startedAt && ms.mod === os.mod)
      const needPush = wasDirty || history !== m.history || !sameSess || (!fromServer && curTs > 0 && serverTs < curTs)
      if (needPush) {
        // Lo de aquí ya va encima de lo del server: ésa es la nueva base si esta subida no llega a confirmarse
        // (si `other` es KEY ya trae estas ediciones; ahí la base anterior sigue siendo la correcta).
        if (wasDirty && fromServer) try { localStorage.setItem(DIRTY_KEY, JSON.stringify({ rows: pendRowsRef.current, base: other })) } catch {}
        save({})
      }
      else { pendRowsRef.current = []; try { localStorage.removeItem(DIRTY_KEY) } catch {} }
    })
  }

  // Reloj: 1s mientras hay sesión activa (cronómetro vivo), 15s en reposo para ahorrar renders.
  const sessionActive = !!data.session
  useEffect(() => {
    const tick = () => { const x = new Date(); setNow(x.getHours() * 60 + x.getMinutes() + x.getSeconds() / 60) }
    tick()
    const id = setInterval(tick, sessionActive ? 1000 : 15000)
    return () => clearInterval(id)
  }, [sessionActive])

  // Rollover de medianoche: si la pestaña queda abierta y cambia el día, avanza `taskDay`
  // (solo si venía siguiendo a "hoy"), para que lo que hagas hoy no caiga en el día de ayer.
  const prevTodayRef = useRef(iso(new Date()))
  useEffect(() => { setWaitSince(readWaitSince()) }, [])   // carga "esperando desde" tras montar
  useEffect(() => {
    const rt = iso(new Date())
    if (rt !== prevTodayRef.current) {
      if (taskDay === prevTodayRef.current) setTaskDay(rt)
      if (planDay === prevTodayRef.current) setPlanDay(rt)   // el Planificador también avanza a "hoy"
      prevTodayRef.current = rt
    }
  }, [now, taskDay, planDay])

  // Recuerda la última pestaña (Planificador, Hoy, Semana…). Si llegas con ?start=<tarea> manda Hoy.
  useEffect(() => {
    try {
      const v = localStorage.getItem('tiempo.vista.v1')
      const qs = new URLSearchParams(window.location.search)
      if (v && ['plan', 'hoy', 'semana', 'rutina', 'historial'].includes(v) && !qs.get('start')) setView(v as typeof view)
      // ?plan=manana|hoy (aviso de la noche, «Armar mañana»): abre el Plan en ese día.
      const pq = qs.get('plan')
      if (pq === 'manana' || pq === 'hoy') {
        const d = new Date()
        setPlanDay(pq === 'manana' ? iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) : iso(d))
        setView('plan')
        window.history.replaceState({}, '', '/tiempo')
      }
    } catch {}
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { try { localStorage.setItem('tiempo.vista.v1', view) } catch {} }, [view])
  // Estado inicial del permiso de notificaciones.
  useEffect(() => { try { if (typeof Notification !== 'undefined') setNotifOn(Notification.permission === 'granted') } catch {} }, [])

  // "Comenzar" desde Épicas (?start=<taskId>): al cargar las tareas, arranca el cronómetro
  // ligado a esa tarea (contador libre) y limpia la URL. No pisa una sesión ya en curso.
  useEffect(() => { try { const p = new URLSearchParams(window.location.search).get('start'); if (p) setPendingStart(p) } catch {} }, [])
  useEffect(() => {
    if (!pendingStart || !allTasks) return
    const tt = allTasks.find(x => x.task.id === pendingStart)
    try { window.history.replaceState({}, '', '/tiempo') } catch {}
    setPendingStart(null)
    if (!tt) return
    beginSession({ name: tt.task.t || 'Tarea', area: 'trabajo', start: Math.round(now), dur: 0, epicaId: tt.epicaId, taskId: tt.task.id })
    setView('hoy')
  }, [pendingStart, allTasks])   // eslint-disable-line react-hooks/exhaustive-deps
  const requestNotif = async () => {
    try {
      if (typeof Notification === 'undefined') { alert('Tu navegador no soporta notificaciones.'); return }
      const p = await Notification.requestPermission()
      setNotifOn(p === 'granted')
      if (p === 'granted') { beep(); new Notification('Avisos activados', { body: 'Te avisaré cuando llegue la hora de lo que agendes y cuando termine un bloque.', icon: '/icon.png' }) }
    } catch {}
  }

  // Fin de bloque: al cumplir la duración planeada, suena + notifica (una vez por sesión).
  useEffect(() => {
    const s = data.session
    if (!s || !s.dur) return
    const key = s.origStart ?? s.start   // llave estable que NO cambia al reanudar (evita re-avisar)
    if (s.pausedAt == null && sessionElapsed(s, now) >= s.dur && endNotifiedFor.current !== key) {
      endNotifiedFor.current = key
      beep(); notify('Terminó tu bloque', `${s.name}: ya se cumplieron los ${hm(s.dur)} que planeaste.`)
    }
  }, [now, data.session])

  // Recordatorios de tareas (remindAt de Épicas) del día: avisan al llegar la hora (ventana 30m).
  useEffect(() => {
    if (!allTasks) return
    const d = new Date(), today = iso(d), curMin = d.getHours() * 60 + d.getMinutes()
    for (const t of allTasks) {
      const ra = t.task.remindAt
      if (!ra || !ra.includes('T') || ra.slice(0, 10) !== today) continue
      const m = parse(ra.slice(11, 16)), key = t.task.id + '@' + ra
      if (curMin >= m && curMin <= m + 30 && !remindNotified.current.has(key)) {
        remindNotified.current.add(key)
        beep(); notify('Recordatorio', `${t.task.t || 'Tarea'} · ${ra.slice(11, 16)}`)
      }
    }
  }, [now, allTasks])

  // Carga (o recarga) tareas y épicas desde Épicas. NO toca día/filtros (van en su propio estado).
  const [refreshing, setRefreshing] = useState(false)
  const [tasksError, setTasksError] = useState(false)
  const [resumenReady, setResumenReady] = useState(false)   // true si existe la columna `resumen` (tras la migración)
  // Por defecto TRUE (optimista): si la columna no existe, el server lo dice y se bloquea el input
  // (evita el 500 de recordar/comentar sin migración) — sin parpadeo mientras carga si sí existe.
  const [remindReady, setRemindReady] = useState(true)
  const [comentariosReady, setComentariosReady] = useState(true)
  const estMinReadyRef = useRef(true)   // true si la columna est_min existe (para escribir tu estimado desde aquí)
  const waitingReadyRef = useRef(true)  // true si la columna waiting_for existe (para guardar "qué esperas")
  const featuresReadyRef = useRef(true) // true si epicas.features + tareas.feature_id existen (Features)
  const personaReadyRef = useRef(true)  // true si la columna persona_id existe (tarea ligada a alguien de "Mi Vida")
  const blockedByReadyRef = useRef(true)  // true si la columna blocked_by_task_id existe ("Depende de", en cualquier estado)
  const iniciativaIdReadyRef = useRef(true)  // true si tareas.iniciativa_id/responsable existen — sql/epicas-21-tarea-iniciativa.sql
  const [personas, setPersonas] = useState<PersonaOpt[]>([])
  const [personaDetail, setPersonaDetail] = useState<{ persona: Persona; recuerdos: Vida[] } | null>(null)
  const [personaLoading, setPersonaLoading] = useState<string | null>(null)
  const openPersona = async (id: string) => {
    setPersonaLoading(id)
    try { const j = await fetch(`/api/persona/${id}`).then(r => r.json()); if (j?.ok) setPersonaDetail({ persona: j.persona, recuerdos: j.recuerdos || [] }) } catch { /* noop */ }
    setPersonaLoading(null)
  }
  useEffect(() => {
    fetch('/api/personas').then(r => r.json()).then(j => { if (j?.ok && Array.isArray(j.data)) setPersonas(j.data) }).catch(() => {})
  }, [])
  const refreshTasks = useCallback(() => {
    setRefreshing(true)
    fetch('/api/epicas').then(r => r.json()).then(j => {
      if (!j.ok) { setTasksError(true); setAllTasks(a => a || []); return }
      setResumenReady(!!j.resumenReady); setRemindReady(!!j.remindReady); setComentariosReady(!!j.comentariosReady); estMinReadyRef.current = !!j.estMinReady; waitingReadyRef.current = !!j.waitingReady; featuresReadyRef.current = !!j.featuresReady; personaReadyRef.current = !!j.personaReady; blockedByReadyRef.current = !!j.blockedByReady; iniciativaIdReadyRef.current = !!j.iniciativaIdReady
      const out: TodayTask[] = []
      const epList: { id: string; name: string; color: string; status?: string; kpis: EpicaMilestone[]; routines: EpicaRoutine[]; links: EpicaLink[]; features: EpicaFeature[] }[] = []
      for (const e of j.data as Epica[]) {
        if (!e.archived) epList.push({ id: e.id, name: e.name, color: e.color || '#b4653a', status: e.status, kpis: e.kpis || [], routines: e.routines || [], links: e.links || [], features: e.features || [] })
        // Guardamos TODAS (incl. Terminadas) para poder reabrir sin perder datos; la lista
        // del día ya las oculta por estado (useMemo `tasks`).
        for (const t of e.tasks || []) {
          out.push({ epicaId: e.id, epicaName: e.name, color: e.color || '#b4653a', task: t })
        }
      }
      setAllTasks(out); setEpicasList(epList); setTasksError(false)
    }).catch(() => { setTasksError(true); setAllTasks(a => a || []) }).finally(() => setRefreshing(false))
  }, [])
  useEffect(() => { refreshTasks() }, [refreshTasks])
  // Reuniones del calendario de Google (eventos con hora), de TODOS los días de la ventana,
  // con su fecha local — así el selector de día muestra las juntas del día que ves, no sólo hoy.
  const loadMeetings = useCallback(() => {
    fetch('/api/calendar').then(r => r.json()).then((evs: { id: string; title: string; start: string; end: string; allDay: boolean; location?: string; description?: string; htmlLink?: string; hangoutLink?: string }[]) => {
      if (!Array.isArray(evs)) return
      const mins = (s: string) => { const d = new Date(s); return d.getHours() * 60 + d.getMinutes() }
      const out: Meeting[] = []
      for (const e of evs) {
        if (e.allDay || !e.start) continue
        const start = mins(e.start)
        // Duración desde los timestamps completos (no minutos-del-día): soporta cruce de medianoche.
        const dur = e.end ? Math.max(15, Math.round((new Date(e.end).getTime() - new Date(e.start).getTime()) / 60000)) : 30
        out.push({ id: e.id, name: e.title || 'Reunión', start, dur, date: iso(new Date(e.start)), location: e.location, description: e.description, htmlLink: e.htmlLink, hangoutLink: e.hangoutLink })
      }
      setMeetings(out)
    }).catch(() => {}).finally(() => setMeetingsOk(true))
  }, [])
  useEffect(() => { loadMeetings() }, [loadMeetings])
  // Mientras un editor (tarea/registro/agendar) o el MODO FOCO está abierto NO refrescamos: si no,
  // un poll en vuelo podría revertir una edición recién guardada (subtareas/links/comentarios del
  // foco) hasta que el server persista → "se ve tarde".
  const editorOpenRef = useRef(false)
  useEffect(() => { editorOpenRef.current = editTask !== null || histIdx !== null || scheduleAt !== null || focusOpen }, [editTask, histIdx, scheduleAt, focusOpen])
  // Al volver a la pestaña de Tiempo (tras editar en Épicas) se refresca solo.
  useEffect(() => {
    const canRefresh = () => document.visibilityState === 'visible' && !editorOpenRef.current
    // Re-lee el estado durable del servidor al volver: si OTRO dispositivo/pestaña lo dejó más
    // nuevo (serverTs > el ts local), lo ADOPTA antes de seguir editando aquí. Así una edición en
    // el teléfono no se pierde cuando la laptop (con estado viejo en memoria) guarde encima.
    // Conserva la sesión viva de aquí (pickSession). También corre cada 25s con la pestaña visible, aun
    // con un editor abierto: si no hay nada más nuevo la lectura cuenta como vigente (lastOkRef).
    const adopt = () => {
      if (document.visibilityState !== 'visible') return
      if (!syncedRef.current) { repullRef.current(); return }   // sin lectura válida vigente: (re)intenta ésa
      fetch('/api/tiempo-estado').then(r => r.json()).then(j => {
        if (!j?.ok || !j.ready || !aliveRef.current || !syncedRef.current) return   // muerta o re-cerrada: no escribas
        if (pendingPush.current || pushingRef.current) return   // subida propia pendiente/en vuelo: esta lectura no la trae (su respuesta sí)
        const serverTs = Number(j.ts) || 0
        const curTs = Number(localStorage.getItem(TS_KEY) || 0)
        if (serverTs > curTs && j.data && Object.keys(j.data).length) {
          // Con un editor abierto (va por índice) no se reemplaza de golpe, pero tampoco se sigue subiendo lo
          // viejo: se re-cierra la subida y pullState reconcilia (lo editado aquí se aplica encima de lo nuevo).
          if (!canRefresh()) { syncedRef.current = false; baseRef.current = dataRef.current; repullRef.current(); return }
          const sv = Object.assign(defaults(), j.data)
          // Sesión: gana la de `mod` más nuevo; si la local ya terminó en OTRO dispositivo (tombstone
          // sessionEnd > su inicio), se limpia — así el cronómetro no queda "vivo" ni se registra doble.
          const localSess = dataRef.current.session
          const endedElsewhere = !!localSess && (Number(sv.sessionEnd) || 0) > (localSess.startedAt || 0)
          const sess = (localSess && sv.session)
            ? ((localSess.mod || 0) >= (sv.session.mod || 0) ? localSess : sv.session)
            : (localSess && !sv.session) ? (endedElsewhere ? null : localSess) : sv.session
          const merged = { ...sv, session: sess }
          dataRef.current = merged; setData(merged)
          serverTsRef.current = serverTs; confirmadoRef.current = sv
          try { localStorage.setItem(KEY, JSON.stringify(merged)); localStorage.setItem(TS_KEY, String(serverTs)) } catch {}
        }
        lastOkRef.current = Date.now()
      }).catch(() => {})
    }
    // Si hace >1 min que no hay una lectura/escritura confirmada (segundo plano, laptop dormida, red
    // caída…), lo local puede estar viejo: se re-cierra la subida (y la sesión) hasta releer. Lo que se
    // edite mientras tanto se aplica encima de lo leído (pullState), no se pierde.
    const recheck = () => {
      if (!syncedRef.current || document.visibilityState !== 'visible' || Date.now() - lastOkRef.current <= 60000) return
      if (pendingPush.current || pushingRef.current) return   // su confirmación renueva la vigencia
      syncedRef.current = false; baseRef.current = dataRef.current; repullRef.current()
    }
    const onVis = () => {
      if (document.visibilityState !== 'visible') return
      recheck()
      if (canRefresh()) { adopt(); refreshTasks(); loadMeetings() }
    }
    const onFocus = () => { recheck(); if (canRefresh()) { adopt(); refreshTasks(); loadMeetings() } }
    // OTRA pestaña del MISMO navegador (p.ej. el widget de foco en /epicas) cambió margen.v1 →
    // adóptalo en memoria. Sin esto, esta pestaña quedaba ciega y su próximo save() pisaba la
    // sesión/el historial escritos desde /epicas. No adopta con un editor abierto (edición por índice).
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY || !e.newValue) return
      // Con un editor abierto no se reemplaza (va por índice), pero tampoco se sigue con la copia vieja (su
      // próximo save pisaría lo de la otra pestaña): se re-cierra la subida y pullState reconcilia sobre KEY.
      if (editorOpenRef.current) { if (syncedRef.current) { syncedRef.current = false; baseRef.current = dataRef.current; repullRef.current() } return }
      try {
        const inc = Object.assign(defaults(), JSON.parse(e.newValue))
        // Elige la sesión a conservar: si AMBAS traen una, gana la de `mod` más nuevo (así un
        // pause/resume reciente en la otra pestaña —o aquí— no lo pisa una copia rancia). Si sólo la
        // local, se conserva salvo tombstone (ya terminó en otro lado). Si sólo la entrante, se adopta.
        const localSess = dataRef.current.session
        const endedElsewhere = !!localSess && (Number(inc.sessionEnd) || 0) > (localSess.startedAt || 0)
        const sess = (localSess && inc.session)
          ? ((localSess.mod || 0) >= (inc.session.mod || 0) ? localSess : inc.session)
          : (localSess && !inc.session) ? (endedElsewhere ? null : localSess) : inc.session
        const next = { ...inc, session: sess }
        dataRef.current = next   // un save() antes del siguiente render ya mezcla sobre esto, no sobre la copia vieja
        setData(next)
      } catch {}
    }
    document.addEventListener('visibilitychange', onVis)
    document.addEventListener('pointerdown', recheck, true)   // antes del clic: una acción sobre lo viejo espera a releer
    window.addEventListener('focus', onFocus)
    window.addEventListener('storage', onStorage)
    // Poll "en vivo": cada 25s refleja cambios de Épicas (salvo con un editor abierto) y del estado de
    // Tiempo de otros dispositivos, sin recargar.
    const id = setInterval(() => { if (document.visibilityState !== 'visible') return; adopt(); if (canRefresh()) refreshTasks() }, 25000)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis); document.removeEventListener('pointerdown', recheck, true); window.removeEventListener('focus', onFocus); window.removeEventListener('storage', onStorage) }
  }, [refreshTasks, loadMeetings])

  // Tareas del día visible (plan === día, o recurrente que aplica ese día).
  const tasks = useMemo<TodayTask[] | null>(() => {
    if (allTasks === null) return null
    const t0 = iso(new Date())
    // Tareas a las que YA les pusiste tiempo hoy: salen de "lo que hiciste hoy", así que se
    // quitan de la lista de tareas del día (sólo en la vista de hoy) para no duplicar.
    const worked = new Set(data.history.filter(h => h.date === t0 && h.taskId).map(h => h.taskId))
    const back = new Set(data.backToTasks || [])   // devueltas a la lista pese a tener tiempo
    return allTasks.filter(t => {
      if (t.task.status === 'Terminada' || t.task.status === 'Archivada') return false
      const backed = taskDay === t0 && back.has(`${t0}·${t.task.id}`)
      // Aparece si está planeada ese día, o es recurrente hoy, O la devolviste con "↩ A tareas".
      if (!(backed || ((taskOnDay(t.task, taskDay) || recurringDueToday(t.task, taskDay)) && !dayPlanDoneT(t.task, taskDay)))) return false
      // Se oculta si ya tiene tiempo hoy y NO la devolviste.
      if (taskDay === t0 && worked.has(t.task.id) && !backed) return false
      return true
    }).map(t => ({ ...t, recurring: recurringDueToday(t.task, taskDay) }))
  }, [allTasks, taskDay, data.history, data.backToTasks])
  const selTask = (tasks || []).find(t => t.task.id === selTaskId) || null
  const selMeeting = meetings.find(m => m.id === selMeetingId) || null

  // Tareas del día que se PLANIFICA (Planificador): planeadas ese día o recurrentes ese día.
  const planTasks = useMemo<TodayTask[] | null>(() => {
    if (allTasks === null) return null
    // Las que ya se trabajaron ese día (tienen registro) NO deben salir en "por agendar".
    const workedDay = new Set((data.history || []).filter(h => h.date === planDay && h.taskId).map(h => h.taskId))
    return allTasks
      .filter(t => t.task.status !== 'Terminada' && t.task.status !== 'Archivada')
      .filter(t => (taskOnDay(t.task, planDay) || recurringDueToday(t.task, planDay)) && !dayPlanDoneT(t.task, planDay))
      .filter(t => !workedDay.has(t.task.id))
      .map(t => ({ ...t, recurring: recurringDueToday(t.task, planDay) }))
  }, [allTasks, planDay, data.history])

  // Rutinas diarias de Épicas que aplican el día visible (para marcarlas / iniciarlas aquí).
  // Rutinas diarias como TRACKER SEMANAL (7 chips L-D con progreso, como en Épicas): por cada
  // rutina de cada épica, los 7 booleanos de la semana de `taskDay` + cuántos días lleva.
  const weekRoutines = useMemo(() => {
    const monday = mondayOfISO(taskDay)
    const dates = Array.from({ length: 7 }, (_, i) => addDaysISO(monday, i))
    const list = epicasList.flatMap(e => (e.routines || []).map((r, rIdx) => {
      const week = (r.weeks && r.weeks[monday] && r.weeks[monday].length === 7) ? r.weeks[monday] : [false, false, false, false, false, false, false]
      return { epicaId: e.id, epicaName: e.name, color: e.color, rIdx, name: r.t, week, done: week.filter(Boolean).length }
    }))
    return { monday, dates, list }
  }, [epicasList, taskDay])

  // Épicas presentes en las tareas de hoy (para el filtro por épica).
  const todayEpicas = useMemo(() => {
    const seen = new Map<string, { id: string; name: string; color: string }>()
    for (const t of tasks || []) if (!seen.has(t.epicaId)) seen.set(t.epicaId, { id: t.epicaId, name: t.epicaName, color: t.color })
    return [...seen.values()]
  }, [tasks])
  // Rango GLOBAL en orden manual (planOrder) sobre TODAS las tareas del día — para que el número
  // muestre el lugar en toda la lista aunque estés filtrando por épica ("en qué lugar va del total").
  const manualRank = useMemo(() => {
    const m: Record<string, number> = {}
    const arr = [...(tasks || [])].sort((a, b) => (a.task.planOrder ?? 1e9) - (b.task.planOrder ?? 1e9))
    arr.forEach((t, i) => { if (t.task.id) m[t.task.id] = i + 1 })
    return m
  }, [tasks])
  // Tareas ESTANCADAS: las que empezaste (En curso / con avance / con bitácora) pero llevas ≥3 días
  // sin tocarlas (último avance o creación). Mapea taskId → días sin avanzar (para el badge).
  const staleByTask = useMemo(() => {
    const t0 = iso(new Date())
    const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T00:00:00').getTime() - new Date(a + 'T00:00:00').getTime()) / 86400000)
    const m: Record<string, number> = {}
    for (const t of allTasks || []) {
      const tk = t.task; if (!tk.id || tk.status === 'Terminada' || tk.status === 'Archivada') continue
      const log = (tk.progressLog as EpicaProgressEntry[] | undefined) || []
      const started = tk.status === 'En curso' || (typeof tk.progress === 'number' && tk.progress > 0) || log.length > 0
      if (!started) continue
      const lastD = log.length ? [...log].map(x => x.d).sort().slice(-1)[0] : (tk.createdAt || null)
      if (!lastD) continue
      const d = daysBetween(lastD, t0)
      if (d >= 3) m[tk.id] = d
    }
    return m
  }, [allTasks])
  const filteredTasks = useMemo(() => {
    if (tasks === null) return null
    const arr = tasks.filter(t => {
      if (filters.epica && t.epicaId !== filters.epica) return false
      if (filters.prio.size && !filters.prio.has(t.task.priority || '')) return false
      if (filters.diff.size && !filters.diff.has(t.task.difficulty || '')) return false
      if (filters.estado.size && !filters.estado.has(t.task.status || '')) return false
      return true
    })
    const PR: Record<string, number> = { alta: 0, media: 1, baja: 2 }
    const DF: Record<string, number> = { facil: 0, media: 1, dificil: 2 }
    if (sortBy === 'alfa') arr.sort((a, b) => (a.task.t || '').localeCompare(b.task.t || '', 'es'))
    else if (sortBy === 'prioridad') arr.sort((a, b) => (PR[a.task.priority || ''] ?? 9) - (PR[b.task.priority || ''] ?? 9))
    else if (sortBy === 'dificultad') arr.sort((a, b) => (DF[a.task.difficulty || ''] ?? 9) - (DF[b.task.difficulty || ''] ?? 9))
    else if (sortBy === 'plan') {
      // Orden en que las planeaste en el Planificador (por hora de agendado); las no agendadas al final.
      const ord = new Map<string, number>()
      for (const s of (data.scheduled || []).filter(s => (s.date || taskDay) === taskDay && s.taskId)) if (!ord.has(s.taskId!)) ord.set(s.taskId!, s.start)
      arr.sort((a, b) => (ord.get(a.task.id || '') ?? 1e9) - (ord.get(b.task.id || '') ?? 1e9) || (a.task.planOrder ?? 1e9) - (b.task.planOrder ?? 1e9))
    }
    else arr.sort((a, b) => (a.task.planOrder ?? 1e9) - (b.task.planOrder ?? 1e9))  // manual
    return arr
  }, [tasks, filters, sortBy, data.scheduled, taskDay])
  // "En espera / Por revisar": tareas marcadas como 'Esperando' (esperas email/respuesta/…). Se separan
  // de las de TRABAJAR para que no ensucien la lista; sólo se revisan (¿ya llegó?).
  const workTasks = useMemo(() => filteredTasks === null ? null : filteredTasks.filter(t => t.task.status !== 'Esperando'), [filteredTasks])
  const waitTasks = useMemo(() => filteredTasks === null ? [] : filteredTasks.filter(t => t.task.status === 'Esperando'), [filteredTasks])

  function save(patch: Partial<AppData>) {
    const prevH = dataRef.current.history
    const nd = { ...dataRef.current, ...patch }
    dataRef.current = nd
    // Poda: conserva ~12 semanas de historial (Historial sólo usa la última semana); evita que
    // el blob de estado crezca sin fin. Sólo se poda cuando ya hay muchas entradas.
    if (nd.history && nd.history.length > 500) {
      const cutoff = addDaysISO(iso(new Date()), -84)
      nd.history = nd.history.filter(h => h.date >= cutoff)
    }
    // Los agendados son de un día concreto: descarta los de días pasados para que no se
    // acumulen (ni reaparezcan en la cinta). Los sin fecha (legado) se tratan como de hoy.
    const t0 = iso(new Date())
    if (nd.scheduled && nd.scheduled.length) nd.scheduled = nd.scheduled.filter(s => (s.date || t0) >= t0)
    // backToTasks son claves `fecha·id`: conserva sólo las de hoy (la lista de tareas es del día).
    if (nd.backToTasks && nd.backToTasks.length) nd.backToTasks = nd.backToTasks.filter(k => k.split('·')[0] === t0)
    setData(nd)
    // Sin una lectura válida vigente del servidor: sólo local, sin tocar el ts (sigue siendo la versión
    // base para comparar) ni subir; pullState() lo reconcilia (aplicándolo encima de lo más nuevo) y lo sube.
    // Los renglones NUEVOS (o ediciones de ésos) quedan pendientes en DIRTY_KEY hasta que un PUT los confirme;
    // ya sincronizado, borrar/editar un pendiente también lo actualiza ahí (si no, revivía al reconciliar).
    const pre = !syncedRef.current
    if (pre) dirtyRef.current = true
    if (patch.history && patch.history !== prevH && (pre || pendRowsRef.current.length)) {
      const nextSet = new Set(patch.history), prevSet = new Set(prevH)
      const rm = new Set(prevH.filter(h => !nextSet.has(h)).map(rowKey)), add = patch.history.filter(h => !prevSet.has(h))
      const wasPend = pendRowsRef.current.some(p => rm.has(rowKey(p)))
      pendRowsRef.current = pendRowsRef.current.filter(p => !rm.has(rowKey(p))).concat(wasPend || (pre && rm.size === 0) ? add : [])
      if (!pre) try { if (pendRowsRef.current.length) localStorage.setItem(DIRTY_KEY, JSON.stringify({ rows: pendRowsRef.current })); else localStorage.removeItem(DIRTY_KEY) } catch {}
    }
    if (pre) {
      // La base va con la marca: tras recargar o cerrar, KEY ya trae estas ediciones y sólo contra ella se distinguen.
      try { localStorage.setItem(KEY, JSON.stringify(nd)); localStorage.setItem(DIRTY_KEY, JSON.stringify({ rows: pendRowsRef.current, base: baseRef.current })) } catch {}
      return
    }
    try { localStorage.setItem(KEY, JSON.stringify(nd)); localStorage.setItem(TS_KEY, String(Date.now())) } catch {}
    // Push durable a Supabase (debounce): localStorage es el instantáneo/offline. El ts lo
    // asigna el servidor y lo guardamos al responder (fuente única de versión).
    pendingPush.current = nd
    if (pushTimer.current) clearTimeout(pushTimer.current)
    pushTimer.current = setTimeout(() => pushNow(), 900)
  }
  // Sube lo pendiente (debounce o flush). Con keepalive (ocultar/cerrar/desmontar) la respuesta igual se
  // procesa si la página sigue viva: sin eso los renglones pendientes nunca se daban por confirmados.
  function pushNow(keepalive = false) {
    if (pushTimer.current) { clearTimeout(pushTimer.current); pushTimer.current = null }
    const body = pendingPush.current; pendingPush.current = null
    if (!body) return   // ya lo subió flush(): un PUT de `null` dejaría el estado del server VACÍO
    const json = JSON.stringify({ data: body, ...(serverTsRef.current ? { baseTs: serverTsRef.current } : {}) })
    pushingRef.current = true
    // keepalive rechaza cuerpos de más de 64 KB: arriba de eso va como petición normal.
    fetch('/api/tiempo-estado', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: json, keepalive: keepalive && new Blob([json]).size < 60000 })
      .then(async r => {
        if (r.status === 409) {
          // Otro equipo guardó una versión más nueva: se junta lo de aquí encima de la suya y se vuelve a subir.
          const j = await r.json().catch(() => null)
          if (!j?.conflict || !aliveRef.current) throw new Error('choque de versiones')
          const sv = Object.assign(defaults(), j.data || {}) as AppData
          const merged = reconciliar(confirmadoRef.current, dataRef.current, sv, pendRowsRef.current)
          serverTsRef.current = Number(j.ts) || 0; confirmadoRef.current = sv
          if (!sameJ(merged.history.map(rowKey), dataRef.current.history.map(rowKey))) setHistIdx(null)
          dataRef.current = merged; setData(merged)
          try { localStorage.setItem(KEY, JSON.stringify(merged)); localStorage.setItem(TS_KEY, String(serverTsRef.current)) } catch {}
          pendingPush.current = merged
          setTimeout(() => pushNow(), 0)   // después del finally de esta subida (que suelta pushingRef)
          return null
        }
        if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error('estado ' + r.status + ' ' + t.slice(0, 160)) }
        return r.json()
      })
      .then(j => {
        if (j === null) return
        if (j?.ts) {
          serverTsRef.current = Number(j.ts) || serverTsRef.current; confirmadoRef.current = body
          try { localStorage.setItem(TS_KEY, String(j.ts)) } catch {}
          lastOkRef.current = Date.now()
          // Confirmado: los renglones pendientes que este blob llevaba dejan de estarlo (y sin pendientes se
          // borra la marca). No si ya hay otros cambios sin sincronizar esperando su propia reconciliación.
          if (!dirtyRef.current) pendRowsRef.current = settleDirty(body.history || [])
        }
        setSaveErr(pendingSync.current.size > 0); if (pendingSync.current.size === 0) setSaveErrMsg('')
      })
      .then(() => { pushFallos.current = 0 })
      .catch(e => {
        setSaveErr(true); setSaveErrMsg(String(e?.message || e).slice(0, 180)); console.error('[tiempo] guardado de estado falló:', e)
        // Sin reintento, lo que no subió (p. ej. una sesión terminada sin señal) se quedaba sólo en este equipo
        // y otro equipo lo pisaba después. Se vuelve a intentar (5 s, 15 s, 45 s… hasta 2 min) con lo más nuevo.
        if (!pendingPush.current) pendingPush.current = body
        const espera = Math.min(120_000, 5000 * 3 ** pushFallos.current); pushFallos.current++
        if (pushTimer.current) clearTimeout(pushTimer.current)
        pushTimer.current = setTimeout(() => pushNow(), espera)
      })
      .finally(() => { pushingRef.current = false })
  }
  const patchBlock = (id: string, patch: Partial<AppData['blocks'][number]>) =>
    save({ blocks: data.blocks.map(b => b.id === id ? { ...b, ...patch } : b) })
  const toggleDay = (id: string, i: number) => {
    const b = data.blocks.find(x => x.id === id); if (!b) return
    const days = (b.days && b.days.length === 7) ? [...b.days] : [true, true, true, true, true, true, true]
    days[i] = !days[i]; patchBlock(id, { days })
  }
  const daysPreset = (id: string, p: 'all' | 'week' | 'weekend') =>
    patchBlock(id, { days: p === 'all' ? [true, true, true, true, true, true, true] : p === 'week' ? [false, true, true, true, true, true, false] : [true, false, false, false, false, false, true] })

  /* ── Cálculo (portado de renderVals, tono "cuidadora") ─────────────────── */
  const V = useMemo(() => {
    const bed = data.bed, sleepGoal = data.sleep, session = data.session
    // Sólo los bloques protegidos que aplican HOY (según sus días) + reuniones del calendario.
    const dow = new Date().getDay()
    const todayBlocks = data.blocks.filter(b => blockActiveOn(b, dow))
    const todayStr = iso(new Date())
    const meetingBlocks = meetings.filter(m => m.date === todayStr).map(m => ({ id: 'cal:' + m.id, name: m.name, area: 'personas' as Area, start: m.start, dur: m.dur, cal: true }))
    const blocks = todayBlocks.concat(meetingBlocks).sort((a, b) => a.start - b.start)
    const sleepBlock = { id: '__sleep', name: 'Dormir', area: 'sueno' as Area, start: bed, dur: sleepGoal }
    const timeline = blocks.concat([sleepBlock])

    // Tiempo útil: minutos libres entre ahora y dormir. UNIÓN de bloques (blocks ya
    // está ordenado), para no restar dos veces lo que una reunión y la rutina comparten.
    // Entre la medianoche y la hora de despertar (con hora de dormir de noche) ya es tiempo de sueño: sin esto,
    // a las 00:30 con cama a las 22:30 decía «te quedan 21 h 50 min».
    const deMadrugada = bed > 720 && now < (bed + sleepGoal) % 1440
    let free = deMadrugada ? 0 : Math.max(0, bed - now)
    let coveredEnd = now
    for (const b of blocks) {
      const s = Math.max(b.start, now), e = Math.min(b.start + b.dur, bed)
      if (e <= s) continue
      const from = Math.max(s, coveredEnd)
      if (e > from) free -= (e - from)
      coveredEnd = Math.max(coveredEnd, e)
    }
    free = deMadrugada ? 0 : Math.max(0, free)

    // Cap en `bed`: un bloque/reunión que empieza DESPUÉS de dormir no cuenta como
    // "próxima interrupción" (si no, la ventana se pasaría del sueño).
    const nextBlock = blocks.find(b => b.start + b.dur > now && b.start < bed)
    const windowMins = deMadrugada ? 0 : nextBlock ? Math.max(0, nextBlock.start - now) : Math.max(0, bed - now)
    // Redondea HACIA ABAJO a múltiplos de 15 (malla del slider): la duración "segura"
    // nunca excede la ventana; si la ventana es <15, safeMax=0 y la píldora se deshabilita.
    const safeMax = Math.floor(windowMins / 15) * 15

    // Hora de corte inversa: la última hora en que puedes EMPEZAR `dur` sin tocar la
    // rutina ni el sueño. Se buscan las ventanas libres entre ahora y la hora de dormir.
    const freeWindows: { s: number; e: number }[] = []
    let fc = now
    for (const b of blocks) {
      const s = Math.max(b.start, now), e = b.start + b.dur
      if (e <= now) continue
      if (s > fc) freeWindows.push({ s: fc, e: s })
      fc = Math.max(fc, e)
    }
    if (fc < bed) freeWindows.push({ s: fc, e: bed })
    let cutoff: number | null = null
    for (const w of freeWindows) if (w.e - w.s >= dur) cutoff = Math.max(cutoff ?? -1, w.e - dur)
    // Huecos libres futuros (para sugerir dónde cabe una tarea al agendarla).
    const freeGaps = freeWindows.map(w => ({ s: w.s, e: w.e, len: w.e - w.s }))
    const nextGap = freeGaps.find(g => g.len >= 15 && g.e > now)

    const simStart = now, simEnd = simStart + dur
    const overlap = (aS: number, aE: number, bS: number, bE: number) => Math.max(0, Math.min(aE, bE) - Math.max(aS, bS))
    const afectados: { name: string; detail: string; mins: number; id: string }[] = []
    const intactos: { name: string; detail: string; id: string }[] = []
    for (const b of timeline) {
      const o = overlap(simStart, simEnd, b.start, b.start + b.dur)
      if (o >= 1) afectados.push({ name: b.name, detail: o >= b.dur - 1 ? 'se elimina' : '−' + hm(o), mins: o, id: b.id })
      else if (b.start + b.dur > now) intactos.push({ name: b.name, detail: hm(b.dur), id: b.id })
    }
    const sleepDebt = overlap(simStart, simEnd, bed, bed + sleepGoal)
    const hitAny = afectados.length > 0
    // Minutos de tiempo PROTEGIDO (no sueño) realmente invadidos, en UNIÓN: si una
    // reunión cae dentro de un bloque de rutina, esos minutos no se cuentan dos veces.
    let invaded = 0, ic = simStart
    for (const b of blocks) {
      const s = Math.max(b.start, simStart), e = Math.min(b.start + b.dur, simEnd)
      if (e <= s) continue
      const from = Math.max(s, ic)
      if (e > from) invaded += (e - from)
      ic = Math.max(ic, e)
    }

    let verdictKicker, verdictTitle, verdictText, verdictBg, verdictBorder, verdictFg
    if (!hitAny) {
      verdictKicker = 'cabe sin costo'
      verdictTitle = 'Terminas a las ' + clock(simEnd) + ' y no tocas nada.'
      verdictText = 'Después te quedan ' + hm(Math.max(0, free - dur)) + ' de tiempo útil, y tu rutina sigue intacta.'
      verdictBg = '#eef1e7'; verdictBorder = '#dbe2cd'; verdictFg = '#4f6238'
    } else if (sleepDebt < 1) {
      verdictKicker = 'cabe con costo'
      verdictTitle = 'Terminas a las ' + clock(simEnd) + ' invadiendo ' + hm(invaded) + ' de tiempo protegido.'
      verdictText = 'Duermes igual, pero lo pagas con ' + afectados.map(a => a.name.toLowerCase()).join(' y ') + '.'
      verdictBg = '#f7ece2'; verdictBorder = '#ecd9cb'; verdictFg = '#8a4b28'
    } else {
      verdictKicker = 'sale de tu sueño'
      verdictTitle = 'Terminarías a las ' + clock(simEnd) + ' y dormirías ' + hm(sleepGoal - sleepDebt) + '.'
      verdictText = 'Esto ya no se paga con ocio: se paga con mañana. ' + (safeMax >= 1 ? hm(safeMax) + ' ahora deja el día intacto.' : 'Ahora ya no queda margen sin costo.')
      verdictBg = '#f6e3dd'; verdictBorder = '#e8cabf'; verdictFg = '#8a3c2a'
    }

    // barra del día: lo YA HECHO (pasado, por su hora) + protegido/agendado/libre (futuro)
    const dayISO = iso(new Date())
    const scheduled = (data.scheduled || []).filter(s => (s.date || dayISO) === dayISO).slice().sort((a, b) => a.start - b.start)
    const maxSchedEnd = scheduled.reduce((m, s) => Math.max(m, s.start + s.dur), 0)
    // Minutos ya COMPROMETIDOS por lo agendado que caen en tiempo libre (no en rutina protegida):
    // el tiempo útil "de verdad" descuenta esto, para que el número no mienta.
    let committed = 0
    for (const w of freeWindows) {
      let cvr = w.s
      for (const s of scheduled) {
        const a = Math.max(s.start, w.s, cvr), b = Math.min(s.start + s.dur, w.e)
        if (b > a) { committed += b - a; cvr = Math.max(cvr, b) }
      }
    }
    const freeUncommitted = Math.max(0, free - committed)
    const doneToday = data.history.filter(h => h.date === dayISO && h.start < now).sort((a, b) => a.start - b.start)
    const scaleEnd = Math.max(bed + 30, simEnd + 15, maxSchedEnd + 15)
    const barStart = doneToday.length ? Math.min(now, doneToday[0].start) : now
    const total = Math.max(1, scaleEnd - barStart)
    const raw: { s: number; e: number; kind: 'free' | 'prot' | 'done' | 'sched'; area?: Area; name?: string }[] = []
    let cursor = barStart
    for (const d of doneToday) {                       // tramo pasado = lo que hiciste
      const s = Math.max(d.start, cursor), e = Math.min(d.start + d.dur, now)
      if (e <= s) continue
      if (s > cursor) raw.push({ s: cursor, e: s, kind: 'free' })
      raw.push({ s, e, kind: 'done', area: d.area, name: d.name })
      cursor = Math.max(cursor, e)
    }
    if (cursor < now) { raw.push({ s: cursor, e: now, kind: 'free' }); cursor = now }
    // Futuro: protegido/reuniones (timeline) + lo agendado por ti, intercalado por hora.
    const futureItems: { start: number; dur: number; name: string; kind: 'prot' | 'sched' }[] = [
      ...timeline.map(b => ({ start: b.start, dur: b.dur, name: b.name, kind: 'prot' as const })),
      ...scheduled.map(s => ({ start: s.start, dur: s.dur, name: s.name, kind: 'sched' as const })),
    ].sort((a, b) => a.start - b.start)
    for (const b of futureItems) {
      const s = Math.max(b.start, cursor), e = Math.min(b.start + b.dur, scaleEnd)
      if (e <= s) continue
      if (s > cursor) raw.push({ s: cursor, e: s, kind: 'free' })
      raw.push({ s: Math.max(s, cursor), e, kind: b.kind, name: b.name })
      cursor = Math.max(cursor, e)
    }
    if (cursor < scaleEnd) raw.push({ s: cursor, e: scaleEnd, kind: 'free' })
    type Seg = { w: number; bg: string; name: string; kind: 'done' | 'sched' | 'sim' | 'prot' | 'free'; s: number; e: number; label: string }
    const seg = (s: number, e: number, bg: string, name: string, kind: Seg['kind']): Seg =>
      ({ w: ((e - s) / total) * 100, bg, name, kind, s, e, label: `${name} · ${clock(s)}–${clock(e)} · ${hm(e - s)}` })
    const segs: Seg[] = []
    // El bloque "evaluando" (simulación) sólo se dibuja mientras el popup de costo está abierto,
    // para que la barra no muestre un bloque fantasma cuando no estás evaluando nada.
    const simActive = costOpen
    for (const r of raw) {
      if (r.kind === 'done') { segs.push(seg(r.s, r.e, AREAS[r.area!]?.color || '#8b8379', r.name || 'Hecho', 'done')); continue }
      if (r.kind === 'sched') { segs.push(seg(r.s, r.e, '#c2933a', r.name || 'Agendado', 'sched')); continue }
      const parts: { s: number; e: number; work: boolean }[] = []
      const iS = simActive ? Math.max(r.s, simStart) : Infinity, iE = simActive ? Math.min(r.e, simEnd) : -Infinity
      if (iE > iS) {
        if (r.s < iS) parts.push({ s: r.s, e: iS, work: false })
        parts.push({ s: iS, e: iE, work: true })
        if (r.e > iE) parts.push({ s: iE, e: r.e, work: false })
      } else parts.push({ s: r.s, e: r.e, work: false })
      for (const p of parts) {
        if (p.e - p.s < 0.5) continue
        const bg = p.work ? (r.kind === 'prot' ? '#8a3c2a' : '#b4653a') : (r.kind === 'prot' ? '#6f8256' : '#eee6da')
        const nm = p.work ? 'El bloque que evalúas' : (r.kind === 'prot' ? (r.name || 'Protegido') : 'Libre')
        segs.push(seg(p.s, p.e, bg, nm, p.work ? 'sim' : (r.kind === 'prot' ? 'prot' : 'free')))
      }
    }
    // Marcas de hora para la barra del día
    const barTicks: { label: string; left: number }[] = []
    for (let h = Math.ceil(barStart / 60); h <= Math.floor(scaleEnd / 60); h++) barTicks.push({ label: clock(h * 60), left: ((h * 60 - barStart) / total) * 100 })

    const upcoming = timeline.filter(b => b.start + b.dur > now).map(b => {
      const hit = afectados.find(a => a.id === b.id)
      return {
        start: b.start, durMin: b.dur,
        range: clock(b.start) + '–' + clock(b.start + b.dur),
        name: b.name, dur: hm(b.dur),
        dot: AREAS[b.area] ? AREAS[b.area].color : '#8b8379',
        nameColor: hit ? '#8a3c2a' : '#1c1a17',
        state: hit ? hit.detail : 'protegido',
        stateColor: hit ? '#8a3c2a' : '#4f6238',
        cal: !!(b as { cal?: boolean }).cal,
      }
    })

    // sesión
    const elapsed = session ? Math.max(0, sessionElapsed(session, now)) : 0
    const planned = session ? session.dur : 0
    const paused = !!(session && session.pausedAt != null)
    const sEnd = session ? Math.round(now) + Math.max(0, planned - elapsed) : 0

    // semana
    const today = iso(new Date())
    const week: { date: string; dow: number }[] = []
    for (let i = 6; i >= 0; i--) { const dt = new Date(Date.now() - i * 86400000); week.push({ date: iso(dt), dow: dt.getDay() }) }
    const weekSet = week.map(w => w.date)
    const inWeek = data.history.filter(h => weekSet.indexOf(h.date) >= 0)
    const byArea: Record<string, number> = {}
    for (const h of inWeek) byArea[h.area] = (byArea[h.area] || 0) + h.dur
    const weekTotal = Object.values(byArea).reduce((a, b) => a + b, 0) || 1
    const maxArea = Math.max.apply(null, Object.values(byArea).concat([1]))
    const areaStats = (Object.keys(AREAS) as Area[]).filter(k => byArea[k]).sort((a, b) => byArea[b] - byArea[a]).map(k => ({
      label: AREAS[k].label, hours: hm(byArea[k]),
      share: Math.round((byArea[k] / weekTotal) * 100) + '%',
      pct: (byArea[k] / maxArea) * 100, bg: AREAS[k].color,
    }))

    const dayOk: Record<string, boolean | null> = {}
    let weekSleepDebt = 0, sleptDays = 0
    for (const w of week) {
      const rows = data.history.filter(h => h.date === w.date)
      const sl = rows.filter(r => r.area === 'sueno').reduce((s, r) => s + r.dur, 0)
      const body = rows.filter(r => r.area === 'cuerpo').reduce((s, r) => s + r.dur, 0)
      // El día EN CURSO queda pendiente (null): aún no duermes, así no rompe la racha.
      dayOk[w.date] = (rows.length === 0 || w.date === today) ? null : (sl >= sleepGoal - 30 && body >= 45)
      // Deuda de sueño: cuenta los días con registro de sueño (aunque sea 0h = deuda máxima);
      // los días sin registro (futuros/vacíos) no entran.
      const hasSleep = rows.some(r => r.area === 'sueno')
      if (hasSleep) { weekSleepDebt += Math.max(0, sleepGoal - sl); sleptDays++ }
    }
    let streak = 0
    for (let i = week.length - 1; i >= 0; i--) { const v = dayOk[week[i].date]; if (v === true) streak++; else if (v === false) break }
    const days = week.map(w => ({ label: DAY_NAMES[w.dow], bg: dayOk[w.date] === null ? '#e2d9cb' : dayOk[w.date] ? '#6f8256' : '#b4653a' }))
    const okCount = week.filter(w => dayOk[w.date] === true).length

    const todayLog = data.history.map((h, idx) => ({ h, idx })).filter(x => x.h.date === today).sort((a, b) => a.h.start - b.h.start).map(x => ({
      idx: x.idx, range: clock(x.h.start) + '–' + clock(x.h.start + x.h.dur), name: x.h.name, dur: hm(x.h.dur),
      dot: AREAS[x.h.area] ? AREAS[x.h.area].color : '#8b8379', done: x.h.done !== false, taskId: x.h.taskId,
    }))
    const workedToday = data.history.filter(h => h.date === today && h.area === 'trabajo').reduce((s, h) => s + h.dur, 0)

    // minutos trabajados por hora HOY (para ver si trabajas en tus horas buenas)
    const workedByHour: Record<number, number> = {}
    for (const hh of data.history) if (hh.date === dayISO && hh.area === 'trabajo') for (let h = Math.floor(hh.start / 60); h <= Math.floor((hh.start + hh.dur - 1) / 60); h++) {
      workedByHour[h] = (workedByHour[h] || 0) + Math.max(0, Math.min((h + 1) * 60, hh.start + hh.dur) - Math.max(h * 60, hh.start))
    }
    // Curva de energía APRENDIDA de tus horas reales de trabajo (área 'trabajo'), con una
    // curva típica como "previa" que domina cuando hay pocos datos. El peso de lo aprendido
    // crece con la cantidad de historial (tope 0.7).
    const workHist: Record<number, number> = {}
    let totalWork = 0
    for (const hh of data.history) {
      if (hh.area !== 'trabajo') continue
      for (let h = Math.floor(hh.start / 60); h <= Math.floor((hh.start + hh.dur - 1) / 60); h++) {
        if (h < 0 || h > 23) continue
        const ov = Math.max(0, Math.min((h + 1) * 60, hh.start + hh.dur) - Math.max(h * 60, hh.start))
        workHist[h] = (workHist[h] || 0) + ov; totalWork += ov
      }
    }
    const learnAvail = totalWork >= 240
    const useLearned = energyLearned && learnAvail
    const maxW = Math.max(1, ...Object.values(workHist))
    const wLearn = Math.min(0.7, totalWork / 2400)
    const prior = (h: number) => h < 9 ? 0.42 : h < 12 ? 1 : h < 13 ? 0.8 : h < 15 ? 0.5 : h < 18 ? 0.78 : h < 20 ? 0.52 : h < 22 ? 0.36 : 0.24
    const energyVal = (h: number) => useLearned ? (1 - wLearn) * prior(h) + wLearn * ((workHist[h] || 0) / maxW) : prior(h)
    const nowH = Math.floor(now / 60)
    const eBars: { h: number; bg: string; worked: boolean; title: string; cur: boolean }[] = []
    for (let h = 7; h <= 22; h++) {
      const val = energyVal(h), cur = nowH === h, pct = Math.round(val * 100), worked = Math.round(workedByHour[h] || 0)
      const base = val >= 0.9 ? '#b4653a' : val >= 0.7 ? '#c99a6f' : val >= 0.5 ? '#cdb79a' : '#dfceb8'
      eBars.push({ h: val * 100, bg: cur ? '#1c1a17' : now / 60 > h + 1 ? '#e4dcd0' : base, worked: worked > 0, cur, title: `${String(h).padStart(2, '0')}:00 · energía ${pct}%${worked ? ` · trabajaste ${hm(worked)}` : ''}` })
    }
    const nowPct = Math.round(energyVal(nowH) * 100)
    const energyNote = useLearned
      ? (nowPct >= 78 ? 'Según tus horas registradas, a esta hora sueles rendir alto: buen momento para lo difícil.'
        : nowPct >= 52 ? 'Según tu historial, rendimiento medio ahora: bien para lo mecánico, no para lo difícil.'
        : 'Según tu historial, a esta hora sueles rendir poco: lo que hagas cuesta más y vale menos.')
      : (nowH < 9 ? 'Aún no llegas a tu pico: calienta con algo ligero antes del trabajo profundo.'
        : nowH < 13 ? 'Estás dentro de tu pico de rendimiento: es el mejor momento para trabajo profundo.'
        : nowH < 15 ? 'Bajón de media tarde. Buen momento para lo mecánico, no para lo difícil.'
        : nowH < 18 ? 'Segunda ventana de foco. Tu pico ya pasó, rinde alrededor del 78%.'
        : 'Rendimiento en descenso: lo que hagas ahora te cuesta más y vale menos.')
    // MEJOR HORA por energía, PENDIENTE (de ahora en adelante hoy): para agendar ahí lo difícil.
    let peakH = -1, peakV = -1
    for (let h = Math.max(nowH, 7); h <= 22; h++) { const v = energyVal(h); if (v > peakV) { peakV = v; peakH = h } }
    const energyPeakLabel = peakH >= 0 ? `${String(peakH).padStart(2, '0')}:00` : ''
    const energyPeakSoon = peakH >= 0 && peakH <= nowH + 1   // tu pico es ahora o casi

    // Todos los bloques de la rutina de hoy con su cuenta regresiva (o "ya pasó") y su duración.
    const routineNext = todayBlocks.slice().sort((a, b) => a.start - b.start).map(b => {
      const past = b.start + b.dur <= now
      return {
        name: b.name, dot: AREAS[b.area]?.color || '#8b8379', at: clock(b.start), past, dur: hm(b.dur),
        when: b.start > now ? 'en ' + hm(b.start - now) : past ? 'ya pasó' : 'en curso',
      }
    })

    // Lo que agendaste hoy y aún no pasa (para verlo y arrancarlo desde la lista del día).
    const scheduledUpcoming = scheduled.filter(s => !s.started && s.start + s.dur > now).map(s => ({
      id: s.id, name: s.name, taskId: s.taskId, epicaId: s.epicaId, start: s.start, dur: s.dur, area: s.area,
      range: clock(s.start) + '–' + clock(s.start + s.dur), durLabel: hm(s.dur),
      dot: AREAS[s.area]?.color || '#c2933a',
      when: s.start > now ? 'en ' + hm(s.start - now) : 'ahora',
    }))

    // Totales de TODO lo trabajado, agrupado por actividad (para el Historial).
    const totalsMap: Record<string, { min: number; n: number; area: Area }> = {}
    for (const h of data.history) totalsMap[h.name] = { min: (totalsMap[h.name]?.min || 0) + h.dur, n: (totalsMap[h.name]?.n || 0) + 1, area: h.area }
    const allTotals = Object.entries(totalsMap).map(([name, v]) => ({ name, mins: v.min, label: hm(v.min), n: v.n, dot: AREAS[v.area]?.color || '#8b8379' })).sort((a, b) => b.mins - a.mins)

    // Resumen de TAREAS (de Épicas) trabajadas: tiempo invertido + si se completaron.
    const taskWork: Record<string, { min: number; done: boolean; area: Area }> = {}
    for (const h of data.history) if (h.taskId) { const k = h.name; taskWork[k] = { min: (taskWork[k]?.min || 0) + h.dur, done: (taskWork[k]?.done || false) || h.done === true, area: h.area } }
    const taskSummary = Object.entries(taskWork).map(([name, v]) => ({ name, mins: v.min, label: hm(v.min), done: v.done, dot: AREAS[v.area]?.color || '#8b8379' })).sort((a, b) => b.mins - a.mins)

    return {
      nowLabel: clock(now),
      dateLabel: new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }),
      free, freeLabel: hm(free),
      committed, committedLabel: hm(committed), freeUncommitted, freeUncommittedLabel: hm(freeUncommitted),
      freeGaps, nextGapLabel: nextGap ? clock(nextGap.s) + '–' + clock(nextGap.e) + ' · ' + hm(nextGap.len) : null,
      freeExplain: (() => {
        const gross = Math.max(0, bed - now), prot = Math.max(0, gross - free)
        return prot > 0
          ? 'De aquí a las ' + clock(bed) + ' hay ' + hm(gross) + ', pero tu rutina y juntas ocupan ' + hm(prot) + ' → quedan ' + hm(free) + ' libres para lo que tú decidas.'
          : 'Es lo que queda entre ahora y las ' + clock(bed) + '. No tienes rutina ni juntas de por medio.'
      })(),
      windowLabel: nextBlock ? hm(windowMins) + ' (hasta ' + clock(nextBlock.start) + ')' : hm(windowMins),
      bedLabel: clock(bed) + ' · despertar ' + clock(bed + sleepGoal),
      workedTodayLabel: workedToday ? hm(workedToday) : '—',
      energy: eBars, energyNote, energyNow: nowPct, energyLearnedActive: useLearned, energyLearnAvail: learnAvail, energyPeakLabel, energyPeakSoon,
      hasSession: !!session, sessionOpen: !!session && !planned, sessionPaused: paused, sessionName: session ? session.name : '',
      sessionStartLabel: session ? clock(session.start) : '',
      sessionElapsedLabel: session ? hm(elapsed) : '',
      sessionPct: session && planned ? Math.min(100, (elapsed / planned) * 100) : 0,
      sessionNote: session ? (paused
        ? 'En pausa · llevas ' + hm(elapsed) + '. Reanuda cuando sigas.'
        : !planned
          ? 'Llevas ' + hm(elapsed) + '. Termina cuando quieras.'
          : elapsed >= planned
            ? 'Ya pasaste los ' + hm(planned) + ' que planeaste. Cada minuto extra sale de lo que viene.'
            : 'Quedan ' + hm(planned - elapsed) + '. Terminarías a las ' + clock(sEnd) + '.') : '',
      durLabel: hm(dur), endLabel: clock(simEnd),
      verdictKicker, verdictTitle, verdictText, verdictBg, verdictBorder, verdictFg,
      hitAny, afectados, safeMax, altLabel: hitAny ? (safeMax >= 1 ? 'Reducir a ' + hm(safeMax) : 'Sin margen ahora') : 'Otra duración',
      cutoff, cutoffLabel: cutoff != null ? clock(cutoff) : null,
      segs, barTicks, upcoming, scheduledUpcoming, scaleEndLabel: clock(scaleEnd), barStartLabel: clock(barStart), barStart, scaleEnd,
      weekRange: week[0].date.slice(8) + '/' + week[0].date.slice(5, 7) + ' – ' + week[6].date.slice(8) + '/' + week[6].date.slice(5, 7),
      routineNext, allTotals, taskSummary,
      weekTotalLabel: hm(weekTotal), areaStats, days,
      weekSleepDebt, weekSleepDebtLabel: hm(weekSleepDebt), sleptDays,
      streakLabel: streak > 0 ? streak + (streak === 1 ? ' día seguido con la rutina protegida' : ' días seguidos con la rutina protegida') : 'Aún sin racha esta semana',
      streakNote: 'Protegiste sueño y cuerpo ' + okCount + ' de 7 días. Los días en terracota son los que costaron descanso o ejercicio.',
      todayLog, logEmpty: todayLog.length ? '' : 'Todavía no hay bloques cerrados hoy. Empieza uno desde Hoy y aparecerá aquí al terminarlo.',
    }
  }, [data, now, dur, meetings, energyLearned, costOpen])

  // Tiempo YA registrado por tarea (todas las sesiones previas, todos los días). Sirve para que,
  // al RETOMAR una tarea, el contador muestre lo acumulado + lo nuevo, y planeado vs real.
  const priorByTask = useMemo(() => {
    const m: Record<string, number> = {}
    for (const h of data.history) if (h.taskId) m[h.taskId] = (m[h.taskId] || 0) + h.dur
    return m
  }, [data.history])
  // Tiempo "de antes" de la sesión en curso. Para tareas RECURRENTES (hábitos) solo cuenta HOY:
  // si no, "planeado vs real" acumularía el tiempo de todos los días contra una estimación por ocurrencia.
  const priorForSession = (s: { taskId?: string }) => {
    if (!s.taskId) return 0
    const t = (allTasks || []).find(x => x.task.id === s.taskId)
    if (t?.task.repeat) { const d0 = iso(new Date()); return data.history.filter(h => h.taskId === s.taskId && h.date === d0).reduce((a, h) => a + h.dur, 0) }
    return priorByTask[s.taskId] || 0
  }

  // Metadatos para el Historial: cruza los registros (que sólo traen epicaId/taskId) con las tareas
  // y épicas para poder filtrar/agrupar por ÉPICA y por DIFICULTAD, y mostrar el nombre/color de la épica.
  const histMeta = useMemo<HistMeta>(() => {
    const task: HistMeta['task'] = {}
    const epica: HistMeta['epica'] = {}
    for (const t of allTasks || []) {
      if (t.task.id) task[t.task.id] = { epicaId: t.epicaId, difficulty: t.task.difficulty }
      if (t.epicaId && !epica[t.epicaId]) epica[t.epicaId] = { name: t.epicaName, color: t.color }
    }
    for (const e of epicasList || []) if (e.id && !epica[e.id]) epica[e.id] = { name: e.name, color: e.color || '#b4653a' }
    return { task, epica }
  }, [allTasks, epicasList])

  /* ── Vista Semana: 7 mini-líneas de tiempo ──
     Por día combina, con prioridad: lo que HICISTE (historial real, sólido) > reuniones/agendado
     (sólo hoy) > tu rutina protegida planeada (tenue). Un barrido por fronteras resuelve traslapes. */
  const WEEK = useMemo(() => {
    const bed = data.bed, sleepGoal = data.sleep
    const wake = (bed + sleepGoal) % 1440
    const winStart = wake > 0 && wake < bed ? wake : 360     // ventana despierto: de despertar a dormir
    const winEnd = bed
    const span = Math.max(60, winEnd - winStart)
    const todayISO = iso(new Date())
    const dowOf = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getDay() }
    type Ev = { start: number; end: number; color: string; name: string; prio: number; faded: boolean }
    const days = weekOfISO(taskDay).map(date => {
      const dow = dowOf(date)
      const ev: Ev[] = []
      // 1 · rutina protegida planeada (tenue)
      for (const b of data.blocks.filter(b => blockActiveOn(b, dow))) ev.push({ start: b.start, end: b.start + b.dur, color: AREAS[b.area]?.color || '#8b8379', name: b.name, prio: 1, faded: true })
      // 2 · reuniones del calendario de ESE día (cualquier día); agendado del día correspondiente
      for (const m of meetings.filter(x => x.date === date)) ev.push({ start: m.start, end: m.start + m.dur, color: AREAS.personas.color, name: m.name, prio: 2, faded: false })
      for (const s of (data.scheduled || []).filter(s => (s.date || todayISO) === date)) ev.push({ start: s.start, end: s.start + s.dur, color: '#c2933a', name: s.name, prio: 2, faded: false })
      // 3 · lo que hiciste ese día (historial real, sólido) — lo que pidió Andrés que se viera
      for (const h of data.history.filter(h => h.date === date && h.area !== 'sueno')) ev.push({ start: h.start, end: h.start + h.dur, color: AREAS[h.area]?.color || '#8b8379', name: h.name, prio: 3, faded: false })

      const bset = new Set<number>([winStart, winEnd])
      for (const e of ev) { const s = Math.max(e.start, winStart), en = Math.min(e.end, winEnd); if (en > s) { bset.add(s); bset.add(en) } }
      const pts = [...bset].filter(x => x >= winStart && x <= winEnd).sort((a, b) => a - b)
      const segs: { w: number; bg: string; faded: boolean; label: string }[] = []
      let doneMin = 0, protMin = 0
      for (let i = 0; i < pts.length - 1; i++) {
        const s = pts[i], e = pts[i + 1]; if (e <= s) continue
        const mid = (s + e) / 2
        const top = ev.filter(x => x.start <= mid && x.end > mid).sort((a, b) => b.prio - a.prio || (a.end - a.start) - (b.end - b.start))[0]
        if (top) {
          if (top.prio === 3) doneMin += (e - s); else protMin += (e - s)
          segs.push({ w: ((e - s) / span) * 100, bg: top.color, faded: top.faded, label: `${top.name} · ${clock(s)}–${clock(e)}` })
        } else segs.push({ w: ((e - s) / span) * 100, bg: '#eee6da', faded: false, label: 'libre · ' + clock(s) + '–' + clock(e) })
      }
      const free = Math.max(0, (winEnd - winStart) - doneMin - protMin)
      const nTasks = (allTasks || []).filter(t => t.task.status !== 'Terminada' && t.task.status !== 'Archivada' && (taskOnDay(t.task, date) || recurringDueToday(t.task, date)) && !dayPlanDoneT(t.task, date)).length
      return { date, letter: dowLetterOf(date), num: Number(date.slice(8)), isToday: date === todayISO, segs, freeLabel: hm(free), doneLabel: hm(doneMin), doneMin, nTasks }
    })
    return { winStartLabel: clock(winStart), winEndLabel: clock(winEnd), days }
  }, [data.blocks, data.bed, data.sleep, data.scheduled, data.history, allTasks, meetings, taskDay])

  // Insights de la semana vista: promedios y patrones a partir del historial real. Sin números
  // inventados: si un día no tiene registro, no cuenta para su promedio.
  const insights = useMemo(() => {
    const week = weekOfISO(taskDay)
    const dowOf = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getDay() }
    const dowName = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
    const workByDay = week.map(d => ({ date: d, work: (data.history || []).filter(h => h.date === d && h.area === 'trabajo').reduce((s, h) => s + h.dur, 0) }))
    const sleepByDay = week.map(d => (data.history || []).filter(h => h.date === d && h.area === 'sueno').reduce((s, h) => s + h.dur, 0)).filter(m => m > 0)
    const workedDays = workByDay.filter(d => d.work > 0)
    const avgWork = workedDays.length ? Math.round(workedDays.reduce((s, d) => s + d.work, 0) / workedDays.length) : 0
    const best = workByDay.reduce((m, d) => d.work > m.work ? d : m, { date: '', work: 0 })
    const avgSleep = sleepByDay.length ? Math.round(sleepByDay.reduce((s, m) => s + m, 0) / sleepByDay.length) : 0
    // Reparto por área en la semana (sin sueño): para saber en qué se te va el tiempo.
    const byArea: Record<string, number> = {}
    for (const h of (data.history || [])) { if (week.includes(h.date) && h.area !== 'sueno') byArea[h.area] = (byArea[h.area] || 0) + h.dur }
    const areaRank = (Object.entries(byArea) as [Area, number][]).sort((a, b) => b[1] - a[1])
    const totalNonSleep = areaRank.reduce((s, [, m]) => s + m, 0)
    // Tareas terminadas: cuenta TAREAS distintas cerradas (no filas de historial). Varias sesiones
    // de la misma tarea contaban N veces, y las actividades libres (siempre done:true) inflaban el número.
    const doneCount = new Set((data.history || []).filter(h => week.includes(h.date) && h.done && h.taskId).map(h => h.taskId)).size
    // Racha: días consecutivos HASTA HOY con algo de trabajo registrado (mira hacia atrás desde hoy).
    let streak = 0
    for (let i = 0; i < 60; i++) {
      const d = addDaysISO(iso(new Date()), -i)
      const hasWork = (data.history || []).some(h => h.date === d && h.area === 'trabajo' && h.dur > 0)
      if (hasWork) streak++
      else if (i === 0) continue   // hoy aún puede no tener trabajo; no rompe la racha de ayer
      else break
    }
    return {
      avgWork, avgSleep, doneCount, totalNonSleep,
      bestDay: best.work > 0 ? { name: dowName[dowOf(best.date)], label: hm(best.work) } : null,
      areaRank: areaRank.slice(0, 4).map(([a, m]) => ({ area: a, label: AREAS[a]?.label || a, color: AREAS[a]?.color || '#8b8379', pct: totalNonSleep ? Math.round((m / totalNonSleep) * 100) : 0, min: m })),
      streak, workedDays: workedDays.length,
    }
  }, [data.history, taskDay])

  // Datos de ritmo (vista Semana): curva de desempeño por día (semana, seleccionable) +
  // DETALLE del día seleccionado (KPIs, histograma por hora, reparto por área, actividades).
  const ritmo = useMemo(() => {
    const week = weekOfISO(taskDay)
    const rt = iso(new Date())
    const dowOf = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getDay() }
    const weekly = week.map(d => {
      const work = (data.history || []).filter(h => h.date === d && h.area === 'trabajo').reduce((s, h) => s + h.dur, 0)
      const total = (data.history || []).filter(h => h.date === d && h.area !== 'sueno').reduce((s, h) => s + h.dur, 0)
      return { date: d, work, total, isToday: d === rt, selected: d === taskDay, future: d > rt, num: Number(d.slice(8)), letter: DAY_NAMES[dowOf(d)] }
    })
    const goal = data.focusGoal ?? 0
    const maxWork = Math.max(60, goal, ...weekly.map(w => w.work))

    // ── DETALLE del día visto (taskDay) ────────────────────────────────
    const day = taskDay
    const entries = (data.history || []).filter(h => h.date === day)
    const prod = entries.filter(h => h.area !== 'sueno').slice().sort((a, b) => a.start - b.start)
    const sleep = entries.filter(h => h.area === 'sueno').reduce((s, h) => s + h.dur, 0)
    const deep = prod.filter(h => h.area === 'trabajo').reduce((s, h) => s + h.dur, 0)
    const total = prod.reduce((s, h) => s + h.dur, 0)
    // Tareas terminadas ese día (distinct), SIN doble conteo entre días: una tarea con día
    // canónico de término (doneAt/repeatDone) se cuenta SOLO ese día; las cerradas por registro
    // cronometrado sin día canónico, el día del registro. (`done !== false` incluye legacy sin campo).
    const doneIds = new Set<string>()
    const canonDone = new Set<string>()
    ;(allTasks || []).forEach(t => { if (t.task.id && (t.task.doneAt || (t.task.repeatDone || []).length)) canonDone.add(t.task.id) })
    prod.forEach(h => { if (h.done !== false && h.taskId && !canonDone.has(h.taskId)) doneIds.add(h.taskId) })
    ;(allTasks || []).forEach(t => { if (t.task.id && (t.task.doneAt === day || (t.task.repeatDone || []).includes(day))) doneIds.add(t.task.id) })
    // Subtareas completadas ese día (doneAt local).
    let subDone = 0
    ;(allTasks || []).forEach(t => (t.task.subtasks || []).forEach(s => { if (s.done && s.doneAt && iso(new Date(s.doneAt)) === day) subDone++ }))
    // Reparto por área (minutos, sin sueño).
    const byArea: Partial<Record<Area, number>> = {}
    prod.forEach(h => { byArea[h.area] = (byArea[h.area] || 0) + h.dur })
    const areaRank = (Object.entries(byArea) as [Area, number][]).sort((a, b) => b[1] - a[1])
      .map(([a, m]) => ({ area: a, label: AREAS[a]?.label || a, color: AREAS[a]?.color || '#8b8379', min: m, pct: total ? Math.round((m / total) * 100) : 0 }))
    // Histograma por hora = minutos de RELOJ ocupados en cada hora. Ocupación por minuto: dedup de
    // bloques solapados (una hora nunca pasa de 60) y recorte a [0,1440] (bloques que cruzan
    // medianoche no descuadran contra el total ni se salen del arreglo).
    const occ = new Uint8Array(1440)
    prod.forEach(h => { const s = Math.max(0, h.start), e = Math.min(1440, h.start + h.dur); for (let m = s; m < e; m++) occ[m] = 1 })
    const hours: number[] = Array.from({ length: 24 }, (_, hr) => { let c = 0; for (let m = hr * 60; m < hr * 60 + 60; m++) c += occ[m]; return c })
    const active = hours.map((m, i) => ({ m, i })).filter(x => x.m > 0).map(x => x.i)
    const hasHours = active.length > 0
    const hFrom = active.length ? Math.min(...active) : 7
    const hTo = active.length ? Math.max(...active) : 22
    const firstStart = prod.length ? prod[0].start : null
    const lastEnd = prod.length ? Math.max(...prod.map(e => e.start + e.dur)) : null
    const acts = prod.map((h, i) => ({ id: i, name: h.name, start: h.start, end: h.start + h.dur, dur: h.dur, area: h.area, color: AREAS[h.area]?.color || '#8b8379', done: h.done !== false, taskId: h.taskId }))
    return { weekly, maxWork, goal, detail: { deep, total, sleep, tasksDone: doneIds.size, subDone, sessions: prod.length, areaRank, hours, hasHours, hFrom, hTo, firstStart, lastEnd, acts } }
  }, [data.history, allTasks, taskDay, data.focusGoal])

  // Tareas TERMINADAS en Épicas el DÍA VISTO (doneAt, o recurrente con repeatDone) que NO tienen
  // un registro con tiempo ese día: se muestran igual como "hecho" en el día.
  const epicDoneToday = useMemo(() => {
    const histIds = new Set((data.history || []).filter(h => h.date === taskDay && h.taskId).map(h => h.taskId))
    return (allTasks || []).filter(x => {
      const done = x.task.doneAt === taskDay || (x.task.repeatDone || []).includes(taskDay)
      return done && !histIds.has(x.task.id)
    })
  }, [allTasks, data.history, taskDay])

  // Registro del DÍA QUE SE ESTÁ VIENDO (taskDay): "lo que hiciste ese día" + trabajo del día.
  // Cuando taskDay === hoy es idéntico a lo de siempre; en otro día muestra lo de ESE día.
  const isTodayView = taskDay === iso(new Date())
  const dayLog = useMemo(() =>
    data.history.map((h, idx) => ({ h, idx })).filter(x => x.h.date === taskDay).sort((a, b) => a.h.start - b.h.start).map(x => ({
      idx: x.idx, range: clock(x.h.start) + '–' + clock(x.h.start + x.h.dur), name: x.h.name, dur: hm(x.h.dur), startMin: x.h.start,
      dot: AREAS[x.h.area] ? AREAS[x.h.area].color : '#8b8379', done: x.h.done !== false, taskId: x.h.taskId,
    })), [data.history, taskDay])
  const dayWorkedMin = useMemo(() => data.history.filter(h => h.date === taskDay && h.area === 'trabajo').reduce((s, h) => s + h.dur, 0), [data.history, taskDay])
  // Con la sesión de trabajo en curso: la meta y «Llevas…» la cuentan mientras corre (antes sólo al terminarla,
  // y el widget de foco de Épicas, que sí la cuenta, decía otra cosa).
  const dayWorkedLive = dayWorkedMin + (data.session && data.session.area === 'trabajo' && taskDay === iso(new Date()) ? Math.max(0, Math.round(sessionElapsed(data.session, now))) : 0)
  // CALIBRACIÓN de estimados (real-vs-estimado por dificultad) — misma lógica y misma bitácora que
  // ya usa Épicas (core.tsx): antes sólo Épicas la calculaba y Tiempo estimaba a ciegas.
  const calibration = useMemo(() => calcCalibration((allTasks || []).map(t => t.task)), [allTasks])
  // Horas PLANEADAS a trabajar ese día = estimación (por dificultad, calibrada) de las tareas
  // planeadas para el día. Sirve para el "planeado vs real" (real = dayWorkedMin).
  const plannedDay = useMemo(() => {
    const list = (allTasks || []).filter(t => t.task.status !== 'Archivada' && (taskOnDay(t.task, taskDay) || recurringDueToday(t.task, taskDay)))
    return { min: list.reduce((s, t) => s + estDurForDay(t.task, taskDay, effCalFactor(calibration, t.task.difficulty)), 0), count: list.length }
  }, [allTasks, taskDay, calibration])
  const dayLabel = isTodayView ? 'hoy' : longDayOf(taskDay)
  // Comentario libre por día (mismo almacén que Épicas, para que se vea en ambos lados).
  useEffect(() => { try { const raw = localStorage.getItem('epicas.dayNotes.v1'); if (raw) setDayNotesT(JSON.parse(raw)) } catch {} }, [])
  const setDayNoteT = (day: string, text: string) => setDayNotesT(prev => {
    const next = { ...prev }; if (text.trim()) next[day] = text; else delete next[day]
    try { localStorage.setItem('epicas.dayNotes.v1', JSON.stringify(next)) } catch {}
    return next
  })
  // Calificación 1-10 del día (mismo almacén que Épicas).
  // Historial de "agendaste pero no trabajaste" por día (localStorage).
  useEffect(() => { try { const raw = localStorage.getItem('epicas.dayAgendedNW.v1'); if (raw) setDayAgendedNW(JSON.parse(raw)) } catch {} }, [])
  const saveDayAgendedNW = (day: string, items: Array<{ taskId: string; name: string; min: number }>) => {
    const next = { ...dayAgendedNW }
    if (items.length > 0) next[day] = items
    else delete next[day]
    try { localStorage.setItem('epicas.dayAgendedNW.v1', JSON.stringify(next)) } catch {}
    setDayAgendedNW(next)
  }
  // Calificación 1-10 del día (mismo almacén que Épicas).
  // Desde 2026-11-25 la fuente es Mi día (servidor, lib/calificacionDia): así Épicas, Tiempo y Mi día ven la misma.
  useEffect(() => {
    let local: Record<string, number> = {}
    try { const raw = localStorage.getItem('epicas.dayScores.v1'); if (raw) { local = JSON.parse(raw); setDayScoresT(local) } } catch {}
    traerCalificaciones(iso(new Date())).then(srv => { if (Object.keys(srv).length) setDayScoresT(prev => juntarCalificaciones({ ...local, ...prev }, srv)) })
  }, [])
  const setDayScoreT = (day: string, score: number | null) => {
    subirCalificacion(day, score)
    setDayScoresT(prev => {
      const next = { ...prev }; if (score != null && score > 0) next[day] = score; else delete next[day]
      try { localStorage.setItem('epicas.dayScores.v1', JSON.stringify(next)) } catch {}
      return next
    })
  }
  // Día cerrado (compartido con Épicas): se marca al cerrar (con confeti); se puede reabrir/ver de nuevo.
  useEffect(() => { try { const raw = localStorage.getItem('epicas.dayClosed.v1'); if (raw) setDayClosedT(JSON.parse(raw)) } catch {} }, [])
  const markDayClosedT = (day: string, agendedNW?: Array<{ taskId: string; name: string; min: number }>) => {
    setDayClosedT(prev => { const next = { ...prev, [day]: new Date().toISOString() }; try { localStorage.setItem('epicas.dayClosed.v1', JSON.stringify(next)) } catch {} return next })
    if (agendedNW) saveDayAgendedNW(day, agendedNW)
  }
  const celebrateCloseT = () => { setDcCelebrateT(true); setTimeout(() => setDcCelebrateT(false), 4000) }
  const openTaskById = (tid?: string) => { if (!tid) return; const tt = (allTasks || []).find(x => x.task.id === tid); if (tt) setEditTask({ epicaId: tt.epicaId, epicaName: tt.epicaName, color: tt.color, task: { ...tt.task } }) }
  useEffect(() => { if (!dayCloseT) { setDcCloseT(false); setDcShowAllT(false); setDcSelT(new Set()); setDcEpicT('todas'); setDcCompareT(false); setDcSubsAllT(false) } }, [dayCloseT])

  // Subtareas COMPLETADAS el día visto (con su hora) — para verlas en el registro del día.
  const daySubtasksDone = useMemo(() => {
    const out: { key: string; taskId?: string; epicaId: string; epicaName: string; color: string; taskName: string; sub: string; at: number }[] = []
    for (const t of allTasks || []) for (const s of t.task.subtasks || []) {
      const da = s.doneAt
      if (s.done && da && iso(new Date(da)) === taskDay) {
        const d = new Date(da)
        out.push({ key: (t.task.id || '') + '·' + (s.id || s.t), taskId: t.task.id, epicaId: t.epicaId, epicaName: t.epicaName, color: t.color, taskName: t.task.t || 'Tarea', sub: s.t, at: d.getHours() * 60 + d.getMinutes() })
      }
    }
    return out.sort((a, b) => a.at - b.at)
  }, [allTasks, taskDay])
  const visibleTaskIds = useMemo(() => new Set((tasks || []).map(t => t.task.id)), [tasks])   // tareas que ya se ven en la lista del día

  // Resumen de las juntas de HOY: cuántas, cuánto ocupan, la próxima, y conflictos con tu rutina.
  const meetInfo = useMemo(() => {
    const t0 = iso(new Date())
    const todayM = meetings.filter(m => m.date === t0).sort((a, b) => a.start - b.start)
    const totalMin = todayM.reduce((s, m) => s + m.dur, 0)
    const next = todayM.find(m => m.start + m.dur > now) || null   // en curso o la siguiente
    const dow = new Date().getDay()
    const prot = data.blocks.filter(b => blockActiveOn(b, dow))
    const ov = (aS: number, aE: number, bS: number, bE: number) => Math.max(0, Math.min(aE, bE) - Math.max(aS, bS))
    const conflicts: { meet: string; block: string; mins: number }[] = []
    for (const m of todayM) {
      for (const b of prot) { const o = ov(m.start, m.start + m.dur, b.start, b.start + b.dur); if (o >= 5) conflicts.push({ meet: m.name, block: b.name, mins: o }) }
      const os = ov(m.start, m.start + m.dur, data.bed, data.bed + data.sleep); if (os >= 5) conflicts.push({ meet: m.name, block: 'tu hora de dormir', mins: os })
    }
    return { count: todayM.length, totalMin, next, conflicts }
  }, [meetings, now, data.blocks, data.bed, data.sleep])

  /* ── Acciones ──────────────────────────────────────────────────────────── */
  const start = () => {
    if (selMeeting) beginSession({ name: selMeeting.name, area: 'personas', start: Math.round(now), dur })
    else if (selTask) beginSession({ name: selTask.task.t || 'Tarea', area: 'trabajo', start: Math.round(now), dur, epicaId: selTask.epicaId, taskId: selTask.task.id })
    else { const a = ACTIVITIES.find(x => x.id === act) || ACTIVITIES[0]; beginSession({ name: a.id, area: a.area, start: Math.round(now), dur }) }
  }
  // Escribe cambios de una tarea de vuelta a Épicas con CONTROL DE CHOQUE (mismo estándar que
  // Épicas): manda el `updatedAt` real; el server rechaza si otra pestaña/Épicas ganó (conflicts)
  // y devuelve `stamps` (updated_at fresco) para no chocar consigo mismo en la siguiente edición.
  // `force` sólo para el auto-guardado del editor (escribe cada tecla y no puede re-sellar por tecla).
  const syncTask = (epicaId: string, task: EpicaTask, force = false) => {
    const rest: EpicaTask = { ...task }
    if (force) delete (rest as { updatedAt?: string }).updatedAt
    return fetch('/api/tareas/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ epicaId, update: [rest] }) })
      .then(async r => {
        if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error('tarea ' + r.status + ' ' + t.slice(0, 160)) }
        const j = await r.json().catch(() => null) as { conflicts?: string[]; stamps?: Record<string, string> } | null
        // Sella el updated_at fresco en la copia local (evita falso choque en la próxima escritura).
        const stamp = task.id ? j?.stamps?.[task.id] : undefined
        if (stamp && task.id) { const st = stamp; setAllTasks(prev => (prev || []).map(x => x.task.id === task.id ? { ...x, task: { ...x.task, updatedAt: st } } : x)) }
        // Choque real: NO forzamos encima; recargamos lo último de la BD y avisamos (respeta el otro cambio).
        if (task.id && j?.conflicts?.includes(task.id)) { setSaveErr(true); setSaveErrMsg('«' + (task.t || 'tarea') + '» cambió en otra pestaña; recargué la última versión.'); refreshTasks(); return }
        if (task.id) pendingSync.current.delete(task.id); setSaveErr(pendingSync.current.size > 0); if (pendingSync.current.size === 0) setSaveErrMsg('')
      })
      .catch(e => { if (task.id) pendingSync.current.set(task.id, { epicaId, task }); setSaveErr(true); setSaveErrMsg(String(e?.message || e).slice(0, 180)); console.error('[tiempo] sync de tarea falló:', e) })
  }
  // Mismo candado que FocusSession: sin una lectura válida del servidor no se toca la sesión (la de
  // este equipo puede ser vieja, ya haber terminado en otro, o haber otra viva en el server).
  const notSynced = () => {
    if (syncedRef.current) return false
    repullRef.current()   // reintenta YA (sin esperar la espera creciente)
    setSyncNote(true)
    if (syncNoteTimer.current) clearTimeout(syncNoteTimer.current)
    syncNoteTimer.current = setTimeout(() => setSyncNote(false), 5000)
    return true
  }
  // Empieza una sesión NUEVA. Si ya hay una en curso, la cierra REGISTRANDO su tiempo (no la
  // descarta) tras confirmar, y arranca la nueva en UNA sola escritura (más `extraPatch`, p. ej.
  // sacar un bloque de agendados). Devuelve true si arrancó (false si el usuario canceló).
  const beginSession = (nsIn: NonNullable<AppData['session']>, extraPatch: Partial<AppData> = {}): boolean => {
    if (notSynced()) return false
    const t0ms = Date.now()
    const ns = { ...nsIn, origStart: nsIn.start, startedAt: t0ms, segAt: t0ms, mod: t0ms, segs: [] as [number, number][] }   // ancla al reloj real
    const s = data.session
    if (s) {
      const el = Math.max(1, Math.round(sessionElapsed(s, now)))
      const msg = el > 480
        ? `«${s.name}» lleva ${hm(el)} — parece que el cronómetro se quedó corriendo. Si acepto GUARDO todo ese tiempo y empiezo «${ns.name}». Cancela si no trabajaste todo eso (luego usa "Descartar" en la sesión).`
        : `Tienes «${s.name}» en curso (${hm(el)}). ¿La guardo y empiezo «${ns.name}»?`
      if (!window.confirm(msg)) return false
      const today0 = iso(new Date())
      const logId = uid()
      const startD = s.startedAt != null ? new Date(s.startedAt) : null
      const histDay = startD ? iso(startD) : today0
      const histStart = startD ? startD.getHours() * 60 + startD.getMinutes() : Math.min(Math.round(s.origStart ?? s.start), Math.round(now))
      const hist: HistoryRow = { date: histDay, name: s.name, area: s.area, start: histStart, dur: el, done: s.taskId ? false : true, ...(s.taskId ? { epicaId: s.epicaId, taskId: s.taskId, logId } : {}) }
      save({ session: ns, history: dataRef.current.history.concat([hist]), ...extraPatch })
      showUndo(`✓ Guardé ${hm(el)} de «${s.name}» y empecé «${ns.name}»`, () => { save({ history: dataRef.current.history.filter(h => h !== hist) }); revertLogToEpica(hist, false) })
      if (s.taskId && s.epicaId) {
        const tt = tasksRef.current.find(x => x.task.id === s.taskId)
        if (tt) {
          const log = [...((tt.task.progressLog as EpicaProgressEntry[]) || []), { d: histDay, note: `⏱ ${hm(el)} trabajado`, pct: tt.task.progress, min: el, logId } as EpicaProgressEntry]
          const upd: EpicaTask = { ...tt.task, progressLog: log }
          syncTask(s.epicaId, upd)
          setAllTasks(prev => (prev || []).map(x => x.task.id === s.taskId ? { ...x, task: upd } : x))
        }
      }
    } else {
      save({ session: ns, ...extraPatch })
    }
    // El registro caerá en el día REAL de hoy; salta la vista a hoy para que se vea (si estabas
    // viendo otro día del selector, o la pestaña quedó abierta desde ayer, si no parecería perdido).
    setTaskDay(iso(new Date()))
    return true
  }
  // Auto-guardado del editor de tarea: escribe a Épicas y refresca la copia local SIN cerrar.
  const autoSaveTask = (epicaId: string, task: EpicaTask) => {
    syncTask(epicaId, task, true)   // editor: fuerza (guarda cada tecla; el que edita en Tiempo manda)
    setAllTasks(prev => (prev || []).map(x => x.task.id === task.id ? { ...x, task } : x))
  }
  // Marca/quita "En espera / Por revisar" desde Tiempo (paridad con Épicas). La MARCA usa el estado
  // 'Esperando'; el DETALLE (qué esperas) usa waiting_for sólo si existe la columna.
  const setWaitingT = (tt: TodayTask, reason: string | null) => {
    const t = tt.task; let task: EpicaTask
    if (reason) {
      task = { ...t, status: 'Esperando', ...(waitingReadyRef.current ? { waitingFor: reason } : {}) }
      if (t.status !== 'Esperando' && t.planStatusPrev == null) task.planStatusPrev = t.status
    } else {
      const restore = t.plan === iso(new Date()) ? 'En curso' : (t.planStatusPrev && t.planStatusPrev !== 'Esperando' ? t.planStatusPrev : 'Por hacer')
      task = { ...t, status: restore, ...(waitingReadyRef.current ? { waitingFor: '' } : {}) }
      delete task.planStatusPrev
    }
    autoSaveTask(tt.epicaId, task)
    if (t.id) { markWaitSince(t.id, !!reason, iso(new Date())); setWaitSince(readWaitSince()) }   // "esperando desde"
  }
  // "Dar seguimiento": la espera lleva mucho y hay que MOVERSE — quita la espera y la pone HOY,
  // activa, en una sola escritura (paridad con Épicas · followUpWaiting).
  const followUpWaitingT = (tt: TodayTask) => {
    const t = tt.task; const day = iso(new Date())
    const task: EpicaTask = { ...t, status: t.status === 'Esperando' ? 'En curso' : t.status, plan: day, planOrder: nextPlanOrderFor(day), ...(waitingReadyRef.current ? { waitingFor: '' } : {}) }
    delete task.planStatusPrev
    autoSaveTask(tt.epicaId, task)
    if (t.id) { markWaitSince(t.id, false, day); setWaitSince(readWaitSince()) }
  }
  const unplanTask = (epicaId: string, task: EpicaTask) => {
    syncTask(epicaId, { ...task, plan: '' })
    setAllTasks(prev => (prev || []).filter(x => x.task.id !== task.id))
    setSelTaskId(id => id === task.id ? null : id); setEditTask(null)
  }
  // Mantiene la bitácora de Épicas en sync con un registro de Tiempo: al BORRAR (newDur=null) quita
  // su entrada de progressLog; al EDITAR la duración, ajusta el `min`. Liga por `logId`. Así el
  // "tiempo invertido" de Épicas no diverge de lo que ves en Tiempo (bug de la revisión).
  const adjustEpicLog = (row: HistoryRow, newDur: number | null) => {
    if (!row.taskId || !row.epicaId || !row.logId) return
    const tt = tasksRef.current.find(x => x.task.id === row.taskId); if (!tt) return
    const cur = (tt.task.progressLog as EpicaProgressEntry[] | undefined) || []
    if (!cur.some(l => l.logId === row.logId)) return
    const log = newDur == null
      ? cur.filter(l => l.logId !== row.logId)
      : cur.map(l => l.logId === row.logId ? { ...l, min: newDur, note: isAutoNote(l.note) ? `⏱ ${hm(newDur)} trabajado` : l.note } : l)
    const upd: EpicaTask = { ...tt.task, progressLog: log }
    syncTask(row.epicaId, upd)
    setAllTasks(prev => (prev || []).map(x => x.task.id === row.taskId ? { ...x, task: upd } : x))
  }
  // DESHACER un registro: quita su entrada de bitácora en Épicas (por logId) y, si el registro
  // había marcado la tarea HECHA, la reabre — todo en UNA escritura. Antes el "Deshacer" del toast
  // solo borraba la fila de history y dejaba la tarea con el tiempo (y a veces Terminada) en Épicas.
  const revertLogToEpica = (row: HistoryRow, wasMarkedDone: boolean) => {
    if (!row.taskId || !row.epicaId) return
    const tt = tasksRef.current.find(x => x.task.id === row.taskId); if (!tt) return
    let task = tt.task
    if (row.logId) {
      const cur = (task.progressLog as EpicaProgressEntry[] | undefined) || []
      if (cur.some(l => l.logId === row.logId)) task = { ...task, progressLog: cur.filter(l => l.logId !== row.logId) }
    }
    if (wasMarkedDone) {
      task = task.repeat
        // Recurrente: completeRecurring movió el plan a la próxima ocurrencia. Al deshacer, saca el
        // día de repeatDone Y regresa el plan al día del registro (si no, una semanal/mensual
        // DESAPARECE de hoy porque recurringDueToday depende de `plan`).
        ? { ...task, repeatDone: (task.repeatDone || []).filter(d => d !== row.date && d !== task.plan), plan: row.date, planOrder: nextPlanOrderFor(row.date) }
        : { ...task, status: 'En curso', doneAt: undefined }
    }
    syncTask(row.epicaId, task)
    setAllTasks(prev => (prev || []).map(x => x.task.id === row.taskId ? { ...x, task } : x))
  }
  // Registro de hoy (localStorage): editar entradas (auto-guardado, NO cierra el editor).
  const saveHist = (idx: number, patch: Partial<AppData['history'][number]>) => {
    const row = dataRef.current.history[idx]
    // Si cambian el inicio o la duración, los `segments` (bloques por intervalo) dejan de cuadrar →
    // se limpian y el registro vuelve a un bloque continuo con la nueva hora/duración.
    // Si cambian inicio/duración SIN traer segments explícitos, los segments viejos dejan de cuadrar
    // → se limpian. Si el patch trae `segments` (p.ej. al marcar una pausa), se respetan.
    const p = ((patch.start != null || patch.dur != null) && !('segments' in patch)) ? { ...patch, segments: undefined } : patch
    save({ history: dataRef.current.history.map((h, i) => i === idx ? { ...h, ...p } : h) })
    if (row && typeof patch.dur === 'number' && patch.dur !== row.dur) adjustEpicLog(row, patch.dur)
  }
  // Marcar A MANO una pausa en un registro viejo (que quedó continuo): parte el bloque en
  // [inicio→pausa] y [reanudó→fin], deja el hueco libre y descuenta la pausa de la duración.
  const applyPauseToHist = (idx: number, pauseStart: number, pauseResume: number) => {
    const row = dataRef.current.history[idx]; if (!row) return
    const S = row.start, E = row.start + row.dur
    const p1 = Math.max(S, Math.min(E, pauseStart)), p2 = Math.max(S, Math.min(E, pauseResume))
    if (!(p1 > S && p2 > p1 && p2 < E)) return   // pausa inválida (fuera del rango del registro)
    const segments: [number, number][] = [[S, p1], [p2, E]]
    const newDur = (p1 - S) + (E - p2)   // trabajado = total − pausa
    save({ history: dataRef.current.history.map((h, i) => i === idx ? { ...h, segments, dur: newDur } : h) })
    adjustEpicLog(row, newDur)   // corrige también los minutos en la bitácora de Épicas
  }
  const clearHistPause = (idx: number) => {
    save({ history: dataRef.current.history.map((h, i) => i === idx ? { ...h, segments: undefined } : h) })
  }
  // Toast "deshacer": guarda una acción de restauración por ~6s.
  const showUndo = (msg: string, fn: () => void) => {
    if (undoTimer.current) clearTimeout(undoTimer.current)
    setUndo({ msg, fn })
    undoTimer.current = setTimeout(() => setUndo(null), 6000)
  }
  // Deshacer re-agrega el ELEMENTO borrado sobre el estado actual (dataRef), no restaura un
  // snapshot completo del arreglo (que pisaría cualquier cambio hecho mientras el toast estaba visible).
  // skipEpicSync = la llamó reopenTask, que YA ajustó Épicas en una sola escritura (evita la 2ª
  // escritura encadenada que, con tasksRef aún sin actualizar, revertía el reopen a "Terminada").
  const delHist = (idx: number, skipEpicSync = false) => {
    const row = data.history[idx]; if (!row) return
    // guarda la entrada de bitácora ligada (para poder restaurarla al deshacer) y quítala de Épicas
    let removedLog: EpicaProgressEntry | undefined
    if (!skipEpicSync && row.taskId && row.logId) { removedLog = ((tasksRef.current.find(x => x.task.id === row.taskId)?.task.progressLog as EpicaProgressEntry[] | undefined) || []).find(l => l.logId === row.logId) }
    if (!skipEpicSync) adjustEpicLog(row, null)
    save({ history: data.history.filter((_, i) => i !== idx) }); setHistIdx(null)
    showUndo('Registro borrado', () => {
      save({ history: [...dataRef.current.history, row] })
      if (removedLog && row.taskId && row.epicaId) {   // restaura también el tiempo en Épicas
        const tt = tasksRef.current.find(x => x.task.id === row.taskId); if (!tt) return
        const cur = (tt.task.progressLog as EpicaProgressEntry[] | undefined) || []
        if (cur.some(l => l.logId === row.logId)) return
        const upd: EpicaTask = { ...tt.task, progressLog: [...cur, removedLog!] }
        syncTask(row.epicaId, upd); setAllTasks(prev => (prev || []).map(x => x.task.id === row.taskId ? { ...x, task: upd } : x))
      }
    })
  }
  const deleteBlock = (id: string) => { const blk = data.blocks.find(x => x.id === id); if (!blk) return; save({ blocks: data.blocks.filter(x => x.id !== id) }); showUndo('Bloque borrado', () => save({ blocks: [...dataRef.current.blocks, blk] })) }
  // Reabre una tarea en Épicas (En curso, sin doneAt) SIN clobber: usa el objeto completo.
  const reopenByTask = (epicaId: string, taskId: string) => {
    const tt = tasksRef.current.find(x => x.task.id === taskId)
    if (!tt) return
    const upd: EpicaTask = { ...tt.task, status: 'En curso', doneAt: undefined }
    syncTask(epicaId, upd)
    setAllTasks(prev => (prev || []).map(x => x.task.id === taskId ? { ...x, task: upd } : x))
  }
  // "No estaba terminada": reabre la tarea en Épicas y LUEGO quita el registro
  // (así, si algo falla, no se pierde el registro).
  const reopenTask = (idx: number) => {
    const row = data.history[idx]; if (!row) return
    // Reabrir + quitar su tiempo de la bitácora en UNA sola escritura (si lo hiciéramos en dos, la
    // 2ª leería tasksRef aún sin actualizar y revertiría el reopen). Luego se borra la fila local.
    if (row.taskId && row.epicaId) {
      const tt = tasksRef.current.find(x => x.task.id === row.taskId)
      if (tt) {
        const cur = (tt.task.progressLog as EpicaProgressEntry[] | undefined) || []
        const progressLog = row.logId ? cur.filter(l => l.logId !== row.logId) : cur
        const upd: EpicaTask = { ...tt.task, status: 'En curso', doneAt: undefined, progressLog }
        syncTask(row.epicaId, upd)
        setAllTasks(prev => (prev || []).map(x => x.task.id === row.taskId ? { ...x, task: upd } : x))
      }
    }
    delHist(idx, true)   // Épicas ya quedó sincronizado arriba
  }
  // Al guardar el registro con el check "se terminó" cambiado, sincroniza a Épicas.
  const syncHistDone = (row: AppData['history'][number], done: boolean) => {
    if (!row.taskId || !row.epicaId) return
    if (done) markEpicTaskDone(row.epicaId, row.taskId)
    else reopenByTask(row.epicaId, row.taskId)
  }

  // Crea la reunión como tarea de HOY en la épica elegida.
  const meetingToEpica = (m: Meeting, epicaId: string) => {
    const t: EpicaTask = { id: (crypto?.randomUUID?.() || 'm' + Date.now()), t: m.name, status: 'Por hacer', due: '', note: '', plan: iso(new Date()), links: [] }
    fetch('/api/tareas/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ epicaId, create: [t] }) }).catch(() => {})
    const ep = epicasList.find(e => e.id === epicaId)
    setAllTasks(prev => [...(prev || []), { epicaId, epicaName: ep?.name || '', color: ep?.color || '#b4653a', task: t }])
  }
  // planOrder al final del día destino (para reprogramar recurrentes semanales/mensuales).
  const nextPlanOrderFor = (day: string) => { let mx = 0; for (const x of tasksRef.current) if (x.task.plan === day && typeof x.task.planOrder === 'number') mx = Math.max(mx, x.task.planOrder!); return mx + 1000 }
  // Al COMPLETAR una recurrente: los hábitos DIARIOS solo marcan el día en repeatDone (reaparecen
  // mañana solos); los SEMANALES/MENSUALES se REPROGRAMAN a su próxima fecha (como en Épicas), si no
  // se quedaban pegados con plan=hoy y no volvían a salir nunca.
  // Completar una tarea: delega TODO en completeRecurring (fuente única compartida con Épicas), así
  // "✓ y hecha" hace lo MISMO se termine desde /tiempo o desde /epicas — incl. hábitos DIARIOS
  // (antes /tiempo sólo marcaba repeatDone y no reprogramaba, divergiendo de Épicas).
  const completeTaskFields = (task: EpicaTask): EpicaTask => completeRecurring(task, iso(new Date()), nextPlanOrderFor)
  // Marca hecha en Épicas (ver completeTaskFields para la lógica de recurrencia).
  const markEpicTaskDone = (epicaId: string, taskId: string) => {
    const tt = tasksRef.current.find(x => x.task.id === taskId)
    if (!tt) return
    const upd: EpicaTask = completeTaskFields(tt.task)
    syncTask(epicaId, upd)
    setAllTasks(prev => (prev || []).map(x => x.task.id === taskId ? { ...x, task: upd } : x))
    setSelTaskId(id => id === taskId ? null : id)
  }
  // Redimensionaste en el calendario un bloque ligado a una tarea → guarda ESA duración como tu
  // estimado propio de la tarea (sincronía de dos vías). Sin la columna est_min, no escribe (evita 500).
  const setTaskEstMinFromPlan = (epicaId: string, taskId: string, min: number, day?: string) => {
    if (!estMinReadyRef.current) return
    const tt = tasksRef.current.find(x => x.task.id === taskId)
    if (!tt) return
    const m = Math.max(0, Math.round(min))
    const dps = Array.isArray(tt.task.dayPlans) ? tt.task.dayPlans : []
    const dp = day ? dps.find(d => d.day === day) : undefined
    let upd: EpicaTask
    if (dp) {
      // Multi-día: guarda la duración como el estimado de ESE día (no pises el general).
      if ((dp.estMin || 0) === m) return
      upd = { ...tt.task, dayPlans: dps.map(d => d.day === day ? { ...d, estMin: m } : d) }
    } else {
      if ((tt.task.estMin || 0) === m) return
      upd = { ...tt.task, estMin: m }
    }
    syncTask(epicaId, upd)
    setAllTasks(prev => (prev || []).map(x => x.task.id === taskId ? { ...x, task: upd } : x))
  }
  // Quitar una terminada de Épicas del día ("me equivoqué, no se trabajó"): la reabre
  // (recurrente = saca el día de repeatDone; normal = En curso, sin doneAt).
  const unmarkEpicDone = (tt: TodayTask) => {
    const t0 = iso(new Date())
    const upd: EpicaTask = tt.task.repeat
      ? { ...tt.task, repeatDone: (tt.task.repeatDone || []).filter(d => d !== t0 && d !== tt.task.plan) }
      : { ...tt.task, status: 'En curso', doneAt: undefined }
    syncTask(tt.epicaId, upd)
    setAllTasks(prev => (prev || []).map(x => x.task.id === tt.task.id ? { ...x, task: upd } : x))
  }
  // Cierra el bloque en curso: lo registra en el día y, si es una tarea de Épicas,
  // le SUMA el tiempo invertido (entra a la bitácora de avances). markDone la cierra.
  // `hastaMin` = minutos que de verdad trabajaste (cronómetro olvidado: «Registrar hasta ahí»).
  const finish = (markDone = false, hastaMin?: number) => {
    const s = data.session; if (!s || notSynced()) return
    const corregido = hastaMin != null && hastaMin > 0
    const elapsed = corregido ? Math.max(1, Math.min(Math.round(sessionElapsed(s, now)), Math.round(hastaMin!))) : Math.max(1, Math.round(sessionElapsed(s, now)))
    const today = iso(new Date())
    // Cronómetro olvidado: una sola sesión de >8h casi siempre quedó corriendo (p. ej. toda la
    // noche). Avisa antes de registrar semejante bloque; si cancelas, se descarta (no se registra).
    if (!corregido && elapsed > 480 && !window.confirm(`Llevas ${hm(elapsed)} en «${s.name}». Parece que el cronómetro se quedó corriendo (¿toda la noche?). ¿Registrar TODO ese tiempo como trabajado?\n\nAceptar = registrarlo · Cancelar = descartarlo sin registrar.`)) {
      save({ session: null, sessionEnd: Date.now() }); showUndo(`Descarté «${s.name}» sin registrar`, () => save({ session: s }))
      return
    }
    const logId = uid()   // liga el registro de Tiempo con su entrada en la bitácora de Épicas
    // Inicio REAL desde el reloj (día + minuto). Antes se acotaba con Math.min(...,now), lo que
    // corrompía el inicio de una sesión que cruzaba medianoche (lo mandaba al futuro).
    const startD = s.startedAt != null ? new Date(s.startedAt) : null
    const entryDay = startD ? iso(startD) : today
    const startMin = startD ? startD.getHours() * 60 + startD.getMinutes() : Math.min(Math.round(s.origStart ?? s.start), Math.round(now))
    // Segmentos trabajados (para dibujar el registro con huecos donde pausaste). Sólo si hubo pausa.
    const toMin = (ms: number) => { const dt = new Date(ms); return dt.getHours() * 60 + dt.getMinutes() }
    const openStart = s.segAt ?? s.startedAt
    const allSegs: [number, number][] = [...(s.segs || []), ...(s.pausedAt == null && openStart != null ? [[openStart, Date.now()] as [number, number]] : [])]
    const rawSegs = (s.segs && s.segs.length) ? allSegs.map(([a, b]) => [toMin(a), toMin(b)] as [number, number]) : []
    const segments = !corregido && rawSegs.length && rawSegs.every(([a, b]) => b > a) ? rawSegs : undefined   // omite si alguno cruza medianoche (o si corregiste la hora de fin)
    const entry: HistoryRow = { date: entryDay, name: s.name, area: s.area, start: startMin, dur: elapsed, done: s.taskId ? markDone : true, ...(segments ? { segments } : {}), ...(s.taskId ? { epicaId: s.epicaId, taskId: s.taskId, logId } : {}), ...(s.routineRef ? { routineRef: s.routineRef } : {}) }
    // Cruzó la medianoche: lo de antes de las 12 queda en el día en que empezó y el resto en hoy (antes todo
    // caía en ayer: la meta y el «trabajado» de hoy no lo veían y la línea de ayer se dibujaba pasadas las 24:00).
    const rows: HistoryRow[] = [entry]
    if (entryDay !== today && startMin + elapsed > 1440) {
      const antes = Math.max(1, 1440 - startMin), despues = elapsed - antes
      rows[0] = { ...entry, dur: antes }; delete rows[0].segments
      if (despues > 0) { const { logId: _l, segments: _s, ...resto } = entry; void _l; void _s; rows.push({ ...resto, date: today, start: 0, dur: despues }) }
    }
    const claves = new Set(rows.map(rowKey))
    save({ session: null, sessionEnd: Date.now(), history: dataRef.current.history.concat(rows) })
    setTaskDay(rows[rows.length - 1].date)   // salta al día donde terminó el registro (normalmente hoy)
    // Deshacer por clave (no por identidad del objeto: si otra pestaña o el servidor reemplazó el historial, no borraba nada).
    showUndo(`✓ Registré ${hm(elapsed)} en «${s.name}»${markDone ? ' · marcada hecha' : ''}${rows.length > 1 ? ' · repartido entre ayer y hoy' : ''}`, () => { save({ history: dataRef.current.history.filter(h => !claves.has(rowKey(h))) }); revertLogToEpica(entry, markDone) })
    if (s.taskId && s.epicaId) {
      const tt = tasksRef.current.find(x => x.task.id === s.taskId)
      if (tt) {
        const log = [...((tt.task.progressLog as EpicaProgressEntry[]) || []), { d: entryDay, note: `⏱ ${hm(elapsed)} trabajado`, pct: tt.task.progress, min: elapsed, logId } as EpicaProgressEntry]
        const withLog: EpicaTask = { ...tt.task, progressLog: log }
        const upd: EpicaTask = markDone ? completeTaskFields(withLog) : withLog
        syncTask(s.epicaId, upd)
        setAllTasks(prev => (prev || []).map(x => x.task.id === s.taskId ? { ...x, task: upd } : x))
        if (markDone) setSelTaskId(id => id === s.taskId ? null : id)
      }
    }
    // Si la sesión venía de una RUTINA y elegiste "y hecha", marca su día como hecho (llena el chip de hoy).
    if (s.routineRef && markDone) setRoutineDone(s.routineRef.epicaId, s.routineRef.rIdx, entryDay)   // el día en que empezó (no «hoy» si cruzó la medianoche)
  }
  // Vincular una tarea a un objetivo (KPI) de su épica ("Contribuye a"). Escribe a la épica.
  // Objetivos/Features viven en sus propias tablas desde sql/epicas-18/19-*.sql (antes epicas.kpis
  // / epicas.features, jsonb) — ya no se manda el arreglo completo. patchObjetivoT busca el
  // objetivo tanto en epica.kpis como en cada feature.kpis (scope-agnóstico), igual que su
  // equivalente en EpicasDashboard.tsx.
  const patchObjetivoT = (epicaId: string, objetivoId: string, patch: Partial<EpicaMilestone>) => {
    const applyTo = (arr: EpicaMilestone[]) => arr.map(k => (k.id === objetivoId ? { ...k, ...patch } : k))
    setEpicasList(prev => prev.map(e => (e.id !== epicaId ? e : {
      ...e, kpis: applyTo(e.kpis || []), features: (e.features || []).map(f => ({ ...f, kpis: applyTo(f.kpis || []) })),
    })))
    fetch(`/api/objetivos/${objetivoId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) }).catch(() => {})
  }
  const linkObjetivo = (epicaId: string, taskId: string, milestoneId: string | null) => {
    const ep = epicasList.find(e => e.id === epicaId); if (!ep) return
    for (const k of ep.kpis) {
      const has = (k.taskIds || []).includes(taskId)
      if (k.id === milestoneId) { if (!has) patchObjetivoT(epicaId, k.id, { taskIds: [...(k.taskIds || []), taskId] }) }
      else if (has) patchObjetivoT(epicaId, k.id, { taskIds: (k.taskIds || []).filter(id => id !== taskId) })
    }
  }
  // Igual que linkObjetivo, pero para un objetivo DEL FEATURE al que pertenece la tarea (no de la épica).
  const linkFeatureObjetivo = (epicaId: string, featureId: string, taskId: string, milestoneId: string | null) => {
    const ep = epicasList.find(e => e.id === epicaId); if (!ep) return
    const feat = (ep.features || []).find(f => f.id === featureId); if (!feat) return
    for (const k of (feat.kpis || [])) {
      const has = (k.taskIds || []).includes(taskId)
      if (k.id === milestoneId) { if (!has) patchObjetivoT(epicaId, k.id, { taskIds: [...(k.taskIds || []), taskId] }) }
      else if (has) patchObjetivoT(epicaId, k.id, { taskIds: (k.taskIds || []).filter(id => id !== taskId) })
    }
  }
  // Crea un Feature al vuelo (desde el selector de una tarea, sin salir a editar la épica) y
  // devuelve su id para asignarlo de una vez. Fire-and-forget (mismo criterio que
  // commitQuickFeature en EpicasDashboard.tsx): onPick necesita el id sincrónico, /api/features
  // hace upsert por id así que no hay condición de choque real con la tarea guardando su featureId.
  const createFeatureQuick = (epicaId: string, name: string): string | null => {
    const n = name.trim(); if (!n) return null
    const ep = epicasList.find(e => e.id === epicaId); if (!ep) return null
    const nf: EpicaFeature = { id: uid(), t: n, color: FEATURE_COLORS[(ep.features || []).length % FEATURE_COLORS.length] }
    setEpicasList(prev => prev.map(e => e.id === epicaId ? { ...e, features: [...(e.features || []), nf] } : e))
    fetch('/api/features', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: nf.id, epicaId, t: nf.t, color: nf.color }) }).catch(() => {})
    return nf.id
  }
  // Rutinas diarias: marcar hecha el día visible (weeks[lunes][idx]) y persistir a la épica.
  const markRoutineDone = (epicaId: string, rIdx: number) => {
    const ep = epicasList.find(e => e.id === epicaId); if (!ep) return
    const monday = mondayOfISO(taskDay), idx = dayIdxMon(taskDay)
    const routines = ep.routines.map((r, i) => {
      if (i !== rIdx) return r
      const weeks = { ...(r.weeks || {}) }
      const arr = (weeks[monday] && weeks[monday].length === 7) ? [...weeks[monday]] : [false, false, false, false, false, false, false]
      arr[idx] = !arr[idx]; weeks[monday] = arr
      return { ...r, weeks }
    })
    setEpicasList(prev => prev.map(e => e.id === epicaId ? { ...e, routines } : e))
    fetch(`/api/epicas/${epicaId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ routines }) })
      .then(async r => { if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error('rutina ' + r.status + ' ' + t.slice(0, 140)) } })
      .catch(e => { setSaveErr(true); setSaveErrMsg(String(e?.message || e).slice(0, 180)); console.error('[tiempo] marcar rutina falló:', e) })
  }
  // Togglear un día CONCRETO de la semana de una rutina (tracker semanal, como en Épicas).
  const toggleRoutineDay = (epicaId: string, rIdx: number, monday: string, dayIdx: number) => {
    const ep = epicasList.find(e => e.id === epicaId); if (!ep) return
    const routines = ep.routines.map((r, i) => {
      if (i !== rIdx) return r
      const weeks = { ...(r.weeks || {}) }
      const arr = (weeks[monday] && weeks[monday].length === 7) ? [...weeks[monday]] : [false, false, false, false, false, false, false]
      arr[dayIdx] = !arr[dayIdx]; weeks[monday] = arr
      const out: EpicaRoutine = { ...r, weeks }
      if (monday === mondayOfISO(iso(new Date()))) out.days = arr   // mantiene `days` (legado) sincronizado con la semana actual
      return out
    })
    setEpicasList(prev => prev.map(e => e.id === epicaId ? { ...e, routines } : e))
    fetch(`/api/epicas/${epicaId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ routines }) })
      .then(async r => { if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error('rutina ' + r.status + ' ' + t.slice(0, 140)) } })
      .catch(e => { setSaveErr(true); setSaveErrMsg(String(e?.message || e).slice(0, 180)); console.error('[tiempo] marcar rutina falló:', e) })
  }
  const startRoutine = (name: string, epicaId?: string, rIdx?: number) => { beginSession({ name, area: 'trabajo', start: Math.round(now), dur: 0, ...(epicaId != null && rIdx != null ? { routineRef: { epicaId, rIdx } } : {}) }) }
  // Empezar una actividad GENERAL (revisar cosas, algo sin tarea): timer libre al instante.
  // Empieza una actividad "general" (contador libre). NO cambia de vista: la sesión se ve como
  // popup flotante y como banda EN CURSO en el Planificador, así funciona en Hoy o en el Planificador.
  // Se liga a LA tarea "General" (épica "General") si ya existe, para que TODO lo que registres
  // aquí — sea cual sea el nombre que le pongas — se acumule en un solo lugar (su bitácora), en vez
  // de quedar como bloques sueltos sin ningún registro central. Si esa tarea no existe (nunca se
  // creó), se guarda igual que antes: un bloque con nombre, sin tarea.
  const startGeneral = (name: string) => {
    const ge = epicasList.find(e => (e.name || '').trim().toLowerCase() === 'general')
    const gt = ge ? (allTasks || []).find(x => x.epicaId === ge.id && (x.task.t || '').trim().toLowerCase() === 'general') : null
    beginSession({ name: name.trim() || 'General', area: 'trabajo', start: Math.round(now), dur: 0, ...(gt?.task.id ? { epicaId: ge!.id, taskId: gt.task.id } : {}) })
  }
  // Break/desestrés: área 'ocio' (NO 'trabajo') — por diseño, "trabajadas hoy"/"invertidas" sólo
  // suman área trabajo, así que esto nunca infla esos totales aunque el cronómetro esté corriendo.
  // minutes=0 → libre (paras cuando quieras); minutes>0 → sesión con esa duración de referencia.
  const startBreak = (minutes: number) => { beginSession({ name: 'Break · desestrés', area: 'ocio', start: Math.round(now), dur: minutes }) }
  // "¿Qué ahora?": elige la mejor tarea de HOY (vencidas → prioridad → entrega) y arranca el bloque.
  const pickNextTiempo = () => {
    const pool = (workTasks || []).filter(x => x.task.status !== 'Terminada')   // las "en espera" no se trabajan
    if (!pool.length) return
    const t0 = iso(new Date()); const PR: Record<string, number> = { alta: 0, media: 1, baja: 2 }
    const ov = (t: EpicaTask) => (t.due && /^\d{4}-\d{2}-\d{2}$/.test(t.due) && t.due < t0) ? 0 : 1
    const pick = [...pool].sort((a, b) => ov(a.task) - ov(b.task) || ((PR[a.task.priority || 'media'] ?? 1) - (PR[b.task.priority || 'media'] ?? 1)) || (a.task.due || '9999-99').localeCompare(b.task.due || '9999-99'))[0]
    startTask({ epicaId: pick.epicaId, task: pick.task }, durByDiff(pick.task))
  }
  // Marca una rutina como HECHA en un día (idempotente: no la desmarca). Usado al Terminar una
  // sesión de rutina y por el botón "✓ Terminada".
  const setRoutineDone = (epicaId: string, rIdx: number, dayISO: string) => {
    const ep = epicasList.find(e => e.id === epicaId); if (!ep) return
    const monday = mondayOfISO(dayISO), idx = dayIdxMon(dayISO)
    const r = ep.routines[rIdx]
    const already = !!(r?.weeks && r.weeks[monday] && r.weeks[monday][idx])
    if (already) return
    toggleRoutineDay(epicaId, rIdx, monday, idx)
  }
  // Agendar una rutina a una hora del día (como actividad libre con su nombre).
  const scheduleRoutineAt = (name: string) => { setScheduleName(name); setSchedulePreset(null); setScheduleAt(nextChainStart()) }
  // Reordenar manualmente las tareas: reasigna planOrder 1000,2000,… y persiste.
  const reorderTasks = (ids: string[]) => {
    const byId = new Map((allTasks || []).map(t => [t.task.id!, t]))
    // Si hay un filtro activo, `ids` es solo el subconjunto filtrado. Renumerar solo esos
    // corrompe el orden global (colisiones/huecos con las tareas ocultas). Se FUSIONA el
    // subconjunto reordenado dentro del orden COMPLETO del día (por planOrder), reemplazando
    // únicamente los slots que ocupaba el subconjunto.
    const subset = new Set(ids)
    const dayFull = [...(tasks || [])].map(t => t.task).filter(t => t.id).sort((a, b) => (a.planOrder ?? 1e9) - (b.planOrder ?? 1e9)).map(t => t.id!)
    let finalIds: string[]
    if (dayFull.length && !dayFull.every(id => subset.has(id))) {
      const queue = ids.filter(id => byId.has(id))
      finalIds = dayFull.map(id => subset.has(id) ? (queue.shift() ?? id) : id)
      queue.forEach(id => finalIds.push(id))   // ids del subconjunto que no estaban en dayFull (borde)
    } else {
      finalIds = ids
    }
    const byEpic = new Map<string, EpicaTask[]>()
    finalIds.forEach((id, i) => {
      const tt = byId.get(id); if (!tt) return
      const po = (i + 1) * 1000
      if (tt.task.planOrder !== po) { const nt = { ...tt.task, planOrder: po }; byId.set(id, { ...tt, task: nt }); if (!byEpic.has(tt.epicaId)) byEpic.set(tt.epicaId, []); byEpic.get(tt.epicaId)!.push(nt) }
    })
    setAllTasks(prev => (prev || []).map(t => { const u = byId.get(t.task.id!); return u ? u : t }))
    // Se quita updatedAt para FORZAR la escritura (si no, la API la descarta por "choque"
    // cuando el updatedAt local quedó viejo tras otra escritura de esta sesión).
    byEpic.forEach((arr, epicaId) => {
      const upd = arr.map(t => { const r = { ...t }; delete (r as { updatedAt?: string }).updatedAt; return r })
      fetch('/api/tareas/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ epicaId, update: upd }) }).catch(() => {})
    })
  }
  // Comenzar una tarea desde su detalle. dur = 0 → contador libre (hasta que pares).
  const startTask = (info: { epicaId: string; task: EpicaTask }, d: number) => {
    if (beginSession({ name: info.task.t || 'Tarea', area: 'trabajo', start: Math.round(now), dur: d, epicaId: info.epicaId, taskId: info.task.id })) setEditTask(null)
  }
  // Crear una tarea nueva en la épica elegida (mismos campos que Épicas).
  const createTask = (epicaId: string, task: EpicaTask) => {
    if (!epicaId) return
    const ep = epicasList.find(e => e.id === epicaId)
    fetch('/api/tareas/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ epicaId, create: [task] }) })
      .then(async r => { if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error('crear ' + r.status + ' ' + t.slice(0, 140)) } })
      .catch(e => { setSaveErr(true); setSaveErrMsg(String(e?.message || e).slice(0, 180)); console.error('[tiempo] crear tarea falló:', e) })
    setAllTasks(prev => [...(prev || []), { epicaId, epicaName: ep?.name || '', color: ep?.color || '#b4653a', task }])
    setEditTask(null)
  }
  const extend = () => { const s = data.session; if (s && !notSynced()) save({ session: { ...s, dur: s.dur + 15, mod: Date.now() } }) }
  // Marca/desmarca una subtarea de la tarea en foco (desde el Modo foco): fija/limpia doneAt y
  // sincroniza a Épicas para que se vea completada en todos lados (incl. "subtareas completadas hoy").
  const toggleSubtaskOf = (taskId: string, epicaId: string, subKey: string) => {
    const tt = tasksRef.current.find(x => x.task.id === taskId); if (!tt) return
    const subs = (tt.task.subtasks || []).map(s => ((s.id || s.t) === subKey ? { ...s, done: !s.done, doneAt: !s.done ? new Date().toISOString() : undefined } : s))
    const upd: EpicaTask = { ...tt.task, subtasks: subs }
    syncTask(epicaId, upd)
    setAllTasks(prev => (prev || []).map(x => x.task.id === taskId ? { ...x, task: upd } : x))
  }
  // Crea una subtarea sobre la marcha desde el Modo foco (para que "elegir qué hacer" no obligue a ir a Épicas).
  const addSubtaskOf = (taskId: string, epicaId: string, text: string) => {
    const t = text.trim(); if (!t) return
    const tt = tasksRef.current.find(x => x.task.id === taskId); if (!tt) return
    const subs = [...(tt.task.subtasks || []), { id: uid(), t, done: false }]
    const upd: EpicaTask = { ...tt.task, subtasks: subs }
    syncTask(epicaId, upd)
    setAllTasks(prev => (prev || []).map(x => x.task.id === taskId ? { ...x, task: upd } : x))
  }
  // Reordenar una subtarea PENDIENTE (↑↓) entre las pendientes, como en Épicas. Intercambia con
  // la pendiente vecina en su posición REAL del arreglo (las hechas se quedan en su lugar).
  const moveSubtaskOf = (taskId: string, epicaId: string, subKey: string, dir: -1 | 1) => {
    const tt = tasksRef.current.find(x => x.task.id === taskId); if (!tt) return
    const subs = [...(tt.task.subtasks || [])]
    const pend = subs.map((s, i) => ({ s, i })).filter(x => !x.s.done)
    const k = pend.findIndex(x => (x.s.id || x.s.t) === subKey); if (k < 0) return
    const j = k + dir; if (j < 0 || j >= pend.length) return
    const a = pend[k].i, b = pend[j].i; [subs[a], subs[b]] = [subs[b], subs[a]]
    const upd: EpicaTask = { ...tt.task, subtasks: subs }
    syncTask(epicaId, upd)
    setAllTasks(prev => (prev || []).map(x => x.task.id === taskId ? { ...x, task: upd } : x))
  }
  // Agregar comentario a la tarea en foco (mismo patrón: sincroniza a Épicas).
  const addCommentOf = (taskId: string, epicaId: string, text: string) => {
    if (!comentariosReady) { setSaveErr(true); setSaveErrMsg('Para comentar corre sql/epicas-07-comentarios.sql en Supabase.'); return }
    const t = text.trim(); if (!t) return
    const tt = tasksRef.current.find(x => x.task.id === taskId); if (!tt) return
    const comentarios = [...(tt.task.comentarios || []), { at: new Date().toISOString(), text: t }]
    const upd: EpicaTask = { ...tt.task, comentarios }
    syncTask(epicaId, upd)
    setAllTasks(prev => (prev || []).map(x => x.task.id === taskId ? { ...x, task: upd } : x))
  }
  // Editar campos de la tarea en foco (fechas: vence/hacer, etc.) y sincronizar a Épicas.
  const patchFocusTask = (taskId: string, epicaId: string, patch: Partial<EpicaTask>) => {
    const tt = tasksRef.current.find(x => x.task.id === taskId); if (!tt) return
    const upd: EpicaTask = { ...tt.task, ...patch }
    syncTask(epicaId, upd)
    setAllTasks(prev => (prev || []).map(x => x.task.id === taskId ? { ...x, task: upd } : x))
  }
  // Agregar un link a la tarea en foco.
  const addLinkOf = (taskId: string, epicaId: string, label: string, url: string) => {
    const u = url.trim(), l = label.trim(); if (!u && !l) return
    const tt = tasksRef.current.find(x => x.task.id === taskId); if (!tt) return
    const links = [...(tt.task.links || []), { label: l, url: u }]
    const upd: EpicaTask = { ...tt.task, links }
    syncTask(epicaId, upd)
    setAllTasks(prev => (prev || []).map(x => x.task.id === taskId ? { ...x, task: upd } : x))
  }
  const cancel = () => { if (!notSynced()) save({ session: null, sessionEnd: Date.now() }) }
  // Pausar: banca lo transcurrido en pausedAccum y detiene el reloj. Reanudar: nuevo segmento.
  const pauseSession = () => { const s = data.session; if (!s || s.pausedAt != null || notSynced()) return; const openStart = s.segAt ?? s.startedAt ?? Date.now(); const seg = s.segAt != null ? (Date.now() - s.segAt) / 60000 : elapsedMin(s.start, now); save({ session: { ...s, pausedAccum: (s.pausedAccum || 0) + Math.max(0, seg), pausedAt: Math.round(now), mod: Date.now(), segs: [...(s.segs || []), [openStart, Date.now()] as [number, number]] } }) }
  const resumeSession = () => { const s = data.session; if (!s || s.pausedAt == null || notSynced()) return; save({ session: { ...s, start: Math.round(now), segAt: Date.now(), pausedAt: undefined, mod: Date.now() } }) }
  // Corregir la hora en que empezó la actividad en curso (desde el Planificador o "el día").
  const setSessionStart = (startMin: number): ResultadoInicio => {
    const s = dataRef.current.session
    if (!s) return 'sin-sesion'
    if (notSynced()) return 'espera'
    const corr = corregirInicio(s, startMin)
    if (!corr) return 'futuro'
    save({ session: { ...corr, mod: Date.now() } })
    return 'ok'
  }
  // Inicio (minuto del día) y transcurrido de la sesión en curso, para pintarla en el Planificador/"el día".
  const sessStartMin = data.session ? (data.session.startedAt != null ? (() => { const d = new Date(data.session.startedAt!); return d.getHours() * 60 + d.getMinutes() })() : Math.round(data.session.origStart ?? data.session.start)) : 0
  const sessElapsed = data.session ? Math.max(1, Math.round(sessionElapsed(data.session, now))) : 0
  // Volver a trabajar una actividad YA registrada hoy (la hiciste a las 11 y la retomas a las 3):
  // arranca una NUEVA sesión con el mismo nombre/área (y su tarea de Épicas si venía de una),
  // contador libre. Se ACUMULA: al terminar genera otro bloque en el día y otra entrada de tiempo.
  const resumeActivity = (row: AppData['history'][number]) => {
    // NO cambia de vista: se queda donde estás (la sesión en curso sale como popup flotante).
    if (beginSession({ name: row.name, area: row.area, start: Math.round(now), dur: 0, ...(row.taskId ? { epicaId: row.epicaId, taskId: row.taskId } : {}) })) setHistIdx(null)
  }
  // Declarado ANTES de `diaRows`, que lo lee durante el render (más abajo daría ReferenceError por TDZ).
  const today = iso(new Date())
  // Hitos/objetivos/iniciativas/features vencidos o a ≤3 días (las tareas se pasan para las métricas "con tareas cerradas").
  const fechasPronto = useMemo(() => {
    const porEpica = new Map<string, EpicaTask[]>()
    for (const x of allTasks || []) { const arr = porEpica.get(x.epicaId); if (arr) arr.push(x.task); else porEpica.set(x.epicaId, [x.task]) }
    return fechasClave(epicasList.map(e => ({ ...e, tasks: porEpica.get(e.id) || [] })), today, 3)
  }, [epicasList, allTasks, today])
  // Devolver una tarea (a la que ya le pusiste tiempo hoy) a "tus tareas del día".
  const sendBackToTasks = (taskId: string) => {
    const key = `${today}·${taskId}`
    if ((data.backToTasks || []).includes(key)) return
    save({ backToTasks: [...(data.backToTasks || []), key] })
  }
  // Quitarla de nuevo de la lista (deshace "↩ A tareas"): se vuelve a ocultar por tener tiempo.
  const removeBackToTasks = (taskId: string) => {
    const key = `${today}·${taskId}`
    save({ backToTasks: (data.backToTasks || []).filter(k => k !== key) })
  }
  // Quitar una tarea de "tus tareas del día" desde la lista misma. Si la habías devuelto
  // (backToTasks), la vuelve a ocultar; si no, le quita el plan de hoy (con confirmación).
  const removeFromDayList = (t: TodayTask) => {
    if ((data.backToTasks || []).includes(`${today}·${t.task.id}`)) { removeBackToTasks(t.task.id!); return }
    if (window.confirm(`¿Quitar «${t.task.t || 'tarea'}» de tus tareas de hoy? (le quita el plan de hoy en Épicas)`)) unplanTask(t.epicaId, t.task)
  }
  // Ver el detalle COMPLETO de una entrada del día: si vino de una tarea de Épicas, abre el
  // editor completo (avance, subtareas, bitácora, links…, incl. tareas ya Terminadas). Si es
  // actividad libre (sin tarea), abre el editor del registro.
  const viewLog = (row: AppData['history'][number], idx: number) => {
    if (row.taskId) {
      const tt = tasksRef.current.find(x => x.task.id === row.taskId)
      if (tt) { setHistIdx(null); setEditTask({ epicaId: tt.epicaId, epicaName: tt.epicaName, color: tt.color, task: { ...tt.task } }); return }
    }
    setHistIdx(idx)
  }
  // Agendar en la cinta: abre el selector para elegir una tarea de Épicas (o actividad libre)
  // a esa hora. Al llegar la hora, la app pregunta si la quieres iniciar.
  const addActivityAt = (startMin: number) => { setSchedulePreset(null); setScheduleAt(Math.max(0, Math.min(1425, Math.round(startMin / 15) * 15))) }
  // Agrega un REGISTRO nuevo (actividad ya hecha) al día visto y abre el editor para completarlo.
  const addWorkedActivity = () => {
    const base = isTodayView ? Math.max(0, Math.round(now / 15) * 15 - 30) : 9 * 60
    const entry: HistoryRow = { date: taskDay, name: 'Actividad', area: 'trabajo', start: base, dur: 30, done: true }
    const next = [...(data.history || []), entry]
    save({ history: next })
    setHistIdx(next.length - 1)
  }
  // Default para "+ actividad": justo después del ÚLTIMO agendado de hoy (para encadenar), o ahora
  // si no hay ninguno o ya pasó. Así una nueva empieza donde terminó la anterior.
  const nextChainStart = () => {
    const t0 = iso(new Date())
    const ends = (data.scheduled || []).filter(s => (s.date || t0) === t0).map(s => s.start + s.dur)
    return Math.max(Math.round(now / 15) * 15, ...(ends.length ? [Math.round(Math.max(...ends) / 15) * 15] : [0]))
  }
  // Filas normalizadas para la tabla ordenable "el día" (registro + hechas en Épicas + subtareas).
  const diaRows: WorkedRow[] = [
    ...dayLog.map(l => {
      const fut = isTodayView && l.startMin > now && !l.done
      const st = fut ? { statusLabel: '⚠ futura', statusColor: '#8a3c2a', statusRank: 3 } : l.done ? { statusLabel: 'hecho ✓', statusColor: '#4f6238', statusRank: 0 } : { statusLabel: 'trabajado', statusColor: '#8a4b28', statusRank: 1 }
      return {
        key: 'done' + l.idx, sortTime: l.startMin, timeLabel: l.range, color: l.dot, name: l.name, durMin: data.history[l.idx]?.dur ?? 0, durLabel: l.dur, ...st,
        onClick: () => setHistIdx(l.idx),
        actions: (<>
          {l.taskId && <button onClick={() => viewLog(data.history[l.idx], l.idx)} title="Ver la tarea completa" style={dtBtn}>Ver</button>}
          {l.taskId && isTodayView && (visibleTaskIds.has(l.taskId)
            ? (data.backToTasks || []).includes(`${today}·${l.taskId}`) && <button onClick={() => removeBackToTasks(l.taskId!)} title="Quitarla de 'tus tareas del día'" style={{ ...dtBtn, borderColor: '#e6cfa4', background: '#f7ece2', color: '#8a4b28' }}>Quitar de tareas</button>
            : <button onClick={() => sendBackToTasks(l.taskId!)} title="Devolverla a 'tus tareas del día'" style={{ ...dtBtn, borderColor: '#cfe0c4', background: '#eef1e7', color: '#4f6238' }}>↩ A tareas</button>)}
          <button onClick={() => setHistIdx(l.idx)} title="Editar el registro (hora/duración/terminada/borrar)" style={dtBtn}>Editar</button>
          <button onClick={() => resumeActivity(data.history[l.idx])} title="Volver a trabajar en esto ahora (se acumula)" style={{ ...dtBtn, color: '#8a4b28' }}>↻ Retomar</button>
        </>),
      }
    }),
    ...epicDoneToday.map(t => ({
      key: 'epc' + t.task.id, sortTime: 24 * 60 + 1, timeLabel: 'en Épicas', color: t.color, name: t.task.t || 'Tarea', sub: t.epicaName, durMin: 0, durLabel: '',
      statusLabel: 'hecho ✓', statusColor: '#4f6238', statusRank: 0,
      onClick: () => setEditTask({ epicaId: t.epicaId, epicaName: t.epicaName, color: t.color, task: { ...t.task } }),
      actions: (<>
        <button onClick={() => setEditTask({ epicaId: t.epicaId, epicaName: t.epicaName, color: t.color, task: { ...t.task } })} title="Ver / editar la tarea" style={dtBtn}>Ver</button>
        <button onClick={() => unmarkEpicDone(t)} title="No se trabajó / me equivoqué: quitarla del día" style={{ ...dtBtn, color: '#8a3c2a' }}>Quitar</button>
        <button onClick={() => resumeActivity({ date: today, name: t.task.t || 'Tarea', area: 'trabajo', start: 0, dur: 0, epicaId: t.epicaId, taskId: t.task.id })} title="Volver a trabajar en esto ahora" style={{ ...dtBtn, color: '#8a4b28' }}>↻ Retomar</button>
      </>),
    })),
    ...daySubtasksDone.map(st => ({
      key: 'std' + st.key, sortTime: st.at, timeLabel: clock(st.at), icon: '✓', color: '#2E6E6E', name: st.sub, sub: 'subtarea de ' + st.taskName, durMin: 0, durLabel: '',
      statusLabel: 'subtarea ✓', statusColor: '#2E6E6E', statusRank: 2,
      onClick: () => { const tt = (allTasks || []).find(x => x.task.id === st.taskId); if (tt) setEditTask({ epicaId: tt.epicaId, epicaName: tt.epicaName, color: tt.color, task: { ...tt.task } }) },
      actions: (<button onClick={() => { const tt = (allTasks || []).find(x => x.task.id === st.taskId); if (tt) setEditTask({ epicaId: tt.epicaId, epicaName: tt.epicaName, color: tt.color, task: { ...tt.task } }) }} title="Ver / editar la tarea" style={dtBtn}>Ver</button>),
    })),
  ]
  // Filas del día COMPLETO (Tarjeta C): la sesión EN CURSO (arriba) + lo trabajado + lo agendado + rutina/juntas.
  const diaFullRows: WorkedRow[] = [
    ...(isTodayView && data.session ? [{
      key: 'session', sortTime: sessStartMin, timeLabel: clock(sessStartMin) + '–' + clock(Math.round(now)), color: AREAS[data.session.area]?.color || '#c0392b', icon: '▶',
      name: data.session.name, durMin: sessElapsed, durLabel: hm(sessElapsed),
      statusLabel: 'en curso', statusColor: '#8a4b28', statusRank: -1,
      onClick: data.session.taskId ? () => { const tt = (allTasks || []).find(x => x.task.id === data.session!.taskId); if (tt) setEditTask({ epicaId: tt.epicaId, epicaName: tt.epicaName, color: tt.color, task: { ...tt.task } }) } : undefined,
      actions: (<>
        <HoraInicioInput value={sessStartMin} onCommit={setSessionStart} title="Corrige la hora en que empezaste" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 8, padding: '3px 6px', fontSize: 12, fontVariantNumeric: 'tabular-nums' }} />
        {data.session.taskId && <button onClick={() => { const tt = (allTasks || []).find(x => x.task.id === data.session!.taskId); if (tt) setEditTask({ epicaId: tt.epicaId, epicaName: tt.epicaName, color: tt.color, task: { ...tt.task } }) }} title="Ver la tarea" style={dtBtn}>Ver</button>}
        <button onClick={() => finish(false)} title="Terminar la sesión" style={{ ...dtBtn, color: '#8a4b28' }}>Terminar</button>
      </>),
    } as WorkedRow] : []),
    ...diaRows,
    ...(isTodayView ? V.scheduledUpcoming.map(s => ({
      key: 'sch' + s.id, sortTime: s.start, timeLabel: s.range, color: '#c2933a', name: s.name, durMin: s.dur, durLabel: s.durLabel,
      statusLabel: 'agendado ' + s.when, statusColor: '#8a4b28', statusRank: 4,
      actions: (<>
        <button onClick={() => startScheduled({ id: s.id, name: s.name, area: s.area, start: s.start, dur: s.dur, epicaId: s.epicaId, taskId: s.taskId })} title="Empezar ahora" style={{ ...dtBtn, color: '#8a4b28' }}>▶ Iniciar</button>
        {s.taskId && <button onClick={() => { const tt = (allTasks || []).find(x => x.task.id === s.taskId); if (tt) setEditTask({ epicaId: tt.epicaId, epicaName: tt.epicaName, color: tt.color, task: { ...tt.task } }) }} title="Ver la tarea" style={dtBtn}>Ver</button>}
        <button onClick={() => removeScheduled(s.id)} title="Quitar de agendados" style={dtBtn}>×</button>
      </>),
    })) : []),
    ...(isTodayView ? V.upcoming.map((b, i) => ({
      key: 'up' + i, sortTime: b.start, timeLabel: b.range, color: b.dot, name: b.name + (b.cal ? '  🗓' : ''), durMin: b.durMin, durLabel: b.dur,
      statusLabel: b.state, statusColor: b.stateColor, statusRank: 5,
    })) : []),
  ]
  // Agendar una tarea concreta (desde su fila o su detalle): abre el selector ya con ella elegida,
  // sugiriendo el PRÓXIMO HUECO donde cabe (por su dificultad); si no hay, el próximo cuarto de hora.
  const scheduleTaskAt = (taskId: string) => {
    setSchedulePreset(taskId)
    const t = (tasks || []).find(x => x.task.id === taskId)
    const d = durByDiff(t?.task)
    const q = Math.min(1425, Math.ceil(now / 15) * 15)
    const gap = V.freeGaps.find(g => g.len >= d && g.e > now)
    setScheduleAt(gap ? Math.min(1425, Math.max(q, Math.round(gap.s / 15) * 15)) : q)
  }
  const scheduleActivity = (b: ScheduledBlock, createInCal = false) => {
    save({ scheduled: [...(data.scheduled || []), { ...b, date: taskDay }] }); setScheduleAt(null); setSchedulePreset(null)
    if (createInCal) {
      const [y, mo, d] = taskDay.split('-').map(Number)
      const startISO = new Date(y, mo - 1, d, Math.floor(b.start / 60), b.start % 60).toISOString()
      const endISO = new Date(y, mo - 1, d, Math.floor((b.start + b.dur) / 60), (b.start + b.dur) % 60).toISOString()
      fetch('/api/calendar/create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: b.name, startISO, endISO }) })
        .then(r => r.json()).then(j => { if (!j.ok) window.alert('No se creó el evento en Google Calendar:\n' + (j.hint || j.error || 'error')) })
        .catch(() => window.alert('No se pudo crear el evento en Google Calendar (revisa tu conexión).'))
    }
  }
  const removeScheduled = (id: string) => { const blk = (data.scheduled || []).find(s => s.id === id); if (!blk) return; save({ scheduled: (data.scheduled || []).filter(s => s.id !== id) }); showUndo('Agendado quitado', () => save({ scheduled: [...(dataRef.current.scheduled || []), blk] })) }
  // Iniciar un bloque agendado: arranca la sesión (con su tarea si la tiene) y lo saca de agendados.
  const startScheduled = (s: ScheduledBlock) => {
    // NO cambia de vista y NO borra el agendado: lo marca `started` para conservarlo como el PLAN
    // (carril derecho del Planificador) y poder comparar plan vs real. La sesión sale como popup/banda.
    if (beginSession({ name: s.name, area: s.area, start: Math.round(now), dur: s.dur, ...(s.taskId ? { epicaId: s.epicaId, taskId: s.taskId } : {}), ...(s.routineRef ? { routineRef: s.routineRef } : {}) }, { scheduled: (data.scheduled || []).map(x => x.id === s.id ? { ...x, started: true } : x) })) {
      setPromptedSched(p => { const n = new Set(p); n.add(s.id); return n })
    }
  }
  const dismissSched = (id: string) => setPromptedSched(p => { const n = new Set(p); n.add(id); return n })
  // Registrar (o reemplazar) el sueño de un día: alimenta la racha y la deuda de sueño.
  const logSleep = (date: string, mins: number) => {
    const rest = dataRef.current.history.filter(h => !(h.date === date && h.area === 'sueno'))
    // Siempre inserta (incluso 0h): registrar 0 significa "dormí 0", no borrar la noche.
    save({ history: [...rest, { date, name: 'Dormir', area: 'sueno' as Area, start: data.bed, dur: Math.max(0, Math.round(mins)) }] })
  }
  const areaOptions = (Object.keys(AREAS) as Area[]).filter(k => k !== 'sueno').map(k => ({ id: k, label: AREAS[k].label }))
  const bed = data.bed, sleepGoal = data.sleep

  const tabs: [typeof view, string, string][] = [['plan', 'Plan', '✦'], ['hoy', 'Hoy', '◉'], ['semana', 'Semana', '▦'], ['historial', 'Historial', '◔'], ['rutina', 'Mi rutina', '⚙']]

  // ── Planificador: helpers de agendado (fecha = día que se planifica) ───
  // save() poda los agendados de días pasados, así que agendar en el pasado se descartaría solo:
  // lo cortamos antes con un aviso claro en vez de que el arrastre "no haga nada".
  const planPastGuard = () => { if (planDay < iso(new Date())) { showUndo('No puedes agendar en un día que ya pasó', () => {}); return true } return false }
  const planAdd = (t: TodayTask, start: number, dur = estDurForDay(t.task, planDay)) => {
    if (planPastGuard()) return
    save({ scheduled: [...(data.scheduled || []), { id: uid(), name: t.task.t || 'Tarea', area: 'trabajo', start, dur, date: planDay, epicaId: t.epicaId, taskId: t.task.id }] })
  }
  const planAddFree = (name: string, start: number, dur = 15, area: Area = 'trabajo') => {
    if (planPastGuard()) return
    save({ scheduled: [...(data.scheduled || []), { id: uid(), name: name || 'Actividad', area, start, dur, date: planDay }] })
  }
  // Registrar en el Planificador una actividad YA HECHA (doble clic en la rejilla): entra al historial
  // del día planificado y, si viene de una tarea, suma su tiempo a la bitácora de Épicas (ligado por logId).
  const planAddDone = (p: { name: string; area: Area; start: number; dur: number; taskId?: string; epicaId?: string }) => {
    const logId = uid()
    const entry: HistoryRow = { date: planDay, name: p.name || 'Actividad', area: p.area, start: p.start, dur: p.dur, done: true, ...(p.taskId ? { epicaId: p.epicaId, taskId: p.taskId, logId } : {}) }
    save({ history: [...(data.history || []), entry] })
    if (p.taskId && p.epicaId) {
      const tt = tasksRef.current.find(x => x.task.id === p.taskId)
      if (tt) {
        const log = [...((tt.task.progressLog as EpicaProgressEntry[]) || []), { d: planDay, note: `⏱ ${hm(p.dur)} trabajado`, pct: tt.task.progress, min: p.dur, logId } as EpicaProgressEntry]
        const upd: EpicaTask = { ...tt.task, progressLog: log }
        syncTask(p.epicaId, upd)
        setAllTasks(prev => (prev || []).map(x => x.task.id === p.taskId ? { ...x, task: upd } : x))
      }
    }
    showUndo(`✓ Registré «${p.name || 'Actividad'}» (${hm(p.dur)})`, () => { save({ history: dataRef.current.history.filter(h => h !== entry) }); revertLogToEpica(entry, false) })
  }
  // Rutinas diarias de Épicas (hábitos) para planificar en el Planificador.
  const planRoutines = epicasList.flatMap(e => (e.routines || []).map((r, i) => ({ name: r.t, epicaName: e.name, color: e.color, epicaId: e.id, rIdx: i, estMin: r.estMin })))
  // Si lo mueves o lo estiras tú, el bloque deja de ser «acomodado» (Armar mi día ya no lo mueve).
  const planPatch = (id: string, patch: Partial<ScheduledBlock>) =>
    save({ scheduled: (data.scheduled || []).map(s => s.id === id ? { ...s, ...patch, ...((patch.start != null || patch.dur != null) ? { auto: false } : {}) } : s) })
  // Duplica un bloque agendado (misma tarea/actividad, otra hora el mismo día) para trabajarla 2+ veces.
  // Lo coloca justo después del original; luego lo puedes arrastrar a la hora que quieras.
  const planClone = (id: string) => {
    const list = data.scheduled || []
    const blk = list.find(s => s.id === id); if (!blk) return
    const newStart = Math.min(1425, blk.start + Math.max(15, blk.dur))
    save({ scheduled: [...list, { ...blk, id: uid(), start: newStart, started: false }] })
  }
  // Mover un bloque a `newStart` y, en modo CADENA, recorrer todo lo que empezaba en o después de su
  // hora original por el mismo delta (empieza antes/después → arrastra las siguientes). Mismo día.
  const planMoveRipple = (id: string, newStart: number, chain: boolean) => {
    const list = data.scheduled || []
    const moved = list.find(s => s.id === id); if (!moved) return
    const delta = newStart - moved.start
    if (delta === 0) return
    const oldStart = moved.start
    const useSel = planSel.size > 0   // si hay bloques elegidos, SOLO esos se recorren; si no, todos los siguientes
    save({ scheduled: list.map(s => {
      if (s.id === id) return { ...s, start: newStart, auto: false }
      if (!chain) return s
      const sameDay = (s.date || planDay) === (moved.date || planDay)
      const follows = useSel ? planSel.has(s.id) : s.start >= oldStart
      if (follows && sameDay) return { ...s, start: Math.max(0, s.start + delta) }
      return s
    }) })
  }

  // Agendado cuya hora ya llegó y aún no preguntamos (y no hay sesión corriendo): dispara
  // el aviso "¿iniciar ahora?". La ventana termina en start+dur para no avisar de algo ya vencido.
  const dueSched = !data.session
    ? (data.scheduled || []).find(s => !s.started && (s.date || iso(new Date())) === iso(new Date()) && !promptedSched.has(s.id) && now + 0.5 >= s.start && now <= s.start + Math.max(15, s.dur))
    : undefined

  // Aviso de juntas del calendario: ~10 min antes y al empezar (una vez cada uno, con la pestaña abierta).
  useEffect(() => {
    const t0 = iso(new Date())
    for (const m of meetings) {
      if (m.date !== t0) continue
      const toStart = m.start - now
      const k10 = m.id + ':10', k0 = m.id + ':0'
      if (toStart <= 10 && toStart > 1 && !meetNotified.current.has(k10)) { meetNotified.current.add(k10); beep(); notify('Junta en ' + Math.round(toStart) + ' min', `${m.name} · ${clock(m.start)}`) }
      if (toStart <= 1 && toStart > -3 && !meetNotified.current.has(k0)) { meetNotified.current.add(k0); beep(); notify('Empieza tu junta', `${m.name} · ${clock(m.start)}–${clock(m.start + m.dur)}`) }
    }
  }, [now, meetings])

  // ── Presupuesto del día («Armar mi día») ──────────────────────────────────────────
  // Horas libres (de que sueles empezar a que duermes, sin juntas ni rutina protegida) repartidas
  // entre lo del día según prioridad y estimado; la lógica pura está en src/lib/presupuesto.ts.
  const wakeMin = (data.bed + data.sleep) % 1440
  const presInicioInfo = useMemo(() => (data.workStart && data.workStart > 0) ? { min: data.workStart, dias: 99 } : inicioAprendido(data.history, iso(new Date()), wakeMin), [data.history, data.workStart, wakeMin])
  const presInicio = presInicioInfo.min
  const presCap = useMemo(() => (data.capacity && data.capacity > 0) ? { min: data.capacity, dias: 99 } : capacidadAprendida(data.history, iso(new Date())), [data.history, data.capacity])
  const presEnergia = useMemo(() => curvaEnergia(data.history, energyLearned), [data.history, energyLearned])
  const [armando, setArmando] = useState(false)
  const capT = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
  const etiquetaDia = (day: string) => { const t0 = iso(new Date()); return day === t0 ? 'hoy' : day === addDaysISO(t0, 1) ? 'mañana' : day === addDaysISO(t0, -1) ? 'ayer' : 'el ' + longDayOf(day) }

  const calcPres = (day: string) => {
    const t0 = iso(new Date())
    const isToday = day === t0, isPast = day < t0
    const nowM = Math.round(now)
    const dow = new Date(day + 'T12:00:00').getDay()
    const blocksDay = data.blocks.filter(b => blockActiveOn(b, dow))
    const meetDay = meetings.filter(m => m.date === day)
    const fijos: PresFijo[] = [
      ...meetDay.map(m => ({ name: m.name, start: m.start, dur: m.dur, kind: 'junta' as const })),
      ...blocksDay.map(b => ({ name: b.name, start: b.start, dur: b.dur, kind: 'rutina' as const })),
    ]
    const fixedAll = fijos.map(f => ({ start: f.start, end: f.start + f.dur }))
    const schedDay = (data.scheduled || []).filter(s => (s.date || t0) === day)
    const histDay = data.history.filter(h => h.date === day && h.area !== 'sueno')
    const sess = isToday ? data.session : null
    const epById = new Map(epicasList.map(e => [e.id, e]))
    const mitIds = new Set(data.mit && data.mit.date === day ? data.mit.ids : [])
    const cal = (dif?: string) => effCalFactor(calibration, dif)
    const lineas: PresLinea[] = []
    const items: PresItem[] = []
    const usados = new Set<string>()
    const slotsOf = (pred: (s: ScheduledBlock) => boolean) => schedDay.filter(pred).map(s => { usados.add(s.id); return { id: s.id, start: s.start, dur: s.dur, auto: !!s.auto, started: !!s.started, why: s.why } })
    const fijoMin = (slots: PresLinea['slots']) => slots.filter(x => !x.auto || x.started).reduce((a, x) => a + x.dur, 0)
    const realTask = (tid: string) => histDay.filter(h => h.taskId === tid).reduce((a, h) => a + h.dur, 0) + (sess && sess.taskId === tid ? sessElapsed : 0)
    // El día se arma en este orden: 1) lo que esperas, 2) tus tareas en el orden de Épicas, 3) tus rutinas.
    // 1) Revisar lo que esperas (correos, respuestas, llamadas): un bloque corto al empezar.
    const enEspera = (allTasks || []).filter(tt => tt.task.status === 'Esperando')
    if (enEspera.length && !isPast) {
      const key = 'espera'
      const slots = slotsOf(s => s.key === key)
      const m = enEspera.length >= 6 ? 30 : 15
      const esEsta = (n: string) => n.startsWith('Revisar lo que esperas')
      const corriendo = !!sess && esEsta(sess.name)
      const real = histDay.filter(h => esEsta(h.name)).reduce((a, h) => a + h.dur, 0) + (corriendo ? sessElapsed : 0)
      lineas.push({ key, kind: 'espera', name: `Revisar lo que esperas (${enEspera.length})`, sub: enEspera.slice(0, 3).map(x => x.task.t).join(' · '), color: '#8b8379', min: m, why: [], slots, real, running: corriendo, done: real >= m && !corriendo, editable: false, movable: false })
      if (real < m && !slots.some(x => !x.auto || x.started)) items.push({ key, kind: 'espera', name: 'Revisar lo que esperas', min: m, score: 15, deep: 0.2, early: true })
    }
    // 2) Tareas del día (las en espera van juntas en «Revisar lo que esperas»), en el MISMO orden que el
    //    Enfoque de hoy de Épicas: tu orden manual (planOrder, «Ordenar tocando») y, de empate, la entrega más
    //    cercana; lo que no tiene orden va al final como llega.
    const dueKey = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) ? d : '9999-12-31'
    const delDia = (allTasks || []).map((tt, i) => ({ tt, i })).filter(({ tt }) => {
      const t = tt.task
      if (!t.id || t.status === 'Archivada') return false
      const conBloque = schedDay.some(s => s.taskId === t.id)
      if (!(taskOnDay(t, day) || recurringDueToday(t, day)) && !conBloque && realTask(t.id) <= 0) return false
      if (t.status === 'Esperando' && !conBloque && realTask(t.id) <= 0) return false
      return true
    }).sort((a, b) => ((a.tt.task.planOrder ?? 1e9) - (b.tt.task.planOrder ?? 1e9)) || dueKey(a.tt.task.due).localeCompare(dueKey(b.tt.task.due)) || (a.i - b.i))
    let nOrden = 0
    for (const { tt } of delDia) {
      const t = tt.task
      if (!t.id) continue
      const real = realTask(t.id)
      // Sólo lo que está en tu Enfoque de ese día lleva número y se acomoda; lo que nada más tiene tiempo
      // registrado (o un bloque que pusiste a mano) se ve para comparar plan contra real.
      const enDia = taskOnDay(t, day) || recurringDueToday(t, day)
      const done = t.status === 'Terminada' || dayPlanDoneT(t, day) || (!!t.repeat && (t.repeatDone || []).includes(day))
      const ep = epById.get(tt.epicaId)
      const est = minutosTarea(t, day, cal)
      const sc = puntajeTarea(t, { day, today: t0, epicStatus: ep?.status, mit: mitIds.has(t.id) })
      const key = 'tarea:' + t.id
      const slots = slotsOf(s => s.taskId === t.id)
      lineas.push({ key, kind: 'tarea', orden: enDia ? ++nOrden : undefined, name: t.t || 'Tarea', sub: tt.epicaName, color: tt.color, min: est.min, fuente: est.fuente, why: sc.why, slots, real, running: !!sess && sess.taskId === t.id, done, editable: estMinReadyRef.current, movable: !t.repeat && (t.dayPlans || []).length <= 1, taskId: t.id, epicaId: tt.epicaId })
      if (enDia && !done && t.status !== 'Esperando') {
        const need = est.min - (isToday ? real : 0) - fijoMin(slots)
        if (need >= 5) items.push({ key, kind: 'tarea', name: t.t || 'Tarea', min: Math.max(15, Math.ceil(need / 5) * 5), score: sc.score, deep: cabezaTarea(t, day, est.min) })
      }
    }
    // 3) Rutinas de Épicas (hábitos), después de tus tareas. Las de épicas en pausa no entran; las que ya cubre tu rutina
    //    protegida (p. ej. Ejercicio) tampoco; las que marcaste «sin tiempo» quedan abajo para dárselo.
    const fijosNombres = blocksDay.map(b => b.name)
    const monday = mondayOfISO(day), di = dayIdxMon(day)
    const sinTiempo: { name: string; key: string }[] = []
    for (const e of epicasList) {
      if (e.status === 'En pausa') continue
      ;(e.routines || []).forEach((r, rIdx) => {
        if (!r.t || rutinaCubierta(r.t, fijosNombres)) return
        const key = `rutina:${e.id}:${rIdx}`
        const slots = slotsOf(s => s.key === key || (!!s.routineRef && s.routineRef.epicaId === e.id && s.routineRef.rIdx === rIdx))
        const esEsta = (h: { routineRef?: { epicaId: string; rIdx: number }; taskId?: string; name: string }) => h.routineRef ? (h.routineRef.epicaId === e.id && h.routineRef.rIdx === rIdx) : (!h.taskId && normal(h.name) === normal(r.t))
        const corriendo = !!sess && esEsta(sess)
        const real = histDay.filter(esEsta).reduce((a, h) => a + h.dur, 0) + (corriendo ? sessElapsed : 0)
        const m = minutosRutina(r)
        if (m <= 0 && !slots.length && real <= 0) { sinTiempo.push({ name: r.t, key }); return }
        const hecho = !!(r.weeks && r.weeks[monday] && r.weeks[monday][di])
        lineas.push({ key, kind: 'rutina', name: r.t, sub: `rutina · ${e.name}`, color: e.color, min: m, fuente: typeof r.estMin === 'number' ? 'tu tiempo para esta rutina' : 'sin tiempo definido: 20 min', why: [], slots, real, running: corriendo, done: hecho, editable: true, movable: false, rutina: { epicaId: e.id, rIdx } })
        if (!hecho && m > 0) { const need = m - (isToday ? real : 0) - fijoMin(slots); if (need >= 5) items.push({ key, kind: 'rutina', name: r.t, min: Math.ceil(need / 5) * 5, score: 16, deep: 0.35 }) }
      })
    }
    // 4) Lo demás que ya tiene hora en el plan (actividades libres o tareas de otro día).
    for (const s of schedDay) {
      if (usados.has(s.id)) continue
      const tt = s.taskId ? (allTasks || []).find(x => x.task.id === s.taskId) : undefined
      const key = s.key || (s.taskId ? 'tarea:' + s.taskId : 'libre:' + s.name)
      const slot = { id: s.id, start: s.start, dur: s.dur, auto: !!s.auto, started: !!s.started, why: s.why }
      const ex = lineas.find(l => l.key === key)
      if (ex) { ex.slots.push(slot); if (ex.kind === 'libre') ex.min += s.dur; continue }
      const real = s.taskId ? realTask(s.taskId) : histDay.filter(h => !h.taskId && h.name === s.name).reduce((a, h) => a + h.dur, 0)
      lineas.push({ key, kind: 'libre', name: s.name, sub: tt ? tt.epicaName : (AREAS[s.area]?.label || 'actividad'), color: tt?.color || AREAS[s.area]?.color || '#8b8379', min: s.dur, why: [], slots: [slot], real, running: !!sess && (s.taskId ? sess.taskId === s.taskId : sess.name === s.name), done: tt ? tt.task.status === 'Terminada' : false, editable: false, movable: false, taskId: s.taskId, epicaId: s.epicaId })
    }
    // Libre del día y de aquí a dormir.
    const to = (data.bed > presInicio ? data.bed : 1440) - 30   // la media hora antes de dormir no se agenda trabajo
    const libreDe = (from: number) => huecosLibres(from, to, fixedAll).reduce((a, [s, e]) => a + e - s, 0)
    const libre = libreDe(presInicio)
    const libreAhora = isToday ? libreDe(Math.max(presInicio, Math.ceil(nowM / 5) * 5)) : undefined
    // Puedes adelantar: atrasadas primero y luego lo que sigue de tus épicas en curso.
    const sug: PresSug[] = []
    if (!isPast) {
      const enLinea = new Set(lineas.map(l => l.taskId).filter(Boolean) as string[])
      const cands = (allTasks || []).filter(tt => {
        const t = tt.task
        if (!t.id || enLinea.has(t.id) || t.repeat) return false
        if (t.status === 'Terminada' || t.status === 'Archivada' || t.status === 'Esperando') return false
        const ep = epById.get(tt.epicaId)
        if (!ep) return false
        if (isDateStr(t.plan) && t.plan! < day) return true   // atrasada
        if (ep.name === 'General' || ep.name === 'Del diario') return false
        if (!(ep.status === 'En curso' || ep.status === 'En riesgo')) return false
        return !t.plan || t.plan > day
      }).map(tt => {
        const sc = puntajeTarea(tt.task, { day, today: t0, epicStatus: epById.get(tt.epicaId)?.status })
        const lejos = isDateStr(tt.task.plan) && tt.task.plan! > day ? Math.min(12, Math.round((new Date(tt.task.plan! + 'T12:00:00').getTime() - new Date(day + 'T12:00:00').getTime()) / 86400000)) : 0
        return { tt, sc, v: sc.score - lejos }
      })
      cands.sort((a, b) => (b.v - a.v) || ((a.tt.task.planOrder ?? 1e9) - (b.tt.task.planOrder ?? 1e9)))
      for (const { tt, sc } of cands.slice(0, 6)) sug.push({ key: 'sug:' + tt.task.id, name: tt.task.t || 'Tarea', sub: tt.epicaName, color: tt.color, min: minutosTarea(tt.task, day, cal).min, why: sc.why, taskId: tt.task.id!, epicaId: tt.epicaId })
    }
    const resumen: PresResumen = {
      day, titulo: isToday ? 'Hoy' : day === addDaysISO(t0, 1) ? 'Mañana' : capT(longDayOf(day)), label: etiquetaDia(day),
      isToday, isPast, inicio: presInicio, bed: to, libre, libreAhora, capacidad: presCap.min, capDias: presCap.dias,
      fijos, nAuto: schedDay.filter(s => s.auto && !s.started).length, sinTiempo,
    }
    // Firma de lo que decide el plan: tu orden y tiempos, lo fijo y lo que acomodaste tú. Si cambia (reordenas en
    // Épicas, cambias un tiempo, terminas algo, llega una junta, empiezas un bloque), el día se reacomoda solo.
    const firma = JSON.stringify([
      lineas.filter(l => !l.done && l.kind !== 'libre').map(l => [l.key, l.min]),
      fixedAll.map(f => [f.start, f.end]),
      schedDay.filter(s => !s.auto || s.started).map(s => [s.start, s.dur]),
      presInicio, data.bed, presCap.min,
    ])
    return { resumen, lineas, items, sug, fixedAll, to, schedDay, firma }
  }
  const nowMinute = Math.floor(now)
  const presPlan = useMemo(() => calcPres(planDay), [planDay, allTasks, data.scheduled, data.history, data.session, data.blocks, data.mit, data.bed, meetings, epicasList, presInicio, presCap, nowMinute, sessElapsed, calibration])   // eslint-disable-line react-hooks/exhaustive-deps
  const presHoy = useMemo(() => calcPres(today), [today, allTasks, data.scheduled, data.history, data.session, data.blocks, data.mit, data.bed, meetings, epicasList, presInicio, presCap, nowMinute, sessElapsed, calibration])   // eslint-disable-line react-hooks/exhaustive-deps

  /** Arma (o vuelve a acomodar) un día en el orden de tu Enfoque de hoy. Lo que acomodaste tú y lo que ya
   *  empezaste no se mueve; lo que acomodé yo se rehace. `reacomodo` = lo pidió un cambio (no el botón): si
   *  todo queda igual no se toca nada ni se avisa. */
  const armarT = (day: string, opts: { solo?: boolean; reacomodo?: boolean; todo?: boolean; motivo?: string } = {}) => {
    const P = calcPres(day)
    if (P.resumen.isPast) return
    const t0 = iso(new Date()), isToday = day === t0, nowM = Math.round(now)
    const cur = dataRef.current.scheduled || []
    const delDia = cur.filter(s => (s.date || t0) === day)
    // Se rehace lo que acomodé yo; con `todo`, también lo que se armó y luego moviste. Lo que agendaste a mano
    // (sin línea del presupuesto) y lo que ya empezaste nunca se toca.
    const rehacer = (s: ScheduledBlock) => !s.started && (!!s.auto || (!!opts.todo && !!s.key))
    const quedan = delDia.filter(s => !rehacer(s))
    const viejos = delDia.filter(rehacer)
    const fixed = [...P.fixedAll, ...quedan.map(s => ({ start: s.start, end: s.start + s.dur }))]
    // Lo que necesita cada cosa, sin contar lo que se va a rehacer (con `todo` lo fijado vuelve a repartirse).
    const items = opts.todo ? P.items.map(it => {
      const l = P.lineas.find(x => x.key === it.key)
      const extra = l ? l.slots.filter(x => !x.started && !x.auto && viejos.some(v => v.id === x.id)).reduce((a, x) => a + x.dur, 0) : 0
      return extra ? { ...it, min: it.min + extra } : it
    }).concat(P.lineas.filter(l => !l.done && l.kind !== 'libre' && !P.items.some(it => it.key === l.key) && l.slots.some(x => !x.started && !x.auto && viejos.some(v => v.id === x.id))).map(l => {
      const min = l.slots.filter(x => !x.started && !x.auto && viejos.some(v => v.id === x.id)).reduce((a, x) => a + x.dur, 0)
      return { key: l.key, kind: l.kind as 'tarea' | 'rutina' | 'espera', name: l.name, min, score: 0, deep: 0.5 }
    })) : P.items
    let from = P.resumen.inicio
    if (isToday) {
      from = Math.max(from, Math.ceil((nowM + 5) / 5) * 5)
      const s = dataRef.current.session
      if (s && s.pausedAt == null && s.dur > 0) from = Math.max(from, Math.ceil((sessStartMin + s.dur) / 5) * 5)
    }
    const orden = new Map(P.lineas.map((l, i) => [l.key, i]))
    const out = armarDia({ from, to: P.to, fixed, items: items.slice().sort((a, b) => (orden.get(a.key) ?? 999) - (orden.get(b.key) ?? 999)), energy: presEnergia, capacity: presCap.min })
    const lineBy = new Map(P.lineas.map(l => [l.key, l]))
    const idsUsados = new Set(quedan.map(q => q.id))   // un bloque que moviste conserva su id: que el nuevo no choque
    const nuevos: ScheduledBlock[] = out.blocks.map(b => {
      const l = lineBy.get(b.key)
      let id = `auto-${day}-${b.key}-${b.start}`
      while (idsUsados.has(id)) id += 'b'
      idsUsados.add(id)
      return { id, name: l?.kind === 'espera' ? 'Revisar lo que esperas' : (l?.name || 'Bloque'), area: 'trabajo' as Area, start: b.start, dur: b.dur, date: day, auto: true, key: b.key, why: b.why, ...(l?.taskId ? { taskId: l.taskId, epicaId: l.epicaId } : {}), ...(l?.rutina ? { routineRef: l.rutina } : {}) }
    })
    const armed = Array.from(new Set([...(dataRef.current.armed || []).filter(d => d >= addDaysISO(t0, -7)), day]))
    const armedSig = Object.fromEntries(Object.entries({ ...(dataRef.current.armedSig || {}), [day]: P.firma }).filter(([d]) => d >= addDaysISO(t0, -2)))
    const igual = viejos.length === nuevos.length && nuevos.every(n => viejos.some(v => v.id === n.id && v.start === n.start && v.dur === n.dur && v.why === n.why))
    if (opts.reacomodo && igual) { save({ armedSig }); return }
    save({ scheduled: [...cur.filter(s => (s.date || t0) !== day), ...quedan, ...nuevos], armed, armedSig })
    if (!opts.reacomodo) { setArmando(true); setTimeout(() => setArmando(false), 350) }
    const total = nuevos.reduce((a, s) => a + s.dur, 0)
    const noCupo = out.left.reduce((a, l) => a + l.min, 0)
    const quien = isToday ? 'tu día' : etiquetaDia(day)
    if (!nuevos.length) { if (!opts.solo && !opts.reacomodo) showUndo(items.length ? `No encontré espacio libre ${isToday ? 'en lo que queda de hoy' : 'ese día'}` : 'No hay nada que acomodar', () => {}); return }
    const ids = new Set(nuevos.map(n => n.id))
    const que = opts.motivo || (opts.reacomodo ? `Reacomodé ${quien} con tus cambios` : `${opts.solo ? 'Armé solo' : 'Armé'} ${quien}`)
    showUndo(`✨ ${que}: ${nuevos.length} bloque${nuevos.length === 1 ? '' : 's'} · ${hm(total)}${noCupo ? ` · ${hm(noCupo)} no cupieron` : ''}`, () => {
      const ahora = (dataRef.current.scheduled || []).filter(s => !ids.has(s.id))
      save({ scheduled: [...ahora, ...viejos.filter(v => !ahora.some(a => a.id === v.id))] })
    })
  }
  const limpiarAutoT = (day: string) => {
    const t0 = iso(new Date())
    const cur = dataRef.current.scheduled || []
    const quitar = cur.filter(s => (s.date || t0) === day && s.auto && !s.started)
    if (!quitar.length) return
    save({ scheduled: cur.filter(s => !quitar.includes(s)) })
    showUndo(`Quité ${quitar.length} bloque${quitar.length === 1 ? '' : 's'} que había acomodado`, () => save({ scheduled: [...(dataRef.current.scheduled || []), ...quitar.filter(q => !(dataRef.current.scheduled || []).some(x => x.id === q.id))] }))
  }
  // Tiempo de una rutina (se guarda en la épica: «sin tiempo» = 0).
  const setRoutineEstMin = (epicaId: string, rIdx: number, min: number) => {
    const ep = epicasList.find(e => e.id === epicaId); if (!ep) return
    const routines = ep.routines.map((r, i) => i === rIdx ? { ...r, estMin: Math.max(0, Math.round(min)) } : r)
    setEpicasList(prev => prev.map(e => e.id === epicaId ? { ...e, routines } : e))
    fetch(`/api/epicas/${epicaId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ routines }) })
      .then(async r => { if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error('rutina ' + r.status + ' ' + t.slice(0, 140)) } })
      .catch(e => { setSaveErr(true); setSaveErrMsg(String(e?.message || e).slice(0, 180)); console.error('[tiempo] tiempo de rutina falló:', e) })
  }
  // − / + de una línea: se guarda como el estimado de la tarea (o el tiempo de la rutina) y, si el día ya
  // estaba armado, el reacomodo automático (firma) lo reacomoda solo.
  const presMin = (day: string, l: PresLinea, m: number) => {
    if (l.kind === 'tarea' && l.taskId && l.epicaId) setTaskEstMinFromPlan(l.epicaId, l.taskId, m, day)
    else if (l.kind === 'rutina' && l.rutina) setRoutineEstMin(l.rutina.epicaId, l.rutina.rIdx, m)
  }
  const presStart = (l: PresLinea) => {
    const t0 = iso(new Date()), nowM = Math.round(now)
    const blk = (data.scheduled || []).filter(s => (s.date || t0) === t0 && l.slots.some(x => x.id === s.id) && !s.started).sort((a, b) => Math.abs(a.start - nowM) - Math.abs(b.start - nowM))[0]
    if (blk) { startScheduled(blk); return }
    const falta = Math.max(15, l.min - l.real)
    if (l.kind === 'tarea' && l.taskId) { const tt = (allTasks || []).find(x => x.task.id === l.taskId); if (tt) startTask({ epicaId: tt.epicaId, task: tt.task }, falta); return }
    if (l.kind === 'rutina' && l.rutina) { startRoutine(l.name, l.rutina.epicaId, l.rutina.rIdx); return }
    beginSession({ name: l.kind === 'espera' ? 'Revisar lo que esperas' : l.name, area: 'trabajo', start: Math.round(now), dur: falta })
  }
  const presOpen = (l: PresLinea) => {
    if (l.taskId) { const tt = (allTasks || []).find(x => x.task.id === l.taskId); if (tt) setEditTask({ epicaId: tt.epicaId, epicaName: tt.epicaName, color: tt.color, task: { ...tt.task } }); return }
    if (l.rutina) { setRoutinePopT(l.rutina); return }
    if (l.kind === 'espera') setView('hoy')
  }
  const presPasar = (day: string, l: PresLinea) => {
    if (!l.taskId) return
    const tt = tasksRef.current.find(x => x.task.id === l.taskId); if (!tt) return
    const dest = addDaysISO(day, 1)
    const prev = tt.task
    const t = prev
    const hasDP = Array.isArray(t.dayPlans) && t.dayPlans.some(dp => dp.day === day)
    const upd: EpicaTask = hasDP
      ? { ...t, dayPlans: (t.dayPlans || []).map(dp => dp.day === day ? { ...dp, day: dest } : dp), plan: (t.plan === day || !t.plan) ? dest : t.plan, planOrder: nextPlanOrderFor(dest) }
      : { ...t, plan: dest, planOrder: nextPlanOrderFor(dest) }
    autoSaveTask(tt.epicaId, upd)
    const t0 = iso(new Date())
    const cur = dataRef.current.scheduled || []
    const quitar = cur.filter(s => (s.date || t0) === day && s.taskId === l.taskId && !s.started)
    if (quitar.length) save({ scheduled: cur.filter(s => !quitar.includes(s)) })
    showUndo(`«${l.name}» pasó a ${etiquetaDia(dest)}`, () => { autoSaveTask(tt.epicaId, prev); if (quitar.length) save({ scheduled: [...(dataRef.current.scheduled || []), ...quitar] }) })
  }
  const presQuitar = (day: string, l: PresLinea) => {
    const t0 = iso(new Date())
    const ids = new Set(l.slots.filter(x => !x.started).map(x => x.id))
    const cur = dataRef.current.scheduled || []
    const quitar = cur.filter(s => (s.date || t0) === day && ids.has(s.id))
    if (!quitar.length) return
    save({ scheduled: cur.filter(s => !ids.has(s.id)) })
    showUndo(`Le quité la hora a «${l.name}»`, () => save({ scheduled: [...(dataRef.current.scheduled || []), ...quitar] }))
  }
  // «+» en Puedes adelantar: la tarea pasa a ese día, al final de tu orden (luego la mueves en Épicas si quieres).
  const presAgregar = (day: string, s: PresSug) => {
    const tt = tasksRef.current.find(x => x.task.id === s.taskId); if (!tt) return
    const prev = tt.task
    autoSaveTask(tt.epicaId, { ...prev, plan: day, planOrder: nextPlanOrderFor(day) })
    showUndo(`«${s.name}» quedó para ${etiquetaDia(day)}, al final de tu orden`, () => autoSaveTask(tt.epicaId, prev))
  }
  const presDarTiempo = (key: string) => {
    const m = /^rutina:(.+):(\d+)$/.exec(key); if (!m) return
    setRoutineEstMin(m[1], Number(m[2]), 15)
  }

  // «Armar solo»: hoy (si al abrir aún no tiene plan) y mañana desde la tarde. Una vez por día: si
  // quitas lo acomodado, no se vuelve a armar solo. Espera a tener tus tareas, tus juntas y el servidor.
  const autoArmRef = useRef(false)
  useEffect(() => {
    if (!loaded || !syncedRef.current || allTasks === null || !meetingsOk || data.autoPlan === false || autoArmRef.current) return
    const t0 = iso(new Date()), hr = new Date().getHours()
    const cands: string[] = []
    if (hr >= 5 && hr < 15) cands.push(t0)
    if (hr >= 17) cands.push(addDaysISO(t0, 1))
    for (const d of cands) {
      if ((data.armed || []).includes(d)) continue
      if ((data.scheduled || []).some(s => (s.date || t0) === d)) { save({ armed: Array.from(new Set([...(data.armed || []), d])) }); return }   // ya lo planeaste tú
      if (!calcPres(d).items.length) continue
      autoArmRef.current = true
      armarT(d, { solo: true })
      setTimeout(() => { autoArmRef.current = false }, 4000)
      return
    }
  }, [loaded, allTasks, meetingsOk, data.armed, data.scheduled, data.autoPlan, nowMinute])   // eslint-disable-line react-hooks/exhaustive-deps

  // Reacomodo automático: si un día ya armado cambia (reordenas en Épicas, cambias un tiempo, terminas o mueves
  // algo, llega una junta o empiezas un bloque), se rehace lo que acomodé yo. Espera a que dejes de editar.
  const reacomodoRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!loaded || !syncedRef.current || allTasks === null || !meetingsOk) return
    const t0 = iso(new Date()), nowM = Math.round(now)
    const vivo = (s: ScheduledBlock) => !s.started && (s.date || t0) >= t0 && ((s.date || t0) > t0 || s.start + s.dur > nowM)
    const sig = data.armedSig || {}
    // Días que armó la versión anterior (sin firma): se rehacen una vez en el orden de tu Enfoque de hoy.
    const viejo = Array.from(new Set((data.scheduled || []).filter(s => vivo(s) && !!s.key && sig[s.date || t0] == null).map(s => s.date || t0)))[0]
    const dias = Array.from(new Set((data.scheduled || []).filter(s => vivo(s) && s.auto).map(s => s.date || t0)))
    const dia = viejo || dias.find(d => sig[d] !== calcPres(d).firma)
    if (reacomodoRef.current) clearTimeout(reacomodoRef.current)
    if (!dia) return
    reacomodoRef.current = setTimeout(() => {
      if (editorOpenRef.current) return
      if (viejo) armarT(dia, { reacomodo: true, todo: true, motivo: `Reacomodé ${dia === t0 ? 'tu día' : etiquetaDia(dia)} en el orden de tu Enfoque de hoy (Épicas)` })
      else armarT(dia, { reacomodo: true })
    }, 900)
    return () => { if (reacomodoRef.current) clearTimeout(reacomodoRef.current) }
  }, [loaded, allTasks, meetingsOk, meetings, epicasList, data.scheduled, data.armedSig, data.blocks, data.bed, data.session, presInicio, presCap, editTask, histIdx])   // eslint-disable-line react-hooks/exhaustive-deps

  // Cronómetro olvidado: si la sesión pasa de lo razonable (2.5h libre, o 1h más de lo planeado, o ya es
  // hora de dormir), pregunta si sigues. «Sigo aquí» lo calla una hora y media.
  const [guardSnooze, setGuardSnooze] = useState<{ id: number; until: number } | null>(null)
  const guardia = (() => {
    const s = data.session
    if (!s || s.pausedAt != null) return null
    const el = sessElapsed
    const lim = s.dur > 0 ? Math.max(s.dur + 60, 120) : 150
    const tarde = el >= 30 && (data.bed >= 720 ? now >= data.bed : (now >= data.bed && now < 720))
    if (el < lim && !tarde) return null
    const id = s.startedAt || 0
    if (guardSnooze && guardSnooze.id === id && el < guardSnooze.until) return null
    return { s, el, id }
  })()
  const sospechosos = useMemo(() => registrosSospechosos(data.history), [data.history])

  // ── Vista Hoy: lo que toca ahora, lo siguiente y lo que hiciste fuera del plan ──────────────
  const ahoraHoy = (() => {
    const t0 = today, nowM = now
    const colorDe = (s: ScheduledBlock) => presHoy.lineas.find(l => l.slots.some(x => x.id === s.id))?.color || AREAS[s.area]?.color || '#b4653a'
    const toB = (s: ScheduledBlock): AhoraBloque => ({ id: s.id, name: s.name, start: s.start, dur: s.dur, color: colorDe(s), key: s.key })
    const hoyS = (data.scheduled || []).filter(s => (s.date || t0) === t0 && !s.started && !promptedSched.has(s.id)).sort((a, b) => a.start - b.start)
    const cur = hoyS.find(s => s.start <= nowM && nowM < s.start + s.dur)
    const sig = hoyS.find(s => s.start > nowM)
    // Lo registrado hoy que no está en ninguna línea del plan.
    const lineTask = new Set(presHoy.lineas.map(l => l.taskId).filter(Boolean) as string[])
    const lineName = new Set(presHoy.lineas.map(l => normal(l.kind === 'espera' ? 'Revisar lo que esperas' : l.name)))
    const fuera = new Map<string, number>()
    for (const h of data.history) {
      if (h.date !== t0 || h.area === 'sueno') continue
      if (h.taskId && lineTask.has(h.taskId)) continue
      if (h.routineRef && presHoy.lineas.some(l => l.rutina && l.rutina.epicaId === h.routineRef!.epicaId && l.rutina.rIdx === h.routineRef!.rIdx)) continue
      if (lineName.has(normal(h.name))) continue
      fuera.set(h.name, (fuera.get(h.name) || 0) + h.dur)
    }
    const s = data.session
    if (s && !(s.taskId && lineTask.has(s.taskId)) && !lineName.has(normal(s.name)) && !presHoy.lineas.some(l => l.running)) fuera.set(s.name, (fuera.get(s.name) || 0) + sessElapsed)
    const manD = addDaysISO(t0, 1)
    const manS = (data.scheduled || []).filter(x => x.date === manD)
    const manT = (allTasks || []).filter(x => x.task.status !== 'Terminada' && x.task.status !== 'Archivada' && x.task.status !== 'Esperando' && (taskOnDay(x.task, manD) || recurringDueToday(x.task, manD))).length
    return {
      ahora: cur ? toB(cur) : null,
      siguiente: sig ? toB(sig) : null,
      proximos: hoyS.filter(x => x.start > nowM).slice(0, 5).map(toB),
      // Bloques acomodados de hoy que ya terminaron sin empezarse (y cuya actividad sigue pendiente).
      perdidos: (data.scheduled || []).filter(x => (x.date || t0) === t0 && x.auto && !x.started && x.start + x.dur <= nowM && presHoy.lineas.some(l => l.slots.some(sl => sl.id === x.id) && !l.done && l.real < l.min)).length,
      fuera: [...fuera.entries()].map(([name, min]) => ({ name, min })).sort((a, b) => b.min - a.min),
      manana: new Date().getHours() >= 17 ? { armado: manS.length > 0, n: manS.length, min: manS.reduce((a, x) => a + x.dur, 0), tareas: manT } : null,
    }
  })()

  // Si la sesión termina, sal del modo foco (el overlay no tiene sentido sin sesión).
  useEffect(() => { if (!V.hasSession) setFocusOpen(false) }, [V.hasSession])
  useEffect(() => { if (!focusOpen) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setFocusOpen(false) }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [focusOpen])

  // Pomodoro: mientras la sesión corre y el Pomodoro está activo, avisa al entrar en descanso
  // (a los 25 min de cada ciclo de 30) y al retomar el trabajo (inicio del siguiente ciclo).
  useEffect(() => {
    const s = data.session
    if (!pomoOn || !s || s.pausedAt != null) return
    const el = sessionElapsed(s, now)
    const cycle = Math.floor(el / 30), pos = el % 30
    // Detección de FLANCO (no ventana estrecha): si la pestaña está en 2º plano el tick se
    // estrangula y `pos` puede saltarse [25,25.7); el Set por ciclo ya garantiza un solo aviso.
    // Llave ESTABLE por ciclo: usa origStart (no s.start, que cambia al reanudar) para no
    // re-disparar el aviso del ciclo en curso cada vez que pausas/reanudas.
    const base = s.origStart ?? s.start
    if (pos >= 25) {
      const key = `${base}·${cycle}·break`
      if (!pomoNotified.current.has(key)) { pomoNotified.current.add(key); beep(); notify('Descanso 🌿', 'Llevas 25 min de foco. Tómate 5 para respirar.') }
    } else if (cycle >= 1) {
      const key = `${base}·${cycle}·work`
      if (!pomoNotified.current.has(key)) { pomoNotified.current.add(key); beep(); notify('De vuelta al foco 🎯', 'Se acabó el descanso. Otro bloque de 25 min.') }
    }
  }, [now, pomoOn, data.session])

  // Al llegar la hora de un agendado: suena + notifica del navegador (una vez por id),
  // útil sobre todo si la pestaña de Tiempo está en segundo plano.
  useEffect(() => {
    if (dueSched && dueNotifiedRef.current !== dueSched.id) {
      dueNotifiedRef.current = dueSched.id
      beep(); notify('Es hora de lo que agendaste', `${dueSched.name} · ${clock(dueSched.start)}`)
    }
  }, [dueSched])

  return (
    <div className="margen-root" style={{ minHeight: '100vh', background: '#f2ece2', fontFamily: 'var(--tiempo-ui), system-ui, sans-serif', color: '#1c1a17', WebkitFontSmoothing: 'antialiased' }}>
      <style>{MARGEN_CSS}</style>
      <style>{PRES_CSS}</style>

      {/* Header de marca compartido (banda ADVL) */}
      <SiteHeader title="Tiempo" subtitle="Tu día · ADVL" seccion="tiempo" />

      <div className="tiempo-body" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '18px 20px 64px' }}>
        {/* Sub-encabezado de la sección: pestañas a la izquierda; fecha, reloj y acciones a la derecha. */}
        <div className="tiempo-sub" style={{ width: '100%', maxWidth: 1180, display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', justifyContent: 'space-between', padding: '2px 0 20px' }}>
          <div className="t-tabs" role="tablist" aria-label="Vistas de Tiempo" style={{ display: 'flex', gap: 3, background: '#e7dfd2', padding: 4, borderRadius: 999 }}>
            {tabs.map(([id, label, ico]) => (
              <button type="button" role="tab" key={id} onClick={() => setView(id)} aria-selected={view === id} style={{ border: 'none', fontFamily: 'inherit', padding: '8px 16px', borderRadius: 999, fontSize: 14, fontWeight: view === id ? 600 : 500, cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 7, background: view === id ? '#faf7f1' : 'transparent', color: view === id ? '#1c1a17' : '#6b645b', boxShadow: view === id ? '0 1px 3px rgba(28,26,23,.12)' : 'none' }}><span aria-hidden style={{ fontSize: 13, opacity: view === id ? 1 : .7 }}>{ico}</span>{label}</button>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="t-date" style={{ fontSize: 13.5, color: '#8b8379', textTransform: 'capitalize' }}>{loaded ? V.dateLabel : ''}</span>
            <span className="t-clock" style={{ fontFamily: SERIF, fontSize: 28, lineHeight: 1, fontVariantNumeric: 'tabular-nums', marginRight: 4 }}>{loaded ? V.nowLabel : '—'}</span>
            <button onClick={refreshTasks} title="Actualizar tareas de Épicas (mantiene día y filtros)" aria-label="Actualizar tareas" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, width: 36, height: 36, fontSize: 15, color: '#6b645b', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><span style={{ display: 'inline-block', transition: 'transform .6s', transform: refreshing ? 'rotate(360deg)' : 'none' }}>↻</span></button>
            <button onClick={requestNotif} title={notifOn ? 'Avisos del navegador activados' : 'Activar avisos del navegador (agendados, recordatorios y fin de bloque)'} aria-label={notifOn ? 'Avisos activados' : 'Activar avisos'} style={{ border: '1px solid ' + (notifOn ? '#cfe0c4' : '#e2d9cb'), background: notifOn ? '#eef1e7' : '#faf7f1', borderRadius: 999, height: 36, padding: notifOn ? '0 11px' : '0 13px', fontSize: 13, color: notifOn ? '#4f6238' : '#6b645b', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>🔔{notifOn ? '' : ' Avisos'}</button>
            <button onClick={() => { if (view === 'plan') setTaskDay(planDay); setDayCloseT(true) }} title="Cerrar el día: cómo te fue, lo que quedó pendiente y armar mañana" style={{ border: '1px solid #e6cfa4', background: '#f7ece2', borderRadius: 999, height: 36, padding: '0 14px', fontSize: 13, fontWeight: 600, color: '#8a4b28', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>✓ Cerrar el día</button>
          </div>
        </div>

        {/* Cronómetro olvidado: pregunta si sigues antes de que se registre un bloque irreal. */}
        {loaded && guardia && (
          <GuardiaSesion name={guardia.s.name} elapsed={guardia.el} startedAt={guardia.s.startedAt || (Date.now() - guardia.el * 60000)} planned={guardia.s.dur || 0}
            onSigo={() => setGuardSnooze({ id: guardia.id, until: guardia.el + 90 })}
            onTermineA={endMs => finish(false, (endMs - (guardia.s.startedAt || (Date.now() - guardia.el * 60000))) / 60000)}
            onDescartar={() => { if (!window.confirm(`¿Descartar «${guardia.s.name}» sin registrar nada?`)) return; const prevS = guardia.s; cancel(); showUndo(`Descarté «${prevS.name}» sin registrar`, () => save({ session: prevS })) }} />
        )}
        {loaded && (view === 'semana' || view === 'historial') && sospechosos.length > 0 && (
          <RegistrosSospechosos rows={sospechosos.map(x => ({ idx: x.idx, date: x.row.date, name: x.row.name, dur: x.row.dur }))} onFix={setHistIdx} />
        )}

        {!loaded ? <div style={{ height: 320 }} /> : view === 'plan' ? (
          /* ── PLANIFICADOR (calendario de arrastre por día) ─────────── */
          <PlanDia
            budget={
              <PresupuestoDia r={presPlan.resumen} lineas={presPlan.lineas} sugerencias={presPlan.sug} nextDayLabel={etiquetaDia(addDaysISO(planDay, 1))} armando={armando}
                onArmar={() => armarT(planDay, { todo: true })} onLimpiar={() => limpiarAutoT(planDay)}
                onMin={(l, m) => presMin(planDay, l, m)} onStart={presStart} onOpen={presOpen}
                onPasar={l => presPasar(planDay, l)} onQuitar={l => presQuitar(planDay, l)}
                onAgregar={sg => presAgregar(planDay, sg)} onDarTiempo={presDarTiempo} />
            }
            day={planDay}
            today={today}
            epicas={epicasList}
            onPickDay={setPlanDay}
            tasks={planTasks}
            routines={planRoutines}
            scheduled={(data.scheduled || []).filter(s => (s.date || today) === planDay)}
            worked={data.history.map((h, i) => ({ ...h, _idx: i })).filter(h => h.date === planDay && h.area !== 'sueno')}
            onEditWorked={(idx, patch) => saveHist(idx, patch)}
            blocks={data.blocks.filter(b => blockActiveOn(b, new Date(planDay + 'T12:00:00').getDay()))}
            meetings={meetings.filter(m => m.date === planDay)}
            now={now}
            session={data.session && planDay === today ? { name: data.session.name, start: sessStartMin, dur: sessElapsed, plannedDur: data.session.dur || 0, area: data.session.area, taskId: data.session.taskId, startedToday: data.session.startedAt ? iso(new Date(data.session.startedAt)) === today : true } : null}
            onSessionStart={setSessionStart}
            allOpenTasks={allTasks}
            onGeneral={startGeneral}
            onBreak={startBreak}
            onStartRoutine={r => startRoutine(r.name, r.epicaId, r.rIdx)}
            onAddDone={planAddDone}
            onOpenMeeting={setMeetView}
            onAdd={planAdd}
            onSetEstMin={setTaskEstMinFromPlan}
            onRippleMove={planMoveRipple}
            onClone={planClone}
            chainDrag={chainDrag}
            onToggleChain={() => setChainDrag(v => !v)}
            selBlocks={planSel}
            onToggleSel={(bid: string) => setPlanSel(prev => { const n = new Set(prev); if (n.has(bid)) n.delete(bid); else n.add(bid); return n })}
            onClearSel={() => setPlanSel(new Set())}
            onAddFree={planAddFree}
            onPatch={planPatch}
            onRemove={removeScheduled}
            onStart={startScheduled}
            onResume={resumeActivity}
            onEdit={(t) => setEditTask({ epicaId: t.epicaId, epicaName: t.epicaName, color: t.color, task: { ...t.task } })}
            onStartTask={(t) => startTask({ epicaId: t.epicaId, task: t.task }, durByDiff(t.task))}
            onOpenTask={(tid) => { const tt = (allTasks || []).find(x => x.task.id === tid); if (tt) setEditTask({ epicaId: tt.epicaId, epicaName: tt.epicaName, color: tt.color, task: { ...tt.task } }) }}
            onOpenRoutine={setRoutinePopT}
            onNewTask={(epId, featId, iniId) => { const e = epicasList.find(x => x.id === epId) || epicasList[0]; const f = e && e.id === epId ? (e.features || []).find(x => x.id === featId) : undefined; const ini = f ? (f.iniciativas || []).find(x => x.id === iniId) : undefined; setEditTask({ creating: true, epicaId: e?.id || '', epicaName: e?.name || '', color: e?.color || '#b4653a', task: { id: uid(), t: '', status: 'Por hacer', due: '', note: '', plan: planDay, links: [], ...(f ? { featureId: f.id } : {}), ...(ini ? { iniciativaId: ini.id } : {}) } }) }}
            onWaiting={setWaitingT}
            onFollowUp={followUpWaitingT}
            waitingReady={waitingReadyRef.current}
            waitSince={waitSince}
          />
        ) : view === 'hoy' ? (
          /* ── HOY ──────────────────────────────────────────────────── */
          <div style={{ width: '100%', maxWidth: 1180, display: 'flex', flexDirection: 'column', gap: 20 }}>
           {fechasPronto.length > 0 && (
             <a href="/roadmap" title="Ver hitos y fechas límite en el Roadmap" style={{ alignSelf: 'flex-start', maxWidth: '100%', boxSizing: 'border-box', display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 8, rowGap: 4, minHeight: 36, padding: '6px 14px', borderRadius: 14, background: '#fff', border: `1px solid ${fechasPronto.some(f => f.dias < 0) ? '#e8cabf' : '#ece3d5'}`, fontSize: 13, color: '#4c4741', textDecoration: 'none' }}>
               <span style={{ color: '#8a4b28', fontWeight: 600, whiteSpace: 'nowrap' }}>⚑ Vence pronto:</span>
               {fechasClaveVisibles(fechasPronto, 3).map((f, k) => {
                 const tn = tonoFechaClave(f.dias)
                 return (
                   <Fragment key={f.kind + ':' + f.id}>
                     {k > 0 && <span style={{ color: '#d6ccbd' }}>·</span>}
                     <span title={`${f.ruta} · ${fmtDue(f.fecha)}`} style={{ display: 'inline-flex', alignItems: 'baseline', gap: 4, minWidth: 0, maxWidth: '100%' }}>
                       <span style={{ minWidth: 0, maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.titulo}</span>
                       <span style={{ flexShrink: 0, whiteSpace: 'nowrap', color: tn === 'vencido' ? '#8a3c2a' : tn === 'pronto' ? '#b4653a' : '#a49b90', fontWeight: tn === 'despues' ? 400 : 600 }}>({plazoFechaClave(f.dias).replace(/^vence /, '')})</span>
                     </span>
                   </Fragment>
                 )
               })}
               {fechasPronto.length > 3 && <span style={{ color: '#a49b90', whiteSpace: 'nowrap' }}>+{fechasPronto.length - 3} más</span>}
               <span style={{ color: '#a49b90' }}>↗</span>
             </a>
           )}
           <HoyAhora now={now} perdidos={ahoraHoy.perdidos} onReacomodar={() => armarT(today, { todo: true })}
             sesion={data.session ? { name: data.session.name, elapsed: sessElapsed, planned: data.session.dur || 0, paused: data.session.pausedAt != null, taskId: data.session.taskId, prior: data.session.taskId ? (priorByTask[data.session.taskId] || 0) : 0 } : null}
             ahora={ahoraHoy.ahora} siguiente={ahoraHoy.siguiente} proximos={ahoraHoy.proximos} lineas={presHoy.lineas} fueraPlan={ahoraHoy.fuera} manana={ahoraHoy.manana}
             onArmar={() => armarT(today)}
             onStartBloque={b => { const blk = (data.scheduled || []).find(x => x.id === b.id); if (blk) startScheduled(blk) }}
             onSaltar={b => dismissSched(b.id)}
             onPause={() => { if (data.session?.pausedAt != null) resumeSession(); else pauseSession() }}
             onFinish={done => finish(done)}
             onFoco={() => setFocusOpen(true)}
             onQuick={name => startGeneral(name)}
             onRegistrar={addWorkedActivity}
             onVerPlan={() => { setPlanDay(today); setView('plan') }}
             onPlanManana={() => { const d = addDaysISO(today, 1); setPlanDay(d); setView('plan'); if (!(data.scheduled || []).some(x => x.date === d)) armarT(d) }}
             onStartLinea={presStart} onOpenLinea={presOpen} />
           <div className="hoy-panels">
           {hoyPanel === 'tareas' ? (
             <div className="hoy-rail">
               <button onClick={() => setHoyPanel('resumen')} title="Ver el resumen del día en grande" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 8, width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8a4b28', cursor: 'pointer', flexShrink: 0 }}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></svg></button>
               <span className="hoy-rail-txt" onClick={() => setHoyPanel('resumen')} style={{ cursor: 'pointer' }}>Resumen del día</span>
               <button onClick={() => setHoyPanel('both')} title="Ver ambos paneles" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 8, width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b645b', cursor: 'pointer', flexShrink: 0 }}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="7" height="16" rx="1" /><rect x="14" y="4" width="7" height="16" rx="1" /></svg></button>
             </div>
           ) : (<section className="hoy-panel" style={{ flex: 1 }}>
             <div className="hoy-panel-head">
               <span style={{ fontFamily: SERIF, fontSize: 20, color: '#1c1a17', flex: 1 }}>Resumen del día</span>
               {hoyPanel === 'resumen'
                 ? <button onClick={() => setHoyPanel('both')} title="Ver ambos paneles" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 8, padding: '5px 12px', fontSize: 12.5, color: '#6b645b', cursor: 'pointer' }}>⤢ ver ambos</button>
                 : <>
                   <button onClick={() => setHoyPanel('resumen')} title="Maximizar el resumen" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 8, width: 30, height: 30, fontSize: 14, color: '#6b645b', cursor: 'pointer', lineHeight: 1 }}>⤢</button>
                   <button onClick={() => setHoyPanel('tareas')} title="Minimizar el resumen (ver solo tareas)" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 8, width: 30, height: 30, fontSize: 18, color: '#6b645b', cursor: 'pointer', lineHeight: 1 }}>–</button>
                 </>}
             </div>
            {/* Saludo, «lo más importante» y «lo siguiente» ya viven en Mi día (tus 3 y la agenda): aquí sólo
                queda lo que es de Tiempo — la meta de trabajo profundo y su racha. */}
            {isTodayView && (data.focusGoal ?? 0) > 0 && (
                <div style={{ ...card(24), background: 'linear-gradient(135deg,#faf7f1,#f4ece0)', gap: 16 }}>
                  {(() => {
                    const goal = data.focusGoal!, pct = Math.min(100, Math.round((dayWorkedLive / goal) * 100)), met = dayWorkedLive >= goal
                    // Racha de días CUMPLIENDO la meta (hasta hoy, o ayer si hoy aún no) + esta semana.
                    const workOn = (day: string) => (data.history || []).filter(h => h.date === day && h.area === 'trabajo').reduce((s, h) => s + h.dur, 0)
                    const t0 = iso(new Date())
                    let streak = 0
                    for (let k = workOn(t0) >= goal ? 0 : 1; k < 400; k++) { if (workOn(addDaysISO(t0, -k)) >= goal) streak++; else break }
                    let weekMet = 0, weekElapsed = 0
                    for (const d of weekOfISO(t0)) { if (d > t0) break; weekElapsed++; if (workOn(d) >= goal) weekMet++ }
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                          <span style={LBL}>meta de trabajo profundo</span>
                          <span style={{ fontSize: 13, fontWeight: 600, color: met ? '#4f6238' : '#8a4b28' }}>{met ? '✓ cumplida' : `${hm(dayWorkedLive)} / ${hm(goal)}`}</span>
                        </div>
                        <div style={{ height: 8, background: '#efe7d9', borderRadius: 999, overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', background: met ? 'linear-gradient(90deg,#6f8256,#8fae74)' : 'linear-gradient(90deg,#b4653a,#d98a55)', borderRadius: 999, transition: 'width .4s' }} />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                          {streak > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, fontWeight: 700, color: streak >= 5 ? '#b4653a' : '#8a4b28' }}>🔥 Racha {streak} {streak === 1 ? 'día' : 'días'}</span>}
                          <span style={{ fontSize: 12, color: '#8b8379' }}>Esta semana <b style={{ color: '#4f6238' }}>{weekMet}</b>/{weekElapsed} días cumplidos</span>
                        </div>
                        {!met && <span style={{ fontSize: 12.5, color: '#8b8379' }}>Te faltan {hm(goal - dayWorkedLive)} para tu meta de hoy.</span>}
                      </div>
                    )
                  })()}
                </div>
            )}
              {/* Tarjeta A — Tiempo útil */}
              <div style={card(26)}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <span style={LBL}>tiempo útil restante hoy</span>
                  <span className="t-hero" style={{ fontFamily: SERIF, fontSize: 84, lineHeight: .88, letterSpacing: '-.02em' }}>{V.freeLabel}</span>
                  <span style={{ fontSize: 15, lineHeight: 1.55, color: '#6b645b', maxWidth: 380 }}>{V.freeExplain}</span>
                  {V.committed > 0 && <span style={{ fontSize: 13.5, color: '#8a4b28', display: 'inline-flex', alignItems: 'center', gap: 6, background: '#f7ece2', border: '1px solid #ecd9cb', borderRadius: 999, padding: '5px 12px', alignSelf: 'flex-start' }}>De eso ya agendaste <b style={{ fontWeight: 600 }}>{V.committedLabel}</b> → quedan <b style={{ fontWeight: 600 }}>{V.freeUncommittedLabel}</b> sin comprometer.</span>}
                  {isTodayView && meetInfo.count > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, background: 'rgba(46,90,158,0.05)', border: '1px solid rgba(46,90,158,0.18)', borderRadius: 14, padding: '10px 13px' }}>
                      <span style={{ fontSize: 13, color: '#2E5A9E', fontWeight: 600 }}>🗓 {meetInfo.count} {meetInfo.count === 1 ? 'junta hoy' : 'juntas hoy'} · {hm(meetInfo.totalMin)} ocupadas</span>
                      {meetInfo.next && <span style={{ fontSize: 13.5, color: '#1c1a17' }}>Próxima: <b style={{ fontWeight: 600 }}>{meetInfo.next.name}</b> · {clock(meetInfo.next.start)} {meetInfo.next.start <= now ? '· en curso' : `· en ${hm(meetInfo.next.start - now)}`}</span>}
                      {meetInfo.conflicts.map((c, i) => <span key={i} style={{ fontSize: 12.5, color: '#8a3c2a' }}>⚠ <b style={{ fontWeight: 600 }}>{c.meet}</b> se encima con {c.block}.</span>)}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <span style={LBL}>tu energía por hora</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {V.energyLearnAvail && (
                        <div style={{ display: 'flex', gap: 2, background: '#e7dfd2', padding: 2, borderRadius: 999 }}>
                          {([['learned', 'Aprendida'], ['typical', 'Típica']] as const).map(([k, lbl]) => { const on = (k === 'learned') === energyLearned; return (
                            <button key={k} onClick={() => setEnergyLearned(k === 'learned')} style={{ border: 'none', cursor: 'pointer', padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600, background: on ? '#faf7f1' : 'transparent', color: on ? '#1c1a17' : '#8b8379' }}>{lbl}</button>
                          ) })}
                        </div>
                      )}
                      <span style={{ fontSize: 12, color: '#8a4b28', fontWeight: 600 }}>ahora ~{V.energyNow}%</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 54 }}>
                    {V.energy.map((e, i) => <div key={i} title={e.title} style={{ flex: 1, height: `${e.h}%`, background: e.bg, borderRadius: '4px 4px 2px 2px', minHeight: 4, outline: e.cur ? '2px solid #b4653a' : 'none', outlineOffset: 1 }} />)}
                  </div>
                  <div style={{ display: 'flex', gap: 4, height: 8 }}>
                    {V.energy.map((e, i) => <div key={i} style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>{e.worked && <span style={{ width: 5, height: 5, borderRadius: 999, background: '#6f8256', display: 'block' }} />}</div>)}
                  </div>
                  <div style={{ display: 'flex', gap: 4, fontSize: 9.5, color: '#a49b90', fontVariantNumeric: 'tabular-nums' }}>
                    {V.energy.map((_, i) => <span key={i} className={(7 + i) % 3 === 1 ? undefined : 'nrg-lbl-min'} style={{ flex: 1, textAlign: 'center' }}>{String(7 + i).padStart(2, '0')}</span>)}
                  </div>
                  <span style={{ fontSize: 13, color: '#8b8379', lineHeight: 1.5 }}>{V.energyNote} <span style={{ color: '#6f8256' }}>● marca las horas en que trabajaste hoy</span></span>
                  {V.energyPeakLabel && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 6, borderRadius: 999, padding: '5px 12px', background: '#f5ece2', border: '1px solid #e6cfa4', fontSize: 12.5, fontWeight: 600, color: '#8a4b28' }}>⚡ {V.energyPeakSoon ? 'Estás en tu mejor ventana' : `Tu mejor hora hoy: ${V.energyPeakLabel}`} — agenda ahí lo difícil</span>}
                  <span style={{ fontSize: 12, color: '#a49b90', lineHeight: 1.45 }}>{V.energyLearnedActive
                    ? <><b style={{ fontWeight: 600 }}>Aprendida de tus horas</b>: pondera cuándo sueles trabajar de verdad (área Trabajo del historial), mezclado con una curva típica; cuanto más historial, más se ajusta a ti.</>
                    : <>Es una <b style={{ fontWeight: 600 }}>curva típica</b> del día (mañana alta, bajón post-comida, segunda ventana en la tarde), igual para todos.{V.energyLearnAvail ? ' Cambia a “Aprendida” para usar tus horas reales.' : ' Aprenderá de ti cuando acumules historial de trabajo.'}</>}</span>
                </div>
                <div style={{ borderTop: '1px solid #eee6da', paddingTop: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <Row label="Ventana continua sin interrupciones" value={V.windowLabel} />
                  <Row label="Hora de dormir" value={V.bedLabel} />
                  <Row label={`Planeado ${dayLabel} · estimado`} value={plannedDay.min ? '~' + hm(plannedDay.min) : '—'} />
                  <Row label={`Trabajo registrado ${dayLabel}`} value={dayWorkedLive ? hm(dayWorkedLive) : '—'} />
                  {plannedDay.min > 0 && (() => {
                    const pct = Math.min(100, Math.round((dayWorkedLive / plannedDay.min) * 100)); const over = dayWorkedLive > plannedDay.min
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div style={{ height: 6, background: '#eee6da', borderRadius: 999, overflow: 'hidden' }}>
                          <div style={{ width: `${Math.min(100, pct)}%`, height: '100%', background: over ? '#8a4b28' : '#6f8256', borderRadius: 999 }} />
                        </div>
                        <span style={{ fontSize: 12.5, color: '#8b8379' }}>{over ? `Llevas ${hm(dayWorkedLive)} · te pasaste ${hm(dayWorkedLive - plannedDay.min)} de lo planeado` : `Llevas ${hm(dayWorkedLive)} de ~${hm(plannedDay.min)} planeadas · ${pct}%`}</span>
                      </div>
                    )
                  })()}
                </div>
                {V.routineNext.length > 0 && (
                  <div style={{ borderTop: '1px solid #eee6da', paddingTop: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <span style={LBL}>cuánto falta para tu rutina</span>
                    {V.routineNext.map((r, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, opacity: r.past ? 0.5 : 1 }}>
                        <span style={{ width: 8, height: 8, borderRadius: 999, background: r.dot, display: 'block', flexShrink: 0 }} />
                        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
                        <span style={{ color: '#a49b90', flexShrink: 0 }}>{r.dur}</span>
                        <span style={{ color: '#a49b90', fontVariantNumeric: 'tabular-nums', width: 46, textAlign: 'right', flexShrink: 0 }}>{r.at}</span>
                        <span style={{ fontWeight: 600, color: r.when === 'en curso' ? '#8a4b28' : '#6b645b', width: 82, textAlign: 'right', flexShrink: 0 }}>{r.when}</span>
                      </div>
                    ))}
                  </div>
                )}
                {(dayLog.length > 0 || epicDoneToday.length > 0 || daySubtasksDone.length > 0) && (
                  <div style={{ borderTop: '1px solid #eee6da', paddingTop: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <span style={LBL}>lo que hiciste {dayLabel}</span>
                    {daySubtasksDone.map(st => (
                      <div key={'st' + st.key} className="t-dayrow" style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
                        <span style={{ color: '#2E6E6E', flexShrink: 0, fontSize: 13 }}>✓</span>
                        <span className="t-dayrow-name" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{st.sub} <span style={{ color: '#a49b90', fontSize: 12 }}>· subtarea de {st.taskName}</span></span>
                        <span style={{ color: '#a49b90', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{clock(st.at)}</span>
                        <span style={{ fontWeight: 600, color: '#2E6E6E', width: 62, textAlign: 'right', fontSize: 12.5, flexShrink: 0 }}>subtarea ✓</span>
                      </div>
                    ))}
                    {[...dayLog].reverse().map(l => (
                      <div key={l.idx} onClick={() => setHistIdx(l.idx)} title="Editar registro" className="t-dayrow" style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, cursor: 'pointer' }}>
                        <span style={{ width: 8, height: 8, borderRadius: 999, background: l.dot, display: 'block', flexShrink: 0 }} />
                        <span className="t-dayrow-name" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.name}</span>
                        <span style={{ color: '#a49b90', flexShrink: 0 }}>{l.dur}</span>
                        {l.taskId && <button onClick={e => { e.stopPropagation(); viewLog(data.history[l.idx], l.idx) }} title="Ver la tarea completa" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '3px 10px', fontSize: 11.5, color: '#6b645b', cursor: 'pointer', flexShrink: 0 }}>Ver</button>}
                        {l.taskId && isTodayView && (visibleTaskIds.has(l.taskId)
                          ? (data.backToTasks || []).includes(`${today}·${l.taskId}`) && <button onClick={e => { e.stopPropagation(); removeBackToTasks(l.taskId!) }} title="Quitarla de tus tareas del día" style={{ border: '1px solid #e6cfa4', background: '#f7ece2', borderRadius: 999, padding: '3px 9px', fontSize: 11.5, color: '#8a4b28', cursor: 'pointer', flexShrink: 0 }}>✕tarea</button>
                          : <button onClick={e => { e.stopPropagation(); sendBackToTasks(l.taskId!) }} title="Devolverla a tus tareas del día" style={{ border: '1px solid #cfe0c4', background: '#eef1e7', borderRadius: 999, padding: '3px 9px', fontSize: 11.5, color: '#4f6238', cursor: 'pointer', flexShrink: 0 }}>↩</button>)}
                        <button onClick={e => { e.stopPropagation(); resumeActivity(data.history[l.idx]) }} title="Volver a trabajar en esto ahora (se acumula)" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '3px 9px', fontSize: 11.5, color: '#8a4b28', cursor: 'pointer', flexShrink: 0 }}>↻</button>
                        <span style={{ fontWeight: 600, color: l.done ? '#4f6238' : '#8a4b28', width: 62, textAlign: 'right', fontSize: 12.5, flexShrink: 0 }}>{l.done ? 'hecho ✓' : 'trabajado'}</span>
                      </div>
                    ))}
                    {epicDoneToday.map(t => (
                      <div key={'epc' + t.task.id} className="t-dayrow" style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
                        <span style={{ width: 8, height: 8, borderRadius: 999, background: t.color, display: 'block', flexShrink: 0 }} />
                        <span className="t-dayrow-name" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.task.t || 'Tarea'}</span>
                        <span style={{ fontSize: 11, color: '#c2b9ab', flexShrink: 0 }}>en Épicas</span>
                        <button onClick={() => setEditTask({ epicaId: t.epicaId, epicaName: t.epicaName, color: t.color, task: { ...t.task } })} title="Ver la tarea completa" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '3px 10px', fontSize: 11.5, color: '#6b645b', cursor: 'pointer', flexShrink: 0 }}>Ver</button>
                        <span style={{ fontWeight: 600, color: '#4f6238', width: 62, textAlign: 'right', fontSize: 12.5, flexShrink: 0 }}>hecho ✓</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {/* Resumen: planeado vs real + cómo está planeado el día */}
              {(() => {
                const pf = (data.scheduled || []).filter(s => (s.date || today) === taskDay).slice().sort((a, b) => a.start - b.start)
                const sched = pf.reduce((a, s) => a + s.dur, 0)
                const est = plannedDay.min, real = dayWorkedMin
                const base = est || sched                 // barra planeado→real
                const pct = base ? Math.min(100, Math.round((real / base) * 100)) : 0
                const over = base > 0 && real > base
                return (
                  <div className="t-card" style={{ ...card(14), padding: 24 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                      <span style={LBL}>planeado vs real · {dayLabel}</span>
                      <button onClick={() => { setPlanDay(taskDay); setView('plan') }} style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '5px 12px', fontSize: 12.5, color: '#8a4b28', cursor: 'pointer' }}>Abrir Planificador →</button>
                    </div>
                    {/* Números grandes: planeado (estimado de tus tareas) y trabajado */}
                    <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ fontFamily: SERIF, fontSize: 34, lineHeight: 1 }}>{est ? '~' + hm(est) : '—'}</span>
                        <span style={{ fontSize: 12.5, color: '#a49b90' }}>planeadas · {plannedDay.count} {plannedDay.count === 1 ? 'tarea' : 'tareas'}</span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ fontFamily: SERIF, fontSize: 34, lineHeight: 1, color: '#6f8256' }}>{real ? hm(real) : '0m'}</span>
                        <span style={{ fontSize: 12.5, color: '#a49b90' }}>trabajadas (real)</span>
                      </div>
                      {sched > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontFamily: SERIF, fontSize: 34, lineHeight: 1, color: '#c2933a' }}>{hm(sched)}</span>
                          <span style={{ fontSize: 12.5, color: '#a49b90' }}>agendadas</span>
                        </div>
                      )}
                    </div>
                    {base > 0 && (<>
                      <div style={{ height: 8, background: '#eee6da', borderRadius: 999, overflow: 'hidden' }}>
                        <div style={{ width: `${Math.min(100, pct)}%`, height: '100%', background: over ? '#8a4b28' : '#6f8256', borderRadius: 999 }} />
                      </div>
                      <span style={{ fontSize: 13, color: '#6b645b' }}>{over ? `Te pasaste ${hm(real - base)} de lo planeado.` : `Llevas ${hm(real)} de ~${hm(base)} planeadas · ${pct}%.`}</span>
                    </>)}
                    {/* Agenda del Planificador (si la hay) */}
                    {pf.length ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 2, borderTop: '1px solid #eee6da', paddingTop: 12 }}>
                        <span style={{ fontSize: 12.5, color: '#a49b90', marginBottom: 4 }}>agenda del día · de {clock(pf[0].start)} a {clock(pf[pf.length - 1].start + pf[pf.length - 1].dur)}</span>
                        {pf.map(s => (
                          <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderBottom: '1px solid #f2ece0' }}>
                            <span style={{ fontSize: 12.5, color: '#8b8379', width: 92, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{clock(s.start)}–{clock(s.start + s.dur)}</span>
                            <span style={{ width: 7, height: 7, borderRadius: 999, background: AREAS[s.area]?.color || '#c2933a', flexShrink: 0 }} />
                            <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: '#4c4741', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
                            <span style={{ fontSize: 12.5, color: '#a49b90', flexShrink: 0 }}>{hm(s.dur)}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span style={{ fontSize: 13, color: '#a49b90', lineHeight: 1.5 }}>{est > 0 ? `Tienes ${plannedDay.count} ${plannedDay.count === 1 ? 'tarea planeada' : 'tareas planeadas'} (~${hm(est)}). Ábrelas en el Planificador para acomodarlas por hora.` : `Aún no planeas ${dayLabel}. Planea tareas en Épicas o agrégalas en el Planificador.`}</span>
                    )}
                  </div>
                )
              })()}
            </section>)}
            {hoyPanel === 'resumen' ? (
              <div className="hoy-rail">
                <button onClick={() => setHoyPanel('tareas')} title="Ver tareas y agenda en grande" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 8, width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8a4b28', cursor: 'pointer', flexShrink: 0 }}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></svg></button>
                <span className="hoy-rail-txt" onClick={() => setHoyPanel('tareas')} style={{ cursor: 'pointer' }}>Tareas y agenda</span>
                <button onClick={() => setHoyPanel('both')} title="Ver ambos paneles" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 8, width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b645b', cursor: 'pointer', flexShrink: 0 }}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="7" height="16" rx="1" /><rect x="14" y="4" width="7" height="16" rx="1" /></svg></button>
              </div>
            ) : (<section className="hoy-panel" style={{ flex: hoyPanel === 'tareas' ? 1 : 1.15 }}>
              <div className="hoy-panel-head">
                <span style={{ fontFamily: SERIF, fontSize: 20, color: '#1c1a17', flex: 1 }}>Tareas y agenda</span>
                {hoyPanel === 'tareas'
                  ? <button onClick={() => setHoyPanel('both')} title="Ver ambos paneles" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 8, padding: '5px 12px', fontSize: 12.5, color: '#6b645b', cursor: 'pointer' }}>⤢ ver ambos</button>
                  : <>
                    <button onClick={() => setHoyPanel('tareas')} title="Maximizar tareas y agenda" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 8, width: 30, height: 30, fontSize: 14, color: '#6b645b', cursor: 'pointer', lineHeight: 1 }}>⤢</button>
                    <button onClick={() => setHoyPanel('resumen')} title="Minimizar tareas (ver solo resumen)" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 8, width: 30, height: 30, fontSize: 18, color: '#6b645b', cursor: 'pointer', lineHeight: 1 }}>–</button>
                  </>}
              </div>

              {/* Tarjeta B — workspace: elige qué vas a hacer */}
              <div style={card(24)}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <span style={LBL}>¿qué vas a hacer?</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {ACTIVITIES.map(a => {
                      const on = a.id === act
                      return <div key={a.id} onClick={() => { setAct(a.id); if (a.id !== 'Trabajo profundo') setSelTaskId(null); if (a.id !== 'Reuniones') setSelMeetingId(null) }} style={{ fontSize: 14, padding: '9px 16px', borderRadius: 999, cursor: 'pointer', border: `1px solid ${on ? '#1c1a17' : '#ddd4c6'}`, background: on ? '#1c1a17' : 'transparent', color: on ? '#faf7f1' : '#6b645b' }}>{a.id}</div>
                    })}
                  </div>
                </div>

                  {tasksError && <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: '#f6e3dd', border: '1px solid #e8cabf', borderRadius: 14, padding: '10px 14px', fontSize: 13, color: '#8a3c2a' }}>No se pudieron cargar las tareas.<button onClick={refreshTasks} style={{ border: '1px solid #e8cabf', background: '#faf7f1', borderRadius: 999, padding: '5px 12px', fontSize: 12.5, color: '#8a3c2a', cursor: 'pointer' }}>Reintentar</button></div>}

                  {act === 'Trabajo profundo' && <>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                      <BreakButton onStart={startBreak} />
                    </div>
                    {!data.session && (workTasks || []).some(x => x.task.status !== 'Terminada') && (
                      <button onClick={pickNextTiempo} title="Elige la mejor tarea de hoy y arranca el cronómetro" style={{ alignSelf: 'flex-start', border: 'none', background: 'linear-gradient(135deg,#3E8E8E,#2E6E6E)', color: '#fff', borderRadius: 999, padding: '9px 16px', fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>⚡ ¿Qué ahora?</button>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ fontSize: 13.5, color: '#6b645b', textTransform: 'capitalize' }}>{taskDay === today ? 'Tareas de hoy' : `Tareas · ${longDayOf(taskDay)}`}</span>
                        {taskDay !== today && <button onClick={() => setTaskDay(today)} style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '4px 12px', fontSize: 12, color: '#8a4b28', cursor: 'pointer' }}>Hoy</button>}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <button onClick={() => setTaskDay(addDaysISO(taskDay, -7))} title="Semana anterior" style={{ width: 28, height: 40, border: '1px solid #e2d9cb', background: 'transparent', borderRadius: 10, color: '#a49b90', cursor: 'pointer' }}>‹</button>
                        {weekOfISO(taskDay).map(d => { const sel = d === taskDay, isT = d === today; return (
                          <button key={d} onClick={() => setTaskDay(d)} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: '6px 0', borderRadius: 10, border: `1px solid ${sel ? '#b4653a' : 'transparent'}`, background: sel ? '#b4653a' : isT ? '#f3ece1' : 'transparent', color: sel ? '#faf7f1' : '#6b645b', cursor: 'pointer' }}>
                            <span style={{ fontSize: 10, opacity: .8 }}>{dowLetterOf(d)}</span>
                            <span style={{ fontSize: 15, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{Number(d.slice(8))}</span>
                          </button>
                        ) })}
                        <button onClick={() => setTaskDay(addDaysISO(taskDay, 7))} title="Semana siguiente" style={{ width: 28, height: 40, border: '1px solid #e2d9cb', background: 'transparent', borderRadius: 10, color: '#a49b90', cursor: 'pointer' }}>›</button>
                      </div>
                    </div>
                    {weekRoutines.list.length > 0 && (
                      <Collapsible title="rutinas diarias" count={`${weekRoutines.list.reduce((s, r) => s + r.done, 0)}/${weekRoutines.list.length * 7}`} defaultOpen={true}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          {weekRoutines.list.map(r => { const nc = r.done >= 5 ? '#4f6238' : r.done > 0 ? '#8a4b28' : '#a49b90'; return (
                            <div key={r.epicaId + r.rIdx} style={{ border: '1px solid #eee6da', borderRadius: 14, padding: '11px 13px', display: 'flex', flexDirection: 'column', gap: 9, background: '#fff' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span style={{ width: 8, height: 8, borderRadius: 999, background: r.color, display: 'block', flexShrink: 0 }} />
                                <span style={{ flex: 1, minWidth: 0, fontSize: 14.5, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#1c1a17' }}>{r.name}</span>
                                <span style={{ fontSize: 12.5, color: '#a49b90', flexShrink: 0 }}>{r.epicaName}</span>
                                <span style={{ fontSize: 12, fontWeight: 800, color: nc, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{r.done}/7</span>
                              </div>
                              <div style={{ display: 'flex', gap: 5 }}>
                                {weekRoutines.dates.map((d, di) => { const on = r.week[di]; const isToday = d === today; return (
                                  <button key={di} onClick={() => toggleRoutineDay(r.epicaId, r.rIdx, weekRoutines.monday, di)} title={`${['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][di]} ${Number(d.slice(8))}${on ? ' · hecha' : ''}`} style={{ flex: 1, minWidth: 0, height: 42, borderRadius: 9, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1, border: isToday ? '1.5px solid #c2933a' : '1px solid transparent', background: on ? r.color : '#f2ece0', color: on ? '#fff' : '#a49b90' }}>
                                    <span style={{ fontSize: 11, fontWeight: 700 }}>{['L', 'M', 'X', 'J', 'V', 'S', 'D'][di]}</span>
                                    <span style={{ fontSize: 11, opacity: .85, fontVariantNumeric: 'tabular-nums' }}>{Number(d.slice(8))}</span>
                                  </button>
                                ) })}
                              </div>
                              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                                {(() => { const doneToday = r.week[dayIdxMon(taskDay)]; return (
                                  <button onClick={() => toggleRoutineDay(r.epicaId, r.rIdx, weekRoutines.monday, dayIdxMon(taskDay))} title={doneToday ? 'Marcada hecha hoy · clic para deshacer' : 'Marcar hecha hoy'} style={{ border: 'none', background: doneToday ? '#6f8256' : '#1c1a17', color: '#faf7f1', borderRadius: 999, padding: '6px 14px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>{doneToday ? '✓ Hecha hoy' : '✓ Terminada'}</button>
                                ) })()}
                                <button onClick={() => startRoutine(r.name, r.epicaId, r.rIdx)} title="Empezar ahora (al terminar, elige “✓ y hecha” para marcarla)" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '6px 13px', fontSize: 12.5, color: '#8a4b28', cursor: 'pointer' }}>▶ Empezar</button>
                                <button onClick={() => scheduleRoutineAt(r.name)} title="Agendar a una hora del día" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '6px 13px', fontSize: 12.5, color: '#8a4b28', cursor: 'pointer' }}>⏰ Agendar</button>
                              </div>
                            </div>
                          ) })}
                        </div>
                      </Collapsible>
                    )}
                    <FilterBar epicas={todayEpicas} filters={filters} setFilters={setFilters} sortBy={sortBy} setSortBy={setSortBy} />
                    {(() => {
                      const dayMeetings = meetings.filter(m => m.date === taskDay).sort((a, b) => a.start - b.start)
                      if (!isTodayView && dayMeetings.length === 0) return null
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, borderTop: '1px solid #eee6da', paddingTop: 10 }}>
                          <span style={{ ...LBL, letterSpacing: '.1em' }}>reuniones {isTodayView ? 'de hoy' : `· ${longDayOf(taskDay)}`} · de tu calendario 🗓</span>
                          {dayMeetings.length === 0 && <span style={{ fontSize: 13, color: '#a49b90', padding: '2px 0' }}>No hay juntas en tu calendario para {dayLabel}.</span>}
                          {dayMeetings.map(m => (
                            <div key={m.id} onClick={() => setMeetView(m)} title="Ver detalle de la junta" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 11px', borderRadius: 12, cursor: 'pointer', background: 'rgba(46,90,158,0.06)', border: '1px solid rgba(46,90,158,0.18)' }}>
                              <span style={{ fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase', color: '#2E5A9E', fontWeight: 700, border: '1px solid rgba(46,90,158,0.3)', borderRadius: 999, padding: '2px 8px', flexShrink: 0 }}>🗓 junta</span>
                              <span style={{ fontSize: 13, color: '#6b6f7a', width: 96, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{clock(m.start)}–{clock(m.start + m.dur)}</span>
                              <span style={{ flex: 1, minWidth: 0, fontSize: 15, color: '#1c1a17', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</span>
                              <span style={{ fontSize: 13, color: '#a49b90', flexShrink: 0 }}>{hm(m.dur)}</span>
                              {isTodayView && <button onClick={e => { e.stopPropagation(); beginSession({ name: m.name, area: 'personas', start: Math.round(now), dur: m.dur }) }} title="Empezar ahora con su duración" style={{ border: '1px solid rgba(46,90,158,0.3)', background: '#fff', borderRadius: 999, padding: '5px 11px', fontSize: 12.5, color: '#2E5A9E', cursor: 'pointer', flexShrink: 0 }}>▶</button>}
                            </div>
                          ))}
                        </div>
                      )
                    })()}
                    {V.nextGapLabel && <div style={{ fontSize: 12.5, color: '#6f8256', display: 'flex', alignItems: 'center', gap: 6 }}>🕓 Próximo hueco libre: <b style={{ fontWeight: 600 }}>{V.nextGapLabel}</b>. Arrastra una tarea a la cinta de abajo o usa ⏰ para agendarla.</div>}
                    <TaskPicker tasks={workTasks} epicas={epicasList} rank={manualRank} stale={staleByTask} selId={selTaskId} draggable={sortBy === 'manual'} onReorder={reorderTasks} onQuick={t => startTask({ epicaId: t.epicaId, task: t.task }, 0)} onSchedule={t => scheduleTaskAt(t.task.id!)} onRemove={removeFromDayList} onPick={t => { setSelTaskId(t.task.id!); setSelMeetingId(null); setDur(durByDiff(t.task)); setCostOpen(true) }} onEdit={t => setEditTask({ epicaId: t.epicaId, epicaName: t.epicaName, color: t.color, task: { ...t.task } })} />
                    {/* "🔔 Por revisar · en espera": tareas que esperas (no se trabajan, solo se checan). */}
                    {waitTasks.length > 0 && (
                      <div style={{ marginTop: 2, display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '2px 0' }}>
                          <span style={{ ...LBL, letterSpacing: '.1em', color: '#8a4b28' }}>🔔 por revisar · en espera</span>
                          <span style={{ fontSize: 12, color: '#a49b90' }}>{waitTasks.length} · no las trabajas, solo checa si ya llegó</span>
                        </div>
                        {waitTasks.map(tt => {
                          const wm = waitMetaT(tt.task.waitingFor)
                          const open = waitPickId === tt.task.id
                          const age = waitAgeDays(tt.task.waitingSince || (tt.task.id ? waitSince[tt.task.id] : undefined), iso(new Date()))
                          const nudge = age != null && age >= WAIT_NUDGE_DAYS
                          const ageLbl = waitAgeLabel(age)
                          return (
                            <div key={tt.task.id} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 6, padding: '9px 12px', borderRadius: 12, border: `1px solid ${nudge ? '#e0b09a' : '#ecd9b8'}`, borderLeft: `3px solid ${nudge ? '#b0522e' : '#c2933a'}`, background: nudge ? '#f6e3da' : '#f8efdc' }}>
                              {/* Título en su propia línea con todo el ancho — si compite con los botones
                                  de abajo en una sola fila, en columnas angostas casi no le queda espacio. */}
                              <span onClick={() => setEditTask({ epicaId: tt.epicaId, epicaName: tt.epicaName, color: tt.color, task: { ...tt.task } })} title="Ver / trabajar la tarea" style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer' }}>
                                <span style={{ flexShrink: 0, fontSize: 15, lineHeight: 1 }}>{wm.icon}</span>
                                <span style={{ flex: 1, minWidth: 0, fontSize: 14.5, fontWeight: 500, color: '#1c1a17', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tt.task.t || 'Sin título'}</span>
                              </span>
                              <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <Tag c={tt.color} bg={tt.color + '22'}>{tt.epicaName}</Tag>
                                {tt.task.waitingFor && <span style={{ fontSize: 12, fontWeight: 600, color: '#8a4b28' }}>esperas {wm.label.toLowerCase()}</span>}
                                {ageLbl && <span title="Tiempo que llevas esperando" style={{ fontSize: 11.5, fontWeight: 700, color: nudge ? '#b0522e' : '#a49b90' }}>· {ageLbl}</span>}
                                <span style={{ flex: 1 }} />
                                {nudge && <button onClick={() => followUpWaitingT(tt)} title="Llevas mucho esperando: tráela a hoy para darle seguimiento" style={{ flexShrink: 0, cursor: 'pointer', border: '1px solid rgba(176,82,46,0.5)', background: 'rgba(176,82,46,0.10)', color: '#b0522e', borderRadius: 999, padding: '5px 10px', fontSize: 11.5, fontWeight: 800 }}>📌 Seguir</button>}
                                <button onClick={() => setWaitPickId(open ? null : tt.task.id!)} title="Cambiar qué esperas o quitar la espera" style={{ flexShrink: 0, border: '1px solid #e2b877', background: open ? '#f3e2c2' : '#fff', borderRadius: 999, padding: '5px 11px', fontSize: 12.5, fontWeight: 600, color: '#8a4b28', cursor: 'pointer' }}>{tt.task.waitingFor ? `${wm.icon} ${wm.label}` : 'En espera'} ▾</button>
                              </span>
                              {open && (
                                <div style={{ position: 'absolute', top: 'calc(100% - 2px)', right: 8, zIndex: 30, display: 'flex', flexWrap: 'wrap', gap: 5, width: 212, padding: 9, background: '#fff', border: '1px solid #e2d9cb', borderRadius: 12, boxShadow: '0 18px 34px -18px rgba(28,26,23,0.5)' }}>
                                  <span style={{ flexBasis: '100%', fontSize: 10, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#a49b90' }}>¿Qué esperas?</span>
                                  {WAIT_REASONS_SIMPLE.map(([val, ic, lbl]) => { const sel = tt.task.waitingFor === val; return (
                                    <button key={val} onClick={() => { setWaitingT(tt, val); setWaitPickId(null) }} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 9px', fontSize: 12, fontWeight: 600, border: sel ? 'none' : '1px solid #e2d9cb', background: sel ? '#c2933a' : '#fff', color: sel ? '#fff' : '#1c1a17' }}>{ic} {lbl}</button>
                                  )})}
                                  <button onClick={() => { setWaitingT(tt, null); setWaitPickId(null) }} style={{ flexBasis: '100%', marginTop: 2, cursor: 'pointer', borderRadius: 8, padding: '6px 9px', fontSize: 12, fontWeight: 700, border: 'none', background: '#2E6E6E', color: '#fff' }}>✓ Ya llegó · quitar espera</button>
                                  {!waitingReadyRef.current && <span style={{ flexBasis: '100%', fontSize: 9.5, color: '#b0522e' }}>Corre sql/epicas-11-waiting-for.sql para guardar qué esperas.</span>}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                    <div onClick={() => { const e = epicasList.find(x => x.id === filters.epica) || epicasList[0]; setEditTask({ creating: true, epicaId: e?.id || '', epicaName: e?.name || '', color: e?.color || '#b4653a', task: { id: uid(), t: '', status: 'Por hacer', due: '', note: '', plan: taskDay, links: [] } }) }} style={{ alignSelf: 'flex-start', border: '1px dashed #ccc2b2', borderRadius: 999, padding: '10px 18px', fontSize: 14, color: '#6b645b', cursor: 'pointer' }}>+ Nueva tarea{filters.epica ? ` en ${todayEpicas.find(e => e.id === filters.epica)?.name || ''}` : ''}</div>
                  </>}
                  {act === 'Reuniones' && <MeetingsList meetings={meetings.filter(m => m.date === taskDay)} selId={selMeetingId} onPick={m => { setSelMeetingId(m.id); setSelTaskId(null); setDur(m.dur); setCostOpen(true) }} epicas={epicasList} onAddEpica={meetingToEpica} />}
                  {(act === 'Trámites' || act === 'Aprendizaje') && <div onClick={() => { setSelTaskId(null); setSelMeetingId(null); setCostOpen(true) }} style={{ alignSelf: 'flex-start', background: '#1c1a17', color: '#faf7f1', borderRadius: 999, padding: '10px 18px', fontSize: 14, fontWeight: 500, cursor: 'pointer' }}>Ver costo y empezar {act} →</div>}
                  {act === 'Trabajo profundo' && <div onClick={() => { setSelTaskId(null); setSelMeetingId(null); setCostOpen(true) }} style={{ alignSelf: 'flex-start', fontSize: 13, color: '#8a4b28', cursor: 'pointer', borderBottom: '1px solid #ddd4c6' }}>o empezar un bloque de foco sin tarea →</div>}

                  {/* Desplegable "ya trabajadas hoy" — cerrado por defecto, bajo las tareas del día */}
                  {act === 'Trabajo profundo' && (dayLog.length + epicDoneToday.length + daySubtasksDone.length) > 0 && (() => {
                    const wc = dayLog.length + epicDoneToday.length + daySubtasksDone.length
                    const fn = dayLog.filter(l => isTodayView && l.startMin > now && !l.done).length
                    return (
                      <div style={{ borderTop: '1px solid #eee6da', paddingTop: 12, marginTop: 2 }}>
                        <button onClick={() => setWorkedOpen(o => !o)} style={{ display: 'flex', alignItems: 'center', gap: 8, border: 'none', background: 'transparent', cursor: 'pointer', width: '100%', textAlign: 'left', padding: 0 }}>
                          <span style={{ display: 'inline-block', transform: workedOpen ? 'rotate(90deg)' : 'none', transition: 'transform .15s', color: '#a49b90', fontSize: 12 }}>▸</span>
                          <span style={{ ...LBL }}>ya trabajadas{isTodayView ? ' hoy' : ''}</span>
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#8a4b28', background: '#f5ece2', borderRadius: 999, padding: '2px 9px' }}>{wc}</span>
                          {fn > 0 && <span style={{ fontSize: 11.5, fontWeight: 600, color: '#8a3c2a', background: '#f6e3dd', border: '1px solid #e8cabf', borderRadius: 999, padding: '2px 8px' }}>⚠ {fn} con hora futura</span>}
                          <span style={{ flex: 1 }} />
                          <span style={{ fontSize: 12.5, color: '#a49b90' }}>{workedOpen ? 'ocultar' : 'ver'}</span>
                        </button>
                        {workedOpen && (
                          <div style={{ marginTop: 8 }}>
                            <WorkedTable rows={diaRows} compact />
                          </div>
                        )}
                      </div>
                    )
                  })()}
              </div>
            </section>)}
           </div>

            {/* Tarjeta C — el resto del día (siempre visible, fuera de los paneles) */}
            <div className="t-card" style={card(22)}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 10 }}>
                <span style={LBL}>el día{!isTodayView ? ` · ${longDayOf(taskDay)}` : ''}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {!isTodayView && <button onClick={() => setTaskDay(today)} style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '5px 12px', fontSize: 12.5, color: '#8a4b28', cursor: 'pointer' }}>Hoy</button>}
                  <span style={{ fontSize: 13, color: '#a49b90' }}>de {isTodayView ? V.barStartLabel : WEEK.winStartLabel} a {isTodayView ? V.scaleEndLabel : WEEK.winEndLabel}</span>
                  <button onClick={addWorkedActivity} title="Registrar una actividad ya hecha (se abre para editar hora, duración y demás)" style={{ border: '1px solid #d9b48a', background: '#f7ece2', borderRadius: 999, padding: '5px 12px', fontSize: 12.5, color: '#8a4b28', cursor: 'pointer', fontWeight: 500 }}>+ Nueva actividad</button>
                  {isTodayView && <button onClick={() => addActivityAt(nextChainStart())} title="Agendar algo a una hora futura" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '5px 12px', fontSize: 12.5, color: '#8a4b28', cursor: 'pointer' }}>+ Agendar</button>}
                </div>
              </div>
              {isTodayView ? (<>
                <div style={{ position: 'relative', paddingTop: 20 }}>
                  <div onDoubleClick={e => { const r = e.currentTarget.getBoundingClientRect(); const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); addActivityAt(Math.round((V.barStart + frac * (V.scaleEnd - V.barStart)) / 15) * 15) }} onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' }} onDrop={e => { e.preventDefault(); const id = e.dataTransfer.getData('text/taskid'); if (!id) return; const r = e.currentTarget.getBoundingClientRect(); const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); setSchedulePreset(id); setScheduleAt(Math.min(1425, Math.round((V.barStart + frac * (V.scaleEnd - V.barStart)) / 15) * 15)) }} title="Doble clic para agendar aquí · o arrastra una tarea a este punto" style={{ display: 'flex', height: 56, gap: 2, alignItems: 'stretch' }}>
                    {V.segs.map((s, i) => {
                      const past = s.e <= now && s.kind !== 'done' && s.kind !== 'sim'
                      const showLabel = s.w > 6.5 && s.kind !== 'free'
                      return (
                        <div key={i} onClick={() => setBarPick(s.label)} title={s.label} style={{ width: `${s.w}%`, background: s.bg, borderRadius: 6, minWidth: 2, cursor: 'pointer', display: 'flex', alignItems: 'center', overflow: 'hidden', opacity: past ? 0.55 : 1, outline: s.kind === 'sched' ? '1.5px dashed rgba(255,255,255,.55)' : 'none', outlineOffset: -3 }}>
                          {showLabel && <span style={{ fontSize: 11, fontWeight: 600, color: textOn(s.bg), padding: '0 8px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.15 }}>{s.name}{s.w > 13 ? ` · ${hm(s.e - s.s)}` : ''}</span>}
                        </div>
                      )
                    })}
                  </div>
                  {(() => { const nl = Math.max(0, Math.min(100, ((now - V.barStart) / Math.max(1, V.scaleEnd - V.barStart)) * 100)); return (<>
                    <div style={{ position: 'absolute', top: 20, bottom: 0, left: `${nl}%`, width: 2, background: '#1c1a17', borderRadius: 2, pointerEvents: 'none', boxShadow: '0 0 0 1.5px rgba(242,236,226,.75)' }} />
                    <div style={{ position: 'absolute', top: 0, left: `${nl}%`, transform: `translateX(${nl > 90 ? '-100%' : nl < 6 ? '0' : '-50%'})`, fontSize: 10, fontWeight: 700, letterSpacing: '.04em', color: '#faf7f1', background: '#1c1a17', padding: '2px 8px', borderRadius: 999, pointerEvents: 'none', whiteSpace: 'nowrap' }}>ahora {V.nowLabel}</div>
                  </>) })()}
                </div>
                <div style={{ position: 'relative', height: 14, marginTop: 8 }}>
                  {V.barTicks.map((tk, i) => <span key={i} style={{ position: 'absolute', left: `${tk.left}%`, transform: 'translateX(-50%)', fontSize: 10.5, color: '#a49b90', fontVariantNumeric: 'tabular-nums' }}>{tk.label}</span>)}
                </div>
                <div style={{ fontSize: 13.5, color: barPick ? '#4c4741' : '#a49b90', minHeight: 20 }}>{barPick || 'La línea marca “ahora”. Toca un bloque para ver el detalle · doble clic para agendar algo en ese punto.'}</div>
              </>) : (<>
                <div style={{ display: 'flex', height: 56, gap: 2, borderRadius: 7, overflow: 'hidden', background: '#efe7d9' }}>
                  {(WEEK.days.find(d => d.date === taskDay)?.segs || []).map((s, i) => <div key={i} onClick={() => setBarPick(s.label)} title={s.label} style={{ width: `${s.w}%`, background: s.bg, opacity: s.faded ? 0.4 : 1, cursor: 'pointer' }} />)}
                </div>
                <div style={{ fontSize: 13.5, color: barPick ? '#4c4741' : '#a49b90', minHeight: 20 }}>{barPick || `Lo que hiciste el ${longDayOf(taskDay)}: en sólido lo real, tenue tu rutina planeada.`}</div>
              </>)}
              <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', fontSize: 13, color: '#6b645b' }}>
                <Legend c="#8b8379">lo que ya hiciste</Legend>
                <Legend c="#b4653a">el bloque que estás evaluando</Legend>
                <Legend c="#c2933a">agendado por ti</Legend>
                <Legend c="#8a3c2a">protegido que invadirías</Legend>
                <Legend c="#6f8256">protegido intacto</Legend>
                <Legend c="#eee6da">libre</Legend>
              </div>
              {diaFullRows.length > 0 && <WorkedTable rows={diaFullRows} defaultDir={1} />}
            </div>
          </div>
        ) : view === 'semana' ? (
          /* ── SEMANA ───────────────────────────────────────────────── */
          <div style={{ width: '100%', maxWidth: 1180, display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="t-card" style={card(22)}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontFamily: SERIF, fontSize: 30, lineHeight: 1.1 }}>Tu semana</span>
                  <span style={{ fontSize: 14, color: '#6b645b', lineHeight: 1.55, maxWidth: 580 }}>Cada línea es un día de {WEEK.winStartLabel} a {WEEK.winEndLabel}: en color lo que proteges, en claro lo que te queda libre. Toca un día que viene para abrir su plan (o uno pasado para ver lo que hiciste).</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button onClick={() => setTaskDay(addDaysISO(taskDay, -7))} title="Semana anterior" style={{ width: 36, height: 36, border: '1px solid #e2d9cb', background: 'transparent', borderRadius: 10, color: '#a49b90', cursor: 'pointer', fontSize: 16 }}>‹</button>
                  <button onClick={() => setTaskDay(today)} style={{ border: '1px solid #e2d9cb', background: '#faf7f1', borderRadius: 999, padding: '8px 14px', fontSize: 13, color: '#8a4b28', cursor: 'pointer' }}>Esta semana</button>
                  <button onClick={() => setTaskDay(addDaysISO(taskDay, 7))} title="Semana siguiente" style={{ width: 36, height: 36, border: '1px solid #e2d9cb', background: 'transparent', borderRadius: 10, color: '#a49b90', cursor: 'pointer', fontSize: 16 }}>›</button>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {WEEK.days.map(d => (
                  <div key={d.date} onClick={() => { if (d.date >= today) { setPlanDay(d.date); setView('plan') } else { setTaskDay(d.date); setView('hoy') } }} title={d.date >= today ? 'Abrir el plan de este día' : 'Ver lo que hiciste ese día'} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 14px', borderRadius: 16, cursor: 'pointer', background: d.isToday ? '#f5ece2' : '#f5efe4', border: `1px solid ${d.isToday ? '#e6cfa4' : '#ebe3d6'}` }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 40, flexShrink: 0 }}>
                      <span style={{ fontSize: 11, color: '#a49b90', textTransform: 'uppercase' }}>{d.letter}</span>
                      <span style={{ fontFamily: SERIF, fontSize: 24, lineHeight: 1, color: d.isToday ? '#8a4b28' : '#1c1a17' }}>{d.num}</span>
                    </div>
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', height: 24, gap: 1.5, borderRadius: 7, overflow: 'hidden', background: '#efe7d9' }}>
                      {d.segs.map((s, i) => <div key={i} title={s.label} style={{ width: `${s.w}%`, background: s.bg, opacity: s.faded ? 0.4 : 1 }} />)}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 1, width: 118, flexShrink: 0 }}>
                      {d.doneMin > 0 && <span style={{ fontSize: 12.5, fontWeight: 600, color: '#8a4b28' }}>{d.doneLabel} hecho</span>}
                      <span style={{ fontSize: 13, fontWeight: 600, color: '#4f6238' }}>{d.freeLabel} libre</span>
                      {(() => { const pm = (data.scheduled || []).filter(s => (s.date || today) === d.date).reduce((a, s) => a + s.dur, 0); return pm > 0 ? <span style={{ fontSize: 12, fontWeight: 600, color: '#8a5a1c' }}>plan {hm(pm)}</span> : null })()}
                      <span style={{ fontSize: 12, color: '#a49b90' }}>{d.nTasks} {d.nTasks === 1 ? 'tarea' : 'tareas'}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 12.5, color: '#6b645b' }}>
                <Legend c="#b4653a">lo que hiciste (sólido)</Legend>
                <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}><span style={{ width: 9, height: 9, borderRadius: 3, background: '#6f8256', opacity: 0.4, display: 'block' }} />tu rutina planeada (tenue)</span>
                <Legend c="#c2933a">agendado (hoy)</Legend>
                <Legend c="#eee6da">libre</Legend>
              </div>
              <span style={{ fontSize: 12.5, color: '#a49b90', lineHeight: 1.55 }}>En <b>sólido</b> ves lo que realmente hiciste cada día (tu registro); en <b>tenue</b>, la rutina que tienes planeada según “Mi rutina”. Reuniones y agendado sólo aparecen en hoy.</span>
            </div>

            {/* CARGA PLANEADA de la semana: tareas planeadas + juntas del calendario + lo agendado, por
                día — para ver qué día está más libre y decidir dónde meter algo nuevo (una junta, etc.). */}
            {(() => {
              const rows = WEEK.days.map(d => {
                const day = d.date
                const sched = (data.scheduled || []).filter(s => (s.date || iso(new Date())) === day).reduce((a, s) => a + s.dur, 0)
                const mtgs = meetings.filter(m => m.date === day)
                const meet = mtgs.reduce((a, m) => a + m.dur, 0)
                const taskMin = (allTasks || []).filter(t => t.task.status !== 'Terminada' && t.task.status !== 'Archivada' && (taskOnDay(t.task, day) || recurringDueToday(t.task, day)) && !dayPlanDoneT(t.task, day)).reduce((a, t) => a + estDurForDay(t.task, day, effCalFactor(calibration, t.task.difficulty)), 0)
                const nTasks = (allTasks || []).filter(t => t.task.status !== 'Terminada' && t.task.status !== 'Archivada' && (taskOnDay(t.task, day) || recurringDueToday(t.task, day)) && !dayPlanDoneT(t.task, day)).length
                const planned = sched + meet + taskMin
                return { ...d, meetN: mtgs.length, planned, nPlan: nTasks }
              })
              const future = rows.filter(r => r.date >= iso(new Date()))
              const minPlan = future.length ? Math.min(...future.map(r => r.planned)) : 0
              const scale = Math.max(480, ...rows.map(r => r.planned))
              return (
                <div className="t-card" style={card(22)}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ fontFamily: SERIF, fontSize: 24, lineHeight: 1.1 }}>Carga planeada · elige el mejor día</span>
                    <span style={{ fontSize: 13.5, color: '#8b8379', lineHeight: 1.5, maxWidth: 620 }}>Suma de tus <b>tareas planeadas</b> (por su estimado) + <b>juntas</b> del calendario + lo <b>agendado</b>. El día más ligero (de hoy en adelante) se marca para agendar algo nuevo, como una junta.</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                    {rows.map(d => {
                      const pct = scale > 0 ? Math.round(d.planned / scale * 100) : 0
                      const over = d.planned > 480
                      const lightest = d.date >= iso(new Date()) && d.planned === minPlan && d.planned < 480
                      const barC = over ? '#b0522e' : d.planned >= 360 ? '#c2933a' : '#6f8256'
                      return (
                        <div key={d.date} onClick={() => { setTaskDay(d.date); setPlanDay(d.date); setView('plan') }} title="Abrir este día en el Planificador" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '10px 12px', borderRadius: 14, cursor: 'pointer', background: lightest ? 'rgba(111,130,86,0.08)' : d.isToday ? '#f5ece2' : '#f7f2e8', border: `1px solid ${lightest ? 'rgba(111,130,86,0.4)' : d.isToday ? '#e6cfa4' : '#ece3d5'}` }}>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 38, flexShrink: 0 }}>
                            <span style={{ fontSize: 11, color: '#a49b90', textTransform: 'uppercase' }}>{d.letter}</span>
                            <span style={{ fontFamily: SERIF, fontSize: 22, lineHeight: 1, color: d.isToday ? '#8a4b28' : '#1c1a17' }}>{d.num}</span>
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ height: 12, borderRadius: 6, background: '#efe7d9', overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: barC, transition: 'width .2s' }} /></div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap', fontSize: 11.5, color: '#8b8379' }}>
                              {d.nPlan > 0 && <span>{d.nPlan} {d.nPlan === 1 ? 'tarea' : 'tareas'}</span>}
                              {d.meetN > 0 && <span style={{ color: '#2E5A9E', fontWeight: 700 }}>· 🗓 {d.meetN} {d.meetN === 1 ? 'junta' : 'juntas'}</span>}
                              {lightest && <span style={{ color: '#4f6238', fontWeight: 800 }}>· ✦ el más libre</span>}
                            </div>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', width: 92, flexShrink: 0 }}>
                            <span style={{ fontSize: 15, fontWeight: 700, color: over ? '#b0522e' : '#1c1a17', fontVariantNumeric: 'tabular-nums' }}>{d.planned > 0 ? hm(d.planned) : '—'}</span>
                            <span style={{ fontSize: 11, color: over ? '#b0522e' : '#a49b90' }}>{over ? 'lleno' : 'planeadas'}</span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })()}

            {/* Insights de la semana — patrones a partir de tu historial real */}
            <div className="t-card" style={card(22)}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontFamily: SERIF, fontSize: 24, lineHeight: 1.1 }}>Cómo va tu semana</span>
                <span style={{ fontSize: 13.5, color: '#8b8379' }}>Todo sale de lo que registraste; los días sin registro no cuentan.</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 12 }}>
                {[
                  { lbl: 'Trabajo profundo / día', val: insights.avgWork ? hm(insights.avgWork) : '—', sub: insights.workedDays ? `en ${insights.workedDays} ${insights.workedDays === 1 ? 'día' : 'días'} activos` : 'sin registro aún', c: '#8a4b28' },
                  { lbl: 'Tu mejor día', val: insights.bestDay ? insights.bestDay.label : '—', sub: insights.bestDay ? insights.bestDay.name : 'sin datos', c: '#b4653a' },
                  { lbl: 'Sueño promedio', val: insights.avgSleep ? hm(insights.avgSleep) : '—', sub: insights.avgSleep >= data.sleep ? 'llegas a tu meta' : insights.avgSleep ? `meta ${hm(data.sleep)}` : 'sin registro', c: '#1c1a17' },
                  { lbl: 'Tareas terminadas', val: String(insights.doneCount), sub: 'esta semana', c: '#4f6238' },
                ].map((k, i) => (
                  <div key={i} style={{ background: '#f7f2e8', border: '1px solid #ece3d5', borderRadius: 16, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <span style={{ fontSize: 11, color: '#a49b90', textTransform: 'uppercase', letterSpacing: '.05em' }}>{k.lbl}</span>
                    <span style={{ fontFamily: SERIF, fontSize: 30, lineHeight: 1, color: k.c }}>{k.val}</span>
                    <span style={{ fontSize: 12, color: '#8b8379' }}>{k.sub}</span>
                  </div>
                ))}
              </div>
              {insights.areaRank.length > 0 && insights.totalNonSleep > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, borderTop: '1px solid #eee6da', paddingTop: 16 }}>
                  <span style={LBL}>en qué se te fue el tiempo · {hm(insights.totalNonSleep)} registrados</span>
                  <div style={{ display: 'flex', height: 16, borderRadius: 8, overflow: 'hidden', background: '#efe7d9' }}>
                    {insights.areaRank.map(a => <div key={a.area} title={`${a.label} · ${hm(a.min)} · ${a.pct}%`} style={{ width: `${a.pct}%`, background: a.color }} />)}
                  </div>
                  <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                    {insights.areaRank.map(a => (
                      <span key={a.area} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, color: '#6b645b' }}>
                        <span style={{ width: 9, height: 9, borderRadius: 3, background: a.color, display: 'block' }} />{a.label} · <b style={{ fontWeight: 600 }}>{a.pct}%</b>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {insights.streak > 0 && <span style={{ fontSize: 13.5, color: '#8a4b28', background: '#f7ece2', border: '1px solid #ecd9cb', borderRadius: 12, padding: '10px 14px' }}>🔥 Llevas una racha de <b style={{ fontWeight: 700 }}>{insights.streak} {insights.streak === 1 ? 'día' : 'días'}</b> seguidos con trabajo registrado. {insights.streak >= 3 ? 'No la rompas.' : 'Vas empezando — sostenla.'}</span>}
            </div>

            {/* Ritmo: curva de desempeño por día (seleccionable) + detalle del día elegido */}
            <div className="t-card" style={{ ...card(22), gap: 20 }}>
              <WeekPerfChart weekly={ritmo.weekly} maxWork={ritmo.maxWork} goal={ritmo.goal} onPickDay={setTaskDay} />
              <DayDetail d={ritmo.detail} dayLabel={dayLabel} />
            </div>

            <PeriodSummary history={data.history} />
          </div>
        ) : view === 'rutina' ? (
          /* ── MI RUTINA ────────────────────────────────────────────── */
          <div style={{ width: '100%', maxWidth: 900, display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="t-card" style={card(24)}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span style={{ fontFamily: SERIF, fontSize: 30, lineHeight: 1.1 }}>Lo que decidiste proteger</span>
                <span style={{ fontSize: 15, color: '#6b645b', lineHeight: 1.55, maxWidth: 560 }}>Estos bloques no son tareas: son el suelo de tu día. Todo lo que trabajes por encima de ellos tiene un costo, y la app te lo va a mostrar antes de empezar.</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {data.blocks.slice().sort((a, b) => a.start - b.start).map(b => (
                  <div key={b.id} style={{ display: 'flex', flexDirection: 'column', gap: 10, background: '#f5efe4', border: '1px solid #ebe3d6', borderRadius: 18, padding: '14px 16px' }}>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ width: 8, height: 8, borderRadius: 999, background: AREAS[b.area]?.color || '#8b8379', display: 'block' }} />
                      <input type="text" value={b.name} onChange={e => patchBlock(b.id, { name: e.target.value })} style={{ flex: 1, minWidth: 160, background: 'transparent', border: 'none', borderBottom: '1px solid transparent', padding: '6px 0', fontSize: 16 }} />
                      <select value={b.area} onChange={e => patchBlock(b.id, { area: e.target.value as Area })} style={{ background: '#faf7f1', border: '1px solid #e2d9cb', borderRadius: 999, padding: '8px 12px', fontSize: 14, cursor: 'pointer' }}>
                        {areaOptions.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                      </select>
                      <input type="time" value={clock(b.start)} onChange={e => { const s = parse(e.target.value); const end = b.start + b.dur; let nd = end - s; if (nd < 5) nd += 1440; patchBlock(b.id, { start: s, dur: Math.max(5, nd) }) }} style={{ background: '#faf7f1', border: '1px solid #e2d9cb', borderRadius: 999, padding: '8px 12px', fontSize: 14, fontVariantNumeric: 'tabular-nums' }} />
                      <span style={{ color: '#a49b90', fontSize: 13 }}>→</span>
                      <input type="time" value={clock(b.start + b.dur)} onChange={e => { let end = parse(e.target.value); if (end <= b.start) end += 1440; patchBlock(b.id, { dur: Math.max(5, end - b.start) }) }} style={{ background: '#faf7f1', border: '1px solid #e2d9cb', borderRadius: 999, padding: '8px 12px', fontSize: 14, fontVariantNumeric: 'tabular-nums' }} />
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <input type="number" min={5} max={600} step={5} value={b.dur} onChange={e => patchBlock(b.id, { dur: Math.max(5, Number(e.target.value) || 5) })} style={{ width: 72, background: '#faf7f1', border: '1px solid #e2d9cb', borderRadius: 999, padding: '8px 12px', fontSize: 14 }} />
                        <span style={{ fontSize: 14, color: '#a49b90' }}>min{b.dur >= 60 ? ` · ${hm(b.dur)}` : ''}</span>
                      </div>
                      <div onClick={() => deleteBlock(b.id)} style={{ width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 999, color: '#a49b90', cursor: 'pointer', fontSize: 18 }}>×</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      {DOW_CHIPS.map(c => { const on = !b.days || b.days[c.i]; return (
                        <button key={c.i} onClick={() => toggleDay(b.id, c.i)} title={daysLabel(b.days)} style={{ width: 30, height: 30, borderRadius: 999, border: `1px solid ${on ? '#b4653a' : '#e2d9cb'}`, background: on ? '#b4653a' : 'transparent', color: on ? '#faf7f1' : '#a49b90', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>{c.lbl}</button>
                      ) })}
                      <span style={{ width: 1, height: 18, background: '#e2d9cb', margin: '0 2px' }} />
                      <button onClick={() => daysPreset(b.id, 'week')} style={{ border: '1px solid #e2d9cb', background: 'transparent', borderRadius: 999, padding: '5px 11px', fontSize: 12, color: '#6b645b', cursor: 'pointer' }}>Entre semana</button>
                      <button onClick={() => daysPreset(b.id, 'all')} style={{ border: '1px solid #e2d9cb', background: 'transparent', borderRadius: 999, padding: '5px 11px', fontSize: 12, color: '#6b645b', cursor: 'pointer' }}>Todos</button>
                      <span style={{ fontSize: 12.5, color: '#a49b90', marginLeft: 'auto' }}>{daysLabel(b.days)}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div onClick={() => save({ blocks: data.blocks.concat([{ id: 'b' + Date.now(), name: 'Nuevo bloque', area: 'ocio', start: 1080, dur: 30 }]) })} style={{ alignSelf: 'flex-start', border: '1px dashed #ccc2b2', borderRadius: 999, padding: '13px 22px', fontSize: 15, color: '#6b645b', cursor: 'pointer' }}>+ Añadir bloque protegido</div>

              <div style={{ borderTop: '1px solid #eee6da', paddingTop: 24, display: 'flex', gap: 28, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <span style={{ ...LBL, letterSpacing: '.1em' }}>hora de dormir</span>
                  <input type="time" value={clock(bed)} onChange={e => save({ bed: parse(e.target.value) })} style={{ background: '#f5efe4', border: '1px solid #e2d9cb', borderRadius: 999, padding: '12px 18px', fontSize: 17, fontVariantNumeric: 'tabular-nums' }} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minWidth: 240 }}>
                  <span style={{ ...LBL, letterSpacing: '.1em' }}>sueño objetivo · {hm(sleepGoal)}</span>
                  <input type="range" min={300} max={600} step={15} value={sleepGoal} onChange={e => save({ sleep: Number(e.target.value) })} style={{ width: '100%', height: 26, accentColor: '#b4653a' }} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ ...LBL, letterSpacing: '.1em' }}>te despertarías</span>
                  <span style={{ fontFamily: SERIF, fontSize: 30, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{clock(bed + sleepGoal)}</span>
                </div>
              </div>
              {/* Cómo se arma tu día (presupuesto): solo o con el botón, a qué hora empiezas y tu ritmo. */}
              <div style={{ borderTop: '1px solid #eee6da', paddingTop: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontFamily: SERIF, fontSize: 24, lineHeight: 1.15 }}>Cómo se arma tu día</span>
                  <span style={{ fontSize: 13.5, color: '#6b645b', lineHeight: 1.5, maxWidth: 620 }}>«Armar mi día» le da a cada cosa su tiempo y la acomoda en el orden de tu Enfoque de hoy en Épicas: primero lo que esperas, luego tus tareas una tras otra alrededor de tus juntas y tu rutina, y al final tus rutinas de épicas, con respiros y pausas. Si reordenas en Épicas o cambias un tiempo, se reacomoda solo. Lo que mueves tú ya no lo toca.</span>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', maxWidth: 620 }}>
                  <input type="checkbox" checked={data.autoPlan !== false} onChange={e => save({ autoPlan: e.target.checked })} style={{ width: 20, height: 20, accentColor: '#1c1a17' }} />
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span style={{ fontSize: 14.5, fontWeight: 600, color: '#1c1a17' }}>Armarlo solo</span>
                    <span style={{ fontSize: 12.5, color: '#8b8379', lineHeight: 1.45 }}>Mañana se arma desde las 5 pm (para que lo revises la noche anterior) y hoy al abrir Tiempo si aún no tiene plan. Una vez por día: si quitas lo acomodado, no se vuelve a armar.</span>
                  </span>
                </label>
                <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 220 }}>
                    <span style={{ ...LBL, letterSpacing: '.1em' }}>empiezo a trabajar a las</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <input type="time" value={clock(presInicio)} onChange={e => { const v = parse(e.target.value); if (v > 0) save({ workStart: v }) }} style={{ border: '1px solid #e2d9cb', borderRadius: 10, padding: '7px 10px', background: '#fff', fontSize: 15 }} />
                      {data.workStart ? <button onClick={() => save({ workStart: 0 })} style={{ border: 'none', background: 'transparent', color: '#8a4b28', fontSize: 12.5, cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3 }}>que lo aprenda</button> : <span style={{ fontSize: 12, color: '#a49b90' }}>{presInicioInfo.dias >= 5 ? `aprendido de tus ${presInicioInfo.dias} días` : 'una hora después de despertar (aún pocos registros)'}</span>}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 260, flex: 1, maxWidth: 420 }}>
                    <span style={{ ...LBL, letterSpacing: '.1em' }}>tu ritmo de trabajo al día · ~{hm(presCap.min)}</span>
                    <input type="range" min={120} max={600} step={15} value={presCap.min} onChange={e => save({ capacity: Number(e.target.value) })} style={{ width: '100%', height: 26, accentColor: '#1c1a17' }} />
                    <span style={{ fontSize: 12, color: '#a49b90', lineHeight: 1.45 }}>{data.capacity ? <>Lo fijaste tú. <button onClick={() => save({ capacity: 0 })} style={{ border: 'none', background: 'transparent', padding: 0, color: '#8a4b28', fontSize: 12, cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3 }}>Que lo aprenda</button></> : presCap.dias >= 5 ? `Lo normal en tus ${presCap.dias} días trabajados recientes (sin cronómetros olvidados).` : 'Aún pocos días registrados: uso 6h.'} Es el tope de trabajo que te propongo al armar un día; el resto queda libre.</span>
                  </div>
                </div>
              </div>
              <div style={{ borderTop: '1px solid #eee6da', paddingTop: 24, display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 460 }}>
                <span style={{ ...LBL, letterSpacing: '.1em' }}>meta de trabajo profundo · {(data.focusGoal ?? 0) > 0 ? hm(data.focusGoal!) + ' al día' : 'sin meta'}</span>
                <input type="range" min={0} max={480} step={15} value={data.focusGoal ?? 0} onChange={e => save({ focusGoal: Number(e.target.value) })} style={{ width: '100%', height: 26, accentColor: '#8a4b28' }} />
                <span style={{ fontSize: 12.5, color: '#a49b90', lineHeight: 1.5 }}>Cuánto trabajo (área Trabajo) quieres registrar cada día. El Brief de Hoy te muestra el avance. Ponlo en 0 para no fijar meta.</span>
              </div>
              <div onClick={() => { if (window.confirm('¿Restaurar la rutina de ejemplo? Se reemplazan tus bloques y tu hora de dormir (tu historial no se toca).')) { const ex = defaults(); save({ blocks: ex.blocks, bed: ex.bed, sleep: ex.sleep }) } }} style={{ alignSelf: 'flex-start', fontSize: 13, color: '#a49b90', cursor: 'pointer', borderBottom: '1px solid #ddd4c6' }}>Restaurar la rutina de ejemplo</div>
            </div>
          </div>
        ) : (
          /* ── HISTORIAL (analítica por periodo) ─────────────────────── */
          <HistorialView history={data.history} meta={histMeta} onLogSleep={logSleep} onOpenTask={(tid) => { const tt = (allTasks || []).find(x => x.task.id === tid); if (tt) setEditTask({ epicaId: tt.epicaId, epicaName: tt.epicaName, color: tt.color, task: { ...tt.task } }) }} />
        )}
      </div>

      {/* ── CERRAR EL DÍA (igual que en Épicas): retro del día con general/rutinas + comentario ── */}
      {dayCloseT && (() => {
        const dcDay = taskDay
        const hmm = (m: number) => m >= 60 ? `${Math.round(m / 60 * 10) / 10}h` : `${m}m`
        const di = dayIdxMon(dcDay)
        const tof = (tid?: string) => (allTasks || []).find(x => x.task.id === tid) || null
        // Marca/desmarca una tarea como Terminada (respeta recurrencia al completar).
        const markTask = (tt: TodayTask | null, done: boolean) => { if (!tt) return; const task = done ? completeTaskFields(tt.task) : { ...tt.task, status: 'En curso', doneAt: undefined }; autoSaveTask(tt.epicaId, task) }
        // Mueve UNA tarea a otro día. Si la tarea aparece hoy por una SESIÓN POR DÍA (dayPlan) de dcDay,
        // mueve también esa sesión — si no, seguiría saliendo hoy y "no se movería".
        const moveTaskToDay = (tt: TodayTask | null, day: string) => {
          if (!tt || !day) return
          const t = tt.task
          const hasDP = Array.isArray(t.dayPlans) && t.dayPlans.some(dp => dp.day === dcDay)
          const task: EpicaTask = hasDP
            ? { ...t, dayPlans: (t.dayPlans || []).map(dp => dp.day === dcDay ? { ...dp, day } : dp), plan: (t.plan === dcDay || !t.plan) ? day : t.plan, planOrder: nextPlanOrderFor(day) }
            : { ...t, plan: day, planOrder: nextPlanOrderFor(day) }
          autoSaveTask(tt.epicaId, task)
        }
        // Tareas de épica trabajadas ese día (por taskId), con su tiempo; estado real desde allTasks.
        const wmap = new Map<string, number>()
        data.history.filter(h => h.date === dcDay && h.taskId).forEach(h => wmap.set(h.taskId!, (wmap.get(h.taskId!) || 0) + h.dur))
        const workedTasks = [...wmap.entries()].map(([taskId, min]) => { const tt = tof(taskId); return { taskId, min, tt, name: tt?.task.t || (data.history.find(h => h.taskId === taskId)?.name || 'Tarea'), done: tt ? tt.task.status === 'Terminada' : false } }).sort((a, b) => b.min - a.min)
        const workedSet = new Set(workedTasks.map(w => w.taskId))
        const doneTasks = workedTasks.filter(w => w.done)
        const openTasks = workedTasks.filter(w => !w.done)
        // Rutinas del día (estado ESE día) + su tiempo por nombre.
        const minName = (name: string) => data.history.filter(h => h.date === dcDay && h.name === name).reduce((s, h) => s + h.dur, 0)
        const routines = weekRoutines.list.map(r => ({ ...r, doneDay: !!r.week[di], min: minName(r.name) }))
        const shownRoutines = routines  // mostrar TODAS (cerrar día muestra todas las rutinas para poder hacer clic sí/no)
        const routineNames = new Set(routines.map(r => (r.name || '').trim().toLowerCase()))
        // General (bloques sin taskId que NO son una rutina), por nombre.
        const omap = new Map<string, number>()
        data.history.filter(h => h.date === dcDay && h.area === 'trabajo' && !h.taskId).forEach(h => omap.set(h.name, (omap.get(h.name) || 0) + h.dur))
        const generalRows = [...omap.entries()].map(([name, min]) => ({ name, min })).filter(o => !routineNames.has(o.name.trim().toLowerCase())).sort((a, b) => b.min - a.min)
        const othersMin = generalRows.reduce((s, o) => s + o.min, 0) + routines.reduce((s, r) => s + r.min, 0)
        // Break (área 'ocio') de ESTE día — aparte de dayWorkedMin a propósito, nunca cuenta como trabajado.
        const dayBreakMin = data.history.filter(h => h.date === dcDay && h.area === 'ocio').reduce((s, h) => s + h.dur, 0) + (isTodayView && data.session?.area === 'ocio' ? Math.max(0, Math.round(sessionElapsed(data.session, now))) : 0)
        // Planeadas ese día que NO se tocaron.
        const planned = (allTasks || []).filter(t => t.task.status !== 'Terminada' && t.task.status !== 'Archivada' && (taskOnDay(t.task, dcDay) || recurringDueToday(t.task, dcDay)) && !dayPlanDoneT(t.task, dcDay) && !workedSet.has(t.task.id!))
        // Subtareas que marcaste hechas ESE día (resumen de logros del día).
        // doneAt se guarda en UTC (toISOString); compararlo en día LOCAL (no cortar la cadena).
        const localDay = (isoStr?: string) => { if (!isoStr) return ''; const dt = new Date(isoStr); return isNaN(dt.getTime()) ? isoStr.slice(0, 10) : iso(dt) }
        const doneSubs: { task: string; sub: string; color: string; tt: TodayTask }[] = []
        for (const t of (allTasks || [])) for (const s of (t.task.subtasks || [])) if (s.done && localDay(s.doneAt) === dcDay) doneSubs.push({ task: t.task.t, sub: s.t, color: t.color, tt: t })
        // AGENDASTE PERO NO TRABAJASTE (definir TEMPRANO para usarlo en cerrar día).
        const schedDay = (data.scheduled || []).filter(s => (s.date || dcDay) === dcDay && s.area === 'trabajo')
        const schedNW = (() => {
          const m = new Map<string, { taskId: string; name: string; min: number; tt?: TodayTask }>()
          for (const s of schedDay) {
            if (!s.taskId || workedSet.has(s.taskId)) continue
            const tt = tof(s.taskId) || undefined
            if (tt && (tt.task.status === 'Terminada' || tt.task.status === 'Archivada')) continue
            const cur = m.get(s.taskId) || { taskId: s.taskId, name: tt?.task.t || s.name || 'Tarea', min: 0, tt }
            cur.min += s.dur; m.set(s.taskId, cur)
          }
          return [...m.values()].sort((a, b) => b.min - a.min)
        })()
        // Mueve TODAS las pendientes (en curso + sin tocar) del día a otro día, y cierra.
        const pendingAll = [...openTasks.map(w => w.tt).filter(Boolean) as TodayTask[], ...planned]
        const moveAllPending = (day: string) => { const seen = new Set<string>(); pendingAll.forEach(t => { if (t.task.id && !seen.has(t.task.id)) { seen.add(t.task.id); moveTaskToDay(t, day) } }); markDayClosedT(dcDay, schedNW); celebrateCloseT(); setDcCloseT(false); setDayCloseT(false) }
        // % del tiempo por actividad (todo el trabajo del día, por nombre, color/épica de la tarea si aplica).
        const bmap = new Map<string, { min: number; color: string; eId: string }>()
        data.history.filter(h => h.date === dcDay && h.area === 'trabajo').forEach(h => { const cur = bmap.get(h.name) || { min: 0, color: h.taskId ? (tof(h.taskId)?.color || '#8a4b28') : '#94A3B8', eId: h.taskId ? (tof(h.taskId)?.epicaId || '') : '' }; cur.min += h.dur; bmap.set(h.name, cur) })
        const breakdownAll = [...bmap.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.min - a.min)
        const openByName = (name: string) => { const tt = (allTasks || []).find(x => (x.task.t || '').trim().toLowerCase() === name.trim().toLowerCase()); if (tt) setEditTask({ epicaId: tt.epicaId, epicaName: tt.epicaName, color: tt.color, task: { ...tt.task } }) }
        // FILTRO POR ÉPICA dentro del cierre: chips de las épicas presentes ese día.
        const dayEpicIds = new Set<string>(); ;[...doneTasks, ...openTasks].forEach(w => w.tt && dayEpicIds.add(w.tt.epicaId)); planned.forEach(t => dayEpicIds.add(t.epicaId)); routines.forEach(r => dayEpicIds.add(r.epicaId))
        const dayEpics = epicasList.filter(e => dayEpicIds.has(e.id))
        const epOK = (eId?: string) => dcEpicT === 'todas' || eId === dcEpicT
        const fRoutines = shownRoutines.filter(r => epOK(r.epicaId))
        const fDoneTasks = doneTasks.filter(w => epOK(w.tt?.epicaId))
        const fOpenTasks = openTasks.filter(w => epOK(w.tt?.epicaId))
        const fPlanned = planned.filter(t => epOK(t.epicaId))
        const generalRowsF = dcEpicT === 'todas' ? generalRows : []
        const doneSubsF = doneSubs.filter(s => epOK(s.tt.epicaId))
        const breakdown = breakdownAll.filter(b => dcEpicT === 'todas' || b.eId === dcEpicT)
        const bdTotal = breakdown.reduce((s, b) => s + b.min, 0)
        // PLANEADO = lo que AGENDASTE en el Planificador ese día (bloques data.scheduled de trabajo),
        // no el estimado genérico de la tarea. REAL = lo que trabajaste (historial).
        const planMin = schedDay.reduce((s, b) => s + b.dur, 0)
        const realMin = dayWorkedMin
        const planPct = planMin > 0 ? Math.min(150, Math.round(realMin / planMin * 100)) : 0
        const schedNWF = schedNW.filter(x => epOK(x.tt?.epicaId))
        const lbl: CSSProperties = { fontSize: 10, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: '#a49b90', marginBottom: 6 }
        const secLbl = (txt: string, extra?: ReactNode) => (<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}><span style={lbl}>{txt}</span>{extra}</div>)
        const stat = (n: number, label: string, c: string) => (
          <div style={{ flex: 1, background: '#fff', border: '1px solid #ece4d6', borderRadius: 14, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 3 }}>
            <span style={{ fontFamily: SERIF, fontSize: 26, lineHeight: .9, color: c }}>{n}</span>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#8b8379' }}>{label}</span>
          </div>
        )
        const row = (key: string, name: string, min: number, onClick: (() => void) | null, dot: string) => (
          <div key={key} onClick={onClick || undefined} title={onClick ? 'Ver / describir' : undefined} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '8px 11px', cursor: onClick ? 'pointer' : 'default', borderBottom: '1px solid #f0e9dc' }}>
            <span style={{ width: 7, height: 7, borderRadius: 99, background: dot, flexShrink: 0 }} />
            <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, color: '#1c1a17', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
            {min > 0 && <span style={{ fontSize: 10.5, fontWeight: 800, color: '#3E6E6E', flexShrink: 0 }}>⏱ {hmm(min)}</span>}
            {onClick && <span style={{ fontSize: 15, color: '#c9bfae', flexShrink: 0 }}>›</span>}
          </div>
        )
        // Fila con checkbox (marcar/desmarcar hecha) + nombre (→ abre detalle) + tiempo + 📅 mover.
        const cbTask = (key: string, name: string, min: number, checked: boolean, onToggle: () => void, onOpen: () => void, dot: string, mv?: { plan?: string; onMove: (day: string) => void }) => (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '8px 11px', borderBottom: '1px solid #f0e9dc' }}>
            <input type="checkbox" checked={checked} onChange={onToggle} title={checked ? 'Desmarcar' : 'Marcar hecha'} style={{ width: 16, height: 16, accentColor: dot, cursor: 'pointer', flexShrink: 0 }} />
            <span style={{ width: 7, height: 7, borderRadius: 99, background: dot, flexShrink: 0 }} />
            <span onClick={onOpen} title="Ver la actividad" style={{ flex: 1, minWidth: 0, fontSize: 13.5, color: checked ? '#a49b90' : '#1c1a17', textDecoration: checked ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}>{name}</span>
            {min > 0 && <span style={{ fontSize: 10.5, fontWeight: 800, color: '#3E6E6E', flexShrink: 0 }}>⏱ {hmm(min)}</span>}
            {mv && (
              <label onClick={ev => ev.stopPropagation()} title="Cambiar el día de esta actividad" style={{ position: 'relative', flexShrink: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: 8, border: '1px solid #e2d9cb', background: '#fff', fontSize: 13 }}>📅
                <input type="date" defaultValue={mv.plan || dcDay} aria-label="Cambiar día" onChange={e => { const d = e.target.value; if (d && d !== mv.plan) mv.onMove(d) }} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%', border: 'none', padding: 0 }} />
              </label>
            )}
          </div>
        )
        const listBox = (children: ReactNode) => <div style={{ border: '1px solid #ece4d6', borderRadius: 12, overflow: 'hidden', background: '#fff' }}>{children}</div>
        // Fila con casilla de SELECCIÓN (para mover varias a otro día) — usada en "No las tocaste".
        const selRowT = (t: TodayTask) => {
          const key = t.task.id!; const sel = dcSelT.has(key)
          return (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '8px 11px', borderBottom: '1px solid #f0e9dc', background: sel ? 'rgba(138,75,40,0.06)' : 'transparent' }}>
              <input type="checkbox" checked={sel} onChange={() => setDcSelT(s => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n })} title="Seleccionar para mover" style={{ width: 16, height: 16, accentColor: '#8a4b28', cursor: 'pointer', flexShrink: 0 }} />
              <span style={{ width: 7, height: 7, borderRadius: 99, background: t.color, flexShrink: 0 }} />
              <span onClick={() => openTaskById(t.task.id)} title="Ver la actividad" style={{ flex: 1, minWidth: 0, fontSize: 13.5, color: '#1c1a17', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}>{t.task.t}</span>
              <label onClick={ev => ev.stopPropagation()} title="Cambiar el día de esta actividad" style={{ position: 'relative', flexShrink: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: 8, border: '1px solid #e2d9cb', background: '#fff', fontSize: 13 }}>📅
                <input type="date" defaultValue={t.task.plan || dcDay} aria-label="Cambiar día" onChange={e => { const d = e.target.value; if (d && d !== t.task.plan) moveTaskToDay(t, d) }} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%', border: 'none', padding: 0 }} />
              </label>
            </div>
          )
        }
        return (
          <div onClick={() => setDayCloseT(false)} style={{ position: 'fixed', inset: 0, zIndex: 88, background: 'rgba(28,26,23,.4)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '20px 16px', overflow: 'auto', fontFamily: 'var(--tiempo-ui), system-ui, sans-serif' }}>
            <div role="dialog" aria-modal="true" aria-label="Cierre del día" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 1180, background: '#faf7f1', borderRadius: 20, boxShadow: '0 40px 80px -30px rgba(0,0,0,.6)', overflow: 'hidden' }}>
              <div style={{ height: 4, background: 'linear-gradient(90deg,#8a4b28,#c2933a)' }} />
              <div style={{ padding: '20px 24px 24px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 16 }}>
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.2em', textTransform: 'uppercase', color: '#a49b90', marginBottom: 5 }}>Cierre del día</div>
                    <div style={{ fontFamily: SERIF, fontSize: 24, lineHeight: 1, color: '#1c1a17', textTransform: 'capitalize' }}>{longDayOf(dcDay)}</div>
                    {dayClosedT[dcDay] && <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 8, borderRadius: 99, padding: '3px 11px', background: 'rgba(62,110,110,0.12)', border: '1px solid rgba(62,110,110,0.35)', font: '800 11.5px var(--tiempo-ui, system-ui, sans-serif)', color: '#3E6E6E' }}>✓ Día cerrado{(() => { const dt = new Date(dayClosedT[dcDay]); return isNaN(dt.getTime()) ? '' : ` · ${dt.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}` })()}</div>}
                    {dayWorkedMin > 0 && <div style={{ marginTop: 6, fontSize: 12.5, color: '#3E6E6E', fontWeight: 700 }}>⏱ {hmm(dayWorkedMin)} {isTodayView ? 'trabajadas hoy' : 'ese día'}{othersMin > 0 ? <span style={{ fontWeight: 600, color: '#a49b90' }}> · {hmm(dayWorkedMin - othersMin)} en tareas, {hmm(othersMin)} general/rutinas</span> : null}</div>}
                    {dayBreakMin > 0 && <div style={{ marginTop: 3, fontSize: 12.5, color: '#2E6E5A', fontWeight: 700 }}>☕ {hmm(dayBreakMin)} de break {isTodayView ? 'hoy' : 'ese día'}</div>}
                  </div>
                  <button aria-label="Cerrar" onClick={() => setDayCloseT(false)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(28,26,23,.06)', borderRadius: 9, height: 32, width: 32, color: '#8b8379', fontSize: 16 }}>✕</button>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  {stat(fDoneTasks.length, 'terminadas', '#3E6E6E')}
                  {stat(fOpenTasks.length, 'sin terminar', '#8a4b28')}
                  {stat(fPlanned.length, 'sin tocar', '#a49b90')}
                </div>
                {/* FILTRO POR ÉPICA: ver solo lo de una épica ese día. */}
                {dayEpics.length > 1 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
                    <button onClick={() => setDcEpicT('todas')} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 12px', font: '700 11.5px var(--tiempo-ui, system-ui, sans-serif)', border: dcEpicT === 'todas' ? 'none' : '1px solid #e2d9cb', background: dcEpicT === 'todas' ? '#1c1a17' : '#fff', color: dcEpicT === 'todas' ? '#faf7f1' : '#6b645b' }}>Todas</button>
                    {dayEpics.map(e => (
                      <button key={e.id} onClick={() => setDcEpicT(e.id)} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 12px', font: '700 11.5px var(--tiempo-ui, system-ui, sans-serif)', border: dcEpicT === e.id ? 'none' : '1px solid #e2d9cb', background: dcEpicT === e.id ? e.color : '#fff', color: dcEpicT === e.id ? '#fff' : '#6b645b', display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 7, height: 7, borderRadius: 99, background: dcEpicT === e.id ? '#fff' : e.color }} />{e.name}</button>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginTop: 18, alignItems: 'flex-start' }}>
                  <div style={{ flex: '1 1 360px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {fRoutines.length > 0 && (
                      <div>
                        {secLbl('Rutinas del día', <span style={{ fontSize: 10.5, fontWeight: 700, color: '#3E6E6E' }}>{fRoutines.filter(r => r.doneDay).length}/{fRoutines.length} hechas</span>)}
                        {listBox(fRoutines.map(r => cbTask('r' + r.epicaId + r.rIdx, r.name, r.min, r.doneDay, () => toggleRoutineDay(r.epicaId, r.rIdx, weekRoutines.monday, di), () => setRoutinePopT({ epicaId: r.epicaId, rIdx: r.rIdx }), r.color)))}
                        <div style={{ marginTop: 5, fontSize: 10.5, color: '#a49b90' }}>Marca o desmarca lo que hiciste hoy.</div>
                      </div>
                    )}
                    {generalRowsF.length > 0 && (
                      <div>
                        {secLbl('General', <span style={{ fontSize: 10.5, fontWeight: 700, color: '#5B6B7A' }}>⏱ {hmm(generalRowsF.reduce((s, o) => s + o.min, 0))}</span>)}
                        {listBox(generalRowsF.map((o, k) => row('g' + k, o.name, o.min, (allTasks || []).some(x => (x.task.t || '').trim().toLowerCase() === o.name.trim().toLowerCase()) ? () => openByName(o.name) : null, '#94A3B8')))}
                        <div style={{ marginTop: 5, fontSize: 10.5, color: '#a49b90' }}>Clic para describir con subtareas/nota (tarea “General”).</div>
                      </div>
                    )}
                    {fDoneTasks.length > 0 && (<div>{secLbl('✓ Terminadas')}{listBox(fDoneTasks.map(w => cbTask(w.taskId, w.name, w.min, true, () => markTask(w.tt, false), () => openTaskById(w.taskId), '#6f8f5a', w.tt ? { plan: w.tt.task.plan, onMove: d => moveTaskToDay(w.tt, d) } : undefined)))}</div>)}
                    {fOpenTasks.length > 0 && (<div>{secLbl('◐ Avanzaste pero no cerraste')}{listBox(fOpenTasks.map(w => cbTask(w.taskId, w.name, w.min, false, () => markTask(w.tt, true), () => openTaskById(w.taskId), '#c2933a', w.tt ? { plan: w.tt.task.plan, onMove: d => moveTaskToDay(w.tt, d) } : undefined)))}</div>)}
                    {(() => {
                      const snwToShow = isTodayView ? schedNWF : (dayAgendedNW[dcDay] || [])
                      return snwToShow.length > 0 ? (
                        <div>
                          {secLbl('📅 Agendaste pero no trabajaste', <span style={{ fontSize: 10.5, fontWeight: 700, color: '#b0522e' }}>{snwToShow.length}</span>)}
                          {listBox(snwToShow.map(x => (
                            <div key={'snw:' + x.taskId} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '8px 11px', borderBottom: '1px solid #f0e9dc' }}>
                              <span style={{ width: 7, height: 7, borderRadius: 99, background: '#b0522e', flexShrink: 0 }} />
                              <span onClick={() => openTaskById(x.taskId)} title="Ver la tarea" style={{ flex: 1, minWidth: 0, fontSize: 13.5, color: '#1c1a17', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}>{x.name}</span>
                              <span title="Tiempo que agendaste y no trabajaste" style={{ fontSize: 10.5, fontWeight: 800, color: '#b0522e', flexShrink: 0 }}>⏱ {hmm(x.min)} sin trabajar</span>
                              {isTodayView && (x as any).tt && <label onClick={ev => ev.stopPropagation()} title="Mover a otro día" style={{ position: 'relative', flexShrink: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: 8, border: '1px solid #e2d9cb', background: '#fff', fontSize: 13 }}>📅<input type="date" defaultValue={(x as any).tt?.task.plan || dcDay} aria-label="Cambiar día" onChange={e => { const d = e.target.value; if (d && (x as any).tt) moveTaskToDay((x as any).tt, d) }} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%', border: 'none', padding: 0 }} /></label>}
                            </div>
                          )))}
                          <div style={{ marginTop: 5, fontSize: 10.5, color: '#a49b90' }}>Las agendaste en el Planificador pero no les registraste tiempo.</div>
                        </div>
                      ) : null
                    })()}
                    {fPlanned.length > 0 && (
                      <div>
                        {secLbl(isTodayView ? '○ No las tocaste hoy' : '○ Sin tocar', (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <button onClick={() => setDcSelT(s => s.size >= fPlanned.length ? new Set() : new Set(fPlanned.map(t => t.task.id!)))} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--tiempo-ui, system-ui, sans-serif)', color: '#a49b90' }}>{dcSelT.size >= fPlanned.length && fPlanned.length ? 'ninguna' : 'todas'}</button>
                            {fPlanned.length > 8 && <button onClick={() => setDcShowAllT(v => !v)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--tiempo-ui, system-ui, sans-serif)', color: '#8a4b28' }}>{dcShowAllT ? 'ver menos ▴' : `ver todas (${fPlanned.length}) ▾`}</button>}
                          </div>
                        ))}
                        {dcSelT.size > 0 && (() => { const t0 = iso(new Date()); const WD = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']; const sel = fPlanned.filter(t => dcSelT.has(t.task.id!)); return (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '8px 10px', marginBottom: 8, borderRadius: 10, background: 'rgba(138,75,40,0.08)', border: '1px solid rgba(138,75,40,0.22)' }}>
                            <span style={{ fontSize: 11.5, fontWeight: 800, color: '#8a4b28' }}>{sel.length} seleccionadas</span>
                            <span style={{ fontSize: 10.5, color: '#a49b90' }}>mover a</span>
                            {Array.from({ length: 5 }, (_, k) => addDaysISO(t0, k + (isTodayView ? 1 : 0))).map(d => {
                              const lbl = d === t0 ? 'Hoy' : d === addDaysISO(t0, 1) ? 'Mañana' : `${WD[dayIdxMon(d)]} ${Number(d.slice(8))}`
                              return <button key={d} onClick={() => { sel.forEach(t => moveTaskToDay(t, d)); setDcSelT(new Set()) }} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 10px', font: '700 11px var(--tiempo-ui, system-ui, sans-serif)', border: '1px solid rgba(138,75,40,0.3)', background: '#fff', color: '#8a4b28' }}>{lbl}</button>
                            })}
                            <button onClick={() => { sel.forEach(t => markTask(t, true)); setDcSelT(new Set()) }} style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 10px', font: '700 11px var(--tiempo-ui, system-ui, sans-serif)', border: 'none', background: '#3E6E6E', color: '#fff' }}>✓ Terminar</button>
                            <button onClick={() => setDcSelT(new Set())} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '600 11px var(--tiempo-ui, system-ui, sans-serif)', color: '#a49b90' }}>Limpiar</button>
                          </div>
                        ) })()}
                        {listBox((dcShowAllT ? fPlanned : fPlanned.slice(0, 8)).map(selRowT))}
                      </div>
                    )}
                    {fDoneTasks.length === 0 && fOpenTasks.length === 0 && fPlanned.length === 0 && fRoutines.length === 0 && generalRowsF.length === 0 && <div style={{ fontSize: 13, color: '#a49b90', textAlign: 'center', padding: '10px 0' }}>Sin actividades este día.</div>}
                  </div>
                  <div style={{ flex: '1 1 280px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {planMin > 0 && (
                      <div>
                        {secLbl('🎯 Planeado vs real', <button onClick={() => setDcCompareT(true)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--tiempo-ui, system-ui, sans-serif)', color: '#8a4b28' }}>ver detalle ▸</button>)}
                        <div style={{ borderRadius: 12, border: '1px solid #ece4d6', padding: '12px 14px', background: '#fff' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                            <div><div style={{ fontFamily: SERIF, fontSize: 22, color: '#3E6E6E', lineHeight: 1 }}>{hmm(realMin)}</div><div style={{ fontSize: 10, color: '#a49b90' }}>real</div></div>
                            <div style={{ fontSize: 18, color: '#c9bfae' }}>/</div>
                            <div style={{ textAlign: 'right' }}><div style={{ fontFamily: SERIF, fontSize: 22, color: '#8a4b28', lineHeight: 1 }}>{hmm(planMin)}</div><div style={{ fontSize: 10, color: '#a49b90' }}>agendado</div></div>
                          </div>
                          <div style={{ height: 8, borderRadius: 99, background: '#f0e9dc', overflow: 'hidden' }}><div style={{ width: `${Math.min(100, planPct)}%`, height: '100%', background: planPct >= 100 ? '#3E6E6E' : planPct >= 60 ? '#c2933a' : '#b0522e' }} /></div>
                          <div style={{ marginTop: 5, fontSize: 11, color: '#8b8379', fontWeight: 600 }}>{planPct}% de lo que agendaste en el Planificador{realMin >= planMin ? ' · ✓ cumpliste' : ` · faltan ${hmm(Math.max(0, planMin - realMin))}`}</div>
                        </div>
                      </div>
                    )}
                    <div>
                      {secLbl('⏱ Tu día en tiempo', bdTotal > 0 ? <span style={{ fontSize: 10.5, fontWeight: 700, color: '#8b8379' }}>{hmm(bdTotal)}</span> : undefined)}
                      {breakdown.length > 0 ? (
                        <div style={{ borderRadius: 12, border: '1px solid #ece4d6', padding: '12px 13px', background: '#fff' }}>
                          {breakdown.map((b, k) => { const pct = bdTotal > 0 ? Math.round(b.min / bdTotal * 100) : 0; return (
                            <div key={b.name + k} style={{ marginBottom: k < breakdown.length - 1 ? 9 : 0 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11.5, marginBottom: 3 }}>
                                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#1c1a17' }}>{b.name}</span>
                                <span style={{ flexShrink: 0, fontWeight: 700, color: '#8b8379' }}>{pct}% · {hmm(b.min)}</span>
                              </div>
                              <div style={{ height: 7, borderRadius: 99, background: '#f0e9dc', overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: b.color }} /></div>
                            </div>
                          )})}
                        </div>
                      ) : <div style={{ fontSize: 12, color: '#a49b90', padding: '8px 2px' }}>Aún no hay tiempo registrado este día.</div>}
                    </div>
                    {doneSubsF.length > 0 && (
                      <div>
                        {secLbl('✓ Subtareas que terminaste', <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span style={{ fontSize: 10.5, fontWeight: 700, color: '#3E6E6E' }}>{doneSubsF.length}</span>{doneSubsF.length > 4 && <button onClick={() => setDcSubsAllT(v => !v)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--tiempo-ui, system-ui, sans-serif)', color: '#8a4b28' }}>{dcSubsAllT ? 'ver menos ▴' : 'ver todas ▾'}</button>}</div>)}
                        <div style={{ borderRadius: 12, border: '1px solid #ece4d6', overflow: 'hidden', background: '#fff' }}>
                          {(dcSubsAllT ? doneSubsF : doneSubsF.slice(0, 4)).map((s, k, arr) => (
                            <div key={k} onClick={() => setEditTask({ epicaId: s.tt.epicaId, epicaName: s.tt.epicaName, color: s.tt.color, task: { ...s.tt.task } })} title="Ver la actividad" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 11px', cursor: 'pointer', borderBottom: k < arr.length - 1 ? '1px solid #f0e9dc' : 'none' }}>
                              <span style={{ color: '#3E6E6E', fontSize: 12, flexShrink: 0 }}>✓</span>
                              <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: '#1c1a17', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.sub}<span style={{ color: '#a49b90' }}> · {s.task}</span></span>
                              <span style={{ width: 7, height: 7, borderRadius: 99, background: s.color, flexShrink: 0 }} />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {(() => { const sc = dayScoresT[dcDay] ?? null; const scColor = sc == null ? '#c9bfae' : sc < 4 ? '#b0522e' : sc < 7 ? '#c2933a' : '#3E6E6E'; return (
                      <div>
                        {secLbl('⭐ Qué tan productivo fue', sc != null ? <button onClick={() => setDayScoreT(dcDay, null)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--tiempo-ui, system-ui, sans-serif)', color: '#a49b90' }}>quitar</button> : undefined)}
                        <div style={{ borderRadius: 12, border: '1px solid #ece4d6', padding: '12px 14px', background: '#fff' }}>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
                            <span style={{ fontFamily: SERIF, fontSize: 34, lineHeight: .9, color: scColor }}>{sc == null ? '—' : sc.toFixed(1)}</span>
                            <span style={{ fontSize: 13, color: '#a49b90', fontWeight: 600 }}>/ 10</span>
                          </div>
                          <input type="range" min={1} max={10} step={0.1} value={sc ?? 5} onChange={e => setDayScoreT(dcDay, Number(e.target.value))} style={{ width: '100%', accentColor: scColor, cursor: 'pointer' }} />
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, color: '#a49b90', marginTop: 2 }}><span>1</span><span>5</span><span>10</span></div>
                        </div>
                      </div>
                    ) })()}
                    <div>
                      {secLbl('✍️ Comentario del día')}
                      <textarea value={dayNotesT[dcDay] || ''} onChange={e => setDayNoteT(dcDay, e.target.value)} placeholder="¿Cómo te fue? Lo importante, qué quedó pendiente, cómo te sentiste…"
                        style={{ width: '100%', minHeight: 120, resize: 'vertical', boxSizing: 'border-box', border: '1px solid #e2d9cb', borderRadius: 12, padding: '10px 12px', font: '400 13px/1.5 var(--tiempo-ui, system-ui, sans-serif)', color: '#1c1a17', background: '#fff', outline: 'none' }} />
                    </div>
                  </div>
                </div>
                {/* 📆 HISTORIAL DE CIERRES — un resumen de cómo se cerraron los días anteriores. */}
                {(() => {
                  const closedDays = Object.keys(dayClosedT).filter(d => dayClosedT[d]).sort((a, b) => b.localeCompare(a))
                  if (closedDays.length === 0) return null
                  const shown = dcHistOpen ? closedDays : closedDays.slice(0, 4)
                  const hoursOf = (d: string) => data.history.filter(h => h.date === d && h.area === 'trabajo').reduce((s, h) => s + h.dur, 0)
                  const fmtD = (d: string) => { const dt = new Date(d + 'T00:00:00'); return isNaN(dt.getTime()) ? d : cap(dt.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' })) }
                  return (
                    <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #ece4d6' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                        <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: '#a49b90' }}>📆 Cierres anteriores</span>
                        {closedDays.length > 4 && <button onClick={() => setDcHistOpen(v => !v)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 11px var(--tiempo-ui, system-ui, sans-serif)', color: '#8a4b28' }}>{dcHistOpen ? 'ver menos ▴' : `ver todos (${closedDays.length}) ▾`}</button>}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {shown.map(d => { const sc = dayScoresT[d]; const note = (dayNotesT[d] || '').trim(); const hrs = hoursOf(d); const scColor = sc == null ? '#c9bfae' : sc < 4 ? '#b0522e' : sc < 7 ? '#c2933a' : '#3E6E6E'; return (
                          <div key={'clz:' + d} onClick={() => setTaskDay(d)} title="Abrir el cierre de ese día" style={{ display: 'flex', flexDirection: 'column', gap: 3, padding: '9px 12px', borderRadius: 12, border: d === dcDay ? '1px solid #d9b98e' : '1px solid #ece4d6', background: d === dcDay ? '#f5ece2' : '#fff', cursor: 'pointer' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <span style={{ fontSize: 13, fontWeight: 700, color: '#1c1a17' }}>{fmtD(d)}</span>
                              {hrs > 0 && <span style={{ fontSize: 11, fontWeight: 700, color: '#3E6E6E' }}>⏱ {hmm(hrs)}</span>}
                              {sc != null && <span style={{ fontSize: 11, fontWeight: 800, color: scColor }}>★ {Math.round(sc * 10) / 10}/10</span>}
                              <span style={{ flex: 1 }} />
                              {(() => { const dt = new Date(dayClosedT[d]); return isNaN(dt.getTime()) ? null : <span style={{ fontSize: 10.5, color: '#a49b90' }}>cerrado {dt.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}</span> })()}
                            </div>
                            {note && <div style={{ fontSize: 12, color: '#6b645b', lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{note}</div>}
                          </div>
                        ) })}
                      </div>
                    </div>
                  )
                })()}
                {/* FOOTER: botón para cerrar el día. Si hay pendientes, pregunta a qué día moverlas TODAS. */}
                <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid #ece4d6' }}>
                  {!dcCloseT ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 12.5, color: '#8b8379', fontWeight: 600 }}>{pendingAll.length > 0 ? `${pendingAll.length} ${pendingAll.length === 1 ? 'pendiente' : 'pendientes'} sin cerrar` : 'Cerraste todo ✦'}</span>
                      {dcDay === iso(new Date()) && (
                        <button onClick={() => { const d = addDaysISO(dcDay, 1); setDayCloseT(false); setPlanDay(d); setView('plan'); if (!(data.scheduled || []).some(x => x.date === d)) armarT(d) }} title="Ver (y si aún no está, armar) el presupuesto de mañana" style={{ cursor: 'pointer', marginLeft: 'auto', border: '1px solid #e2d9cb', borderRadius: 11, padding: '10px 16px', font: '700 13px var(--tiempo-ui, system-ui, sans-serif)', background: '#faf7f1', color: '#1c1a17' }}>✨ Armar mañana →</button>
                      )}
                      <button onClick={() => { if (pendingAll.length > 0) setDcCloseT(true); else { markDayClosedT(dcDay, schedNW); celebrateCloseT(); setDayCloseT(false) } }} style={{ cursor: 'pointer', border: 'none', borderRadius: 11, padding: '11px 20px', font: '800 13.5px var(--tiempo-ui, system-ui, sans-serif)', background: 'linear-gradient(135deg,#8a4b28,#6f3c20)', color: '#faf7f1', boxShadow: '0 8px 20px -8px rgba(138,75,40,.6)' }}>{dayClosedT[dcDay] ? '✓ Cerrar de nuevo' : '✓ Cerrar el día'}</button>
                    </div>
                  ) : (
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#1c1a17', marginBottom: 8 }}>¿Mover las {pendingAll.length} pendientes a otro día?</div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {(() => { const t0 = iso(new Date()); const WD = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']; return Array.from({ length: 8 }, (_, k) => addDaysISO(t0, k + (isTodayView ? 1 : 0))).map(d => {
                          const first = d === addDaysISO(t0, isTodayView ? 1 : 0)
                          const lbl = d === t0 ? 'Hoy' : d === addDaysISO(t0, 1) ? 'Mañana' : `${WD[dayIdxMon(d)]} ${Number(d.slice(8))}`
                          return <button key={d} onClick={() => moveAllPending(d)} style={{ cursor: 'pointer', borderRadius: 9, padding: '8px 12px', font: '700 12px var(--tiempo-ui, system-ui, sans-serif)', border: first ? 'none' : '1px solid #e2d9cb', background: first ? 'linear-gradient(135deg,#E7C56B,#c2933a)' : '#fff', color: first ? '#1B1305' : '#6b645b' }}>{lbl}</button>
                        }) })()}
                      </div>
                      <div style={{ display: 'flex', gap: 16, marginTop: 12 }}>
                        <button onClick={() => { markDayClosedT(dcDay, schedNW); celebrateCloseT(); setDcCloseT(false); setDayCloseT(false) }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '700 12.5px var(--tiempo-ui, system-ui, sans-serif)', color: '#8a4b28', padding: 0 }}>No mover · solo cerrar</button>
                        <button onClick={() => setDcCloseT(false)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', font: '600 12.5px var(--tiempo-ui, system-ui, sans-serif)', color: '#a49b90', padding: 0 }}>Cancelar</button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )
      })()}
      {dcCelebrateT && <Confetti count={140} zIndex={9999} />}
      {/* POPUP: planeado vs trabajado, detalle por tarea del día. */}
      {dcCompareT && (() => {
        const dcDay = taskDay
        const hmm = (m: number) => m >= 60 ? `${Math.round(m / 60 * 10) / 10}h` : `${m}m`
        // PLANEADO = lo que AGENDASTE en el Planificador (bloques scheduled). REAL = lo trabajado (historial).
        const sched = (data.scheduled || []).filter(s => (s.date || dcDay) === dcDay && s.area === 'trabajo')
        const tofc = (tid: string) => (allTasks || []).find(x => x.task.id === tid) || null
        const epOKc = (eId?: string) => dcEpicT === 'todas' || eId === dcEpicT
        const schedByTask = (tid: string) => sched.filter(s => s.taskId === tid).reduce((a, b) => a + b.dur, 0)
        const realByTask = (tid: string) => data.history.filter(h => h.date === dcDay && h.taskId === tid).reduce((a, h) => a + h.dur, 0)
        const taskIds = new Set<string>(); sched.forEach(s => { if (s.taskId) taskIds.add(s.taskId) }); data.history.filter(h => h.date === dcDay && h.taskId).forEach(h => taskIds.add(h.taskId!))
        const rows = [...taskIds].map(tid => { const tt = tofc(tid); const name = tt?.task.t || sched.find(s => s.taskId === tid)?.name || data.history.find(h => h.taskId === tid && h.date === dcDay)?.name || 'Actividad'; return { tid, tt, name, color: tt?.color || '#8a4b28', eId: tt?.epicaId, est: schedByTask(tid), real: realByTask(tid), done: tt ? tt.task.status === 'Terminada' : true } }).filter(r => epOKc(r.eId)).sort((a, b) => (b.est + b.real) - (a.est + a.real))
        const genPlan = sched.filter(s => !s.taskId).reduce((a, b) => a + b.dur, 0)
        const genReal = data.history.filter(h => h.date === dcDay && h.area === 'trabajo' && !h.taskId).reduce((a, h) => a + h.dur, 0)
        const showGen = dcEpicT === 'todas' && (genPlan > 0 || genReal > 0)
        const pMin = rows.reduce((s, r) => s + r.est, 0) + (showGen ? genPlan : 0), rMin = rows.reduce((s, r) => s + r.real, 0) + (showGen ? genReal : 0)
        const pPct = pMin > 0 ? Math.min(150, Math.round(rMin / pMin * 100)) : 0
        const over = rows.filter(r => r.est > 0 && r.real > r.est * 1.1).length
        const cmpRow = (key: string, name: string, color: string, est: number, real: number, done: boolean, onClick: (() => void) | null) => {
          const pct = est > 0 ? Math.min(140, Math.round(real / est * 100)) : (real > 0 ? 100 : 0)
          const tone = real === 0 ? '#c9bfae' : (est > 0 && real > est * 1.1) ? '#b0522e' : done ? '#3E6E6E' : '#c2933a'
          const status = est === 0 && real > 0 ? '＋ sin agendar' : real === 0 ? '○ no trabajada' : (est > 0 && real > est * 1.1) ? '⚠ se pasó' : done ? '✓ hecha' : '◐ en curso'
          return (
            <div key={key} onClick={onClick || undefined} title={onClick ? 'Ver la actividad' : undefined} style={{ cursor: onClick ? 'pointer' : 'default' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <span style={{ width: 7, height: 7, borderRadius: 99, background: color, flexShrink: 0 }} />
                <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: '#1c1a17', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                <span style={{ fontSize: 10.5, fontWeight: 700, color: tone, flexShrink: 0 }}>{hmm(real)} / {hmm(est)}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ flex: 1, height: 6, borderRadius: 99, background: '#f0e9dc', overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: tone }} /></div>
                <span style={{ fontSize: 10, color: tone, fontWeight: 700, width: 88, textAlign: 'right', flexShrink: 0 }}>{status}</span>
              </div>
            </div>
          )
        }
        return (
          <div onClick={() => setDcCompareT(false)} style={{ position: 'fixed', inset: 0, zIndex: 92, background: 'rgba(28,26,23,.45)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '30px 16px', overflow: 'auto', fontFamily: 'var(--tiempo-ui), system-ui, sans-serif' }}>
            <div role="dialog" aria-modal="true" aria-label="Planeado vs trabajado" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 560, background: '#faf7f1', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(0,0,0,.6)', overflow: 'hidden' }}>
              <div style={{ height: 4, background: 'linear-gradient(90deg,#8a4b28,#c2933a)' }} />
              <div style={{ padding: '18px 20px 20px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.16em', textTransform: 'uppercase', color: '#a49b90', marginBottom: 4 }}>Planeado vs trabajado</div>
                    <div style={{ fontFamily: SERIF, fontSize: 21, color: '#1c1a17', lineHeight: 1, textTransform: 'capitalize' }}>{longDayOf(dcDay)}</div>
                    <div style={{ marginTop: 6, fontSize: 12.5, color: '#8b8379' }}>Trabajaste <b style={{ color: '#3E6E6E' }}>{hmm(rMin)}</b> de <b style={{ color: '#8a4b28' }}>{hmm(pMin)}</b> agendadas · <b>{pPct}%</b>{over > 0 ? ` · ${over} se pasaron` : ''}</div>
                    <div style={{ marginTop: 3, fontSize: 10.5, color: '#b3a999' }}>“Agendado” = los bloques que pusiste en el Planificador ese día.</div>
                  </div>
                  <button aria-label="Cerrar" onClick={() => setDcCompareT(false)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(28,26,23,.06)', borderRadius: 9, height: 30, width: 30, color: '#8b8379', fontSize: 15 }}>✕</button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {rows.map(r => cmpRow(r.tid, r.name, r.color, r.est, r.real, r.done, r.tt ? () => { const tt = r.tt!; setDcCompareT(false); setEditTask({ epicaId: tt.epicaId, epicaName: tt.epicaName, color: tt.color, task: { ...tt.task } }) } : null))}
                  {showGen && cmpRow('__gen', 'General / sin tarea', '#94A3B8', genPlan, genReal, true, null)}
                  {rows.length === 0 && !showGen && <div style={{ fontSize: 12.5, color: '#a49b90', textAlign: 'center', padding: '8px 0' }}>No agendaste nada este día en el Planificador.</div>}
                </div>
              </div>
            </div>
          </div>
        )
      })()}
      {/* POPUP DE RUTINA (paridad con Épicas): al picar una rutina en el cierre muestra su info + tracker. */}
      {routinePopT && (() => {
        const ep = epicasList.find(e => e.id === routinePopT.epicaId)
        const r = ep?.routines[routinePopT.rIdx]
        if (!ep || !r) return null
        const today0 = iso(new Date())
        const doneOn = (d: string) => { const mon = mondayOfISO(d); const wk = r.weeks?.[mon]; return !!(wk && wk[dayIdxMon(d)]) }
        let streak = 0; for (let k = doneOn(today0) ? 0 : 1; k < 400; k++) { if (doneOn(addDaysISO(today0, -k))) streak++; else break }
        const weekDone = weekRoutines.dates.filter((_, i) => r.weeks?.[weekRoutines.monday]?.[i]).length
        let monthDone = 0; for (let k = 0; k < 30; k++) if (doneOn(addDaysISO(today0, -k))) monthDone++
        let total = 0; for (const mon in (r.weeks || {})) total += (r.weeks![mon] || []).filter(Boolean).length
        const timeTotal = data.history.filter(h => h.name === r.t).reduce((s, h) => s + h.dur, 0)
        const timeToday = data.history.filter(h => h.date === today0 && h.name === r.t).reduce((s, h) => s + h.dur, 0)
        const WD = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
        const tile = (label: string, value: string, sub?: string) => (
          <div style={{ flex: 1, background: '#fff', border: '1px solid #ece4d6', borderRadius: 12, padding: '10px 12px' }}>
            <div style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: '#a49b90' }}>{label}</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginTop: 5 }}><span style={{ fontFamily: SERIF, fontSize: 22, lineHeight: .9, color: '#1c1a17' }}>{value}</span>{sub && <span style={{ fontSize: 10.5, color: '#a49b90' }}>{sub}</span>}</div>
          </div>
        )
        return (
          <div onClick={() => setRoutinePopT(null)} style={{ position: 'fixed', inset: 0, zIndex: 92, background: 'rgba(28,26,23,.45)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 16px', overflow: 'auto', fontFamily: 'var(--tiempo-ui), system-ui, sans-serif' }}>
            <div role="dialog" aria-modal="true" aria-label="Rutina" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 440, background: '#faf7f1', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(0,0,0,.6)', overflow: 'hidden' }}>
              <div style={{ height: 4, background: ep.color }} />
              <div style={{ padding: '18px 20px 20px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.16em', textTransform: 'uppercase', color: '#a49b90', marginBottom: 4 }}>Rutina diaria</div>
                    <div style={{ fontFamily: SERIF, fontSize: 22, lineHeight: 1, color: '#1c1a17' }}>{r.t}</div>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: 12, color: '#8b8379' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: ep.color }} />{ep.name}</div>
                    {streak > 0 && <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 8, marginLeft: 8, borderRadius: 99, padding: '3px 10px', background: 'rgba(194,147,58,0.14)', border: '1px solid rgba(194,147,58,0.35)', font: '800 12px var(--tiempo-ui, system-ui, sans-serif)', color: '#8a4b28' }}>🔥 {streak} {streak === 1 ? 'día' : 'días'}</div>}
                  </div>
                  <button aria-label="Cerrar" onClick={() => setRoutinePopT(null)} style={{ cursor: 'pointer', border: 'none', background: 'rgba(28,26,23,.06)', borderRadius: 9, height: 32, width: 32, color: '#8b8379', fontSize: 16 }}>✕</button>
                </div>
                <div style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: '#a49b90', marginBottom: 6 }}>Esta semana</div>
                <div style={{ display: 'flex', gap: 5, marginBottom: 14 }}>
                  {weekRoutines.dates.map((d, i) => { const on = !!r.weeks?.[weekRoutines.monday]?.[i]; const isTd = d === today0; return (
                    <button key={i} onClick={() => toggleRoutineDay(ep.id, routinePopT.rIdx, weekRoutines.monday, i)} title={`${d}${on ? ' · hecha' : ''}`} style={{ flex: 1, height: 42, borderRadius: 9, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, border: isTd ? '1.5px solid #c2933a' : '1px solid transparent', background: on ? ep.color : '#f2ece0', color: on ? '#fff' : '#a49b90' }}>
                      <span style={{ fontSize: 10, fontWeight: 700 }}>{WD[i]}</span><span style={{ fontSize: 11, fontWeight: 700 }}>{Number(d.slice(8))}</span>
                    </button>
                  )})}
                </div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  {tile('Esta semana', `${weekDone}/7`)}
                  {tile('Últimos 30d', String(monthDone), 'veces')}
                  {tile('Total', String(total), 'veces')}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 12, background: '#fff', border: '1px solid #ece4d6' }}>
                  <div><div style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: '#a49b90' }}>Tiempo dedicado</div><div style={{ fontFamily: SERIF, fontSize: 20, color: '#3E6E6E', marginTop: 3 }}>{timeTotal >= 60 ? `${Math.round(timeTotal / 60 * 10) / 10}h` : `${timeTotal}m`}</div></div>
                  <span style={{ width: 1, height: 34, background: '#ece4d6' }} />
                  <div style={{ fontSize: 11, color: '#8b8379' }}>hoy {timeToday >= 60 ? `${Math.round(timeToday / 60 * 10) / 10}h` : `${timeToday}m`}</div>
                </div>
              </div>
            </div>
          </div>
        )
      })()}
      {editTask && <TaskDetail key={editTask.task.id} info={editTask} epicas={epicasList} allTasks={allTasks} resumenReady={resumenReady} remindReady={remindReady} comentariosReady={comentariosReady} waitingReady={waitingReadyRef.current} featuresReady={featuresReadyRef.current} personas={personas} personaReady={personaReadyRef.current} personaLoading={personaLoading} onOpenPersona={openPersona} blockedByReady={blockedByReadyRef.current} iniciativaIdReady={iniciativaIdReadyRef.current} nextPlanOrder={nextPlanOrderFor} onAutoSave={autoSaveTask} onUnplan={unplanTask} onCreate={createTask} onStart={startTask} onLinkObjetivo={linkObjetivo} onLinkFeatureObjetivo={linkFeatureObjetivo} onCreateFeature={createFeatureQuick} onClose={() => setEditTask(null)} />}

      {personaLoading && !personaDetail && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 95, background: 'rgba(10,22,42,0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ color: '#F3EFE6', font: '700 13px var(--font-ui)' }}>Cargando ficha…</div>
        </div>
      )}
      {personaDetail && (
        <div onClick={() => setPersonaDetail(null)} style={{ position: 'fixed', inset: 0, zIndex: 95, background: 'rgba(10,22,42,0.6)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '20px 14px', overflow: 'auto' }}>
          <div onClick={ev => ev.stopPropagation()} style={{ width: '100%', maxWidth: 960 }}>
            {(() => {
              const linked = (allTasks || []).filter(x => x.task.personaId === personaDetail.persona.id)
              if (!linked.length) return null
              return (
                <div style={{ marginBottom: 12, padding: '12px 16px', borderRadius: 12, background: '#fff', border: '1px solid rgba(15,35,64,0.12)' }}>
                  <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.5)', marginBottom: 8 }}>Tareas ligadas · {linked.length}</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {linked.map(x => (
                      <button key={x.task.id} onClick={() => { setPersonaDetail(null); setEditTask(x) }}
                        style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', textAlign: 'left', border: 'none', background: 'rgba(15,35,64,0.03)', borderRadius: 8, padding: '7px 10px' }}>
                        <span style={{ width: 7, height: 7, borderRadius: 99, background: x.color, flexShrink: 0 }} />
                        <span style={{ flex: 1, fontSize: 12.5, fontWeight: 600, color: '#16365F' }}>{x.task.t}</span>
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.45)' }}>{x.epicaName}</span>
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
      {histIdx !== null && data.history[histIdx] && <HistoryEditor row={data.history[histIdx]} idx={histIdx} onSave={saveHist} onDelete={delHist} onReopen={reopenTask} onSyncDone={syncHistDone} onResume={resumeActivity} onPause={applyPauseToHist} onClearPause={clearHistPause} onClose={() => setHistIdx(null)} />}

      {/* Popup: el costo de empezar ahora */}
      {costOpen && !V.hasSession && (
        <div onClick={() => setCostOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(28,26,23,.34)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 90 }}>
          <div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="El costo de empezar ahora" style={{ width: 'min(460px,100%)', background: '#faf7f1', border: '1px solid #e7dfd2', borderRadius: 24, padding: 26, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={LBL}>antes de empezar, mira el costo</span>
              <button onClick={() => setCostOpen(false)} style={{ border: 'none', background: 'transparent', fontSize: 22, color: '#a49b90', cursor: 'pointer', lineHeight: 1 }}>×</button>
            </div>
            {selTask && <span style={{ fontSize: 14, color: '#8a4b28', lineHeight: 1.5 }}>Vas a trabajar en <b>{selTask.task.t}</b> · {selTask.epicaName}. Al terminar se marca hecha en Épicas.</span>}
            {selMeeting && <span style={{ fontSize: 14, color: '#8a4b28', lineHeight: 1.5 }}>Vas a registrar <b>{selMeeting.name}</b> ({hm(selMeeting.dur)}).</span>}
            {!selTask && !selMeeting && <span style={{ fontSize: 14, color: '#6b645b', lineHeight: 1.5 }}>Un bloque de <b>{act}</b>. Ajusta cuánto va a durar y mira el costo.</span>}

            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ fontFamily: SERIF, fontSize: 56, lineHeight: .9 }}>{V.durLabel}</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, textAlign: 'right' }}>
                <span style={{ ...LBL, letterSpacing: '.1em' }}>terminarías</span>
                <span style={{ fontFamily: SERIF, fontSize: 30, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{V.endLabel}</span>
              </div>
            </div>
            <input type="range" min={15} max={420} step={15} value={dur} onChange={e => setDur(Number(e.target.value))} aria-label="Duración del bloque" aria-valuetext={`${hm(dur)}, terminarías ${V.endLabel}${V.hitAny ? `, invade ${V.afectados.map(a => a.name.toLowerCase()).join(' y ')}` : ', sin costo'}`} style={{ width: '100%', height: 26, accentColor: '#b4653a' }} />

            <div style={{ borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 8, background: V.verdictBg, border: `1px solid ${V.verdictBorder}` }}>
              <span style={{ ...LBL, color: V.verdictFg }}>{V.verdictKicker}</span>
              <span style={{ fontFamily: SERIF, fontSize: 22, lineHeight: 1.2 }}>{V.verdictTitle}</span>
              <span style={{ fontSize: 14, lineHeight: 1.5, color: '#4c4741' }}>{V.verdictText}</span>
            </div>
            {V.hitAny && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <span style={{ ...LBL, letterSpacing: '.1em' }}>sacrificarías</span>
                {V.afectados.map((a, i) => <span key={i} style={{ fontSize: 13.5, color: '#8a3c2a', fontWeight: 500 }}>{a.name} {a.detail}{i < V.afectados.length - 1 ? ' ·' : ''}</span>)}
              </div>
            )}
            <span style={{ fontSize: 12.5, color: '#6f8256', lineHeight: 1.45 }}>{V.cutoff != null && V.cutoff > now
              ? <>⏳ Hora de corte: empieza a más tardar <b>{V.cutoffLabel}</b> para no tocar tu rutina.</>
              : <span style={{ color: '#8a3c2a' }}>⏳ Ya no cabe {V.durLabel} sin tocar tu rutina.</span>}</span>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 2 }}>
              <div onClick={() => { start(); setCostOpen(false) }} style={{ flex: 1, minWidth: 160, textAlign: 'center', background: '#1c1a17', color: '#faf7f1', borderRadius: 999, padding: 15, fontSize: 15, fontWeight: 500, cursor: 'pointer' }}>Empezar {V.durLabel}</div>
              <div onClick={() => { if (V.safeMax >= 1) setDur(V.safeMax) }} title={V.altLabel} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #ddd4c6', borderRadius: 999, padding: '15px 20px', fontSize: 14, cursor: V.safeMax >= 1 ? 'pointer' : 'default', whiteSpace: 'nowrap', opacity: V.safeMax >= 1 ? 1 : 0.5 }}>{V.altLabel}</div>
            </div>
          </div>
        </div>
      )}

      {/* Sesión minimizada: pastilla compacta abajo-derecha (clic para reabrir el popup) */}
      {V.hasSession && sessionMin && (
        <button onClick={() => setSessionMin(false)} title="Abrir la sesión en curso" className="t-abovenav" style={{ position: 'fixed', right: 20, bottom: 20, zIndex: 80, display: 'flex', alignItems: 'center', gap: 10, background: '#1c1a17', color: '#faf7f1', border: 'none', borderRadius: 999, padding: '11px 16px 11px 14px', boxShadow: '0 14px 34px -12px rgba(0,0,0,.55)', cursor: 'pointer' }}>
          <span style={{ width: 9, height: 9, borderRadius: 999, background: V.sessionPaused ? '#d98a55' : '#6f8256', display: 'block', flexShrink: 0, boxShadow: V.sessionPaused ? 'none' : '0 0 0 3px rgba(111,130,86,.25)' }} />
          <span style={{ fontFamily: SERIF, fontSize: 20, lineHeight: 1 }}>{V.sessionElapsedLabel}</span>
          <span style={{ fontSize: 13, color: '#cdc4b8', maxWidth: 130, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{V.sessionName}</span>
          <span style={{ fontSize: 15, color: '#a49b90', marginLeft: 2 }}>▴</span>
        </button>
      )}

      {/* Popup flotante de la sesión en curso (siempre visible mientras corre) */}
      {V.hasSession && !sessionMin && (
        <div className="t-abovenav" style={{ position: 'fixed', right: 20, bottom: 20, zIndex: 80, width: 'min(340px, calc(100vw - 40px))', background: '#1c1a17', color: '#faf7f1', borderRadius: 22, padding: 20, boxShadow: '0 22px 55px -15px rgba(0,0,0,.55)', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ ...LBL, color: V.sessionPaused ? '#d98a55' : '#a49b90' }}>{V.sessionPaused ? '⏸ en pausa' : 'en curso'}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12.5, color: '#a49b90' }} title="Corrige la hora en que empezaste (ajusta el tiempo que lleva corriendo)">empezó
                <HoraInicioInput value={sessStartMin} onCommit={setSessionStart} style={{ background: 'transparent', border: '1px solid #4a443c', borderRadius: 8, color: '#faf7f1', padding: '2px 5px', fontSize: 12.5, fontVariantNumeric: 'tabular-nums', colorScheme: 'dark' }} />
              </label>
              <button onClick={() => setSessionMin(true)} title="Minimizar (queda como pastilla)" aria-label="Minimizar la sesión" style={{ border: '1px solid #4a443c', background: 'transparent', color: '#cdc4b8', borderRadius: 999, width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, lineHeight: 1, cursor: 'pointer', flexShrink: 0 }}>–</button>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 16, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{V.sessionName}</span>
            <span style={{ fontFamily: SERIF, fontSize: 48, lineHeight: .9, opacity: V.sessionPaused ? 0.55 : 1 }}>{V.sessionElapsedLabel}</span>
            {(() => { const s = data.session!; const prior = priorForSession(s); if (prior <= 0) return null; const el = Math.max(0, sessionElapsed(s, now)); return <span style={{ fontSize: 12, color: '#E7C56B' }}>+{hm(prior)} de antes · {hm(prior + el)} en total en la tarea</span> })()}
            <span style={{ fontSize: 12.5, color: '#cdc4b8', lineHeight: 1.45 }}>{V.sessionNote}</span>
          </div>
          <button onClick={() => setFocusOpen(true)} style={{ border: '1px solid #4a443c', background: 'rgba(231,197,107,0.10)', color: '#E7C56B', borderRadius: 999, padding: '9px 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>🎯 Modo foco</button>
          {!V.sessionOpen && (
            <div style={{ height: 5, background: '#35302a', borderRadius: 999, overflow: 'hidden' }}>
              <div style={{ width: `${V.sessionPct}%`, height: '100%', background: '#d98a55', borderRadius: 999, transition: 'width .3s' }} />
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <div onClick={V.sessionPaused ? resumeSession : pauseSession} style={{ flex: 1, minWidth: 110, textAlign: 'center', background: V.sessionPaused ? 'linear-gradient(135deg,#E7C56B,#C2933A)' : '#35302a', color: V.sessionPaused ? '#1B1305' : '#faf7f1', borderRadius: 999, padding: '11px 12px', fontSize: 13.5, fontWeight: 600, cursor: 'pointer' }}>{V.sessionPaused ? '▶ Reanudar' : '⏸ Pausar'}</div>
            <div onClick={() => finish(false)} style={{ flex: 1, minWidth: 100, textAlign: 'center', background: '#faf7f1', color: '#1c1a17', borderRadius: 999, padding: '11px 12px', fontSize: 13.5, fontWeight: 500, cursor: 'pointer' }}>Terminar</div>
            {(data.session?.taskId || data.session?.routineRef) && <div onClick={() => finish(true)} title={data.session?.routineRef ? 'Registra el tiempo y marca la rutina hecha hoy' : undefined} style={{ textAlign: 'center', border: '1px solid #4a443c', borderRadius: 999, padding: '11px 12px', fontSize: 12.5, cursor: 'pointer' }}>✓ y hecha</div>}
            {!V.sessionOpen && <div onClick={extend} style={{ textAlign: 'center', border: '1px solid #4a443c', borderRadius: 999, padding: '11px 12px', fontSize: 12.5, cursor: 'pointer' }}>+15m</div>}
            <div onClick={cancel} title="Descartar" style={{ textAlign: 'center', border: '1px solid #4a443c', borderRadius: 999, padding: '11px 12px', fontSize: 12.5, color: '#a49b90', cursor: 'pointer' }}>Descartar</div>
          </div>
        </div>
      )}

      {/* Modo foco: overlay a pantalla completa con temporizador grande y Pomodoro opcional */}
      {focusOpen && V.hasSession && (() => {
        const s = data.session!
        const el = sessionElapsed(s, now)
        const cycle = Math.floor(el / 30) + 1
        const pos = el % 30
        const inBreak = pos >= 25
        const phaseRemain = Math.max(0, inBreak ? 30 - pos : 25 - pos)
        const phasePct = inBreak ? ((pos - 25) / 5) * 100 : (pos / 25) * 100
        const focusTask = s.taskId ? (allTasks || []).find(x => x.task.id === s.taskId) : null
        const focusSubs = focusTask?.task.subtasks || []
        const subsDone = focusSubs.filter(x => x.done).length
        // Acumulado de la tarea: lo YA registrado en sesiones previas + lo de esta sesión.
        const prior = priorForSession(s)
        const totalTask = prior + Math.max(0, el)
        // Planeado (cuánto se estima que dure): por dificultad de la tarea, o si no, la duración
        // planeada de ESTA sesión (la que fijaste al empezar). Así siempre se ve "cuánto va a durar".
        const planned = focusTask?.task.difficulty ? durByDiff(focusTask.task) : (s.dur || 0)
        const plannedPct = planned ? Math.min(100, Math.round((totalTask / planned) * 100)) : 0
        const overPlan = planned > 0 && totalTask > planned
        // Hora actual + (si la sesión tenía duración planeada) a qué hora terminaría.
        const nowClock = clock(Math.round(now))
        const sitPlan = s.dur   // duración planeada de ESTA sesión (0 = contador libre)
        const sitRemain = Math.max(0, sitPlan - Math.max(0, el))
        const endClock = clock(Math.round(now) + sitRemain)
        const overSit = sitPlan > 0 && Math.max(0, el) >= sitPlan
        return (
          <div style={{ position: 'fixed', inset: 0, zIndex: 120, background: 'radial-gradient(120% 120% at 50% 0%, #26221d 0%, #17140f 60%, #0f0d0a 100%)', color: '#faf7f1', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, gap: 22 }}>
            <button onClick={() => setFocusOpen(false)} title="Salir del modo foco (Esc)" style={{ position: 'absolute', top: 20, right: 22, border: '1px solid #3a352e', background: 'transparent', color: '#a49b90', borderRadius: 999, padding: '9px 16px', fontSize: 13.5, cursor: 'pointer' }}>✕ Salir</button>
            <span style={{ fontSize: 12, letterSpacing: '.14em', textTransform: 'uppercase', color: pomoOn ? (inBreak ? '#8fae74' : '#E7C56B') : '#a49b90' }}>{V.sessionPaused ? '⏸ en pausa' : pomoOn ? (inBreak ? '🌿 descanso' : '🎯 foco') : 'en curso'}</span>
            <span style={{ fontSize: 'clamp(18px,3vw,26px)', fontWeight: 500, textAlign: 'center', maxWidth: 700, lineHeight: 1.2 }}>{V.sessionName}</span>
            <span style={{ fontSize: 14, color: '#a49b90' }}>🕐 son las {nowClock}{sitPlan > 0 ? (overSit ? ` · pasaste tu plan de ${hm(sitPlan)}` : <> · terminarías a las <b style={{ color: '#cdc4b8' }}>{endClock}</b></>) : ' · contador libre'}</span>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#a49b90' }} title="Corrige la hora en que empezaste (ajusta el tiempo que lleva corriendo)">empezó
              <HoraInicioInput value={sessStartMin} onCommit={setSessionStart} style={{ background: 'transparent', border: '1px solid #3a352e', borderRadius: 8, color: '#faf7f1', padding: '3px 7px', fontSize: 13, fontVariantNumeric: 'tabular-nums', colorScheme: 'dark' }} />
            </label>
            <span style={{ fontFamily: SERIF, fontSize: 'clamp(88px,20vw,190px)', lineHeight: .82, letterSpacing: '-.02em', opacity: V.sessionPaused ? 0.5 : 1 }}>{V.sessionElapsedLabel || '0m'}</span>
            {/* Acumulado de la tarea (retomar) + planeado vs real */}
            {(prior > 0 || planned > 0) && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 9, width: 'min(460px,90vw)', marginTop: -6 }}>
                <span style={{ fontSize: 14.5, color: '#cdc4b8', textAlign: 'center' }}>
                  {prior > 0
                    ? <>En total <b style={{ color: '#faf7f1' }}>{hm(totalTask)}</b> en la tarea · <span style={{ color: '#E7C56B' }}>{hm(prior)} antes</span> + {hm(Math.max(0, el))} ahora</>
                    : <>Llevas <b style={{ color: '#faf7f1' }}>{hm(totalTask)}</b> en la tarea</>}
                </span>
                {planned > 0 && (
                  <>
                    <div style={{ width: '100%', height: 7, background: '#2a251f', borderRadius: 999, overflow: 'hidden' }}>
                      <div style={{ width: `${Math.max(3, plannedPct)}%`, height: '100%', background: overPlan ? 'linear-gradient(90deg,#C2933A,#d98a55)' : 'linear-gradient(90deg,#6f8256,#8fae74)', borderRadius: 999, transition: 'width .4s' }} />
                    </div>
                    <span style={{ fontSize: 12.5, color: overPlan ? '#d98a55' : '#8b8379' }}>
                      {overPlan
                        ? `Planeado ${hm(planned)} · te pasaste ${hm(totalTask - planned)}`
                        : `Planeado ${hm(planned)} · quedan ${hm(planned - totalTask)} (${plannedPct}%)`}
                    </span>
                  </>
                )}
              </div>
            )}
            {pomoOn && !V.sessionPaused && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, width: 'min(460px,90vw)' }}>
                <span style={{ fontSize: 15, color: inBreak ? '#8fae74' : '#E7C56B' }}>{inBreak ? `Descanso · quedan ${hm(phaseRemain)}` : `Bloque ${cycle} · quedan ${hm(phaseRemain)} de foco`}</span>
                <div style={{ width: '100%', height: 8, background: '#2a251f', borderRadius: 999, overflow: 'hidden' }}>
                  <div style={{ width: `${phasePct}%`, height: '100%', background: inBreak ? 'linear-gradient(90deg,#6f8256,#8fae74)' : 'linear-gradient(90deg,#C2933A,#E7C56B)', borderRadius: 999, transition: 'width .5s' }} />
                </div>
                <span style={{ fontSize: 12.5, color: '#8b8379' }}>Ciclos de 25 min de foco · 5 de descanso · te aviso en cada cambio</span>
              </div>
            )}
            {!pomoOn && !V.sessionOpen && (
              <div style={{ width: 'min(460px,90vw)', height: 6, background: '#2a251f', borderRadius: 999, overflow: 'hidden' }}>
                <div style={{ width: `${V.sessionPct}%`, height: '100%', background: '#d98a55', borderRadius: 999, transition: 'width .3s' }} />
              </div>
            )}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
              <button onClick={() => setPomoOn(v => !v)} title="Técnica Pomodoro: trabaja en bloques de 25 min de foco + 5 min de descanso, con aviso en cada cambio. Actívalo para que el temporizador te guíe." style={{ border: `1px solid ${pomoOn ? '#C2933A' : '#3a352e'}`, background: pomoOn ? 'rgba(231,197,107,0.12)' : 'transparent', color: pomoOn ? '#E7C56B' : '#cdc4b8', borderRadius: 999, padding: '13px 20px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>🍅 Pomodoro {pomoOn ? 'activado' : 'apagado'}</button>
              <button onClick={V.sessionPaused ? resumeSession : pauseSession} style={{ border: 'none', background: V.sessionPaused ? 'linear-gradient(135deg,#E7C56B,#C2933A)' : '#35302a', color: V.sessionPaused ? '#1B1305' : '#faf7f1', borderRadius: 999, padding: '13px 22px', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>{V.sessionPaused ? '▶ Reanudar' : '⏸ Pausar'}</button>
              {!V.sessionOpen && <button onClick={extend} style={{ border: '1px solid #3a352e', background: 'transparent', color: '#cdc4b8', borderRadius: 999, padding: '13px 20px', fontSize: 14, cursor: 'pointer' }}>+15m</button>}
              <button onClick={() => finish(false)} style={{ border: 'none', background: '#faf7f1', color: '#1c1a17', borderRadius: 999, padding: '13px 22px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>Terminar</button>
              {(data.session?.taskId || data.session?.routineRef) && <button onClick={() => finish(true)} title={data.session?.routineRef ? 'Registra el tiempo y marca la rutina hecha hoy' : undefined} style={{ border: '1px solid #6f8256', background: 'rgba(111,130,86,0.15)', color: '#a9c48c', borderRadius: 999, padding: '13px 20px', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>✓ y hecha</button>}
            </div>

            {/* Subtareas de la tarea en foco: márcalas conforme avanzas y agrega nuevas sin salir del foco.
                Se muestra SIEMPRE que la sesión venga de una tarea de Épicas (aunque aún no tenga subtareas). */}
            {focusTask && (
              <FocusSubtasks
                subs={focusSubs}
                done={subsDone}
                onToggle={key => toggleSubtaskOf(focusTask.task.id!, focusTask.epicaId, key)}
                onAdd={text => addSubtaskOf(focusTask.task.id!, focusTask.epicaId, text)}
                onMove={(key, dir) => moveSubtaskOf(focusTask.task.id!, focusTask.epicaId, key, dir)}
              />
            )}
            {focusTask && (
              <FocusExtras
                due={focusTask.task.due || ''}
                plan={focusTask.task.plan || ''}
                links={focusTask.task.links || []}
                comentarios={focusTask.task.comentarios || []}
                onPatch={patch => patchFocusTask(focusTask.task.id!, focusTask.epicaId, patch)}
                onAddLink={(label, url) => addLinkOf(focusTask.task.id!, focusTask.epicaId, label, url)}
                onAddComment={text => addCommentOf(focusTask.task.id!, focusTask.epicaId, text)}
              />
            )}
          </div>
        )
      })()}

      {/* Selector para agendar una tarea (de Épicas) o actividad libre a una hora del día */}
      {scheduleAt !== null && <ScheduleModal tasks={tasks} defaultStart={scheduleAt} presetTaskId={schedulePreset} presetName={scheduleName} existing={[...(data.scheduled || []).filter(s => (s.date || taskDay) === taskDay).map(s => ({ name: s.name, start: s.start, dur: s.dur })), ...meetings.filter(m => m.date === taskDay).map(m => ({ name: m.name, start: m.start, dur: m.dur }))]} onSchedule={scheduleActivity} onClose={() => { setScheduleAt(null); setSchedulePreset(null); setScheduleName(null) }} />}

      {/* Detalle de una junta del calendario */}
      {meetView && (
        <div onClick={() => setMeetView(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(28,26,23,.34)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 92 }}>
          <div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Detalle de la junta" style={{ width: 'min(460px,100%)', maxHeight: '90vh', overflowY: 'auto', background: '#faf7f1', border: '1px solid #e7dfd2', borderRadius: 24, padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <span style={{ fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase', color: '#2E5A9E', fontWeight: 700, border: '1px solid rgba(46,90,158,0.3)', borderRadius: 999, padding: '3px 9px' }}>🗓 junta · calendario</span>
              <button onClick={() => setMeetView(null)} style={{ border: 'none', background: 'transparent', fontSize: 22, color: '#a49b90', cursor: 'pointer', lineHeight: 1 }}>×</button>
            </div>
            <span style={{ fontFamily: SERIF, fontSize: 26, lineHeight: 1.15, color: '#1c1a17' }}>{meetView.name}</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, color: '#4c4741' }}>
              <span style={{ textTransform: 'capitalize' }}>🗓 {longDayOf(meetView.date)}</span>
              <span>🕐 {clock(meetView.start)}–{clock(meetView.start + meetView.dur)} · {hm(meetView.dur)}</span>
              {meetView.location && <span>📍 {meetView.location}</span>}
            </div>
            {meetView.description && meetView.description.trim() && <MeetingDescription raw={meetView.description} />}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
              {meetView.hangoutLink && <a href={meetView.hangoutLink} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none', background: '#1c1a17', color: '#faf7f1', borderRadius: 999, padding: '10px 15px', fontSize: 13.5, fontWeight: 500 }}>Unirse a Meet ↗</a>}
              {meetView.htmlLink && <a href={meetView.htmlLink} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none', border: '1px solid #e2d9cb', color: '#2E5A9E', borderRadius: 999, padding: '10px 15px', fontSize: 13.5, fontWeight: 500 }}>Abrir en Google Calendar ↗</a>}
              {isTodayView && meetView.date === today && <button onClick={() => { const m = meetView; setMeetView(null); beginSession({ name: m.name, area: 'personas', start: Math.round(now), dur: m.dur }) }} style={{ border: '1px solid rgba(46,90,158,0.35)', background: 'rgba(46,90,158,0.08)', color: '#2E5A9E', borderRadius: 999, padding: '10px 15px', fontSize: 13.5, fontWeight: 600, cursor: 'pointer' }}>▶ Empezar</button>}
            </div>
          </div>
        </div>
      )}

      {/* Aviso: llegó la hora de algo que agendaste. ¿Iniciar ahora? */}
      {dueSched && !V.hasSession && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,26,23,.34)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 95 }}>
          <div role="dialog" aria-modal="true" aria-label="Es hora de tu actividad agendada" style={{ width: 'min(420px,100%)', background: '#faf7f1', border: '1px solid #e7dfd2', borderRadius: 24, padding: 26, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <span style={LBL}>llegó la hora de lo que agendaste</span>
            <span style={{ fontFamily: SERIF, fontSize: 30, lineHeight: 1.1 }}>{dueSched.name}</span>
            <span style={{ fontSize: 14, color: '#6b645b', lineHeight: 1.5 }}>La agendaste para las <b>{clock(dueSched.start)}</b> · {hm(dueSched.dur)}{dueSched.taskId ? '. Al terminar se marca hecha en Épicas.' : '.'} ¿La inicias ahora?</span>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 2 }}>
              <div onClick={() => startScheduled(dueSched)} style={{ flex: 1, minWidth: 150, textAlign: 'center', background: '#1c1a17', color: '#faf7f1', borderRadius: 999, padding: 14, fontSize: 15, fontWeight: 500, cursor: 'pointer' }}>▶ Iniciar ahora</div>
              <div onClick={() => dismissSched(dueSched.id)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #ddd4c6', borderRadius: 999, padding: '14px 18px', fontSize: 14, cursor: 'pointer', whiteSpace: 'nowrap' }}>Ahora no</div>
              <div onClick={() => { removeScheduled(dueSched.id); dismissSched(dueSched.id) }} title="Quitar de agendados" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #ddd4c6', borderRadius: 999, padding: '14px 16px', fontSize: 14, color: '#a49b90', cursor: 'pointer', whiteSpace: 'nowrap' }}>Quitar</div>
            </div>
          </div>
        </div>
      )}

      {/* Toast "deshacer" tras borrar (registro / bloque / agendado) */}
      {undo && (
        <div className="t-abovenav" style={{ position: 'fixed', left: '50%', bottom: 20, transform: 'translateX(-50%)', zIndex: 121, background: '#1c1a17', color: '#faf7f1', borderRadius: 999, padding: '10px 16px', boxShadow: '0 16px 44px -14px rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', gap: 14, fontSize: 13, maxWidth: 'calc(100vw - 32px)' }}>
          <span>{undo.msg}</span>
          <button onClick={() => { undo.fn(); setUndo(null); if (undoTimer.current) clearTimeout(undoTimer.current) }} style={{ border: 'none', background: 'transparent', color: '#E7C56B', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>Deshacer</button>
        </div>
      )}

      {/* Aviso informativo (sin "Deshacer"): una acción de sesión esperó a que cargue el estado del servidor. */}
      {syncNote && (
        <div role="status" style={{ position: 'fixed', left: '50%', top: 'calc(14px + env(safe-area-inset-top))', transform: 'translateX(-50%)', zIndex: 122, background: '#1c1a17', color: '#faf7f1', borderRadius: 999, padding: '10px 16px', boxShadow: '0 16px 44px -14px rgba(0,0,0,.55)', fontSize: 13, maxWidth: 'calc(100vw - 32px)', textAlign: 'center' }}>
          Cargando tu estado… intenta de nuevo en unos segundos
        </div>
      )}

      {/* Aviso de guardado fallido (sin red / error): nada se pierde en localStorage, pero avisa. */}
      {saveErr && (
        <div className="t-abovenav" style={{ position: 'fixed', left: 16, bottom: 16, zIndex: 120, maxWidth: 'min(360px, calc(100vw - 32px))', background: '#8a3c2a', color: '#faf7f1', borderRadius: 14, padding: '12px 14px', boxShadow: '0 16px 44px -14px rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', gap: 12, fontSize: 13 }}>
          <span style={{ flex: 1, lineHeight: 1.4 }}>⚠ No se pudo guardar el último cambio. Revisa tu conexión.{saveErrMsg && <><br /><span style={{ fontSize: 11.5, opacity: .85, fontFamily: 'monospace' }}>{saveErrMsg}</span></>}</span>
          <button onClick={() => { const items = [...pendingSync.current.values()]; items.forEach(v => syncTask(v.epicaId, v.task)); if (!syncedRef.current) repullRef.current(); else save({}) }} style={{ border: '1px solid rgba(255,255,255,.45)', background: 'transparent', color: '#faf7f1', borderRadius: 999, padding: '6px 12px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', flexShrink: 0 }}>Reintentar</button>
        </div>
      )}
    </div>
  )
}
