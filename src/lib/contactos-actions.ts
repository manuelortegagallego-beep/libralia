'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { volverA as rutaDeVuelta } from '@/lib/volver'
import { vinculoCon, type Vinculo } from '@/lib/seguir'

export type ResultadoBusqueda = { id: string; username: string; display_name: string }

export type ContactoState =
  | {
      error?: string
      resultado?: ResultadoBusqueda
      vinculo?: Vinculo
      enviado?: boolean
    }
  | undefined

const USERNAME_RE = /^[a-z0-9_]{3,30}$/

// Búsqueda EXACTA por username. Desde el 31-12-2026 hay ademas un directorio
// que busca por coincidencia parcial (§4.23), y esta no sobra: encuentra
// también a quien se ha quitado del directorio, que es lo que hace que ese
// interruptor signifique "no salgo en las búsquedas por nombre" y no "soy
// inencontrable para quien ya sabe mi @usuario".
//
// /perfil/{username} la usa como reserva cuando la ficha completa no es
// visible: un perfil PRIVADO al que no sigues. Hasta el 31-12-2026 ese era el
// caso normal —el valor por defecto era 'contacts'— y ahora es la excepción.
export async function buscarUsuario(
  _prevState: ContactoState,
  formData: FormData
): Promise<ContactoState> {
  const username = String(formData.get('username') ?? '')
    .trim()
    .toLowerCase()

  if (!USERNAME_RE.test(username)) {
    return { error: 'Nombre de usuario no válido.' }
  }

  const supabase = await createClient()
  const { data } = await supabase.rpc('find_user_by_username', { p_username: username })
  const encontrado = (data as ResultadoBusqueda[] | null)?.[0]

  if (!encontrado) {
    return { error: 'No se ha encontrado ese usuario.' }
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const vinculo: Vinculo = user
    ? await vinculoCon(supabase, user.id, encontrado.id)
    : 'ninguno'

  return { resultado: encontrado, vinculo }
}

async function uidActual() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }
  return user.id
}

// Hay que revalidar LA RUTA DE DESTINO, no solo la lista: al volver a la
// misma de la que se salio, el `redirect` con ancla solo mueve el scroll, asi
// que la fila seguiria ofreciendo el boton de antes. Es el aviso de §12 que ya
// mordió con "Me lo apunto" el 17-12-2026, y lo cazó smoke59.
async function volverYRevalidar(volverA: string | null, porDefecto: string): Promise<never> {
  const aDonde = rutaDeVuelta(volverA, porDefecto)
  revalidatePath(aDonde.split('#')[0].split('?')[0])
  revalidatePath('/contactos')
  redirect(aDonde)
}

// SEGUIR. El `status` NO se manda: lo pone `private.follows_status`, que mira
// el `profile_visibility` del seguido —público acepta al momento, privado deja
// pendiente—. Va en la base porque hay varios caminos de escritura (este boton,
// el enlace de invitacion, y el que venga después) y acordarse en cada uno es
// acordarse de olvidarse en el siguiente (§4.5, §4.18).
//
// `volverA` es obligatorio aunque casi siempre sea `null`: con un parametro
// opcional al final, `action={seguir.bind(null, id, usuario)}` queda tipado
// como `(volverA?: string) => ...`, que React no acepta como acción de
// formulario (espera recibir el `FormData`). Lo cazó `tsc`.
export async function seguir(
  targetId: string,
  targetUsername: string,
  volverA: string | null
) {
  const supabase = await createClient()
  const myId = await uidActual()
  await supabase.from('follows').insert({ follower_id: myId, followee_id: targetId })
  await volverYRevalidar(volverA, `/perfil/${targetUsername}`)
}

