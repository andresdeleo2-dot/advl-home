import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { fichasVivas } from '@/lib/fichasVivas'

export const dynamic = 'force-dynamic'

// Fichas de los tableros conectados a una épica (tabla `tablero_fichas`, sin políticas: solo la service
// key la lee). Las de Eugenia, Nuevo puesto de PM y Engrana vienen guardadas; las de los tableros que ya
// viven en la base (inmuebles, portafolio, flujo…) se arman al momento en fichasVivas. Solo lectura.
// Mismo patrón que /api/mapa (el middleware exige sesión para todo /api/*).
export async function GET(req: NextRequest) {
  const epica = req.nextUrl.searchParams.get('epica')
  let q = supabase.from('tablero_fichas').select('tablero, epica_id, nombre, url, ficha, actualizado')
  if (epica) q = q.eq('epica_id', epica)
  const { data, error } = await q
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
  const vivas = await fichasVivas(data ?? [])
  const ahora = new Date().toISOString()
  return NextResponse.json((data ?? []).map(f => (vivas.has(f.tablero) ? { ...f, ficha: vivas.get(f.tablero), actualizado: ahora } : f)))
}
