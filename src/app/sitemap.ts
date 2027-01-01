import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { origenPublico } from "@/lib/origen";

// Topes de cortesía. Un sitemap admite 50.000 URL, y el catálogo de la beta
// no llega a mil; están para que el día que crezca no se sirva un fichero de
// varios megas por accidente, no porque hoy haga falta recortar nada.
const TOPE_OBRAS = 5000;
const TOPE_PERFILES = 5000;

// Qué entra aquí es exactamente lo que `robots.ts` deja rastrear y lo que el
// layout raíz saca de su `noindex` por defecto: las cuatro páginas legales,
// la portada, las fichas de libro y los perfiles públicos e indexables.
//
// **No se consulta con la clave de servicio, y es deliberado**: va con el
// cliente del usuario, que para un robot es `anon`, así que la lista la
// recorta RLS antes de llegar aquí. Un sitemap construido saltándose RLS
// sería una lista de todo lo que existe, que es justo lo contrario de lo que
// un sitemap debe decir.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const origen = await origenPublico();

  // Fuera del dominio canónico, sitemap vacío. Es la otra mitad de la guarda
  // de `robots.ts`: un preview está sin protección desde el 30-12-2026 (§2),
  // y listarle los perfiles de gente real bajo una URL que nadie ha elegido
  // sería publicar dos veces lo mismo, una de ellas donde no toca.
  if (!new URL(origen).hostname.endsWith("libbook.app")) return [];
  const supabase = await createClient();

  const [obras, perfiles] = await Promise.all([
    supabase
      .from("works")
      .select("slug, updated_at")
      // Las altas manuales sin verificar no tienen slug (§12) y por tanto no
      // entran: darles una URL adivinable por el título sería ampliar su
      // exposición, que es justo lo que se decidió no hacer.
      .not("slug", "is", null)
      .is("merged_into", null)
      .order("updated_at", { ascending: false })
      .limit(TOPE_OBRAS),
    supabase
      .from("profiles")
      .select("username, updated_at")
      .eq("profile_visibility", "public")
      .eq("indexable", true)
      // Las cuentas de la batería de Playwright no son personas (§9).
      .eq("is_test", false)
      .order("updated_at", { ascending: false })
      .limit(TOPE_PERFILES),
  ]);

  const fijas: MetadataRoute.Sitemap = [
    { url: `${origen}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${origen}/aviso-legal`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${origen}/privacidad`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${origen}/cookies`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${origen}/terminos`, changeFrequency: "yearly", priority: 0.2 },
  ];

  const fichas: MetadataRoute.Sitemap = (obras.data ?? []).map((o) => ({
    url: `${origen}/libros/${o.slug}`,
    lastModified: o.updated_at ? new Date(o.updated_at) : undefined,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const gente: MetadataRoute.Sitemap = (perfiles.data ?? []).map((p) => ({
    url: `${origen}/perfil/${p.username}`,
    lastModified: p.updated_at ? new Date(p.updated_at) : undefined,
    changeFrequency: "weekly",
    priority: 0.5,
  }));

  return [...fijas, ...fichas, ...gente];
}
