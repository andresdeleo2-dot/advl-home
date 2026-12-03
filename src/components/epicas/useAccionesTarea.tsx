'use client'

import { FEATURE_COLORS } from './estilos'
import { clone, prioFromDue, relLong, Prio, Dif, todayISO, completeRecurring, addDays, upsertProgressPct, uid, hexA } from './core'
import { conNulos } from './sincronizar'
import { estMinOf, fmtEst, EST_PRESETS, fmtCustom, parseEst } from './orden'
import { iniEsDelFeature } from '@/lib/ordenRoadmap'
import { markWaitSince, readWaitSince } from '@/lib/waiting'
import { relocateDayPlan, applyPlanStatus, DRAFT_CACHE_KEY, editorSlice } from './planDia'
import { sanitizeHtml } from '@/lib/sanitize'
import { type CSSProperties } from 'react'
import { type EpicaTask, type Epica, type EpicaTaskLink, type EpicaDayPlan, type EpicaRepeat, type EpicaMilestone, type EpicaFeature } from '@/lib/supabase'
import type { Dispatch, RefObject, SetStateAction } from 'react'
import type { Persona, Vida } from '@/lib/persona-card'
import type { EpicasDatos } from './useEpicas'

/* ─── Acciones de tarea ─────────────────────────────────────────────────
   Todo lo que cambia una tarea desde la ficha, el editor y las filas: estado,
   prioridad, avance, plan, fechas, subtareas, comentarios, links, feature,
   persona, espera… Salió de EpicasDashboard.tsx el 2026-12-03 tal cual (paso 3a
   de docs/plan-partir-epicas.md). Recibe los datos (useEpicas) y el estado de
   pantalla que estas acciones leen o cambian; no guarda estado propio. */

export type UiAcciones = {
  activeEpics: Epica[]
  draftCacheRef: RefObject<Record<string, { draft: EpicaTask; target: string; }>>
  editOpenSnapshotRef: RefObject<EpicaTask | null>
  estCustomId: string | null
  featQuickAdd: boolean
  featQuickName: string
  progressPending: RefObject<{ id: string; tasks: EpicaTask[]; } | null>
  progressTimer: RefObject<ReturnType<typeof setTimeout> | null>
  setBacklogSel: Dispatch<SetStateAction<Set<string>>>
  setEstCustomId: Dispatch<SetStateAction<string | null>>
  setFeatQuickAdd: Dispatch<SetStateAction<boolean>>
  setFeatQuickName: Dispatch<SetStateAction<string>>
  setFeaturedId: Dispatch<SetStateAction<string | null>>
  setFichaTamState: Dispatch<SetStateAction<"chica" | "grande">>
  setPersonaDetail: Dispatch<SetStateAction<{ persona: Persona; recuerdos: Vida[]; } | null>>
  setPersonaLoading: Dispatch<SetStateAction<string | null>>
  setPrioMenu: Dispatch<SetStateAction<string | null>>
  setRowMenu: Dispatch<SetStateAction<string | null>>
  setTaskDraft: Dispatch<SetStateAction<EpicaTask>>
  setTaskEdit: Dispatch<SetStateAction<{ epicId: string; tid: string | null; } | null>>
  setTaskEditTarget: Dispatch<SetStateAction<string>>
  setWaitSince: Dispatch<SetStateAction<Record<string, string>>>
  today: string
  viewDate: string
  waitSince: Record<string, string>
}

