"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { reaccionar } from "@/lib/reacciones-actions";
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
              className={`flex items-center gap-1 rounded-full border px-[9px] py-[4px] text-[11px] leading-[14px] transition ${
                mia
                  ? "border-[#DAD2F8] bg-[#EDE7FB] font-semibold text-[#5B3FE0]"
                  : "border-[#F3F4F6] text-[#6B7280] hover:border-[#DAD2F8]"
              }`}
            >
              <span aria-hidden>{t.emoji}</span>
              {gente.length > 0 && <span>{gente.length}</span>}
            </button>
          );
        })}
      </div>

      {TIPOS_REACCION.map((t) => {
        const gente = estado.porTipo[t.kind];
        if (gente.length === 0) return null;
        return (
          <p key={t.kind} className="text-[11px] leading-[14px] text-[#6B7280]">
            <span aria-hidden>{t.emoji} </span>
            <span className="sr-only">{t.etiqueta}: </span>
            {gente.map((r, i) => (
              <span key={r.userId}>
                {i > 0 && ", "}
                <Link href={`/perfil/${r.username}`} className="hover:underline">
                  {r.userId === yo.userId ? "Tú" : r.nombre}
                </Link>
              </span>
            ))}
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
