import Image from "next/image";
import { fraunces } from "@/lib/fuentes";

// Las tres pantallas sin sesión (home, login y registro) comparten marco,
// marca e ilustración: antes la home usaba las imágenes de public/img y
// login/registro un SVG dibujado aparte, y cambiaban de aspecto al navegar
// de una a otra.

export function MarcoAcceso({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center bg-gradient-to-b from-[#FDEFE2] via-[#FAE0C7] to-[#F6D4AE] px-6 py-10">
      <div className="flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-6">
        {children}
      </div>
    </main>
  );
}

export function Marca() {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <Image
        src="/img/logo-libro.png"
        alt=""
        width={1024}
        height={1024}
        priority
        className="h-16 w-16"
      />
      <div className="flex flex-col gap-1">
        <p className={`${fraunces.className} text-3xl font-semibold text-[#2B2440]`}>
          Libralia
        </p>
        <p className="text-sm text-[#2B2440]/60">Tu biblioteca. A tu manera.</p>
      </div>
    </div>
  );
}

export function IlustracionAcceso() {
  return (
    <Image
      src="/img/ilustracion-home.png"
      alt=""
      width={1152}
      height={864}
      priority
      className="w-full max-w-[17rem]"
    />
  );
}
