'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type PerfilState = { error?: string; ok?: boolean } | undefined

const VISIBILIDADES = ['private', 'contacts', 'public'] as const

function esVisibilidad(valor: string): valor is (typeof VISIBILIDADES)[number] {
  return (VISIBILIDADES as readonly string[]).includes(valor)
}

export async function actualizarPerfil(
  _prevState: PerfilState,
  formData: FormData
): Promise<PerfilState> {
  const displayName = String(formData.get('display_name') ?? '').trim()
  const bio = String(formData.get('bio') ?? '').trim()
  const defaultVisibility = String(formData.get('default_visibility') ?? '')
  const shareActivity = formData.get('share_activity') === 'on'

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
      display_name: displayName,
      bio: bio || null,
      default_visibility: defaultVisibility,
      share_activity: shareActivity,
    })
    .eq('id', user.id)

  if (error) {
    return { error: 'No se ha podido guardar el perfil. Inténtalo de nuevo.' }
  }

  return { ok: true }
}
