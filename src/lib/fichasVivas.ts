// Cuadro «Del tablero» de las épicas cuyo tablero ya guarda en la base personal: aquí se arma su resumen
// al momento, con los mismos datos y reglas que usa cada app, así nunca se queda viejo.
// (Eugenia, Nuevo puesto de PM y Engrana mandan su propia ficha a `tablero_fichas`.)
// Solo lectura. Para conectar otro: una fila en `tablero_fichas` y su función en ARMAR.
import { supabase } from './supabase'
import { siguienteDe } from './dia'
import { hoyMX, addDays, daysBetween as diasEntre } from './peso'
import { cargarContenido } from './peso-contenido-server'
import type { Epica, EpicaTask } from './supabase'

type Cifra = { t: string; v: number; u: string }
type Ahora = { que: string; cuando?: string; quien?: string }
export type FichaViva = { vivo: true; resumen: string; ahora: Ahora[]; alertas: string[]; porAclarar?: number; cifras: Cifra[]; semaforo: 'verde' | 'amarillo' | 'rojo' }
type Fila = Record<string, unknown>
type Parte = { resumen: string; cifras: Cifra[]; alertas?: string[]; ahora?: Ahora[]; porAclarar?: number }
type Ctx = { hoy: string; tareas: Fila[] }

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const num = (v: unknown): number | null => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null }
const txt = (v: unknown) => String(v ?? '').trim()
const dia = (v: unknown) => txt(v).slice(0, 10)
const corta = (iso: string) => `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1].slice(0, 3)}`
const pesos = (n: number) => `${n < 0 ? '−' : ''}$${Math.round(Math.abs(n)).toLocaleString('es-MX')}`
const millones = (n: number) => (Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(2)} M` : pesos(n))
const pct = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)} %`
const n_ = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const lista = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`)
/** Atrasada: ya pasó su día de hacerla y no tiene otro por delante (misma regla que saludEpicas de dia.ts). */
const atrasada = (t: Fila, hoy: string) => t.estado !== 'Esperando' && !!dia(t.plan) && dia(t.plan) < hoy && !(Array.isArray(t.day_plans) && (t.day_plans as Fila[]).some(d => dia(d.day) >= hoy))
/** Filas de una consulta; si falla, se dice (la ficha no puede salir con ceros inventados). */
const filas = <T = Fila>(r: { data: unknown; error: { message: string } | null }): T[] => { if (r.error) throw new Error(r.error.message); return (r.data ?? []) as T[] }

// ───────── Inmuebles (inmuebles-dashboard: lib/calculos.ts y Portada.tsx) ─────────
async function inmuebles({ hoy }: Ctx): Promise<Parte> {
  const [i, m, d] = await Promise.all([
    supabase.from('inmuebles').select('id, nombre, valuacion, renta_actual, rentas, ingresos, inquilino, caracteristicas'),
    supabase.from('inmuebles_mercado').select('inmueble_id, fecha, venta, renta').order('fecha', { ascending: false }).order('creado_en', { ascending: false }).limit(400),
    supabase.from('patrimonio_decisiones').select('activo_id, titulo, estado'),
  ])
  const todos = filas(i).map(r => ({ r, c: (r.caracteristicas as Fila) || {} })).filter(x => !x.c.archivado)
  const mercado = filas(m), decisiones = filas(d)
  const medio = (id: unknown, campo: 'venta' | 'renta') => num(((mercado.find(x => x.inmueble_id === id)?.[campo] as Fila) || {}).medio)
  // Los totales son de lo suyo: el depa de su mamá tiene su propia épica.
  const propios = todos.filter(x => x.c.dueno !== 'mama'), esRenta = (c: Fila) => c.uso !== 'vivienda'
  const alertas: string[] = []
  let vale = 0, cobras = 0, aMercado = 0, faltan = 0
  for (const { r, c } of propios) {
    const nombre = txt(decisiones.find(x => x.activo_id === r.id)?.titulo).split(':')[0] || txt(r.nombre)
    const renta = num(r.renta_actual) ?? 0, rentaM = medio(r.id, 'renta')
    vale += medio(r.id, 'venta') ?? num(r.valuacion) ?? 0
    for (const [campo, que] of [['venceContrato', 'vence el contrato'], ['proxAumento', 'toca el aumento de renta'], ['vencePredial', 'vence el predial'], ['venceAgua', 'vence el agua']] as const) {
      const f = dia(c[campo]); if (f && diasEntre(hoy, f) <= 45) alertas.push(`${nombre}: ${que} el ${corta(f)}${f < hoy ? ' (ya pasó)' : ''}`)
    }
    faltan += (num(c.predialAnual) === null ? 1 : 0) + (dia(c.vencePredial) ? 0 : 1)
    if (!esRenta(c)) continue
    if (renta) { cobras += renta; aMercado += rentaM ?? renta }
    const ingresos = (Array.isArray(r.ingresos) ? r.ingresos : []) as Fila[]
    faltan += (dia(c.venceContrato) ? 0 : 1) + (dia(c.proxAumento) ? 0 : 1) + (num(c.mantenimiento) === null ? 1 : 0) + (ingresos.some(x => num(x.year) === Number(hoy.slice(0, 4))) ? 0 : 1)
    if ((r.inquilino as Fila)?.estadoPago === 'debe') alertas.push(`${nombre}: el inquilino debe renta`)
    const rentas = ((Array.isArray(r.rentas) ? r.rentas : []) as Fila[]).map(x => ({ y: num(x.year) ?? 0, v: num(x.value) ?? 0 })).filter(x => x.y > 0).sort((a, b) => a.y - b.y)
    if (rentas.length) {
      const desde = rentas.find(x => x.v === rentas[rentas.length - 1].v)!.y
      if (Number(hoy.slice(0, 4)) - desde >= 2) alertas.push(`${nombre}: la renta no sube desde ${desde}${rentaM && rentaM > renta ? `; está ${pesos(rentaM - renta)} al mes abajo del mercado` : ''}`)
    }
  }
  const ids = new Set(todos.map(x => x.r.id))
  const porDecidir = decisiones.filter(x => ids.has(x.activo_id) && (x.estado === 'pendiente' || x.estado === 'en_curso')).length
  const ultima = dia(mercado[0]?.fecha)
  return {
    resumen: `Tus ${propios.length} inmuebles valen unos ${millones(vale)}${ultima ? ` (búsqueda del ${corta(ultima)})` : ''}. Cobras ${pesos(cobras)} al mes${aMercado > cobras ? `; a precio de mercado serían ${pesos(aMercado)}` : ''}.`,
    cifras: [{ t: 'Lo tuyo vale', v: vale, u: 'MXN' }, { t: 'Cobras al mes', v: cobras, u: 'MXN' }, { t: 'Decisiones por tomar', v: porDecidir, u: '' }],
    alertas, porAclarar: faltan,
  }
}

// ───────── Portafolio (portafolio-dashboard: parsePositions y applyVentas de lib/metrics.ts) ─────────
const clavePos = (f: Fila) => (txt(f.ticker) || txt(f.nombre)).toUpperCase()
const MANUALES: Record<string, string | null> = { CETES: null, NU: 'tasa_nu_anual', DINERO: 'tasa_dinero_anual' }
/** Lo que se captura a mano (CETES, Nu y Dinero) gana intereses desde el último monto anotado, como en la app (lib/devengo.ts):
 *  con su tasa si la tiene y, si no, la de CETES reinvertida cada 28 días. Devuelve por cuánto se multiplica ese monto. */
function intereses(hist: Fila[], tasas: Fila[], cetes: Fila[]) {
  const puntos = cetes.map(c => ({ f: dia(c.fecha), t: num(c.tasa) ?? 0 })).sort((a, b) => a.f.localeCompare(b.f))
  const tasaDe = (clave: string | null) => (clave ? num(tasas.find(x => x.clave === clave)?.valor) : null), respaldo = tasaDe('cetes_anual')
  const tasaEl = (f: string) => (puntos.length && f > puntos[puntos.length - 1].f && respaldo !== null ? respaldo : (puntos.filter(p => p.f <= f).pop() ?? puntos[0])?.t ?? respaldo ?? 0)
  return (f: Fila, valor: number, fecha: string): number => {
    const k = clavePos(f)
    if (!(k in MANUALES) || (num(f.no_acciones) ?? 0) > 0) return 1
    let desde = fecha   // el primer día de la racha con este mismo monto (hist viene del más nuevo al más viejo)
    for (const h of hist) { if (clavePos(h) !== k || dia(h.fecha) > fecha) continue; if (Math.abs((num(h.valor_actual) ?? 0) - valor) >= 0.005) break; desde = dia(h.fecha) }
    const propia = tasaDe(MANUALES[k]), dias = diasEntre(desde, fecha)
    if (propia !== null) return Math.pow(1 + propia / 36000, dias)
    let acum = 1
    for (let i = 0; i < dias; i += 28) acum *= 1 + (tasaEl(addDays(desde, i)) / 100) * (Math.min(28, dias - i) / 360)
    return acum
  }
}
/** Valor y costo de cada fila del día, ya sin lo vendido y con sus intereses. */
function posiciones(dias: Fila[], ventas: Fila[], interes: (f: Fila, valor: number) => number) {
  const porVender = new Map<string, number>()
  for (const v of ventas) { const t = txt(v.ticker).toUpperCase(), n = num(v.no_acciones_vendidas) ?? 0; if (t && n > 0) porVender.set(t, (porVender.get(t) ?? 0) + n) }
  const enHoja = new Set(porVender.keys()), out = new Map<number, { valor: number; costo: number }>()
  for (const f of dias) {
    const d = (f.datos as Fila) || {}, titulos = num(f.no_acciones) ?? 0, precio = num(f.precio_actual), costo = num(f.valor_inicial) ?? num(d['Valor inicial']) ?? 0
    let valor = num(f.valor_actual) ?? 0, escala = 1
    if (!valor) {
      const hoja = num(d['Valor Actual']) ?? num(d['Valor actual'])
      valor = precio && titulos ? precio * titulos : hoja !== null && hoja > 0 ? hoja : costo
    }
    valor *= interes(f, valor)
    const k = [txt(f.ticker) || txt(d['Stock']), txt(f.nombre) || txt(d['Stock1'])].map(x => x.toUpperCase()).find(x => enHoja.has(x))
    if (k && titulos > 0) {
      const vendidos = Math.min(titulos, porVender.get(k) ?? 0)
      porVender.set(k, (porVender.get(k) ?? 0) - vendidos); escala = (titulos - vendidos) / titulos
    } else if (!k) {
      const pv = num(d['Precio de venta']), nv = num(d['No acciones venta'])
      if (pv !== null && nv !== null && nv > 0 && titulos > 0 && nv >= titulos) escala = 0
    }
    if (valor * escala > 0) out.set(Number(f.fila), { valor: valor * escala, costo: costo * escala })
  }
  return out
}
async function portafolio({ hoy }: Ctx): Promise<Parte> {
  const COLS = 'fila, ticker, nombre, no_acciones, precio_actual, valor_actual, valor_inicial, datos'
  const ult = dia(filas(await supabase.from('portafolio_historico').select('fecha').order('fecha', { ascending: false }).limit(1))[0]?.fecha)
  if (!ult) throw new Error('sin datos')
  const [a, b, v, d, m, r, h, s, c] = await Promise.all([
    supabase.from('portafolio_historico').select(COLS).eq('fecha', ult).order('fila').range(0, 999),
    supabase.from('portafolio_historico').select(COLS).eq('fecha', addDays(ult, -7)).order('fila').range(0, 999),
    supabase.from('portafolio_ventas').select('ticker, no_acciones_vendidas').range(0, 999),
    supabase.from('patrimonio_decisiones').select('estado').eq('grupo', 'portafolio').in('estado', ['pendiente', 'en_curso']),
    supabase.from('portafolio_meta').select('clave').eq('scope', 'ticker').lte('revisar_el', hoy),
    supabase.from('decisiones').select('ticker').eq('cerrada', false).lte('revisar_el', hoy),
    supabase.from('portafolio_historico').select('fecha, ticker, nombre, valor_actual').in('ticker', ['CETES', 'Nu', 'NU', 'Dinero', 'DINERO']).gt('valor_actual', 0).order('fecha', { ascending: false }).limit(1000),
    supabase.from('portafolio_supuestos').select('clave, valor'),
    supabase.from('cetes_historico').select('fecha, tasa').order('fecha', { ascending: false }).limit(200),
  ])
  const ventas = filas(v), interes = intereses(filas(h), filas(s), filas(c)), hace7 = addDays(ult, -7)
  const de = posiciones(filas(a), ventas, (f, x) => interes(f, x, ult)), antes = posiciones(filas(b), ventas, (f, x) => interes(f, x, hace7))
  let total = 0, conCosto = 0, costo = 0, x1 = 0, x0 = 0
  for (const [fila, p] of de) {
    total += p.valor
    if (p.costo > 0) { conCosto += p.valor; costo += p.costo }
    const q = antes.get(fila); if (q) { x1 += p.valor; x0 += q.valor }   // solo lo que estaba en los dos días: una compra no es ganancia
  }
  const gana = conCosto - costo, porDecidir = filas(d).length
  const revisar = [...new Set([...filas(m).map(x => txt(x.clave)), ...filas(r).map(x => txt(x.ticker))])].filter(Boolean)
  const alertas: string[] = []
  if (diasEntre(ult, hoy) > 3) alertas.push(`Los precios son del ${corta(ult)}: la hoja no se ha actualizado`)
  if (revisar.length) alertas.push(`Ya toca revisar: ${revisar.slice(0, 8).join(', ')}`)
  return {
    resumen: `Vale ${millones(total)} al ${corta(ult)}. ${gana >= 0 ? 'Llevas ganados' : 'Llevas perdidos'} ${pesos(Math.abs(gana))}${costo ? ` (${pct((gana / costo) * 100)})` : ''} sobre lo que pusiste.${x0 ? ` En 7 días se movió ${pct((x1 / x0 - 1) * 100)}.` : ''}${porDecidir ? ` ${porDecidir === 1 ? 'Falta decidir 1 paso' : `Faltan decidir ${porDecidir} pasos`} del cambio de portafolio.` : ''}`,
    cifras: [{ t: 'Vale hoy', v: total, u: 'MXN' }, { t: gana >= 0 ? 'Ganancia' : 'Pérdida', v: gana, u: 'MXN' }, { t: 'Decisiones por tomar', v: porDecidir, u: '' }],
    alertas,
  }
}

// ───────── Flujo y presupuesto (gastos-dashboard: lib/montos.ts) ─────────
const plano = (s: unknown) => txt(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ')
const PAGO_TARJETA = /^(gracias por su pago|su pago|pago recibido|pago en linea|pago interbancario|pago spei|pago de tarjeta|pago tdc|pago a tarjeta)/
/** Lo que suma al gasto: cargo +, devolución −, el pago de la tarjeta no cuenta. */
function montoGasto(m: Fila): number {
  const n = num(m.Monto) ?? 0
  return n < 0 && (plano(m.Estado) === 'pago' || PAGO_TARJETA.test(plano(m['Descripción'])) || PAGO_TARJETA.test(plano(m['Comercio (nombre oficial)']))) ? 0 : n
}
async function flujo({ hoy }: Ctx): Promise<Parte> {
  const u = filas(await supabase.from('movimientos').select('Año, Mes').not('Año', 'is', null).not('Mes', 'is', null).order('Año', { ascending: false }).order('Mes', { ascending: false }).limit(1))[0]
  if (!u) throw new Error('sin movimientos')
  const k = Number(u['Año']) * 12 + Number(u.Mes) - 1, mesDe = (x: number) => ({ a: Math.floor(x / 12), m: (x % 12) + 1 })
  const leer = async (x: number) => { const { a, m } = mesDe(x); return filas(await supabase.from('movimientos').select('"Monto", "Estado", "Tipo", "Descripción", "Comercio (nombre oficial)"').eq('Año', a).eq('Mes', m).range(0, 999)) }
  const [meses, banco] = await Promise.all([
    Promise.all([leer(k), leer(k - 1), leer(k - 2)]),
    supabase.from('estado_cuenta').select('fecha').not('fecha', 'is', null).neq('cuenta', 'Efectivo').order('fecha', { ascending: false }).limit(1),
  ])
  const tot = meses.map(fs => fs.reduce((s, f) => s + montoGasto(f), 0)), con = tot.filter((_, i) => meses[i].length)
  const rubros = new Map<string, number>()
  for (const f of meses[0]) { const r = txt(f.Tipo) || 'Sin rubro'; rubros.set(r, (rubros.get(r) ?? 0) + montoGasto(f)) }
  const top = [...rubros].sort((a, b) => b[1] - a[1]).slice(0, 2).filter(x => x[1] > 0)
  const nombre = (x: number) => MESES[mesDe(x).m - 1], dif = tot[0] - tot[1]
  const faltan = Number(hoy.slice(0, 4)) * 12 + Number(hoy.slice(5, 7)) - 1 - k   // meses de pago sin subir, contando este
  const alertas: string[] = []
  if (faltan > 0) alertas.push(`Faltan los gastos de las tarjetas desde ${nombre(k + 1)} de ${mesDe(k + 1).a}`)
  const fb = dia(filas(banco)[0]?.fecha)
  if (fb && diasEntre(fb, hoy) > 45) alertas.push(`El último movimiento del banco que subiste es del ${corta(fb)} de ${fb.slice(0, 4)}`)
  return {
    resumen: `En ${nombre(k)} las tarjetas sumaron ${pesos(tot[0])}${meses[1].length ? `, ${pesos(Math.abs(dif))} ${dif >= 0 ? 'más' : 'menos'} que en ${nombre(k - 1)}` : ''}.${top.length ? ` Lo más grande: ${top.map(([r, v]) => `${r} (${pesos(v)})`).join(' y ')}.` : ''}${faltan > 0 ? ' Es el último mes que subiste.' : ''}`,
    cifras: [{ t: `Tarjetas en ${nombre(k)}`, v: tot[0], u: 'MXN' }, { t: `Promedio de ${n_(con.length, 'mes', 'meses')}`, v: con.reduce((s, x) => s + x, 0) / (con.length || 1), u: 'MXN' }, { t: 'Meses sin subir', v: Math.max(0, faltan), u: '' }],
    alertas,
  }
}

// ───────── Salud (/peso) ─────────
async function salud({ hoy }: Ctx): Promise<Parte> {
  const [p, di, cont] = await Promise.all([
    supabase.from('peso_registros').select('fecha, peso, pct_grasa').not('peso', 'is', null).order('fecha', { ascending: false }).limit(1),
    supabase.from('peso_diario').select('fecha').order('fecha', { ascending: false }).limit(1),
    cargarContenido(),
  ])
  const u = filas(p)[0]
  if (!u) throw new Error('sin registros')
  const peso = num(u.peso)!, fecha = dia(u.fecha), hace = diasEntre(fecha, hoy), grasa = num(u.pct_grasa)
  const semanas = cont.contenido.plan.semanas, sig = semanas.find(s => s.fecha >= hoy)
  const metas = semanas.filter(s => /meta/i.test(s.nota || '') && s.fecha >= hoy), meta = metas[0] ?? semanas[semanas.length - 1]
  const alertas: string[] = []
  if (hace > 14) alertas.push(`Llevas ${hace} días sin pesarte`)
  const ud = dia(filas(di)[0]?.fecha)
  if (ud && diasEntre(ud, hoy) > 7) alertas.push(`Lo último que anotaste en tu diario de comida y ejercicio es del ${corta(ud)}`)
  return {
    resumen: `Último peso: ${peso} kg el ${corta(fecha)}${grasa !== null ? `, con ${grasa} % de grasa` : ''}.${meta ? ` Meta: ${metas.length ? metas.map(s => `${s.meta} kg el ${corta(s.fecha)}`).join(' y ') : `${meta.meta} kg`}${peso > meta.meta ? `; te faltan ${(peso - meta.meta).toFixed(1)} kg para la primera` : ''}.` : ''}`,
    cifras: [{ t: 'Último peso', v: peso, u: 'kg' }, ...(meta ? [{ t: 'Meta', v: meta.meta, u: 'kg' }] : []), { t: 'Días sin pesarte', v: hace, u: '' }],
    ahora: sig && fecha < sig.fecha ? [{ que: 'Pesarte en ayunas', cuando: sig.fecha }] : [],
    alertas,
  }
}

// ───────── Casa y familia (mi-vida) ─────────
async function casa({ hoy, tareas }: Ctx): Promise<Parte> {
  const en30 = addDays(hoy, 30)
  const [pe, pl, fe] = await Promise.all([
    supabase.from('personas').select('nombre, apodo, cumple, fallecio').not('cumple', 'is', null).limit(1000),
    supabase.from('planes').select('titulo, fecha, estado').gte('fecha', hoy).lte('fecha', en30).order('fecha'),
    supabase.from('features').select('id, t').in('id', [...new Set(tareas.map(t => txt(t.feature_id)).filter(Boolean))]),
  ])
  const cumples = filas(pe).filter(p => !p.fallecio).map(p => {
    const md = dia(p.cumple).slice(5), a = Number(hoy.slice(0, 4)), f = `${a}-${md}` >= hoy ? `${a}-${md}` : `${a + 1}-${md}`
    return { quien: txt(p.apodo) || txt(p.nombre).split(' ').slice(0, 2).join(' '), f }
  }).filter(c => c.f <= en30).sort((a, b) => a.f.localeCompare(b.f))
  const planes = filas(pl).filter(p => p.estado !== 'cancelado' && p.estado !== 'hecho')
  const nombres = new Map(filas(fe).map(f => [txt(f.id), txt(f.t)])), porFrente = new Map<string, number>()
  for (const t of tareas) { const f = nombres.get(txt(t.feature_id)); if (f) porFrente.set(f, (porFrente.get(f) ?? 0) + 1) }
  const frentes = [...porFrente].sort((a, b) => b[1] - a[1]).slice(0, 3)
  const esperando = tareas.filter(t => t.estado === 'Esperando').length
  return {
    resumen: `${n_(tareas.length, 'pendiente abierto', 'pendientes abiertos')}${frentes.length ? `, sobre todo de ${lista(frentes.map(([f, n]) => `${f} (${n})`))}` : ''}.${esperando ? ` ${esperando} esperando respuesta.` : ''}${cumples.length ? ` Cumpleaños: ${lista(cumples.slice(0, 3).map(c => `${c.quien} el ${corta(c.f)}`))}.` : ''}${planes.length ? ` Próximo plan: ${txt(planes[0].titulo)} el ${corta(dia(planes[0].fecha))}.` : ''}`,
    cifras: [{ t: 'Pendientes', v: tareas.length, u: '' }, { t: 'Atrasados', v: tareas.filter(t => atrasada(t, hoy)).length, u: '' }, { t: 'Cumpleaños en 30 días', v: cumples.length, u: '' }],
  }
}

// ───────── Navidad (navidad-de-velasco). Nunca dice a quién le toca quién. ─────────
async function navidad({ hoy, tareas }: Ctx): Promise<Parte> {
  const [e, p, s] = await Promise.all([
    supabase.from('navidad_evento').select('fecha_hora, llegada, cena, lugar').limit(1),
    supabase.from('navidad_personas').select('deseos, abrio_en'),
    supabase.from('navidad_sorteo').select('creado').limit(1),
  ])
  const ev = filas(e)[0]
  if (!ev) throw new Error('sin evento')
  const gente = filas(p), abrieron = gente.filter(x => x.abrio_en).length, ideas = gente.filter(x => txt(x.deseos)).length
  const fecha = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(txt(ev.fecha_hora))), faltan = diasEntre(hoy, fecha)
  const sinPoner = [['llegada', 'la hora de llegada'], ['cena', 'la hora de la cena']].filter(([c]) => !txt(ev[c]) || /por confirmar/i.test(txt(ev[c]))).map(x => x[1])
  return {
    resumen: `${faltan > 0 ? `${faltan === 1 ? 'Falta 1 día' : `Faltan ${faltan} días`} para la cena (${corta(fecha)}${txt(ev.lugar) ? `, ${txt(ev.lugar)}` : ''})` : faltan === 0 ? 'La cena es hoy' : `La cena fue el ${corta(fecha)}`}. ${filas(s).length ? 'El sorteo del intercambio ya está hecho' : 'Falta hacer el sorteo del intercambio'}; ${abrieron} de ${gente.length} ya abrieron su liga y ${ideas} pusieron ideas de regalo.`,
    cifras: [{ t: 'Días para la cena', v: Math.max(0, faltan), u: '' }, { t: 'Abrieron su liga', v: abrieron, u: `de ${gente.length}` }, { t: 'Pendientes', v: tareas.length, u: '' }],
    alertas: faltan >= 0 && sinPoner.length ? [`En la página falta poner ${sinPoner.join(' y ')}`] : [],
  }
}

const ARMAR: Record<string, (c: Ctx) => Promise<Parte>> = { inmuebles, portafolio, flujo, salud, casa, navidad }

/** Lo que toca: el mismo orden que «Sigue» en las tarjetas de las épicas, 3 a la vista. */
function loQueToca(tareas: Fila[], hoy: string): Ahora[] {
  let quedan = tareas.map(t => ({ id: txt(t.id), t: txt(t.titulo), status: txt(t.estado), due: dia(t.vence), note: '', plan: dia(t.plan) || undefined, priority: (txt(t.prioridad) || undefined) as EpicaTask['priority'], orden: num(t.orden) ?? undefined, responsable: txt(t.responsable) || undefined }) as EpicaTask)
  const out: Ahora[] = []
  while (out.length < 3) {
    const s = siguienteDe({ tasks: quedan } as Epica, hoy)
    if (!s) break
    out.push({ que: s.t, cuando: s.due || s.plan, quien: s.responsable }); quedan = quedan.filter(x => x.id !== s.id)
  }
  return out
}

/** Fichas al momento de los tableros `filasCfg` que se arman aquí; si uno falla, sale su aviso y los demás siguen. */
export async function fichasVivas(cfg: { tablero: string; epica_id: string | null }[]): Promise<Map<string, FichaViva>> {
  const mios = cfg.filter(c => c.epica_id && c.tablero in ARMAR), out = new Map<string, FichaViva>()
  if (!mios.length) return out
  const hoy = hoyMX()
  const t = await supabase.from('tareas').select('id, epica_id, titulo, estado, prioridad, plan, vence, orden, responsable, feature_id, day_plans')
    .in('epica_id', mios.map(c => c.epica_id)).not('estado', 'in', '("Terminada","Archivada")').limit(1000)
  await Promise.all(mios.map(async c => {
    try {
      const tareas = filas(t).filter(x => x.epica_id === c.epica_id), p = await ARMAR[c.tablero]({ hoy, tareas })
      const vencidas = tareas.filter(x => dia(x.vence) && dia(x.vence) < hoy)
      const atras = tareas.filter(x => atrasada(x, hoy)).length
      const alertas = [...vencidas.map(x => `Se venció el ${corta(dia(x.vence))}: ${txt(x.titulo)}`), ...(p.alertas ?? []), ...(atras ? [`${n_(atras, 'tarea atrasada', 'tareas atrasadas')} (ya pasó su día)`] : [])]
      out.set(c.tablero, { vivo: true, resumen: p.resumen, ahora: [...(p.ahora ?? []), ...loQueToca(tareas, hoy)].slice(0, 3), alertas, porAclarar: p.porAclarar, cifras: p.cifras, semaforo: vencidas.length ? 'rojo' : alertas.length ? 'amarillo' : 'verde' })
    } catch (e) {
      console.error(`tableros: no se armó la ficha de ${c.tablero}`, e instanceof Error ? e.message : e)
      out.set(c.tablero, { vivo: true, resumen: 'No se pudo leer este tablero en este momento. Recarga la página para intentarlo otra vez.', ahora: [], alertas: [], cifras: [], semaforo: 'amarillo' })
    }
  }))
  return out
}
