"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { borrarMensaje, enviarMensaje, marcarConversacionLeida } from "@/lib/mensajes-actions";
import { MAX_MENSAJE, type Mensaje } from "@/lib/mensajes";
import { hace } from "@/lib/actividad";

// El hilo y la caja de escribir.
//
// De cliente, como los comentarios, para que lo que escribes aparezca al
// instante. Lo que se pinta es optimista: si la base dice que no —habéis
// dejado de ser contactos, hay un bloqueo— se deshace y se enseña el motivo.
// Quien manda sigue siendo RLS (CLAUDE.md §4.1).
//
// SIN TIEMPO REAL, decisión expresa del 20-12-2026. Se recarga al entrar y al
// enviar. Realtime de Supabase no sería dependencia nueva, pero sí una
// suscripción por pantalla con su reconexión y su manejo de errores, para una
// beta de 10-20 personas. Se retoma si hace falta.
export function Hilo({
  otroUsername,
  otroNombre,
  conversacionId,
  inicial,
  puedoEscribir,
  textoInicial,
}: {
  otroUsername: string;
  otroNombre: string;
  // null mientras nadie haya escrito: la conversación se crea con el primer
  // mensaje, no al abrir la pantalla.
  conversacionId: string | null;
  inicial: Mensaje[];
  puedoEscribir: boolean;
  // Lo que deja escrito "Enviar a un contacto" al compartir un libro (§12).
  // NO se envía solo: el usuario lo ve en la caja y pulsa enviar él.
  textoInicial?: string;
}) {
  const [lista, setLista] = useState(inicial);
  const [texto, setTexto] = useState(textoInicial ?? "");
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const final = useRef<HTMLDivElement>(null);

  // Marcar leído DESPUÉS de pintar, como las notificaciones (§4.15): así esta
  // misma visita sigue enseñándolos resaltados y el punto morado no
  // desaparece delante de los ojos.
  useEffect(() => {
    if (conversacionId) {
      marcarConversacionLeida(conversacionId);
    }
  }, [conversacionId]);

  // Una conversación se lee por el final.
  useEffect(() => {
    final.current?.scrollIntoView({ block: "end" });
  }, [lista.length]);

  const enviar = () => {
    const limpio = texto.trim();
    if (limpio.length === 0 || limpio.length > MAX_MENSAJE) return;

    const provisional = `nuevo-${Date.now()}`;
    setLista((actual) => [
      ...actual,
      {
        id: provisional,
        texto: limpio,
        mio: true,
        creadoEn: new Date().toISOString(),
        leido: false,
      },
    ]);
    setTexto("");
    setError(null);

    startTransition(async () => {
      const r = await enviarMensaje(otroUsername, limpio);
      if (r?.error) {
        setLista((actual) => actual.filter((m) => m.id !== provisional));
        setTexto(limpio);
        setError(r.error);
        return;
      }
      if (r?.id) {
        setLista((actual) =>
          actual.map((m) => (m.id === provisional ? { ...m, id: r.id! } : m))
        );
      }
    });
  };

  const borrar = (m: Mensaje) => {
    const previo = lista;
    setLista(lista.filter((x) => x.id !== m.id));
    setError(null);
    startTransition(async () => {
      const r = await borrarMensaje(otroUsername, m.id);
      if (r?.error) {
        setLista(previo);
        setError(r.error);
      }
    });
  };

  const restantes = MAX_MENSAJE - texto.trim().length;

  return (
    <div className="flex flex-col gap-[12px]">
      {lista.length === 0 ? (
        <p className="rounded-2xl border border-[#F3F4F6] p-[14px] text-sm text-gray-500">
          Todavía no os habéis escrito. {puedoEscribir ? `Escríbele a ${otroNombre}.` : ""}
        </p>
      ) : (
        <ul className="flex flex-col gap-[8px]">
          {lista.map((m) => (
            <li
              key={m.id}
              className={`flex max-w-[80%] flex-col gap-[2px] ${
                m.mio ? "self-end items-end" : "self-start items-start"
              }`}
            >
              <div
                className={`group flex items-start gap-[6px] rounded-2xl px-[12px] py-[8px] text-[13px] leading-[18px] ${
                  m.mio ? "bg-[#EDE7FB] text-[#2B2440]" : "bg-[#FAFAFA] text-[#2B2440]"
                }`}
              >
                <p className="whitespace-pre-wrap break-words">{m.texto}</p>
                {m.mio && !m.id.startsWith("nuevo-") && (
                  <button
                    type="button"
                    onClick={() => borrar(m)}
                    aria-label="Borrar mensaje"
                    title="Borrar mensaje"
                    className="flex-none rounded-full px-[4px] text-[13px] leading-[18px] text-[#6B7280] transition active:scale-[0.97] hover:bg-white hover:text-[#2B2440]"
                  >
                    ×
                  </button>
                )}
              </div>
              <span className="px-[4px] text-[10px] leading-[13px] text-[#6B7280]">
                <time dateTime={m.creadoEn} title={new Date(m.creadoEn).toLocaleString("es-ES")}>
                  {hace(m.creadoEn)}
                </time>
                {/* Solo en los propios: así se sabe si lo han visto. Los
                    ajenos los marca leídos esta misma pantalla. */}
                {m.mio && m.leido && " · leído"}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div ref={final} />

      {puedoEscribir ? (
        <div className="flex flex-col gap-[5px]">
          <label className="sr-only" htmlFor="mensaje">
            Escribe un mensaje
          </label>
          <textarea
            id="mensaje"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={MAX_MENSAJE}
            rows={2}
            placeholder="Escribe un mensaje"
            className="w-full rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] p-[10px] text-[13px] leading-[18px] text-[#2B2440]"
          />
          <div className="flex items-center justify-end gap-[8px]">
            <span
              className={`text-[11px] leading-[14px] ${
                restantes < 0 ? "text-red-600" : "text-[#6B7280]"
              }`}
            >
              {restantes}
            </span>
            <button
              type="button"
              onClick={enviar}
              disabled={texto.trim().length === 0}
              className="rounded-full bg-[#5B3FE0] px-[14px] py-[7px] text-[12px] font-semibold leading-[16px] text-white transition active:scale-[0.97] hover:bg-[#4B32C4] disabled:opacity-40"
            >
              Enviar
            </button>
          </div>
        </div>
      ) : (
        // El historial no se borra al dejar de ser contactos (§4.20): se lee,
        // pero no se escribe. Decirlo evita que parezca que la app falla.
        <p className="rounded-2xl border border-[#F3F4F6] bg-[#FAFAFA] p-[11px] text-xs leading-4 text-[#555064]">
          Ya no os seguís los dos, así que no puedes escribir aquí. Lo que os
          escribisteis sigue estando.
        </p>
      )}

      {error && (
        <p role="alert" className="text-[11px] leading-[14px] text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
