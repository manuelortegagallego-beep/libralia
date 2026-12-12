import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  buscarEnCatalogo,
  buscarPorTituloEnGoogleBooks,
  normalizarIsbn,
  type LibroCatalogo,
} from "@/lib/catalogo";
import { anadirDesdeCatalogo } from "@/lib/busqueda-actions";
import { EstadoVacio, Pantalla } from "@/components/pantalla";

export const instant = false;

type Params = { q?: string; estado?: string; externo?: string; error?: string };
type Props = { searchParams: Promise<Params> };

type Resultado = {
  id: string;
  original_title: string;
  title_es: string | null;
  first_year: number | null;
};

const ESTADOS: Record<string, string> = {
  lo_quiero: "Quiero",
  pendiente: "Pendientes",
  leido: "Mis lecturas",
};

export default function BuscarPage({ searchParams }: Props) {
  return (
    <Pantalla titulo="Buscar">
      <Suspense fallback={<p className="text-gray-500">Buscando…</p>}>
        <Resultados searchParams={searchParams} />
      </Suspense>
    </Pantalla>
  );
}

async function Resultados({ searchParams }: Props) {
  // Esta sección depende del texto buscado en cada petición: nunca se
  // precalcula ni se cachea.
  await connection();
  const { q: qRaw, estado, externo, error } = await searchParams;
  const q = (qRaw ?? "").trim();
  const destino = estado && estado in ESTADOS ? estado : undefined;

  // La misma barra sirve para el ISBN (CLAUDE.md §5): si lo que han escrito
  // es uno válido, se busca por ISBN en vez de por título.
  const isbn13 = normalizarIsbn(q);

  const propios = q.length >= 2 ? await buscar(isbn13 ?? q, isbn13) : [];

  // Buscar y dar de alta son el mismo flujo (CLAUDE.md §5): primero nuestra
  // base, y solo si no encuentra nada —o si el usuario lo pide con "buscar
  // también fuera"— se consulta el catálogo externo.
  const consultarFuera = q.length >= 2 && (propios.length === 0 || externo === "1");
  const externos = !consultarFuera
    ? []
    : isbn13
      ? [await buscarEnCatalogo(isbn13)].filter((l): l is LibroCatalogo => l !== null)
      : await buscarPorTituloEnGoogleBooks(q, 8);

  return (
    <>
      <form action="/buscar" method="get" className="flex gap-2">
        {destino && <input type="hidden" name="estado" value={destino} />}
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Título, autor o ISBN…"
          className="flex-1 rounded-xl border border-gray-200 bg-[#FAFAFA] px-3 py-2 focus:border-[#5B3FE0] focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-full bg-[#5B3FE0] px-4 py-2 font-medium text-white transition hover:bg-[#4B32C4]"
        >
          Buscar
        </button>
      </form>

      {destino && (
        <p className="text-sm text-gray-500">
          Lo que elijas se añadirá a <strong className="font-medium text-[#2B2440]">{ESTADOS[destino]}</strong>.
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error === "guardar"
            ? "No hemos podido guardar el libro. Inténtalo de nuevo."
            : "Ese resultado no era válido. Prueba con otro."}
        </p>
      )}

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

      {q.length === 0 && (
        <EstadoVacio texto="Escribe un título o un autor. Buscaremos primero en Libralia y, si no está, en el catálogo de Google Books." />
      )}

      {propios.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium text-gray-700">En Libralia</h2>
          <ul className="flex flex-col gap-3">
            {propios.map((obra) => (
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
          {!consultarFuera && (
            <p className="text-sm text-gray-500">
              ¿No es ninguno?{" "}
              <Link
                href={enlaceBuscar(q, destino, true)}
                className="font-medium text-[#5B3FE0] hover:underline"
              >
                Buscar también en Google Books
              </Link>
              .
            </p>
          )}
        </section>
      )}

      {consultarFuera && externos.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium text-gray-700">En el catálogo de Google Books</h2>
          <ul className="flex flex-col gap-3">
            {externos.map((libro) => (
              <li key={`${libro.provider}-${libro.externalId}`}>
                <FichaExterna libro={libro} estado={destino} />
              </li>
            ))}
          </ul>
          <p className="text-sm text-gray-500">
            Al añadirlo se guarda en Libralia para todo el mundo, con su procedencia.
          </p>
        </section>
      )}

      {q.length >= 2 && propios.length === 0 && externos.length === 0 && (
        <EstadoVacio
          texto={`No hemos encontrado nada para «${q}», ni aquí ni en Google Books.`}
          accion={
            <Link
              href={`/libros/nuevo?titulo=${encodeURIComponent(q)}${destino ? `&estado=${destino}` : ""}`}
              className="rounded-full bg-[#5B3FE0] px-5 py-2.5 font-medium text-white transition hover:bg-[#4B32C4]"
            >
              Añadirlo a mano
            </Link>
          }
        />
      )}

      {q.length >= 2 && externos.length > 0 && (
        <p className="text-sm text-gray-500">
          ¿Sigue sin aparecer?{" "}
          <Link
            href={`/libros/nuevo?titulo=${encodeURIComponent(q)}${destino ? `&estado=${destino}` : ""}`}
            className="font-medium text-[#5B3FE0] hover:underline"
          >
            Añadirlo a mano
          </Link>
          .
        </p>
      )}
    </>
  );
}

