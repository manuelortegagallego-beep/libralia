import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { describeEstado, clasesEstado } from "@/lib/estado-lectura";
import { NavInterna } from "@/components/nav-interna";
import { BarraInferior } from "@/components/barra-inferior";

// La biblioteca es siempre la del usuario que la ve: nunca es estática.
export const instant = false;

type Props = { searchParams: Promise<{ estado?: string }> };

const FILTROS = [
  { valor: "", etiqueta: "Todos" },
  { valor: "leido", etiqueta: "Leídos" },
  { valor: "pendiente", etiqueta: "Pendientes" },
  { valor: "quiero", etiqueta: "Quiero" },
] as const;

export default function BibliotecaPage({ searchParams }: Props) {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6 pb-28">
      <NavInterna />

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-[#2B2440]">Mi biblioteca</h1>
        <Link
          href="/libros/nuevo"
          className="rounded-full bg-[#5B3FE0] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#4B32C4]"
        >
          + Añadir
        </Link>
      </div>

      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Filtros searchParams={searchParams} />
        <Lista searchParams={searchParams} />
      </Suspense>

      <BarraInferior />
    </main>
  );
}

async function Filtros({ searchParams }: Props) {
  const { estado } = await searchParams;
  const actual = estado ?? "";

  return (
    <div className="flex gap-2 overflow-x-auto">
      {FILTROS.map((filtro) => {
        const activo = filtro.valor === actual;
        return (
          <Link
            key={filtro.valor}
            href={filtro.valor ? `/biblioteca?estado=${filtro.valor}` : "/biblioteca"}
            className={`flex-none rounded-full px-4 py-1.5 text-sm font-medium transition ${
              activo
                ? "bg-[#5B3FE0] text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {filtro.etiqueta}
          </Link>
        );
      })}
    </div>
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

  if (estado === "leido") {
    query = query.eq("reading_status", "read");
  } else if (estado === "pendiente") {
    query = query.eq("reading_status", "to_read").eq("ownership", "owned");
  } else if (estado === "quiero") {
    query = query.eq("reading_status", "to_read").eq("ownership", "not_owned");
  }

  const { data: libros } = await query.returns<Fila[]>();

  if (!libros || libros.length === 0) {
    return (
      <p className="text-gray-600">
        {estado
          ? "No hay ningún libro con este filtro."
          : (
            <>
              Todavía no has añadido ningún libro.{" "}
              <Link href="/libros/nuevo" className="underline">
                Añade el primero
              </Link>
              .
            </>
          )}
      </p>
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
