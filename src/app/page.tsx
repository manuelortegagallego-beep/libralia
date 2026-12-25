import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { usuarioAutomatico } from "@/lib/usuario";
import { createClient } from "@/lib/supabase/server";
import { fraunces } from "@/lib/fuentes";
import { Pantalla } from "@/components/pantalla";
import { BOTON_ACCION_LIBRO } from "@/components/botones";
import { EnlaceAccion } from "@/components/boton-accion";
import { FilaLibro } from "@/components/fila-libro";
import { InstalarApp } from "@/components/instalar-app";
import { BotonInvitar } from "@/components/boton-invitar";
import { IrAlAncla } from "@/components/ir-al-ancla";
import { LogoLibro } from "@/components/logo-libro";
import { BotonGoogle } from "@/components/boton-google";
import { BotonEnvio } from "@/components/boton-accion";
import { actualizarEstado } from "@/lib/libros-actions";
import {
  buscarAutores,
  buscarPortadas,
  cargarEventos,
  describir,
  hace,
  type Evento,
} from "@/lib/actividad";
import { obrasEnMiBiblioteca } from "@/lib/reacciones";
import { cuantosLoLeyeron, librosDeLaSemana, type LibroDeLaSemana } from "@/lib/semana";
import { sugerenciasParaMi } from "@/lib/sugerencias";
import { FilaSugerencia } from "@/components/sugerencia";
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

