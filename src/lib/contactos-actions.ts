'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { volverA as rutaDeVuelta } from '@/lib/volver'

export type ResultadoBusqueda = { id: string; username: string; display_name: string }

// Qué relación tienes ya con quien acabas de buscar. Hasta el 20-12-2026 no
// se miraba, así que el buscador ofrecía "Enviar solicitud" sobre alguien que
// YA era contacto tuyo: la solicitud no llegaba a ninguna parte (la política
// `contacts_insert` y el `unique` de la tabla la rechazan) y no se entendía
// por qué. Se lee con el cliente del usuario, porque RLS ya le deja ver sus
// propias filas de `contacts`: no hace falta ninguna función nueva.
export type Vinculo = 'ninguno' | 'enviada' | 'recibida' | 'contacto'

export type ContactoState =
  | {
      error?: string
      resultado?: ResultadoBusqueda
      vinculo?: Vinculo
      enviado?: boolean
    }
  | undefined

const USERNAME_RE = /^[a-z0-9_]{3,30}$/

// Búsqueda exacta por username: no hay autocompletado (ver find_user_by_username
// en el esquema), así evitamos enumerar usuarios del sistema.
//
// /perfil/{username} usa esta misma función como reserva cuando la ficha
// completa no es visible todavía (perfil con profile_visibility='contacts',
// el valor por defecto, y sin ningún vínculo previo): así un enlace al perfil
// de alguien sirve también de invitación, con los mismos datos mínimos.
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

  let vinculo: Vinculo = 'ninguno'
  if (user) {
    const { data: fila } = await supabase
      .from('contacts')
      .select('requester_id, status')
      .or(
        `and(requester_id.eq.${user.id},addressee_id.eq.${encontrado.id}),and(requester_id.eq.${encontrado.id},addressee_id.eq.${user.id})`
      )
      .maybeSingle<{ requester_id: string; status: string }>()

    if (fila) {
      vinculo =
        fila.status === 'accepted'
          ? 'contacto'
          : fila.requester_id === user.id
            ? 'enviada'
            : 'recibida'
    }
  }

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

// `volverA` existe desde el 31-12-2026, para el directorio de personas: desde
// una lista de resultados lo que se quiere es seguir mirando la lista, no
// acabar en el perfil del último al que has escrito. Se filtra con
// `rutaInternaSegura` aunque hoy lo componga el servidor: si mañana llega de
// la URL, un `?volverA=https://otracosa` sería un open redirect de manual
// (§5.8, el mismo motivo por el que se filtra `volver`).
export async function enviarSolicitud(
  targetId: string,
  targetUsername: string,
  // Obligatorio, aunque casi siempre sea `null`: con un parámetro opcional al
  // final, `action={enviarSolicitud.bind(null, id, usuario)}` queda tipado como
  // `(volverA?: string) => …`, que React no acepta como acción de formulario
  // (espera recibir el `FormData`). Bindeando los tres no hay ambigüedad.
  volverA: string | null
) {
  const supabase = await createClient()
  const myId = await uidActual()
  await supabase
    .from('contacts')
    .insert({ requester_id: myId, addressee_id: targetId, status: 'pending' })
  // Hay que revalidar LA RUTA DE DESTINO, no solo /contactos, y no es
  // decorativo: al volver a la misma lista de la que se salió, el `redirect`
  // solo mueve el scroll, así que seguiría ofreciendo "Conectar" sobre
  // alguien a quien acabas de escribir. Es el mismo aviso de §12 que ya
  // mordió con "Me lo apunto" el 17-12-2026, y lo cazó smoke59.
  const aDonde = rutaDeVuelta(volverA, `/perfil/${targetUsername}`)
  revalidatePath(aDonde.split('#')[0].split('?')[0])
  revalidatePath('/contactos')
  redirect(aDonde)
}

// Como `enviarSolicitud`, con la ruta de vuelta obligatoria por lo mismo: un
// parámetro opcional al final deja el `.bind` tipado de forma que React no lo
// acepta como acción de formulario.
export async function aceptarSolicitud(
  requesterId: string,
  requesterUsername: string,
  volverA: string | null
) {
  const supabase = await createClient()
  const myId = await uidActual()
  await supabase
    .from('contacts')
    .update({ status: 'accepted' })
    .eq('requester_id', requesterId)
    .eq('addressee_id', myId)
  // Hay que revalidar LA RUTA DE DESTINO, no solo /contactos, y no es
  // decorativo: al volver a la misma lista de la que se salió, el `redirect`
  // solo mueve el scroll, así que seguiría ofreciendo "Conectar" sobre
  // alguien a quien acabas de escribir. Es el mismo aviso de §12 que ya
  // mordió con "Me lo apunto" el 17-12-2026, y lo cazó smoke59.
  const aDonde = rutaDeVuelta(volverA, `/perfil/${requesterUsername}`)
  revalidatePath(aDonde.split('#')[0].split('?')[0])
  revalidatePath('/contactos')
  redirect(aDonde)
}

// Sirve tanto para rechazar una solicitud pendiente como para eliminar un
// contacto ya aceptado: cualquiera de las dos partes puede borrar el vínculo.
export async function eliminarContacto(
  otherId: string,
  otherUsername: string,
  volverA: string | null
) {
  const supabase = await createClient()
  const myId = await uidActual()
  await supabase
    .from('contacts')
    .delete()
    .or(
      `and(requester_id.eq.${myId},addressee_id.eq.${otherId}),and(requester_id.eq.${otherId},addressee_id.eq.${myId})`
    )
  // Hay que revalidar LA RUTA DE DESTINO, no solo /contactos, y no es
  // decorativo: al volver a la misma lista de la que se salió, el `redirect`
  // solo mueve el scroll, así que seguiría ofreciendo "Conectar" sobre
  // alguien a quien acabas de escribir. Es el mismo aviso de §12 que ya
  // mordió con "Me lo apunto" el 17-12-2026, y lo cazó smoke59.
  const aDonde = rutaDeVuelta(volverA, `/perfil/${otherUsername}`)
  revalidatePath(aDonde.split('#')[0].split('?')[0])
  revalidatePath('/contactos')
  redirect(aDonde)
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
