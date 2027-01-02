"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { origenPublico } from "@/lib/origen";
import { sincronizarInstagram } from "@/lib/instagram/importar";
import { buscarPorTituloEnGoogleBooks } from "@/lib/catalogo/google-books";
import { buscarObraExistente, guardarLibroDeCatalogo } from "@/lib/catalogo-alta";
import { COOKIE_ESTADO, type EstadoSync } from "@/lib/instagram/constantes";

// Conectar Instagram con Libbook, y traerse lo que uno ya escribió allí.
//
// QUÉ EXPONE CADA ACCIÓN, que es lo que hay que mirar en todo lo que se
// exporta desde aquí: ninguna devuelve el token, ninguna acepta un
// identificador de usuario por parámetro —se usa siempre el de la sesión— y
// ninguna crea un libro por su cuenta. El alta la sigue haciendo
// `registrarLectura()`, la de siempre, con la visibilidad por defecto del
// perfil (§4.4).

const RUTA_CALLBACK = "/auth/instagram/callback";

// La URL a la que se manda a alguien para que autorice.
//
// EL `state` NO ES DECORATIVO: sin él, cualquiera podría hacer que una
// persona con sesión abierta en Libbook aterrizara en nuestro callback con
// un código ajeno y acabara con la cuenta de Instagram de otro vinculada a
// la suya. Se guarda en una cookie httpOnly y el callback comprueba que
// coincide.
// SIRVE PARA LAS DOS COSAS, y desde el 30-12-2026 no exige sesion: con ella
// se vincula la cuenta, sin ella se ENTRA (ver `instagram/sesion.ts`). El
// viaje a Meta es identico en los dos casos; lo unico que cambia es a donde
// se vuelve si algo falla antes de salir, porque /instagram echa a /login a
// quien no tenga sesion y el error se perderia por el camino.
export async function empezarConexionInstagram() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const vuelta = user ? "/instagram?error=" : "/login?error=ig-";

  const appId = process.env.INSTAGRAM_APP_ID;
  const configId = process.env.INSTAGRAM_CONFIG_ID;
  if (!appId || !configId) redirect(`${vuelta}sin-configurar`);

  const estado = crypto.randomUUID();
  const galletas = await cookies();
  galletas.set(COOKIE_ESTADO, estado, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 15,
    path: "/",
  });

  const origen = await origenPublico();
  const url = new URL("https://www.facebook.com/dialog/oauth");
  url.searchParams.set("client_id", appId);
  url.searchParams.set("config_id", configId);
  url.searchParams.set("redirect_uri", `${origen}${RUTA_CALLBACK}`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("override_default_response_type", "true");
  // PARA PODER ENTRAR CON INSTAGRAM Y NO SOLO CON FACEBOOK (01-01-2027).
  // Sin esto, Meta da por hecho que se entra con Facebook: a quien ya tiene
  // sesión de Facebook lo pasa directo con esa cuenta, y a quien NO la tiene
  // lo manda a `business.facebook.com/business/loginpage/` —la pantalla de
  // "herramientas de Meta para empresas"—, donde se queda: nunca se le
  // ofrece su usuario de Instagram. Medido en el preview, y es justo lo que
  // rompía "Continuar con Instagram" para quien solo tiene Instagram.
  //
  // La guía de Unified Login lo dice con todas las letras: «Set to `login` to
  // always show both the Facebook and Instagram login options. Without it, a
  // client who is already logged in to Facebook continues as that account.»
  url.searchParams.set("prompt", "login");
  // Y ESTE ES EL QUE DE VERDAD ENSEÑA LOS DOS BOTONES (01-01-2027, medido).
  // Sin `display=popup`, Meta sirve en `business.facebook.com/business/
  // loginpage/` una pagina de propaganda de Meta Business —"Empieza a usar
  // las herramientas de Meta para empresas"— donde NO hay forma de entrar
  // con Instagram. Con el, la misma URL devuelve la pantalla buena:
  // "Continuar con Facebook" y "Continuar con Instagram".
  //
  // Medido con las tres variantes sobre un Pixel 7 emulado: sin `display`,
  // sin opciones; `display=touch`, tampoco; `display=popup`, las dos. La
  // guia de Unified Login lo lista como opcional, y resulta no serlo.
  url.searchParams.set("display", "popup");
  url.searchParams.set("state", estado);

  // EL `#weblink` ES CONTRA LA APP DE META EN ANDROID (02-01-2027), y va
  // dicho de entrada: NO ESTÁ DOCUMENTADO POR META. Es un apaño de terceros
  // que se prueba porque es gratis, no porque se sepa que funciona.
  //
  // EL PROBLEMA, medido: en un Android con la app de Meta Business Suite
  // instalada, pulsar "Continuar con Instagram" abre esa app y NO vuelve
  // nunca al navegador. En un portátil sin ella, funciona. La causa es que
  // esta URL no se queda en `facebook.com`: Meta redirige a
  // `business.facebook.com/business/loginpage/`, y ese dominio lo reclama la
  // app como App Link verificado, así que Android le entrega la URL antes de
  // que Chrome cargue nada.
  //
  // POR ESO NINGÚN PARÁMETRO PUEDE ARREGLARLO, y conviene no perder el
  // tiempo intentándolo: la decisión la toma Android ANTES de que la
  // petición llegue a Meta. Se leyó su referencia entera —Facebook Login,
  // Login for Business, manual-flow, el checklist de seguridad y la
  // plataforma de Instagram— y el app-switch solo está documentado para SDK
  // NATIVOS (Android SSO, Fast App Switch de iOS), nunca para web móvil.
  // `display` no tiene ningún valor con ese efecto.
  //
  // La salida de verdad, si esto no basta, es CAMBIAR DE ENDPOINT a
  // `https://www.instagram.com/oauth/authorize` (Business Login for
  // Instagram), que no pasa por `facebook.com` en ningún momento —
  // comprobado: con nuestro mismo client_id devuelve 200 y lleva a
  // `instagram.com/accounts/login/`—. Pero es OTRO PRODUCTO: otro App ID,
  // otro secreto, scope `instagram_business_basic`, host `graph.instagram.com`
  // y OTRO APP REVIEW. Ver §4.21.
  //
  // El fragmento NO VIAJA AL SERVIDOR, así que no puede romper nada: ni Meta
  // ni nuestro callback lo ven. Si se comprueba que no sirve, se quita.
  redirect(`${url.toString()}#weblink`);
}

