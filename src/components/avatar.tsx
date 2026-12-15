import { iniciales } from "@/lib/avatares";

// La cara de alguien: su foto si la tiene y puedes verla, y si no el
// monograma de siempre. Un solo sitio para que el círculo sea igual en el
// perfil, en el perfil público y en las tarjetas de Actividad.

const TAMANOS = {
  pequeno: { lado: 30, texto: "text-xs leading-[15px]" },
  medio: { lado: 44, texto: "text-[15px] leading-[19px]" },
  grande: { lado: 54, texto: "text-[17px] leading-[21px]" },
} as const;

export type TamanoAvatar = keyof typeof TAMANOS;

export function Avatar({
  url,
  displayName,
  username,
  tamano = "pequeno",
  onError,
}: {
  // URL ya firmada (las rutas del bucket privado se firman en el servidor).
  url: string | null;
  displayName: string | null;
  username: string;
  tamano?: TamanoAvatar;
  // Solo lo pasa quien pinta la cara desde el cliente, para caer al
  // monograma si la firma ha caducado (ver cara-perfil.tsx).
  onError?: () => void;
}) {
  const { lado, texto } = TAMANOS[tamano];

  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- URL firmada y de vida corta: next/image la cachearía por nosotros, y es contenido de un bucket privado.
      <img
        src={url}
        alt=""
        width={lado}
        height={lado}
        onError={onError}
        className="flex-none rounded-full bg-[#EDE7FB] object-cover"
        style={{ width: lado, height: lado }}
      />
    );
  }

  return (
    <span
      aria-hidden
      style={{ width: lado, height: lado }}
      className={`flex flex-none items-center justify-center rounded-full bg-[#EDE7FB] font-bold text-[#5B3FE0] ${texto}`}
    >
      {iniciales(displayName, username)}
    </span>
  );
}
