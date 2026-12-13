'use client'

import { useEffect, useRef, useState } from 'react'

/* Índice de la página de Épicas. La página es larga (hoy, backlog, tus frentes, la épica y todas las
   épicas): este índice se queda pegado arriba para brincar de una parte a otra con un toque y marca
   en cuál vas. Los ids son las anclas que ya tiene cada parte. */
const PARTES = [
  { id: 'enfoque-hoy', label: 'Hoy' },
  { id: 'backlog', label: 'Backlog' },
  { id: 'elige-epica', label: 'Tus frentes' },
  { id: 'epica-destacada', label: 'Épica' },
  { id: 'todas-epicas', label: 'Todas las épicas' },
] as const

export default function IndiceEpicas({ epica }: { epica?: { name: string; color: string } | null }) {
  const [activa, setActiva] = useState<string>(PARTES[0].id)
  // Partes que hoy existen en la página (el Backlog, por ejemplo, no está en todas las vistas): un botón sin destino no se muestra.
  const [presentes, setPresentes] = useState<string>(PARTES.map(p => p.id).join())
  useEffect(() => {
    let raf = 0
    const medir = () => {
      raf = 0
      let cur: string = PARTES[0].id
      let ultima: string = PARTES[0].id
      const hay: string[] = []
      for (const p of PARTES) {
        const el = document.getElementById(p.id)
        if (!el) continue
        hay.push(p.id); ultima = p.id
        if (el.getBoundingClientRect().top <= 160) cur = p.id
      }
      // Al final de la página, la última parte (corta) nunca llega arriba: se marca igual.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 6) cur = ultima
      setActiva(cur)
      setPresentes(hay.join())
    }
    const alMover = () => { if (!raf) raf = requestAnimationFrame(medir) }
    medir()
    window.addEventListener('scroll', alMover, { passive: true })
    window.addEventListener('resize', alMover)
    const reloj = window.setInterval(alMover, 1500)   // la página cambia sin desplazarse (carga, vistas, secciones plegadas)
    return () => { window.clearInterval(reloj); window.removeEventListener('scroll', alMover); window.removeEventListener('resize', alMover); if (raf) cancelAnimationFrame(raf) }
  }, [])
  // Sólo mueve la pastilla (scrollLeft), nunca la página.
  const caja = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = caja.current
    const btn = nav?.querySelector<HTMLElement>('button[data-on="true"]')
    if (!nav || !btn || nav.scrollWidth <= nav.clientWidth) return
    nav.scrollTo({ left: btn.offsetLeft - (nav.clientWidth - btn.clientWidth) / 2, behavior: 'smooth' })
  }, [activa])
  const ir = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  return (
    <nav ref={caja} aria-label="Partes de la página" className="ep-indice">
      {PARTES.filter(p => presentes.split(',').includes(p.id)).map(p => {
        const on = activa === p.id
        const esEpica = p.id === 'epica-destacada'
        if (esEpica && !epica) return null
        return (
          <button key={p.id} type="button" onClick={() => ir(p.id)} aria-current={on ? 'true' : undefined} data-on={on ? 'true' : 'false'} title={esEpica ? `La épica que estás viendo: ${epica!.name}` : undefined}>
            {esEpica && <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 99, background: epica!.color, flexShrink: 0 }} />}
            <span className="ep-indice-txt">{esEpica ? epica!.name : p.label}</span>
          </button>
        )
      })}
    </nav>
  )
}
