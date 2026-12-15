import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BotonPrincipal, EstadoVacio, Pantalla } from "@/components/pantalla";
import { BuscarUsuarioForm } from "./buscar-usuario-form";
import { BotonInvitar } from "@/components/boton-invitar";
import { LecturasDeContactos } from "./lecturas-contactos";

// La lista de contactos depende de quién ha iniciado sesión: nunca es estática.
export const instant = false;

// Contactos dejó de ser una pestaña de Perfil el 15-12-2026: tiene cuatro
// secciones propias y no caben dos filas de pestañas en 390 px. Se llega
// desde el contador "Contactos" de Mi perfil y desde Actividad.
const SECCIONES = [
  { valor: "contactos", etiqueta: "Tus contactos" },
  { valor: "lecturas", etiqueta: "Sus lecturas" },
  // "Buscar" a secas: con "Buscar contacto" las cuatro pestañas no entraban
  // en 390 px y la última quedaba fuera de la vista. La pantalla ya se
  // titula Contactos, así que no hace falta repetirlo.
  { valor: "buscar", etiqueta: "Buscar" },
  { valor: "solicitudes", etiqueta: "Solicitudes" },
] as const;

type Valor = (typeof SECCIONES)[number]["valor"];

type Props = { searchParams: Promise<{ tab?: string }> };

export default async function ContactosPage({ searchParams }: Props) {
  const { tab } = await searchParams;
  const actual: Valor = SECCIONES.find((s) => s.valor === tab)?.valor ?? "contactos";

  return (
    <Pantalla
      titulo="Contactos"
      subtitulo="Tu círculo lector."
      tabs={SECCIONES.map((s) => ({
        href: s.valor === "contactos" ? "/contactos" : `/contactos?tab=${s.valor}`,
        etiqueta: s.etiqueta,
        activa: s.valor === actual,
      }))}
    >
      {actual === "buscar" && (
        <>
          <BuscarUsuarioForm />
          <Suspense fallback={null}>
            <BotonInvitar />
          </Suspense>
        </>
      )}

      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        {actual === "lecturas" ? <LecturasDeContactos /> : <Listas seccion={actual} />}
      </Suspense>
    </Pantalla>
  );
}

type ContactoFila = { requester_id: string; addressee_id: string; status: string };
type PerfilMini = { id: string; username: string; display_name: string };

async function Listas({ seccion }: { seccion: Valor }) {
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

  if (seccion === "solicitudes") {
    if (recibidas.length === 0 && enviadas.length === 0) {
      return (
        <EstadoVacio
          titulo="Nada pendiente"
          texto={<>Aquí verás las solicitudes que te lleguen y las que mandes tú.</>}
          accion={<BotonPrincipal href="/contactos?tab=buscar">Buscar contactos</BotonPrincipal>}
        />
      );
    }
    return (
      <div className="flex flex-col gap-6">
        <Grupo titulo="Recibidas" vacio="No tienes solicitudes pendientes.">
          {recibidas.map((f) => (
            <Fila
              key={f.requester_id}
              nombre={nombrePor(f.requester_id)}
              username={usernamePor(f.requester_id)}
            />
          ))}
        </Grupo>

        <Grupo titulo="Enviadas" vacio="No has enviado ninguna solicitud.">
          {enviadas.map((f) => (
            <Fila
              key={f.addressee_id}
              nombre={nombrePor(f.addressee_id)}
              username={usernamePor(f.addressee_id)}
            />
          ))}
        </Grupo>
      </div>
    );
  }

  // "buscar" enseña el formulario arriba y, debajo, los contactos que ya
  // tienes, para no mandar dos veces la misma solicitud.
  if (aceptados.length === 0) {
    if (seccion === "buscar") return null;
    return (
      <EstadoVacio
        titulo="Todavía no tienes contactos"
        texto={
          <>
            Busca a alguien por su nombre de usuario o mándale tu enlace de
            invitación.
          </>
        }
        accion={<BotonPrincipal href="/contactos?tab=buscar">Buscar contactos</BotonPrincipal>}
      />
    );
  }

  return (
    <Grupo titulo="Tus contactos" vacio="Todavía no tienes contactos.">
      {aceptados.map((f) => {
        const otroId = f.requester_id === user.id ? f.addressee_id : f.requester_id;
        return <Fila key={otroId} nombre={nombrePor(otroId)} username={usernamePor(otroId)} />;
      })}
    </Grupo>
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
      <h2 className="text-[15px] font-bold leading-[19px] text-[#2B2440]">{titulo}</h2>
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
