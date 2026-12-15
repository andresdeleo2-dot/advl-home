import { NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { EPICA_ENGRANA, TAREA_VIVO, PASOS, ficha, type Cliente, type Datos } from '@/lib/engrana'

export const dynamic = 'force-dynamic'

// Tablero de Engrana. Service key (tablas sin políticas, ver sql/engrana-01.sql); el middleware exige la sesión de Andrés.
const hoyMx = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date())
const mal = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status })

async function cargar(): Promise<Datos> {
  const [cli, pag, cos, mod, dec, tar, fea, pla] = await Promise.all([
    supabase.from('engrana_clientes').select('*').order('orden'),
    supabase.from('engrana_pagos').select('id, cliente_id, mes, monto, pagado_el, forma').order('mes'),
    supabase.from('engrana_costos').select('id, nombre, monto, moneda, cada').order('created_at'),
    supabase.from('engrana_modulos').select('slug, nombre, falta, estado, nota, revisado_el, sergio, fraustro').order('orden'),
    supabase.from('engrana_decisiones').select('id, titulo, contexto, sugerencia, decision, decidida_el, en_boveda').order('orden').order('created_at'),
    supabase.from('tareas').select('id, titulo, estado, prioridad, plan, vence, feature_id, subtasks').eq('epica_id', EPICA_ENGRANA).order('orden').limit(1000),
    supabase.from('features').select('id, t, estado').eq('epica_id', EPICA_ENGRANA).order('orden'),
    supabase.from('engrana_platicas').select('id, con, fecha, texto, en_nota').eq('oculta', false).order('fecha', { ascending: false }).order('created_at', { ascending: false }).limit(1000),
  ])
  for (const r of [cli, pag, cos, mod, dec, tar, fea, pla]) if (r.error) throw new Error(r.error.message)
  const clientes = await Promise.all((cli.data || []).map(async fila => {
    const { uso_org, ...c } = fila
    if (uso_org) {
      // Si la medición falla, el tablero sale sin ese dato, no en blanco.
      const { data } = await supabase.rpc('engrana_uso_asistencia', { p_org: uso_org })
      c.uso_app = data || null
    }
    return c as Cliente
  }))
  return {
    hoy: hoyMx(), clientes, pagos: pag.data || [], costos: cos.data || [], modulos: mod.data || [], decisiones: dec.data || [], platicas: pla.data || [],
    tareas: (tar.data || []).map(t => ({ ...t, estado: t.estado || 'Por hacer', subtasks: Array.isArray(t.subtasks) ? t.subtasks : [] })), frentes: fea.data || [],
  } as Datos
}

/** Deja al día el cuadro «Del tablero · Engrana» de la épica. Si falla, no tumba la página. */
async function guardarFicha(d: Datos) {
  if (process.env.SOLO_LECTURA === '1') return
  const { error } = await supabase.from('tablero_fichas').update({ ficha: ficha(d), actualizado: new Date().toISOString() }).eq('tablero', 'engrana')
  if (error) console.error('engrana: no se guardó la ficha', error.message)
}

export async function GET() {
  try {
    const d = await cargar()
    await guardarFicha(d)
    return NextResponse.json({ ok: true, data: d })
  } catch (e) { return mal(e instanceof Error ? e.message : String(e), 500) }
}

const texto = (v: unknown, max = 2000) => { const s = typeof v === 'string' ? v.trim().slice(0, max) : ''; return s || null }
const esFecha = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v))
const positivo = (v: unknown) => { const n = Number(v); return v !== '' && v !== null && isFinite(n) && n > 0 && n < 1e8 ? n : null }

