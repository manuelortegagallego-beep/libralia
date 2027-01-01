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
  type FuenteFeed,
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
// recuerden en cada visita, y lo sigue teniendo en Personas.
const CONTACTOS_PARA_DEJAR_DE_INVITAR = 10;

// La actividad depende de quién ha iniciado sesión y de a quién sigue: nunca
// es estática.
export const instant = false;

type Props = { searchParams: Promise<{ tab?: string }> };

// TRES pestañas desde el 31-12-2026: "Siguiendo", "Descubrir" y
// "Notificaciones". Antes eran dos, y la de en medio es la mitad de lo que la
// apertura hace posible — hasta hoy no existía nada público que enseñar, así
// que una pantalla de descubrimiento habría salido vacía siempre.
//
// Sin contador de no leídas en la barra inferior, por lo de siempre:
// obligaría a una consulta de conteo en TODAS las pantallas. El punto morado
// de cada aviso ya distingue lo nuevo al entrar.
export default async function ActividadPage({ searchParams }: Props) {
  const { tab } = await searchParams;
  const enAvisos = tab === "avisos";
  const enDescubrir = tab === "descubrir";
  const enSiguiendo = !enAvisos && !enDescubrir;

  return (
    <Pantalla
      titulo="Actividad"
      subtitulo={
        enAvisos
          ? "Reacciones y solicitudes de tu círculo lector."
          : enDescubrir
            ? "Lo que comparte en abierto el resto de Libbook."
            : "Lo último de quien sigues."
      }
      tabs={[
        // `/actividad` a secas sigue siendo "Siguiendo", que es lo que había
        // antes en esa URL: quien tenga la pestaña abierta no cambia de sitio.
        { href: "/actividad", etiqueta: "Siguiendo", activa: enSiguiendo },
        { href: "/actividad?tab=descubrir", etiqueta: "Descubrir", activa: enDescubrir },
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
          {/* Invitar solo en "Siguiendo": en "Descubrir" hay gente de sobra a
              la que seguir, que es justo lo que esa pestaña ofrece. */}
          {enSiguiendo && (
            <Suspense fallback={null}>
              <BotonInvitar maximoContactos={CONTACTOS_PARA_DEJAR_DE_INVITAR} />
            </Suspense>
          )}
          <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
            <Lista fuente={enDescubrir ? "descubrir" : "siguiendo"} />
          </Suspense>
        </>
      )}
    </Pantalla>
  );
}

async function Lista({ fuente }: { fuente: FuenteFeed }) {
  await connection();
  const supabase = await createClient();
  const user = await usuarioActual();
  if (!user) {
    redirect("/login");
  }

  const eventos = await cargarEventos(supabase, 50, fuente);

  if (eventos.length === 0) {
    return fuente === "descubrir" ? (
      <EstadoVacio
        titulo="Todavía no hay nada en abierto"
        texto={
          <>
            Aquí aparecerá lo que otros lectores compartan públicamente. De
            momento no hay nada, o ya lo sigues todo.
          </>
        }
        accion={<BotonPrincipal href="/buscar?tipo=personas">Buscar lectores</BotonPrincipal>}
      />
    ) : (
      <EstadoVacio
        titulo="Aquí leerás a los tuyos"
        texto={
          <>
            Aparecerá la actividad de quienes sigues y hayan activado
            &quot;compartir actividad&quot; en su perfil.
          </>
        }
        // A Descubrir y no a /contactos (31-12-2026): quien ve esta pantalla
        // vacía no tiene a quién seguir, y su lista está igual de vacía. Lo
        // que necesita es encontrar a alguien, y ahora hay dónde.
        accion={<BotonPrincipal href="/actividad?tab=descubrir">Descubrir lectores</BotonPrincipal>}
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
        <h2 className="text-[15px] font-bold leading-[19px] text-[#2B2440]">
          {fuente === "descubrir" ? "En abierto" : "De quien sigues"}
        </h2>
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
