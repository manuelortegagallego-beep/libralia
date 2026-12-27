import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { EstadoVacio, Pantalla, tabsPerfil } from "@/components/pantalla";

// Las estadísticas son siempre las del usuario que las ve: nunca son estáticas.
export const instant = false;

export default function EstadisticasPage() {
  return (
    <Pantalla titulo="Perfil" tabs={tabsPerfil("estadisticas")}>
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </Pantalla>
  );
}

type Sesion = {
  id: string;
  finished_on: string | null;
  rating: number | null;
  editions: { pages: number | null } | null;
  user_books: {
    work_id: string;
    works: {
      id: string;
      original_title: string;
      title_es: string | null;
      century: number | null;
      // Las ediciones DE LA OBRA, no la de la lectura. Ver el fallback de
      // paginasDeLaLectura.
      editions: { pages: number | null }[];
      work_genres: { genres: { slug: string; name_es: string } | null }[];
      work_contributors: {
        role: string;
        persons: { name: string; country: string | null } | null;
      }[];
    } | null;
  } | null;
};

async function Contenido() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const { data } = await supabase
    .from("reading_sessions")
    .select(
      `id, finished_on, rating,
       editions ( pages ),
       user_books!inner ( work_id,
         works (
           id, original_title, title_es, century,
           editions ( pages ),
           work_genres ( genres ( slug, name_es ) ),
           work_contributors ( role, persons ( name, country ) )
         )
       )`
    )
    .eq("user_id", user.id)
    .eq("outcome", "finished")
    .returns<Sesion[]>();

  const sesiones = data ?? [];

  if (sesiones.length === 0) {
    return (
      <EstadoVacio texto="Todavía no has terminado ningún libro. En cuanto marques uno como «leído», aquí verás tus estadísticas." />
    );
  }

  const librosPorWork = new Map<string, number>();
  const generos = new Map<string, number>();
  // Cuántas obras distintas se han quedado sin categoría: el catálogo no
  // siempre la trae (CLAUDE.md §6), y conviene decirlo en vez de dar un
  // ranking que parece completo.
  const obrasConCategoria = new Set<string>();
  const obrasSinCategoria = new Set<string>();
  const autores = new Map<string, number>();
  const paises = new Map<string, number>();
  const siglos = new Map<string, number>();
  const porAnio = new Map<string, number>();
  let paginas = 0;
  let paginasConocidas = 0;

  for (const s of sesiones) {
    const workId = s.user_books?.work_id;
    if (workId) {
      librosPorWork.set(workId, (librosPorWork.get(workId) ?? 0) + 1);
    }

    const anio = s.finished_on ? s.finished_on.slice(0, 4) : "sin fecha";
    porAnio.set(anio, (porAnio.get(anio) ?? 0) + 1);

    // Las paginas salen de la edicion CON LA QUE SE LEYO... salvo que no haya
    // ninguna, que hasta el 27-12-2026 era SIEMPRE: las 229 lecturas
    // terminadas que habia en produccion tenian `edition_id` nulo, las 229,
    // porque el formulario de "Leido" nunca ha pedido la edicion. El contador
    // no daba 0 por falta de paginas en el catalogo, daba 0 porque no habia
    // por donde llegar a ellas.
    //
    // Asi que si la lectura no dice con que edicion fue, se cae a una edicion
    // de la obra. Es una ESTIMACION y por eso la tarjeta sigue diciendo de
    // cuantas lecturas lo sabe: la obra podria tener varias ediciones de
    // distinto grosor. Hoy no pasa en ninguna (medido: 0 obras con dos
    // ediciones con paginas distintas), pero si algun dia pasa, se coge la
    // primera que las traiga y no la mas gorda, que inflaria el total.
    const paginasDeLaLectura =
      s.editions?.pages ??
      s.user_books?.works?.editions.find((e) => e.pages)?.pages ??
      null;

    if (paginasDeLaLectura) {
      paginas += paginasDeLaLectura;
      paginasConocidas += 1;
    }

    const obra = s.user_books?.works;
    if (obra) {
      if (obra.century) {
        const clave = String(obra.century);
        siglos.set(clave, (siglos.get(clave) ?? 0) + 1);
      }
      const conNombre = obra.work_genres.filter((wg) => wg.genres);
      for (const wg of conNombre) {
        if (wg.genres) {
          generos.set(wg.genres.name_es, (generos.get(wg.genres.name_es) ?? 0) + 1);
        }
      }
      (conNombre.length > 0 ? obrasConCategoria : obrasSinCategoria).add(obra.id);
      for (const wc of obra.work_contributors) {
        if (wc.role === "author" && wc.persons) {
          autores.set(wc.persons.name, (autores.get(wc.persons.name) ?? 0) + 1);
          if (wc.persons.country) {
            paises.set(wc.persons.country, (paises.get(wc.persons.country) ?? 0) + 1);
          }
        }
      }
    }
  }

  const totalLecturas = sesiones.length;
  const librosDistintos = librosPorWork.size;
  const relecturas = [...librosPorWork.values()].filter((n) => n > 1).length;

  return (
    <div className="flex flex-col gap-8">
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Tarjeta etiqueta="Libros leídos" valor={librosDistintos} />
        <Tarjeta etiqueta="Lecturas totales" valor={totalLecturas} />
        <Tarjeta etiqueta="Relecturas" valor={relecturas} />
        <Tarjeta
          etiqueta="Páginas leídas"
          valor={paginasConocidas > 0 ? paginas.toLocaleString("es-ES") : "—"}
          nota={
            paginasConocidas < totalLecturas
              ? `${paginasConocidas} de ${totalLecturas} lecturas con páginas conocidas`
              : undefined
          }
        />
      </section>

      <Ranking
        titulo="Categorías más leídas"
        datos={ordenarPorValor(generos)}
        nota={
          obrasSinCategoria.size > 0
            ? `${obrasSinCategoria.size} ${obrasSinCategoria.size === 1 ? "libro" : "libros"} sin categoría en el catálogo`
            : undefined
        }
        vacio="Ninguno de tus libros trae categoría del catálogo todavía."
      />
      <Ranking titulo="Libros leídos por año" datos={ordenarPorClave(porAnio)} />
      <Ranking titulo="Autores más leídos" datos={ordenarPorValor(autores)} />
      <Ranking
        titulo="País del autor"
        datos={ordenarPorValor(paises)}
        formatearClave={formatearPais}
      />
      <Ranking
        titulo="Siglo de la obra"
        datos={ordenarPorValor(siglos).map(([k, v]) => [formatearSiglo(Number(k)), v] as [string, number])}
      />
    </div>
  );
}

