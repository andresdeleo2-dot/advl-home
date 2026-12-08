/* «Cena con Pao viernes 9 pm» → «Cena con Pao», el viernes, de 9:00 a 10:00 p.m. Para escribir un evento en una
   línea en Mi día › Semana. Sin IA: reglas para el español de México.
   Entiende: hoy, mañana, pasado mañana, días de la semana («el próximo martes»), fechas («18 dic», «el 18», «18/12»,
   «18 de diciembre»), horas («a las 9», «9pm», «21:30», «9 de la noche», «mediodía»), rangos («de 9 a 11», «9-10:30»),
   duraciones («por 2 horas», «90 min», «media hora») y «todo el día». Devuelve lo que entendió, para enseñarlo y
   quitarlo del título. Sin dependencias (se prueba con `node`). */

export type Interpretacion = {
  titulo: string
  fecha?: string          // AAAA-MM-DD
  ini?: number            // minutos desde las 00:00
  fin?: number            // puede pasar de 1440 (termina al día siguiente)
  todoElDia?: boolean
  /** Pedazos del texto que se entendieron, como los escribiste. */
  frases: string[]
}

/** `semana`: el lunes de la semana que estás viendo; si no es la actual, «viernes» es el de esa semana. */
export type ContextoFrase = { hoy: string; semana?: string }

const DIAS: Record<string, number> = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 }
const MESES: Record<string, number> = {
  ene: 0, enero: 0, feb: 1, febrero: 1, mar: 2, marzo: 2, abr: 3, abril: 3, may: 4, mayo: 4, jun: 5, junio: 5, jul: 6, julio: 6,
  ago: 7, agosto: 7, sep: 8, sept: 8, septiembre: 8, setiembre: 8, oct: 9, octubre: 9, nov: 10, noviembre: 10, dic: 11, diciembre: 11,
}
const MES = Object.keys(MESES).sort((a, b) => b.length - a.length).join('|')
/** Sin am/pm, de 8 a 11 es en la mañana… salvo que suene a plan de noche. */
const NOCHE = /\b(cena|cenar|noche|fiesta|cine|bar|copas|antro|concierto|posada|boda|obra)\b/
/** …y de 1 a 7 es en la tarde, salvo que suene a algo de la mañana. */
const TEMPRANO = /\b(desayuno|desayunar|gym|gimnasio|correr|yoga|vuelo|aeropuerto)\b/

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const aFecha = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const mas = (s: string, n: number) => { const d = aFecha(s); d.setDate(d.getDate() + n); return iso(d) }
const lunes = (s: string) => mas(s, -((aFecha(s).getDay() + 6) % 7))

const H = '(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a\\.\\s?m\\.?|p\\.\\s?m\\.?)?'
const FIN = '(?=$|[^\\w])'
const CUAL = '(?:\\s+(?:de|en)\\s+la\\s+(manana|tarde|noche))?'

