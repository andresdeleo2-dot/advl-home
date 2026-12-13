'use client'

import { EPIC_STATUSES, pendCount, pctOf, statusStyle, dueTone, clickable, fmtDue, mondayISO, addDays, weekRangeLabel, cap, milestoneProgress, milestoneDone, doneCount, taskCount, ARCHIVED, daysUntil, hexA } from './core'
import { PencilIcon, ArrowIcon } from './ui'
import { useAbierta, BotonPlegar } from './plegar'
import { epicLastActivity } from './planDia'
import { type CSSProperties, Fragment, useEffect, useState, useMemo } from 'react'
import { AREAS, SIN_AREA, areaDe, agruparPorArea, ordenArea, rangoEstado } from '@/lib/areas'
import { siguienteDe } from '@/lib/dia'
import AreaIcon from '../AreaIcon'
import { type Epica, type EpicaTask, type EpicaMilestone, type EpicaFeature } from '@/lib/supabase'
import type { SortSpec } from './orden'
import type { Dispatch, SetStateAction } from 'react'
import type { EpicasDatos } from './useEpicas'
import type { useFilasTarea } from './FilasTarea'
/* ─── Panorama y lista de épicas: resumen, vencimientos, selector, filtros, tarjetas y tabla (paso 5 del plan) ───
   Salió de EpicasDashboard.tsx el 2026-12-03 tal cual (paso 5 de docs/plan-partir-epicas.md).
   Recibe datos, filasTarea y el estado de pantalla que lee o cambia (ui); el estado que sólo usa esta pieza vive aquí. */

export type UiListaEpicas = {
  activeEpics: Epica[]
  budgetOf: (e: Epica) => number
  calibration: { factor: (d: string) => number; n: (d: string) => number; totalN: number; }
  categorias: Record<string, number>
  catFilter: string
  compact: boolean
  daysSinceISO: (d: string) => number | null
  epicDay: string
  epicSpan: "dia" | "semana"
  epicView: "lista" | "tabla"
  estadoFilter: "activas" | "archivadas" | "todas"
  featured: Epica
  investedThisWeek: (e: Epica) => number
  objetivosAll: { e: Epica; k: EpicaMilestone; f?: EpicaFeature | undefined; pct: number; cur: number; target: number; hasMeta: boolean; days: number | null; risk: number; }[]
  openNew: () => void
  setBacklogFEpica: Dispatch<SetStateAction<string>>
  setBacklogFPrio: Dispatch<SetStateAction<string>>
  setBacklogFStatus: Dispatch<SetStateAction<string>>
  setBacklogOpen: Dispatch<SetStateAction<boolean>>
  setBacklogQ: Dispatch<SetStateAction<string>>
  setBacklogSort: Dispatch<SetStateAction<SortSpec>>
  setCatFilter: Dispatch<SetStateAction<string>>
  setCompact: Dispatch<SetStateAction<boolean>>
  setDiaryOpen: Dispatch<SetStateAction<boolean>>
  setEpicDay: Dispatch<SetStateAction<string>>
  setEpicSpan: Dispatch<SetStateAction<"dia" | "semana">>
  setEpicView: Dispatch<SetStateAction<"lista" | "tabla">>
  setEstadoFilter: Dispatch<SetStateAction<"activas" | "archivadas" | "todas">>
  setFeaturedId: Dispatch<SetStateAction<string | null>>
  setObjsOpen: Dispatch<SetStateAction<boolean>>
  setShowRowKpi: Dispatch<SetStateAction<boolean>>
  setSortBy: Dispatch<SetStateAction<"Pendientes" | "Progreso" | "Nombre">>
  setTriageOpen: Dispatch<SetStateAction<boolean>>
  showRowKpi: boolean
  sinFechaTasks: { e: Epica; t: EpicaTask; i: number; }[]
  sortBy: "Pendientes" | "Progreso" | "Nombre"
  today: string
  visibleEpics: Epica[]
}

