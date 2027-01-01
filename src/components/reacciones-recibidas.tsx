import Link from "next/link";
import { TIPOS_REACCION, type ReaccionesEvento } from "@/lib/reacciones";
import { IconoReaccion } from "./iconos";

// Las reacciones que te han dejado a ti, en la ficha de tu propio libro.
//
// Hace falta porque el feed solo enseña lo de los demás: quien recibe una
// reacción no la vería en ninguna parte hasta que haya notificaciones (que
// siguen aplazadas). Aquí es de solo lectura; sobre lo tuyo no se reacciona.
export function ReaccionesRecibidas({
  alta,
  lectura,
}: {
  alta: ReaccionesEvento | undefined;
  lectura: ReaccionesEvento | undefined;
}) {
  const lineas = TIPOS_REACCION.map((t) => ({
    ...t,
    gente: [...(alta?.porTipo[t.kind] ?? []), ...(lectura?.porTipo[t.kind] ?? [])],
  })).filter((l) => l.gente.length > 0);

  if (lineas.length === 0) return null;

  return (
    <div className="flex flex-col gap-[5px]">
      <p className="text-[13px] font-bold leading-4 text-[#2B2440]">
        Reacciones de quien te sigue
      </p>
      {lineas.map((l) => (
        <p
          key={l.kind}
          className="flex flex-wrap items-center gap-[4px] text-[11px] leading-[14px] text-[#6B7280]"
        >
          <span style={{ color: l.color }} className="flex-none">
            <IconoReaccion kind={l.kind} className="h-[13px] w-[13px]" />
          </span>
          <span className="sr-only">{l.etiqueta}: </span>
          <span className="min-w-0">
            {l.gente.map((r, i) => (
              <span key={`${l.kind}-${r.userId}-${i}`}>
                {i > 0 && ", "}
                <Link href={`/perfil/${r.username}`} className="hover:underline">
                  {r.nombre}
                </Link>
              </span>
            ))}
          </span>
        </p>
      ))}
    </div>
  );
}
