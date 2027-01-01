"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { PULSABLE } from "@/components/botones";
import { IconoCompartirIOS, IconoCopiar, IconoInstalar } from "@/components/iconos";
import {
  BannerPromo,
  BOTON_BANNER,
  BOTON_BANNER_SECUNDARIO,
  TextoBanner,
} from "@/components/banner-promo";
import { useBannerAperturaVisible } from "@/components/banner-apertura";

// Instalar Libbook en la pantalla de inicio.
//
// El valor está en CLAUDE.md §8 y §12: la beta mide retención a 1 semana y a
// 1 mes, y un enlace que llegó por WhatsApp se pierde en el historial mientras
// que un icono se vuelve a tocar. El manifest ya estaba; lo que faltaba era
// ofrecerlo, porque nadie busca "instalar" en el menú de su navegador.
//
// Hay CUATRO situaciones distintas y cada una necesita otra cosa, así que no
// vale un botón único:
//
//  · `prompt`   Chrome/Edge/Android han disparado `beforeinstallprompt`. Es el
//               único caso en que se instala de un toque, y para que ocurra
//               hace falta el service worker de `public/sw.js`: ver su
//               cabecera, que explica por qué existe y por qué no cachea nada.
//  · `ios`      **Safari** de iPhone o iPad. **No existe ninguna API**: ni la
//               de Chrome ni ninguna otra, en ninguna versión. Lo único que se
//               puede hacer es decir dónde está el botón de Compartir.
//  · `ios-otro` Chrome, Firefox o Edge **en iOS** (01-01-2027). Hasta hoy
//               caían en `ios` y se les decía «toca Compartir y Añadir a
//               pantalla de inicio», y eso es un consejo equivocado: ahí ese
//               gesto crea **un marcador, no la app**, así que no abre a
//               pantalla completa y —lo que importa— **las push no llegan
//               nunca**, porque WebKit solo expone la Push API a una web app
//               añadida desde Safari. A estos hay que decirles que abran el
//               enlace en Safari.
//  · `dentro`   El navegador que va dentro de otra app (WhatsApp, Instagram…).
//               Ahí no se puede instalar nada, y es justo donde aterriza quien
//               llega por una invitación. Por eso no se le enseña un botón que
//               no funcionaría, sino la salida: copiar el enlace y abrirlo en
//               su navegador de verdad.
//  · `menu`     El resto. Se puede instalar, pero desde el menú del navegador:
//               Chrome quitó el requisito del service worker para esa vía
//               (108 en móvil, 112 en escritorio).
//
// El estado de `beforeinstallprompt` se guarda FUERA de React, en el módulo, y
// lo escucha `SoporteInstalacion`, que va en el layout raíz. El motivo es que
// el evento puede saltar en cualquier pantalla —típicamente en /registro, al
// poco de llegar— y, si solo lo escuchara el banner de Inicio, se perdería por
// el camino y el botón de un toque no aparecería nunca.

type EventoInstalar = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type Situacion = "cargando" | "instalada" | "ios" | "ios-otro" | "dentro" | "menu";

type Estado = {
  evento: EventoInstalar | null;
  instalada: boolean;
  situacion: Situacion;
  oculto: boolean;
};

const INICIAL: Estado = {
  evento: null,
  instalada: false,
  situacion: "cargando",
  oculto: false,
};

let actual: Estado = INICIAL;
let registrado = false;
const oyentes = new Set<() => void>();

