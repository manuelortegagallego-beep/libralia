import { createAdminClient } from '@/lib/supabase/admin'
import { listarMedias } from '@/lib/instagram/api'
import { extraerLibros, type PropuestaLibro } from '@/lib/fichas/extraer'

// Traer las publicaciones de Instagram de alguien y dejarlas listas para que
// las revise (29-12-2026).
//
// ESCRIBE CON LA CLAVE DE SERVICIO, y no es un atajo: `fichas_propuestas` no
// tiene política de INSERT a propósito (§4.1 sigue intacta, la autorización
// está en la base). Si la tuviera, cualquiera podría meter publicaciones en
// su cola —o inventarse el texto de una— y el modelo leería lo que le
// pusieran. Aquí el servidor es quien ha hablado con Meta, así que es el
// único que sabe qué publicaciones existen de verdad.
//
// NADA ENTRA EN LA BIBLIOTECA DE NADIE: esto solo encola. El libro se crea
// cuando la persona confirma en pantalla, y lo crea `registrarLectura()`, la
// de siempre, con la visibilidad por defecto de su perfil (§4.4).

// Cuántas publicaciones se traen de una vez. No es el historial entero: diez
// años de Instagram son miles, y revisarlos de golpe no lo hace nadie. Se
// sincroniza otra vez para traer más.
const TOPE_POR_SINCRONIZACION = 100

// Límite diario de publicaciones que pasan por el modelo, por usuario, como
// pide §6. Las que se pasan del límite se encolan igual, sin propuesta: se
// revisan a mano o se espera a mañana.
const TOPE_IA_DIARIO = 200

// En lotes, porque una llamada con cien reseñas enteras se come el contexto
// y además tarda. Veinte es cómodo y barato.
const LOTE_IA = 20

export type ResultadoSync = {
  revisadas: number
  nuevas: number
  conPropuesta: number
  error?: string
}

type Conexion = {
  ig_user_id: string
  username: string
  access_token: string
  last_sync_at: string | null
}

export async function sincronizarInstagram(userId: string): Promise<ResultadoSync> {
  const admin = createAdminClient()

  const { data: conexion } = await admin
    .from('instagram_connections')
    .select('ig_user_id, username, access_token, last_sync_at')
    .eq('user_id', userId)
    .maybeSingle<Conexion>()

  if (!conexion) return { revisadas: 0, nuevas: 0, conPropuesta: 0, error: 'sin-conexion' }

  let medias
  try {
    medias = await listarMedias(
      conexion.ig_user_id,
      conexion.access_token,
      TOPE_POR_SINCRONIZACION,
      // Solo lo publicado desde la última vez. La primera sincronización no
      // tiene fecha y se trae el tope entero.
      conexion.last_sync_at ? new Date(conexion.last_sync_at) : undefined
    )
  } catch (e) {
    // Lo más probable es un token caducado. No se borra la conexión por un
    // fallo —misma regla que con las suscripciones push (§4.15)—: un corte
    // de red no puede desconectar a nadie para siempre.
    return {
      revisadas: 0,
      nuevas: 0,
      conPropuesta: 0,
      error: e instanceof Error ? e.message : 'instagram',
    }
  }

  // Sin texto no hay nada que leer: una foto sin pie no puede ser una reseña.
  const conTexto = medias.filter((m) => m.caption && m.caption.trim().length > 20)

  // Las que ya estaban encoladas no se vuelven a procesar aunque Instagram
  // las devuelva otra vez. El `unique (user_id, ig_media_id)` lo impediría de
  // todos modos, pero así tampoco se gastan tokens en ellas.
  const { data: yaEstan } = await admin
    .from('fichas_propuestas')
    .select('ig_media_id')
    .eq('user_id', userId)
    .in('ig_media_id', conTexto.map((m) => m.id))

  const conocidas = new Set((yaEstan ?? []).map((f) => f.ig_media_id))
  const nuevas = conTexto.filter((m) => !conocidas.has(m.id))

  if (nuevas.length === 0) {
    await admin
      .from('instagram_connections')
      .update({ last_sync_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('user_id', userId)
    return { revisadas: medias.length, nuevas: 0, conPropuesta: 0 }
  }

  // El límite diario de §6, contado sobre lo que de verdad pasó por el
  // modelo hoy.
  const desdeMedianoche = new Date()
  desdeMedianoche.setHours(0, 0, 0, 0)
  const { count: gastadasHoy } = await admin
    .from('fichas_propuestas')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .not('extraido', 'is', null)
    .gte('created_at', desdeMedianoche.toISOString())

  const margen = Math.max(0, TOPE_IA_DIARIO - (gastadasHoy ?? 0))
  const paraElModelo = nuevas.slice(0, margen)

  const propuestas: (PropuestaLibro | null)[] = []
  for (let i = 0; i < paraElModelo.length; i += LOTE_IA) {
    const lote = paraElModelo.slice(i, i + LOTE_IA)
    propuestas.push(...(await extraerLibros(lote.map((m) => m.caption ?? ''))))
  }

  const filas = nuevas.map((m, i) => {
    const p: PropuestaLibro | null | undefined = propuestas[i]
    return {
      user_id: userId,
      ig_media_id: m.id,
      ig_username: conexion.username,
      origen: 'importacion',
      caption: m.caption,
      media_url: m.mediaUrl,
      permalink: m.permalink,
      posted_at: m.publicadoEn,
      // Lo que el modelo cree que NO es una reseña nace descartado, no
      // borrado: así no estorba en la lista y sigue pudiéndose recuperar si
      // se equivocó, que se equivocará alguna vez.
      estado: p && !p.esResena ? 'descartado' : 'pendiente',
      extraido: p && p.esResena ? p : null,
    }
  })

  const { error } = await admin.from('fichas_propuestas').insert(filas)
  if (error) {
    return { revisadas: medias.length, nuevas: 0, conPropuesta: 0, error: error.message }
  }

  await admin
    .from('instagram_connections')
    .update({ last_sync_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('user_id', userId)

  return {
    revisadas: medias.length,
    nuevas: filas.filter((f) => f.estado === 'pendiente').length,
    conPropuesta: filas.filter((f) => f.extraido !== null).length,
  }
}
