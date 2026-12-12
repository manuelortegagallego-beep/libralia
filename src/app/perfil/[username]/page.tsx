import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { NavInterna } from "@/components/nav-interna";
import { BarraInferior } from "@/components/barra-inferior";
import { describeEstado, clasesEstado } from "@/lib/estado-lectura";
import {
  aceptarSolicitud,
  bloquearUsuario,
  desbloquearUsuario,
  eliminarContacto,
  enviarSolicitud,
} from "@/lib/contactos-actions";
import { ReportarForm } from "./reportar-form";

// Perfil ajeno: lo que se ve depende de quién lo mira (RLS), nunca es estático.
export const instant = false;

type Props = {
  params: Promise<{ username: string }>;
};

export default async function PerfilPublicoPage({ params }: Props) {
  const { username } = await params;
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6 pb-28">
      <NavInterna />
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Contenido username={username} />
      </Suspense>
      <BarraInferior />
    </main>
  );
}

type Fila = {
  id: string;
  reading_status: "to_read" | "reading" | "read" | "abandoned";
  ownership: "not_owned" | "owned" | "borrowed";
  works: { id: string; original_title: string; title_es: string | null; first_year: number | null } | null;
  reading_sessions: {
    id: string;
    finished_on: string | null;
    rating: number | null;
    review: string | null;
    contains_spoilers: boolean;
  }[];
};

