import { cache } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { firmarAvatar } from "@/lib/avatares";
import { usuarioActual } from "@/lib/sesion";

// Quién eres, para pintarte a ti mismo: nombre, nombre mostrado y la foto ya
// firmada. Es lo que necesita la cara de la cabecera (cara-perfil.tsx).
//
// Va envuelto en `cache` de React, que **no es una caché entre peticiones**:
// memoiza dentro de una misma petición, y muere con ella. Así, dos
// componentes de la misma pantalla que necesiten el perfil hacen una sola
// consulta en vez de dos. No roza CLAUDE.md §4.10, porque nada sobrevive a la
// respuesta ni se comparte entre usuarios.
//
// La URL firmada vive una hora (ver avatares.ts). Quien tenga la pantalla
// abierta más que eso se queda con una firma caducada: por eso `Avatar` cae
// al monograma si la imagen no carga, en vez de dejar un hueco roto.

export type PerfilSesion = {
  username: string;
  displayName: string | null;
  foto: string | null;
  // Si tu perfil es privado (31-12-2026). Va aquí y no en una consulta propia
  // porque es una columna más del mismo `select`, que ya se hace una vez por
  // carga: cero viajes nuevos. Lo usa Personas para decidir si pinta la
  // pestaña "Solicitudes", que con perfil público no tiene nada que atender
  // —el trigger acepta el seguimiento al insertar—.
  privado: boolean;
};

export const perfilDeLaSesion = cache(async (): Promise<PerfilSesion | null> => {
  // Supabase mira el reloj para saber si el token ha caducado, y el reloj no
  // vale durante el prerenderizado: sin esto, Next avisa de un `Date.now()`
  // inestable en todas las rutas, porque esto lo arranca el layout raíz.
  await connection();
  const supabase = await createClient();
  // Por `usuarioActual` y no por `supabase.auth.getUser()` a secas: las dos
  // hacen la misma ida y vuelta a Supabase (~70 ms) y cada una con su propio
  // `cache` la haría por su cuenta. Desde el 26-12-2026 `Pantalla` también
  // pregunta si hay sesión, así que compartirla deja de ser un detalle.
  const user = await usuarioActual();
  if (!user) return null;

  const { data: perfil } = await supabase
    .from("profiles")
    .select("username, display_name, avatar_url, profile_visibility")
    .eq("id", user.id)
    .single();
  if (!perfil) return null;

  return {
    username: perfil.username,
    displayName: perfil.display_name,
    foto: await firmarAvatar(supabase, perfil.avatar_url),
    privado: perfil.profile_visibility !== "public",
  };
});
