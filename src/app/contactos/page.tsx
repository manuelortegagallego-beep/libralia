import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BotonEnvio } from "@/components/boton-accion";
import { BotonPrincipal, EstadoVacio, Pantalla } from "@/components/pantalla";
import { Avatar } from "@/components/avatar";
import { firmarAvatares } from "@/lib/avatares";
import {
  aceptarSolicitud,
  desbloquearUsuario,
  eliminarContacto,
} from "@/lib/contactos-actions";
import { BOTON_ACCION_LIBRO } from "@/components/botones";
import { BotonInvitar } from "@/components/boton-invitar";
import { LecturasDeContactos } from "./lecturas-contactos";
import { ListaMensajes } from "./lista-mensajes";
import { ListaContactos, type ContactoVista } from "./lista-contactos";

// La lista de contactos depende de quién ha iniciado sesión: nunca es estática.
export const instant = false;

// Contactos dejó de ser una pestaña de Perfil el 15-12-2026: tiene varias
// secciones propias y no caben dos filas de pestañas en 390 px. Se llega
// desde la barra inferior, desde el contador "Contactos" de Mi perfil y desde
// Actividad.
//
// El 20-12-2026 desapareció la pestaña "Buscar": buscar a alguien y mirar a
// quién ya tienes eran la misma intención partida en dos sitios, y había que
// elegir pestaña antes de escribir. El buscador vive ahora dentro de
// "Contactos" —que se llamó "Tus contactos" hasta el 21-12-2026— y el hueco
// que dejó lo ocupa "Mensajes" (§4.20).
const SECCIONES = [
  { valor: "contactos", etiqueta: "Contactos" },
  { valor: "lecturas", etiqueta: "Sus lecturas" },
  { valor: "mensajes", etiqueta: "Mensajes" },
  { valor: "solicitudes", etiqueta: "Solicitudes" },
] as const;

type Valor = (typeof SECCIONES)[number]["valor"];

type Props = { searchParams: Promise<{ tab?: string }> };

export default async function ContactosPage({ searchParams }: Props) {
  const { tab } = await searchParams;
  // `?tab=buscar` ya no existe, pero hay enlaces repartidos (y gente con la
  // pestaña abierta): cae en "Contactos", que es donde está ahora el
  // buscador. Mismo criterio que con `?tab=avisos` en Actividad (§12).
  const actual: Valor = SECCIONES.find((s) => s.valor === tab)?.valor ?? "contactos";

  return (
    <Pantalla
      titulo="Contactos"
      subtitulo="Tu círculo lector."
      tabs={SECCIONES.map((s) => ({
        href: s.valor === "contactos" ? "/contactos" : `/contactos?tab=${s.valor}`,
        etiqueta: s.etiqueta,
        activa: s.valor === actual,
      }))}
    >
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        {actual === "lecturas" ? (
          <LecturasDeContactos />
        ) : actual === "mensajes" ? (
          <ListaMensajes />
        ) : (
          <Listas seccion={actual} />
        )}
      </Suspense>
    </Pantalla>
  );
}

type ContactoFila = { requester_id: string; addressee_id: string; status: string };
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

