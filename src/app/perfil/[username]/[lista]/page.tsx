import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { connection } from "next/server";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { BarraInferior } from "@/components/barra-inferior";
import { CaraPerfil } from "@/components/cara-perfil";
import { Avatar } from "@/components/avatar";
import { BotonSeguir } from "@/components/boton-seguir";
import { firmarAvatares } from "@/lib/avatares";
import { vinculosCon } from "@/lib/seguir";

// Los seguidores y los seguidos de una persona (31-12-2026).
//
// UNA SOLA RUTA PARA LAS DOS LISTAS, con `[lista]`, porque son la misma
// pantalla con otro `p_tipo`: dos ficheros gemelos habrían divergido, que es
// lo que le pasó a "Me lo apunto" (§12, 17-12-2026).
//
// QUIÉN PUEDE VERLAS LO DECIDE LA BASE, no este código. `lista_seguimientos`
// es `security definer` acotada (§4.24) y solo devuelve filas si el perfil es
// PÚBLICO o es el tuyo — de un perfil privado la lista de seguidores es suya,
// que es el mismo criterio que su biblioteca—, y quita los bloqueos en los dos
// sentidos. Aquí no se comprueba nada: si no vuelve nada, no se enseña nada, y
// eso no distingue "no tiene" de "no puedes verlo".
export const instant = false;

type Props = { params: Promise<{ username: string; lista: string }> };

const TIPOS = {
  seguidores: {
    tipo: "seguidores",
    titulo: "Seguidores",
    vacio: "Todavía no le sigue nadie, o su perfil es privado.",
  },
  siguiendo: {
    tipo: "siguiendo",
    titulo: "Siguiendo",
    vacio: "Todavía no sigue a nadie, o su perfil es privado.",
  },
} as const;

// No se indexa: es una lista de personas, y quien decide salir en buscadores
// lo decide para SU perfil, no para aparecer en el de otro (§4.24).
export const metadata: Metadata = { robots: { index: false, follow: false } };

type Persona = {
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
};

export default async function ListaSeguimientoPage({ params }: Props) {
  const { username, lista } = await params;
  const cual = TIPOS[lista as keyof typeof TIPOS];
  if (!cual) notFound();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-5 px-5 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-6">
      <CaraPerfil />
      <Link
        href={`/perfil/${username}`}
        className="text-sm font-medium text-[#5B3FE0] hover:underline"
      >
        ‹ @{username}
      </Link>
      <h1 className="text-[25px] font-bold leading-[31px] text-[#2B2440]">{cual.titulo}</h1>
      <Contenido username={username} cual={cual} />
      <BarraInferior />
    </main>
  );
}

async function Contenido({
  username,
  cual,
}: {
  username: string;
  cual: (typeof TIPOS)[keyof typeof TIPOS];
}) {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: duenio } = await supabase.rpc("find_user_by_username", {
    p_username: username.toLowerCase(),
  });
  const id = (duenio as unknown as { id: string }[] | null)?.[0]?.id;
  if (!id) {
    return <p className="text-gray-600">No se ha encontrado ese perfil.</p>;
  }

  const { data } = await supabase.rpc("lista_seguimientos", {
    p_user: id,
    p_tipo: cual.tipo,
    p_pagina: 0,
  });
  const personas = (data ?? []) as unknown as Persona[];

  if (personas.length === 0) {
    return <p className="text-sm text-gray-500">{cual.vacio}</p>;
  }

  // Las caras en lote: el bucket es privado y la ruta guardada hay que
  // firmarla (§4.14).
  const firmadas = await firmarAvatares(
    supabase,
    personas.map((p) => p.avatar_url)
  );
  // El vínculo de cada uno, para que el botón diga lo que toca sin una
  // consulta por fila.
  const vinculos = await vinculosCon(
    supabase,
    user.id,
    personas.map((p) => p.id)
  );

  return (
    <ul className="flex flex-col divide-y divide-[#F3F4F6] rounded-2xl border border-[#F3F4F6] px-[11px]">
      {personas.map((p) => {
        const nombre = p.display_name || `@${p.username}`;
        return (
          <li key={p.id} className="flex items-center gap-3 py-[9px]">
            <Link
              href={`/perfil/${p.username}`}
              className="flex min-w-0 flex-1 items-center gap-3 transition hover:opacity-70"
            >
              <Avatar
                url={(p.avatar_url && firmadas.get(p.avatar_url)) || null}
                displayName={p.display_name}
                username={p.username}
              />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-[13px] font-bold leading-[17px] text-[#2B2440]">
                  {nombre}
                </span>
                <span className="truncate text-[11px] leading-[15px] text-[#6B7280]">
                  @{p.username}
                </span>
                {p.bio && (
                  <span className="line-clamp-2 text-[11px] leading-[14px] text-[#555064]">
                    {p.bio}
                  </span>
                )}
              </span>
            </Link>
            {/* Tu propia fila no lleva botón: seguirte a ti mismo no existe
                (`follows_no_uno_mismo` lo rechaza en la base). */}
            {p.id !== user.id && (
              <BotonSeguir
                id={p.id}
                username={p.username}
                vinculo={vinculos.get(p.id) ?? "ninguno"}
                volverA={`/perfil/${username}/${cual.tipo}`}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
