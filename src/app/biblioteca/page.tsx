import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { describeEstado, clasesEstado } from "@/lib/estado-lectura";
import { EstadoVacio, Pantalla, type Tab } from "@/components/pantalla";

// La biblioteca es siempre la del usuario que la ve: nunca es estática.
export const instant = false;

type Props = { searchParams: Promise<{ estado?: string }> };

// Las tres pestañas parten la biblioteca entera sin solaparse: "Mis lecturas"
// recoge también los que estás leyendo y los abandonados (todo lo que has
// llegado a empezar), y los otros dos reparten lo pendiente según si ya lo
// tienes o no.
const TABS = [
  {
    valor: "lecturas",
    etiqueta: "Mis lecturas",
    estadoAlta: "leido",
    vacio: "Aquí irán los libros que hayas empezado, terminado o abandonado.",
  },
  {
    valor: "pendientes",
    etiqueta: "Pendientes",
    estadoAlta: "pendiente",
    vacio: "Aquí irán los libros que ya tienes pero todavía no has empezado.",
  },
  {
    valor: "quiero",
    etiqueta: "Quiero",
    estadoAlta: "lo_quiero",
    vacio: "Aquí irán los libros que quieres leer y todavía no tienes.",
  },
] as const;

type ValorTab = (typeof TABS)[number]["valor"];

function tabActual(estado: string | undefined): ValorTab {
  const encontrado = TABS.find((t) => t.valor === estado);
  return encontrado ? encontrado.valor : "lecturas";
}

export default async function BibliotecaPage({ searchParams }: Props) {
  const { estado } = await searchParams;
  const actual = tabActual(estado);
  const estadoAlta = TABS.find((t) => t.valor === actual)!.estadoAlta;

  const tabs: Tab[] = TABS.map((t) => ({
    href: `/biblioteca?estado=${t.valor}`,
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
          className="flex-none rounded-full bg-[#5B3FE0] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#4B32C4]"
        >
          + Añadir
        </Link>
      }
    >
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
    editions: { cover_url: string | null }[];
    work_contributors: Contribuidor[];
  } | null;
};

async function Lista({ searchParams }: Props) {
  // Fuerza esta sección a ejecutarse siempre en cada petición (nunca en el
  // prerenderizado estático): depende de la sesión del usuario que la ve.
  await connection();
  const { estado } = await searchParams;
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
      "id, reading_status, ownership, created_at, works ( id, original_title, title_es, first_year, editions ( cover_url ), work_contributors ( role, position, persons ( name ) ) )"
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

  const { data: libros } = await query.returns<Fila[]>();

  if (!libros || libros.length === 0) {
    const pestana = TABS.find((t) => t.valor === actual)!;
    return (
      <EstadoVacio
        texto={pestana.vacio}
        accion={
          <Link
            href={`/buscar?estado=${pestana.estadoAlta}`}
            className="rounded-full bg-[#5B3FE0] px-5 py-2.5 font-medium text-white transition hover:bg-[#4B32C4]"
          >
            Buscar un libro
          </Link>
        }
      />
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {libros.map((libro) => {
        const autor = (libro.works?.work_contributors ?? [])
          .filter((c) => c.role === "author")
          .sort((a, b) => a.position - b.position)[0]?.persons?.name;
        const portada = libro.works?.editions?.find((e) => e.cover_url)?.cover_url;
        const estadoLabel = describeEstado(libro);

        return (
          <li key={libro.id}>
            <Link
              href={`/libros/${libro.works?.id}`}
              className="flex items-center gap-3 rounded-2xl border border-gray-100 p-2 transition hover:border-gray-200 hover:bg-gray-50"
            >
              {portada ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={portada}
                  alt=""
                  className="h-16 w-12 flex-none rounded-lg object-cover"
                />
              ) : (
                <div className="flex h-16 w-12 flex-none items-center justify-center rounded-lg bg-[#EDE7FB]">
                  <BookIcon />
                </div>
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="truncate font-medium text-[#2B2440]">
                  {libro.works?.title_es || libro.works?.original_title}
                </p>
                <p className="truncate text-sm text-gray-500">
                  {autor || "Autor desconocido"}
                  {libro.works?.first_year ? ` · ${libro.works.first_year}` : ""}
                </p>
                <span
                  className={`w-fit rounded-full px-2 py-0.5 text-xs font-medium ${clasesEstado(estadoLabel)}`}
                >
                  {estadoLabel}
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function BookIcon() {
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
