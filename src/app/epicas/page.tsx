import { supabase } from '@/lib/supabase'
import type { Epica, EpicaTask } from '@/lib/supabase'
import { rowToTask, type TareaRow } from '@/lib/tareas'
import { rowToFeature, type FeatureRow } from '@/lib/features'
import { rowToObjetivo, type ObjetivoRow } from '@/lib/objetivos'
import { rowToIniciativa, type IniciativaRow } from '@/lib/iniciativas'
import EpicasDashboard from '@/components/EpicasDashboard'

export const revalidate = 60

const byOrden = <T extends { orden?: number | null }>(a: T, b: T) => (a.orden ?? 1e9) - (b.orden ?? 1e9)
const groupBy = <T,>(rows: T[], key: (r: T) => string | null | undefined) => {
  const m = new Map<string, T[]>()
  for (const r of rows) { const k = key(r); if (!k) continue; if (!m.has(k)) m.set(k, []); m.get(k)!.push(r) }
  return m
}

async function getEpicas(): Promise<Epica[]> {
  const { data } = await supabase
    .from('epicas')
    .select('*')
    .order('epic_order', { ascending: true })
    .order('created_at', { ascending: true })
  // Las tareas viven en su propia tabla: se adjuntan a cada épica.
  // PAGINADO igual que /api/epicas: PostgREST corta en 1000; sin esto el SSR entregaba un
  // snapshot truncado (faltaban las tareas más nuevas) hasta que loadEpics del cliente terminara.
  const tareas: TareaRow[] = []
  const PAGE = 1000
  for (let from = 0; ; from += PAGE) {
    const { data: page } = await supabase
      .from('tareas')
      .select('*')
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)
    tareas.push(...((page || []) as TareaRow[]))
    if (!page || page.length < PAGE) break
  }
  // Features, objetivos e iniciativas viven en sus propias tablas (igual que en /api/epicas). Antes el
  // pre-pintado no las traía: la primera vista salía sin chips de feature ni objetivos y «brincaba»
  // al llegar la recarga del cliente. Si una tabla falla o no existe, se queda lo de la columna vieja.
  const [featRes, objRes, iniRes] = await Promise.all([
    supabase.from('features').select('*'),
    supabase.from('objetivos').select('*'),
    supabase.from('iniciativas').select('*'),
  ])
  const conTablas = !featRes.error && !objRes.error && !iniRes.error
  const objByEpica = groupBy((objRes.data || []) as ObjetivoRow[], r => r.epica_id)
  const objByFeature = groupBy((objRes.data || []) as ObjetivoRow[], r => r.feature_id)
  const featByEpica = groupBy((featRes.data || []) as FeatureRow[], r => r.epica_id)
  const iniByFeature = groupBy((iniRes.data || []) as IniciativaRow[], r => r.feature_id)
  const byEpic = new Map<string, EpicaTask[]>()
  for (const r of (tareas || []) as TareaRow[]) {
    if (!byEpic.has(r.epica_id)) byEpic.set(r.epica_id, [])
    byEpic.get(r.epica_id)!.push(rowToTask(r))
  }
  // Orden propio de la épica: `orden` manual y, en su defecto, fecha de creación
  for (const arr of byEpic.values()) arr.sort((a, b) => (a.orden ?? 1e9) - (b.orden ?? 1e9))
  return (data ?? []).map(e => ({
    ...e,
    tasks: byEpic.get(e.id) || [],
    ...(conTablas ? {
      kpis: (objByEpica.get(e.id) || []).sort(byOrden).map(rowToObjetivo),
      features: (featByEpica.get(e.id) || []).sort(byOrden).map(f => ({
        ...rowToFeature(f),
        kpis: (objByFeature.get(f.id) || []).sort(byOrden).map(rowToObjetivo),
        iniciativas: (iniByFeature.get(f.id) || []).sort(byOrden).map(rowToIniciativa),
      })),
    } : {}),
  }))
}

export default async function EpicasPage() {
  const epics = await getEpicas()
  return <EpicasDashboard initialEpics={epics} />
}
