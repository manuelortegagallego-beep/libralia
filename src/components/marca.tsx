import { fraunces } from "@/lib/fuentes";

// Lockup de marca para las pantallas de acceso: insignia + nombre + lema.
// "Libralia" es el nombre de interfaz (ver CLAUDE.md); el dominio y el
// registro de marca todavía no están verificados.
export function Marca() {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#5B3FE0] shadow-sm shadow-[#5B3FE0]/30">
        <svg
          viewBox="0 0 24 24"
          className="h-7 w-7"
          fill="none"
          stroke="#F6EDE0"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 19.25c-1.74-1.23-3.9-1.96-6-1.96-.96 0-1.9.14-2.75.4V5.1A8.8 8.8 0 0 1 6 4.5c2.1 0 4.26.73 6 1.96" />
          <path d="M12 19.25c1.74-1.23 3.9-1.96 6-1.96.96 0 1.9.14 2.75.4V5.1A8.8 8.8 0 0 0 18 4.5c-2.1 0-4.26.73-6 1.96" />
          <path d="M12 6.46v12.79" />
        </svg>
      </div>
      <div className="flex flex-col gap-1">
        <p className={`${fraunces.className} text-3xl font-semibold text-[#2B2440]`}>
          Libralia
        </p>
        <p className="text-sm text-[#2B2440]/60">Tu biblioteca. A tu manera.</p>
      </div>
    </div>
  );
}
