// A dónde volver después de guardar (17-12-2026).
//
// El formulario de "Leído" se abre desde cuatro sitios —la ficha del libro,
// "Estás leyendo" en Inicio, la biblioteca de un contacto y una tarjeta de
// Actividad— y hasta hoy todos acababan en `/libros/<id>`, que solo es el
// sitio correcto para el primero. Desde Actividad te sacaba de la lista que
// estabas leyendo, y volver a encontrar dónde estabas era cosa tuya.
//
// Se hace con navegación entre pantallas y no con un diálogo superpuesto
// (decisión del 17-12-2026): el formulario lleva valoración, reseña, nota,
// fecha y visibilidad, y a 390 px eso en un modal queda comprimido y con
// scroll interno. Además la app se instala como PWA, y en un modal hay que
// interceptar el botón atrás del sistema o cierra la pantalla entera.
//
// SEGURIDAD: esto sale de la URL, así que lo escribe quien quiera. Sin
// filtrarlo sería un open redirect de manual — basta un enlace a
// `/libros/x/leido?volver=https://otracosa` para que la app, después de
// guardar, mande a alguien con sesión fuera de Libralia. Solo se aceptan
// rutas internas.

export const VOLVER_POR_DEFECTO = (workId: string) => `/libros/${workId}`

// Una ruta interna empieza por una sola barra. Se rechaza:
//   "//otrositio.com/x"   el navegador lo lee como protocolo relativo
//   "/\\otrositio.com/x"  algunos navegadores lo tratan igual
//   "https://..."         absoluta
//   "javascript:..."      esquema ejecutable
export function rutaInternaSegura(valor: string | null | undefined): string | null {
  if (!valor) return null
  const ruta = valor.trim()
  if (!ruta.startsWith('/')) return null
  if (ruta.startsWith('//') || ruta.startsWith('/\\')) return null
  // Un ':' antes de la primera '/' o '?' solo puede venir de un esquema.
  const hastaPrimerCorte = ruta.split(/[/?#]/)[1] ?? ''
  if (hastaPrimerCorte.includes(':')) return null
  // Control y espacios: un '\n' permite colar una cabecera en algunos
  // entornos, y no hay ninguna ruta legítima que los lleve.
  if (/[\u0000-\u001F\u007F\s]/.test(ruta)) return null
  return ruta
}

// Lo mismo, pero con destino de reserva cuando no vale o no viene.
export function volverA(valor: string | null | undefined, porDefecto: string): string {
  return rutaInternaSegura(valor) ?? porDefecto
}
