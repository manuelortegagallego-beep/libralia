// Hablar con la API de Instagram (29-12-2026).
//
// EL NAVEGADOR NUNCA LLAMA AQUÍ (§6): todo pasa por el servidor, que es quien
// tiene el token. Un token de Instagram en el navegador sería dar acceso a la
// cuenta de esa persona a cualquiera que abriera las herramientas de
// desarrollo.
//
// VERIFICADO CONTRA LA CUENTA REAL el 29-12-2026, no deducido de la
// documentación: `/{ig-user-id}/media` devuelve `caption`, `media_url`,
// `permalink` y `timestamp`. El plan daba el `permalink` por imposible y era
// falso.

const GRAPH = 'https://graph.facebook.com/v23.0'

export type MediaInstagram = {
  id: string
  caption: string | null
  mediaUrl: string | null
  permalink: string | null
  publicadoEn: string | null
}

export type CuentaInstagram = {
  igUserId: string
  username: string
}

type RespuestaError = { error?: { message?: string; code?: number } }

async function pedir<T>(ruta: string, token: string, campos?: string): Promise<T> {
  const url = new URL(`${GRAPH}/${ruta}`)
  url.searchParams.set('access_token', token)
  if (campos) url.searchParams.set('fields', campos)

  const respuesta = await fetch(url, { cache: 'no-store' })
  const cuerpo = (await respuesta.json()) as T & RespuestaError

  if (!respuesta.ok || cuerpo.error) {
    throw new Error(cuerpo.error?.message ?? `Instagram devolvió ${respuesta.status}`)
  }
  return cuerpo
}

