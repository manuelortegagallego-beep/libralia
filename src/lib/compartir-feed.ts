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

// Punto único de salida tras cada acción candidata a compartirse: si el
// evento es elegible (primera alta/sesión, no una relectura ni un simple
// cambio de estado) y el usuario tiene activado "compartir actividad", pasa
// por la pantalla de confirmación; si no, va directo a la ficha como antes.
export async function redirigirSegunCompartir(
  supabase: SupabaseClient,
  userId: string,
  workId: string,
  evento: EventoCompartible,
  elegible: boolean
): Promise<never> {
  if (elegible && (await tieneCompartirActividad(supabase, userId))) {
    redirect(rutaCompartir(workId, evento))
  }
  redirect(`/libros/${workId}`)
}
