// Rellena `editions.pages` de las ediciones que entraron sin ese dato.
// Puntual, no es una migración: lee de Google Books y escribe con la clave de
// servicio, igual que rellenar-categorias.mjs.
//
//   node scripts/rellenar-paginas.mjs            # ensayo, no escribe nada
//   node scripts/rellenar-paginas.mjs --escribir # escribe
//   node scripts/rellenar-paginas.mjs --escribir --todas
//   node scripts/rellenar-paginas.mjs --limite 20   # para medir antes de soltarlo
//
// Sin --todas solo toca las ediciones de obras que alguien tiene, que son las
// que salen en las estadísticas de alguien.
//
// POR QUÉ EXISTE (27-12-2026). Estadísticas decía "0 páginas leídas": la causa
// principal era que ninguna lectura guardaba con qué edición fue, y eso ya está
// arreglado leyendo las páginas de la obra. Pero quedaba la segunda mitad del
// problema, que es esta: de 620 obras, 493 no tenían páginas en ninguna
// edición, porque Google no devuelve `pageCount` en todos los volúmenes y el
// alta guarda lo que le den (src/lib/catalogo/google-books.ts).
//
// DOS DIFERENCIAS DELIBERADAS CON rellenar-categorias.mjs, y las dos importan:
//
//   1. Se itera por EDICIÓN, no por obra. Las páginas son de la edición: dos
//      ediciones del mismo libro tienen distinto número y escribir en la que no
//      es sería inventarse el dato de esa.
//
//   2. NO HAY RAMA "POR TÍTULO". Aquella la tiene y aquí sería un error:
//      buscar "Patria" en Google devuelve tres volúmenes distintos (CLAUDE.md
//      §5.2), así que el `pageCount` que volviera podría ser el de otro libro.
//      Una categoría equivocada se ve y molesta; un número de páginas
//      equivocado no se ve y falsea una estadística con una cifra concreta, que
//      es peor. Solo se pregunta por id de volumen (exacto) y por ISBN-13.
//
// Y un filtro de sanidad: se rechaza lo que no parezca un libro (menos de 8
// páginas o más de 10.000). Google devuelve pageCount 1 ó 2 para los extractos
// promocionales que cuela como volúmenes.

import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const escribir = process.argv.includes('--escribir')
const todas = process.argv.includes('--todas')
const iLimite = process.argv.indexOf('--limite')
const limite = iLimite >= 0 ? Number(process.argv[iLimite + 1]) : Infinity

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n')
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].trim()])
)

const url = env.NEXT_PUBLIC_SUPABASE_URL
const service = env.SUPABASE_SERVICE_ROLE_KEY
const googleKey = env.GOOGLE_BOOKS_API_KEY

if (!url || !service || !googleKey) {
  console.error('Faltan NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o GOOGLE_BOOKS_API_KEY en .env.local')
  process.exit(1)
}

const db = createClient(url, service, { auth: { persistSession: false } })

// Los fixtures de la batería acaban en un sufijo aleatorio ("Ancla libro 1
// c04b0", "Cara 9zpm1"): no son libros y gastar una llamada en ellos es tirar
// cuota. Misma heurística que scripts/pendientes-de-categorizar.mjs.
const esFixture = (titulo) => /\s[a-z0-9]{5,6}$/.test((titulo ?? '').trim())

const ediciones = []
for (let desde = 0; ; desde += 1000) {
  const { data, error } = await db
    .from('editions')
    .select('id, work_id, isbn13, pages, works ( original_title, title_es, data_source, user_books ( id ) )')
    .is('pages', null)
    .range(desde, desde + 999)
  if (error) {
    console.error('No se han podido leer las ediciones:', error.message)
    process.exit(1)
  }
  ediciones.push(...(data ?? []))
  if ((data ?? []).length < 1000) break
}

const candidatas = ediciones
  .filter((e) => e.works)
  .filter((e) => !esFixture(e.works.title_es ?? e.works.original_title))
  .filter((e) => todas || (e.works.user_books ?? []).length > 0)

// external_identifiers no cuelga de works por clave ajena (usa entity_type +
// entity_id), así que se pide aparte.
const idsVolumen = new Map()
const workIds = [...new Set(candidatas.map((e) => e.work_id))]
for (let i = 0; i < workIds.length; i += 200) {
  const { data: ext } = await db
    .from('external_identifiers')
    .select('entity_id, identifier')
    .eq('entity_type', 'work')
    .eq('provider', 'google_books')
    .in('entity_id', workIds.slice(i, i + 200))
  for (const e of ext ?? []) idsVolumen.set(e.entity_id, e.identifier)
}

