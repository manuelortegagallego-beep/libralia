'use server'

import { createClient } from '@/lib/supabase/server'
import { MAX_COMENTARIO } from '@/lib/comentarios'

// Comentar y borrar comentarios en Actividad.
//
// La autorización NO está aquí: las políticas de comment_altas /
// comment_lecturas vuelven a comprobar en la base que el evento está de verdad
// en el feed de quien escribe, y que quien borra es el autor del comentario o
// el dueño del evento (CLAUDE.md §4.1 y §4.16). Esta acción valida la forma de
// los datos —otra vez, porque el check de la base no da un mensaje legible— y
// traduce el fallo al español.

export type ComentarioState = { error?: string; id?: string } | undefined

const ES_UUID = /^[0-9a-f-]{36}$/i

export async function comentarEvento(
  fuente: string,
  eventId: string,
  texto: string,
  spoiler: boolean
): Promise<ComentarioState> {
  if ((fuente !== 'alta' && fuente !== 'lectura') || !ES_UUID.test(eventId)) {
    return { error: 'No se ha podido publicar tu comentario.' }
  }

  const limpio = texto.trim()
  if (limpio.length === 0) return { error: 'Escribe algo antes de publicar.' }
  if (limpio.length > MAX_COMENTARIO) {
    return { error: `El comentario no puede pasar de ${MAX_COMENTARIO} caracteres.` }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Inicia sesión para comentar.' }

  const tabla = fuente === 'alta' ? 'comment_altas' : 'comment_lecturas'
  const { data, error } = await supabase
    .from(tabla)
    .insert({ event_id: eventId, author_id: user.id, body: limpio, spoiler })
    .select('id')
    .single()

  if (error) {
    // 42501 es RLS: el evento ya no está en su feed (el autor dejó de
    // compartirlo, se deshizo el contacto o hay un bloqueo de por medio).
    return {
      error:
        error.code === '42501'
          ? 'Ya no puedes comentar esto: quien lo publicó ha dejado de compartirlo.'
          : 'No se ha podido publicar tu comentario.',
    }
  }
  return { id: data.id as string }
}

export async function borrarComentario(
  fuente: string,
  comentarioId: string
): Promise<ComentarioState> {
  if ((fuente !== 'alta' && fuente !== 'lectura') || !ES_UUID.test(comentarioId)) {
    return { error: 'No se ha podido borrar el comentario.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Inicia sesión para borrar el comentario.' }

  const tabla = fuente === 'alta' ? 'comment_altas' : 'comment_lecturas'
  // Sin .eq('author_id', …) a propósito: el dueño del evento también puede
  // borrar, y quién puede lo dice la política, no esta consulta.
  const { error, count } = await supabase
    .from(tabla)
    .delete({ count: 'exact' })
    .eq('id', comentarioId)

  if (error) return { error: 'No se ha podido borrar el comentario.' }
  if (count === 0) return { error: 'Ese comentario ya no se puede borrar.' }
  return undefined
}
