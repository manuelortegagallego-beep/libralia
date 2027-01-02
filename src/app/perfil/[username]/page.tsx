import type { Metadata } from "next";
import { Suspense } from "react";
import { rutaDeObra } from "@/lib/obra-url";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { origenPublico } from "@/lib/origen";
import { BarraInferior } from "@/components/barra-inferior";
import { MarcaLibbook, PieSinSesion, Tabs } from "@/components/pantalla";
import { PieLegal } from "@/components/pagina-legal";
import { usuarioActual } from "@/lib/sesion";
import { describeEstado, clasesEstado } from "@/lib/estado-lectura";
import {
  aceptarSeguidor,
  desbloquearUsuario,
  quitarSeguidor,
} from "@/lib/contactos-actions";
import { vinculoCon, type Vinculo } from "@/lib/seguir";
import { BotonSeguir } from "@/components/boton-seguir";
import { IconoMensaje } from "@/components/iconos";
import { AccionesContacto } from "./acciones-contacto";
import { Estrellas } from "@/components/iconos";
import { BotonEnvio } from "@/components/boton-accion";
import {
  AccionesTarjeta,
  RejillaLibros,
  TarjetaLibro,
} from "@/components/tarjeta-libro";
import { ResenaTexto } from "@/components/resenas-contactos";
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

