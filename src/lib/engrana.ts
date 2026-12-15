// Tablero de Engrana (/engrana): tipos y cuentas que comparten la API y la página. Sin acceso a la base.
export const EPICA_ENGRANA = '3c828a8a-6d29-48b4-b9a9-2a1ff9ab3d45'
/** Tarea «Dejar listo el ERP en vivo…»: sus subtareas son la lista de «Listo para vivo». */
export const TAREA_VIVO = '35812558-d16c-4b7a-b24d-ef474a68d57f'

export type Semana = { s: string; n: number }
export type UsoApp = { unidad: string; ultima: string | null; nomina?: string | null; semanas: Semana[]; fecha?: string }
export type UsoErp = { fecha: string; ventas: number; productos: number; clientes: number; empleados: number; usuarios: number }
export type Cliente = {
  id: string; nombre: string; negocio: string | null; feature_id: string | null
  app_nombre: string | null; app_url: string | null; erp_url: string | null
  precio: number | null; precio_nota: string | null; dia_pago: number | null; forma_pago: string | null; cobra_desde: string | null
  camino: Record<string, string>; uso_app: UsoApp | null; uso_erp: UsoErp | null; notas: string | null
}
export type Pago = { id: string; cliente_id: string; mes: string; monto: number; pagado_el: string; forma: string | null }
export type Costo = { id: string; nombre: string; monto: number; moneda: 'MXN' | 'USD'; cada: 'mes' | 'anio' }
export type EstadoModulo = 'sin_revisar' | 'detalles' | 'listo'
export type Lugar = 'primero' | 'despues' | 'no' | null
export type Modulo = { slug: string; nombre: string; falta: number | null; estado: EstadoModulo; nota: string | null; revisado_el: string | null; sergio: Lugar; fraustro: Lugar }
export type Decision = { id: string; titulo: string; contexto: string | null; sugerencia: string | null; decision: string | null; decidida_el: string | null; en_boveda: boolean }
export type Platica = { id: string; con: 'sergio' | 'fraustro' | 'otro'; fecha: string; texto: string; en_nota: boolean }
export type Tarea = { id: string; titulo: string; estado: string; prioridad: string | null; plan: string | null; vence: string | null; feature_id: string | null; subtasks: { id?: string; t: string; done: boolean }[] }
export type Frente = { id: string; t: string; estado: string | null }
export type Datos = { hoy: string; clientes: Cliente[]; pagos: Pago[]; costos: Costo[]; modulos: Modulo[]; decisiones: Decision[]; platicas: Platica[]; tareas: Tarea[]; frentes: Frente[] }

export const PASOS: { id: string; t: string }[] = [
  { id: 'app', t: 'Usa la app suelta' },
  { id: 'vio', t: 'Ya vio el ERP contigo' },
  { id: 'vivo', t: 'Su ERP en vivo, listo' },
  { id: 'datos', t: 'Sus datos y su personal, cargados' },
  { id: 'venta', t: 'Primera venta real' },
  { id: 'diario', t: 'Lo usa a diario' },
  { id: 'paga', t: 'Paga cada mes' },   // no se palomea: sale de los pagos
]

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const fecha = (iso?: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  return m ? `${Number(m[3])} ${MESES[Number(m[2]) - 1]}` : ''
}
export const nombreMes = (iso: string) => `${MESES[Number(iso.slice(5, 7)) - 1]} ${iso.slice(2, 4)}`
export const pesos = (n: number) => '$' + new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 }).format(n)
export const sumarMes = (mes: string, n: number) => {
  const d = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1))
  return d.toISOString().slice(0, 10)
}
export const diasEntre = (a: string, b: string) => Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 86400000)

export const abierta = (t: Tarea) => t.estado !== 'Terminada' && t.estado !== 'Archivada'
export const pagoDe = (d: Datos, cliente: string, mes: string) => d.pagos.find(p => p.cliente_id === cliente && p.mes === mes)
/** Al corriente = pagó este mes o el anterior (el de este mes puede no haber vencido). */
export const alCorriente = (d: Datos, c: Cliente) => {
  const mes = d.hoy.slice(0, 7) + '-01'
  return !!(pagoDe(d, c.id, mes) || pagoDe(d, c.id, sumarMes(mes, -1)))
}
export const hechoPaso = (d: Datos, c: Cliente, paso: string) => (paso === 'paga' ? alCorriente(d, c) : !!c.camino[paso])
export const usaErp = (c: Cliente) => !!c.camino.diario