export function interpretar(texto: string, ctx: ContextoFrase): Interpretacion {
  const orig = texto.normalize('NFC')
  let s = orig.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  if (s.length !== orig.length) s = orig.toLowerCase()   // sin acentos quitados, pero los índices siguen valiendo
  const frases: string[] = []
  const usados: [number, number][] = []
  const libre = (a: number, b: number) => usados.every(([x, y]) => b <= x || a >= y)
  const buscar = (src: string) => {
    const rx = new RegExp(src, 'g')
    let m: RegExpExecArray | null
    while ((m = rx.exec(s))) { if (m[0].trim() && libre(m.index, m.index + m[0].length)) return m; if (!m[0]) rx.lastIndex++ }
    return null
  }
  const tomar = (m: RegExpExecArray) => { usados.push([m.index, m.index + m[0].length]); frases.push(orig.slice(m.index, m.index + m[0].length).trim()) }
  const noche = NOCHE.test(s), temprano = TEMPRANO.test(s)

  /** Hora → minutos. Sin am/pm: 1–7 en la tarde, 8–11 en la mañana (o en la noche si es plan de noche). */
  const minutos = (h: number, m: number, mer?: string, cual?: string): number | null => {
    if (h > 24 || m > 59) return null
    const pm = mer ? mer.startsWith('p') : cual ? cual !== 'manana' : undefined
    if (pm === true && h < 12) h += 12
    else if (pm === false && h === 12) h = 0
    else if (pm === undefined && h >= 1 && h <= 11 && ((h <= 7 && !temprano) || (h >= 8 && noche))) h += 12
    return (h % 24) * 60 + m
  }

  let todoElDia: boolean | undefined, ini: number | undefined, fin: number | undefined, dur: number | undefined, fecha: string | undefined

  // 1) Todo el día.
  let m = buscar('\\btodo el dia\\b')
  if (m) { todoElDia = true; tomar(m) }

  // 2) Rangos: «de 9 a 11», «desde las 4 hasta las 6», «9-11pm», «9:30 a 10:15».
  if (!todoElDia) {
    m = buscar(`(?<![\\w:])(?:(de|desde)\\s+(?:las?\\s+)?)?${H}\\s*(a|-|–|hasta)\\s*(?:las?\\s+)?${H}${CUAL}${FIN}`)
    if (m) {
      const [, pre, h1, m1, mer1, con, h2, m2, mer2, cual] = m
      const a = +h1, b = +h2
      // «a»/«hasta» solo con «de»/«desde» delante («el 18 a las 4» no es un rango). El guion vale con am/pm, «:»
      // o con horas chicas («2-4»), para no leer «18-12» como horas.
      const guion = con === '-' || con === '–'
      const claro = !!pre || (guion && (!!(mer1 || mer2 || m1 || m2 || cual) || (a <= 12 && b <= 12)))
      const f = minutos(b, +(m2 || 0), mer2, cual)
      if (claro && f != null && a <= 24) {
        // El inicio hereda el am/pm del fin si queda antes («de 9 a 11 pm» = 9 pm); si no, va por su cuenta.
        let i = mer1 ? minutos(a, +(m1 || 0), mer1) : (mer2 || cual) ? minutos(a, +(m1 || 0), mer2, cual) : minutos(a, +(m1 || 0))
        if (i != null && i >= f && !mer1 && (mer2 || cual)) i = minutos(a, +(m1 || 0), 'am')
        if (i != null) {
          let ff = f
          if (!mer2 && !cual) { ff = (a >= 12 || i >= 720) && b < 12 ? b * 60 + +(m2 || 0) + 720 : b * 60 + +(m2 || 0); while (ff <= i) ff += 720 }
          while (ff <= i) ff += 1440
          ini = i; fin = ff; tomar(m)
        }
      }
    }
  }

  // 3) Una hora: «a las 9», «a la 1:30 de la tarde», «9pm», «21:30», «9 de la noche», «mediodía».
  if (!todoElDia && ini == null) {
    const prueba: [string, (x: RegExpExecArray) => number | null][] = [
      [`(?<![\\w:])(?:a\\s+las?\\s+|@\\s*)(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a\\.\\s?m\\.?|p\\.\\s?m\\.?|hrs?|horas)?${CUAL}${FIN}`, x => minutos(+x[1], +(x[2] || 0), /^[ap]/.test(x[3] || '') ? x[3] : undefined, x[4])],
      [`(?<![\\w:])(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a\\.\\s?m\\.?|p\\.\\s?m\\.?)${CUAL}${FIN}`, x => minutos(+x[1], +(x[2] || 0), x[3], x[4])],
      [`(?<![\\w:/])(\\d{1,2}):(\\d{2})(?:\\s*(?:hrs?|horas))?${CUAL}${FIN}`, x => minutos(+x[1], +x[2], undefined, x[3])],
      [`\\b(\\d{1,2})\\s+(?:de\\s+la\\s+|en\\s+la\\s+)(manana|tarde|noche)\\b`, x => minutos(+x[1], 0, undefined, x[2])],
      ['\\b(?:al?\\s+)?mediodia\\b', () => 720],
    ]
    for (const [src, f] of prueba) {
      m = buscar(src)
      const v = m ? f(m) : null
      if (m && v != null) { ini = v; tomar(m); break }
    }
  }

  // 4) Duración: «por 2 horas», «90 min», «1.5 h», «media hora», «hora y media».
  if (!todoElDia && fin == null) {
    m = buscar('\\b(?:(?:por|durante)\\s+)?(\\d+(?:[.,]\\d+)?)\\s*(h|hr|hrs|hora|horas|min|mins|minutos)\\b')
    if (m) { const n = parseFloat(m[1].replace(',', '.')); const v = Math.round(/^m/.test(m[2]) ? n : n * 60); if (v >= 5 && v <= 1440) { dur = v; tomar(m) } }
    else if ((m = buscar('\\b(?:(?:por|durante)\\s+)?(media hora|hora y media|una hora|dos horas|tres horas)\\b'))) {
      dur = ({ 'media hora': 30, 'hora y media': 90, 'una hora': 60, 'dos horas': 120, 'tres horas': 180 } as Record<string, number>)[m[1]]; tomar(m)
    }
  }

  // 5) El día.
  const hoyDow = aFecha(ctx.hoy).getDay()
  const otraSemana = !!ctx.semana && ctx.semana !== lunes(ctx.hoy)
  if ((m = buscar('\\bpasado\\s+manana\\b'))) { fecha = mas(ctx.hoy, 2); tomar(m) }
  else if ((m = buscar('\\bmanana\\b'))) { fecha = mas(ctx.hoy, 1); tomar(m) }
  else if ((m = buscar('\\b(?:hoy|esta\\s+noche|en\\s+la\\s+noche)\\b'))) { fecha = ctx.hoy; tomar(m) }
  else if ((m = buscar('\\b(?:(?:el|este|esta)\\s+)?(proximo\\s+|siguiente\\s+)?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)(\\s+(?:proximo|que\\s+viene))?\\b'))) {
    const dow = DIAS[m[2]]
    if (otraSemana) fecha = mas(ctx.semana!, (dow + 6) % 7)
    else { let d = (dow - hoyDow + 7) % 7; if (d === 0 && (m[1] || m[3])) d = 7; fecha = mas(ctx.hoy, d) }
    tomar(m)
  } else if ((m = buscar(`\\b(?:el\\s+)?(\\d{1,2})\\s+(?:de\\s+)?(${MES})\\.?(?:\\s+(?:de\\s+|del\\s+)?(\\d{4}))?\\b`))
    || (m = buscar('(?<![\\w:/])(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?(?![\\w:/])'))) {
    const d = +m[1], mes = MESES[m[2]] ?? +m[2] - 1
    const y0 = aFecha(ctx.hoy).getFullYear()
    let y = m[3] ? +m[3] < 100 ? 2000 + +m[3] : +m[3] : y0
    const valida = (yy: number) => { const t = new Date(yy, mes, d); return t.getMonth() === mes && t.getDate() === d ? t : null }
    let t = valida(y)
    // Sin año: si ya pasó hace más de dos meses, es la del año que entra («15 ene» en diciembre).
    if (t && !m[3] && t.getTime() < aFecha(ctx.hoy).getTime() - 60 * 864e5) { y++; t = valida(y) }
    if (t && mes >= 0 && mes < 12) { fecha = iso(t); tomar(m) }
  } else if ((m = buscar('\\b(?:el|dia)\\s+(\\d{1,2})\\b(?!\\s*(?::|am|pm|a\\.|p\\.|de\\s+la|hrs?\\b|horas))'))) {
    const d = +m[1], h = aFecha(ctx.hoy)
    if (d >= 1 && d <= 31) {
      let t = new Date(h.getFullYear(), h.getMonth() + (d < h.getDate() ? 1 : 0), d)
      if (t.getDate() !== d) t = new Date(h.getFullYear(), h.getMonth() + 2, d)
      fecha = iso(t); tomar(m)
    }
  }

  if (ini != null && fin == null) fin = ini + (dur ?? 60)

  // Título: lo que no se entendió, sin los conectores que quedan colgando («para el», «a las», comas).
  let titulo = ''
  let k = 0
  for (const [a, b] of [...usados].sort((x, y) => x[0] - y[0])) { titulo += orig.slice(k, a) + ' '; k = b }
  titulo += orig.slice(k)
  const sueltas = /^(a|al|el|la|las|los|de|del|en|y|para|desde|hasta|por|este|esta|,|-|–|·)$/i
  let palabras = titulo.replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').trim().split(' ').filter(Boolean)
  while (palabras.length && sueltas.test(palabras[palabras.length - 1].replace(/[,.;:]$/, ''))) palabras.pop()
  while (palabras.length && sueltas.test(palabras[0])) palabras.shift()
  // Conectores repetidos que quedan en medio al quitar dos cosas seguidas («el viernes a las 9 en casa»).
  palabras = palabras.filter((p, i) => !(sueltas.test(p) && i + 1 < palabras.length && sueltas.test(palabras[i + 1])))
  titulo = palabras.join(' ').replace(/[,;:]$/, '').trim()

  return { titulo: frases.length ? titulo : orig.trim(), fecha, ini: todoElDia ? undefined : ini, fin: todoElDia ? undefined : fin, todoElDia, frases }
}
