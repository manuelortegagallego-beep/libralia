import { cache, Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ImagenPortada } from "@/components/imagen-portada";
import { BotonEnvio } from "@/components/boton-accion";
import {
  actualizarEstado,
  actualizarVisibilidadWishlist,
  anadirGeneros,
  cambiarEstadoLectura,
  eliminarDeBiblioteca,
} from "@/lib/libros-actions";
import { cargarReacciones } from "@/lib/reacciones";
import { ReaccionesRecibidas } from "@/components/reacciones-recibidas";
import { cargarComentarios } from "@/lib/comentarios";
import { Comentarios } from "@/components/comentarios";
import { resenasDeContactos } from "@/lib/resenas-contactos";
import { ResenasDeContactos } from "@/components/resenas-contactos";
import { SinopsisObra } from "@/components/sinopsis-obra";
import { describeEstado } from "@/lib/estado-lectura";
import { VistaPreviaGoogleBooks } from "./vista-previa-google-books";
import { LecturaForm } from "./lectura-form";
import { Pantalla } from "@/components/pantalla";
import { ToggleVisibilidad } from "@/components/toggle-visibilidad";
import { ETIQUETA_VISIBILIDAD } from "@/lib/visibilidad";
import { Estrellas, IconoAtras, IconoLibro } from "@/components/iconos";
import { origenPublico } from "@/lib/origen";
import { usuarioActual } from "@/lib/sesion";
import { esUuid } from "@/lib/obra-url";
import { portadaParaCompartir, subtituloDeLibro } from "@/lib/open-graph";
import { mensajeDeLibro } from "@/lib/compartir";
import { CompartirLibro } from "@/components/compartir-libro";
import { EnviarAContacto } from "@/components/enviar-a-contacto";
import { BotonComprar } from "@/components/boton-comprar";

// La ficha muestra siempre el estado del usuario que la ve: nunca es estática.
export const instant = false;

type Props = {
  params: Promise<{ id: string }>;
};

type Contribuidor = {
  role: string;
  position: number;
  persons: { name: string } | null;
};

type Edicion = {
  cover_url: string | null;
  publisher: string | null;
  // Para el botón de comprar (CLAUDE.md §7): el enlace se genera a partir del
  // ISBN, o de título + autor cuando la edición no lo trae.
  isbn13: string | null;
};

type Genero = { id: number; slug: string; name_es: string };

type GeneroAsignado = {
  genres: Genero | null;
};

type Visibilidad = "private" | "contacts" | "public";

// La obra y sus datos de catálogo, una sola vez por petición.
//
// Next llama a `generateMetadata` y al componente por separado, así que sin
// `cache` de React esta consulta se haría DOS veces en cada visita a una
// ficha. `cache` no es una caché entre peticiones (eso chocaría con §4.10):
// memoiza dentro de una misma petición y muere con ella, igual que
// `perfilDeLaSesion` en src/lib/perfil-sesion.ts.
const cargarObra = cache(async (id: string) => {
  const supabase = await createClient();
  const { data: work } = await supabase
    .from("works")
    .select(
      "id, slug, original_title, title_es, first_year, original_language, created_by, verified, data_source, editions ( cover_url, publisher, isbn13 ), work_contributors ( role, position, persons ( name ) )"
    )
    // La ficha se abre por slug (`/libros/patria`) o por uuid: lo segundo es
    // lo que llevan los enlaces ya repartidos, y tiene que seguir valiendo.
    .eq(esUuid(id) ? "id" : "slug", id)
    .is("merged_into", null)
    .single();

  if (!work) return null;

  const autores = ((work.work_contributors ?? []) as unknown as Contribuidor[])
    .filter((c) => c.role === "author")
    .sort((a, b) => a.position - b.position)
    .map((c) => c.persons?.name)
    .filter((nombre): nombre is string => Boolean(nombre));

  const ediciones = (work.editions ?? []) as unknown as Edicion[];

  return {
    work,
    autores,
    titulo: work.title_es || work.original_title,
    portada: ediciones.find((e) => e.cover_url)?.cover_url ?? null,
    editorial: ediciones.find((e) => e.publisher)?.publisher ?? null,
    isbn13: ediciones.find((e) => e.isbn13)?.isbn13 ?? null,
  };
});

