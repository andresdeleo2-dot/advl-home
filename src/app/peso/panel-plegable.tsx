'use client'

// Cabecera plegable de los paneles de /peso: el mismo botón ▾ de Épicas (`components/epicas/plegar.tsx`), arriba a la
// derecha del título. Cerrado, solo queda el título y su resumen; el navegador recuerda cómo lo dejaste.
// Va aparte de ui.tsx porque ui.tsx lo importa también page.tsx (servidor) y no puede llevar 'use client'.

import type { ReactNode } from 'react'
import { BotonPlegar, useAbierta } from '@/components/epicas/plegar'

export default function PanelPlegable({ clave, nombre, cabecera, right, cuerpoClase, children }: {
  clave: string; nombre: string; cabecera: ReactNode; right?: ReactNode; cuerpoClase: string; children?: ReactNode
}) {
  const [abierta, alternar] = useAbierta(`peso.panel.${clave}`)
  return (
    <>
      <div className={`flex items-start justify-between gap-3 px-5 sm:px-6 pt-4 ${abierta ? 'pb-1' : 'pb-4'}`}>
        <div className="min-w-0 flex-1">{cabecera}</div>
        <div className="shrink-0 flex items-center gap-2 flex-wrap justify-end">
          {abierta && right}
          <BotonPlegar abierta={abierta} onClick={() => alternar()} nombre={nombre} />
        </div>
      </div>
      {abierta && <div className={cuerpoClase}>{children}</div>}
    </>
  )
}
