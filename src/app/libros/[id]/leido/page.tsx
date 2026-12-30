import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { VOLVER_POR_DEFECTO, volverA } from "@/lib/volver";
import { registrarLectura } from "@/lib/libros-actions";
import { LeidoForm } from "./leido-form";

export const instant = false;

type Obra = {
  id: string;
  original_title: string;
  title_es: string | null;
  editions: { cover_url: string | null }[];
  work_contributors: { role: string; position: number; persons: { name: string } | null }[];
};

type Props = {
  params: Promise<{ id: string }>;
  // `de` y `ev` los pone "Lo he leído" desde una tarjeta de Actividad:
  // dicen de qué evento viene, para avisar a quien lo publicó.
  // `volver` dice a qué pantalla regresar al guardar o cancelar; se valida
  // antes de usarlo porque viene de la URL (volver.ts).
  searchParams: Promise<{ de?: string; ev?: string; volver?: string; estado?: string; ig?: string }>;
};

export default async function LeidoPage({ params, searchParams }: Props) {
  const { id } = await params;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-[15px] px-[22px] pb-[calc(5rem+env(safe-area-inset-bottom))] pt-6">
      <Suspense fallback={<p className="text-xs text-[#6B7280]">Cargando…</p>}>
        <Contenido workId={id} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Contenido({
  workId,
  searchParams,
}: {
  workId: string;
  searchParams: Promise<{ de?: string; ev?: string; volver?: string; estado?: string; ig?: string }>;
}) {
  await connection();
  const { de, ev, volver, estado, ig } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Portada y autor, además del título: desde la búsqueda se llega aquí sin
  // haber visto nunca el libro, y un formulario con un título suelto no
  // confirma que se eligió el que se quería (18-12-2026).
  const { data: work } = await supabase
    .from("works")
    .select(
      "id, original_title, title_es, editions ( cover_url ), work_contributors ( role, position, persons ( name ) )"
    )
    .eq("id", workId)
    .single<Obra>();

  if (!work) notFound();

  // La propuesta que un modelo saco de una publicacion de Instagram, si se
  // llega desde ahi. Es PROPUESTA y por eso solo rellena campos editables
  // (§6): quien decide que se guarda sigue siendo quien lo lee.
  type Extraido = {
    valoracion?: number | null;
    resena?: string | null;
    anio?: number | null;
  };
  let propuesta: Extraido | null = null;
  if (ig) {
    const { data } = await supabase
      .from("fichas_propuestas")
      .select("extraido")
      .eq("id", ig)
      .maybeSingle<{ extraido: Extraido | null }>();
    propuesta = data?.extraido ?? null;
  }

  // El año que dijo quien contó la lectura ("lo leí en el 2024") NO se
  // convierte en fecha a escondidas: `finished_on` es una fecha y un año no
  // lo es (§5.7 — una fecha inventada ensucia las estadísticas por año). Se
  // propone el 31 de diciembre de ese año CON EL DÍA A LA VISTA y el
  // interruptor encendido, para que se vea y se pueda quitar. Si el año es
  // el corriente se propone hoy, porque el campo no admite el futuro.
  const hoy = new Date().toISOString().slice(0, 10);
  const anio = propuesta?.anio ?? null;
  const fechaInicial =
    anio && anio >= 1000
      ? `${anio}-12-31` > hoy
        ? hoy
        : `${anio}-12-31`
      : null;

  const { data: userBook } = await supabase
    .from("user_books")
    .select("id, visibility, reading_status")
    .eq("work_id", workId)
    .eq("user_id", user.id)
    .maybeSingle();

  // ¿Esto va a ser una relectura? Lo es si el libro ya tiene alguna lectura
  // TERMINADA y ninguna abierta: `registrarLectura` cierra la abierta si la
  // hay, y si no, abre una nueva (así se registran las relecturas, §5.10).
  // Hasta hoy nada lo decía, y volver a pasar por aquí añadía una lectura
  // más sin avisar — pasó en la beta, con dos "Terminó de leer" del mismo
  // libro con 25 segundos de diferencia en el feed de los contactos.
  let relecturaDesde: string | null | undefined;
  if (userBook) {
    const { data: sesiones } = await supabase
      .from("reading_sessions")
      .select("outcome, finished_on")
      .eq("user_book_id", userBook.id)
      .order("created_at", { ascending: false });
    const hayAbierta = (sesiones ?? []).some((se) => se.outcome === "reading");
    const terminadas = (sesiones ?? []).filter((se) => se.outcome === "finished");
    if (!hayAbierta && terminadas.length > 0) {
      // `undefined` = no es relectura. `null` = lo es, pero sin fecha, que
      // es un caso corriente desde que la fecha de fin es opcional (§5.7).
      relecturaDesde = terminadas[0].finished_on
        ? new Date(`${terminadas[0].finished_on}T00:00:00`).toLocaleDateString("es-ES", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })
        : null;
    }
  }

  let maxVisibilidad: "private" | "contacts" | "public" = "private";
  if (userBook) {
    maxVisibilidad = userBook.visibility;
  } else {
    const { data: profile } = await supabase
      .from("profiles")
      .select("default_visibility")
      .eq("id", user.id)
      .single();
    maxVisibilidad = profile?.default_visibility ?? "private";
  }

  return (
    <>
      <LeidoForm
        action={registrarLectura.bind(null, workId)}
        // Prellenado desde una resena de Instagram (29-12-2026). Por la URL
        // viaja SOLO el identificador, nunca el texto: es la misma regla que
        // "Enviar a un contacto" (§12). El texto se lee aqui, con el cliente
        // del usuario, que RLS ya acota a lo suyo.
        valoracionInicial={propuesta?.valoracion ?? 0}
        resenaInicial={propuesta?.resena ?? ""}
        // La cabecera la pinta el formulario porque el rótulo sigue al
        // selector de estado: elegir "Pendiente" y seguir leyendo "Marcar
        // como leído" encima era contradictorio.
        titulo={work.title_es || work.original_title}
        portada={work.editions?.find((e) => e.cover_url)?.cover_url ?? null}
        autor={
          (work.work_contributors ?? [])
            .filter((c) => c.role === "author")
            .sort((a, b) => a.position - b.position)[0]?.persons?.name ?? null
        }
        maxVisibilidad={maxVisibilidad}
        hoy={hoy}
        avisarFuente={de}
        avisarEvento={ev}
        volver={volverA(volver, VOLVER_POR_DEFECTO(workId))}
        // Si lo estabas leyendo, hoy es el día que lo terminas: la fecha
        // viene puesta y no se pregunta "¿sabes cuándo?" justo después de
        // decir "lo he terminado". En los demás casos se sigue guardando
        // sin fecha salvo que se diga (§5.7).
        // Con qué chip nace el formulario. Lo trae la búsqueda cuando se
        // llegó a ella con `?estado=` desde un "+ Añadir" de Biblioteca
        // (CLAUDE.md §5.2); por los demás caminos no viene y se queda en
        // "Leído", que es lo que esta pantalla ha hecho siempre.
        estadoInicial={
          estado === "pendiente" || estado === "lo_quiero" || estado === "leido"
            ? estado
            : undefined
        }
        conFechaPorDefecto={userBook?.reading_status === "reading" || !!fechaInicial}
        fechaInicial={fechaInicial}
        esRelectura={relecturaDesde !== undefined}
        relecturaDesde={relecturaDesde ?? null}
      />
    </>
  );
}
