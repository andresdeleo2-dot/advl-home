import type { Metadata } from 'next'
import EngranaClient from './EngranaClient'

export const metadata: Metadata = { title: 'Engrana' }

// Tablero de la épica «Engrana: clientes usando y pagando» (ver sql/engrana-01.sql). Datos en el cliente (/api/engrana).
export default function EngranaPage() {
  return <EngranaClient />
}
