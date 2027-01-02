"use client";

import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import {
  borrarComentario,
  comentarEvento,
  reportarComentario,
} from "@/lib/comentarios-actions";
import { MAX_COMENTARIO, type Comentario } from "@/lib/comentarios";
import { hace } from "@/lib/actividad";
import { PULSABLE } from "@/components/botones";
import { IconoMensaje } from "@/components/iconos";

// Los comentarios de una tarjeta de Actividad.
//
// De cliente, como las reacciones, para que lo que escribes aparezca al
// instante sin rehacer el feed entero. Lo que se pinta es optimista: si la
// base dice que no (el autor dejó de compartir el evento, hay un bloqueo), se
// deshace y se enseña el motivo. Quien manda sigue siendo RLS (CLAUDE.md §4).
//
// RESPUESTAS (20-12-2026): un comentario puede colgar de otro, y solo de uno
// de primer nivel. Las respuestas van sangradas bajo su padre. Responder a
// una respuesta no crea un tercer nivel: cae en el mismo hilo citando el
// nombre con "@". Lo sujeta la base —un trigger rechaza el tercer nivel— así
// que esto es cómo se ofrece, no la regla.
export function Comentarios({
  aLaIzquierda,
  fuente,
  eventId,
  inicial,
  yo,
  puedoModerar,
}: {
  fuente: "alta" | "lectura";
  eventId: string;
  inicial: Comentario[];
  // Lo que comparte fila con el disparador "Comentar", a su izquierda: en
  // Actividad son las reacciones (02-01-2027). Antes iban en una fila propia
  // encima, y entre las dos sumaban dos renglones de cromo bajo cada
  // tarjeta; en el mismo, reaccionar y comentar se leen como lo que son: las
  // dos cosas que se pueden hacer con el evento de otro.
  aLaIzquierda?: ReactNode;
  yo: { userId: string; username: string; nombre: string };
  // El dueño del evento puede borrar cualquier comentario del suyo: es su
  // muro. La base lo vuelve a comprobar; esto solo decide si se pinta la "x".
  puedoModerar: boolean;
}) {
  const [lista, setLista] = useState(inicial);
  const [error, setError] = useState<string | null>(null);
  // A qué comentario de primer nivel se está respondiendo, y con qué mención
  // si lo que se contestaba era una respuesta.
  const [respondiendoA, setRespondiendoA] = useState<string | null>(null);
  const [mencion, setMencion] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // Lo que se pinta es optimista: el comentario aparece antes de que conteste
  // la base. Si dice que no, se quita y la caja devuelve el texto a su autor,
  // que para eso lo había escrito.
  const publicar = async (
    texto: string,
    spoiler: boolean,
    padreId: string | null = null
  ): Promise<string | null> => {
    // Id provisional hasta que conteste la base; se sustituye al volver.
    const provisional = `nuevo-${Date.now()}`;
    const optimista: Comentario = {
      id: provisional,
      padreId,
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

    const r = await comentarEvento(fuente, eventId, texto, spoiler, padreId);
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
    // Borrar un comentario se lleva sus respuestas (`on delete cascade` en la
    // base), así que aquí hay que quitarlas también o quedarían colgando
    // hasta la siguiente carga.
    setLista(lista.filter((x) => x.id !== c.id && x.padreId !== c.id));
    setError(null);
    startTransition(async () => {
      const r = await borrarComentario(c.fuente, c.id);
      if (r?.error) {
        setLista(previo);
        setError(r.error);
      }
    });
  };

  // Responder a un comentario abre la caja bajo él; responder a una respuesta
  // abre la misma caja —la de su padre— con el nombre ya citado. Así nunca se
  // pasa de un nivel sin que el usuario tenga que entender la regla.
  const responder = (c: Comentario) => {
    setRespondiendoA(c.padreId ?? c.id);
    setMencion(c.padreId ? c.nombre : null);
  };

  const raices = lista.filter((c) => c.padreId === null);
  const respuestasDe = (id: string) => lista.filter((c) => c.padreId === id);

  const propsFila = { yo, puedoModerar, onBorrar: borrar, onResponder: responder };

  return (
    <div className="flex flex-col gap-[6px] border-t border-[#F3F4F6] pt-[8px]">
      {raices.length > 0 && (
        <ul className="flex flex-col gap-[8px]">
          {raices.map((c) => {
            const respuestas = respuestasDe(c.id);
            return (
              <li key={c.id} className="flex flex-col gap-[6px]">
                <Fila c={c} {...propsFila} />

                {(respuestas.length > 0 || respondiendoA === c.id) && (
                  // Sangrado con una guía a la izquierda: a 390 px es lo único
                  // que distingue una respuesta sin comerse el ancho.
                  <div className="ml-[10px] flex flex-col gap-[6px] border-l border-[#F3F4F6] pl-[10px]">
                    {respuestas.map((r) => (
                      <Fila key={r.id} c={r} {...propsFila} />
                    ))}

                    {respondiendoA === c.id && (
                      <CajaComentario
                        // Remonta al cambiar la mención, para que el texto
                        // inicial se aplique: `textoInicial` solo se lee al
                        // montar, como cualquier campo no controlado.
                        key={`${c.id}-${mencion ?? ""}`}
                        idCampo={`respuesta-${c.id}`}
                        etiquetaAbrir="Responder"
                        abiertaAlMontar
                        textoInicial={mencion ? `@${mencion} ` : ""}
                        onPublicar={(texto, spoiler) => publicar(texto, spoiler, c.id)}
                        onCerrar={() => setRespondiendoA(null)}
                      />
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-[6px]">
        {aLaIzquierda}
        {/* `ml-auto` y no `justify-end`: sin nada a la izquierda, el
            disparador se queda pegado al borde derecho igual. */}
        <div className="ml-auto flex flex-col items-end">
          <CajaComentario
            idCampo={`comentario-${fuente}-${eventId}`}
            etiquetaAbrir={lista.length > 0 ? "Añadir un comentario" : "Comentar"}
            icono={<IconoMensaje className="h-[15px] w-[15px]" />}
            onPublicar={(texto, spoiler) => publicar(texto, spoiler, null)}
          />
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

// Un comentario, sea de primer nivel o una respuesta: se leen igual, lo único
// que cambia es dónde se pinta. Aparte para no duplicarlo en los dos sitios.
function Fila({
  c,
  yo,
  puedoModerar,
  onBorrar,
  onResponder,
}: {
  c: Comentario;
  yo: { userId: string; username: string; nombre: string };
  puedoModerar: boolean;
  onBorrar: (c: Comentario) => void;
  onResponder: (c: Comentario) => void;
}) {
  const [reportando, setReportando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  return (
    <div className="flex items-start gap-[6px]">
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
        <div className="mt-[2px] flex items-center gap-3">
          <button
            type="button"
            onClick={() => onResponder(c)}
            // Con el id provisional de un comentario optimista todavía no se
            // puede responder: la base no lo conoce.
            disabled={c.id.startsWith("nuevo-")}
            className="text-[11px] font-semibold leading-[14px] text-[#5B3FE0] hover:underline disabled:opacity-40"
          >
            Responder
          </button>
          {/* Reportar, solo en los ajenos (31-12-2026). Hasta hoy solo se
              podía reportar a una PERSONA, desde su perfil, y eso dejaba
              fuera el caso corriente: un comentario concreto en el evento de
              otro. Esto NO es moderación (§4.16): es una vía para avisar. */}
          {c.autorId !== yo.userId && !c.id.startsWith("nuevo-") && (
            <button
              type="button"
              onClick={() => setReportando((v) => !v)}
              className="text-[11px] leading-[14px] text-[#6B7280] hover:underline"
            >
              Reportar
            </button>
          )}
        </div>

        {reportando && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAviso(null);
              startTransition(async () => {
                const r = await reportarComentario(
                  c.fuente,
                  c.id,
                  c.autorId,
                  c.texto,
                  motivo
                );
                if (r?.error) {
                  setAviso(r.error);
                  return;
                }
                setReportando(false);
                setMotivo("");
                setAviso("Gracias, lo revisaremos.");
              });
            }}
            className="mt-[6px] flex flex-col gap-[6px]"
          >
            <label htmlFor={`motivo-${c.id}`} className="text-[11px] text-[#6B7280]">
              ¿Qué pasa con este comentario?
            </label>
            <textarea
              id={`motivo-${c.id}`}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              rows={2}
              maxLength={1000}
              required
              className="w-full rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] p-[10px] text-[11px] leading-[15px] text-[#555064] focus:border-[#C9BDEB] focus:outline-none"
            />
            <p className="text-[11px] leading-[14px] text-[#6B7280]">
              Se envía el texto del comentario junto a tu aviso, para poder
              revisarlo aunque su autor lo borre.
            </p>
            <div className="flex gap-2">
              <button
                type="submit"
                className={`rounded-full border border-[#DAD2F8] px-3 py-[6px] text-[11px] font-semibold leading-[14px] text-[#5B3FE0] transition hover:bg-[#EDE7FB] ${PULSABLE}`}
              >
                Enviar reporte
              </button>
              <button
                type="button"
                onClick={() => setReportando(false)}
                className="rounded-full px-3 py-[6px] text-[11px] font-semibold leading-[14px] text-[#6B7280] transition hover:bg-gray-50"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}

        {aviso && (
          <p role="status" className="mt-[4px] text-[11px] leading-[14px] text-[#6B7280]">
            {aviso}
          </p>
        )}
      </div>
      {(c.autorId === yo.userId || puedoModerar) && (
        <button
          type="button"
          onClick={() => onBorrar(c)}
          aria-label="Borrar comentario"
          title="Borrar comentario"
          className="flex-none rounded-full px-[6px] text-[13px] leading-[18px] text-[#6B7280] transition active:scale-[0.97] hover:bg-[#F3F4F6] hover:text-[#2B2440]"
        >
          ×
        </button>
      )}
    </div>
  );
}

// La caja de escribir, aparte porque la usan tres sitios: el hilo de un
// evento, una respuesta dentro de ese hilo y la respuesta desde una
// notificación. Se encarga de su propio ciclo —abrir, contar, publicar,
// devolver el texto si falla— y deja al de fuera decidir qué significa
// publicar, que es lo único que cambia entre ellos.
export function CajaComentario({
  idCampo,
  etiquetaAbrir,
  icono,
  onPublicar,
  abiertaAlMontar = false,
  textoInicial = "",
  onCerrar,
}: {
  idCampo: string;
  etiquetaAbrir: string;
  // El bocadillo que acompaña a "Comentar" en Actividad. Opcional porque
  // "Responder" y "Añadir un comentario" van dentro de un hilo, donde el
  // icono sería ruido repetido.
  icono?: ReactNode;
  // Devuelve el error a enseñar, o null si ha ido bien.
  onPublicar: (texto: string, spoiler: boolean) => Promise<string | null>;
  // Una respuesta nace abierta: ya se ha pulsado "Responder" para llegar aquí,
  // y pedir un segundo clic para ver el campo sería un paso de más.
  abiertaAlMontar?: boolean;
  textoInicial?: string;
  // Para que quien la abrió sepa que se ha cerrado y retire el hueco.
  onCerrar?: () => void;
}) {
  const [texto, setTexto] = useState(textoInicial);
  const [spoiler, setSpoiler] = useState(false);
  const [abierto, setAbierto] = useState(abiertaAlMontar);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const restantes = MAX_COMENTARIO - texto.trim().length;

  const cerrar = () => {
    setAbierto(false);
    setTexto("");
    setSpoiler(false);
    setError(null);
    onCerrar?.();
  };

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
        return;
      }
      // Publicada, la caja de respuesta se retira: el hilo ya la enseña.
      onCerrar?.();
    });
  };

  if (!abierto) {
    return (
      <>
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="flex items-center gap-[5px] self-start text-[11px] font-semibold leading-[14px] text-[#5B3FE0] hover:underline"
        >
          {icono}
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
    // `w-full` porque la caja abierta comparte fila con las reacciones en
    // Actividad: sin él se quedaría a un tercio del ancho.
    <div className="flex w-full flex-col gap-[5px]">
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
            onClick={cerrar}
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
