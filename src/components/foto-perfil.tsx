"use client";

import { useActionState, useRef, useState } from "react";
import { guardarAvatar, quitarAvatar } from "@/lib/avatar-actions";
import { LADO_AVATAR, TIPO_AVATAR, iniciales } from "@/lib/avatares";

// Elegir foto de perfil.
//
// El recorte y la compresión se hacen aquí, en el navegador, por dos motivos:
// la foto de un móvil pesa varios MB y subirla entera por una red mala es
// tiempo tirado, y así el servidor solo tiene que vérselas con un WebP de
// 256x256. Sin librerías: un canvas basta. El servidor vuelve a comprobar
// tamaño y formato, porque lo que manda el navegador no decide nada.
async function recortar(fichero: File): Promise<Blob> {
  const bitmap = await createImageBitmap(fichero);
  // Cuadrado central: es lo que espera quien ve un círculo.
  const lado = Math.min(bitmap.width, bitmap.height);
  const x = (bitmap.width - lado) / 2;
  const y = (bitmap.height - lado) / 2;

  const lienzo = document.createElement("canvas");
  lienzo.width = LADO_AVATAR;
  lienzo.height = LADO_AVATAR;
  const ctx = lienzo.getContext("2d");
  if (!ctx) throw new Error("sin canvas");
  ctx.drawImage(bitmap, x, y, lado, lado, 0, 0, LADO_AVATAR, LADO_AVATAR);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    lienzo.toBlob(resolve, TIPO_AVATAR, 0.85)
  );
  if (!blob) throw new Error("sin blob");
  return blob;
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
  const formRef = useRef<HTMLFormElement>(null);
  const fotoRef = useRef<HTMLInputElement>(null);

  const alElegir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const original = e.target.files?.[0];
    if (!original) return;
    setFallo(null);
    setPreparando(true);
    try {
      const blob = await recortar(original);
      setVistaPrevia(URL.createObjectURL(blob));
      // El input de tipo file no se puede rellenar a mano, así que la imagen
      // ya preparada viaja en uno propio mediante un DataTransfer.
      const datos = new DataTransfer();
      datos.items.add(new File([blob], "avatar.webp", { type: TIPO_AVATAR }));
      if (fotoRef.current) fotoRef.current.files = datos.files;
      formRef.current?.requestSubmit();
    } catch {
      setFallo("No hemos podido preparar esa imagen. Prueba con otra.");
    } finally {
      setPreparando(false);
      e.target.value = "";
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
        <form ref={formRef} action={action} className="contents">
          <input ref={fotoRef} type="file" name="foto" accept="image/webp" hidden />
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
        </form>

        {mostrada && (
          <form action={quitarAvatar}>
            <button
              type="submit"
              // La vista previa es local: sin borrarla, al quitar la foto se
              // seguiría viendo la que acabas de subir.
              onClick={() => setVistaPrevia(null)}
              className="w-fit text-[11px] leading-[14px] text-[#6B7280] underline"
            >
              Quitar foto
            </button>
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
