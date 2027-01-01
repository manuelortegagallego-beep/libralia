import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { usuarioActual } from "@/lib/sesion";
import { EstadoVacio, Pantalla } from "@/components/pantalla";
import { EventoActividad } from "@/components/evento-actividad";
import {
  buscarAutores,
  buscarFotosDeActores,
  buscarPortadas,
  cargarEvento,
} from "@/lib/actividad";
import { firmarAvatares } from "@/lib/avatares";
import { cargarReacciones, claveEvento, obrasEnMiBiblioteca, sinReacciones } from "@/lib/reacciones";
import { cargarComentarios } from "@/lib/comentarios";

// El hilo de un evento suelto.
//
// Existe por los comentarios: un comentario avisa al dueño del evento y
// también a quien ya había comentado ahí, y ese segundo tiene la conversación
// en el muro de otra persona. En su propia ficha de ese libro no está, y puede
// que ni tenga el libro. Sin esta pantalla, su aviso no llevaba a ninguna parte.
//
// La autorización no se escribe aquí (CLAUDE.md §4.1): el evento se pide a
// feed_altas / feed_lecturas, que son security_invoker, así que un evento que
// no está en tu feed devuelve cero filas y esta pantalla no lo distingue de
// uno que no existe. Lo mismo que ya comprueban las políticas al comentar.

export const instant = false;

type Props = { params: Promise<{ fuente: string; id: string }> };

const ES_UUID = /^[0-9a-f-]{36}$/i;

export default async function HiloPage({ params }: Props) {
  const { fuente, id } = await params;
  if ((fuente !== "alta" && fuente !== "lectura") || !ES_UUID.test(id)) {
    notFound();
  }

  return (
    <Pantalla titulo="Comentarios" subtitulo="La conversación de este libro.">
      <Link
        href="/actividad?tab=avisos"
        className="-mt-1 text-xs leading-4 text-[#6B7280] hover:underline"
      >
        ‹ Notificaciones
      </Link>
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Hilo fuente={fuente} id={id} />
      </Suspense>
    </Pantalla>
  );
}

async function Hilo({ fuente, id }: { fuente: "alta" | "lectura"; id: string }) {
  await connection();
  const supabase = await createClient();
  const user = await usuarioActual();
  if (!user) {
    redirect("/login");
  }

  const evento = await cargarEvento(supabase, fuente, id);

  // Las vistas del feed no enseñan lo tuyo, así que un evento propio llega
  // aquí como null. No es un fallo: es que su sitio es la ficha de tu libro,
  // donde ya están "Reacciones de quien te sigue" y "Comentarios de otros
  // contactos" y donde además puedes moderar.
  if (!evento) {
    const mio = await obraSiEsMia(supabase, fuente, id, user.id);
    if (mio) redirect(`/libros/${mio}`);

    return (
      <EstadoVacio
        titulo="Esto ya no está aquí"
        texto="Puede que quien lo publicó haya dejado de compartirlo, o que lo haya borrado."
      />
    );
  }

  const fotos = await buscarFotosDeActores(supabase, [evento.actor_username]);
  const firmadas = await firmarAvatares(supabase, [...fotos.values()]);

  const [portadas, autores, reacciones, comentarios, yaTengo, { data: miPerfil }] =
    await Promise.all([
    buscarPortadas(supabase, [evento.work_id]),
    buscarAutores(supabase, [evento.work_id]),
    cargarReacciones(supabase, [evento], user.id),
    cargarComentarios(supabase, [evento]),
    obrasEnMiBiblioteca(supabase, [evento.work_id], user.id),
    supabase.from("profiles").select("username, display_name").eq("id", user.id).single(),
  ]);

  const yo = {
    userId: user.id,
    username: miPerfil?.username ?? "",
    nombre: miPerfil?.display_name || `@${miPerfil?.username ?? ""}`,
  };

  return (
    <ul className="flex flex-col gap-[18px]">
      <EventoActividad
        evento={evento}
        portada={portadas.get(evento.work_id) ?? null}
        autor={autores.get(evento.work_id) ?? null}
        fotoActor={firmadas.get(fotos.get(evento.actor_username) ?? "") ?? null}
        reacciones={reacciones.get(claveEvento(evento)) ?? sinReacciones()}
        comentarios={comentarios.get(claveEvento(evento)) ?? []}
        yo={yo}
        yaLoTengo={yaTengo.has(evento.work_id)}
        volverA={`/actividad/${fuente}/${id}`}
      />
    </ul>
  );
}

// La obra del evento si es tuyo, para mandarte a su ficha. RLS ya deja leer lo
// propio, así que no hace falta nada especial; si el evento es de otro, esta
// consulta no decide nada (la vista ya dijo que no lo ves).
async function obraSiEsMia(
  supabase: Awaited<ReturnType<typeof createClient>>,
  fuente: "alta" | "lectura",
  id: string,
  userId: string
): Promise<string | null> {
  if (fuente === "alta") {
    const { data } = await supabase
      .from("user_books")
      .select("work_id, user_id")
      .eq("id", id)
      .maybeSingle<{ work_id: string; user_id: string }>();
    return data && data.user_id === userId ? data.work_id : null;
  }

  const { data } = await supabase
    .from("reading_sessions")
    .select("user_id, user_books ( work_id )")
    .eq("id", id)
    .maybeSingle<{ user_id: string; user_books: { work_id: string } | null }>();
  return data && data.user_id === userId ? (data.user_books?.work_id ?? null) : null;
}
