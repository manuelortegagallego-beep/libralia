import { createAdminClient } from "@/lib/supabase/admin";
import { SinopsisDiferida, TextoSinopsis } from "@/components/sinopsis-diferida";

// La sinopsis en la ficha del libro (29-12-2026).
//
// El modal la enseña recortada a ocho líneas desde el 28-12-2026 y la ficha,
// que es donde uno entra a leer, no la enseñaba en absoluto. Aquí va entera.
//
// AQUÍ NO SE LLAMA A GOOGLE, y ese es el cambio del 29-12-2026. Antes sí, y
// eso MANTENÍA EL DOCUMENTO ABIERTO hasta que contestara: un <Suspense> evita
// que su contenido retrase el primer pintado, pero no cierra la respuesta
// HTTP, así que el navegador seguía cargando y React sin terminar de hidratar
// mientras tanto. Resultado reportado desde la beta: durante ese rato
// "Compartir libro" y el botón de compra no respondían, y al recargar —con la
// sinopsis ya guardada— sí. La medición y el razonamiento completos están en
// la cabecera de ./sinopsis-diferida.tsx.
//
// Lo que queda aquí es solo LEER lo que ya esté guardado, que es una consulta
// a nuestra base y se resuelve en milisegundos. Si no hay nada y hay sesión,
// se monta el componente de cliente, que la pide después de cargar la página.
//
// SIN SESIÓN NO SE PREGUNTA A GOOGLE, solo se enseña la que ya esté guardada.
// No es privacidad —`works` es catálogo y lo lee cualquiera—, es la cuota:
// esta ficha es la página que abre gente de fuera al recibir un enlace
// compartido, y es la única de la app a la que se llega sin cuenta.
export async function SinopsisObra({
  workId,
  haySesion,
}: {
  workId: string;
  haySesion: boolean;
}) {
  const admin = createAdminClient();
  const { data: guardada } = await admin
    .from("works")
    .select("description, description_fetched_at")
    .eq("id", workId)
    .maybeSingle<{ description: string | null; description_fetched_at: string | null }>();

  if (guardada?.description) return <TextoSinopsis texto={guardada.description} />;

  // Con fecha puesta y texto nulo, el proveedor no tenía ninguna: ya se
  // preguntó y no hay que volver a preguntar (§12, `description_fetched_at`).
  if (guardada?.description_fetched_at) return null;

  if (!haySesion) return null;

  return <SinopsisDiferida workId={workId} />;
}
