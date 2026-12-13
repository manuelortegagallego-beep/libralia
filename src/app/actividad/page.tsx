import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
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

  // Las vistas del feed no llevan portada: se pide aparte, con el cliente
  // del usuario, y solo de los libros que ya ha dejado ver RLS. Así no hay
  // que tocar las vistas ni su matriz de permisos.
  const portadas = await buscarPortadas(
    supabase,
    eventos.map((ev) => ev.work_id)
  );

  return (
    <ul className="flex flex-col gap-3">
      {eventos.map((ev) => {
        const portada = portadas.get(ev.work_id) ?? null;
        const nombre = ev.actor_display_name || `@${ev.actor_username}`;

        return (
          <li
            key={`${ev.kind}-${ev.event_id}`}
            className="flex gap-3 rounded-2xl border border-gray-100 p-3 text-sm"
          >
            <Link href={`/libros/${ev.work_id}`} className="flex-none" aria-hidden tabIndex={-1}>
              {portada ? (
                // eslint-disable-next-line @next/next/no-img-element -- portada externa, no descargada: ver CLAUDE.md §6.
                <img src={portada} alt="" className="h-20 w-14 rounded-lg object-cover" />
              ) : (
                <div className="flex h-20 w-14 items-center justify-center rounded-lg bg-[#EDE7FB]">
                  <IconoLibro />
                </div>
              )}
            </Link>

            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#EDE7FB] text-xs font-medium text-[#5B3FE0]"
                >
                  {inicial(nombre)}
                </span>
                <Link
                  href={`/perfil/${ev.actor_username}`}
                  className="truncate font-medium text-[#2B2440] hover:underline"
                >
                  {nombre}
                </Link>
                <time
                  dateTime={ev.event_at}
                  title={new Date(ev.event_at).toLocaleString("es-ES")}
                  className="flex-none text-xs text-gray-400"
                >
                  {hace(ev.event_at)}
                </time>
              </div>

              <p className="text-gray-700">
                {describir(ev)}{" "}
                <Link
                  href={`/libros/${ev.work_id}`}
                  className="font-medium text-[#5B3FE0] hover:underline"
                >
                  {ev.titulo}
                </Link>
              </p>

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
            </div>
          </li>
        );
      })}
    </ul>
  );
}

async function buscarPortadas(
  supabase: SupabaseClient,
  workIds: string[]
): Promise<Map<string, string>> {
  const unicos = [...new Set(workIds)];
  if (unicos.length === 0) return new Map();

  const { data } = await supabase
    .from("editions")
    .select("work_id, cover_url")
    .in("work_id", unicos)
    .not("cover_url", "is", null)
    .returns<{ work_id: string; cover_url: string }[]>();

  const portadas = new Map<string, string>();
  for (const fila of data ?? []) {
    if (!portadas.has(fila.work_id)) portadas.set(fila.work_id, fila.cover_url);
  }
  return portadas;
}

function inicial(nombre: string): string {
  const limpio = nombre.replace(/^@/, "").trim();
  return limpio ? limpio[0].toUpperCase() : "?";
}

// Fecha corta y en español, sin librerías: lo reciente en relativo y lo
// viejo con su día, que es lo que de verdad orienta.
function hace(iso: string): string {
  const minutos = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutos < 1) return "ahora";
  if (minutos < 60) return `hace ${minutos} min`;

  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `hace ${horas} h`;

  const dias = Math.floor(horas / 24);
  if (dias === 1) return "ayer";
  if (dias < 7) return `hace ${dias} días`;

  return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}

function IconoLibro() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="#5B3FE0"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 19.25c-1.74-1.23-3.9-1.96-6-1.96-.96 0-1.9.14-2.75.4V5.1A8.8 8.8 0 0 1 6 4.5c2.1 0 4.26.73 6 1.96" />
      <path d="M12 19.25c1.74-1.23 3.9-1.96 6-1.96.96 0 1.9.14 2.75.4V5.1A8.8 8.8 0 0 0 18 4.5c-2.1 0-4.26.73-6 1.96" />
      <path d="M12 6.46v12.79" />
    </svg>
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
