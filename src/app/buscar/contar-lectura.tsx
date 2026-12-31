"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import { crearFichaDesdeTexto, type EstadoFicha } from "@/lib/fichas-actions";
import { PULSABLE } from "@/components/botones";

// Contar una lectura con tus palabras, aquí mismo (30-12-2026).
//
// POR QUÉ ESTÁ EN BUSCAR y no en una pantalla propia: §5.1 dice que buscar y
// dar de alta son el mismo flujo, y quien no encuentra su libro por el título
// ya está aquí. Una cuarta puerta de alta habría que ir a buscarla.
//
// VA PLEGADA, detrás de un enlace. Desplegada competiría con el buscador de
// siempre, que es lo que usa casi todo el mundo, y una caja de texto grande
// debajo de un campo de búsqueda se lee como un formulario a medias.
//
// EL DICTADO NO SE CONSTRUYE: el teclado del móvil ya trae micrófono en iOS y
// en Android y escribe en cualquier campo, así que basta un <textarea>. Cero
// dependencias, cero coste, y NO HAY AUDIO EN NINGUNA PARTE — lo transcribe
// el propio teléfono y aquí llega texto.
const sinSuscripcion = () => () => {};

export function ContarLectura() {
  const [abiertoAMano, setAbierto] = useState(false);

  // Y se abre sola si se llega con `#contar`, que es por donde entra el
  // camino "contármelo con mis palabras" del segundo paso de la bienvenida
  // (31-12-2026): llevar a alguien hasta un enlace plegado y dejar que lo
  // encuentre él sería mandarle a la pantalla y no al sitio.
  //
  // Con `useSyncExternalStore` y no con un `setState` dentro de un
  // `useEffect`, que es el patrón de `instalar-app.tsx` y el que el linter
  // de React exige: el hash es un dato externo que aquí no cambia solo. El
  // snapshot del servidor es `false`, así que no hay desajuste de hidratación
  // —que es lo que sí habría leyéndolo en el estado inicial—.
  const porElAncla = useSyncExternalStore(
    sinSuscripcion,
    () => window.location.hash === "#contar",
    () => false
  );
  const abierto = abiertoAMano || porElAncla;
  const [estado, accion, pendiente] = useActionState<EstadoFicha, FormData>(
    crearFichaDesdeTexto,
    undefined
  );

  if (!abierto) {
    return (
      <button
        id="contar"
        type="button"
        onClick={() => setAbierto(true)}
        className="self-start text-[12px] text-[#5B3FE0] hover:underline"
      >
        O cuéntamelo con tus palabras
      </button>
    );
  }

  return (
    <form
      id="contar"
      action={accion}
      className="flex flex-col gap-2 rounded-2xl bg-[#EDE7FB] p-[14px]"
    >
      <label htmlFor="texto" className="text-[13px] font-semibold text-[#2B2440]">
        Cuéntame qué has leído
      </label>
      <textarea
        id="texto"
        name="texto"
        rows={4}
        required
        autoFocus
        placeholder="He leído El Quijote, de Cervantes. Le doy 4 estrellas. Lo leí en 2024 y me gustó cómo…"
        className="rounded-xl border border-[#DAD2F8] bg-white p-[10px] text-[14px] leading-[20px]"
      />
      <p className="text-[12px] leading-[17px] text-[#6B7280]">
        Di el título y, si lo sabes, el autor. Puedes dictarlo con el micrófono de tu
        teclado. Verás la ficha antes de guardarla.
      </p>

      {estado?.error && (
        <p role="alert" className="text-[12px] leading-[16px] text-red-700">
          {estado.error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pendiente}
          className={`${PULSABLE} rounded-full bg-[#5B3FE0] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#4B32C4] disabled:opacity-60`}
        >
          {pendiente ? "Leyéndolo…" : "Crear la ficha"}
        </button>
        <button
          type="button"
          onClick={() => setAbierto(false)}
          className="text-[12px] text-[#6B7280] underline hover:text-[#2B2440]"
        >
          Ahora no
        </button>
      </div>
    </form>
  );
}
