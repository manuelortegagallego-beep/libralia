import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logout } from "@/lib/auth-actions";
import { NavInterna } from "@/components/nav-interna";
import { BarraInferior } from "@/components/barra-inferior";
import { fraunces } from "@/lib/fuentes";

// Esta portada depende siempre de la sesión del usuario: nunca puede ser una
// navegación "instantánea" ni estática. Ver guía de Cache Components de Next.js.
export const instant = false;

export default function Home() {
  return (
    // La sesión depende de cada usuario: nunca se precalcula ni se cachea.
    <Suspense fallback={<p className="p-6 text-gray-500">Cargando…</p>}>
      <Saludo />
    </Suspense>
  );
}

async function Saludo() {
  // Supabase comprueba la caducidad del token con el reloj: hay que forzar
  // que esto se ejecute en cada petición, nunca durante el prerenderizado.
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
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
          <h1 className={`${fraunces.className} text-3xl font-semibold text-[#2B2440]`}>
            Libralia
          </h1>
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

  const { data: profile } = await supabase
    .from("profiles")
    .select("username, display_name")
    .eq("id", user.id)
    .single();

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 pb-28 text-center">
      <NavInterna />
      <h1 className="text-2xl font-semibold text-[#2B2440]">
        Hola, {profile?.display_name || profile?.username}
      </h1>
      <p className="text-gray-600">
        Sesión iniciada como @{profile?.username} ({user.email})
      </p>
      <Link
        href="/biblioteca"
        className="rounded-full bg-[#5B3FE0] px-4 py-2 font-medium text-white transition hover:bg-[#4B32C4]"
      >
        Mi biblioteca
      </Link>
      <form action={logout}>
        <button
          type="submit"
          className="rounded-full border border-gray-200 px-4 py-2 font-medium text-[#2B2440] hover:bg-gray-50"
        >
          Cerrar sesión
        </button>
      </form>
      <BarraInferior />
    </main>
  );
}
