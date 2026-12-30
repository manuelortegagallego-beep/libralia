import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Pantalla } from "@/components/pantalla";
import { createClient } from "@/lib/supabase/server";
import {
  empezarConexionInstagram,
  desconectarInstagram,
  descartarPublicacion,
  prepararImportacion,
} from "@/lib/instagram-actions";
import { BOTON_ACCION_LIBRO, PULSABLE } from "@/components/botones";
import { Estrellas } from "@/components/iconos";
import { BotonSincronizar } from "./botones";

export const instant = false;

// Traer a Libbook las reseñas que ya escribiste en Instagram (29-12-2026).
//
// LO QUE AQUÍ NO HAY, y es a propósito: no se pinta ninguna imagen de
// Instagram. Hacerlo haría que el navegador de cada persona se conectara a
// los servidores de Meta en cada visita, y eso habría que recogerlo en
// /privacidad y /cookies antes de publicarlo (§9: un texto legal que no
// recoge lo que la aplicación hace, miente). Se enseña el texto, que es lo
// que importa, y el enlace a la publicación original.

type Publicacion = {
  id: string;
  caption: string | null;
  permalink: string | null;
  posted_at: string | null;
  extraido: Propuesta | null;
};

type Propuesta = {
  titulo?: string | null;
  autor?: string | null;
  valoracion?: number | null;
  resena?: string | null;
  spoilers?: boolean;
};

const ERRORES: Record<string, string> = {
  "sin-cuenta":
    "No has compartido ninguna cuenta de Instagram. Vuelve a intentarlo y marca tu cuenta en la pantalla de Instagram. Tiene que ser profesional (de creador o de empresa).",
  cancelado: "No se ha conectado nada: cancelaste en Instagram.",
  estado: "Ese enlace no era válido. Vuelve a intentarlo desde aquí.",
  "ya-vinculada": "Esa cuenta de Instagram ya está vinculada a otra cuenta de Libbook.",
  guardar: "No hemos podido guardar la conexión. Inténtalo de nuevo.",
  conexion: "Instagram no nos ha dejado conectar. Inténtalo de nuevo.",
  "sin-configurar": "La conexión con Instagram todavía no está configurada.",
  "sin-titulo": "De esa publicación no hemos sacado ningún título. Búscalo tú.",
  "no-encontrada": "Esa publicación ya no está.",
};

export default async function InstagramPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; conectado?: string }>;
}) {
  return (
    <Pantalla
      titulo="Instagram"
      subtitulo="Trae a Libbook las reseñas que ya escribiste."
    >
      <Suspense fallback={<p className="text-xs text-[#6B7280]">Cargando…</p>}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </Pantalla>
  );
}

