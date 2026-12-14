import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { LeidoForm } from "./leido-form";

export const instant = false;

type Props = {
  params: Promise<{ id: string }>;
  // `de` y `ev` los pone "También lo leí" desde una tarjeta de Actividad:
  // dicen de qué evento viene, para avisar a quien lo publicó.
  searchParams: Promise<{ de?: string; ev?: string }>;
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
  searchParams: Promise<{ de?: string; ev?: string }>;
}) {
  await connection();
  const { de, ev } = await searchParams;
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
    .select("visibility")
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
      <div className="flex flex-col gap-[5px]">
        <p className="text-[13px] leading-4 text-[#6B7280]">Marcar como leído</p>
        <h1 className="text-[25px] font-bold leading-[31px] text-[#2B2440]">
          {work.title_es || work.original_title}
        </h1>
      </div>
      <LeidoForm
        workId={workId}
        maxVisibilidad={maxVisibilidad}
        hoy={new Date().toISOString().slice(0, 10)}
        avisarFuente={de}
        avisarEvento={ev}
      />
    </>
  );
}
