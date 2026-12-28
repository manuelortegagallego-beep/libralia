"use server";

import { createClient } from "@/lib/supabase/server";
import { sinopsisDeObra } from "@/lib/sinopsis";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// La sinopsis de un libro, para el modal que se abre desde una lista.
//
// VA POR ACCIÓN Y NO EN LA PÁGINA porque una lista trae nueve libros y
// pedirle a Google la sinopsis de los nueve para enseñar una sería gastar
// nueve llamadas por cada una que se lee. Se pide al abrir el modal.
//
// QUÉ EXPONE, que es lo que hay que mirar en cualquier acción exportada: la
// sinopsis de una obra del catálogo. `works` se lee con
// `works_select using (true)` porque es catálogo y no datos de nadie (§4.1),
// así que esto no enseña nada que no se pudiera leer ya. No dice si el libro
// es tuyo, ni quién lo tiene, ni nada de ninguna persona.
//
// EXIGE SESIÓN de todas formas, y no por privacidad: detrás puede haber una
// llamada a Google, y la cuota es nuestra. Sin esto, un bucle anónimo la
// agotaría en una tarde.
export async function obtenerSinopsis(workId: string): Promise<string | null> {
  if (!UUID.test(workId)) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  return sinopsisDeObra(workId);
}
