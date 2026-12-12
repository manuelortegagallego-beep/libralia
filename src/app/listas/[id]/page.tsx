import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { NavInterna } from "@/components/nav-interna";
import { BarraInferior } from "@/components/barra-inferior";
import type { Visibilidad } from "@/lib/visibilidad";
import { EditarListaForm } from "./editar-lista-form";
import { QuitarDeListaBoton, BorrarListaBoton } from "./acciones-lista";

export const instant = false;

export default function ListaDetallePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6 pb-28">
      <NavInterna />
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Contenido paramsPromise={params} />
      </Suspense>
      <BarraInferior />
    </main>
  );
}

type Lista = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  visibility: Visibilidad;
};

type Item = {
  work_id: string;
  added_at: string;
  works: { id: string; original_title: string; title_es: string | null; first_year: number | null } | null;
};

async function Contenido({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await paramsPromise;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: lista } = await supabase
    .from("lists")
    .select("id, user_id, name, description, visibility")
    .eq("id", id)
    .maybeSingle<Lista>();

  if (!lista) {
    notFound();
  }

  const esDueno = user?.id === lista.user_id;

  const { data: items } = await supabase
    .from("list_items")
    .select("work_id, added_at, works ( id, original_title, title_es, first_year )")
    .eq("list_id", lista.id)
    .order("added_at", { ascending: false })
    .returns<Item[]>();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[#2B2440]">{lista.name}</h1>
          {lista.description && <p className="mt-1 text-gray-600">{lista.description}</p>}
        </div>
        {esDueno && <BorrarListaBoton listId={lista.id} />}
      </div>

      {esDueno && <EditarListaForm lista={lista} />}

      {!items || items.length === 0 ? (
        <p className="text-gray-600">Esta lista todavía no tiene libros.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li
              key={item.work_id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-gray-100 p-3"
            >
              <Link href={`/libros/${item.work_id}`} className="font-medium text-[#2B2440] hover:underline">
                {item.works?.title_es || item.works?.original_title}
                {item.works?.first_year ? ` (${item.works.first_year})` : ""}
              </Link>
              {esDueno && <QuitarDeListaBoton listId={lista.id} workId={item.work_id} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