async function Contenido({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; conectado?: string }>;
}) {
  await connection();
  const { error, conectado } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // El nombre vinculado se lee del perfil, NO de la tabla del token: esa no
  // tiene ni política de lectura, a propósito.
  const { data: perfil } = await supabase
    .from("profiles")
    .select("instagram_username")
    .eq("id", user.id)
    .maybeSingle<{ instagram_username: string | null }>();

  const { data: publicaciones } = await supabase
    .from("instagram_posts")
    .select("id, caption, permalink, posted_at, extraido")
    .eq("estado", "pendiente")
    .order("posted_at", { ascending: false })
    .limit(50)
    .returns<Publicacion[]>();

  const conectadoComo = perfil?.instagram_username ?? null;

  return (
    <div className="flex flex-col gap-5">
      {error && ERRORES[error] && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-[13px] text-red-700">{ERRORES[error]}</p>
      )}
      {conectado && !error && (
        <p className="rounded-xl bg-[#EDE7FB] px-4 py-3 text-[13px] text-[#2B2440]">
          Cuenta conectada. Pulsa «Buscar reseñas nuevas» para traer tus publicaciones.
        </p>
      )}

      {!conectadoComo ? (
        <section className="flex flex-col gap-3">
          <p className="text-[14px] leading-[22px] text-[#555064]">
            Si reseñas libros en Instagram, no hace falta que lo escribas otra vez. Conecta
            tu cuenta y Libbook leerá tus publicaciones para proponerte las fichas: tú
            decides cuáles guardas y cómo quedan.
          </p>
          <p className="text-[13px] leading-[20px] text-[#6B7280]">
            Nada se guarda en tu biblioteca sin que lo confirmes. Puedes desconectar
            cuando quieras, y hace falta que tu cuenta de Instagram sea profesional
            (de creador o de empresa).
          </p>
          <form action={empezarConexionInstagram}>
            <button
              type="submit"
              className={`${PULSABLE} self-start rounded-full bg-[#5B3FE0] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#4B32C4]`}
            >
              Conectar Instagram
            </button>
          </form>
        </section>
      ) : (
        <section className="flex flex-col gap-3">
          <p className="text-[13px] text-[#6B7280]">
            Conectado como{" "}
            <strong className="font-semibold text-[#2B2440]">@{conectadoComo}</strong>.
          </p>
          {/* La salida para quien compartió más de una cuenta: el callback se
              queda con la primera, así que hay que decir cuál y cómo
              cambiarla. Sin esta línea, elegir mal no tendría arreglo
              visible. */}
          <p className="text-[12px] leading-[18px] text-[#6B7280]">
            ¿No es esa la cuenta que querías? Desconecta y vuelve a conectar
            marcando solo esa en la pantalla de Instagram.
          </p>
          <BotonSincronizar />
          <form action={desconectarInstagram}>
            <button
              type="submit"
              className="self-start text-[12px] text-[#6B7280] underline hover:text-[#2B2440]"
            >
              Desconectar Instagram
            </button>
          </form>
        </section>
      )}

      {conectadoComo && (publicaciones?.length ?? 0) === 0 && (
        <p className="text-[13px] text-[#6B7280]">
          No hay publicaciones por revisar.
        </p>
      )}

      {(publicaciones?.length ?? 0) > 0 && (
        <ul className="flex flex-col gap-3">
          {publicaciones!.map((p) => (
            <Tarjeta key={p.id} p={p} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Tarjeta({ p }: { p: Publicacion }) {
  const propuesta = p.extraido;
  const fecha = p.posted_at
    ? new Date(p.posted_at).toLocaleDateString("es-ES", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  // El texto se recorta: una reseña de Instagram puede ser larguísima y aquí
  // solo hay que reconocerla. Entera se lee en el formulario, donde además se
  // puede corregir antes de guardarla.
  const texto = (propuesta?.resena ?? p.caption ?? "").slice(0, 300);

  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-[#F3F4F6] p-[14px]">
      <div className="flex flex-col gap-[2px]">
        <p className="text-[14px] font-bold leading-[18px] text-[#2B2440]">
          {propuesta?.titulo ?? "Sin título reconocido"}
        </p>
        {propuesta?.autor && (
          <p className="text-[12px] leading-[16px] text-[#6B7280]">{propuesta.autor}</p>
        )}
      </div>

      {typeof propuesta?.valoracion === "number" && (
        <Estrellas valor={propuesta.valoracion} etiqueta={false} />
      )}

      <p className="text-[13px] leading-[20px] text-[#555064]">
        {texto}
        {texto.length === 300 && "…"}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <form action={prepararImportacion}>
          <input type="hidden" name="id" value={p.id} />
          <button type="submit" className={`${BOTON_ACCION_LIBRO} ${PULSABLE}`}>
            Añadir a mi biblioteca
          </button>
        </form>

        <form action={descartarPublicacion}>
          <input type="hidden" name="id" value={p.id} />
          <button
            type="submit"
            className="text-[12px] text-[#6B7280] underline hover:text-[#2B2440]"
          >
            Descartar
          </button>
        </form>

        {p.permalink && (
          <Link
            href={p.permalink}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto text-[12px] text-[#6B7280] underline hover:text-[#2B2440]"
          >
            Ver en Instagram
          </Link>
        )}
      </div>

      {fecha && <p className="text-[11px] text-[#6B7280]">Publicado el {fecha}</p>}
    </li>
  );
}
