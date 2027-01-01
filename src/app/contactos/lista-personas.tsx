"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Avatar } from "@/components/avatar";
import { IconoMensaje } from "@/components/iconos";
import { BotonEnvio } from "@/components/boton-accion";
import { buscarUsuario } from "@/lib/contactos-actions";
import type { Vinculo } from "@/lib/seguir";
import { BotonSeguir } from "@/components/boton-seguir";

// La lista de personas, que sirve para "Siguiendo" y para "Seguidores"
// (31-12-2026; antes era solo "Contactos", con su buscador, del 20-12-2026).
//
// Son dos listas y no una porque el vínculo dejó de ser simétrico: a quien
// sigues y quien te sigue ya no son la misma gente. Lo que comparten —la
// fila, el botón, el icono de mensaje— está aquí para que no diverjan, que es
// lo que le pasó a "Me lo apunto" (§12, 17-12-2026).
//
// EL BUSCADOR SOLO VA EN "SIGUIENDO", y ahí hace dos cosas con un solo campo.
// Hasta el 20-12-2026 había dos pestañas, "Tus contactos" y "Buscar", y había
// que decidir a cuál ibas ANTES de escribir nada: si buscabas a alguien que ya
// tenías, acababas en la equivocada y encima te ofrecía mandarle una
// solicitud. Ahora se escribe en un sitio: filtra los que ya sigues según
// tecleas y, si no encaja ninguno y lo escrito es un nombre de usuario válido,
// ofrece buscarlo en Libbook.
//
// El filtrado es en memoria sobre lo que el servidor ya ha traído. Buscar
// fuera sigue siendo la búsqueda EXACTA de siempre (`find_user_by_username`),
// y SE QUEDA aunque desde el 31-12-2026 exista el directorio de personas
// (/buscar?tipo=personas): la exacta encuentra también a quien se ha quitado
// del directorio, que es lo que hace que ese interruptor signifique "no salgo
// en las búsquedas por nombre" y no "soy inencontrable para quien ya sabe mi
// @usuario". Debajo se ofrece además el directorio, que es lo único que sirve
// cuando lo escrito no es un nombre de usuario ("mari paz").

export type PersonaVista = {
  id: string;
  username: string;
  nombre: string;
  foto: string | null;
  vinculo: Vinculo;
};

const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

