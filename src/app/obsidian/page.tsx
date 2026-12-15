'use client'
// Puente a Obsidian: /obsidian?nota=<ruta en la bóveda> abre esa nota en la app de Obsidian.
// Es para las páginas que no pueden usar un link obsidian:// por su cuenta: los tableros de claude.ai
// corren en un marco que solo deja salir a direcciones https. Solo arma links a la bóveda
// (obsidian://open?vault=…&file=…): no redirige a ningún otro lado.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { notaUrl } from '@/lib/boveda'

const RUTA_OK = /^[\p{L}\p{N} ._\-/()]+$/u

export default function PuenteObsidian() {
  const [url, setUrl] = useState<string | null>(null)
  const [nombre, setNombre] = useState('')
  const [mala, setMala] = useState(false)

  useEffect(() => {
    const n = (new URLSearchParams(window.location.search).get('nota') || '').trim().replace(/^\/+/, '')
    if (!n || n.length > 200 || !RUTA_OK.test(n) || n.includes('..')) { setMala(true); return }
    const u = notaUrl(n)
    setNombre((n.split('/').pop() || n).replace(/\.md$/i, ''))
    setUrl(u)
    window.location.href = u
  }, [])

  const caja = { maxWidth: 420, width: '100%', padding: '28px 26px', borderRadius: 18, background: '#fff', border: '1px solid rgba(15,35,64,0.12)', textAlign: 'center' as const }
  return (
    <div style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={caja}>
        <div style={{ font: '700 10px/1 var(--font-ui)', letterSpacing: '.14em', textTransform: 'uppercase', color: 'rgba(20,35,61,0.5)' }}>Obsidian</div>
        {mala ? (
          <p style={{ margin: '12px 0 0', fontSize: 15, color: '#14233D' }}>Ese link no trae una nota de la bóveda.</p>
        ) : (
          <>
            <h1 style={{ margin: '10px 0 6px', fontSize: 20, fontWeight: 700, color: '#10233F' }}>{url ? `Abriendo «${nombre}»…` : 'Abriendo Obsidian…'}</h1>
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: 'rgba(20,35,61,0.65)' }}>Si tu navegador pregunta, dile que sí abra Obsidian. Si no pasa nada, toca el botón.</p>
            {url && (
              <a href={url} style={{ display: 'inline-block', marginTop: 16, padding: '10px 18px', borderRadius: 10, background: '#16365F', color: '#fff', fontSize: 14, fontWeight: 700, textDecoration: 'none' }}>Abrir en Obsidian</a>
            )}
          </>
        )}
        <div style={{ marginTop: 16 }}>
          <Link href="/epicas" style={{ fontSize: 12.5, fontWeight: 700, color: '#A87A2C', textDecoration: 'none' }}>Ir a Épicas</Link>
        </div>
      </div>
    </div>
  )
}
