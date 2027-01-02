import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BotonPrincipal, EstadoVacio } from "@/components/pantalla";
import { IconoBuscar } from "@/components/iconos";
import {
  buscarPersonas,
  MINIMO_TEXTO,
  PAGINA_MAXIMA,
  POR_PAGINA,
} from "@/lib/personas";
import {
  FilaPersona,
  SugerenciasPersonas,
} from "@/components/sugerencias-personas";

// Buscar lectores. Vive dentro de /buscar y no en una pestaña propia de la
// barra inferior: el documento de producto lo pide así y tiene razón, porque
// cinco destinos ya son los que caben a 390 px (§12).

export async function Personas({ q, pagina }: { q: string; pagina: number }) {
  // Depende de quién busca y de qué escribe: nunca se precalcula (§4.10).
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const personas = q ? await buscarPersonas(supabase, q, pagina) : [];
  const hayMas = personas.length === POR_PAGINA && pagina < PAGINA_MAXIMA;

  return (
    <>
      <form action="/buscar" method="get" className="flex items-center gap-2">
        <input type="hidden" name="tipo" value="personas" />
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-[#F3F4F6] px-[14px] py-[11px] focus-within:ring-2 focus-within:ring-[#5B3FE0]">
          <span className="flex-none text-[#9CA3AF]">
            <IconoBuscar />
          </span>
          <input
            // Lo mismo que en la búsqueda de libros: sin `key` React reutiliza
            // el nodo y el campo se queda con lo que buscaste antes.
            key={q}
            type="search"
            name="q"
            defaultValue={q}
            autoComplete="off"
            aria-label="Nombre o nombre de usuario"
            placeholder="Nombre o @usuario…"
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

      {/* SIN NADA ESCRITO, GENTE A LA QUE SEGUIR (02-01-2027). Antes había
          un estado vacío que decía "escribe un nombre", y a quien acaba de
          llegar eso no le sirve: no se sabe ningún nombre. La lista la decide
          `public.personas_sugeridas` —libros en común primero, y al azar
          estable por día cuando no hay ninguno—, así que nunca sale vacía
          mientras haya alguien en el directorio. Si no lo hay, el componente
          devuelve null y entonces sí se enseña la invitación. */}
      {!q && (
        <>
          <SugerenciasPersonas volverA="/buscar?tipo=personas" />
          <EstadoVacio
            titulo="¿No está quien buscas?"
            texto="Escribe un nombre o un @usuario. También puedes invitar a quien todavía no esté en Libbook."
            accion={<BotonPrincipal href="/contactos">Ver a quien sigo</BotonPrincipal>}
          />
        </>
      )}

      {q && q.length < MINIMO_TEXTO && (
        <p className="text-[13px] leading-[17px] text-[#6B7280]">
          Escribe al menos {MINIMO_TEXTO} letras.
        </p>
      )}

      {q && q.length >= MINIMO_TEXTO && personas.length === 0 && (
        <>
          <EstadoVacio
            titulo="Nadie con ese nombre"
            texto="Puede que no esté en Libbook, o que haya preferido no aparecer en las búsquedas. Si sabes su @usuario exacto, prueba con él."
            accion={<BotonPrincipal href="/contactos">Invitar a un amigo</BotonPrincipal>}
          />
          {/* Y aun así, alguien a quien seguir: mandar a nadie de vuelta con
              las manos vacías es lo que esta pantalla venía a arreglar. */}
          <SugerenciasPersonas
            titulo="Quizá te interesen"
            volverA={rutaActual(q, pagina)}
          />
        </>
      )}

      {personas.length > 0 && (
        <ul className="flex flex-col rounded-2xl border border-[#F3F4F6] px-[11px]">
          {personas.map((p) => (
            <FilaPersona key={p.id} persona={p} volverA={rutaActual(q, pagina)} />
          ))}
        </ul>
      )}

      {hayMas && (
        <Link
          href={`/buscar?tipo=personas&q=${encodeURIComponent(q)}&p=${pagina + 1}`}
          className="self-center text-xs font-semibold text-[#5B3FE0] hover:underline"
        >
          Ver más resultados
        </Link>
      )}
    </>
  );
}

function rutaActual(q: string, pagina: number) {
  const p = pagina > 0 ? `&p=${pagina}` : "";
  return `/buscar?tipo=personas&q=${encodeURIComponent(q)}${p}`;
}
