"use client";

import { startTransition, useActionState, useState } from "react";
import { BotonEnvio } from "./boton-accion";
import { guardarAvatar, quitarAvatar } from "@/lib/avatar-actions";
import {
  EXTENSION_AVATAR,
  LADO_AVATAR,
  TIPOS_AVATAR,
  iniciales,
  type TipoAvatar,
} from "@/lib/avatares";

// Elegir foto de perfil.
//
// El recorte y la compresión se hacen aquí, en el navegador, por dos motivos:
// la foto de un móvil pesa varios MB y subirla entera por una red mala es
// tiempo tirado, y así el servidor solo tiene que vérselas con una imagen de
// 256x256. Sin librerías: un canvas basta. El servidor vuelve a comprobar
// tamaño y formato, porque lo que manda el navegador no decide nada.
// Los dos fallos se cuentan distinto al usuario: uno es la imagen y el otro
// el navegador, y el consejo no es el mismo.
class NoSeAbre extends Error {}
class NoConvierte extends Error {}

type Decodificada = {
  fuente: CanvasImageSource;
  ancho: number;
  alto: number;
  cerrar: () => void;
};

// Dos intentos, porque `createImageBitmap` se atraganta con dos cosas muy
// corrientes: no sabe de HEIC/HEIF, que es lo que suelta un iPhone cuando la
// foto llega sin convertir (al elegirla desde Archivos en vez de desde
// Fotos), y materializa la imagen entera en memoria, así que una foto de
// muchos megapíxeles puede tumbarlo en un móvil. Un <img> usa el
// decodificador del sistema, que sí abre HEIC y gasta menos.
async function decodificar(fichero: File): Promise<Decodificada> {
  try {
    const bitmap = await createImageBitmap(fichero);
    return {
      fuente: bitmap,
      ancho: bitmap.width,
      alto: bitmap.height,
      cerrar: () => bitmap.close(),
    };
  } catch {
    const url = URL.createObjectURL(fichero);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new NoSeAbre("el navegador no abre esta imagen"));
        img.src = url;
      });
      if (!img.naturalWidth) throw new NoSeAbre("imagen vacía");
      return {
        fuente: img,
        ancho: img.naturalWidth,
        alto: img.naturalHeight,
        cerrar: () => URL.revokeObjectURL(url),
      };
    } catch (e) {
      URL.revokeObjectURL(url);
      throw e instanceof NoSeAbre ? e : new NoSeAbre("no se ha podido decodificar");
    }
  }
}

async function recortar(fichero: File): Promise<Blob> {
  const { fuente, ancho, alto, cerrar } = await decodificar(fichero);
  try {
    // Cuadrado central: es lo que espera quien ve un círculo.
    const lado = Math.min(ancho, alto);
    const x = (ancho - lado) / 2;
    const y = (alto - lado) / 2;

    const lienzo = document.createElement("canvas");
    lienzo.width = LADO_AVATAR;
    lienzo.height = LADO_AVATAR;
    const ctx = lienzo.getContext("2d");
    if (!ctx) throw new NoConvierte("sin canvas");
    // Fondo blanco antes de dibujar: si la imagen tiene transparencia y se
    // acaba guardando en JPEG, que no sabe de alfa, lo transparente saldría
    // negro.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, LADO_AVATAR, LADO_AVATAR);
    ctx.drawImage(fuente, x, y, lado, lado, 0, 0, LADO_AVATAR, LADO_AVATAR);

    // WebP primero y JPEG de reserva. Un navegador que no sepa escribir el
    // formato que le pides devuelve PNG sin avisar (lo dice el estándar), así
    // que no basta con que haya blob: hay que mirar su `type`. Safari es ese
    // caso para WebP, y por eso ningún iPhone podía poner foto.
    for (const tipo of TIPOS_AVATAR) {
      const blob = await new Promise<Blob | null>((resolve) =>
        lienzo.toBlob(resolve, tipo, 0.85)
      );
      if (blob && blob.type === tipo) return blob;
    }
    throw new NoConvierte("ni webp ni jpeg");
  } finally {
    cerrar();
  }
}

export function FotoPerfil({
  url,
  displayName,
  username,
}: {
  url: string | null;
  displayName: string | null;
  username: string;
}) {
  const [state, action, pending] = useActionState(guardarAvatar, undefined);
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null);
  const [preparando, setPreparando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  const alElegir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const original = e.target.files?.[0];
    // Se vacía ya: si no, elegir dos veces la misma foto no dispara nada.
    e.target.value = "";
    if (!original) return;
    setFallo(null);
    setPreparando(true);
    try {
      const blob = await recortar(original);
      setVistaPrevia(URL.createObjectURL(blob));
      // La imagen preparada se le pasa a la acción en un FormData hecho a
      // mano. Antes viajaba en un input oculto que se rellenaba con un
      // DataTransfer: eso obliga al navegador a dejar escribir `input.files`,
      // que es justo lo que falla en algunos móviles.
      const datos = new FormData();
      const extension = EXTENSION_AVATAR[blob.type as TipoAvatar];
      datos.append("foto", new File([blob], `avatar.${extension}`, { type: blob.type }));
      startTransition(() => action(datos));
    } catch (err) {
      setFallo(
        err instanceof NoConvierte
          ? "Tu navegador no ha podido convertir esa imagen. Prueba con otra o desde otro navegador."
          : "No hemos podido abrir esa imagen. Si es una foto del iPhone, elígela desde Fotos y no desde Archivos: así llega en un formato que entiende el navegador.",
      );
    } finally {
      setPreparando(false);
    }
  };

  const mostrada = vistaPrevia ?? url;

  return (
    <div className="flex items-center gap-3">
      {mostrada ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL firmada de vida corta o vista previa local.
        <img
          src={mostrada}
          alt=""
          width={54}
          height={54}
          className="h-[54px] w-[54px] flex-none rounded-full bg-[#EDE7FB] object-cover"
        />
      ) : (
        <span
          aria-hidden
          className="flex h-[54px] w-[54px] flex-none items-center justify-center rounded-full bg-[#EDE7FB] text-[17px] font-bold leading-[21px] text-[#5B3FE0]"
        >
          {iniciales(displayName, username)}
        </span>
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
        <label className="w-fit cursor-pointer rounded-full border border-[#DAD2F8] px-[11px] py-[6px] text-[11px] font-semibold leading-[14px] text-[#5B3FE0] transition hover:bg-[#EDE7FB]">
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={alElegir}
            disabled={preparando || pending}
          />
          {preparando || pending
            ? "Subiendo…"
            : mostrada
              ? "Cambiar foto"
              : "Añadir foto"}
        </label>

        {mostrada && (
          <form action={quitarAvatar}>
            <BotonEnvio
              // La vista previa es local: sin borrarla, al quitar la foto se
              // seguiría viendo la que acabas de subir.
              onClick={() => setVistaPrevia(null)}
              className="w-fit text-[11px] leading-[14px] text-[#6B7280] underline"
            >
              Quitar foto
            </BotonEnvio>
          </form>
        )}

        <p className="text-[11px] leading-[14px] text-[#6B7280]">
          La ve quien pueda ver tu perfil, igual que el resto de tus datos.
        </p>

        {(fallo || state?.error) && (
          <p role="alert" className="text-[11px] leading-[14px] text-red-600">
            {fallo ?? state?.error}
          </p>
        )}
        {state?.ok && !fallo && (
          <p role="status" className="text-[11px] leading-[14px] text-[#5B3FE0]">
            Foto guardada.
          </p>
        )}
      </div>
    </div>
  );
}