// Lo que se ve al pegar el enlace de un libro en WhatsApp (26-12-2026).
// El porqué, y por qué no choca con §4.10, está en src/lib/open-graph.ts.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const datos = await cargarObra(id);

  // Una obra que no existe no necesita tarjeta: la página dará 404.
  if (!datos) return { title: "Libro no encontrado · Libbook" };

  const descripcion = subtituloDeLibro({
    autores: datos.autores,
    anio: datos.work.first_year,
    editorial: datos.editorial,
  });
  const imagen = portadaParaCompartir(datos.portada);

  return {
    title: `${datos.titulo} · Libbook`,
    description: descripcion,
    // El canónico es el slug, porque la misma ficha responde además por uuid
    // y no conviene que cuenten como dos páginas distintas.
    alternates: { canonical: `/libros/${datos.work.slug || datos.work.id}` },
    // Se sale del noindex por defecto del layout raíz: esto es catálogo
    // (`works_select using (true)`), es igual para todo el mundo y ya se
    // servía sin sesión desde el 26-12-2026.
    robots: { index: true, follow: true },
    openGraph: {
      title: datos.titulo,
      description: descripcion,
      url: `${await origenPublico()}/libros/${datos.work.slug || datos.work.id}`,
      siteName: "Libbook",
      type: "book",
      locale: "es_ES",
      ...(imagen ? { images: [{ url: imagen, alt: `Portada de ${datos.titulo}` }] } : {}),
    },
    twitter: {
      // Sin portada, la tarjeta ancha deja una franja vacía enorme.
      card: imagen ? "summary_large_image" : "summary",
      title: datos.titulo,
      description: descripcion,
      ...(imagen ? { images: [imagen] } : {}),
    },
  };
}

