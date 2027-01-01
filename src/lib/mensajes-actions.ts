'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { MAX_MENSAJE, parOrdenado } from '@/lib/mensajes'

// Escribir, borrar y marcar leído.
//
// LA AUTORIZACIÓN NO ESTÁ AQUÍ (CLAUDE.md §4.1). Las políticas de
// `conversations` y `messages` vuelven a comprobar en la base que eres uno de
// los dos, que no hay bloqueo y —para escribir— que seguís siendo contactos.
// Esto valida la forma de los datos, otra vez, porque el `check` de la base no
// da un mensaje legible, y traduce el fallo al español.

export type MensajeState = { error?: string; id?: string } | undefined

const USERNAME_RE = /^[a-z0-9_]{3,30}$/
const ES_UUID = /^[0-9a-f-]{36}$/i

async function sesion() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }
  return { supabase, userId: user.id }
}

// La conversación con alguien, creándola si no existe.
//
// El par va ordenado porque `conversations` lleva un `check (user_a < user_b)`
// y un `unique (user_a, user_b)`: así hay UNA conversación por pareja y dos
// pestañas abiertas no crean dos. El `ignoreDuplicates` es justo para ese
// caso — si la ha creado el otro entre medias, se lee la suya.
async function obtenerOCrearConversacion(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  otroId: string
): Promise<string | null> {
  const [a, b] = parOrdenado(userId, otroId)

  const { data: existente } = await supabase
    .from('conversations')
    .select('id')
    .eq('user_a', a)
    .eq('user_b', b)
    .maybeSingle<{ id: string }>()
  if (existente) return existente.id

  const { error } = await supabase
    .from('conversations')
    .insert({ user_a: a, user_b: b })
  // 42501: la política dice que no sois contactos (o hay un bloqueo). 23505:
  // la ha creado el otro mientras tanto, así que se vuelve a leer.
  if (error && error.code !== '23505') return null

  const { data } = await supabase
    .from('conversations')
    .select('id')
    .eq('user_a', a)
    .eq('user_b', b)
    .maybeSingle<{ id: string }>()
  return data?.id ?? null
}

export async function enviarMensaje(
  otroUsername: string,
  texto: string
): Promise<MensajeState> {
  const username = String(otroUsername ?? '').trim().toLowerCase()
  if (!USERNAME_RE.test(username)) {
    return { error: 'No se ha podido enviar el mensaje.' }
  }

  const limpio = String(texto ?? '').trim()
  if (limpio.length === 0) return { error: 'Escribe algo antes de enviar.' }
  if (limpio.length > MAX_MENSAJE) {
    return { error: `El mensaje no puede pasar de ${MAX_MENSAJE} caracteres.` }
  }

  const { supabase, userId } = await sesion()

  const { data: encontrado } = await supabase.rpc('find_user_by_username', {
    p_username: username,
  })
  const otro = (encontrado as { id: string }[] | null)?.[0]
  if (!otro) return { error: 'Esa persona ya no está disponible.' }

  const conversacionId = await obtenerOCrearConversacion(supabase, userId, otro.id)
  if (!conversacionId) {
    return { error: 'Solo puedes escribir a quien sigues y te sigue.' }
  }

  const { data, error } = await supabase
    .from('messages')
    .insert({ conversation_id: conversacionId, sender_id: userId, body: limpio })
    .select('id')
    .single()

  if (error) {
    return {
      error:
        error.code === '42501'
          ? 'Ya no puedes escribir aquí: habéis dejado de seguiros.'
          : 'No se ha podido enviar el mensaje.',
    }
  }

  // La bandeja reordena por el último mensaje, así que hay que revalidarla
  // también, no solo el hilo.
  revalidatePath(`/mensajes/${username}`)
  revalidatePath('/contactos')
  return { id: data.id as string }
}

export async function borrarMensaje(
  otroUsername: string,
  mensajeId: string
): Promise<MensajeState> {
  if (!ES_UUID.test(mensajeId)) return { error: 'No se ha podido borrar el mensaje.' }

  const { supabase } = await sesion()
  // Sin `.eq('sender_id', …)`: quién puede borrar lo dice la política, no
  // esta consulta. Aquí solo hay un dueño posible, pero la regla vive en la
  // base igual que en los comentarios.
  const { error, count } = await supabase
    .from('messages')
    .delete({ count: 'exact' })
    .eq('id', mensajeId)

  if (error) return { error: 'No se ha podido borrar el mensaje.' }
  if (count === 0) return { error: 'Ese mensaje ya no se puede borrar.' }

  revalidatePath(`/mensajes/${otroUsername}`)
  revalidatePath('/contactos')
  return undefined
}

// Marcar leído va por una función `security definer` y no por un update: una
// política de update sobre `messages` dejaría al destinatario reescribir el
// texto ajeno, porque una política decide qué filas, no qué columnas (§4.20).
export async function marcarConversacionLeida(conversacionId: string) {
  if (!ES_UUID.test(conversacionId)) return
  const { supabase } = await sesion()
  await supabase.rpc('marcar_conversacion_leida', { p_id: conversacionId })
  revalidatePath('/contactos')
}
