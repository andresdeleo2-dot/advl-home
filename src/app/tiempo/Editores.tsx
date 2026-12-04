'use client'

/* Editores en ventana: la tarea completa (paridad con Épicas) y un registro del historial. */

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
import { DIFFS, DiffIcon, LBL, NLbl, PRIOS, PRIO_TONE, PrioIcon, SERIF, TASK_STATUSES, TodayTask, doneDayFor } from './comun'

/** Detalle de tarea: TODA la info con el formato de Épicas; edita lo principal aquí. */
export function TaskDetail({ info, epicas, allTasks, resumenReady, remindReady, comentariosReady, waitingReady, featuresReady, personas, personaReady, personaLoading, onOpenPersona, blockedByReady, iniciativaIdReady, nextPlanOrder, onAutoSave, onUnplan, onCreate, onStart, onLinkObjetivo, onLinkFeatureObjetivo, onCreateFeature, onClose }: {
  info: { epicaId: string; epicaName: string; color: string; task: EpicaTask; creating?: boolean }
  epicas: { id: string; name: string; color: string; kpis: EpicaMilestone[]; links?: EpicaLink[]; features?: EpicaFeature[] }[]
  allTasks: TodayTask[] | null
  resumenReady: boolean
  remindReady: boolean
  comentariosReady: boolean
  waitingReady: boolean
  featuresReady: boolean
  personas: PersonaOpt[]
  personaReady: boolean
  personaLoading: string | null
  onOpenPersona: (id: string) => void
  blockedByReady: boolean
  iniciativaIdReady: boolean
  nextPlanOrder: (day: string) => number
  onAutoSave: (epicaId: string, t: EpicaTask) => void
  onUnplan: (epicaId: string, t: EpicaTask) => void
  onCreate: (epicaId: string, t: EpicaTask) => void; onStart: (info: { epicaId: string; task: EpicaTask }, dur: number) => void
  onLinkObjetivo: (epicaId: string, taskId: string, milestoneId: string | null) => void
  onLinkFeatureObjetivo: (epicaId: string, featureId: string, taskId: string, milestoneId: string | null) => void
  onCreateFeature: (epicaId: string, name: string) => string | null
  onClose: () => void
}) {
  const creating = !!info.creating
  const [t, setT] = useState<EpicaTask>(info.task)
  const [epId, setEpId] = useState(info.epicaId)
  const [startDur, setStartDur] = useState(0)
  const [comment, setComment] = useState('')
  const [editingComment, setEditingComment] = useState<{ at: string; text: string } | null>(null)  // comentario en edición (at = su id) + borrador
  const [newSub, setNewSub] = useState('')
  const [bitDate, setBitDate] = useState(iso(new Date()))
  const [bitNote, setBitNote] = useState('')
  const [featQuickAdd, setFeatQuickAdd] = useState(false)   // input de "+ Nuevo feature" abierto
  const [featQuickName, setFeatQuickName] = useState('')
  const [epLinksOpen, setEpLinksOpen] = useState(true)   // dropdown "Enlaces de {épica}" (abierto por defecto para que se vean)
  const [subPop, setSubPop] = useState<number | null>(null)  // subtarea abierta (editar nota/links/%)
  const [logPop, setLogPop] = useState<number | null>(null)  // día de bitácora abierto (editar %/nota en popup); guarda el índice ORIGINAL en progressLog
  const [slLabel, setSlLabel] = useState('')             // nuevo link de subtarea: etiqueta
  const [slUrl, setSlUrl] = useState('')                 // nuevo link de subtarea: url
  const noteRef = useRef<HTMLDivElement>(null)
  const saveT = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flushRef = useRef<() => void>(() => {})   // guarda pendiente lo último (usado al cerrar)
  // La nota es contentEditable NO controlado: se fija una sola vez al abrir; así el
  // re-render del reloj (cada segundo) no reescribe ni borra lo que estás tecleando.
  useEffect(() => { if (noteRef.current) noteRef.current.innerHTML = sanitizeHtml(info.task.note || '') }, [])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (logPop !== null) { setLogPop(null); return } if (subPop !== null) { setSubPop(null); return } flushRef.current(); onClose() } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose, subPop, logPop])
  // Diseño navy idéntico al editor de Épicas.
  const nf: CSSProperties = { background: '#fff', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 9, padding: '8px 10px', fontSize: 13, color: '#14233D', boxSizing: 'border-box' }
  const eb: CSSProperties = { fontSize: 10, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }
  const smallBtn: CSSProperties = { border: '1px solid rgba(194,147,58,0.35)', background: 'rgba(194,147,58,0.10)', color: '#A87A2C', borderRadius: 9, padding: '5px 10px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }
  const box = (on: boolean, c: string, bg: string): CSSProperties => ({ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '9px 6px', borderRadius: 10, cursor: 'pointer', fontSize: 12, fontWeight: 700, border: on ? `1px solid ${c}` : '1px solid rgba(15,35,64,0.14)', background: on ? bg : '#fff', color: on ? c : 'rgba(20,35,61,0.55)' })
  const objetivos = (epicas.find(e => e.id === epId)?.kpis) || []
  const linkedId = objetivos.find(k => (k.taskIds || []).includes(t.id!))?.id || ''
  const features = (epicas.find(e => e.id === epId)?.features) || []
  const feat = features.find(f => f.id === t.featureId)
  const featKpis = feat?.kpis || []
  // Cambiar de Feature NO debe dejar la Iniciativa colgando del anterior (la cascada es Feature → Iniciativa):
  // sólo se toca la clave si la tarea ya tenía una (implica que la columna existe → no rompe el sync sin migrar). Se limpia con ''
  // y NO con undefined: JSON.stringify tira las claves undefined, así que el server jamás se enteraba y la columna conservaba el valor.
  const sinIniAjena = (p: EpicaTask, featureId?: string): Partial<EpicaTask> =>
    p.iniciativaId && !(featureId && (features.find(f => f.id === featureId)?.iniciativas || []).some(x => x.id === p.iniciativaId)) ? { iniciativaId: '' } : {}
  const linkedFeatureObjId = featKpis.find(k => (k.taskIds || []).includes(t.id!))?.id || ''
  const addSubQuick = () => { const v = newSub.trim(); if (!v) return; setT(p => ({ ...p, subtasks: [...(p.subtasks || []), { id: uid(), t: v, done: false }] })); setNewSub('') }
  const setLog = (fn: (a: EpicaProgressEntry[]) => EpicaProgressEntry[]) => setT(p => ({ ...p, progressLog: fn(p.progressLog || []) }))
  // La nota "⏱ Xh Ym trabajado" la pone Tiempo automáticamente; para editar la nota real la tratamos
  // como vacía (el tiempo ya se muestra aparte con `min`). Así el usuario escribe QUÉ hizo ese día.
  const logAdvance = () => {
    setLog(a => {
      const i = a.findIndex(e => e.d === bitDate && (e as { min?: number }).min == null)
      const entry: EpicaProgressEntry = { d: bitDate, pct: t.progress ?? 0, ...(bitNote.trim() ? { note: bitNote.trim() } : {}) }
      return i >= 0 ? a.map((x, j) => j === i ? { ...x, ...entry } : x) : [...a, entry]
    }); setBitNote('')
  }
  const withNote = (): EpicaTask => ({ ...t, note: sanitizeHtml(noteRef.current?.innerHTML ?? t.note ?? '') })
  // Auto-guardado: cada cambio se escribe solo a Épicas (debounce 600ms); no hay que picar "Guardar".
  flushRef.current = () => { if (saveT.current) { clearTimeout(saveT.current); saveT.current = null } if (!creating) onAutoSave(epId, withNote()) }
  useEffect(() => {
    if (creating) return
    if (saveT.current) clearTimeout(saveT.current)
    saveT.current = setTimeout(() => onAutoSave(epId, withNote()), 600)
    return () => { if (saveT.current) clearTimeout(saveT.current) }
  }, [t, epId])   // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => { flushRef.current(); onClose() }
  const invested = (t.progressLog || []).reduce((s, e) => s + ((e as { min?: number }).min || 0), 0)
  const epObj = epicas.find(e => e.id === epId)
  const epColor = epObj?.color || info.color
  const epLinks = (epObj?.links || []).filter(l => l.url && l.url !== '#')   // conexiones de la épica (Personas, etc.)
  const diasTrab = new Set((t.progressLog || []).map(l => l.d)).size          // días distintos trabajados
  const diasCon = t.createdAt ? Math.max(0, Math.round((Date.parse(iso(new Date()) + 'T00:00:00') - Date.parse(t.createdAt + 'T00:00:00')) / 86400000)) : 0
  const setSubs = (fn: (a: NonNullable<EpicaTask['subtasks']>) => NonNullable<EpicaTask['subtasks']>) => setT(p => ({ ...p, subtasks: fn(p.subtasks || []) }))
  const setLinks = (fn: (a: NonNullable<EpicaTask['links']>) => NonNullable<EpicaTask['links']>) => setT(p => ({ ...p, links: fn(p.links || []) }))
  const addComment = () => { if (!comment.trim()) return; setT(p => ({ ...p, comentarios: [...(p.comentarios || []), { at: new Date().toISOString(), text: comment.trim() }] })); setComment('') }
  // Editar un comentario: conserva `at` (fecha de creación) y agrega la fecha de esta edición a editedAt (paridad con Épicas).
  const editComment = (at: string, text: string) => { const txt = text.trim(); if (!txt) return; setT(p => ({ ...p, comentarios: (p.comentarios || []).map(c => c.at === at ? { ...c, text: txt, editedAt: [...(c.editedAt || []), new Date().toISOString()] } : c) })) }
  const removeComment = (at: string) => setT(p => ({ ...p, comentarios: (p.comentarios || []).filter(c => c.at !== at) }))
  // Marcar terminada desde aquí: guarda TODO (edits + terminada en la fecha "hacer") en una escritura y cierra.
  const markDoneHere = () => {
    if (saveT.current) { clearTimeout(saveT.current); saveT.current = null }
    const base = withNote()
    // Fuente única: completeRecurring decide todo (recurrente→reprograma o cierra serie, normal→Terminada).
    const done: EpicaTask = completeRecurring(base, iso(new Date()), nextPlanOrder)
    onAutoSave(epId, done); onClose()
  }

  return (
    <div onClick={creating ? onClose : close} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '14px 10px', overflow: 'auto', fontFamily: 'var(--tiempo-ui), system-ui, sans-serif' }}>
      <div role="dialog" aria-modal="true" aria-label={creating ? 'Nueva tarea' : 'Editar tarea'} onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 1160, maxHeight: '96vh', background: '#fff', borderRadius: 18, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <div style={{ height: 4, background: epColor, flexShrink: 0 }} />
        <div style={{ padding: '20px 24px 22px', display: 'flex', flexDirection: 'column', overflowY: 'auto', flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, position: 'sticky', top: -20, background: '#fff', zIndex: 3, paddingTop: 20, marginTop: -20 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: epColor }} />{creating ? 'Nueva tarea' : info.epicaName}{!creating && <span style={{ color: 'rgba(20,35,61,0.4)' }}>· se guarda solo</span>}</div>
            <button aria-label="Cerrar" onClick={creating ? onClose : close} style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, color: 'rgba(20,35,61,0.55)', fontSize: 15 }}>✕</button>
          </div>

          {creating && (<><NLbl>Épica</NLbl><select value={epId} onChange={e => setEpId(e.target.value)} style={{ ...nf, width: '100%' }}>{epicas.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></>)}

          <input autoFocus value={t.t} placeholder="¿Qué hay que hacer?" onChange={e => setT({ ...t, t: e.target.value })} style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 24, lineHeight: 1.1, color: '#10233F', border: 'none', outline: 'none', background: 'transparent', margin: '8px 0 4px', padding: 0, width: '100%' }} />

          {/* Resumen de la actividad (qué es y qué se quiere lograr) — distinto de la nota */}
          <div style={{ margin: '8px 0 14px' }}>
            <NLbl>Resumen</NLbl>
            {resumenReady
              ? <textarea value={t.resumen || ''} onChange={e => setT({ ...t, resumen: e.target.value })} rows={3} placeholder="¿Qué es esta actividad y qué quieres lograr?" style={{ ...nf, width: '100%', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5, marginTop: 4 }} />
              : <div style={{ ...nf, width: '100%', color: 'rgba(20,35,61,0.5)', fontSize: 12, marginTop: 4 }}>Corre <code>sql/tareas-resumen.sql</code> en Supabase para activar este campo.</div>}
          </div>

          {!creating && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '2px 0 10px' }}>
              {t.createdAt && <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.5)' }}>Creada · {cap(new Date(t.createdAt + 'T00:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }))}</span>}
              {invested > 0 && <span style={{ fontSize: 11, fontWeight: 700, color: '#2E6E6E' }}>⏱ {hm(invested)} invertidos</span>}
              {t.status !== 'Terminada' && diasCon >= 1 && <span style={{ fontSize: 11, fontWeight: 700, color: '#A87A2C' }}>🕐 llevas {diasCon} {diasCon === 1 ? 'día' : 'días'} en esto</span>}
              {diasTrab >= 2 && <span title="Días distintos en que le has metido mano" style={{ fontSize: 11, fontWeight: 700, color: '#7A6FB0' }}>⧗ trabajada en {diasTrab} días</span>}
              {t.repeat && <span style={{ fontSize: 11, fontWeight: 700, color: '#7A6FB0', background: 'rgba(122,111,176,0.10)', border: '1px solid rgba(122,111,176,0.28)', borderRadius: 99, padding: '2px 9px' }}>↻ Se repite{t.repeat.unit === 'dia' ? ' cada día' : t.repeat.unit === 'semana' ? ' cada semana' : t.repeat.unit === 'mes' ? ' cada mes' : ''}{(t.repeatDone?.length ?? 0) > 0 ? ` · ${t.repeatDone!.length} ${t.repeatDone!.length === 1 ? 'ciclo' : 'ciclos'}` : ''}</span>}
            </div>
          )}

          {/* Enlaces de la épica (conexiones: Personas, Dashboard, etc.) — igual que en Épicas */}
          {!creating && epLinks.length > 0 && (
            <div style={{ marginBottom: 14, borderRadius: 12, border: '1px solid rgba(15,35,64,0.10)', overflow: 'hidden' }}>
              <button onClick={() => setEpLinksOpen(o => !o)} aria-expanded={epLinksOpen} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', border: 'none', background: '#FBFAF6', padding: '10px 12px' }}>
                <span style={{ width: 7, height: 7, borderRadius: 99, background: epColor, flexShrink: 0 }} />
                <span style={{ font: '700 10px/1 var(--tiempo-ui)', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.6)' }}>Enlaces de {epObj?.name || info.epicaName}</span>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: 'rgba(20,35,61,0.45)' }}>{epLinks.length}</span>
                <span style={{ flex: 1 }} />
                <span style={{ fontSize: 12, color: 'rgba(20,35,61,0.45)', transform: epLinksOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>▾</span>
              </button>
              {epLinksOpen && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '10px 12px', borderTop: '1px solid rgba(15,35,64,0.08)' }}>
                  {epLinks.map((l, li) => (
                    <a key={li} href={safeUrl(l.url)} target={linkTarget(l.url)} rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none', fontSize: 12, fontWeight: 600, color: '#16365F', background: '#fff', border: '1px solid rgba(15,35,64,0.12)', borderRadius: 99, padding: '5px 11px' }}>
                      <span style={{ width: 7, height: 7, borderRadius: 99, background: typeColor(l.type), flexShrink: 0 }} />{l.l}
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Feature — justo debajo de la épica (arriba), para que Épica→Feature se sienta una
              sola decisión: cambia la épica y esto muestra sus features. */}
          <NLbl>Feature</NLbl>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 4 }}>
            {features.map(f => {
              const on = t.featureId === f.id
              const fc = f.color || '#5B6B86'
              return (
                <button key={f.id} type="button" onClick={() => setT(p => ({ ...p, featureId: on ? '' : f.id, ...sinIniAjena(p, on ? undefined : f.id) }))}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', borderRadius: 99, padding: '7px 12px', fontSize: 12, fontWeight: 700, border: on ? `1.5px solid ${fc}` : '1px solid rgba(15,35,64,0.14)', background: on ? hexA(fc, 0.12) : '#fff', color: on ? fc : 'rgba(20,35,61,0.6)' }}>
                  <span style={{ width: 8, height: 8, borderRadius: 99, background: fc, flexShrink: 0 }} />{f.t}
                </button>
              )
            })}
            {featQuickAdd ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <input autoFocus value={featQuickName} onChange={e => setFeatQuickName(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') { const id = onCreateFeature(epId, featQuickName); if (id) setT(p => ({ ...p, featureId: id, ...sinIniAjena(p, id) })); setFeatQuickAdd(false); setFeatQuickName('') }
                    if (e.key === 'Escape') { setFeatQuickAdd(false); setFeatQuickName('') }
                  }}
                  placeholder="Nombre del feature" style={{ border: '1px solid rgba(15,35,64,0.2)', borderRadius: 99, padding: '6px 11px', fontSize: 12, outline: 'none', width: 140 }} />
                <button type="button" title="Crear" onClick={() => { const id = onCreateFeature(epId, featQuickName); if (id) setT(p => ({ ...p, featureId: id, ...sinIniAjena(p, id) })); setFeatQuickAdd(false); setFeatQuickName('') }} style={{ cursor: 'pointer', border: 'none', borderRadius: 99, padding: '7px 10px', fontSize: 12, fontWeight: 800, background: '#10233F', color: '#fff' }}>✓</button>
                <button type="button" title="Cancelar" onClick={() => { setFeatQuickAdd(false); setFeatQuickName('') }} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.5)', fontSize: 13 }}>✕</button>
              </span>
            ) : (
              <button type="button" onClick={() => { setFeatQuickAdd(true); setFeatQuickName('') }} style={{ cursor: 'pointer', borderRadius: 99, padding: '7px 12px', fontSize: 12, fontWeight: 700, border: '1px dashed rgba(15,35,64,0.28)', background: '#fff', color: 'rgba(20,35,61,0.55)' }}>+ Nuevo</button>
            )}
          </div>
          {/* Iniciativa (dentro del Feature elegido) + Responsable — Feature → Iniciativa → Tarea.
              Escritura gateada (igual que "¿Qué esperas?" arriba): sin la columna, el POST a
              /api/tareas/sync fallaría ENTERO (no sólo este campo) porque ahí no se filtra por
              columna existente como sí hace el GET de /api/epicas. */}
          {feat && (feat.iniciativas || []).length > 0 && (<>
            <NLbl>Iniciativa</NLbl>
            <select disabled={!iniciativaIdReady} value={t.iniciativaId || ''} onChange={e => { if (iniciativaIdReady) setT(p => ({ ...p, iniciativaId: e.target.value })) }} style={{ ...nf, width: '100%', fontWeight: 600, color: t.iniciativaId ? '#16365F' : 'rgba(20,35,61,0.5)', marginBottom: 4, opacity: iniciativaIdReady ? 1 : .6 }}>
              <option value="">— Ninguna —</option>
              {(feat.iniciativas || []).map(ini => <option key={ini.id} value={ini.id}>{ini.nombre}</option>)}
            </select>
          </>)}
          <NLbl>Responsable</NLbl>
          <input disabled={!iniciativaIdReady} value={t.responsable || ''} onChange={e => { if (iniciativaIdReady) setT(p => ({ ...p, responsable: e.target.value || undefined })) }} placeholder="yo, abogado, contador…" style={{ ...nf, width: '100%', marginBottom: 4, opacity: iniciativaIdReady ? 1 : .6 }} />
          {!iniciativaIdReady && <div style={{ fontSize: 10.5, color: '#8a3c2a', marginTop: -2, marginBottom: 4 }}>Corre sql/epicas-21-tarea-iniciativa.sql para guardar Iniciativa/Responsable.</div>}

          {feat && featKpis.length > 0 && (<><NLbl>Contribuye a (del feature)</NLbl>
            <select value={linkedFeatureObjId} onChange={e => onLinkFeatureObjetivo(epId, feat.id, t.id!, e.target.value || null)} style={{ ...nf, width: '100%', fontWeight: 600, color: linkedFeatureObjId ? '#16365F' : 'rgba(20,35,61,0.5)' }}>
              <option value="">— Ningún objetivo —</option>
              {featKpis.map(o => <option key={o.id} value={o.id}>{o.t}</option>)}
            </select></>)}

          {/* Persona — liga la tarea a alguien del archivo "Mi Vida" (mismo Supabase) */}
          <NLbl>Persona</NLbl>
          <div style={{ marginBottom: 4 }}>
            <PersonaPicker personas={personas} personaId={t.personaId} personaNombre={t.personaNombre} ready={personaReady}
              loading={personaLoading === t.personaId} onOpenFicha={onOpenPersona}
              onPick={(id, nombre) => setT(p => ({ ...p, personaId: id || undefined, personaNombre: id ? nombre : undefined }))} />
          </div>

          {/* Depende de — secuenciar tu propio trabajo, en cualquier estado (no exige 'Esperando') */}
          <NLbl>Depende de</NLbl>
          <div style={{ marginBottom: 4 }}>
            {(() => {
              const dep = (allTasks || []).find(x => x.task.id === t.blockedByTaskId)
              const depDone = !!dep && dep.task.status === 'Terminada'
              const byEpica = new Map<string, TodayTask[]>()
              for (const x of (allTasks || [])) {
                if (!x.task.id || x.task.id === t.id || x.task.status === 'Archivada') continue
                if (!byEpica.has(x.epicaId)) byEpica.set(x.epicaId, [])
                byEpica.get(x.epicaId)!.push(x)
              }
              return (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <select value={t.blockedByTaskId || ''} onChange={e => setT(p => ({ ...p, blockedByTaskId: e.target.value || undefined }))} style={{ ...nf, cursor: 'pointer', color: t.blockedByTaskId ? '#1c1a17' : '#a49b90' }}>
                    <option value="">— Ninguna —</option>
                    {[...byEpica.entries()].map(([epId2, opts]) => (
                      <optgroup key={epId2} label={opts[0].epicaName}>
                        {opts.map(x => <option key={x.task.id} value={x.task.id}>{x.task.t}{x.task.status === 'Terminada' ? ' ✓ terminada' : ''}</option>)}
                      </optgroup>
                    ))}
                  </select>
                  {dep && <span style={{ fontSize: 11.5, fontWeight: 700, color: depDone ? '#4f6238' : '#8a3c2a' }}>{depDone ? `✓ ${dep.task.t} lista` : `🔗 primero: ${dep.task.t}`}</span>}
                </div>
              )
            })()}
            {t.blockedByTaskId && !blockedByReady && <div style={{ fontSize: 10.5, color: '#8a3c2a', marginTop: 4 }}>Corre sql/epicas-16-blocked-by.sql para guardarlo.</div>}
          </div>

          <div className="td-grid" style={{ marginTop: 6 }}>
          <div className="td-col">
          <NLbl>Estado</NLbl>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[...TASK_STATUSES, 'Archivada'].map(s => { const ts = taskStyle(s); const on = t.status === s; return <button key={s} onClick={() => {
              if (t.id) { const wasW = t.status === 'Esperando', willW = s === 'Esperando'; if (wasW !== willW) markWaitSince(t.id, willW, iso(new Date())) }
              setT(p => {
                // "Terminada" pasa por la fuente única (completeRecurring): recurrente → reprograma /
                // cierra serie; normal → Terminada hoy. Igual que en Épicas.
                if (s === 'Terminada' && p.status !== 'Terminada') return completeRecurring(p, iso(new Date()), nextPlanOrder)
                return { ...p, status: s, doneAt: s === 'Terminada' ? (p.doneAt || iso(new Date())) : undefined }
              })
            }} style={{ cursor: 'pointer', borderRadius: 8, padding: '6px 11px', fontSize: 12, fontWeight: 700, border: on ? `1px solid ${ts.c}` : '1px solid rgba(15,35,64,0.14)', background: on ? ts.bg : '#fff', color: on ? ts.c : 'rgba(20,35,61,0.55)' }}>{ts.label}</button> })}
          </div>
          {/* Al elegir "Esperando": QUÉ esperas (email/respuesta/…), como en las otras vistas. */}
          {t.status === 'Esperando' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', marginTop: 9, padding: '9px 11px', borderRadius: 10, border: '1px solid rgba(194,147,58,0.35)', background: 'rgba(194,147,58,0.07)' }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.04em', textTransform: 'uppercase', color: '#a87a2c' }}>🔔 ¿Qué esperas?</span>
              {WAIT_REASONS_SIMPLE.map(([val, ic, lbl]) => { const sel = t.waitingFor === val; return (
                <button key={val} onClick={() => { if (waitingReady) setT(p => ({ ...p, waitingFor: val })) }} style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 11px', fontSize: 11.5, fontWeight: 700, border: sel ? 'none' : '1px solid rgba(168,122,44,0.4)', background: sel ? '#c2933a' : '#fff', color: sel ? '#fff' : '#8a5a1a' }}>{ic} {lbl}</button>
              )})}
              <button onClick={() => { if (t.id) markWaitSince(t.id, false, iso(new Date())); setT(p => ({ ...p, status: p.plan === iso(new Date()) ? 'En curso' : 'Por hacer', ...(waitingReady ? { waitingFor: '' } : {}) })) }} title="La quitas de espera y vuelve a trabajable" style={{ cursor: 'pointer', borderRadius: 8, padding: '5px 11px', fontSize: 11.5, fontWeight: 800, border: 'none', background: '#2E6E6E', color: '#fff' }}>✓ Ya llegó · quitar espera</button>
              <span style={{ flexBasis: '100%', fontSize: 10.5, color: 'rgba(20,35,61,0.5)' }}>No la trabajas: sólo checas si ya llegó. Sale arriba en &quot;En espera · por revisar&quot;.</span>
              {!waitingReady && <span style={{ flexBasis: '100%', fontSize: 9.5, color: 'rgba(176,82,46,0.9)' }}>Corre sql/epicas-11-waiting-for.sql para guardar qué esperas.</span>}
            </div>
          )}

          {objetivos.length > 0 && (<><NLbl>Contribuye a</NLbl>
            <select value={linkedId} onChange={e => onLinkObjetivo(epId, t.id!, e.target.value || null)} style={{ ...nf, width: '100%', fontWeight: 600, color: linkedId ? '#16365F' : 'rgba(20,35,61,0.5)' }}>
              <option value="">— Ningún objetivo —</option>
              {objetivos.map(o => <option key={o.id} value={o.id}>{o.t}</option>)}
            </select></>)}

          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 4 }}>
            <div style={{ flex: 1, minWidth: 210 }}><NLbl>Prioridad</NLbl>
              <div style={{ display: 'flex', gap: 6 }}>{PRIOS.map(p => { const on = t.priority === p; return <button key={p} onClick={() => setT({ ...t, priority: on ? undefined : p })} style={box(on, PRIO_TONE[p], PRIO_TONE[p] + '1f')}><PrioIcon p={p} on={on} />{cap(p)}</button> })}</div>
            </div>
            <div style={{ flex: 1, minWidth: 210 }}><NLbl>Dificultad</NLbl>
              <div style={{ display: 'flex', gap: 6 }}>{DIFFS.map((d, di) => <button key={d} onClick={() => setT({ ...t, difficulty: t.difficulty === d ? undefined : d })} style={box(t.difficulty === d, '#5B6B86', 'rgba(91,107,134,0.12)')}><DiffIcon n={di + 1} />{cap(d)}</button>)}</div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 12, marginBottom: 6 }}>
            <span style={eb}>Avance</span><span style={{ fontSize: 12, fontWeight: 800, color: '#16365F' }}>{t.progress || 0}%</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input type="range" min={0} max={100} step={5} value={t.progress || 0} onChange={e => setT({ ...t, progress: Number(e.target.value) })} style={{ flex: 1, accentColor: '#3E8E8E' }} />
            <button onClick={() => setT(p => {
              const day = doneDayFor(p, iso(new Date()))
              return p.repeat
                ? { ...p, progress: 100, repeatDone: (p.repeatDone || []).includes(day) ? p.repeatDone : [...(p.repeatDone || []), day] }
                : { ...p, progress: 100, status: 'Terminada', doneAt: p.doneAt || day }
            })} style={{ border: '1px solid rgba(62,142,142,0.35)', background: 'rgba(62,142,142,0.10)', color: '#2E6E6E', borderRadius: 8, padding: '5px 10px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>100%</button>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 14, marginBottom: 6 }}>
            <span style={eb}>Bitácora de avance</span><span style={{ flex: 1 }} />
            <input type="date" defaultValue={bitDate} onChange={e => setBitDate(e.target.value)} style={{ ...nf, padding: '6px 9px' }} />
            <button onClick={logAdvance} style={{ background: 'linear-gradient(135deg,#E7C56B,#C2933A)', color: '#1B1305', border: 'none', borderRadius: 9, padding: '7px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Avancé este día</button>
          </div>
          {(() => {
            const log = t.progressLog || []
            const investedMin = log.reduce((s, x) => s + (typeof (x as { min?: number }).min === 'number' ? (x as { min?: number }).min! : 0), 0)
            const daysWithTime = log.filter(x => typeof (x as { min?: number }).min === 'number' && (x as { min?: number }).min! > 0).length
            if (investedMin <= 0) return null
            const avgMin = daysWithTime > 0 ? investedMin / daysWithTime : 0
            return (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'baseline', marginBottom: 8, padding: '7px 10px', borderRadius: 9, background: 'rgba(62,110,110,0.07)' }}>
                <span style={{ fontSize: 12.5, fontWeight: 800, color: '#2E6E6E' }}>⏱ {hm(investedMin)} invertidas en total</span>
                <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.5)' }}>· {daysWithTime} {daysWithTime === 1 ? 'día' : 'días'} con tiempo · ~{hm(Math.round(avgMin))}/día en promedio</span>
              </div>
            )
          })()}
          <input value={bitNote} onChange={e => setBitNote(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') logAdvance() }} placeholder="Nota del avance (opcional)…" style={{ ...nf, width: '100%', marginBottom: 6 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {(t.progressLog || []).map((e, idx) => ({ e, idx })).sort((a, b) => (b.e.d || '').localeCompare(a.e.d || '')).map(({ e, idx }) => { const min = (e as { min?: number }).min; const userNote = isAutoNote(e.note) ? '' : (e.note || ''); return (
              <div key={idx} onClick={() => setLogPop(idx)} title="Editar este día (avance % y nota)" style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap', cursor: 'pointer', padding: '8px 10px', borderRadius: 9, background: 'rgba(15,35,64,0.03)', border: '1px solid rgba(15,35,64,0.07)' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#16365F', whiteSpace: 'nowrap', flexShrink: 0 }}>{fmtLogDate(e.d)}</span>
                {min ? <span title="Tiempo trabajado ese día" style={{ fontSize: 11.5, fontWeight: 700, color: '#3E6E6E', whiteSpace: 'nowrap', flexShrink: 0 }}>⏱ {hm(min)}</span> : null}
                {typeof e.pct === 'number' ? <span title="Avance total al final de ese día" style={{ fontSize: 11.5, fontWeight: 800, color: '#A87A2C', whiteSpace: 'nowrap', flexShrink: 0 }}>{e.pct}%</span> : null}
                <span style={{ flex: 1, minWidth: 100, fontSize: 12.5, color: userNote ? '#14233D' : 'rgba(20,35,61,0.4)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{userNote || '¿Qué hiciste ese día?'}</span>
                <span style={{ fontSize: 15, color: 'rgba(20,35,61,0.3)', flexShrink: 0 }}>›</span>
                <button onClick={ev => { ev.stopPropagation(); setLog(a => a.filter((_, j) => j !== idx)) }} title="Borrar este registro" style={{ border: '1px solid rgba(15,35,64,0.1)', background: '#fff', borderRadius: 8, height: 28, width: 28, color: 'rgba(20,35,61,0.5)', cursor: 'pointer', flexShrink: 0 }}>✕</button>
              </div>
            ) })}
          </div>

          </div>
          <div className="td-col">
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 14 }}>
            {/* defaultValue (NO controlado): el reloj re-renderiza este editor cada seg y con `value`
                pisaba la fecha nativa a medio escribir → parecía "no guardar". El `key` por tarea (arriba)
                re-monta el editor al abrir otra, así defaultValue toma la fecha correcta. */}
            {t.status === 'Terminada' && <label style={{ display: 'flex', flexDirection: 'column' }}><NLbl>Terminada el</NLbl><input type="date" defaultValue={t.doneAt || ''} onChange={e => setT({ ...t, doneAt: e.target.value || undefined })} style={{ ...nf, border: '1px solid rgba(62,142,142,0.4)', color: t.doneAt ? '#2E6E6E' : 'rgba(20,35,61,0.4)', background: t.doneAt ? 'rgba(62,142,142,0.08)' : '#fff' }} /></label>}
            <label style={{ display: 'flex', flexDirection: 'column' }}><NLbl>Hacer (plan)</NLbl><input key={`plan:${t.plan || ''}`} type="date" defaultValue={t.plan || ''} onChange={e => setT({ ...t, plan: e.target.value })} style={nf} /></label>
            <label style={{ display: 'flex', flexDirection: 'column' }}><NLbl>Vence</NLbl><input type="date" defaultValue={t.due || ''} onChange={e => setT({ ...t, due: e.target.value })} style={nf} /></label>
          </div>
          {/* Posponer con un toque (mueve la fecha de "Hacer") */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 7, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.42)' }}>Posponer</span>
            {([['+1 día', 1], ['+3 días', 3], ['+1 sem', 7]] as [string, number][]).map(([lbl, n]) => (
              <button key={n} onClick={() => setT(p => { const base = (p.plan && p.plan >= iso(new Date())) ? p.plan : iso(new Date()); const d = new Date(base + 'T00:00:00'); d.setDate(d.getDate() + n); return { ...p, plan: iso(d) } })} style={{ cursor: 'pointer', borderRadius: 8, padding: '4px 9px', fontSize: 11, fontWeight: 700, border: '1px solid rgba(46,90,158,0.3)', background: 'rgba(46,90,158,0.06)', color: '#2E5A9E' }}>{lbl}</button>
            ))}
            {t.plan && <button onClick={() => setT(p => ({ ...p, plan: '' }))} title="Quitar la fecha (queda sin día)" style={{ cursor: 'pointer', borderRadius: 8, padding: '4px 9px', fontSize: 11, fontWeight: 700, border: '1px solid rgba(176,82,46,0.3)', background: 'rgba(176,82,46,0.06)', color: '#B0522E' }}>Sin fecha</button>}
          </div>
          <label style={{ display: 'flex', flexDirection: 'column' }}><NLbl>Recordarme 🔔</NLbl><input type="datetime-local" disabled={!remindReady} title={remindReady ? undefined : 'Corre sql/epicas-06-remind.sql en Supabase para usar recordatorios'} defaultValue={isoToLocalInput(t.remindAt)} onChange={e => setT({ ...t, remindAt: e.target.value ? new Date(e.target.value).toISOString() : undefined })} style={{ ...nf, width: '100%', opacity: remindReady ? 1 : 0.5 }} /></label>
          {/* Sin esto, el recordatorio sólo suena con la pestaña abierta. */}
          {t.remindAt && <div style={{ marginTop: -6 }}><PushReminders /></div>}

          <NLbl>Repetición</NLbl>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {([['', 'No se repite'], ['dia', 'Cada día'], ['semana', 'Cada semana'], ['mes', 'Cada mes']] as const).map(([u, lbl]) => {
              const on = u ? t.repeat?.unit === u : !t.repeat
              return <button key={u || 'no'} onClick={() => setT({ ...t, repeat: u ? { every: 1, unit: u } : undefined, ...(u ? {} : { repeatUntil: undefined }) })} style={{ cursor: 'pointer', borderRadius: 8, padding: '6px 11px', fontSize: 12, fontWeight: 700, border: on ? '1px solid #7A6FB0' : '1px solid rgba(15,35,64,0.14)', background: on ? 'rgba(122,111,176,0.12)' : '#fff', color: on ? '#5E5490' : 'rgba(20,35,61,0.55)' }}>{lbl}</button>
            })}
            {t.repeat && <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'rgba(20,35,61,0.55)' }}>hasta<input type="date" defaultValue={t.repeatUntil || ''} onChange={e => setT({ ...t, repeatUntil: e.target.value || undefined })} style={{ ...nf, padding: '6px 8px' }} /></label>}
          </div>

          <NLbl>Nota</NLbl>
          <div ref={noteRef} className="ep-note" contentEditable suppressContentEditableWarning onBlur={() => { if (!creating) onAutoSave(epId, withNote()) }} style={{ ...nf, minHeight: 60, maxHeight: 200, overflowY: 'auto', lineHeight: 1.55, width: '100%', display: 'block' }} />

          <div style={{ marginTop: 14 }}><NLbl>Subtareas · {(t.subtasks || []).filter(s => s.done).length}/{(t.subtasks || []).length}</NLbl></div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {(t.subtasks || []).map((s, i) => ({ s, i })).sort((a, b) => (a.s.done ? 1 : 0) - (b.s.done ? 1 : 0)).map(({ s, i }) => (
              <div key={s.id || i} style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <button onClick={() => setSubs(a => a.map((x, j) => { if (j !== i) return x; const nd = !x.done; return { ...x, done: nd, doneAt: nd ? new Date().toISOString() : undefined } }))} style={{ width: 18, height: 18, borderRadius: 5, border: '1.5px solid ' + (s.done ? '#3E8E8E' : 'rgba(15,35,64,0.25)'), background: s.done ? '#3E8E8E' : '#fff', cursor: 'pointer', flexShrink: 0 }} />
                <input value={s.t} onChange={e => setSubs(a => a.map((x, j) => j === i ? { ...x, t: e.target.value } : x))} style={{ ...nf, flex: 1, textDecoration: s.done ? 'line-through' : 'none' }} />
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  {typeof s.progress === 'number' && s.progress > 0 && <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{s.progress}%</span>}
                  {s.note && <span title="Tiene nota" style={{ fontSize: 11, color: 'rgba(20,35,61,0.4)' }}>✎</span>}
                  {(s.links?.length ?? 0) > 0 && <span title={`${s.links!.length} link(s)`} style={{ fontSize: 10, fontWeight: 700, color: '#A87A2C' }}>🔗{s.links!.length}</span>}
                </span>
                <button onClick={() => { setSlLabel(''); setSlUrl(''); setSubPop(i) }} title="Nota, links y % de la subtarea" style={{ border: '1px solid rgba(15,35,64,0.1)', background: '#fff', borderRadius: 8, height: 30, width: 30, color: 'rgba(20,35,61,0.55)', cursor: 'pointer', flexShrink: 0, fontSize: 14 }}>⋯</button>
                <button onClick={() => setSubs(a => a.filter((_, j) => j !== i))} style={{ border: '1px solid rgba(15,35,64,0.1)', background: '#fff', borderRadius: 8, height: 30, width: 30, color: 'rgba(20,35,61,0.5)', cursor: 'pointer', flexShrink: 0 }}>✕</button>
              </div>
            ))}
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <span style={{ width: 18, height: 18, borderRadius: 5, border: '1.5px dashed rgba(15,35,64,0.25)', flexShrink: 0 }} />
              <input value={newSub} onChange={e => setNewSub(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addSubQuick() }} placeholder="Agregar subtarea y Enter…" style={{ ...nf, flex: 1 }} />
            </div>
          </div>

          <div style={{ marginTop: 14 }}><TaskLinks links={t.links || []} onChange={ls => setLinks(() => ls)} heredadas={obsidianHeredadas(epObj, t.featureId)} /></div>

          <NLbl>Comentarios</NLbl>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {(t.comentarios || []).length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 3 }}>
                {[...(t.comentarios || [])].sort((a, b) => b.at.localeCompare(a.at)).map(c => {
                  const editing = editingComment?.at === c.at
                  const fmtC = (s: string) => new Date(s).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
                  const edits = c.editedAt || []
                  return (
                    <div key={c.at} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '8px 10px', borderRadius: 9, background: 'rgba(15,35,64,0.03)' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {editing ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <textarea autoFocus value={editingComment!.text} onChange={ev => setEditingComment({ at: c.at, text: ev.target.value })}
                              onKeyDown={ev => { if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey) && editingComment!.text.trim()) { editComment(c.at, editingComment!.text); setEditingComment(null) } else if (ev.key === 'Escape') setEditingComment(null) }}
                              rows={2} style={{ ...nf, width: '100%', resize: 'vertical', border: '1px solid rgba(194,147,58,0.55)', fontFamily: 'inherit' }} />
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button onClick={() => { if (editingComment!.text.trim()) { editComment(c.at, editingComment!.text); setEditingComment(null) } }} disabled={!editingComment!.text.trim()} style={{ cursor: editingComment!.text.trim() ? 'pointer' : 'default', borderRadius: 7, padding: '5px 12px', fontSize: 11.5, fontWeight: 800, border: 'none', background: editingComment!.text.trim() ? '#2E6E6E' : 'rgba(15,35,64,0.08)', color: editingComment!.text.trim() ? '#fff' : 'rgba(20,35,61,0.4)' }}>Guardar</button>
                              <button onClick={() => setEditingComment(null)} style={{ cursor: 'pointer', borderRadius: 7, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: 'rgba(20,35,61,0.6)' }}>Cancelar</button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div style={{ fontSize: 13, color: '#3a4a63', lineHeight: 1.45, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{c.text}</div>
                            <div style={{ fontSize: 10, color: 'rgba(20,35,61,0.45)', marginTop: 3 }}>
                              {fmtC(c.at)}
                              {edits.length > 0 && <span title={`Ediciones:\n${edits.map(fmtC).join('\n')}`} style={{ color: '#a87a2c', fontWeight: 700 }}> · editado {fmtC(edits[edits.length - 1])}{edits.length > 1 ? ` (${edits.length}×)` : ''}</span>}
                            </div>
                          </>
                        )}
                      </div>
                      {!editing && <button onClick={() => setEditingComment({ at: c.at, text: c.text })} aria-label="Editar comentario" title="Editar" style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.4)', fontSize: 12.5, lineHeight: 1 }}>✎</button>}
                      {!editing && <button onClick={() => removeComment(c.at)} aria-label="Borrar comentario" title="Borrar" style={{ flexShrink: 0, cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(20,35,61,0.4)', fontSize: 13, lineHeight: 1 }}>✕</button>}
                    </div>
                  )
                })}
              </div>
            )}
            {comentariosReady ? (
              <div style={{ display: 'flex', gap: 7 }}>
                <input value={comment} placeholder="Escribe un comentario…" onChange={e => setComment(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addComment() }} style={{ ...nf, flex: 1 }} />
                <button onClick={addComment} style={smallBtn}>Comentar</button>
              </div>
            ) : <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.5)' }}>Para comentar, corre <code>sql/epicas-07-comentarios.sql</code> en Supabase.</span>}
          </div>

          </div>
          </div>

          {/* Información y Actividad: cuándo se creó, qué cambió y cuándo (igual que la ficha de Épicas). */}
          {!creating && t.id && (
            <div style={{ borderTop: '1px solid rgba(15,35,64,0.08)', paddingTop: 16, marginTop: 16 }}>
              <ActividadTarea task={t} variante="seccion" epicas={epicas} nombreTarea={id => allTasks?.find(x => x.task.id === id)?.task.t} />
            </div>
          )}

          {/* Comenzar (contador). dur 0 = libre */}
          {!creating && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid rgba(15,35,64,0.08)', paddingTop: 14, marginTop: 16 }}>
              <div style={eb}>Comenzar · {startDur ? 'estimo ' + hm(startDur) : 'contador libre'}</div>
              <input type="range" min={0} max={240} step={15} value={startDur} onChange={e => setStartDur(Number(e.target.value))} style={{ width: '100%', accentColor: '#C2933A' }} />
              <button onClick={() => { if (saveT.current) { clearTimeout(saveT.current); saveT.current = null } onStart({ epicaId: epId, task: withNote() }, startDur) }} style={{ background: 'linear-gradient(135deg,#E7C56B,#C2933A)', color: '#1B1305', border: 'none', borderRadius: 10, padding: 12, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>▶ Comenzar {startDur ? hm(startDur) : 'ahora'}</button>
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap', borderTop: '1px solid rgba(15,35,64,0.08)', paddingTop: 14 }}>
            {creating
              ? <button onClick={() => onCreate(epId, withNote())} disabled={!t.t.trim() || !epId} style={{ flex: 1, minWidth: 130, background: '#16365F', color: '#fff', border: 'none', borderRadius: 10, padding: 12, fontSize: 14, fontWeight: 700, cursor: 'pointer', opacity: (!t.t.trim() || !epId) ? .5 : 1 }}>Crear tarea</button>
              : <>
                <button onClick={markDoneHere} style={{ flex: 1, minWidth: 120, background: '#2E6E6E', color: '#fff', border: 'none', borderRadius: 10, padding: 12, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>✓ Terminar</button>
                <button onClick={() => { if (saveT.current) { clearTimeout(saveT.current); saveT.current = null } onUnplan(epId, withNote()) }} style={{ border: '1px solid rgba(176,82,46,0.3)', background: 'rgba(176,82,46,0.06)', color: '#B0522E', borderRadius: 10, padding: '12px 14px', fontSize: 13.5, cursor: 'pointer' }}>Quitar de hoy</button>
                <button onClick={close} style={{ border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: 'rgba(20,35,61,0.6)', borderRadius: 10, padding: '12px 16px', fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>Listo</button>
              </>}
          </div>
          {!creating && <a href={`/epicas?v=dia&d=${t.plan || iso(new Date())}&e=${epId}&t=${t.id}`} target="_blank" rel="noopener noreferrer" style={{ textAlign: 'center', fontSize: 12, color: 'rgba(20,35,61,0.45)', marginTop: 10 }}>También abrir en Épicas ↗</a>}
        </div>
      </div>

      {/* Popup de subtarea: nota, links y % (como en Épicas) */}
      {subPop !== null && (t.subtasks || [])[subPop] && (() => {
        const s = (t.subtasks || [])[subPop!]
        const upd = (patch: Partial<NonNullable<EpicaTask['subtasks']>[number]>) => setSubs(a => a.map((x, j) => j === subPop ? { ...x, ...patch } : x))
        const addSl = () => { const url = slUrl.trim(), label = slLabel.trim(); if (!url && !label) return; upd({ links: [...(s.links || []), { label, url }] }); setSlLabel(''); setSlUrl('') }
        return (
          <div onClick={e => { e.stopPropagation(); setSubPop(null) }} style={{ position: 'fixed', inset: 0, zIndex: 96, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 16px', overflow: 'auto' }}>
            <div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Subtarea" style={{ width: '100%', maxWidth: 460, background: '#fff', borderRadius: 16, padding: 20, display: 'flex', flexDirection: 'column', gap: 12, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <input value={s.t} onChange={e => upd({ t: e.target.value })} placeholder="Subtarea" style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 20, color: '#10233F', border: 'none', outline: 'none', background: 'transparent', flex: 1, minWidth: 0, padding: 0 }} />
                <button onClick={() => setSubPop(null)} style={{ flexShrink: 0, border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 30, width: 30, color: 'rgba(20,35,61,0.55)', cursor: 'pointer', fontSize: 14 }}>✕</button>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13, cursor: 'pointer' }}>
                <input type="checkbox" checked={!!s.done} onChange={e => upd({ done: e.target.checked, doneAt: e.target.checked ? new Date().toISOString() : undefined })} /> Completada
              </label>
              <div><NLbl>Avance · {s.progress || 0}%</NLbl><input type="range" min={0} max={100} step={5} value={s.progress || 0} onChange={e => upd({ progress: Number(e.target.value) })} style={{ width: '100%', accentColor: '#3E8E8E' }} /></div>
              <div><NLbl>Nota</NLbl><textarea value={s.note || ''} onChange={e => upd({ note: e.target.value })} rows={3} placeholder="Nota de la subtarea…" style={{ ...nf, width: '100%', resize: 'vertical', fontFamily: 'inherit' }} /></div>
              <NLbl>Links</NLbl>
              {(s.links || []).length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                  {(s.links || []).map((l, li) => (
                    <span key={li} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: '#A87A2C', background: 'rgba(194,147,58,0.10)', border: '1px solid rgba(194,147,58,0.28)', borderRadius: 99, padding: '6px 6px 6px 12px' }}>
                      <a href={safeUrl(l.url)} target={linkTarget(l.url)} rel="noreferrer" style={{ color: 'inherit', textDecoration: 'none' }}>{isObsidianUrl(l.url) ? '📓' : '🔗'} {l.label || l.url}</a>
                      <button onClick={() => upd({ links: (s.links || []).filter((_, j) => j !== li) })} style={{ border: 'none', background: 'transparent', color: 'rgba(168,122,44,0.75)', cursor: 'pointer', fontSize: 12, lineHeight: 1, padding: '0 2px' }}>✕</button>
                    </span>
                  ))}
                </div>
              )}
              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                <input value={slLabel} onChange={e => setSlLabel(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addSl() }} placeholder="Etiqueta" style={{ ...nf, flex: '0 0 120px', width: 120 }} />
                <input value={slUrl} onChange={e => setSlUrl(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addSl() }} placeholder="https://…" style={{ ...nf, flex: 1, minWidth: 0 }} />
                <button onClick={addSl} style={smallBtn}>+ Link</button>
              </div>
              <button onClick={() => setSubPop(null)} style={{ marginTop: 4, background: '#16365F', color: '#fff', border: 'none', borderRadius: 10, padding: 11, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Listo</button>
            </div>
          </div>
        )
      })()}
      {/* Popup para editar un día de la bitácora: avance % + nota de lo que se hizo. Guarda en la tarea (Supabase) vía auto-save. */}
      {logPop !== null && (t.progressLog || [])[logPop] && (() => {
        const e = (t.progressLog || [])[logPop!]
        const min = (e as { min?: number }).min
        const userNote = isAutoNote(e.note) ? '' : (e.note || '')
        const updLog = (patch: Partial<EpicaProgressEntry>) => setLog(a => a.map((x, j) => j === logPop ? { ...x, ...patch } : x))
        const pctVal = typeof e.pct === 'number' ? e.pct : 0
        return (
          <div onClick={e2 => { e2.stopPropagation(); setLogPop(null) }} style={{ position: 'fixed', inset: 0, zIndex: 97, background: 'rgba(10,22,42,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 16px', overflow: 'auto' }}>
            <div onClick={e2 => e2.stopPropagation()} role="dialog" aria-modal="true" aria-label="Avance del día" style={{ width: '100%', maxWidth: 460, background: '#fff', borderRadius: 16, padding: 20, display: 'flex', flexDirection: 'column', gap: 14, boxShadow: '0 40px 80px -30px rgba(8,18,36,.7)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 20, color: '#10233F', textTransform: 'capitalize' }}>{fmtLogDate(e.d)}</span>
                  {min ? <span style={{ fontSize: 12, fontWeight: 700, color: '#3E6E6E' }}>⏱ {hm(min)} trabajado</span> : null}
                </div>
                <button onClick={() => setLogPop(null)} style={{ flexShrink: 0, border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 30, width: 30, color: 'rgba(20,35,61,0.55)', cursor: 'pointer', fontSize: 14 }}>✕</button>
              </div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}><NLbl>Fecha</NLbl><input key={`lpdate:${logPop}`} type="date" defaultValue={e.d} onChange={ev => updLog({ d: ev.target.value })} style={{ ...nf }} /></label>
              <div>
                <NLbl>Avance total al final del día · {pctVal}%</NLbl>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 }}>
                  <input type="range" min={0} max={100} step={1} value={pctVal} onChange={ev => updLog({ pct: Number(ev.target.value) })} style={{ flex: 1, accentColor: '#C2933A' }} />
                  <input type="number" min={0} max={100} value={typeof e.pct === 'number' ? e.pct : ''} placeholder="—" onChange={ev => updLog({ pct: ev.target.value === '' ? undefined : Number(ev.target.value) })} style={{ ...nf, width: 66 }} />
                </div>
              </div>
              <div><NLbl>¿Qué hiciste ese día?</NLbl><textarea value={userNote} onChange={ev => updLog({ note: ev.target.value })} rows={5} placeholder="Describe el avance de ese día…" style={{ ...nf, width: '100%', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5, marginTop: 4 }} /></div>
              <div style={{ display: 'flex', gap: 10, marginTop: 2 }}>
                <button onClick={() => { setLog(a => a.filter((_, j) => j !== logPop)); setLogPop(null) }} style={{ border: '1px solid rgba(176,82,46,0.35)', background: 'rgba(176,82,46,0.08)', color: '#B0522E', borderRadius: 10, padding: '11px 14px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Borrar día</button>
                <button onClick={() => setLogPop(null)} style={{ flex: 1, background: '#16365F', color: '#fff', border: 'none', borderRadius: 10, padding: 11, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Listo</button>
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}

/** Editor de una entrada del registro de hoy (localStorage). */
export function HistoryEditor({ row, idx, onSave, onDelete, onReopen, onSyncDone, onResume, onPause, onClearPause, onClose }: {
  row: AppData['history'][number]; idx: number
  onSave: (idx: number, patch: Partial<AppData['history'][number]>) => void; onDelete: (idx: number) => void; onReopen: (idx: number) => void
  onSyncDone: (row: AppData['history'][number], done: boolean) => void; onResume: (row: AppData['history'][number]) => void
  onPause: (idx: number, pauseStart: number, pauseResume: number) => void; onClearPause: (idx: number) => void; onClose: () => void
}) {
  const [r, setR] = useState(row)
  const hasPause = !!(r.segments && r.segments.length > 1)
  const [pauseOpen, setPauseOpen] = useState(false)
  const [pStart, setPStart] = useState(r.start + Math.round(r.dur / 2))   // por defecto, a media sesión
  const [pEnd, setPEnd] = useState(r.start + Math.round(r.dur / 2) + 30)
  const pauseValid = pStart > r.start && pEnd > pStart && pEnd < r.start + r.dur
  // Auto-guardado (debounce): cada cambio se guarda solo, sin picar "Guardar". Incluye `segments`
  // (para conservar o limpiar la pausa según el estado local `r`).
  useEffect(() => { const id = setTimeout(() => onSave(idx, { name: r.name, area: r.area, start: r.start, dur: r.dur, done: r.done !== false, segments: r.segments }), 450); return () => clearTimeout(id) }, [r])   // eslint-disable-line react-hooks/exhaustive-deps
  const flush = () => onSave(idx, { name: r.name, area: r.area, start: r.start, dur: r.dur, done: r.done !== false, segments: r.segments })
  const close = () => { flush(); onClose() }
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  const field: CSSProperties = { background: '#faf7f1', border: '1px solid #e2d9cb', borderRadius: 12, padding: '10px 12px', fontSize: 14, color: '#1c1a17', boxSizing: 'border-box' }
  return (
    <div onClick={close} style={{ position: 'fixed', inset: 0, background: 'rgba(28,26,23,.34)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 90 }}>
      <div role="dialog" aria-modal="true" aria-label="Editar registro" onClick={e => e.stopPropagation()} style={{ width: 'min(440px,100%)', background: '#f5efe4', border: '1px solid #e7dfd2', borderRadius: 24, padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontFamily: SERIF, fontSize: 22 }}>Editar registro <span style={{ fontFamily: 'inherit', fontSize: 12, color: '#a49b90' }}>· se guarda solo</span></span>
          <button onClick={close} style={{ border: 'none', background: 'transparent', fontSize: 22, color: '#a49b90', cursor: 'pointer', lineHeight: 1 }}>×</button>
        </div>
        <input autoFocus value={r.name} onChange={e => setR({ ...r, name: e.target.value })} style={{ ...field, width: '100%', fontSize: 16 }} />
        <select value={r.area} onChange={e => setR({ ...r, area: e.target.value as Area })} style={{ ...field, width: '100%' }}>
          {(Object.keys(AREAS) as Area[]).map(k => <option key={k} value={k}>{AREAS[k].label}</option>)}
        </select>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}><span style={{ ...LBL, letterSpacing: '.1em' }}>empezó</span><input type="time" value={clock(r.start)} onChange={e => { const s = parse(e.target.value); setR(p => { const end = p.start + p.dur; let nd = end - s; if (nd < 1) nd += 1440; return { ...p, start: s, dur: Math.max(1, nd), segments: undefined } }) }} style={{ ...field, fontVariantNumeric: 'tabular-nums' }} /></label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}><span style={{ ...LBL, letterSpacing: '.1em' }}>terminó</span><input type="time" value={clock(r.start + r.dur)} onChange={e => { let end = parse(e.target.value); if (end <= r.start) end += 1440; setR(p => ({ ...p, dur: Math.max(1, end - p.start), segments: undefined })) }} style={{ ...field, fontVariantNumeric: 'tabular-nums' }} /></label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}><span style={{ ...LBL, letterSpacing: '.1em' }}>duración · {hm(r.dur)}</span><input type="number" min={1} max={1440} step={5} value={r.dur} onChange={e => setR({ ...r, dur: Math.max(1, Number(e.target.value) || 1), segments: undefined })} style={{ ...field, width: 92 }} /></label>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 14, cursor: 'pointer' }}>
          <input type="checkbox" checked={r.done !== false} onChange={e => { const v = e.target.checked; setR({ ...r, done: v }); if (row.taskId) onSyncDone(row, v) }} />
          Se terminó la actividad {r.done === false && <span style={{ color: '#8a4b28' }}>· solo se le invirtió tiempo</span>}
        </label>

        {/* ¿Tenía una pausa? Parte el registro en dos bloques (deja el hueco libre) y descuenta la pausa. */}
        <div style={{ borderTop: '1px solid #ebe3d6', paddingTop: 12 }}>
          {hasPause ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13, color: '#5c7a4e', fontWeight: 600 }}>✓ Con pausa · {(r.segments || []).length} bloques</span>
              <button onClick={() => { onClearPause(idx); setR(p => ({ ...p, segments: undefined })) }} style={{ border: '1px solid #e2d9cb', background: 'transparent', color: '#8a4b28', borderRadius: 999, padding: '6px 12px', fontSize: 12.5, cursor: 'pointer' }}>Quitar pausa</button>
            </div>
          ) : !pauseOpen ? (
            <button onClick={() => { setPStart(r.start + Math.round(r.dur / 2)); setPEnd(r.start + Math.round(r.dur / 2) + 30); setPauseOpen(true) }} style={{ border: '1px solid #e2d9cb', background: '#faf7f1', color: '#8a4b28', borderRadius: 999, padding: '9px 14px', fontSize: 13, fontWeight: 500, cursor: 'pointer' }}>🕐 Tenía una pausa…</button>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <span style={{ fontSize: 12.5, color: '#8b8379' }}>Marca cuándo pausaste y cuándo reanudaste (dentro de {clock(r.start)}–{clock(r.start + r.dur)}). Se descuenta de la duración y el hueco queda libre.</span>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}><span style={{ ...LBL, letterSpacing: '.1em' }}>pausé a las</span><input type="time" value={clock(pStart)} onChange={e => setPStart(parse(e.target.value))} style={{ ...field, fontVariantNumeric: 'tabular-nums' }} /></label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}><span style={{ ...LBL, letterSpacing: '.1em' }}>reanudé a las</span><input type="time" value={clock(pEnd)} onChange={e => setPEnd(parse(e.target.value))} style={{ ...field, fontVariantNumeric: 'tabular-nums' }} /></label>
              </div>
              <span style={{ fontSize: 12.5, color: pauseValid ? '#5c7a4e' : '#b4653a' }}>{pauseValid ? `Quedará: trabajado ${hm((pStart - r.start) + (r.start + r.dur - pEnd))} · pausa ${hm(pEnd - pStart)}` : 'La pausa debe caer dentro del registro (reanudar después de pausar).'}</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button disabled={!pauseValid} onClick={() => { onPause(idx, pStart, pEnd); const S = r.start, E = r.start + r.dur; setR(p => ({ ...p, dur: (pStart - S) + (E - pEnd), segments: [[S, pStart], [pEnd, E]] })); setPauseOpen(false) }} style={{ border: 'none', background: pauseValid ? '#1c1a17' : '#cfc6b8', color: '#faf7f1', borderRadius: 999, padding: '9px 16px', fontSize: 13, fontWeight: 600, cursor: pauseValid ? 'pointer' : 'default' }}>Aplicar pausa</button>
                <button onClick={() => setPauseOpen(false)} style={{ border: '1px solid #e2d9cb', background: 'transparent', color: '#6b645b', borderRadius: 999, padding: '9px 14px', fontSize: 13, cursor: 'pointer' }}>Cancelar</button>
              </div>
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 2, flexWrap: 'wrap' }}>
          <button onClick={close} style={{ flex: 1, minWidth: 120, background: '#1c1a17', color: '#faf7f1', border: 'none', borderRadius: 999, padding: 13, fontSize: 15, fontWeight: 500, cursor: 'pointer' }}>Listo</button>
          <button onClick={() => onDelete(idx)} style={{ border: '1px solid #e2d9cb', background: 'transparent', color: '#8a3c2a', borderRadius: 999, padding: '13px 18px', fontSize: 14, cursor: 'pointer' }}>Borrar</button>
        </div>
        <button onClick={() => onResume(row)} title="Arranca una nueva sesión de esto ahora; se acumula al tiempo anterior" style={{ border: '1px solid #e2d9cb', background: '#faf7f1', color: '#8a4b28', borderRadius: 999, padding: '11px 16px', fontSize: 13.5, fontWeight: 500, cursor: 'pointer' }}>↻ Volver a trabajar en esto ahora</button>
        {row.taskId && <button onClick={() => onReopen(idx)} style={{ border: '1px solid #e2d9cb', background: 'transparent', color: '#8a4b28', borderRadius: 999, padding: '11px 16px', fontSize: 13.5, cursor: 'pointer' }}>No estaba terminada · reabrir la tarea en Épicas</button>}
      </div>
    </div>
  )
}
