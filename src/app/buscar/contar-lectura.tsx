"use client";

import { useActionState } from "react";
import { crearFichaDesdeTexto, type EstadoFicha } from "@/lib/fichas-actions";
import { PULSABLE } from "@/components/botones";

// Contar una lectura con tus palabras, aquí mismo (30-12-2026).
//
// POR QUÉ ESTÁ EN BUSCAR y no en una pantalla propia: §5.1 dice que buscar y
// dar de alta son el mismo flujo, y quien no encuentra su libro por el título
// ya está aquí. Una cuarta puerta de alta habría que ir a buscarla.
//
// VA SIEMPRE DESPLEGADA desde el 02-01-2027 (decisión del titular). Nació
// plegada tras el enlace "O cuéntamelo con tus palabras", con el argumento de
// que desplegada competiría con el buscador de siempre; pero esto se inventó
// justo para quien NO encuentra su libro por el título, y a ése un enlace de
// doce píxeles no le dice que exista otra puerta. Con ella a la vista, el
// ejemplo del campo explica solo para qué sirve. Se va con ella el estado
// plegado y el "Ahora no" que lo devolvía.
//
// El `id="contar"` se queda donde estaba, en el <form>: `#contar` es el
// destino del camino "contármelo con mis palabras" de la bienvenida y de los
// estados vacíos de Inicio y Biblioteca (§4.23). Ya no tiene que abrir nada
// —está abierta—, pero sigue teniendo que llevar aquí el scroll.
//
// EL DICTADO NO SE CONSTRUYE, y es la razón de elegir esta vía: el teclado
// del móvil ya trae micrófono en iOS y en Android, transcribe EN EL PROPIO
// TELÉFONO y entrega texto en cualquier campo. Cero dependencias, cero coste
// y NO HAY AUDIO EN NINGUNA PARTE — aquí llega texto, igual que si se
// hubiera tecleado, así que /privacidad no gana ningún tercero de voz (§9).
// EN UN TECLADO DE ORDENADOR NO HAY MICRÓFONO: eso no es un fallo nuestro ni
// se puede arreglar sin pedir el audio y mandarlo a transcribir fuera, que es
// exactamente lo que se descartó.
export function ContarLectura() {
  const [estado, accion, pendiente] = useActionState<EstadoFicha, FormData>(
    crearFichaDesdeTexto,
    undefined
  );

  return (
    <form
      id="contar"
      action={accion}
      className="flex flex-col gap-2 rounded-2xl bg-[#EDE7FB] p-[14px]"
    >
      <label htmlFor="texto" className="text-[13px] font-semibold text-[#2B2440]">
        ¿No lo encuentras? Cuéntamelo con tus palabras
      </label>
      {/* EL EJEMPLO, ENTERO Y SIN PUNTOS SUSPENSIVOS (02-01-2027): es lo
          único que explica qué se puede decir aquí, y cortado a la mitad
          dejaba fuera justo lo que no es obvio —que se puede dar la nota, el
          año y de qué va—. Es el mismo ejemplo con el que se diseñó el
          extractor (§4.22). */}
      <textarea
        id="texto"
        name="texto"
        rows={4}
        required
        placeholder="He leído el Quijote, de Cervantes. Le doy 4 estrellas. Habla de cómo los tiempos cambian. Lo leí en 2024."
        className="rounded-xl border border-[#DAD2F8] bg-white p-[10px] text-[14px] leading-[20px] placeholder:text-[#9CA3AF]"
      />
      <p className="text-[12px] leading-[17px] text-[#6B7280]">
        Di el título y, si lo sabes, el autor. Desde el móvil puedes dictarlo:
        toca el micrófono de tu teclado y habla. Verás la ficha antes de
        guardarla.
      </p>

      {estado?.error && (
        <p role="alert" className="text-[12px] leading-[16px] text-red-700">
          {estado.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pendiente}
        className={`${PULSABLE} self-start rounded-full bg-[#5B3FE0] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#4B32C4] disabled:opacity-60`}
      >
        {pendiente ? "Leyéndolo…" : "Crear la ficha"}
      </button>
    </form>
  );
}