function avisar() {
  for (const oyente of oyentes) oyente();
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

// El estado se lee con `useSyncExternalStore` y no con un `useEffect` que
// llame a `setState`: lo que hay que mirar (la UA, el modo de pantalla,
// localStorage) vive fuera de React y no cambia solo. La primera lectura, ya
// en el navegador, es la que rellena lo que en el servidor no se podía saber;
// de ahí en adelante devuelve siempre el mismo objeto, que es lo que exige
// esta API para no repintar en bucle.
function leer(): Estado {
  if (actual.situacion === "cargando") {
    actual = { ...actual, situacion: situacionDelNavegador(), oculto: estaOculto() };
  }
  return actual;
}

function leerEnElServidor(): Estado {
  return INICIAL;
}

function cambiar(parcial: Partial<Estado>) {
  actual = { ...leer(), ...parcial };
  avisar();
}

/**
 * Escucha el evento de instalación y registra el service worker. No pinta
 * nada: va en el layout raíz para estar vivo en todas las pantallas.
 */
export function SoporteInstalacion() {
  useEffect(() => {
    const alOfrecer = (e: Event) => {
      // Sin esto, Chrome enseña su propia barrita cuando le parece. Preferimos
      // elegir el momento: la nuestra sale en Inicio y solo cuando ya hay algo
      // dentro de la app que merezca volver.
      e.preventDefault();
      cambiar({ evento: e as EventoInstalar });
    };
    const alInstalar = () => {
      cambiar({ instalada: true, evento: null });
    };

    window.addEventListener("beforeinstallprompt", alOfrecer);
    window.addEventListener("appinstalled", alInstalar);

    if (!registrado && "serviceWorker" in navigator) {
      registrado = true;
      // Si falla no pasa nada: se pierde el botón de un toque, no la app.
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", alOfrecer);
      window.removeEventListener("appinstalled", alInstalar);
    };
  }, []);

  return null;
}

function situacionDelNavegador(): Situacion {
  const navegador = window.navigator as Navigator & { standalone?: boolean };
  if (
    window.matchMedia("(display-mode: standalone)").matches ||
    navegador.standalone === true
  ) {
    return "instalada";
  }

  const ua = navegador.userAgent;
  // iPadOS 13+ se anuncia como un Mac: se distingue porque el Mac no tiene
  // pantalla táctil.
  const esIOS =
    /iPhone|iPod|iPad/.test(ua) ||
    (/Macintosh/.test(ua) && navegador.maxTouchPoints > 1);

  if (esIOS) {
    // Chrome, Firefox, Edge y Opera de iOS se identifican ellos mismos. Son
    // navegadores de verdad —no un WebView incrustado— pero NO pueden
    // instalar la app: el «Añadir a pantalla de inicio» de ahí crea un
    // marcador. Van a su propia rama para poder decirles la verdad.
    if (/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)) return "ios-otro";
    // Dentro de otra app, WebKit no pone el token "Safari/".
    return /Safari\//.test(ua) ? "ios" : "dentro";
  }

  // Android: el WebView incrustado en otra app lleva "; wv" en su UA. Las
  // demás son apps que se identifican a sí mismas.
  if (/;\s*wv\)/.test(ua) || /FBAN|FBAV|FB_IAB|Instagram|Line\/|LinkedInApp/.test(ua)) {
    return "dentro";
  }

  return "menu";
}

const CLAVE_OCULTO = "libbook_instalar_oculto";
const DIAS_OCULTO = 30;

function estaOculto() {
  try {
    const guardadoEn = Number(window.localStorage.getItem(CLAVE_OCULTO));
    if (!guardadoEn) return false;
    return Date.now() - guardadoEn < DIAS_OCULTO * 24 * 60 * 60 * 1000;
  } catch {
    // Safari en navegación privada lanza al tocar localStorage.
    return false;
  }
}

function recordarOculto() {
  try {
    window.localStorage.setItem(CLAVE_OCULTO, String(Date.now()));
  } catch {
    // Sin memoria, el banner volverá a salir. Es el mal menor.
  }
}

const BOTON_INSTALAR =
  "inline-flex items-center justify-center gap-[6px] rounded-full bg-[#5B3FE0] px-[14px] py-[7px] text-[12px] font-semibold text-white hover:bg-[#4B32C4]";

const BOTON_COPIAR =
  "inline-flex items-center justify-center gap-[6px] rounded-full border border-[#DAD2F8] bg-white px-[14px] py-[7px] text-[12px] font-semibold text-[#5B3FE0] hover:bg-[#EDE7FB]";

// El mismo contenido se lee en dos sitios con dos tipografías: el banner de
// Inicio (melocotón, texto pequeño) y la entrada de Mi cuenta (sobre blanco,
// texto normal). Va declarado aquí fuera, no dentro del componente: uno creado
// durante el render es un componente distinto en cada pintada.
function Texto({ banner, children }: { banner: boolean; children: ReactNode }) {
  if (banner) return <TextoBanner>{children}</TextoBanner>;
  return <p className="text-[13px] leading-[18px] text-[#555064]">{children}</p>;
}

