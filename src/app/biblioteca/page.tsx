import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { describeEstado } from "@/lib/estado-lectura";

// La biblioteca es siempre la del usuario que la ve: nunca es estática.
export const instant = false;

export default function BibliotecaPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-gray-900">Mi biblioteca</h1>
        <div className="flex gap-2">
          <Link
            href="/buscar"
            className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
          >
            Buscar
          </Link>
          <Link
            href="/libros/nuevo"
            className="rounded-md bg-gray-900 px-3 py-2 text-sm font-medium text-white"
          >
            + Añadir libro
          </Link>
        </div>
      </div>

      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Lista />
      </Suspense>
    </main>
  );
}

type Fila = {
  id: string;
  reading_status: "to_read" | "reading" | "read" | "abandoned";
  ownership: "not_owned" | "owned" | "borrowed";
  works: { id: string; original_title: string; title_es: string | null; first_year: number | null } | null;
};

async function Lista() {
  // Fuerza esta sección a ejecutarse siempre en cada petición (nunca en el
  // prerenderizado estático): depende de la sesión del usuario que la ve.
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: libros } = await supabase
    .from("user_books")
    .select(
      "id, reading_status, ownership, created_at, works ( id, original_title, title_es, first_year )"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .returns<Fila[]>();

  if (!libros || libros.length === 0) {
    return (
      <p className="text-gray-600">
        Todavía no has añadido ningún libro.{" "}
        <Link href="/libros/nuevo" className="underline">
          Añade el primero
        </Link>
        .
      </p>
    );
  }

  return (
    <ul className="flex flex-col divide-y divide-gray-200">
      {libros.map((libro) => (
        <li key={libro.id} className="flex items-center justify-between py-3">
          <Link href={`/libros/${libro.works?.id}`} className="text-gray-900 hover:underline">
            {libro.works?.title_es || libro.works?.original_title}
            {libro.works?.first_year ? ` (${libro.works.first_year})` : ""}
          </Link>
          <span className="text-sm text-gray-500">{describeEstado(libro)}</span>
        </li>
      ))}
    </ul>
  );
}
