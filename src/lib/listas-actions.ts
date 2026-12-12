'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type ListaState = { error?: string } | undefined

const VISIBILIDADES = ['private', 'contacts', 'public'] as const
type Visibilidad = (typeof VISIBILIDADES)[number]

function esVisibilidad(valor: string): valor is Visibilidad {
  return (VISIBILIDADES as readonly string[]).includes(valor)
}

async function uidActual() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }
  return user.id
}

export async function crearLista(
  _prevState: ListaState,
  formData: FormData
): Promise<ListaState> {
  const name = String(formData.get('name') ?? '').trim()
  const description = String(formData.get('description') ?? '').trim()
  const visibility = String(formData.get('visibility') ?? '')

  if (name.length < 1 || name.length > 100) {
    return { error: 'El nombre debe tener entre 1 y 100 caracteres.' }
  }
  if (description.length > 500) {
    return { error: 'La descripción no puede superar los 500 caracteres.' }
  }
  if (!esVisibilidad(visibility)) {
    return { error: 'Visibilidad no válida.' }
  }

  const userId = await uidActual()
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('lists')
    .insert({
      user_id: userId,
      name,
      description: description || null,
      visibility,
    })
    .select('id')
    .single()

  if (error || !data) {
    return { error: 'No se ha podido crear la lista. Inténtalo de nuevo.' }
  }

  redirect(`/listas/${data.id}`)
}

export async function actualizarLista(listId: string, formData: FormData) {
  const name = String(formData.get('name') ?? '').trim()
  const description = String(formData.get('description') ?? '').trim()
  const visibility = String(formData.get('visibility') ?? '')

  if (name.length < 1 || name.length > 100 || description.length > 500 || !esVisibilidad(visibility)) {
    return
  }

  const supabase = await createClient()
  await supabase
    .from('lists')
    .update({ name, description: description || null, visibility })
    .eq('id', listId)

  redirect(`/listas/${listId}`)
}

export async function borrarLista(listId: string) {
  const supabase = await createClient()
  await supabase.from('lists').delete().eq('id', listId)
  redirect('/listas')
}

export async function anadirALista(workId: string, formData: FormData) {
  const listIds = formData.getAll('listas').map((v) => String(v))

  if (listIds.length > 0) {
    const supabase = await createClient()
    await supabase
      .from('list_items')
      .upsert(
        listIds.map((list_id) => ({ list_id, work_id: workId })),
        { onConflict: 'list_id,work_id', ignoreDuplicates: true }
      )
  }

  redirect(`/libros/${workId}`)
}

export async function quitarDeLista(listId: string, workId: string) {
  const supabase = await createClient()
  await supabase.from('list_items').delete().eq('list_id', listId).eq('work_id', workId)
  redirect(`/listas/${listId}`)
}