// Cuántos libros caben en la portada sin convertirla en una lista larga: para
// eso ya están las pantallas enteras, a un toque desde cada titular.
const EN_CURSO = 2;
const TERMINADOS = 5;
const CIRCULO = 5;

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

  const [{ data: profile }, { count: misLibros }, { data: enCurso }, { data: terminadas }, todos, semana, sugerencias] =
    await Promise.all([
      supabase.from("profiles").select("username, display_name").eq("id", user.id).single(),
      // Solo el recuento (`head`), que es lo que decide si se invita a
      // instalar la app: un libro "pendiente" no sale ni en "Estás leyendo"
      // ni en "Últimos leídos", así que mirar esas dos listas daría por vacía
      // una biblioteca que no lo está. Va dentro del mismo Promise.all, así
      // que no añade espera.
      supabase
        .from("user_books")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id),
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
      // Se piden más de los que caben porque abajo se quita el libro
      // repetido del mismo contacto (alta + lectura de la misma obra).
      cargarEventos(supabase, CIRCULO * 2),
      // No depende de nada de lo anterior y es la misma para todo el mundo:
      // va aquí para que no añada un viaje propio.
      librosDeLaSemana(supabase),
      // Dos consultas más, pero dentro del mismo viaje: no retrasan nada.
      sugerenciasParaMi(supabase, user.id),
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
  // La invitación a instalar no se le enseña a quien acaba de llegar: un
  // icono que abre una app vacía no invita a volver, y el alta es el momento
  // más frágil del embudo. Espera a que haya algo dentro —un libro propio o
  // movimiento del círculo—, que es cuando volver tiene premio. Sale de lo que
  // ya se ha consultado para la portada: ni una consulta más.
  // Un contacto que apunta un libro y lo termina después publica dos
  // eventos del mismo libro (§4.18), y en una lista de cinco eso es la
  // misma portada dos veces. En la portada se deja el más reciente de cada
  // libro y persona; en /actividad siguen estando los dos, que allí es la
  // conversación y cada uno tiene sus reacciones.
  const vistos = new Set<string>();
  const circulo = todos
    .filter((ev) => {
      const clave = `${ev.actor_username}|${ev.work_id}`;
      if (vistos.has(clave)) return false;
      vistos.add(clave);
      return true;
    })
    .slice(0, CIRCULO);

  const tieneAlgo = (misLibros ?? 0) > 0 || circulo.length > 0;
  const workIdsFeed = circulo.map((ev) => ev.work_id);
  const [portadasFeed, autoresFeed, yaTengo] = await Promise.all([
    buscarPortadas(supabase, workIdsFeed),
    buscarAutores(supabase, workIdsFeed),
    // Las dos secciones de abajo preguntan lo mismo, así que se pregunta una
    // vez con los dos juegos de obras.
    obrasEnMiBiblioteca(
      supabase,
      [...workIdsFeed, ...semana.map((l) => l.workId)],
      user.id
    ),
  ]);

  return (
    // La cara la pinta el marco, igual que en el resto de pantallas; aquí va
    // grande y acompañada de la marca, que ocupa el hueco que dejó el chip
    // "TU ESPACIO LECTOR" (retirado el 15-12-2026).
    <Pantalla
      marca={
        <div className="flex items-center gap-[7px]">
          <LogoLibro tam={44} />
          <p className={`${fraunces.className} text-[25px] font-semibold leading-[31px] text-[#2B2440]`}>
            Libbook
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
            src="/img/ilustracion-home.webp"
            alt=""
            width={800}
            height={600}
            priority
            className="h-[120px] w-[174px] flex-none object-contain"
          />
        </section>

        {/* Dos banners: el de instalar y el de invitar. Nunca salen los dos
            a la vez — el de invitar cede el paso, ver `useBannerInstalarVisible`
            — y los dos se descartan por separado, 30 días cada uno.
            El de invitar deja de ofrecerse al llegar a 10 contactos, el mismo
            tope que ya usaba el botón de Actividad. */}
        {tieneAlgo && <InstalarApp modo="banner" />}
        {tieneAlgo && (
          <Suspense fallback={null}>
            <BotonInvitar variante="banner" maximoContactos={10} />
          </Suspense>
        )}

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
                <Fila key={libro.id} obra={libro.works} terminar />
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
                <Fila
                  key={sesion.id}
                  obra={sesion.user_books?.works ?? null}
                  pie={pieDeLectura(sesion)}
                />
              ))}
            </ul>
          </section>
        )}

        {/* Los últimos libros de tu círculo. No es Actividad en pequeño:
            aquí no hay reacciones, ni comentarios, ni reseñas, porque la
            portada es un vistazo y la conversación vive en /actividad, a un
            toque de aquí. Pero sí son los dos tipos de evento: una sección
            de solo altas se saltaba los libros que un contacto añade ya
            leídos, que no publican alta (§4.18) y solo existen como lectura
            — y esos eran justo los más recientes. Si no hay nada, la sección
            entera no se pinta, para no dejar un titular sobre un hueco. */}
        {circulo.length > 0 && (
          <section className="flex flex-col gap-[11px]">
            <Titulo
              texto="Lo último de tu círculo"
              href="/actividad"
              enlace="Ver toda la actividad"
            />
            <ul className="flex flex-col gap-[10px]">
              {/* Dentro de la lista: la portada entera va en un <Suspense>, así
                  que fuera de aquí el ancla todavía no existe. */}
              <IrAlAncla />
              {circulo.map((ev) => (
                <FilaDelCirculo
                  key={ev.event_id}
                  ev={ev}
                  portada={portadasFeed.get(ev.work_id) ?? null}
                  autor={autoresFeed.get(ev.work_id) ?? null}
                  yaLoTengo={yaTengo.has(ev.work_id)}
                />
              ))}
            </ul>
          </section>
        )}

        {/* Recomendado para ti: la misma sección que Mi perfil, con el mismo
            nombre y la misma fila. Sale de tu propia biblioteca y del
            catálogo que ya tenemos, sin IA y sin llamadas externas. No tiene
            enlace a ninguna pantalla porque no hay ninguna detrás. */}
        {sugerencias.length > 0 && (
          <section className="flex flex-col gap-[11px]">
            <h2 className="text-[21px] font-bold leading-[26px] text-[#2B2440]">
              Recomendado para ti
            </h2>
            <ul className="flex flex-col gap-[10px]">
              {sugerencias.map((libro) => (
                <li
                  key={libro.workId}
                  className="rounded-2xl border border-[#F3F4F6] px-[11px] py-3"
                >
                  <FilaSugerencia libro={libro} volver="/" />
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Lo único de la portada que no habla de ti ni de tu círculo: lo que
            más se terminó en Libbook la semana pasada. La semana es natural
            y cerrada, así que el número no se mueve mientras lo miras; la
            cuenta la hace la base, porque con el cliente del usuario RLS solo
            dejaría contar lo suyo (§4.1). La primera semana de vida no
            devuelve nada y la sección no se pinta. */}
        {semana.length > 0 && (
          <section className="flex flex-col gap-[11px]">
            <h2 className="text-[21px] font-bold leading-[26px] text-[#2B2440]">
              Libros de la semana
            </h2>
            <ul className="flex flex-col gap-[10px]">
              {semana.map((libro) => (
                <FilaDeLaSemana
                  key={libro.workId}
                  libro={libro}
                  yaLoTengo={yaTengo.has(libro.workId)}
                />
              ))}
            </ul>
          </section>
        )}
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

function Fila({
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
    // El marco va en el <li> porque el atajo no puede ir dentro del enlace a
    // la ficha: un <a> dentro de otro <a> es HTML inválido y rompe el teclado.
    <li className="rounded-2xl border border-[#F3F4F6] px-[11px] py-3">
      <FilaLibro
        href={`/libros/${obra?.id}`}
        portada={portada}
        titulo={titulo}
        autor={autor}
        extra={
          pie ? (
            <p className="truncate text-[11px] leading-[13px] text-[#6B7280]">{pie}</p>
          ) : undefined
        }
        acciones={
          terminar && obra?.id ? (
            <EnlaceAccion
              href={`/libros/${obra.id}/leido`}
              // La sección puede traer dos libros: sin el título, quien navega
              // por enlaces oye "Lo he terminado" dos veces y no sabe cuál es.
              aria-label={titulo ? `He terminado «${titulo}»` : "Lo he terminado"}
              className={BOTON_ACCION_LIBRO}
            >
              Lo he terminado
            </EnlaceAccion>
          ) : undefined
        }
      />
    </li>
  );
}

// Una fila de "Libros de la semana". No lleva "Lo he leído" ni avisa a
// nadie por el camino del feed: detrás no hay un evento concreto, sino un
// recuento de varias personas sin un "quién lo publicó" (§4.15), igual que
// en "Sus lecturas" de Contactos.
function FilaDeLaSemana({
  libro,
  yaLoTengo,
}: {
  libro: LibroDeLaSemana;
  yaLoTengo: boolean;
}) {
  return (
    <li className="rounded-2xl border border-[#F3F4F6] px-[11px] py-3">
      <FilaLibro
        href={`/libros/${libro.workId}`}
        portada={libro.portada}
        titulo={libro.titulo}
        autor={libro.autor}
        extra={
          <p className="truncate text-[11px] leading-[13px] text-[#6B7280]">
            {cuantosLoLeyeron(libro.lecturas)}
          </p>
        }
        acciones={
          yaLoTengo ? undefined : (
            <>
              <EnlaceAccion
                href={`/libros/${libro.workId}/leido?volver=${encodeURIComponent("/")}`}
                aria-label={`He leído «${libro.titulo}»`}
                className={BOTON_ACCION_LIBRO}
              >
                Lo he leído
              </EnlaceAccion>
              <form action={actualizarEstado.bind(null, libro.workId)}>
                <input type="hidden" name="estado" value="lo_quiero" />
                <input type="hidden" name="volver" value="/" />
                <BotonEnvio className={BOTON_ACCION_LIBRO}>Me lo apunto</BotonEnvio>
              </form>
            </>
          )
        }
      />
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

// Una fila de "Lo último de tu círculo": el mismo listado de libros que el
// resto de la app (CLAUDE.md §12) con una línea de quién y cuándo encima. El
// nombre va fuera de <FilaLibro> porque su tercera línea vive dentro del
// enlace a la ficha, y un <a> dentro de otro <a> es HTML inválido.
function FilaDelCirculo({
  ev,
  portada,
  autor,
  yaLoTengo,
}: {
  ev: Evento;
  portada: string | null;
  autor: string | null;
  yaLoTengo: boolean;
}) {
  const nombre = ev.actor_display_name || `@${ev.actor_username}`;
  const ancla = `ev-${ev.event_id}`;
  const volver = `/#${ancla}`;

  return (
    <li
      id={ancla}
      className="scroll-mt-4 flex flex-col gap-[7px] rounded-2xl border border-[#F3F4F6] px-[11px] py-3"
    >
      <p className="flex items-center gap-1.5 text-[11px] leading-[14px] text-[#6B7280]">
        <Link
          href={`/perfil/${ev.actor_username}`}
          className="truncate font-semibold text-[#2B2440] hover:underline"
        >
          {nombre}
        </Link>
        <span aria-hidden>·</span>
        <time dateTime={ev.event_at} className="flex-none">
          {hace(ev.event_at)}
        </time>
      </p>

      <FilaLibro
        href={`/libros/${ev.work_id}`}
        portada={portada}
        titulo={ev.titulo}
        autor={autor}
        extra={
          <p className="truncate text-[11px] leading-[13px] text-[#6B7280]">
            {describir(ev)}
          </p>
        }
        acciones={
          yaLoTengo ? undefined : (
            <>
              <EnlaceAccion
                href={`/libros/${ev.work_id}/leido?de=${ev.kind}&ev=${ev.event_id}&volver=${encodeURIComponent(volver)}`}
                aria-label={`He leído «${ev.titulo}»`}
                className={BOTON_ACCION_LIBRO}
              >
                Lo he leído
              </EnlaceAccion>
              {/* Avisa a quien lo publicó, por la misma vía que Actividad. */}
              <form action={actualizarEstado.bind(null, ev.work_id)}>
                <input type="hidden" name="estado" value="lo_quiero" />
                <input type="hidden" name="avisar_fuente" value={ev.kind} />
                <input type="hidden" name="avisar_evento" value={ev.event_id} />
                <input type="hidden" name="volver" value={volver} />
                <BotonEnvio className={BOTON_ACCION_LIBRO}>Me lo apunto</BotonEnvio>
              </form>
            </>
          )
        }
      />
    </li>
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
