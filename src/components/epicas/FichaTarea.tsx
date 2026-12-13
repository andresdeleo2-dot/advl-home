'use client'

import { InsigniaTablero } from './FichaTablero'
import ActividadTarea from './ActividadTarea'
import PersonaExpediente from '@/components/PersonaExpediente'
import PushReminders from '@/components/PushReminders'
import TaskLinks from '@/components/TaskLinks'
import { SelectorEpica } from './ElegirEpica'
import { ProgressSlider, RichText, goldBtn, PencilIcon } from './ui'
import { clone, todayISO, prioFromDue, upsertProgressPct, uid, relLong, dueTone, cap, diasTrabajados, MULTIDIA_TONE, REPEAT_TONE, repeatLabel, fmtDue, typeColor, safeUrl, linkTarget, milestoneProgress, milestoneDone, PersonaPicker, ARCHIVED, PICK_STATUSES, taskStyle, milestoneOfTask, Prio, prioStyle, PrioBars, Dif, difStyle, DifDots, WEEK_EST_MIN, progressDeltas, addDays, isoToLocalInput, PRIO_RANK, obsidianHeredadas, hexA, nextOccurrence } from './core'
import { editorSlice, applyPlanStatus, planKey, dayPlansOf } from './planDia'
import { fmtEst, estMinOf } from './orden'
import { iniEsDelFeature } from '@/lib/ordenRoadmap'
import { inpSmall, lbl, inpBig, delBtn } from './estilos'
import { isAutoNote, fmtLogDate } from '@/lib/tareas'
import { markWaitSince, readWaitSince, WAIT_REASONS_SIMPLE, waitAgeLabel, waitAgeDays } from '@/lib/waiting'
import { sanitizeHtml } from '@/lib/sanitize'
import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { useAbierta, BotonPlegar } from './plegar'
import { type Epica, type EpicaSubtask, type EpicaTask, type EpicaTaskLink, type EpicaRepeat, type EpicaDayPlan } from '@/lib/supabase'
import type { Dispatch, RefObject, SetStateAction } from 'react'
import type { Persona, Vida } from '@/lib/persona-card'
import type { EpicasDatos } from './useEpicas'
import type { AccionesTarea } from './useAccionesTarea'
import type { useFocusSession } from '../FocusSession'
import type { PersonaOpt } from './core'

/* ─── Ficha de la tarea ─────────────────────────────────────────────────
   La ficha (renderTaskDetail), el editor completo de la tarea, el popup de
   subtarea y la ficha de persona: lo que se pinta igual en Épicas y en el modo
   ficha de Mi día y Roadmap (renderFicha). Salió de EpicasDashboard.tsx el
   2026-12-03 tal cual (paso 3b de docs/plan-partir-epicas.md). Recibe los
   datos (useEpicas), las acciones (useAccionesTarea) y el estado de pantalla
   que lee o cambia; no guarda estado propio. */