// DEJAR DE SEGUIR, y también CANCELAR una solicitud pendiente: las dos cosas
// son borrar tu propia fila, así que son la misma acción. Direccional: no
// toca lo que el otro haya decidido sobre ti.
export async function dejarDeSeguir(
  targetId: string,
  targetUsername: string,
  volverA: string | null
) {
  const supabase = await createClient()
  const myId = await uidActual()
  await supabase.from('follows').delete().eq('follower_id', myId).eq('followee_id', targetId)
  await volverYRevalidar(volverA, `/perfil/${targetUsername}`)
}

// ACEPTAR a quien te ha pedido seguirte. Solo aparece con perfil privado: con
// uno público el trigger ya lo aceptó al insertar y no hay nada que atender.
export async function aceptarSeguidor(
  followerId: string,
  followerUsername: string,
  volverA: string | null
) {
  const supabase = await createClient()
  const myId = await uidActual()
  await supabase
    .from('follows')
    .update({ status: 'accepted' })
    .eq('follower_id', followerId)
    .eq('followee_id', myId)
  await volverYRevalidar(volverA, `/perfil/${followerUsername}`)
}

// QUITARTE UN SEGUIDOR, y también RECHAZAR una solicitud: las dos son borrar
// su fila hacia ti. Hasta el 31-12-2026 no existía —`contacts` guardaba una
// sola fila, así que no había forma de cortar un sentido sin cortar el otro—.
export async function quitarSeguidor(
  followerId: string,
  followerUsername: string,
  volverA: string | null
) {
  const supabase = await createClient()
  const myId = await uidActual()
  await supabase
    .from('follows')
    .delete()
    .eq('follower_id', followerId)
    .eq('followee_id', myId)
  await volverYRevalidar(volverA, `/perfil/${followerUsername}`)
}

export async function bloquearUsuario(otherId: string, otherUsername: string) {
  const supabase = await createClient()
  const myId = await uidActual()
  await supabase
    .from('blocks')
    .upsert(
      { blocker_id: myId, blocked_id: otherId },
      { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true }
    )
  redirect(`/perfil/${otherUsername}`)
}

// `volverA` es la ruta completa, no un username, porque los dos sitios desde
// los que se desbloquea quieren volver a sitios distintos — y uno de ellos no
// es un perfil. Hasta el 17-12-2026 esto redirigía siempre a `/perfil/<x>`, y
// el único botón que lo llamaba vivía dentro de esa misma ficha: la de alguien
// a quien has bloqueado, que `can_view` tapa. O sea que era inalcanzable, y un
// bloqueo puesto sin querer no se podía deshacer desde la app.
export async function desbloquearUsuario(otherId: string, volverA: string) {
  const supabase = await createClient()
  const myId = await uidActual()
  await supabase.from('blocks').delete().eq('blocker_id', myId).eq('blocked_id', otherId)
  redirect(volverA)
}

// Sin confirmación por email ni panel de moderación (decisión del usuario):
// se repasa a mano en Supabase Studio, que no pasa por RLS.
//
// Ya no redirige: devuelve `enviado` y se queda donde está, porque al
// terminar se ofrece bloquear también a esa persona (17-12-2026) y un
// redirect se habría llevado por delante esa pregunta. El `revalidatePath`
// es para que la lista de "Contactos reportados" ya tenga la fila nueva
// cuando se llegue a Contactos.
export async function reportarUsuario(
  targetId: string,
  _targetUsername: string,
  _prevState: ContactoState,
  formData: FormData
): Promise<ContactoState> {
  const reason = String(formData.get('reason') ?? '').trim()
  if (reason.length < 1 || reason.length > 1000) {
    return { error: 'Explica brevemente el motivo (máximo 1000 caracteres).' }
  }
  const supabase = await createClient()
  const myId = await uidActual()
  const { error } = await supabase
    .from('reports')
    .insert({ reporter_id: myId, target_user_id: targetId, reason })
  if (error) {
    return { error: 'No se ha podido enviar el reporte. Inténtalo de nuevo.' }
  }
  revalidatePath('/contactos')
  return { enviado: true }
}
