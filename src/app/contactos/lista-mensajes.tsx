import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { usuarioActual } from "@/lib/sesion";
import { Avatar } from "@/components/avatar";
import { BotonPrincipal, EstadoVacio } from "@/components/pantalla";
import { firmarAvatares } from "@/lib/avatares";
import { cargarBandeja } from "@/lib/mensajes";
import { hace } from "@/lib/actividad";

// La bandeja de mensajes, dentro de Contactos (CLAUDE.md §4.20 y §12).
//
// Va aquí y no en la barra inferior porque los cinco sitios están ocupados y
// porque un mensaje es cosa de tu círculo, que es de lo que habla esta
// pantalla. El hueco lo dejó la pestaña "Buscar", que se fundió con "Tus
// contactos".
//
// Una sola tarjeta con separadores, como todas las listas (§12). El punto
// morado marca lo que no has leído, el mismo lenguaje que las notificaciones;
// no hay contador en la barra inferior, por lo mismo que en §4.15.
export async function ListaMensajes() {
  await connection();
  const supabase = await createClient();
  const user = await usuarioActual();
  if (!user) {
    redirect("/login");
  }

  const conversaciones = await cargarBandeja(supabase, user.id);

  if (conversaciones.length === 0) {
    return (
      <EstadoVacio
        titulo="Todavía no tienes mensajes"
        texto={
          <>
            Escribe a alguien de tu círculo desde su perfil o desde el icono de
            mensaje de tu lista de contactos.
          </>
        }
        accion={<BotonPrincipal href="/contactos">Ver tus contactos</BotonPrincipal>}
      />
    );
  }

  const firmadas = await firmarAvatares(
    supabase,
    conversaciones.map((c) => c.otro.avatarUrl)
  );

  return (
    <ul className="flex flex-col divide-y divide-[#F3F4F6] rounded-2xl border border-[#F3F4F6] px-[11px]">
      {conversaciones.map((c) => {
        const foto = (c.otro.avatarUrl && firmadas.get(c.otro.avatarUrl)) || null;
        return (
          <li key={c.id} className="py-[9px]">
            <Link
              href={`/mensajes/${c.otro.username}`}
              className="flex items-center gap-3 transition hover:opacity-70"
            >
              <Avatar url={foto} displayName={c.otro.nombre} username={c.otro.username} />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[13px] font-bold leading-[17px] text-[#2B2440]">
                    {c.otro.nombre}
                  </span>
                  <time
                    dateTime={c.cuando}
                    title={new Date(c.cuando).toLocaleString("es-ES")}
                    className="flex-none text-[10px] leading-[13px] text-[#6B7280]"
                  >
                    {hace(c.cuando)}
                  </time>
                </div>
                <span className="truncate text-[11px] leading-[15px] text-[#6B7280]">
                  {c.ultimo ? (
                    <>
                      {c.ultimoEsMio && "Tú: "}
                      {c.ultimo}
                    </>
                  ) : (
                    "Sin mensajes todavía"
                  )}
                </span>
              </div>
              {c.sinLeer > 0 && (
                <span
                  aria-label={`${c.sinLeer} sin leer`}
                  className="h-[8px] w-[8px] flex-none rounded-full bg-[#5B3FE0]"
                />
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
