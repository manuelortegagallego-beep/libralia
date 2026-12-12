import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { EstadoVacio, Pantalla } from "@/components/pantalla";

// La actividad depende de quién ha iniciado sesión y de sus contactos: nunca es estática.
export const instant = false;

export default function ActividadPage() {
  return (
    <Pantalla titulo="Actividad">
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Lista />
      </Suspense>
    </Pantalla>
  );
}

type Alta = {
  event_id: string;
  actor_username: string;
  actor_display_name: string;
  work_id: string;
  titulo: string;
  reading_status: "to_read" | "reading" | "read" | "abandoned";
  ownership: "not_owned" | "owned" | "borrowed";
  event_at: string;
};

type Lectura = {
  event_id: string;
  actor_username: string;
  actor_display_name: string;
  work_id: string;
  titulo: string;
  outcome: "reading" | "finished" | "abandoned";
  rating: number | null;
  review: string | null;
  contains_spoilers: boolean;
  event_at: string;
};

type Evento =
  | ({ kind: "alta" } & Alta)
  | ({ kind: "lectura" } & Lectura);

async function Lista() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const [{ data: altas }, { data: lecturas }] = await Promise.all([
    supabase
      .from("feed_altas")
      .select(
        "event_id, actor_username, actor_display_name, work_id, titulo, reading_status, ownership, event_at"
      )
      .order("event_at", { ascending: false })
      .limit(50)
      .returns<Alta[]>(),
    supabase
      .from("feed_lecturas")
      .select(
        "event_id, actor_username, actor_display_name, work_id, titulo, outcome, rating, review, contains_spoilers, event_at"
      )
      .order("event_at", { ascending: false })
      .limit(50)
      .returns<Lectura[]>(),
  ]);

  const eventos: Evento[] = [
    ...(altas ?? []).map((a): Evento => ({ kind: "alta", ...a })),
    ...(lecturas ?? []).map((l): Evento => ({ kind: "lectura", ...l })),
  ].sort((a, b) => b.event_at.localeCompare(a.event_at));

  if (eventos.length === 0) {
    return (
      <EstadoVacio
        texto={
          <>
            Todavía no hay nada aquí: aparecerá la actividad de tus contactos
            que hayan activado &quot;compartir actividad&quot; en su perfil.
          </>
        }
        accion={
          <Link
            href="/contactos"
            className="rounded-full bg-[#5B3FE0] px-5 py-2.5 font-medium text-white transition hover:bg-[#4B32C4]"
          >
            Buscar contactos
          </Link>
        }
      />
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {eventos.map((ev) => (
        <li
          key={`${ev.kind}-${ev.event_id}`}
          className="flex flex-col gap-1 rounded-2xl border border-gray-100 p-3 text-sm"
        >
          <div>
            <Link href={`/perfil/${ev.actor_username}`} className="font-medium text-[#2B2440] hover:underline">
              {ev.actor_display_name || `@${ev.actor_username}`}
            </Link>{" "}
            <span className="text-gray-700">{describir(ev)}</span>{" "}
            <Link href={`/libros/${ev.work_id}`} className="font-medium text-[#5B3FE0] hover:underline">
              {ev.titulo}
            </Link>
          </div>
          {ev.kind === "lectura" && ev.rating && (
            <span className="text-gray-600">{describeRating(ev.rating)}</span>
          )}
          {ev.kind === "lectura" && ev.review && (
            <div className="text-gray-600">
              {ev.contains_spoilers ? (
                <details>
                  <summary className="cursor-pointer text-gray-500">
                    Contiene spoilers · mostrar reseña
                  </summary>
                  <p className="mt-1 whitespace-pre-wrap">{ev.review}</p>
                </details>
              ) : (
                <p className="whitespace-pre-wrap">{ev.review}</p>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function describir(ev: Evento): string {
  if (ev.kind === "alta") {
    if (ev.reading_status === "to_read") {
      return ev.ownership === "owned" ? "tiene pendiente" : "quiere leer";
    }
    if (ev.reading_status === "reading") return "ha añadido a su biblioteca";
    if (ev.reading_status === "read") return "ha añadido a su biblioteca (ya leído)";
    return "ha añadido a su biblioteca (abandonado)";
  }
  if (ev.outcome === "reading") return "ha empezado a leer";
  if (ev.outcome === "finished") return "ha terminado";
  return "ha abandonado";
}

function describeRating(rating: number): string {
  const llenas = Math.floor(rating);
  const media = rating % 1 !== 0;
  return "★".repeat(llenas) + (media ? "½" : "");
}