export function useAccionesTarea(datos: EpicasDatos, ui: UiAcciones) {
  const { blockedByReady, comentariosReady, dayPlansReady, epics, epicsRef, estMinReady, featuresReady, iniciativaIdReady, loadEpics, patchEpic, personaReady, remindReady, resumenReady, setEpics, showToast, snapshot, undoToast, waitingReady, waitingTaskReady } = datos
  const { activeEpics, draftCacheRef, editOpenSnapshotRef, estCustomId, featQuickAdd, featQuickName, progressPending, progressTimer, setBacklogSel, setEstCustomId, setFeatQuickAdd, setFeatQuickName, setFeaturedId, setFichaTamState, setPersonaDetail, setPersonaLoading, setPrioMenu, setRowMenu, setTaskDraft, setTaskEdit, setTaskEditTarget, setWaitSince, today, viewDate, waitSince } = ui
  const setFichaTam = (v: 'grande' | 'chica') => { setFichaTamState(v); try { localStorage.setItem('epicas.fichaTam.v1', v) } catch { /* noop */ } }
  const openPersona = async (id: string) => {
    setPersonaLoading(id)
    try { const j = await fetch(`/api/persona/${id}`).then(r => r.json()); if (j?.ok) setPersonaDetail({ persona: j.persona, recuerdos: j.recuerdos || [] }) } catch { /* noop */ }
    setPersonaLoading(null)
  }
  /** Resuelve una referencia estable (épica + id de tarea) al índice actual.
   *  Devuelve null si la tarea ya no existe: así una referencia abierta (modal,
   *  selección) simplemente deja de aplicar en vez de apuntar a otra tarea. */
  const findTask = (eId: string, tid: string) => {
    const e = epics.find(x => x.id === eId)
    if (!e) return null
    const i = (e.tasks || []).findIndex(t => t.id === tid)
    return i < 0 ? null : { e, t: e.tasks[i], i }
  }
  /** Busca una tarea por su id SOLO (sin saber de qué épica es) — para resolver dependencias
   *  ("esperas a" apunta sólo al id de la tarea, no a su épica). */
  const findTaskById = (tid?: string) => {
    if (!tid) return null
    for (const e of activeEpics) { const i = (e.tasks || []).findIndex(t => t.id === tid); if (i >= 0) return { e, t: e.tasks[i], i } }
    return null
  }
  /** Igual, pero contra el ref (para handlers async fuera del render). */
  const findTaskRef = (eId: string, tid: string) => {
    const e = epicsRef.current.find(x => x.id === eId)
    if (!e) return null
    const i = (e.tasks || []).findIndex(t => t.id === tid)
    return i < 0 ? null : { e, t: e.tasks[i], i }
  }
  // planOrder máximo de CUALQUIER día (el modal y "Mover a…" planean a fechas ≠ viewDate)
  const maxPlanOrderFor = (dateISO: string) => {
    let m = 0
    epicsRef.current.forEach(e => (e.tasks || []).forEach(t => { if (t.plan === dateISO) m = Math.max(m, t.planOrder ?? 0) }))
    return m
  }
  // Días que llevas con una tarea (desde que la creaste; si no hay fecha de creación, desde que la planeaste).
  const diasCon = (t: EpicaTask): number => {
    const desde = t.createdAt || t.plan
    if (!desde) return 0
    const d = Math.floor((new Date(today + 'T00:00:00').getTime() - new Date(desde + 'T00:00:00').getTime()) / 86400000)
    return d > 0 ? d : 0
  }
  // Planea (o mueve) una tarea a un día. Lee maxPlanOrderFor ANTES de mutar,
  // así la propia tarea (con su plan viejo) no infla el conteo del día destino.
  const planTaskToDay = (e: Epica, i: number, dayISO: string, opts?: { toast?: boolean; fromDay?: string }) => {
    const tasks = clone(e.tasks)
    const prev = tasks[i].plan
    tasks[i].plan = dayISO
    if (!tasks[i].priority) tasks[i].priority = prioFromDue(tasks[i].due)
    if (prev !== dayISO || tasks[i].planOrder == null) tasks[i].planOrder = maxPlanOrderFor(dayISO) + 1000
    relocateDayPlan(tasks[i], opts?.fromDay ?? prev ?? '', dayISO)   // lleva la sesión del día de origen
    applyPlanStatus(tasks[i], dayISO)
    const snaps = opts?.toast ? snapshot([e.id]) : []
    patchEpic(e.id, { tasks })
    if (opts?.toast && dayISO !== viewDate) undoToast(`Movida a ${relLong(dayISO).toLowerCase()}`, snaps)
  }
  const setPriority = (e: Epica, i: number, p: Prio) => {
    const tasks = clone(e.tasks); tasks[i].priority = p
    patchEpic(e.id, { tasks }); setPrioMenu(null); setRowMenu(null)
  }
  // Fija (o quita, si repites la misma) la dificultad de una tarea
  const setDifficulty = (e: Epica, i: number, d: Dif) => {
    const tasks = clone(e.tasks)
    if (tasks[i].difficulty === d) delete tasks[i].difficulty; else tasks[i].difficulty = d
    patchEpic(e.id, { tasks })
  }
  /** Aplica "completar" a la tarea t (MUTÁNDOLA). Si se repite y aún no está Terminada, la
   *  REPROGRAMA a su siguiente ocurrencia (en vez de terminarla) y apunta el ciclo cumplido; si no,
   *  la marca Terminada. Devuelve el mensaje de toast de la recurrencia, o null. ÚNICO lugar con la
   *  lógica de recurrencia al completar: TODOS los caminos de "Terminar" pasan por aquí. */
  // Completa una tarea IN SITU delegando en completeRecurring (fuente única compartida con /tiempo,
  // así "✓ y hecha" hace lo MISMO se termine desde Épicas o desde Tiempo). Devuelve el mensaje.
  const applyComplete = (t: EpicaTask): string | null => {
    if (t.status === 'Terminada') return null
    const done = todayISO()
    const wasRepeat = !!t.repeat
    const res = completeRecurring(t, done, d => maxPlanOrderFor(d) + 1000)
    Object.assign(t, res)
    // Object.assign no borra las claves que completeRecurring quitó (rama reprogramación).
    for (const k of ['doneAt', 'progress', 'planStatusPrev'] as const) if (!(k in res)) delete t[k]
    if (!wasRepeat) return null
    if (t.status === 'Terminada') return 'Hecha ✓ · serie terminada'
    return `Hecha ✓ · vuelve ${relLong(t.plan || done).toLowerCase()}`
  }
  // Cambia el estado de `t` (MUTÁNDOLA). Devuelve el aviso de recurrencia, o null. La usan
  // setTaskStatus (una tarea) y las acciones en lote (varias en un solo patch por épica).
  const applyTaskStatus = (t: EpicaTask, v: string): string | null => {
    // Marcar "Terminada" una tarea recurrente NO la termina: la reprograma (misma lógica que el
    // botón de completar). Así la serie no se rompe sin importar por dónde la marcaste.
    if (v === 'Terminada' && t.repeat && t.status !== 'Terminada') return applyComplete(t)
    // Recuerda el estado previo al completar, para que "descompletar" desde el plan lo restaure
    if (v === 'Terminada' && t.status !== 'Terminada') t.planPrev = t.status
    const wasDone = t.doneAt
    t.status = v
    if (v === 'Terminada') { if (!t.doneAt) t.doneAt = todayISO() }
    else {
      delete t.doneAt; delete t.planPrev
      // Reabrir una recurrente cuya serie había terminado: saca ese día de repeatDone.
      if (wasDone && Array.isArray(t.repeatDone)) {
        t.repeatDone = t.repeatDone.filter(d => d !== wasDone)
        if (!t.repeatDone.length) delete t.repeatDone
      }
    }
    return null
  }
  const setTaskStatus = (e: Epica, ti: number, v: string) => {
    const tasks = clone(e.tasks)
    const msg = applyTaskStatus(tasks[ti], v)
    patchEpic(e.id, { tasks })
    if (msg) showToast(msg)
  }
  const setTaskDue = (e: Epica, ti: number, v: string) => {
    const tasks = clone(e.tasks); tasks[ti].due = v
    patchEpic(e.id, { tasks })
  }
  // Resumen editable inline (necesita la columna `resumen`).
  const setTaskResumen = (e: Epica, ti: number, v: string) => {
    if (!resumenReady.current) { showToast('Corre la migración de `resumen` para editarlo aquí', true); return }
    const tasks = clone(e.tasks); tasks[ti].resumen = v.trim()
    patchEpic(e.id, { tasks })
  }
  // Links editables inline (label/url/orden), sin abrir "Editar".
  const setTaskLinks = (e: Epica, ti: number, links: EpicaTaskLink[]) => {
    const tasks = clone(e.tasks); tasks[ti].links = links
    patchEpic(e.id, { tasks })
  }
  // Fecha en que se terminó (editable). Vacío = la quita (sin cambiar el estado).
  const setTaskDoneAt = (e: Epica, ti: number, v: string) => {
    const tasks = clone(e.tasks); if (v) tasks[ti].doneAt = v; else delete tasks[ti].doneAt
    patchEpic(e.id, { tasks })
  }
  // Recordatorio de la tarea (ISO datetime, o '' para limpiar). Al fijarlo pide permiso
  // de notificación. Necesita la columna remind_at (gate).
  const setTaskRemind = (e: Epica, ti: number, iso: string) => {
    if (!remindReady.current) { showToast('Corre sql/epicas-06-remind.sql para usar recordatorios', true); return }
    const tasks = clone(e.tasks)
    if (iso) {
      const d = new Date(iso)
      if (isNaN(d.getTime())) return
      tasks[ti].remindAt = d.toISOString()
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {})
    } else {
      tasks[ti].remindAt = ''   // '' = limpiar (se manda como null)
    }
    patchEpic(e.id, { tasks })
  }
  // Comentarios rápidos de la tarea (sin abrir el editor). Necesita la columna comentarios.
  const addComment = (e: Epica, ti: number, text: string) => {
    const txt = (text || '').trim(); if (!txt) return
    if (!comentariosReady.current) { showToast('Corre sql/epicas-07-comentarios.sql para usar comentarios', true); return }
    const tasks = clone(e.tasks)
    const list = tasks[ti].comentarios || []
    list.push({ at: new Date().toISOString(), text: txt })
    tasks[ti].comentarios = list
    patchEpic(e.id, { tasks })
  }
  const removeComment = (e: Epica, ti: number, at: string) => {
    const tasks = clone(e.tasks)
    const list = (tasks[ti].comentarios || []).filter(c => c.at !== at)
    tasks[ti].comentarios = list   // se manda aunque quede vacío (la columna ya existe)
    patchEpic(e.id, { tasks })
  }
  // Editar un comentario: conserva `at` (fecha de creación) y agrega la fecha de esta edición a editedAt.
  const editComment = (e: Epica, ti: number, at: string, text: string) => {
    const txt = (text || '').trim(); if (!txt) return
    const tasks = clone(e.tasks)
    const list = (tasks[ti].comentarios || []).map(c => c.at === at
      ? { ...c, text: txt, editedAt: [...(c.editedAt || []), new Date().toISOString()] }
      : c)
    tasks[ti].comentarios = list
    patchEpic(e.id, { tasks })
  }
  const setTaskTitle = (e: Epica, ti: number, v: string) => {
    const t = (v || '').trim(); if (!t) return
    const tasks = clone(e.tasks); tasks[ti].t = t
    patchEpic(e.id, { tasks })
  }
  // Nota editable directo en el peek (antes sólo se podía VER ahí — para editarla había que
  // abrir el editor completo). Mismo criterio de sanitizado que saveTask().
  const setTaskNote = (e: Epica, ti: number, html: string) => {
    const tasks = clone(e.tasks); tasks[ti].note = sanitizeHtml(html)
    patchEpic(e.id, { tasks })
  }
  // Estimado propio (minutos) editable inline. null = usar el default por dificultad.
  const setTaskEstMin = (e: Epica, ti: number, min: number | null) => {
    if (!estMinReady.current) { showToast('Corre sql/epicas-09-est-min.sql para guardar tu estimado', true); return }
    const tasks = clone(e.tasks)
    if (min != null && min > 0) tasks[ti].estMin = Math.round(min)
    else tasks[ti].estMin = 0   // 0/propiedad presente = “sin estimado propio”, se limpia en la fila (est_min = null? -> guardamos 0 = usa dificultad)
    patchEpic(e.id, { tasks })
  }
  /** "En espera / Por revisar": marca una tarea como algo que ESPERAS (no que trabajas). La MARCA
   *  vive en el estado 'Esperando' (sin migrar); `reason` (email/respuesta/…) es el DETALLE y sólo se
   *  guarda si existe la columna waiting_for. `reason=null` la quita (vuelve a trabajable). */
  const setTaskWaiting = (e: Epica, ti: number, reason: string | null, waitingTaskId?: string | null) => {
    const tasks = clone(e.tasks)
    const t = tasks[ti]; if (!t || t.status === 'Terminada') return
    if (reason) {
      if (t.status !== 'Esperando') { if (t.planStatusPrev == null) t.planStatusPrev = t.status; t.status = 'Esperando' }
      if (waitingReady.current) t.waitingFor = reason
      // Dependencia real (waitingTaskId): sólo se conserva si el motivo sigue siendo 'tarea'; al
      // cambiar a cualquier otro motivo se limpia sola (no dejar una referencia colgada).
      if (reason === 'tarea' && waitingTaskId) { if (waitingTaskReady.current) t.waitingTaskId = waitingTaskId }
      else if (waitingTaskReady.current || 'waitingTaskId' in t) t.waitingTaskId = ''
    } else {
      if (t.status === 'Esperando') t.status = (t.plan === todayISO() ? 'En curso' : (t.planStatusPrev && t.planStatusPrev !== 'Esperando' ? t.planStatusPrev : 'Por hacer'))
      delete t.planStatusPrev
      if (waitingReady.current || 'waitingFor' in t) t.waitingFor = ''   // '' → se manda null y limpia la columna
      if (waitingTaskReady.current || 'waitingTaskId' in t) t.waitingTaskId = ''
    }
    patchEpic(e.id, { tasks })
    if (t.id) { markWaitSince(t.id, !!reason, todayISO()); setWaitSince(readWaitSince()) }   // "esperando desde" para el seguimiento
    if (reason && !waitingReady.current) showToast('Marcada En espera · corre sql/epicas-11-waiting-for.sql para guardar QUÉ esperas', true)
  }
  // ── Sesiones por día (dayPlans): setters. Los helpers de LECTURA (dayPlansOf/taskDays/…) se
  //    definen más arriba, antes de planItems, porque planItems los usa. ──
  const mutateDayPlans = (e: Epica, ti: number, fn: (arr: EpicaDayPlan[]) => EpicaDayPlan[]) => {
    if (!dayPlansReady.current) { showToast('Corre sql/epicas-10-day-plans.sql para agendar por día', true); return }
    const tasks = clone(e.tasks)
    const cur = Array.isArray(tasks[ti].dayPlans) ? tasks[ti].dayPlans! : []
    tasks[ti].dayPlans = fn(cur).sort((a, b) => a.day.localeCompare(b.day))
    patchEpic(e.id, { tasks })
  }
  const addDayPlan = (e: Epica, ti: number, day: string) => {
    if (!day) return
    mutateDayPlans(e, ti, arr => arr.some(d => d.day === day) ? arr : [...arr, { day }])
  }
  const removeDayPlan = (e: Epica, ti: number, day: string) => mutateDayPlans(e, ti, arr => arr.filter(d => d.day !== day))
  const setDayPlanField = (e: Epica, ti: number, day: string, patch: Partial<EpicaDayPlan>) =>
    mutateDayPlans(e, ti, arr => arr.map(d => d.day === day ? { ...d, ...patch } : d))
  const toggleDayPlanDone = (e: Epica, ti: number, day: string) =>
    mutateDayPlans(e, ti, arr => arr.map(d => d.day === day ? { ...d, done: !d.done } : d))
  // Reparte el estimado TOTAL de la tarea en N días consecutivos (desde su plan o desde hoy), cada
  // uno con su porción de horas y la dificultad general. Sobrescribe los Días de trabajo actuales.
  const splitIntoNDays = (e: Epica, ti: number, n: number) => {
    if (!dayPlansReady.current) { showToast('Corre sql/epicas-10-day-plans.sql para repartir por días', true); return }
    const tasks = clone(e.tasks)
    const t = tasks[ti]; if (!t) return
    const total = estMinOf(t) || 120
    const per = Math.max(15, Math.round(total / n / 15) * 15)   // porción por día, redondeada a 15 min
    const start = t.plan || todayISO()
    t.dayPlans = Array.from({ length: n }, (_, k) => ({ day: addDays(start, k), estMin: per, difficulty: t.difficulty }))
    patchEpic(e.id, { tasks })
    showToast(`Repartida en ${n} días · ~${fmtEst(per)}/día`)
  }
  // Control reusable de estimado de tiempo: dropdown de presets + "Personalizado…" (tiempo libre).
  // `ckey` identifica el control (para el modo personalizado); `onSet(min|null)` guarda el valor.
  const renderEstControl = (ckey: string, min: number | undefined, defMin: number, onSet: (m: number | null) => void, compact = false) => {
    const has = typeof min === 'number' && min > 0
    const cur = has ? min : 0
    const isPreset = has && EST_PRESETS.some(([m]) => m === cur)
    const isCustom = estCustomId === ckey || (has && !isPreset)
    const selVal = isCustom ? 'custom' : (has ? String(cur) : '')
    const selStyle: CSSProperties = { cursor: 'pointer', border: `1px solid ${has ? 'rgba(194,147,58,0.5)' : 'rgba(15,35,64,0.16)'}`, borderRadius: compact ? 7 : 9, padding: compact ? '4px 6px' : '8px 10px', fontSize: compact ? 11.5 : 13, fontWeight: 700, color: has ? '#A87A2C' : 'rgba(20,35,61,0.62)', background: has ? 'rgba(194,147,58,0.08)' : '#fff', outline: 'none', minWidth: compact ? 92 : 152 }
    return (
      <>
        <select value={selVal} aria-label="Estimado de tiempo" onChange={ev => { const v = ev.target.value; if (v === 'custom') setEstCustomId(ckey); else if (v === '') { setEstCustomId(null); onSet(null) } else { setEstCustomId(null); onSet(Number(v)) } }} style={selStyle}>
          <option value="">{defMin ? (compact ? `≈ ${fmtEst(defMin)}` : `Por dificultad · ~${fmtEst(defMin)}`) : (compact ? 'Tiempo…' : 'Por dificultad')}</option>
          <optgroup label="Elige un tiempo">{EST_PRESETS.map(([m, lbl]) => <option key={m} value={String(m)}>{lbl}</option>)}</optgroup>
          <option value="custom">Personalizado…</option>
        </select>
        {isCustom && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid rgba(194,147,58,0.5)', borderRadius: compact ? 7 : 9, padding: compact ? '3px 7px' : '6px 9px', background: 'rgba(194,147,58,0.06)' }}>
            <input key={`estc:${ckey}:${cur}`} type="text" autoFocus defaultValue={has ? fmtCustom(cur) : ''} placeholder="1h30 · 45m · 2h"
              onKeyDown={ev => { if (ev.key === 'Enter') (ev.currentTarget as HTMLInputElement).blur() }}
              onBlur={ev => { const v = ev.currentTarget.value.trim(); if (v === '') { onSet(null); setEstCustomId(null); return } const mm = parseEst(v); if (mm && mm > 0) { onSet(mm); setEstCustomId(null) } }}
              aria-label="Tiempo personalizado" style={{ width: compact ? 78 : 92, border: 'none', background: 'transparent', fontSize: compact ? 12 : 13, fontWeight: 700, color: '#A87A2C', outline: 'none' }} />
          </div>
        )}
      </>
    )
  }
  // Repetición editable inline en el detalle (mismos presets que el editor). null = no se repite.
  const setTaskRepeat = (e: Epica, ti: number, repeat: EpicaRepeat | null) => {
    const tasks = clone(e.tasks)
    if (repeat) tasks[ti].repeat = repeat
    else { delete tasks[ti].repeat; delete tasks[ti].repeatUntil }
    patchEpic(e.id, { tasks })
  }
  // Mueve una tarea a otra épica (saca de la actual, agrega a la destino). Limpia la selección (los índices cambian).
  const moveTaskToEpica = (fromE: Epica, i: number, toEId: string) => {
    if (fromE.id === toEId) return
    const toE = epicsRef.current.find(e => e.id === toEId); if (!toE) return
    const task = fromE.tasks[i]; if (!task) return
    const fromTasks = clone(fromE.tasks).filter((_, idx) => idx !== i)
    // El Feature/Iniciativa (si tenía) es de la ÉPICA VIEJA — no existe en la nueva (mismo criterio que saveTask()).
    const moved = clone(task)
    if (moved.featureId) moved.featureId = ''
    if (moved.iniciativaId) moved.iniciativaId = ''
    const toTasks = clone(toE.tasks); toTasks.push(moved)
    patchEpic(fromE.id, { tasks: fromTasks }, { moved: [task.id] })
    // Si el alta falla, la tarea sigue en la BD en la épica origen: recarga para que reaparezca ahí.
    patchEpic(toE.id, { tasks: toTasks }).then(ok => { if (!ok) loadEpics() })
    setBacklogSel(new Set())
    setFeaturedId(toE.id)   // no "desaparece" de la vista aunque haya filtro activo
    showToast(`«${task.t || 'Tarea'}» movida a ${toE.name}`)
  }
  /** Cambia el avance de una tarea.
   *  `defer` (arrastre del slider): pinta al instante y persiste UNA sola vez al soltar.
   *  Sin debounce, un arrastre de 0→100 con step=5 disparaba 20 PATCH con el array
   *  completo de tareas; llegaban desordenados y el último en responder ganaba. */
  const setTaskProgress = (e: Epica, ti: number, v: number, defer = false) => {
    const tasks = clone(e.tasks)
    if (v > 0) {
      tasks[ti].progress = v
      upsertProgressPct(tasks[ti], v)   // registra el % de hoy en la bitácora
    } else {
      delete tasks[ti].progress
      // Poner el avance en 0 no es "avanzar": limpia la entrada de hoy si no tiene nota,
      // para que la tarea no aparezca en "Trabajadas hoy" ni con el badge "✎ avancé".
      const log = (tasks[ti].progressLog || []).filter(x => !(x.d === todayISO() && !x.note))
      if (log.length) tasks[ti].progressLog = log; else delete tasks[ti].progressLog
    }
    if (!defer) { patchEpic(e.id, { tasks }); return }
    setEpics(list => list.map(x => (x.id === e.id ? { ...x, tasks } : x)))
    progressPending.current = { id: e.id, tasks }
    if (progressTimer.current) clearTimeout(progressTimer.current)
    progressTimer.current = setTimeout(() => {
      const p = progressPending.current; progressPending.current = null
      if (p) patchEpic(p.id, { tasks: p.tasks })
    }, 450)
  }
  const toggleSubtask = (e: Epica, ti: number, si: number) => {
    const tasks = clone(e.tasks); const st = tasks[ti].subtasks
    if (!st || !st[si]) return
    st[si].done = !st[si].done
    if (st[si].done) st[si].doneAt = new Date().toISOString(); else delete st[si].doneAt   // registra día+hora al completar
    patchEpic(e.id, { tasks })
  }
  const addSubtask = (e: Epica, ti: number, text: string) => {
    const v = text.trim(); if (!v) return
    const tasks = clone(e.tasks)
    tasks[ti].subtasks = [...(tasks[ti].subtasks || []), { id: uid(), t: v, done: false }]
    patchEpic(e.id, { tasks })
  }
  const removeSubtask = (e: Epica, ti: number, si: number) => {
    const tasks = clone(e.tasks); const st = tasks[ti].subtasks
    if (!st || !st[si]) return
    st.splice(si, 1); if (!st.length) delete tasks[ti].subtasks
    patchEpic(e.id, { tasks })
  }
  /** Mueve una subtarea arriba/abajo (índices absolutos dentro del array). */
  const moveSubtask = (e: Epica, ti: number, from: number, to: number) => {
    const tasks = clone(e.tasks); const st = tasks[ti].subtasks
    if (!st || to < 0 || to >= st.length || from === to) return
    const [m] = st.splice(from, 1); st.splice(to, 0, m)
    patchEpic(e.id, { tasks })
  }
  // ── Bitácora de avance (días en que se avanzó en la tarea) ──
  const addProgressDay = (e: Epica, ti: number, d: string) => {
    if (!d) return
    const tasks = clone(e.tasks)
    const log = tasks[ti].progressLog || []
    if (log.some(x => x.d === d)) return
    log.push({ d }); log.sort((a, b) => b.d.localeCompare(a.d))
    tasks[ti].progressLog = log
    patchEpic(e.id, { tasks })
  }
  const removeProgressDay = (e: Epica, ti: number, d: string) => {
    const tasks = clone(e.tasks)
    const log = (tasks[ti].progressLog || []).filter(x => x.d !== d)
    if (log.length) tasks[ti].progressLog = log; else delete tasks[ti].progressLog
    patchEpic(e.id, { tasks })
  }
  const setProgressNote = (e: Epica, ti: number, d: string, note: string) => {
    const tasks = clone(e.tasks)
    const entry = (tasks[ti].progressLog || []).find(x => x.d === d)
    if (!entry) return
    if (note.trim()) entry.note = note; else delete entry.note
    patchEpic(e.id, { tasks })
  }
  // Cambia la fecha de un día de la bitácora (si el nuevo día no existe ya) y reordena.
  const setProgressDate = (e: Epica, ti: number, oldD: string, newD: string) => {
    if (!newD || newD === oldD) return
    const tasks = clone(e.tasks)
    const log = tasks[ti].progressLog || []
    if (log.some(x => x.d === newD)) { showToast('Ya hay un avance ese día', true); return }
    const entry = log.find(x => x.d === oldD)
    if (!entry) return
    entry.d = newD
    log.sort((a, b) => b.d.localeCompare(a.d))
    tasks[ti].progressLog = log
    patchEpic(e.id, { tasks })
  }
  // Fija el % TOTAL al final de ese día (0-100) o lo borra; el delta "+x%" se recalcula solo.
  const setProgressPct = (e: Epica, ti: number, d: string, pct: number | null) => {
    const tasks = clone(e.tasks)
    const entry = (tasks[ti].progressLog || []).find(x => x.d === d)
    if (!entry) return
    if (pct == null || Number.isNaN(pct)) delete entry.pct
    else entry.pct = Math.max(0, Math.min(100, Math.round(pct)))
    patchEpic(e.id, { tasks })
  }
  /** Mueve el valor actual de un objetivo sin abrir el editor. Si al hacerlo
   *  alcanza la meta, lo marca cumplido con la fecha de hoy y lo celebra. */
  /** Actualiza UN objetivo por su id (de épica o de feature, no importa dónde viva — se busca en
   *  ambos) contra /api/objetivos/[id]. Ya NO se manda el arreglo completo (ver
   *  sql/epicas-19-objetivos.sql). Optimista: actualiza el estado local de inmediato; si el PATCH
   *  falla, avisa (no revierte solo — mismo criterio que setTaskFeature/setTaskPersona). */
  /** Revierte UNA épica a su snapshot de antes del cambio optimista (capturado por quien llama,
   *  justo antes de mutar) y avisa. patchEpic ya hace esto para tareas/campos de épica; los
   *  escritores más chicos (objetivo/feature/iniciativa) lo compartían por un toast — sin revertir,
   *  así que un PATCH que fallaba dejaba la pantalla mintiendo hasta el siguiente refresh. */
  // Revierte con una función que sabe deshacer SÓLO lo que su escritor tocó, aplicada sobre la
  // épica tal como esté AL MOMENTO del revert (no un snapshot congelado de antes de escribir).
  // Antes esto recibía prevEpic (la épica ENTERA de antes) y la pisaba completa: si otro escritor
  // optimista de la MISMA épica había terminado bien entre medio (p.ej. dos objetivos editados
  // casi a la vez, o un feature nuevo creado mientras un objetivo fallaba), ese cambio ya guardado
  // en Supabase desaparecía de la pantalla en silencio junto con el que sí falló.
  const revertYAvisa = (epicaId: string, revert: (e: Epica) => Epica, msg: string) => {
    setEpics(list => list.map(e => (e.id === epicaId ? revert(e) : e)))
    showToast(msg, true)
  }
  const patchObjetivo = (epicaId: string, objetivoId: string, patch: Partial<EpicaMilestone>) => {
    const cur = epicsRef.current.find(e => e.id === epicaId)
    const prevObjetivo = cur ? ((cur.kpis || []).find(k => k.id === objetivoId) || (cur.features || []).flatMap(f => f.kpis || []).find(k => k.id === objetivoId)) : undefined
    const applyTo = (arr: EpicaMilestone[]) => arr.map(m => (m.id === objetivoId ? { ...m, ...patch } : m))
    setEpics(list => list.map(e => (e.id !== epicaId ? e : {
      ...e, kpis: applyTo(e.kpis || []), features: (e.features || []).map(f => ({ ...f, kpis: applyTo(f.kpis || []) })),
    })))
    const revert = (e: Epica): Epica => {
      if (!prevObjetivo) return e
      const restoreIn = (arr: EpicaMilestone[]) => arr.map(m => (m.id === objetivoId ? prevObjetivo : m))
      return { ...e, kpis: restoreIn(e.kpis || []), features: (e.features || []).map(f => ({ ...f, kpis: restoreIn(f.kpis || []) })) }
    }
    fetch(`/api/objetivos/${objetivoId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(conNulos(patch)) })
      .then(r => r.json()).then(j => { if (!j.ok) revertYAvisa(epicaId, revert, 'No se pudo guardar el objetivo') })
      .catch(() => revertYAvisa(epicaId, revert, 'No se pudo guardar el objetivo'))
  }
  /** Liga (o desliga) una tarea a un objetivo. El vínculo vive en el objetivo,
   *  así que una tarea pertenece a lo más a uno. */
  const setTaskMilestone = (e: Epica, taskId: string, milestoneId: string | null) => {
    for (const m of e.kpis) {
      const has = (m.taskIds || []).includes(taskId)
      if (m.id === milestoneId) { if (!has) patchObjetivo(e.id, m.id, { taskIds: [...(m.taskIds || []), taskId] }) }
      else if (has) patchObjetivo(e.id, m.id, { taskIds: (m.taskIds || []).filter(id => id !== taskId) })
    }
  }
  /** Escribe el Feature y la Iniciativa de una tarea en UNA sola escritura (un solo patchEpic).
   *  Hacerlo en dos llamadas seguidas (setTaskFeature + setTaskIniciativa) clonaba dos veces las mismas
   *  tareas del render y la segunda pisaba a la primera. Cada clave se toca sólo si viene en `cambio`:
   *   · `featureId` presente → fija o (null) quita el Feature.
   *   · `iniciativaId` presente → fija o (null) quita la Iniciativa.
   *   · `iniciativaId` ausente → CONSERVA la que tenía mientras siga siendo del Feature resultante; si el
   *     Feature cambió y ya no es suya, la limpia (antes quedaba colgando de un feature ajeno). */
  const setTaskUbicacion = (e: Epica, ti: number, cambio: { featureId?: string | null; iniciativaId?: string | null }) => {
    const tasks = clone(e.tasks)
    const t = tasks[ti]; if (!t) return
    if ('featureId' in cambio) {
      if (cambio.featureId) { if (featuresReady.current) t.featureId = cambio.featureId }
      else if (featuresReady.current || 'featureId' in t) t.featureId = ''   // '' → se manda null y limpia la columna
    }
    const ini = 'iniciativaId' in cambio ? (cambio.iniciativaId || '') : (iniEsDelFeature(e, t.featureId, t.iniciativaId) ? t.iniciativaId! : '')
    if (ini) { if (iniciativaIdReady.current) t.iniciativaId = ini }
    else if (iniciativaIdReady.current || 'iniciativaId' in t) t.iniciativaId = ''
    patchEpic(e.id, { tasks })
    if (cambio.featureId && !featuresReady.current) showToast('Corre sql/epicas-12-features.sql para guardar el Feature', true)
    if (cambio.iniciativaId && !iniciativaIdReady.current) showToast('Corre sql/epicas-21-tarea-iniciativa.sql para guardar la iniciativa', true)
  }
  /** Liga (o quita) una tarea a un Feature de su propia épica. A diferencia de los objetivos,
   *  el vínculo vive en la TAREA (featureId): una tarea pertenece a lo más a un Feature. */
  const setTaskFeature = (e: Epica, ti: number, featureId: string | null) => setTaskUbicacion(e, ti, { featureId })
  /** Liga (o quita) una tarea a una Iniciativa. Si la tarea aún no tiene Feature (o tiene otro), se
   *  muda al Feature dueño de esa iniciativa: así elegir sólo la iniciativa deja la ubicación completa. */
  const setTaskIniciativa = (e: Epica, ti: number, iniciativaId: string | null) => {
    const padre = iniciativaId ? (e.features || []).find(f => (f.iniciativas || []).some(i => i.id === iniciativaId)) : undefined
    setTaskUbicacion(e, ti, padre ? { featureId: padre.id, iniciativaId } : { iniciativaId })
  }
  /** Responsable: texto libre (yo, abogado, contador, nombre…). Mismo gate que Iniciativa (misma migración). */
  const setTaskResponsable = (e: Epica, ti: number, responsable: string) => {
    const tasks = clone(e.tasks)
    const t = tasks[ti]; if (!t) return
    if (iniciativaIdReady.current || 'responsable' in t) t.responsable = responsable
    patchEpic(e.id, { tasks })
  }
  /** Liga (o desliga) una tarea a una persona del archivo "Mi Vida" (mismo Supabase). */
  const setTaskPersona = (e: Epica, ti: number, personaId: string | null, personaNombre?: string) => {
    const tasks = clone(e.tasks)
    const t = tasks[ti]; if (!t) return
    if (personaId) { if (personaReady.current) { t.personaId = personaId; t.personaNombre = personaNombre || '' } }
    else if (personaReady.current || 'personaId' in t) { t.personaId = ''; t.personaNombre = '' }
    patchEpic(e.id, { tasks })
    if (personaId && !personaReady.current) showToast('Corre sql/epicas-15-tarea-persona.sql para guardar la persona', true)
  }
  /** "Depende de": tarea que hay que terminar antes, en CUALQUIER estado (no exige 'Esperando' —
   *  eso ya existe por separado vía waitingTaskId). Sirve para secuenciar tu propio trabajo. */
  const setTaskBlockedBy = (e: Epica, ti: number, blockedByTaskId: string | null) => {
    const tasks = clone(e.tasks)
    const t = tasks[ti]; if (!t) return
    if (blockedByTaskId) { if (blockedByReady.current) t.blockedByTaskId = blockedByTaskId }
    else if (blockedByReady.current || 'blockedByTaskId' in t) t.blockedByTaskId = ''
    patchEpic(e.id, { tasks })
    if (blockedByTaskId && !blockedByReady.current) showToast('Corre sql/epicas-16-blocked-by.sql para guardar la dependencia', true)
  }
  /** Liga (o desliga) una tarea a un objetivo DEL FEATURE al que pertenece (no de la épica). */
  const setTaskFeatureMilestone = (e: Epica, featureId: string, taskId: string, milestoneId: string | null) => {
    const feat = (e.features || []).find(f => f.id === featureId); if (!feat) return
    for (const m of (feat.kpis || [])) {
      const has = (m.taskIds || []).includes(taskId)
      if (m.id === milestoneId) { if (!has) patchObjetivo(e.id, m.id, { taskIds: [...(m.taskIds || []), taskId] }) }
      else if (has) patchObjetivo(e.id, m.id, { taskIds: (m.taskIds || []).filter(id => id !== taskId) })
    }
  }
  /** Crea un Feature al vuelo (desde el selector de una tarea, sin salir a editar la épica)
   *  y lo asigna de una vez con `onPick`. Compartido por el editor completo y el peek. Optimista +
   *  fire-and-forget: onPick necesita el id de vuelta YA (antes de cualquier round-trip), por eso
   *  el POST no se espera aquí — /api/features hace upsert por id, así que aunque la tarea ya haya
   *  guardado su featureId antes de que este POST termine, no hay condición de choque real. */
  const commitQuickFeature = (epicaId: string, onPick: (featureId: string) => void, nombre?: string) => {
    const name = (nombre ?? featQuickName).trim()
    setFeatQuickAdd(false); setFeatQuickName('')
    if (!name) return
    const e = epics.find(x => x.id === epicaId); if (!e) return
    const nf: EpicaFeature = { id: uid(), t: name, color: FEATURE_COLORS[(e.features || []).length % FEATURE_COLORS.length] }
    setEpics(list => list.map(x => (x.id === epicaId ? { ...x, features: [...(x.features || []), nf] } : x)))
    const revert = (x: Epica): Epica => ({ ...x, features: (x.features || []).filter(f => f.id !== nf.id) })
    fetch('/api/features', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: nf.id, epicaId, t: nf.t, color: nf.color }) })
      .then(r => r.json()).then(j => { if (!j.ok) revertYAvisa(epicaId, revert, 'No se pudo crear el feature') })
      .catch(() => revertYAvisa(epicaId, revert, 'No se pudo crear el feature'))
    onPick(nf.id)
  }
  /** Chips para elegir el Feature de una tarea — misma prominencia que Prioridad/Dificultad,
   *  siempre visible (aunque no haya Features aún) con "+ Nuevo" para crear uno sin salir. */
  const renderFeatureChips = (epicaId: string, current: string | undefined, onPick: (featureId: string | null) => void) => {
    const feats = epics.find(x => x.id === epicaId)?.features || []
    return (
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {feats.map(f => {
          const on = current === f.id
          const fc = f.color || '#5B6B86'
          return (
            <button key={f.id} type="button" onClick={() => onPick(on ? null : f.id)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', borderRadius: 99, padding: '7px 12px', fontSize: 12, fontWeight: 700, border: on ? `1.5px solid ${fc}` : '1px solid rgba(15,35,64,0.14)', background: on ? hexA(fc, 0.12) : '#fff', color: on ? fc : 'rgba(20,35,61,0.6)' }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: fc, flexShrink: 0 }} />{f.t}
            </button>
          )
        })}
        {featQuickAdd ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <input autoFocus value={featQuickName} onChange={ev => setFeatQuickName(ev.target.value)}
              onClick={ev => ev.stopPropagation()}
              onKeyDown={ev => { if (ev.key === 'Enter') commitQuickFeature(epicaId, onPick); if (ev.key === 'Escape') { ev.stopPropagation(); setFeatQuickAdd(false); setFeatQuickName('') } }}
              placeholder="Nombre del feature" style={{ border: '1px solid rgba(15,35,64,0.2)', borderRadius: 99, padding: '6px 11px', fontSize: 12, outline: 'none', width: 140 }} />
            <button type="button" onClick={() => commitQuickFeature(epicaId, onPick)} title="Crear" style={{ cursor: 'pointer', border: 'none', borderRadius: 99, padding: '7px 10px', fontSize: 12, fontWeight: 800, background: '#10233F', color: '#fff' }}>✓</button>
            <button type="button" onClick={() => { setFeatQuickAdd(false); setFeatQuickName('') }} title="Cancelar" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.5)', fontSize: 13 }}>✕</button>
          </span>
        ) : (
          <button type="button" onClick={() => { setFeatQuickAdd(true); setFeatQuickName('') }} style={{ cursor: 'pointer', borderRadius: 99, padding: '7px 12px', fontSize: 12, fontWeight: 700, border: '1px dashed rgba(15,35,64,0.28)', background: '#fff', color: 'rgba(20,35,61,0.55)' }}>+ Nuevo</button>
        )}
        {!featuresReady.current && <span style={{ flexBasis: '100%', fontSize: 9.5, color: 'rgba(176,82,46,0.9)' }}>Corre sql/epicas-12-features.sql en Supabase para guardarlo.</span>}
      </div>
    )
  }
  const persistDrafts = () => { try { localStorage.setItem(DRAFT_CACHE_KEY, JSON.stringify(draftCacheRef.current)) } catch { /* noop */ } }
  const openTaskEdit = (epicId: string, tid: string | null, seed?: Partial<EpicaTask>) => {
    // Resuelve contra el estado y, si falla (render aún no propaga un patch reciente), contra el ref.
    const found = tid ? (findTask(epicId, tid) || findTaskRef(epicId, tid)) : null
    if (found && tid) {
      const base = { ...clone(found.t), links: found.t.links || [] }
      editOpenSnapshotRef.current = clone(base)   // referencia de "qué había al abrir"
      const cached = draftCacheRef.current[`${epicId}:${tid}`]
      // Restaura un borrador sin guardar SÓLO si es válido (con título) y difiere de la tarea en
      // campos del editor. Un borrador vacío/corrupto se ignora (antes abría el editor en blanco).
      if (cached && (cached.draft?.t || '').trim() && editorSlice(cached.draft) !== editorSlice(base)) {
        setTaskDraft(cached.draft)
        setTaskEditTarget(cached.target || epicId)
        setTaskEdit({ epicId, tid })
        showToast('Borrador restaurado ↩', false, { label: 'Descartar', fn: () => { delete draftCacheRef.current[`${epicId}:${tid}`]; persistDrafts(); setTaskDraft(base) } })
        return
      }
      setTaskDraft(base)
    } else {
      editOpenSnapshotRef.current = null
      setTaskDraft({ t: '', status: 'Por hacer', due: '', note: '', links: [], ...seed })
    }
    setTaskEdit({ epicId, tid })
    setTaskEditTarget(epicId)
  }
  const setTaskPlan = (e: Epica, ti: number, v: string) => {
    if (v) { planTaskToDay(e, ti, v); return }
    // se despega del plan pero conserva priority por si se re-planea (igual que el modal)
    const tasks = clone(e.tasks)
    delete tasks[ti].plan; delete tasks[ti].planOrder
    applyPlanStatus(tasks[ti], '')   // revierte el "En curso" forzado por el plan de hoy
    patchEpic(e.id, { tasks })
  }
  /** "Desde cuándo" efectivo de una espera: prioriza el espejo de servidor (cross-dispositivo,
   *  requiere sql/epicas-14-waiting-since.sql); localStorage cubre el resto (mismo dispositivo,
   *  antes de que existiera el espejo, o sin migrar todavía). */
  const effWaitingSince = (t: EpicaTask) => t.waitingSince || waitSince[t.id || '']
  /** Comentarios logueados DESPUÉS de que empezó a esperar: la "noticia" — hubo algún avance o
   *  respuesta parcial pero la tarea SIGUE en 'Esperando' (si se hubiera resuelto del todo, ya se
   *  le habría quitado la marca con "Ya llegó"). */
  const waitingUpdates = (t: EpicaTask) => {
    const since = effWaitingSince(t); if (!since) return []
    return (t.comentarios || []).filter(c => c.at > since)
  }

  return {
    setFichaTam,
    openPersona,
    findTask,
    findTaskById,
    findTaskRef,
    maxPlanOrderFor,
    diasCon,
    planTaskToDay,
    setPriority,
    setDifficulty,
    applyComplete,
    applyTaskStatus,
    setTaskStatus,
    setTaskDue,
    setTaskResumen,
    setTaskLinks,
    setTaskDoneAt,
    setTaskRemind,
    addComment,
    removeComment,
    editComment,
    setTaskTitle,
    setTaskNote,
    setTaskEstMin,
    setTaskWaiting,
    mutateDayPlans,
    addDayPlan,
    removeDayPlan,
    setDayPlanField,
    toggleDayPlanDone,
    splitIntoNDays,
    renderEstControl,
    setTaskRepeat,
    moveTaskToEpica,
    setTaskProgress,
    toggleSubtask,
    addSubtask,
    removeSubtask,
    moveSubtask,
    addProgressDay,
    removeProgressDay,
    setProgressNote,
    setProgressDate,
    setProgressPct,
    revertYAvisa,
    patchObjetivo,
    setTaskMilestone,
    setTaskUbicacion,
    setTaskFeature,
    setTaskIniciativa,
    setTaskResponsable,
    setTaskPersona,
    setTaskBlockedBy,
    setTaskFeatureMilestone,
    commitQuickFeature,
    renderFeatureChips,
    persistDrafts,
    openTaskEdit,
    setTaskPlan,
    effWaitingSince,
    waitingUpdates,
  }
}

export type AccionesTarea = ReturnType<typeof useAccionesTarea>
