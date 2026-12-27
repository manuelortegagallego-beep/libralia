// Revisa las portadas del catálogo: quita las que no existen y deja guardada
// la versión grande donde el proveedor la sirve de verdad (27-12-2026).
//
// LAS DOS COSAS VAN JUNTAS A PROPÓSITO, porque son la misma pregunta hecha al
// mismo servidor: "¿qué imagen hay de verdad detrás de esta URL?". Separarlas
// en dos scripts sería descargar dos veces lo mismo.
//
// ───────────────────────────────────────────────────────────────────────────
// 1. LAS QUE NO EXISTEN
//
// `editions.cover_url` guarda una URL de un tercero y el alta no comprueba que
// sirva una imagen (§6: no descargamos portadas). Dos formas de fallar:
//
//   - Open Library (`covers.openlibrary.org/b/isbn/<isbn>-L.jpg`) responde
//     SIEMPRE 200, y sin cubierta devuelve un **GIF transparente de 1x1** de
//     43 bytes. La imagen "carga" y no se ve nada. A 50x70 era un hueco que no
//     se notaba; a 104x146 es un rectángulo blanco.
//   - Un 404 del proveedor para un volumen retirado.
//
// Se mide **descargando y contando los bytes**, no por cabeceras. Esto costó
// un susto: la primera versión usaba HEAD y `content-length`, y dio 379 rotas
// de 536. Eran buenas casi todas: Open Library redirige a `archive.org`, que
// no manda `content-length` en un HEAD, y `Number(null)` en JavaScript es
// **0**, no `NaN`, así que portadas de 12 a 65 KB se leían como "respuesta
// vacía". Se cazó comprobando cuatro a mano antes de escribir nada.
//
// ───────────────────────────────────────────────────────────────────────────
// 2. LAS QUE SE PUEDEN PEDIR MÁS GRANDES
//
// Google devuelve `zoom=1`, que son **128 px de ancho**. Eso valía para una
// fila de 50 px, pero una tarjeta de 104 px en un móvil a 3x necesita 312: la
// portada se veía estirada y borrosa. `zoom=2` da 300x421 por 16 KB.
//
// PERO NO SE PUEDE SUBIR A CIEGAS, y esto también está medido: en los
// volúmenes sin vista previa, Google contesta a `zoom=2` con su imagen gris de
// "image not available". Pedirlo en la app habría cambiado portadas buenas por
// ese cartel. La señal para distinguirlo es limpia: **la portada de verdad
// llega como `image/jpeg` y el cartel como `image/png`** (12 de 14 medidas
// daban JPEG más grande; las 2 que daban PNG eran justo las que no tienen
// portada a ese tamaño).
//
// Por eso la decisión se toma AQUÍ y se guarda en la base, y
// `src/lib/portadas.ts` ya no reescribe ningún zoom: pinta lo que hay, que es
// lo que se ha comprobado. Una obra nueva seguirá entrando a `zoom=1` hasta
// que se vuelva a pasar esto, igual que pasa con las categorías y las páginas.
//
// ───────────────────────────────────────────────────────────────────────────
// NO TOCA AUTORIZACIÓN (§4.1): `editions_select` es `using (true)` porque es
// catálogo, y el `grant update ... to service_role` ya existía desde el
// 27-12-2026 (`20270102000000_paginas_editions.sql`). Ninguna política cambia.
//
// Uso:
//   node scripts/revisar-portadas.mjs              (ensayo: no escribe nada)
//   node scripts/revisar-portadas.mjs --escribir
//   node scripts/revisar-portadas.mjs --limite 50  (para probar)

import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const ESCRIBIR = process.argv.includes('--escribir')
const LIMITE = Number(process.argv[process.argv.indexOf('--limite') + 1]) || Infinity

// Por debajo de esto no hay una cubierta de verdad: el 1x1 de Open Library
// pesa 43 bytes y el JPEG más pequeño que sirve Google pasa de 5 KB.
const MINIMO_BYTES = 1000
const RESPIRO_MS = 120
const UA = { 'User-Agent': 'Libbook/0.1 (+https://github.com/manuelortegagallego-beep/libralia)' }

const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8').split(/\r?\n/).filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()])
)
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})

const esGoogle = (url) => {
  try {
    return /^books\.google(usercontent)?\.[a-z.]+$/.test(new URL(url).hostname.toLowerCase())
  } catch {
    return false
  }
}

/** Descarga y devuelve `{ bytes, tipo, estado }`, o lanza si la red falla. */
async function mirar(url) {
  const res = await fetch(url, { headers: UA })
  const bytes = res.ok ? (await res.arrayBuffer()).byteLength : 0
  return { bytes, tipo: (res.headers.get('content-type') ?? '').toLowerCase(), estado: res.status }
}

const { data: ediciones, error } = await db
  .from('editions')
  .select('id, cover_url, works ( original_title, title_es )')
  .not('cover_url', 'is', null)
if (error) { console.error(error); process.exit(1) }

