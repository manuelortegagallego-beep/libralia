import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select(
      'username, display_name, bio, profile_visibility, default_visibility, share_activity, created_at'
    )
    .eq('id', user.id)
    .single()

  const { data: libros } = await supabase
    .from('user_books')
    .select(
      'id, reading_status, ownership, format, visibility, created_at, works ( original_title, title_es, first_year )'
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })

  const { data: lecturas } = await supabase
    .from('reading_sessions')
    .select(
      'id, user_book_id, started_on, finished_on, outcome, rating, review, personal_note, contains_spoilers, visibility, created_at'
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })

  // Los comentarios que ha escrito esta persona en la actividad de otros
  // también son suyos (RGPD, CLAUDE.md §9). Van en dos tablas, una por tipo
  // de evento; se exportan juntos con una marca de dónde salieron.
  const [{ data: comAltas }, { data: comLecturas }] = await Promise.all([
    supabase
      .from('comment_altas')
      .select('id, event_id, body, spoiler, created_at')
      .eq('author_id', user.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('comment_lecturas')
      .select('id, event_id, body, spoiler, created_at')
      .eq('author_id', user.id)
      .order('created_at', { ascending: true }),
  ])

  const comentarios = [
    ...(comAltas ?? []).map((c) => ({ ...c, sobre: 'alta' })),
    ...(comLecturas ?? []).map((c) => ({ ...c, sobre: 'lectura' })),
  ].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))

  // Los mensajes que ha escrito (RGPD, §9). Solo los suyos: los que le
  // escribieron a él son de quien los escribió, y además el destinatario de
  // la exportación ya los tiene delante en su bandeja. RLS solo le deja ver
  // sus conversaciones, así que no hace falta acotar nada más que el autor.
  const { data: mensajes } = await supabase
    .from('messages')
    .select('id, conversation_id, body, created_at')
    .eq('sender_id', user.id)
    .order('created_at', { ascending: true })

  const datos = {
    exportado_el: new Date().toISOString(),
    cuenta: { email: user.email, creada_el: user.created_at },
    perfil: profile,
    libros: libros ?? [],
    lecturas: lecturas ?? [],
    comentarios,
    mensajes: mensajes ?? [],
  }

  return new NextResponse(JSON.stringify(datos, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': 'attachment; filename="anaquel-datos.json"',
    },
  })
}
