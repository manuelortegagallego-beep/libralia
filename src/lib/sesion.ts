import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

// Quién está mirando, preguntado UNA sola vez por petición.
//
// supabase.auth.getUser() no lee el token y ya está: hace una petición HTTP a
// Supabase para validarlo, y eso cuesta una ida y vuelta entera (~70 ms). Una
// pantalla con dos componentes en Suspense la hacía dos veces, con la misma
// cookie y para obtener lo mismo.
//
// cache() de React memoriza el resultado durante el renderizado de UNA
// petición y lo tira al acabar: no es una caché entre usuarios ni entre
// visitas, así que no roza la regla de no cachear respuestas dependientes del
// usuario (CLAUDE.md §4.10). Es, simplemente, no preguntar dos veces lo
// mismo en la misma carga. La validación sigue siendo la de Supabase.
export const usuarioActual = cache(async () => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user
})
