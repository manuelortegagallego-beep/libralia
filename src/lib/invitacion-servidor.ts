import { createClient } from '@/lib/supabase/server'
import { leerInvitacion, olvidarInvitacion } from '@/lib/invitacion'

// Cumple el seguimiento que dejó pendiente un enlace /i/{usuario}.
//
// Va del recién llegado hacia quien le invitó, que es la única dirección que
// permite la política `follows_insert` (`follower_id = auth.uid()`). Esa misma
// política comprueba que no haya un bloqueo entre los dos, así que aquí no se
// decide nada de privacidad.
//
// DESDE EL 31-12-2026 YA NO ES UNA SOLICITUD: el `status` lo pone
// `private.follows_status` mirando el perfil de quien invita, así que con uno
// público el seguimiento entra aceptado al momento y quien invitó recibe "te
// sigue" en vez de una solicitud que tiene que atender. Con uno privado queda
// pendiente, como siempre. Por eso aquí no se escribe `status`: decidirlo en
// la app sería uno de los caminos que se olvidan (§4.5, §4.18).
//
// Se llama desde los tres sitios por los que se puede "llegar": crear
// cuenta, iniciar sesión (quien ya la tenía) y volver de Google.
//
// Nunca interrumpe nada: si el usuario del enlace no existe, si ya le seguía
// o si hay un bloqueo, se olvida la invitación y se sigue.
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
    .from('follows')
    .insert({ follower_id: user.id, followee_id: anfitrion.id })
}