// Qué se puede ofrecer y si merece salir en Inicio. Va fuera del componente
// porque lo necesitan dos: el propio banner y `useBannerInstalarVisible`, que
// usa el banner de invitar para no salir los dos a la vez.
function decidir({ evento, instalada, situacion, oculto }: Estado) {
  const estado: Situacion = instalada ? "instalada" : situacion;

  // De un toque solo cuando Chrome ha ofrecido el evento. Ojo: ahí el estado
  // leído de la UA es `menu`, porque Chrome de Android no es ni iOS ni un
  // navegador incrustado; el evento manda sobre esa lectura.
  const puedeDeUnToque =
    evento !== null && estado !== "instalada" && estado !== "dentro";

  // En Inicio solo se asoma cuando hay algo accionable que decir. En un
  // escritorio sin evento no sale: ahí la entrada está en Mi cuenta y no
  // merece robarle sitio a la portada.
  const vale =
    puedeDeUnToque ||
    estado === "ios" ||
    estado === "ios-otro" ||
    estado === "dentro";

  return {
    estado,
    puedeDeUnToque,
    saleEnInicio: estado !== "cargando" && estado !== "instalada" && !oculto && vale,
  };
}

/**
 * ¿Está el banner de instalar ocupando su sitio en Inicio? Lo pregunta el
 * banner de invitar, que cede el paso: dos banners seguidos bajo el saludo
 * son una pared de avisos, y la retención manda sobre el crecimiento en la
 * fase 2 (CLAUDE.md §8).
 */
export function useBannerInstalarVisible(): boolean {
  return decidir(useSyncExternalStore(suscribir, leer, leerEnElServidor)).saleEnInicio;
}

/**
 * Lo que el modal de "Lleva Libbook contigo" necesita saber y hacer
 * (01-01-2027), para no duplicar ni la detección de plataforma ni el manejo
 * del evento de Chrome. Es el MISMO store de módulo que usa el banner, así
 * que instalar desde cualquiera de los dos actualiza a los dos.
 *
 * `instalar()` devuelve si el usuario aceptó, que el banner no necesitaba
 * —allí basta con ocultarse— pero el modal sí: al aceptar tiene que pasar a
 * ofrecer los avisos, que es el paso siguiente.
 */
export function useInstalacion() {
  const estado = useSyncExternalStore(suscribir, leer, leerEnElServidor);
  const { estado: situacion, puedeDeUnToque } = decidir(estado);

  async function instalar(): Promise<boolean> {
    const evento = estado.evento;
    if (!evento) return false;
    await evento.prompt();
    const { outcome } = await evento.userChoice;
    // El evento solo sirve una vez; Chrome mandará otro si hace falta.
    cambiar({ evento: null });
    return outcome === "accepted";
  }

  return { situacion, puedeDeUnToque, instalar };
}

/**
 * @param modo `banner` es la invitación de Inicio, que se puede descartar;
 * `ajustes` es la entrada permanente de Perfil → Mi cuenta, que no se oculta
 * nunca porque es donde se va a buscarla a propósito.
 */
