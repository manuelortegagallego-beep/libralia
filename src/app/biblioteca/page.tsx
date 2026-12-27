import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { describeEstado, clasesEstado } from "@/lib/estado-lectura";
import { BotonPrincipal, EstadoVacio, Pantalla, type Tab } from "@/components/pantalla";
import { FilaLibro } from "@/components/fila-libro";
import { BotonComprar, NotaAfiliado } from "@/components/boton-comprar";
import { IconoMas } from "@/components/iconos";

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
      "id, reading_status, ownership, created_at, works ( id, original_title, title_es, first_year, editions ( cover_url, isbn13 ), work_genres ( position, genres ( name_es ) ), work_contributors ( role, position, persons ( name ) ) )"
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

      {/* Una sola tarjeta con separadores, no una tarjeta por libro: con
          listas largas el borde repetido partía la página en cajitas. */}
      <ul className="flex flex-col rounded-2xl border border-[#F3F4F6] px-[11px]">
        {libros.map((libro, indice) => {
          const autor = (libro.works?.work_contributors ?? [])
            .filter((c) => c.role === "author")
            .sort((a, b) => a.position - b.position)[0]?.persons?.name;
          const portada = libro.works?.editions?.find((e) => e.cover_url)?.cover_url;
          const estadoLabel = describeEstado(libro);
          // Se enseña la PRINCIPAL, que es la de `position` más baja
          // (27-12-2026). Antes era `.find(...)`, o sea la primera que
          // llegara: con varias categorías salía una al azar, y podía ser la
          // menos representativa del libro.
          const categoria = [...(libro.works?.work_genres ?? [])]
            .filter((wg) => wg.genres)
            .sort((a, b) => a.position - b.position)[0]?.genres?.name_es;

          return (
            <li
              key={libro.id}
              className={`py-[9px] ${indice > 0 ? "border-t border-[#F3F4F6]" : ""}`}
            >
              <FilaLibro
                href={`/libros/${libro.works?.id}`}
                portada={portada}
                titulo={libro.works?.title_es || libro.works?.original_title}
                autor={[autor || "Autor desconocido", libro.works?.first_year]
                  .filter(Boolean)
                  .join(" · ")}
                // La categoría y el estado bajan a la tercera línea: la
                // derecha de la fila es ahora el sitio de los botones en todos
                // los listados, y aquí no hay ninguno. De paso la fila entera
                // vuelve a ser clicable, incluido el chip.
                extra={
                  <div className="flex flex-wrap items-center gap-[5px]">
                    {categoria && (
                      <span className="rounded-full bg-[#F3F4F6] px-2 py-[3px] text-[10px] font-semibold leading-[13px] text-[#6B7280]">
                        {categoria}
                      </span>
                    )}
                    <span className={clasesEstado(estadoLabel)}>{estadoLabel}</span>
                  </div>
                }
                // Solo en "Los quiero": es la lista de lo que te apetece y no
                // tienes, o sea la unica donde comprar es el paso siguiente.
                // En "Pendientes" ya lo tienes, y en "Mis lecturas" lo has
                // leido: ahi el boton seria una invitacion a comprar algo que
                // ya es tuyo.
                //
                // Va en `debajo` y no en `acciones`: a lo ancho, por lo que
                // explica src/components/boton-comprar.tsx.
                debajo={
                  actual === "quiero" ? (
                    <BotonComprar
                      datos={{
                        isbn13: libro.works?.editions?.find((e) => e.isbn13)?.isbn13,
                        titulo: libro.works?.title_es || libro.works?.original_title,
                        autor,
                      }}
                      texto="Regálatelo"
                    />
                  ) : undefined
                }
              />
            </li>
          );
        })}
      </ul>

      {/* La nota va una vez al pie, no en cada fila: tiene que leerse antes de
          pulsar, pero repetida veinte veces seria ruido. */}
      {actual === "quiero" && <NotaAfiliado />}
    </>
  );
}

