import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BotonPrincipal, EstadoVacio } from "@/components/pantalla";
import { FilaLibro } from "@/components/fila-libro";
import { BOTON_ACCION_LIBRO } from "@/components/botones";
import { BotonEnvio, EnlaceAccion } from "@/components/boton-accion";
import { actualizarEstado } from "@/lib/libros-actions";
import { buscarPortadas } from "@/lib/actividad";
import { obrasEnMiBiblioteca } from "@/lib/reacciones";
import { idsDeMisContactos, librosMasLeidosPorContactos } from "@/lib/lecturas-contactos";

// Mismo botón que en las tarjetas de Actividad: los dos llevan el libro a TU
// biblioteca por las acciones de siempre, así que pasan por la pantalla de
// compartir y ninguno sale si ya lo tienes.

// A dónde vuelven "Lo he leído" y "Me lo apunto". Va codificado porque viaja
// dentro de un parámetro de la URL.
//
// SIN ANCLA, al revés que en Actividad y en la estantería de un contacto:
// aquí son cinco filas en una pantalla corta y no hay sitio donde perderse,
// y sobre todo un destino que solo se diferencia de la URL actual en el
// `#hash` no provoca petición nueva —el navegador se limita a mover el
// scroll—, así que la lista seguía ofreciendo "Me lo apunto" sobre un libro
// que ya era tuyo. Volviendo a la misma URL exacta, sí se vuelve a pintar.
const RUTA_VOLVER = "/contactos?tab=lecturas";
const VOLVER = encodeURIComponent(RUTA_VOLVER);

// Lo que más leen tus contactos.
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
        titulo={contactos.length === 0 ? "Aún no tienes contactos" : "Nada que enseñar todavía"}
        texto={
          contactos.length === 0 ? (
            <>Cuando tengas contactos, aquí verás lo que más leen.</>
          ) : (
            <>
              Tus contactos no han marcado ningún libro como leído, o no
              comparten su biblioteca contigo.
            </>
          )
        }
        accion={
          contactos.length === 0 ? (
            <BotonPrincipal href="/contactos?tab=buscar">Buscar contactos</BotonPrincipal>
          ) : undefined
        }
      />
    );
  }

  const workIds = libros.map((l) => l.workId);
  const [portadas, yaTengo] = await Promise.all([
    buscarPortadas(supabase, workIds),
    obrasEnMiBiblioteca(supabase, workIds, user.id),
  ]);

  return (
    <>
      <h2 className="text-[15px] font-bold leading-[19px] text-[#2B2440]">
        Lo que más leen tus contactos
      </h2>

      <ul className="flex flex-col rounded-2xl border border-[#F3F4F6] px-[11px]">
        {libros.map((libro, i) => {
          const portada = portadas.get(libro.workId) ?? null;
          return (
            <li
              key={libro.workId}
              id={libro.workId}
              className={`py-[11px] ${i > 0 ? "border-t border-[#F3F4F6]" : ""}`}
            >
              <FilaLibro
                href={`/libros/${libro.workId}`}
                portada={portada}
                titulo={libro.titulo}
                autor={libro.autor}
                extra={
                  <p className="text-[11px] font-semibold leading-[14px] text-[#5B3FE0]">
                    {libro.cuantos === 1
                      ? "1 contacto lo ha leído"
                      : `${libro.cuantos} contactos lo han leído`}
                  </p>
                }
                acciones={
                  yaTengo.has(libro.workId) ? undefined : (
                    <>
                      {/* Los dos vuelven aquí, no a la ficha del libro: se
                          está recorriendo una lista y sacar de ella a quien
                          añade un libro obliga a buscar otra vez dónde iba. */}
                      <EnlaceAccion
                        href={`/libros/${libro.workId}/leido?volver=${VOLVER}`}
                        className={BOTON_ACCION_LIBRO}
                      >
                        Lo he leído
                      </EnlaceAccion>
                      <form action={actualizarEstado.bind(null, libro.workId)}>
                        <input type="hidden" name="estado" value="lo_quiero" />
                        <input type="hidden" name="volver" value={RUTA_VOLVER} />
                        <BotonEnvio className={BOTON_ACCION_LIBRO}>Me lo apunto</BotonEnvio>
                      </form>
                    </>
                  )
                }
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}
