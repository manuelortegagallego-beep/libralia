import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { VOLVER_POR_DEFECTO, volverA } from "@/lib/volver";
import { LeidoForm } from "./leido-form";

export const instant = false;

type Props = {
  params: Promise<{ id: string }>;
  // `de` y `ev` los pone "Lo he leído" desde una tarjeta de Actividad:
  // dicen de qué evento viene, para avisar a quien lo publicó.
  // `volver` dice a qué pantalla regresar al guardar o cancelar; se valida
  // antes de usarlo porque viene de la URL (volver.ts).
  searchParams: Promise<{ de?: string; ev?: string; volver?: string }>;
};

export default async function LeidoPage({ params, searchParams }: Props) {
  const { id } = await params;
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-[15px] px-[22px] pb-10 pt-6">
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
  searchParams: Promise<{ de?: string; ev?: string; volver?: string }>;
}) {
  await connection();
  const { de, ev, volver } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: work } = await supabase
    .from("works")
    .select("id, original_title, title_es")
    .eq("id", workId)
    .single();

  if (!work) notFound();

  const { data: userBook } = await supabase
    .from("user_books")
    .select("visibility, reading_status")
    .eq("work_id", workId)
    .eq("user_id", user.id)
    .maybeSingle();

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
        workId={workId}
        // La cabecera la pinta el formulario porque el rótulo sigue al
        // selector de estado: elegir "Pendiente" y seguir leyendo "Marcar
        // como leído" encima era contradictorio.
        titulo={work.title_es || work.original_title}
        maxVisibilidad={maxVisibilidad}
        hoy={new Date().toISOString().slice(0, 10)}
        avisarFuente={de}
        avisarEvento={ev}
        volver={volverA(volver, VOLVER_POR_DEFECTO(workId))}
        // Si lo estabas leyendo, hoy es el día que lo terminas: la fecha
        // viene puesta y no se pregunta "¿sabes cuándo?" justo después de
        // decir "lo he terminado". En los demás casos se sigue guardando
        // sin fecha salvo que se diga (§5.7).
        conFechaPorDefecto={userBook?.reading_status === "reading"}
      />
    </>
  );
}
