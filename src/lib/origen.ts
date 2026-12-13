import { headers } from 'next/headers'

// Dirección pública de la app. El dominio todavía no está decidido
// (CLAUDE.md §11), así que no se escribe a mano en ningún sitio: se saca de
// la propia petición. El día que haya dominio, basta con definir
// NEXT_PUBLIC_SITE_URL en Vercel y deja de depender de las cabeceras.
//
// Cuidado con `x-forwarded-host`: lo pone el proxy de Vercel, pero en otros
// montajes puede llegar falsificado desde fuera. Por eso la dirección que
// sale de aquí NUNCA es por sí sola la que decide a dónde vuelve el correo
// de recuperar contraseña: Supabase solo acepta las de
// `additional_redirect_urls` (supabase/config.jsonc) y descarta el resto.
export async function origenPublico(): Promise<string> {
  const fijado = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '')
  if (fijado) return fijado

  const cabeceras = await headers()
  const host = cabeceras.get('x-forwarded-host') ?? cabeceras.get('host') ?? 'localhost:3000'
  const protocolo =
    cabeceras.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')

  return `${protocolo}://${host}`
}
