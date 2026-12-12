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

export function BarraInferior() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-gray-100 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto flex max-w-2xl items-end justify-between px-2 pb-2 pt-2">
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
  if (nombre === "actividad") {
    return (
      <svg {...comun}>
        <path d="M4 13.5h3.5l2-4.5 3 9 2-6.5 1.5 2h4" />
      </svg>
    );
  }
  // perfil
  return (
    <svg {...comun}>
      <circle cx="12" cy="8.5" r="3.75" />
      <path d="M4.75 19.5a7.25 7.25 0 0 1 14.5 0" />
    </svg>
  );
}
