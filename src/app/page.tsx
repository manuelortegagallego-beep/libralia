import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { usuarioAutomatico } from "@/lib/usuario";
import { createClient } from "@/lib/supabase/server";
import { fraunces } from "@/lib/fuentes";
import { Pantalla } from "@/components/pantalla";
import { IconoCorazon, IconoLibro, IconoMas, IconoReloj } from "@/components/iconos";
import { LogoLibro } from "@/components/logo-libro";
import { BotonGoogle } from "@/components/boton-google";
import { EventoActividad } from "@/components/evento-actividad";
import { buscarFotosDeActores, buscarPortadas, cargarEventos } from "@/lib/actividad";
import { terminarLectura } from "@/lib/libros-actions";
import { firmarAvatares } from "@/lib/avatares";
import {
  cargarReacciones,
  claveEvento,
  obrasEnMiBiblioteca,
  sinReacciones,
} from "@/lib/reacciones";
import {
  BOTON_ACCESO,
  IlustracionAcceso,
  Marca,
  MarcoAcceso,
} from "@/components/acceso";

// Esta portada depende siempre de la sesión del usuario: nunca puede ser una
// navegación "instantánea" ni estática. Ver guía de Cache Components de Next.js.
export const instant = false;

export default function Home() {
  return (
    // La sesión depende de cada usuario: nunca se precalcula ni se cachea.
    <Suspense fallback={<p className="p-6 text-gray-500">Cargando…</p>}>
      <Contenido />
    </Suspense>
  );
}

type Obra = {
  id: string;
  original_title: string;
  title_es: string | null;
  editions: { cover_url: string | null }[];
  work_contributors: { role: string; position: number; persons: { name: string } | null }[];
};

type EnCurso = {
  id: string;
  works: Obra | null;
};

type Terminada = {
  id: string;
  finished_on: string | null;
  rating: number | null;
  user_books: { works: Obra | null } | null;
};

// Cuántos libros y eventos caben en la portada sin que haya que hacer scroll
// para llegar a los accesos rápidos.
const EN_CURSO = 2;
const TERMINADOS = 2;
const EVENTOS = 3;

