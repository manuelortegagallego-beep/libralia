import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BarraInferior } from "@/components/barra-inferior";
import { Tabs } from "@/components/pantalla";
import { describeEstado, clasesEstado } from "@/lib/estado-lectura";
import {
  aceptarSolicitud,
  desbloquearUsuario,
  eliminarContacto,
  enviarSolicitud,
} from "@/lib/contactos-actions";
import { IconoMensaje } from "@/components/iconos";
import { AccionesContacto } from "./acciones-contacto";
import { actualizarEstado } from "@/lib/libros-actions";
import { Estrellas } from "@/components/iconos";
import { BOTON_ACCION_LIBRO } from "@/components/botones";
import { BotonEnvio, EnlaceAccion } from "@/components/boton-accion";
import { FilaLibro } from "@/components/fila-libro";
import { BotonComprar, NotaAfiliado } from "@/components/boton-comprar";
import { IrAlAncla } from "@/components/ir-al-ancla";
import { Avatar } from "@/components/avatar";
import { CaraPerfil } from "@/components/cara-perfil";
import { firmarAvatar } from "@/lib/avatares";

// Perfil ajeno: lo que se ve depende de quién lo mira (RLS), nunca es estático.
export const instant = false;

type Props = {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ estado?: string }>;
};

// Las mismas tres secciones que tu propia biblioteca, con los mismos
// criterios, para que una biblioteca ajena se lea igual que la tuya.
const SECCIONES = [
  {
    valor: "lecturas",
    etiqueta: "Sus lecturas",
    vacio: "Todavía no ha compartido ninguna lectura.",
    incluye: (l: Fila) => l.reading_status !== "to_read",
  },
  {
    valor: "pendientes",
    etiqueta: "Pendientes",
    vacio: "No tiene nada pendiente, o no lo comparte.",
    incluye: (l: Fila) => l.reading_status === "to_read" && l.ownership === "owned",
  },
  {
    valor: "quiere",
    etiqueta: "Los quiere",
    vacio: "No hay ningún libro en su lista de deseos, o no la comparte.",
    incluye: (l: Fila) => l.reading_status === "to_read" && l.ownership === "not_owned",
  },
] as const;

export default async function PerfilPublicoPage({ params, searchParams }: Props) {
  const { username } = await params;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-5 px-5 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-6">
      {/* Esta pantalla lleva marco propio, así que la cara se pone a mano:
          va donde la barra inferior, que es la regla (ver cara-perfil.tsx). */}
      <header className="flex items-center">
        <CaraPerfil />
      </header>
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Contenido username={username} searchParams={searchParams} />
      </Suspense>
      <BarraInferior />
    </main>
  );
}

type Fila = {
  id: string;
  reading_status: "to_read" | "reading" | "read" | "abandoned";
  ownership: "not_owned" | "owned" | "borrowed";
  works: {
    id: string;
    original_title: string;
    title_es: string | null;
    editions: { cover_url: string | null; isbn13: string | null }[];
    work_contributors: { role: string; position: number; persons: { name: string } | null }[];
  } | null;
  reading_sessions: {
    id: string;
    finished_on: string | null;
    rating: number | null;
    review: string | null;
    contains_spoilers: boolean;
  }[];
};

