import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { actualizarEstado } from "@/lib/libros-actions";
import { describeEstado } from "@/lib/estado-lectura";

// La ficha muestra siempre el estado del usuario que la ve: nunca es estática.
export const instant = false;

type Props = {
  params: Promise<{ id: string }>;
};

type Contribuidor = {
  role: string;
  position: number;
  persons: { name: string } | null;
};

export default async function LibroPage({ params }: Props) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: work } = await supabase
    .from("works")
    .select(
      "id, original_title, title_es, first_year, original_language, work_contributors ( role, position, persons ( name ) )"
    )
    .eq("id", id)
    .is("merged_into", null)
    .single();

  if (!work) {
    notFound();
  }

  const autores = ((work.work_contributors ?? []) as unknown as Contribuidor[])
    .filter((c) => c.role === "author")
    .sort((a, b) => a.position - b.position)
    .map((c) => c.persons?.name)
    .filter((nombre): nombre is string => Boolean(nombre));

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <Link href="/biblioteca" className="text-sm text-gray-500 hover:underline">
        ← Mi biblioteca
      </Link>

      <h1 className="text-2xl font-semibold text-gray-900">
        {work.title_es || work.original_title}
      </h1>
      {work.title_es && work.title_es !== work.original_title && (
        <p className="text-sm text-gray-500">Título original: {work.original_title}</p>
      )}
      <p className="text-gray-600">
        {autores.length ? autores.join(", ") : "Autor desconocido"}
        {work.first_year ? ` · ${work.first_year}` : ""}
      </p>

      <Suspense fallback={<p className="text-gray-500">Cargando tu biblioteca…</p>}>
        <MiEstado workId={work.id} />
      </Suspense>
    </main>
  );
}

async function MiEstado({ workId }: { workId: string }) {
  // Fuerza esta sección a ejecutarse siempre en cada petición (nunca en el
  // prerenderizado estático): depende de la sesión del usuario que la ve.
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <p className="text-sm text-gray-600">
        <Link href="/login" className="underline">
          Inicia sesión
        </Link>{" "}
        para añadirlo a tu biblioteca.
      </p>
    );
  }

  const { data: userBook } = await supabase
    .from("user_books")
    .select("reading_status, ownership")
    .eq("work_id", workId)
    .eq("user_id", user.id)
    .maybeSingle();

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-gray-600">
        Tu estado: <strong>{describeEstado(userBook)}</strong>
      </p>
      <div className="flex flex-wrap gap-2">
        <EstadoForm workId={workId} estado="lo_quiero" etiqueta="Lo quiero" />
        <EstadoForm workId={workId} estado="pendiente" etiqueta="Pendiente" />
        <EstadoForm workId={workId} estado="leido" etiqueta="Leído" />
      </div>
    </div>
  );
}

function EstadoForm({
  workId,
  estado,
  etiqueta,
}: {
  workId: string;
  estado: string;
  etiqueta: string;
}) {
  return (
    <form action={actualizarEstado.bind(null, workId)}>
      <input type="hidden" name="estado" value={estado} />
      <button
        type="submit"
        className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
      >
        {etiqueta}
      </button>
    </form>
  );
}
