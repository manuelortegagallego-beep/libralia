"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { PULSABLE } from "@/components/botones";
import { IconoGlobo } from "@/components/iconos";
import { BannerPromo, BOTON_BANNER, TextoBanner } from "@/components/banner-promo";

// Aviso del cambio del 31-12-2026: Libbook pasa de contactos mutuos a seguir,
// y con él lo que estaba compartido con los contactos pasó a ser público
// (CLAUDE.md §4.24). Lo pide §9: antes de ampliar la exposición de alguien
// hay que decírselo donde pueda leerlo, no solo en la política de privacidad.
//
// INFORMA, NO PREGUNTA, y es deliberado: no es un consentimiento que se pueda
// recabar a toro pasado con un modal que hay que cerrar. Lo que hace es
// contar qué ha cambiado y llevar a los ajustes, que es donde se decide.
//
// SE DESCARTA PARA SIEMPRE, al revés que los de instalar e invitar, que
// vuelven a los 30 días. Aquellos son una invitación que puede volver a venir
// bien; esto es una noticia, y una noticia que insiste es ruido.

const CLAVE_OCULTO = "libbook_apertura_visto";

function estaOculto() {
  try {
    return window.localStorage.getItem(CLAVE_OCULTO) === "1";
  } catch {
    // Safari en navegación privada lanza al tocar localStorage.
    return false;
  }
}

// El estado vive fuera de React —localStorage no cambia solo— y se lee con
// `useSyncExternalStore`, no con un `setState` dentro de un `useEffect`, que
// es lo que el linter de React rechaza. El mismo patrón de `instalar-app.tsx`.
let visible: boolean | null = null;
const oyentes = new Set<() => void>();

function suscribir(avisar: () => void) {
  oyentes.add(avisar);
  return () => {
    oyentes.delete(avisar);
  };
}

function leer(): boolean {
  if (visible === null) visible = !estaOculto();
  return visible;
}

// En el servidor no se puede saber, y la respuesta prudente es "no se pinta":
// así no aparece un banner en el HTML para desaparecer al hidratar, que es un
// salto de maquetación por una noticia que quizá ya se leyó.
function leerEnElServidor(): boolean {
  return false;
}

function descartar() {
  try {
    window.localStorage.setItem(CLAVE_OCULTO, "1");
  } catch {
    // Sin memoria, el aviso volverá a salir. Es el mal menor.
  }
  visible = false;
  for (const avisar of oyentes) avisar();
}

/**
 * ¿Está el aviso de la apertura ocupando su sitio en Inicio? Lo preguntan los
 * banners de instalar y de invitar, que le ceden el paso: tres banners
 * seguidos bajo el saludo son una pared de avisos, y este caduca solo.
 */
export function useBannerAperturaVisible(): boolean {
  return useSyncExternalStore(suscribir, leer, leerEnElServidor);
}

export function BannerApertura() {
  if (!useBannerAperturaVisible()) return null;

  return (
    <BannerPromo
      titulo="Libbook ahora es abierto"
      icono={<IconoGlobo className="h-[17px] w-[17px]" />}
      onDescartar={descartar}
    >
      <TextoBanner>
        Seguir a alguien ya no necesita su aprobación, y tu perfil y tus libros
        nacen <strong>públicos</strong>. Lo que tenías en privado sigue en
        privado, y tus notas personales no se publican nunca.
      </TextoBanner>
      <Link href="/perfil?editar=1" className={`${PULSABLE} ${BOTON_BANNER}`}>
        Revisar mi privacidad
      </Link>
    </BannerPromo>
  );
}
