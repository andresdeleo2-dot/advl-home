import type { Area } from '@/lib/areas'

/** Ícono de línea del área (hereda el color del texto). */
export default function AreaIcon({ area, size = 16 }: { area: Area; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
      {area.trazos.map((d, i) => <path key={i} d={d} />)}
    </svg>
  )
}
