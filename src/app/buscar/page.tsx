import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  buscarEnCatalogo,
  buscarPorTituloEnGoogleBooks,
  normalizarIsbn,
  type LibroCatalogo,
} from "@/lib/catalogo";
import { buscarAutores, buscarPortadas, buscarSlugs } from "@/lib/actividad";
import { rutaDeObra } from "@/lib/obra-url";
import { obrasEnMiBiblioteca } from "@/lib/reacciones";
import { CamposCatalogo } from "@/components/campos-catalogo";
import { misLibrosPorTitulo, type LibroMio } from "@/lib/duplicados";
import { normalizarTitulo } from "@/lib/sugerencias";
import { BotonPrincipal, EstadoVacio, Pantalla } from "@/components/pantalla";
import { ContarLectura } from "./contar-lectura";
import { IconoBuscar } from "@/components/iconos";
import { IrAlAncla } from "@/components/ir-al-ancla";
import { RejillaLibros } from "@/components/tarjeta-libro";
import { TarjetaResultado } from "./resultado";
import { Personas } from "./personas";

export const instant = false;

type Params = {
  q?: string;
  estado?: string;
  mas?: string;
  // Buscar personas vive aquí dentro y no en una pestaña propia de la barra
  // inferior: cinco destinos son los que caben a 390 px (§12).
  tipo?: string;
  p?: string;
};
type Props = { searchParams: Promise<Params> };

type Resultado = {
  id: string;
  original_title: string;
  title_es: string | null;
  first_year: number | null;
};

// Cuántos resultados externos se piden. Google Books no pasa de 40 por
// consulta, así que por encima de eso hay que pedir una segunda página. Las
// respuestas se cachean un día y son iguales para todo el mundo, así que
// pedir más no multiplica la cuota como parecería.
const EXTERNOS = 10;
const EXTERNOS_AMPLIADO = 60;

const ESTADOS: Record<string, string> = {
  lo_quiero: "Los quiero",
  pendiente: "Pendientes",
  leido: "Mis lecturas",
};

type EstadoForm = "leido" | "pendiente" | "lo_quiero";

export default async function BuscarPage({ searchParams }: Props) {
  // Solo se lee de qué pestaña se trata, que es lo que decide el marco. Lo
  // que tarda —las dos fuentes del catálogo, o la consulta de personas— sigue
  // dentro del `<Suspense>`: el marco va fuera (§12).
  const { tipo, q: qRaw, estado, p } = await searchParams;
  const personas = tipo === "personas";
  const q = (qRaw ?? "").trim();

  const cola = [
    q ? `q=${encodeURIComponent(q)}` : "",
    estado && estado in ESTADOS ? `estado=${estado}` : "",
  ]
    .filter(Boolean)
    .join("&");
  const sufijo = cola ? `&${cola}` : "";

  return (
    <Pantalla
      titulo="Buscar"
      subtitulo={
        personas
          ? "Encuentra a otros lectores."
          : "Descubre tu próxima lectura."
      }
      tabs={[
        {
          href: `/buscar?tipo=libros${sufijo}`,
          etiqueta: "Libros",
          activa: !personas,
        },
        {
          href: `/buscar?tipo=personas${sufijo}`,
          etiqueta: "Personas",
          activa: personas,
        },
      ]}
    >
      <Suspense fallback={<p className="text-gray-500">Buscando…</p>}>
        {personas ? (
          <Personas q={q} pagina={Number(p) || 0} />
        ) : (
          <Resultados searchParams={searchParams} />
        )}
      </Suspense>
    </Pantalla>
  );
}

