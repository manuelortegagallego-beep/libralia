import type { MetadataRoute } from "next";
import { origenPublico } from "@/lib/origen";

// Hasta el 31-12-2026 no había `robots.txt`, y con todo cerrado a contactos
// daba igual: no había una sola página que un buscador pudiera leer. Desde
// que un perfil nace público (§4.24) sí la hay, y entonces callarse deja de
// ser neutral.
//
// Las dos defensas no se solapan y hacen falta las dos. `Disallow` impide
// **entrar**; el `noindex` por defecto del layout raíz impide **indexar la
// URL** aunque el robot llegue a ella por un enlace de fuera, que es lo que
// un `Disallow` no evita. Y lo que de verdad protege no es ninguna de las
// dos, sino RLS: un robot no tiene sesión, así que estas rutas le
// contestarían con el login.
// EL CANÓNICO, y lo que no sea él se cierra entero. Un preview de Vercel
// tiene su propia URL (§2) y desde el 30-12-2026 está SIN protección de
// despliegue, porque había que dejar entrar al OAuth de Meta. O sea que es
// público, y sin esto serviría `Allow: /` y un sitemap con los perfiles de
// gente real bajo un dominio que nadie ha elegido — y dos copias de cada
// ficha compitiendo con la buena en Google.
//
// Se mira el host y no una variable de entorno a propósito: `VERCEL_ENV` se
// queda en "production" en un despliegue de producción de CUALQUIER rama, y
// lo que distingue al canónico es la dirección, que es justo lo que se está
// escribiendo aquí.
const CANONICO = "libbook.app";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const origen = await origenPublico();

  if (!new URL(origen).hostname.endsWith(CANONICO)) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/auth/",
        "/actividad",
        "/biblioteca",
        "/bienvenida",
        "/buscar",
        // Vista previa de un volumen de Google: redirige a la ficha en
        // cuanto la obra entra en el catálogo, así que indexarla sería
        // publicar una segunda URL del mismo libro con fecha de caducidad.
        "/catalogo/",
        "/contactos",
        "/cuenta/",
        "/estadisticas",
        // El enlace de invitación no es una página: manda una solicitud y
        // redirige. Un robot que lo siguiera estaría pulsando un botón.
        "/i/",
        "/instagram",
        "/mensajes",
        // Solo mi propio perfil. El `$` es lo que deja fuera de esta línea a
        // `/perfil/<usuario>`, que sí se rastrea.
        "/perfil$",
        "/recuperar",
        "/revisar",
        "/libros/nuevo",
        "/libros/por-isbn",
        "/libros/*/leido",
      ],
    },
    // El dominio sale de la petición (`origenPublico`), nunca escrito a mano:
    // así una preview de Vercel se anuncia a sí misma y no a producción.
    sitemap: `${origen}/sitemap.xml`,
    host: origen,
  };
}
