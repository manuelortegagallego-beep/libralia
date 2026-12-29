import { createHmac, timingSafeEqual } from 'node:crypto'

/*
 * El webhook de Instagram: aquí llega el aviso de que alguien ha mencionado a
 * @libbook.app, en el pie de foto de un post o en un comentario.
 *
 * De momento SOLO REGISTRA lo que llega. No escribe en la base, no llama a
 * Meta y no llama a Claude. Es la prueba (c) del plan del 29-12-2026: saber
 * si el aviso llega de verdad —y en particular si llega al comentar en un post
 * PROPIO, que no está documentado ni a favor ni en contra— antes de construir
 * la cola, la migración y la pantalla de revisión.
 *
 * Lo que SÍ está escrito como quedará: la verificación de la firma. No es algo
 * que se añada después, porque sin ella cualquiera puede inventarse menciones
 * y metérselas a quien quiera en su cola.
 */

/*
 * Se responde SIEMPRE 200 y rápido. Meta no guarda las notificaciones
 * ("Webhooks do not provide a historical notification store"), así que lo que
 * no se recoja aquí se pierde: si tardamos, Meta reintenta y acabamos con el
 * mismo aviso dos veces o con ninguno. Por eso el trabajo de verdad irá
 * después, leyendo de la cola, y nunca dentro de esta función.
 *
 * Y NO lleva `export const dynamic = 'force-dynamic'`, que es lo primero que
 * uno escribe aquí: este proyecto usa `cacheComponents` y las dos cosas son
 * incompatibles — el build falla con "Route segment config dynamic is not
 * compatible with nextConfig.cacheComponents". No hace falta: el POST nunca
 * se cachea, y el GET lee la query, que ya lo hace dinámico. Ojo, porque ni
 * `tsc` ni `eslint` lo cazan; solo el build.
 */

/**
 * Comprueba la cabecera X-Hub-Signature-256 contra el cuerpo crudo.
 *
 * Tiene que ser el cuerpo CRUDO, tal y como llegó: si se parsea a JSON y se
 * vuelve a serializar, cambia un espacio o el orden de una clave y el HMAC ya
 * no coincide.
 */
function firmaValida(cuerpo: string, cabecera: string | null, secreto: string): boolean {
  if (!cabecera?.startsWith('sha256=')) return false
  const esperada = createHmac('sha256', secreto).update(cuerpo).digest('hex')
  const recibida = cabecera.slice('sha256='.length)
  // Las dos son hex de 64 caracteres; si no, timingSafeEqual lanzaría por
  // longitudes distintas en vez de devolver false.
  if (recibida.length !== esperada.length) return false
  return timingSafeEqual(Buffer.from(recibida, 'hex'), Buffer.from(esperada, 'hex'))
}

// GET: la comprobación que hace Meta al dar de alta la URL en el panel. Manda
// un reto y espera que se le devuelva tal cual, en texto plano, pero solo si
// el token coincide con el que se escribió allí.
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const modo = searchParams.get('hub.mode')
  const token = searchParams.get('hub.verify_token')
  const reto = searchParams.get('hub.challenge')

  const esperado = process.env.INSTAGRAM_VERIFY_TOKEN
  if (!esperado) {
    console.error('[instagram] falta INSTAGRAM_VERIFY_TOKEN')
    return new Response('sin configurar', { status: 500 })
  }

  if (modo === 'subscribe' && token === esperado && reto) {
    console.log('[instagram] verificacion del webhook: OK')
    return new Response(reto, {
      status: 200,
      headers: { 'content-type': 'text/plain' },
    })
  }

  // Sin distinguir qué ha fallado: decir "el token no coincide" le confirmaría
  // a quien sondea que la URL es la buena.
  console.warn('[instagram] verificacion rechazada')
  return new Response('no', { status: 403 })
}

// POST: el aviso de verdad.
export async function POST(request: Request) {
  const secreto = process.env.INSTAGRAM_APP_SECRET
  if (!secreto) {
    console.error('[instagram] falta INSTAGRAM_APP_SECRET')
    return new Response('sin configurar', { status: 500 })
  }

  const cuerpo = await request.text()
  if (!firmaValida(cuerpo, request.headers.get('x-hub-signature-256'), secreto)) {
    console.warn('[instagram] firma invalida, descartado')
    return new Response('no', { status: 401 })
  }

  /*
   * Durante la prueba se vuelca el aviso entero, que es justo lo que hay que
   * aprender: qué campos trae y si distingue una mención en el pie de foto de
   * una en un comentario. El payload documentado solo lleva identificadores
   * (comment_id, media_id), no texto de nadie, así que esto no saca contenido
   * a un sitio donde no debería estar (§4.9). Cuando esté la cola, este
   * console.log se va.
   */
  console.log('[instagram] aviso recibido:', cuerpo)

  return new Response('ok', { status: 200 })
}
