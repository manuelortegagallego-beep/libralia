import { createAdminClient } from "@/lib/supabase/admin";
import { buscarVolumenGoogle } from "@/lib/catalogo/google-books";

// La sinopsis de una obra: de nuestra base si ya está, y si no se pide una
// vez a Google y se guarda (28-12-2026).
//
// POR QUÉ SE GUARDA Y NO SOLO SE CACHEA. La caché de `fetch` de Next dura
// 24 h y vive en el servidor que atendió la petición; esto dura para siempre
// y es de todos. La alternativa —preguntar siempre al vuelo— se valoró y se
// descartó: el modal de un libro se abre muchas veces y gastaría cuota de
// Google en repetir una respuesta que no cambia.
//
// NUNCA LA ESCRIBE EL CLIENTE DEL USUARIO. `works` no tiene política de
// UPDATE y `authenticated` no tiene el grant (§9), así que el guardado va con
// la clave de servicio, igual que las altas de catálogo — y por el mismo
// motivo vive en el servidor y nunca en el navegador (§4.11).
//
// Y NO SE PREGUNTA DOS VECES POR NADA. `description_fetched_at` se escribe
// aunque Google no devuelva texto: con fecha puesta y `description` a NULL,
// ya se preguntó y no hay nada. Sin eso, una obra sin sinopsis dispararía una
// llamada en cada visita, que es justo el gasto que esto viene a evitar.

const PROVEEDOR = "google";

// Lo que Google devuelve viene con HTML dentro (<p>, <br>, <i>). Se limpia
// aquí, una vez, antes de guardar: así nadie tiene que acordarse de hacerlo
// al pintarlo, y `dangerouslySetInnerHTML` no aparece en ninguna parte.
// Es contenido de un tercero (§6).
export function limpiarSinopsis(bruto: string): string {
  return bruto
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 5000);
}

type Guardada = {
  description: string | null;
  description_fetched_at: string | null;
};

// La obra ya leída por quien llama, para no repetir el viaje. Si trae
// `description_fetched_at`, ya se preguntó y se devuelve lo que haya.
export async function sinopsisDeObra(
  workId: string,
  guardada?: Guardada
): Promise<string | null> {
  const admin = createAdminClient();

  let fila = guardada ?? null;
  if (!fila) {
    const { data } = await admin
      .from("works")
      .select("description, description_fetched_at")
      .eq("id", workId)
      .maybeSingle<Guardada>();
    fila = data ?? null;
  }

  if (fila?.description) return fila.description;
  // Ya se preguntó y Google no tenía nada: no se vuelve a preguntar.
  if (fila?.description_fetched_at) return null;

  const volumeId = await idDeVolumen(workId);
  if (!volumeId) return null;

  const volumen = await buscarVolumenGoogle(volumeId);
  const texto = volumen?.description ? limpiarSinopsis(volumen.description) : null;

  // Se escribe la fecha SIEMPRE, haya texto o no (ver cabecera). Si falla el
  // guardado no pasa nada grave: se enseña igual y se reintentará.
  await admin
    .from("works")
    .update({
      description: texto || null,
      description_source: texto ? PROVEEDOR : null,
      description_fetched_at: new Date().toISOString(),
    })
    .eq("id", workId);

  return texto || null;
}

// El id del volumen de Google de esta obra. Sale de `external_identifiers`,
// que es donde el alta de catálogo guarda la procedencia (§6); si no lo hay
// —un alta manual, o una obra creada antes— se intenta por ISBN-13.
async function idDeVolumen(workId: string): Promise<string | null> {
  const admin = createAdminClient();

  const { data: externo } = await admin
    .from("external_identifiers")
    .select("identifier")
    .eq("entity_type", "work")
    .eq("entity_id", workId)
    .eq("provider", PROVEEDOR)
    .maybeSingle();
  if (externo?.identifier) return externo.identifier;

  const { data: edicion } = await admin
    .from("editions")
    .select("isbn13")
    .eq("work_id", workId)
    .not("isbn13", "is", null)
    .limit(1)
    .maybeSingle();
  if (!edicion?.isbn13) return null;

  return volumenPorIsbn(edicion.isbn13);
}

// Buscar el volumen por ISBN identifica la EDICIÓN, no una búsqueda libre:
// es el mismo criterio que `rellenar-paginas.mjs` (§12). Por título no se
// pregunta nunca — "Patria" devuelve tres volúmenes distintos y la sinopsis
// podría ser la de otro libro.
export async function volumenPorIsbn(isbn13: string): Promise<string | null> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY;
  if (!apiKey) return null;
  if (!/^97[89][0-9]{10}$/.test(isbn13)) return null;

  try {
    const res = await fetch(
      `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn13}&country=ES&key=${apiKey}`,
      { next: { revalidate: 86400 } }
    );
    if (!res.ok) return null;
    const json: { items?: { id?: string }[] } = await res.json();
    return json.items?.[0]?.id ?? null;
  } catch {
    return null;
  }
}
