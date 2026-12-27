// Aplica las categorías revisadas a mano (CLAUDE.md §6, 27-12-2026).
//
//   node scripts/aplicar-categorias.mjs             # ensayo, no escribe nada
//   node scripts/aplicar-categorias.mjs --escribir  # escribe
//
// Lee `scripts/categorias-revisadas.csv`, y por cada obra: borra sus
// `work_genres`, inserta las nuevas con `position` 0/1/2 y pone
// `works.categories_reviewed_at`. Es IDEMPOTENTE: volver a pasarlo deja la
// base igual.
//
// UN SOLO GUION (`-`) EN LUGAR DE LAS CATEGORÍAS significa «repasado y no le
// encaja ninguna»: borra las que tuviera y la marca igualmente. Hace falta
// porque la marca dice «esto se ha mirado», no «esto tiene categorías`: sin
// ella, un libro descartado volvería a salir como pendiente cada vez y habría
// que volver a descartarlo. Es además el estado que `completarCategorias`
// dice respetar —no repoblar desde Google una obra revisada aunque esté
// vacía—, y hasta el 27-12-2026 ese estado no se podía ni crear.
//
// POR QUÉ NO ES UNA MIGRACIÓN. Estos son datos de producción que crecen por
// tandas, no esquema. Meterlos en `supabase/migrations/` ensuciaría el
// esquema con un fichero nuevo cada vez que se revisan cincuenta libros más.
// Lo que sí fue migración es la columna, el orden y los grants
// (`20270101000000_categorias_revisadas.sql`).
//
// POR QUÉ HACE FALTAN DOS GRANTS. `service_role` no tenía `delete` sobre
// `work_genres` ni `update` sobre `works`: en este proyecto los privilegios
// de tabla son explícitos uno a uno y no se heredan. Sin ellos, el borrado
// daba `permission denied` — el mismo muro del borrado de «Jasón» el
// 26-12-2026. `authenticated` NO los recibió, que es lo que mantiene esto
// inescribible desde la aplicación.
//
// ESTO NO TOCA AUTORIZACIÓN: `genres` y `work_genres` son catálogo público
// (`using (true)`). Ninguna política cambia.

import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const escribir = process.argv.includes('--escribir')

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n')
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].trim()])
)

const url = env.NEXT_PUBLIC_SUPABASE_URL
const service = env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !service) {
  console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local')
  process.exit(1)
}

const db = createClient(url, service, { auth: { persistSession: false } })

// --- 1. Leer el CSV --------------------------------------------------------
//
// Formato, una obra por línea:
//   <uuid>;<slug>[,<slug>[,<slug>]];Título — Autor
//
// El título va AL FINAL y es solo un comentario para que el diff se pueda
// leer: el script no lo usa para nada. Las líneas vacías y las que empiezan
// por `#` se saltan.

const RUTA = new URL('./categorias-revisadas.csv', import.meta.url)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const lineas = readFileSync(RUTA, 'utf8').split(/\r?\n/)
const filas = []
const errores = []

lineas.forEach((linea, i) => {
  const n = i + 1
  const texto = linea.trim()
  if (!texto || texto.startsWith('#')) return

  const partes = texto.split(';')
  if (partes.length < 2) return errores.push(`línea ${n}: faltan campos`)

  const workId = partes[0].trim()
  const crudo = partes[1].trim()
  const descartada = crudo === '-'
  const slugs = descartada ? [] : crudo.split(',').map((s) => s.trim()).filter(Boolean)
  const titulo = (partes[2] ?? '').trim()

  if (!UUID.test(workId)) return errores.push(`línea ${n}: uuid inválido «${workId}»`)
  if (!descartada && slugs.length === 0) return errores.push(`línea ${n}: sin categorías (usa «-» si es a propósito)`)
  if (slugs.length > 3) return errores.push(`línea ${n}: ${slugs.length} categorías, el máximo son 3`)
  if (new Set(slugs).size !== slugs.length) return errores.push(`línea ${n}: categoría repetida`)

  // «Clásicos» es transversal, no un género: nunca puede ser la única ni la
  // principal de un libro (CLAUDE.md §12, decisión del 27-12-2026).
  if (slugs[0] === 'clasico') return errores.push(`línea ${n}: «clasico» no puede ser la principal`)

  filas.push({ workId, slugs, titulo, descartada, linea: n })
})

