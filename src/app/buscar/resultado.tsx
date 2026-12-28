"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import { guardarDesdeBusqueda } from "@/lib/busqueda-actions";
import type { LibroMio } from "@/lib/duplicados";
import { LeidoForm } from "@/app/libros/[id]/leido/leido-form";
import { TarjetaLibro, PieTarjeta } from "@/components/tarjeta-libro";
import { PortadaGrande } from "@/components/portada-grande";
import type { Visibilidad } from "@/lib/visibilidad";

// Los resultados de /buscar, en rejilla de tres (28-12-2026).
//
// Era la última lista de libros con el diseño viejo de fila (CLAUDE.md §12):
// portada de 50×70 a la izquierda y un botón "Añadir" a la derecha. Ahora se
// lee como Biblioteca, la estantería de un contacto y Mi perfil — tres por
// fila, portada de 104×146 —, que es lo que hace que un libro se vea igual
// en toda la app.
//
// LO QUE NO CAMBIA es el flujo del 19-12-2026: elegir un resultado NO navega
// a ninguna parte. Pulsar la tarjeta despliega aquí mismo el formulario de
// alta entero —estado, fecha, valoración, reseña, nota y visibilidad— y al
// guardar se vuelve a /buscar, a esta misma tarjeta, que para entonces ya
// dice "En tu biblioteca".
//
// NO ES UN MODAL, y por el mismo motivo de §5.8 que entonces: el formulario
// es largo y a 390 px un diálogo lo dejaría con scroll propio. Tampoco es el
// modal de libro del resto de la app (§12), que sirve para decidir entre
// cuatro botones y no para rellenar diez campos.
//
// MIENTRAS UNO ESTÁ ABIERTO, LOS DEMÁS SE ESCONDEN. En una rejilla no hay
// "debajo de la fila": el formulario tiene que ocupar las tres columnas, y
// dejar media rejilla alrededor de un formulario desplegado es ruido justo
// cuando hay que leer con atención. Por eso el estado vive aquí arriba, en un
// contexto, y no dentro de cada tarjeta: solo puede haber uno abierto.

const Abierto = createContext<{
  abierto: string | null;
  setAbierto: (v: string | null) => void;
}>({ abierto: null, setAbierto: () => {} });

export function ListaResultados({ children }: { children: ReactNode }) {
  const [abierto, setAbierto] = useState<string | null>(null);
  return (
    <Abierto.Provider value={{ abierto, setAbierto }}>
      <ul className="grid grid-cols-3 items-stretch gap-x-[10px] gap-y-[18px]">
        {children}
      </ul>
    </Abierto.Provider>
  );
}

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
  // Identifica la tarjeta en la URL (`#r-…`), para volver a ella al guardar.
  clave: string;
  // Solo los libros que ya están en nuestra base tienen ficha. Los de Google
  // llevan a la vista previa, que no escribe nada en el catálogo.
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
  const { abierto, setAbierto } = useContext(Abierto);
  const yoAbierto = abierto === clave;
  // `hidden` y no dejar de pintarlo: así el ancla `#r-…` sigue existiendo en
  // el documento y volver de guardar sigue aterrizando donde tocaba.
  if (abierto !== null && !yoAbierto) {
    return <li id={`r-${clave}`} className="hidden" />;
  }

  if (yoAbierto) {
    return (
      <li id={`r-${clave}`} className="col-span-3 scroll-mt-4">
        <div className="flex flex-col gap-[11px] rounded-2xl border border-[#F3F4F6] bg-[#FAFAFA] p-[13px]">
          {/* La cabecera la pinta la lista, no el formulario: `compacto` se la
              quita porque en la versión de fila ya estaba arriba. Aquí hace
              falta, y con la portada grande — desde la búsqueda se llega sin
              haber visto el libro en ningún momento (§5.7). */}
          <div className="flex items-start gap-3">
            <span className="flex-none">
              <PortadaGrande url={portada} />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
              <p className="text-[15px] font-bold leading-[19px] text-[#2B2440]">{titulo}</p>
              <p className="text-[12px] leading-[15px] text-[#6B7280]">
                {autor || "Autor desconocido"}
              </p>
              {href && (
                <Link
                  href={href}
                  className="w-fit text-[11px] font-semibold leading-[14px] text-[#5B3FE0] hover:underline"
                >
                  Ver la ficha
                </Link>
              )}
            </div>
          </div>

          {yaTienes && (
            <p className="rounded-xl border border-[#F3D9BE] bg-[#FDEFE2] px-[10px] py-[7px] text-[11px] leading-[15px] text-[#6B5B4A]">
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

          <LeidoForm
            action={guardarDesdeBusqueda}
            compacto
            camposOcultos={campos}
            alCancelar={() => setAbierto(null)}
            estadoInicial={estadoInicial}
            titulo={titulo}
            portada={portada}
            autor={autor}
            maxVisibilidad={maxVisibilidad}
            hoy={hoy}
            volver={volver}
          />
        </div>
      </li>
    );
  }

  return (
    <TarjetaLibro
      id={`r-${clave}`}
      // Si ya lo tienes, la tarjeta lleva a su ficha, que es lo único que
      // queda por hacer con él. Si no, abre el alta.
      href={href ?? "#"}
      alPulsar={yaLoTengo ? undefined : () => setAbierto(clave)}
      portada={portada}
      titulo={titulo}
      autor={autor}
      pie={
        yaLoTengo ? (
          <span className="w-fit rounded-full bg-[#EDE7FB] px-2 py-[2px] text-[9px] font-semibold leading-[13px] text-[#5B3FE0]">
            En tu biblioteca
          </span>
        ) : (
          tercera && <PieTarjeta>{tercera}</PieTarjeta>
        )
      }
      // El aviso de duplicado, recortado. Entero y con su enlace se lee al
      // abrir el alta, que es cuando hay que decidir.
      debajo={
        yaTienes && !yaLoTengo ? (
          <p className="text-[10px] leading-[13px] text-[#B45309]">
            Ya tienes uno con este título
          </p>
        ) : undefined
      }
    />
  );
}
