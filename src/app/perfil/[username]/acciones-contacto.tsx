"use client";

import { useActionState, useState } from "react";
import { BotonEnvio } from "@/components/boton-accion";
import {
  bloquearUsuario,
  eliminarContacto,
  reportarUsuario,
} from "@/lib/contactos-actions";

// Las tres acciones serias de un perfil ajeno, juntas y con confirmación
// (17-12-2026). Antes estaban sueltas entre los botones de contacto y las
// dos destructivas se ejecutaban al primer clic: eliminar un contacto borra
// un vínculo que la otra persona tiene que volver a aceptar, y bloquear
// esconde su perfil (§4.7). Desde el 19-12-2026 bloquear ya NO borra además
// el contacto: al desbloquear se recupera, así que de las dos la única
// irreversible es "Eliminar contacto", y el texto de cada confirmación lo
// dice. Ninguna de las dos avisa a nadie,
// así que un clic de más no se nota hasta que se busca a esa persona y no
// está — que es exactamente lo que pasó el 16-12-2026.
//
// Se puede bloquear y reportar A CUALQUIERA, no solo a un contacto
// (17-12-2026). La base ya lo permitía —`blocks_insert` y `reports_insert`
// solo exigen que el actor sea `auth.uid()`—, pero la interfaz solo ofrecía
// estos botones en la rama del perfil visible, así que a un desconocido que
// molestara no se le podía hacer nada. No toca autorización: ninguna política
// cambia y la matriz pgTAP sigue igual.

type Paso =
  | { tipo: "botones" }
  | { tipo: "confirmar"; accion: "eliminar" | "bloquear" }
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
  esContacto,
}: {
  targetId: string;
  targetUsername: string;
  // Solo cambia si se ofrece "Eliminar contacto": bloquear y reportar valen
  // para cualquiera.
  esContacto: boolean;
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

  const titulo = esContacto ? "Contacto" : "Este perfil";

  return (
    <section className="flex flex-col gap-2 border-t border-gray-100 pt-4">
      <h2 className="text-sm font-medium text-gray-700">{titulo}</h2>

      {paso.tipo === "botones" && (
        <div className="flex flex-wrap gap-2">
          {esContacto && (
            <button
              type="button"
              onClick={() => setPaso({ tipo: "confirmar", accion: "eliminar" })}
              className={PILDORA}
            >
              Eliminar contacto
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
            paso.accion === "eliminar"
              ? `¿Eliminar a @${targetUsername} de tus contactos? Dejaréis de ver vuestras bibliotecas, y para volver atrás tendrá que aceptar una solicitud nueva.`
              : `¿Bloquear a @${targetUsername}? No veréis nada el uno del otro mientras dure. Al desbloquear seguiréis siendo contactos, y puedes hacerlo desde Contactos.`
          }
          etiqueta={paso.accion === "eliminar" ? "Sí, eliminar" : "Sí, bloquear"}
          accion={
            paso.accion === "eliminar"
              ? eliminarContacto.bind(null, targetId, targetUsername, null)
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