function Tarjeta({
  etiqueta,
  valor,
  nota,
}: {
  etiqueta: string;
  valor: string | number;
  nota?: string;
}) {
  return (
    <div className="rounded-2xl border border-gray-100 p-4">
      <p className="text-2xl font-semibold text-[#2B2440]">{valor}</p>
      <p className="text-sm text-gray-500">{etiqueta}</p>
      {nota && <p className="mt-1 text-xs text-gray-400">{nota}</p>}
    </div>
  );
}

function Ranking({
  titulo,
  datos,
  formatearClave,
  nota,
  vacio,
}: {
  titulo: string;
  datos: [string, number][];
  formatearClave?: (clave: string) => string;
  nota?: string;
  vacio?: string;
}) {
  if (datos.length === 0 && !vacio) return null;
  const max = datos.length > 0 ? Math.max(...datos.map(([, v]) => v)) : 1;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-medium text-[#2B2440]">{titulo}</h2>
      {datos.length === 0 && vacio && (
        <p className="text-sm text-gray-500">{vacio}</p>
      )}
      <ul className="flex flex-col gap-1.5">
        {datos.slice(0, 10).map(([clave, valor]) => (
          <li key={clave} className="flex items-center gap-2 text-sm">
            <span className="w-32 shrink-0 truncate text-gray-700">
              {formatearClave ? formatearClave(clave) : clave}
            </span>
            <div className="h-2 flex-1 rounded-full bg-gray-100">
              <div
                className="h-2 rounded-full bg-[#5B3FE0]"
                style={{ width: `${(valor / max) * 100}%` }}
              />
            </div>
            <span className="w-6 shrink-0 text-right text-gray-500">{valor}</span>
          </li>
        ))}
      </ul>
      {nota && <p className="text-xs text-gray-400">{nota}</p>}
    </section>
  );
}

function ordenarPorValor(mapa: Map<string, number>): [string, number][] {
  return [...mapa.entries()].sort((a, b) => b[1] - a[1]);
}

function ordenarPorClave(mapa: Map<string, number>): [string, number][] {
  return [...mapa.entries()].sort((a, b) => b[0].localeCompare(a[0]));
}

function formatearSiglo(siglo: number): string {
  const romanos = [
    "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X",
    "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI",
  ];
  return `Siglo ${romanos[siglo - 1] ?? siglo}`;
}

function formatearPais(codigo: string): string {
  try {
    return new Intl.DisplayNames(["es"], { type: "region" }).of(codigo) ?? codigo;
  } catch {
    return codigo;
  }
}
