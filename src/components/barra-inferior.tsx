"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Toda la navegación de la app vive aquí: no hay menú superior. Perfil
// agrupa mi perfil, mi cuenta y contactos (ver tabsPerfil en pantalla.tsx);
// añadir un libro se hace desde Buscar o desde cada pestaña de Biblioteca,
// porque buscar y dar de alta son el mismo flujo (CLAUDE.md §5).
const PESTANAS = [
  { href: "/", icono: "inicio", etiqueta: "Inicio", prefijos: [] as string[] },
  { href: "/biblioteca", icono: "biblioteca", etiqueta: "Biblioteca", prefijos: ["/biblioteca"] },
  { href: "/buscar", icono: "buscar", etiqueta: "Buscar", prefijos: ["/buscar", "/libros"] },
  { href: "/actividad", icono: "actividad", etiqueta: "Actividad", prefijos: ["/actividad"] },
  { href: "/perfil", icono: "perfil", etiqueta: "Perfil", prefijos: ["/perfil", "/cuenta", "/contactos", "/estadisticas"] },
] as const;

const ACTIVO = "#5B3FE0";
const APAGADO = "#6B7280";

export function BarraInferior() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-[#F3F4F6] bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto flex max-w-2xl items-start px-2.5 pb-1 pt-1.5">
        {PESTANAS.map((pestana) => {
          const activa =
            pestana.href === "/"
              ? pathname === "/"
              : pestana.prefijos.some((p) => pathname.startsWith(p));

          return (
            <Link
              key={pestana.href}
              href={pestana.href}
              aria-current={activa ? "page" : undefined}
              className="flex flex-1 flex-col items-center gap-[3px]"
            >
              {/* El estado activo se marca con el fondo lila detrás del icono,
                  no solo con el color del trazo. */}
              <span
                className={`flex rounded-2xl px-[14px] py-1 ${activa ? "bg-[#EDE7FB]" : ""}`}
              >
                <Icono nombre={pestana.icono} activa={activa} />
              </span>
              <span
                className={`text-[10px] leading-3 ${
                  activa ? "font-bold text-[#5B3FE0]" : "font-medium text-[#6B7280]"
                }`}
              >
                {pestana.etiqueta}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

// Trazos tomados tal cual del diseño de Figma (21×21, grosor 1.4875). Lo
// único que cambia respecto al SVG original es que el color sale de la
// pestaña activa en vez de estar fijo, porque el mismo icono se pinta en
// los dos estados.
const TRAZOS: Record<string, string> = {
  inicio:
    "M2.625 9.1875L10.5 2.625L18.375 9.1875V17.5C18.375 17.7321 18.2828 17.9546 18.1187 18.1187C17.9546 18.2828 17.7321 18.375 17.5 18.375H13.125V12.25H7.875V18.375H3.5C3.26794 18.375 3.04538 18.2828 2.88128 18.1187C2.71719 17.9546 2.625 17.7321 2.625 17.5V9.1875Z",
  biblioteca:
    "M6.125 3.5H2.625V17.5H6.125M6.125 3.5V17.5M6.125 3.5H9.625V17.5H6.125M11.375 5.25L14.875 4.375L18.375 16.625L14.875 17.5L11.375 5.25Z",
  buscar:
    "M14.4375 14.4375L18.375 18.375M16.625 9.625C16.625 11.4815 15.8875 13.262 14.5747 14.5747C13.262 15.8875 11.4815 16.625 9.625 16.625C7.76848 16.625 5.98801 15.8875 4.67525 14.5747C3.3625 13.262 2.625 11.4815 2.625 9.625C2.625 7.76848 3.3625 5.98801 4.67525 4.67525C5.98801 3.3625 7.76848 2.625 9.625 2.625C11.4815 2.625 13.262 3.3625 14.5747 4.67525C15.8875 5.98801 16.625 7.76848 16.625 9.625Z",
  actividad: "M2.625 10.5H6.125L8.75 4.375L12.25 16.625L14.875 10.5H18.375",
  perfil:
    "M17.5 18.375V16.625C17.5 15.6967 17.1313 14.8065 16.4749 14.1501C15.8185 13.4937 14.9283 13.125 14 13.125H7C6.07174 13.125 5.1815 13.4937 4.52513 14.1501C3.86875 14.8065 3.5 15.6967 3.5 16.625V18.375M14 6.125C14 7.05326 13.6313 7.9435 12.9749 8.59987C12.3185 9.25625 11.4283 9.625 10.5 9.625C9.57174 9.625 8.6815 9.25625 8.02513 8.59987C7.36875 7.9435 7 7.05326 7 6.125C7 5.19674 7.36875 4.3065 8.02513 3.65013C8.6815 2.99375 9.57174 2.625 10.5 2.625C11.4283 2.625 12.3185 2.99375 12.9749 3.65013C13.6313 4.3065 14 5.19674 14 6.125Z",
};

function Icono({ nombre, activa }: { nombre: string; activa: boolean }) {
  return (
    <svg
      viewBox="0 0 21 21"
      className="h-[21px] w-[21px]"
      fill="none"
      stroke={activa ? ACTIVO : APAGADO}
      strokeWidth={1.4875}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={TRAZOS[nombre]} />
    </svg>
  );
}
