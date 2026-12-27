import { cache, Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { portadaNormalizada } from "@/lib/portadas";
import { usuarioActual } from "@/lib/sesion";
import { buscarVolumenGoogle } from "@/lib/catalogo/google-books";
import { buscarObraExistente } from "@/lib/catalogo-alta";
import { guardarDesdeBusqueda } from "@/lib/busqueda-actions";
import { LeidoForm } from "@/app/libros/[id]/leido/leido-form";
import { CamposCatalogo } from "@/components/campos-catalogo";
import { CompartirLibro } from "@/components/compartir-libro";
import { BotonComprar, NotaAfiliado } from "@/components/boton-comprar";
import { Pantalla } from "@/components/pantalla";
import { IconoLibro } from "@/components/iconos";
import { origenPublico } from "@/lib/origen";
import { portadaParaCompartir, subtituloDeLibro } from "@/lib/open-graph";
import { mensajeDeLibro } from "@/lib/compartir";
import type { Visibilidad } from "@/lib/visibilidad";

// Vista previa de un libro del catálogo de Google, ANTES de añadirlo
// (26-12-2026, CLAUDE.md §5.2).
//
// Hasta hoy un resultado de Google solo ofrecía "Añadir": no se podía abrir
// para mirarlo, porque todavía no es una obra nuestra y no tiene ficha. Esta
// ruta la hace de ficha sin escribir NADA en el catálogo.
//
// SI LA OBRA YA ESTÁ EN CASA, REDIRIGE A SU FICHA. Sin eso habría dos URLs
// para el mismo libro, y la de aquí dejaría de ser la buena en cuanto alguien
// lo añadiera: quien recibiese el enlace vería una ficha sin estado, sin
// reacciones y sin comentarios. Se comprueba con `buscarObraExistente`, que
// es la misma función que ya usa el alta para no duplicar (por ISBN-13 y, si
// no lo hay, por `external_identifiers`).

export const instant = false;

type Props = { params: Promise<{ id: string }> };

// Memoizada por petición: `generateMetadata` y la página piden lo mismo, y
// sin esto serían dos llamadas a Google por visita. Ver la nota en
// src/app/libros/[id]/page.tsx.
const cargarVolumen = cache(async (id: string) => buscarVolumenGoogle(id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const libro = await cargarVolumen(id);
  if (!libro) return { title: "Libro no encontrado · Libbook" };

  const descripcion = subtituloDeLibro({
    autores: libro.authors,
    anio: libro.year,
    editorial: libro.publisher,
  });
  const imagen = portadaParaCompartir(libro.coverUrl);

  return {
    title: `${libro.title} · Libbook`,
    description: descripcion,
    openGraph: {
      title: libro.title,
      description: descripcion,
      url: `${await origenPublico()}/catalogo/google/${id}`,
      siteName: "Libbook",
      type: "book",
      locale: "es_ES",
      ...(imagen ? { images: [{ url: imagen, alt: `Portada de ${libro.title}` }] } : {}),
    },
    twitter: {
      card: imagen ? "summary_large_image" : "summary",
      title: libro.title,
      description: descripcion,
      ...(imagen ? { images: [imagen] } : {}),
    },
  };
}

export default async function VistaPreviaCatalogoPage({ params }: Props) {
  await connection();
  const { id } = await params;

  const libro = await cargarVolumen(id);
  // Un id inventado, un volumen retirado o Google sin responder: en los tres
  // casos no hay nada que enseñar y no hay por qué distinguirlos.
  if (!libro) notFound();

  // Si ya es una obra nuestra, la ficha de verdad es la suya.
  const yaExiste = await buscarObraExistente(libro);
  if (yaExiste) redirect(`/libros/${yaExiste}`);

  const enlace = `${await origenPublico()}/catalogo/google/${id}`;
  const autor = libro.authors.join(", ") || null;

  return (
    <Pantalla>
      <div className="flex items-center gap-[15px]">
        {libro.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- portada externa, no descargada: ver CLAUDE.md §6.
          <img
                        src={portadaNormalizada(libro.coverUrl) ?? libro.coverUrl}
            alt=""
            className="h-[124px] w-[88px] flex-none rounded-[10px] object-cover"
          />
        ) : (
          <div className="flex h-[124px] w-[88px] flex-none items-center justify-center rounded-[10px] bg-[#EDE7FB] text-[#5B3FE0]">
            <IconoLibro className="h-7 w-7" />
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
          <h1 className="text-[25px] font-bold leading-[31px] text-[#2B2440]">{libro.title}</h1>
          <p className="text-[13px] font-medium leading-4 text-[#6B7280]">
            {autor ?? "Autor desconocido"}
            {libro.year ? ` · ${libro.year}` : ""}
          </p>
          {libro.publisher && (
            <p className="text-xs leading-[15px] text-[#6B7280]">{libro.publisher}</p>
          )}
        </div>
      </div>

      {/* Los dos en paralelo, igual que en la ficha de una obra nuestra
          (27-12-2026): es la misma cabecera y tiene que leerse igual. */}
      <div className="flex flex-col gap-[7px]">
        <div className="flex gap-[7px]">
          <CompartirLibro
            titulo={libro.title}
            enlace={enlace}
            mensaje={mensajeDeLibro({ titulo: libro.title, autores: libro.authors, enlace })}
          />
          <BotonComprar
            datos={{ isbn13: libro.isbn13, titulo: libro.title, autor }}
            texto="Cómpralo"
            variante="ficha"
          />
        </div>
        <NotaAfiliado />
      </div>

      {libro.description && (
        <div className="flex flex-col gap-[6px]">
          <p className="text-sm font-bold leading-[18px] text-[#2B2440]">Sinopsis</p>
          {/* Google devuelve la sinopsis con HTML dentro (<p>, <b>, <br>).
              Se pinta como TEXTO, nunca con dangerouslySetInnerHTML: es
              contenido de un tercero y no hay por qué confiar en él. */}
          <p className="whitespace-pre-line text-[13px] leading-[19px] text-[#555064]">
            {libro.description.replace(/<[^>]+>/g, "")}
          </p>
        </div>
      )}

      <Suspense fallback={<p className="text-xs text-[#6B7280]">Cargando…</p>}>
        <Anadir libro={libro} />
      </Suspense>
    </Pantalla>
  );
}

async function Anadir({
  libro,
}: {
  libro: NonNullable<Awaited<ReturnType<typeof buscarVolumenGoogle>>>;
}) {
  await connection();
  const user = await usuarioActual();
  // Sin sesión, el pie de `Pantalla` ya ofrece crear cuenta: aquí no se
  // repite el mensaje.
  if (!user) return null;

  const supabase = await createClient();
  const { data: perfil } = await supabase
    .from("profiles")
    .select("default_visibility")
    .eq("id", user.id)
    .single();

  return (
    <div className="rounded-2xl border border-[#F3F4F6] bg-[#FAFAFA] p-[11px]">
      <LeidoForm
        action={guardarDesdeBusqueda}
        compacto
        camposOcultos={<CamposCatalogo libro={libro} />}
        estadoInicial="leido"
        titulo={libro.title}
        portada={libro.coverUrl ?? null}
        autor={libro.authors.join(", ") || null}
        maxVisibilidad={(perfil?.default_visibility ?? "private") as Visibilidad}
        hoy={new Date().toISOString().slice(0, 10)}
        // Al guardar, la obra pasa a existir: el sitio al que volver es su
        // ficha de verdad, no esta vista previa, que para entonces redirige.
        volver="/biblioteca"
      />
    </div>
  );
}
