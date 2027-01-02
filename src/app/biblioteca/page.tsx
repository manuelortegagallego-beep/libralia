import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { describeEstado, clasesEstado } from "@/lib/estado-lectura";
import { BotonPrincipal, EstadoVacio, Pantalla, type Tab } from "@/components/pantalla";
import { PieTarjeta, RejillaLibros, TarjetaLibro } from "@/components/tarjeta-libro";
import { Estrellas } from "@/components/iconos";
import { MasLeidos } from "@/components/mas-leidos";
import { librosMasLeidos } from "@/lib/recuentos";

import { rutaDeObra } from "@/lib/obra-url";
// La biblioteca es siempre la del usuario que la ve: nunca es estática.
export const instant = false;

type Props = { searchParams: Promise<{ estado?: string; categoria?: string }> };

// Las tres pestañas parten la biblioteca entera sin solaparse: "Mis lecturas"
// recoge también los que estás leyendo y los abandonados (todo lo que has
// llegado a empezar), y los otros dos reparten lo pendiente según si ya lo
// tienes o no.
const TABS = [
  {
    valor: "lecturas",
    etiqueta: "Mis lecturas",
    estadoAlta: "leido",
    vacioTitulo: "Tu biblioteca empieza aquí",
    vacio: "Añade tu primer libro y crea un espacio para tus lecturas.",
  },
  {
    valor: "pendientes",
    etiqueta: "Pendientes",
    estadoAlta: "pendiente",
    vacioTitulo: "Nada pendiente todavía",
    vacio: "Aquí irán los libros que ya tienes pero todavía no has empezado.",
  },
  {
    valor: "quiero",
    etiqueta: "Los quiero",
    estadoAlta: "lo_quiero",
    vacioTitulo: "Lo que quieres leer, en un sitio",
    vacio: "Aquí irán los libros que quieres leer y todavía no tienes.",
  },
] as const;

type ValorTab = (typeof TABS)[number]["valor"];

function tabActual(estado: string | undefined): ValorTab {
  const encontrado = TABS.find((t) => t.valor === estado);
  return encontrado ? encontrado.valor : "lecturas";
}

export default async function BibliotecaPage({ searchParams }: Props) {
  const { estado, categoria } = await searchParams;
  const actual = tabActual(estado);

  // El filtro por categoría viaja entre pestañas: si llegas desde "Mis
  // categorías favoritas" y cambias de pestaña, sigue filtrando.
  const cola = categoria ? `&categoria=${encodeURIComponent(categoria)}` : "";
  const tabs: Tab[] = TABS.map((t) => ({
    href: `/biblioteca?estado=${t.valor}${cola}`,
    etiqueta: t.etiqueta,
    activa: t.valor === actual,
  }));

  return (
    <Pantalla
      titulo="Mi biblioteca"
      tabs={tabs}
      // SIN botón de "+ Añadir" arriba a la derecha desde el 31-12-2026.
      // Con la biblioteca vacía había dos botones de añadir en la misma
      // pantalla —ése y el del estado vacío— diciendo lo mismo, y el de
      // arriba se llevaba el morado sólido, que es el que marca la acción
      // principal. Añadir se hace desde Buscar, que está en la barra inferior
      // y sale en todas las pantallas; repetirlo aquí era el mismo ruido que
      // retiró "Accesos rápidos" de Inicio (§12, 18-12-2026).
    >
      {categoria && (
        <div className="flex flex-wrap items-center gap-[7px]">
          <span className="rounded-full bg-[#EDE7FB] px-[10px] py-[6px] text-[11px] font-semibold leading-[14px] text-[#5B3FE0]">
            {categoria}
          </span>
          <Link
            href={`/biblioteca?estado=${actual}`}
            className="text-[11px] font-semibold leading-[14px] text-[#6B7280] hover:underline"
          >
            Quitar filtro
          </Link>
        </div>
      )}

      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Lista searchParams={searchParams} />
      </Suspense>
    </Pantalla>
  );
}

type Contribuidor = {
  role: string;
  position: number;
  persons: { name: string } | null;
};

