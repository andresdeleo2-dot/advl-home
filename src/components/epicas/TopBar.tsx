'use client'

import { useEffect, useState } from 'react'
import HeaderStats from '../HeaderStats'
import CumplesWidget from '../CumplesWidget'
import ExcepcionalesWidget from '../ExcepcionalesWidget'
import FavoritosStrip from '../FavoritosStrip'
import SectionNav from '../SectionNav'
import CommandPalette from '../CommandPalette'
import { WidgetsDropdown, SpecialsDropdown } from '../HeaderWidgets'
import BovedaMenu from '../BovedaMenu'
import { goldBtn } from './ui'

/* ─── Header ─────────────────────────────────────────────────── */
export default function TopBar({ onNew }: { sourceCount?: number; onNew: () => void }) {
  // El reloj de HeaderStats pinta la hora con segundos: el HTML del servidor y el primer pintado del navegador nunca
  // coincidían (error de hidratación en cada carga de /epicas y React volvía a pintar toda la página). Se monta
  // hasta después de hidratar; mientras, un hueco del mismo alto.
  const [montado, setMontado] = useState(false)
  useEffect(() => { setMontado(true) }, [])
  return (
    <>
      <div className="brand-rule" />
      <header className="band" style={{ margin: '14px 14px 0', borderRadius: 18, padding: '12px 22px', color: '#fff' }}>
        <div style={{ maxWidth: 1360, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Mismo acomodo que SiteHeader: marca + secciones arriba; datos del día y herramientas abajo. */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px 16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="ADVL" style={{ height: 40, width: 'auto', filter: 'drop-shadow(0 3px 8px rgba(0,0,0,.4))' }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span className="serif" style={{ fontStyle: 'italic', fontWeight: 600, fontSize: 26, lineHeight: 1, color: '#F3EFE6' }}>Épicas</span>
                <span style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.24em', textTransform: 'uppercase', color: '#C8A24C' }}>Grandes frentes · ADVL</span>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <SectionNav current="epicas" />
              <button onClick={onNew} aria-label="Nueva épica" className="ep-nueva" style={{ ...goldBtn, display: 'flex', alignItems: 'center', gap: 6, padding: '9px 15px', fontSize: 12 }}>
                <span style={{ fontSize: 16, lineHeight: 1, marginTop: -1 }}>+</span> <span className="ep-hide-xs">Nueva</span> épica
              </button>
            </div>
          </div>
          <div className="hdr-fila2" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="hdr-extra">
              {montado ? <HeaderStats /> : <span aria-hidden="true" style={{ display: 'inline-block', width: 1, height: 33 }} />}
              <CumplesWidget />
              <ExcepcionalesWidget />
            </span>
            <span className="hdr-aire" aria-hidden="true" style={{ flex: 1 }} />
            <WidgetsDropdown />
            <SpecialsDropdown />
            <BovedaMenu />
            <CommandPalette />
          </div>
        </div>
      </header>
      {/* Accesos rápidos en todas las secciones */}
      <FavoritosStrip clave="epicas.accesos.abierta.v1" inicialAbierta={false} compacto />
    </>
  )
}