async function Contenido({ username }: { username: string }) {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: target } = await supabase
    .from("profiles")
    .select("id, username, display_name, bio")
    .eq("username", username.toLowerCase())
    .maybeSingle();

  if (!target) {
    if (!user) {
      return (
        <p className="text-gray-600">
          <Link href="/login" className="font-medium text-[#5B3FE0] hover:underline">
            Inicia sesión
          </Link>{" "}
          para ver si puedes conectar con este perfil.
        </p>
      );
    }

    // El perfil completo no es visible (es privado/contactos y aún no sois
    // contactos), pero el enlace sigue sirviendo como invitación: la misma
    // tarjeta mínima que ya usa el buscador de "Contactos", nunca datos
    // sensibles (ni biblioteca, ni bio, ni listas).
    const { data: minimo } = await supabase.rpc("find_user_by_username", {
      p_username: username.toLowerCase(),
    });
    const tarjeta = minimo?.[0];

    if (!tarjeta) {
      return (
        <p className="text-gray-600">
          No se ha encontrado ese perfil, o no tienes acceso a él.
        </p>
      );
    }

    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold text-[#2B2440]">
          {tarjeta.display_name || `@${tarjeta.username}`}
        </h1>
        <p className="text-sm text-gray-500">@{tarjeta.username}</p>
        <p className="text-sm text-gray-600">
          Este perfil es privado. Puedes enviarle una solicitud de contacto.
        </p>
        <form action={enviarSolicitud.bind(null, tarjeta.id, tarjeta.username)}>
          <BotonPrimario>Añadir contacto</BotonPrimario>
        </form>
      </div>
    );
  }

  const esYoMismo = user?.id === target.id;

  let contacto: { requester_id: string; addressee_id: string; status: string } | null = null;
  let bloqueadoPorMi = false;
  if (user && !esYoMismo) {
    const [{ data: c }, { data: b }] = await Promise.all([
      supabase
        .from("contacts")
        .select("requester_id, addressee_id, status")
        .or(
          `and(requester_id.eq.${user.id},addressee_id.eq.${target.id}),and(requester_id.eq.${target.id},addressee_id.eq.${user.id})`
        )
        .maybeSingle(),
      supabase
        .from("blocks")
        .select("blocker_id")
        .eq("blocker_id", user.id)
        .eq("blocked_id", target.id)
        .maybeSingle(),
    ]);
    contacto = c;
    bloqueadoPorMi = !!b;
  }

  const { data: libros } = await supabase
    .from("user_books")
    .select(
      "id, reading_status, ownership, created_at, works ( id, original_title, title_es, first_year ), reading_sessions ( id, finished_on, rating, review, contains_spoilers )"
    )
    .eq("user_id", target.id)
    .order("created_at", { ascending: false })
    .returns<Fila[]>();

  const { data: listas } = await supabase
    .from("lists")
    .select("id, name")
    .eq("user_id", target.id)
    .order("created_at", { ascending: false });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-[#2B2440]">
          {target.display_name || `@${target.username}`}
        </h1>
        <p className="text-sm text-gray-500">@{target.username}</p>
        {target.bio && <p className="mt-2 whitespace-pre-wrap text-gray-700">{target.bio}</p>}
      </div>

      {esYoMismo ? (
        <p className="text-sm text-gray-500">
          Este es tu perfil público.{" "}
          <Link href="/perfil" className="font-medium text-[#5B3FE0] hover:underline">
            Editarlo
          </Link>
          .
        </p>
      ) : (
        user && (
          <div className="flex flex-wrap items-center gap-2">
            {bloqueadoPorMi ? (
              <form action={desbloquearUsuario.bind(null, target.id, target.username)}>
                <BotonSecundario>Desbloquear</BotonSecundario>
              </form>
            ) : (
              <>
                {!contacto && (
                  <form action={enviarSolicitud.bind(null, target.id, target.username)}>
                    <BotonPrimario>Añadir contacto</BotonPrimario>
                  </form>
                )}
                {contacto?.status === "pending" && contacto.requester_id === user.id && (
                  <>
                    <span className="text-sm text-gray-500">Solicitud enviada</span>
                    <form action={eliminarContacto.bind(null, target.id, target.username)}>
                      <BotonSecundario>Cancelar solicitud</BotonSecundario>
                    </form>
                  </>
                )}
                {contacto?.status === "pending" && contacto.addressee_id === user.id && (
                  <>
                    <span className="text-sm text-gray-500">Te ha enviado una solicitud</span>
                    <form action={aceptarSolicitud.bind(null, target.id, target.username)}>
                      <BotonPrimario>Aceptar</BotonPrimario>
                    </form>
                    <form action={eliminarContacto.bind(null, target.id, target.username)}>
                      <BotonSecundario>Rechazar</BotonSecundario>
                    </form>
                  </>
                )}
                {contacto?.status === "accepted" && (
                  <>
                    <span className="text-sm text-gray-500">Contacto</span>
                    <form action={eliminarContacto.bind(null, target.id, target.username)}>
                      <BotonSecundario>Eliminar contacto</BotonSecundario>
                    </form>
                  </>
                )}
                <form action={bloquearUsuario.bind(null, target.id, target.username)}>
                  <BotonSecundario>Bloquear</BotonSecundario>
                </form>
              </>
            )}
            <ReportarForm targetId={target.id} targetUsername={target.username} />
          </div>
        )
      )}

      {listas && listas.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-gray-100 pt-4">
          <h2 className="text-sm font-medium text-gray-700">Listas</h2>
          <div className="flex flex-wrap gap-2">
            {listas.map((lista) => (
              <Link
                key={lista.id}
                href={`/listas/${lista.id}`}
                className="rounded-full bg-[#EDE7FB] px-3 py-1 text-sm text-[#5B3FE0] hover:bg-[#E0D6FA]"
              >
                {lista.name}
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-gray-100 pt-4">
        <h2 className="text-sm font-medium text-gray-700">Biblioteca</h2>
        {!libros || libros.length === 0 ? (
          <p className="text-gray-500">No hay nada que ver aquí.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {libros.map((libro) => {
              const estadoLabel = describeEstado(libro);
              return (
                <li key={libro.id} className="flex flex-col gap-1.5 rounded-2xl border border-gray-100 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#2B2440]">
                      {libro.works?.title_es || libro.works?.original_title}
                      {libro.works?.first_year ? ` (${libro.works.first_year})` : ""}
                    </span>
                    <span
                      className={`w-fit flex-none rounded-full px-2 py-0.5 text-xs font-medium ${clasesEstado(estadoLabel)}`}
                    >
                      {estadoLabel}
                    </span>
                  </div>
                  {libro.reading_sessions.map((s) => (
                    <div key={s.id} className="text-sm text-gray-600">
                      {s.rating && <span>{describeRating(s.rating)} </span>}
                      {s.review &&
                        (s.contains_spoilers ? (
                          <details className="inline">
                            <summary className="inline cursor-pointer text-gray-500">
                              Contiene spoilers · mostrar reseña
                            </summary>
                            <p className="mt-1 whitespace-pre-wrap text-gray-700">{s.review}</p>
                          </details>
                        ) : (
                          <p className="mt-1 whitespace-pre-wrap text-gray-700">{s.review}</p>
                        ))}
                    </div>
                  ))}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function describeRating(rating: number): string {
  const llenas = Math.floor(rating);
  const media = rating % 1 !== 0;
  return "★".repeat(llenas) + (media ? "½" : "");
}

function BotonPrimario({ children }: { children: React.ReactNode }) {
  return (
    <button
      type="submit"
      className="rounded-full bg-[#5B3FE0] px-3 py-2 text-sm font-medium text-white transition hover:bg-[#4B32C4]"
    >
      {children}
    </button>
  );
}

function BotonSecundario({ children }: { children: React.ReactNode }) {
  return (
    <button
      type="submit"
      className="rounded-full border border-gray-200 px-3 py-2 text-sm font-medium text-[#2B2440] hover:bg-gray-50"
    >
      {children}
    </button>
  );
}
