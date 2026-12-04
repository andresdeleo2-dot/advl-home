import { NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

// Mapa de áreas del inicio: un resumen ligero de cada épica (área, estado, links y conteos de
// tareas abiertas). No manda las tareas: el inicio solo necesita los números. Mismo patrón que
// /api/cumples (service key; el middleware exige sesión para todo /api/*).

type EpRow = {
  id: string; name: string; color: string | null; status: string | null; categoria: string | null
  archived: boolean | null; epic_order: number | null; links: unknown; roadmap_end?: string | null
}
type TRow = { id: string; epica_id: string; estado: string | null; vence: string | null; plan: string | null }
type LinkMapa = { l: string; url: string; type: string; primary?: boolean }

const hoyMx = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date())

function linksDe(raw: unknown): LinkMapa[] {
  if (!Array.isArray(raw)) return []
  const out: LinkMapa[] = []
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue
    const o = x as Record<string, unknown>
    const url = typeof o.url === 'string' ? o.url.trim() : ''
    if (!url || url === '#') continue   // links a medio llenar («#» o vacío) no se muestran
    out.push({ l: typeof o.l === 'string' ? o.l : '', url, type: typeof o.type === 'string' ? o.type : 'Otro', ...(o.primary ? { primary: true } : {}) })
  }
  return out
}

export async function GET() {
  const { data: eps, error } = await supabase
    .from('epicas')
    .select('*')
    .order('epic_order', { ascending: true })
    .order('created_at', { ascending: true })
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })

  // Solo las tareas abiertas y solo las columnas que se cuentan. Paginado como /api/epicas
  // (PostgREST corta en 1000 filas), con desempate por id.
  const abiertas: TRow[] = []
  const PAGE = 1000
  for (let from = 0; ; from += PAGE) {
    const { data: page, error: e2 } = await supabase
      .from('tareas')
      .select('id, epica_id, estado, vence, plan')
      .or('estado.is.null,estado.not.in.("Terminada","Archivada")')   // sin estado cuenta como «Por hacer», igual que rowToTask
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)
    if (e2) return NextResponse.json({ ok: false, error: e2.message }, { status: 500 })
    abiertas.push(...((page || []) as TRow[]))
    if (!page || page.length < PAGE) break
  }

  const hoy = hoyMx()
  const cuenta = new Map<string, { abiertas: number; vencidas: number; hoy: number; esperando: number }>()
  for (const t of abiertas) {
    if (!cuenta.has(t.epica_id)) cuenta.set(t.epica_id, { abiertas: 0, vencidas: 0, hoy: 0, esperando: 0 })
    const c = cuenta.get(t.epica_id)!
    c.abiertas++
    if (t.vence && t.vence.slice(0, 10) < hoy) c.vencidas++
    if (t.plan && t.plan.slice(0, 10) === hoy) c.hoy++
    if (t.estado === 'Esperando') c.esperando++
  }

  const epicas = ((eps || []) as EpRow[]).filter(e => !e.archived).map(e => ({
    id: e.id,
    name: e.name,
    color: e.color || '#5B6B86',
    status: e.status || 'En curso',
    categoria: e.categoria,
    fin: e.roadmap_end || null,
    links: linksDe(e.links),
    ...(cuenta.get(e.id) || { abiertas: 0, vencidas: 0, hoy: 0, esperando: 0 }),
  }))

  return NextResponse.json({ ok: true, hoy, epicas })
}
