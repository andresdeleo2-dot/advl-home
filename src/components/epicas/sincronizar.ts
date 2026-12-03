import type { EpicaMilestone, Iniciativa, EpicaFeature } from '@/lib/supabase'
import { clone } from './core'

/* Salió de EpicasDashboard.tsx el 2026-12-03: no usa el estado del componente. */

// Body de un PATCH parcial: JSON.stringify tira las claves undefined y la API sólo escribe las que
// llegan, así que "borrar" (undefined, o una clave que había en `antes` y ya no) viaja como null.
export const conNulos = (patch: object, antes: object = {}) => {
  const out: Record<string, unknown> = {}
  for (const k of Object.keys(antes)) out[k] = null
  for (const [k, v] of Object.entries(patch)) out[k] = v === undefined ? null : v
  return out
}
/** Objetivos/Features viven en sus propias tablas (sql/epicas-18/19-*.sql) desde que se
 *  normalizaron: ya no se guardan como arreglo completo en la épica. save() sigue editando
 *  todo en un solo draft (sin cambios de UI); esta función es lo que traduce "antes vs
 *  después" del draft a create/update/delete fila-por-fila contra /api/objetivos y
 *  /api/features. Un Feature nuevo se crea primero y se ESPERA (await) antes de crear sus
 *  objetivos: objetivos.feature_id es un FK real, dispararlos en paralelo arriesgaría un
 *  choque de llave foránea si el insert de objetivos llega antes que el del feature. */
