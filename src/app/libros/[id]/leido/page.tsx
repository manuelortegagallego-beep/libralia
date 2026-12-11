import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { LeidoForm } from "./leido-form";

export const instant = false;

type Props = { params: Promise<{ id: string }> };

export default async function LeidoPage({ params }: Props) {
  const { id } = await params;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Contenido workId={id} />
      </Suspense>
    </main>
  );
}

async function Contenido({ workId }: { workId: string }) {
  await connection();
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
      <h1 className="text-xl font-semibold text-gray-900">
        Marcar como leído: {work.title_es || work.original_title}
      </h1>
      <LeidoForm workId={workId} maxVisibilidad={maxVisibilidad} />
    </>
  );
}