async function Resultados({ searchParams }: Props) {
  // Esta sección depende del texto buscado en cada petición: nunca se
  // precalcula ni se cachea.
  await connection();
  const { q: qRaw, estado, mas } = await searchParams;
  const q = (qRaw ?? "").trim();
  const destino = estado && estado in ESTADOS ? estado : undefined;
  const ampliado = mas === "1";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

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
  // El perfil ya no hace falta aquí: la visibilidad por defecto la resuelve
  // el formulario de "Leído", que es donde se guarda desde el 29-12-2026.
  const [propios, externos] = await Promise.all([
    q.length >= 2 ? buscar(supabase, isbn13 ?? q, isbn13) : Promise.resolve([]),
    q.length < 2
      ? Promise.resolve<LibroCatalogo[]>([])
      : isbn13
        ? buscarEnCatalogo(isbn13).then((l) => (l ? [l] : []))
        : buscarPorTituloEnGoogleBooks(q, limiteExterno),
  ]);

  // Al complementar, lo de fuera que ya tenemos en casa sobra: saldría dos
  // veces y añadirlo crearía un duplicado visual del mismo libro.
  //
  // Se compara por título NORMALIZADO (sin acentos ni signos) desde el
  // 26-12-2026, no por `trim().toLowerCase()`: así escrito, «Jason» y
  // «Jasón» eran distintos y los dos salían en la lista, que es como una
  // cuenta acabó con el mismo libro dos veces. Es la normalización SUAVE, no
  // `claveDeTitulo`: la agresiva corta por `": "` y se llevaría por delante
  // «Harry Potter: la cámara secreta» por tener ya «…: la piedra filosofal».
  const titulosPropios = new Set(
    propios.map((o) => normalizarTitulo(o.title_es || o.original_title))
  );
  const externosNuevos = externos.filter(
    (l) => !titulosPropios.has(normalizarTitulo(l.title))
  );

  // Lo de casa no trae portada ni autor en la búsqueda: se piden aparte, con
  // el cliente del usuario y sobre catálogo público, igual que en Actividad.
  // Y de paso se mira cuáles ya tiene, que es lo que hay que decir antes de
  // ofrecer "Añadir".
  const idsPropios = propios.map((o) => o.id);
  const [portadas, autores, slugs, yaTengo, misPorTitulo] = await Promise.all([
    buscarPortadas(supabase, idsPropios),
    buscarAutores(supabase, idsPropios),
    // `search_works` no devuelve el slug, así que se pide aparte, en el mismo
    // Promise.all y por tanto sin añadir espera.
    buscarSlugs(supabase, idsPropios),
    obrasEnMiBiblioteca(supabase, idsPropios, user.id),
    // Para avisar de que ya tienes un libro que se llama igual, aunque sea
    // otra obra del catálogo: ver src/lib/duplicados.ts.
    misLibrosPorTitulo(supabase, user.id),
  ]);

  // El que ya tienes con ese mismo título, si no es el resultado mismo.
  const yaTienesParecido = (titulo: string, workId?: string): LibroMio | null => {
    const mio = misPorTitulo.get(normalizarTitulo(titulo));
    // Si es exactamente la obra que estás mirando, el chip "En tu
    // biblioteca" ya lo dice: el aviso sobraría y además se contradiría.
    return mio && mio.workId !== workId ? mio : null;
  };

  const estadoInicial: EstadoForm =
    destino === "pendiente" || destino === "lo_quiero" ? destino : "leido";
  // Sin ancla: la pone la acción al guardar, que es la única que sabe con
  // qué id acabará la fila.
  const volver = enlaceBuscar(q, destino, ampliado);

  const claveExterna = (l: LibroCatalogo) => `${l.provider}-${l.externalId}`;
  const ultimaClave =
    externosNuevos.length > 0
      ? claveExterna(externosNuevos[externosNuevos.length - 1])
      : propios.length > 0
        ? propios[propios.length - 1].id
        : null;

  const total = propios.length + externosNuevos.length;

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

      {/* Sin clave de Anthropic no se pinta: el extractor devolvería null y
          la ficha saldría vacía. Una pantalla que promete y no cumple es peor
          que no estar. */}
      {process.env.ANTHROPIC_API_KEY && <ContarLectura />}

      {q.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-[11px] leading-[14px] text-[#6B7280]">
          Resultados para
          <span className="rounded-full bg-[#EDE7FB] px-2 py-1 text-[11px] font-semibold text-[#5B3FE0]">
            {q}
          </span>
          {total > 0 && <span>({total})</span>}
        </p>
      )}

      {/* DECÍA "lo que elijas se añadirá a X" y se reescribe, no se silencia
          (02-01-2027): desde que el modal ofrece los CUATRO estados de un
          toque (§4.23), el destino lo eliges tú ahí y ese texto habría pasado
          a ser mentira para un resultado de casa. Lo que sigue siendo verdad
          —y lo único que aporta ahora— es de dónde venías. */}
      {destino && (
        <p className="text-[11px] leading-[14px] text-[#6B7280]">
          Vienes de{" "}
          <strong className="font-semibold text-[#2B2440]">{ESTADOS[destino]}</strong>
          . Al guardar un libro eliges en qué lista entra.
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
          texto="Escribe un título o un autor. Buscamos en Libbook y completamos con el catálogo de Google Books."
        />
      )}

      {/* Una sola lista: de dónde salga cada resultado no es asunto de quien
          busca (19-12-2026). Lo de casa sigue yendo primero, porque de ello
          sabemos el autor, la portada y si ya lo tienes; lo de fuera, debajo.
          Lo que sí se dice de cada fila es si ya está en tu biblioteca, que
          es lo que antes solo se descubría entrando en la ficha. */}
      {total > 0 && (
        <section className="flex flex-col gap-3">
          <RejillaLibros>
            {/* Dentro de la lista: fuera de aquí el <li> del ancla todavía
                no existe y el navegador no tiene a dónde saltar. */}
            <IrAlAncla />
            {propios.map((obra) => (
              <TarjetaResultado
                key={obra.id}
                clave={obra.id}
                workId={obra.id}
                href={rutaDeObra({ id: obra.id, slug: slugs.get(obra.id) ?? null })}
                portada={portadas.get(obra.id) ?? null}
                titulo={obra.title_es || obra.original_title}
                autor={autores.get(obra.id) ?? null}
                tercera={obra.first_year || undefined}
                yaLoTengo={yaTengo.has(obra.id)}
                yaTienes={yaTienesParecido(obra.title_es || obra.original_title, obra.id)}
                campos={<input type="hidden" name="work_id" value={obra.id} />}
                volver={volver}
                estadoInicial={estadoInicial}
              />
            ))}
            {externosNuevos.map((libro) => (
              <TarjetaResultado
                key={claveExterna(libro)}
                clave={claveExterna(libro)}
                // Desde el 26-12-2026 un resultado de Google SÍ se puede
                // abrir, en una vista previa que no escribe nada en el
                // catálogo (§5.2). Antes no tenía a dónde enlazar.
                href={
                  libro.provider === "google_books"
                    ? `/catalogo/google/${libro.externalId}`
                    : undefined
                }
                portada={libro.coverUrl ?? null}
                titulo={libro.title}
                autor={libro.authors.join(", ") || null}
                tercera={[libro.publisher, libro.year].filter(Boolean).join(" · ") || undefined}
                yaLoTengo={false}
                yaTienes={yaTienesParecido(libro.title)}
                campos={<CamposCatalogo libro={libro} />}
                volver={volver}
                estadoInicial={estadoInicial}
                isbn13={libro.isbn13}
              />
            ))}
          </RejillaLibros>

          {/* Solo cuando Google ha llenado el cupo: si ha devuelto menos de
              los que se le pidieron, es que no hay más que enseñar. El enlace
              lleva el ancla de la última fila para seguir por donde ibas y no
              aparecer otra vez arriba del todo. */}
          {!ampliado && !isbn13 && externos.length >= EXTERNOS && ultimaClave && (
            <Link
              href={`${enlaceBuscar(q, destino, true)}#r-${ultimaClave}`}
              className="w-fit rounded-full border border-[#DAD2F8] px-4 py-2 text-[13px] font-semibold leading-4 text-[#5B3FE0] transition hover:bg-[#EDE7FB]"
            >
              Ver más resultados
            </Link>
          )}

          <p className="text-[11px] leading-[14px] text-[#6B7280]">
            Un libro que todavía no esté en Libbook se guarda al añadirlo, con
            su procedencia.
          </p>
        </section>
      )}

      {q.length >= 2 && total === 0 && (
        <EstadoVacio
          titulo="Sin resultados"
          texto={`No hemos encontrado nada para «${q}».`}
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

      {q.length >= 2 && total > 0 && (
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

// Los datos del libro viajan en campos ocultos: el usuario ya los ha visto en
// pantalla, y así no hace falta volver a consultar a Google para guardarlo.
async function buscar(
  supabase: Awaited<ReturnType<typeof createClient>>,
  q: string,
  isbn13: string | null
): Promise<Resultado[]> {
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
