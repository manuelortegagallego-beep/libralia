// Rellena `works.description` de las obras que todavía no la tienen.
// Puntual, no es una migración: lee de Google Books y escribe con la clave de
// servicio, igual que rellenar-paginas.mjs y rellenar-categorias.mjs.
//
//   node scripts/rellenar-sinopsis.mjs             # ensayo, no escribe nada
//   node scripts/rellenar-sinopsis.mjs --escribir  # escribe
//   node scripts/rellenar-sinopsis.mjs --escribir --todas
//   node scripts/rellenar-sinopsis.mjs --limite 20 # para medir antes de soltarlo
//
// Sin --todas solo toca las obras que alguien tiene en su biblioteca, que son
// las que de verdad se abren.
//
// POR QUÉ EXISTE, Y POR QUÉ NO SE HA EJECUTADO (28-12-2026). La sinopsis se
// pide sola la primera vez que alguien abre el modal de un libro, y se guarda
// (src/lib/sinopsis.ts), así que el catálogo se va rellenando con el uso y
// nadie espera dos veces. Este script es para adelantar ese trabajo de golpe
// el día que se quiera; por decisión del 28-12-2026 se deja escrito y sin
// lanzar.
//
// SOLO POR ID DE VOLUMEN Y POR ISBN-13, NUNCA POR TÍTULO, y es la misma razón
// que en rellenar-paginas.mjs: buscar "Patria" en Google devuelve tres
// volúmenes distintos (CLAUDE.md §5.2), así que la sinopsis que volviera
// podría ser la de otro libro. Y una sinopsis equivocada es peor que ninguna:
// se lee como un hecho sobre ese libro.
//
// LA FECHA SE ESCRIBE AUNQUE NO HAYA TEXTO. `description_fetched_at` dice
// "ya se preguntó": sin eso, una obra de la que Google no sabe nada volvería
// a gastar una llamada en cada visita y en cada pasada de este script.
//
// EL RESPIRO ENTRE LLAMADAS VA EN TODAS LAS VUELTAS, no al final del camino
// feliz. En rellenar-paginas.mjs estaba al final y las vueltas que terminaban
// en `continue` salían disparadas: Google corta entonces por RITMO, no por
// cuota, y se perdieron 37 de 375 obras.
//
// CUOTA: 1.000 llamadas al día. Un 429 que se repite tras el reintento es la
// cuota diaria; entonces hay que parar y seguir mañana.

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

const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

// La misma limpieza que src/lib/sinopsis.ts, y escrita dos veces a sabiendas:
// un script puntual no debe arrastrar el build de Next para una función de
// diez líneas. Si una cambia, la otra también.
function limpiar(bruto) {
  return bruto
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 5000)
}

async function pedirGoogle(ruta) {
  for (const intento of [1, 2]) {
    let res
    try {
      res = await fetch(`https://www.googleapis.com/books/v1/${ruta}&country=ES&key=${googleKey}`)
    } catch {
      return { error: 'red' }
    }
    if (res.status === 429) {
      if (intento === 1) {
        await dormir(3000)
        continue
      }
      return { error: 'cuota' }
    }
    if (!res.ok) return { error: `http ${res.status}` }
    return { json: await res.json() }
  }
  return { error: 'cuota' }
}

async function sinopsisPorVolumen(volumeId) {
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(volumeId)) return { texto: null }
  const r = await pedirGoogle(`volumes/${encodeURIComponent(volumeId)}?`)
  if (r.error) return { error: r.error }
  return { texto: r.json?.volumeInfo?.description ?? null }
}

async function sinopsisPorIsbn(isbn13) {
  if (!/^97[89][0-9]{10}$/.test(isbn13)) return { texto: null }
  const r = await pedirGoogle(`volumes?q=isbn:${isbn13}`)
  if (r.error) return { error: r.error }
  return { texto: r.json?.items?.[0]?.volumeInfo?.description ?? null }
}

async function main() {
  // Las obras sin sinopsis y a las que nunca se les ha preguntado.
  let q = db
    .from('works')
    .select('id, original_title, title_es, editions ( isbn13 )')
    .is('description', null)
    .is('description_fetched_at', null)
    .order('created_at', { ascending: true })

  const { data: obras, error } = await q
  if (error) {
    console.error('No se han podido leer las obras:', error.message)
    process.exit(1)
  }

  // Qué obras tiene alguien, para el modo por defecto.
  let conDuenno = null
  if (!todas) {
    const { data } = await db.from('user_books').select('work_id')
    conDuenno = new Set((data ?? []).map((f) => f.work_id))
  }

  // Los ids de volumen de Google, en un solo viaje.
  const { data: externos } = await db
    .from('external_identifiers')
    .select('entity_id, identifier')
    .eq('entity_type', 'work')
    .eq('provider', 'google')
  const volumenPorObra = new Map((externos ?? []).map((e) => [e.entity_id, e.identifier]))

  const candidatas = obras
    .filter((o) => (conDuenno ? conDuenno.has(o.id) : true))
    .slice(0, limite)

  console.log(
    `${obras.length} obras sin sinopsis; ${candidatas.length} en esta pasada` +
      (escribir ? '' : ' (ENSAYO: no se escribe nada)')
  )

  let conTexto = 0
  let sinTexto = 0
  let saltadas = 0

  for (const obra of candidatas) {
    // El respiro, ARRIBA: ver la cabecera.
    await dormir(400)

    const titulo = obra.title_es || obra.original_title
    const volumeId = volumenPorObra.get(obra.id)
    const isbn13 = (obra.editions ?? []).map((e) => e.isbn13).find(Boolean)

    let r = { texto: null }
    if (volumeId) r = await sinopsisPorVolumen(volumeId)
    if (!r.error && !r.texto && isbn13) {
      await dormir(400)
      r = await sinopsisPorIsbn(isbn13)
    }

    if (r.error === 'cuota') {
      console.error('\nGoogle corta por cuota. Parar aquí y seguir mañana.')
      break
    }
    if (r.error) {
      // Un fallo de red NO marca la obra como preguntada: se vuelve a pasar.
      saltadas++
      console.log(`  ?  ${titulo} — ${r.error}`)
      continue
    }

    const texto = r.texto ? limpiar(r.texto) : null
    if (texto) {
      conTexto++
      console.log(`  ✓  ${titulo} — ${texto.length} caracteres`)
    } else {
      sinTexto++
      console.log(`  ·  ${titulo} — sin sinopsis en Google`)
    }

    if (escribir) {
      const { error: e } = await db
        .from('works')
        .update({
          description: texto,
          description_source: texto ? 'google' : null,
          description_fetched_at: new Date().toISOString(),
        })
        .eq('id', obra.id)
      if (e) console.error(`  !  ${titulo} — no se ha podido guardar: ${e.message}`)
    }
  }

  console.log(
    `\n${conTexto} con sinopsis, ${sinTexto} sin ella en Google, ${saltadas} sin preguntar (se vuelven a pasar).`
  )
  if (!escribir) console.log('ENSAYO: no se ha escrito nada. Repetir con --escribir.')
}

main()
