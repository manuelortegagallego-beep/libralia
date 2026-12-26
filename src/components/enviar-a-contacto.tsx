import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { usuarioActual } from "@/lib/sesion";
import { Avatar } from "@/components/avatar";
import { firmarAvatares } from "@/lib/avatares";

// "Enviar a un contacto", dentro del modal de compartir (26-12-2026).
//
// NO MANDA NADA: lleva a la conversación con el texto ya escrito en la caja,
// y es el usuario quien pulsa enviar. Escribir en su nombre sin que lo vea
// sería otra cosa.
//
// Y POR LA URL SOLO VIAJA EL ID DE LA OBRA (`?libro=<workId>`), nunca el
// texto. Es CLAUDE.md §4.9 aplicada aquí: referenciar en vez de copiar. La
// pantalla de la conversación compone la frase leyendo la obra. Si el texto
// viajara en la URL habría que filtrarlo como se filtra `volver` con
// `rutaInternaSegura` (§5.8), porque cualquiera podría fabricar un enlace que
// dejara escrito lo que quisiera en la caja de otra persona.
//
// NO HACE FALTA NINGUNA POLÍTICA NI FUNCIÓN NUEVA: los contactos se leen con
// el cliente del usuario, que ya puede ver sus propias filas de `contacts`, y
// el perfil de un contacto ya lo deja leer `profiles_select`.

type ContactoFila = { requester_id: string; addressee_id: string; status: string };
type Perfil = { id: string; username: string; display_name: string | null; avatar_url: string | null };

// Cuántos caben sin que el modal se convierta en una lista con scroll propio.
// Con más, el enlace de abajo lleva a la bandeja entera.
const MAXIMO = 6;

export async function EnviarAContacto({ workId }: { workId: string }) {
  const user = await usuarioActual();
  // Sin sesión no hay contactos a quien mandárselo, y el resto del modal
  // (WhatsApp, copiar) sigue funcionando igual.
  if (!user) return null;

  const supabase = await createClient();

  const { data: contactos } = await supabase
    .from("contacts")
    .select("requester_id, addressee_id, status")
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
    .eq("status", "accepted")
    .returns<ContactoFila[]>();

  const otrosIds = Array.from(
    new Set(
      (contactos ?? []).map((f) => (f.requester_id === user.id ? f.addressee_id : f.requester_id))
    )
  );
  if (otrosIds.length === 0) return null;

  const { data: perfiles } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url")
    .in("id", otrosIds)
    .returns<Perfil[]>();

  const lista = (perfiles ?? []).slice(0, MAXIMO);
  if (lista.length === 0) return null;

  // En lote, porque el modal puede pintar seis caras (§4.14).
  const firmadas = await firmarAvatares(
    supabase,
    lista.map((p) => p.avatar_url)
  );

  return (
    <div className="flex flex-col gap-[7px]">
      <p className="text-[11px] font-semibold uppercase leading-[14px] tracking-[0.4px] text-[#6B7280]">
        Enviar a un contacto
      </p>
      <ul className="flex flex-col rounded-2xl border border-[#F3F4F6] px-[11px]">
        {lista.map((p, i) => (
          <li key={p.id} className={i > 0 ? "border-t border-[#F3F4F6]" : ""}>
            <Link
              href={`/mensajes/${p.username}?libro=${workId}`}
              className="flex items-center gap-[9px] py-[9px] transition hover:opacity-70"
            >
              <Avatar
                url={(p.avatar_url && firmadas.get(p.avatar_url)) || null}
                displayName={p.display_name}
                username={p.username}
                tamano="pequeno"
              />
              <span className="min-w-0 flex-1 truncate text-[13px] font-bold leading-4 text-[#2B2440]">
                {p.display_name || `@${p.username}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {otrosIds.length > lista.length && (
        <Link
          href="/contactos?tab=mensajes"
          className="text-[11px] font-semibold leading-[14px] text-[#5B3FE0]"
        >
          Ver todos tus contactos
        </Link>
      )}
    </div>
  );
}
