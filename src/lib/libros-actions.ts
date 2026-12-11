'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type LibroState = { error?: string } | undefined

const IDIOMA_RE = /^[a-z]{2,3}$/

type Estado = 'lo_quiero' | 'pendiente' | 'leido'

function esEstadoValido(valor: string): valor is Estado {
  return valor === 'lo_quiero' || valor === 'pendiente' || valor === 'leido'
}

export async function crearLibro(
  _prevState: LibroState,
  formData: FormData
): Promise<LibroState> {
  const originalTitle = String(formData.get('original_title') ?? '').trim()
  const titleEs = String(formData.get('title_es') ?? '').trim()
  const autor = String(formData.get('autor') ?? '').trim()
  const yearRaw = String(formData.get('first_year') ?? '').trim()
  const idioma = String(formData.get('original_language') ?? '')
    .trim()
    .toLowerCase()
  const estado = String(formData.get('estado') ?? '')

  if (originalTitle.length < 1 || originalTitle.length > 500) {
    return { error: 'El título es obligatorio (máximo 500 caracteres).' }
  }
  if (titleEs.length > 500) {
    return { error: 'El título en español es demasiado largo.' }
  }
  if (idioma && !IDIOMA_RE.test(idioma)) {
    return {
      error:
        'El idioma original debe ser un código de 2 o 3 letras minúsculas (ej. "es", "eng").',
    }
  }
  let firstYear: number | null = null
  if (yearRaw) {
    const n = Number(yearRaw)
    if (!Number.isInteger(n) || n < -3000 || n > 2200) {
      return { error: 'El año no es válido.' }
    }
    firstYear = n
  }
  if (!esEstadoValido(estado)) {
    return { error: 'Elige un estado inicial.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const { data: work, error: workError } = await supabase
    .from('works')
    .insert({
      original_title: originalTitle,
      title_es: titleEs || null,
      first_year: firstYear,
      original_language: idioma || null,
      created_by: user.id,
    })
    .select('id')
    .single()

  if (workError || !work) {
    return { error: 'No se ha podido guardar el libro. Inténtalo de nuevo.' }
  }

  if (autor) {
    const { data: person } = await supabase
      .from('persons')
      .insert({ name: autor, created_by: user.id })
      .select('id')
      .single()

    if (person) {
      await supabase
        .from('work_contributors')
        .insert({ work_id: work.id, person_id: person.id, role: 'author' })
    }
  }

  await aplicarEstado(work.id, estado)

  redirect(`/libros/${work.id}`)
}

async function aplicarEstado(workId: string, estado: Estado) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  if (estado === 'leido') {
    await supabase.rpc('mark_as_read', { p_work_id: workId })
    return
  }

  const ownership = estado === 'pendiente' ? 'owned' : 'not_owned'
  await supabase.from('user_books').upsert(
    {
      user_id: user.id,
      work_id: workId,
      reading_status: 'to_read',
      ownership,
    },
    { onConflict: 'user_id,work_id' }
  )
}

export async function actualizarEstado(workId: string, formData: FormData) {
  const estado = String(formData.get('estado') ?? '')
  if (!esEstadoValido(estado)) {
    return
  }
  await aplicarEstado(workId, estado)
  redirect(`/libros/${workId}`)
}
