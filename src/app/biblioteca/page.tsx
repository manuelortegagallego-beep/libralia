import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { describeEstado, clasesEstado } from "@/lib/estado-lectura";
import { BotonPrincipal, EstadoVacio, Pantalla, type Tab } from "@/components/pantalla";
import { PieTarjeta, RejillaLibros, TarjetaLibro } from "@/components/tarjeta-libro";
import { BotonComprar, NotaAfiliado } from "@/components/boton-comprar";
import { Estrellas, IconoMas } from "@/components/iconos";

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
  const estadoAlta = TABS.find((t) => t.valor === actual)!.estadoAlta;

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
      accion={
        <Link
          href={`/buscar?estado=${estadoAlta}`}
          className="flex flex-none items-center justify-center gap-[5px] rounded-full bg-[#5B3FE0] px-3 py-[9px] text-xs font-semibold leading-[15px] text-white transition hover:bg-[#4B32C4]"
        >
          <IconoMas />
          Añadir
        </Link>
      }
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
      "id, reading_status, ownership, created_at, reading_sessions ( rating ), works ( id, original_title, title_es, first_year, editions ( cover_url, isbn13 ), work_genres ( position, genres ( name_es ) ), work_contributors ( role, position, persons ( name ) ) )"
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

  const { data: todos } = await query.returns<Fila[]>();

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
    return (
      <EstadoVacio
        titulo={pestana.vacioTitulo}
        texto={pestana.vacio}
        accion={
          <BotonPrincipal href={`/buscar?estado=${pestana.estadoAlta}`} icono>
            Añadir un libro
          </BotonPrincipal>
        }
      />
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
              workId={libro.works?.id}
              anio={libro.works?.first_year}
              href={`/libros/${libro.works?.id}`}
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
              // Dentro del modal, no bajo la portada. Solo en "Los quiero":
              // es la lista de lo que te apetece y no tienes, o sea la única
              // donde comprar es el paso siguiente.
              acciones={
                actual === "quiero" ? (
                  <BotonComprar
                    datos={{
                      isbn13: libro.works?.editions?.find((e) => e.isbn13)?.isbn13,
                      titulo: libro.works?.title_es || libro.works?.original_title,
                      autor,
                    }}
                    texto="Regálatelo"
                    variante="modal"
                  />
                ) : undefined
              }
            />
          );
        })}
      </RejillaLibros>

      {/* La nota va una vez al pie, no en cada fila: tiene que leerse antes de
          pulsar, pero repetida veinte veces seria ruido. */}
      {actual === "quiero" && <NotaAfiliado />}
    </>
  );
}

