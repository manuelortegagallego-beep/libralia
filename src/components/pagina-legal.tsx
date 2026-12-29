import type { ReactNode } from "react";
import Link from "next/link";
import { fraunces } from "@/lib/fuentes";
import { IconoAtras } from "@/components/iconos";
import { LogoLibro } from "@/components/logo-libro";

// Marco de las cuatro páginas legales (/aviso-legal, /privacidad, /cookies,
// /terminos). NO usa `Pantalla`: ese marco trae barra inferior y cara de
// perfil, y estas páginas tienen que poder leerse SIN sesión — se enlazan
// desde el pie de la bienvenida, de login y de registro, que es justo donde
// alguien las va a buscar antes de darse de alta.
//
// Tampoco llevan el degradado de las pantallas de acceso: son documentos
// largos y el fondo blanco es el que se lee (§12).

export const ACTUALIZADO = "20 de diciembre de 2026";

// Las cuatro, en un solo sitio, para que el pie y los enlaces cruzados no se
// desincronicen al añadir o renombrar una.
export const PAGINAS_LEGALES = [
  { href: "/aviso-legal", etiqueta: "Aviso legal" },
  { href: "/privacidad", etiqueta: "Privacidad" },
  { href: "/cookies", etiqueta: "Cookies" },
  { href: "/terminos", etiqueta: "Términos" },
] as const;

export function PaginaLegal({
  titulo,
  entradilla,
  children,
}: {
  titulo: string;
  entradilla: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-2xl px-[22px] pb-[calc(4rem+env(safe-area-inset-bottom))] pt-4">
      <Link
        href="/"
        className="-ml-1 inline-flex items-center gap-1 rounded-lg p-1 text-sm font-medium text-[#6B7280] transition hover:text-[#2B2440]"
      >
        <IconoAtras />
        Volver
      </Link>

      <div className="mt-4 flex items-center gap-[7px]">
        <LogoLibro tam={32} />
        <p
          className={`${fraunces.className} text-lg font-semibold leading-tight text-[#2B2440]`}
        >
          Libbook
        </p>
      </div>

      <h1 className="mt-4 text-[31px] font-semibold leading-[38px] tracking-[-0.5px] text-[#2B2440]">
        {titulo}
      </h1>
      <p className="mt-2 text-[15px] leading-6 text-[#555064]">{entradilla}</p>
      <p className="mt-2 text-xs text-[#6B7280]">
        Última actualización: {ACTUALIZADO}.
      </p>

      <div className="mt-6 flex flex-col gap-6">{children}</div>

      <PieLegal className="mt-10 border-t border-[#F3F4F6] pt-6" />
    </main>
  );
}

export function Seccion({
  titulo,
  children,
}: {
  titulo: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-semibold leading-5 text-[#2B2440]">
        {titulo}
      </h2>
      <div className="flex flex-col gap-2 text-[15px] leading-6 text-[#555064]">
        {children}
      </div>
    </section>
  );
}

// Un dato que el titular tiene que rellenar antes de publicar. Se pinta
// resaltado a propósito: si se queda uno sin rellenar, se ve.
export function Pendiente({ children }: { children: ReactNode }) {
  return (
    <mark className="rounded bg-[#FAE0C7] px-1 font-medium text-[#2B2440]">
      [{children}]
    </mark>
  );
}

export function Lista({ children }: { children: ReactNode }) {
  return (
    <ul className="flex list-disc flex-col gap-1 pl-5 marker:text-[#DAD2F8]">
      {children}
    </ul>
  );
}

// Tabla con scroll horizontal propio: a 390 px una tabla de cuatro columnas
// no cabe, y partirla en tarjetas haría ilegible la de cookies, que es justo
// donde la ley espera ver una tabla.
export function Tabla({
  cabeceras,
  filas,
}: {
  cabeceras: string[];
  filas: ReactNode[][];
}) {
  return (
    <div className="-mx-[22px] overflow-x-auto px-[22px]">
      <table className="w-full min-w-[560px] border-collapse text-left text-[13px] leading-5">
        <thead>
          <tr className="border-b border-[#F3F4F6]">
            {cabeceras.map((c) => (
              <th key={c} className="py-2 pr-3 font-semibold text-[#2B2440]">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, i) => (
            <tr key={i} className="border-b border-[#F3F4F6] align-top">
              {fila.map((celda, j) => (
                <td key={j} className="py-2 pr-3 text-[#555064]">
                  {celda}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PieLegal({ className = "" }: { className?: string }) {
  return (
    <footer className={`flex flex-col gap-[6px] ${className}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {PAGINAS_LEGALES.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          className="rounded text-xs font-medium text-[#6B7280] underline-offset-2 transition hover:text-[#5B3FE0] hover:underline"
        >
          {p.etiqueta}
        </Link>
      ))}
      </div>
      {/* LA DECLARACIÓN DE AFILIADO VIVE AQUÍ desde el 29-12-2026, y no se
          puede quitar: es condición del Acuerdo Operativo del Programa de
          Afiliados de Amazon, que exige declararlo de forma clara y visible
          en el sitio (CLAUDE.md §7, §9). Lo que sí se puede es no repetirla.
          Estaba bajo cada botón de compra —en las listas de deseos, en la
          ficha y, desde el 28-12, dentro del modal de cada libro—, y ahí era
          ruido. En el pie sale en todas las pantallas y cumple igual. */}
      <p className="text-[10px] leading-[13px] text-[#9CA3AF]">
        En calidad de Afiliado de Amazon, Libbook obtiene ingresos por las compras
        adscritas que cumplen los requisitos aplicables.
      </p>
    </footer>
  );
}
