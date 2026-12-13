import { createClient } from '@/lib/supabase/server'
import { leerInvitacion, olvidarInvitacion } from '@/lib/invitacion'

// Crea la solicitud de contacto que dejó pendiente un enlace /i/{usuario}.
//
// Va del recién llegado hacia quien le invitó, que es la única dirección que
// permite la política `contacts_insert` (`requester_id = auth.uid()`). Esa
// misma política comprueba que no haya un bloqueo entre los dos, así que
// aquí no se decide nada de privacidad.
//
// Se llama desde los tres sitios por los que se puede "llegar": crear
// cuenta, iniciar sesión (quien ya la tenía) y volver de Google.
//
// Nunca interrumpe nada: si el usuario del enlace no existe, si ya eran
// contactos o si hay un bloqueo, se olvida la invitación y se sigue.
export async function cumplirInvitacionPendiente(): Promise<void> {
  const username = await leerInvitacion()
  if (!username) return

  await olvidarInvitacion()

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return

  const { data } = await supabase.rpc('find_user_by_username', { p_username: username })
  const anfitrion = (data as { id: string }[] | null)?.[0]
  if (!anfitrion) return

  await supabase
    .from('contacts')
    .insert({ requester_id: user.id, addressee_id: anfitrion.id, status: 'pending' })
}