/** Meses sin pagar desde que se empezó a contar, incluido el actual. */
export function mesesSinPagar(d: Datos, c: Cliente): string[] {
  if (!c.cobra_desde) return []
  const fin = d.hoy.slice(0, 7) + '-01', out: string[] = []
  for (let m = c.cobra_desde.slice(0, 7) + '-01'; m <= fin && out.length < 60; m = sumarMes(m, 1)) if (!pagoDe(d, c.id, m)) out.push(m)
  return out
}
export const porCobrar = (d: Datos, c: Cliente) => (c.precio ? mesesSinPagar(d, c).length * c.precio : 0)

const RANGO: Record<string, number> = { alta: 0, media: 1, baja: 2 }
/** Lo que toca: primero lo importante y, dentro de eso, lo agendado más pronto. Sin los frentes en pausa. */
export function loQueToca(d: Datos): Tarea[] {
  const pausa = new Set(d.frentes.filter(f => f.estado === 'en_pausa').map(f => f.id))
  return d.tareas.filter(t => abierta(t) && t.estado !== 'Esperando' && !pausa.has(t.feature_id || ''))
    .sort((a, b) => (RANGO[a.prioridad || ''] ?? 1) - (RANGO[b.prioridad || ''] ?? 1) || (a.plan || '9999').localeCompare(b.plan || '9999'))
}

export type Aviso = { t: string; detalle?: string; href?: string }
export function avisos(d: Datos): Aviso[] {
  const out: Aviso[] = []
  for (const c of d.clientes) {
    const u = c.uso_app, corto = c.id === 'sergio' ? 'Sergio' : 'Fraustro'
    const ult = u ? [u.ultima, u.nomina].filter(Boolean).sort().pop() : null
    if (u && ult && !usaErp(c)) {
      // Con una foto vieja no se puede decir que dejó de usarla: se mide contra el día de la foto.
      const dias = diasEntre(ult, u.fecha || d.hoy)
      if (dias > 10) out.push({ t: `${corto} lleva ${dias} días sin usar ${c.app_nombre}`, detalle: u.nomina ? `Última nómina pagada ahí: ${fecha(u.nomina)}. Última checada: ${fecha(u.ultima)}. Pregúntale si ya la dejó.` : `Último registro: ${fecha(ult)}.`, href: '#clientes' })
    }
    if (!c.precio) out.push({ t: `${corto} no tiene precio acordado`, detalle: c.precio_nota || undefined, href: '#cobro' })
    else if (mesesSinPagar(d, c).length) out.push({ t: `${corto} debe ${pesos(porCobrar(d, c))}`, detalle: `${mesesSinPagar(d, c).length} meses, si cuentan desde ${nombreMes(c.cobra_desde!).slice(0, 3)} de ${c.cobra_desde!.slice(0, 4)}. ${c.forma_pago ? '' : 'Falta acordar cómo paga.'}`.trim(), href: '#cobro' })
  }
  for (const t of loQueToca(d)) if (t.prioridad === 'alta' && !t.plan) out.push({ t: `Sin fecha: ${t.titulo}`, detalle: 'Es de prioridad alta y no está agendada.', href: ligaTarea(t.id) })
  return out
}
export const ligaTarea = (id: string) => `/epicas?e=${EPICA_ENGRANA}&t=${id}`

/** Lo que se ve en el cuadro «Del tablero · Engrana» de la épica (lo pinta FichaTablero). */
export function ficha(d: Datos) {
  const usan = d.clientes.filter(usaErp).length, pagan = d.clientes.filter(c => alCorriente(d, c)).length
  const av = avisos(d), listos = d.modulos.filter(m => m.estado === 'listo').length
  return {
    resumen: `${usan} de ${d.clientes.length} clientes usan el ERP completo y ${pagan} de ${d.clientes.length} pagan. ${listos} de ${d.modulos.length} módulos revisados.`,
    ahora: loQueToca(d).slice(0, 3).map(t => ({ que: t.titulo, cuando: t.plan || undefined })),
    alertas: av.map(a => (a.detalle ? `${a.t}. ${a.detalle}` : a.t)),
    cifras: [{ t: 'Por cobrar', v: d.clientes.reduce((s, c) => s + porCobrar(d, c), 0), u: 'MXN' }, { t: 'Módulos revisados', v: listos, u: `de ${d.modulos.length}` }, { t: 'Decisiones abiertas', v: d.decisiones.filter(x => !x.decision).length, u: '' }],
    semaforo: usan === d.clientes.length && pagan === d.clientes.length ? 'verde' : av.length ? 'amarillo' : 'verde',
  }
}
