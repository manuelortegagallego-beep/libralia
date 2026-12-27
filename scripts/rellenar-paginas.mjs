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
//
// OPEN LIBRARY COMO RESERVA (27-12-2026), en dos vías y por ese orden:
//
//   1. Por ISBN (`api/books`), que identifica la edición exacta. SIN RIESGO, y
//      en lotes de 40 ISBN por llamada. Medido sobre los 162 que quedaban:
//      Open Library conoce 1. Se deja porque es casi gratis y es la única vía
//      exacta, pero no es la que cubre.
//
//   2. Por su BUSCADOR (`search.json` con title + author), que agrupa por obra
//      y da `number_of_pages_median`. Medido sobre 20: encuentra 9. Esta es la
//      que cubre y la que tiene riesgo, porque busca en vez de identificar.
//
// EL FRENO DE LA VÍA 2 NO ES OPCIONAL, y sale de un fallo medido: buscando
// "Charlie y la fábrica de chocolate" de Roald Dahl, Open Library devuelve "El
// delicioso cuaderno de actividades", con 20 páginas. Es material derivado del
// mismo autor, no el libro. Escribir eso habría sido exactamente lo que la
// cabecera dice evitar. Así que el título devuelto tiene que PARECERSE al
// nuestro —uno contiene al otro tras normalizar con `normalizarTitulo`, la
// misma del aviso de duplicados (src/lib/sugerencias.ts)— y el autor tiene que
// coincidir. Lo que no pasa el freno se descarta y se dice en pantalla.
//
// Y HAY UN SEGUNDO FRENO, POR GÉNERO, que hace falta aunque el ISBN sea
// exacto: Open Library dice que "Aristóteles y Dante descubren los secretos
// del universo" (ISBN 9786070726309) tiene 32 páginas, y tiene unas 360. Es
// una ficha mal rellenada con el título correcto, así que el freno de arriba
// no la caza. Un mínimo global no vale, porque un álbum infantil de 32 páginas
// sí existe: el umbral depende de la categoría, que desde el 27-12-2026
// tienen todas las obras del catálogo (CLAUDE.md §6). En infantil, cómic,
// poesía, teatro y cuento se admite desde 8; en lo demás, desde 50 — una
// "novela" de 40 páginas o es un relato, y entonces estaría en cuento, o es un
// dato malo.

import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { normalizarTitulo } from '../src/lib/sugerencias.ts'

// Open Library pide identificarse con un User-Agent descriptivo (CLAUDE.md §6).
const UA_OPEN_LIBRARY = 'Libbook/0.1 (+https://github.com/manuelortegagallego-beep/libralia)'

// Géneros en los que un libro de muy pocas páginas es normal: un álbum
// ilustrado tiene 32, un cómic 48, un poemario o una obra de teatro pueden ser
// finos. En el resto, menos de 50 páginas es una ficha mal rellenada (ver la
// cabecera). Sin categoría se aplica el umbral estricto: desde el 27-12-2026
// todas las obras del catálogo tienen una, así que no tenerla es raro.
const GENEROS_CORTOS = new Set(['infantil', 'comic', 'poesia', 'teatro', 'cuento'])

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
    .select(
      'id, work_id, isbn13, pages, works ( original_title, title_es, data_source,' +
        ' user_books ( id ), work_contributors ( position, persons ( name ) ),' +
        ' work_genres ( genres ( slug ) ) )'
    )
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

// Vía 1 de Open Library: por ISBN y EN LOTE (40 por llamada), antes del bucle.
// Identifica la edición exacta, así que no necesita freno. Se pide de una vez
// para no gastar una llamada por obra en algo que cubre poco.
const paginasPorIsbn = new Map()
const isbnsTanda = [...new Set(tanda.map((e) => e.isbn13).filter(Boolean))]
for (let i = 0; i < isbnsTanda.length; i += 40) {
  const lote = isbnsTanda.slice(i, i + 40)
  try {
    const res = await fetch(
      `https://openlibrary.org/api/books?bibkeys=${lote.map((n) => `ISBN:${n}`).join(',')}&format=json&jscmd=data`,
      { headers: { 'User-Agent': UA_OPEN_LIBRARY } }
    )
    if (!res.ok) continue
    const data = await res.json()
    for (const n of lote) {
      const p = data[`ISBN:${n}`]?.number_of_pages
      if (typeof p === 'number' && p > 0) paginasPorIsbn.set(n, p)
    }
  } catch {
    // Open Library caída o lenta: no es motivo para abortar, Google ya ha
    // hecho lo suyo y esta es la reserva.
  }
  await new Promise((r) => setTimeout(r, 1200))
}
if (isbnsTanda.length > 0) {
  console.log(`Open Library por ISBN: conoce ${paginasPorIsbn.size} de ${isbnsTanda.length}.`)
}

console.log(`${candidatas.length} ediciones sin páginas${todas ? '' : ' de obras que alguien tiene'}.`)
if (tanda.length < candidatas.length) console.log(`Se van a mirar ${tanda.length} (--limite).`)
console.log(escribir ? 'Modo escritura.' : 'Ensayo: no se escribe nada. Añade --escribir para hacerlo.')
console.log('')

