'use server'

import { createClient } from '@/lib/supabase/server'
import { esKindReaccion, type KindReaccion } from '@/lib/reacciones'

// Reaccionar a un evento del feed. La autorización NO está aquí: las
// políticas de reaction_altas/reaction_lecturas vuelven a comprobar en la
// base que el evento está de verdad en el feed de quien escribe
// (CLAUDE.md §4.1 y §4.13). Esta acción solo valida la forma de los datos y
// traduce el fallo a un mensaje en español.

export type ReaccionState = { error?: string } | undefined

export async function reaccionar(
  fuente: string,
  eventId: string,
  kindRaw: string
): Promise<ReaccionState> {
  if (fuente !== 'alta' && fuente !== 'lectura') {
    return { error: 'No se ha podido guardar tu reacción.' }
  }
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) {
    return { error: 'No se ha podido guardar tu reacción.' }
  }
  if (!esKindReaccion(kindRaw)) {
    return { error: 'No se ha podido guardar tu reacción.' }
  }
  const kind: KindReaccion = kindRaw

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return { error: 'Inicia sesión para reaccionar.' }
  }

  const tabla = fuente === 'alta' ? 'reaction_altas' : 'reaction_lecturas'

  // Pulsar el mismo tipo otra vez la quita; pulsar otro la cambia. Lo que
  // haya ahora se lee en el servidor: lo que diga el navegador no decide.
  const { data: actual } = await supabase
    .from(tabla)
    .select('kind')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (actual?.kind === kind) {
    const { error } = await supabase
      .from(tabla)
      .delete()
      .eq('event_id', eventId)
      .eq('user_id', user.id)
    return error ? { error: 'No se ha podido quitar tu reacción.' } : undefined
  }

  const { error } = await supabase
    .from(tabla)
    .upsert({ event_id: eventId, user_id: user.id, kind }, { onConflict: 'event_id,user_id' })

  if (error) {
    // 42501 es RLS: el evento ya no está en su feed (el autor dejó de
    // compartirlo, se deshizo el contacto o hay un bloqueo de por medio).
    return {
      error:
        error.code === '42501'
          ? 'Ya no puedes reaccionar a esto: quien lo publicó ha dejado de compartirlo.'
          : 'No se ha podido guardar tu reacción.',
    }
  }
  return undefined
}
