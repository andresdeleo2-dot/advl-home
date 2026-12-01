import { NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

/** Historial de una tarea para la sección «Actividad» de su ficha. Lo escribe el trigger de
 *  sql/epicas-26-actividad.sql (alta + cambio por campo). Además devuelve `created_at` (con hora) y
 *  `updated_at` de la tarea: las tareas de antes del trigger no tienen renglón 'creada'.
 *  Si la tabla aún no existe, responde ok con lista vacía (la ficha sigue mostrando comentarios y avance). */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('id') || ''
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ ok: false, error: 'id inválido' }, { status: 400 })
  const [act, tarea] = await Promise.all([
    supabase.from('tareas_actividad').select('id,at,tipo,campo,antes,despues,veces').eq('tarea_id', id).order('at', { ascending: false }).limit(400),
    supabase.from('tareas').select('created_at,updated_at').eq('id', id).maybeSingle(),
  ])
  return NextResponse.json({
    ok: true,
    eventos: act.error ? [] : act.data || [],
    sinTabla: !!act.error,
    createdAt: tarea.data?.created_at || null,
    updatedAt: tarea.data?.updated_at || null,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
