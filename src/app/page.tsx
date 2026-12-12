import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { Pantalla } from "@/components/pantalla";
import { fraunces } from "@/lib/fuentes";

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
    <Pantalla titulo={`Hola, ${nombre}`} cabecera>
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-gray-700">Seguir leyendo</h2>
        {libros.length === 0 ? (
          <p className="text-gray-600">
            No tienes ningún libro empezado.{" "}
            <Link href="/buscar" className="font-medium text-[#5B3FE0] hover:underline">
              Busca uno para empezar
            </Link>
            .
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {libros.map((libro) => {
              const autor = (libro.works?.work_contributors ?? [])
                .filter((c) => c.role === "author")
                .sort((a, b) => a.position - b.position)[0]?.persons?.name;
              const portada = libro.works?.editions?.find((e) => e.cover_url)?.cover_url;

              return (
                <li key={libro.id}>
                  <Link
                    href={`/libros/${libro.works?.id}`}
                    className="flex items-center gap-3 rounded-2xl border border-gray-100 p-2 transition hover:border-gray-200 hover:bg-gray-50"
                  >
                    {portada ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={portada} alt="" className="h-16 w-12 flex-none rounded-lg object-cover" />
                    ) : (
                      <div className="h-16 w-12 flex-none rounded-lg bg-[#EDE7FB]" />
                    )}
                    <div className="flex min-w-0 flex-col">
                      <p className="truncate font-medium text-[#2B2440]">
                        {libro.works?.title_es || libro.works?.original_title}
                      </p>
                      <p className="truncate text-sm text-gray-500">{autor || "Autor desconocido"}</p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-gray-700">Accesos rápidos</h2>
        <div className="flex flex-wrap gap-2">
          <Acceso href="/buscar">Añadir un libro</Acceso>
          <Acceso href="/biblioteca">Mi biblioteca</Acceso>
          <Acceso href="/actividad">Actividad</Acceso>
        </div>
      </section>
    </Pantalla>
  );
}

function Acceso({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-[#2B2440] transition hover:bg-gray-50"
    >
      {children}
    </Link>
  );
}

function Bienvenida() {
  return (
    <main className="flex min-h-screen flex-col items-center bg-gradient-to-b from-[#FDEFE2] via-[#FAE0C7] to-[#F6D4AE] px-6 py-10 text-center">
      <div className="flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-4">
        <Image
          src="/img/logo-libro.png"
          alt=""
          width={1024}
          height={1024}
          priority
          className="h-20 w-20"
        />
        <h1 className={`${fraunces.className} text-3xl font-semibold text-[#2B2440]`}>Libralia</h1>
        <p className="text-[#2B2440]/60">Tu biblioteca. A tu manera.</p>
        <Image
          src="/img/ilustracion-home.png"
          alt=""
          width={1152}
          height={864}
          className="w-full max-w-xs"
        />
        <div className="mt-2 flex gap-3">
          <Link
            href="/login"
            className="rounded-full bg-[#5B3FE0] px-5 py-2.5 font-medium text-white transition hover:bg-[#4B32C4]"
          >
            Iniciar sesión
          </Link>
          <Link
            href="/registro"
            className="rounded-full border border-[#2B2440]/15 px-5 py-2.5 font-medium text-[#2B2440] transition hover:bg-white/50"
          >
            Crear cuenta
          </Link>
        </div>
      </div>
    </main>
  );
}