// Un perfil es la única pantalla de la app cuya indexación la decide su
// dueño, así que esto no es una constante: es una consulta. Hacen falta las
// dos condiciones. Que el perfil sea **público**, porque uno privado no se
// puede ni leer sin sesión y un buscador nunca la tiene; y que no se haya
// quitado de los buscadores (`profiles.indexable`, §4.24), que es cosa suya
// y distinta de salir o no del directorio (`discoverable`).
//
// Quien decide qué vuelve de aquí sigue siendo RLS, no este código: la
// consulta va con el cliente del usuario, así que a un robot `can_view` solo
// le devuelve fila si el perfil es público. Por eso basta con mirar lo que
// llega: sin fila, no se indexa y el nombre ni se nombra.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  await connection();
  const supabase = await createClient();

  const { data } = await supabase
    .from("profiles")
    .select("display_name, bio, profile_visibility, indexable")
    .eq("username", username)
    .maybeSingle();

  const indexable =
    data?.profile_visibility === "public" && data?.indexable === true;
  const nombre = data?.display_name?.trim() || `@${username}`;
  const descripcion =
    data?.bio?.trim() || `Las lecturas de @${username} en Libbook.`;

  return {
    title: `${nombre} · Libbook`,
    description: descripcion,
    alternates: { canonical: `/perfil/${username}` },
    robots: indexable
      ? { index: true, follow: true }
      : { index: false, follow: false },
    // Sin tarjeta cuando no se indexa: un perfil que no sale en buscadores
    // tampoco tiene por qué desplegarse al pegar el enlace en un chat.
    ...(indexable
      ? {
          openGraph: {
            title: nombre,
            description: descripcion,
            url: `${await origenPublico()}/perfil/${username}`,
            siteName: "Libbook",
            type: "profile",
            locale: "es_ES",
          },
        }
      : {}),
  };
}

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
  // DESDE EL 31-12-2026 ESTA PANTALLA SE ABRE SIN CUENTA: un perfil público
  // se lee sin sesión, así que aquí aterriza gente de fuera igual que en la
  // ficha de un libro. A esa no se le pinta la barra inferior, cuyas cinco
  // pestañas la mandarían a /login, que es una pared y no una navegación: ve
  // la marca arriba y, al pie, por dónde entrar. Es exactamente lo que hace
  // `Pantalla` desde el 26-12-2026, y las dos piezas se reusan de allí para
  // que no haya dos versiones del mismo pie.
  //
  // `usuarioActual` está memoizada por petición y el layout raíz ya la usa
  // para la cara, así que esto NO añade un viaje.
  const haySesion = Boolean(await usuarioActual());
  return (
    <main
      className={`mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-5 px-5 pt-6 ${
        haySesion
          ? "pb-[calc(7rem+env(safe-area-inset-bottom))]"
          : "pb-[calc(2.5rem+env(safe-area-inset-bottom))]"
      }`}
    >
      {/* Esta pantalla lleva marco propio, así que la cara se pone a mano:
          va donde la barra inferior, que es la regla (ver cara-perfil.tsx). */}
      <header className="flex items-center">
        {haySesion ? <CaraPerfil /> : <MarcaLibbook />}
      </header>
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Contenido username={username} searchParams={searchParams} />
      </Suspense>
      {!haySesion && <PieSinSesion />}
      <PieLegal className="mt-2" />
      {haySesion && <BarraInferior />}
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
    // El año NO se pinta en la tarjeta —se mira de pasada, no es la ficha
    // (14-12-2026)—, pero sí en el modal, que es la ficha en pequeño.
    first_year: number | null;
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

function Contador({
  href,
  n,
  uno,
  varios,
}: {
  href: string;
  n: number;
  uno: string;
  varios: string;
}) {
  return (
    <Link href={href} className="flex items-baseline gap-1 transition hover:opacity-70">
      <span className="text-[15px] font-bold leading-[19px] text-[#2B2440]">{n}</span>
      <span className="text-[12px] leading-[16px] text-[#6B7280]">{n === 1 ? uno : varios}</span>
    </Link>
  );
}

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
        // Sin sesión solo se llega aquí si el perfil es PRIVADO: uno público
        // se lee entero desde el 31-12-2026, así que ya no hace falta cuenta
        // para mirar. Y no se dice si existe o no: eso permitiría enumerar.
        <p className="text-gray-600">
          Este perfil es privado.{" "}
          <Link href="/login" className="font-medium text-[#5B3FE0] hover:underline">
            Inicia sesión
          </Link>{" "}
          para pedirle seguirle.
        </p>
      );
    }

    // El perfil completo no es visible: es PRIVADO y todavía no le sigues.
    // Hasta el 31-12-2026 este era el caso NORMAL —el valor por defecto era
    // 'contacts'— y desde la apertura es la excepción: un perfil público se
    // lee entero, hasta sin sesión. El enlace sigue sirviendo de invitación:
    // la misma tarjeta mínima de siempre, nunca datos sensibles (ni
    // biblioteca, ni lecturas, ni listas).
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
    // Y la foto, desde el 31-12-2026. Antes aquí iba siempre el monograma,
    // porque `can_view_avatar` solo miraba el `profile_visibility` del dueño;
    // ahora firma además la de quien está en el directorio de personas, que
    // es lo que permite reconocer a alguien antes de pedirle contacto. Quien
    // se quita del directorio vuelve a salir con monograma, sin tocar nada:
    // la firma simplemente no sale y `Avatar` cae al monograma.
    const foto = await firmarAvatar(supabase, presentacion?.[0]?.avatar_url);

    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Avatar
            url={foto}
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
          Su perfil es privado. Pídele seguirle para ver su biblioteca.
        </p>
        <BotonSeguir
          id={tarjeta.id}
          username={tarjeta.username}
          vinculo={await vinculoCon(supabase, user.id, tarjeta.id)}
          ancho
        />

        {/* Bloquear y reportar también a un desconocido (17-12-2026): la base
            ya lo permitía y solo faltaba ofrecerlo, así que a alguien que
            molestaba desde fuera de tu círculo no se le podía hacer nada. */}
        <AccionesContacto
          targetId={tarjeta.id}
          targetUsername={tarjeta.username}
          meSigue={false}
        />
      </div>
    );
  }

  const esYoMismo = user?.id === target.id;

  // El vínculo, que desde el 31-12-2026 es DIRECCIONAL: seguirle y que te
  // siga son cosas distintas, así que aquí hay seis estados y no tres.
  let vinculo: Vinculo = "ninguno";
  let bloqueadoPorMi = false;
  // Los dos contadores del perfil, que un perfil público tiene que poder
  // enseñar. Van por `contadores_de_perfil`, `security definer` acotada
  // (§4.24), porque `follows_select` solo deja ver TUS propias filas: contar
  // las de otro por la vía normal daría siempre cero. Devuelve dos enteros y
  // nada más: ni un id, ni un nombre.
  let seguidores = 0;
  let siguiendo = 0;
  if (user) {
    const [v, { data: b }, { data: cnt }] = await Promise.all([
      esYoMismo
        ? Promise.resolve<Vinculo>("ninguno")
        : vinculoCon(supabase, user.id, target.id),
      esYoMismo
        ? Promise.resolve({ data: null })
        : supabase
            .from("blocks")
            .select("blocker_id")
            .eq("blocker_id", user.id)
            .eq("blocked_id", target.id)
            .maybeSingle(),
      supabase.rpc("contadores_de_perfil", { p_ids: [target.id] }),
    ]);
    vinculo = v;
    bloqueadoPorMi = !!b;
    const fila = (cnt as unknown as { seguidores: number; siguiendo: number }[] | null)?.[0];
    seguidores = fila?.seguidores ?? 0;
    siguiendo = fila?.siguiendo ?? 0;
  }

  const { data: libros } = await supabase
    .from("user_books")
    .select(
      "id, reading_status, ownership, created_at, works ( id, slug, original_title, title_es, first_year, editions ( cover_url, isbn13 ), work_contributors ( role, position, persons ( name ) ) ), reading_sessions ( id, finished_on, rating, review, contains_spoilers )"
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

        {/* Los dos contadores, enlazados (31-12-2026). Es la mitad del
            descubrimiento: desde el perfil de alguien que lee lo que te gusta
            se llega a quién le lee a él. Las listas solo se abren si su
            perfil es público o es el tuyo, y eso lo decide la base
            (`lista_seguimientos`), no este enlace. */}
        {user && (
          <div className="mt-3 flex items-center gap-5">
            <Contador
              href={`/perfil/${target.username}/seguidores`}
              n={seguidores}
              uno="seguidor"
              varios="seguidores"
            />
            <Contador
              href={`/perfil/${target.username}/siguiendo`}
              n={siguiendo}
              uno="siguiendo"
              varios="siguiendo"
            />
          </div>
        )}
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
                {/* Escribirle: solo si os seguís LOS DOS, que es a quien deja
                    escribir la base (`private.nos_seguimos`, §4.20). Va con
                    los botones de vínculo y por encima de la sección, donde
                    viven las acciones serias. */}
                {vinculo === "mutuo" && (
                  <Link
                    href={`/mensajes/${target.username}`}
                    className="flex items-center gap-2 rounded-full border border-[#DAD2F8] px-4 py-2 text-sm font-semibold text-[#5B3FE0] transition active:scale-[0.97] hover:bg-[#EDE7FB]"
                  >
                    <IconoMensaje className="h-[15px] w-[15px]" />
                    Enviar mensaje
                  </Link>
                )}

                <BotonSeguir id={target.id} username={target.username} vinculo={vinculo} />

                {/* Te ha pedido seguirte: solo pasa con TU perfil en privado,
                    porque con uno público el trigger acepta al insertar. Es
                    lo único que este botón no resuelve solo, y por eso son
                    dos más y no una etiqueta. */}
                {vinculo === "me_pide" && (
                  <>
                    <span className="text-sm text-gray-500">Quiere seguirte</span>
                    <form action={aceptarSeguidor.bind(null, target.id, target.username, null)}>
                      <BotonPrimario>Aceptar</BotonPrimario>
                    </form>
                    <form action={quitarSeguidor.bind(null, target.id, target.username, null)}>
                      <BotonSecundario>Rechazar</BotonSecundario>
                    </form>
                  </>
                )}
              </div>
            )}

            {/* Las acciones serias van aparte y con confirmación: hasta el
                17-12-2026 "Eliminar contacto" y "Bloquear" se ejecutaban al
                primer clic, entre los botones de vínculo. */}
            {!bloqueadoPorMi && (
              <AccionesContacto
                targetId={target.id}
                targetUsername={target.username}
                meSigue={vinculo === "me_sigue" || vinculo === "mutuo"}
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
          <RejillaLibros>
            {/* Sin esto se vuelve de guardar al principio de la lista: el
                ancla llega antes de que el <Suspense> haya pintado la fila. */}
            <IrAlAncla />
            {visibles.map((libro) => {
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
              const resenas = libro.reading_sessions.filter((se) => se.review?.trim());
              const volver = `${rutaBase}#libro-${workId}`;
              return (
                <TarjetaLibro
                  key={libro.id}
                  id={`libro-${workId}`}
                  conModal
                  enMiBiblioteca={yaLosTengo.has(workId)}
                  workId={workId}
                  anio={libro.works?.first_year}
                  href={rutaDeObra(libro.works)}
                  portada={portada}
                  titulo={libro.works?.title_es || libro.works?.original_title || ""}
                  autor={autor}
                  // En lugar del chip de estado va la valoración, SIN el
                  // "4,5 / 5": la pestaña ya dice si es leído, pendiente o lo
                  // quiere, y a 104 px ese chip se comía el ancho. El valor
                  // sigue leyéndose en voz alta (`Estrellas` lo deja en un
                  // sr-only). El chip se queda SOLO para "Leyendo" y
                  // "Abandonado", que la pestaña "Sus lecturas" no distingue.
                  pie={
                    mejorNota !== null ? (
                      <Estrellas valor={mejorNota} tam={11} etiqueta={false} />
                    ) : (
                      // "Lo quiero", no "Lo quiere": es lo que devuelve
                      // describeEstado (src/lib/estado-lectura.ts), que habla
                      // desde el duenno del libro.
                      estadoLabel !== "Leído" &&
                      estadoLabel !== "Lo quiero" && (
                        <span className={`w-fit ${clasesEstado(estadoLabel)}`}>
                          {estadoLabel}
                        </span>
                      )
                    )
                  }
                  // La reseña, recortada a tres líneas. Entera se lee en la
                  // ficha del libro ("Lo que dicen otros lectores"), que es a
                  // donde lleva la tarjeta: a 104 px no cabe más, pero sin
                  // nada no se sabría que la hay.
                  debajo={
                    resenas.length > 0 ? (
                      <div className="flex flex-col gap-[3px]">
                        {resenas.map((se) => (
                          <ResenaTexto
                            key={se.id}
                            texto={se.review!}
                            spoilers={Boolean(se.contains_spoilers)}
                            recorte={3}
                          />
                        ))}
                      </div>
                    ) : undefined
                  }
                  acciones={
                    puedoAnadir ? (
                      /* Vuelven a esta misma tarjeta: estás mirando su
                         estantería, y acabar en la ficha del libro te obliga
                         a buscar otra vez por dónde ibas.
                         SIN `aviso`: detrás no hay un evento del feed, así
                         que no hay a quién notificar (CLAUDE.md §4.15). */
                      <AccionesTarjeta
                        workId={workId!}
                        titulo={libro.works?.title_es || libro.works?.original_title || ""}
                        volver={volver}
                      />
                    ) : undefined
                  }
                  // El botón de compra lo pinta el modal, siempre. Aquí solo
                  // se le dice el ISBN y cómo llamarlo: "Regálaselo" en su
                  // lista de deseos —que NO depende de `puedoAnadir`, porque
                  // que tú ya tengas el libro no quita que él lo quiera, y de
                  // hecho es entonces cuando más sentido tiene—, y el texto
                  // normal en el resto de pestañas.
                  isbn13={libro.works?.editions?.find((e) => e.isbn13)?.isbn13}
                  textoCompra={regalable ? "Regálaselo" : undefined}
                />
              );
            })}
          </RejillaLibros>
        )}

        {/* La nota se fue CON el botón, al modal: es donde hay que leerla
            antes de pulsar. */}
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
