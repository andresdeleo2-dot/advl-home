'use client'

import { clone, TASK_STATUSES, PRIO_RANK, taskStyle, dueTone, prioStyle, fmtDue, repeatLabel, REPEAT_TONE, difStyle, DifDots, norm, ARCHIVED, Prio, prioFromDue, PICK_STATUSES, hexA, PrioBars, clickable } from './core'
import { goldBtn } from './ui'
import { ordenAlSoltar, cmpRoadmap } from '@/lib/ordenRoadmap'
import { planKey, applyPlanStatus } from './planDia'
import { reordenarSubconjunto } from '@/lib/ordenTareas'
import { sortRows, nextSort, SORT_KEYS, type SortSpec } from './orden'
import { type CSSProperties, useState, useRef, useEffect } from 'react'
import { BotonPlegar } from './plegar'
import { type Epica, type EpicaTask } from '@/lib/supabase'
import { SIN_AREA, areaDe, rangoEstado } from '@/lib/areas'
import type { Dispatch, SetStateAction } from 'react'
import type { EpicasDatos } from './useEpicas'
import type { AccionesTarea } from './useAccionesTarea'
import type { useFilasTarea } from './FilasTarea'
import MenuOtrasEpicas from '@/components/epicas/MenuOtrasEpicas'
import { SelectorEpica } from './ElegirEpica'
/* ─── Vista Backlog (tabla, tablero, filtros, edición tipo Excel) ───
   Salió de EpicasDashboard.tsx el 2026-12-03 tal cual (paso 4 de docs/plan-partir-epicas.md).
   Recibe datos, acciones, filasTarea y el estado de pantalla que lee o cambia (ui); el estado que sólo usa esta pieza vive aquí. */

export type UiVistaBacklog = {
  activeEpics: Epica[]
  backlogDone: boolean
  backlogFEpica: string
  backlogFFeature: string
  backlogFIniciativa: string
  backlogFPrio: string
  backlogFStatus: string
  backlogOpen: boolean
  backlogQ: string
  backlogSel: Set<string>
  backlogSort: SortSpec
  backlogView: "detalle" | "tabla" | "tablero" | "tarjetas"
  boardSort: "prioridad" | "roadmap"
  setBacklogDone: Dispatch<SetStateAction<boolean>>
  setBacklogFEpica: Dispatch<SetStateAction<string>>
  setBacklogFFeature: Dispatch<SetStateAction<string>>
  setBacklogFIniciativa: Dispatch<SetStateAction<string>>
  setBacklogFPrio: Dispatch<SetStateAction<string>>
  setBacklogFStatus: Dispatch<SetStateAction<string>>
  setBacklogOpen: Dispatch<SetStateAction<boolean>>
  setBacklogQ: Dispatch<SetStateAction<string>>
  setBacklogSel: Dispatch<SetStateAction<Set<string>>>
  setBacklogSort: Dispatch<SetStateAction<SortSpec>>
  setBacklogView: Dispatch<SetStateAction<"detalle" | "tabla" | "tablero" | "tarjetas">>
  setBoardSort: Dispatch<SetStateAction<"prioridad" | "roadmap">>
  setTaskView: Dispatch<SetStateAction<{ eId: string; tid: string; } | null>>
  today: string
}

