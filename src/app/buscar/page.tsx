import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { NavInterna } from "@/components/nav-interna";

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
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6">
      <NavInterna />

      <h1 className="text-2xl font-semibold text-gray-900">Buscar</h1>

      <Suspense fallback={<p className="text-gray-500">Buscando…</p>}>
        <Resultados searchParams={searchParams} />
      </Suspense>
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
          className="flex-1 rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-md bg-gray-900 px-4 py-2 font-medium text-white"
        >
          Buscar
        </button>
      </form>

      <p className="text-sm text-gray-600">
        ¿Tienes el libro en la mano?{" "}
        <Link href="/libros/por-isbn" className="underline">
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
            className="underline"
          >
            Añádelo a mano
          </Link>
          .
        </p>
      )}

      {resultados.length > 0 && (
        <ul className="flex flex-col divide-y divide-gray-200">
          {resultados.map((obra) => (
            <li key={obra.id} className="py-3">
              <Link
                href={`/libros/${obra.id}`}
                className="text-gray-900 hover:underline"
              >
                {obra.title_es || obra.original_title}
                {obra.first_year ? ` (${obra.first_year})` : ""}
              </Link>
              {obra.title_es && obra.title_es !== obra.original_title && (
                <span className="ml-2 text-sm text-gray-500">
                  {obra.original_title}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

async function buscar(q: string): Promise<Resultado[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("search_works", { q, lim: 20 });
  return (data as Resultado[] | null) ?? [];
}
