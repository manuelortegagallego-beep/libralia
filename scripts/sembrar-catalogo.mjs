// Siembra el catálogo de obras desde Open Library.
//
// Se ejecuta A MANO, desde el ordenador de quien mantiene el proyecto, nunca
// desde la app: usa la clave de servicio y escribe altas de catálogo que RLS
// prohíbe a los usuarios normales (ver CLAUDE.md §6).
//
//   node scripts/sembrar-catalogo.mjs --dry-run          ver qué entraría
//   node scripts/sembrar-catalogo.mjs --limite 20        sembrar 20 obras
//   node scripts/sembrar-catalogo.mjs                    sembrar el cupo entero
//
// Por qué Open Library y no Google Books: sus datos son abiertos (CC0) y los
// términos de la API de Google Books son más restrictivos para construir un
// catálogo propio. Google se sigue usando para las consultas sueltas que hace
// cada usuario.
//
// El truco está en pedir las ediciones anidadas con language=spa: así Open
// Library devuelve la edición española concreta (título en español, editorial,
// ISBN y portada) además del título original de la obra, que es justo el
// modelo obra/edición de Libralia.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const UA = 'Libralia/0.1 (+https://github.com/manuelortegagallego-beep/libralia)'

// Open Library pide ir despacio y presentarse con un User-Agent descriptivo.
const PAUSA_MS = 1100

// Materias comprobadas una a una: las de gentilicio por país y las escritas
// en español traen autores hispanohablantes; "spanish literature" y "novela"
// traen los superventas traducidos, que es lo que la gente tiene en casa.
// Las descartadas (spanish poetry, spanish drama, catalan literature, ensayo,
// y los países con catálogo muy escaso) devolvían tesis y rarezas.
// Cada materia da unos pocos títulos conocidos y luego se agota: con cupos
// altos entraban tesis. Mejor cupo bajo y muchas materias.
const CUPO = 22
const MATERIAS = [
  'colombian literature',
  'argentine literature',
  'chilean literature',
  'mexican literature',
  'peruvian literature',
  'cuban literature',
  'uruguayan literature',
  'guatemalan literature',
  'literatura espanola',
  'novela espanola',
  'literatura mexicana',
  'literatura argentina',
  'literatura hispanoamericana',
  'latin american literature',
  'teatro espanol',
  'spanish literature',
  'novela',
  'cuentos',
  'spanish fiction',
  'ficcion',
  'novela historica',
  'novela negra',
  'ciencia ficcion',
  'literatura juvenil',
  'cuento espanol',
  'poesia espanola',
  'literatura colombiana',
  'literatura chilena',
  'literatura cubana',
  'literatura peruana',
  'literatura venezolana',
  'spanish american literature',
  'spanish american fiction',
  'mexican fiction',
  'argentine fiction',
].map((materia) => ({ materia, cupo: CUPO }))

const CAMPOS = [
  'key',
  'title',
  'author_name',
  'first_publish_year',
  'edition_count',
  'editions',
  'editions.key',
  'editions.title',
  'editions.language',
  'editions.isbn',
  'editions.publish_date',
  'editions.publisher',
  'editions.number_of_pages_median',
].join(',')

const ISBN13 = /^97[89]\d{10}$/

// Mínimo de ediciones para que una obra entre en la semilla.
const MIN_EDICIONES = 4

// Tope de obras por autor, para que la semilla sea variada.
const MAX_POR_AUTOR = 4

// Editoriales institucionales: casi todo lo suyo son tesis, actas y crítica
// académica, que no es lo que nadie va a registrar como lectura.
const EDITORIAL_INSTITUCIONAL =
  /universidad|university|universitaria|instituto|gobernaci|alcald|secretar|ministerio|fondo editorial|programa editorial|consejer|vervuert|iberoamericana editorial|peter lang|lang ag|lang gmbh|academic publishers/i

