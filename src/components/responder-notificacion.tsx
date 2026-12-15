"use client";

import Link from "next/link";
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
  hilo,
}: {
  fuente: "alta" | "lectura";
  eventId: string;
  hilo: string;
}) {
  const [hecho, setHecho] = useState(false);

  if (hecho) {
    return (
      <p className="flex flex-wrap items-center gap-[8px] text-[11px] leading-[14px] text-[#6B7280]">
        Respuesta publicada.
        <Link href={hilo} className="font-semibold text-[#5B3FE0] hover:underline">
          Ver la conversación
        </Link>
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-[5px]">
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