export const milestoneBody = (k: EpicaMilestone) => { const { id: _id, ...rest } = k; return rest }
// Lo que el editor puede BORRAR (va a null si ya no está). taskIds no: el editor no lo toca y un borrador viejo desligaría tareas.
export const milestoneBorrables = (k: EpicaMilestone) => { const { id: _id, taskIds: _ti, ...rest } = k; return rest }
export const iniciativaBody = (ini: Iniciativa) => { const { id: _id, featureId: _fid, epicaId: _eid, ...rest } = ini; return rest }
export const featureCampos = (f: EpicaFeature) => ({ t: f.t, color: f.color, estado: f.estado, roadmapStart: f.roadmapStart, roadmapEnd: f.roadmapEnd, orden: f.orden })
// Sólo las claves que cambiaron de `antes` a `despues`: lo que el editor no tocó no viaja ni pisa lo hecho en otro lado.
export const cambios = (antes: object, despues: object): Record<string, unknown> => {
  const a = antes as Record<string, unknown>, d = despues as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const k of new Set([...Object.keys(a), ...Object.keys(d)])) if (JSON.stringify(a[k]) !== JSON.stringify(d[k])) out[k] = d[k]
  return out
}
// Mezcla de 3 vías por id: sobre `cur` (lo vivo) aplica sólo lo que cambió de `base` a `mine`; lo creado o cambiado en otro lado se respeta.
export const mergeById = <T extends { id: string }>(cur: T[], base: T[], mine: T[], nested: string[] = []): T[] => {
  const byBase = new Map(base.map(x => [x.id, x]))
  const out = cur.filter(x => !byBase.has(x.id) || mine.some(m => m.id === x.id))
  for (const m of mine) {
    const b = byBase.get(m.id), k = out.findIndex(x => x.id === m.id)
    if (k < 0) { if (!b) out.push(m); continue }   // si estaba en la foto y ya no existe, la borraron: no se revive
    if (!b) { out[k] = m; continue }
    const c0 = out[k] as Record<string, unknown>, c = { ...c0 }
    const bb = b as Record<string, unknown>, mm = m as Record<string, unknown>
    for (const key of new Set([...Object.keys(bb), ...Object.keys(mm)])) {
      if (JSON.stringify(bb[key]) === JSON.stringify(mm[key])) continue
      if (nested.includes(key)) c[key] = mergeById((c0[key] || []) as { id: string }[], (bb[key] || []) as { id: string }[], (mm[key] || []) as { id: string }[])
      else if (mm[key] === undefined) delete c[key]
      else c[key] = mm[key]
    }
    out[k] = c as T
  }
  return out
}
export async function syncFeaturesAndObjetivos(
  epicaId: string,
  original: { kpis?: EpicaMilestone[]; features?: EpicaFeature[] } | undefined,
  draft: { kpis: EpicaMilestone[]; features: EpicaFeature[] },
): Promise<{ ok: boolean; applied: { kpis: EpicaMilestone[]; features: EpicaFeature[] } }> {
  const origKpis = original?.kpis || []
  const origFeatures = original?.features || []
  let failed = false
  // `original` + cada envío que SÍ entró: si algo falla, el reintento manda sólo lo que faltó.
  const applied = { kpis: clone(origKpis), features: clone(origFeatures) }
  const put = <T extends { id: string }>(arr: T[], x: T) => { const i = arr.findIndex(y => y.id === x.id); if (i >= 0) arr[i] = x; else arr.push(x) }
  const drop = <T extends { id: string }>(arr: T[], id: string) => { const i = arr.findIndex(y => y.id === id); if (i >= 0) arr.splice(i, 1) }
  // Cada llamada checa `ok` (y atrapa el reject de red) en vez de sólo disparar y seguir: así
  // un objetivo/feature que no se guarda no queda en silencio — save() avisa al final si algo
  // falló, en vez de decir "Cambios guardados" con datos a medias.
  const send = async (url: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<boolean> => {
    try {
      const r = await fetch(url, { method, ...(body !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })
      const j = await r.json().catch(() => null)
      if (j?.ok) return true
    } catch { /* cuenta como fallo */ }
    failed = true
    return false
  }
  // Objetivos de la épica o de un Feature: altas, sólo-lo-cambiado y bajas; refleja en `into` lo que entró.
  const syncKpis = async (before: EpicaMilestone[], mine: EpicaMilestone[], owner: { epicaId: string } | { featureId: string }, into: EpicaMilestone[]) => {
    for (const k of mine) {
      const bk = before.find(x => x.id === k.id)
      if (!bk) { if (await send('/api/objetivos', 'POST', { id: k.id, ...owner, ...milestoneBody(k) })) put(into, k) }
      else {
        const ch = cambios(milestoneBorrables(bk), milestoneBorrables(k))
        if (Object.keys(ch).length && await send(`/api/objetivos/${k.id}`, 'PATCH', conNulos(ch))) put(into, k)
      }
    }
    for (const bk of before) if (!mine.some(k => k.id === bk.id) && await send(`/api/objetivos/${bk.id}`, 'DELETE')) drop(into, bk.id)
  }

  await syncKpis(origKpis, draft.kpis, { epicaId }, applied.kpis)

  for (const f of draft.features) {
    const before = origFeatures.find(x => x.id === f.id)
    if (!before) {
      // Sin el Feature en la BD sus objetivos/iniciativas fallarían por la llave foránea.
      if (!(await send('/api/features', 'POST', { id: f.id, epicaId, ...featureCampos(f) }))) continue
      const nf: EpicaFeature = { ...f, kpis: [], iniciativas: [] }
      applied.features.push(nf)
      for (const k of (f.kpis || [])) if (await send('/api/objetivos', 'POST', { id: k.id, featureId: f.id, ...milestoneBody(k) })) nf.kpis!.push(k)
      for (const ini of (f.iniciativas || [])) if (await send('/api/iniciativas', 'POST', { id: ini.id, featureId: f.id, epicaId, ...iniciativaBody(ini) })) nf.iniciativas!.push(ini)
    } else {
      const af = applied.features.find(x => x.id === f.id)!
      const fch = cambios(featureCampos(before), featureCampos(f))
      if (Object.keys(fch).length && await send(`/api/features/${f.id}`, 'PATCH', conNulos(fch))) Object.assign(af, featureCampos(f))
      const ak = af.kpis || []
      await syncKpis(before.kpis || [], f.kpis || [], { featureId: f.id }, ak)
      if (af.kpis || ak.length) af.kpis = ak
      const beforeInis = before.iniciativas || []
      const draftInis = f.iniciativas || []
      const ai = af.iniciativas || []
      for (const ini of draftInis) {
        const bi = beforeInis.find(x => x.id === ini.id)
        if (!bi) { if (await send('/api/iniciativas', 'POST', { id: ini.id, featureId: f.id, epicaId, ...iniciativaBody(ini) })) put(ai, ini) }
        else {
          const ch = cambios(iniciativaBody(bi), iniciativaBody(ini))
          if (Object.keys(ch).length && await send(`/api/iniciativas/${ini.id}`, 'PATCH', conNulos(ch))) put(ai, ini)
        }
      }
      for (const bi of beforeInis) if (!draftInis.some(ini => ini.id === bi.id) && await send(`/api/iniciativas/${bi.id}`, 'DELETE')) drop(ai, bi.id)
      if (af.iniciativas || ai.length) af.iniciativas = ai
    }
  }
  for (const before of origFeatures) {
    if (!draft.features.some(f => f.id === before.id) && await send(`/api/features/${before.id}`, 'DELETE')) drop(applied.features, before.id)
  }
  return { ok: !failed, applied }
}
