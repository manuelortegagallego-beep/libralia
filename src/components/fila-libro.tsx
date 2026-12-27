import Link from "next/link";
import type { ReactNode } from "react";
import { IconoLibro } from "./iconos";
import { portadaNormalizada } from "@/lib/portadas";

// La fila de un libro dentro de una lista (18-12-2026).
//
// Había siete listados de libros y cada uno medía su portada a ojo: 50x70 en
// Inicio, 45x63 en Biblioteca, Buscar y la estantería de un contacto, 41x58 en
// Actividad y 40x56 en "Sus lecturas" y en Perfil. El mismo libro cambiaba de
// tamaño al pasar de una pantalla a otra. Aquí está la medida buena, la de
// "Últimos leídos" de Inicio, y un único sitio donde cambiarla.
//
// El marco NO lo pone este componente: lo pone cada pantalla, porque unas van
// en una sola tarjeta con separadores (CLAUDE.md §12) y otras en tarjetas
// sueltas. Lo que se unifica es lo de dentro.

// Portada (o su hueco) a la medida de la lista. Se usa suelta en las tarjetas
// de Actividad, que no son filas de libro sino de evento.
export function PortadaLibro({ url }: { url?: string | null }) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- portada externa, no descargada: ver CLAUDE.md §6.
      <img
        src={portadaNormalizada(url) ?? url}
        alt=""
        className="h-[70px] w-[50px] flex-none rounded-[6px] object-cover"
      />
    );
  }
  return (
    <div className="flex h-[70px] w-[50px] flex-none items-center justify-center rounded-[6px] bg-[#EDE7FB] text-[#5B3FE0]">
      <IconoLibro />
    </div>
  );
}

export function FilaLibro({
  href,
  portada,
  titulo,
  autor,
  extra,
  acciones,
  debajo,
}: {
  // Sin href la fila no enlaza a ninguna parte: es el caso de un resultado
  // del catálogo externo, que todavía no tiene ficha porque no está en
  // nuestra base.
  href?: string;
  portada?: string | null;
  titulo: ReactNode;
  // Ya montado por quien llama: unas listas ponen "Autor · Año" y otras solo
  // el autor (CLAUDE.md §12). Sin autor se dice que no se sabe, que es
  // distinto de dejar el hueco en blanco.
  autor?: string | null;
  // Tercera línea: la fecha y la nota en Inicio, los chips en Biblioteca, las
  // estrellas en la estantería de un contacto, "N contactos lo han leído" en
  // Sus lecturas. Nunca debe llevar enlaces: va dentro del enlace a la ficha.
  extra?: ReactNode;
  // Los botones de "llevarme este libro". Van fuera del enlace —un <a> o un
  // <button> dentro de otro <a> es HTML inválido y rompe el teclado— y en
  // vertical, a la derecha.
  acciones?: ReactNode;
  // A lo ancho y debajo de todo: las reseñas de cada lectura.
  debajo?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-[6px]">
      <div className="flex items-center gap-3">
        {(() => {
          const dentro = (
            <>
              <PortadaLibro url={portada} />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <p className="truncate text-[13px] font-bold leading-4 text-[#2B2440]">{titulo}</p>
                <p className="truncate text-[11px] leading-[13px] text-[#6B7280]">
                  {autor || "Autor desconocido"}
                </p>
                {extra}
              </div>
            </>
          );
          return href ? (
            <Link href={href} className="flex min-w-0 flex-1 items-center gap-3 transition hover:opacity-80">
              {dentro}
            </Link>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-3">{dentro}</div>
          );
        })()}
        {acciones && (
          <div className="flex flex-none flex-col items-end gap-[5px]">{acciones}</div>
        )}
      </div>
      {debajo}
    </div>
  );
}
