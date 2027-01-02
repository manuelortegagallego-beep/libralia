import Link from "next/link";
import { connection } from "next/server";
import { Avatar } from "@/components/avatar";
import { BotonSeguir } from "@/components/boton-seguir";
import { createClient } from "@/lib/supabase/server";
import { personasSugeridas, type Persona } from "@/lib/personas";

// A QUIÉN SEGUIR (02-01-2027).
//
// POR QUÉ EXISTE, y es el mismo embudo de §4.21, §4.22 y §4.23: de 20 cuentas
// reales, 10 no han escrito nunca nada (§8). Desde el 31-12-2026 hay un
// directorio, pero HAY QUE SABER A QUIÉN BUSCAR —pide tres letras y un nombre
// en la cabeza—, así que a quien acaba de llegar se le quedan en blanco las
// dos pantallas que tendrían que presentarle a alguien.
//
// LO QUE ACOTA ESTO ESTÁ EN LA BASE (§4.1), como siempre:
// `public.personas_sugeridas` es `security definer`, no recibe ningún
// parámetro de identidad, devuelve 20 como mucho, excluye a uno mismo, a
// quien ya sigues, a quien se ha quitado del directorio y a los bloqueos en
// los DOS sentidos. El frontend no decide nada.
//
// EL "EN COMÚN" DICE CUÁNTOS, NUNCA CUÁLES: decir qué libros son filtraría la
// biblioteca de alguien a quien no sigues, que es justo lo que tapa
// `can_view`. Y solo cuenta lo que no es privado, la misma vara que el feed.
export async function SugerenciasPersonas({
  titulo = "A quién seguir",
  limite = 10,
  volverA,
}: {
  titulo?: string;
  limite?: number;
  volverA: string;
}) {
  // Depende de quién mira: nunca se precalcula ni se cachea (§4.10).
  await connection();

  const supabase = await createClient();
  const personas = await personasSugeridas(supabase, limite);
  if (personas.length === 0) return null;

  return (
    <section className="flex flex-col gap-[9px]">
      <h2 className="text-[15px] font-bold leading-[19px] text-[#2B2440]">
        {titulo}
      </h2>
      <ul className="flex flex-col rounded-2xl border border-[#F3F4F6] px-[11px]">
        {personas.map((p) => (
          <FilaPersona
            key={p.id}
            persona={p}
            volverA={volverA}
            // Solo cuando hay algo que contar: "0 libros en común" es una
            // razón para NO seguir a alguien, así que no se escribe.
            pie={
              p.en_comun > 0
                ? p.en_comun === 1
                  ? "1 libro en común contigo"
                  : `${p.en_comun} libros en común contigo`
                : null
            }
          />
        ))}
      </ul>
    </section>
  );
}

// La fila de una persona, con su cara, su nombre, su bio y el botón de
// seguir. ESCRITA UNA VEZ y compartida por el directorio (`/buscar?tipo=
// personas`) y por las sugerencias: estaban a punto de ser dos, que es como
// empezó a divergir "Me lo apunto" (§12, 17-12-2026).
export function FilaPersona({
  persona,
  volverA,
  pie,
}: {
  persona: Persona;
  volverA: string;
  // Una cuarta línea propia de cada lista. En las sugerencias, cuántos libros
  // tenéis en común.
  pie?: string | null;
}) {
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
          {pie && (
            <span className="truncate text-[11px] leading-[14px] text-[#5B3FE0]">
              {pie}
            </span>
          )}
        </span>
      </Link>
      {/* Qué se ofrece depende del vínculo, que lo devuelve la propia función
          de la base en su columna `vinculo` (§4.23). Desde el 31-12-2026 son
          CINCO estados y no cuatro, porque el vínculo es direccional. */}
      <BotonSeguir
        id={persona.id}
        username={persona.username}
        vinculo={persona.vinculo}
        volverA={volverA}
      />
    </li>
  );
}