const tanda = candidatas.slice(0, limite)

console.log(`${candidatas.length} ediciones sin páginas${todas ? '' : ' de obras que alguien tiene'}.`)
if (tanda.length < candidatas.length) console.log(`Se van a mirar ${tanda.length} (--limite).`)
console.log(escribir ? 'Modo escritura.' : 'Ensayo: no se escribe nada. Añade --escribir para hacerlo.')
console.log('')

let conPaginas = 0
let sinDato = 0
let rechazadas = 0
let fallos = 0
let sinNadaQuePreguntar = 0

for (const [i, ed] of tanda.entries()) {
  // El respiro va AQUÍ, antes de preguntar, y no al final del camino feliz,
  // que es donde estaba: las vueltas que terminaban en `continue` (Google no
  // trae el dato, o falla) se lo saltaban, así que una racha de esas salía
  // disparada y Google cortaba por ritmo con un 429. Pasó: 37 de 375 se
  // perdieron así en la primera pasada.
  if (i > 0) await new Promise((r) => setTimeout(r, 150))

  const titulo = ed.works.title_es ?? ed.works.original_title
  const volumen = idsVolumen.get(ed.work_id)

  if (!volumen && !ed.isbn13) {
    sinNadaQuePreguntar++
    continue
  }

  let pages = null
  try {
    pages = await paginasDeGoogle({ isbn: ed.isbn13, volumen })
  } catch (e) {
    fallos++
    console.log(`  ! ${titulo}: ${e.message}`)
    continue
  }

  if (pages == null) {
    sinDato++
    continue
  }
  if (pages < 8 || pages > 10000) {
    rechazadas++
    console.log(`  – ${titulo}: ${pages} páginas, no parece un libro`)
    continue
  }

  console.log(`  ✓ ${titulo}: ${pages} páginas`)
  conPaginas++

  if (escribir) {
    const { error: errUpd } = await db.from('editions').update({ pages }).eq('id', ed.id)
    if (errUpd) {
      // Si no se ha guardado, NO cuenta como rellenada: el recuento tiene que
      // decir lo que hay en la base, no lo que se llegó a leer de Google.
      conPaginas--
      fallos++
      console.log(`    ! no se ha podido guardar: ${errUpd.message}`)
    }
  }
}

console.log('')
console.log(`Con páginas: ${conPaginas} · Google no las da: ${sinDato} · descartadas por absurdas: ${rechazadas} · sin ISBN ni id de Google: ${sinNadaQuePreguntar} · fallos: ${fallos}`)
const preguntadas = conPaginas + sinDato + rechazadas
if (preguntadas > 0) {
  console.log(`Cobertura: ${Math.round((100 * conPaginas) / preguntadas)} % de las que se han podido preguntar.`)
}
if (!escribir) console.log('No se ha escrito nada (ensayo).')

async function paginasDeGoogle({ isbn, volumen }) {
  // El id de volumen es exacto: identifica ESE volumen y no otro. El ISBN-13
  // también identifica una edición concreta. No hay tercera vía a propósito
  // (ver la cabecera).
  if (volumen) {
    const r = await pedir(`https://www.googleapis.com/books/v1/volumes/${encodeURIComponent(volumen)}?country=ES&key=${googleKey}`)
    const n = r?.volumeInfo?.pageCount
    if (typeof n === 'number' && n > 0) return n
  }
  if (isbn) {
    const r = await pedir(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}&country=ES&key=${googleKey}`)
    const n = r?.items?.[0]?.volumeInfo?.pageCount
    if (typeof n === 'number' && n > 0) return n
  }
  return null
}

async function pedir(url, reintento = false) {
  const res = await fetch(url)
  if (!res.ok) {
    if (res.status === 429) {
      // Google limita por RITMO además de por cuota diaria, y el de ritmo se
      // pasa esperando. Se reintenta una vez; si vuelve a cortar, es la cuota
      // y entonces sí hay que parar.
      if (reintento) throw new Error('Google ha cortado por cuota (429)')
      await new Promise((r) => setTimeout(r, 3000))
      return pedir(url, true)
    }
    return null
  }
  return res.json()
}
