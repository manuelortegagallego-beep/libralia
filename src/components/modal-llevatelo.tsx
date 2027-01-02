"use client";

import { Suspense, use, useContext, useEffect, useRef, useState } from "react";
import { PULSABLE } from "@/components/botones";
import { IconoCampana, IconoCompartirIOS, IconoMovil } from "@/components/iconos";
import { CerrarModal } from "@/components/cerrar-modal";
import { ContextoPerfil } from "@/components/cara-perfil";
import { useInstalacion } from "@/components/instalar-app";
import { activarPush, estadoPush, type EstadoPush } from "@/lib/push-cliente";
import {
  contarInteraccion,
  estaOculto,
  recordarOculto,
  recordarVistoEnLaSesion,
} from "@/lib/llevatelo";

// "Lleva Libbook contigo" (01-01-2027): el modal que ofrece instalar la app y
// activar los avisos.
//
// POR QUÉ UN MODAL, cuando §12 dice que los banners se leen de paso y un modal
// se interpone. Porque aquí las dos cosas que ofrece **son acciones de un
// toque**, que es justo para lo que §12 reserva los modales, y porque el
// banner de instalar lleva desde el 18-12-2026 en Inicio sin que la beta lo
// use: se lee de paso, sí, y también se ignora de paso. El de avisos ni
// siquiera tiene banner, vive en Mi cuenta y hay que ir a buscarlo.
//
// NO DUPLICA NADA. La detección de plataforma y el evento de Chrome salen de
// `useInstalacion` (el mismo store de módulo que el banner), y los avisos, de
// `push-cliente.ts` tal cual. Este fichero decide QUÉ se ofrece y CUÁNDO, no
// cómo se hace ninguna de las dos cosas.
//
// SOLO CON SESIÓN, y es una decisión, no un descuido: desde el 01-01-2027 la
// ficha de un libro y un perfil público se abren SIN cuenta (§4.24), y ahí
// este modal competiría con "Crear cuenta", que es lo que esas pantallas
// quieren. Además instalar un icono que abre una app vacía no retiene a nadie
// (§12, el banner de instalar espera a que haya algo dentro).

export function ModalLlevatelo() {
  // Sin la promesa del perfil no se sabe si hay sesión: el fallback del
  // Suspense es `null`, así que mientras tanto no se pinta nada. No añade
  // ningún viaje — es la misma promesa que el layout ya pide para la cara.
  return (
    <Suspense fallback={null}>
      <ConSesion />
    </Suspense>
  );
}

function ConSesion() {
  const promesa = useContext(ContextoPerfil);
  const perfil = promesa ? use(promesa) : null;
  if (!perfil) return null;
  return <Modal />;
}

type Paso = "oferta" | "instalando" | "avisos-ok";

