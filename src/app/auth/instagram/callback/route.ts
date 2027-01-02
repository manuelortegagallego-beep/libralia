import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canjearCodigo, cuentaDelToken } from "@/lib/instagram/api";
import { COOKIE_ESTADO } from "@/lib/instagram/constantes";
import { entrarConInstagram } from "@/lib/instagram/sesion";
import { cumplirInvitacionPendiente } from "@/lib/invitacion-servidor";
import { usuarioAutomatico } from "@/lib/usuario";

// La vuelta de Instagram tras autorizar (29-12-2026).
//
// OJO AL TOCAR ESTO: NO lleva `export const dynamic = "force-dynamic"`. Este
// proyecto usa `cacheComponents`, y las dos cosas son incompatibles: el build
// falla con "Route segment config dynamic is not compatible". Ni `tsc` ni
// `eslint` lo cazan, solo `npm run build`. Un Route Handler que lee cookies y
// parámetros ya es dinámico por sí mismo.

// A dónde se vuelve depende de por dónde se entró, y por eso hay dos. Quien
// ya tiene sesión está vinculando su cuenta y vuelve a /instagram; quien no
// la tiene está ENTRANDO, y mandarle a /instagram sería mandarle a una
// pantalla que le echa a /login sin decirle qué ha pasado.
function volver(origen: string, error?: string) {
  return NextResponse.redirect(`${origen}/instagram${error ? `?error=${error}` : "?conectado=1"}`);
}

function volverAlLogin(origen: string, error: string) {
  return NextResponse.redirect(`${origen}/login?error=ig-${error}`);
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);

  // CON SESIÓN SE VINCULA, SIN ELLA SE ENTRA (30-12-2026). Hasta hoy esto
  // echaba a /login a quien no tuviera sesión, porque solo servía para
  // vincular. El trabajo que hace falta para las dos cosas es exactamente el
  // mismo —canjear el código y averiguar de quién es la cuenta—, así que se
  // hace una vez y se bifurca al final.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const entrando = !user;

  const fallo = (error: string) =>
    entrando ? volverAlLogin(origin, error) : volver(origin, error);

  // Si la persona le da a "Cancelar" en la pantalla de Meta, se vuelve con un
  // error y sin código. No es un fallo: se vuelve en silencio.
  const codigo = searchParams.get("code");
  if (!codigo) return fallo("cancelado");

  // El `state` es lo que impide que alguien ajeno haga aterrizar aquí un
  // código suyo y acabe con su Instagram colgando de esta cuenta. Se compara
  // y se olvida, valga o no.
  const galletas = await cookies();
  const esperado = galletas.get(COOKIE_ESTADO)?.value;
  galletas.delete(COOKIE_ESTADO);
  if (!esperado || searchParams.get("state") !== esperado) {
    return fallo("estado");
  }

  try {
    const { token } = await canjearCodigo(codigo, `${origin}/auth/instagram/callback`);

    // De quién es la cuenta lo dice el propio token (ver `cuentaDelToken`).
    // No se pregunta nada y no hay nada que comprobar: Meta solo le asigna
    // las cuentas que su dueño eligió compartir al autorizar.
    const cuentas = await cuentaDelToken(token);

    // Cero significa que autorizó sin marcar ninguna cuenta. No es un fallo
    // nuestro y tiene arreglo, así que se le dice qué hacer.
    if (cuentas.length === 0) return fallo("sin-cuenta");

    // VARIAS: se coge la primera y la pantalla lo dice, con la salida a la
    // vista ("si no es esa, desconecta y vuelve a conectar marcando solo la
    // que quieras"). Elegir en silencio la cuenta equivocada sería peor, y
    // montar un selector pide guardar el token entre dos peticiones para una
    // situación que casi nadie tiene. Resto conocido, a propósito.
    const cuenta = cuentas[0];

    // Aquí ya sabemos de quién es la cuenta y que lo es de verdad. Quien no
    // traía sesión, entra.
    if (entrando) {
      const resultado = await entrarConInstagram(cuenta, token);
      if (!resultado.ok) return volverAlLogin(origin, resultado.error);

      // Su nombre en Libbook lo pone `private.handle_new_user` y es
      // automático (`user_<uuid>`), igual que con Google: antes de nada se le
      // manda a elegirlo. La invitación pendiente se cumple allí, para que su
      // solicitud no llegue firmada con ese nombre.
      if (resultado.nuevo) return NextResponse.redirect(`${origin}/bienvenida`);

      // Y quien vuelve puede seguir teniéndolo sin elegir, si lo dejó a
      // medias la primera vez.
      // FILTRADO POR ID A PROPÓSITO: `profiles_select` deja leer también el
      // perfil de los contactos, así que sin el `eq` esto devolvería varias
      // filas en cuanto alguien tuviera uno y `maybeSingle` fallaría.
      const { data: perfil } = await supabase
        .from("profiles")
        .select("username")
        .eq("id", resultado.userId)
        .maybeSingle();
      if (perfil && usuarioAutomatico(resultado.userId, perfil.username)) {
        return NextResponse.redirect(`${origin}/bienvenida`);
      }

      await cumplirInvitacionPendiente();
      // A INICIO, NO A /instagram (02-01-2027). Quien ENTRA con Instagram no
      // va a conectar nada: ya está conectado, que es lo que acaba de pasar.
      // Soltarlo en la pantalla de conectar es dejarlo en una tarea hecha.
      // En Inicio tiene arriba "Tus reseñas de Instagram" con el botón de
      // buscarlas, que es el paso siguiente de verdad, y debajo el resto de
      // su biblioteca. Vincular la cuenta desde dentro (el otro camino de
      // este mismo callback) sí sigue volviendo a /instagram, porque de allí
      // salió.
      return NextResponse.redirect(`${origin}/`);
    }

    const admin = createAdminClient();

    // Una cuenta de Instagram pertenece a UNA de Libbook. El índice único lo
    // impide de todos modos; esto es para poder decirlo con palabras en vez
    // de con un error de base de datos.
    const { data: ocupada } = await admin
      .from("profiles")
      .select("id")
      .eq("instagram_user_id", cuenta.igUserId)
      .neq("id", user!.id)
      .maybeSingle();
    if (ocupada) return fallo("ya-vinculada");

    const ahora = new Date().toISOString();

    // El token lo escribe la clave de servicio porque `instagram_connections`
    // no tiene ni una política: nadie lo lee desde la API, ni su dueño.
    const { error: errorConexion } = await admin.from("instagram_connections").upsert(
      {
        user_id: user!.id,
        ig_user_id: cuenta.igUserId,
        username: cuenta.username,
        access_token: token,
        updated_at: ahora,
      },
      { onConflict: "user_id" }
    );
    if (errorConexion) return fallo("guardar");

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
      .eq("id", user!.id);

    return volver(origin);
  } catch (e) {
    // Al log del servidor, nunca a la pantalla: el mensaje de fuera sigue sin
    // distinguir qué falló, pero sin esto un fallo aquí es indepurable (30-12-2026).
    console.error("[ig] fallo en el callback:", e instanceof Error ? e.message : e);
    // No se distingue qué falló: un mensaje preciso aquí solo sirve para
    // sondear la configuración desde fuera.
    return fallo("conexion");
  }
}
