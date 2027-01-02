// Iconos de línea tomados del diseño de Figma. Se guardan como trazos
// inline, no como archivos .svg, por dos motivos: el mismo icono se pinta
// en dos colores según el estado (activo / apagado) y así hereda
// `currentColor`, y la app ya usaba iconos inline (CLAUDE.md §12). La
// geometría es la del diseño, sin retocar.

import type { KindReaccion } from "@/lib/reacciones";

type Props = { className?: string };

function Trazo({
  d,
  tam,
  grosor,
  className,
}: {
  d: string;
  tam: number;
  grosor: number;
  className: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${tam} ${tam}`}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={grosor}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

// 15×15, grosor 1.0625
export function IconoMas({ className = "h-[15px] w-[15px]" }: Props) {
  return (
    <Trazo
      tam={15}
      grosor={1.0625}
      className={className}
      d="M7.5 3.125V11.875M3.125 7.5H11.875"
    />
  );
}

export function IconoReloj({ className = "h-[15px] w-[15px]" }: Props) {
  return (
    <Trazo
      tam={15}
      grosor={1.0625}
      className={className}
      d="M7.5 5V7.5L9.375 8.75M13.125 7.5C13.125 8.23869 12.9795 8.97014 12.6968 9.65259C12.4141 10.3351 11.9998 10.9551 11.4775 11.4775C10.9551 11.9998 10.3351 12.4141 9.65259 12.6968C8.97014 12.9795 8.23869 13.125 7.5 13.125C6.76131 13.125 6.02986 12.9795 5.34741 12.6968C4.66495 12.4141 4.04485 11.9998 3.52252 11.4775C3.00019 10.9551 2.58586 10.3351 2.30318 9.65259C2.02049 8.97014 1.875 8.23869 1.875 7.5C1.875 6.00816 2.46763 4.57742 3.52252 3.52252C4.57742 2.46763 6.00816 1.875 7.5 1.875C8.99184 1.875 10.4226 2.46763 11.4775 3.52252C12.5324 4.57742 13.125 6.00816 13.125 7.5Z"
    />
  );
}

// Check dentro de un círculo: "lo he leído". Mismo lienzo de 15 y mismo
// grosor que IconoReloj y IconoCorazon, que son sus vecinos en la rejilla de
// estados del modal (02-01-2027).
export function IconoCheck({ className = "h-[15px] w-[15px]" }: Props) {
  return (
    <Trazo
      tam={15}
      grosor={1.0625}
      className={className}
      d="M13.125 7.5A5.625 5.625 0 1 1 7.5 1.875 5.625 5.625 0 0 1 13.125 7.5ZM5.3125 7.625 6.875 9.1875 9.875 6.1875"
    />
  );
}

export function IconoCorazon({ className = "h-[15px] w-[15px]" }: Props) {
  return (
    <Trazo
      tam={15}
      grosor={1.0625}
      className={className}
      d="M13 5.375C13 8.25 7.5 11.4375 7.5 11.4375C7.5 11.4375 2 8.25 2 5.375C1.91712 4.64565 2.12737 3.91326 2.58449 3.33893C3.04161 2.7646 3.70815 2.39538 4.4375 2.3125C5.16685 2.22962 5.89924 2.43987 6.47357 2.89699C7.0479 3.35411 7.41712 4.02065 7.5 4.75C7.58288 4.02065 7.9521 3.35411 8.52643 2.89699C9.10076 2.43987 9.83315 2.22962 10.5625 2.3125C11.2918 2.39538 11.9584 2.7646 12.4155 3.33893C12.8726 3.91326 13.0829 4.64565 13 5.375Z"
    />
  );
}

// Lupa del campo de búsqueda: el mismo trazo que el de la barra inferior.
export function IconoBuscar({ className = "h-[15px] w-[15px]" }: Props) {
  return (
    <Trazo
      tam={21}
      grosor={1.4875}
      className={className}
      d="M14.4375 14.4375L18.375 18.375M16.625 9.625C16.625 11.4815 15.8875 13.262 14.5747 14.5747C13.262 15.8875 11.4815 16.625 9.625 16.625C7.76848 16.625 5.98801 15.8875 4.67525 14.5747C3.3625 13.262 2.625 11.4815 2.625 9.625C2.625 7.76848 3.3625 5.98801 4.67525 4.67525C5.98801 3.3625 7.76848 2.625 9.625 2.625C11.4815 2.625 13.262 3.3625 14.5747 4.67525C15.8875 5.98801 16.625 7.76848 16.625 9.625Z"
    />
  );
}

// Flecha de "entrar en la ficha". No venía como recurso en el Figma: se
// dibuja con la misma geometría que el resto del juego de iconos.
export function IconoChevron({ className = "h-4 w-4" }: Props) {
  return (
    <Trazo tam={24} grosor={1.7} className={className} d="m9 18 6-6-6-6" />
  );
}

// 18×18, grosor 1.2375. Vuelta atrás en la ficha de libro.
export function IconoAtras({ className = "h-[18px] w-[18px]" }: Props) {
  return (
    <Trazo tam={18} grosor={1.2375} className={className} d="M11.25 13.5L6.75 9L11.25 4.5" />
  );
}

// 14×14, grosor 0.9625. Botón "Editar" del perfil.
export function IconoLapiz({ className = "h-[14px] w-[14px]" }: Props) {
  return (
    <Trazo
      tam={14}
      grosor={0.9625}
      className={className}
      d="M7.58333 3.5L10.5 6.41667M2.33333 11.6667L4.66667 11.0833L12.25 3.5L9.91667 1.16667L2.33333 8.75V11.6667Z"
    />
  );
}

// 13×13, grosor 0.89375. Los tres niveles de visibilidad de una lectura.
export function IconoGlobo({ className = "h-[13px] w-[13px]" }: Props) {
  return (
    <Trazo
      tam={13}
      grosor={0.89375}
      className={className}
      d="M11.375 6.5C11.375 7.14019 11.2489 7.77412 11.0039 8.36558C10.7589 8.95704 10.3998 9.49446 9.94715 9.94715C9.49446 10.3998 8.95704 10.7589 8.36558 11.0039C7.77412 11.2489 7.14019 11.375 6.5 11.375M11.375 6.5C11.375 5.20707 10.8614 3.96709 9.94715 3.05285C9.03291 2.13861 7.79293 1.625 6.5 1.625M11.375 6.5H8.125M6.5 11.375C5.85981 11.375 5.22588 11.2489 4.63442 11.0039C4.04296 10.7589 3.50554 10.3998 3.05285 9.94715C2.60017 9.49446 2.24108 8.95704 1.99609 8.36558C1.7511 7.77412 1.625 7.14019 1.625 6.5M6.5 11.375C7.58333 10.0208 8.125 8.26042 8.125 6.5M6.5 11.375C5.41667 10.0208 4.875 8.26042 4.875 6.5M1.625 6.5C1.625 5.20707 2.13861 3.96709 3.05285 3.05285C3.96709 2.13861 5.20707 1.625 6.5 1.625M1.625 6.5H4.875M6.5 1.625C7.58333 2.97917 8.125 4.73958 8.125 6.5M6.5 1.625C5.41667 2.97917 4.875 4.73958 4.875 6.5M4.875 6.5H8.125"
    />
  );
}

export function IconoContactos({ className = "h-[13px] w-[13px]" }: Props) {
  return (
    <Trazo
      tam={13}
      grosor={0.89375}
      className={className}
      d="M8.66667 11.375V10.2917C8.66667 9.71703 8.43839 9.16593 8.03206 8.7596C7.62574 8.35327 7.07464 8.125 6.5 8.125H3.25C2.67536 8.125 2.12426 8.35327 1.71794 8.7596C1.31161 9.16593 1.08333 9.71703 1.08333 10.2917V11.375M11.9167 11.375V10.2917C11.9322 9.79963 11.7798 9.31697 11.4844 8.92315C11.1891 8.52932 10.7684 8.24782 10.2917 8.125M9.20833 1.625C9.78297 1.625 10.3341 1.85327 10.7404 2.2596C11.1467 2.66593 11.375 3.21703 11.375 3.79167C11.375 4.3663 11.1467 4.9174 10.7404 5.32373C10.3341 5.73006 9.78297 5.95833 9.20833 5.95833M7.04167 3.79167C7.04167 4.3663 6.81339 4.9174 6.40706 5.32373C6.00074 5.73006 5.44964 5.95833 4.875 5.95833C4.30036 5.95833 3.74926 5.73006 3.34294 5.32373C2.93661 4.9174 2.70833 4.3663 2.70833 3.79167C2.70833 3.21703 2.93661 2.66593 3.34294 2.2596C3.74926 1.85327 4.30036 1.625 4.875 1.625C5.44964 1.625 6.00074 1.85327 6.40706 2.2596C6.81339 2.66593 7.04167 3.21703 7.04167 3.79167Z"
    />
  );
}

export function IconoCandado({ className = "h-[13px] w-[13px]" }: Props) {
  return (
    <Trazo
      tam={13}
      grosor={0.89375}
      className={className}
      d="M4.33333 5.41667V3.79167C4.33333 3.21703 4.56161 2.66593 4.96794 2.2596C5.37426 1.85327 5.92536 1.625 6.5 1.625C7.07464 1.625 7.62574 1.85327 8.03206 2.2596C8.43839 2.66593 8.66667 3.21703 8.66667 3.79167V5.41667M6.5 7.58333V9.20833M3.25 5.41667H9.75C10.0373 5.41667 10.3129 5.5308 10.516 5.73397C10.7192 5.93713 10.8333 6.21268 10.8333 6.5V10.2917C10.8333 10.579 10.7192 10.8545 10.516 11.0577C10.3129 11.2609 10.0373 11.375 9.75 11.375H3.25C2.96268 11.375 2.68713 11.2609 2.48397 11.0577C2.2808 10.8545 2.16667 10.579 2.16667 10.2917V6.5C2.16667 6.21268 2.2808 5.93713 2.48397 5.73397C2.68713 5.5308 2.96268 5.41667 3.25 5.41667Z"
    />
  );
}

// `IconoLibroAbierto` (21×21, grosor 1.4875) era la marca de la cabecera de
// Inicio y de las pantallas sin sesión. Se borró el 14-12-2026 al pasar la
// marca a la ilustración de `public/img/logo-libro.png`: ver `LogoLibro`.

const ESTRELLA =
  "M7 1.63333L8.63333 4.92917L12.2675 5.45417L9.63083 8.02083L10.255 11.6375L7 9.93417L3.745 11.6375L4.36917 8.02083L1.7325 5.45417L5.36667 4.92917L7 1.63333Z";
// Mitad izquierda, para las medias estrellas.
const MEDIA =
  "M7 1.63333L5.36667 4.92917L1.7325 5.45417L4.36917 8.02083L3.745 11.6375L7 9.93417V1.63333Z";

export function Estrella({
  tipo,
  tam,
}: {
  tipo: "llena" | "media" | "vacia";
  tam: number;
}) {
  const borde = tipo === "vacia" ? "#C9BDEB" : "#5B3FE0";
  return (
    <svg
      viewBox="0 0 14 14"
      width={tam}
      height={tam}
      fill="none"
      className="flex-none"
      aria-hidden="true"
    >
      <path d={ESTRELLA} fill={tipo === "llena" ? "#5B3FE0" : "#FFFFFF"} />
      {tipo === "media" && <path d={MEDIA} fill="#5B3FE0" />}
      <path d={ESTRELLA} stroke={borde} strokeWidth="0.875" strokeLinejoin="round" />
    </svg>
  );
}

// Valoración en medias estrellas. El texto accesible va aparte, porque las
// estrellas son decorativas: quien use lector de pantalla oye "4,5 de 5".
export function Estrellas({
  valor,
  etiqueta = true,
  tam = 14,
}: {
  valor: number;
  etiqueta?: boolean;
  tam?: number;
}) {
  const formateado = valor.toFixed(1).replace(".", ",");

  return (
    // `relative` NO es decorativo (29-12-2026). El `sr-only` de abajo es
    // `position: absolute`, y un absoluto sin ancestro posicionado cuelga del
    // bloque contenedor inicial: se escapa del recorte de cualquier
    // contenedor con `overflow` y se coloca en coordenadas del documento. En
    // el carrusel de "Últimos leídos" eso ENSANCHABA LA PÁGINA 118 px — con
    // su scroll lateral y la barra inferior cortada —, porque las tarjetas
    // que están fuera de la vista caen más allá del borde derecho. Con
    // `relative` el absoluto cuelga de aquí y se recorta con todo lo demás.
    <span className="relative flex items-center gap-[3px]">
      {[1, 2, 3, 4, 5].map((posicion) => (
        <Estrella
          key={posicion}
          tam={tam}
          tipo={
            valor >= posicion ? "llena" : valor >= posicion - 0.5 ? "media" : "vacia"
          }
        />
      ))}
      {etiqueta && (
        <span className="text-[10px] font-semibold leading-[13px] text-[#5B3FE0]">
          {formateado} / 5
        </span>
      )}
      <span className="sr-only">{formateado} de 5</span>
    </span>
  );
}

// Marcador de portada cuando el libro no tiene imagen.
export function IconoLibro({ className = "h-5 w-5" }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 19.25c-1.74-1.23-3.9-1.96-6-1.96-.96 0-1.9.14-2.75.4V5.1A8.8 8.8 0 0 1 6 4.5c2.1 0 4.26.73 6 1.96" />
      <path d="M12 19.25c1.74-1.23 3.9-1.96 6-1.96.96 0 1.9.14 2.75.4V5.1A8.8 8.8 0 0 0 18 4.5c-2.1 0-4.26.73-6 1.96" />
      <path d="M12 6.46v12.79" />
    </svg>
  );
}

// --------------------------------------------------- reacciones (§4.13)
// Los tres tipos de reacción, como iconos de línea y no como emojis: el
// emoji lo dibuja cada sistema a su manera y en Windows salía de colores
// chillones. Cada uno se pinta en su color (ver TIPOS_REACCION) y hereda
// `currentColor`; `relleno` los pinta macizos cuando la reacción es tuya.
type PropsReaccion = { className?: string; relleno?: boolean };

function TrazoReaccion({
  d,
  className,
  relleno,
}: {
  d: string;
  className: string;
  relleno: boolean;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill={relleno ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

export function IconoPulgar({ className = "h-4 w-4", relleno = false }: PropsReaccion) {
  return (
    <TrazoReaccion
      className={className}
      relleno={relleno}
      d="M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3Zm0 0 4.2-7.6a1 1 0 0 1 1.8.2l.4 1.4a4 4 0 0 1-.3 3H18a2 2 0 0 1 1.95 2.45l-1.4 6A2 2 0 0 1 16.6 20H7"
    />
  );
}

export function IconoCorazonReaccion({ className = "h-4 w-4", relleno = false }: PropsReaccion) {
  return (
    <TrazoReaccion
      className={className}
      relleno={relleno}
      d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
    />
  );
}

export function IconoLibroAbierto({ className = "h-4 w-4", relleno = false }: PropsReaccion) {
  return (
    <TrazoReaccion
      className={className}
      relleno={relleno}
      d="M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3H3Z"
    />
  );
}

// El icono que toca según el tipo de reacción. Un solo sitio donde se
// decide, porque lo usan las tarjetas de Actividad, la ficha del libro y las
// notificaciones.
export function IconoReaccion({
  kind,
  className = "h-4 w-4",
  relleno = false,
}: PropsReaccion & { kind: KindReaccion }) {
  if (kind === "like") return <IconoPulgar className={className} relleno={relleno} />;
  if (kind === "love") return <IconoCorazonReaccion className={className} relleno={relleno} />;
  return <IconoLibroAbierto className={className} relleno={relleno} />;
}

// Compartir / invitar: dos personas, una con un "+".
export function IconoInvitar({ className = "h-[15px] w-[15px]" }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15.5 20v-1.5a3.5 3.5 0 0 0-3.5-3.5H6a3.5 3.5 0 0 0-3.5 3.5V20" />
      <circle cx="9" cy="7.5" r="3.5" />
      <path d="M18.5 8v6M21.5 11h-6" />
    </svg>
  );
}

// WhatsApp. Es la marca de un tercero, así que va en relleno y con su
// silueta real: un trazo "parecido" se reconocería peor.
export function IconoWhatsapp({ className = "h-4 w-4" }: Props) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12.04 2c-5.46 0-9.9 4.44-9.9 9.9 0 1.75.46 3.45 1.32 4.95L2.05 22l5.3-1.38a9.87 9.87 0 0 0 4.69 1.19h.01c5.45 0 9.9-4.44 9.9-9.9 0-2.64-1.03-5.13-2.9-7A9.82 9.82 0 0 0 12.04 2Zm0 1.84c2.16 0 4.19.84 5.72 2.37a8.03 8.03 0 0 1 2.37 5.71c0 4.46-3.63 8.08-8.09 8.08a8.05 8.05 0 0 1-4.11-1.13l-.3-.17-3.05.8.81-2.98-.19-.31a8.02 8.02 0 0 1-1.23-4.29c0-4.46 3.63-8.08 8.07-8.08Zm-2.4 4.1c-.17 0-.45.07-.69.33-.24.26-.9.88-.9 2.14 0 1.26.92 2.48 1.05 2.65.13.17 1.78 2.72 4.32 3.81.6.26 1.07.42 1.44.53.6.2 1.15.17 1.59.1.48-.07 1.49-.61 1.7-1.2.21-.59.21-1.09.15-1.2-.06-.1-.24-.17-.5-.3-.26-.13-1.5-.74-1.74-.83-.23-.08-.4-.13-.57.14-.17.25-.65.82-.8.99-.14.17-.29.19-.55.06-.26-.13-1.08-.4-2.06-1.27-.76-.68-1.28-1.52-1.42-1.78-.15-.26-.02-.4.11-.53.12-.12.26-.3.39-.46.13-.17.17-.29.26-.48.09-.17.04-.33-.02-.46-.07-.13-.57-1.39-.79-1.9-.2-.5-.4-.43-.56-.44l-.47-.01Z" />
    </svg>
  );
}

// Copiar: dos hojas superpuestas.
export function IconoCopiar({ className = "h-4 w-4" }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="9" width="12" height="12" rx="2.5" />
      <path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5" />
    </svg>
  );
}

// Instalar: un móvil con una flecha que entra en él. Es el gesto, no el
// aparato, así que la flecha es lo que manda y el móvil solo la enmarca.
export function IconoInstalar({ className = "h-4 w-4" }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8.5 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-15A1.5 1.5 0 0 0 17.5 3h-2" />
      <path d="M12 6.5v6M9.25 10l2.75 2.75L14.75 10" />
    </svg>
  );
}

// Compartir de iOS: el cuadro con la flecha que sale por arriba. Se dibuja
// igual que lo dibuja Apple porque en la instrucción hay que reconocerlo en
// la barra del navegador, no entenderlo.
export function IconoCompartirIOS({ className = "h-4 w-4" }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8.5 10.5h-1A1.5 1.5 0 0 0 6 12v7.5A1.5 1.5 0 0 0 7.5 21h9a1.5 1.5 0 0 0 1.5-1.5V12a1.5 1.5 0 0 0-1.5-1.5h-1" />
      <path d="M12 3v11M8.75 6.25 12 3l3.25 3.25" />
    </svg>
  );
}

// Bocadillo de conversación, para los mensajes directos (20-12-2026). No
// valía ninguno de los que había: `IconoGlobo` es el mundo, de la visibilidad
// de una lectura. Mismo lenguaje de trazo que el resto (familia Lucide), sin
// librería de iconos (§12).
export function IconoMensaje({ className = "h-4 w-4" }: Props) {
  return (
    <Trazo
      tam={24}
      grosor={1.7}
      className={className}
      d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"
    />
  );
}

// Instagram y micrófono, para los tres caminos de alta (31-12-2026): buscar
// un libro, traerse las reseñas de Instagram y contarlo con tus palabras.
// El micrófono sigue el lenguaje de trazo del resto, sin librería (§12).
//
// EL DE INSTAGRAM ES SU LOGOTIPO DE VERDAD, CON SU DEGRADADO, y hasta el
// 02-01-2027 fue un glifo a trazo que heredaba `currentColor`. Aquí decía que
// se dibujaba a línea porque "no es su logotipo de color, que no se puede
// repintar ni deformar", y esa frase describía bien la norma y sacaba de ella
// la conclusión contraria: si la marca no se puede repintar, lo que hay que
// poner es la marca, no un dibujo parecido. Decisión del titular.
//
// VIVE AQUÍ Y NO EN `botones-acceso.tsx`, donde nació, porque lo pintan dos
// pantallas —el botón de "Continuar con Instagram" y la puerta de alta de la
// bienvenida— y dos copias divergen siempre: es lo que le pasó al `<dialog>`
// de compartir, que se escribió dos veces y solo una llevaba el `m-auto` que
// lo centra (§12).
//
// Los cinco colores NO entran en la paleta de Libbook: viven dentro de este
// degradado, que es de otro, igual que la G de Google lleva sus cuatro desde
// el principio y nadie los ha usado en ninguna otra parte. Son los de su guía
// de marca, de abajo-izquierda a arriba-derecha. El suyo es RADIAL con el
// foco fuera del cuadrado: un lineal a 45° se le parece y aplana el amarillo.
//
// NO hereda `currentColor` y por eso no se le pasa color desde fuera. En la
// bienvenida, donde sus dos hermanos van en morado, eso es deliberado: los
// otros dos señalan una tarea nuestra y este representa a otra marca.
//
// El id del gradiente es fijo y no `useId`, que es un hook y esto se pinta en
// el servidor. Si dos instancias coincidieran en una pantalla, los dos
// <defs> serían idénticos y el navegador usaría el primero.
export function LogoInstagram({ className = "h-4 w-4" }: Props) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="ig-degradado" cx="0.28" cy="1.06" r="1.15">
          <stop offset="0" stopColor="#FEDA75" />
          <stop offset="0.26" stopColor="#FA7E1E" />
          <stop offset="0.54" stopColor="#D62976" />
          <stop offset="0.78" stopColor="#962FBF" />
          <stop offset="1" stopColor="#4F5BD5" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="24" height="24" rx="6.5" fill="url(#ig-degradado)" />
      <g
        fill="none"
        stroke="#fff"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="5" y="5" width="14" height="14" rx="4.2" />
        <circle cx="12" cy="12" r="3.4" />
      </g>
      <circle cx="16.6" cy="7.4" r="1.05" fill="#fff" />
    </svg>
  );
}

// El micrófono NO dice que la app grabe nada: el dictado lo hace el teclado
// del propio teléfono y aquí llega texto (§4.22). Es el signo que la gente
// reconoce para "dictarlo", y el texto de al lado lo aclara.
export function IconoMicrofono({ className = "h-4 w-4" }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="9" y="2.5" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
      <path d="M12 17.5V21" />
    </svg>
  );
}

// Un móvil a secas, para el bloque de "acceso directo" del modal de llevarse
// Libbook (01-01-2027). NO vale `IconoInstalar`, que es un móvil con una
// flecha entrando: ese dibuja **el gesto** de instalar y se usa en el botón;
// este dibuja **el aparato**, que es de lo que habla ese bloque. Ponerlos
// iguales haría que el icono del bloque y el del botón de debajo se leyeran
// como lo mismo.
export function IconoMovil({ className = "h-4 w-4" }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
      <path d="M10.5 5.5h3" />
      <path d="M11 18.5h2" />
    </svg>
  );
}

// Campana sonando: la campana con dos arcos a los lados. Los arcos son lo que
// la distingue de una campana quieta, que se lee como "silencio" o como un
// contador de avisos; aquí se habla de que suene.
export function IconoCampana({ className = "h-4 w-4" }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 9a5 5 0 0 1 10 0c0 4 1.5 5.5 1.5 5.5h-13S7 13 7 9Z" />
      <path d="M10.3 18a1.9 1.9 0 0 0 3.4 0" />
      <path d="M3.5 7.5A6.5 6.5 0 0 1 5.8 3.4M20.5 7.5a6.5 6.5 0 0 0-2.3-4.1" />
    </svg>
  );
}
