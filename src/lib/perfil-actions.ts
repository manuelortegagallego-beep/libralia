'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

export type PerfilState = { error?: string; ok?: boolean } | undefined

const VISIBILIDADES = ['private', 'contacts', 'public'] as const
const USERNAME_RE = /^[a-z0-9_]{3,30}$/

function esVisibilidad(valor: string): valor is (typeof VISIBILIDADES)[number] {
  return (VISIBILIDADES as readonly string[]).includes(valor)
}

export async function actualizarPerfil(
  _prevState: PerfilState,
  formData: FormData
): Promise<PerfilState> {
  const username = String(formData.get('username') ?? '').trim().toLowerCase()
  const displayName = String(formData.get('display_name') ?? '').trim()
  const bio = String(formData.get('bio') ?? '').trim()
  const defaultVisibility = String(formData.get('default_visibility') ?? '')
  const shareActivity = formData.get('share_activity') === 'on'
  // Salir o no en el directorio de personas (31-12-2026). Es una preferencia
  // del dueño, no autorización: quien la apaga deja de aparecer al buscar por
  // nombre, pero su @usuario exacto se sigue encontrando, que es lo que hace
  // falta para que el enlace de invitación siga sirviendo.
  const discoverable = formData.get('discoverable') === 'on'

  if (!USERNAME_RE.test(username)) {
    return {
      error:
        'El nombre de usuario debe tener entre 3 y 30 caracteres: solo minúsculas, números o "_".',
    }
  }
  if (displayName.length > 80) {
    return { error: 'El nombre mostrado es demasiado largo (máximo 80 caracteres).' }
  }
  if (bio.length > 500) {
    return { error: 'La biografía es demasiado larga (máximo 500 caracteres).' }
  }
  if (!esVisibilidad(defaultVisibility)) {
    return { error: 'Elige una visibilidad por defecto válida.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const { error } = await supabase
    .from('profiles')
    .update({
      username,
      display_name: displayName,
      bio: bio || null,
      default_visibility: defaultVisibility,
      share_activity: shareActivity,
      discoverable,
    })
    .eq('id', user.id)

  if (error) {
    if (error.code === '23505') {
      return { error: 'Ese nombre de usuario ya está en uso.' }
    }
    return { error: 'No se ha podido guardar el perfil. Inténtalo de nuevo.' }
  }

  // Sin esto la página se volvía a pintar con los datos de antes y el control
  // de visibilidad parecía no haber guardado (se quedaba en "Privado" aunque
  // en la base ya fuese "Contactos").
  revalidatePath('/perfil')
  return { ok: true }
}
