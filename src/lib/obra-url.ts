// El enlace de un libro (29-12-2026, CLAUDE.md §12).
//
// Una ficha vive en `/libros/<slug>` —`/libros/patria`—, y el slug lo escribe
// un trigger en la base (20270104000000_slug_obras.sql). Pero `/libros/<uuid>`
// TIENE QUE SEGUIR FUNCIONANDO: ese es el enlace que la gente de la beta ya ha
// repartido por sus chats, y romperlo sería romper el único canal de
// crecimiento que hay. Igual que se conservó `?tab=avisos` al renombrar la
// pestaña de Avisos.
//
// Las 63 altas manuales sin verificar NO tienen slug, a propósito (el porqué
// está en la migración), así que para ellas el uuid no es el enlace viejo:
// es el único que hay.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** ¿Lo que viene por la ruta es un uuid, o un slug? */
export function esUuid(valor: string): boolean {
  return UUID.test(valor);
}

/**
 * La ruta de la ficha de una obra: su slug si lo tiene, y si no su uuid.
 *
 * Todos los listados pasan por aquí para que el enlace salga ya bonito y no
 * haya que pagar la redirección de la ficha en cada clic (§2: la app está en
 * `lhr1` justo para no regalar viajes).
 */
export function rutaDeObra(obra: { id: string; slug?: string | null } | null | undefined): string {
  if (!obra) return "/biblioteca";
  return `/libros/${obra.slug || obra.id}`;
}