export function InstalarApp({ modo }: { modo: "banner" | "ajustes" }) {
  // En el servidor no se sabe nada de esto, así que la primera pintada es
  // siempre vacía y el navegador decide después. No hay salto: el banner cae
  // debajo del saludo, nunca encima.
  const { evento, instalada, situacion, oculto } = useSyncExternalStore(
    suscribir,
    leer,
    leerEnElServidor
  );
  const [copiado, setCopiado] = useState(false);
  // Cede el paso al aviso de la apertura (31-12-2026): es una noticia sobre
  // la privacidad de quien mira, va delante y caduca sola. Igual que el de
  // invitar cede ante este.
  const hayApertura = useBannerAperturaVisible();

  const { estado, puedeDeUnToque, saleEnInicio } = decidir({
    evento,
    instalada,
    situacion,
    oculto,
  });

  if (estado === "cargando") return null;
  if (modo === "banner" && (hayApertura || !saleEnInicio)) return null;

  async function instalar() {
    if (!evento) return;
    await evento.prompt();
    const { outcome } = await evento.userChoice;
    // El evento solo sirve una vez; Chrome mandará otro si hace falta.
    cambiar({ evento: null });
    if (outcome === "dismissed") {
      recordarOculto();
      cambiar({ oculto: true });
    }
  }

  async function copiarEnlace() {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  }

  function descartar() {
    recordarOculto();
    cambiar({ oculto: true });
  }

  // El mismo contenido se pinta en dos sitios con dos tipografías: el banner
  // de Inicio (melocotón, texto pequeño) y la entrada de Mi cuenta (sobre
  // blanco, texto normal). Lo que cambia es la envoltura, no las frases.
  const esBanner = modo === "banner";
  const claseBoton = esBanner ? BOTON_BANNER : BOTON_INSTALAR;
  const claseSecundario = esBanner ? BOTON_BANNER_SECUNDARIO : BOTON_COPIAR;

  const cuerpo = (
    <>
      {estado === "instalada" && (
        <p className="text-[13px] leading-[18px] text-[#6B7280]">
          Ya la tienes instalada en este aparato.
        </p>
      )}

      {puedeDeUnToque && (
        <>
          <Texto banner={esBanner}>
            Añádela a tu pantalla de inicio y tenla siempre a un toque, como
            cualquier otra app.
          </Texto>
          <button
            type="button"
            onClick={instalar}
            className={`${PULSABLE} ${claseBoton} self-start`}
          >
            <IconoInstalar className="h-[15px] w-[15px]" />
            Instalar Libbook
          </button>
        </>
      )}

      {estado === "ios" && !puedeDeUnToque && (
        <Texto banner={esBanner}>
          En Safari, toca{" "}
          {/* El icono va dentro del texto, no en una fila aparte: en una fila
              la frase se partía justo detrás de él. */}
          <IconoCompartirIOS className="inline-block h-[15px] w-[15px] align-text-bottom text-[#5B3FE0]" />
          <span className="sr-only">Compartir</span> y elige «Añadir a pantalla
          de inicio».
        </Texto>
      )}

      {estado === "ios-otro" && (
        <>
          <Texto banner={esBanner}>
            En este navegador, «Añadir a pantalla de inicio» solo crea un
            acceso directo. Para tenerla como una app —y que puedan llegarte
            los avisos— copia el enlace y ábrelo en Safari.
          </Texto>
          <button
            type="button"
            onClick={copiarEnlace}
            className={`${PULSABLE} ${claseSecundario} self-start`}
          >
            <IconoCopiar className="h-[14px] w-[14px]" />
            {copiado ? "Enlace copiado" : "Copiar enlace"}
          </button>
        </>
      )}

      {estado === "dentro" && (
        <>
          <Texto banner={esBanner}>
            Estás viendo Libbook dentro de otra app, y desde aquí no se puede
            instalar. Copia el enlace y ábrelo en Chrome o en Safari.
          </Texto>
          <button
            type="button"
            onClick={copiarEnlace}
            className={`${PULSABLE} ${claseSecundario} self-start`}
          >
            <IconoCopiar className="h-[14px] w-[14px]" />
            {copiado ? "Enlace copiado" : "Copiar enlace"}
          </button>
        </>
      )}

      {estado === "menu" && !puedeDeUnToque && (
        <Texto banner={esBanner}>
          Abre el menú de tu navegador y elige «Instalar app» o «Añadir a la
          pantalla de inicio».
        </Texto>
      )}
    </>
  );

  if (modo === "ajustes") {
    return (
      <section className="flex flex-col gap-2 border-t border-gray-100 pt-6">
        <h2 className="text-lg font-medium text-[#2B2440]">Descárgate Libbook.</h2>
        {cuerpo}
      </section>
    );
  }

  return (
    <BannerPromo
      titulo={
        estado === "dentro"
          ? "Ábrelo en tu navegador"
          : estado === "ios-otro"
            ? "Ábrelo en Safari"
            : "Tenla a mano"
      }
      imagen={{ src: "/img/banner-instalar.webp", alt: "", ancho: 720, alto: 604 }}
      icono={<IconoInstalar className="h-[15px] w-[15px]" />}
      onDescartar={descartar}
    >
      {cuerpo}
    </BannerPromo>
  );
}
