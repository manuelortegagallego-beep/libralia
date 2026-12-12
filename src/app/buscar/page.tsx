import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { NavInterna } from "@/components/nav-interna";
import { BarraInferior } from "@/components/barra-inferior";

export const instant = false;

type Props = { searchParams: Promise<{ q?: string }> };

type Resultado = {
  id: string;
  original_title: string;
  title_es: string | null;
  first_year: number | null;
};

export default function BuscarPage({ searchParams }: Props) {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6 pb-28">
      <NavInterna />

      <h1 className="text-2xl font-semibold text-[#2B2440]">Buscar</h1>

      <Suspense fallback={<p className="text-gray-500">Buscando…</p>}>
        <Resultados searchParams={searchParams} />
      </Suspense>

      <BarraInferior />
    </main>
  );
}

async function Resultados({ searchParams }: Props) {
  // Esta sección depende del texto buscado en cada petición: nunca se
  // precalcula ni se cachea.
  await connection();
  const { q: qRaw } = await searchParams;
  const q = (qRaw ?? "").trim();

  const resultados = q.length >= 2 ? await buscar(q) : [];

  return (
    <>
      <form action="/buscar" method="get" className="flex gap-2">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Título del libro…"
          className="flex-1 rounded-xl border border-gray-200 bg-[#FAFAFA] px-3 py-2 focus:border-[#5B3FE0] focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-xl bg-[#5B3FE0] px-4 py-2 font-medium text-white transition hover:bg-[#4B32C4]"
        >
          Buscar
        </button>
      </form>

      <p className="text-sm text-gray-500">
        ¿Tienes el libro en la mano?{" "}
        <Link href="/libros/por-isbn" className="font-medium text-[#5B3FE0] hover:underline">
          Busca por ISBN
        </Link>
        .
      </p>

      {q.length > 0 && q.length < 2 && (
        <p className="text-gray-500">Escribe al menos 2 caracteres.</p>
      )}

      {q.length >= 2 && resultados.length === 0 && (
        <p className="text-gray-600">
          No hemos encontrado nada para «{q}».{" "}
          <Link
            href={`/libros/nuevo?titulo=${encodeURIComponent(q)}`}
            className="font-medium text-[#5B3FE0] hover:underline"
          >
            Añádelo a mano
          </Link>
          .
        </p>
      )}

      {resultados.length > 0 && (
        <ul className="flex flex-col gap-3">
          {resultados.map((obra) => (
            <li key={obra.id}>
              <Link
                href={`/libros/${obra.id}`}
                className="flex items-center gap-3 rounded-2xl border border-gray-100 p-3 transition hover:border-gray-200 hover:bg-gray-50"
              >
                <div className="flex h-14 w-10 flex-none items-center justify-center rounded-lg bg-[#EDE7FB]">
                  <BookIcon />
                </div>
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-medium text-[#2B2440]">
                    {obra.title_es || obra.original_title}
                    {obra.first_year ? ` (${obra.first_year})` : ""}
                  </span>
                  {obra.title_es && obra.title_es !== obra.original_title && (
                    <span className="truncate text-sm text-gray-500">
                      {obra.original_title}
                    </span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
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

async function buscar(q: string): Promise<Resultado[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("search_works", { q, lim: 20 });
  return (data as Resultado[] | null) ?? [];
}
