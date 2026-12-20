import { headers } from 'next/headers'

// Dirección pública de la app. Desde el 20-12-2026 hay dominio
// (www.libbook.app), pero esto NO se escribe a mano: se saca de la propia
// petición, y así el mismo código sirve en local, en una preview de Vercel y
// en producción. Para fijarlo basta con definir NEXT_PUBLIC_SITE_URL en
// Vercel, y entonces deja de depender de las cabeceras.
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
