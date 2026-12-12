import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { NavInterna } from "@/components/nav-interna";
import { BarraInferior } from "@/components/barra-inferior";
import { ETIQUETA_VISIBILIDAD, clasesVisibilidad, type Visibilidad } from "@/lib/visibilidad";
import { NuevaListaForm } from "./nueva-lista-form";

// Las listas que se ven dependen de quién ha iniciado sesión: nunca es estática.
export const instant = false;

export default function ListasPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6 pb-28">
      <NavInterna />
      <h1 className="text-2xl font-semibold text-[#2B2440]">Mis listas</h1>
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Contenido />
      </Suspense>
      <BarraInferior />
    </main>
  );
}

type Fila = {
  id: string;
  name: string;
  description: string | null;
  visibility: Visibilidad;
};

async function Contenido() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const { data } = await supabase
    .from("lists")
    .select("id, name, description, visibility")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .returns<Fila[]>();

  const listas = data ?? [];

  return (
    <div className="flex flex-col gap-6">
      <NuevaListaForm />
      {listas.length === 0 ? (
        <p className="text-gray-600">Todavía no has creado ninguna lista.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {listas.map((lista) => (
            <li key={lista.id}>
              <Link
                href={`/listas/${lista.id}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-gray-100 p-3 transition hover:border-gray-200 hover:bg-gray-50"
              >
                <span className="font-medium text-[#2B2440]">{lista.name}</span>
                <span
                  className={`w-fit flex-none rounded-full px-2 py-0.5 text-xs font-medium ${clasesVisibilidad(lista.visibility)}`}
                >
                  {ETIQUETA_VISIBILIDAD[lista.visibility]}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