// Desconectar. Se borra el token y la vinculación del perfil, pero NO las
// publicaciones ya revisadas: son suyas, y los libros que haya añadido a su
// biblioteca no tienen por qué irse con esto.
export async function desconectarInstagram() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const admin = createAdminClient();
  await admin.from("instagram_connections").delete().eq("user_id", user.id);
  await admin
    .from("profiles")
    .update({ instagram_username: null, instagram_user_id: null, instagram_verified_at: null })
    .eq("id", user.id);

  revalidatePath("/instagram");
  revalidatePath("/cuenta");
}

export async function sincronizarAhora(): Promise<EstadoSync> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const r = await sincronizarInstagram(user.id);
  // La cola se revisa en /revisar desde el 30-12-2026, no aquí.
  revalidatePath("/revisar");
  revalidatePath("/");

  if (r.error === "sin-conexion") return { error: "Antes hay que conectar tu cuenta de Instagram." };
  if (r.error) {
    return {
      error:
        "Instagram no nos ha dejado leer tus publicaciones. Puede que la conexión haya caducado: desconecta y vuelve a conectar.",
    };
  }
  if (r.nuevas === 0) return { ok: "No hay publicaciones nuevas que revisar.", nuevas: 0 };
  return {
    nuevas: r.nuevas,
    ok: `${r.nuevas} publicación${r.nuevas === 1 ? "" : "es"} nueva${r.nuevas === 1 ? "" : "s"} por revisar.`,
  };
}

// Descartar va por la función de la base, no por un update: `fichas_propuestas`
// no tiene política de UPDATE a propósito, porque una política decide qué
// FILAS y no qué columnas (§4.20) y con una se podría reescribir el texto ya
// leído. `ficha_descartar` escribe una sola columna y solo sobre lo
// propio.
export async function descartarPublicacion(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  await supabase.rpc("ficha_descartar", { p_id: id });
  revalidatePath("/revisar");
  revalidatePath("/");
}

// Pasar de una publicación al formulario de "Leído" de siempre.
//
// NO CREA LA LECTURA, y eso es deliberado: resuelve de qué libro se trata y
// manda al formulario normal, donde la persona ve lo que el modelo propuso,
// lo corrige si hace falta y decide la visibilidad. §6 dice que un LLM no es
// fuente de datos bibliográficos; esto es exactamente eso llevado a la
// pantalla.
//
// EL TEXTO NO VIAJA POR LA URL, solo el identificador de la publicación: es
// la misma regla que "Enviar a un contacto" (§12), y la pantalla de destino
// lo lee de la base con el cliente del usuario, que RLS ya acota a lo suyo.
export async function prepararImportacion(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: post } = await supabase
    .from("fichas_propuestas")
    .select("id, extraido, work_id")
    .eq("id", id)
    .maybeSingle<{ id: string; extraido: { titulo?: string; autor?: string } | null; work_id: string | null }>();

  if (!post) redirect("/revisar?error=no-encontrada");

  let workId = post.work_id;

  if (!workId) {
    const titulo = post.extraido?.titulo?.trim();
    if (!titulo) redirect(`/revisar?error=sin-titulo#f-${id}`);

    const autor = post.extraido?.autor?.trim() ?? "";
    const candidatos = await buscarPorTituloEnGoogleBooks(`${titulo} ${autor}`.trim(), 1);
    const libro = candidatos[0];
    if (!libro) redirect(`/buscar?q=${encodeURIComponent(`${titulo} ${autor}`.trim())}`);

    // El catálogo manda sobre el modelo: si la obra ya existe, se usa esa.
    workId = (await buscarObraExistente(libro)) ?? (await guardarLibroDeCatalogo(user.id, libro));
    if (!workId) redirect(`/buscar?q=${encodeURIComponent(titulo)}`);
  }

  // Se marca al resolver, no al guardar la lectura.
  //
  // RESTO CONOCIDO, dicho en voz alta: si la persona abre el formulario y
  // cancela, la publicación queda fuera de la lista de pendientes sin haber
  // creado ningún libro. Marcarla en el momento justo obligaría a tocar
  // `registrarLectura`, que es el corazón de la aplicación y se usa desde
  // siete sitios; no se hizo de madrugada y sin poder probarlo. La
  // publicación no se pierde: queda con estado 'importado' y su enlace.
  const admin = createAdminClient();
  await admin
    .from("fichas_propuestas")
    .update({ estado: "importado", work_id: workId, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id);

  redirect(`/libros/${workId}/leido?ig=${id}&volver=${encodeURIComponent("/revisar")}`);
}
