import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { usuarioAutomatico } from '@/lib/usuario'
import { ElegirUsuarioForm } from './elegir-usuario-form'

// Último paso del registro con Google: siempre la del usuario que la ve.
export const instant = false

// Quien entra con Google no ha elegido nombre de usuario; se lo hemos puesto
// nosotros a partir de su uuid. Aquí se le obliga a elegir uno antes de
// seguir: es el nombre con el que le buscan sus contactos y el que lleva su
// perfil público, así que un "user_3f2a1b9c04" no vale.
export default async function BienvenidaPage() {
  await connection()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: perfil } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle()

  // Si ya tiene un nombre elegido, esta pantalla no pinta nada.
  if (!perfil || !usuarioAutomatico(user.id, perfil.username)) {
    redirect('/')
  }

  return <ElegirUsuarioForm sugerencia={sugerir(user.email)} />
}

// Un punto de partida a partir del email, para no dejar el campo vacío. El
// usuario puede cambiarlo; si no sale nada aprovechable, se queda en blanco.
function sugerir(email: string | undefined): string {
  const base = (email ?? '')
    .split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 30)

  return base.length >= 3 ? base : ''
}
