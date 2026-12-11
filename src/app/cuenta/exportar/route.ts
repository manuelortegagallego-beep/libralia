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

  const datos = {
    exportado_el: new Date().toISOString(),
    cuenta: { email: user.email, creada_el: user.created_at },
    perfil: profile,
    libros: libros ?? [],
    lecturas: lecturas ?? [],
  }

  return new NextResponse(JSON.stringify(datos, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': 'attachment; filename="anaquel-datos.json"',
    },
  })
}