let conPaginas = 0
let sinDato = 0
let rechazadas = 0
let fallos = 0
let sinNadaQuePreguntar = 0
let deOpenLibrary = 0
let frenadas = 0
let googleCaido = 0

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
  let fuente = 'Google'
  try {
    pages = await paginasDeGoogle({ isbn: ed.isbn13, volumen })
  } catch (e) {
    // Que Google falle NO termina la vuelta: para eso está la reserva. Antes
    // hacía `continue` aquí, y con la cuota diaria agotada (1000 llamadas) se
    // perdieron 43 obras que Open Library sí tenía. Se anota y se sigue.
    googleCaido++
    if (googleCaido === 1) console.log(`  · Google no contesta (${e.message}); se tira de Open Library.`)
  }

  // Reserva 1: Open Library por ISBN, ya pedida en lote arriba.
  if (pages == null && ed.isbn13 && paginasPorIsbn.has(ed.isbn13)) {
    pages = paginasPorIsbn.get(ed.isbn13)
    fuente = 'Open Library (ISBN)'
  }

  // Reserva 2: su buscador, con el freno de la cabecera.
  if (pages == null) {
    const autor = (ed.works.work_contributors ?? [])
      .slice()
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map((wc) => wc.persons?.name)
      .find(Boolean)
    const hallado = await buscarEnOpenLibrary(titulo, autor)
    if (hallado?.frenado) {
      frenadas++
      console.log(`  ⊘ ${titulo}: Open Library devuelve "${hallado.titulo}" — no es el mismo libro, se descarta`)
    } else if (hallado) {
      pages = hallado.pages
      fuente = 'Open Library (buscador)'
    }
  }

  if (pages == null) {
    sinDato++
    continue
  }
  const minimo = minimoSegunGenero(ed.works.work_genres)
  if (pages < minimo || pages > 10000) {
    rechazadas++
    console.log(`  – ${titulo}: ${pages} páginas, no parece un libro (mínimo ${minimo} por su categoría)`)
    continue
  }

  console.log(`  ✓ ${titulo}: ${pages} páginas${fuente === 'Google' ? '' : ` · ${fuente}`}`)
  conPaginas++
  // Se cuenta AQUÍ y no al obtener el dato: en medio está el filtro de
  // sanidad, y una obra descartada por él no debe figurar como rellenada.
  if (fuente !== 'Google') deOpenLibrary++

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
console.log(`Con páginas: ${conPaginas} (${deOpenLibrary} de ellas por Open Library) · sin dato en ninguna fuente: ${sinDato} · descartadas por absurdas: ${rechazadas} · frenadas por no ser el mismo libro: ${frenadas} · sin ISBN ni id de Google: ${sinNadaQuePreguntar} · fallos: ${fallos}`)
const preguntadas = conPaginas + sinDato + rechazadas
if (preguntadas > 0) {
  console.log(`Cobertura: ${Math.round((100 * conPaginas) / preguntadas)} % de las que se han podido preguntar.`)
}
if (googleCaido > 0) {
  console.log(`Google no contestó en ${googleCaido} de ellas (cuota diaria: 1000). Esas fueron solo a Open Library; vuelve a pasarlo mañana para completarlas.`)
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

// El buscador de Open Library, que agrupa por obra y da la mediana de páginas
// de sus ediciones. Devuelve { pages } si pasa el freno, { frenado: true } si
// encuentra algo que no es el mismo libro, y null si no encuentra nada.
async function buscarEnOpenLibrary(titulo, autor) {
  // Se recorta lo que va tras "/", "(" o ":": el catálogo guarda títulos como
  // "Un mundo sin fin / World Without End" y el buscador no los reconoce.
  const limpio = titulo.replace(/\s*[/(:].*$/, '').slice(0, 60).trim()
  if (limpio.length < 3) return null

  const q = new URLSearchParams({
    title: limpio,
    ...(autor ? { author: autor } : {}),
    fields: 'title,author_name,number_of_pages_median',
    limit: '1',
  })

  let d
  try {
    const res = await fetch(`https://openlibrary.org/search.json?${q}`, {
      headers: { 'User-Agent': UA_OPEN_LIBRARY },
    })
    if (!res.ok) return null
    d = await res.json()
  } catch {
    return null
  }

  const hit = d.docs?.[0]
  if (!hit?.number_of_pages_median) return null

  // EL FRENO. Uno de los dos títulos tiene que contener al otro una vez
  // normalizados (acentos y signos fuera), que es lo que separa "El señor de
  // los anillos — La comunidad del anillo" —el mismo libro con más detrás— de
  // "El delicioso cuaderno de actividades", que es otra cosa del mismo autor.
  const a = normalizarTitulo(limpio)
  const b = normalizarTitulo(hit.title ?? '')
  if (!a || !b || (!b.includes(a) && !a.includes(b))) {
    return { frenado: true, titulo: hit.title ?? '(sin título)' }
  }

  // Y el autor, cuando lo tenemos por los dos lados. Basta que compartan UNA
  // palabra larga del nombre, no la última: los dos catálogos escriben los
  // nombres de maneras distintas ("J.R.R. Tolkien" / "John Ronald Reuel
  // Tolkien") y en español el apellido de verdad no siempre va al final —
  // frenó en falso "El Buscón" porque el nuestro dice "Francisco Gómez de
  // Quevedo y Villegas" y el suyo "Francisco de Quevedo": comparando solo la
  // última palabra salían "villegas" contra "quevedo".
  if (autor && hit.author_name?.length) {
    const partes = normalizarTitulo(autor).split(' ').filter((w) => w.length > 3)
    const suyos = hit.author_name.map((n) => normalizarTitulo(n))
    const coincide = partes.some((w) => suyos.some((n) => n.split(' ').includes(w)))
    if (partes.length > 0 && !coincide) {
      return { frenado: true, titulo: `${hit.title} — de ${hit.author_name[0]}` }
    }
  }

  return { pages: hit.number_of_pages_median }
}


function minimoSegunGenero(workGenres) {
  const slugs = (workGenres ?? []).map((wg) => wg.genres?.slug).filter(Boolean)
  return slugs.some((s) => GENEROS_CORTOS.has(s)) ? 8 : 50
}