function enlaceBuscar(q: string, estado: string | undefined, externo: boolean): string {
  const params = new URLSearchParams({ q });
  if (estado) params.set("estado", estado);
  if (externo) params.set("externo", "1");
  return `/buscar?${params.toString()}`;
}

function FichaExterna({
  libro,
  estado,
}: {
  libro: LibroCatalogo;
  estado: string | undefined;
}) {
  return (
    <form
      action={anadirDesdeCatalogo}
      className="flex items-center gap-3 rounded-2xl border border-gray-100 p-3"
    >
      <input type="hidden" name="provider" value={libro.provider} />
      <input type="hidden" name="external_id" value={libro.externalId} />
      <input type="hidden" name="title" value={libro.title} />
      <input type="hidden" name="authors" value={libro.authors.join(", ")} />
      <input type="hidden" name="isbn13" value={libro.isbn13 ?? ""} />
      <input type="hidden" name="publisher" value={libro.publisher ?? ""} />
      <input type="hidden" name="year" value={libro.year ?? ""} />
      <input type="hidden" name="language" value={libro.language ?? ""} />
      <input type="hidden" name="pages" value={libro.pages ?? ""} />
      <input type="hidden" name="cover_url" value={libro.coverUrl ?? ""} />
      {estado && <input type="hidden" name="estado" value={estado} />}

      {libro.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={libro.coverUrl}
          alt=""
          className="h-16 w-12 flex-none rounded-lg object-cover"
        />
      ) : (
        <div className="flex h-16 w-12 flex-none items-center justify-center rounded-lg bg-[#EDE7FB]">
          <BookIcon />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-[#2B2440]">{libro.title}</span>
        <span className="truncate text-sm text-gray-500">
          {libro.authors.join(", ") || "Autor desconocido"}
        </span>
        <span className="truncate text-xs text-gray-400">
          {[libro.publisher, libro.year].filter(Boolean).join(" · ") || "Sin más datos"}
        </span>
      </div>

      <button
        type="submit"
        className="flex-none rounded-full bg-[#5B3FE0] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#4B32C4]"
      >
        Añadir
      </button>
    </form>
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

async function buscar(q: string, isbn13: string | null): Promise<Resultado[]> {
  const supabase = await createClient();

  // Con un ISBN no vale la búsqueda por similitud de título: se mira la
  // edición concreta, que es lo que lo identifica.
  if (isbn13) {
    const { data: edicion } = await supabase
      .from("editions")
      .select("works ( id, original_title, title_es, first_year )")
      .eq("isbn13", isbn13)
      .maybeSingle<{ works: Resultado | null }>();
    return edicion?.works ? [edicion.works] : [];
  }

  const { data } = await supabase.rpc("search_works", { q, lim: 20 });
  return (data as Resultado[] | null) ?? [];
}
