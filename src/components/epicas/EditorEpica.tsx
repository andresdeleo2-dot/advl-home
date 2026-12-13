'use client'

import { EpicDraft, clone, normalizeMilestone, uid, todayISO, normalize, hexA, SWATCHES, EPIC_STATUSES, getRoutineWeek, mondayISO, taskStyle, dueTone, fmtDue, PICK_STATUSES, LINK_TYPES } from './core'
import { FEATURE_COLORS, tipoChip, inpSmall, delBtn, dateInp, inpNarrow, UNIT_OPTS, lbl, inpBig, monoInp, cardEd, secHead, addBtn, INICIATIVA_ESTADOS } from './estilos'
import { RichText, DbIcon, RefreshIcon, goldBtn } from './ui'
import { cambios, syncFeaturesAndObjetivos, mergeById } from './sincronizar'
import { sanitizeHtml } from '@/lib/sanitize'
import { type EpicaTask, type Epica, type EpicaRoutine, type EpicaFeature, type EpicaMilestone, type ObjetivoUnit, type Iniciativa } from '@/lib/supabase'
import { useState, useRef } from 'react'
import type { Dispatch, RefObject, SetStateAction } from 'react'
import type { EpicasDatos } from './useEpicas'
/* ─── Editor de épica: formulario completo, guardar y borrar (paso 5 del plan) ───
   Salió de EpicasDashboard.tsx el 2026-12-03 tal cual (paso 5 de docs/plan-partir-epicas.md).
   Recibe datos y el estado de pantalla que lee o cambia (ui); el estado que sólo usa esta pieza vive aquí. */

export type UiEditorEpica = {
  categorias: Record<string, number>
  editing: EpicDraft | null
  editMode: "new" | "edit" | null
  edSessionRef: RefObject<{ snap: EpicDraft | null; previas?: string[] | undefined; fallidos?: string[] | undefined; } | null>
  featQuickAdd: boolean
  featQuickName: string
  setCatFilter: Dispatch<SetStateAction<string>>
  setEditing: Dispatch<SetStateAction<EpicDraft | null>>
  setEditInline: Dispatch<SetStateAction<boolean>>
  setEditMode: Dispatch<SetStateAction<"new" | "edit" | null>>
  setEstadoFilter: Dispatch<SetStateAction<"activas" | "archivadas" | "todas">>
  setFeatQuickAdd: Dispatch<SetStateAction<boolean>>
  setFeatQuickName: Dispatch<SetStateAction<string>>
  setFeaturedId: Dispatch<SetStateAction<string | null>>
}

export function useEditorEpica(datos: EpicasDatos, ui: UiEditorEpica) {
  const { epics, epicsRef, featuresReady, iniciativasTableReady, ordenReady, patchEpic, setEpics, showToast } = datos
  const { categorias, edSessionRef, editMode, editing, featQuickAdd, featQuickName, setCatFilter, setEditInline, setEditMode, setEditing, setEstadoFilter, setFeatQuickAdd, setFeatQuickName, setFeaturedId } = ui
  const [edTasksOpen, setEdTasksOpen] = useState(false)            // lista de tareas del editor de épica (plegada)
  const [featOpenId, setFeatOpenId] = useState<string | null>(null)  // qué Feature está expandido en el editor de épica (acordeón)
  const [edTaskRow, setEdTaskRow] = useState<number | null>(null)  // fila de tarea expandida en el editor
  const edSavingRef = useRef(false)
  const [edSaving, setEdSaving] = useState(false)
  // Cómo estaba el borrador al abrir (por sesión): para saber si cerrar con Escape o tocando afuera tiraría algo escrito.
  const baseRef = useRef<{ ses: unknown; json: string } | null>(null)
  const clicFuera = useRef(false)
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
  /** El editor de épica se usa en dos lugares con el MISMO contenido:
   *  como modal (alta, tabla de épicas) o embebido en el panel de la destacada. */
  function renderEditor(inline = false) {
    if (!editing) return null
    const d = editing
    if (baseRef.current?.ses !== edSessionRef.current) baseRef.current = { ses: edSessionRef.current, json: JSON.stringify(d) }
    // Escape y tocar afuera cierran el editor; si hay cambios sin guardar, primero preguntan. Guardando, no cierran.
    const cerrarSiSeLoPiden = () => {
      if (edSaving) return
      if (JSON.stringify(d) !== baseRef.current?.json && !window.confirm('Tienes cambios sin guardar. ¿Descartarlos?')) return
      closeEdit()
    }
    const alTeclear = (ev: React.KeyboardEvent) => {
      // Lo que ya atendió Escape adentro (lista de épicas, nombre de un Feature) lo marca con preventDefault.
      if (ev.key !== 'Escape' || ev.defaultPrevented) return
      ev.preventDefault()   // el Escape global de la página no cierra otra vez
      cerrarSiSeLoPiden()
    }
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
                if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); setFeatQuickAdd(false); setFeatQuickName('') }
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
    if (inline) return <div onKeyDown={alTeclear} style={{ background: '#fff', borderRadius: 20, overflow: 'hidden' }}>{content}</div>
    return (
      // Sólo cierra si el clic empezó y terminó en el fondo: arrastrar para seleccionar texto del campo hasta afuera ya no lo cierra.
      <div onMouseDown={ev => { clicFuera.current = ev.target === ev.currentTarget }} onClick={ev => { if (clicFuera.current && ev.target === ev.currentTarget) cerrarSiSeLoPiden(); clicFuera.current = false }} onKeyDown={alTeclear} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(10,22,42,0.55)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '28px 20px', overflow: 'auto' }}>
        <div role="dialog" aria-modal="true" aria-label="Editar épica" onClick={e => e.stopPropagation()} className="ep-modal" style={{ width: '100%', maxWidth: 660, background: '#fff', borderRadius: 22, boxShadow: '0 50px 90px -30px rgba(8,18,36,.75)', overflow: 'hidden' }}>{content}</div>
      </div>
    )
  }

  return {
    closeEdit,
    patchDraft,
    save,
    deleteEpic,
    renderEditor,
  }
}