function leerEnv() {
  const ruta = path.join(RAIZ, '.env.local')
  if (!fs.existsSync(ruta)) {
    throw new Error('No encuentro .env.local en la raíz del proyecto.')
  }
  const env = {}
  for (const linea of fs.readFileSync(ruta, 'utf8').split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/)
    if (m) env[m[1]] = m[2].trim()
  }
  const url = env.NEXT_PUBLIC_SUPABASE_URL
  const clave = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !clave) {
    throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local')
  }
  return { url, clave }
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms))

async function pedir(url, intentos = 3) {
  for (let i = 1; i <= intentos; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } })
      if (res.ok) return res.json()
      // 429 y 5xx: esperar más y reintentar; el resto no se arregla insistiendo.
      if (res.status !== 429 && res.status < 500) return null
    } catch {
      // red: se reintenta igual
    }
    await espera(PAUSA_MS * i * 2)
  }
  return null
}

function anio(texto) {
  if (!texto) return null
  const m = String(texto).match(/\d{4}/)
  if (!m) return null
  const n = Number(m[0])
  return n >= 1400 && n <= 2200 ? n : null
}

// Los títulos de Open Library vienen con añadidos de la edición: la colección
// entre paréntesis, o el título en dos idiomas separados por "/". Se queda
// con el título a secas, que es lo que el lector reconoce.
function limpiarTitulo(texto) {
  let t = (texto ?? '').trim()
  // "La Metamorfosis / The Metamorphosis" -> "La Metamorfosis". También sin
  // espacio delante: "El enigma de Paris/ the Enigma of Paris".
  t = t.split(/\s*\/\s+/)[0].trim()
  // "Las Brujas (Alfaguara Infantil)" -> "Las Brujas"
  t = t.replace(/\s*\([^()]*\)\s*$/, '').trim()
  // "Odas ; & Canto secular" y demás separadores de recopilación
  t = t.replace(/\s*;.*$/, '').trim()
  // Open Library deja espacios dobles: "El  olor de la guayaba"
  t = t.replace(/\s{2,}/g, ' ')
  // "Octaedro." -> "Octaedro"
  t = t.replace(/\.$/, '').trim()
  return t
}