export function useListaEpicas(datos: EpicasDatos, filasTarea: ReturnType<typeof useFilasTarea>, ui: UiListaEpicas) {
  const { epics, patchEpic } = datos
  const { openEdit, scopedPend } = filasTarea
  const { activeEpics, budgetOf, calibration, catFilter, categorias, compact, daysSinceISO, epicDay, epicSpan, epicView, estadoFilter, featured, investedThisWeek, objetivosAll, openNew, setBacklogFEpica, setBacklogFPrio, setBacklogFStatus, setBacklogOpen, setBacklogQ, setBacklogSort, setCatFilter, setCompact, setDiaryOpen, setEpicDay, setEpicSpan, setEpicView, setEstadoFilter, setFeaturedId, setObjsOpen, setShowRowKpi, setSortBy, setTriageOpen, showRowKpi, sinFechaTasks, sortBy, today, visibleEpics } = ui
  const [epicTableSort, setEpicTableSort] = useState<{ key: string; dir: 'asc' | 'desc' }>({ key: 'manual', dir: 'asc' })
  const archivedCount = useMemo(() => epics.filter(e => e.archived).length, [epics])
  // La lista se agrupa por área (Carrera, Negocio…) y dentro pone primero lo que está en curso. Se recuerda si se apaga.
  const [porArea, setPorArea] = useState(true)
  useEffect(() => { try { if (localStorage.getItem('epicas.porArea.v1') === '0') setPorArea(false) } catch { /* sin almacenamiento */ } }, [])
  const cambiarPorArea = (v: boolean) => { setPorArea(v); try { localStorage.setItem('epicas.porArea.v1', v ? '1' : '0') } catch { /* sin almacenamiento */ } }
  // «Próximos vencimientos» va plegado de inicio (se recuerda si lo abres): la lista larga empujaba las épicas hacia abajo.
  // (conserva la clave que ya recordaba el navegador; el formato '1'/'0' es el mismo que usa useAbierta)
  const [vencAbierto, alternarVenc] = useAbierta('epicas.venc.abierto.v1', false)
  // Las dos secciones grandes de esta pieza se pliegan y el navegador recuerda cómo quedaron.
  const [frentesAbierto, alternarFrentes] = useAbierta('epicas.frentes.abierta.v1')
  const [todasAbierto, alternarTodas] = useAbierta('epicas.todas.abierta.v1')
  // Un filtro de área guardado que ya no existe (las áreas se renombraron el 2026-12-03) dejaba la lista vacía: vuelve a «Todas».
  useEffect(() => {
    if (catFilter !== 'todas' && Object.keys(categorias).length > 0 && !(catFilter in categorias)) setCatFilter('todas')
  }, [catFilter, categorias, setCatFilter])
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
    const ordenadas = [...epicsIn].sort(cmp)
    const rows = manual ? agruparPorArea(ordenadas, false).flatMap(g => g.items) : ordenadas
    const mismaArea = (a?: Epica, b?: Epica) => !!a && !!b && areaDe(a.categoria).id === areaDe(b.categoria).id
    const vencidasDe = (e: Epica) => (e.tasks || []).filter(t => t.status !== 'Terminada' && t.status !== ARCHIVED && !!t.due && t.due < today).length
    const setSort = (key: string) => setEpicTableSort(s => s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' })
    const th = (key: string, label: string) => (
      <th onClick={() => setSort(key)} tabIndex={0} onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setSort(key) } }} aria-sort={epicTableSort.key === key ? (epicTableSort.dir === 'asc' ? 'ascending' : 'descending') : undefined} title={`Ordenar por ${label.toLowerCase()}`} style={{ cursor: 'pointer', textAlign: 'left', padding: '8px 10px', font: '700 10px/1 var(--font-ui)', letterSpacing: '.08em', textTransform: 'uppercase', color: epicTableSort.key === key ? '#A87A2C' : 'rgba(15,35,64,0.5)', whiteSpace: 'nowrap', userSelect: 'none' }}>{label}{epicTableSort.key === key ? (epicTableSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</th>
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
              {th('t', 'Épica')}{th('status', 'Estado')}{th('cat', 'Área')}{th('tasks', 'Tareas')}{th('progress', 'Progreso')}
              <th style={{ width: 54 }} />
            </tr>
          </thead>
          <tbody>
            {rows.map((e, idx) => {
              const pct = pctOf(e); const pend = epicDay ? scopedPend(e) : pendCount(e); const st = statusStyle(e.status)
              const ar = areaDe(e.categoria); const ven = vencidasDe(e)
              // En orden manual la tabla va por área: cada épica se mueve dentro de la suya.
              const sube = manual && mismaArea(rows[idx - 1], e); const baja = manual && mismaArea(rows[idx + 1], e)
              const abreGrupo = manual && !mismaArea(rows[idx - 1], e)
              const delGrupo = abreGrupo ? rows.filter(x => mismaArea(x, e)) : []
              return (
                <Fragment key={e.id}>
                {abreGrupo && (
                  <tr style={{ background: `${ar.color}0D`, borderBottom: '1px solid rgba(15,35,64,0.06)' }}>
                    <td colSpan={7} style={{ padding: '8px 12px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ display: 'inline-flex', color: ar.color }}><AreaIcon area={ar} size={14} /></span>
                        <span style={{ font: '700 10.5px/1 var(--font-ui)', letterSpacing: '.16em', textTransform: 'uppercase', color: ar.color }}>{ar.id === SIN_AREA.id ? 'Bandejas (sin área)' : ar.nombre}</span>
                        <span style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.45)' }}>{delGrupo.length} {delGrupo.length === 1 ? 'épica' : 'épicas'} · {delGrupo.reduce((n, x) => n + (epicDay ? scopedPend(x) : pendCount(x)), 0)} {epicDay ? 'en el rango' : 'tareas activas'}</span>
                      </span>
                    </td>
                  </tr>
                )}
                <tr className="backlog-row" style={{ borderBottom: '1px solid rgba(15,35,64,0.06)' }}>
                  <td style={{ padding: '4px 6px 4px 12px', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', gap: 3 }}>
                      <button onClick={() => reorderEpicList(rows, idx, 'up')} disabled={!sube} aria-label={`Subir ${e.name}`} title={manual ? (sube ? 'Subir dentro de su área' : 'Ya es la primera de su área') : 'Ordena en "Manual" para mover'} style={{ ...arrow, opacity: sube ? 1 : 0.35 }}>↑</button>
                      <button onClick={() => reorderEpicList(rows, idx, 'down')} disabled={!baja} aria-label={`Bajar ${e.name}`} title={manual ? (baja ? 'Bajar dentro de su área' : 'Ya es la última de su área') : 'Ordena en "Manual" para mover'} style={{ ...arrow, opacity: baja ? 1 : 0.35 }}>↓</button>
                    </div>
                  </td>
                  <td style={{ padding: '4px 6px', minWidth: 200 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, width: '100%' }}>
                      <span style={{ width: 9, height: 9, borderRadius: 99, background: e.color, flexShrink: 0 }} />
                      <input key={e.name} defaultValue={e.name} aria-label={`Nombre de la épica ${e.name}`} onBlur={ev => { const v = ev.target.value.trim(); if (v && v !== e.name) patchEpicField(e.id, { name: v }); else ev.target.value = e.name }}
                        onKeyDown={ev => { if (ev.key === 'Enter') ev.currentTarget.blur(); else if (ev.key === 'Escape') { ev.currentTarget.value = e.name; ev.currentTarget.blur() } }} style={cellInp} />
                    </span>
                  </td>
                  <td style={{ padding: '4px 6px' }}>
                    <select value={e.status} aria-label={`Estado de ${e.name}`} onChange={ev => patchEpicField(e.id, { status: ev.target.value })} style={{ ...selSt, color: st.color, background: st.bg, border: '1px solid transparent' }}>{EPIC_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}</select>
                  </td>
                  <td style={{ padding: '4px 6px' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ display: 'inline-flex', color: ar.color }}><AreaIcon area={ar} size={13} /></span>
                      <select value={e.categoria || ''} onChange={ev => patchEpicField(e.id, { categoria: ev.target.value || null })} title="Área de la épica" aria-label={`Área de ${e.name}`} style={{ ...selSt, fontWeight: 600, color: e.categoria ? '#14233D' : 'rgba(20,35,61,0.45)', maxWidth: 160 }}>
                        <option value="">Sin área</option>
                        {AREAS.map(a => <option key={a.id} value={a.nombre}>{a.nombre}</option>)}
                        {e.categoria && !AREAS.some(a => a.nombre === e.categoria) && <option value={e.categoria}>{e.categoria}</option>}
                      </select>
                    </span>
                  </td>
                  <td style={{ padding: '4px 6px', whiteSpace: 'nowrap', fontSize: 12, color: 'rgba(20,35,61,0.6)' }}>
                    {pend > 0 ? `${pend} ${pend === 1 ? 'activa' : 'activas'}` : 'Al corriente'}
                    {ven > 0 && <span title={`${ven} con fecha de entrega vencida`} style={{ marginLeft: 7, font: '700 10px/1 var(--font-ui)', padding: '3px 7px', borderRadius: 99, background: 'rgba(176,82,46,0.10)', color: '#B0522E' }}>{ven} {ven === 1 ? 'vencida' : 'vencidas'}</span>}
                  </td>
                  <td style={{ padding: '4px 10px', minWidth: 130 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ flex: 1, height: 6, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${pct}%`, height: '100%', background: e.color }} /></span>
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#10233F', minWidth: 30, textAlign: 'right' }}>{pct}%</span>
                    </div>
                  </td>
                  <td style={{ padding: '4px 10px 4px 6px', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button onClick={() => openEdit(e.id)} aria-label={`Editar ${e.name}`} title="Editar" style={arrow}><PencilIcon /></button>
                      <button onClick={() => setFeaturedId(e.id)} aria-label={`Ver la épica ${e.name}`} title="Ver épica" style={{ ...arrow, background: 'rgba(194,147,58,0.12)', color: '#A87A2C', border: 'none' }}><ArrowIcon /></button>
                    </div>
                  </td>
                </tr>
                </Fragment>
              )
            })}
            {rows.length === 0 && <tr><td colSpan={7} style={{ padding: '18px', textAlign: 'center', fontSize: 12.5, color: 'rgba(20,35,61,0.55)' }}>No hay épicas.</td></tr>}
          </tbody>
        </table>
      </div>
    )
  }
  /* ─── «Tus frentes»: el tablero de épicas ───
     Lo que está en curso va en tarjetas (área, siguiente paso, avance, vencidas y días que faltan);
     lo que va al día, en pausa y las bandejas, en chips. Tocar una la abre abajo como épica destacada. */
  const renderPanorama = () => {
    const vencidasDe = (e: Epica) => (e.tasks || []).filter(t => t.status !== 'Terminada' && t.status !== ARCHIVED && !!t.due && t.due < today).length
    const cuenta = (e: Epica) => (epicDay ? scopedPend(e) : pendCount(e))   // dentro del alcance cuando hay filtro de fecha
    const plano = (xs: Epica[]) => agruparPorArea(xs).flatMap(g => g.items)
    const conArea = visibleEpics.filter(e => areaDe(e.categoria).id !== SIN_AREA.id)
    const bandejas = visibleEpics.filter(e => areaDe(e.categoria).id === SIN_AREA.id)
    const enCurso = plano(conArea.filter(e => rangoEstado(e.status) === 0))
    const alDia = plano(conArea.filter(e => rangoEstado(e.status) === 1))
    const enPausa = plano(conArea.filter(e => rangoEstado(e.status) === 2))
    const abiertas = visibleEpics.reduce((n, e) => n + pendCount(e), 0)
    const vencidas = visibleEpics.reduce((n, e) => n + vencidasDe(e), 0)
    const TOPE = 4   // decisión del 2026-12-03: máximo 4 épicas en curso
    const pill = (bg: string, color: string): CSSProperties => ({ flexShrink: 0, font: '700 10px/1 var(--font-ui)', padding: '4px 8px', borderRadius: 99, background: bg, color, whiteSpace: 'nowrap' })
    const rojo = pill('rgba(176,82,46,0.10)', '#B0522E')
    const oro = pill('rgba(194,147,58,0.14)', '#8A6520')
    const etq: CSSProperties = { font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)', whiteSpace: 'nowrap' }

    const tarjeta = (e: Epica) => {
      const on = !!featured && e.id === featured.id
      const ar = areaDe(e.categoria)
      const pend = cuenta(e); const ven = vencidasDe(e); const pct = pctOf(e)
      const sig = siguienteDe(e, today)
      const dl = e.roadmap_end ? daysUntil(e.roadmap_end) : null
      return (
        <button key={e.id} type="button" onClick={() => setFeaturedId(e.id)} aria-pressed={on} title={on ? `Viendo ${e.name}` : `Ver ${e.name}`} className="ep-frente"
          style={{ position: 'relative', overflow: 'hidden', minWidth: 0, textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 9, borderRadius: 16, padding: '15px 16px 13px', background: '#fff', border: on ? `1.5px solid ${e.color}` : '1px solid rgba(15,35,64,0.10)', boxShadow: on ? `0 18px 30px -22px ${hexA(e.color, 0.95)}` : '0 1px 2px rgba(15,35,64,0.04)', opacity: epicDay && pend === 0 && !on ? 0.55 : 1 }}>
          <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 3, background: e.color, opacity: on ? 1 : 0.5 }} />
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <span style={{ display: 'inline-flex', color: ar.color }}><AreaIcon area={ar} size={13} /></span>
            <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: ar.color, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ar.nombre}</span>
            <span style={{ flex: 1 }} />
            {e.status === 'En riesgo' && <span style={rojo}>En riesgo</span>}
            {on && <span style={pill(hexA(e.color, 0.13), e.color)}>Viendo</span>}
          </span>
          <span className="serif" style={{ fontWeight: 600, fontSize: 21, lineHeight: 1.1, color: '#10233F' }}>{e.name}</span>
          <span className="clamp-2" style={{ fontSize: 11.5, lineHeight: 1.4, minHeight: 32, color: 'rgba(20,35,61,0.58)' }}>
            {sig ? <><b style={{ fontWeight: 700, color: 'rgba(20,35,61,0.78)' }}>Sigue:</b> {sig.t}</> : pendCount(e) === 0 ? 'Sin tareas abiertas: dale su siguiente paso.' : 'Todo lo abierto está esperando a alguien.'}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ flex: 1, height: 5, borderRadius: 99, background: 'rgba(15,35,64,0.08)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${pct}%`, height: '100%', background: e.color }} /></span>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#10233F', minWidth: 28, textAlign: 'right' }}>{pct}%</span>
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minHeight: 20 }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.55)' }}>{pend} {epicDay ? 'en el rango' : pend === 1 ? 'abierta' : 'abiertas'}</span>
            {ven > 0 && <span style={rojo}>{ven} {ven === 1 ? 'vencida' : 'vencidas'}</span>}
            {dl != null && <span style={dl < 0 ? rojo : oro} title={`Termina el ${fmtDue(e.roadmap_end!)}`}>{dl < 0 ? 'ya pasó su fecha' : dl === 0 ? 'termina hoy' : dl === 1 ? 'falta 1 día' : `faltan ${dl} días`}</span>}
          </span>
        </button>
      )
    }
    const mini = (e: Epica, tenue = false) => {
      const on = !!featured && e.id === featured.id
      const pend = cuenta(e); const ven = vencidasDe(e)
      return (
        <button key={e.id} type="button" onClick={() => setFeaturedId(e.id)} aria-pressed={on} title={epicDay ? `${e.name} · ${pend} en el rango` : `${e.name} · ${e.status}`} className="ep-frente-mini ep-tap"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer', borderRadius: 10, padding: '7px 11px', fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', border: on ? `1.5px solid ${e.color}` : '1px solid rgba(15,35,64,0.11)', background: on ? '#fff' : 'rgba(255,255,255,0.6)', color: on ? '#10233F' : tenue ? 'rgba(20,35,61,0.46)' : 'rgba(20,35,61,0.68)', boxShadow: on ? '0 6px 16px -10px rgba(15,35,64,0.5)' : 'none', opacity: epicDay && pend === 0 && !on ? 0.5 : 1 }}>
          <span style={{ width: 8, height: 8, borderRadius: 99, background: e.color, opacity: tenue && !on ? 0.5 : 1, flexShrink: 0 }} />
          {e.name}
          {pend > 0 && <span style={{ fontSize: 11, fontWeight: 700, color: on ? e.color : 'rgba(20,35,61,0.4)' }}>{pend}</span>}
          {ven > 0 && <span title={`${ven} ${ven === 1 ? 'vencida' : 'vencidas'}`} style={{ width: 6, height: 6, borderRadius: 99, background: '#B0522E', flexShrink: 0 }} />}
        </button>
      )
    }
    const grupo = (titulo: string, xs: Epica[], tenue = false) => xs.length === 0 ? null : (
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
        <span style={etq}>{titulo}</span>
        {xs.map(e => mini(e, tenue))}
      </div>
    )
    const nVenc = vencimientos.filter(v => v.dl < 0).length
    const nSemana = vencimientos.filter(v => v.dl >= 0 && v.dl <= 7).length

    return (<>
        <div id="elige-epica" style={{ marginBottom: 22, scrollMarginTop: 66 }}>
          <div className="ep-frentes-cab" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.55)' }}>Tus frentes</div>
              <div style={{ marginTop: 8, fontSize: 13, lineHeight: 1.4, color: 'rgba(20,35,61,0.62)' }}>
                <b style={{ color: '#14233D' }}>{enCurso.length}</b> en curso
                {enCurso.length > TOPE && <span style={{ color: '#B0522E', fontWeight: 700 }}> (tu tope es {TOPE})</span>}
                {alDia.length > 0 && <> · {alDia.length} al día</>}
                {enPausa.length > 0 && <> · {enPausa.length} en pausa</>}
                {' · '}<b style={{ color: '#14233D' }}>{abiertas}</b> {abiertas === 1 ? 'tarea abierta' : 'tareas abiertas'}
                {vencidas > 0 && <> · <span style={{ color: '#B0522E', fontWeight: 700 }}>{vencidas} {vencidas === 1 ? 'vencida' : 'vencidas'}</span></>}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button onClick={openNew} className="ep-tap" style={{ cursor: 'pointer', whiteSpace: 'nowrap', border: '1px dashed rgba(15,35,64,0.22)', background: 'transparent', borderRadius: 10, padding: '7px 13px', fontSize: 11.5, fontWeight: 700, color: 'rgba(20,35,61,0.55)' }}>+ Nueva épica</button>
              <BotonPlegar abierta={frentesAbierto} onClick={() => alternarFrentes()} nombre="Tus frentes" controla="ep-frentes-cuerpo" />
            </div>
          </div>
          {frentesAbierto && <div id="ep-frentes-cuerpo">

          {/* FILTRO GLOBAL POR FECHA — filtra TODAS las épicas por día o semana (por fecha "Hacer") */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', margin: '0 0 12px' }}>
            <span style={{ font: '700 9.5px/1 var(--font-ui)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.42)' }}>📅 Ver</span>
            {(() => {
              const m0 = mondayISO(today)
              const chip = (label: string, active: boolean, onClick: () => void) => (
                <button onClick={onClick} aria-pressed={active} className="ep-tap" style={{ cursor: 'pointer', borderRadius: 99, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, border: active ? '1px solid #10233F' : '1px solid rgba(15,35,64,0.12)', background: active ? '#10233F' : '#fff', color: active ? '#fff' : 'rgba(20,35,61,0.6)' }}>{label}</button>
              )
              return (
                <>
                  {chip('Todas', !epicDay, () => setEpicDay(''))}
                  {chip('Hoy', epicDay === today && epicSpan === 'dia', () => { setEpicDay(today); setEpicSpan('dia') })}
                  {chip('Mañana', epicDay === addDays(today, 1) && epicSpan === 'dia', () => { setEpicDay(addDays(today, 1)); setEpicSpan('dia') })}
                  {chip('Esta semana', !!epicDay && epicSpan === 'semana' && mondayISO(epicDay) === m0, () => { setEpicDay(today); setEpicSpan('semana') })}
                  {chip('Próxima semana', !!epicDay && epicSpan === 'semana' && mondayISO(epicDay) === addDays(m0, 7), () => { setEpicDay(addDays(today, 7)); setEpicSpan('semana') })}
                  <input type="date" value={epicDay} onChange={e => setEpicDay(e.target.value)} title="Elegir un día" aria-label="Elegir un día" className="ep-tap"
                    style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', borderRadius: 8, padding: '4px 7px', fontSize: 11.5, fontWeight: 600, color: epicDay ? '#A87A2C' : 'rgba(20,35,61,0.5)', background: '#fff', outline: 'none' }} />
                  {epicDay && (
                    <span role="group" aria-label="Alcance" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 8, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)' }}>
                      {(['dia', 'semana'] as const).map(s => (
                        <button key={s} onClick={() => setEpicSpan(s)} aria-pressed={epicSpan === s} className="ep-tap" style={{ cursor: 'pointer', border: 'none', borderRadius: 6, padding: '4px 9px', font: '700 10.5px var(--font-ui)', background: epicSpan === s ? '#C2933A' : 'transparent', color: epicSpan === s ? '#fff' : 'rgba(20,35,61,0.55)' }}>{s === 'dia' ? 'Día' : 'Semana'}</button>
                      ))}
                    </span>
                  )}
                  {epicDay && (() => {
                    const total = activeEpics.reduce((n, e) => n + scopedPend(e), 0)
                    const lbl = epicSpan === 'semana' ? weekRangeLabel(mondayISO(epicDay)) : cap(new Date(epicDay + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''))
                    return <span style={{ fontSize: 11.5, fontWeight: 700, color: '#A87A2C' }}>{lbl} · {total} {total === 1 ? 'tarea' : 'tareas'}</span>
                  })()}
                  {epicDay && <button onClick={() => setEpicDay('')} title="Quitar el filtro de fecha" aria-label="Quitar el filtro de fecha" className="ep-tap" style={{ cursor: 'pointer', border: 'none', background: 'transparent', color: '#A87A2C', fontSize: 12, fontWeight: 800 }}>✕</button>}
                </>
              )
            })()}
          </div>

          {/* EN CURSO — una tarjeta por épica */}
          {enCurso.length > 0 && (
            <div className="ep-frentes" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(232px, 1fr))', gap: 12, marginBottom: 14 }}>
              {enCurso.map(tarjeta)}
            </div>
          )}

          {/* LO DEMÁS — chips por grupo, sin scroll horizontal */}
          {(alDia.length > 0 || enPausa.length > 0 || bandejas.length > 0) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 24px', alignItems: 'center' }}>
              {grupo('Al día', alDia)}
              {grupo('En pausa', enPausa, true)}
              {grupo('Bandejas', bandejas, true)}
            </div>
          )}
          {visibleEpics.length === 0 && <div style={{ fontSize: 12.5, lineHeight: 1.5, color: 'rgba(20,35,61,0.55)' }}>
            No hay épicas con este filtro de estado o de área. Cámbialo en «Todas las épicas», más abajo, o crea una con «+ Nueva épica».
          </div>}
          </div>}
        </div>

        {/* PRÓXIMOS VENCIMIENTOS — plegado: una línea con el resumen y se abre al tocarla */}
        {vencimientos.length > 0 && (
          <div className="glass" style={{ borderRadius: 14, marginBottom: 22, overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px 8px 16px' }}>
              <button type="button" onClick={() => alternarVenc()} aria-expanded={vencAbierto}
                style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', cursor: 'pointer', border: 'none', background: 'transparent', padding: '6px 0', textAlign: 'left' }}>
                <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.2em', textTransform: 'uppercase', color: 'rgba(15,35,64,0.5)' }}>Próximos vencimientos</span>
                {nVenc > 0 && <span style={rojo}>{nVenc} {nVenc === 1 ? 'vencida' : 'vencidas'}</span>}
                {nSemana > 0 && <span style={oro}>{nSemana} en 7 días</span>}
                <span style={{ fontSize: 11.5, color: 'rgba(20,35,61,0.5)' }}>{vencimientos.length} con fecha en los próximos 45 días</span>
              </button>
              <BotonPlegar abierta={vencAbierto} onClick={() => alternarVenc()} nombre="Próximos vencimientos" />
            </div>
            {vencAbierto && (
              <div style={{ padding: '0 16px 14px' }}>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', margin: '0 0 6px' }}>
                  {([['#B0522E', 'Vencida'], ['#C2410C', 'Esta semana'], ['#A87A2C', '≤3 sem'], ['#6F7F3E', 'Este mes'], ['#2E6E6E', 'Al día']] as const).map(([c, l]) => (
                    <span key={l} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'rgba(20,35,61,0.5)' }}><span style={{ width: 8, height: 8, borderRadius: 99, background: c }} />{l}</span>
                  ))}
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
                  // Lleva al backlog ordenado por entrega.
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
          </div>
        )}
    </>)
  }
  const renderListaEpicas = () => (<>
        <div id="todas-epicas" style={{ scrollMarginTop: 66 }}>
        <div className="ep-todas-cab" style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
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
          {objetivosAll.length > 0 && <button className="ep-tap" onClick={() => setObjsOpen(true)} title="Objetivos de todas las épicas ordenados por riesgo" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: '#16365F', borderRadius: 9, padding: '6px 12px', font: '700 11.5px var(--font-ui)', whiteSpace: 'nowrap' }}>🎯 Objetivos{objetivosAll.some(o => o.days != null && o.days < 0) ? <span style={{ color: '#B0522E' }}> ●</span> : ''}</button>}
          {sinFechaTasks.length > 0 && <button className="ep-tap" onClick={() => setTriageOpen(true)} title="Tareas sin fecha (para no dejarlas pudrirse)" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: '#16365F', borderRadius: 9, padding: '6px 12px', font: '700 11.5px var(--font-ui)', whiteSpace: 'nowrap' }}>📥 Sin fecha {sinFechaTasks.length}</button>}
          <button className="ep-tap" onClick={() => setDiaryOpen(true)} title="Diario de trabajo: tus notas de avance y comentarios en orden" style={{ cursor: 'pointer', border: '1px solid rgba(15,35,64,0.14)', background: '#fff', color: '#16365F', borderRadius: 9, padding: '6px 12px', font: '700 11.5px var(--font-ui)', whiteSpace: 'nowrap' }}>📖 Diario</button>
          <span style={{ height: 1, flex: 1, minWidth: 40, background: 'rgba(15,35,64,0.09)' }} />
          {todasAbierto && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {/* Vista Lista | Tabla de las épicas */}
            <div role="group" aria-label="Vista de épicas" style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 9, background: 'rgba(15,35,64,0.05)', border: '1px solid rgba(15,35,64,0.08)' }}>
              {([['lista', 'Lista'], ['tabla', 'Tabla']] as const).map(([v, label]) => {
                const onv = epicView === v
                return <button className="ep-tap" key={v} aria-pressed={onv} onClick={() => setEpicView(v)} style={{ cursor: 'pointer', border: 'none', borderRadius: 7, padding: '5px 11px', font: '700 11px var(--font-ui)', background: onv ? '#10233F' : 'transparent', color: onv ? '#F3EFE6' : 'rgba(20,35,61,0.55)' }}>{label}</button>
              })}
            </div>
            {epicView === 'lista' && <>
              <span style={{ width: 1, height: 14, background: 'rgba(15,35,64,0.12)' }} />
              {(['Pendientes', 'Progreso', 'Nombre'] as const).map(s => (
                <button className="ep-tap" key={s} onClick={() => setSortBy(s)} style={{ cursor: 'pointer', border: 'none', background: 'transparent', fontSize: 11, fontWeight: 700, color: sortBy === s ? '#A87A2C' : 'rgba(20,35,61,0.4)' }}>{s}</button>
              ))}
              <span style={{ width: 1, height: 14, background: 'rgba(15,35,64,0.12)' }} />
              <button className="ep-tap" onClick={() => cambiarPorArea(!porArea)} aria-pressed={porArea} title="Agrupar por área, con lo que está en curso primero" style={{ cursor: 'pointer', border: 'none', background: 'transparent', fontSize: 11, fontWeight: 700, color: porArea ? '#A87A2C' : 'rgba(20,35,61,0.4)' }}>Por área</button>
              <button className="ep-tap" onClick={() => setCompact(v => !v)} aria-label="Compacto" title="Compacto" style={{ cursor: 'pointer', border: 'none', background: 'transparent', fontSize: 11, fontWeight: 700, color: compact ? '#A87A2C' : 'rgba(20,35,61,0.4)' }}>Compacto</button>
              <button className="ep-tap" onClick={() => setShowRowKpi(v => !v)} aria-label="Mostrar KPI" title="Mostrar KPI" style={{ cursor: 'pointer', border: 'none', background: 'transparent', fontSize: 11, fontWeight: 700, color: showRowKpi ? '#A87A2C' : 'rgba(20,35,61,0.4)' }}>KPI</button>
            </>}
          </div>
          )}
          <span className="ep-todas-plegar"><BotonPlegar abierta={todasAbierto} onClick={() => alternarTodas()} nombre="Todas las épicas" controla="ep-todas-cuerpo" /></span>
        </div>
        {todasAbierto && <div id="ep-todas-cuerpo">
        {/* filtros: estado (activas/archivadas) + área */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 14px', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'inline-flex', background: 'rgba(15,35,64,0.05)', borderRadius: 11, padding: 3 }}>
            {([['activas', 'Activas', activeEpics.length], ['archivadas', 'Archivadas', archivedCount], ['todas', 'Todas', epics.length]] as const).map(([k, label, n]) => (
              <button className="ep-tap" key={k} onClick={() => setEstadoFilter(k)} style={{ border: 'none', cursor: 'pointer', borderRadius: 9, padding: '7px 13px', fontSize: 12.5, fontWeight: 600, background: estadoFilter === k ? '#fff' : 'transparent', color: estadoFilter === k ? '#10233F' : 'rgba(20,35,61,0.5)', boxShadow: estadoFilter === k ? '0 1px 2px rgba(15,35,64,0.1)' : 'none' }}>{label} <span style={{ opacity: .55, fontWeight: 500 }}>{n}</span></button>
            ))}
          </div>
          {Object.keys(categorias).length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, alignItems: 'center' }}>
              {([['todas', 'Todas']] as [string, string][]).concat(Object.keys(categorias).sort((a, b) => ordenArea(areaDe(a)) - ordenArea(areaDe(b)) || a.localeCompare(b, 'es')).map(c => [c, c] as [string, string])).map(([k, label]) => {
                const on = catFilter === k; const n = k === 'todas' ? null : categorias[k]
                const ar = k === 'todas' ? null : areaDe(k)
                const tinta = ar ? ar.color : '#10233F'
                return <button className="ep-tap" key={k} onClick={() => setCatFilter(k)} aria-pressed={on} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', borderRadius: 99, padding: '6px 12px', fontSize: 12, fontWeight: 600, border: on ? `1px solid ${tinta}` : '1px solid rgba(15,35,64,0.14)', background: on ? tinta : '#fff', color: on ? '#fff' : 'rgba(20,35,61,0.6)' }}>{ar && <span style={{ display: 'inline-flex', color: on ? '#fff' : ar.color }}><AreaIcon area={ar} size={13} /></span>}{label}{n != null ? ' · ' + n : ''}</button>
              })}
            </div>
          )}
        </div>

        {epicView === 'tabla' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {renderEpicTable(visibleEpics)}
            <button className="ep-tap" onClick={openNew} style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', border: '1.5px dashed rgba(15,35,64,0.18)', background: 'transparent', borderRadius: 12, padding: '10px 16px', fontSize: 12.5, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}><span style={{ fontSize: 16, lineHeight: 1 }}>+</span> Nueva épica</button>
          </div>
        ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 8 : 10 }}>
          {(() => {
            const fila = (e: Epica) => {
            const st = statusStyle(e.status); const pct = pctOf(e); const pend = epicDay ? scopedPend(e) : pendCount(e)
            const k0 = e.kpis[0]
            // Salud: días sin tocar el frente + horas de la semana vs presupuesto.
            const lastDays = daysSinceISO(epicLastActivity(e))
            const stale = pend > 0 && e.status !== 'En pausa' && (lastDays == null || lastDays >= 10)
            const weekMin = investedThisWeek(e); const budgetH = budgetOf(e)
            const wk = (m: number) => m >= 60 ? `${Math.round(m / 60 * 10) / 10}h` : `${m}m`
            const sig = siguienteDe(e, today)
            const ven = (e.tasks || []).filter(t => t.status !== 'Terminada' && t.status !== ARCHIVED && !!t.due && t.due < today).length
            const dl = e.roadmap_end && e.status !== 'En pausa' ? daysUntil(e.roadmap_end) : null
            return (
              <div key={e.id} {...clickable(() => setFeaturedId(e.id), `Ver épica ${e.name}`)} className="glass glass-hover ep-row" style={{ display: 'flex', alignItems: 'center', gap: 14, borderRadius: 14, padding: compact ? '11px 16px' : '15px 18px', cursor: 'pointer' }}>
                <span className="ep-row-bar" style={{ width: 4, alignSelf: 'stretch', borderRadius: 99, background: e.color, flexShrink: 0 }} />
                <div className="ep-row-name" style={{ flex: '0 0 210px', minWidth: 170 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="serif" style={{ fontWeight: 600, fontSize: 18, color: '#10233F', lineHeight: 1 }}>{e.name}</span>
                    <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 99, background: st.bg, color: st.color }}>{e.status}</span>
                    {e.categoria && !porArea && (() => { const ar = areaDe(e.categoria); return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 99, background: `${ar.color}1A`, color: ar.color }}><AreaIcon area={ar} size={10} />{e.categoria}</span> })()}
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

                {/* Qué sigue en la épica (la misma regla que el tablero de arriba) y sus avisos */}
                <div className="ep-row-sig" style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, lineHeight: 1.35, color: 'rgba(20,35,61,0.6)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {sig ? <><b style={{ fontWeight: 700, color: 'rgba(20,35,61,0.8)' }}>Sigue:</b> {sig.t}</> : pendCount(e) === 0 ? 'Sin tareas abiertas' : 'Todo lo abierto está esperando a alguien'}
                  </div>
                  {(ven > 0 || dl != null) && (
                    <div style={{ display: 'flex', gap: 6, marginTop: 5, flexWrap: 'wrap' }}>
                      {ven > 0 && <span style={{ font: '700 10px/1 var(--font-ui)', padding: '3px 8px', borderRadius: 99, background: 'rgba(176,82,46,0.10)', color: '#B0522E' }}>{ven} {ven === 1 ? 'vencida' : 'vencidas'}</span>}
                      {dl != null && <span title={`Termina el ${fmtDue(e.roadmap_end!)}`} style={{ font: '700 10px/1 var(--font-ui)', padding: '3px 8px', borderRadius: 99, background: dl < 0 ? 'rgba(176,82,46,0.10)' : 'rgba(194,147,58,0.14)', color: dl < 0 ? '#B0522E' : '#8A6520' }}>{dl < 0 ? 'ya pasó su fecha' : dl === 0 ? 'termina hoy' : dl === 1 ? 'falta 1 día' : `faltan ${dl} días`}</span>}
                    </div>
                  )}
                </div>

                <div className="ep-row-progress" style={{ flex: '0 0 200px', minWidth: 120 }}>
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
            }
            if (!porArea) return rest.map(fila)
            return agruparPorArea(rest).map(({ area, items }, gi) => {
              const tareas = items.reduce((n, e) => n + (epicDay ? scopedPend(e) : pendCount(e)), 0)
              return (
                <Fragment key={area.id}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap', margin: gi === 0 ? '0 2px' : '12px 2px 0' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 26, height: 26, borderRadius: 8, background: `${area.color}1C`, color: area.color, flexShrink: 0 }}><AreaIcon area={area} size={14} /></span>
                    <span style={{ font: '700 11px/1 var(--font-ui)', letterSpacing: '.16em', textTransform: 'uppercase', color: area.color }}>{area.nombre}</span>
                    <span style={{ fontSize: 11, fontWeight: 600, color: 'rgba(20,35,61,0.45)' }}>{items.length} {items.length === 1 ? 'épica' : 'épicas'} · {tareas} {epicDay ? 'en el rango' : (tareas === 1 ? 'tarea activa' : 'tareas activas')}</span>
                    <span style={{ height: 1, flex: 1, minWidth: 30, background: 'rgba(15,35,64,0.09)' }} />
                  </div>
                  {items.map(fila)}
                </Fragment>
              )
            })
          })()}

          <button className="ep-tap" onClick={openNew} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, cursor: 'pointer', border: '1.5px dashed rgba(15,35,64,0.18)', background: 'transparent', borderRadius: 14, padding: 16, fontSize: 13, fontWeight: 700, color: 'rgba(20,35,61,0.5)' }}>
            <span style={{ fontSize: 18, lineHeight: 1 }}>+</span> Nueva épica
          </button>
        </div>
        )}
        </div>}
        </div>
  </>)

  return {
    patchEpicField,
    reorderEpicList,
    renderEpicTable,
    renderPanorama,
    renderListaEpicas,
  }
}
