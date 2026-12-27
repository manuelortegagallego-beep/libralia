// Qué obras faltan por categorizar a mano (CLAUDE.md §6).
//
//   node scripts/pendientes-de-categorizar.mjs            # las que tiene alguien
//   node scripts/pendientes-de-categorizar.mjs --todas    # + las del catálogo que no tiene nadie
//   node scripts/pendientes-de-categorizar.mjs --csv      # listas para pegar en el CSV
//
// POR QUÉ EXISTE. `works.categories_reviewed_at` ya impedía que Google
// repisara lo revisado, pero eso protege los DATOS, no el TRABAJO: sin una
// forma versionada de preguntar «¿qué queda?», la siguiente tanda empezaría
// releyendo las 132 obras ya hechas para averiguar cuáles faltan. Este script
// es esa pregunta, y por eso vive en el repo y no en un fichero de usar y
// tirar.
//
// NO ESCRIBE NADA. Solo lee.

import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const todas = process.argv.includes('--todas')
const comoCsv = process.argv.includes('--csv')

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n')
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].trim()])
)

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})

const pedir = async (consulta) => {
  const { data, error } = await consulta
  if (error) {
    console.error('Error leyendo la base:', error.message)
    process.exit(1)
  }
  return data
}

// Los fixtures de la batería de Playwright NO son libros («Ancla libro 1
// c04b0», «Cara 9zpm1», «Libro stats uno 22tl1j»). Se reconocen por el
// sufijo de 5-6 caracteres al azar que les ponen los scripts. Y OJO: algunos
// llevan categorías puestas A PROPÓSITO para probar Estadísticas, así que no
// solo no hay que categorizarlos: no hay que tocarlos.
const esFixture = (titulo) => /\s[a-z0-9]{5,6}$/.test(titulo.trim())

const [works, userBooks, perfiles] = await Promise.all([
  (async () => {
    const filas = []
    for (let i = 0; ; i += 1000) {
      const trozo = await pedir(
        db
          .from('works')
          .select('id, original_title, title_es, data_source, verified, categories_reviewed_at')
          .is('categories_reviewed_at', null)
          .range(i, i + 999)
      )
      filas.push(...trozo)
      if (trozo.length < 1000) break
    }
    return filas
  })(),
  pedir(db.from('user_books').select('work_id, user_id')),
  pedir(db.from('profiles').select('id, is_test')),
])

const personas = new Set(perfiles.filter((p) => !p.is_test).map((p) => p.id))
const deAlguien = new Set(userBooks.map((r) => r.work_id))
const dePersona = new Set(userBooks.filter((r) => personas.has(r.user_id)).map((r) => r.work_id))

const ids = works.map((w) => w.id)
const autores = {}
if (ids.length > 0) {
  const contribs = []
  for (let i = 0; i < ids.length; i += 200) {
    contribs.push(
      ...(await pedir(
        db
          .from('work_contributors')
          .select('work_id, person_id, position, role')
          .in('work_id', ids.slice(i, i + 200))
      ))
    )
  }
  const personasCat = await pedir(db.from('persons').select('id, name'))
  const nombre = Object.fromEntries(personasCat.map((p) => [p.id, p.name]))
  for (const c of contribs.filter((c) => c.role === 'author').sort((a, b) => a.position - b.position)) {
    if (!autores[c.work_id]) autores[c.work_id] = nombre[c.person_id]
  }
}

const pendientes = works
  .map((w) => ({
    id: w.id,
    titulo: (w.title_es || w.original_title || '?').replace(/\s+/g, ' ').trim(),
    autor: autores[w.id] || 'sin autor',
    manual: w.data_source === 'user',
    dePersona: dePersona.has(w.id),
    deAlguien: deAlguien.has(w.id),
  }))
  .filter((w) => !esFixture(w.titulo))
  .filter((w) => todas || w.deAlguien)
  .sort((a, b) => Number(b.dePersona) - Number(a.dePersona) || a.titulo.localeCompare(b.titulo, 'es'))

const fixtures = works.filter((w) => esFixture((w.title_es || w.original_title || '').trim())).length

if (comoCsv) {
  // Listas para pegar en categorias-revisadas.csv: solo falta rellenar los
  // slugs entre los dos `;`.
  for (const w of pendientes) {
    let t = w.titulo.replace(/;/g, ',')
    if (t.length > 62) t = t.slice(0, 61) + '…'
    console.log(`${w.id};;${t} — ${w.autor}`)
  }
} else {
  const dePersonas = pendientes.filter((w) => w.dePersona)
  const resto = pendientes.filter((w) => !w.dePersona)

  const pinta = (titulo, lista) => {
    if (lista.length === 0) return
    console.log(`\n--- ${titulo} (${lista.length}) ---`)
    for (const w of lista) {
      console.log(`  ${w.manual ? '[manual] ' : ''}${w.titulo.slice(0, 64)} — ${w.autor}`)
    }
  }

  pinta('En la biblioteca de alguna persona real', dePersonas)
  pinta(todas ? 'En el catálogo, sin que nadie las tenga' : 'Solo en bibliotecas de cuentas de prueba', resto)

  console.log(`\n${pendientes.length} obras sin revisar.`)
  if (fixtures > 0) console.log(`(${fixtures} fixtures de la batería fuera de la cuenta: no son libros.)`)
  if (!todas) console.log('Con --todas salen también las de catálogo que no tiene nadie.')
  console.log('Con --csv salen en el formato de categorias-revisadas.csv.')
}
