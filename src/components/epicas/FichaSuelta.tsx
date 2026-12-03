'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { Epica, EpicaTask } from '@/lib/supabase'
import type { Persona, Vida } from '@/lib/persona-card'
import { readWaitSince } from '@/lib/waiting'
import type { FichaEmbebida } from '../EpicasDashboard'
import { milestoneDone, todayISO, type PersonaOpt } from './core'
import { DRAFT_CACHE_KEY } from './planDia'
import { AvisoFlotante } from './ui'
import { useEpicas, EpicasCtx } from './useEpicas'
import { useAccionesTarea } from './useAccionesTarea'
import { useFichaTarea } from './FichaTarea'
import { useFocoEpicas } from './useFocoEpicas'

/* ─── Ficha suelta (modo ficha de Mi día y Roadmap) ─────────────────────
   Lo mismo que montar EpicasDashboard con `ficha=`, pero sin la página: los datos
   (useEpicas), las acciones de tarea, la sesión de foco y la ficha con sus popups,
   más los efectos que en modo ficha sí corren en Épicas (copiados tal cual):
   tamaño de ficha guardado, «esperando desde», personas, avance pendiente al
   desmontar, cambio de día, objetivos cumplidos, borrador del editor, foco
   atrapado en el diálogo, Escape y avisar al que la abrió al cerrarse.
   Lo que en modo ficha está apagado en Épicas (preferencias, URL, recordatorios,
   recarga al volver a la pestaña) aquí ni existe. Paso 3c de docs/plan-partir-epicas.md. */
