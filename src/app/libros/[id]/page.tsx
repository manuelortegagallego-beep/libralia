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
import { LecturaForm } from "./lectura-form";
import { Pantalla } from "@/components/pantalla";
import { Estrellas, IconoAtras, IconoLibro } from "@/components/iconos";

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

type Visibilidad = "private" | "contacts" | "public";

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
    <Pantalla>
      <Link
        href="/biblioteca"
        className="flex w-fit items-center gap-[5px] text-xs font-semibold leading-[15px] text-[#5B3FE0]"
      >
        <IconoAtras />
        Mi biblioteca
      </Link>

      <div className="flex items-center gap-[15px]">
        {portada ? (
          // eslint-disable-next-line @next/next/no-img-element -- portada externa, no descargada: ver CLAUDE.md §6.
          <img
            src={portada}
            alt=""
            className="h-[124px] w-[88px] flex-none rounded-[10px] object-cover"
          />
        ) : (
          <div className="flex h-[124px] w-[88px] flex-none items-center justify-center rounded-[10px] bg-[#EDE7FB] text-[#5B3FE0]">
            <IconoLibro className="h-7 w-7" />
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
          <h1 className="text-[25px] font-bold leading-[31px] text-[#2B2440]">
            {work.title_es || work.original_title}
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

      <VistaPreviaGoogleBooks workId={work.id} />

      <Suspense
        fallback={<p className="text-xs text-[#6B7280]">Cargando tu biblioteca…</p>}
      >
        <MiEstado workId={work.id} creadoPor={work.created_by} verificado={work.verified} />
      </Suspense>
    </Pantalla>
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

  const actual = describeEstado(userBook);
  const ultima = sesiones[0];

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

      {/* El diseño no enseña estos dos controles, pero son los que deciden
          quién ve el libro: quitarlos dejaría la privacidad sin mando. */}
      {userBook?.reading_status === "to_read" && (
        <WishlistVisibilidadForm
          workId={workId}
          visibilidad={userBook.wishlist_visibility}
        />
      )}
      {userBook && userBook.reading_status !== "to_read" && (
        <VisibilidadLibroForm workId={workId} visibilidad={userBook.visibility} />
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
          />
        </>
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

      <AnadirAListaForm
        workId={workId}
        pendientes={listasPendientes}
        tieneListas={idsMisListas.length > 0}
      />
    </div>
  );
}

// Chip de estado de la ficha: lila el que tienes puesto, contorno los demás.
function clasesChip(activa: boolean): string {
  return `rounded-full px-[10px] py-[6px] text-[11px] font-semibold leading-[14px] transition ${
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
  if (visibility === "private") return "Privada";
  if (visibility === "contacts") return "Contactos";
  if (visibility === "public") return "Pública";
  return visibility;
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
      <button type="submit" aria-pressed={activa} className={clasesChip(activa)}>
        {etiqueta}
      </button>
    </form>
  );
}

const NIVELES_VISIBILIDAD = ["private", "contacts", "public"] as const;

const SELECT =
  "rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] px-2 py-1 text-xs text-[#555064] focus:border-[#C9BDEB] focus:outline-none";
const BOTON_SECUNDARIO =
  "rounded-full border border-[#DAD2F8] px-3 py-1 text-[11px] font-semibold text-[#5B3FE0] transition hover:bg-[#EDE7FB]";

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
      className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280]"
    >
      <label htmlFor="visibility" className="font-semibold text-[#2B2440]">
        Visibilidad del libro
      </label>
      <select id="visibility" name="visibility" defaultValue={visibilidad} className={SELECT}>
        {NIVELES_VISIBILIDAD.map((v) => (
          <option key={v} value={v}>
            {describeVisibilidad(v)}
          </option>
        ))}
      </select>
      <button type="submit" className={BOTON_SECUNDARIO}>
        Guardar
      </button>
      <span className="text-[11px] leading-[14px]">
        Tus lecturas nunca serán más públicas que esto.
      </span>
    </form>
  );
}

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
      className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280]"
    >
      <label htmlFor="wishlist_visibility" className="font-semibold text-[#2B2440]">
        Visibilidad de tu wishlist/pendiente
      </label>
      <select
        id="wishlist_visibility"
        name="wishlist_visibility"
        defaultValue={visibilidad}
        className={SELECT}
      >
        {NIVELES_VISIBILIDAD.map((v) => (
          <option key={v} value={v}>
            {describeVisibilidad(v)}
          </option>
        ))}
      </select>
      <button type="submit" className={BOTON_SECUNDARIO}>
        Guardar
      </button>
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
      <button type="submit" aria-pressed={activa} className={clasesChip(activa)}>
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
      <p className="border-t border-[#F3F4F6] pt-3 text-xs leading-4 text-[#6B7280]">
        <Link href="/listas" className="font-semibold text-[#5B3FE0]">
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
      className="flex flex-col gap-2 border-t border-[#F3F4F6] pt-3"
    >
      <h2 className="text-[13px] font-bold leading-4 text-[#2B2440]">Añadir a lista</h2>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {pendientes.map((lista) => (
          <label key={lista.id} className="flex items-center gap-2 text-xs text-[#555064]">
            <input type="checkbox" name="listas" value={lista.id} />
            {lista.name}
          </label>
        ))}
      </div>
      <button type="submit" className={`w-fit ${BOTON_SECUNDARIO}`}>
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
      className="flex flex-col gap-2 border-t border-[#F3F4F6] pt-3"
    >
      <h2 className="text-[13px] font-bold leading-4 text-[#2B2440]">Añadir géneros</h2>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {pendientes.map((genero) => (
          <label key={genero.id} className="flex items-center gap-2 text-xs text-[#555064]">
            <input type="checkbox" name="generos" value={genero.id} />
            {genero.name_es}
          </label>
        ))}
      </div>
      <button type="submit" className={`w-fit ${BOTON_SECUNDARIO}`}>
        Guardar géneros
      </button>
    </form>
  );
}