export type UiFicha = {
  activeEpics: Epica[]
  draftCacheRef: RefObject<Record<string, { draft: EpicaTask; target: string; }>>
  editingComment: { at: string; text: string; } | null
  editOpenSnapshotRef: RefObject<EpicaTask | null>
  fichaTam: "grande" | "chica"
  focus: ReturnType<typeof useFocusSession>
  logExpanded: boolean
  logPop: string | null
  newComment: string
  newSubtask: string
  personaDetail: { persona: Persona; recuerdos: Vida[]; } | null
  personaLoading: string | null
  personas: PersonaOpt[]
  setBacklogSel: Dispatch<SetStateAction<Set<string>>>
  setEditingComment: Dispatch<SetStateAction<{ at: string; text: string; } | null>>
  setEstCustomId: Dispatch<SetStateAction<string | null>>
  setFeaturedId: Dispatch<SetStateAction<string | null>>
  setLogExpanded: Dispatch<SetStateAction<boolean>>
  setLogPop: Dispatch<SetStateAction<string | null>>
  setMdSel: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  setNewComment: Dispatch<SetStateAction<string>>
  setNewSubtask: Dispatch<SetStateAction<string>>
  setPersonaDetail: Dispatch<SetStateAction<{ persona: Persona; recuerdos: Vida[]; } | null>>
  setPlanSel: Dispatch<SetStateAction<Set<string>>>
  setSubPop: Dispatch<SetStateAction<{ eId: string; tid: string; sid: string; } | null>>
  setSubSort: Dispatch<SetStateAction<"prioridad" | "dia" | "manual" | "dificultad">>
  setTaskDraft: Dispatch<SetStateAction<EpicaTask>>
  setTaskEdit: Dispatch<SetStateAction<{ epicId: string; tid: string | null; } | null>>
  setTaskEditTarget: Dispatch<SetStateAction<string>>
  setTaskLinksOpen: Dispatch<SetStateAction<boolean>>
  setTaskView: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  setViewDate: Dispatch<SetStateAction<string>>
  setWaitSince: Dispatch<SetStateAction<Record<string, string>>>
  subNoteTimer: RefObject<ReturnType<typeof setTimeout> | null>
  subPop: { eId: string; tid: string; sid: string; } | null
  subSort: "prioridad" | "dia" | "manual" | "dificultad"
  taskDraft: EpicaTask
  taskEdit: { epicId: string; tid: string | null; } | null
  taskEditTarget: string
  taskLinksOpen: boolean
  taskNoteTimers: RefObject<Map<string, ReturnType<typeof setTimeout>>>
  taskView: { eId: string; tid: string; } | null
  today: string
  viewDate: string
}

