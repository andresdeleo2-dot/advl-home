'use client'
/* Menú «Otras épicas»: las épicas que no van como chip (al día, en pausa y bandejas). Es el botón del
   filtro; la tarjeta que abre es PanelEpicas (ElegirEpica.tsx), la misma que mueve una tarea de épica.
   Se usa igual en Backlog, en las vistas de semana y en el Roadmap. */
import { useRef, useState } from 'react'
import { Flecha, hexA, PanelEpicas, type EpicaMenu } from './ElegirEpica'

export default function MenuOtrasEpicas({ otras, valor, onElegir }: {
  otras: EpicaMenu[]
  /** id de la épica elegida en el filtro (o 'todas' / una que no está en `otras`). */
  valor: string
  /** id elegido, o 'todas' para quitar el filtro. */
  onElegir: (id: string) => void
}) {
  const [abierto, setAbierto] = useState(false)
  const btnRef = useRef<HTMLButtonElement>(null)
  const elegida = otras.find(e => e.id === valor)

  return (
    <>
      <button ref={btnRef} type="button" onClick={() => setAbierto(a => !a)} aria-haspopup="listbox" aria-expanded={abierto}
        title="Épicas que van al día, en pausa y bandejas"
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 700, maxWidth: 220,
          border: elegida ? `1.5px solid ${elegida.color}` : abierto ? '1px solid rgba(15,35,64,0.35)' : '1px solid rgba(15,35,64,0.12)',
          background: elegida ? hexA(elegida.color, 0.12) : abierto ? 'rgba(15,35,64,0.04)' : '#fff',
          color: elegida ? elegida.color : 'rgba(20,35,61,0.6)', transition: 'background .12s, border-color .12s',
        }}>
        {elegida
          ? <><span style={{ width: 8, height: 8, borderRadius: 99, background: elegida.color, flexShrink: 0 }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{elegida.name}</span></>
          : <>Otras épicas <span style={{ fontWeight: 600, color: 'rgba(20,35,61,0.4)' }}>{otras.length}</span></>}
        <Flecha abierto={abierto} />
      </button>

      {abierto && (
        <PanelEpicas ancla={btnRef} epicas={otras} valor={valor} etiqueta="Otras épicas"
          onElegir={id => onElegir(id === valor ? 'todas' : id)} onCerrar={() => setAbierto(false)}
          pie={elegida ? { texto: 'Quitar filtro · ver todas las épicas', alElegir: () => onElegir('todas') } : undefined} />
      )}
    </>
  )
}
