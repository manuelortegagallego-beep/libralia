import Link from "next/link";
import { Avatar } from "./avatar";
import { Estrellas } from "./iconos";
import type { ResenaDeContacto } from "@/lib/resenas-contactos";

// Lo que han escrito otros sobre este libro, en su ficha (28-12-2026).
//
// Es el sitio donde una reseña ajena se lee ENTERA. En la estantería de un
// contacto, que va en rejilla de tres, solo cabe un recorte de tres líneas.
//
// El nombre enlaza a su perfil, como en todas partes (CLAUDE.md §12), y las
// reseñas con spoiler van plegadas, igual que en Actividad.
export function ResenasDeContactos({ resenas }: { resenas: ResenaDeContacto[] }) {
  if (resenas.length === 0) return null;

  return (
    <div className="flex flex-col gap-[7px]">
      <p className="text-[13px] font-bold leading-4 text-[#2B2440]">
        Lo que dicen otros lectores
      </p>
      <ul className="flex flex-col rounded-2xl border border-[#F3F4F6] px-[11px]">
        {resenas.map((r, i) => (
          <li
            key={r.id}
            className={`flex gap-[9px] py-[11px] ${i > 0 ? "border-t border-[#F3F4F6]" : ""}`}
          >
            <Link href={`/perfil/${r.username}`} className="flex-none">
              <Avatar url={r.avatar} displayName={r.nombre} username={r.username} />
            </Link>
            <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
              <p className="flex flex-wrap items-center gap-x-[6px] gap-y-[2px]">
                <Link
                  href={`/perfil/${r.username}`}
                  className="text-[12px] font-bold leading-[15px] text-[#2B2440] hover:underline"
                >
                  {r.nombre}
                </Link>
                {r.rating !== null && <Estrellas valor={r.rating} tam={11} etiqueta={false} />}
              </p>
              <ResenaTexto texto={r.texto} spoilers={r.spoilers} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// El cuerpo de la reseña. Se exporta porque lo comparte la tarjeta de la
// estantería de un contacto, donde va recortado a tres líneas: así el pliegue
// de spoilers se escribe una sola vez.
export function ResenaTexto({
  texto,
  spoilers,
  recorte,
}: {
  texto: string;
  spoilers: boolean;
  // Número de líneas antes de cortar con "…". Sin él, la reseña va entera.
  recorte?: 2 | 3;
}) {
  const clases = `whitespace-pre-wrap text-[11px] leading-[14px] text-[#555064] ${
    recorte === 2 ? "line-clamp-2" : recorte === 3 ? "line-clamp-3" : ""
  }`;

  if (spoilers) {
    return (
      <details className="text-[11px] leading-[14px]">
        {/* El rótulo se acorta en la tarjeta: "Contiene spoilers · mostrar
            reseña" ocupa tres líneas en 104 px y descuadra la rejilla. */}
        <summary className="cursor-pointer text-[#6B7280]">
          {recorte ? "Spoilers · mostrar" : "Contiene spoilers · mostrar reseña"}
        </summary>
        {/* Abierta va entera aunque haya recorte: el que la despliega la
            quiere leer, y ahí ya no estorba a la rejilla. */}
        <p className="mt-1 whitespace-pre-wrap text-[#555064]">«{texto}»</p>
      </details>
    );
  }

  return <p className={clases}>«{texto}»</p>;
}
