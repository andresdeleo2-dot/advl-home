/* Enlaces a la bóveda de Obsidian («Revan Vault»). Un link obsidian:// abre la nota en la app
   (Mac o celular). Versión ligera para las pantallas que no cargan el código de Épicas
   (el inicio, el encabezado y la paleta); Épicas tiene los suyos en components/epicas/core. */

export const BOVEDA = 'Revan Vault'

/** Abre la nota `ruta` (relativa a la bóveda, con o sin .md). */
export const notaUrl = (ruta: string) =>
  `obsidian://open?vault=${encodeURIComponent(BOVEDA)}&file=${encodeURIComponent(ruta.replace(/\.md$/i, ''))}`

/** Abre la búsqueda de Obsidian con `consulta` (sirve para carpetas: `path:00-inbox`). */
export const busquedaUrl = (consulta: string) =>
  `obsidian://search?vault=${encodeURIComponent(BOVEDA)}&query=${encodeURIComponent(consulta)}`

export const esObsidian = (u?: string | null) => /^obsidian:\/\//i.test((u || '').trim())

/** Nombre de la nota (o lo que se busca) leído del link. */
export function nombreNota(u?: string | null): string {
  if (!esObsidian(u)) return ''
  try {
    const q = new URL((u || '').trim()).searchParams
    const r = q.get('file') || q.get('path') || q.get('query') || ''
    return r.split('/').filter(Boolean).pop()?.replace(/\.md$/i, '') || r
  } catch { return '' }
}

export type AtajoBoveda = { id: string; nombre: string; detalle: string; url: string; buscar: string }

/** Atajos fijos a la bóveda. `hoy` = 'AAAA-MM-DD' (la nota del diario se llama así). */
export function atajosBoveda(hoy: string): AtajoBoveda[] {
  return [
    { id: 'inicio', nombre: 'Inicio', detalle: 'El mapa de la bóveda', url: notaUrl('inicio'), buscar: 'inicio boveda obsidian mapa' },
    { id: 'diario', nombre: 'Diario de hoy', detalle: hoy, url: notaUrl(`08-diario/${hoy}`), buscar: 'diario hoy boveda obsidian nota del dia' },
    { id: 'inbox', nombre: 'Inbox', detalle: 'Lo que falta acomodar', url: busquedaUrl('path:00-inbox'), buscar: 'inbox bandeja boveda obsidian notas sueltas' },
    { id: 'revisar', nombre: 'Por revisar', detalle: 'Pendientes y dudas juntas', url: notaUrl('por-revisar'), buscar: 'por revisar pendientes boveda obsidian' },
    { id: 'momento', nombre: 'Contexto', detalle: 'Quién eres y tu momento actual', url: notaUrl('01-contexto/contexto-maestro'), buscar: 'contexto maestro momento actual boveda obsidian' },
    { id: 'proyectos', nombre: 'Proyectos', detalle: 'Revisión de proyectos', url: notaUrl('03-proyectos/revision-de-proyectos'), buscar: 'proyectos revision boveda obsidian' },
    { id: 'personas', nombre: 'Personas', detalle: 'Tu gente', url: notaUrl('07-personas/personas'), buscar: 'personas gente boveda obsidian' },
    { id: 'guia', nombre: 'Guía de uso', detalle: 'Cómo está organizada', url: notaUrl('99-sistema/guia-de-uso'), buscar: 'guia de uso ayuda boveda obsidian' },
  ]
}

/** Fecha de hoy en México como 'AAAA-MM-DD'. */
export const hoyMx = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date())
