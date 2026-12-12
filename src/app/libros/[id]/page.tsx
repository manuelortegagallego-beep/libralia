import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  actualizarEstado,
  actualizarVisibilidadLibro,
  actualizarVisibilidadWishlist,
  anadirGeneros,
  cambiarEstadoLectura,
} from "@/lib/libros-actions";
import { anadirALista } from "@/lib/listas-actions";
import { describeEstado } from "@/lib/estado-lectura";
import { VistaPreviaGoogleBooks } from "./vista-previa-google-books";
import { BarraInferior } from "@/components/barra-inferior";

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

type Edicion = { cover_url: string | null; publisher: string | null };

type Genero = { id: number; slug: string; name_es: string };

type GeneroAsignado = {
  genres: Genero | null;
};

export default async function LibroPage({ params }: Props) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: work } = await supabase
    .from("works")
    .select(
      "id, original_title, title_es, first_year, original_language, created_by, verified, editions ( cover_url, publisher ), work_contributors ( role, position, persons ( name ) )"
    )
    .eq("id", id)
    .is("merged_into", null)
    .single();

  if (!work) {
    notFound();
  }

  const autores = ((work.work_contributors ?? []) as unknown as Contribuidor[])
    .filter((c) => c.role === "author")
    .sort((a, b) => a.position - b.position)
    .map((c) => c.persons?.name)
    .filter((nombre): nombre is string => Boolean(nombre));

  const ediciones = (work.editions ?? []) as unknown as Edicion[];
  const portada = ediciones.find((e) => e.cover_url)?.cover_url ?? null;
  const editorial = ediciones.find((e) => e.publisher)?.publisher ?? null;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-4 px-5 pb-28 pt-6">
      <div className="flex gap-4">
        {portada ? (
          // eslint-disable-next-line @next/next/no-img-element -- portada externa, no descargada: ver CLAUDE.md §6.
          <img
            src={portada}
            alt=""
            className="h-36 w-24 flex-none rounded-xl object-cover"
          />
        ) : (
          <div className="h-36 w-24 flex-none rounded-xl bg-[#EDE7FB]" />
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl font-semibold text-[#2B2440]">
            {work.title_es || work.original_title}
          </h1>
          {work.title_es && work.title_es !== work.original_title && (
            <p className="text-sm text-gray-500">Título original: {work.original_title}</p>
          )}
          <p className="text-gray-600">
            {autores.length ? autores.join(", ") : "Autor desconocido"}
            {work.first_year ? ` · ${work.first_year}` : ""}
          </p>
          {editorial && <p className="text-sm text-gray-500">{editorial}</p>}
        </div>
      </div>

      <VistaPreviaGoogleBooks workId={work.id} />

      <Suspense fallback={<p className="text-gray-500">Cargando tu biblioteca…</p>}>
        <MiEstado workId={work.id} creadoPor={work.created_by} verificado={work.verified} />
      </Suspense>

      <BarraInferior />
    </main>
  );
}

async function MiEstado({
  workId,
  creadoPor,
  verificado,
}: {
  workId: string;
  creadoPor: string | null;
  verificado: boolean;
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

  const { data: generosDeLaObra } = await supabase
    .from("work_genres")
    .select("genres ( id, slug, name_es )")
    .eq("work_id", workId);

  const generosAsignados = ((generosDeLaObra ?? []) as unknown as GeneroAsignado[])
    .map((wg) => wg.genres)
    .filter((g): g is Genero => Boolean(g));

  const etiquetasGeneros = generosAsignados.length > 0 && (
    <div className="flex flex-wrap gap-2">
      {generosAsignados.map((g) => (
        <span key={g.id} className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-700">
          {g.name_es}
        </span>
      ))}
    </div>
  );

  if (!user) {
    return (
      <div className="flex flex-col gap-3">
        {etiquetasGeneros}
        <p className="text-sm text-gray-600">
          <Link href="/login" className="underline">
            Inicia sesión
          </Link>{" "}
          para añadirlo a tu biblioteca.
        </p>
      </div>
    );
  }

  const { data: userBook } = await supabase
    .from("user_books")
    .select("id, reading_status, ownership, visibility, wishlist_visibility")
    .eq("work_id", workId)
    .eq("user_id", user.id)
    .maybeSingle();

  const sesiones = userBook
    ? (
        await supabase
          .from("reading_sessions")
          .select(
            "id, started_on, finished_on, outcome, rating, review, visibility, contains_spoilers, personal_note"
          )
          .eq("user_book_id", userBook.id)
          .order("created_at", { ascending: false })
      ).data ?? []
    : [];

  const necesitaTodosGeneros = user.id === creadoPor && !verificado
  const { data: todosGeneros } = necesitaTodosGeneros
    ? await supabase.from("genres").select("id, slug, name_es").order("name_es")
    : { data: null }

  const { data: misListas } = await supabase
    .from("lists")
    .select("id, name")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const idsMisListas = (misListas ?? []).map((l) => l.id);
  const { data: listasConEsteLibro } =
    idsMisListas.length > 0
      ? await supabase
          .from("list_items")
          .select("list_id")
          .eq("work_id", workId)
          .in("list_id", idsMisListas)
      : { data: [] };
  const idsConEsteLibro = new Set((listasConEsteLibro ?? []).map((li) => li.list_id));
  const listasPendientes = (misListas ?? []).filter((l) => !idsConEsteLibro.has(l.id));

  return (
    <div className="flex flex-col gap-4">
      {etiquetasGeneros}
      <div className="flex flex-col gap-3">
        <p className="text-sm text-gray-600">
          Tu estado: <strong>{describeEstado(userBook)}</strong>
        </p>
        <div className="flex flex-wrap gap-2">
          <EstadoForm workId={workId} estado="lo_quiero" etiqueta="Lo quiero" />
          <EstadoForm workId={workId} estado="pendiente" etiqueta="Pendiente" />
          <LecturaForm workId={workId} estado="leyendo" etiqueta="Leyendo" />
          <LecturaForm workId={workId} estado="abandonado" etiqueta="Abandonado" />
          <Link
            href={`/libros/${workId}/leido`}
            className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
          >
            {userBook?.reading_status === "read" ? "Volver a leer" : "Leído"}
          </Link>
        </div>
        {userBook?.reading_status === "to_read" && (
          <WishlistVisibilidadForm
            workId={workId}
            visibilidad={userBook.wishlist_visibility}
          />
        )}
        {userBook && userBook.reading_status !== "to_read" && (
          <VisibilidadLibroForm workId={workId} visibilidad={userBook.visibility} />
        )}
      </div>

      {sesiones.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-gray-200 pt-3">
          <h2 className="text-sm font-medium text-gray-700">Mis lecturas</h2>
          <ul className="flex flex-col gap-3">
            {sesiones.map((s) => (
              <li key={s.id} className="text-sm text-gray-600">
                <div className="flex flex-wrap items-center gap-2">
                  <span>{describeOutcome(s.outcome)}</span>
                  {s.finished_on && <span>· {s.finished_on}</span>}
                  {s.rating && <span>· {describeRating(s.rating)}</span>}
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500">
                    {describeVisibilidad(s.visibility)}
                  </span>
                </div>
                {s.review &&
                  (s.contains_spoilers ? (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-gray-500">
                        Contiene spoilers · mostrar reseña
                      </summary>
                      <p className="mt-1 whitespace-pre-wrap text-gray-700">{s.review}</p>
                    </details>
                  ) : (
                    <p className="mt-1 whitespace-pre-wrap text-gray-700">{s.review}</p>
                  ))}
                {s.personal_note && (
                  <p className="mt-1 whitespace-pre-wrap rounded-md bg-amber-50 px-2 py-1 text-amber-900">
                    <span className="font-medium">Tu nota personal:</span> {s.personal_note}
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

      <AnadirAListaForm
        workId={workId}
        pendientes={listasPendientes}
        tieneListas={idsMisListas.length > 0}
      />
    </div>
  );
}

function describeOutcome(outcome: string): string {
  if (outcome === "finished") return "Leído";
  if (outcome === "reading") return "Leyendo";
  if (outcome === "abandoned") return "Abandonado";
  return outcome;
}

function describeVisibilidad(visibility: string): string {
  if (visibility === "private") return "Privada";
  if (visibility === "contacts") return "Contactos";
  if (visibility === "public") return "Pública";
  return visibility;
}

function describeRating(rating: number): string {
  const llenas = Math.floor(rating);
  const media = rating % 1 !== 0;
  return "★".repeat(llenas) + (media ? "½" : "");
}

function EstadoForm({
  workId,
  estado,
  etiqueta,
}: {
  workId: string;
  estado: string;
  etiqueta: string;
}) {
  return (
    <form action={actualizarEstado.bind(null, workId)}>
      <input type="hidden" name="estado" value={estado} />
      <button
        type="submit"
        className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
      >
        {etiqueta}
      </button>
    </form>
  );
}

const NIVELES_VISIBILIDAD = ["private", "contacts", "public"] as const;

function VisibilidadLibroForm({
  workId,
  visibilidad,
}: {
  workId: string;
  visibilidad: string;
}) {
  return (
    <form
      action={actualizarVisibilidadLibro.bind(null, workId)}
      className="flex items-center gap-2 text-sm text-gray-600"
    >
      <label htmlFor="visibility">Visibilidad del libro</label>
      <select
        id="visibility"
        name="visibility"
        defaultValue={visibilidad}
        className="rounded-md border border-gray-300 px-2 py-1 focus:border-gray-900 focus:outline-none"
      >
        {NIVELES_VISIBILIDAD.map((v) => (
          <option key={v} value={v}>
            {describeVisibilidad(v)}
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="rounded-md border border-gray-300 px-2 py-1 text-xs font-medium text-gray-900 hover:bg-gray-50"
      >
        Guardar
      </button>
      <span className="text-xs text-gray-400">
        Tus lecturas nunca serán más públicas que esto.
      </span>
    </form>
  );
}

const NIVELES_WISHLIST = ["private", "contacts", "public"] as const;

function WishlistVisibilidadForm({
  workId,
  visibilidad,
}: {
  workId: string;
  visibilidad: string;
}) {
  return (
    <form
      action={actualizarVisibilidadWishlist.bind(null, workId)}
      className="flex items-center gap-2 text-sm text-gray-600"
    >
      <label htmlFor="wishlist_visibility">Visibilidad de tu wishlist/pendiente</label>
      <select
        id="wishlist_visibility"
        name="wishlist_visibility"
        defaultValue={visibilidad}
        className="rounded-md border border-gray-300 px-2 py-1 focus:border-gray-900 focus:outline-none"
      >
        {NIVELES_WISHLIST.map((v) => (
          <option key={v} value={v}>
            {describeVisibilidad(v)}
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="rounded-md border border-gray-300 px-2 py-1 text-xs font-medium text-gray-900 hover:bg-gray-50"
      >
        Guardar
      </button>
    </form>
  );
}

function LecturaForm({
  workId,
  estado,
  etiqueta,
}: {
  workId: string;
  estado: "leyendo" | "abandonado";
  etiqueta: string;
}) {
  return (
    <form action={cambiarEstadoLectura.bind(null, workId, estado)}>
      <button
        type="submit"
        className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
      >
        {etiqueta}
      </button>
    </form>
  );
}

function AnadirAListaForm({
  workId,
  pendientes,
  tieneListas,
}: {
  workId: string;
  pendientes: { id: string; name: string }[];
  tieneListas: boolean;
}) {
  if (!tieneListas) {
    return (
      <p className="border-t border-gray-200 pt-3 text-sm text-gray-600">
        <Link href="/listas" className="underline">
          Crea una lista
        </Link>{" "}
        para poder añadir este libro.
      </p>
    );
  }
  if (pendientes.length === 0) {
    return null;
  }
  return (
    <form
      action={anadirALista.bind(null, workId)}
      className="flex flex-col gap-2 border-t border-gray-200 pt-3"
    >
      <h2 className="text-sm font-medium text-gray-700">Añadir a lista</h2>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {pendientes.map((lista) => (
          <label key={lista.id} className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" name="listas" value={lista.id} />
            {lista.name}
          </label>
        ))}
      </div>
      <button
        type="submit"
        className="self-start rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
      >
        Añadir
      </button>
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
      className="flex flex-col gap-2 border-t border-gray-200 pt-3"
    >
      <h2 className="text-sm font-medium text-gray-700">Añadir géneros</h2>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {pendientes.map((genero) => (
          <label key={genero.id} className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" name="generos" value={genero.id} />
            {genero.name_es}
          </label>
        ))}
      </div>
      <button
        type="submit"
        className="self-start rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
      >
        Guardar géneros
      </button>
    </form>
  );
}
