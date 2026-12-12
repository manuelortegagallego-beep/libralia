"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PESTANAS = [
  { href: "/", icono: "inicio", etiqueta: "Inicio" },
  { href: "/biblioteca", icono: "biblioteca", etiqueta: "Biblioteca" },
  { href: "/libros/nuevo", icono: "anadir", etiqueta: "Añadir" },
  { href: "/buscar", icono: "buscar", etiqueta: "Buscar" },
  { href: "/feed", icono: "feed", etiqueta: "Feed" },
] as const;

// Navegación inferior fija para las pantallas internas (móvil primero). No
// sustituye a NavInterna: Listas, Estadísticas, Contactos, Mi perfil y Mi
// cuenta siguen accesibles desde ahí; esta barra solo cubre los cuatro
// destinos del flujo principal (ver CLAUDE.md §5) más el feed.
export function BarraInferior() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-gray-100 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto flex max-w-2xl items-end justify-between px-4 pb-2 pt-2">
        {PESTANAS.map((pestana) => {
          const activa =
            pestana.href === "/"
              ? pathname === "/"
              : pathname.startsWith(pestana.href);

          if (pestana.icono === "anadir") {
            return (
              <Link
                key={pestana.href}
                href={pestana.href}
                aria-label={pestana.etiqueta}
                className="-mt-6 flex h-12 w-12 flex-none items-center justify-center rounded-full bg-[#5B3FE0] text-white shadow-md shadow-[#5B3FE0]/30 transition hover:bg-[#4B32C4]"
              >
                <IconoMas />
              </Link>
            );
          }

          return (
            <Link
              key={pestana.href}
              href={pestana.href}
              aria-current={activa ? "page" : undefined}
              className={`flex flex-1 flex-col items-center gap-1 py-1 text-xs ${
                activa ? "text-[#5B3FE0]" : "text-gray-400"
              }`}
            >
              <Icono nombre={pestana.icono} activa={activa} />
              {pestana.etiqueta}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function Icono({ nombre, activa }: { nombre: string; activa: boolean }) {
  const color = activa ? "#5B3FE0" : "#9CA3AF";
  const comun = {
    viewBox: "0 0 24 24",
    className: "h-6 w-6",
    fill: "none",
    stroke: color,
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  if (nombre === "inicio") {
    return (
      <svg {...comun}>
        <path d="M4 10.5 12 4l8 6.5" />
        <path d="M6 9.5V19a1 1 0 0 0 1 1h3v-5h4v5h3a1 1 0 0 0 1-1V9.5" />
      </svg>
    );
  }
  if (nombre === "biblioteca") {
    return (
      <svg {...comun}>
        <path d="M12 19.25c-1.74-1.23-3.9-1.96-6-1.96-.96 0-1.9.14-2.75.4V5.1A8.8 8.8 0 0 1 6 4.5c2.1 0 4.26.73 6 1.96" />
        <path d="M12 19.25c1.74-1.23 3.9-1.96 6-1.96.96 0 1.9.14 2.75.4V5.1A8.8 8.8 0 0 0 18 4.5c-2.1 0-4.26.73-6 1.96" />
        <path d="M12 6.46v12.79" />
      </svg>
    );
  }
  if (nombre === "buscar") {
    return (
      <svg {...comun}>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="M19.5 19.5 15 15" />
      </svg>
    );
  }
  // feed (actividad)
  return (
    <svg {...comun}>
      <path d="M4 13.5h3.5l2-4.5 3 9 2-6.5 1.5 2h4" />
    </svg>
  );
}

function IconoMas() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" aria-hidden="true">
      <path
        d="M12 5v14M5 12h14"
        stroke="#F6EDE0"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