function Modal() {
  const { situacion, puedeDeUnToque, instalar } = useInstalacion();
  const [push, setPush] = useState<EstadoPush | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [paso, setPaso] = useState<Paso>("oferta");
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogo = useRef<HTMLDialogElement>(null);

  // El estado de los avisos se lee del navegador, nunca se adivina. Si no se
  // puede leer, se trata como "no-soportado": lo peor sería ofrecer un botón
  // que al pulsarlo no hace nada.
  useEffect(() => {
    estadoPush()
      .then(setPush)
      .catch(() => setPush("no-soportado"));
  }, []);

  // Qué queda por hacer. Se calcula del navegador en cada visita y NO se
  // persiste: el estado real es el único que no miente — alguien puede
  // desinstalar la app o revocar el permiso desde los ajustes del sistema, y
  // una marca guardada seguiría diciendo que ya está hecho.
  const yaInstalada = situacion === "instalada";
  const faltaInstalar = !yaInstalada && situacion !== "cargando";

  // EN IOS LOS AVISOS NO SE OFRECEN HASTA QUE LA APP ESTÉ PUESTA, y esto se
  // comprueba aquí a propósito aunque hoy sea redundante. WebKit solo expone
  // la Push API a una web app añadida desde Safari, así que en un iPhone sin
  // instalar `soportaPush()` ya devuelve false y `estadoPush` da
  // "no-soportado": el botón no saldría igualmente.
  //
  // Pero eso es una dependencia IMPLÍCITA de un detalle de otro navegador, y
  // si Apple expusiera mañana `PushManager` fuera de standalone —o si alguien
  // prueba con una UA fingida, que es justo lo que hace smoke64— se ofrecería
  // un botón que al pulsarlo no puede funcionar. La regla se escribe donde se
  // decide.
  const enIOS = situacion === "ios" || situacion === "ios-otro";
  const faltanAvisos = push === "inactivo" && !enIOS;
  const nadaQueOfrecer = !faltaInstalar && !faltanAvisos;

  // El temporizador. Arranca una vez y solo si hay algo que ofrecer y no
  // toca callarse.
  useEffect(() => {
    if (push === null || situacion === "cargando") return;
    if (nadaQueOfrecer || estaOculto()) return;
    return contarInteraccion(() => {
      recordarVistoEnLaSesion();
      setAbierto(true);
    });
  }, [push, situacion, nadaQueOfrecer]);

  // <dialog> en modo modal: trae gratis el foco atrapado, el cierre con Esc y
  // el fondo inerte. Es el mismo patrón que `invitar-amigo.tsx`.
  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    if (abierto && !el.open) el.showModal();
    if (!abierto && el.open) el.close();
  }, [abierto]);

  // Cerrarlo al desmontar, por lo de siempre (§12, 29-12-2026): un <dialog>
  // que se va abierto se queda en el top layer y su `::backdrop` deja inerte
  // la pantalla de destino.
  useEffect(() => {
    const el = dialogo.current;
    return () => {
      if (el?.open) el.close();
    };
  }, []);

  if (!abierto) return null;

  // Cerrar sin elegir cuenta como "ahora no": no es decir que nunca, así que
  // se guardan los catorce días y no se insiste más.
  //
  // Llegan aquí la ×, el enlace de abajo y **Escape**, que un <dialog> modal
  // entrega como `cancel`. EL CLIC FUERA NO CIERRA, y es deliberado: un
  // <dialog> nativo no lo hace por su cuenta y **ninguno de los tres de
  // Libbook lo añade** (§12). Hacerlo solo aquí sería que el mismo gesto
  // hiciera cosas distintas según el modal.
  function cerrar() {
    recordarOculto();
    setAbierto(false);
  }

  async function alInstalar() {
    setError(null);
    setTrabajando(true);
    try {
      const aceptado = await instalar();
      // Aceptar no cierra el modal: el paso siguiente son los avisos, y ese
      // es justo el momento en que tienen sentido. Si dice que no, se queda
      // la oferta como estaba — no se insiste ni se cierra por él.
      if (aceptado) setPaso("instalando");
    } finally {
      setTrabajando(false);
    }
  }

  async function alActivarAvisos() {
    setError(null);
    setTrabajando(true);
    try {
      // El permiso se pide AQUÍ, dentro del gesto de pulsar. Nunca al abrir
      // el modal ni al cargar la página: una petición con la que se tropieza
      // se contesta que no sin leer, y un "no" no se deshace desde la web.
      const estado = await activarPush();
      setPush(estado);
      if (estado === "activo") setPaso("avisos-ok");
      if (estado === "denegado") {
        setError(
          "Has dicho que no. Para cambiarlo hay que volver a permitirlas en los ajustes del navegador."
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se han podido activar.");
    } finally {
      setTrabajando(false);
    }
  }

  return (
    <dialog
      ref={dialogo}
      onCancel={cerrar}
      aria-labelledby="llevatelo-titulo"
      // `m-auto` NO es decorativo: el navegador centra un modal combinando
      // `inset: 0` con `margin: auto`, y Preflight de Tailwind pone
      // `margin: 0` a TODO, lo que mata ese centrado. Ya pasó con el modal de
      // compartir un libro (§12, 27-12-2026). `max-h` + scroll porque el
      // contenido crece con las instrucciones de iOS.
      className="m-auto max-h-[88dvh] w-[calc(100%-44px)] max-w-[360px] overflow-y-auto rounded-[22px] p-0 backdrop:bg-black/40"
    >
      <div className="relative flex flex-col gap-[18px] bg-white px-[22px] pb-[20px] pt-[24px]">
        <CerrarModal onCerrar={cerrar} />

        {paso === "avisos-ok" ? (
          <Hecho onCerrar={() => setAbierto(false)} />
        ) : (
          <>
            <div className="flex flex-col gap-[5px] pr-[28px]">
              <h2
                id="llevatelo-titulo"
                className="text-[21px] font-bold leading-[27px] tracking-[-0.4px] text-[#2B2440]"
              >
                Lleva Libbook contigo
              </h2>
              <p className="text-[13px] leading-[18px] text-[#6B7280]">
                Tu espacio de lectura, siempre a mano.
              </p>
            </div>

            {/* Solo lo que falta. Quien ya la tiene instalada no vuelve a ver
                el bloque de instalar, y quien ya tiene los avisos no ve el
                suyo: el modal se encoge en vez de repetir lo hecho. */}
            {faltaInstalar && (
              <Bloque
                icono={<IconoMovil className="h-[17px] w-[17px]" />}
                titulo="Acceso directo en tu móvil"
                texto="Abre Libbook desde tu pantalla de inicio, como cualquier otra aplicación."
              />
            )}

            {faltanAvisos && (
              <Bloque
                icono={<IconoCampana className="h-[17px] w-[17px]" />}
                titulo="No te pierdas nada"
                // EL TEXTO DICE LA VERDAD, que no es la del diseño de
                // referencia: las push son de CUATRO cosas y solo cuatro
                // (§4.15) — mensajes, los dos tipos de comentario y quien
                // pida seguirte. Un seguidor nuevo NO suena, ni las
                // reacciones, ni "se ha apuntado tu libro": eso se encuentra
                // al abrir, por decisión expresa, y el caso 142 de la suite
                // salta si alguien amplía esa lista. Prometer aquí "avisos de
                // nuevos seguidores" sería prometer algo que no llega.
                texto="Que te suene el móvil cuando alguien te escriba, comente en tus libros o te pida seguirte."
              />
            )}

            <Acciones
              situacion={situacion}
              puedeDeUnToque={puedeDeUnToque}
              faltaInstalar={faltaInstalar}
              faltanAvisos={faltanAvisos}
              paso={paso}
              trabajando={trabajando}
              onInstalar={alInstalar}
              onAvisos={alActivarAvisos}
            />

            {error && (
              <p role="alert" className="text-[12px] leading-[16px] text-red-700">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={cerrar}
              className="self-center text-[12px] font-semibold leading-[16px] text-[#6B7280] hover:underline"
            >
              Ahora no, gracias
            </button>

            <p className="text-center text-[11px] leading-[15px] text-[#9CA3AF]">
              Tú decides cuándo recibir notificaciones. Puedes cambiarlo cuando
              quieras.
            </p>
          </>
        )}
      </div>
    </dialog>
  );
}

function Bloque({
  icono,
  titulo,
  texto,
}: {
  icono: React.ReactNode;
  titulo: string;
  texto: string;
}) {
  return (
    <div className="flex items-start gap-[11px]">
      <span className="mt-[1px] flex h-[34px] w-[34px] flex-none items-center justify-center rounded-full bg-[#EDE7FB] text-[#5B3FE0]">
        {icono}
      </span>
      <div className="flex min-w-0 flex-col gap-[2px]">
        <p className="text-[13px] font-bold leading-[17px] text-[#2B2440]">{titulo}</p>
        <p className="text-[12px] leading-[17px] text-[#555064]">{texto}</p>
      </div>
    </div>
  );
}

const BOTON_PRINCIPAL =
  "flex w-full items-center justify-center rounded-full bg-[#5B3FE0] px-4 py-[11px] text-[13px] font-semibold leading-[17px] text-white hover:bg-[#4B32C4] disabled:opacity-60";

// GRIS, NO CONTORNO LILA (02-01-2027, decisión del titular). De las dos
// cosas que ofrece este modal, la que importa es añadir la app a la pantalla
// de inicio: sin ella, en iPhone los avisos no llegan siquiera. Con los dos
// botones en la familia del morado competían, y el que se llevaba la vista
// no siempre era el primero. Es el mismo gris de "Siguiendo" (§12): el botón
// que está ahí pero no es el que se espera que pulses.
const BOTON_SECUNDARIO =
  "flex w-full items-center justify-center rounded-full border border-[#F3F4F6] bg-[#FAFAFA] px-4 py-[11px] text-[13px] font-semibold leading-[17px] text-[#6B7280] hover:bg-[#F3F4F6] disabled:opacity-60";

// Qué botones caben según dónde esté la persona. Es la parte que de verdad
// cambia de un aparato a otro, y por eso está en una función propia en vez de
// enredada entre el texto.
function Acciones({
  situacion,
  puedeDeUnToque,
  faltaInstalar,
  faltanAvisos,
  paso,
  trabajando,
  onInstalar,
  onAvisos,
}: {
  situacion: string;
  puedeDeUnToque: boolean;
  faltaInstalar: boolean;
  faltanAvisos: boolean;
  paso: Paso;
  trabajando: boolean;
  onInstalar: () => void;
  onAvisos: () => void;
}) {
  return (
    <div className="flex flex-col gap-[9px]">
      {/* ANDROID Y ESCRITORIO COMPATIBLE: de un toque, con el evento que
          Chrome ya guardó. */}
      {faltaInstalar && puedeDeUnToque && (
        <button
          type="button"
          onClick={onInstalar}
          disabled={trabajando}
          className={`${PULSABLE} ${BOTON_PRINCIPAL}`}
        >
          {trabajando ? "Un momento…" : "Añadir Libbook a mi móvil"}
        </button>
      )}

      {/* IPHONE Y IPAD EN SAFARI: no existe ninguna API, en ninguna versión.
          Lo único honesto son los tres pasos. */}
      {faltaInstalar && !puedeDeUnToque && situacion === "ios" && <PasosIOS />}

      {/* IPHONE EN CHROME, FIREFOX O EDGE: ahí "Añadir a pantalla de inicio"
          crea un marcador, no la app, y las push no llegarían nunca. Se dice,
          en vez de darle instrucciones de Safari que no le valen. */}
      {faltaInstalar && situacion === "ios-otro" && (
        <Nota destacada>
          Estás en otro navegador. Abre este mismo enlace en <b>Safari</b> para
          poder añadirla de verdad: desde aquí solo se crea un acceso directo.
        </Nota>
      )}

      {/* NAVEGADOR DENTRO DE OTRA APP (Instagram, WhatsApp, Facebook): no se
          puede instalar nada, y es justo donde aterriza quien llega por una
          invitación. */}
      {faltaInstalar && situacion === "dentro" && (
        <Nota destacada>
          Estás viendo Libbook dentro de otra aplicación. Abre el enlace en
          Chrome o en Safari para poder añadirla.
        </Nota>
      )}

      {/* ESCRITORIO SIN EVENTO: se puede, pero por el menú del navegador. */}
      {faltaInstalar && !puedeDeUnToque && situacion === "menu" && (
        <Nota destacada>
          Abre el menú de tu navegador y elige «Instalar app» o «Añadir a la
          pantalla de inicio».
        </Nota>
      )}

      {faltanAvisos && (
        <button
          type="button"
          onClick={onAvisos}
          disabled={trabajando}
          // SIEMPRE el secundario mientras quede algo que instalar, y no
          // solo cuando el botón de instalar sea de un toque: en iPhone lo
          // que se pinta arriba son los tres pasos de Safari, no un botón, y
          // si este saliera en morado se llevaría la vista justo donde el
          // orden importa —sin la app instalada, ahí no llega ningún aviso—.
          className={`${PULSABLE} ${
            faltaInstalar ? BOTON_SECUNDARIO : BOTON_PRINCIPAL
          }`}
        >
          {trabajando ? "Un momento…" : "Activar notificaciones"}
        </button>
      )}

      {paso === "instalando" && (
        <Nota>
          Ya la tienes. Ábrela desde tu pantalla de inicio cuando quieras
          {faltanAvisos ? ", y de paso activa los avisos aquí arriba." : "."}
        </Nota>
      )}
    </div>
  );
}

// `destacada` es el lila de acento de §12, y NO es decoracion (02-01-2027).
//
// CUANDO NO HAY BOTON DE UN TOQUE, ESTA NOTA *ES* LA ACCION PRINCIPAL: en
// escritorio sin evento, en iPhone y dentro de otra app, instalar no se puede
// disparar por codigo y lo unico que cabe es decir como se hace a mano. En
// gris quedaba indistinguible del pie de pagina, asi que el modal entero se
// leia sin una sola cosa destacada y sin saber que habia que hacer.
//
// El boton de avisos se queda en el gris secundario, que es la decision del
// 02-01-2027: sin la app instalada no llega ningun aviso, asi que el orden
// importa y el realce va en el primer paso.
function Nota({
  children,
  destacada = false,
}: {
  children: React.ReactNode;
  destacada?: boolean;
}) {
  return (
    <p
      className={`rounded-[14px] px-[12px] py-[10px] text-[12px] leading-[17px] ${
        destacada
          ? "border border-[#DAD2F8] bg-[#EDE7FB] font-medium text-[#2B2440]"
          : "bg-[#FAFAFA] text-[#555064]"
      }`}
    >
      {children}
    </p>
  );
}

// Los tres pasos de iOS. Van numerados porque SÍ son una secuencia, que es la
// única condición bajo la que §12 admite numerar algo.
function PasosIOS() {
  return (
    <ol className="flex flex-col gap-[7px] rounded-[14px] border border-[#DAD2F8] bg-[#EDE7FB] px-[12px] py-[11px]">
      <Paso n={1}>
        Toca{" "}
        <IconoCompartirIOS className="inline-block h-[14px] w-[14px] align-text-bottom text-[#5B3FE0]" />
        <span className="sr-only">Compartir</span> en la barra de Safari.
      </Paso>
      <Paso n={2}>Elige «Añadir a pantalla de inicio».</Paso>
      <Paso n={3}>Confirma con «Añadir».</Paso>
    </ol>
  );
}

function Paso({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-[9px] text-[12px] leading-[17px] text-[#555064]">
      <span className="flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full bg-[#EDE7FB] text-[10px] font-bold text-[#5B3FE0]">
        {n}
      </span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

function Hecho({ onCerrar }: { onCerrar: () => void }) {
  return (
    <div className="flex flex-col items-center gap-[12px] py-[6px] text-center">
      <span className="flex h-[44px] w-[44px] items-center justify-center rounded-full bg-[#EDE7FB] text-[#5B3FE0]">
        <IconoCampana className="h-[21px] w-[21px]" />
      </span>
      <h2
        id="llevatelo-titulo"
        className="text-[18px] font-bold leading-[23px] text-[#2B2440]"
      >
        Avisos activados
      </h2>
      <p className="text-[12px] leading-[17px] text-[#555064]">
        Te sonará este aparato. Puedes desactivarlos cuando quieras en Perfil →
        Mi cuenta.
      </p>
      <button
        type="button"
        onClick={onCerrar}
        className={`${PULSABLE} ${BOTON_PRINCIPAL} mt-[2px]`}
      >
        Entendido
      </button>
    </div>
  );
}
