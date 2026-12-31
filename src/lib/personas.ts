import type { SupabaseClient } from "@supabase/supabase-js";
import { firmarAvatares } from "@/lib/avatares";
import type { Vinculo } from "@/lib/contactos-actions";

// Buscar lectores por una parte de su nombre (31-12-2026).
//
// DEROGA UNA DECISIÓN EXPRESA (CLAUDE.md §12: "no hay autocompletado de
// usuarios, a propósito, para no poder enumerarlos"). El motivo del cambio
// está medido: de 20 cuentas reales, 10 no han añadido nunca un libro, y casi
// todas llegaron invitadas por alguien — pero para encontrar a cualquier otra
// persona había que saberse su nombre de usuario EXACTO.
//
// LO QUE ACOTA ESTO NO ESTÁ AQUÍ, está en la base: `public.buscar_personas`
// es `security definer` y lleva dentro el mínimo de 3 caracteres, el tope de
// 3 páginas de 20, el filtro de bloqueos en los dos sentidos y el de quien se
// ha quitado del directorio. El frontend nunca decide quién ve qué (§4.1).

export type Persona = {
  id: string;
  username: string;
  display_name: string;
  bio: string | null;
  avatar_url: string | null;
  vinculo: Vinculo;
};

// El mismo tope que la función de la base. Está escrito aquí solo para saber
// si pintar "Ver más": la que manda es la de SQL.
export const POR_PAGINA = 20;
export const PAGINA_MAXIMA = 2;
export const MINIMO_TEXTO = 3;

export async function buscarPersonas(
  supabase: SupabaseClient,
  texto: string,
  pagina: number
): Promise<Persona[]> {
  if (texto.trim().length < MINIMO_TEXTO) return [];

  const { data } = await supabase.rpc("buscar_personas", {
    p_texto: texto.trim(),
    p_pagina: Math.min(Math.max(pagina, 0), PAGINA_MAXIMA),
  });

  const filas = (data as Persona[] | null) ?? [];
  if (filas.length === 0) return [];

  // En lote, como en el feed: una lista de veinte caras son veinte firmas y
  // pedirlas de una en una sería N+1 (§4.14).
  const firmadas = await firmarAvatares(
    supabase,
    filas.map((p) => p.avatar_url)
  );

  return filas.map((p) => ({
    ...p,
    avatar_url: p.avatar_url ? (firmadas.get(p.avatar_url) ?? null) : null,
  }));
}
