"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { extraerDeTexto } from "@/lib/fichas/extraer";

// Dar de alta un libro contándolo con tus palabras (30-12-2026).
//
// POR QUÉ EXISTE. De 20 cuentas reales de la beta, 10 no han añadido nunca un
// libro (§8): el cuello de botella no es el alta, es el primer libro. Contar
// una lectura en una frase —escrita o dictada con el micrófono del teclado—
// son cinco campos y dos pantallas menos.
//
// SE RIGE POR §6: un LLM no es fuente de datos bibliográficos. Lo que sale de
// aquí es una PROPUESTA que entra en la misma cola que las de Instagram, se
// revisa, se corrige y se aprueba a mano. Nada llega a la biblioteca de nadie
// sin que esa persona lo vea.
//
// NO HAY AUDIO EN NINGUNA PARTE. El dictado lo transcribe el teclado del
// propio teléfono y aquí llega texto, indistinguible de lo tecleado.

// El tope que pide §6, "límite diario por usuario". Se cuenta sobre la propia
// tabla en vez de llevar un contador aparte: son dos tablas menos y el dato
// ya está ahí.
const TOPE_DIARIO = 20;

// Suficiente para contar una lectura con detalle, y un freno a que alguien
// pegue un libro entero. El extractor recorta a 2000 de todas formas; esto
// corta antes, para poder decirlo en pantalla.
const TOPE_TEXTO = 2000;

// Por debajo de esto no hay nada que extraer y sí una llamada que pagar.
const MINIMO_TEXTO = 15;

export type EstadoFicha = { error?: string } | undefined;

export async function crearFichaDesdeTexto(
  _previo: EstadoFicha,
  formData: FormData
): Promise<EstadoFicha> {
  const texto = String(formData.get("texto") ?? "").trim();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  if (texto.length < MINIMO_TEXTO) {
    return { error: "Cuéntame un poco más: al menos el título y qué te pareció." };
  }
  if (texto.length > TOPE_TEXTO) {
    return { error: `Eso es muy largo. Resúmelo en menos de ${TOPE_TEXTO} caracteres.` };
  }

  // El límite se mira ANTES de llamar al modelo, que es lo único que cuesta
  // dinero. Con el cliente del usuario: RLS ya acota la tabla a lo suyo.
  const desde = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await supabase
    .from("fichas_propuestas")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("origen", "dictado")
    .gte("created_at", desde);

  if ((count ?? 0) >= TOPE_DIARIO) {
    return {
      error: `Has creado ${TOPE_DIARIO} fichas hoy, que es el máximo. Prueba mañana, o añade el libro desde el buscador.`,
    };
  }

  const propuesta = await extraerDeTexto(texto);

  // `null` es "no se ha podido leer", no "no habla de un libro" — esa
  // distinción costó las 45 primeras publicaciones de la prueba de Instagram
  // (§4.21). Aquí, además, no tiene sentido encolar una ficha vacía: la
  // persona está delante y puede volver a intentarlo.
  if (!propuesta) {
    return {
      error: "No hemos podido leer ese texto. Inténtalo otra vez diciendo el título y el autor.",
    };
  }
  if (!propuesta.esResena || !propuesta.titulo) {
    return {
      error: "No hemos encontrado ningún libro ahí. Di el título y, si lo sabes, el autor.",
    };
  }

  // Lo escribe la clave de servicio porque `fichas_propuestas` no tiene
  // política de insert, a propósito: si la tuviera, se podría colar texto en
  // la cola de otro o reescribir el propio después de que el modelo lo leyera.
  const admin = createAdminClient();
  const { data: ficha, error } = await admin
    .from("fichas_propuestas")
    .insert({
      user_id: user.id,
      origen: "dictado",
      texto_original: texto,
      extraido: propuesta,
      estado: "pendiente",
    })
    .select("id")
    .single<{ id: string }>();

  if (error || !ficha) {
    return { error: "No hemos podido guardar la ficha. Inténtalo de nuevo." };
  }

  revalidatePath("/revisar");
  redirect(`/revisar#f-${ficha.id}`);
}

// Corregir la propuesta antes de aprobarla.
//
// VA POR FUNCIÓN `security definer`, no con la clave de servicio ni con una
// política de update: es el patrón que esta tabla ya eligió para descartar.
// Con una política, el `with check` tendría que impedir que se tocaran
// `caption` o `texto_original` —el texto que el modelo leyó— y eso no se
// puede expresar en RLS: una política decide qué FILAS, no qué columnas
// (§4.20).
export async function editarFicha(formData: FormData) {
  const id = String(formData.get("id") ?? "");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const nota = Number(formData.get("valoracion"));

  await supabase.rpc("ficha_editar", {
    p_id: id,
    p_titulo: String(formData.get("titulo") ?? ""),
    p_autor: String(formData.get("autor") ?? ""),
    // 0 en el selector de estrellas significa "sin valorar", igual que en el
    // formulario de "Leído": se guarda como nulo, no como un cero.
    p_valoracion: Number.isFinite(nota) && nota > 0 && nota <= 5 ? nota : null,
    p_resena: String(formData.get("resena") ?? ""),
  });

  revalidatePath("/revisar");
  redirect(`/revisar#f-${id}`);
}

// Devolver a pendiente algo descartado. Arregla un fallo conocido: hasta hoy
// lo descartado se perdía para siempre desde la aplicación, y el 30-12-2026
// eso se llevó por delante 45 publicaciones que entraron descartadas por un
// fallo del importador.
export async function recuperarFicha(formData: FormData) {
  const id = String(formData.get("id") ?? "");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  await supabase.rpc("ficha_recuperar", { p_id: id });

  revalidatePath("/revisar");
  redirect(`/revisar?tab=descartadas#f-${id}`);
}
