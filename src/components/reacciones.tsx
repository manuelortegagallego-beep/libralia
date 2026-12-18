"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { reaccionar } from "@/lib/reacciones-actions";
import { IconoReaccion } from "./iconos";
import {
  TIPOS_REACCION,
  type KindReaccion,
  type ReaccionesEvento,
  type Reactor,
} from "@/lib/reacciones";

// Los botones de reacción de una tarjeta del feed.
//
// Es un componente de cliente para que el contador y el nombre propio
// aparezcan al pulsar, sin esperar a que se rehaga el feed entero. El estado
// que se pinta es optimista: si la base dice que no (porque el autor ha
// dejado de compartir el evento, por ejemplo), se deshace y se enseña el
// motivo. Quien manda sigue siendo RLS.
export function Reacciones({
  fuente,
  eventId,
  inicial,
  yo,
}: {
  fuente: "alta" | "lectura";
  eventId: string;
  inicial: ReaccionesEvento;
  yo: Reactor;
}) {
  const [estado, setEstado] = useState(inicial);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const pulsar = (kind: KindReaccion) => {
    const previo = estado;
    const porTipo = {
      like: previo.porTipo.like.filter((r) => r.userId !== yo.userId),
      love: previo.porTipo.love.filter((r) => r.userId !== yo.userId),
      also_read: previo.porTipo.also_read.filter((r) => r.userId !== yo.userId),
    };
    const mia = previo.mia === kind ? null : kind;
    if (mia) porTipo[mia] = [...porTipo[mia], yo];

    setEstado({ porTipo, mia });
    setError(null);
    startTransition(async () => {
      const r = await reaccionar(fuente, eventId, kind);
      if (r?.error) {
        setEstado(previo);
        setError(r.error);
      }
    });
  };

  return (
    <div className="flex flex-col gap-[5px]">
      <div className="flex flex-wrap items-center gap-[6px]">
        {TIPOS_REACCION.map((t) => {
          const gente = estado.porTipo[t.kind];
          const mia = estado.mia === t.kind;
          return (
            <button
              key={t.kind}
              type="button"
              onClick={() => pulsar(t.kind)}
              aria-pressed={mia}
              aria-label={t.etiqueta}
              title={t.etiqueta}
              style={{ color: t.color, backgroundColor: mia ? t.fondo : undefined }}
              className={`flex items-center gap-[4px] rounded-full px-[8px] py-[5px] text-[11px] font-semibold leading-[14px] transition active:scale-[0.92] ${
                mia ? "" : "hover:bg-[#FAFAFA]"
              }`}
            >
              <IconoReaccion kind={t.kind} relleno={mia} className="h-[17px] w-[17px]" />
              {gente.length > 0 && <span>{gente.length}</span>}
            </button>
          );
        })}
      </div>

      {TIPOS_REACCION.map((t) => {
        const gente = estado.porTipo[t.kind];
        if (gente.length === 0) return null;
        return (
          <p
            key={t.kind}
            className="flex flex-wrap items-center gap-[4px] text-[11px] leading-[14px] text-[#6B7280]"
          >
            {/* El icono va en su color también aquí: es lo que ata la línea
                de nombres con el botón de arriba. El nombre, en gris. */}
            <span style={{ color: t.color }} className="flex-none">
              <IconoReaccion kind={t.kind} className="h-[13px] w-[13px]" />
            </span>
            <span className="sr-only">{t.etiqueta}: </span>
            <span className="min-w-0">
              {gente.map((r, i) => (
                <span key={r.userId}>
                  {i > 0 && ", "}
                  <Link href={`/perfil/${r.username}`} className="hover:underline">
                    {r.userId === yo.userId ? "Tú" : r.nombre}
                  </Link>
                </span>
              ))}
            </span>
          </p>
        );
      })}

      {error && (
        <p role="alert" className="text-[11px] leading-[14px] text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
