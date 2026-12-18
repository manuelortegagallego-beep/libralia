"use client";

import { useEffect } from "react";

// Vuelve a la fila de la que saliste (18-12-2026).
//
// Guardar un libro desde Actividad o desde la estantería de un contacto te
// devuelve a esa misma pantalla con el ancla de la fila (`#ev-…`, `#libro-…`),
// pero te dejaba igualmente arriba del todo. No era que el ancla se perdiera:
// las dos pantallas pintan su lista dentro de un <Suspense>, así que cuando el
// navegador intenta colocarse en el ancla ese <li> todavía no existe. No hay a
// dónde saltar y se queda donde está.
//
// Esto va DENTRO de la lista, de modo que se monta cuando la lista ya está en
// el DOM, y entonces sí hay a dónde ir.
export function IrAlAncla() {
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.length < 2) return;
    let id: string;
    try {
      id = decodeURIComponent(hash.slice(1));
    } catch {
      // Un hash mal codificado no es motivo para tumbar la pantalla.
      return;
    }
    // Sin desplazamiento suave: se viene de guardar y lo que se espera es
    // estar ya donde se estaba, no ver pasar la lista.
    document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, []);

  return null;
}
