import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Pantalla } from "@/components/pantalla";
import { createClient } from "@/lib/supabase/server";
import { descartarPublicacion, prepararImportacion } from "@/lib/instagram-actions";
import { editarFicha, recuperarFicha } from "@/lib/fichas-actions";
import { BOTON_ACCION_LIBRO, PULSABLE } from "@/components/botones";
import { Estrellas } from "@/components/iconos";
import { SelectorEstrellas } from "@/components/selector-estrellas";
import { IrAlAncla } from "@/components/ir-al-ancla";

export const instant = false;

// Las fichas por aprobar, vengan de donde vengan (30-12-2026).
//
// POR QUÉ NO SIGUE EN /instagram, que es donde vivía. Desde hoy la cola
// recibe también fichas que la persona ha contado con sus palabras, y quien
// no use Instagram no puede acabar en una pantalla titulada así. /instagram
// se queda con conectar, desconectar y buscar reseñas, y enlaza aquí.
//
// LO QUE AQUÍ NO HAY, y es a propósito: no se pinta ninguna imagen de
// Instagram. Hacerlo haría que el navegador de cada persona se conectara a
// los servidores de Meta en cada visita, y eso habría que recogerlo en
// /privacidad y /cookies antes de publicarlo (§9: un texto legal que no
// recoge lo que la aplicación hace, miente). Se enseña el texto, que es lo
// que importa, y el enlace a la publicación original.

type Ficha = {
  id: string;
  origen: string;
  caption: string | null;
  texto_original: string | null;
  permalink: string | null;
  posted_at: string | null;
  created_at: string;
  extraido: Propuesta | null;
};

type Propuesta = {
  titulo?: string | null;
  autor?: string | null;
  valoracion?: number | null;
  resena?: string | null;
  spoilers?: boolean;
  anio?: number | null;
};

const ERRORES: Record<string, string> = {
  "sin-titulo": "De esa ficha no hemos sacado ningún título. Edítala y escríbelo tú.",
  "no-encontrada": "Esa ficha ya no está.",
};

type Params = Promise<{ tab?: string; error?: string }>;

export default async function RevisarPage({ searchParams }: { searchParams: Params }) {
  return (
    <Pantalla titulo="Por revisar" subtitulo="Fichas propuestas que tú decides si entran.">
      <Suspense fallback={<p className="text-xs text-[#6B7280]">Cargando…</p>}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </Pantalla>
  );
}