async function Contenido() {
  // Supabase comprueba la caducidad del token con el reloj: hay que forzar
  // que esto se ejecute en cada petición, nunca durante el prerenderizado.
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return <Bienvenida />;
  }

  const OBRA =
    "id, original_title, title_es, editions ( cover_url ), work_contributors ( role, position, persons ( name ) )";

  const [{ data: profile }, { data: enCurso }, { data: terminadas }, eventos] =
    await Promise.all([
      supabase.from("profiles").select("username, display_name").eq("id", user.id).single(),
      supabase
        .from("user_books")
        .select(`id, updated_at, works ( ${OBRA} )`)
        .eq("user_id", user.id)
        .eq("reading_status", "reading")
        .order("updated_at", { ascending: false })
        .limit(EN_CURSO)
        .returns<EnCurso[]>(),
      // Las últimas lecturas salen de reading_sessions, no de user_books: así
      // una relectura cuenta como lectura reciente, que es lo que es.
      supabase
        .from("reading_sessions")
        .select(`id, finished_on, rating, user_books!inner ( works ( ${OBRA} ) )`)
        .eq("user_id", user.id)
        .eq("outcome", "finished")
        .order("finished_on", { ascending: false, nullsFirst: false })
        .limit(TERMINADOS)
        .returns<Terminada[]>(),
      cargarEventos(supabase, EVENTOS),
    ]);

  // Quien entró con Google y todavía no ha elegido nombre de usuario no pasa
  // de aquí: el callback ya le manda a /bienvenida, y esta segunda puerta
  // cubre el caso de que vuelva a Inicio sin haberlo elegido.
  if (profile && usuarioAutomatico(user.id, profile.username)) {
    redirect("/bienvenida");
  }

  const nombre = profile?.display_name || profile?.username;
  const libros = enCurso ?? [];
  const leidos = terminadas ?? [];
  const workIdsFeed = eventos.map((ev) => ev.work_id);
  const fotos = await buscarFotosDeActores(
    supabase,
    eventos.map((ev) => ev.actor_username)
  );
  const firmadas = await firmarAvatares(supabase, [...fotos.values()]);
  const [portadasFeed, reacciones, yaTengo] = await Promise.all([
    buscarPortadas(supabase, workIdsFeed),
    cargarReacciones(supabase, eventos, user.id),
    obrasEnMiBiblioteca(supabase, workIdsFeed, user.id),
  ]);
  const yo = {
    userId: user.id,
    username: profile?.username ?? "",
    nombre: profile?.display_name || `@${profile?.username ?? ""}`,
  };

  return (
    // La cara la pinta el marco, igual que en el resto de pantallas; aquí va
    // grande y acompañada de la marca, que ocupa el hueco que dejó el chip
    // "TU ESPACIO LECTOR" (retirado el 15-12-2026).
    <Pantalla
      marca={
        <div className="flex items-center gap-[7px]">
          <LogoLibro tam={44} />
          <p className={`${fraunces.className} text-[25px] font-semibold leading-[31px] text-[#2B2440]`}>
            Libralia
          </p>
        </div>
      }
    >
      {/* Inicio usa su propio ritmo vertical (22 px), más amplio que el del
          resto de pantallas, así que va todo en un único hijo del marco. */}
      <div className="flex flex-col gap-[22px]">
        <section className="flex items-center gap-[7px] overflow-hidden rounded-[20px] bg-[linear-gradient(117.5deg,#F6F0FF_0%,#E3D6FA_93.458%)] py-5 pl-[17px]">
          <div className="flex min-w-0 flex-1 flex-col gap-[7px]">
            <p className="text-[26px] font-bold leading-8 text-[#2B2440]">Hola, {nombre}</p>
            <p className="text-[13px] font-medium leading-4 text-[#554369]">Un capítulo más.</p>
          </div>
          <Image
            src="/img/ilustracion-home.png"
            alt=""
            width={1152}
            height={864}
            priority
            className="h-[120px] w-[174px] flex-none object-contain"
          />
        </section>

        <section className="flex flex-col gap-[11px]">
          <Titulo texto="Estás leyendo" href="/biblioteca" enlace="Ver biblioteca" />
          {libros.length === 0 ? (
            <p className="text-[13px] leading-[18px] text-[#6B7280]">
              No tienes ningún libro empezado.{" "}
              <Link href="/buscar" className="font-semibold text-[#5B3FE0] hover:underline">
                Busca uno para empezar
              </Link>
              .
            </p>
          ) : (
            <ul className="flex flex-col gap-[10px]">
              {libros.map((libro) => (
                <FilaLibro key={libro.id} obra={libro.works} terminar />
              ))}
            </ul>
          )}
        </section>

        {leidos.length > 0 && (
          <section className="flex flex-col gap-[11px]">
            <Titulo
              texto="Últimos leídos"
              href="/biblioteca?estado=lecturas"
              enlace="Ver mis lecturas"
            />
            <ul className="flex flex-col gap-[10px]">
              {leidos.map((sesion) => (
                <FilaLibro
                  key={sesion.id}
                  obra={sesion.user_books?.works ?? null}
                  pie={pieDeLectura(sesion)}
                />
              ))}
            </ul>
          </section>
        )}

        {/* La actividad es de los contactos que han activado "compartir
            actividad": si no hay nada, la sección entera no se pinta, para no
            dejar un titular sobre un hueco. /actividad ya tiene su propio
            estado vacío. */}
        {eventos.length > 0 && (
          <section className="flex flex-col gap-[11px]">
            <Titulo
              texto="Lo último de tu círculo"
              href="/actividad"
              enlace="Ver toda la actividad"
            />
            <ul className="flex flex-col gap-[10px]">
              {eventos.map((ev) => (
                <EventoActividad
                  key={`${ev.kind}-${ev.event_id}`}
                  evento={ev}
                  portada={portadasFeed.get(ev.work_id) ?? null}
                  fotoActor={firmadas.get(fotos.get(ev.actor_username) ?? "") ?? null}
                  reacciones={reacciones.get(claveEvento(ev)) ?? sinReacciones()}
                  yo={yo}
                  yaLoTengo={yaTengo.has(ev.work_id)}
                  compacta
                />
              ))}
            </ul>
          </section>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="text-[20px] font-bold leading-6 text-[#2B2440]">Accesos rápidos</h2>
          <div className="flex flex-wrap gap-[7px]">
            <Acceso href="/buscar">
              <IconoMas />
              Añadir
            </Acceso>
            <Acceso href="/biblioteca?estado=pendientes">
              <IconoReloj />
              Pendientes
            </Acceso>
            <Acceso href="/biblioteca?estado=quiero">
              <IconoCorazon />
              Lo quiero
            </Acceso>
          </div>
        </section>
      </div>
    </Pantalla>
  );
}

function Titulo({ texto, href, enlace }: { texto: string; href: string; enlace: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-[21px] font-bold leading-[26px] text-[#2B2440]">{texto}</h2>
      <Link
        href={href}
        className="flex-none text-xs font-semibold leading-[15px] text-[#5B3FE0] hover:underline"
      >
        {enlace}
      </Link>
    </div>
  );
}

function FilaLibro({
  obra,
  pie,
  terminar = false,
}: {
  obra: Obra | null;
  pie?: string;
  // Solo en "Estás leyendo": cerrar la lectura sin pasar por el formulario.
  terminar?: boolean;
}) {
  const autor = (obra?.work_contributors ?? [])
    .filter((c) => c.role === "author")
    .sort((a, b) => a.position - b.position)[0]?.persons?.name;
  const portada = obra?.editions?.find((e) => e.cover_url)?.cover_url;
  const titulo = obra?.title_es || obra?.original_title;

  return (
    // El marco pasa al <li> porque el botón no puede ir dentro del enlace:
    // un <button> dentro de un <a> es HTML inválido y rompe el teclado.
    <li className="flex items-center gap-3 rounded-2xl border border-[#F3F4F6] px-[11px] py-3 transition hover:bg-gray-50">
      <Link href={`/libros/${obra?.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        {portada ? (
          // eslint-disable-next-line @next/next/no-img-element -- portada externa, no descargada: ver CLAUDE.md §6.
          <img
            src={portada}
            alt=""
            className="h-[70px] w-[50px] flex-none rounded-[6px] object-cover"
          />
        ) : (
          <div className="flex h-[70px] w-[50px] flex-none items-center justify-center rounded-[6px] bg-[#EDE7FB] text-[#5B3FE0]">
            <IconoLibro />
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <p className="truncate text-[13px] font-bold leading-4 text-[#2B2440]">{titulo}</p>
          <p className="truncate text-[11px] leading-[13px] text-[#6B7280]">
            {autor || "Autor desconocido"}
          </p>
          {pie && <p className="truncate text-[11px] leading-[13px] text-[#6B7280]">{pie}</p>}
        </div>
      </Link>

      {terminar && obra?.id && (
        <form action={terminarLectura.bind(null, obra.id)} className="flex-none">
          <button
            type="submit"
            // La sección puede traer dos libros: sin el título, quien navega por
            // botones oye "Lo he terminado" dos veces y no sabe cuál es cuál.
            aria-label={titulo ? `He terminado «${titulo}»` : "Lo he terminado"}
            className="rounded-full border border-[#DAD2F8] px-[11px] py-[6px] text-[11px] font-semibold leading-[14px] text-[#5B3FE0] transition hover:bg-[#EDE7FB]"
          >
            Lo he terminado
          </button>
        </form>
      )}
    </li>
  );
}

// Pie de "Últimos leídos": cuándo se terminó y, si la hay, la valoración.
// No se usa el componente de estrellas porque aquí la fila ya va apretada.
function pieDeLectura(sesion: Terminada): string {
  const partes: string[] = [];
  if (sesion.finished_on) {
    partes.push(
      new Date(`${sesion.finished_on}T00:00:00`).toLocaleDateString("es-ES", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    );
  }
  if (sesion.rating) {
    partes.push(`${sesion.rating.toFixed(1).replace(".", ",")} / 5`);
  }
  return partes.join(" · ");
}

function Acceso({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="flex items-center justify-center gap-2 rounded-full border border-[#DAD2F8] px-3 py-[10px] text-xs font-semibold leading-[15px] text-[#5B3FE0] transition hover:bg-[#F6F0FF]"
    >
      {children}
    </Link>
  );
}

function Bienvenida() {
  return (
    <MarcoAcceso>
      <div className="flex flex-1 flex-col items-center justify-center gap-[22px] pt-7">
        <Marca grande />
        <IlustracionAcceso />

        <div className="flex w-full flex-col gap-[10px] pt-[10px]">
          <BotonGoogle />

          <Link
            href="/login"
            className={`${BOTON_ACCESO} bg-[#5B3FE0] text-white hover:bg-[#4B32C4]`}
          >
            Iniciar sesión
          </Link>
          <Link
            href="/registro"
            className={`${BOTON_ACCESO} border border-[#5B3FE0] text-[#5B3FE0] hover:bg-white/60`}
          >
            Crear cuenta
          </Link>
        </div>

        <p className="text-xs font-medium leading-[15px] text-[#604861]">
          Un lugar para todas tus lecturas.
        </p>
      </div>
    </MarcoAcceso>
  );
}
