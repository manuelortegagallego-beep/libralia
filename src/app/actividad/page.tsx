import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { usuarioActual } from "@/lib/sesion";
import { BotonPrincipal, EstadoVacio, Pantalla } from "@/components/pantalla";
import { EventoActividad } from "@/components/evento-actividad";
import { BotonInvitar } from "@/components/boton-invitar";
import { ListaNotificaciones } from "./lista-notificaciones";
import {
  buscarAutores,
  buscarSlugs,
  buscarFotosDeActores,
  buscarPortadas,
  cargarEventos,
} from "@/lib/actividad";
import { IrAlAncla } from "@/components/ir-al-ancla";
import { firmarAvatares } from "@/lib/avatares";
import {
  cargarReacciones,
  claveEvento,
  obrasEnMiBiblioteca,
  sinReacciones,
} from "@/lib/reacciones";
import { cargarComentarios } from "@/lib/comentarios";

// Mientras el círculo sea pequeño, Actividad ofrece invitar. Pasado ese
// número el botón desaparece: quien ya tiene gente no necesita que se lo
// recuerden en cada visita, y lo sigue teniendo en Perfil → Contactos.
const CONTACTOS_PARA_DEJAR_DE_INVITAR = 10;

// La actividad depende de quién ha iniciado sesión y de sus contactos: nunca es estática.
export const instant = false;

type Props = { searchParams: Promise<{ tab?: string }> };

// Dos pestañas, como se planteó desde el principio: lo que hace tu círculo y
// lo que te han hecho a ti. Sin contador de no leídas en la barra inferior
// por ahora: obligaría a una consulta de conteo en TODAS las pantallas, y
// justo acabamos de quitar viajes de encima. El punto morado de cada aviso ya
// distingue lo nuevo al entrar.
export default async function ActividadPage({ searchParams }: Props) {
  const { tab } = await searchParams;
  const enAvisos = tab === "avisos";

  return (
    <Pantalla
      titulo="Actividad"
      subtitulo={
        enAvisos
          ? "Reacciones y solicitudes de tu círculo lector."
          : "Lo último de tu círculo lector."
      }
      tabs={[
        { href: "/actividad", etiqueta: "Actividad", activa: !enAvisos },
        // La etiqueta dice "Notificaciones"; el parámetro sigue siendo
        // `avisos` para no romper los enlaces que ya haya por ahí.
        { href: "/actividad?tab=avisos", etiqueta: "Notificaciones", activa: enAvisos },
      ]}
    >
      {enAvisos ? (
        <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
          <ListaNotificaciones />
        </Suspense>
      ) : (
        <>
          <Suspense fallback={null}>
            <BotonInvitar maximoContactos={CONTACTOS_PARA_DEJAR_DE_INVITAR} />
          </Suspense>
          <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
            <Lista />
          </Suspense>
        </>
      )}
    </Pantalla>
  );
}

async function Lista() {
  await connection();
  const supabase = await createClient();
  const user = await usuarioActual();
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
        // Al directorio y no a /contactos (31-12-2026): quien ve esta
        // pantalla vacía no tiene a quién seguir, y la lista de contactos
        // está igual de vacía. Lo que necesita es encontrar a alguien.
        accion={<BotonPrincipal href="/buscar?tipo=personas">Buscar lectores</BotonPrincipal>}
      />
    );
  }

  const workIds = eventos.map((ev) => ev.work_id);
  const fotos = await buscarFotosDeActores(
    supabase,
    eventos.map((ev) => ev.actor_username)
  );
  const firmadas = await firmarAvatares(supabase, [...fotos.values()]);

  const [portadas, autores, slugs, reacciones, comentarios, yaTengo, { data: miPerfil }] =
    await Promise.all([
    buscarPortadas(supabase, workIds),
    buscarAutores(supabase, workIds),
    buscarSlugs(supabase, workIds),
    cargarReacciones(supabase, eventos, user.id),
    cargarComentarios(supabase, eventos),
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
        {/* Volver de guardar a la tarjeta de la que saliste: el ancla llega
            antes de que el <Suspense> haya pintado la lista. */}
        <IrAlAncla />
        {eventos.map((ev) => (
          <EventoActividad
            key={`${ev.kind}-${ev.event_id}`}
            evento={ev}
            portada={portadas.get(ev.work_id) ?? null}
            slug={slugs.get(ev.work_id) ?? null}
            autor={autores.get(ev.work_id) ?? null}
            fotoActor={firmadas.get(fotos.get(ev.actor_username) ?? "") ?? null}
            reacciones={reacciones.get(claveEvento(ev)) ?? sinReacciones()}
            comentarios={comentarios.get(claveEvento(ev)) ?? []}
            yo={yo}
            yaLoTengo={yaTengo.has(ev.work_id)}
            volverA="/actividad"
          />
        ))}
      </ul>
    </>
  );
}
