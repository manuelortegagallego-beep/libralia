import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { usuarioActual } from "@/lib/sesion";
import { EstadoVacio, Pantalla } from "@/components/pantalla";
import { Avatar } from "@/components/avatar";
import { firmarAvatares } from "@/lib/avatares";
import { cargarConversacion } from "@/lib/mensajes";
import { obraParaCompartir } from "@/lib/compartir";
import { Hilo } from "./hilo";

// Una conversación. CLAUDE.md §4.20.
//
// La autorización no se escribe aquí (§4.1): los mensajes se piden a
// `messages`, cuya política exige que la conversación sea tuya y que no haya
// bloqueo. Una conversación ajena devuelve cero filas y esta pantalla no la
// distingue de una que no existe.
//
// Sí lleva barra inferior, pero NO lleva pestañas: es una conversación, no
// una lista más. La vuelta atrás dice "‹ Mensajes" porque solo se llega desde
// la bandeja, desde un perfil o desde un aviso.

export const instant = false;

const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

type Props = {
  params: Promise<{ username: string }>;
  // `?libro=<workId>` llega desde "Enviar a un contacto" (§12). Por la URL
  // viaja SOLO el id de la obra, nunca el texto: la frase se compone aquí
  // leyendo el catálogo. Si viajara el texto, cualquiera podría fabricar un
  // enlace que dejara escrito lo que quisiera en la caja de otra persona.
  searchParams: Promise<{ libro?: string }>;
};

export default async function MensajesPage({ params, searchParams }: Props) {
  const { username } = await params;
  if (!USERNAME_RE.test(username)) {
    notFound();
  }
  const { libro } = await searchParams;

  return (
    <Pantalla>
      <Link
        href="/contactos?tab=mensajes"
        className="text-xs leading-4 text-[#6B7280] hover:underline"
      >
        ‹ Mensajes
      </Link>
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Conversacion username={username} libroId={libro} />
      </Suspense>
    </Pantalla>
  );
}

async function Conversacion({
  username,
  libroId,
}: {
  username: string;
  libroId?: string;
}) {
  await connection();
  const supabase = await createClient();
  const user = await usuarioActual();
  if (!user) {
    redirect("/login");
  }

  const datos = await cargarConversacion(supabase, user.id, username);

  // No existe, te ha bloqueado, o eres tú mismo: `find_user_by_username` no
  // lo devuelve en ninguno de los tres casos y no hay que distinguirlos.
  if (!datos) {
    return (
      <EstadoVacio
        titulo="Aquí no hay conversación"
        texto="Puede que esa persona ya no esté disponible."
      />
    );
  }

  const firmadas = await firmarAvatares(supabase, [datos.otro.avatarUrl]);
  const foto = (datos.otro.avatarUrl && firmadas.get(datos.otro.avatarUrl)) || null;

  // El libro que se venía a compartir, si lo hay. Un id inventado o una obra
  // borrada devuelven null y la caja sale vacía, que es lo de siempre: no hay
  // nada que avisar porque no se ha perdido nada.
  const libro = libroId ? await obraParaCompartir(supabase, libroId) : null;

  return (
    <>
      <Link
        href={`/perfil/${datos.otro.username}`}
        className="flex items-center gap-3 transition hover:opacity-70"
      >
        <Avatar url={foto} displayName={datos.otro.nombre} username={datos.otro.username} />
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-[17px] font-bold leading-[21px] text-[#2B2440]">
            {datos.otro.nombre}
          </span>
          <span className="truncate text-xs text-gray-500">@{datos.otro.username}</span>
        </div>
      </Link>

      <Hilo
        otroUsername={datos.otro.username}
        otroNombre={datos.otro.nombre}
        conversacionId={datos.conversacionId}
        inicial={datos.mensajes}
        puedoEscribir={datos.puedoEscribir}
        textoInicial={libro?.mensaje}
      />
    </>
  );
}
