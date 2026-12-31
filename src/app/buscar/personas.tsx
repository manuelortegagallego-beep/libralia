import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/avatar";
import { BotonEnvio } from "@/components/boton-accion";
import { BotonPrincipal, EstadoVacio } from "@/components/pantalla";
import { IconoBuscar } from "@/components/iconos";
import { enviarSolicitud } from "@/lib/contactos-actions";
import {
  buscarPersonas,
  MINIMO_TEXTO,
  PAGINA_MAXIMA,
  POR_PAGINA,
  type Persona,
} from "@/lib/personas";
import { BOTON_ACCION_LIBRO } from "@/components/botones";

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

      {!q && (
        <EstadoVacio
          titulo="Encuentra a otros lectores"
          texto="Escribe un nombre o un @usuario. También puedes invitar a quien todavía no esté en Libbook."
          accion={<BotonPrincipal href="/contactos">Ver mis contactos</BotonPrincipal>}
        />
      )}

      {q && q.length < MINIMO_TEXTO && (
        <p className="text-[13px] leading-[17px] text-[#6B7280]">
          Escribe al menos {MINIMO_TEXTO} letras.
        </p>
      )}

      {q && q.length >= MINIMO_TEXTO && personas.length === 0 && (
        <EstadoVacio
          titulo="Nadie con ese nombre"
          texto="Puede que no esté en Libbook, o que haya preferido no aparecer en las búsquedas. Si sabes su @usuario exacto, prueba con él."
          accion={<BotonPrincipal href="/contactos">Invitar a un amigo</BotonPrincipal>}
        />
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

function FilaPersona({ persona, volverA }: { persona: Persona; volverA: string }) {
  return (
    <li className="flex items-center gap-3 border-t border-[#F3F4F6] py-[11px] first:border-t-0">
      <Link
        href={`/perfil/${persona.username}`}
        className="flex min-w-0 flex-1 items-center gap-3"
      >
        <Avatar
          url={persona.avatar_url}
          displayName={persona.display_name}
          username={persona.username}
        />
        <span className="flex min-w-0 flex-col gap-[2px]">
          <span className="truncate text-[13px] font-bold leading-4 text-[#2B2440]">
            {persona.display_name || persona.username}
          </span>
          <span className="truncate text-[11px] leading-[13px] text-[#6B7280]">
            @{persona.username}
          </span>
          {persona.bio && (
            <span className="line-clamp-2 text-[11px] leading-[14px] text-[#555064]">
              {persona.bio}
            </span>
          )}
        </span>
      </Link>
      <Accion persona={persona} volverA={volverA} />
    </li>
  );
}

// Qué se ofrece depende del vínculo que ya hay, que lo devuelve la propia
// función de la base. Hasta el 20-12-2026 el buscador ofrecía "Enviar
// solicitud" también a quien ya era contacto, y esa solicitud no llegaba a
// ninguna parte: la rechazan la política y el `unique` de la tabla.
function Accion({ persona, volverA }: { persona: Persona; volverA: string }) {
  if (persona.vinculo === "contacto") {
    return (
      <span className="flex-none text-[11px] font-semibold leading-[14px] text-[#6B7280]">
        Ya es contacto
      </span>
    );
  }
  if (persona.vinculo === "enviada") {
    return (
      <span className="flex-none text-[11px] font-semibold leading-[14px] text-[#6B7280]">
        Solicitud enviada
      </span>
    );
  }
  if (persona.vinculo === "recibida") {
    return (
      <Link
        href={`/perfil/${persona.username}`}
        className={`flex-none ${BOTON_ACCION_LIBRO}`}
      >
        Responder
      </Link>
    );
  }
  return (
    <form action={enviarSolicitud.bind(null, persona.id, persona.username, volverA)}>
      <BotonEnvio className={`flex-none ${BOTON_ACCION_LIBRO}`}>Conectar</BotonEnvio>
    </form>
  );
}
