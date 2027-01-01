import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CuentaInstagram } from "@/lib/instagram/api";
import { DOMINIO_CORREO_INSTAGRAM } from "@/lib/instagram/constantes";

// Entrar en Libbook con Instagram (30-12-2026).
//
// POR QUÉ NO ES UN PROVEEDOR DE SUPABASE. El plan preveía darlo de alta como
// `custom:instagram`, y hasta hoy quedaba escrito así en `botones-acceso.tsx`.
// NO PUEDE FUNCIONAR: un proveedor OAuth propio de Supabase necesita un
// UserInfo URL que devuelva un identificador de usuario, y ese es justo el
// dato que Meta no da. Se probaron diecisiete vías —`/me` devuelve `{}`, y
// `granular_scopes` ni siquiera trae `target_ids`— y ninguna dice a qué
// cuenta pertenece el token. Así que la sesión la abrimos nosotros, por el
// mismo callback que ya vincula, que SÍ sabe de quién es la cuenta porque se
// la pregunta a la persona y luego lo comprueba (`puedeLeerCuenta`).
//
// LA IDENTIDAD ES EL `ig_user_id`, no el `user_id` del token. Los dos son
// estables —comprobado: el de @libbook_app sobrevivió a regenerar el token
// tres veces el mismo día—, pero el del token identifica el portafolio de
// Meta, no la cuenta de Instagram, y es el `ig_user_id` el que ya tiene su
// índice único en `profiles` y con el que se cruza todo lo demás.

// El correo es SINTÉTICO y no se usa para nada, y conviene saber qué se
// pierde con eso (decisión expresa del 30-12-2026, avisada): quien entre así
// no puede recuperar la cuenta por correo, porque no hay ninguno suyo. Si
// pierde el acceso a su Instagram, pierde el acceso a Libbook.
//
// El subdominio NO EXISTE y no tiene MX a propósito: si algún día alguien
// hiciera salir un correo a esta dirección, no llegaría a nadie ni rebotaría
// contra el buzón de un tercero. Ni `createUser` ni `generateLink` envían
// nada, que es justo por lo que se usan estos dos y no `inviteUserByEmail`.
function correoSintetico(igUserId: string) {
  return `ig-${igUserId}@${DOMINIO_CORREO_INSTAGRAM}`;
}

type Resultado =
  | { ok: true; nuevo: boolean; userId: string }
  | { ok: false; error: "ocupada" | "sesion" };

// Deja la sesión abierta en cookies y dice si la cuenta acaba de nacer.
export async function entrarConInstagram(cuenta: CuentaInstagram, token: string): Promise<Resultado> {
  const admin = createAdminClient();

  // ¿Ya hay alguien con esta cuenta de Instagram? El índice único de
  // `profiles` lo garantiza, así que como mucho hay uno.
  const { data: perfil } = await admin
    .from("profiles")
    .select("id")
    .eq("instagram_user_id", cuenta.igUserId)
    .maybeSingle();

  let userId = perfil?.id as string | undefined;
  const nuevo = !userId;

  if (!userId) {
    // `email_confirm: true` porque no hay buzón que confirmar: la cuenta ya
    // quedó probada al comprobar que su token alcanza esa cuenta de
    // Instagram. Y sin esto no habría sesión, porque la confirmación del alta
    // está encendida desde el 22-12-2026 (§9).
    const { data, error } = await admin.auth.admin.createUser({
      email: correoSintetico(cuenta.igUserId),
      email_confirm: true,
      user_metadata: { instagram_username: cuenta.username },
    });
    if (error || !data.user) {
      // AL LOG DEL SERVIDOR, igual que el `catch` del callback desde el
      // 30-12-2026: los tres fallos de aquí devuelven "sesion" a secas, así
      // que sin esto no hay forma de saber cuál de los tres fue ni por qué,
      // y el usuario solo ve "no hemos podido entrar".
      console.error("[ig] createUser:", error?.message ?? "sin usuario");
      return { ok: false, error: "sesion" };
    }
    userId = data.user.id;

    // La vinculación la escribe la clave de servicio, como en el callback: un
    // trigger repone estas columnas en cuanto hay un usuario autenticado
    // detrás de la escritura, justo para que nadie se adjudique el nombre de
    // otro (§4, migración de Instagram).
    const ahora = new Date().toISOString();
    await admin
      .from("profiles")
      .update({
        instagram_username: cuenta.username,
        instagram_user_id: cuenta.igUserId,
        instagram_verified_at: ahora,
      })
      .eq("id", userId);

    await admin.from("instagram_connections").upsert(
      {
        user_id: userId,
        ig_user_id: cuenta.igUserId,
        username: cuenta.username,
        access_token: token,
        updated_at: ahora,
      },
      { onConflict: "user_id" }
    );
  } else {
    // Vuelve alguien que ya estaba: se refresca su token, que caduca, y el
    // nombre, que en Instagram se cambia cuando a uno le apetece.
    const ahora = new Date().toISOString();
    await admin
      .from("instagram_connections")
      .upsert(
        {
          user_id: userId,
          ig_user_id: cuenta.igUserId,
          username: cuenta.username,
          access_token: token,
          updated_at: ahora,
        },
        { onConflict: "user_id" }
      );
    await admin.from("profiles").update({ instagram_username: cuenta.username }).eq("id", userId);
  }

  // ABRIR LA SESIÓN SIN MANDAR UN SOLO CORREO. `generateLink` fabrica el
  // enlace y NO lo envía —está pensado para quien manda sus propios correos—,
  // así que nos quedamos con su token y lo canjeamos aquí mismo. Es el patrón
  // documentado para autenticación propia, no un apaño.
  const { data: enlace, error: errorEnlace } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: correoSintetico(cuenta.igUserId),
  });
  const hash = enlace?.properties?.hashed_token;
  if (errorEnlace || !hash) {
    console.error("[ig] generateLink:", errorEnlace?.message ?? "sin hashed_token");
    return { ok: false, error: "sesion" };
  }

  // Este cliente es el que escribe las cookies de sesión.
  const supabase = await createClient();
  const { error: errorOtp } = await supabase.auth.verifyOtp({
    token_hash: hash,
    type: "magiclink",
  });
  if (errorOtp) {
    console.error("[ig] verifyOtp:", errorOtp.message);
    return { ok: false, error: "sesion" };
  }

  return { ok: true, nuevo, userId };
}
