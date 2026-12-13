import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { BotonPrincipal, EstadoVacio, Pantalla } from "@/components/pantalla";
import { Estrellas, IconoLibro } from "@/components/iconos";

// La actividad depende de quién ha iniciado sesión y de sus contactos: nunca es estática.
export const instant = false;

export default function ActividadPage() {
  return (
    <Pantalla titulo="Actividad" subtitulo="Lo último de tu círculo lector.">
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
        titulo="Aquí leerás a los tuyos"
        texto={
          <>
            Aparecerá la actividad de tus contactos que hayan activado
            &quot;compartir actividad&quot; en su perfil.
          </>
        }
        accion={<BotonPrincipal href="/contactos">Buscar contactos</BotonPrincipal>}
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
    <>
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-[15px] font-bold leading-[19px] text-[#2B2440]">De tus contactos</h2>
        <span className="flex-none text-[11px] font-medium leading-[14px] text-[#6B7280]">
          Más reciente
        </span>
      </div>

      <ul className="flex flex-col gap-[18px]">
        {eventos.map((ev) => {
          const portada = portadas.get(ev.work_id) ?? null;
          const nombre = ev.actor_display_name || `@${ev.actor_username}`;

          return (
            <li
              key={`${ev.kind}-${ev.event_id}`}
              className="flex flex-col gap-[9px] rounded-2xl border border-[#F3F4F6] px-[11px] py-[10px]"
            >
              <div className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="flex h-[30px] w-[30px] flex-none items-center justify-center rounded-full bg-[#EDE7FB] text-xs font-bold leading-[15px] text-[#5B3FE0]"
                >
                  {inicial(nombre)}
                </span>
                <Link
                  href={`/perfil/${ev.actor_username}`}
                  className="min-w-0 flex-1 truncate text-[13px] font-bold leading-4 text-[#2B2440] hover:underline"
                >
                  {nombre}
                </Link>
                <time
                  dateTime={ev.event_at}
                  title={new Date(ev.event_at).toLocaleString("es-ES")}
                  className="flex-none text-[11px] leading-[14px] text-[#6B7280]"
                >
                  {hace(ev.event_at)}
                </time>
              </div>

              <div className="flex items-start gap-[9px]">
                <Link href={`/libros/${ev.work_id}`} className="flex-none" aria-hidden tabIndex={-1}>
                  {portada ? (
                    // eslint-disable-next-line @next/next/no-img-element -- portada externa, no descargada: ver CLAUDE.md §6.
                    <img
                      src={portada}
                      alt=""
                      className="h-[58px] w-[41px] rounded-[5px] object-cover"
                    />
                  ) : (
                    <div className="flex h-[58px] w-[41px] items-center justify-center rounded-[5px] bg-[#EDE7FB] text-[#5B3FE0]">
                      <IconoLibro className="h-4 w-4" />
                    </div>
                  )}
                </Link>

                <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                  <p className="text-[11px] font-medium leading-[14px] text-[#6B7280]">
                    {describir(ev)}
                  </p>
                  <Link
                    href={`/libros/${ev.work_id}`}
                    className="text-[13px] font-bold leading-4 text-[#2B2440] hover:underline"
                  >
                    {ev.titulo}
                  </Link>

                  {ev.kind === "lectura" && ev.rating && <Estrellas valor={ev.rating} />}

                  {ev.kind === "lectura" && ev.review && (
                    <div className="text-[11px] leading-[14px] text-[#555064]">
                      {ev.contains_spoilers ? (
                        <details>
                          <summary className="cursor-pointer text-[#6B7280]">
                            Contiene spoilers · mostrar reseña
                          </summary>
                          <p className="mt-1 whitespace-pre-wrap">«{ev.review}»</p>
                        </details>
                      ) : (
                        <p className="whitespace-pre-wrap">«{ev.review}»</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </>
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

// El nombre del contacto ya va en su propia línea, así que la frase empieza
// por el verbo y en pasado, como en el diseño ("Terminó de leer").
function describir(ev: Evento): string {
  if (ev.kind === "alta") {
    if (ev.reading_status === "to_read") {
      return ev.ownership === "owned" ? "Lo tiene pendiente" : "Quiere leer";
    }
    if (ev.reading_status === "reading") return "Añadió a su biblioteca";
    if (ev.reading_status === "read") return "Añadió a su biblioteca (ya leído)";
    return "Añadió a su biblioteca (abandonado)";
  }
  if (ev.outcome === "reading") return "Empezó a leer";
  if (ev.outcome === "finished") return "Terminó de leer";
  return "Abandonó";
}