async function Contenido({
  username,
  searchParams,
}: {
  username: string;
  searchParams: Promise<{ estado?: string }>;
}) {
  await connection();
  const { estado: estadoTab } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: target } = await supabase
    .from("profiles")
    .select("id, username, display_name, bio, avatar_url")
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

    // La presentación: lo justo para reconocer a alguien y decidir si le
    // mandas la solicitud. `tarjetas_de_perfil` es security definer y devuelve
    // solo nombre, usuario, bio y la ruta de la foto (CLAUDE.md §4.17); de su
    // biblioteca y sus lecturas no se enseña nada, como hasta ahora.
    const { data: presentacion } = await supabase.rpc("tarjetas_de_perfil", {
      p_ids: [tarjeta.id],
    });
    const bio = presentacion?.[0]?.bio ?? null;

    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          {/* Sin foto a propósito: la firma del objeto la decide
              can_view_avatar, que sigue mirando el profile_visibility del
              dueño, así que a un desconocido le toca el monograma. Cambiarlo
              es tocar las políticas de storage (casos 52-56), decisión aparte. */}
          <Avatar
            url={null}
            displayName={tarjeta.display_name}
            username={tarjeta.username}
            tamano="grande"
          />
          <div className="flex min-w-0 flex-col">
            <h1 className="truncate text-2xl font-semibold text-[#2B2440]">
              {tarjeta.display_name || `@${tarjeta.username}`}
            </h1>
            <p className="text-sm text-gray-500">@{tarjeta.username}</p>
          </div>
        </div>

        {bio && <p className="whitespace-pre-wrap text-gray-700">{bio}</p>}

        <p className="text-sm text-gray-600">
          No compartís contactos todavía. Envíale una solicitud para ver su biblioteca.
        </p>
        <form action={enviarSolicitud.bind(null, tarjeta.id, tarjeta.username)}>
          <BotonPrimario>Añadir contacto</BotonPrimario>
        </form>

        {/* Bloquear y reportar también a un desconocido (17-12-2026): la base
            ya lo permitía y solo faltaba ofrecerlo, así que a alguien que
            molestaba desde fuera de tu círculo no se le podía hacer nada. */}
        <AccionesContacto
          targetId={tarjeta.id}
          targetUsername={tarjeta.username}
          esContacto={false}
        />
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
      "id, reading_status, ownership, created_at, works ( id, original_title, title_es, editions ( cover_url, isbn13 ), work_contributors ( role, position, persons ( name ) ) ), reading_sessions ( id, finished_on, rating, review, contains_spoilers )"
    )
    .eq("user_id", target.id)
    .order("created_at", { ascending: false })
    .returns<Fila[]>();

  // Qué libros de esta biblioteca tengo ya en la mía, para no ofrecer añadir
  // lo que ya tengo. Con mi propio cliente: RLS solo me deja ver los míos.
  const idsObras = (libros ?? []).map((l) => l.works?.id).filter(Boolean) as string[];
  const { data: mios } = user && idsObras.length > 0
    ? await supabase
        .from("user_books")
        .select("work_id")
        .eq("user_id", user.id)
        .in("work_id", idsObras)
    : { data: [] as { work_id: string }[] };
  const yaLosTengo = new Set((mios ?? []).map((m) => m.work_id));
  // Sin pestaña pedida se abre en la primera que tenga algo. Si un contacto
  // solo tiene pendientes, entrar en su perfil y encontrarse "Sus lecturas"
  // vacía parecería que no tiene biblioteca, cuando sí la tiene.
  const seccion =
    SECCIONES.find((s) => s.valor === estadoTab) ??
    SECCIONES.find((s) => (libros ?? []).some(s.incluye)) ??
    SECCIONES[0];
  const visibles = (libros ?? []).filter(seccion.incluye);
  // A dónde vuelven "Lo he leído" y "Me lo apunto": a esta misma pestaña,
  // no a la ficha del libro, y con el ancla de la fila para no perder el
  // sitio en una estantería larga.
  const rutaBase =
    seccion.valor === "lecturas"
      ? `/perfil/${target.username}`
      : `/perfil/${target.username}?estado=${seccion.valor}`;
  // Solo se firma la foto de un perfil que ya se ha podido leer: si no
  // llegamos hasta aquí, la política del bucket tampoco lo dejaría.
  const suFoto = await firmarAvatar(supabase, target.avatar_url);
  const esMiPropioPerfil = user?.id === target.id;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-3">
          <Avatar
            url={suFoto}
            displayName={target.display_name}
            username={target.username}
            tamano="grande"
          />
          <div className="flex min-w-0 flex-col">
            <h1 className="truncate text-2xl font-semibold text-[#2B2440]">
              {target.display_name || `@${target.username}`}
            </h1>
            <p className="text-sm text-gray-500">@{target.username}</p>
          </div>
        </div>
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
          <div className="flex flex-col gap-2">
            {bloqueadoPorMi ? (
              <form action={desbloquearUsuario.bind(null, target.id, `/perfil/${target.username}`)}>
                <BotonSecundario>Desbloquear</BotonSecundario>
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {/* Escribirle: solo a un contacto aceptado, que es a quien
                    deja escribir la base (CLAUDE.md §4.20). Va con los
                    botones de vínculo y por encima de la sección "Contacto",
                    donde viven las acciones serias. */}
                {contacto?.status === "accepted" && (
                  <Link
                    href={`/mensajes/${target.username}`}
                    className="flex items-center gap-2 rounded-full border border-[#DAD2F8] px-4 py-2 text-sm font-semibold text-[#5B3FE0] transition active:scale-[0.97] hover:bg-[#EDE7FB]"
                  >
                    <IconoMensaje className="h-[15px] w-[15px]" />
                    Enviar mensaje
                  </Link>
                )}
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
              </div>
            )}

            {/* Las tres acciones serias van aparte y con confirmación: hasta
                hoy "Eliminar contacto" y "Bloquear" se ejecutaban al primer
                clic, entre los botones de añadir y aceptar. El rótulo
                "Contacto" ya no es un chip suelto: titula esta sección. */}
            {!bloqueadoPorMi && (
              <AccionesContacto
                targetId={target.id}
                targetUsername={target.username}
                esContacto={contacto?.status === "accepted"}
              />
            )}
          </div>
        )
      )}

      <div className="flex flex-col gap-3 border-t border-gray-100 pt-4">
        <h2 className="text-sm font-medium text-gray-700">Biblioteca</h2>

        {/* Las pestañas salen siempre que haya algo visible: lo que RLS no
            deja ver sencillamente no está en `libros`, así que una pestaña
            vacía solo significa que no comparte esa parte. */}
        {libros && libros.length > 0 && (
          <Tabs
            tabs={SECCIONES.map((s) => ({
              href:
                s.valor === "lecturas"
                  ? `/perfil/${target.username}`
                  : `/perfil/${target.username}?estado=${s.valor}`,
              etiqueta: s.etiqueta,
              activa: s.valor === seccion.valor,
            }))}
          />
        )}

        {!libros || libros.length === 0 ? (
          <p className="text-gray-500">No hay nada que ver aquí.</p>
        ) : visibles.length === 0 ? (
          <p className="text-gray-500">{seccion.vacio}</p>
        ) : (
          <ul className="flex flex-col rounded-2xl border border-[#F3F4F6] px-[11px]">
            {/* Sin esto se vuelve de guardar al principio de la lista: el
                ancla llega antes de que el <Suspense> haya pintado la fila. */}
            <IrAlAncla />
            {visibles.map((libro, indice) => {
              const estadoLabel = describeEstado(libro);
              const portada = libro.works?.editions?.find((e) => e.cover_url)?.cover_url;
              // Solo el primer autor: aquí se mira de pasada, no es la ficha.
              const autor = (libro.works?.work_contributors ?? [])
                .filter((c) => c.role === "author")
                .sort((a, b) => a.position - b.position)[0]?.persons?.name;
              const workId = libro.works?.id;
              const puedoAnadir =
                Boolean(user) && !esMiPropioPerfil && workId && !yaLosTengo.has(workId);
              // Solo en "Los quiere": es su lista de deseos, o sea lo unico
              // que de verdad le falta. En "Pendientes" ya lo tiene comprado
              // y en "Sus lecturas" ya lo ha leido.
              const regalable =
                seccion.valor === "quiere" && !esMiPropioPerfil && Boolean(workId);
              // De una relectura vale la nota más alta, igual que en "Mis
              // libros favoritos": la valoración es de la lectura, no del
              // libro, y quedarse con la última castigaría una relectura
              // floja de algo que le encantó.
              const notas = libro.reading_sessions
                .map((s) => s.rating)
                .filter((r): r is number => typeof r === "number");
              const mejorNota = notas.length ? Math.max(...notas) : null;
              const volver = `${rutaBase}#libro-${workId}`;
              return (
                <li
                  key={libro.id}
                  id={`libro-${workId}`}
                  className={`scroll-mt-4 py-[11px] ${
                    indice > 0 ? "border-t border-[#F3F4F6]" : ""
                  }`}
                >
                  <FilaLibro
                    href={`/libros/${workId}`}
                    portada={portada}
                    titulo={libro.works?.title_es || libro.works?.original_title}
                    autor={autor}
                    // En lugar del chip de estado va la valoración, en morado:
                    // la pestaña ya dice si es leído, pendiente o lo quiere,
                    // así que repetirlo en cada fila era ruido. El chip se
                    // queda SOLO para "Leyendo" y "Abandonado", que la pestaña
                    // "Sus lecturas" no distingue.
                    extra={
                      mejorNota !== null ? (
                        <Estrellas valor={mejorNota} tam={12} />
                      ) : (
                        // "Lo quiero", no "Lo quiere": es lo que devuelve
                        // describeEstado (src/lib/estado-lectura.ts), que
                        // habla desde el duenno del libro. Decia "Lo quiere"
                        // y por eso no coincidia nunca, asi que el chip se
                        // pintaba en la pestana "Los quiere" —justo donde el
                        // comentario de arriba dice que no debe salir— y de
                        // paso robaba ancho al titulo.
                        estadoLabel !== "Leído" &&
                        estadoLabel !== "Lo quiero" && (
                          <span className={`w-fit ${clasesEstado(estadoLabel)}`}>
                            {estadoLabel}
                          </span>
                        )
                      )
                    }
                    acciones={
                      puedoAnadir ? (
                        <>
                          {/* Los dos vuelven a esta misma fila: estás mirando
                              su estantería, y acabar en la ficha del libro te
                              obliga a buscar otra vez por dónde ibas. */}
                          <EnlaceAccion
                            href={`/libros/${workId}/leido?volver=${encodeURIComponent(volver)}`}
                            className={BOTON_ACCION_LIBRO}
                          >
                            Lo he leído
                          </EnlaceAccion>
                          <form action={actualizarEstado.bind(null, workId!)}>
                            <input type="hidden" name="estado" value="lo_quiero" />
                            <input type="hidden" name="volver" value={volver} />
                            <BotonEnvio className={BOTON_ACCION_LIBRO}>
                              Me lo apunto
                            </BotonEnvio>
                          </form>
                        </>
                      ) : undefined
                    }
                    // Solo las reseñas. Las estrellas grises que había aquí
                    // repetían la valoración que ya pinta la fila dos líneas
                    // más arriba, y en otro color.
                    debajo={
                      <>
                        {/* "Regálaselo" NO depende de `puedoAnadir`: que tú ya
                            tengas el libro no quita que él lo quiera, y de
                            hecho es entonces cuando más sentido tiene
                            regalárselo. Solo depende de que la lista sea la de
                            deseos y de que no sea tu propio perfil. Va aquí, a
                            lo ancho y debajo, por lo que explica
                            src/components/boton-comprar.tsx. */}
                        {regalable && (
                          <BotonComprar
                            datos={{
                              isbn13: libro.works?.editions?.find((e) => e.isbn13)?.isbn13,
                              titulo:
                                libro.works?.title_es || libro.works?.original_title,
                              autor,
                            }}
                            texto="Regálaselo"
                          />
                        )}
                        {libro.reading_sessions
                          .filter((se) => se.review)
                          .map((se) => (
                            <div
                              key={se.id}
                              className="text-[11px] leading-[14px] text-[#555064]"
                            >
                              {se.contains_spoilers ? (
                                <details>
                                  <summary className="cursor-pointer text-[#6B7280]">
                                    Contiene spoilers · mostrar reseña
                                  </summary>
                                  <p className="mt-1 whitespace-pre-wrap">«{se.review}»</p>
                                </details>
                              ) : (
                                <p className="whitespace-pre-wrap">«{se.review}»</p>
                              )}
                            </div>
                          ))}
                      </>
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}

        {/* Una vez al pie, no en cada fila: tiene que leerse antes de pulsar,
            pero repetida en cada libro seria ruido. */}
        {seccion.valor === "quiere" && !esMiPropioPerfil && visibles.length > 0 && (
          <NotaAfiliado />
        )}
      </div>
    </div>
  );
}

function BotonPrimario({ children }: { children: React.ReactNode }) {
  return (
    <BotonEnvio className="rounded-full bg-[#5B3FE0] px-3 py-2 text-sm font-medium text-white hover:bg-[#4B32C4]">
      {children}
    </BotonEnvio>
  );
}

function BotonSecundario({ children }: { children: React.ReactNode }) {
  return (
    <BotonEnvio className="rounded-full border border-gray-200 px-3 py-2 text-sm font-medium text-[#2B2440] hover:bg-gray-50">
      {children}
    </BotonEnvio>
  );
}
