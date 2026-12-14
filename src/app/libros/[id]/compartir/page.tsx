import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { EventoCompartible } from "@/lib/compartir-feed";
import { confirmarCompartir } from "./compartir-actions";

// Depende de la sesión (hace falta estar logueado para compartir).
export const instant = false;

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ evento?: string }>;
};

const MENSAJES: Record<EventoCompartible, string> = {
  alta: "has añadido",
  leyendo: "has empezado a leer",
  leido: "has terminado",
  abandonado: "has abandonado",
};

function esEvento(valor: string | undefined): valor is EventoCompartible {
  return Boolean(valor && valor in MENSAJES);
}

export default async function CompartirPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { evento: eventoRaw } = await searchParams;

  if (!esEvento(eventoRaw)) {
    notFound();
  }
  const evento = eventoRaw;

  // Nunca se precalcula: depende de quién la mira. Faltaba, y al poner
  // "compartir actividad" en marcha por defecto esta pantalla ha pasado de no
  // verse casi nunca a verse en cada alta, sacando el aviso de Next sobre
  // valores inestables al prerenderizar.
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const { data: work } = await supabase
    .from("works")
    .select("title_es, original_title")
    .eq("id", id)
    .single();

  if (!work) {
    notFound();
  }

  const titulo = work.title_es || work.original_title;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-6">
      <div className="flex flex-col gap-2 text-center">
        <h1 className="text-2xl font-semibold text-gray-900">¡Guardado!</h1>
        <p className="text-gray-600">
          {MENSAJES[evento]} <strong>{titulo}</strong>. ¿Quieres compartirlo con tus
          contactos?
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <form action={confirmarCompartir.bind(null, id, evento)}>
          <input type="hidden" name="compartir" value="si" />
          <button
            type="submit"
            className="w-full rounded-full bg-[#5B3FE0] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#4B32C4]"
          >
            Sí, compartir
          </button>
        </form>
        <form action={confirmarCompartir.bind(null, id, evento)}>
          <input type="hidden" name="compartir" value="no" />
          <button
            type="submit"
            className="w-full rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
          >
            No, gracias
          </button>
        </form>
      </div>
    </main>
  );
}
