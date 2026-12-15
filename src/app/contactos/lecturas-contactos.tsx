import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BotonPrincipal, EstadoVacio } from "@/components/pantalla";
import { IconoLibro } from "@/components/iconos";
import { actualizarEstado } from "@/lib/libros-actions";
import { buscarPortadas } from "@/lib/actividad";
import { obrasEnMiBiblioteca } from "@/lib/reacciones";
import { idsDeMisContactos, librosMasLeidosPorContactos } from "@/lib/lecturas-contactos";

// Mismo botón que en las tarjetas de Actividad: los dos llevan el libro a TU
// biblioteca por las acciones de siempre, así que pasan por la pantalla de
// compartir y ninguno sale si ya lo tienes.
const BOTON =
  "rounded-full border border-[#DAD2F8] px-[11px] py-[5px] text-[11px] font-semibold leading-[14px] text-[#5B3FE0] transition hover:bg-[#EDE7FB]";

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
              className={`flex flex-col gap-[8px] py-[11px] ${
                i > 0 ? "border-t border-[#F3F4F6]" : ""
              }`}
            >
              <div className="flex items-start gap-[10px]">
                <Link href={`/libros/${libro.workId}`} className="flex-none" tabIndex={-1}>
                  {portada ? (
                    // eslint-disable-next-line @next/next/no-img-element -- portada externa, no descargada: ver CLAUDE.md §6.
                    <img
                      src={portada}
                      alt=""
                      className="h-[56px] w-[40px] rounded-[5px] object-cover"
                    />
                  ) : (
                    <div className="flex h-[56px] w-[40px] items-center justify-center rounded-[5px] bg-[#EDE7FB] text-[#5B3FE0]">
                      <IconoLibro className="h-4 w-4" />
                    </div>
                  )}
                </Link>

                <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
                  <Link
                    href={`/libros/${libro.workId}`}
                    className="truncate text-[13px] font-bold leading-4 text-[#2B2440] hover:underline"
                  >
                    {libro.titulo}
                  </Link>
                  {libro.autor && (
                    <p className="truncate text-[11px] leading-[14px] text-[#6B7280]">
                      {libro.autor}
                    </p>
                  )}
                  <p className="text-[11px] font-semibold leading-[14px] text-[#5B3FE0]">
                    {libro.cuantos === 1
                      ? "1 contacto lo ha leído"
                      : `${libro.cuantos} contactos lo han leído`}
                  </p>
                </div>
              </div>

              {!yaTengo.has(libro.workId) && (
                <div className="flex flex-wrap items-center gap-[6px]">
                  <Link href={`/libros/${libro.workId}/leido`} className={BOTON}>
                    También lo leí
                  </Link>
                  <form action={actualizarEstado.bind(null, libro.workId)}>
                    <input type="hidden" name="estado" value="lo_quiero" />
                    <button type="submit" className={BOTON}>
                      Me lo apunto
                    </button>
                  </form>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
