import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { BarraInferior } from "./barra-inferior";

export type Tab = { href: string; etiqueta: string; activa: boolean };

// Marco único de todas las pantallas internas: mismo ancho, mismo espaciado
// y misma barra inferior. La cabecera ilustrada solo se usa en las pantallas
// de baja frecuencia (Inicio, Perfil, vacíos): en una lista de libros
// empujaría el contenido fuera de pantalla.
export function Pantalla({
  titulo,
  cabecera = false,
  tabs,
  accion,
  children,
}: {
  titulo: string;
  cabecera?: boolean;
  tabs?: Tab[];
  accion?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-5 px-5 pb-28 pt-6">
      {cabecera && <CabeceraIlustrada />}

      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-[#2B2440]">{titulo}</h1>
        {accion}
      </div>

      {tabs && <Tabs tabs={tabs} />}

      {children}

      <BarraInferior />
    </main>
  );
}

function CabeceraIlustrada() {
  return (
    <div className="-mx-5 -mt-6 flex justify-center bg-gradient-to-b from-[#FDEFE2] to-[#FAE0C7] px-5 pb-5 pt-8">
      <Image
        src="/img/ilustracion-home.png"
        alt=""
        width={1152}
        height={864}
        priority
        className="w-full max-w-[13rem]"
      />
    </div>
  );
}

// Una pantalla sin contenido no se deja en blanco: la ilustración ocupa el
// hueco y el texto dice qué hacer para llenarlo.
export function EstadoVacio({
  texto,
  accion,
}: {
  texto: ReactNode;
  accion?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-4 py-6 text-center">
      <Image
        src="/img/ilustracion-home.png"
        alt=""
        width={1152}
        height={864}
        className="w-full max-w-[11rem]"
      />
      <p className="max-w-sm text-gray-600">{texto}</p>
      {accion}
    </div>
  );
}

function Tabs({ tabs }: { tabs: Tab[] }) {
  return (
    <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.activa ? "page" : undefined}
          className={`flex-none rounded-full px-4 py-1.5 text-sm font-medium transition ${
            tab.activa
              ? "bg-[#5B3FE0] text-white"
              : "bg-gray-100 text-gray-600 hover:bg-gray-200"
          }`}
        >
          {tab.etiqueta}
        </Link>
      ))}
    </div>
  );
}

// Las tres pantallas de Perfil son rutas distintas que comparten pestañas,
// en vez de una sola página con estado: así cada una sigue siendo enlazable.
export function tabsPerfil(
  actual: "perfil" | "cuenta" | "contactos" | "estadisticas"
): Tab[] {
  return [
    { href: "/perfil", etiqueta: "Mi perfil", activa: actual === "perfil" },
    { href: "/cuenta", etiqueta: "Mi cuenta", activa: actual === "cuenta" },
    { href: "/contactos", etiqueta: "Contactos", activa: actual === "contactos" },
    { href: "/estadisticas", etiqueta: "Estadísticas", activa: actual === "estadisticas" },
  ];
}
