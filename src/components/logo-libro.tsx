import Image from "next/image";

// El logo de la marca. Era un SVG de línea (`IconoLibroAbierto`) y pasó a ser
// la ilustración de public/img/logo-libro.png el 14-12-2026.
//
// El dibujo no llena su lienzo: el libro ocupa unos dos tercios del PNG y el
// resto es transparente. Por eso el tamaño que se pide aquí es el del hueco
// que ocupaba el icono, y quien lo coloca ajusta el relleno de alrededor para
// que la caja siga midiendo lo mismo que antes.
export function LogoLibro({ tam = 24 }: { tam?: number }) {
  return (
    <Image
      src="/img/logo-libro.png"
      alt=""
      width={tam}
      height={tam}
      // Se pinta siempre arriba del todo, y en la bienvenida es lo primero
      // que se ve: no interesa que cargue en diferido.
      priority
      className="flex-none"
    />
  );
}