export default function FichaSuelta({ initialEpics, ficha }: { initialEpics: Epica[]; ficha: FichaEmbebida }) {
  const [today, setToday] = useState<string>(todayISO())
  const todayRef = useRef(today)
  const [, setFeaturedId] = useState<string | null>(ficha.eId)
  const datos = useEpicas({ initialEpics, ficha, setFeaturedId })
  const { epics, toast, setToast, showToast, writeChain } = datos

  // Estado de pantalla que piden las acciones y la ficha (mismos tipos y valores iniciales que en Épicas).
  const [taskEdit, setTaskEdit] = useState<{ epicId: string; tid: string | null } | null>(null)
  const [taskEditTarget, setTaskEditTarget] = useState<string>('')
  const [taskView, setTaskView] = useState<{ eId: string; tid: string } | null>({ eId: ficha.eId, tid: ficha.tid })
  const [taskDraft, setTaskDraft] = useState<EpicaTask>({ t: '', status: 'Por hacer', due: '', note: '', links: [] })
  const [viewDate, setViewDate] = useState<string>(todayISO())
  const [featQuickAdd, setFeatQuickAdd] = useState(false)
  const [featQuickName, setFeatQuickName] = useState('')
  const [estCustomId, setEstCustomId] = useState<string | null>(null)
  const [waitSince, setWaitSince] = useState<Record<string, string>>({})
  const [fichaTam, setFichaTamState] = useState<'grande' | 'chica'>('grande')
  const [personas, setPersonas] = useState<PersonaOpt[]>([])
  const [personaDetail, setPersonaDetail] = useState<{ persona: Persona; recuerdos: Vida[] } | null>(null)
  const [personaLoading, setPersonaLoading] = useState<string | null>(null)
  const [subPop, setSubPop] = useState<{ eId: string; tid: string; sid: string } | null>(null)
  const [subSort, setSubSort] = useState<'manual' | 'prioridad' | 'dificultad' | 'dia'>('manual')
  const subNoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const taskNoteTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const [newSubtask, setNewSubtask] = useState('')
  const [logExpanded, setLogExpanded] = useState(false)
  const [logPop, setLogPop] = useState<string | null>(null)
  const [newComment, setNewComment] = useState('')
  const [editingComment, setEditingComment] = useState<{ at: string; text: string } | null>(null)
  const [taskLinksOpen, setTaskLinksOpen] = useState(true)
  const progressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const progressPending = useRef<{ id: string; tasks: EpicaTask[] } | null>(null)
  // Estado de la página que la ficha sólo limpia o ajusta al mover una tarea; aquí no se pinta.
  const [, setPrioMenu] = useState<string | null>(null)
  const [, setRowMenu] = useState<string | null>(null)
  const [, setBacklogSel] = useState<Set<string>>(new Set())
  const [, setPlanSel] = useState<Set<string>>(new Set())
  const [, setMdSel] = useState<{ eId: string; tid: string } | null>(null)

  const activeEpics = useMemo(() => epics.filter(e => !e.archived), [epics])
  const draftCacheRef = useRef<Record<string, { draft: EpicaTask; target: string }>>({})
  const editOpenSnapshotRef = useRef<EpicaTask | null>(null)
  const acciones = useAccionesTarea(datos, { activeEpics, draftCacheRef, editOpenSnapshotRef, estCustomId, featQuickAdd, featQuickName, progressPending, progressTimer, setBacklogSel, setEstCustomId, setFeatQuickAdd, setFeatQuickName, setFeaturedId, setFichaTamState, setPersonaDetail, setPersonaLoading, setPrioMenu, setRowMenu, setTaskDraft, setTaskEdit, setTaskEditTarget, setWaitSince, today, viewDate, waitSince })
  const { findTask, patchObjetivo } = acciones
  const focus = useFocoEpicas(datos, acciones)

  useEffect(() => { try { const v = localStorage.getItem('epicas.fichaTam.v1'); if (v === 'chica' || v === 'grande') setFichaTamState(v) } catch { /* noop */ } }, [])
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

  // En modo ficha, de los modales de Épicas sólo pueden abrirse estos.
  const anyModal = !!(taskEdit || taskView || focus.busy)
  // Gestión de foco del diálogo (igual que en Épicas): al abrir, el foco entra al panel y Tab queda
  // atrapado dentro; al cerrar, vuelve al elemento que lo abrió.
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
  useEffect(() => { try { const r = localStorage.getItem(DRAFT_CACHE_KEY); if (r) draftCacheRef.current = JSON.parse(r) } catch { /* noop */ } }, [])

  // Al cerrar el popup (y su editor) o si la tarea ya no existe, se avisa a quien la abrió para que se desmonte.
  const fichaCerrada = useRef(false)
  useEffect(() => {
    if (fichaCerrada.current) return
    if (!taskEdit && (!taskView || !findTask(taskView.eId, taskView.tid))) {
      fichaCerrada.current = true
      // Un avance a medio teclear se manda ya (no esperar al desmontaje) y entra en lo que el Roadmap espera.
      if (progressTimer.current) clearTimeout(progressTimer.current)
      const p = progressPending.current; progressPending.current = null
      const avance = p ? fetch('/api/tareas/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ epicaId: p.id, update: p.tasks }), keepalive: true }).catch(() => {}) : null
      ficha.onClose(Promise.all([...writeChain.current.values(), avance]))
    }
  }, [ficha, taskView, taskEdit, epics])

  const { closeTaskEdit, renderFicha } = useFichaTarea(datos, acciones, { activeEpics, draftCacheRef, editOpenSnapshotRef, editingComment, fichaTam, focus, logExpanded, logPop, newComment, newSubtask, personaDetail, personaLoading, personas, setBacklogSel, setEditingComment, setEstCustomId, setFeaturedId, setLogExpanded, setLogPop, setMdSel, setNewComment, setNewSubtask, setPersonaDetail, setPlanSel, setSubPop, setSubSort, setTaskDraft, setTaskEdit, setTaskEditTarget, setTaskLinksOpen, setTaskView, setViewDate, setWaitSince, subNoteTimer, subPop, subSort, taskDraft, taskEdit, taskEditTarget, taskLinksOpen, taskNoteTimers, taskView, today, viewDate })

  // Escape cierra lo más superficial (lo que en modo ficha atiende el handler de Épicas).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (subPop) { setSubPop(null); return }
      // El editor completo cierra pasando por closeTaskEdit() para guardar el borrador si hay cambios.
      if (taskEdit) { closeTaskEdit(); return }
      if (taskView) { setTaskView(null); return }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
    // taskDraft/taskEditTarget: para que closeTaskEdit() compare contra el borrador más reciente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subPop, taskEdit, taskView, taskDraft, taskEditTarget])

  return (
    <EpicasCtx.Provider value={datos}>
    <div style={{ minHeight: '100%' }}>
      <div className="ep-focus-card" style={{ display: 'contents' }}>{focus.card}</div>
      {renderFicha()}
      {toast && <AvisoFlotante toast={toast} setToast={setToast} />}
    </div>
    </EpicasCtx.Provider>
  )
}