// Canjear el código de autorización por un token.
//
// SIN PROBAR DE PUNTA A PUNTA (29-12-2026): hace falta que una persona
// autorice de verdad, y a esa hora no había nadie despierto para hacerlo. Lo
// que sí está probado es todo lo que viene después, con tokens reales.
export async function canjearCodigo(
  codigo: string,
  redirectUri: string
): Promise<{ token: string; igUserId: string | null }> {
  const url = new URL(`${GRAPH}/oauth/access_token`)
  url.searchParams.set('client_id', process.env.INSTAGRAM_APP_ID ?? '')
  url.searchParams.set('client_secret', process.env.INSTAGRAM_APP_SECRET ?? '')
  url.searchParams.set('redirect_uri', redirectUri)
  // El código llega de Meta con un `#_` pegado al final que hay que quitar.
  url.searchParams.set('code', codigo.replace(/#_$/, ''))

  const respuesta = await fetch(url, { cache: 'no-store' })
  const cuerpo = (await respuesta.json()) as
    | { access_token?: string; data?: Array<{ access_token?: string }> }
    | RespuestaError

  if (!respuesta.ok) {
    throw new Error(
      (cuerpo as RespuestaError).error?.message ?? `Instagram devolvió ${respuesta.status}`
    )
  }

  // Meta documenta esta respuesta envuelta en `data[]` para algunos flujos y
  // plana para otros. Se aceptan las dos formas en vez de apostar por una.
  const plano = cuerpo as { access_token?: string; user_id?: string }
  const envuelto = (cuerpo as { data?: Array<{ access_token?: string; user_id?: string }> })
    .data?.[0]

  const token = plano.access_token ?? envuelto?.access_token
  if (!token) throw new Error('Instagram no devolvió ningún token')

  // EL IDENTIFICADOR DE LA CUENTA VIENE AQUÍ, Y ES LA ÚNICA FORMA DE
  // SABERLO. Comprobado contra la cuenta real el 29-12-2026: con un token de
  // este flujo, `/me` devuelve un objeto vacío, `/me?fields=username` da
  // "username field is deprecated" —o sea que resuelve contra el nodo de
  // Facebook, no contra el de Instagram— y `/me/accounts` viene vacío cuando
  // la cuenta no tiene Página de Facebook, que es el caso normal con el
  // inicio de sesión unificado. No hay ningún edge que lo descubra después:
  // si no se guarda lo que llega en este canje, se pierde.
  return { token, igUserId: plano.user_id ?? envuelto?.user_id ?? null }
}

// QUÉ CUENTA DE INSTAGRAM ES LA DE ESTE TOKEN (30-12-2026).
//
// LEE ESTO ANTES DE TOCARLO, PORQUE AQUÍ YA NOS EQUIVOCAMOS UNA VEZ. Durante
// unas horas de este mismo día el código daba por imposible esta pregunta: se
// probaron diecisiete vías —`/me`, `/me/accounts`, `/me/assigned_pages`,
// `/me/assigned_business_asset_groups`, `/me/businesses`, los tres edges del
// portafolio, `graph.instagram.com`, `granular_scopes`— y ninguna contestaba,
// así que se montó un rodeo entero: preguntarle a la persona su @usuario,
// resolverlo con `business_discovery` usando el token de Libbook, y
// comprobar después que su token alcanzaba esa cuenta.
//
// ERA FALSO. `/me/assigned_instagram_accounts` lo dice directamente, sin un
// solo permiso más, y a la lista de arriba simplemente le faltaba ese edge.
// Medido contra las dos cuentas reales: el token de @libbook_app devuelve
// 17841462440296268/libbook_app y el de @lolodecordoba devuelve
// 17841400678890162/lolodecordoba.
//
// Y NO ES SOLO MÁS CÓMODO, ES MÁS SEGURO: no hay ningún dato escrito por el
// usuario del que fiarse, así que no hay nada que comprobar ni nada que
// falsificar. Meta solo asigna al token las cuentas que su dueño eligió
// compartir en la pantalla de autorización. Por eso se borraron
// `resolverCuentaPorUsuario` y `puedeLeerCuenta`, y con ellas la necesidad
// del token de Libbook para conectar a nadie.
export async function cuentaDelToken(token: string): Promise<CuentaInstagram[]> {
  const datos = await pedir<{ data?: Array<{ id?: string; username?: string }> }>(
    'me/assigned_instagram_accounts',
    token,
    'id,username'
  )

  return (datos.data ?? [])
    .filter((c): c is { id: string; username?: string } => !!c.id)
    .map((c) => ({ igUserId: c.id, username: c.username ?? '' }))
}

export async function listarMedias(
  igUserId: string,
  token: string,
  tope = 100,
  desde?: Date
): Promise<MediaInstagram[]> {
  const campos = 'id,caption,media_url,permalink,timestamp,media_type'
  let url: string | null =
    `${GRAPH}/${igUserId}/media?access_token=${encodeURIComponent(token)}` +
    `&fields=${campos}&limit=50`

  const medias: MediaInstagram[] = []

  while (url && medias.length < tope) {
    const respuesta = await fetch(url, { cache: 'no-store' })
    const cuerpo = (await respuesta.json()) as {
      data?: Array<{
        id: string
        caption?: string
        media_url?: string
        permalink?: string
        timestamp?: string
      }>
      paging?: { next?: string }
    } & RespuestaError

    if (!respuesta.ok || cuerpo.error) {
      throw new Error(cuerpo.error?.message ?? `Instagram devolvió ${respuesta.status}`)
    }

    for (const m of cuerpo.data ?? []) {
      // Nada anterior a la última sincronización: lo de antes ya se revisó.
      if (desde && m.timestamp && new Date(m.timestamp) <= desde) return medias
      medias.push({
        id: m.id,
        caption: m.caption ?? null,
        mediaUrl: m.media_url ?? null,
        permalink: m.permalink ?? null,
        publicadoEn: m.timestamp ?? null,
      })
      if (medias.length >= tope) break
    }

    url = cuerpo.paging?.next ?? null
  }

  return medias
}

// El pie de foto de la publicación en la que se dejó un comentario que nos
// menciona. Es la vía de las publicaciones antiguas, y está COMPROBADA: el
// 29-12-2026 se leyó así el pie de una publicación de 2016.
//
// Hoy no la usa nadie, porque el webhook que trae el identificador del
// comentario no entrega nada hasta que la aplicación esté publicada. Se deja
// escrita porque es la pieza que se enchufará ese día.
export async function comentarioMencionado(
  igUserId: string,
  comentarioId: string,
  token: string
): Promise<{ texto: string | null; media: MediaInstagram; autorDelPost: string } | null> {
  const campos =
    `mentioned_comment.comment_id(${comentarioId})` +
    '{id,text,timestamp,media{id,caption,media_url,permalink,timestamp,username}}'

  const r = await pedir<{
    mentioned_comment?: {
      text?: string
      media?: {
        id: string
        caption?: string
        media_url?: string
        permalink?: string
        timestamp?: string
        username?: string
      }
    }
  }>(igUserId, token, campos)

  const c = r.mentioned_comment
  if (!c?.media) return null

  return {
    texto: c.text ?? null,
    autorDelPost: c.media.username ?? '',
    media: {
      id: c.media.id,
      caption: c.media.caption ?? null,
      mediaUrl: c.media.media_url ?? null,
      permalink: c.media.permalink ?? null,
      publicadoEn: c.media.timestamp ?? null,
    },
  }
}
