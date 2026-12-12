import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { NavInterna } from "@/components/nav-interna";
import { BarraInferior } from "@/components/barra-inferior";
import { BuscarUsuarioForm } from "./buscar-usuario-form";

// La lista de contactos depende de quién ha iniciado sesión: nunca es estática.
export const instant = false;

export default function ContactosPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6 pb-28">
      <NavInterna />
      <h1 className="text-2xl font-semibold text-[#2B2440]">Contactos</h1>
      <BuscarUsuarioForm />
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Listas />
      </Suspense>
      <BarraInferior />
    </main>
  );
}

type ContactoFila = { requester_id: string; addressee_id: string; status: string };
type PerfilMini = { id: string; username: string; display_name: string };

async function Listas() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const { data: contactos } = await supabase
    .from("contacts")
    .select("requester_id, addressee_id, status")
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
    .returns<ContactoFila[]>();

  const filas = contactos ?? [];
  const otrosIds = Array.from(
    new Set(filas.map((f) => (f.requester_id === user.id ? f.addressee_id : f.requester_id)))
  );

  const { data: perfiles } = otrosIds.length
    ? await supabase
        .from("profiles")
        .select("id, username, display_name")
        .in("id", otrosIds)
        .returns<PerfilMini[]>()
    : { data: [] as PerfilMini[] };

  const nombrePor = (id: string) => {
    const p = perfiles?.find((p) => p.id === id);
    return p ? p.display_name || `@${p.username}` : "alguien";
  };
  const usernamePor = (id: string) => perfiles?.find((p) => p.id === id)?.username ?? "";

  const aceptados = filas.filter((f) => f.status === "accepted");
  const recibidas = filas.filter((f) => f.status === "pending" && f.addressee_id === user.id);
  const enviadas = filas.filter((f) => f.status === "pending" && f.requester_id === user.id);

  return (
    <div className="flex flex-col gap-6">
      <Grupo titulo="Solicitudes recibidas" vacio="No tienes solicitudes pendientes.">
        {recibidas.map((f) => (
          <Fila key={f.requester_id} nombre={nombrePor(f.requester_id)} username={usernamePor(f.requester_id)} />
        ))}
      </Grupo>

      <Grupo titulo="Solicitudes enviadas" vacio="No has enviado ninguna solicitud.">
        {enviadas.map((f) => (
          <Fila key={f.addressee_id} nombre={nombrePor(f.addressee_id)} username={usernamePor(f.addressee_id)} />
        ))}
      </Grupo>

      <Grupo titulo="Tus contactos" vacio="Todavía no tienes contactos.">
        {aceptados.map((f) => {
          const otroId = f.requester_id === user.id ? f.addressee_id : f.requester_id;
          return <Fila key={otroId} nombre={nombrePor(otroId)} username={usernamePor(otroId)} />;
        })}
      </Grupo>
    </div>
  );
}

function Grupo({
  titulo,
  vacio,
  children,
}: {
  titulo: string;
  vacio: string;
  children: React.ReactNode;
}) {
  const lista = Array.isArray(children) ? children : [children];
  const hayAlgo = lista.some((c) => c !== undefined && c !== null && c !== false);
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-gray-700">{titulo}</h2>
      {hayAlgo ? (
        <ul className="flex flex-col gap-2">{children}</ul>
      ) : (
        <p className="text-sm text-gray-500">{vacio}</p>
      )}
    </div>
  );
}

function Fila({ nombre, username }: { nombre: string; username: string }) {
  return (
    <li>
      <Link
        href={`/perfil/${username}`}
        className="flex items-center gap-3 rounded-2xl border border-gray-100 p-3 font-medium text-[#2B2440] transition hover:border-gray-200 hover:bg-gray-50"
      >
        {nombre}
      </Link>
    </li>
  );
}
