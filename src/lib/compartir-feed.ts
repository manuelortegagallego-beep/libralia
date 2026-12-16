import { redirect } from 'next/navigation'
import type { SupabaseClient } from '@supabase/supabase-js'

// "Compartir al feed por evento": profiles.share_activity sigue siendo el
// interruptor general (si está apagado, no se pregunta nunca). Con él
// activado, cada evento relevante (alta, empezar a leer, terminar,
// abandonar) pasa por una pantalla de confirmación aparte antes de marcarse
// shared_to_feed = true; sin confirmación explícita, no aparece en el feed.

export type EventoCompartible = 'alta' | 'leyendo' | 'leido' | 'abandonado'

export async function tieneCompartirActividad(
  supabase: SupabaseClient,
  userId: string
): Promise<boolean> {
  const { data } = await supabase
    .from('profiles')
    .select('share_activity')
    .eq('id', userId)
    .single()
  return data?.share_activity ?? false
}

// Una relectura (ya existe al menos una reading_session previa para este
// libro, antes de la que se está creando/actualizando ahora mismo) no
// vuelve a preguntar: el usuario ya decidió si comparte o no su primera
// vuelta con este libro.
export async function esPrimeraSesionDeLectura(
  supabase: SupabaseClient,
  userBookId: string,
  excluirSesionId?: string
): Promise<boolean> {
  let query = supabase
    .from('reading_sessions')
    .select('id', { count: 'exact', head: true })
    .eq('user_book_id', userBookId)
  if (excluirSesionId) {
    query = query.neq('id', excluirSesionId)
  }
  const { count } = await query
  return (count ?? 0) === 0
}

export function rutaCompartir(workId: string, evento: EventoCompartible): string {
  return `/libros/${workId}/compartir?evento=${evento}`
}

// Lo privado no se pregunta (16-12-2026).
//
// Ofrecer "¿quieres compartirlo con tus contactos?" sobre algo que se acaba
// de guardar como privado es un paso que no puede tener efecto: las vistas
// feed_altas/feed_lecturas son security_invoker y leen user_books y
// reading_sessions, cuyas políticas son can_view(owner, visibility), así que
// una fila privada no sale en el feed de nadie aunque shared_to_feed quede en
// true. No es autorización —la base ya la sujeta—, es no mentir al usuario.
//
// La visibilidad se lee DESPUÉS de escribir, nunca de lo que mandó el
// formulario: las dos columnas son not null y, si llegan nulas, un trigger
// las rellena (el libro con profiles.default_visibility, la lectura con la
// del libro, recortada si era mayor). El valor bueno es el de la fila.
async function eventoEsPrivado(
  supabase: SupabaseClient,
  userId: string,
  workId: string,
  evento: EventoCompartible,
  sesionId?: string
): Promise<boolean> {
  const { data: libro } = await supabase
    .from('user_books')
    .select('id, visibility')
    .eq('user_id', userId)
    .eq('work_id', workId)
    .maybeSingle()
  if (!libro) return false

  // Un alta es la fila del libro; lo demás son lecturas.
  if (evento === 'alta') return libro.visibility === 'private'

  // El libro privado arrastra a sus lecturas (trigger de recorte), así que no
  // hace falta mirar más.
  if (libro.visibility === 'private') return true

  // Sin el id de la sesión no se adivina cuál se ha tocado: se pregunta, que
  // es lo de siempre. Más vale un paso de más que tragarse una decisión.
  if (!sesionId) return false

  const { data: sesion } = await supabase
    .from('reading_sessions')
    .select('visibility')
    .eq('id', sesionId)
    .maybeSingle()
  return sesion?.visibility === 'private'
}

// Punto único de salida tras cada acción candidata a compartirse: si el
// evento es elegible (primera alta/sesión, no una relectura ni un simple
// cambio de estado), el usuario tiene activado "compartir actividad" y lo
// guardado no es privado, pasa por la pantalla de confirmación; si no, va
// directo a la ficha como antes.
//
// `sesionId` es la lectura que se acaba de escribir, cuando el evento es una
// lectura. Se pasa en vez de buscar "la última" porque la sesión afectada es
// la abierta, que no tiene por qué ser la más reciente.
export async function redirigirSegunCompartir(
  supabase: SupabaseClient,
  userId: string,
  workId: string,
  evento: EventoCompartible,
  elegible: boolean,
  sesionId?: string
): Promise<never> {
  if (elegible && (await tieneCompartirActividad(supabase, userId))) {
    if (!(await eventoEsPrivado(supabase, userId, workId, evento, sesionId))) {
      redirect(rutaCompartir(workId, evento))
    }
  }
  redirect(`/libros/${workId}`)
}
