'use client'

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import SiteHeader from '@/components/SiteHeader'
import { useAbierta, BotonPlegar } from '@/components/epicas/plegar'
import { notaUrl } from '@/lib/boveda'
import NOTAS from '@/lib/engrana-notas.json'
import Tareas from './Tareas'
import {
  PASOS, TAREA_VIVO, abierta, alCorriente, avisos, diasEntre, fecha, hechoPaso, ligaTarea, loQueToca, mesesSinPagar, nombreMes, pagoDe, pesos, porCobrar, sumarMes, usaErp,
  type Cliente, type Datos, type Decision, type EstadoModulo, type Lugar, type Modulo, type Platica, type Tarea, type UsoApp,
} from '@/lib/engrana'
import './engrana.css'

type Mandar = (body: Record<string, unknown>) => Promise<boolean>
type Versiones = Record<string, Record<string, string | null>>

const corto = (c: Cliente) => (c.id === 'sergio' ? 'Sergio' : 'Fraustro')

export default function EngranaClient() {
  const [d, setD] = useState<Datos | null>(null)
  const [err, setErr] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [versiones, setVersiones] = useState<Versiones | null>(null)

  const cargar = useCallback(async () => {
    const r = await fetch('/api/engrana', { cache: 'no-store' }).then(x => x.json()).catch(() => null)
    if (r?.ok) { setD(r.data); setErr('') } else setErr(r?.error || 'No se pudo cargar. Revisa tu conexión.')
  }, [])
  useEffect(() => {
    cargar()
    fetch('/api/engrana/versiones').then(x => x.json()).then(j => { if (j?.ok) setVersiones(j.data) }).catch(() => {})
    // Al volver de Épicas a esta pestaña, las tareas salen al día.
    const ver = () => { if (document.visibilityState === 'visible') cargar() }
    document.addEventListener('visibilitychange', ver)
    return () => document.removeEventListener('visibilitychange', ver)
  }, [cargar])

  const mandar: Mandar = async body => {
    setGuardando(true)
    const r = await fetch('/api/engrana', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(x => x.json()).catch(() => null)
    setGuardando(false)
    if (r?.ok) { setD(r.data); setErr(''); return true }
    setErr(r?.error || 'No se guardó el cambio. Revisa tu conexión.')
    return false
  }

  return (
    <>
      <SiteHeader title="Engrana" subtitle="Tablero de la épica" seccion="epicas" />
      <main className="eng" aria-busy={guardando}>
        {err && <div className="eng-error" role="alert">{err} <button type="button" onClick={cargar}>Reintentar</button></div>}
        {!d ? (!err && <p className="eng-nota">Cargando…</p>) : <Pestanas d={d} mandar={mandar} versiones={versiones} recargar={cargar} />}
      </main>
    </>
  )
}

type Vista = 'resumen' | 'tareas' | 'obsidian'
/** La pestaña va en el # de la dirección: se puede guardar la liga y «Atrás» regresa a la anterior. */
const vistaDe = (h: string): Vista => (h === '#tareas' ? 'tareas' : h === '#obsidian' || h === '#decisiones' || h === '#platicas' ? 'obsidian' : 'resumen')

function Pestanas({ d, mandar, versiones, recargar }: { d: Datos; mandar: Mandar; versiones: Versiones | null; recargar: () => void }) {
  const [vista, setVista] = useState<Vista>('resumen')
  const [abrir, setAbrir] = useState<string | null>(null)
  const [frente, setFrente] = useState<string | null>(null)
  useEffect(() => {
    const leer = () => setVista(vistaDe(window.location.hash))
    leer()
    window.addEventListener('hashchange', leer)
    return () => window.removeEventListener('hashchange', leer)
  }, [])
  const ir = (v: Vista) => { window.location.hash = v; window.scrollTo({ top: 0 }) }
  const abrirTarea = (id: string) => { setAbrir(id); ir('tareas') }
  const abierto = useCallback(() => setAbrir(null), [])
  const decidir = d.decisiones.filter(x => !x.decision).length
  return (
    <>
      <nav className="eng-tabs" aria-label="Partes del tablero">
        {([['resumen', 'Resumen', 0], ['tareas', 'Tareas', d.tareas.filter(abierta).length], ['obsidian', 'Obsidian', 0]] as const).map(([v, t, n]) => (
          <a key={v} href={`#${v}`} aria-current={vista === v ? 'page' : undefined} onClick={() => { if (v === 'tareas') setFrente(null) }}>{t}{n > 0 && <span>{n}</span>}</a>
        ))}
      </nav>
      {vista === 'resumen' && <Tablero d={d} mandar={mandar} versiones={versiones} abrirTarea={abrirTarea} verFrente={id => { setFrente(id); ir('tareas') }} decidir={decidir} />}
      {vista === 'tareas' && <Tareas abrir={abrir} frente={frente} onAbierta={abierto} onCambio={recargar} />}
      {vista === 'obsidian' && <Boveda d={d} mandar={mandar} />}
    </>
  )
}

function Tablero({ d, mandar, versiones, abrirTarea, verFrente, decidir }: { d: Datos; mandar: Mandar; versiones: Versiones | null; abrirTarea: (id: string) => void; verFrente: (id: string) => void; decidir: number }) {
  const total = d.clientes.length
  const usan = d.clientes.filter(usaErp).length, pagan = d.clientes.filter(c => alCorriente(d, c)).length
  const deben = d.clientes.reduce((s, c) => s + porCobrar(d, c), 0)
  const listos = d.modulos.filter(m => m.estado === 'listo').length
  const av = avisos(d), toca = loQueToca(d)
  return (
    <>
      <section className="eng-meta">
        <p className="serif">Esta épica termina cuando Sergio y Fraustro usen el ERP completo y paguen cada mes.</p>
        <div className="eng-cifras">
          <Cifra v={`${usan} de ${total}`} t="usan el ERP completo" />
          <Cifra v={`${pagan} de ${total}`} t="pagan cada mes" />
          <Cifra v={pesos(deben)} t="por cobrar" />
          <Cifra v={`${listos} de ${d.modulos.length}`} t="módulos revisados" />
        </div>
      </section>

      <div className="eng-dos">
        <Seccion id="ahora" titulo="Lo que toca ahora">
          {toca.slice(0, 3).map((t, i) => <FilaTarea key={t.id} t={t} hoy={d.hoy} n={i + 1} abrir={abrirTarea} />)}
          {toca.length > 3 && <Mas texto={`Ver las otras ${toca.length - 3}`}>{toca.slice(3).map(t => <FilaTarea key={t.id} t={t} hoy={d.hoy} abrir={abrirTarea} />)}</Mas>}
        </Seccion>
        <Seccion id="avisos" titulo="Ojo con esto" cuenta={av.length + (decidir ? 1 : 0)}>
          {av.length === 0 && !decidir && <p className="eng-nota">Nada por ahora.</p>}
          {av.map(a => (
            <div key={a.t} className="eng-aviso">
              {a.href?.startsWith('/') ? <Link href={a.href}>{a.t}</Link> : a.href ? <a href={a.href}>{a.t}</a> : <b>{a.t}</b>}
              {a.detalle && <span>{a.detalle}</span>}
            </div>
          ))}
          {decidir > 0 && <div className="eng-aviso"><a href="#decisiones">{decidir} decisiones por tomar</a><span>Casi todas traen una sugerencia.</span></div>}
        </Seccion>
      </div>

      <Frentes d={d} ver={verFrente} />
      <Seccion id="clientes" titulo="Los dos clientes">
        <div className="eng-dos">{d.clientes.map(c => <TarjetaCliente key={c.id} c={c} d={d} mandar={mandar} />)}</div>
      </Seccion>

      <Cobro d={d} mandar={mandar} />
      <Vivo d={d} mandar={mandar} />
      <Modulos d={d} mandar={mandar} versiones={versiones} />
    </>
  )
}

/* ─── Piezas ─────────────────────────────────────────────── */

function Seccion({ id, titulo, cuenta, children, inicial = true }: { id: string; titulo: string; cuenta?: string | number; children: ReactNode; inicial?: boolean }) {
  const [ab, alternar] = useAbierta(`engrana.${id}.v1`, inicial)
  return (
    <section className="eng-sec" id={id}>
      <header>
        <h2>{titulo}</h2>
        {cuenta !== undefined && <span className="eng-cuenta">{cuenta}</span>}
        <span style={{ flex: 1 }} />
        <BotonPlegar abierta={ab} onClick={() => alternar()} nombre={titulo} controla={`${id}-c`} />
      </header>
      <div id={`${id}-c`} hidden={!ab}>{children}</div>
    </section>
  )
}

const Cifra = ({ v, t }: { v: string; t: string }) => <div><b>{v}</b><span>{t}</span></div>

function Mas({ texto, children }: { texto: string; children: ReactNode }) {
  const [ver, setVer] = useState(false)
  return <>{ver && children}<button type="button" className="eng-liga" aria-expanded={ver} onClick={() => setVer(v => !v)}>{ver ? 'Ver menos' : texto}</button></>
}

function FilaTarea({ t, hoy, n, abrir }: { t: Tarea; hoy: string; n?: number; abrir: (id: string) => void }) {
  const atras = t.plan && t.plan < hoy
  const hechas = t.subtasks.filter(s => s.done).length
  return (
    <button type="button" onClick={() => abrir(t.id)} className="eng-tarea">
      {n && <i>{n}</i>}
      <span className="eng-tarea-t">{t.titulo}{t.subtasks.length > 0 && <small>{hechas} de {t.subtasks.length} pasos</small>}</span>
      <span className={atras ? 'eng-cuando is-atras' : 'eng-cuando'}>{t.plan === hoy ? 'hoy' : t.plan ? (atras ? `era el ${fecha(t.plan)}` : fecha(t.plan)) : 'sin fecha'}</span>
    </button>
  )
}

/* ─── Clientes ───────────────────────────────────────────── */

function TarjetaCliente({ c, d, mandar }: { c: Cliente; d: Datos; mandar: Mandar }) {
  const hechos = PASOS.filter(p => hechoPaso(d, c, p.id)).length
  const sigue = PASOS.find(p => !hechoPaso(d, c, p.id))
  const e = c.uso_erp
  return (
    <article className="eng-cliente">
      <div className="eng-cliente-h">
        <div><h3>{c.nombre}</h3><span>{c.negocio}</span></div>
        <div className="eng-botones">
          {c.app_url && <a href={c.app_url} target="_blank" rel="noopener">{c.app_nombre} ↗</a>}
          {c.erp_url && <a href={c.erp_url} target="_blank" rel="noopener">Su ERP ↗</a>}
        </div>
      </div>

      <h4>Su camino <small>{hechos} de {PASOS.length}{sigue ? ` · sigue: ` : ''}</small></h4>
      <ol className="eng-camino">
        {PASOS.map(p => {
          const si = hechoPaso(d, c, p.id)
          return (
            <li key={p.id} className={si ? 'is-si' : sigue?.id === p.id ? 'is-sigue' : ''}>
              <label>
                <input type="checkbox" checked={si} disabled={p.id === 'paga'} onChange={ev => mandar({ accion: 'paso', id: c.id, paso: p.id, hecho: ev.target.checked })} />
                <span>{p.t}</span>
                {p.id === 'paga' ? <small>sale de Cobro</small> : c.camino[p.id] && <small>{fecha(c.camino[p.id])}</small>}
              </label>
            </li>
          )
        })}
      </ol>

      {c.uso_app && <Uso u={c.uso_app} app={c.app_nombre || ''} hoy={d.hoy} />}

      {e && (
        <>
          <h4>Dentro de su ERP <small>al {fecha(e.fecha)}</small></h4>
          <dl className="eng-erp">
            {([['Ventas', e.ventas], ['Productos', e.productos], ['Clientes', e.clientes], ['Empleados', e.empleados], ['Usuarios', e.usuarios]] as const).map(([t, v]) => (
              <div key={t} className={v ? '' : 'is-cero'}><dt>{t}</dt><dd>{v.toLocaleString('es-MX')}</dd></div>
            ))}
          </dl>
        </>
      )}
    </article>
  )
}

/** Barras por semana (una sola serie): alto = registros de esa semana. El número sale al pasar el cursor o enfocar. */
function Uso({ u, app, hoy }: { u: UsoApp; app: string; hoy: string }) {
  const [i, setI] = useState<number | null>(null)
  const max = Math.max(1, ...u.semanas.map(s => s.n))
  const ult = [u.ultima, u.nomina].filter(Boolean).sort().pop() as string | undefined
  const sel = i === null ? null : u.semanas[i]
  return (
    <>
      <h4>Uso de {app} <small>{u.unidad} por semana</small></h4>
      <div className="eng-barras" onMouseLeave={() => setI(null)}>
        {u.semanas.map((s, k) => (
          <button type="button" key={s.s} aria-label={`Semana del ${fecha(s.s)}: ${s.n} ${u.unidad}`} onMouseEnter={() => setI(k)} onFocus={() => setI(k)} onBlur={() => setI(null)} onClick={() => setI(k)}>
            <span style={{ height: s.n ? `${Math.max(4, (s.n / max) * 100)}%` : 0 }} className={i === k ? 'is-sel' : ''} />
          </button>
        ))}
      </div>
      <div className="eng-eje"><span>{fecha(u.semanas[0]?.s)}</span><span aria-live="polite">{sel ? `Semana del ${fecha(sel.s)}: ${sel.n}` : `máximo ${max}`}</span><span>{fecha(u.semanas[u.semanas.length - 1]?.s)}</span></div>
      <p className="eng-nota">
        {ult && <>Última vez: <b>{fecha(ult)}</b>{u.nomina === ult ? ' (nómina pagada)' : ''}, hace {diasEntre(ult, hoy)} días. </>}
        {u.fecha && u.fecha !== hoy && <>Medido el {fecha(u.fecha)}.</>}
      </p>
    </>
  )
}

/* ─── Cobro ──────────────────────────────────────────────── */

function Cobro({ d, mandar }: { d: Datos; mandar: Mandar }) {
  const mesHoy = d.hoy.slice(0, 7) + '-01'
  const meses = [-3, -2, -1, 0, 1, 2].map(n => sumarMes(mesHoy, n))
  const [celda, setCelda] = useState<{ c: string; mes: string } | null>(null)
  const [editar, setEditar] = useState<string | null>(null)
  const cobrado = d.pagos.reduce((s, p) => s + Number(p.monto), 0)
  const sel = celda && d.clientes.find(c => c.id === celda.c)
  const enEdicion = d.clientes.find(c => c.id === editar)
  const alMes = (m: 'MXN' | 'USD') => d.costos.filter(c => c.moneda === m).reduce((s, c) => s + Number(c.monto) / (c.cada === 'anio' ? 12 : 1), 0)
  return (
    <Seccion id="cobro" titulo="Cobro" cuenta={`${pesos(cobrado)} cobrados en total`}>
      <div className="eng-scroll">
        <table className="eng-tabla eng-cobro">
          <thead><tr><th>Cliente</th><th>Acuerdo</th>{meses.map(m => <th key={m} className={m === mesHoy ? 'is-hoy' : ''}>{nombreMes(m)}</th>)}</tr></thead>
          <tbody>
            {d.clientes.map(c => {
              const debe = new Set(mesesSinPagar(d, c))
              return (
                <tr key={c.id}>
                  <th scope="row">{corto(c)}</th>
                  <td>
                    <b>{c.precio ? `${pesos(c.precio)} al mes` : 'Sin precio'}</b>
                    <small>{c.precio && c.forma_pago ? `${c.forma_pago}${c.dia_pago ? `, día ${c.dia_pago}` : ''}` : c.precio_nota}</small>
                    <button type="button" className="eng-liga" onClick={() => { setEditar(editar === c.id ? null : c.id); setCelda(null) }}>Cambiar</button>
                  </td>
                  {meses.map(m => {
                    const p = pagoDe(d, c.id, m)
                    const on = celda?.c === c.id && celda.mes === m
                    return (
                      <td key={m} data-l={nombreMes(m)}>
                        <button type="button" aria-pressed={on} className={`eng-mes ${p ? 'is-pago' : debe.has(m) ? 'is-debe' : ''}`} onClick={() => { setCelda(on ? null : { c: c.id, mes: m }); setEditar(null) }}>
                          {p ? `✓ ${pesos(Number(p.monto))}` : debe.has(m) ? 'Falta' : '＋'}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {celda && sel && <FormaPago key={celda.c + celda.mes} d={d} c={sel} mes={celda.mes} mandar={mandar} cerrar={() => setCelda(null)} />}
      {enEdicion && <FormaAcuerdo key={enEdicion.id} c={enEdicion} mandar={mandar} cerrar={() => setEditar(null)} />}
      <p className="eng-nota">Toca un mes para anotar el pago. «Falta» cuenta desde el primer mes que pusiste en el acuerdo.</p>

      <h4>Lo que cuesta tenerlo prendido <small>{[alMes('MXN') && `${pesos(alMes('MXN'))} MXN`, alMes('USD') && `${alMes('USD').toFixed(0)} USD`].filter(Boolean).join(' + ') || 'sin capturar'}{d.costos.length ? ' al mes' : ''}</small></h4>
      {d.costos.map(c => (
        <div key={c.id} className="eng-costo">
          <span>{c.nombre}</span><b>{pesos(Number(c.monto))} {c.moneda} {c.cada === 'anio' ? 'al año' : 'al mes'}</b>
          <button type="button" className="eng-liga" aria-label={`Quitar ${c.nombre}`} onClick={() => { if (window.confirm(`¿Quitar «${c.nombre}» de los costos?`)) mandar({ accion: 'borrar_costo', id: c.id }) }}>Quitar</button>
        </div>
      ))}
      <FormaCosto mandar={mandar} />
    </Seccion>
  )
}

function FormaPago({ d, c, mes, mandar, cerrar }: { d: Datos; c: Cliente; mes: string; mandar: Mandar; cerrar: () => void }) {
  const p = pagoDe(d, c.id, mes)
  const [monto, setMonto] = useState(String(p?.monto ?? c.precio ?? ''))
  const [dia, setDia] = useState(p?.pagado_el ?? d.hoy)
  const [forma, setForma] = useState(p?.forma ?? c.forma_pago ?? '')
  return (
    <form className="eng-forma" onSubmit={async e => { e.preventDefault(); if (await mandar({ accion: 'pago', id: c.id, mes, monto, pagado_el: dia, forma })) cerrar() }}>
      <b>{corto(c)}, {nombreMes(mes)}</b>
      <label>Cuánto<input inputMode="decimal" value={monto} onChange={e => setMonto(e.target.value)} required autoFocus /></label>
      <label>Qué día<input type="date" value={dia} onChange={e => setDia(e.target.value)} required /></label>
      <label>Cómo<input value={forma} onChange={e => setForma(e.target.value)} placeholder="Transferencia" /></label>
      <button className="eng-btn">{p ? 'Guardar' : 'Anotar pago'}</button>
      {p && <button type="button" className="eng-liga" onClick={async () => { if (window.confirm('¿Borrar este pago?') && await mandar({ accion: 'borrar_pago', id: p.id })) cerrar() }}>Borrar</button>}
      <button type="button" className="eng-liga" onClick={cerrar}>Cancelar</button>
    </form>
  )
}

function FormaAcuerdo({ c, mandar, cerrar }: { c: Cliente; mandar: Mandar; cerrar: () => void }) {
  const [v, setV] = useState({ precio: String(c.precio ?? ''), dia_pago: String(c.dia_pago ?? ''), forma_pago: c.forma_pago ?? '', desde: (c.cobra_desde ?? '').slice(0, 7) })
  const campo = (k: keyof typeof v) => ({ value: v[k], onChange: (e: { target: { value: string } }) => setV(x => ({ ...x, [k]: e.target.value })) })
  return (
    <form className="eng-forma" onSubmit={async e => { e.preventDefault(); if (await mandar({ accion: 'cliente', id: c.id, precio: v.precio, dia_pago: v.dia_pago, forma_pago: v.forma_pago, cobra_desde: v.desde ? `${v.desde}-01` : null, notas: c.notas })) cerrar() }}>
      <b>Acuerdo con {corto(c)}</b>
      <label>Al mes<input inputMode="decimal" {...campo('precio')} autoFocus /></label>
      <label>Día de pago<input type="number" min={1} max={31} {...campo('dia_pago')} /></label>
      <label>Cómo paga<input placeholder="Transferencia" {...campo('forma_pago')} /></label>
      <label>Cuenta desde<input type="month" {...campo('desde')} /></label>
      <button className="eng-btn">Guardar</button>
      <button type="button" className="eng-liga" onClick={cerrar}>Cancelar</button>
    </form>
  )
}

function FormaCosto({ mandar }: { mandar: Mandar }) {
  const vacio = { nombre: '', monto: '', moneda: 'USD', cada: 'mes' }
  const [ver, setVer] = useState(false)
  const [v, setV] = useState(vacio)
  if (!ver) return <button type="button" className="eng-liga" onClick={() => setVer(true)}>＋ Agregar un costo</button>
  return (
    <form className="eng-forma" onSubmit={async e => { e.preventDefault(); if (await mandar({ accion: 'costo', ...v })) { setV(vacio); setVer(false) } }}>
      <label>Qué<input value={v.nombre} onChange={e => setV({ ...v, nombre: e.target.value })} placeholder="Supabase, Vercel…" required autoFocus /></label>
      <label>Cuánto<input inputMode="decimal" value={v.monto} onChange={e => setV({ ...v, monto: e.target.value })} required /></label>
      <label>Moneda<select value={v.moneda} onChange={e => setV({ ...v, moneda: e.target.value })}><option value="USD">Dólares</option><option value="MXN">Pesos</option></select></label>
      <label>Cada<select value={v.cada} onChange={e => setV({ ...v, cada: e.target.value })}><option value="mes">Mes</option><option value="anio">Año</option></select></label>
      <button className="eng-btn">Agregar</button>
      <button type="button" className="eng-liga" onClick={() => setVer(false)}>Cancelar</button>
    </form>
  )
}

/* ─── Listo para vivo ────────────────────────────────────── */

function Vivo({ d, mandar }: { d: Datos; mandar: Mandar }) {
  const t = d.tareas.find(x => x.id === TAREA_VIVO)
  if (!t || !abierta(t)) return null
  return (
    <Seccion id="vivo" titulo="Para que el ERP en vivo quede listo" cuenta={`${t.subtasks.filter(s => s.done).length} de ${t.subtasks.length}`}>
      {t.subtasks.map((s, i) => (
        <label key={s.id || i} className={s.done ? 'eng-check is-si' : 'eng-check'}>
          <input type="checkbox" checked={!!s.done} disabled={!s.id} onChange={e => mandar({ accion: 'vivo', id: s.id, hecho: e.target.checked })} /><span>{s.t}</span>
        </label>
      ))}
      <p className="eng-nota">Son los pasos de <Link href={ligaTarea(t.id)}>tu tarea en Épicas</Link>: si palomeas aquí, se palomea allá.</p>
    </Seccion>
  )
}

/* ─── Módulos ────────────────────────────────────────────── */

const ESTADOS: { id: EstadoModulo; t: string }[] = [{ id: 'sin_revisar', t: 'Sin revisar' }, { id: 'detalles', t: 'Con detalles' }, { id: 'listo', t: 'Listo' }]
const LUGARES: { id: string; t: string }[] = [{ id: '', t: 'Por decidir' }, { id: 'primero', t: 'Primero' }, { id: 'despues', t: 'Después' }, { id: 'no', t: 'No lo usa' }]

function Modulos({ d, mandar, versiones }: { d: Datos; mandar: Mandar; versiones: Versiones | null }) {
  const [filtro, setFiltro] = useState<'todos' | EstadoModulo>('todos')
  const lista = d.modulos.filter(m => filtro === 'todos' || m.estado === filtro)
  const atras = versiones ? d.modulos.filter(m => { const v = versiones[m.slug]; return v?.stage && [v.vivo, v.decoluz].some(x => x && x !== v.stage) }) : []
  return (
    <Seccion id="modulos" titulo="Los 20 módulos" inicial={false} cuenta={`${d.modulos.filter(m => m.estado === 'listo').length} revisados`}>
      {atras.length > 0 && <p className="eng-nota"><b>Falta pasar a vivo:</b> {atras.map(m => m.nombre).join(', ')}.</p>}
      <div className="eng-filtros" role="group" aria-label="Filtrar módulos">
        {[{ id: 'todos' as const, t: 'Todos' }, ...ESTADOS].map(e => (
          <button type="button" key={e.id} aria-pressed={filtro === e.id} onClick={() => setFiltro(e.id)}>{e.t} {e.id === 'todos' ? d.modulos.length : d.modulos.filter(m => m.estado === e.id).length}</button>
        ))}
      </div>
      {lista.length === 0 && <p className="eng-nota">Ninguno.</p>}
      {lista.length > 0 && (
        <div className="eng-scroll">
          <table className="eng-tabla eng-mods">
            <thead><tr><th>Módulo</th><th>Tu revisión</th><th>Sergio</th><th>Fraustro</th><th>Versión</th><th>Nota</th></tr></thead>
            <tbody>{lista.map(m => <FilaModulo key={m.slug} m={m} v={versiones?.[m.slug]} mandar={mandar} />)}</tbody>
          </table>
        </div>
      )}
    </Seccion>
  )
}

function FilaModulo({ m, v, mandar }: { m: Modulo; v?: Record<string, string | null>; mandar: Mandar }) {
  const [nota, setNota] = useState(m.nota ?? '')
  const igual = v && v.stage === v.vivo && v.stage === v.decoluz
  const lugar = (cliente: 'sergio' | 'fraustro', quien: string, val: Lugar) => (
    <select aria-label={`${m.nombre} para ${quien}`} value={val ?? ''} className={val ? '' : 'is-vacio'} onChange={e => mandar({ accion: 'modulo_lugar', id: m.slug, cliente, lugar: e.target.value })}>
      {LUGARES.map(l => <option key={l.id} value={l.id}>{l.t}</option>)}
    </select>
  )
  return (
    <tr>
      <th scope="row"><a href={`https://erp-stage-${m.slug}.vercel.app`} target="_blank" rel="noopener" title="Abrir en Pruebas">{m.nombre}</a>{!!m.falta && <small>{m.falta} pendientes anotados</small>}</th>
      <td data-l="Tu revisión">
        <select aria-label={`Revisión de ${m.nombre}`} value={m.estado} className={`is-${m.estado}`} onChange={e => mandar({ accion: 'modulo_estado', id: m.slug, estado: e.target.value })}>
          {ESTADOS.map(e => <option key={e.id} value={e.id}>{e.t}</option>)}
        </select>
        {m.revisado_el && <small>{fecha(m.revisado_el)}</small>}
      </td>
      <td data-l="Sergio">{lugar('sergio', 'Sergio', m.sergio)}</td>
      <td data-l="Fraustro">{lugar('fraustro', 'Fraustro', m.fraustro)}</td>
      <td className="eng-ver" data-l="Versión">{!v ? '…' : igual ? (v.stage ?? '—') : <>Pruebas {v.stage ?? '—'}<small>Ferrekasa {v.vivo ?? '—'} · Decoluz {v.decoluz ?? '—'}</small></>}</td>
      <td><input aria-label={`Nota de ${m.nombre}`} value={nota} placeholder="Qué viste" onChange={e => setNota(e.target.value)} onBlur={() => { if (nota.trim() !== (m.nota ?? '')) mandar({ accion: 'modulo_nota', id: m.slug, nota }) }} /></td>
    </tr>
  )
}

/* ─── Decisiones y avance por frente ───────────────────────────────── */

function Decisiones({ d, mandar }: { d: Datos; mandar: Mandar }) {
  const abiertas = d.decisiones.filter(x => !x.decision), cerradas = d.decisiones.filter(x => x.decision)
  const [nueva, setNueva] = useState('')
  return (
    <Seccion id="decisiones" titulo="Decisiones por tomar" cuenta={abiertas.length}>
      <div className="eng-decs">{abiertas.map(x => <FilaDecision key={x.id} x={x} mandar={mandar} />)}</div>
      <form className="eng-forma" onSubmit={async e => { e.preventDefault(); if (nueva.trim() && await mandar({ accion: 'decision_nueva', titulo: nueva })) setNueva('') }}>
        <label style={{ flex: 1 } as CSSProperties}>Otra decisión<input value={nueva} onChange={e => setNueva(e.target.value)} /></label>
        <button className="eng-btn" disabled={!nueva.trim()}>Agregar</button>
      </form>
      {cerradas.length > 0 && <Mas texto={`Ver las ${cerradas.length} ya decididas`}>{cerradas.map(x => (
        <div key={x.id} className="eng-dec is-si"><b>{x.titulo}</b><p>{x.decision} <small>{fecha(x.decidida_el)}</small></p>
          <button type="button" className="eng-liga" onClick={() => mandar({ accion: 'decidir', id: x.id, decision: '' })}>Volver a abrir</button></div>
      ))}</Mas>}
    </Seccion>
  )
}

function FilaDecision({ x, mandar }: { x: Decision; mandar: Mandar }) {
  const [ver, setVer] = useState(false)
  const [txt, setTxt] = useState('')
  return (
    <div className="eng-dec">
      <b>{x.titulo}</b>
      {x.contexto && <p>{x.contexto}</p>}
      {x.sugerencia && <p className="eng-sug"><span>Claude sugiere:</span> {x.sugerencia}</p>}
      {ver ? (
        <form className="eng-forma" onSubmit={e => { e.preventDefault(); if (txt.trim()) mandar({ accion: 'decidir', id: x.id, decision: txt }) }}>
          <label style={{ flex: 1 } as CSSProperties}>Qué decides<input value={txt} onChange={e => setTxt(e.target.value)} autoFocus /></label>
          <button className="eng-btn" disabled={!txt.trim()}>Guardar</button>
          <button type="button" className="eng-liga" onClick={() => setVer(false)}>Cancelar</button>
        </form>
      ) : (
        <div className="eng-botones">
          {x.sugerencia && <button type="button" onClick={() => mandar({ accion: 'decidir', id: x.id, decision: x.sugerencia })}>Hacer lo sugerido</button>}
          <button type="button" onClick={() => setVer(true)}>Decidir otra cosa</button>
        </div>
      )}
    </div>
  )
}

/** Cuánto falta por frente. El detalle vive en la pestaña Tareas. */
function Frentes({ d, ver }: { d: Datos; ver: (id: string) => void }) {
  const grupos = [...d.frentes, { id: '', t: 'Sin frente', estado: null }].map(f => {
    const ts = d.tareas.filter(t => (t.feature_id || '') === f.id && t.estado !== 'Archivada'), ab = ts.filter(abierta)
    return { ...f, total: ts.length, ab: ab.length, curso: ab.filter(t => t.estado === 'En curso').length }
  }).filter(g => (g.id ? g.total : g.ab) > 0)
  return (
    <Seccion id="frentes" titulo="Avance por frente">
      {grupos.map(g => (
        <button type="button" key={g.id || 'sin'} className="eng-frente" onClick={() => ver(g.id)}>
          <b>{g.t}{g.estado === 'en_pausa' && <em>en pausa</em>}</b>
          <i aria-hidden="true"><span style={{ width: `${Math.round(((g.total - g.ab) / g.total) * 100)}%` }} /></i>
          <small>{g.total - g.ab} de {g.total} hechas{g.curso > 0 && ` · ${g.curso} en curso`}</small>
        </button>
      ))}
    </Seccion>
  )
}

/* ─── Obsidian: decisiones, pláticas y notas ─────────────── */

const NOTA_TABLERO = '03-proyectos/engrana/engrana-tablero'
const CON: { id: Platica['con']; t: string }[] = [{ id: 'sergio', t: 'Sergio' }, { id: 'fraustro', t: 'Fraustro' }, { id: 'otro', t: 'Alguien más' }]

function Boveda({ d, mandar }: { d: Datos; mandar: Mandar }) {
  return (
    <>
      <section className="eng-sec eng-obs">
        <div><h2>Engrana en Obsidian</h2><p>Las mismas decisiones y pláticas están en la nota «engrana-tablero». Lo que escribas en un lado pasa al otro cada 10 minutos, con la Mac prendida y Obsidian abierto.</p></div>
        <a className="eng-btn" href={notaUrl(NOTA_TABLERO)}>Abrir en Obsidian</a>
      </section>
      <Decisiones d={d} mandar={mandar} />
      <Platicas d={d} mandar={mandar} />
      <Seccion id="notas" titulo="Notas">
        <div className="eng-notas">{NOTAS.map(g => (
          <div key={g.grupo}><h3>{g.grupo}</h3>{g.notas.map(n => <a key={n.ruta} href={notaUrl(n.ruta)}>{n.t}</a>)}</div>
        ))}</div>
      </Seccion>
    </>
  )
}

function Platicas({ d, mandar }: { d: Datos; mandar: Mandar }) {
  const [con, setCon] = useState<Platica['con']>('sergio')
  const [cuando, setCuando] = useState(d.hoy)
  const [txt, setTxt] = useState('')
  const [quien, setQuien] = useState<Platica['con'] | ''>('')
  const lista = d.platicas.filter(p => !quien || p.con === quien)
  const fila = (p: Platica) => (
    <div key={p.id} className="eng-platica">
      <span>{fecha(p.fecha)}<b>{CON.find(c => c.id === p.con)?.t}</b></span>
      <p>{p.texto}</p>
      <button type="button" className="eng-liga" aria-label={`Quitar la plática del ${fecha(p.fecha)}`} onClick={() => { if (window.confirm('¿Quitar esta plática? También se quita de la nota de Obsidian.')) mandar({ accion: 'quitar_platica', id: p.id }) }}>Quitar</button>
    </div>
  )
  return (
    <Seccion id="platicas" titulo="Lo que se ha hablado" cuenta={d.platicas.length}>
      <form className="eng-forma" onSubmit={async e => { e.preventDefault(); if (txt.trim() && await mandar({ accion: 'platica', con, fecha: cuando || d.hoy, texto: txt })) setTxt('') }}>
        <label>Con<select value={con} onChange={e => setCon(e.target.value as Platica['con'])}>{CON.map(c => <option key={c.id} value={c.id}>{c.t}</option>)}</select></label>
        <label>Cuándo<input type="date" value={cuando} max={d.hoy} onChange={e => setCuando(e.target.value)} /></label>
        <label className="eng-ancho">Qué hablaron<textarea rows={2} value={txt} onChange={e => setTxt(e.target.value)} /></label>
        <button className="eng-btn" disabled={!txt.trim()}>Guardar</button>
      </form>
      <div className="eng-filtros" role="group" aria-label="Con quién">
        <button type="button" aria-pressed={!quien} onClick={() => setQuien('')}>Todas</button>
        {CON.filter(c => d.platicas.some(p => p.con === c.id)).map(c => <button type="button" key={c.id} aria-pressed={quien === c.id} onClick={() => setQuien(c.id)}>{c.t}</button>)}
      </div>
      {lista.length === 0 && <p className="eng-nota">Nada anotado todavía.</p>}
      {lista.slice(0, 8).map(fila)}
      {lista.length > 8 && <Mas texto={`Ver las otras ${lista.length - 8}`}>{lista.slice(8).map(fila)}</Mas>}
    </Seccion>
  )
}
