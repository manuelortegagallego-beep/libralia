"use client";

import { Suspense, createContext, use, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import { Avatar, type TamanoAvatar } from "./avatar";
import type { PerfilSesion } from "@/lib/perfil-sesion";

// Tu cara, arriba a la izquierda, en todas las pantallas con navegación.
//
// Es la única puerta de Perfil desde el 15-12-2026: Contactos le quitó el
// sitio en la barra inferior.
//
// Quién la pide y cuándo. El perfil lo arranca el **layout raíz**, que es un
// segmento compartido por todas las rutas: al navegar de una pantalla a otra
// por un <Link>, Next solo vuelve a pintar el segmento que cambia, así que el
// layout no se re-ejecuta y la cara **no se vuelve a pedir**. Se pide una vez
// por carga de verdad: primera visita, recarga o abrir la PWA, que es cuando
// de verdad puede haber cambiado.
//
// Y lo que viaja no son los datos sino **la promesa**: el layout no la espera,
// así que pedir el perfil no retrasa ni un byte de la pantalla. Se resuelve
// aquí, dentro de un Suspense, enseñando mientras tanto el círculo vacío, que
// mide exactamente lo mismo para que nada salte de sitio.

// Se exporta porque hay un segundo consumidor desde el 01-01-2027: el modal
// de "Lleva Libbook contigo", que solo se ofrece con sesión. Consumir esta
// misma promesa es lo que hace que saberlo no cueste ningún viaje.
export const ContextoPerfil = createContext<Promise<PerfilSesion | null> | null>(null);
const Contexto = ContextoPerfil;

export function ProveedorCara({
  perfil,
  children,
}: {
  perfil: Promise<PerfilSesion | null>;
  children: ReactNode;
}) {
  return <Contexto.Provider value={perfil}>{children}</Contexto.Provider>;
}

export function CaraPerfil({ tamano = "pequeno" }: { tamano?: TamanoAvatar }) {
  return (
    <Suspense fallback={<Avatar url={null} displayName={null} username="" tamano={tamano} />}>
      <Cara tamano={tamano} />
    </Suspense>
  );
}

function Cara({ tamano }: { tamano: TamanoAvatar }) {
  const promesa = useContext(Contexto);
  // La firma de la foto vive una hora. Quien deje la PWA abierta más que eso
  // navega con una firma caducada y la imagen no carga: entonces se cae al
  // monograma, que es lo mismo que se enseña cuando no hay foto, en vez de
  // dejar el icono de imagen rota.
  const [roto, setRoto] = useState(false);

  const perfil = promesa ? use(promesa) : null;
  if (!perfil) return null;

  return (
    <Link
      href="/perfil"
      aria-label="Ir a mi perfil"
      className="flex-none rounded-full transition hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B3FE0]"
    >
      <Avatar
        url={roto ? null : perfil.foto}
        displayName={perfil.displayName}
        username={perfil.username}
        tamano={tamano}
        onError={() => setRoto(true)}
      />
    </Link>
  );
}
