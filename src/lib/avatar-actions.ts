'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import {
  BUCKET_AVATARES,
  EXTENSION_AVATAR,
  MAXIMO_BYTES,
  TIPO_AVATAR,
  TIPO_AVATAR_RESERVA,
  type TipoAvatar,
} from '@/lib/avatares'

export type AvatarState = { error?: string; ok?: boolean } | undefined

// La foto llega ya recortada desde el navegador, pero eso no se da por bueno:
// lo que decide es el servidor (CLAUDE.md §10). Se comprueba el tamaño y,
// sobre todo, que los bytes empiecen de verdad por la firma de un WebP o de
// un JPEG, porque el content-type lo pone quien envía. El formato no se
// pregunta, se deduce: así el nombre del objeto y su content-type dicen lo
// que la imagen es de verdad.
async function tipoDeImagen(fichero: File): Promise<TipoAvatar | null> {
  const cabecera = new Uint8Array(await fichero.slice(0, 12).arrayBuffer())
  const texto = (desde: number, hasta: number) =>
    String.fromCharCode(...cabecera.slice(desde, hasta))
  if (texto(0, 4) === 'RIFF' && texto(8, 12) === 'WEBP') return TIPO_AVATAR
  // SOI + el primer marcador: todo JPEG empieza por FF D8 FF.
  if (cabecera[0] === 0xff && cabecera[1] === 0xd8 && cabecera[2] === 0xff) {
    return TIPO_AVATAR_RESERVA
  }
  return null
}

export async function guardarAvatar(
  _prevState: AvatarState,
  formData: FormData
): Promise<AvatarState> {
  const fichero = formData.get('foto')
  if (!(fichero instanceof File) || fichero.size === 0) {
    return { error: 'Elige una imagen.' }
  }
  if (fichero.size > MAXIMO_BYTES) {
    return { error: 'La imagen pesa demasiado. Prueba con otra.' }
  }
  const tipo = await tipoDeImagen(fichero)
  if (!tipo) {
    return { error: 'Esa imagen no se ha podido preparar. Prueba con otra.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const { data: perfil } = await supabase
    .from('profiles')
    .select('avatar_url')
    .eq('id', user.id)
    .single()
  const anterior = perfil?.avatar_url ?? null

  // Nombre nuevo en cada cambio: con uno fijo, el navegador seguiría
  // enseñando la foto vieja hasta que caducara su copia.
  const ruta = `${user.id}/${crypto.randomUUID()}.${EXTENSION_AVATAR[tipo]}`

  // Se sube con el cliente del usuario, no con service_role: así manda la
  // política de storage.objects, que solo deja escribir en la carpeta propia.
  const { error: errorSubida } = await supabase.storage
    .from(BUCKET_AVATARES)
    .upload(ruta, fichero, { contentType: tipo, upsert: false })

  if (errorSubida) {
    return { error: 'No se ha podido guardar la foto. Inténtalo de nuevo.' }
  }

  const { error } = await supabase
    .from('profiles')
    .update({ avatar_url: ruta })
    .eq('id', user.id)

  if (error) {
    // Si el perfil no se ha podido actualizar, la imagen subida no la
    // referencia nadie: se quita para no dejar basura en el bucket.
    await supabase.storage.from(BUCKET_AVATARES).remove([ruta])
    return { error: 'No se ha podido guardar la foto. Inténtalo de nuevo.' }
  }

  if (anterior && anterior !== ruta) {
    await supabase.storage.from(BUCKET_AVATARES).remove([anterior])
  }

  revalidatePath('/perfil')
  return { ok: true }
}

export async function quitarAvatar(): Promise<void> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const { data: perfil } = await supabase
    .from('profiles')
    .select('avatar_url')
    .eq('id', user.id)
    .single()

  await supabase.from('profiles').update({ avatar_url: null }).eq('id', user.id)
  if (perfil?.avatar_url) {
    await supabase.storage.from(BUCKET_AVATARES).remove([perfil.avatar_url])
  }

  revalidatePath('/perfil')
}
