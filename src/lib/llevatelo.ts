"use client";

// Cuándo sale el modal de "Lleva Libbook contigo" (01-01-2027).
//
// Vive aparte del componente porque son dos preguntas distintas: ésta es
// "¿toca molestar?", y la del componente es "¿qué se ofrece?". Mezclarlas
// dejaría la regla de frecuencia enterrada dentro del JSX.
//
// LA CUENTA ES DE INTERACCIÓN, NO DE RELOJ. Un `setTimeout` a 75 segundos
// dispara igual en una pestaña que alguien dejó abierta y olvidada, que es
// justo a quien no hay que interrumpir: al volver se encontraría un modal
// encima de lo que estaba mirando. Aquí el contador solo corre mientras la
// pestaña está visible y solo después de que la persona haya tocado algo.

const CLAVE_OCULTO = "libbook_llevatelo_oculto";
const CLAVE_SESION = "libbook_llevatelo_visto";
const DIAS_OCULTO = 14;
const SEGUNDOS = 75;

// Cada cuánto se comprueba. Un segundo es de sobra y no cuesta nada: es una
// suma, no un repintado — el componente solo se entera cuando se cumple.
const LATIDO_MS = 1000;

function ahora() {
  return Date.now();
}

export function estaOculto(): boolean {
  try {
    // Ya visto en esta sesión: no se repite aunque se navegue por toda la
    // app. `sessionStorage` muere con la pestaña, que es exactamente la
    // duración que se quiere.
    if (window.sessionStorage.getItem(CLAVE_SESION)) return true;
    const guardadoEn = Number(window.localStorage.getItem(CLAVE_OCULTO));
    if (!guardadoEn) return false;
    return ahora() - guardadoEn < DIAS_OCULTO * 24 * 60 * 60 * 1000;
  } catch {
    // Safari en navegación privada lanza al tocar el almacenamiento. Sin
    // memoria el modal volvería a salir, y es el mal menor: lo contrario
    // —no salir nunca— rompería la función entera.
    return false;
  }
}

/** "Ahora no", la × o Escape: catorce días sin volver a preguntar. */
export function recordarOculto() {
  try {
    window.localStorage.setItem(CLAVE_OCULTO, String(ahora()));
  } catch {
    // Sin memoria, volverá a salir en la próxima visita.
  }
}

/** Ya se ha enseñado en esta pestaña, aunque no se haya descartado. */
export function recordarVistoEnLaSesion() {
  try {
    window.sessionStorage.setItem(CLAVE_SESION, "1");
  } catch {
    // Idem.
  }
}

/**
 * Llama a `alCumplirse` cuando la persona lleve ~75 segundos **usando** la
 * app. Devuelve la función de limpieza.
 *
 * Tres condiciones, y las tres hacen falta:
 *
 *  1. Ha tocado algo. Sin esto, abrir un enlace y dejar la pestaña de fondo
 *     cuenta como uso.
 *  2. La pestaña está visible. El contador se para al cambiar de app o de
 *     pestaña y sigue donde estaba al volver, en vez de haberse cumplido
 *     mientras tanto.
 *  3. No hay ningún <dialog> abierto. Libbook tiene tres, y uno de ellos es
 *     el de compartir un libro: un segundo modal encima del que la persona
 *     acaba de abrir sería exactamente "interrumpir una acción importante".
 *     Si lo hay, el contador espera: no se pierde el turno, se retrasa.
 */
export function contarInteraccion(alCumplirse: () => void): () => void {
  let segundos = 0;
  let tocado = false;
  let hecho = false;

  const marcar = () => {
    tocado = true;
  };

  // `pointerdown` cubre ratón, dedo y lápiz con un solo oyente. `keydown` es
  // para quien navega con teclado, que también está usando la app. Pasivos
  // para no estorbar al desplazamiento.
  const EVENTOS = ["pointerdown", "keydown", "scroll"] as const;
  for (const e of EVENTOS) {
    window.addEventListener(e, marcar, { passive: true });
  }

  const reloj = window.setInterval(() => {
    if (hecho) return;
    if (!tocado) return;
    if (document.visibilityState !== "visible") return;
    if (document.querySelector("dialog[open]")) return;
    segundos += LATIDO_MS / 1000;
    if (segundos >= SEGUNDOS) {
      hecho = true;
      alCumplirse();
    }
  }, LATIDO_MS);

  return () => {
    window.clearInterval(reloj);
    for (const e of EVENTOS) window.removeEventListener(e, marcar);
  };
}
