"use client";

import { useEffect, useState } from "react";
import { PULSABLE } from "@/components/botones";
import {
  activarPush,
  desactivarPush,
  estadoPush,
  type EstadoPush,
} from "@/lib/push-cliente";

// El interruptor de los avisos en el móvil (21-12-2026).
//
// Va en Mi cuenta y no en un banner: a diferencia de "instalar", esto no hay
// que vendérselo a nadie en la portada. Quien quiera que le suene el móvil
// vendrá a buscarlo, y quien no, no tiene por qué tropezarse con una petición
// de permiso — que además, si se contesta que no, NO SE PUEDE VOLVER A PEDIR
// desde la web: hay que ir a los ajustes del navegador. Por eso el permiso se
// pide dentro del gesto de pulsar el botón y no al cargar la pantalla.
//
// ES POR NAVEGADOR, NO POR CUENTA, y el texto lo dice: el móvil y el portátil
// son dos suscripciones distintas, y activar en uno no activa el otro.

const TEXTO: Record<EstadoPush, { titulo: string; cuerpo: string }> = {
  activo: {
    titulo: "Avisos activados en este dispositivo",
    cuerpo:
      "Te avisaremos de los mensajes, los comentarios y las solicitudes de contacto. El aviso dice quién y dónde, nunca lo que te han escrito.",
  },
  inactivo: {
    titulo: "Avisos en este dispositivo",
    cuerpo:
      "Que te suene el móvil cuando alguien te escriba, comente en tus libros o te pida ser tu contacto. El aviso no enseña el texto: para leerlo hay que abrir Libbook.",
  },
  denegado: {
    titulo: "Avisos bloqueados",
    cuerpo:
      "Dijiste que no a las notificaciones y eso no se puede deshacer desde aquí. Hay que volver a permitirlas en los ajustes del navegador, en los permisos de este sitio.",
  },
  "no-soportado": {
    titulo: "Avisos no disponibles aquí",
    cuerpo:
      "Este navegador no puede recibirlos. En iPhone y iPad solo llegan si antes añades Libbook a la pantalla de inicio, con el botón de Compartir.",
  },
};

export function AvisosPush() {
  // `null` mientras no se sabe: el estado se lee del navegador y en el
  // servidor no existe, así que pintar algo antes daría un parpadeo con el
  // texto equivocado.
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    estadoPush()
      .then(setEstado)
      .catch(() => setEstado("no-soportado"));
  }, []);

  if (estado === null) return null;

  const texto = TEXTO[estado];
  const sePuede = estado === "activo" || estado === "inactivo";

  async function cambiar() {
    setTrabajando(true);
    setError(null);
    try {
      setEstado(estado === "activo" ? await desactivarPush() : await activarPush());
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se ha podido cambiar");
    } finally {
      setTrabajando(false);
    }
  }

  return (
    <section className="flex flex-col gap-2 border-t border-gray-100 pt-6">
      <h2 className="text-lg font-medium text-[#2B2440]">{texto.titulo}</h2>
      <p className="text-sm text-gray-600">{texto.cuerpo}</p>

      {sePuede && (
        <button
          type="button"
          onClick={cambiar}
          disabled={trabajando}
          className={`${PULSABLE} mt-1 w-fit rounded-full border border-[#DAD2F8] px-4 py-2 text-sm font-semibold text-[#5B3FE0] hover:bg-[#EDE7FB] disabled:opacity-60`}
        >
          {trabajando
            ? "Un momento…"
            : estado === "activo"
              ? "Desactivar los avisos aquí"
              : "Activar los avisos aquí"}
        </button>
      )}

      {error && <p className="text-sm text-red-700">{error}</p>}
    </section>
  );
}
