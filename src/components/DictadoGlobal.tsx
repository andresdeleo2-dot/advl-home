'use client'

// Dictado en TODOS los campos donde se escribe (áreas de texto, campos de una línea y
// notas con formato), en cualquier página. Al entrar a un campo aparece un micrófono en
// su esquina; lo que dices se escribe donde está el cursor y el campo lo recibe como si
// lo hubieras tecleado (se guarda igual). Si tocas otra cosa (p. ej. «Guardar»), cambias
// de campo o tecleas mientras dictas, primero queda escrito lo que ibas diciendo.
// Sin micrófono: contraseñas, correos, números, fechas y campos de menos de 110 px.
// Los campos con micrófono propio (Mi día, Panel) llevan data-dictado="propio"; para
// quitárselo a otro campo: data-dictado="no" en el campo o en un contenedor.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useDictado } from '@/lib/useDictado'

const TAM = 28          // tamaño del micrófono (px)
const MIN_ANCHO = 110   // los campos más angostos se quedan sin micrófono
const BLOQUES = /^(DIV|P|LI|H[1-6]|BLOCKQUOTE|PRE)$/

type Lugar = { x: number; y: number; s: number; arriba: number; abajo: number }

/** El campo donde se puede dictar, o null. */
function campoDictable(t: EventTarget | null): HTMLElement | null {
  if (!(t instanceof HTMLElement)) return null
  let el = t
  if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) {
    if (t instanceof HTMLInputElement && t.type !== 'text' && t.type !== 'search') return null
    if (t.readOnly || t.disabled || /password|one-time-code|cc-/.test(t.autocomplete)) return null
  } else if (t.isContentEditable) {
    while (el.parentElement?.isContentEditable) el = el.parentElement
  } else return null
  if (['numeric', 'decimal', 'tel', 'email', 'url'].includes(el.inputMode)) return null
  if (el.closest('[data-dictado="no"],[data-dictado="propio"]')) return null
  if (el.getBoundingClientRect().width < MIN_ANCHO) return null
  if (el instanceof HTMLInputElement && /^(right|end)$/.test(getComputedStyle(el).textAlign)) return null
  return el
}

/** Lo dictado, con espacio y mayúscula donde toca según lo que hay antes y después del cursor. */
function pulir(dicho: string, antes: string, despues: string) {
  let t = dicho.replace(/\s+/g, ' ').trim()
  if (!t) return ''
  if (!antes.trim() || /[.!?…]["»”')]*\s*$/.test(antes) || /\n\s*$/.test(antes)) t = t.charAt(0).toLocaleUpperCase('es-MX') + t.slice(1)
  if (antes && !/[\s(\[{¿¡«“]$/.test(antes) && !/^[,.;:!?…)\]}»”]/.test(t)) t = ' ' + t
  if (despues && !/^[\s,.;:!?…)\]}»”"']/.test(despues)) t += ' '
  return t
}

/** Escribe lo dictado en el campo, donde está el cursor, y avisa al campo como si se hubiera tecleado. */
function insertar(el: HTMLElement, dicho: string) {
  if (!el.isConnected) return
  const enFoco = document.activeElement === el
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const v = el.value
    const ini = el.selectionStart ?? v.length, fin = el.selectionEnd ?? ini
    const t = pulir(dicho, v.slice(0, ini), v.slice(fin))
    if (!t) return
    if (enFoco && document.execCommand('insertText', false, t)) return   // así ⌘Z también lo deshace
    let nuevo = v.slice(0, ini) + t + v.slice(fin)
    if (el.maxLength > 0) nuevo = nuevo.slice(0, el.maxLength)
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, nuevo)   // el setter nativo: React sí ve el cambio
    el.dispatchEvent(new Event('input', { bubbles: true }))
    const p = Math.min(nuevo.length, ini + t.length)
    try { el.setSelectionRange(p, p) } catch {}
    return
  }
  // Nota con formato (contentEditable)
  const sel = window.getSelection()
  if (enFoco && sel) {
    if (!sel.rangeCount || !el.contains(sel.anchorNode)) {
      const r = document.createRange(); r.selectNodeContents(el); r.collapse(false)
      sel.removeAllRanges(); sel.addRange(r)
    }
    const r0 = sel.getRangeAt(0)
    let b: Node | null = r0.startContainer
    while (b && b !== el && !(b instanceof HTMLElement && BLOQUES.test(b.tagName))) b = b.parentNode
    const bloque = b || el
    const antes = document.createRange(); antes.selectNodeContents(bloque); antes.setEnd(r0.startContainer, r0.startOffset)
    const despues = document.createRange(); despues.selectNodeContents(bloque); despues.setStart(r0.endContainer, r0.endOffset)
    const t = pulir(dicho, antes.toString(), despues.toString())
    if (!t || document.execCommand('insertText', false, t)) return
  }
  const t = pulir(dicho, el.textContent || '', '')
  if (!t) return
  el.append(document.createTextNode(t))
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

