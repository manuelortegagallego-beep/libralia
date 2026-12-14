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
import { actualizarEstado } from "@/lib/libros-actions";
import { BotonPrincipal, EstadoVacio, Pantalla } from "@/components/pantalla";
import { IconoBuscar, IconoChevron, IconoLibro } from "@/components/iconos";

export const instant = false;

type Params = { q?: string; estado?: string; mas?: string; error?: string };
type Props = { searchParams: Promise<Params> };

type Resultado = {
  id: string;
  original_title: string;
  title_es: string | null;
  first_year: number | null;
};

// Cuántos resultados externos se piden. Google Books no pasa de 40 por
// consulta. Las respuestas se cachean un día y son iguales para todo el
// mundo, así que pedir más no multiplica la cuota como parecería.
const EXTERNOS = 10;
const EXTERNOS_AMPLIADO = 30;

const ESTADOS: Record<string, string> = {
  lo_quiero: "Los quiero",
  pendiente: "Pendientes",
  leido: "Mis lecturas",
};

export default function BuscarPage({ searchParams }: Props) {
  return (
    <Pantalla titulo="Buscar" subtitulo="Descubre tu próxima lectura.">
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
  const { q: qRaw, estado, mas, error } = await searchParams;
  const q = (qRaw ?? "").trim();
  const destino = estado && estado in ESTADOS ? estado : undefined;
  const ampliado = mas === "1";

  // La misma barra sirve para el ISBN (CLAUDE.md §5): si lo que han escrito
  // es uno válido, se busca por ISBN en vez de por título.
  const isbn13 = normalizarIsbn(q);

  // Buscar y dar de alta son el mismo flujo (CLAUDE.md §5). Las dos fuentes
  // se consultan siempre y a la vez: antes, con tres o más resultados
  // propios, había que pedir Google a mano, y eso escondía el libro que
  // buscabas detrás de un enlace cuando lo de casa no valía. Van en paralelo
  // porque son independientes y así la búsqueda tarda lo que la más lenta,
  // no la suma.
  const limiteExterno = ampliado ? EXTERNOS_AMPLIADO : EXTERNOS;
  const [propios, externos] = await Promise.all([
    q.length >= 2 ? buscar(isbn13 ?? q, isbn13) : Promise.resolve([]),
    q.length < 2
      ? Promise.resolve<LibroCatalogo[]>([])
      : isbn13
        ? buscarEnCatalogo(isbn13).then((l) => (l ? [l] : []))
        : buscarPorTituloEnGoogleBooks(q, limiteExterno),
  ]);

  // Al complementar, lo de fuera que ya tenemos en casa sobra: saldría dos
  // veces y añadirlo crearía un duplicado visual del mismo libro.
  const titulosPropios = new Set(
    propios.map((o) => (o.title_es || o.original_title).trim().toLowerCase())
  );
  const externosNuevos = externos.filter(
    (l) => !titulosPropios.has(l.title.trim().toLowerCase())
  );

  return (
    <>
      <form action="/buscar" method="get" className="flex items-center gap-2">
        {destino && <input type="hidden" name="estado" value={destino} />}
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-[#F3F4F6] px-[14px] py-[11px] focus-within:ring-2 focus-within:ring-[#5B3FE0]">
          <span className="flex-none text-[#9CA3AF]">
            <IconoBuscar />
          </span>
          <input
            // La `key` fuerza a React a montar un campo nuevo en cada
            // búsqueda. Sin ella reutiliza el mismo nodo y `defaultValue`,
            // que solo se aplica al montarlo, no se actualiza: el campo se
            // quedaba con lo que buscaste la vez anterior mientras abajo
            // salían los resultados de la nueva.
            key={q}
            type="search"
            name="q"
            defaultValue={q}
            // Sin esto el navegador restaura el valor que tenía el campo al
            // salir de la página, así que al volver atrás se veía el término
            // de la búsqueda siguiente sobre los resultados de la anterior.
            autoComplete="off"
            aria-label="Título, autor o ISBN"
            placeholder="Título, autor o ISBN…"
            className="min-w-0 flex-1 bg-transparent text-[13px] leading-4 text-[#2B2440] placeholder:text-[#9CA3AF] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="flex-none rounded-full bg-[#5B3FE0] px-4 py-[11px] text-xs font-semibold leading-[15px] text-white transition hover:bg-[#4B32C4]"
        >
          Buscar
        </button>
      </form>

      {q.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-[11px] leading-[14px] text-[#6B7280]">
          Resultados para
          <span className="rounded-full bg-[#EDE7FB] px-2 py-1 text-[11px] font-semibold text-[#5B3FE0]">
            {q}
          </span>
        </p>
      )}

      {destino && (
        <p className="text-[11px] leading-[14px] text-[#6B7280]">
          Lo que elijas se añadirá a{" "}
          <strong className="font-semibold text-[#2B2440]">{ESTADOS[destino]}</strong>.
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error === "guardar"
            ? "No hemos podido guardar el libro. Inténtalo de nuevo."
            : "Ese resultado no era válido. Prueba con otro."}
        </p>
      )}

      <p className="text-[11px] leading-[14px] text-[#6B7280]">
        ¿Tienes el libro en la mano?{" "}
        <Link href="/libros/por-isbn" className="font-semibold text-[#5B3FE0] hover:underline">
          Busca por ISBN
        </Link>
        .
      </p>

      {q.length > 0 && q.length < 2 && (
        <p className="text-[13px] leading-4 text-[#6B7280]">Escribe al menos 2 caracteres.</p>
      )}

      {q.length === 0 && (
        <EstadoVacio
          titulo="Descubre tu próxima lectura"
          texto="Escribe un título o un autor. Buscamos en Libralia y completamos con el catálogo de Google Books."
        />
      )}

      {propios.length > 0 && (
        <section className="flex flex-col gap-3">
          <CabeceraSeccion titulo="En Libralia" total={propios.length} />
          <ul className="flex flex-col rounded-2xl border border-[#F3F4F6] px-[11px]">
            {propios.map((obra, indice) => (
              <li
                key={obra.id}
                className={indice > 0 ? "border-t border-[#F3F4F6]" : undefined}
              >
                <FichaPropia obra={obra} estado={destino} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {externosNuevos.length > 0 && (
        <section className="flex flex-col gap-3">
          <CabeceraSeccion
            titulo="En el catálogo de Google Books"
            total={externosNuevos.length}
          />
          <ul className="flex flex-col rounded-2xl border border-[#F3F4F6] px-[11px]">
            {externosNuevos.map((libro, indice) => (
              <li
                key={`${libro.provider}-${libro.externalId}`}
                className={indice > 0 ? "border-t border-[#F3F4F6]" : undefined}
              >
                <FichaExterna libro={libro} estado={destino} />
              </li>
            ))}
          </ul>
          {/* Solo cuando Google ha llenado el cupo: si ha devuelto menos de
              los que se le pidieron, es que no hay más que enseñar. */}
          {!ampliado && !isbn13 && externos.length >= EXTERNOS && (
            <Link
              href={enlaceBuscar(q, destino, true)}
              className="w-fit rounded-full border border-[#DAD2F8] px-4 py-2 text-[13px] font-semibold leading-4 text-[#5B3FE0] transition hover:bg-[#EDE7FB]"
            >
              Ver más resultados
            </Link>
          )}
          <p className="text-[11px] leading-[14px] text-[#6B7280]">
            Al añadirlo se guarda en Libralia para todo el mundo, con su procedencia.
          </p>
        </section>
      )}

      {q.length >= 2 && propios.length === 0 && externos.length === 0 && (
        <EstadoVacio
          titulo="Sin resultados"
          texto={`No hemos encontrado nada para «${q}», ni aquí ni en Google Books.`}
          accion={
            <BotonPrincipal
              href={`/libros/nuevo?titulo=${encodeURIComponent(q)}${destino ? `&estado=${destino}` : ""}`}
              icono
            >
              Añadirlo a mano
            </BotonPrincipal>
          }
        />
      )}

      {q.length >= 2 && externos.length > 0 && (
        <p className="text-[11px] leading-[14px] text-[#6B7280]">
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

function enlaceBuscar(q: string, estado: string | undefined, mas: boolean): string {
  const params = new URLSearchParams({ q });
  if (estado) params.set("estado", estado);
  if (mas) params.set("mas", "1");
  return `/buscar?${params.toString()}`;
}

// Un resultado que ya está en Libralia. Si la búsqueda traía destino
// (`?estado=`), al elegirlo entra en esa pestaña de la biblioteca igual que
// un resultado de Google: antes solo abría la ficha, así que el destino se
// perdía y el libro no llegaba a entrar en ninguna parte.
function FichaPropia({
  obra,
  estado,
}: {
  obra: Resultado;
  estado: string | undefined;
}) {
  const cuerpo = (
    <>
      <div className="flex h-[63px] w-[45px] flex-none items-center justify-center rounded-[5px] bg-[#EDE7FB] text-[#5B3FE0]">
        <IconoLibro />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-[13px] font-bold leading-4 text-[#2B2440]">
          {obra.title_es || obra.original_title}
          {obra.first_year ? ` · ${obra.first_year}` : ""}
        </span>
        {obra.title_es && obra.title_es !== obra.original_title && (
          <span className="truncate text-[11px] leading-[14px] text-[#6B7280]">
            {obra.original_title}
          </span>
        )}
      </div>
    </>
  );

  // "Leído" necesita fecha, valoración y reseña: va a su formulario, igual
  // que desde la ficha.
  if (estado === "leido") {
    return (
      <Link
        href={`/libros/${obra.id}/leido`}
        className="flex items-center gap-[10px] py-[9px] transition hover:opacity-80"
      >
        {cuerpo}
        <span className="flex-none text-[#9CA3AF]">
          <IconoChevron />
        </span>
      </Link>
    );
  }

  if (estado === "lo_quiero" || estado === "pendiente") {
    return (
      <form
        action={actualizarEstado.bind(null, obra.id)}
        className="flex items-center gap-[10px] py-[9px]"
      >
        <input type="hidden" name="estado" value={estado} />
        {cuerpo}
        <button
          type="submit"
          className="flex-none rounded-full bg-[#5B3FE0] px-3 py-[7px] text-[11px] font-semibold leading-[14px] text-white transition hover:bg-[#4B32C4]"
        >
          Añadir
        </button>
      </form>
    );
  }

  return (
    <Link
      href={`/libros/${obra.id}`}
      className="flex items-center gap-[10px] py-[9px] transition hover:opacity-80"
    >
      {cuerpo}
      <span className="flex-none text-[#9CA3AF]">
        <IconoChevron />
      </span>
    </Link>
  );
}

function FichaExterna({
  libro,
  estado,
}: {
  libro: LibroCatalogo;
  estado: string | undefined;
}) {
  return (
    <form action={anadirDesdeCatalogo} className="flex items-center gap-[10px] py-[9px]">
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
      <input type="hidden" name="categories" value={libro.categories.join("|")} />
      {estado && <input type="hidden" name="estado" value={estado} />}

      {libro.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- portada externa, no descargada: ver CLAUDE.md §6.
        <img
          src={libro.coverUrl}
          alt=""
          className="h-[63px] w-[45px] flex-none rounded-[5px] object-cover"
        />
      ) : (
        <div className="flex h-[63px] w-[45px] flex-none items-center justify-center rounded-[5px] bg-[#EDE7FB] text-[#5B3FE0]">
          <IconoLibro />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-[13px] font-bold leading-4 text-[#2B2440]">
          {libro.title}
        </span>
        <span className="truncate text-[11px] leading-[14px] text-[#6B7280]">
          {libro.authors.join(", ") || "Autor desconocido"}
          {libro.year ? ` · ${libro.year}` : ""}
        </span>
        {libro.publisher && (
          <span className="truncate text-[10px] leading-[13px] text-[#9CA3AF]">
            {libro.publisher}
          </span>
        )}
      </div>

      <button
        type="submit"
        className="flex-none rounded-full border border-[#DAD2F8] px-3 py-2 text-xs font-semibold leading-[15px] text-[#5B3FE0] transition hover:bg-[#F6F0FF]"
      >
        Añadir
      </button>
    </form>
  );
}

// Cabecera de bloque de resultados: título a la izquierda y cuántos hay a
// la derecha, para saber de un vistazo si merece la pena mirar fuera.
function CabeceraSeccion({ titulo, total }: { titulo: string; total: number }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <h2 className="text-[17px] font-bold leading-[22px] text-[#2B2440]">{titulo}</h2>
      <span className="flex-none text-[11px] leading-[14px] text-[#9CA3AF]">{total}</span>
    </div>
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
