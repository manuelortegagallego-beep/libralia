import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fraunces } from "@/lib/fuentes";
import { Pantalla } from "@/components/pantalla";
import {
  IconoCorazon,
  IconoLibro,
  IconoLibroAbierto,
  IconoMas,
  IconoReloj,
} from "@/components/iconos";
import { BotonGoogle } from "@/components/boton-google";
import {
  BOTON_ACCESO,
  IlustracionAcceso,
  Marca,
  MarcoAcceso,
} from "@/components/acceso";

// Esta portada depende siempre de la sesión del usuario: nunca puede ser una
// navegación "instantánea" ni estática. Ver guía de Cache Components de Next.js.
export const instant = false;

export default function Home() {
  return (
    // La sesión depende de cada usuario: nunca se precalcula ni se cachea.
    <Suspense fallback={<p className="p-6 text-gray-500">Cargando…</p>}>
      <Contenido />
    </Suspense>
  );
}

type EnCurso = {
  id: string;
  works: {
    id: string;
    original_title: string;
    title_es: string | null;
    editions: { cover_url: string | null }[];
    work_contributors: { role: string; position: number; persons: { name: string } | null }[];
  } | null;
};

async function Contenido() {
  // Supabase comprueba la caducidad del token con el reloj: hay que forzar
  // que esto se ejecute en cada petición, nunca durante el prerenderizado.
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return <Bienvenida />;
  }

  const [{ data: profile }, { data: enCurso }] = await Promise.all([
    supabase.from("profiles").select("username, display_name").eq("id", user.id).single(),
    supabase
      .from("user_books")
      .select(
        "id, updated_at, works ( id, original_title, title_es, editions ( cover_url ), work_contributors ( role, position, persons ( name ) ) )"
      )
      .eq("user_id", user.id)
      .eq("reading_status", "reading")
      .order("updated_at", { ascending: false })
      .limit(5)
      .returns<EnCurso[]>(),
  ]);

  const nombre = profile?.display_name || profile?.username;
  const libros = enCurso ?? [];

  return (
    <Pantalla>
      {/* Inicio usa su propio ritmo vertical (22 px), más amplio que el del
          resto de pantallas, así que va todo en un único hijo del marco. */}
      <div className="flex flex-col gap-[22px]">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-[7px]">
            <span className="text-[#5B3FE0]">
              <IconoLibroAbierto />
            </span>
            <p className={`${fraunces.className} text-[25px] font-semibold leading-[31px] text-[#2B2440]`}>
              Libralia
            </p>
          </div>
          <span className="rounded-full bg-[#EDE7FB] px-[10px] py-[6px] text-[9px] font-bold leading-[11px] text-[#5B3FE0]">
            TU ESPACIO LECTOR
          </span>
        </header>

        <section className="flex items-center gap-[7px] overflow-hidden rounded-[20px] bg-[linear-gradient(117.5deg,#F6F0FF_0%,#E3D6FA_93.458%)] py-5 pl-[17px]">
          <div className="flex min-w-0 flex-1 flex-col gap-[7px]">
            <p className="text-[26px] font-bold leading-8 text-[#2B2440]">Hola, {nombre}</p>
            <p className="text-[13px] font-medium leading-4 text-[#554369]">Un capítulo más.</p>
          </div>
          <Image
            src="/img/ilustracion-home.png"
            alt=""
            width={1152}
            height={864}
            priority
            className="h-[120px] w-[174px] flex-none object-contain"
          />
        </section>

        <section className="flex flex-col gap-[11px]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[21px] font-bold leading-[26px] text-[#2B2440]">Seguir leyendo</h2>
            <Link
              href="/biblioteca"
              className="flex-none text-xs font-semibold leading-[15px] text-[#5B3FE0] hover:underline"
            >
              Ver biblioteca
            </Link>
          </div>
          {libros.length === 0 ? (
            <p className="text-[13px] leading-[18px] text-[#6B7280]">
              No tienes ningún libro empezado.{" "}
              <Link href="/buscar" className="font-semibold text-[#5B3FE0] hover:underline">
                Busca uno para empezar
              </Link>
              .
            </p>
          ) : (
            <ul className="flex flex-col gap-[10px]">
              {libros.map((libro) => {
                const autor = (libro.works?.work_contributors ?? [])
                  .filter((c) => c.role === "author")
                  .sort((a, b) => a.position - b.position)[0]?.persons?.name;
                const portada = libro.works?.editions?.find((e) => e.cover_url)?.cover_url;

                return (
                  <li key={libro.id}>
                    <Link
                      href={`/libros/${libro.works?.id}`}
                      className="flex items-center gap-3 rounded-2xl border border-[#F3F4F6] px-[11px] py-3 transition hover:bg-gray-50"
                    >
                      {portada ? (
                        // eslint-disable-next-line @next/next/no-img-element -- portada externa, no descargada: ver CLAUDE.md §6.
                        <img
                          src={portada}
                          alt=""
                          className="h-[70px] w-[50px] flex-none rounded-[6px] object-cover"
                        />
                      ) : (
                        <div className="flex h-[70px] w-[50px] flex-none items-center justify-center rounded-[6px] bg-[#EDE7FB] text-[#5B3FE0]">
                          <IconoLibro />
                        </div>
                      )}
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <p className="truncate text-[13px] font-bold leading-4 text-[#2B2440]">
                          {libro.works?.title_es || libro.works?.original_title}
                        </p>
                        <p className="truncate text-[11px] leading-[13px] text-[#6B7280]">
                          {autor || "Autor desconocido"}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-[20px] font-bold leading-6 text-[#2B2440]">Accesos rápidos</h2>
          <div className="flex flex-wrap gap-[7px]">
            <Acceso href="/buscar">
              <IconoMas />
              Añadir
            </Acceso>
            <Acceso href="/biblioteca?estado=pendientes">
              <IconoReloj />
              Pendientes
            </Acceso>
            <Acceso href="/biblioteca?estado=quiero">
              <IconoCorazon />
              Lo quiero
            </Acceso>
          </div>
        </section>
      </div>
    </Pantalla>
  );
}

function Acceso({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="flex items-center justify-center gap-2 rounded-full border border-[#DAD2F8] px-3 py-[10px] text-xs font-semibold leading-[15px] text-[#5B3FE0] transition hover:bg-[#F6F0FF]"
    >
      {children}
    </Link>
  );
}

function Bienvenida() {
  return (
    <MarcoAcceso>
      <div className="flex flex-1 flex-col items-center justify-center gap-[22px] pt-7">
        <Marca grande />
        <IlustracionAcceso />

        <div className="flex w-full flex-col gap-[10px] pt-[10px]">
          <BotonGoogle />

          <Link
            href="/login"
            className={`${BOTON_ACCESO} bg-[#5B3FE0] text-white hover:bg-[#4B32C4]`}
          >
            Iniciar sesión
          </Link>
          <Link
            href="/registro"
            className={`${BOTON_ACCESO} border border-[#5B3FE0] text-[#5B3FE0] hover:bg-white/60`}
          >
            Crear cuenta
          </Link>
        </div>

        <p className="text-xs font-medium leading-[15px] text-[#604861]">
          Un lugar para todas tus lecturas.
        </p>
      </div>
    </MarcoAcceso>
  );
}
