"use client";

import { useState } from "react";
import { comentarEvento } from "@/lib/comentarios-actions";
import { CajaComentario } from "./comentarios";

// Responder a un comentario sin salir de Notificaciones.
//
// Es la misma acción que comentar en Actividad, y la autorización vuelve a
// estar donde siempre: las políticas de comment_altas / comment_lecturas
// comprueban otra vez que ese evento está en tu feed (CLAUDE.md §4.16). Si
// entretanto quien lo publicó ha dejado de compartirlo, el envío falla y se
// dice por qué, que es justo el caso en el que una respuesta rápida se da de
// bruces con la realidad.
//
// Responder aquí es escribir sin ver el hilo, así que al lado va siempre el
// enlace a la conversación: quien necesite contexto lo tiene a un toque, y
// quien ya sabe de qué va contesta sin moverse.
export function ResponderNotificacion({
  fuente,
  eventId,
}: {
  fuente: "alta" | "lectura";
  eventId: string;
}) {
  const [hecho, setHecho] = useState(false);

  // El enlace a la conversación lo pinta la fila, siempre visible, así que
  // aquí basta con confirmar.
  if (hecho) {
    return (
      <p className="text-[11px] leading-[14px] text-[#6B7280]">Respuesta publicada.</p>
    );
  }

  return (
    // Cerrado es un enlace corto y va en la misma línea que "Ver la
    // conversación". Abierto tiene que ocupar la línea entera, o el campo de
    // texto se queda a dos tercios: `has-[textarea]` lo detecta sin tener que
    // sacar el estado de la caja hasta aquí.
    <div className="flex flex-col gap-[5px] has-[textarea]:basis-full">
      <CajaComentario
        idCampo={`responder-${fuente}-${eventId}`}
        etiquetaAbrir="Responder"
        onPublicar={async (texto, spoiler) => {
          const r = await comentarEvento(fuente, eventId, texto, spoiler);
          if (r?.error) return r.error;
          setHecho(true);
          return null;
        }}
      />
    </div>
  );
}
