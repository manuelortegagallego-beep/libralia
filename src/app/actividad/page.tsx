import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BotonPrincipal, EstadoVacio, Pantalla } from "@/components/pantalla";
import { EventoActividad } from "@/components/evento-actividad";
import { BotonInvitar } from "@/components/boton-invitar";
import { buscarFotosDeActores, buscarPortadas, cargarEventos } from "@/lib/actividad";
import { firmarAvatares } from "@/lib/avatares";
import {
  cargarReacciones,
  claveEvento,
  obrasEnMiBiblioteca,
  sinReacciones,
} from "@/lib/reacciones";

// Mientras el círculo sea pequeño, Actividad ofrece invitar. Pasado ese
// número el botón desaparece: quien ya tiene gente no necesita que se lo
// recuerden en cada visita, y lo sigue teniendo en Perfil → Contactos.
const CONTACTOS_PARA_DEJAR_DE_INVITAR = 10;

// La actividad depende de quién ha iniciado sesión y de sus contactos: nunca es estática.
export const instant = false;

export default function ActividadPage() {
  return (
    <Pantalla titulo="Actividad" subtitulo="Lo último de tu círculo lector.">
      <Suspense fallback={null}>
        <BotonInvitar maximoContactos={CONTACTOS_PARA_DEJAR_DE_INVITAR} />
      </Suspense>
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Lista />
      </Suspense>
    </Pantalla>
  );
}

async function Lista() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const eventos = await cargarEventos(supabase, 50);

  if (eventos.length === 0) {
    return (
      <EstadoVacio
        titulo="Aquí leerás a los tuyos"
        texto={
          <>
            Aparecerá la actividad de tus contactos que hayan activado
            &quot;compartir actividad&quot; en su perfil.
          </>
        }
        accion={<BotonPrincipal href="/contactos">Buscar contactos</BotonPrincipal>}
      />
    );
  }

  const workIds = eventos.map((ev) => ev.work_id);
  const fotos = await buscarFotosDeActores(
    supabase,
    eventos.map((ev) => ev.actor_username)
  );
  const firmadas = await firmarAvatares(supabase, [...fotos.values()]);

  const [portadas, reacciones, yaTengo, { data: miPerfil }] = await Promise.all([
    buscarPortadas(supabase, workIds),
    cargarReacciones(supabase, eventos, user.id),
    obrasEnMiBiblioteca(supabase, workIds, user.id),
    supabase.from("profiles").select("username, display_name").eq("id", user.id).single(),
  ]);

  const yo = {
    userId: user.id,
    username: miPerfil?.username ?? "",
    nombre: miPerfil?.display_name || `@${miPerfil?.username ?? ""}`,
  };

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-[15px] font-bold leading-[19px] text-[#2B2440]">De tus contactos</h2>
        <span className="flex-none text-[11px] font-medium leading-[14px] text-[#6B7280]">
          Más reciente
        </span>
      </div>

      <ul className="flex flex-col gap-[18px]">
        {eventos.map((ev) => (
          <EventoActividad
            key={`${ev.kind}-${ev.event_id}`}
            evento={ev}
            portada={portadas.get(ev.work_id) ?? null}
            fotoActor={firmadas.get(fotos.get(ev.actor_username) ?? "") ?? null}
            reacciones={reacciones.get(claveEvento(ev)) ?? sinReacciones()}
            yo={yo}
            yaLoTengo={yaTengo.has(ev.work_id)}
          />
        ))}
      </ul>
    </>
  );
}
