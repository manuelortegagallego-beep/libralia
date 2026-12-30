#!/usr/bin/env node
// Comprobar la lectura de Instagram sin tocar la base (29-12-2026).
//
// Hace lo mismo que `src/lib/instagram/api.ts` -> listarMedias, pero desde la
// linea de comandos y sin escribir nada: sirve para saber si un token sigue
// vivo y cuantas publicaciones con texto hay detras.
//
//   node scripts/probar-instagram.mjs <ID_DE_LA_CUENTA> [VARIABLE_DEL_TOKEN]
//
// HACE FALTA EL ID y no se puede deducir del token: comprobado el 29-12-2026,
// `/me` devuelve un objeto vacio con estos tokens y `/me/accounts` viene
// vacio si la cuenta no tiene Pagina de Facebook. En la aplicacion el id
// llega en la respuesta del canje del codigo y se guarda entonces.
import { readFileSync } from 'node:fs'

const GRAPH = 'https://graph.facebook.com/v23.0'

function leerEnv(clave) {
  const texto = readFileSync('.env.local', 'utf8')
  const linea = texto.split(/\r?\n/).find((l) => l.startsWith(`${clave}=`))
  return linea ? linea.slice(clave.length + 1).trim() : null
}

async function pedir(url) {
  const r = await fetch(url)
  const cuerpo = await r.json()
  if (!r.ok || cuerpo.error) throw new Error(cuerpo.error?.message ?? `HTTP ${r.status}`)
  return cuerpo
}

const igUserId = process.argv[2]
const variable = process.argv[3] ?? 'INSTAGRAM_ACCESS_TOKEN'
if (!igUserId) {
  console.error('Uso: node scripts/probar-instagram.mjs <ID_DE_LA_CUENTA> [VARIABLE_DEL_TOKEN]')
  process.exit(1)
}

const token = leerEnv(variable)
if (!token) {
  console.error(`Falta ${variable} en .env.local`)
  process.exit(1)
}

const cuenta = await pedir(
  `${GRAPH}/${igUserId}?fields=id,username&access_token=${encodeURIComponent(token)}`
)
console.log(`cuenta: @${cuenta.username} (${cuenta.id})`)

const campos = 'id,caption,media_url,permalink,timestamp'
let url = `${GRAPH}/${cuenta.id}/media?fields=${campos}&limit=50&access_token=${encodeURIComponent(token)}`
const medias = []
while (url && medias.length < 100) {
  const pagina = await pedir(url)
  medias.push(...(pagina.data ?? []))
  url = pagina.paging?.next ?? null
}

const conTexto = medias.filter((m) => m.caption && m.caption.trim().length > 20)

console.log(`publicaciones leidas:  ${medias.length}`)
console.log(`con texto (>20 car.):  ${conTexto.length}`)
console.log(`con permalink:         ${medias.filter((m) => m.permalink).length}`)
console.log(`con imagen:            ${medias.filter((m) => m.media_url).length}`)
if (conTexto[0]) {
  const m = conTexto[0]
  console.log('\nla mas reciente con texto:')
  console.log(`  fecha:  ${m.timestamp}`)
  console.log(`  enlace: ${m.permalink}`)
  console.log(`  texto:  ${m.caption.replace(/\s+/g, ' ').slice(0, 110)}...`)
}
