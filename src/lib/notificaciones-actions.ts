'use server'

import { createClient } from '@/lib/supabase/server'

// Marcar como leídas las notificaciones propias. No hace falta decir cuáles:
// la política de update solo alcanza a las del que llama (CLAUDE.md §4.15),
// así que esto no puede tocar las de nadie más aunque quisiera.
export async function marcarNotificacionesLeidas(): Promise<void> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return

  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', user.id)
    .is('read_at', null)
}

// Avisar a quien publicó el evento de que alguien se ha apuntado su libro.
// Quién puede avisar a quién lo decide la base: public.avisar_apuntado
// comprueba que ese evento estaba de verdad en el feed de quien llama y, si
// no, no hace nada y no dice por qué.
export async function avisarApuntado(fuente: string, eventId: string): Promise<void> {
  if (fuente !== 'alta' && fuente !== 'lectura') return
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) return

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return

  await supabase.rpc('avisar_apuntado', { p_fuente: fuente, p_event_id: eventId })
}
