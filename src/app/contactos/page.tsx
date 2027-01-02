import { Suspense } from "react";
import { SugerenciasPersonas } from "@/components/sugerencias-personas";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BotonEnvio } from "@/components/boton-accion";
import { BotonPrincipal, EstadoVacio, Pantalla } from "@/components/pantalla";
import { Avatar } from "@/components/avatar";
import { firmarAvatares } from "@/lib/avatares";
import {
  aceptarSeguidor,
  desbloquearUsuario,
  quitarSeguidor,
} from "@/lib/contactos-actions";
import { vinculoEntre, type FilaFollow } from "@/lib/seguir";
import { perfilDeLaSesion } from "@/lib/perfil-sesion";
import { BOTON_ACCION_LIBRO } from "@/components/botones";
import { BotonInvitar } from "@/components/boton-invitar";
import { LecturasDeContactos } from "./lecturas-contactos";
import { ListaMensajes } from "./lista-mensajes";
import { ListaPersonas, type PersonaVista } from "./lista-personas";

// La lista depende de quién ha iniciado sesión: nunca es estática.
export const instant = false;

// PERSONAS (31-12-2026; se llamó "Contactos" hasta hoy).
//
// Dejó de ser una pestaña de Perfil el 15-12-2026: tiene varias secciones
// propias y no caben dos filas de pestañas en 390 px. Se llega desde la barra
// inferior, desde los contadores de Mi perfil y desde Actividad.
//
// LA RUTA SIGUE SIENDO `/contactos`, y eso es deliberado: lo que cambia es el
// modelo, no la dirección, y hay enlaces repartidos por los chats de la beta.
// Es el mismo criterio que conservó `?tab=avisos` cuando "Avisos" pasó a
// llamarse "Notificaciones", y `?tab=buscar` cuando esa pestaña desapareció
// (§12). Lo pegado en un chat no se corrige solo.
//
// Las dos listas son DOS y no una porque el vínculo dejó de ser simétrico: a
// quien sigues y quien te sigue ya no son la misma gente.
const SECCIONES = [
  { valor: "siguiendo", etiqueta: "Siguiendo" },
  { valor: "seguidores", etiqueta: "Seguidores" },
  { valor: "lecturas", etiqueta: "Lo que leen" },
  { valor: "mensajes", etiqueta: "Mensajes" },
  { valor: "solicitudes", etiqueta: "Solicitudes" },
] as const;

type Valor = (typeof SECCIONES)[number]["valor"];

type Props = { searchParams: Promise<{ tab?: string }> };

export default async function PersonasPage({ searchParams }: Props) {
  const { tab } = await searchParams;
  // `?tab=buscar` y `?tab=contactos` ya no existen, pero hay enlaces
  // repartidos (y gente con la pestaña abierta): caen en "Siguiendo", que es
  // donde está ahora el buscador.
  const actual: Valor = SECCIONES.find((s) => s.valor === tab)?.valor ?? "siguiendo";

  // "Solicitudes" SOLO con perfil privado, que es el único caso en que hay
  // algo que atender: con uno público el trigger acepta el seguimiento al
  // insertar, así que la pestaña estaría siempre vacía y una pestaña vacía es
  // ruido. Las que mandas tú y siguen pendientes no se pierden: salen en
  // "Siguiendo" como "Solicitado", con el botón que las cancela.
  //
  // No cuesta un viaje: `perfilDeLaSesion` está memoizada dentro de la
  // petición y el layout raíz ya la ha pedido (§12), y `privado` es una
  // columna más de ese mismo `select`.
  const yo = await perfilDeLaSesion();
  const privado = yo?.privado ?? false;
  const visibles = SECCIONES.filter((s) => s.valor !== "solicitudes" || privado);
  // Con perfil público, un enlace a ?tab=solicitudes no debe dejar la pantalla
  // sin ninguna pestaña activa.
  const seccion: Valor = actual === "solicitudes" && !privado ? "siguiendo" : actual;

  return (
    <Pantalla
      titulo="Comunidad"
      subtitulo="A quién sigues y quién te sigue."
      tabs={visibles.map((s) => ({
        href: s.valor === "siguiendo" ? "/contactos" : `/contactos?tab=${s.valor}`,
        etiqueta: s.etiqueta,
        activa: s.valor === seccion,
      }))}
    >
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        {seccion === "lecturas" ? (
          <LecturasDeContactos />
        ) : seccion === "mensajes" ? (
          <ListaMensajes />
        ) : (
          <Listas seccion={seccion} />
        )}
      </Suspense>
    </Pantalla>
  );
}