async function Contenido({ searchParams }: { searchParams: Params }) {
  await connection();
  const { tab, error } = await searchParams;
  const descartadas = tab === "descartadas";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // RLS ya acota la tabla a lo propio; el filtro de usuario sobra y no se
  // pone. Lo que sí hace falta es el estado, que es lo que separa las dos
  // pestañas.
  const { data: fichas } = await supabase
    .from("fichas_propuestas")
    .select("id, origen, caption, texto_original, permalink, posted_at, created_at, extraido")
    .eq("estado", descartadas ? "descartado" : "pendiente")
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<Ficha[]>();

  const hay = (fichas?.length ?? 0) > 0;

  return (
    <div className="flex flex-col gap-4">
      {error && ERRORES[error] && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-[13px] text-red-700">{ERRORES[error]}</p>
      )}

      <div className="flex gap-[7px]">
        <Pestana href="/revisar" etiqueta="Pendientes" activa={!descartadas} />
        <Pestana href="/revisar?tab=descartadas" etiqueta="Descartadas" activa={descartadas} />
      </div>

      {!hay && (
        <p className="text-[13px] leading-[20px] text-[#6B7280]">
          {descartadas ? (
            "No has descartado nada."
          ) : (
            <>
              No hay nada por revisar. Cuenta una lectura con tus palabras desde{" "}
              <Link href="/buscar" className="text-[#5B3FE0] hover:underline">
                Buscar
              </Link>
              , o trae tus reseñas de{" "}
              <Link href="/instagram" className="text-[#5B3FE0] hover:underline">
                Instagram
              </Link>
              .
            </>
          )}
        </p>
      )}

      {hay && (
        <ul className="flex flex-col gap-3">
          {/* Dentro de la lista, no fuera: en un <Suspense> el <li> todavía
              no existe cuando el navegador busca el ancla (§12). */}
          <IrAlAncla />
          {fichas!.map((f) => (
            <Tarjeta key={f.id} f={f} descartada={descartadas} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Pestana({ href, etiqueta, activa }: { href: string; etiqueta: string; activa: boolean }) {
  return (
    <Link
      href={href}
      aria-current={activa ? "page" : undefined}
      className={`flex-none rounded-full px-3 py-2 text-xs font-semibold leading-[15px] transition ${
        activa
          ? "bg-[#EDE7FB] text-[#5B3FE0]"
          : "border border-[#F3F4F6] text-[#6B7280] hover:bg-gray-50"
      }`}
    >
      {etiqueta}
    </Link>
  );
}

function Tarjeta({ f, descartada }: { f: Ficha; descartada: boolean }) {
  const p = f.extraido;
  const dictada = f.origen === "dictado";

  const fecha = (f.posted_at ?? f.created_at)
    ? new Date(f.posted_at ?? f.created_at).toLocaleDateString("es-ES", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  // El texto se recorta: una reseña de Instagram puede ser larguísima y aquí
  // solo hay que reconocerla. Entera se lee al editar y en el formulario.
  const completo = p?.resena ?? f.texto_original ?? f.caption ?? "";
  const texto = completo.slice(0, 300);

  return (
    <li id={`f-${f.id}`} className="flex flex-col gap-2 rounded-2xl border border-[#F3F4F6] p-[14px]">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
        {dictada ? "Lo contaste tú" : "De tu Instagram"}
      </p>

      <div className="flex flex-col gap-[2px]">
        <p className="text-[14px] font-bold leading-[18px] text-[#2B2440]">
          {p?.titulo ?? "Sin título reconocido"}
        </p>
        {p?.autor && <p className="text-[12px] leading-[16px] text-[#6B7280]">{p.autor}</p>}
      </div>

      {typeof p?.valoracion === "number" && <Estrellas valor={p.valoracion} etiqueta={false} />}

      {texto && (
        <p className="text-[13px] leading-[20px] text-[#555064]">
          {texto}
          {completo.length > 300 && "…"}
        </p>
      )}

      {typeof p?.anio === "number" && (
        <p className="text-[12px] text-[#6B7280]">Leído en {p.anio}</p>
      )}

      {descartada ? (
        <form action={recuperarFicha}>
          <input type="hidden" name="id" value={f.id} />
          <button type="submit" className={`${BOTON_ACCION_LIBRO} ${PULSABLE}`}>
            Volver a pendientes
          </button>
        </form>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <form action={prepararImportacion}>
              <input type="hidden" name="id" value={f.id} />
              <button type="submit" className={`${BOTON_ACCION_LIBRO} ${PULSABLE}`}>
                Añadir a mi biblioteca
              </button>
            </form>

            <form action={descartarPublicacion}>
              <input type="hidden" name="id" value={f.id} />
              <button
                type="submit"
                className="text-[12px] text-[#6B7280] underline hover:text-[#2B2440]"
              >
                Descartar
              </button>
            </form>

            {f.permalink && (
              <Link
                href={f.permalink}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto text-[12px] text-[#6B7280] underline hover:text-[#2B2440]"
              >
                Ver en Instagram
              </Link>
            )}
          </div>

          {/* CORREGIR ANTES DE APROBAR, que es lo que faltaba. El modelo se
              equivoca con los títulos, y sin esto un título mal extraído no
              tenía arreglo: al aprobar se busca en Google Books tal cual y,
              si no aparece, se suelta a la persona en el buscador.

              Va plegado porque lo normal es que la propuesta esté bien; y es
              un <details>, que no necesita JavaScript. */}
          <details className="group">
            <summary className="cursor-pointer list-none text-[12px] text-[#5B3FE0] hover:underline">
              Corregir estos datos
            </summary>
            <form action={editarFicha} className="mt-3 flex flex-col gap-3">
              <input type="hidden" name="id" value={f.id} />

              <label className="flex flex-col gap-1 text-[12px] font-semibold text-[#2B2440]">
                Título
                <input
                  name="titulo"
                  defaultValue={p?.titulo ?? ""}
                  className="rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] p-[10px] text-[14px] font-normal"
                />
              </label>

              <label className="flex flex-col gap-1 text-[12px] font-semibold text-[#2B2440]">
                Autor
                <input
                  name="autor"
                  defaultValue={p?.autor ?? ""}
                  className="rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] p-[10px] text-[14px] font-normal"
                />
              </label>

              <div className="flex flex-col gap-1">
                <span className="text-[12px] font-semibold text-[#2B2440]">Valoración</span>
                <SelectorEstrellas name="valoracion" valorInicial={p?.valoracion ?? 0} />
              </div>

              <label className="flex flex-col gap-1 text-[12px] font-semibold text-[#2B2440]">
                Reseña
                <textarea
                  name="resena"
                  rows={5}
                  defaultValue={p?.resena ?? ""}
                  className="rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] p-[10px] text-[14px] font-normal"
                />
              </label>

              <button
                type="submit"
                className={`${PULSABLE} self-start rounded-full bg-[#5B3FE0] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#4B32C4]`}
              >
                Guardar correcciones
              </button>
            </form>
          </details>
        </>
      )}

      {fecha && (
        <p className="text-[11px] text-[#6B7280]">
          {dictada ? "Contado el " : "Publicado el "}
          {fecha}
        </p>
      )}
    </li>
  );
}