const tanda = ediciones.slice(0, LIMITE)
console.log(`${tanda.length} portadas que revisar${ESCRIBIR ? '' : '  (ENSAYO: no se escribe nada)'}\n`)

let intactas = 0, agrandadas = 0, rotas = 0, indecisas = 0

for (const [i, ed] of tanda.entries()) {
  if (i > 0) await new Promise((r) => setTimeout(r, RESPIRO_MS))
  const titulo = ed.works?.title_es || ed.works?.original_title || '(sin título)'

  // A Open Library se le pide sin su imagen de relleno: `?default=false` es su
  // forma documentada de decir "no me des el 1x1", y entonces contesta 404.
  const paraComprobar = esGoogle(ed.cover_url)
    ? ed.cover_url
    : `${ed.cover_url}${ed.cover_url.includes('?') ? '&' : '?'}default=false`

  let actual
  try {
    actual = await mirar(paraComprobar)
  } catch (e) {
    // Un fallo de red NO es una portada rota: igual que con las suscripciones
    // push (§4.15), un corte no puede borrar un dato bueno.
    indecisas++
    console.log(`  ? ${titulo}: no se ha podido comprobar (${e.message})`)
    continue
  }

  // Solo 404 y 410 significan "esto no existe". CUALQUIER OTRO código es el
  // servidor, no la portada, y no puede borrar un dato bueno: pasó con un 503
  // de Open Library en la primera pasada, que se llevó por delante la portada
  // de un libro que sí la tiene. Mismo criterio que con las suscripciones push
  // (§4.15), donde solo 404 y 410 borran.
  if (!String(actual.estado).startsWith('2')) {
    if (actual.estado !== 404 && actual.estado !== 410) {
      indecisas++
      console.log(`  ? ${titulo}: respondió ${actual.estado}, no se toca`)
      continue
    }
    rotas++
    console.log(`  ✗ ${titulo}: no existe (${actual.estado})`)
    if (ESCRIBIR) {
      const { error: e } = await db.from('editions')
        .update({ cover_url: null, cover_provider: null }).eq('id', ed.id)
      if (e) console.log(`      no se ha podido limpiar: ${e.message}`)
    }
    continue
  }
  // Una respuesta 2xx vacía o diminuta sí es portada rota: es el GIF de 1x1.
  if (actual.bytes < MINIMO_BYTES) {
    rotas++
    console.log(`  ✗ ${titulo}: imagen de relleno (${actual.bytes} bytes)`)
    if (ESCRIBIR) {
      const { error: e } = await db.from('editions')
        .update({ cover_url: null, cover_provider: null }).eq('id', ed.id)
      if (e) console.log(`      no se ha podido limpiar: ${e.message}`)
    }
    continue
  }

  // ── Existe. ¿Se puede pedir más grande? Solo tiene sentido en Google: las
  //    de Open Library ya vienen al mayor tamaño que tienen (`-L.jpg`) y no
  //    entienden de `zoom`.
  if (!esGoogle(ed.cover_url) || /zoom=2/.test(ed.cover_url)) { intactas++; continue }

  const grande = ed.cover_url.includes('zoom=')
    ? ed.cover_url.replace(/([?&])zoom=\d+/i, '$1zoom=2')
    : `${ed.cover_url}${ed.cover_url.includes('?') ? '&' : '?'}zoom=2`
  // `edge=curl` dibuja la esquina de la página doblada: a 50 px ni se ve, a
  // 300 se come un trozo de la cubierta.
  const url = grande.replace(/([?&])edge=curl/i, '$1edge=none').replace(/^http:\/\//i, 'https://')

  await new Promise((r) => setTimeout(r, RESPIRO_MS))
  let mayor
  try {
    mayor = await mirar(url)
  } catch {
    intactas++
    continue
  }

  // El cartel de "image not available" llega como PNG; la portada, como JPEG.
  if (mayor.tipo.includes('png') || mayor.bytes < MINIMO_BYTES) {
    intactas++
    console.log(`  = ${titulo}: solo existe a tamaño pequeño (Google da su cartel a zoom=2)`)
    continue
  }

  agrandadas++
  console.log(`  ↑ ${titulo}: ${actual.bytes} -> ${mayor.bytes} bytes`)
  if (ESCRIBIR) {
    const { error: e } = await db.from('editions').update({ cover_url: url }).eq('id', ed.id)
    if (e) console.log(`      no se ha podido guardar: ${e.message}`)
  }
}

console.log(
  `\n${intactas} ya estaban bien · ${agrandadas} ahora se piden grandes · ` +
  `${rotas} rotas (a null) · ${indecisas} sin comprobar`
)
if (indecisas) console.log('Las "sin comprobar" NO se tocan: un fallo de red no es una portada rota. Vuelve a pasarlo.')
if (!ESCRIBIR) console.log('\nEnsayo. Para hacerlo de verdad: node scripts/revisar-portadas.mjs --escribir')
