import type { SupabaseClient } from "@supabase/supabase-js";

// Foto de perfil (14-12-2026).
//
// El bucket "avatars" es privado (CLAUDE.md §4.14): profiles.avatar_url
// guarda la RUTA del objeto, no una URL, y para pintarla hay que firmarla con
// el cliente del usuario. Si las políticas de storage.objects no le dejan ver
// ese objeto, la firma no sale y se enseña el monograma de siempre.

export const BUCKET_AVATARES = "avatars";

// Una hora: la página que la enseña es dinámica y se vuelve a pintar en cada
// visita, así que no hace falta más.
const VALIDEZ_SEGUNDOS = 60 * 60;

// Lado del cuadrado al que se recorta la foto antes de subirla. 256 px basta
// de sobra para un círculo de 54, incluso en pantallas de 3x.
export const LADO_AVATAR = 256;

// Tope en el servidor y en el bucket. Una foto de 256x256 en WebP sale en
// 15-40 KB; 300 KB deja margen de sobra sin dejar pasar un disparate.
export const MAXIMO_BYTES = 300 * 1024;

export const TIPO_AVATAR = "image/webp";

// Monograma: dos iniciales del nombre mostrado, o las del usuario si no lo
// hay. Es lo que se enseña mientras no haya foto.
export function iniciales(displayName: string | null, username: string): string {
  const partes = (displayName ?? "").trim().split(/\s+/).filter(Boolean);
  if (partes.length >= 2) return (partes[0][0] + partes[1][0]).toUpperCase();
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return username.slice(0, 2).toUpperCase();
}

// Firma varias rutas de una vez: una pantalla puede tener decenas de caras
// (el feed) y una llamada por cara sería absurda.
export async function firmarAvatares(
  supabase: SupabaseClient,
  rutas: (string | null | undefined)[]
): Promise<Map<string, string>> {
  const unicas = [...new Set(rutas.filter((r): r is string => Boolean(r)))];
  const firmadas = new Map<string, string>();
  if (unicas.length === 0) return firmadas;

  const { data } = await supabase.storage
    .from(BUCKET_AVATARES)
    .createSignedUrls(unicas, VALIDEZ_SEGUNDOS);

  for (const fila of data ?? []) {
    // Cada entrada trae su propio error: una foto que RLS no deja ver no
    // tumba las demás, simplemente se queda sin firmar.
    if (fila.signedUrl && fila.path) firmadas.set(fila.path, fila.signedUrl);
  }
  return firmadas;
}

export async function firmarAvatar(
  supabase: SupabaseClient,
  ruta: string | null | undefined
): Promise<string | null> {
  if (!ruta) return null;
  const firmadas = await firmarAvatares(supabase, [ruta]);
  return firmadas.get(ruta) ?? null;
}
