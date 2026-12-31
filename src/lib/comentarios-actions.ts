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
  spoiler: boolean,
  // A qué comentario responde. La interfaz manda SIEMPRE el id del padre de
  // primer nivel, pero la regla no vive aquí: un trigger de la base rechaza
  // anidar más de un nivel y colgar la respuesta de otro evento
  // (20261231000000). Esto solo valida la forma (§10).
  padreId?: string | null
): Promise<ComentarioState> {
  if ((fuente !== 'alta' && fuente !== 'lectura') || !ES_UUID.test(eventId)) {
    return { error: 'No se ha podido publicar tu comentario.' }
  }
  if (padreId != null && !ES_UUID.test(padreId)) {
    return { error: 'No se ha podido publicar tu respuesta.' }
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
    .insert({
      event_id: eventId,
      author_id: user.id,
      body: limpio,
      spoiler,
      parent_id: padreId ?? null,
    })
    .select('id')
    .single()

  if (error) {
    // 42501 es RLS: el evento ya no está en su feed (el autor dejó de
    // compartirlo, se deshizo el contacto o hay un bloqueo de por medio).
    // P0001 lo levanta el trigger de un solo nivel, y su caso corriente es
    // que el comentario al que respondías lo acaben de borrar.
    if (error.code === 'P0001') {
      return { error: 'Ese comentario ya no está. Recarga la página.' }
    }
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

// Reportar un comentario (31-12-2026). Esto NO añade moderación: §4.16 dejó
// los comentarios sin ella a propósito y sigue siendo así. Lo que había hasta
// hoy era reportar a una PERSONA, y eso dejaba fuera el caso que importa —un
// comentario concreto en el evento de alguien— porque quien lo revisa no
// tenía forma de saber de qué se hablaba.
//
// El texto denunciado VIAJA Y SE GUARDA, excepción consciente a §4.9: el
// autor puede borrar su comentario justo después, y un reporte que apunta a
// una fila que ya no existe no se puede revisar. Va en la migración
// 20270107000000 y no es precedente para nada más.
//
// La autorización sigue en la base: `reports_insert` solo exige que el
// reportante sea `auth.uid()`, y el texto se recorta aquí al mismo tope de
// 240 que tiene la tabla, porque el check no da un mensaje legible.
export async function reportarComentario(
  fuente: string,
  comentarioId: string,
  autorId: string,
  texto: string,
  motivo: string
): Promise<ComentarioState> {
  if (
    (fuente !== 'alta' && fuente !== 'lectura') ||
    !ES_UUID.test(comentarioId) ||
    !ES_UUID.test(autorId)
  ) {
    return { error: 'No se ha podido enviar el reporte.' }
  }
  const razon = motivo.trim()
  if (razon.length < 1 || razon.length > 1000) {
    return { error: 'Explica brevemente el motivo (máximo 1000 caracteres).' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Inicia sesión para reportar el comentario.' }
  if (user.id === autorId) return { error: 'No puedes reportar tu propio comentario.' }

  const { error } = await supabase.from('reports').insert({
    reporter_id: user.id,
    // Reportar un comentario es reportar a su autor señalando qué escribió:
    // por eso `target_user_id` sigue siendo obligatorio y no hubo que tocar
    // el not null ni la política.
    target_user_id: autorId,
    reason: razon,
    comment_alta_id: fuente === 'alta' ? comentarioId : null,
    comment_lectura_id: fuente === 'lectura' ? comentarioId : null,
    comment_text: texto.slice(0, MAX_COMENTARIO),
  })
  if (error) return { error: 'No se ha podido enviar el reporte. Inténtalo de nuevo.' }
  return undefined
}
