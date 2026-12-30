import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canjearCodigo, cuentaDelToken } from "@/lib/instagram/api";
import { COOKIE_ESTADO } from "@/lib/instagram/constantes";

// La vuelta de Instagram tras autorizar (29-12-2026).
//
// OJO AL TOCAR ESTO: NO lleva `export const dynamic = "force-dynamic"`. Este
// proyecto usa `cacheComponents`, y las dos cosas son incompatibles: el build
// falla con "Route segment config dynamic is not compatible". Ni `tsc` ni
// `eslint` lo cazan, solo `npm run build`. Un Route Handler que lee cookies y
// parámetros ya es dinámico por sí mismo.

function volver(origen: string, error?: string) {
  return NextResponse.redirect(`${origen}/instagram${error ? `?error=${error}` : "?conectado=1"}`);
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);

  // Hace falta sesión: esto vincula una cuenta de Instagram con UNA cuenta de
  // Libbook, y sin saber cuál no hay nada que vincular.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);

  // Si la persona le da a "Cancelar" en la pantalla de Meta, se vuelve con un
  // error y sin código. No es un fallo: se vuelve en silencio.
  const codigo = searchParams.get("code");
  if (!codigo) return volver(origin, "cancelado");

  // El `state` es lo que impide que alguien ajeno haga aterrizar aquí un
  // código suyo y acabe con su Instagram colgando de esta cuenta. Se compara
  // y se olvida, valga o no.
  const galletas = await cookies();
  const esperado = galletas.get(COOKIE_ESTADO)?.value;
  galletas.delete(COOKIE_ESTADO);
  if (!esperado || searchParams.get("state") !== esperado) {
    return volver(origin, "estado");
  }

  try {
    const { token, igUserId } = await canjearCodigo(
      codigo,
      `${origin}/auth/instagram/callback`
    );
    const cuenta = await cuentaDelToken(token, igUserId);

    const admin = createAdminClient();

    // Una cuenta de Instagram pertenece a UNA de Libbook. El índice único lo
    // impide de todos modos; esto es para poder decirlo con palabras en vez
    // de con un error de base de datos.
    const { data: ocupada } = await admin
      .from("profiles")
      .select("id")
      .eq("instagram_user_id", cuenta.igUserId)
      .neq("id", user.id)
      .maybeSingle();
    if (ocupada) return volver(origin, "ya-vinculada");

    const ahora = new Date().toISOString();

    // El token lo escribe la clave de servicio porque `instagram_connections`
    // no tiene ni una política: nadie lo lee desde la API, ni su dueño.
    const { error: errorConexion } = await admin.from("instagram_connections").upsert(
      {
        user_id: user.id,
        ig_user_id: cuenta.igUserId,
        username: cuenta.username,
        access_token: token,
        updated_at: ahora,
      },
      { onConflict: "user_id" }
    );
    if (errorConexion) return volver(origin, "guardar");

    // Y esto es lo VISIBLE: "conectado como @fulano". Va por la clave de
    // servicio porque un trigger repone estas columnas en cuanto hay un
    // usuario autenticado detrás de la escritura, justo para que nadie se
    // adjudique el nombre de otro.
    await admin
      .from("profiles")
      .update({
        instagram_username: cuenta.username,
        instagram_user_id: cuenta.igUserId,
        instagram_verified_at: ahora,
      })
      .eq("id", user.id);

    return volver(origin);
  } catch {
    // No se distingue qué falló: un mensaje preciso aquí solo sirve para
    // sondear la configuración desde fuera.
    return volver(origin, "conexion");
  }
}
