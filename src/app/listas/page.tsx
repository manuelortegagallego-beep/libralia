import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { NavInterna } from "@/components/nav-interna";
import { NuevaListaForm } from "./nueva-lista-form";

// Las listas que se ven dependen de quién ha iniciado sesión: nunca es estática.
export const instant = false;

export default function ListasPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6">
      <NavInterna />
      <h1 className="text-2xl font-semibold text-gray-900">Mis listas</h1>
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </main>
  );
}

type Fila = {
  id: string;
  name: string;
  description: string | null;
  visibility: "private" | "contacts" | "public";
};

const ETIQUETA_VISIBILIDAD: Record<Fila["visibility"], string> = {
  private: "Privada",
  contacts: "Contactos",
  public: "Pública",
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
        <ul className="flex flex-col divide-y divide-gray-200">
          {listas.map((lista) => (
            <li key={lista.id} className="flex items-center justify-between py-3">
              <Link href={`/listas/${lista.id}`} className="text-gray-900 hover:underline">
                {lista.name}
              </Link>
              <span className="text-sm text-gray-500">
                {ETIQUETA_VISIBILIDAD[lista.visibility]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