export default function DictadoGlobal() {
  const [campo, setCampo] = useState<HTMLElement | null>(null)
  const [lugar, setLugar] = useState<Lugar | null>(null)
  const [cerrado, setCerrado] = useState(false)   // ya quedó escrito lo dicho; esperando que se apague
  const [verError, setVerError] = useState(false)
  const campoRef = useRef<HTMLElement | null>(null)
  const boton = useRef<HTMLButtonElement | null>(null)
  const ignorar = useRef(false)   // tras «cerrar», lo que llegue tarde del reconocedor ya se escribió
  const d = useDictado(texto => { if (!ignorar.current && campoRef.current) insertar(campoRef.current, texto) })
  const dRef = useRef(d); dRef.current = d

  // Deja escrito lo que iba diciendo y apaga el micrófono (antes de guardar, salir del campo o teclear).
  const cerrar = useCallback(() => {
    const dd = dRef.current
    if (!dd.escuchando || ignorar.current) return
    ignorar.current = true
    setCerrado(true)
    const p = dd.parcial.trim()
    if (p && campoRef.current) insertar(campoRef.current, p)
    dd.parar()
  }, [])

  const alternar = useCallback(() => {
    const c = campoRef.current
    if (!c) return
    if (document.activeElement !== c) c.focus({ preventScroll: true })
    const dd = dRef.current
    if (dd.escuchando) { if (!ignorar.current) dd.parar(); return }   // al parar llega el texto final
    ignorar.current = false
    setCerrado(false)
    dd.iniciar()
  }, [])

  // Qué campo tiene el foco.
  useEffect(() => {
    let reloj: ReturnType<typeof setTimeout> | undefined
    const entra = (e: { target: EventTarget | null }) => {
      const f = campoDictable(e.target)
      if (!f) return
      clearTimeout(reloj)
      if (campoRef.current !== f) { cerrar(); campoRef.current = f; setCampo(f) }
    }
    const sale = (e: FocusEvent) => {
      if (!campoRef.current || e.target !== campoRef.current) return
      clearTimeout(reloj)
      // Si solo la ventana perdió el foco (otra app, el aviso de permiso del micrófono), el campo sigue.
      reloj = setTimeout(() => {
        if (!campoRef.current || document.activeElement === campoRef.current) return
        cerrar(); campoRef.current = null; setCampo(null)
      }, 160)
    }
    const toca = (e: PointerEvent) => {
      const c = campoRef.current, t = e.target as Node
      if (c && !c.contains(t) && !boton.current?.contains(t)) cerrar()
    }
    const teclea = (e: KeyboardEvent) => {
      const c = campoRef.current
      if (c && dRef.current.escuchando && !['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn'].includes(e.key) && c.contains(e.target as Node)) cerrar()
    }
    document.addEventListener('focusin', entra, true)
    document.addEventListener('focusout', sale, true)
    window.addEventListener('pointerdown', toca, true)
    window.addEventListener('keydown', teclea, true)
    entra({ target: document.activeElement })   // por si ya había un campo con el foco
    return () => {
      clearTimeout(reloj)
      document.removeEventListener('focusin', entra, true)
      document.removeEventListener('focusout', sale, true)
      window.removeEventListener('pointerdown', toca, true)
      window.removeEventListener('keydown', teclea, true)
    }
  }, [cerrar])

  // El micrófono sigue al campo (desplazamiento, ventanas que se mueven, textos que crecen).
  useEffect(() => {
    if (!campo) { setLugar(null); return }
    const cs = getComputedStyle(campo)
    const bi = parseFloat(cs.borderLeftWidth) || 0, bd = parseFloat(cs.borderRightWidth) || 0
    const asa = campo instanceof HTMLTextAreaElement && cs.resize !== 'none'
    const esInput = campo instanceof HTMLInputElement
    // Espacio para el micrófono sin tapar el texto (solo si el campo no cambia de ancho).
    let devolver: (() => void) | undefined
    if (esInput || (campo instanceof HTMLTextAreaElement && campo.offsetHeight < 60)) {
      const antes = campo.style.paddingRight, ancho = campo.offsetWidth
      campo.style.paddingRight = `${(parseFloat(cs.paddingRight) || 0) + TAM + 6}px`
      if (campo.offsetWidth !== ancho) campo.style.paddingRight = antes
      else devolver = () => { campo.style.paddingRight = antes }
    }
    let id = 0, previo = ''
    const paso = () => {
      if (!campo.isConnected) { cerrar(); campoRef.current = null; setCampo(null); return }
      const r = campo.getBoundingClientRect()
      let l: Lugar | null = null
      if (r.width && r.bottom > 0 && r.top < window.innerHeight) {
        const barra = Math.max(0, campo.offsetWidth - campo.clientWidth - bi - bd)
        const corto = esInput || r.height < 60
        const s = corto ? Math.max(20, Math.min(TAM, Math.round(r.height) - 8)) : TAM
        l = {
          s,
          x: Math.round(r.right - bd - barra - (asa && !corto ? 18 : 5) - s),
          y: Math.round(corto ? r.top + (r.height - s) / 2 : r.bottom - s - 7),
          arriba: Math.round(r.top), abajo: Math.round(r.bottom),
        }
      }
      const k = l ? `${l.x},${l.y},${l.s},${l.arriba},${l.abajo}` : ''
      if (k !== previo) { previo = k; setLugar(l) }
      id = requestAnimationFrame(paso)
    }
    paso()
    return () => { cancelAnimationFrame(id); devolver?.() }
  }, [campo, cerrar])

  useEffect(() => {
    if (!d.error) { setVerError(false); return }
    setVerError(true)
    const t = setTimeout(() => setVerError(false), 6000)
    return () => clearTimeout(t)
  }, [d.error])

  // Eventos propios del botón: el campo no pierde el foco (ni el teclado del celular) y ningún
  // menú o ficha abierta lo toma como «clic afuera».
  const ponerBoton = useCallback((b: HTMLButtonElement | null) => {
    boton.current = b
    if (!b) return
    const quieto = (e: Event) => { e.stopPropagation() }
    const sinFoco = (e: Event) => { e.preventDefault(); e.stopPropagation() }
    const clic = (e: MouseEvent) => { e.stopPropagation(); alternar() }
    const suelta = (e: TouchEvent) => {
      e.preventDefault(); e.stopPropagation()
      const t = e.changedTouches[0]
      if (t && b.contains(document.elementFromPoint(t.clientX, t.clientY))) alternar()
    }
    b.addEventListener('pointerdown', quieto)
    b.addEventListener('mousedown', sinFoco)
    b.addEventListener('touchstart', sinFoco, { passive: false })
    b.addEventListener('touchend', suelta, { passive: false })
    b.addEventListener('click', clic)
    return () => {
      b.removeEventListener('pointerdown', quieto)
      b.removeEventListener('mousedown', sinFoco)
      b.removeEventListener('touchstart', sinFoco)
      b.removeEventListener('touchend', suelta)
      b.removeEventListener('click', clic)
      boton.current = null
    }
  }, [alternar])

  if (!campo || !lugar || !d.soportado) return null
  const activo = d.escuchando && !cerrado
  const debajo = lugar.abajo + 64 < window.innerHeight
  const icono = Math.round(lugar.s * 0.54)
  return createPortal(
    <>
      <button ref={ponerBoton} type="button" tabIndex={-1} className="dg-mic" data-on={activo}
        style={{ left: lugar.x, top: lugar.y, width: lugar.s, height: lugar.s }}
        aria-label={activo ? 'Dejar de dictar' : 'Dictar con la voz'} title={activo ? 'Dejar de dictar' : 'Dictar con la voz'}>
        <svg width={icono} height={icono} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
      </button>
      {(activo || (verError && d.error)) && (
        <div className="dg-burbuja" role="status" aria-live="polite"
          style={{ right: Math.max(12, window.innerWidth - lugar.x - lugar.s), ...(debajo ? { top: lugar.abajo + 6 } : { bottom: window.innerHeight - lugar.arriba + 6 }) }}>
          {activo
            ? <><span className="dg-punto" />{d.parcial ? <i>{d.parcial}</i> : 'Te escucho… habla y se escribe solo'}</>
            : d.error}
        </div>
      )}
    </>,
    document.body,
  )
}
