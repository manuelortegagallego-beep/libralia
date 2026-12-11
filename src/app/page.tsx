import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logout } from "@/lib/auth-actions";

// Esta portada depende siempre de la sesión del usuario: nunca puede ser una
// navegación "instantánea" ni estática. Ver guía de Cache Components de Next.js.
export const instant = false;

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      {/* La sesión depende de cada usuario: nunca se precalcula ni se cachea. */}
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Saludo />
      </Suspense>
    </main>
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
      <>
        <h1 className="text-3xl font-semibold text-gray-900">Anaquel</h1>
        <p className="text-gray-600">Tu biblioteca personal de lecturas.</p>
        <div className="flex gap-3">
          <Link
            href="/login"
            className="rounded-md bg-gray-900 px-4 py-2 font-medium text-white"
          >
            Iniciar sesión
          </Link>
          <Link
            href="/registro"
            className="rounded-md border border-gray-300 px-4 py-2 font-medium text-gray-900"
          >
            Crear cuenta
          </Link>
        </div>
      </>
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("username, display_name")
    .eq("id", user.id)
    .single();

  return (
    <>
      <h1 className="text-2xl font-semibold text-gray-900">
        Hola, {profile?.display_name || profile?.username}
      </h1>
      <p className="text-gray-600">
        Sesión iniciada como @{profile?.username} ({user.email})
      </p>
      <div className="flex gap-3">
        <Link
          href="/biblioteca"
          className="rounded-md bg-gray-900 px-4 py-2 font-medium text-white"
        >
          Mi biblioteca
        </Link>
        <Link
          href="/buscar"
          className="rounded-md border border-gray-300 px-4 py-2 font-medium text-gray-900"
        >
          Buscar
        </Link>
        <Link
          href="/libros/nuevo"
          className="rounded-md border border-gray-300 px-4 py-2 font-medium text-gray-900"
        >
          Añadir un libro
        </Link>
      </div>
      <div className="flex gap-3">
        <Link href="/cuenta" className="text-sm text-gray-500 hover:underline">
          Mi cuenta
        </Link>
        <form action={logout}>
          <button
            type="submit"
            className="rounded-md border border-gray-300 px-4 py-2 font-medium text-gray-900"
          >
            Cerrar sesión
          </button>
        </form>
      </div>
    </>
  );
}