type PerfilMini = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
};
type Bloqueado = { id: string; username: string; display_name: string };
type Reporte = {
  id: string;
  target_id: string;
  username: string;
  display_name: string;
  reason: string;
};

// Las acciones de esta pestaña vuelven a ella, no al perfil del otro: desde
// una lista lo que se quiere es seguir despachándola (§12, 17-12-2026).
const VOLVER_SOLICITUDES = "/contactos?tab=solicitudes";

async function Listas({
  seccion,
}: {
  seccion: "siguiendo" | "seguidores" | "solicitudes";
}) {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  // UNA sola consulta para las tres listas y para el vínculo de cada fila.
  // `follows_select` deja ver las filas en las que eres el que sigue o el
  // seguido, así que esto es todo lo tuyo y nada más: no hace falta ninguna
  // función `security definer` para tus propias listas. `lista_seguimientos`
  // existe para ver las de OTRA persona, que es otra pregunta.
  const { data: follows } = await supabase
    .from("follows")
    .select("follower_id, followee_id, status")
    .or(`follower_id.eq.${user.id},followee_id.eq.${user.id}`)
    .returns<FilaFollow[]>();

  const filas = follows ?? [];
  const otrosIds = Array.from(
    new Set(
      filas.map((f) => (f.follower_id === user.id ? f.followee_id : f.follower_id))
    )
  );

  const { data: perfiles } = otrosIds.length
    ? await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url")
        .in("id", otrosIds)
        .returns<PerfilMini[]>()
    : { data: [] as PerfilMini[] };

  // Las caras del listado: el bucket es privado, así que la ruta guardada hay
  // que firmarla, y en lote porque esta lista puede traer muchas (§4.14).
  const firmadas = await firmarAvatares(supabase, (perfiles ?? []).map((p) => p.avatar_url));

  const perfilPor = (id: string) => perfiles?.find((p) => p.id === id);
  const nombrePor = (id: string) => {
    const p = perfilPor(id);
    return p ? p.display_name || `@${p.username}` : "alguien";
  };
  const usernamePor = (id: string) => perfilPor(id)?.username ?? "";
  const fotoPor = (id: string) => {
    const ruta = perfilPor(id)?.avatar_url;
    return (ruta && firmadas.get(ruta)) || null;
  };

  // Bloqueados y reportados: dos funciones `security definer` acotadas
  // (20261227000000). Hace falta la de la base porque un bloqueo tapa el
  // perfil del bloqueado, así que por la vía normal no hay forma de ponerle
  // nombre a la fila — y sin nombre no hay a quién desbloquear.
  // El cast es porque database.types.ts no conoce todavía estas dos, como ya
  // pasa con `tarjetas_de_perfil` en notificaciones.ts.
  //
  // Se piden ANTES que las listas porque bloquear no borra el vínculo
  // (§4.7, 19-12-2026): la fila sigue ahí, tapada por `can_view`, para que
  // desbloquear la devuelva. Sin este filtro, un bloqueado saldría a la vez
  // en "Siguiendo" (como "alguien", porque su perfil no se puede leer) y en
  // "Personas bloqueadas".
  const [{ data: bloqueadosRaw }, { data: reportesRaw }] = await Promise.all([
    supabase.rpc("mis_bloqueados"),
    supabase.rpc("mis_reportes"),
  ]);
  const bloqueados = (bloqueadosRaw ?? []) as unknown as Bloqueado[];
  const reportes = (reportesRaw ?? []) as unknown as Reporte[];
  const estaBloqueado = (id: string) => bloqueados.some((b) => b.id === id);
  // Un bloqueo en cualquiera de los dos sentidos saca la fila de aquí: lo que
  // devuelve `mis_bloqueados()` son los que has bloqueado tú, y a quien te ha
  // bloqueado a ti tampoco se le puede leer el perfil, así que saldría como
  // "alguien". Las dos cosas se resuelven con el mismo filtro.
  const visible = (id: string) => !estaBloqueado(id) && usernamePor(id) !== "";

  const aVista = (id: string): PersonaVista => ({
    id,
    username: usernamePor(id),
    nombre: nombrePor(id),
    foto: fotoPor(id),
    vinculo: vinculoEntre(filas, user.id, id),
  });

  // "Siguiendo" incluye lo que has pedido y aún no te han aceptado, marcado
  // como "Solicitado": es tu intención de seguir a alguien, y si no saliera
  // aquí no habría dónde cancelarla. Es además lo que hace Instagram.
  const siguiendo = filas
    .filter((f) => f.follower_id === user.id && visible(f.followee_id))
    .map((f) => f.followee_id);
  const seguidores = filas
    .filter(
      (f) => f.followee_id === user.id && f.status === "accepted" && visible(f.follower_id)
    )
    .map((f) => f.follower_id);
  const recibidas = filas.filter(
    (f) => f.followee_id === user.id && f.status === "pending" && visible(f.follower_id)
  );

  if (seccion === "solicitudes") {
    if (recibidas.length === 0) {
      return (
        <EstadoVacio
          titulo="Nada pendiente"
          texto={<>Aquí verás a quien te pida seguirte, porque tu perfil es privado.</>}
          accion={<BotonPrincipal href="/buscar?tipo=personas">Buscar lectores</BotonPrincipal>}
        />
      );
    }
    return (
      <div className="flex flex-col gap-6">
        <Grupo titulo="Quieren seguirte" vacio="">
          {recibidas.map((f) => (
            <Fila
              key={f.follower_id}
              nombre={nombrePor(f.follower_id)}
              username={usernamePor(f.follower_id)}
              foto={fotoPor(f.follower_id)}
              accion={
                // Sin confirmación, al revés que dejar de seguir a alguien
                // (§12): una solicitud pendiente no se pierde, se puede
                // volver a mandar.
                <div className="flex flex-none items-center gap-2">
                  <form
                    action={aceptarSeguidor.bind(
                      null,
                      f.follower_id,
                      usernamePor(f.follower_id),
                      VOLVER_SOLICITUDES
                    )}
                  >
                    <BotonEnvio className={BOTON_ACCION_LIBRO}>Aceptar</BotonEnvio>
                  </form>
                  <form
                    action={quitarSeguidor.bind(
                      null,
                      f.follower_id,
                      usernamePor(f.follower_id),
                      VOLVER_SOLICITUDES
                    )}
                  >
                    <BotonEnvio className="rounded-full px-3 py-2 text-xs font-semibold leading-[15px] text-[#6B7280] transition hover:bg-gray-50">
                      Rechazar
                    </BotonEnvio>
                  </form>
                </div>
              }
            />
          ))}
        </Grupo>
      </div>
    );
  }

  if (seccion === "seguidores") {
    return (
      <div className="flex flex-col gap-6">
        <ListaPersonas
          personas={seguidores.map(aVista)}
          vacio="Todavía no te sigue nadie."
          volverA="/contactos?tab=seguidores"
        />
        <Suspense fallback={null}>
          <BotonInvitar />
        </Suspense>
      </div>
    );
  }

  // "Siguiendo" no tiene estado vacío con ilustración: su sitio lo ocupan el
  // buscador y el botón de invitar, que es lo que de verdad saca a alguien de
  // no seguir a nadie.
  return (
    <div className="flex flex-col gap-6">
      <ListaPersonas
        personas={siguiendo.map(aVista)}
        buscador
        vacio="Todavía no sigues a nadie."
        volverA="/contactos"
      />

      {/* A QUIÉN SEGUIR (02-01-2027), y solo mientras quede círculo por
          construir: con diez o más seguidos esta lista ya es suya y una
          sección de sugerencias debajo sería ruido. Es el mismo tope que usa
          el botón de invitar desde el 14-12-2026.

          En su propio <Suspense> porque detrás hay una consulta: el marco y
          la lista de siempre se pintan antes (§12). */}
      {siguiendo.length < 10 && (
        <Suspense fallback={null}>
          <SugerenciasPersonas volverA="/contactos" />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <BotonInvitar />
      </Suspense>

      {/* Sin ninguno, no se pinta ni el titular: un título sobre un hueco
          sugiere que falta algo por cargar. */}
      {bloqueados.length > 0 && (
        <Grupo titulo="Personas bloqueadas" vacio="">
          {bloqueados.map((b) => (
            <Fila
              key={b.id}
              nombre={b.display_name || `@${b.username}`}
              username={b.username}
              // El perfil de un bloqueado no se puede abrir (`can_view` lo
              // tapa), así que la fila no enlaza a ninguna parte.
              enlazar={false}
              accion={<Desbloquear id={b.id} />}
            />
          ))}
        </Grupo>
      )}

      {reportes.length > 0 && (
        <Grupo titulo="Personas reportadas" vacio="">
          {reportes.map((r) => (
            <Fila
              key={r.id}
              nombre={r.display_name || `@${r.username}`}
              username={r.username}
              enlazar={!estaBloqueado(r.target_id)}
              detalle={r.reason}
              // Reportar no bloquea por sí solo, así que solo hay a quien
              // desbloquear si además se bloqueó.
              accion={estaBloqueado(r.target_id) ? <Desbloquear id={r.target_id} /> : null}
            />
          ))}
        </Grupo>
      )}
    </div>
  );
}

function Desbloquear({ id }: { id: string }) {
  return (
    // Vuelve a Contactos, no al perfil: el perfil de un bloqueado no se abre,
    // y era ahí donde vivía el único botón de desbloquear hasta hoy.
    <form action={desbloquearUsuario.bind(null, id, "/contactos")}>
      <BotonEnvio className="flex-none rounded-full border border-[#DAD2F8] px-[11px] py-[6px] text-[11px] font-semibold leading-[14px] text-[#5B3FE0] hover:bg-[#EDE7FB]">
        Desbloquear
      </BotonEnvio>
    </form>
  );
}

function Grupo({
  titulo,
  vacio,
  children,
}: {
  titulo: string;
  vacio: string;
  children: React.ReactNode;
}) {
  const lista = Array.isArray(children) ? children : [children];
  const hayAlgo = lista.some((c) => c !== undefined && c !== null && c !== false);
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-[15px] font-bold leading-[19px] text-[#2B2440]">{titulo}</h2>
      {hayAlgo ? (
        <ul className="flex flex-col gap-2">{children}</ul>
      ) : (
        <p className="text-sm text-gray-500">{vacio}</p>
      )}
    </div>
  );
}

function Fila({
  nombre,
  username,
  foto = null,
  detalle,
  accion,
  enlazar = true,
}: {
  nombre: string;
  username: string;
  foto?: string | null;
  detalle?: string;
  accion?: React.ReactNode;
  enlazar?: boolean;
}) {
  const identidad = (
    <>
      <Avatar url={foto} displayName={nombre} username={username} />
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-medium text-[#2B2440]">{nombre}</span>
        {detalle && <span className="truncate text-xs text-gray-500">{detalle}</span>}
      </div>
    </>
  );

  // Con acción, el marco deja de ser el enlace: un <button> dentro de un <a>
  // es HTML inválido y rompe el teclado.
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-gray-100 p-3">
      {enlazar ? (
        <Link
          href={`/perfil/${username}`}
          className="flex min-w-0 flex-1 items-center gap-3 transition hover:opacity-70"
        >
          {identidad}
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3">{identidad}</div>
      )}
      {accion}
    </li>
  );
}
