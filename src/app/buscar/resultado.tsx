import Link from "next/link";
import { rutaDeObra } from "@/lib/obra-url";
import type { ReactNode } from "react";
import { accionDesdeCatalogo } from "@/lib/busqueda-actions";
import type { LibroMio } from "@/lib/duplicados";
import { TarjetaLibro, AccionesTarjeta, PieTarjeta } from "@/components/tarjeta-libro";
import { BotonEnvio } from "@/components/boton-accion";
import { BOTON_ESTADO, REJILLA_ESTADOS } from "@/components/botones";
import {
  IconoCheck,
  IconoCorazon,
  IconoLibro,
  IconoReloj,
} from "@/components/iconos";

// Un resultado de /buscar (29-12-2026).
//
// SE LEE Y SE USA COMO CUALQUIER OTRA LISTA DE LIBROS: tarjeta en rejilla de
// tres, y al pulsarla el modal con "Lo he leído", "Me lo apunto", el botón de
// compra y "Ver ficha completa" (CLAUDE.md §12). Era la última pantalla con
// su propia manera de añadir un libro.
//
// ESTO DEROGA el formulario desplegado dentro de la lista (19-12-2026), que
// buscaba ahorrar una pantalla y acabó siendo una excepción: en todas las
// demás listas se pulsa un libro y salen sus botones, y aquí salía un
// formulario de diez campos. El formulario no se ha perdido: "Lo he leído"
// lleva a `/libros/[id]/leido`, que es el mismo de siempre y el que usan
// Actividad y la estantería de un contacto.
//
// Sigue habiendo un sitio con el formulario entero: la vista previa de un
// volumen de Google (`/catalogo/google/[id]`), donde ya has entrado a mirar.
//
// LA DIFERENCIA ENTRE LOS DOS TIPOS DE RESULTADO está solo en los botones.
// Uno de casa ya es una obra, así que lleva los `AccionesTarjeta` de toda la
// app. Uno de Google todavía no existe en nuestro catálogo: sus botones pasan
// por `accionDesdeCatalogo`, que lo da de alta y a partir de ahí hace lo
// mismo. Los datos viajan en campos ocultos, ya vistos en pantalla, para no
// volver a preguntarle a Google al guardar.

export function TarjetaResultado({
  clave,
  workId,
  href,
  portada,
  titulo,
  autor,
  isbn13,
  tercera,
  yaLoTengo,
  yaTienes,
  campos,
  volver,
  estadoInicial,
}: {
  // Identifica la tarjeta en la URL (`#r-…`), para volver a ella al guardar.
  clave: string;
  // Solo los resultados de casa son ya una obra nuestra.
  workId?: string;
  // La ficha, o la vista previa si viene de Google.
  href?: string;
  portada: string | null;
  titulo: string;
  autor: string | null;
  isbn13?: string | null;
  tercera?: ReactNode;
  yaLoTengo: boolean;
  // Un libro TUYO que se llama igual, cuando no es este mismo. Avisa, no
  // impide: dos libros distintos pueden llamarse igual (§5.2).
  yaTienes?: LibroMio | null;
  // `work_id`, o los datos del catálogo para poder crear la obra al guardar.
  campos: ReactNode;
  volver: string;
  // De `/buscar?estado=`, que es como llegan los "+ Añadir" de Biblioteca
  // (CLAUDE.md §5.2): decide con qué chip nace el formulario de "Leído".
  estadoInicial?: "leido" | "pendiente" | "lo_quiero";
}) {
  const ancla = `${volver.split("#")[0]}#r-${clave}`;

  return (
    <TarjetaLibro
      id={`r-${clave}`}
      conModal
      workId={workId}
      href={href ?? (workId ? `/libros/${workId}` : "/buscar")}
      portada={portada}
      titulo={titulo}
      autor={autor}
      isbn13={isbn13}
      pie={tercera ? <PieTarjeta>{tercera}</PieTarjeta> : undefined}
      enMiBiblioteca={yaLoTengo}
      acciones={
        yaLoTengo ? (
          // Ya es tuyo: lo único que queda por hacer con él está en su ficha.
          <p className="rounded-full bg-[#EDE7FB] px-4 py-[11px] text-center text-[12px] font-semibold leading-[15px] text-[#5B3FE0]">
            Ya está en tu biblioteca
          </p>
        ) : workId ? (
          <AccionesTarjeta workId={workId} titulo={titulo} volver={ancla} />
        ) : (
          // LOS CUATRO, igual que un resultado de casa (31-12-2026). Hasta
          // hoy aquí solo había dos y "Lo he leído" llevaba al formulario,
          // y es justo donde más se nota: un libro que todavía no está en
          // nuestro catálogo es el caso corriente de quien añade su primero.
          // En la misma rejilla 2×2 con iconos que un resultado de casa
          // (02-01-2027): lo que cambia por debajo es la acción, no lo que
          // ve quien mira.
          <div className={REJILLA_ESTADOS}>
            <form action={accionDesdeCatalogo.bind(null, "leido")}>
              {campos}
              <input type="hidden" name="volver" value={ancla} />
              {estadoInicial && (
                <input type="hidden" name="estado_inicial" value={estadoInicial} />
              )}
              <BotonEnvio className={BOTON_ESTADO} aria-label={`He leído «${titulo}»`}>
                <IconoCheck className="h-[17px] w-[17px]" />
                Lo he leído
              </BotonEnvio>
            </form>
            <form action={accionDesdeCatalogo.bind(null, "leyendo")}>
              {campos}
              <input type="hidden" name="volver" value={ancla} />
              <BotonEnvio className={BOTON_ESTADO} aria-label={`Estoy leyendo «${titulo}»`}>
                <IconoLibro className="h-[17px] w-[17px]" />
                Lo estoy leyendo
              </BotonEnvio>
            </form>
            <form action={accionDesdeCatalogo.bind(null, "pendiente")}>
              {campos}
              <input type="hidden" name="volver" value={ancla} />
              <BotonEnvio className={BOTON_ESTADO} aria-label={`Tengo pendiente «${titulo}»`}>
                <IconoReloj className="h-[17px] w-[17px]" />
                Lo tengo pendiente
              </BotonEnvio>
            </form>
            <form action={accionDesdeCatalogo.bind(null, "lo_quiero")}>
              {campos}
              <input type="hidden" name="volver" value={ancla} />
              <BotonEnvio className={BOTON_ESTADO} aria-label={`Me apunto «${titulo}»`}>
                <IconoCorazon className="h-[17px] w-[17px]" />
                Me lo apunto
              </BotonEnvio>
            </form>
          </div>
        )
      }
      // El aviso de duplicado se queda bajo la tarjeta, corto. Entero y con
      // su enlace no cabe en 104 px, y lo que tiene que hacer aquí es que te
      // pares antes de añadir otro igual.
      debajo={
        yaTienes && !yaLoTengo ? (
          <p className="text-[10px] leading-[13px] text-[#B45309]">
            Ya tienes{" "}
            <Link
              href={rutaDeObra({ id: yaTienes.workId, slug: yaTienes.slug })}
              className="font-semibold underline decoration-[#B45309]/40"
            >
              uno con este título
            </Link>
          </p>
        ) : undefined
      }
    />
  );
}