export function ListaPersonas({
  personas,
  // "Siguiendo" trae el buscador; "Seguidores" no. Buscar a quien te sigue no
  // es una intención que tenga nadie, y el campo robaría la primera pantalla
  // a la lista que se ha venido a ver.
  buscador = false,
  vacio,
  volverA,
}: {
  personas: PersonaVista[];
  buscador?: boolean;
  vacio: string;
  // A dónde vuelve el botón de seguir o dejar de seguir. Sin esto, dejar de
  // seguir desde una lista te saca de ella y te deja en el perfil del
  // último, que es justo lo que §4.23 arregló para las solicitudes y aquí se
  // había quedado sin pasar. Lo cazó `smoke61`, no el repaso a mano: la
  // acción funcionaba, la fila desaparecía, pero no donde estabas mirando.
  volverA?: string;
}) {
  const contactos = personas;
  const [q, setQ] = useState("");
  const [state, buscarAction] = useActionState(buscarUsuario, undefined);

  // Las mayúsculas no son un error en ningún sitio de la app (§12): se pasan
  // a minúscula, que es como se guardan los nombres de usuario.
  const limpio = q.trim().toLowerCase();

  const filtrados = limpio
    ? contactos.filter(
        (c) => c.username.includes(limpio) || c.nombre.toLowerCase().includes(limpio)
      )
    : contactos;

  // Solo se ofrece buscar fuera si lo escrito puede ser un nombre de usuario
  // y no es ya uno de los tuyos: si lo es, ya está en la lista de arriba.
  const buscarFuera =
    USERNAME_RE.test(limpio) && !contactos.some((c) => c.username === limpio);

  return (
    <div className="flex flex-col gap-3">
      {buscador && (
      <div className="flex flex-col gap-1">
        <label htmlFor="q" className="text-sm font-medium text-gray-700">
          Buscar entre quienes sigues, o por nombre de usuario
        </label>
        <input
          id="q"
          name="q"
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
          placeholder="nombre_de_usuario"
          className="rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] p-[10px] focus:border-[#5B3FE0] focus:outline-none"
        />
      </div>
      )}

      {filtrados.length > 0 ? (
        <ul className="flex flex-col divide-y divide-[#F3F4F6] rounded-2xl border border-[#F3F4F6] px-[11px]">
          {filtrados.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-[9px]">
              <Link
                href={`/perfil/${c.username}`}
                className="flex min-w-0 flex-1 items-center gap-3 transition hover:opacity-70"
              >
                <Avatar url={c.foto} displayName={c.nombre} username={c.username} />
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-[13px] font-bold leading-[17px] text-[#2B2440]">
                    {c.nombre}
                  </span>
                  <span className="truncate text-[11px] leading-[15px] text-[#6B7280]">
                    @{c.username}
                  </span>
                </div>
              </Link>
              {/* Escribirle sin pasar por su perfil: es lo más frecuente, y
                  dos pantallas para una frase sobraban. Solo el icono, que a
                  390 px es lo que cabe al lado del nombre.

                  SOLO CON VÍNCULO MUTUO desde el 31-12-2026: escribir exige
                  que os sigáis los dos (§4.20), así que ofrecerlo sin eso
                  llevaría a una conversación que no deja escribir. */}
              {c.vinculo === "mutuo" && (
                <EnlaceMensaje username={c.username} nombre={c.nombre} />
              )}
              <BotonSeguir
                id={c.id}
                username={c.username}
                vinculo={c.vinculo}
                volverA={volverA ?? null}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-500">
          {limpio ? "Nadie de esa lista encaja con eso." : vacio}
        </p>
      )}

      {buscador && buscarFuera && (
        <form action={buscarAction}>
          <input type="hidden" name="username" value={limpio} />
          <BotonEnvio className="w-full rounded-full border border-[#DAD2F8] px-4 py-2 text-sm font-semibold text-[#5B3FE0] transition hover:bg-[#EDE7FB]">
            {`Buscar @${limpio} en Libbook`}
          </BotonEnvio>
        </form>
      )}

      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}

      {/* Y si lo escrito no da con nadie de los tuyos, el directorio, que
          busca por coincidencia parcial y por nombre, no solo por @usuario. */}
      {buscador && limpio.length >= 3 && filtrados.length === 0 && (
        <Link
          href={`/buscar?tipo=personas&q=${encodeURIComponent(limpio)}`}
          className="self-center text-xs font-semibold text-[#5B3FE0] hover:underline"
        >
          Buscar lectores en Libbook
        </Link>
      )}

      {state?.resultado && <Encontrado state={state} />}
    </div>
  );
}

// Lo que se ofrece sobre alguien que acabas de encontrar depende de lo que ya
// tengas con él. Antes se ofrecía siempre "Enviar solicitud", también a un
// contacto, y esa solicitud no llegaba a ninguna parte.
//
// Desde el 31-12-2026 el botón es el mismo `BotonSeguir` de las otras cuatro
// pantallas, así que los cinco estados del vínculo se leen igual aquí que en
// el directorio.
function Encontrado({
  state,
}: {
  state: NonNullable<Awaited<ReturnType<typeof buscarUsuario>>>;
}) {
  const r = state.resultado!;
  const nombre = r.display_name || `@${r.username}`;

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[#F3F4F6] px-[11px] py-[9px]">
      <Link
        href={`/perfil/${r.username}`}
        className="flex min-w-0 flex-1 items-center gap-3 transition hover:opacity-70"
      >
        {/* Sin foto: la de alguien que no es contacto tuyo no se firma
            (§4.17), así que aquí siempre sale el monograma. */}
        <Avatar url={null} displayName={r.display_name} username={r.username} />
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-[13px] font-bold leading-[17px] text-[#2B2440]">
            {nombre}
          </span>
          <span className="truncate text-[11px] leading-[15px] text-[#6B7280]">
            @{r.username}
          </span>
        </div>
      </Link>

      {/* El icono de mensaje SOLO con vínculo mutuo, y no es cosmético: desde
          el 31-12-2026 escribir exige que os sigáis los dos
          (`private.nos_seguimos`, §4.20). Ofrecerlo sin eso llevaría a una
          conversación que no deja escribir. */}
      <div className="flex flex-none items-center gap-2">
        {state.vinculo === "mutuo" && (
          <EnlaceMensaje username={r.username} nombre={nombre} />
        )}
        <BotonSeguir id={r.id} username={r.username} vinculo={state.vinculo ?? "ninguno"} />
      </div>
    </div>
  );
}

export function EnlaceMensaje({ username, nombre }: { username: string; nombre: string }) {
  return (
    <Link
      href={`/mensajes/${username}`}
      aria-label={`Enviar un mensaje a ${nombre}`}
      title={`Enviar un mensaje a ${nombre}`}
      className="flex-none rounded-full border border-[#DAD2F8] p-[8px] text-[#5B3FE0] transition active:scale-[0.97] hover:bg-[#EDE7FB]"
    >
      <IconoMensaje className="h-[15px] w-[15px]" />
    </Link>
  );
}
