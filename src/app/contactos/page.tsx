import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BotonEnvio } from "@/components/boton-accion";
import { BotonPrincipal, EstadoVacio, Pantalla } from "@/components/pantalla";
import { Avatar } from "@/components/avatar";
import { firmarAvatares } from "@/lib/avatares";
import { desbloquearUsuario } from "@/lib/contactos-actions";
import { BuscarUsuarioForm } from "./buscar-usuario-form";
import { BotonInvitar } from "@/components/boton-invitar";
import { LecturasDeContactos } from "./lecturas-contactos";

// La lista de contactos depende de quién ha iniciado sesión: nunca es estática.
export const instant = false;

// Contactos dejó de ser una pestaña de Perfil el 15-12-2026: tiene cuatro
// secciones propias y no caben dos filas de pestañas en 390 px. Se llega
// desde el contador "Contactos" de Mi perfil y desde Actividad.
const SECCIONES = [
  { valor: "contactos", etiqueta: "Tus contactos" },
  { valor: "lecturas", etiqueta: "Sus lecturas" },
  // "Buscar" a secas: con "Buscar contacto" las cuatro pestañas no entraban
  // en 390 px y la última quedaba fuera de la vista. La pantalla ya se
  // titula Contactos, así que no hace falta repetirlo.
  { valor: "buscar", etiqueta: "Buscar" },
  { valor: "solicitudes", etiqueta: "Solicitudes" },
] as const;

type Valor = (typeof SECCIONES)[number]["valor"];

type Props = { searchParams: Promise<{ tab?: string }> };

export default async function ContactosPage({ searchParams }: Props) {
  const { tab } = await searchParams;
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
      {actual === "buscar" && (
        <>
          <BuscarUsuarioForm />
          <Suspense fallback={null}>
            <BotonInvitar />
          </Suspense>
        </>
      )}

      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        {actual === "lecturas" ? <LecturasDeContactos /> : <Listas seccion={actual} />}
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

async function Listas({ seccion }: { seccion: Valor }) {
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
  // a la vez en "Tus contactos" (como "alguien", porque su perfil no se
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
          accion={<BotonPrincipal href="/contactos?tab=buscar">Buscar contactos</BotonPrincipal>}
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
            />
          ))}
        </Grupo>
      </div>
    );
  }

  // "buscar" enseña el formulario arriba y, debajo, los contactos que ya
  // tienes, para no mandar dos veces la misma solicitud. Los bloqueados y los
  // reportados no pintan ahí: no vienen a cuento buscando a alguien nuevo.
  if (seccion === "buscar") {
    if (aceptados.length === 0) return null;
    return (
      <Grupo titulo="Tus contactos" vacio="Todavía no tienes contactos.">
        {aceptados.map((f) => {
          const otroId = f.requester_id === user.id ? f.addressee_id : f.requester_id;
          return (
            <Fila
              key={otroId}
              nombre={nombrePor(otroId)}
              username={usernamePor(otroId)}
              foto={fotoPor(otroId)}
            />
          );
        })}
      </Grupo>
    );
  }

  const hayAlgo = aceptados.length > 0 || bloqueados.length > 0 || reportes.length > 0;
  if (!hayAlgo) {
    return (
      <EstadoVacio
        titulo="Todavía no tienes contactos"
        texto={
          <>
            Busca a alguien por su nombre de usuario o mándale tu enlace de
            invitación.
          </>
        }
        accion={<BotonPrincipal href="/contactos?tab=buscar">Buscar contactos</BotonPrincipal>}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {aceptados.length > 0 && (
        <Grupo titulo="Tus contactos" vacio="Todavía no tienes contactos.">
          {aceptados.map((f) => {
            const otroId = f.requester_id === user.id ? f.addressee_id : f.requester_id;
            return (
              <Fila
                key={otroId}
                nombre={nombrePor(otroId)}
                username={usernamePor(otroId)}
                foto={fotoPor(otroId)}
              />
            );
          })}
        </Grupo>
      )}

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