export function useVistaBacklog(datos: EpicasDatos, acciones: AccionesTarea, filasTarea: ReturnType<typeof useFilasTarea>, ui: UiVistaBacklog) {
  const { epicsRef, ordenReady, patchEpic, showToast, snapshot, undoToast } = datos
  const { applyComplete, applyTaskStatus, maxPlanOrderFor, moveTaskToEpica, openTaskEdit, setTaskDue, setTaskFeature, setTaskIniciativa, setTaskPlan, setTaskProgress, setTaskStatus, setTaskTitle } = acciones
  const { completeFromPlan, cycleDifficulty, defaultEpicId, featureFilterChipsInner, iniciativaFilterChipsInner, keyToTask, passWork, renderMasterDetail, renderWorkFilters, setPriorityVal, ubicacionDeFiltro } = filasTarea
  const { activeEpics, backlogDone, backlogFEpica, backlogFFeature, backlogFIniciativa, backlogFPrio, backlogFStatus, backlogOpen, backlogQ, backlogSel, backlogSort, backlogView, boardSort, setBacklogDone, setBacklogFEpica, setBacklogFFeature, setBacklogFIniciativa, setBacklogFPrio, setBacklogFStatus, setBacklogOpen, setBacklogQ, setBacklogSel, setBacklogSort, setBacklogView, setBoardSort, setTaskView, today } = ui
  const [boardDrag, setBoardDrag] = useState<string | null>(null)      // key de la tarjeta arrastrada
  const [boardOverCol, setBoardOverCol] = useState<string | null>(null)
  const [boardDropIdx, setBoardDropIdx] = useState(0)                  // cuántas tarjetas de la misma épica quedan arriba al soltar
  const boardDragRef = useRef<{ key: string; x: number; y: number; moved: boolean; col: string | null; idx: number } | null>(null)
  const boardScrollRef = useRef<HTMLDivElement | null>(null)
  const descartaCelda = useRef(false)                                  // Escape en una celda: al salir no se guarda
  const [backlogEdit, setBacklogEdit] = useState(false)        // edición inline tipo Excel en el backlog
  const [backlogTodas, setBacklogTodas] = useState(false)      // tabla y tarjetas muestran las primeras 40; «ver las restantes» las abre todas
  const [editCell, setEditCell] = useState<{ key: string; field: 'title' | 'progress'; val: string } | null>(null) // celda en edición (input controlado)
  const elegirBoardSort = (v: 'roadmap' | 'prioridad') => { setBoardSort(v); try { localStorage.setItem('epicas.board.orden.v1', v) } catch { /* noop */ } }
  // Escape cancela un arrastre en curso (la tarjeta se queda donde estaba).
  useEffect(() => {
    if (!boardDrag) return
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { boardDragRef.current = null; setBoardDrag(null); setBoardOverCol(null) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [boardDrag])
  const onCardDown = (ev: React.PointerEvent, key: string) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return   // clic derecho o central: no es arrastre
    boardDragRef.current = { key, x: ev.clientX, y: ev.clientY, moved: false, col: null, idx: 0 }
    try { (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId) } catch { /* noop */ }
  }
  const onCardMove = (ev: React.PointerEvent) => {
    const d = boardDragRef.current; if (!d) return
    if (!d.moved) {
      if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6) return
      d.moved = true; setBoardDrag(d.key)
    }
    const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null
    // Cerca del borde: el tablero (o la página) se desplaza solo, para alcanzar columnas fuera de la vista.
    const sc = boardScrollRef.current
    if (sc) { const r = sc.getBoundingClientRect(); if (ev.clientX < r.left + 48) sc.scrollLeft -= 18; else if (ev.clientX > r.right - 48) sc.scrollLeft += 18 }
    if (ev.clientY < 90) window.scrollBy(0, -14); else if (ev.clientY > window.innerHeight - 70) window.scrollBy(0, 14)
    const colEl = el?.closest('[data-col]') as HTMLElement | null
    d.col = colEl?.dataset.col ?? null
    setBoardOverCol(d.col)
    if (colEl) {
      // Lugar dentro de la columna: cuántas tarjetas de la MISMA épica (sin contar la arrastrada) quedan por encima del puntero.
      const eId = d.key.slice(0, d.key.lastIndexOf(':'))
      const mias = (Array.from(colEl.querySelectorAll('[data-card]')) as HTMLElement[]).filter(c => c.dataset.eid === eId && c.dataset.card !== d.key)
      d.idx = mias.filter(c => { const r = c.getBoundingClientRect(); return ev.clientY > r.top + r.height / 2 }).length
      setBoardDropIdx(d.idx)
    }
  }
  /** `columna(estado)` = las tarjetas que se ven en esa columna, en su orden (la da renderBoard). */
  const onCardUp = (ev: React.PointerEvent, x: { e: Epica; t: EpicaTask; i: number }, columna?: (estado: string) => { e: Epica; t: EpicaTask; i: number }[]) => {
    const d = boardDragRef.current
    boardDragRef.current = null
    setBoardDrag(null); setBoardOverCol(null)
    if (!d) return
    const col = d.col, idx = d.idx   // del propio arrastre: no dependen de que ya se haya vuelto a pintar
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
  /** Alta desde el Backlog: épica, feature e iniciativa del filtro del backlog. */
  const newTaskFromBacklog = (seed?: Partial<EpicaTask>) => {
    const target = defaultEpicId()
    if (!target) { showToast('Crea una épica primero', true); return }
    const ubic = target === backlogFEpica ? ubicacionDeFiltro(target, backlogFFeature, backlogFIniciativa) : {}
    openTaskEdit(target, null, { ...ubic, ...seed })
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
      <div ref={boardScrollRef} style={{ display: 'flex', gap: 12, overflowX: 'auto', padding: '2px 17px 18px', alignItems: 'flex-start' }}>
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
                  className="ep-bl-mas" style={{ height: 28, width: 28, borderRadius: 7, cursor: 'pointer', border: '1px solid rgba(15,35,64,0.12)', background: '#fff', color: 'rgba(20,35,61,0.55)', fontSize: 15, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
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
                    <div key={k} data-card={k} data-eid={e.id} role="button" tabIndex={0} aria-label={`Abrir tarea: ${t.t}`}
                      onKeyDown={ev => { if (ev.target === ev.currentTarget && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); setTaskView({ eId: e.id, tid: t.id! }) } }}
                      onPointerDown={ev => onCardDown(ev, k)} onPointerMove={onCardMove}
                      onPointerUp={ev => onCardUp(ev, x, columnaDe)} onPointerCancel={onCardCancel}
                      title={`${t.t} — arrastra para cambiar de estado${roadmap ? ' o para acomodarla' : ''} (en el celular, desde ⠿)`}
                      style={{ position: 'relative', background: '#fff', border: '1px solid rgba(15,35,64,0.09)', borderLeft: `3px solid ${ps.accent}`, borderRadius: 11, padding: '10px 11px', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'pan-x pan-y', userSelect: 'none', boxShadow: dragging ? '0 18px 30px -16px rgba(15,35,64,0.5)' : '0 1px 2px rgba(15,35,64,0.04)', opacity: boardDrag && !dragging ? 0.55 : 1, transform: dragging ? 'rotate(-1.2deg)' : 'none', transition: 'opacity .15s, box-shadow .15s' }}>
                      {raya && raya.k === k && <span aria-hidden data-raya={raya.pos} style={{ position: 'absolute', left: 4, right: 4, height: 3, borderRadius: 99, background: '#C2933A', pointerEvents: 'none', ...(raya.pos === 'antes' ? { top: -6 } : { bottom: -6 }) }} />}
                      <span aria-hidden="true" title="Arrastra desde aquí" className="ep-bl-asa" style={{ position: 'absolute', top: 0, right: 0, width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(20,35,61,0.35)', fontSize: 16, touchAction: 'none', cursor: 'grab' }}>⠿</span>
                      <div style={{ fontSize: 13, fontWeight: 600, color: t.status === 'Terminada' ? 'rgba(20,35,61,0.5)' : '#16365F', textDecoration: t.status === 'Terminada' ? 'line-through' : 'none', lineHeight: 1.3, paddingRight: 24 }}>{t.t}</div>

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
    const th = (key: string, label: string, cls?: string) => (
      <th onClick={() => setSort(key)} tabIndex={0} aria-sort={backlogSort.key === key ? (backlogSort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} title={`Ordenar por ${label.toLowerCase()}`}
        onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setSort(key) } }} className={cls}
        style={{ cursor: 'pointer', textAlign: 'left', padding: '8px 10px', font: '700 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: backlogSort.key === key ? '#A87A2C' : 'rgba(15,35,64,0.5)', whiteSpace: 'nowrap', userSelect: 'none' }}>{label}{backlogSort.key === key ? (backlogSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</th>
    )
    const ocM = backlogEdit ? undefined : 'ep-bl-oc'   // en el celular la tabla (sin editar) esconde las columnas menos usadas
    const hayFiltro = backlogFEpica !== 'todas' || backlogFStatus !== 'todas' || backlogFPrio !== 'todas' || !!backlogQ.trim()
    const limpiarTodo = () => { setBacklogFEpica('todas'); setBacklogFFeature('todas'); setBacklogFIniciativa('todas'); setBacklogFStatus('todas'); setBacklogFPrio('todas'); setBacklogQ('') }
    const vacio = hayFiltro
      ? <>Ninguna tarea coincide con lo que buscas. <button onClick={limpiarTodo} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', font: '700 12.5px var(--font-ui)', textDecoration: 'underline', padding: '8px 4px' }}>Quitar filtros y búsqueda</button></>
      : 'Todavía no hay tareas aquí. Crea la primera con «+ Nueva tarea».'
    const keyOf = (x: { e: Epica; t: EpicaTask }) => planKey(x.e.id, x.t)
    // Tabla y Tarjetas enseñan las primeras 40 (con todo abierto el backlog medía 7,000 px y empujaba las épicas).
    // «Seleccionar todo» y las acciones en lote sólo cuentan lo que se ve: las filas recortadas quedan fuera.
    const TOPE = 40
    const recorta = !backlogTodas && sorted.length > TOPE && (backlogView === 'tabla' || backlogView === 'tarjetas')
    const visibles = recorta ? sorted.slice(0, TOPE) : sorted
    const verMas = sorted.length > TOPE && (backlogView === 'tabla' || backlogView === 'tarjetas') ? (
      <div style={{ padding: '10px 17px 14px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <button onClick={() => setBacklogTodas(v => !v)} style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', borderRadius: 10, padding: '8px 14px', font: '700 12px var(--font-ui)', color: '#16365F' }}>
          {recorta ? `Ver las ${sorted.length - TOPE} restantes` : `Ver solo las primeras ${TOPE}`}
        </button>
        {recorta && <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.5)' }}>Viendo {TOPE} de {sorted.length} · busca o filtra para llegar más rápido</span>}
      </div>
    ) : null
    const allKeys = visibles.map(keyOf)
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
      if (!window.confirm(`¿Eliminar ${count} ${count === 1 ? 'tarea' : 'tareas'}? Podrás deshacerlo justo después.`)) return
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
      <div id="backlog" className="glass" style={{ borderRadius: 16, overflow: 'clip', marginTop: 34, scrollMarginTop: 66 }}>
        {/* El interruptor de vista es interactivo, así que no puede ir DENTRO del
            botón que pliega: el encabezado es un contenedor con dos controles. */}
        <div className="ep-bl-cab" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '15px 17px', flexWrap: 'wrap' }}>
          <button onClick={() => setBacklogOpen(v => !v)} aria-expanded={backlogOpen} aria-controls="backlog-body"
            style={{ flex: '1 1 180px', minWidth: 0, minHeight: 32, display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', border: 'none', background: 'transparent', padding: 0, textAlign: 'left' }}>
            <span className="serif" style={{ fontStyle: 'italic', fontWeight: 600, fontSize: 14, color: '#B58B35' }}>{rows.length}</span>
            <span style={{ font: '700 10px/1.3 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>Backlog · todas las tareas</span>
          </button>
          {backlogOpen && (
            <div role="group" aria-label="Vista del backlog" className="ep-bl-vistas" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 9, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)' }}>
              {([['tabla', 'Tabla'], ['tablero', 'Tablero'], ['tarjetas', 'Tarjetas'], ['detalle', 'Detalle']] as const).map(([v, label]) => {
                const on = backlogView === v
                return (
                  <button key={v} aria-pressed={on} onClick={() => setBacklogView(v)}
                    style={{ cursor: 'pointer', border: 'none', borderRadius: 7, padding: '5px 12px', font: '700 11px var(--font-ui)', background: on ? '#10233F' : 'transparent', color: on ? '#F3EFE6' : 'rgba(20,35,61,0.55)', transition: 'background .15s' }}>{label}</button>
                )
              })}
            </div>
          )}
          <BotonPlegar abierta={backlogOpen} onClick={() => setBacklogOpen(v => !v)} nombre="Backlog" controla="backlog-body" />
        </div>
        {backlogOpen && (
          <div id="backlog-body">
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
                <select value={backlogFStatus} onChange={e => setBacklogFStatus(e.target.value)} title="Filtrar por estado" aria-label="Filtrar por estado" style={filterSel}>
                  <option value="todas">Todo estado</option>
                  {PICK_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              )}
              <select value={backlogFPrio} onChange={e => setBacklogFPrio(e.target.value)} title="Filtrar por prioridad" aria-label="Filtrar por prioridad" style={filterSel}>
                <option value="todas">Toda prioridad</option>
                <option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option>
              </select>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'rgba(20,35,61,0.6)', cursor: 'pointer' }}>
                <input type="checkbox" checked={backlogDone} onChange={e => setBacklogDone(e.target.checked)} /> Terminadas
              </label>
              {/* Atajo a un feature de cualquier épica (con «Todas» a la vista): te mete a esa épica + feature de una vez. */}
              {backlogFEpica === 'todas' && (() => {
                const withFeats = activeEpics.filter(e => (e.features || []).length > 0)
                if (!withFeats.length) return null
                return (
                  <select value="" onChange={ev => {
                    const id = ev.target.value; if (!id) return
                    const ep = withFeats.find(e => (e.features || []).some(f => f.id === id))
                    if (ep) { setBacklogFEpica(ep.id); setBacklogFFeature(id); setBacklogFIniciativa('todas') }
                  }} style={{ ...filterSel, maxWidth: 170 }} title="Ir directo a un feature (de cualquier épica)" aria-label="Ir directo a un feature">
                    <option value="">Ver por feature…</option>
                    {withFeats.map(ep => (
                      <optgroup key={ep.id} label={ep.name}>
                        {(ep.features || []).map(f => <option key={f.id} value={f.id}>{f.t}</option>)}
                      </optgroup>
                    ))}
                  </select>
                )
              })()}
              {/* Orden de Tabla y Tarjetas (antes era otro renglón de chips). En la tabla también se ordena con el encabezado. */}
              {(backlogView === 'tarjetas' || backlogView === 'tabla') && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <select value={backlogSort.key} onChange={e => setBacklogSort({ key: e.target.value, dir: 'asc' })} title="Ordenar por" aria-label="Ordenar por" style={filterSel}>
                    {!SORT_KEYS.some(([k]) => k === backlogSort.key) && <option value={backlogSort.key}>Orden: por columna</option>}
                    {SORT_KEYS.map(([key, label]) => <option key={key} value={key}>Orden: {label}</option>)}
                  </select>
                  <button onClick={() => setSort(backlogSort.key)} aria-label={backlogSort.dir === 'asc' ? 'Orden ascendente: invertir' : 'Orden descendente: invertir'} title="Invertir el orden"
                    style={{ ...filterSel, padding: '5px 9px', color: '#A87A2C' }}>{backlogSort.dir === 'asc' ? '▲' : '▼'}</button>
                </span>
              )}
              {(backlogFEpica !== 'todas' || backlogFStatus !== 'todas' || backlogFPrio !== 'todas') && (
                <button onClick={() => { setBacklogFEpica('todas'); setBacklogFFeature('todas'); setBacklogFIniciativa('todas'); setBacklogFStatus('todas'); setBacklogFPrio('todas') }} className="ep-bl-tocable" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 11.5, fontWeight: 700 }}>Limpiar filtros</button>
              )}
              {/* La edición tipo hoja de cálculo sólo aplica a la tabla */}
              {!isBoard && (
                <button onClick={() => setBacklogEdit(v => !v)} aria-label="Editar la tabla como hoja de cálculo" title="Editar la tabla como hoja de cálculo" style={{ cursor: 'pointer', borderRadius: 9, padding: '6px 12px', fontSize: 11.5, fontWeight: 700, border: backlogEdit ? 'none' : '1px solid rgba(15,35,64,0.14)', ...(backlogEdit ? { background: '#10233F', color: '#fff' } : { background: '#fff', color: 'rgba(20,35,61,0.65)' }) }}>{backlogEdit ? '✓ Listo' : '✎ Editar tabla'}</button>
              )}
              <span style={{ flex: 1 }} />
              {(isBoard || backlogEdit) && <span className="ep-hide-sm" style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>{isBoard ? 'Arrastra una tarjeta a otra columna para cambiar su estado · clic para abrirla' : 'Edita cualquier celda · las fechas abren calendario'}</span>}
              {/* Crear tarea desde el backlog: usa la épica del filtro si hay una */}
              <button onClick={() => newTaskFromBacklog()}
                title={backlogFEpica !== 'todas' ? `Nueva tarea en ${activeEpics.find(e => e.id === backlogFEpica)?.name || 'esta épica'}` : 'Nueva tarea'}
                style={{ ...goldBtn, padding: '7px 13px', fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap' }}>+ Nueva tarea</button>
            </div>

            {/* Chips de épica: filtran el backlog por épica (una a la vez) */}
            {activeEpics.length > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 17px 10px', flexWrap: 'wrap' }}>
                <button onClick={() => { setBacklogFEpica('todas'); setBacklogFFeature('todas'); setBacklogFIniciativa('todas') }} style={{ cursor: 'pointer', borderRadius: 99, padding: '4px 11px', fontSize: 11, fontWeight: 700, border: backlogFEpica === 'todas' ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: backlogFEpica === 'todas' ? '#10233F' : '#fff', color: backlogFEpica === 'todas' ? '#fff' : 'rgba(20,35,61,0.55)' }}>Todas</button>
                {(() => {
                  const esFrente = (ep: Epica) => rangoEstado(ep.status) === 0 && areaDe(ep.categoria).id !== SIN_AREA.id
                  const compacto = activeEpics.length > 6 && activeEpics.some(esFrente)
                  const chips = compacto ? activeEpics.filter(esFrente) : activeEpics
                  const otras = compacto ? activeEpics.filter(ep => !esFrente(ep)) : []
                  const elegir = (id: string) => { setBacklogFEpica(id); setBacklogFFeature('todas'); setBacklogFIniciativa('todas') }
                  return (<>
                    {chips.map(ep => {
                      const on = backlogFEpica === ep.id
                      return (
                        <button key={ep.id} onClick={() => elegir(on ? 'todas' : ep.id)} title={`Sólo ${ep.name}`}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 700, transition: 'background .12s, border-color .12s',
                            border: on ? `1.5px solid ${ep.color}` : '1px solid rgba(15,35,64,0.12)',
                            background: on ? hexA(ep.color, 0.12) : '#fff',
                            color: on ? ep.color : 'rgba(20,35,61,0.6)' }}>
                          <span style={{ width: 8, height: 8, borderRadius: 99, background: ep.color, flexShrink: 0 }} />{ep.name}
                        </button>
                      )
                    })}
                    {otras.length > 0 && (
                      <MenuOtrasEpicas otras={otras} valor={backlogFEpica} onElegir={elegir} />
                    )}
                  </>)
                })()}
              </div>
            )}
            {backlogFEpica !== 'todas' && renderFeatureFilterChips(backlogFEpica, backlogFFeature, v => { setBacklogFFeature(v); setBacklogFIniciativa('todas') })}
            {backlogFEpica !== 'todas' && renderIniciativaFilterChips(backlogFEpica, backlogFFeature, backlogFIniciativa, setBacklogFIniciativa)}
            {/* Filtros por estado de trabajo de hoy — también en el backlog */}
            <div style={{ padding: '0 17px 6px' }}>{renderWorkFilters(today)}</div>

            {someSel && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '0 12px 10px', padding: '9px 12px', borderRadius: 12, background: '#16365F', color: '#fff', position: 'sticky', top: 62, zIndex: 5, boxShadow: '0 8px 18px -10px rgba(15,35,64,0.6)' }} className="ep-bl-lote" role="region" aria-label="Acciones para las tareas seleccionadas">
                <span style={{ fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap' }}>{visibleSel.size} seleccionada{visibleSel.size === 1 ? '' : 's'}</span>
                <span style={{ width: 1, height: 18, background: 'rgba(255,255,255,0.18)' }} />
                <select value="" onChange={e => e.target.value && bulkStatus(e.target.value)} aria-label="Cambiar el estado de las seleccionadas" style={bulkSelStyle}>
                  <option value="" disabled>Estado…</option>
                  {PICK_STATUSES.map(s => <option key={s} value={s} style={{ color: '#14233D' }}>{s}</option>)}
                </select>
                <select value="" onChange={e => e.target.value && bulkPrio(e.target.value as Prio)} aria-label="Cambiar la prioridad de las seleccionadas" style={bulkSelStyle}>
                  <option value="" disabled>Prioridad…</option>
                  <option value="alta" style={{ color: '#14233D' }}>Alta</option><option value="media" style={{ color: '#14233D' }}>Media</option><option value="baja" style={{ color: '#14233D' }}>Baja</option>
                </select>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 600 }}>Hacer <input type="date" value="" onChange={e => e.target.value && bulkPlan(e.target.value)} style={{ ...bulkSelStyle, colorScheme: 'dark' }} /></label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 600 }}>Vence <input type="date" value="" onChange={e => e.target.value && bulkDue(e.target.value)} style={{ ...bulkSelStyle, colorScheme: 'dark' }} /></label>
                <button onClick={() => bulkPlan('')} style={{ ...bulkSelStyle }}>Quitar fecha de hacer</button>
                <button onClick={bulkDelete} style={{ cursor: 'pointer', border: '1px solid rgba(255,150,120,0.4)', background: 'rgba(255,120,90,0.18)', color: '#FFD9CC', borderRadius: 8, padding: '6px 11px', fontSize: 11.5, fontWeight: 700 }}>Eliminar…</button>
                <span style={{ flex: 1 }} />
                <button onClick={() => setBacklogSel(new Set())} style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: 'rgba(255,255,255,0.85)', fontSize: 11.5, fontWeight: 700 }}>Quitar selección</button>
              </div>
            )}

            {isBoard ? renderBoard(rows) : backlogView === 'detalle' ? renderMasterDetail(rows, { sort: backlogSort, onSortKey: setSort }) : backlogView === 'tarjetas' ? (
            <div style={{ padding: '4px 12px 12px' }}>
              {sorted.length === 0
                ? <div style={{ padding: '26px 10px', textAlign: 'center', fontSize: 13, color: 'rgba(20,35,61,0.55)' }}>{vacio}</div>
                : (
                  <>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'rgba(20,35,61,0.65)', cursor: 'pointer', padding: '4px 4px 10px', minHeight: 32 }}>
                    <input type="checkbox" checked={allSel} onChange={toggleAll} className="ep-bl-chk" style={{ cursor: 'pointer' }} /> Seleccionar las {visibles.length} que se ven
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(238px,100%),1fr))', gap: 12 }}>
                    {visibles.map(({ e, t }) => {
                      const ts = taskStyle(t.status); const dt = dueTone(t.due, t.status === 'Terminada'); const ps = prioStyle(t.priority)
                      const k = keyOf({ e, t }); const sel = backlogSel.has(k); const done = t.status === 'Terminada'
                      return (
                        <div key={k} onClick={ev => { if ((ev.target as HTMLElement).closest('input,button,a')) return; setTaskView({ eId: e.id, tid: t.id! }) }}
                          className="glass glass-hover" style={{ position: 'relative', borderRadius: 14, padding: '13px 14px', cursor: 'pointer', borderLeft: `3px solid ${done ? '#2E6E6E' : ps.accent}`, background: sel ? 'rgba(194,147,58,0.06)' : undefined }}>
                          <label onClick={ev => ev.stopPropagation()} title="Seleccionar" style={{ position: 'absolute', top: 0, right: 0, width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><input type="checkbox" checked={sel} onChange={() => toggleOne(k)} aria-label={`Seleccionar: ${t.t}`} className="ep-bl-chk" style={{ cursor: 'pointer' }} /></label>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, color: 'rgba(20,35,61,0.55)' }}><span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} />{e.name}</span>
                            {t.featureId && (() => { const feat = (e.features || []).find(f => f.id === t.featureId); return feat ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, fontWeight: 700, color: feat.color || '#5B6B86' }}><span style={{ width: 7, height: 7, borderRadius: 99, background: feat.color || '#5B6B86' }} />{feat.t}</span> : null })()}
                          </div>
                          <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.25, color: done ? 'rgba(20,35,61,0.5)' : '#16365F', textDecoration: done ? 'line-through' : 'none', marginBottom: 9, paddingRight: 24 }}>{t.t}</div>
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
                  </>
                )}
              <div style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)', marginTop: 11 }}>Clic en una tarjeta para abrir y editar todos sus campos.</div>
              {verMas}
            </div>
            ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className={backlogEdit ? undefined : 'ep-bl-tabla'} style={{ width: '100%', borderCollapse: 'collapse', minWidth: 700 }}>
                <thead>
                  <tr style={{ borderTop: '1px solid rgba(15,35,64,0.08)', borderBottom: '1px solid rgba(15,35,64,0.08)', background: 'rgba(15,35,64,0.02)' }}>
                    <th style={{ width: 34, padding: '8px 0 8px 12px' }}><input type="checkbox" checked={allSel} onChange={toggleAll} title="Seleccionar todo lo que se ve" aria-label="Seleccionar todas las tareas que se ven" className="ep-bl-chk" style={{ cursor: 'pointer' }} /></th>
                    {th('t', 'Tarea')}{th('epica', 'Épica', ocM)}{th('status', 'Estado')}{th('priority', 'Prioridad', ocM)}{th('progress', 'Avance', ocM)}{th('plan', 'Hacer')}{th('due', 'Vence', ocM)}
                  </tr>
                </thead>
                <tbody>
                  {visibles.map(({ e, t, i }) => {
                    const ts = taskStyle(t.status); const dt = dueTone(t.due, t.status === 'Terminada'); const ps = prioStyle(t.priority)
                    const k = keyOf({ e, t }); const sel = backlogSel.has(k)
                    return (
                      <tr key={k} {...(backlogEdit ? {} : clickable(() => setTaskView({ eId: e.id, tid: t.id! }), `Ver tarea: ${t.t}`, true))} className="backlog-row" style={{ cursor: backlogEdit ? 'default' : 'pointer', borderBottom: '1px solid rgba(15,35,64,0.05)', background: sel ? 'rgba(194,147,58,0.10)' : undefined }}>
                        <td onClick={ev => ev.stopPropagation()} style={{ padding: '9px 0 9px 12px' }}><input type="checkbox" checked={sel} onChange={() => toggleOne(k)} aria-label={`Seleccionar: ${t.t}`} className="ep-bl-chk" style={{ cursor: 'pointer' }} /></td>
                        {backlogEdit ? (<>
                          <td style={{ padding: '6px 8px', minWidth: 200 }}>{(() => { const act = editCell?.key === k && editCell.field === 'title'; return <input value={act ? editCell!.val : t.t} onFocus={() => setEditCell({ key: k, field: 'title', val: t.t })} onChange={ev => setEditCell({ key: k, field: 'title', val: ev.target.value })} onKeyDown={ev => { if (ev.key === 'Enter') (ev.target as HTMLElement).blur(); else if (ev.key === 'Escape') { descartaCelda.current = true; (ev.target as HTMLElement).blur() } }} onBlur={() => { const descarta = descartaCelda.current; descartaCelda.current = false; const nuevo = act ? editCell!.val.trim() : ''; if (act && !descarta && nuevo && nuevo !== t.t) setTaskTitle(e, i, nuevo); setEditCell(null) }} aria-label="Título de la tarea" style={editInp} /> })()}</td>
                          <td style={{ padding: '6px 8px', minWidth: 170 }}>
                            <SelectorEpica variante="campo" epicas={activeEpics} valor={e.id} onElegir={id => moveTaskToEpica(e, i, id)} titulo="Mover a otra épica" />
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
                          <td style={{ padding: '6px 8px' }}><select value={t.status} onChange={ev => setTaskStatus(e, i, ev.target.value)} aria-label="Estado" style={{ ...editInp, cursor: 'pointer' }}>{PICK_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}</select></td>
                          <td style={{ padding: '6px 8px' }}><select value={t.priority || ''} onChange={ev => setPriorityVal(e, i, ev.target.value)} aria-label="Prioridad" style={{ ...editInp, cursor: 'pointer' }}><option value="">—</option><option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option></select></td>
                          <td style={{ padding: '6px 8px' }}>{(() => { const act = editCell?.key === k && editCell.field === 'progress'; return <input type="number" min={0} max={100} step={5} value={act ? editCell!.val : String(t.progress ?? 0)} onFocus={() => setEditCell({ key: k, field: 'progress', val: String(t.progress ?? 0) })} onChange={ev => setEditCell({ key: k, field: 'progress', val: ev.target.value })} onKeyDown={ev => { if (ev.key === 'Enter') (ev.target as HTMLElement).blur(); else if (ev.key === 'Escape') { descartaCelda.current = true; (ev.target as HTMLElement).blur() } }} onBlur={() => { const descarta = descartaCelda.current; descartaCelda.current = false; if (act && !descarta) { const n = Math.max(0, Math.min(100, Number(editCell!.val) || 0)); if (n !== (t.progress ?? 0)) setTaskProgress(e, i, n) } setEditCell(null) }} aria-label="Avance, de 0 a 100" style={{ ...editInp, width: 66 }} /> })()}</td>
                          <td style={{ padding: '6px 8px' }}><input type="date" value={t.plan || ''} onChange={ev => setTaskPlan(e, i, ev.target.value)} aria-label="Fecha para hacerla" style={{ ...editInp, cursor: 'pointer' }} /></td>
                          <td style={{ padding: '6px 8px' }}><input type="date" value={t.due} onChange={ev => setTaskDue(e, i, ev.target.value)} aria-label="Fecha de entrega" style={{ ...editInp, cursor: 'pointer' }} /></td>
                        </>) : (<>
                          <td style={{ padding: '9px 10px', fontSize: 12.5, fontWeight: 600, color: t.status === 'Terminada' ? 'rgba(20,35,61,0.4)' : '#16365F', textDecoration: t.status === 'Terminada' ? 'line-through' : 'none', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.t}<span className="ep-bl-solo-m" style={{ alignItems: 'center', gap: 5, fontSize: 10.5, fontWeight: 600, color: 'rgba(20,35,61,0.6)', marginTop: 2 }}><span style={{ width: 7, height: 7, borderRadius: 99, background: e.color }} />{e.name}</span></td>
                          <td className={ocM} style={{ padding: '9px 10px' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'rgba(20,35,61,0.7)', whiteSpace: 'nowrap' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: e.color }} />{e.name}</span>
                            {t.featureId && (() => { const feat = (e.features || []).find(f => f.id === t.featureId); return feat ? <div style={{ marginTop: 2, fontSize: 10, fontWeight: 700, color: feat.color || '#5B6B86', whiteSpace: 'nowrap' }}>· {feat.t}</div> : null })()}
                            {t.iniciativaId && (() => { const ini = (e.features || []).find(f => f.id === t.featureId)?.iniciativas?.find(x => x.id === t.iniciativaId); return ini ? <div style={{ marginTop: 1, fontSize: 9.5, fontWeight: 600, color: 'rgba(20,35,61,0.5)', whiteSpace: 'nowrap' }}>↳ {ini.nombre}</div> : null })()}
                          </td>
                          <td style={{ padding: '9px 10px' }}><span style={{ fontSize: 10.5, fontWeight: 700, padding: '3px 8px', borderRadius: 99, background: ts.bg, color: ts.c, whiteSpace: 'nowrap' }}>{ts.label}</span></td>
                          <td className={ocM} style={{ padding: '9px 10px' }}>{t.priority ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><PrioBars p={t.priority} size={12} /><span style={{ fontSize: 11, fontWeight: 600, color: ps.c }}>{ps.label}</span></span> : <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>—</span>}</td>
                          <td className={ocM} style={{ padding: '9px 10px' }}>{typeof t.progress === 'number' ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 44, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden', display: 'inline-block' }}><span style={{ display: 'block', width: `${t.progress}%`, height: '100%', background: e.color }} /></span><span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>{t.progress}%</span></span> : <span style={{ fontSize: 11, color: 'rgba(20,35,61,0.55)' }}>—</span>}</td>
                          <td style={{ padding: '9px 10px', fontSize: 11.5, fontWeight: 600, color: t.plan ? '#2E5A9E' : 'rgba(20,35,61,0.3)', whiteSpace: 'nowrap' }}>{t.plan ? fmtDue(t.plan) : '—'}</td>
                          <td className={ocM} style={{ padding: '9px 10px', fontSize: 11.5, fontWeight: 600, color: t.due ? dt.c : 'rgba(20,35,61,0.3)', whiteSpace: 'nowrap' }}>{t.due ? fmtDue(t.due) : '—'}</td>
                        </>)}
                      </tr>
                    )
                  })}
                  {sorted.length === 0 && <tr><td colSpan={8} style={{ padding: '20px', textAlign: 'center', fontSize: 12.5, color: 'rgba(20,35,61,0.55)' }}>{vacio}</td></tr>}
                </tbody>
              </table>
              {verMas}
            </div>
            )}
          </div>
        )}
      </div>
    )
  }

  return {
    elegirBoardSort,
    onCardDown,
    onCardMove,
    onCardUp,
    onCardCancel,
    renderFeatureFilterChips,
    renderIniciativaFilterChips,
    newTaskFromBacklog,
    renderBoard,
    renderBacklog,
  }
}
