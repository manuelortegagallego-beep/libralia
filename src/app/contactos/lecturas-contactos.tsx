import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BotonPrincipal, EstadoVacio } from "@/components/pantalla";
import {
  AccionesTarjeta,
  PieTarjeta,
  RejillaLibros,
  TarjetaLibro,
} from "@/components/tarjeta-libro";
import { buscarPortadas, buscarSlugs } from "@/lib/actividad";
import { rutaDeObra } from "@/lib/obra-url";
import { obrasEnMiBiblioteca } from "@/lib/reacciones";
import { idsDeMisContactos, librosMasLeidosPorContactos } from "@/lib/lecturas-contactos";

// Mismos botones que en las tarjetas de la portada: los dos llevan el libro a
// TU biblioteca por las acciones de siempre, y ninguno sale si ya lo tienes.

// A dónde vuelven "Lo he leído" y "Me lo apunto".
//
// SIN ANCLA, al revés que en Actividad y en la estantería de un contacto:
// aquí son nueve tarjetas en una pantalla corta y no hay sitio donde
// perderse, y sobre todo un destino que solo se diferencia de la URL actual
// en el `#hash` no provoca petición nueva —el navegador se limita a mover el
// scroll—, así que la lista seguía ofreciendo "Me lo apunto" sobre un libro
// que ya era tuyo. Volviendo a la misma URL exacta, sí se vuelve a pintar.
const RUTA_VOLVER = "/contactos?tab=lecturas";

// Lo que más leen quienes sigues.
//
// PRIVACIDAD (CLAUDE.md §4.9): el recuento sale de una consulta hecha con el
// cliente del usuario, así que RLS ya ha quitado lo que no puede ver. Ver
// src/lib/lecturas-contactos.ts.
//
// A diferencia de Actividad, aquí "Me lo apunto" y "También lo leí" NO avisan
// a nadie: el aviso necesita un evento concreto del feed detrás, y esto es un
// recuento de varias personas sin un "quién lo publicó".
export async function LecturasDeContactos() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const contactos = await idsDeMisContactos(supabase, user.id);
  const libros = await librosMasLeidosPorContactos(supabase, contactos);

  if (libros.length === 0) {
    return (
      <EstadoVacio
        titulo={contactos.length === 0 ? "Todavía no sigues a nadie" : "Nada que enseñar todavía"}
        texto={
          contactos.length === 0 ? (
            <>Cuando sigas a alguien, aquí verás lo que más leen.</>
          ) : (
            <>
              Quienes sigues no han marcado ningún libro como leído, o no
              comparten su biblioteca contigo.
            </>
          )
        }
        accion={
          contactos.length === 0 ? (
            <BotonPrincipal href="/buscar?tipo=personas">Buscar lectores</BotonPrincipal>
          ) : undefined
        }
      />
    );
  }

  const workIds = libros.map((l) => l.workId);
  const [portadas, slugs, yaTengo] = await Promise.all([
    buscarPortadas(supabase, workIds),
    buscarSlugs(supabase, workIds),
    obrasEnMiBiblioteca(supabase, workIds, user.id),
  ]);

  return (
    <>
      <h2 className="text-[15px] font-bold leading-[19px] text-[#2B2440]">
        Lo que más leen quienes sigues
      </h2>

      <RejillaLibros>
        {libros.map((libro) => {
          const portada = portadas.get(libro.workId) ?? null;
          return (
            <TarjetaLibro
              key={libro.workId}
              id={libro.workId}
              conModal
              enMiBiblioteca={yaTengo.has(libro.workId)}
              workId={libro.workId}
              href={rutaDeObra({ id: libro.workId, slug: slugs.get(libro.workId) ?? null })}
              portada={portada}
              titulo={libro.titulo}
              autor={libro.autor}
              // El recuento, a secas. "3 contactos lo han leído" no cabe en
              // 104 px y se recortaría justo donde está el dato; el titular
              // de la sección ya dice de qué va.
              pie={
                <PieTarjeta>
                  {libro.cuantos === 1 ? "1 lector" : `${libro.cuantos} lectores`}
                </PieTarjeta>
              }
              // Los dos vuelven aquí, no a la ficha del libro: se está
              // recorriendo una lista y sacar de ella a quien añade un libro
              // obliga a buscar otra vez dónde iba.
              //
              // SIN `aviso`, a propósito: detrás de esta tarjeta no hay el
              // evento de nadie sino un recuento de varias personas, así que
              // no hay a quién notificar (CLAUDE.md §4.15).
              acciones={
                yaTengo.has(libro.workId) ? undefined : (
                  <AccionesTarjeta
                    workId={libro.workId}
                    titulo={libro.titulo}
                    volver={RUTA_VOLVER}
                  />
                )
              }
            />
          );
        })}
      </RejillaLibros>
    </>
  );
}