// Para comparar títulos sin que las tildes o las mayúsculas los hagan pasar
// por distintos: muchas ediciones escriben "El Enigma De Paris" donde la
// obra dice "El enigma de París", y no son dos títulos, es el mismo.
function normalizar(texto) {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

// De una obra de Open Library saca lo que Libralia guarda, o null si le falta
// lo imprescindible (autor y una edición española con ISBN-13).
function aObra(doc) {
  const tituloObra = limpiarTitulo(doc.title)
  const autores = (doc.author_name ?? []).map((a) => a.trim()).filter(Boolean).slice(0, 3)
  if (!tituloObra || tituloObra.length > 500 || autores.length === 0) return null

  // Cuántas ediciones tiene la obra separa el libro que la gente lee de la
  // tesis publicada una vez. Es mucho más fiable que mirar el título: las
  // materias de país se llenaban de crítica universitaria pasados los
  // primeros nombres conocidos.
  if ((doc.edition_count ?? 0) < MIN_EDICIONES) return null

  const ediciones = doc.editions?.docs ?? []
  // Se exige que la edición sea SOLO en español: con más de un idioma suelen
  // venir ediciones bilingües o mal etiquetadas (se coló un Harry Potter en
  // catalán marcado como "spa").
  const edicion = ediciones.find(
    (e) =>
      (e.language ?? []).length === 1 &&
      e.language[0] === 'spa' &&
      (e.isbn ?? []).some((i) => ISBN13.test(i))
  )
  if (!edicion) return null

  const isbn13 = (edicion.isbn ?? []).find((i) => ISBN13.test(i))
  const tituloEs = limpiarTitulo(edicion.title)
  const editorial = ((edicion.publisher ?? [])[0] ?? '').trim()
  if (EDITORIAL_INSTITUCIONAL.test(editorial)) return null

  return {
    olKey: doc.key,
    originalTitle: tituloObra,
    // Solo se guarda title_es si de verdad difiere: si son iguales, repetirlo
    // no aporta nada y la ficha enseñaría dos veces lo mismo.
    titleEs:
      tituloEs && tituloEs.length <= 500 && normalizar(tituloEs) !== normalizar(tituloObra)
        ? tituloEs
        : null,
    firstYear: anio(doc.first_publish_year),
    autores,
    isbn13,
    publisher: editorial.slice(0, 200) || null,
    edicionAnio: anio(edicion.publish_date),
    paginas:
      Number.isInteger(edicion.number_of_pages_median) && edicion.number_of_pages_median > 0
        ? edicion.number_of_pages_median
        : null,
    // Portada por ISBN: Open Library la sirve así y no hace falta descargarla
    // (CLAUDE.md §6: se guarda de dónde viene, no el archivo).
    coverUrl: `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg`,
  }
}

async function recogerCandidatos(objetivo) {
  const vistasKeys = new Set()
  const vistosIsbn = new Set()
  // Sin tope por autor, el cupo de una materia se lo llevaba el que más obras
  // tiene en Open Library (salieron diez Bolaños seguidos). La semilla busca
  // variedad, no la obra completa de nadie.
  const porAutor = new Map()
  const candidatos = []

  for (const { materia, cupo } of MATERIAS) {
    if (candidatos.length >= objetivo) break
    let recogidasDeEstaMateria = 0

    for (let pagina = 1; pagina <= 3; pagina++) {
      if (recogidasDeEstaMateria >= cupo || candidatos.length >= objetivo) break

      const url =
        'https://openlibrary.org/search.json' +
        `?subject=${encodeURIComponent(materia)}` +
        '&language=spa&sort=rating' +
        `&limit=100&page=${pagina}` +
        `&fields=${CAMPOS}`

      const data = await pedir(url)
      await espera(PAUSA_MS)
      if (!data) {
        console.log(`  ! ${materia}: la consulta falló, sigo con la siguiente`)
        break
      }

      const docs = data.docs ?? []
      if (docs.length === 0) break

      for (const doc of docs) {
        if (recogidasDeEstaMateria >= cupo || candidatos.length >= objetivo) break
        if (vistasKeys.has(doc.key)) continue

        const obra = aObra(doc)
        if (!obra) continue
        if (vistosIsbn.has(obra.isbn13)) continue

        const autor = obra.autores[0].toLowerCase()
        if ((porAutor.get(autor) ?? 0) >= MAX_POR_AUTOR) continue

        vistasKeys.add(doc.key)
        vistosIsbn.add(obra.isbn13)
        porAutor.set(autor, (porAutor.get(autor) ?? 0) + 1)
        candidatos.push({ ...obra, materia })
        recogidasDeEstaMateria++
      }
    }

    console.log(`  ${materia.padEnd(28)} ${String(recogidasDeEstaMateria).padStart(3)} obras`)
  }

  return candidatos
}

async function yaEsta(admin, obra) {
  const { data: porIsbn } = await admin
    .from('editions')
    .select('work_id')
    .eq('isbn13', obra.isbn13)
    .maybeSingle()
  if (porIsbn) return true

  const { data: porProveedor } = await admin
    .from('external_identifiers')
    .select('entity_id')
    .eq('entity_type', 'work')
    .eq('provider', 'open_library')
    .eq('identifier', obra.olKey)
    .maybeSingle()
  return Boolean(porProveedor)
}

async function idDePersona(admin, nombre, cache) {
  const clave = nombre.toLowerCase()
  if (cache.has(clave)) return cache.get(clave)

  const { data: existente } = await admin
    .from('persons')
    .select('id')
    .ilike('name', nombre)
    .maybeSingle()

  let id = existente?.id
  if (!id) {
    const { data } = await admin.from('persons').insert({ name: nombre }).select('id').single()
    id = data?.id
  }
  if (id) cache.set(clave, id)
  return id ?? null
}

async function guardar(admin, obra, cachePersonas) {
  const { data: work, error } = await admin
    .from('works')
    .insert({
      original_title: obra.originalTitle,
      title_es: obra.titleEs,
      first_year: obra.firstYear,
      // El idioma original no se sabe con fiabilidad desde aquí (Open Library
      // mezcla los idiomas de todas las ediciones), y no se inventa.
      original_language: null,
      data_source: 'catalog',
      // Semilla revisada a mano: sale en las búsquedas de todo el mundo.
      verified: true,
      created_by: null,
    })
    .select('id')
    .single()

  if (error || !work) return { ok: false, motivo: error?.message ?? 'sin id' }

  for (const [i, nombre] of obra.autores.entries()) {
    const personId = await idDePersona(admin, nombre, cachePersonas)
    if (personId) {
      await admin
        .from('work_contributors')
        .insert({ work_id: work.id, person_id: personId, role: 'author', position: i })
    }
  }

  await admin.from('editions').insert({
    work_id: work.id,
    isbn13: obra.isbn13,
    publisher: obra.publisher,
    language: 'spa',
    year: obra.edicionAnio,
    pages: obra.paginas,
    cover_provider: 'open_library',
    cover_url: obra.coverUrl,
    cover_fetched_at: new Date().toISOString(),
    verified: true,
    created_by: null,
  })

  await admin.from('external_identifiers').insert({
    entity_type: 'work',
    entity_id: work.id,
    provider: 'open_library',
    identifier: obra.olKey,
  })

  return { ok: true, id: work.id }
}

async function main() {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const iLimite = args.indexOf('--limite')
  const limite = iLimite >= 0 ? Number(args[iLimite + 1]) : 500

  if (!Number.isInteger(limite) || limite < 1) {
    throw new Error('--limite tiene que ser un entero positivo')
  }

  console.log(`\nBuscando hasta ${limite} obras en Open Library...\n`)
  const candidatos = await recogerCandidatos(limite)
  console.log(`\n${candidatos.length} candidatas tras quitar repetidas.\n`)

  if (dryRun) {
    for (const o of candidatos.slice(0, 40)) {
      const titulo = o.titleEs ? `${o.titleEs} (orig.: ${o.originalTitle})` : o.originalTitle
      console.log(
        `  ${titulo} — ${o.autores.join(', ')} | ${o.firstYear ?? '?'} | ${o.publisher ?? 'sin editorial'} | ${o.isbn13}`
      )
    }
    if (candidatos.length > 40) console.log(`  ... y ${candidatos.length - 40} más`)
    console.log('\n(--dry-run: no se ha escrito nada en la base.)\n')
    return
  }

  const { url, clave } = leerEnv()
  const admin = createClient(url, clave, { auth: { persistSession: false } })
  const cachePersonas = new Map()

  let nuevas = 0
  let repetidas = 0
  let fallos = 0

  for (const [i, obra] of candidatos.entries()) {
    if (await yaEsta(admin, obra)) {
      repetidas++
      continue
    }
    const res = await guardar(admin, obra, cachePersonas)
    if (res.ok) {
      nuevas++
    } else {
      fallos++
      console.log(`  ! ${obra.originalTitle}: ${res.motivo}`)
    }
    if ((i + 1) % 25 === 0) {
      console.log(`  ...${i + 1}/${candidatos.length} (${nuevas} nuevas)`)
    }
  }

  console.log(`\nHecho: ${nuevas} obras nuevas, ${repetidas} que ya estaban, ${fallos} fallidas.\n`)
}

main().catch((err) => {
  console.error('\nFALLO:', err.message, '\n')
  process.exitCode = 1
})
