import { NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

// Qué versión tiene cada módulo del ERP en cada ambiente: lee /api/version (pública) de las 60 apps.
const AMBIENTES = ['stage', 'vivo', 'decoluz'] as const

export async function GET() {
  const { data, error } = await supabase.from('engrana_modulos').select('slug')
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
  const out: Record<string, Record<string, string | null>> = {}
  await Promise.all((data || []).flatMap(({ slug }) => AMBIENTES.map(async amb => {
    let v: string | null = null
    try {
      const r = await fetch(`https://erp-${amb}-${slug}.vercel.app/api/version`, { signal: AbortSignal.timeout(6000), next: { revalidate: 1800 } })
      if (r.ok) { const j = await r.json(); v = typeof j?.version === 'string' ? j.version : null }
    } catch { /* sin respuesta: sale «—» */ }
    ;(out[slug] ||= {})[amb] = v
  })))
  return NextResponse.json({ ok: true, data: out })
}
