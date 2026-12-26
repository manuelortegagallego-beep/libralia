"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { guardarDesdeBusqueda } from "@/lib/busqueda-actions";
import type { LibroMio } from "@/lib/duplicados";
import { LeidoForm } from "@/app/libros/[id]/leido/leido-form";
import { FilaLibro } from "@/components/fila-libro";
import { BOTON_ACCION_LIBRO } from "@/components/botones";
import type { Visibilidad } from "@/lib/visibilidad";

// Una fila de resultados de /buscar (19-12-2026).
//
// Antes elegir un resultado eran dos pantallas: la ficha del libro, donde se
// decidía a qué lista iba, y después el formulario de la lectura. Dos cargas
// para guardar un libro que acabas de encontrar. Ahora la fila despliega ese
// mismo formulario aquí abajo, sin navegar; al guardar se vuelve a /buscar,
// a esta misma fila, que para entonces ya dice "En tu biblioteca".
//
// No es un modal (§5.8): es la propia lista la que crece. El formulario es
// largo y a 390 px un diálogo lo dejaría con scroll propio.

type Estado = "leido" | "pendiente" | "lo_quiero";

export function FilaResultado({
  clave,
  href,
  portada,
  titulo,
  autor,
  tercera,
  yaLoTengo,
  yaTienes,
  campos,
  volver,
  maxVisibilidad,
  hoy,
  estadoInicial,
}: {
  // Identifica la fila en la URL (`#r-…`), para volver a ella al guardar.
  clave: string;
  // Solo los libros que ya están en nuestra base tienen ficha.
  href?: string;
  portada: string | null;
  titulo: string;
  autor: string | null;
  tercera?: ReactNode;
  yaLoTengo: boolean;
  // Un libro TUYO que se llama igual, cuando no es este mismo. Avisa, no
  // impide: dos libros distintos pueden llamarse igual, así que "Añadir"
  // sigue estando. Ver src/lib/duplicados.ts.
  yaTienes?: LibroMio | null;
  // `work_id`, o los datos del catálogo para poder crear la obra al guardar.
  campos: ReactNode;
  volver: string;
  maxVisibilidad: Visibilidad;
  hoy: string;
  estadoInicial: Estado;
}) {
  const [abierto, setAbierto] = useState(false);

  return (
    <li id={`r-${clave}`} className="scroll-mt-4 py-[9px]">
      <FilaLibro
        href={href}
        portada={portada}
        titulo={titulo}
        autor={autor}
        extra={
          yaLoTengo ? (
            <span className="w-fit rounded-full bg-[#EDE7FB] px-2 py-[3px] text-[10px] font-semibold leading-[13px] text-[#5B3FE0]">
              En tu biblioteca
            </span>
          ) : (
            tercera
          )
        }
        acciones={
          yaLoTengo ? undefined : (
            <button
              type="button"
              onClick={() => setAbierto((v) => !v)}
              aria-expanded={abierto}
              aria-label={abierto ? `Cerrar «${titulo}»` : `Añadir «${titulo}»`}
              className={BOTON_ACCION_LIBRO}
            >
              {abierto ? "Cerrar" : "Añadir"}
            </button>
          )
        }
        debajo={
          <>
            {yaTienes && !yaLoTengo && (
              <p className="mt-[7px] rounded-xl border border-[#F3D9BE] bg-[#FDEFE2] px-[10px] py-[7px] text-[11px] leading-[15px] text-[#6B5B4A]">
                Ya tienes{" "}
                <Link
                  href={`/libros/${yaTienes.workId}`}
                  className="font-semibold text-[#5B3FE0] hover:underline"
                >
                  «{yaTienes.titulo}»
                </Link>
                {yaTienes.autor ? `, de ${yaTienes.autor}` : ""}. Si no es el mismo libro,
                puedes añadirlo igual.
              </p>
            )}
            {abierto ? (
            <div className="mt-[9px] rounded-2xl border border-[#F3F4F6] bg-[#FAFAFA] p-[11px]">
              <LeidoForm
                action={guardarDesdeBusqueda}
                compacto
                camposOcultos={campos}
                alCancelar={() => setAbierto(false)}
                estadoInicial={estadoInicial}
                titulo={titulo}
                portada={portada}
                autor={autor}
                maxVisibilidad={maxVisibilidad}
                hoy={hoy}
                volver={volver}
              />
            </div>
          ) : null}
          </>
        }
      />
    </li>
  );
}
