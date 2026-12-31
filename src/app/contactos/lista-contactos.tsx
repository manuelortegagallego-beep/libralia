"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Avatar } from "@/components/avatar";
import { IconoMensaje } from "@/components/iconos";
import { BotonEnvio } from "@/components/boton-accion";
import { aceptarSolicitud, buscarUsuario, enviarSolicitud } from "@/lib/contactos-actions";

// "Contactos", con su buscador (20-12-2026; la pestaña se llamó "Tus
// contactos" hasta el 21-12-2026).
//
// UN SOLO CAMPO QUE HACE DOS COSAS. Hasta hoy había dos pestañas, "Tus
// contactos" y "Buscar", y había que decidir a cuál ibas ANTES de escribir
// nada: si buscabas a alguien que ya tenías, acababas en la pestaña
// equivocada y encima te ofrecía mandarle una solicitud. Ahora se escribe en
// un sitio: filtra los que ya tienes según tecleas y, si no encaja ninguno y
// lo escrito es un nombre de usuario válido, ofrece buscarlo en Libbook.
//
// El filtrado es en memoria sobre lo que el servidor ya ha traído. Buscar
// fuera sigue siendo la búsqueda EXACTA de siempre (`find_user_by_username`),
// y SE QUEDA aunque desde el 31-12-2026 exista el directorio de personas
// (/buscar?tipo=personas): la exacta encuentra también a quien se ha quitado
// del directorio, que es lo que hace que ese interruptor signifique "no salgo
// en las búsquedas por nombre" y no "soy inencontrable para quien ya sabe mi
// @usuario". Debajo se ofrece además el directorio, que es lo único que sirve
// cuando lo escrito no es un nombre de usuario ("mari paz").

export type ContactoVista = {
  id: string;
  username: string;
  nombre: string;
  foto: string | null;
};

const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

export function ListaContactos({ contactos }: { contactos: ContactoVista[] }) {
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
      <div className="flex flex-col gap-1">
        <label htmlFor="q" className="text-sm font-medium text-gray-700">
          Buscar en tus contactos o por nombre de usuario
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
                  390 px es lo que cabe al lado del nombre. */}
              <EnlaceMensaje username={c.username} nombre={c.nombre} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-500">
          {limpio
            ? "Ninguno de tus contactos encaja con eso."
            : "Todavía no tienes contactos."}
        </p>
      )}

      {buscarFuera && (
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
      {limpio.length >= 3 && filtrados.length === 0 && (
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

      {state.vinculo === "contacto" ? (
        // Ya lo tienes: lo único que falta aquí es poder escribirle.
        <EnlaceMensaje username={r.username} nombre={nombre} />
      ) : state.vinculo === "enviada" ? (
        <span className="flex-none text-[11px] leading-[14px] text-gray-500">
          Solicitud enviada
        </span>
      ) : state.vinculo === "recibida" ? (
        <form action={aceptarSolicitud.bind(null, r.id, r.username, null)}>
          <BotonEnvio className="flex-none rounded-full bg-[#5B3FE0] px-[11px] py-[6px] text-[11px] font-semibold leading-[14px] text-white hover:bg-[#4B32C4]">
            Aceptar
          </BotonEnvio>
        </form>
      ) : (
        <form action={enviarSolicitud.bind(null, r.id, r.username, null)}>
          <BotonEnvio className="flex-none rounded-full bg-[#5B3FE0] px-[11px] py-[6px] text-[11px] font-semibold leading-[14px] text-white hover:bg-[#4B32C4]">
            Enviar solicitud
          </BotonEnvio>
        </form>
      )}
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