export default async function LibroPage({ params }: Props) {
  // La ficha consulta Supabase ya en la cabecera (título, portada, autores),
  // así que no hay nada que prerenderizar: sin esto, Next intenta hacer
  // estática esta parte y avisa de "unstable value Date.now()" al construir
  // el cliente de Supabase. La página ya era dinámica (instant = false).
  await connection();
  const { id } = await params;

  // La misma consulta que ya hizo `generateMetadata`: `cargarObra` la memoiza
  // dentro de esta petición, así que aquí no hay un segundo viaje.
  const datos = await cargarObra(id);
  if (!datos) {
    notFound();
  }

  // Quien llega con el uuid —un enlace repartido antes de que hubiera slugs—
  // acaba en el bonito. Es permanente (308) a propósito: lo pegado en un chat
  // no se va a corregir solo. Los listados enlazan ya al slug (rutaDeObra),
  // así que esta redirección es la red de seguridad, no el camino normal.
  if (esUuid(id) && datos.work.slug) {
    permanentRedirect(`/libros/${datos.work.slug}`);
  }

  const { work, autores, titulo, portada, editorial, isbn13 } = datos;
  const enlace = `${await origenPublico()}/libros/${work.slug || work.id}`;
  // Memoizada por petición (src/lib/sesion.ts), así que no cuesta un viaje:
  // `Pantalla` ya la ha preguntado.
  const haySesion = Boolean(await usuarioActual());

  return (
    <Pantalla>
      {/* Sin sesión esta vuelta atrás no lleva a ninguna parte: /biblioteca
          redirige a /login, o sea una pared justo en la primera línea de la
          página que abre quien recibe un enlace compartido. */}
      {haySesion && (
        <Link
          href="/biblioteca"
          className="flex w-fit items-center gap-[5px] text-xs font-semibold leading-[15px] text-[#5B3FE0]"
        >
          <IconoAtras />
          Mi biblioteca
        </Link>
      )}

      <div className="flex items-center gap-[15px]">
        {portada ? (
          <ImagenPortada
            url={portada}
            ancho={88}
            alto={124}
            className="h-[124px] w-[88px] flex-none rounded-[10px] object-cover"
          />
        ) : (
          <div className="flex h-[124px] w-[88px] flex-none items-center justify-center rounded-[10px] bg-[#EDE7FB] text-[#5B3FE0]">
            <IconoLibro className="h-7 w-7" />
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
          <h1 className="text-[25px] font-bold leading-[31px] text-[#2B2440]">
            {titulo}
          </h1>
          <p className="text-[13px] font-medium leading-4 text-[#6B7280]">
            {autores.length ? autores.join(", ") : "Autor desconocido"}
            {work.first_year ? ` · ${work.first_year}` : ""}
          </p>
          {editorial && (
            <p className="text-xs leading-[15px] text-[#6B7280]">{editorial}</p>
          )}
          {work.title_es && work.title_es !== work.original_title && (
            <p className="text-xs leading-[15px] text-[#6B7280]">
              Título original: {work.original_title}
            </p>
          )}
        </div>
      </div>

      {/* Compartir y comprar van ANTES de "Tu estado", y a lo ancho, porque
          desde el 26-12-2026 esta ficha es también la página que abre alguien
          SIN cuenta al recibir el enlace: para él, estas dos son las únicas
          acciones que existen. Para quien sí la tiene, su estado sigue justo
          debajo. */}
      {/* En paralelo y no apilados (27-12-2026): es la cabecera de la pantalla
          y en columna ocupaba dos filas enteras. Miden lo mismo porque los dos
          llevan `flex-1` (ver BOTON_FICHA en src/components/botones.ts), y si
          no hay botón de compra el de compartir se queda la fila entera sin
          que haya que ramificar aquí. `items-stretch` es el valor por defecto
          y es lo que iguala la altura cuando uno parte en dos líneas. */}
      <div className="flex flex-col gap-[7px]">
        <div className="flex gap-[7px]">
          <CompartirLibro
            titulo={titulo}
            enlace={enlace}
            mensaje={mensajeDeLibro({ titulo, autores, enlace })}
          >
            {/* Dentro de un Suspense propio: necesita sesión y contactos, y no
                debe retrasar el modal ni el resto de la ficha. */}
            <Suspense fallback={null}>
              <EnviarAContacto workId={work.id} />
            </Suspense>
          </CompartirLibro>

        {/* El texto es neutro, no "Regálatelo"/"Regálaselo" como en las listas
            de deseos: aquí no se sabe de quién es el libro —eso vive dentro
            del Suspense de abajo— y "Cómpralo" vale para los dos casos. */}
          <BotonComprar
            datos={{ isbn13, titulo, autor: autores[0] ?? null }}
            texto="Cómpralo"
            variante="ficha"
          />
        </div>

      </div>

      {/* La sinopsis, entera. Va antes de la vista previa de Google porque
          es el texto propio del libro y aquella es un enlace a otra cosa. */}
      <Suspense fallback={null}>
        <SinopsisObra workId={work.id} haySesion={haySesion} />
      </Suspense>

      <VistaPreviaGoogleBooks workId={work.id} />

      <Suspense
        fallback={<p className="text-xs text-[#6B7280]">Cargando tu biblioteca…</p>}
      >
        <MiEstado
          workId={work.id}
          creadoPor={work.created_by}
          verificado={work.verified}
          fuente={work.data_source}
        />
      </Suspense>
    </Pantalla>
  );
}

async function MiEstado({
  workId,
  creadoPor,
  verificado,
  fuente,
}: {
  workId: string;
  creadoPor: string | null;
  verificado: boolean;
  fuente: string | null;
}) {
  // Fuerza esta sección a ejecutarse siempre en cada petición (nunca en el
  // prerenderizado estático): depende de la sesión del usuario que la ve, y
  // también de los géneros, que pueden cambiar tras cada visita (si viviera
  // en la parte estática de arriba, quedaría obsoleta tras usar "Guardar
  // géneros").
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Aquí había una llamada a asegurarCategorias, retirada el 14-12-2026 por
  // lo que costaba: tres consultas más una llamada a Google Books en CADA
  // visita a la ficha de una obra sin categoría (medido: ~1 s la primera
  // vez, y se repetía en cada instancia nueva del servidor). Y no servía
  // para nada: las altas por catálogo ya guardan la categoría
  // (completarCategorias), y de las obras viejas solo quedan sin ella las
  // que Google no sabe categorizar, o sea justo aquellas en las que volver
  // a preguntar nunca iba a devolver nada. Para rellenos puntuales está
  // scripts/rellenar-categorias.mjs.

  // Estas dos no dependen una de otra: pedirlas a la vez ahorra un viaje.
  const [{ data: generosDeLaObra }, { data: userBook }] = await Promise.all([
    supabase
      .from("work_genres")
      .select("position, genres ( id, slug, name_es )")
      .eq("work_id", workId)
      // La primera es la principal (27-12-2026): el orden lo da
      // `position`, no el que devuelva la base.
      .order("position"),
    user
      ? supabase
          .from("user_books")
          .select("id, reading_status, ownership, visibility, wishlist_visibility")
          .eq("work_id", workId)
          .eq("user_id", user.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const generosAsignados = ((generosDeLaObra ?? []) as unknown as GeneroAsignado[])
    .map((wg) => wg.genres)
    .filter((g): g is Genero => Boolean(g));

  const etiquetasGeneros = generosAsignados.length > 0 && (
    <div className="flex flex-wrap gap-[5px]">
      {generosAsignados.map((g) => (
        <span
          key={g.id}
          className="rounded-full bg-[#F3F4F6] px-2 py-[5px] text-[10px] font-semibold leading-[13px] text-[#6B7280]"
        >
          {g.name_es}
        </span>
      ))}
    </div>
  );

  if (!user) {
    return (
      <div className="flex flex-col gap-3">
        {etiquetasGeneros}
        <p className="text-xs leading-4 text-[#6B7280]">
          <Link href="/login" className="font-semibold text-[#5B3FE0]">
            Inicia sesión
          </Link>{" "}
          para añadirlo a tu biblioteca.
        </p>
      </div>
    );
  }

  // Solo las altas manuales ofrecen elegir categoría a mano: las que vienen
  // del catálogo la traen ya puesta del proveedor y el usuario no la toca.
  const necesitaTodosGeneros = user.id === creadoPor && !verificado && fuente === "user"

  const [sesionesRes, { data: todosGeneros }] = await Promise.all([
    userBook
      ? supabase
          .from("reading_sessions")
          .select(
            "id, started_on, finished_on, outcome, rating, review, visibility, contains_spoilers, personal_note"
          )
          .eq("user_book_id", userBook.id)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    necesitaTodosGeneros
      ? supabase.from("genres").select("id, slug, name_es").order("name_es")
      : Promise.resolve({ data: null }),
  ]);
  const sesiones = sesionesRes.data ?? [];

  const actual = describeEstado(userBook);
  const ultima = sesiones[0];

  // Lo que te han dejado otros sobre ESTE libro. El feed solo enseña lo de
  // los demás, así que la ficha propia es donde el autor se entera de que han
  // reaccionado. La RPC solo devuelve lo de eventos que puedes ver o que son
  // tuyos: aquí siempre es lo segundo.
  const misEventos = userBook
    ? [
        { kind: "alta" as const, event_id: userBook.id },
        ...(ultima ? [{ kind: "lectura" as const, event_id: ultima.id }] : []),
      ]
    : [];

  // Las reseñas ajenas se piden SIEMPRE, tengas el libro o no: es lo que más
  // ayuda a quien llega a esta ficha sin tenerlo todavía. Las tres consultas
  // de arriba, en cambio, solo tienen sentido sobre un libro tuyo.
  const [[reacciones, comentarios, perfilPropio], resenasAjenas] = await Promise.all([
    userBook
      ? Promise.all([
          cargarReacciones(supabase, misEventos, user.id),
          cargarComentarios(supabase, misEventos),
          supabase.from("profiles").select("username, display_name").eq("id", user.id).single(),
        ])
      : Promise.resolve([new Map(), new Map<string, never[]>(), { data: null }] as const),
    resenasDeContactos(supabase, workId, user.id),
  ]);

  const miPerfil = perfilPropio.data;
  const yo = {
    userId: user.id,
    username: miPerfil?.username ?? "",
    nombre: miPerfil?.display_name || `@${miPerfil?.username ?? ""}`,
  };

  // Los comentarios de tu alta y de tu última lectura van juntos: en la ficha
  // no tiene sentido separar "lo que te dijeron del alta" de "lo que te
  // dijeron de la lectura". Se responde sobre la lectura si la hay.
  const comentariosRecibidos = userBook
    ? [
        ...(comentarios.get(`alta-${userBook.id}`) ?? []),
        ...(ultima ? (comentarios.get(`lectura-${ultima.id}`) ?? []) : []),
      ].sort((a, b) => a.creadoEn.localeCompare(b.creadoEn))
    : [];

  return (
    <div className="flex flex-col gap-[13px]">
      {etiquetasGeneros}

      <div className="flex flex-col gap-[7px]">
        <p className="text-sm font-bold leading-[18px] text-[#2B2440]">Tu estado:</p>
        <div className="flex flex-wrap gap-[6px]">
          <EstadoForm
            workId={workId}
            estado="lo_quiero"
            etiqueta="Lo quiero"
            activa={actual === "Lo quiero"}
          />
          <EstadoForm
            workId={workId}
            estado="pendiente"
            etiqueta="Pendiente"
            activa={actual === "Pendiente"}
          />
          <EstadoLecturaForm
            workId={workId}
            estado="leyendo"
            etiqueta="Leyendo"
            activa={actual === "Leyendo"}
          />
          <EstadoLecturaForm
            workId={workId}
            estado="abandonado"
            etiqueta="Abandonado"
            activa={actual === "Abandonado"}
          />
          <Link
            href={`/libros/${workId}/leido`}
            className={clasesChip(actual === "Leído")}
          >
            {userBook?.reading_status === "read" ? "Volver a leer" : "Leído"}
          </Link>
        </div>
      </div>

      {/* Un libro que todavía no has empezado no tiene lectura, así que este
          es su único mando de privacidad: sin él, la wishlist se quedaría sin
          forma de hacerse privada. En cuanto hay lectura, manda el selector
          de la lectura (decidido el 13-12-2026: fuera "Visibilidad del
          libro", que repetía la misma idea dos veces en la misma pantalla). */}
      {userBook?.reading_status === "to_read" && (
        <WishlistVisibilidadForm
          workId={workId}
          visibilidad={userBook.wishlist_visibility}
        />
      )}

      {userBook && ultima && (
        <>
          <div className="h-px w-full bg-[#F3F4F6]" />
          <p className="text-[11px] leading-[14px] text-[#6B7280]">
            {describeOutcome(ultima.outcome)}
            {ultima.finished_on
              ? ` · ${ultima.finished_on}`
              : ultima.started_on
                ? ` desde el ${ultima.started_on}`
                : ""}
          </p>
          <LecturaForm
            workId={workId}
            terminada={ultima.outcome === "finished"}
            rating={ultima.rating}
            review={ultima.review ?? ""}
            personalNote={ultima.personal_note ?? ""}
            spoilers={Boolean(ultima.contains_spoilers)}
            visibilidad={(ultima.visibility ?? userBook.visibility) as Visibilidad}
            maxVisibilidad={userBook.visibility as Visibilidad}
            finishedOn={ultima.finished_on}
            hoy={new Date().toISOString().slice(0, 10)}
          />
        </>
      )}

      {/* Lo que han escrito otros sobre este libro. Va ANTES de las
          reacciones recibidas porque habla del libro, no de ti, y porque es
          lo único de esta pantalla que sirve a quien todavía no lo tiene. */}
      <ResenasDeContactos resenas={resenasAjenas} />

      {userBook && (
        <ReaccionesRecibidas
          alta={reacciones.get(`alta-${userBook.id}`)}
          lectura={ultima ? reacciones.get(`lectura-${ultima.id}`) : undefined}
        />
      )}

      {/* Lo que te han comentado en Actividad. Aquí es donde el autor se
          entera y responde: el feed solo enseña lo de los demás. Puede borrar
          cualquiera, que es su muro; la política lo vuelve a comprobar. */}
      {userBook && comentariosRecibidos.length > 0 && (
        <div className="flex flex-col gap-[5px]">
          <p className="text-[13px] font-bold leading-4 text-[#2B2440]">
            Comentarios de otros lectores
          </p>
          <Comentarios
            fuente={ultima ? "lectura" : "alta"}
            eventId={ultima ? ultima.id : userBook.id}
            inicial={comentariosRecibidos}
            yo={yo}
            puedoModerar
          />
        </div>
      )}

      {sesiones.length > 1 && (
        <div className="flex flex-col gap-[7px]">
          <h2 className="text-[13px] font-bold leading-4 text-[#2B2440]">
            Lecturas anteriores
          </h2>
          <ul className="flex flex-col rounded-2xl border border-[#F3F4F6] px-[11px]">
            {sesiones.slice(1).map((s, i) => (
              <li
                key={s.id}
                className={`flex flex-col gap-1 py-[9px] text-xs leading-[15px] text-[#6B7280] ${
                  i > 0 ? "border-t border-[#F3F4F6]" : ""
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#2B2440]">
                    {describeOutcome(s.outcome)}
                  </span>
                  {s.finished_on && <span>· {s.finished_on}</span>}
                  {s.rating && <Estrellas valor={s.rating} tam={12} />}
                  <span className="rounded-full border border-[#F3F4F6] px-2 py-[3px] text-[10px] font-semibold leading-[13px]">
                    {describeVisibilidad(s.visibility)}
                  </span>
                </div>
                {s.review &&
                  (s.contains_spoilers ? (
                    <details>
                      <summary className="cursor-pointer">
                        Contiene spoilers · mostrar reseña
                      </summary>
                      <p className="mt-1 whitespace-pre-wrap text-[#555064]">{s.review}</p>
                    </details>
                  ) : (
                    <p className="whitespace-pre-wrap text-[#555064]">{s.review}</p>
                  ))}
                {s.personal_note && (
                  <p className="whitespace-pre-wrap text-[#555064]">
                    <span className="font-semibold">Tu nota personal:</span>{" "}
                    {s.personal_note}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {necesitaTodosGeneros && (
        <GenerosForm
          workId={workId}
          pendientes={(todosGeneros ?? []).filter(
            (g) => !generosAsignados.some((asignado) => asignado.id === g.id)
          )}
        />
      )}

      {userBook && <QuitarForm workId={workId} tieneLecturas={sesiones.length > 0} />}
    </div>
  );
}

// Quitar el libro de mi biblioteca. Va plegado y pide confirmación porque se
// lleva también las lecturas, con su valoración, reseña y nota personal.
function QuitarForm({ workId, tieneLecturas }: { workId: string; tieneLecturas: boolean }) {
  return (
    <details className="border-t border-[#F3F4F6] pt-[13px]">
      <summary className="w-fit cursor-pointer text-xs font-semibold leading-[15px] text-[#6B7280] hover:text-[#2B2440]">
        Quitar de mi biblioteca
      </summary>
      <div className="flex flex-col gap-[9px] pt-[9px]">
        <p className="text-xs leading-4 text-[#555064]">
          {tieneLecturas
            ? "Se borrarán también tus lecturas de este libro: la valoración, la reseña y la nota personal. No se puede deshacer."
            : "El libro saldrá de tu biblioteca. Puedes volver a añadirlo cuando quieras."}
        </p>
        <form action={eliminarDeBiblioteca.bind(null, workId)}>
          <BotonEnvio className="rounded-full border border-red-200 px-3 py-[7px] text-[11px] font-semibold leading-[14px] text-red-600 hover:bg-red-50">
            Sí, quitarlo
          </BotonEnvio>
        </form>
      </div>
    </details>
  );
}

// Chip de estado de la ficha: lila el que tienes puesto, contorno los demás.
function clasesChip(activa: boolean): string {
  return `rounded-full px-[10px] py-[6px] text-[11px] font-semibold leading-[14px] transition active:scale-[0.97] ${
    activa
      ? "bg-[#EDE7FB] text-[#5B3FE0]"
      : "border border-[#F3F4F6] text-[#6B7280] hover:bg-gray-50"
  }`;
}

function describeOutcome(outcome: string): string {
  if (outcome === "finished") return "Leído";
  if (outcome === "reading") return "Leyendo";
  if (outcome === "abandoned") return "Abandonado";
  return outcome;
}

function describeVisibilidad(visibility: string): string {
  return ETIQUETA_VISIBILIDAD[visibility as Visibilidad] ?? visibility;
}

function EstadoForm({
  workId,
  estado,
  etiqueta,
  activa,
}: {
  workId: string;
  estado: string;
  etiqueta: string;
  activa: boolean;
}) {
  return (
    <form action={actualizarEstado.bind(null, workId)}>
      <input type="hidden" name="estado" value={estado} />
      <BotonEnvio aria-pressed={activa} className={clasesChip(activa)}>
        {etiqueta}
      </BotonEnvio>
    </form>
  );
}

const BOTON_SECUNDARIO =
  "rounded-full border border-[#DAD2F8] px-3 py-1 text-[11px] font-semibold text-[#5B3FE0] transition active:scale-[0.97] hover:bg-[#EDE7FB]";

function WishlistVisibilidadForm({
  workId,
  visibilidad,
}: {
  workId: string;
  visibilidad: string;
}) {
  return (
    <form action={actualizarVisibilidadWishlist.bind(null, workId)}>
      <fieldset className="flex flex-col gap-[5px]">
        <legend className="text-xs font-semibold leading-4 text-[#2B2440]">
          Quién ve que lo quieres o lo tienes pendiente
        </legend>
        <ToggleVisibilidad
          name="wishlist_visibility"
          valor={visibilidad as Visibilidad}
          autoEnviar
        />
      </fieldset>
    </form>
  );
}

function EstadoLecturaForm({
  workId,
  estado,
  etiqueta,
  activa,
}: {
  workId: string;
  estado: "leyendo" | "abandonado";
  etiqueta: string;
  activa: boolean;
}) {
  return (
    <form action={cambiarEstadoLectura.bind(null, workId, estado)}>
      <BotonEnvio aria-pressed={activa} className={clasesChip(activa)}>
        {etiqueta}
      </BotonEnvio>
    </form>
  );
}


function GenerosForm({ workId, pendientes }: { workId: string; pendientes: Genero[] }) {
  if (pendientes.length === 0) {
    return null;
  }
  return (
    <form
      action={anadirGeneros.bind(null, workId)}
      className="flex flex-col gap-2 border-t border-[#F3F4F6] pt-3"
    >
      <h2 className="text-[13px] font-bold leading-4 text-[#2B2440]">Añadir categorías</h2>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {pendientes.map((genero) => (
          <label key={genero.id} className="flex items-center gap-2 text-xs text-[#555064]">
            <input type="checkbox" name="generos" value={genero.id} />
            {genero.name_es}
          </label>
        ))}
      </div>
      <BotonEnvio className={`w-fit ${BOTON_SECUNDARIO}`}>
        Guardar categorías
      </BotonEnvio>
    </form>
  );
}
