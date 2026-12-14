// Rellena la categoría de las obras de catálogo que entraron antes de que la
// guardáramos. Puntual, no es una migración: lee de Google Books y escribe en
// work_genres con la clave de servicio.
//
//   node scripts/rellenar-categorias.mjs            # ensayo, no escribe nada
//   node scripts/rellenar-categorias.mjs --escribir # escribe
//   node scripts/rellenar-categorias.mjs --escribir --todas
//
// Sin --todas solo toca las obras que alguien tiene en su biblioteca, que son
// las que se ven; las demás se rellenarán solas la próxima vez que alguien las
// añada (completarCategorias en src/lib/catalogo-alta.ts).
//
// Gasta una llamada a Google por obra: la cuota gratuita son 1000 al día.

import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { generosDesdeCategorias } from '../src/lib/catalogo/categorias.ts'

const escribir = process.argv.includes('--escribir')
const todas = process.argv.includes('--todas')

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

const { data: generos } = await db.from('genres').select('id, slug')
const idPorSlug = new Map((generos ?? []).map((g) => [g.slug, g.id]))

// Obras de catálogo sin ninguna categoría.
const { data: obras, error } = await db
  .from('works')
  .select('id, original_title, data_source, work_genres ( genre_id ), editions ( isbn13 ), user_books ( id )')
  .eq('data_source', 'catalog')

if (error) {
  console.error('No se han podido leer las obras:', error.message)
  process.exit(1)
}

const candidatas = (obras ?? [])
  .filter((w) => (w.work_genres ?? []).length === 0)
  .filter((w) => todas || (w.user_books ?? []).length > 0)

// external_identifiers no cuelga de works por clave ajena (usa
// entity_type + entity_id), así que se pide aparte.
const idsVolumen = new Map()
for (let i = 0; i < candidatas.length; i += 200) {
  const lote = candidatas.slice(i, i + 200).map((w) => w.id)
  const { data: ext } = await db
    .from('external_identifiers')
    .select('entity_id, provider, identifier')
    .eq('entity_type', 'work')
    .eq('provider', 'google_books')
    .in('entity_id', lote)
  for (const e of ext ?? []) idsVolumen.set(e.entity_id, e.identifier)
}

console.log(`${candidatas.length} obras sin categoría${todas ? '' : ' y en la biblioteca de alguien'}.`)
console.log(escribir ? 'Modo escritura.' : 'Ensayo: no se escribe nada. Añade --escribir para hacerlo.')

let conCategoria = 0
let sinCategoria = 0
let fallos = 0

for (const obra of candidatas) {
  const isbn = (obra.editions ?? []).map((e) => e.isbn13).find(Boolean)
  const volumen = idsVolumen.get(obra.id)

  let crudas = []
  try {
    crudas = await categoriasDeGoogle({ isbn, volumen, titulo: obra.original_title })
  } catch (e) {
    fallos++
    console.log(`  ! ${obra.original_title}: ${e.message}`)
    continue
  }

  const slugs = generosDesdeCategorias(crudas)
  if (slugs.length === 0) {
    sinCategoria++
    console.log(`  – ${obra.original_title}: sin categoría utilizable ${JSON.stringify(crudas)}`)
    continue
  }

  const ids = slugs.map((s) => idPorSlug.get(s)).filter((n) => typeof n === 'number')
  console.log(`  ✓ ${obra.original_title}: ${slugs.join(', ')}`)
  conCategoria++

  if (escribir && ids.length > 0) {
    const { error: errIns } = await db
      .from('work_genres')
      .insert(ids.map((genre_id) => ({ work_id: obra.id, genre_id })))
    if (errIns) {
      fallos++
      console.log(`    ! no se ha podido guardar: ${errIns.message}`)
    }
  }

  // Un respiro entre llamadas, para no castigar la cuota de golpe.
  await new Promise((r) => setTimeout(r, 120))
}

console.log(`\nCon categoría: ${conCategoria} · sin categoría utilizable: ${sinCategoria} · fallos: ${fallos}`)
if (!escribir) console.log('No se ha escrito nada (ensayo).')

async function categoriasDeGoogle({ isbn, volumen, titulo }) {
  // Primero por el id de volumen, que es exacto; luego por ISBN; y de último
  // recurso por título, que puede equivocarse de libro.
  if (volumen) {
    const r = await pedir(`https://www.googleapis.com/books/v1/volumes/${encodeURIComponent(volumen)}?country=ES&key=${googleKey}`)
    if (r?.volumeInfo?.categories) return r.volumeInfo.categories
  }
  if (isbn) {
    const r = await pedir(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}&country=ES&key=${googleKey}`)
    const c = r?.items?.[0]?.volumeInfo?.categories
    if (c) return c
  }
  if (titulo) {
    const r = await pedir(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(titulo)}&maxResults=1&printType=books&country=ES&key=${googleKey}`)
    const c = r?.items?.[0]?.volumeInfo?.categories
    if (c) return c
  }
  return []
}

async function pedir(url) {
  const res = await fetch(url)
  if (!res.ok) {
    if (res.status === 429) throw new Error('Google ha cortado por cuota (429)')
    return null
  }
  return res.json()
}
