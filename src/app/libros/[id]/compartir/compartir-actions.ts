'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { EventoCompartible } from '@/lib/compartir-feed'

export async function confirmarCompartir(
  workId: string,
  evento: EventoCompartible,
  formData: FormData
) {
  const compartir = formData.get('compartir') === 'si'

  if (compartir) {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      redirect('/login')
    }

    if (evento === 'alta') {
      await supabase
        .from('user_books')
        .update({ shared_to_feed: true })
        .eq('work_id', workId)
        .eq('user_id', user.id)
    } else {
      // La lectura que acabamos de guardar es la más reciente de este libro.
      const { data: userBook } = await supabase
        .from('user_books')
        .select('id')
        .eq('work_id', workId)
        .eq('user_id', user.id)
        .maybeSingle()

      if (userBook) {
        const { data: sesion } = await supabase
          .from('reading_sessions')
          .select('id')
          .eq('user_book_id', userBook.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()

        if (sesion) {
          await supabase
            .from('reading_sessions')
            .update({ shared_to_feed: true })
            .eq('id', sesion.id)
        }
      }
    }
  }

  redirect(`/libros/${workId}`)
}
