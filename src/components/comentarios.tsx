"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { borrarComentario, comentarEvento } from "@/lib/comentarios-actions";
import { MAX_COMENTARIO, type Comentario } from "@/lib/comentarios";
import { hace } from "@/lib/actividad";

// Los comentarios de una tarjeta de Actividad.
//
// De cliente, como las reacciones, para que lo que escribes aparezca al
// instante sin rehacer el feed entero. Lo que se pinta es optimista: si la
// base dice que no (el autor dejó de compartir el evento, hay un bloqueo), se
// deshace y se enseña el motivo. Quien manda sigue siendo RLS (CLAUDE.md §4).
export function Comentarios({
  fuente,
  eventId,
  inicial,
  yo,
  puedoModerar,
}: {
  fuente: "alta" | "lectura";
  eventId: string;
  inicial: Comentario[];
  yo: { userId: string; username: string; nombre: string };
  // El dueño del evento puede borrar cualquier comentario del suyo: es su
  // muro. La base lo vuelve a comprobar; esto solo decide si se pinta la "x".
  puedoModerar: boolean;
}) {
  const [lista, setLista] = useState(inicial);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // Lo que se pinta es optimista: el comentario aparece antes de que conteste
  // la base. Si dice que no, se quita y la caja devuelve el texto a su autor,
  // que para eso lo había escrito.
  const publicar = async (texto: string, spoiler: boolean): Promise<string | null> => {
    // Id provisional hasta que conteste la base; se sustituye al volver.
    const provisional = `nuevo-${Date.now()}`;
    const optimista: Comentario = {
      id: provisional,
      fuente,
      texto,
      spoiler,
      creadoEn: new Date().toISOString(),
      autorId: yo.userId,
      username: yo.username,
      nombre: yo.nombre,
    };
    setLista((actual) => [...actual, optimista]);
    setError(null);

    const r = await comentarEvento(fuente, eventId, texto, spoiler);
    if (r?.error) {
      setLista((actual) => actual.filter((c) => c.id !== provisional));
      return r.error;
    }
    if (r?.id) {
      setLista((actual) => actual.map((c) => (c.id === provisional ? { ...c, id: r.id! } : c)));
    }
    return null;
  };

  const borrar = (c: Comentario) => {
    const previo = lista;
    setLista(lista.filter((x) => x.id !== c.id));
    setError(null);
    startTransition(async () => {
      const r = await borrarComentario(c.fuente, c.id);
      if (r?.error) {
        setLista(previo);
        setError(r.error);
      }
    });
  };

  return (
    <div className="flex flex-col gap-[6px] border-t border-[#F3F4F6] pt-[8px]">
      {lista.length > 0 && (
        <ul className="flex flex-col gap-[6px]">
          {lista.map((c) => (
            <li key={c.id} className="flex items-start gap-[6px]">
              <div className="min-w-0 flex-1 text-[11px] leading-[15px] text-[#555064]">
                <Link
                  href={`/perfil/${c.username}`}
                  className="font-semibold text-[#2B2440] hover:underline"
                >
                  {c.autorId === yo.userId ? "Tú" : c.nombre}
                </Link>
                <time
                  dateTime={c.creadoEn}
                  title={new Date(c.creadoEn).toLocaleString("es-ES")}
                  className="ml-[5px] text-[#6B7280]"
                >
                  {hace(c.creadoEn)}
                </time>
                {c.spoiler ? (
                  <details className="mt-[2px]">
                    <summary className="cursor-pointer text-[#6B7280]">
                      Contiene spoilers · mostrar
                    </summary>
                    <p className="mt-1 whitespace-pre-wrap break-words">{c.texto}</p>
                  </details>
                ) : (
                  <p className="mt-[2px] whitespace-pre-wrap break-words">{c.texto}</p>
                )}
              </div>
              {(c.autorId === yo.userId || puedoModerar) && (
                <button
                  type="button"
                  onClick={() => borrar(c)}
                  aria-label="Borrar comentario"
                  title="Borrar comentario"
                  className="flex-none rounded-full px-[6px] text-[13px] leading-[18px] text-[#6B7280] transition active:scale-[0.97] hover:bg-[#F3F4F6] hover:text-[#2B2440]"
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <CajaComentario
        idCampo={`comentario-${fuente}-${eventId}`}
        etiquetaAbrir={lista.length > 0 ? "Añadir un comentario" : "Comentar"}
        onPublicar={publicar}
      />

      {error && (
        <p role="alert" className="text-[11px] leading-[14px] text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

// La caja de escribir, aparte porque la usan dos sitios: el hilo de un evento
// y la respuesta desde una notificación. Se encarga de su propio ciclo —abrir,
// contar, publicar, devolver el texto si falla— y deja al de fuera decidir qué
// significa publicar, que es lo único que cambia entre los dos.
export function CajaComentario({
  idCampo,
  etiquetaAbrir,
  onPublicar,
}: {
  idCampo: string;
  etiquetaAbrir: string;
  // Devuelve el error a enseñar, o null si ha ido bien.
  onPublicar: (texto: string, spoiler: boolean) => Promise<string | null>;
}) {
  const [texto, setTexto] = useState("");
  const [spoiler, setSpoiler] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const restantes = MAX_COMENTARIO - texto.trim().length;

  const publicar = () => {
    const limpio = texto.trim();
    if (limpio.length === 0 || limpio.length > MAX_COMENTARIO) return;
    const eraSpoiler = spoiler;

    // Se vacía antes de que conteste la base, para que la caja no parezca
    // colgada; si falla, vuelve lo escrito tal cual estaba.
    setTexto("");
    setSpoiler(false);
    setError(null);

    startTransition(async () => {
      const err = await onPublicar(limpio, eraSpoiler);
      if (err) {
        setTexto(limpio);
        setSpoiler(eraSpoiler);
        setError(err);
      }
    });
  };

  if (!abierto) {
    return (
      <>
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="self-start text-[11px] font-semibold leading-[14px] text-[#5B3FE0] hover:underline"
        >
          {etiquetaAbrir}
        </button>
        {error && (
          <p role="alert" className="text-[11px] leading-[14px] text-red-600">
            {error}
          </p>
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-[5px]">
      <label className="sr-only" htmlFor={idCampo}>
        Escribe un comentario
      </label>
      <textarea
        id={idCampo}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        maxLength={MAX_COMENTARIO}
        rows={2}
        autoFocus
        placeholder="Escribe un comentario"
        className="w-full rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] p-[10px] text-[12px] leading-[16px] text-[#2B2440]"
      />
      <div className="flex flex-wrap items-center justify-between gap-[6px]">
        <label className="flex items-center gap-[5px] text-[11px] leading-[14px] text-[#6B7280]">
          <input
            type="checkbox"
            checked={spoiler}
            onChange={(e) => setSpoiler(e.target.checked)}
            className="accent-[#5B3FE0]"
          />
          Contiene spoiler
        </label>
        <div className="flex items-center gap-[8px]">
          <span
            className={`text-[11px] leading-[14px] ${
              restantes < 0 ? "text-red-600" : "text-[#6B7280]"
            }`}
          >
            {restantes}
          </span>
          <button
            type="button"
            onClick={() => {
              setAbierto(false);
              setTexto("");
              setSpoiler(false);
              setError(null);
            }}
            className="text-[11px] leading-[14px] text-[#6B7280] hover:underline"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={publicar}
            disabled={texto.trim().length === 0}
            className="rounded-full bg-[#5B3FE0] px-[11px] py-[5px] text-[11px] font-semibold leading-[14px] text-white transition active:scale-[0.97] hover:bg-[#4B32C4] disabled:opacity-40"
          >
            Publicar
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-[11px] leading-[14px] text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