async function Listas({ seccion }: { seccion: "contactos" | "solicitudes" }) {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const { data: contactos } = await supabase
    .from("contacts")
    .select("requester_id, addressee_id, status")
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
    .returns<ContactoFila[]>();

  const filas = contactos ?? [];
  const otrosIds = Array.from(
    new Set(filas.map((f) => (f.requester_id === user.id ? f.addressee_id : f.requester_id)))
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
  // Se piden ANTES que las listas porque desde el 19-12-2026 bloquear ya no
  // borra el vínculo de contacto: la fila sigue ahí, tapada por `can_view`,
  // para que desbloquear la devuelva. Sin este filtro, un bloqueado saldría
  // a la vez en "Contactos" (como "alguien", porque su perfil no se
  // puede leer) y en "Contactos bloqueados".
  const [{ data: bloqueadosRaw }, { data: reportesRaw }] = await Promise.all([
    supabase.rpc("mis_bloqueados"),
    supabase.rpc("mis_reportes"),
  ]);
  const bloqueados = (bloqueadosRaw ?? []) as unknown as Bloqueado[];
  const reportes = (reportesRaw ?? []) as unknown as Reporte[];
  const estaBloqueado = (id: string) => bloqueados.some((b) => b.id === id);
  const elOtro = (f: ContactoFila) =>
    f.requester_id === user.id ? f.addressee_id : f.requester_id;
  // Un bloqueo en cualquiera de los dos sentidos saca la fila de aquí: lo que
  // devuelve `mis_bloqueados()` son los que has bloqueado tú, y a quien te ha
  // bloqueado a ti tampoco se le puede leer el perfil, así que saldría como
  // "alguien". Las dos cosas se resuelven con el mismo filtro.
  const visible = (f: ContactoFila) =>
    !estaBloqueado(elOtro(f)) && usernamePor(elOtro(f)) !== "";

  const aceptados = filas.filter((f) => f.status === "accepted" && visible(f));
  const recibidas = filas.filter(
    (f) => f.status === "pending" && f.addressee_id === user.id && visible(f)
  );
  const enviadas = filas.filter(
    (f) => f.status === "pending" && f.requester_id === user.id && visible(f)
  );

  if (seccion === "solicitudes") {
    if (recibidas.length === 0 && enviadas.length === 0) {
      return (
        <EstadoVacio
          titulo="Nada pendiente"
          texto={<>Aquí verás las solicitudes que te lleguen y las que mandes tú.</>}
          accion={<BotonPrincipal href="/contactos">Buscar contactos</BotonPrincipal>}
        />
      );
    }
    return (
      <div className="flex flex-col gap-6">
        <Grupo titulo="Recibidas" vacio="No tienes solicitudes pendientes.">
          {recibidas.map((f) => (
            <Fila
              key={f.requester_id}
              nombre={nombrePor(f.requester_id)}
              username={usernamePor(f.requester_id)}
              foto={fotoPor(f.requester_id)}
              accion={
                // Hasta el 31-12-2026 esta lista no ofrecía NADA: para
                // aceptar había que entrar en el perfil, y para rechazar no
                // había forma desde aquí. Sin confirmación, al revés que
                // eliminar un contacto ya aceptado (§12): una solicitud
                // pendiente no se pierde, se puede volver a mandar.
                <div className="flex flex-none items-center gap-2">
                  <form
                    action={aceptarSolicitud.bind(
                      null,
                      f.requester_id,
                      usernamePor(f.requester_id),
                      VOLVER_SOLICITUDES
                    )}
                  >
                    <BotonEnvio className={BOTON_ACCION_LIBRO}>Aceptar</BotonEnvio>
                  </form>
                  <form
                    action={eliminarContacto.bind(
                      null,
                      f.requester_id,
                      usernamePor(f.requester_id),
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

        <Grupo titulo="Enviadas" vacio="No has enviado ninguna solicitud.">
          {enviadas.map((f) => (
            <Fila
              key={f.addressee_id}
              nombre={nombrePor(f.addressee_id)}
              username={usernamePor(f.addressee_id)}
              foto={fotoPor(f.addressee_id)}
              accion={
                <form
                  action={eliminarContacto.bind(
                    null,
                    f.addressee_id,
                    usernamePor(f.addressee_id),
                    VOLVER_SOLICITUDES
                  )}
                >
                  <BotonEnvio className="flex-none rounded-full px-3 py-2 text-xs font-semibold leading-[15px] text-[#6B7280] transition hover:bg-gray-50">
                    Cancelar
                  </BotonEnvio>
                </form>
              }
            />
          ))}
        </Grupo>
      </div>
    );
  }

  // "Contactos" ya no tiene estado vacío con ilustración: su sitio lo
  // ocupan el buscador y el botón de invitar, que es lo que de verdad saca a
  // alguien de tener cero contactos. El botón que había llevaba a
  // `?tab=buscar`, una pestaña que ya no existe.
  const vista: ContactoVista[] = aceptados.map((f) => {
    const id = elOtro(f);
    return { id, username: usernamePor(id), nombre: nombrePor(id), foto: fotoPor(id) };
  });

  return (
    <div className="flex flex-col gap-6">
      <ListaContactos contactos={vista} />

      <Suspense fallback={null}>
        <BotonInvitar />
      </Suspense>

      {/* Sin ninguno, no se pinta ni el titular: un título sobre un hueco
          sugiere que falta algo por cargar. */}
      {bloqueados.length > 0 && (
        <Grupo titulo="Contactos bloqueados" vacio="">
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
        <Grupo titulo="Contactos reportados" vacio="">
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
