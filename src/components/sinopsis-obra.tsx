import { createAdminClient } from "@/lib/supabase/admin";
import { sinopsisDeObra } from "@/lib/sinopsis";

// La sinopsis en la ficha del libro (29-12-2026).
//
// El modal la enseña recortada a ocho líneas desde el 28-12-2026 y la ficha,
// que es donde uno entra a leer, no la enseñaba en absoluto. Aquí va entera.
//
// VA EN SU PROPIO <Suspense> porque detrás puede haber una llamada a Google:
// la obra se rellena con el uso (§12), así que la primera visita la pide y
// las siguientes la leen de `works.description`. Sin el Suspense, esa primera
// visita retrasaría la ficha entera por un texto que no es lo principal.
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

  const texto = haySesion
    ? await sinopsisDeObra(workId, guardada ?? undefined)
    : (guardada?.description ?? null);

  if (!texto) return null;

  return (
    <section className="flex flex-col gap-[7px]">
      <h2 className="text-[15px] font-bold leading-[19px] text-[#2B2440]">Sinopsis</h2>
      <p className="whitespace-pre-wrap text-[13px] leading-[19px] text-[#555064]">
        {texto}
      </p>
    </section>
  );
}