export function useFichaTarea(datos: EpicasDatos, acciones: AccionesTarea, ui: UiFicha) {
  const { blockedByReady, dayPlansReady, epics, epicsRef, estMinReady, featuresReady, iniciativaIdReady, loadEpics, patchEpic, personaReady, resumenReady, showToast, waitingReady } = datos
  const { addComment, addDayPlan, addProgressDay, addSubtask, applyComplete, diasCon, editComment, effWaitingSince, findTask, findTaskById, maxPlanOrderFor, moveSubtask, moveTaskToEpica, mutateDayPlans, openPersona, openTaskEdit, persistDrafts, planTaskToDay, removeComment, removeDayPlan, removeProgressDay, removeSubtask, renderEstControl, renderFeatureChips, setDayPlanField, setDifficulty, setFichaTam, setPriority, setProgressDate, setProgressNote, setProgressPct, setTaskBlockedBy, setTaskDoneAt, setTaskDue, setTaskEstMin, setTaskFeature, setTaskFeatureMilestone, setTaskIniciativa, setTaskLinks, setTaskMilestone, setTaskNote, setTaskPersona, setTaskPlan, setTaskProgress, setTaskRemind, setTaskRepeat, setTaskResponsable, setTaskResumen, setTaskStatus, setTaskTitle, setTaskWaiting, splitIntoNDays, toggleDayPlanDone, toggleSubtask, waitingUpdates } = acciones
  const { activeEpics, draftCacheRef, editOpenSnapshotRef, editingComment, fichaTam, focus, logExpanded, logPop, newComment, newSubtask, personaDetail, personaLoading, personas, setBacklogSel, setEditingComment, setEstCustomId, setFeaturedId, setLogExpanded, setLogPop, setMdSel, setNewComment, setNewSubtask, setPersonaDetail, setPlanSel, setSubPop, setSubSort, setTaskDraft, setTaskEdit, setTaskEditTarget, setTaskView, setViewDate, setWaitSince, subNoteTimer, subPop, subSort, taskDraft, taskEdit, taskEditTarget, taskNoteTimers, taskView, today, viewDate } = ui
  // «Enlaces de la épica» se pliega con el botón de la casa y el navegador recuerda cómo lo dejaste (antes se reabría
  // en cada tarea).
  const [enlacesAbiertos, alternarEnlaces] = useAbierta('epicas.ficha.enlaces.abierta.v1')
  // Escape: primero cierra lo más superficial de la ficha (avance del día, ficha de persona) y, si lo que
  // tiene el foco es un campo que guarda al salir (título, resumen, nota de subtarea…), lo suelta para que
  // guarde ANTES de que Escape cierre la ficha: sin esto, lo recién escrito se perdía al cerrar con Escape.
  useEffect(() => {
    const onEsc = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || ev.defaultPrevented) return
      const a = document.activeElement as HTMLElement | null
      // Sólo dentro de la ficha y sus popups (no en otros diálogos: ahí soltar el campo antes de su propio
      // Escape guardaría lo que el Escape quería cancelar).
      if (a && a.closest?.('[aria-label="Detalle de la tarea"], [aria-label="Subtarea"], [aria-label="Avance del día"]') && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)) a.blur()
      if (logPop != null) { ev.preventDefault(); setLogPop(null); return }
      if (personaDetail) { ev.preventDefault(); setPersonaDetail(null) }
    }
    document.addEventListener('keydown', onEsc, true)
    return () => document.removeEventListener('keydown', onEsc, true)
  }, [logPop, personaDetail, setLogPop, setPersonaDetail])
  /** Edita campos de una subtarea por su id (título, %, nota, links, done). */
  const patchSubtask = (e: Epica, ti: number, sid: string, patch: Partial<EpicaSubtask>) => {
    const fresh = epicsRef.current.find(x => x.id === e.id) || e   // evita pisar cambios concurrentes (debounce)
    const tasks = clone(fresh.tasks); const st = tasks[ti]?.subtasks; if (!st) return
    const si = st.findIndex(x => x.id === sid); if (si < 0) return
    st[si] = { ...st[si], ...patch }
    patchEpic(fresh.id, { tasks })
  }
  const baselineDraft = (epicId: string, tid: string): EpicaTask | null => {
    const f = findTask(epicId, tid)
    return f ? { ...clone(f.t), links: f.t.links || [] } : null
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
    } else if (cur && !cur.tid && !(opts && opts.discard === true)) {
      // Tarea NUEVA: no hay borrador que recuperar después, así que un clic fuera o un Escape
      // perdían en silencio lo escrito. Si ya hay algo, se pregunta antes de tirarlo.
      const hayAlgo = !!((taskDraft.t || '').trim() || (taskDraft.resumen || '').trim() || (taskDraft.note || '').replace(/<[^>]*>/g, '').trim() || (taskDraft.subtasks || []).some(x => (x.t || '').trim()))
      if (hayAlgo && !window.confirm('¿Descartar la tarea nueva? Lo que escribiste no se guardará.')) return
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
    if (!t.t) {
      // Sin título no se puede guardar, pero tampoco se cierra: antes «Guardar» tiraba todo lo demás.
      showToast('Ponle un título a la tarea para guardarla', true)
      document.getElementById('ep-editor-titulo')?.focus()
      return
    }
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
      const subs = (taskDraft.subtasks || []).map(s => ({ ...s, id: s.id || uid(), t: (s.t || '').trim(), done: !!s.done })).filter(s => s.t)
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
    if (!window.confirm(`¿Eliminar "${t.t}"? Tendrás unos segundos para deshacerlo.`)) return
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
            <div role="dialog" aria-modal="true" aria-label="Detalle de la tarea" onClick={e => e.stopPropagation()} className={opts.docked ? 'ep-modal ep-acoplada' : grande ? 'ep-modal ep-ficha-grande' : 'ep-ficha-chica'} style={opts.docked ? { width: '100%', maxWidth: 'none', height: '100%', background: '#fff', borderRadius: 14, border: '1px solid rgba(15,35,64,0.10)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }
              : grande ? { width: '100%', maxWidth: 1320, height: 'calc(100dvh - 40px)', background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }
              : { width: '100%', maxWidth: 560, height: '100dvh', background: '#fff', borderRadius: '18px 0 0 18px', boxShadow: '-30px 0 60px -30px rgba(8,18,36,.55)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <div style={{ height: 4, background: ep.color, flexShrink: 0 }} />
              <div className="ep-modal-head" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '18px 26px 14px', borderBottom: '1px solid rgba(15,35,64,0.08)', flexShrink: 0 }}>
                  <div style={{ minWidth: 0 }}>
                    {/* La épica: pastilla de su color que abre la lista para moverla a otra (antes un <select> nativo). */}
                    {activeEpics.length > 1
                      ? <div style={{ display: 'flex', marginBottom: 8, minWidth: 0 }}><SelectorEpica epicas={activeEpics} valor={ep.id} onElegir={changeEpica} titulo="Mover esta actividad a otra épica" /></div>
                      : (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'rgba(20,35,61,0.55)', marginBottom: 7 }}>
                          <span style={{ width: 8, height: 8, borderRadius: 99, background: ep.color, flexShrink: 0 }} />
                          <span>{ep.name}</span>
                        </div>
                      )}
                    {/* Título editable que ENVUELVE a varias líneas (textarea auto-alto): usa todo el
                        ancho disponible en vez de recortar títulos largos. */}
                    <textarea key={`title:${t.id}`} defaultValue={t.t} rows={1} aria-label="Título de la tarea"
                      ref={el => { if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px' } }}
                      onInput={ev => { const el = ev.currentTarget; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px' }}
                      onKeyDown={ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.currentTarget.blur() } }}
                      onFocus={ev => { ev.currentTarget.style.background = '#fff'; ev.currentTarget.style.borderColor = 'rgba(15,35,64,0.18)' }}
                      onBlur={ev => { ev.currentTarget.style.background = 'transparent'; ev.currentTarget.style.borderColor = 'transparent'; const v = ev.currentTarget.value.trim().replace(/\s*\n\s*/g, ' '); if (v && v !== t.t) setTaskTitle(ep, i, v); else ev.currentTarget.value = t.t }}
                      className="serif ep-ficha-titulo" style={{ display: 'block', width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden', border: '1px solid transparent', borderRadius: 8, padding: '3px 7px', margin: '-3px -7px', fontWeight: 600, fontSize: 27, lineHeight: 1.15, color: '#10233F', background: 'transparent', outline: 'none', textDecoration: t.status === 'Terminada' ? 'line-through' : 'none' }} />
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 7 }}>
                      <InsigniaTablero origen={t.origen} />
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
                      <div onClick={() => alternarEnlaces()}
                        style={{ width: '100%', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', background: '#FBFAF6', padding: '6px 8px 6px 12px' }}>
                        <span style={{ width: 7, height: 7, borderRadius: 99, background: ep.color, flexShrink: 0 }} />
                        <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.6)' }}>Enlaces de {ep.name}</span>
                        <span style={{ fontSize: 10.5, fontWeight: 800, color: 'rgba(20,35,61,0.45)' }}>{links.length}</span>
                        <span style={{ flex: 1 }} />
                        <span onClick={ev => ev.stopPropagation()} style={{ display: 'inline-flex' }}><BotonPlegar abierta={enlacesAbiertos} onClick={() => alternarEnlaces()} nombre="los enlaces de la épica" /></span>
                      </div>
                      {enlacesAbiertos && (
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
                          <div className="ep-capa ep-capa-3" onClick={() => setLogPop(null)} style={{ position: 'fixed', inset: 0, zIndex: 92, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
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

                <div className="ep-ficha-pie" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '13px 26px', borderTop: '1px solid rgba(15,35,64,0.08)', flexWrap: 'wrap', flexShrink: 0, background: '#fff' }}>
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
      <div className="ep-capa" onClick={opts.onClose} style={{ position: 'fixed', inset: 0, zIndex: 82, background: grande ? 'rgba(10,22,42,0.5)' : 'rgba(10,22,42,0.28)', backdropFilter: grande ? 'blur(3px)' : 'none', display: 'flex', alignItems: 'center', justifyContent: grande ? 'center' : 'flex-end', padding: grande ? '20px' : 0, overflow: 'auto' }}>
        {card}
      </div>
    )
  }
  const renderFicha = () => (
    <>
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
          <div className="ep-capa ep-capa-2" onClick={() => setSubPop(null)} style={{ position: 'fixed', inset: 0, zIndex: 84, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflow: 'auto' }}>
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
        <div className="ep-capa ep-capa-4" style={{ position: 'fixed', inset: 0, zIndex: 95, background: 'rgba(10,22,42,0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ color: '#F3EFE6', font: '700 13px var(--font-ui)' }}>Cargando ficha…</div>
        </div>
      )}
      {personaDetail && (
        <div className="ep-capa ep-capa-4" onClick={() => setPersonaDetail(null)} style={{ position: 'fixed', inset: 0, zIndex: 95, background: 'rgba(10,22,42,0.6)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '20px 14px', overflow: 'auto' }}>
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
          <div className="ep-capa" onClick={() => closeTaskEdit()} style={{ position: 'fixed', inset: 0, zIndex: 82, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', overflow: 'auto' }}>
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
                          <div className="ep-editor-epicas" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxHeight: 118, overflowY: 'auto', padding: 1 }}>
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

                {/* Lo primero: qué es la tarea (título y resumen), antes de dónde vive. */}
                <label style={{ ...lbl, marginTop: 0 }}>Tarea</label>
                <input id="ep-editor-titulo" autoFocus={isNew || (typeof window !== 'undefined' && window.innerWidth > 700)} value={taskDraft.t} onChange={e => setTaskDraft(d => ({ ...d, t: e.target.value }))} placeholder="¿Qué hay que hacer?" style={inpBig} />

                <label style={lbl}>Resumen</label>
                {resumenReady.current
                  ? <textarea value={taskDraft.resumen || ''} onChange={e => setTaskDraft(d => ({ ...d, resumen: e.target.value }))} rows={3} placeholder="¿Qué es esta actividad y qué quieres lograr?" style={{ ...inpSmall, width: '100%', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 }} />
                  : <div style={{ ...inpSmall, width: '100%', color: 'rgba(20,35,61,0.5)', fontSize: 12 }}>Corre <code>sql/tareas-resumen.sql</code> en Supabase para activar este campo.</div>}


                {/* Feature — justo debajo de la épica (arriba), para que Épica→Feature se sienta
                    una sola decisión: cambia la épica de arriba y esto muestra SUS features. */}
                {target && (
                  <div style={{ margin: '18px 0 16px' }}>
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
                      <div onClick={() => alternarEnlaces()}
                        style={{ width: '100%', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', background: '#FBFAF6', padding: '6px 8px 6px 12px' }}>
                        <span style={{ width: 7, height: 7, borderRadius: 99, background: target?.color, flexShrink: 0 }} />
                        <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.6)' }}>Enlaces de {target?.name}</span>
                        <span style={{ fontSize: 10.5, fontWeight: 800, color: 'rgba(20,35,61,0.45)' }}>{links.length}</span>
                        <span style={{ flex: 1 }} />
                        <span onClick={ev => ev.stopPropagation()} style={{ display: 'inline-flex' }}><BotonPlegar abierta={enlacesAbiertos} onClick={() => alternarEnlaces()} nombre="los enlaces de la épica" /></span>
                      </div>
                      {enlacesAbiertos && (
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
                    <button onClick={() => setTaskDraft(d => ({ ...d, subtasks: [...(d.subtasks || []), { id: uid(), t: '', done: false }] }))} style={{ cursor: 'pointer', border: '1px solid rgba(194,147,58,0.35)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 8, padding: '5px 10px', fontSize: 11, fontWeight: 700, marginTop: 16 }}>+ Subtarea</button>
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

                <div className="ep-ficha-pie ep-editor-pie" style={{ display: 'flex', gap: 10, padding: '13px 26px', borderTop: '1px solid rgba(15,35,64,0.08)', flexShrink: 0, background: '#fff', flexWrap: 'wrap' }}>
                  {!isNew && <button onClick={deleteTask} style={{ cursor: 'pointer', border: '1px solid rgba(176,82,46,0.3)', background: 'rgba(176,82,46,0.08)', color: '#B0522E', borderRadius: 10, padding: '11px 14px', fontSize: 12.5, fontWeight: 700 }}>Eliminar</button>}
                  <span style={{ flex: 1 }} />
                  <button onClick={() => closeTaskEdit()} style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', borderRadius: 10, padding: '11px 16px', fontSize: 12.5, fontWeight: 700, color: 'rgba(20,35,61,0.6)' }}>Cancelar</button>
                  <button onClick={saveTask} style={{ ...goldBtn, padding: '11px 20px', fontSize: 12.5 }}>Guardar</button>
                </div>
            </div>
          </div>
        )
      })()}
    </>
  )

  return {
    patchSubtask,
    baselineDraft,
    closeTaskEdit,
    saveTask,
    deleteTask,
    renderTaskDetail,
    renderFicha,
  }
}
