"use client";

import { useActionState, useState } from "react";
import { BotonEnvio } from "@/components/boton-accion";
import {
  bloquearUsuario,
  quitarSeguidor,
  reportarUsuario,
} from "@/lib/contactos-actions";

// Las acciones serias de un perfil ajeno, juntas y con confirmación
// (17-12-2026). Antes estaban sueltas entre los botones de vínculo y las
// destructivas se ejecutaban al primer clic: ninguna avisa a nadie, así que
// un clic de más no se nota hasta que se busca a esa persona y no está — que
// es exactamente lo que pasó el 16-12-2026.
//
// DESDE EL 31-12-2026 "ELIMINAR CONTACTO" NO ESTÁ AQUÍ, y no es un olvido:
// dejar de seguir lo hace ya el botón de arriba, que dice "Siguiendo" y al
// pulsarlo deshace. Tenerlo en dos sitios, uno de ellos bajo un titular de
// acciones serias, haría parecer grave lo que es reversible de un toque.
//
// En su lugar está "Quitar de mis seguidores", que SÍ es nuevo: hasta hoy no
// se podía: `contacts` guardaba una sola fila para los dos, así que no había
// forma de cortar un sentido sin cortar el otro.
//
// Se puede bloquear y reportar A CUALQUIERA, no solo a quien sigues
// (17-12-2026). La base ya lo permitía —`blocks_insert` y `reports_insert`
// solo exigen que el actor sea `auth.uid()`—, pero la interfaz solo ofrecía
// estos botones en la rama del perfil visible, así que a un desconocido que
// molestara no se le podía hacer nada. No toca autorización: ninguna política
// cambia y la matriz pgTAP sigue igual.

type Paso =
  | { tipo: "botones" }
  | { tipo: "confirmar"; accion: "quitar" | "bloquear" }
  | { tipo: "reportar" }
  | { tipo: "reportado" };

const PILDORA =
  "rounded-full border border-gray-200 px-3 py-2 text-sm font-medium text-[#2B2440] transition active:scale-[0.97] hover:bg-gray-50";
const PILDORA_SERIA =
  "rounded-full border border-red-200 px-3 py-2 text-sm font-medium text-red-700 transition active:scale-[0.97] hover:bg-red-50";
const PILDORA_MORADA =
  "rounded-full bg-[#5B3FE0] px-3 py-2 text-sm font-medium text-white transition active:scale-[0.97] hover:bg-[#4B32C4] disabled:opacity-50";

export function AccionesContacto({
  targetId,
  targetUsername,
  meSigue,
}: {
  targetId: string;
  targetUsername: string;
  // Solo cambia si se ofrece "Quitar de mis seguidores": bloquear y reportar
  // valen para cualquiera.
  meSigue: boolean;
}) {
  const [paso, setPaso] = useState<Paso>({ tipo: "botones" });
  const [state, formAction, pending] = useActionState(
    reportarUsuario.bind(null, targetId, targetUsername),
    undefined
  );

  // El reporte ya no redirige, así que al volver con `enviado` se ofrece
  // bloquear también: es lo que casi siempre se quiere después, y hasta ahora
  // había que ir a buscar el botón por separado.
  if (state?.enviado && paso.tipo !== "reportado") {
    setPaso({ tipo: "reportado" });
  }

  const titulo = "Este perfil";

  return (
    <section className="flex flex-col gap-2 border-t border-gray-100 pt-4">
      <h2 className="text-sm font-medium text-gray-700">{titulo}</h2>

      {paso.tipo === "botones" && (
        <div className="flex flex-wrap gap-2">
          {meSigue && (
            <button
              type="button"
              onClick={() => setPaso({ tipo: "confirmar", accion: "quitar" })}
              className={PILDORA}
            >
              Quitar de mis seguidores
            </button>
          )}
          <button
            type="button"
            onClick={() => setPaso({ tipo: "confirmar", accion: "bloquear" })}
            className={PILDORA}
          >
            Bloquear
          </button>
          <button type="button" onClick={() => setPaso({ tipo: "reportar" })} className={PILDORA}>
            Reportar
          </button>
        </div>
      )}

      {paso.tipo === "confirmar" && (
        <Confirmacion
          texto={
            paso.accion === "quitar"
              ? `¿Quitar a @${targetUsername} de tus seguidores? Dejará de ver lo que compartes con tus seguidores, y para volver atrás tendrá que seguirte otra vez. Tú seguirás viendo lo suyo si le sigues.`
              : `¿Bloquear a @${targetUsername}? No veréis nada el uno del otro mientras dure. Al desbloquear volveréis a donde estabais, y puedes hacerlo desde Personas.`
          }
          etiqueta={paso.accion === "quitar" ? "Sí, quitar" : "Sí, bloquear"}
          accion={
            paso.accion === "quitar"
              ? quitarSeguidor.bind(null, targetId, targetUsername, null)
              : bloquearUsuario.bind(null, targetId, targetUsername)
          }
          onCancelar={() => setPaso({ tipo: "botones" })}
        />
      )}

      {paso.tipo === "reportar" && (
        <form action={formAction} className="flex flex-col gap-2 rounded-2xl border border-gray-100 p-3">
          <label htmlFor="reason" className="text-sm font-medium text-gray-700">
            Motivo del reporte
          </label>
          <textarea
            id="reason"
            name="reason"
            rows={3}
            maxLength={1000}
            required
            className="rounded-xl border border-gray-200 bg-[#FAFAFA] px-3 py-2 focus:border-[#5B3FE0] focus:outline-none"
          />
          {state?.error && (
            <p role="alert" className="text-sm text-red-600">
              {state.error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className={PILDORA_MORADA}>
              {pending ? "Enviando…" : "Enviar reporte"}
            </button>
            <button type="button" onClick={() => setPaso({ tipo: "botones" })} className={PILDORA}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      {paso.tipo === "reportado" && (
        <div className="flex flex-col gap-2 rounded-2xl border border-gray-100 p-3">
          <p className="text-sm text-gray-700">
            Reporte enviado. Lo revisaremos.{" "}
            <span className="text-gray-500">
              ¿Quieres bloquear también a @{targetUsername}? No volveréis a veros.
            </span>
          </p>
          <div className="flex gap-2">
            <form action={bloquearUsuario.bind(null, targetId, targetUsername)}>
              <BotonEnvio className={PILDORA_SERIA}>Sí, bloquear</BotonEnvio>
            </form>
            <button type="button" onClick={() => setPaso({ tipo: "botones" })} className={PILDORA}>
              No, gracias
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function Confirmacion({
  texto,
  etiqueta,
  accion,
  onCancelar,
}: {
  texto: string;
  etiqueta: string;
  accion: () => void;
  onCancelar: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-gray-100 p-3">
      <p className="text-sm text-gray-700">{texto}</p>
      <div className="flex gap-2">
        <form action={accion}>
          <BotonEnvio className={PILDORA_SERIA}>{etiqueta}</BotonEnvio>
        </form>
        <button type="button" onClick={onCancelar} className={PILDORA}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