type Fila = {
  id: string;
  reading_status: "to_read" | "reading" | "read" | "abandoned";
  ownership: "not_owned" | "owned" | "borrowed";
  works: {
    id: string;
    original_title: string;
    title_es: string | null;
    first_year: number | null;
    editions: { cover_url: string | null; isbn13: string | null }[];
    work_genres: { position: number; genres: { name_es: string } | null }[];
    work_contributors: Contribuidor[];
  } | null;
  // Para pintar las estrellas (28-12-2026). La valoración es de la LECTURA,
  // no del libro (CLAUDE.md §3), así que de una relectura vale la nota más
  // alta: quedarse con la última castigaría una relectura floja de algo que
  // encantó. Mismo criterio que "Mis libros favoritos" y que la estantería
  // de un contacto.
  reading_sessions: { rating: number | null }[];
};

async function Lista({ searchParams }: Props) {
  // Fuerza esta sección a ejecutarse siempre en cada petición (nunca en el
  // prerenderizado estático): depende de la sesión del usuario que la ve.
  await connection();
  const { estado, categoria } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  let query = supabase
    .from("user_books")
    .select(
      "id, reading_status, ownership, created_at, reading_sessions ( rating ), works ( id, slug, original_title, title_es, first_year, editions ( cover_url, isbn13 ), work_genres ( position, genres ( name_es ) ), work_contributors ( role, position, persons ( name ) ) )"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const actual = tabActual(estado);
  if (actual === "lecturas") {
    query = query.in("reading_status", ["read", "reading", "abandoned"]);
  } else if (actual === "pendientes") {
    query = query.eq("reading_status", "to_read").eq("ownership", "owned");
  } else {
    query = query.eq("reading_status", "to_read").eq("ownership", "not_owned");
  }

  // El recuento de TODA la biblioteca, no solo el de esta pestaña: es lo que
  // distingue "aquí no tienes nada" de "no tienes nada en ninguna parte", y
  // solo lo segundo justifica ofrecer lo más leído de la casa. Es un `head`
  // dentro del mismo viaje, así que no añade espera.
  const [{ data: todos }, { count: enTodaLaBiblioteca }] = await Promise.all([
    query.returns<Fila[]>(),
    supabase
      .from("user_books")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id),
  ]);

  // El filtro por categoría se aplica en memoria sobre lo que ya ha vuelto:
  // las categorías llegan anidadas en el mismo select, así que filtrarlas en
  // Postgres obligaría a un join aparte para ahorrar unas pocas filas.
  const libros = categoria
    ? (todos ?? []).filter((l) =>
        (l.works?.work_genres ?? []).some((wg) => wg.genres?.name_es === categoria)
      )
    : (todos ?? []);

  if (libros.length === 0) {
    const pestana = TABS.find((t) => t.valor === actual)!;
    if (categoria) {
      return (
        <EstadoVacio
          titulo="Nada en esa categoría"
          texto={`No tienes libros de «${categoria}» en esta pestaña.`}
          accion={
            <BotonPrincipal href={`/biblioteca?estado=${actual}`}>
              Ver toda la pestaña
            </BotonPrincipal>
          }
        />
      );
    }
    // LO MÁS LEÍDO EN LIBBOOK (31-12-2026), y solo con la biblioteca entera
    // vacía. Quien acaba de llegar no se queda con dos botones y un hueco:
    // debajo tiene veinte libros que mirar, con sus botones de un toque. Con
    // una pestaña vacía pero libros en otra NO se pinta: ahí no falta qué
    // leer, falta un libro en esa lista.
    const descubrir =
      (enTodaLaBiblioteca ?? 0) === 0 ? await librosMasLeidos(supabase, 20) : [];

    return (
      <>
      <EstadoVacio
        titulo={pestana.vacioTitulo}
        texto={pestana.vacio}
        accion={
          // Dos puertas y no una (31-12-2026): quien no encuentra su libro
          // por el título se queda sin salida con un solo botón, y contarlo
          // con sus palabras es justo la que se inventó para eso (§4.22).
          // La segunda solo cuando el extractor está configurado, por lo
          // mismo que la caja no se pinta sin clave.
          <div className="flex flex-col items-center gap-2">
            <BotonPrincipal href={`/buscar?estado=${pestana.estadoAlta}`} icono>
              Añadir un libro
            </BotonPrincipal>
            {process.env.ANTHROPIC_API_KEY && (
              <Link
                href="/buscar#contar"
                className="text-xs font-semibold text-[#5B3FE0] hover:underline"
              >
                O cuéntamelo con tus palabras
              </Link>
            )}
          </div>
        }
      />
      {descubrir.length > 0 && (
        <section className="mt-6 flex flex-col gap-[11px]">
          <h2 className="text-[21px] font-bold leading-[26px] text-[#2B2440]">
            Lo más leído en Libbook
          </h2>
          <p className="text-[13px] leading-[18px] text-[#6B7280]">
            Lo que más gente ha terminado por aquí. Si te suena alguno, puedes
            guardarlo de un toque.
          </p>
          {/* REJILLA y no carrusel: esto es una lista que se recorre entera,
              no un escaparate de cinco (§12). Sin `yaTengo`: la biblioteca
              está vacía, así que no hay ninguno que ya sea suyo. */}
          <MasLeidos
            libros={descubrir}
            volver={`/biblioteca?estado=${actual}`}
            formato="rejilla"
          />
        </section>
      )}
      </>
    );
  }

  return (
    <>
      <p className="text-xs font-medium leading-[15px] text-[#6B7280]">
        {libros.length === 1 ? "1 libro" : `${libros.length} libros`}
      </p>

      {/* REJILLA DE TRES, no una lista (28-12-2026). Es el mismo diseño que
          "Últimos leídos" de Inicio: la portada manda, porque es lo que
          identifica un libro de un vistazo, y a 50x70 no se veía. En una
          pantalla se recorre entera, así que es rejilla y no carrusel. */}
      <RejillaLibros>
        {libros.map((libro) => {
          const autor = (libro.works?.work_contributors ?? [])
            .filter((c) => c.role === "author")
            .sort((a, b) => a.position - b.position)[0]?.persons?.name;
          const portada = libro.works?.editions?.find((e) => e.cover_url)?.cover_url;
          const estadoLabel = describeEstado(libro);
          // De una relectura vale la nota más alta: ver el tipo `Fila`.
          const notas = (libro.reading_sessions ?? [])
            .map((s) => s.rating)
            .filter((r): r is number => typeof r === "number");
          const mejorNota = notas.length ? Math.max(...notas) : null;

          return (
            <TarjetaLibro
              key={libro.id}
              conModal
              enMiBiblioteca
              workId={libro.works?.id}
              anio={libro.works?.first_year}
              href={rutaDeObra(libro.works)}
              portada={portada}
              titulo={libro.works?.title_es || libro.works?.original_title || "Sin título"}
              autor={autor}
              // EL CHIP DE ESTADO SE CAYÓ, salvo dos casos. "Leído",
              // "Pendiente" y "Lo quiero" repetían el nombre de la pestaña en
              // la que ya estás, así que no decían nada. "Leyendo" y
              // "Abandonado" SÍ se quedan: la pestaña "Mis lecturas" mezcla
              // los tres y sin el chip no habría forma de distinguirlos. Es
              // la misma regla que ya regía en la estantería de un contacto.
              //
              // En su sitio van las estrellas, que es lo que de verdad
              // distingue un libro leído de otro.
              pie={
                mejorNota !== null ? (
                  <Estrellas valor={mejorNota} tam={11} etiqueta={false} />
                ) : estadoLabel === "Leyendo" || estadoLabel === "Abandonado" ? (
                  <span className={`w-fit ${clasesEstado(estadoLabel)}`}>{estadoLabel}</span>
                ) : libro.works?.first_year ? (
                  <PieTarjeta>{libro.works.first_year}</PieTarjeta>
                ) : undefined
              }
              // El botón de compra lo pinta el MODAL, siempre y en todas las
              // pestañas (28-12-2026). Aquí solo se le dice el ISBN, que
              // afina la búsqueda, y cómo llamarlo: en "Los quiero" es un
              // libro que te apetece y no tienes, así que "Regálatelo".
              isbn13={libro.works?.editions?.find((e) => e.isbn13)?.isbn13}
              textoCompra={actual === "quiero" ? "Regálatelo" : undefined}
            />
          );
        })}
      </RejillaLibros>

      {/* La nota se fue CON el botón: ahora los dos viven dentro del modal,
          que es donde hay que leerla antes de pulsar. Aquí ya no se pinta
          ninguno de los dos. */}
    </>
  );
}

