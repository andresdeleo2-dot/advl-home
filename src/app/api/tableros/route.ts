import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

// Fichas de los tableros externos conectados a una épica (tabla `tablero_fichas`, sin políticas:
// solo la service key la lee; la llena `tablero_sync()` desde un script de la Mac). Solo lectura.
// Mismo patrón que /api/mapa (el middleware exige sesión para todo /api/*).
export async function GET(req: NextRequest) {
  const epica = req.nextUrl.searchParams.get('epica')
  let q = supabase.from('tablero_fichas').select('tablero, epica_id, nombre, url, ficha, actualizado')
  if (epica) q = q.eq('epica_id', epica)
  const { data, error } = await q
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}