const repetidas = filas.map((f) => f.workId).filter((id, i, a) => a.indexOf(id) !== i)
for (const id of new Set(repetidas)) errores.push(`obra repetida en el CSV: ${id}`)

// --- 2. Validar contra la base, ANTES de escribir nada ---------------------

const { data: generos, error: eg } = await db.from('genres').select('id, slug')
if (eg) {
  console.error('No se pudo leer genres:', eg.message)
  process.exit(1)
}
const idPorSlug = Object.fromEntries(generos.map((g) => [g.slug, g.id]))

for (const f of filas) {
  for (const s of f.slugs) {
    if (!idPorSlug[s]) errores.push(`línea ${f.linea}: la categoría «${s}» no existe`)
  }
}

const ids = [...new Set(filas.map((f) => f.workId))]
const existentes = new Set()
for (let i = 0; i < ids.length; i += 200) {
  const { data, error } = await db.from('works').select('id').in('id', ids.slice(i, i + 200))
  if (error) {
    console.error('No se pudo leer works:', error.message)
    process.exit(1)
  }
  for (const w of data) existentes.add(w.id)
}
for (const f of filas) {
  if (!existentes.has(f.workId)) errores.push(`línea ${f.linea}: la obra ${f.workId} no existe`)
}

if (errores.length > 0) {
  console.error(`\n${errores.length} problema(s), no se escribe nada:\n`)
  for (const e of errores.slice(0, 40)) console.error('  ' + e)
  if (errores.length > 40) console.error(`  … y ${errores.length - 40} más`)
  process.exit(1)
}

console.log(`${filas.length} obras en el CSV, todas válidas.`)
if (!escribir) console.log('ENSAYO: no se escribe nada. Añade --escribir para aplicar.\n')
else console.log('ESCRIBIENDO.\n')

// --- 3. Aplicar ------------------------------------------------------------

let cambiadas = 0
let iguales = 0
let fallos = 0

for (const f of filas) {
  const { data: antes, error: ea } = await db
    .from('work_genres')
    .select('genre_id, position')
    .eq('work_id', f.workId)
    .order('position')
  if (ea) {
    console.error(`  FALLO leyendo ${f.workId}: ${ea.message}`)
    fallos++
    continue
  }

  const esperados = f.slugs.map((s) => idPorSlug[s])
  const actuales = (antes ?? []).map((r) => r.genre_id)
  const igual = actuales.length === esperados.length && actuales.every((v, i) => v === esperados[i])

  if (igual) {
    iguales++
  } else {
    const antesTxt = actuales.map((id) => generos.find((g) => g.id === id)?.slug ?? id).join(',') || '(ninguna)'
    console.log(`  ${f.titulo || f.workId}`)
    console.log(`      ${antesTxt}  ->  ${f.descartada ? '(ninguna, descartada a proposito)' : f.slugs.join(',')}`)
    cambiadas++
  }

  if (!escribir) continue

  const { error: ed } = await db.from('work_genres').delete().eq('work_id', f.workId)
  if (ed) {
    console.error(`  FALLO borrando ${f.workId}: ${ed.message}`)
    fallos++
    continue
  }

  if (esperados.length > 0) {
    const { error: ei } = await db
      .from('work_genres')
      .insert(esperados.map((genre_id, position) => ({ work_id: f.workId, genre_id, position })))
    if (ei) {
      console.error(`  FALLO insertando ${f.workId}: ${ei.message}`)
      fallos++
      continue
    }
  }

  // La marca se pone SIEMPRE, también cuando las categorías ya eran las
  // correctas: lo que dice es «esto se ha repasado a mano», no «esto ha
  // cambiado». Es lo que frena a `completarCategorias` (§6).
  const { error: eu } = await db
    .from('works')
    .update({ categories_reviewed_at: new Date().toISOString() })
    .eq('id', f.workId)
  if (eu) {
    console.error(`  FALLO marcando ${f.workId}: ${eu.message}`)
    fallos++
  }
}

console.log(`\n${cambiadas} con categorías nuevas, ${iguales} que ya estaban bien, ${fallos} fallos.`)
if (fallos > 0) process.exit(1)
