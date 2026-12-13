'use client'

import { useCallback, useEffect, useState, type CSSProperties } from 'react'

/* El plegado de las secciones de Épicas, igual en todas: un cuadro de 32 px con «▾» arriba a la derecha
 * del título, que gira al cerrar, y el navegador recuerda cómo quedó.
 *
 *   const [abierta, alternar] = useAbierta('epicas.backlog.abierta.v1')      // en el cuerpo del hook, no al pintar
 *   <BotonPlegar abierta={abierta} onClick={() => alternar()} nombre="Backlog" />
 *   {abierta && (…contenido…)}
 */

/** Si una sección está abierta, recordado en el navegador. `alternar()` la cambia; `alternar(true)` la fija. */
export function useAbierta(clave: string, inicial = true): [boolean, (v?: boolean) => void] {
  const [abierta, setAbierta] = useState(inicial)
  // Se lee después de montar (no al crear el estado) para que el primer pintado coincida con el del servidor.
  useEffect(() => {
    try {
      const v = localStorage.getItem(clave)
      if (v === '1') setAbierta(true)
      else if (v === '0') setAbierta(false)
    } catch { /* sin almacenamiento (modo privado): se queda como esté */ }
  }, [clave])
  const alternar = useCallback((v?: boolean) => {
    setAbierta(prev => {
      const n = typeof v === 'boolean' ? v : !prev
      try { localStorage.setItem(clave, n ? '1' : '0') } catch { /* igual */ }
      return n
    })
  }, [clave])
  return [abierta, alternar]
}

/** El botón de plegar. `nombre` es el de la sección («Backlog»): se usa para el texto que leen los lectores de pantalla. */
export function BotonPlegar({ abierta, onClick, nombre, controla, style }: {
  abierta: boolean
  onClick: () => void
  nombre: string
  /** id del contenido que abre y cierra (opcional) */
  controla?: string
  style?: CSSProperties
}) {
  const texto = `${abierta ? 'Cerrar' : 'Abrir'} ${nombre}`
  return (
    <button type="button" onClick={onClick} aria-expanded={abierta} aria-controls={controla} aria-label={texto} title={texto} className="ep-plegar"
      style={{ cursor: 'pointer', border: 'none', background: 'rgba(15,35,64,0.06)', borderRadius: 9, height: 32, width: 32, padding: 0, color: 'rgba(20,35,61,0.55)', fontSize: 14, lineHeight: 1, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', ...style }}>
      <span aria-hidden="true" style={{ display: 'inline-block', transform: abierta ? 'none' : 'rotate(180deg)', transition: 'transform .15s' }}>▾</span>
    </button>
  )
}
