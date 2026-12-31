import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { usuarioAutomatico } from '@/lib/usuario'
import { ElegirUsuarioForm } from './elegir-usuario-form'
import { PrimerosPasos } from './primeros-pasos'

// Último paso del registro con Google: siempre la del usuario que la ve.
export const instant = false

// Quien entra con Google no ha elegido nombre de usuario; se lo hemos puesto
// nosotros a partir de su uuid. Aquí se le obliga a elegir uno antes de
// seguir: es el nombre con el que le buscan sus contactos y el que lleva su
// perfil público, así que un "user_3f2a1b9c04" no vale.
// Desde el 31-12-2026 tiene DOS pasos y le sirve a los tres caminos de alta,
// no solo a Google e Instagram: elegir nombre (solo si el suyo es automático)
// y "¿por dónde empiezas?". A ese segundo paso se llega con `?nuevo=1`, que
// lo ponen el alta por correo (al confirmarla), el callback de Google y la
// propia acción de elegir nombre. SIN COLUMNA NUEVA: quien recargue o vuelva
// no pierde nada, porque esta pantalla no guarda estado.
export default async function BienvenidaPage({
  searchParams,
}: {
  searchParams: Promise<{ nuevo?: string }>
}) {
  await connection()
  const { nuevo } = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: perfil } = await supabase
    .from('profiles')
    .select('username, instagram_username')
    .eq('id', user.id)
    .maybeSingle()

  // Con el nombre ya elegido, lo que queda es el segundo paso; y solo si se
  // acaba de llegar, porque si no esta pantalla saldría al volver atrás.
  if (!perfil || !usuarioAutomatico(user.id, perfil.username)) {
    if (nuevo !== '1') {
      redirect('/')
    }
    return (
      <PrimerosPasos
        instagram={process.env.NEXT_PUBLIC_INSTAGRAM_LOGIN === '1'}
        dictado={Boolean(process.env.ANTHROPIC_API_KEY)}
      />
    )
  }

  // Quien entra con Instagram no tiene correo de verdad —el suyo es
  // sintético (§ instagram/sesion.ts)—, así que del email saldría
  // "ig17841400678890162". Su nombre allí es lo que de verdad se parece a él.
  return (
    <ElegirUsuarioForm
      sugerencia={sugerir(perfil.instagram_username ?? undefined) || sugerir(user.email)}
    />
  )
}

// Un punto de partida, para no dejar el campo vacío. Vale tanto para un
// correo como para un nombre de usuario de Instagram: en los dos casos lo que
// interesa es lo de delante de la arroba, en minúsculas y sin lo que Libbook
// no admite. El usuario puede cambiarlo; si no sale nada aprovechable, se
// queda en blanco.
function sugerir(valor: string | undefined): string {
  const base = (valor ?? '')
    .split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 30)

  return base.length >= 3 ? base : ''
}
