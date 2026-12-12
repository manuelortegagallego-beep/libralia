'use server'

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { buscarIdPreviable } from '@/lib/catalogo/google-books'

// Devuelve el id de Google Books de la obra para poder incrustar su vista
// previa, buscándolo y guardándolo la primera vez que alguien lo pide (así
// las siguientes visitas no vuelven a llamar a Google Books: CLAUDE.md §6).
export async function obtenerIdGoogleBooks(workId: string): Promise<string | null> {
  const supabase = await createClient()

  const { data: existente } = await supabase
    .from('external_identifiers')
    .select('identifier')
    .eq('entity_type', 'work')
    .eq('entity_id', workId)
    .eq('provider', 'google_books')
    .maybeSingle()

  if (existente) {
    return existente.identifier
  }

  const { data: edicion } = await supabase
    .from('editions')
    .select('isbn13')
    .eq('work_id', workId)
    .not('isbn13', 'is', null)
    .limit(1)
    .maybeSingle()

  if (!edicion?.isbn13) {
    return null
  }

  const googleBooksId = await buscarIdPreviable(edicion.isbn13)
  if (!googleBooksId) {
    return null
  }

  // Guarda la procedencia con el cliente admin, igual que en el alta desde
  // catálogo: "external_identifiers" no tiene política RLS de INSERT para
  // "authenticated". Si falla (p. ej. otra persona lo guardó a la vez), no
  // pasa nada: ya tenemos el id para mostrarlo de todas formas.
  const admin = createAdminClient()
  await admin.from('external_identifiers').insert({
    entity_type: 'work',
    entity_id: workId,
    provider: 'google_books',
    identifier: googleBooksId,
  })

  return googleBooksId
}