export async function POST(req: Request) {
  let b: Record<string, unknown>
  try { b = await req.json() } catch { return mal('Solicitud inválida') }
  const id = String(b.id || '')
  let error: { message: string } | null = null
  switch (b.accion) {
    case 'cliente': {
      const dia = b.dia_pago ? Number(b.dia_pago) : null
      if (dia !== null && !(Number.isInteger(dia) && dia >= 1 && dia <= 31)) return mal('El día de pago va de 1 a 31')
      if (b.precio && !positivo(b.precio)) return mal('El precio no es un número válido')
      if (b.cobra_desde && !esFecha(b.cobra_desde)) return mal('Fecha inválida')
      ;({ error } = await supabase.from('engrana_clientes').update({ precio: b.precio ? positivo(b.precio) : null, dia_pago: dia, forma_pago: texto(b.forma_pago, 80), cobra_desde: b.cobra_desde || null, notas: texto(b.notas), updated_at: new Date().toISOString() }).eq('id', id))
      break
    }
    case 'paso': {
      if (!PASOS.some(p => p.id === b.paso && p.id !== 'paga')) return mal('Paso desconocido')
      const { data, error: e } = await supabase.from('engrana_clientes').select('camino').eq('id', id).single()
      if (e) return mal(e.message, 500)
      const camino = { ...(data.camino || {}) } as Record<string, string>
      if (b.hecho) camino[String(b.paso)] = hoyMx(); else delete camino[String(b.paso)]
      ;({ error } = await supabase.from('engrana_clientes').update({ camino, updated_at: new Date().toISOString() }).eq('id', id))
      break
    }
    case 'pago': {
      const monto = positivo(b.monto)
      if (!monto) return mal('Escribe cuánto pagó')
      if (!esFecha(b.mes) || !b.mes.endsWith('-01') || !esFecha(b.pagado_el)) return mal('Fecha inválida')
      ;({ error } = await supabase.from('engrana_pagos').upsert({ cliente_id: id, mes: b.mes, monto, pagado_el: b.pagado_el, forma: texto(b.forma, 80) }, { onConflict: 'cliente_id,mes' }))
      break
    }
    case 'borrar_pago': ({ error } = await supabase.from('engrana_pagos').delete().eq('id', id)); break
    case 'costo': {
      const monto = positivo(b.monto), nombre = texto(b.nombre, 80)
      if (!nombre || !monto) return mal('Faltan el nombre o el monto')
      ;({ error } = await supabase.from('engrana_costos').insert({ nombre, monto, moneda: b.moneda === 'USD' ? 'USD' : 'MXN', cada: b.cada === 'anio' ? 'anio' : 'mes' }))
      break
    }
    case 'borrar_costo': ({ error } = await supabase.from('engrana_costos').delete().eq('id', id)); break
    case 'modulo_estado':
      if (!['sin_revisar', 'detalles', 'listo'].includes(String(b.estado))) return mal('Estado desconocido')
      ;({ error } = await supabase.rpc('engrana_modulo_estado', { p_slug: id, p_estado: b.estado })); break
    case 'modulo_nota': ({ error } = await supabase.from('engrana_modulos').update({ nota: texto(b.nota) }).eq('slug', id)); break
    case 'modulo_lugar': {
      if (b.cliente !== 'sergio' && b.cliente !== 'fraustro') return mal('Cliente desconocido')
      const lugar = ['primero', 'despues', 'no'].includes(String(b.lugar)) ? b.lugar : null
      ;({ error } = await supabase.from('engrana_modulos').update({ [b.cliente]: lugar }).eq('slug', id)); break
    }
    case 'vivo': ({ error } = await supabase.rpc('engrana_subtarea', { p_tarea: TAREA_VIVO, p_sub: id, p_hecha: !!b.hecho })); break
    case 'decidir': {
      const decision = texto(b.decision)
      ;({ error } = await supabase.from('engrana_decisiones').update({ decision, decidida_el: decision ? hoyMx() : null, en_boveda: false }).eq('id', id)); break
    }
    case 'decision_nueva': {
      const titulo = texto(b.titulo, 200)
      if (!titulo) return mal('Escribe la decisión')
      ;({ error } = await supabase.from('engrana_decisiones').insert({ titulo })); break
    }
    case 'platica': {
      const t = texto(b.texto, 8000)
      if (!t) return mal('Escribe qué hablaron')
      if (!['sergio', 'fraustro', 'otro'].includes(String(b.con)) || !esFecha(b.fecha)) return mal('Falta con quién o cuándo')
      // Un renglón por plática: así cabe en la lista de la nota de Obsidian y engrana-sync.mjs la reconoce.
      ;({ error } = await supabase.from('engrana_platicas').insert({ con: b.con, fecha: b.fecha, texto: t.replace(/\s+/g, ' ') })); break
    }
    // No se borra de verdad: así engrana-sync.mjs sabe que también la quita de la nota.
    case 'quitar_platica': ({ error } = await supabase.from('engrana_platicas').update({ oculta: true }).eq('id', id)); break
    default: return mal('Acción desconocida')
  }
  if (error) return mal(error.message, 500)
  return GET()
}
