export type Visibilidad = "private" | "contacts" | "public";

// 'contacts' se lee «Seguidores» desde el 31-12-2026. EL ENUM NO SE RENOMBRA:
// 'contacts' se queda como está en la base, y renombrarlo obligaría a tocar
// 46 migraciones, 193 casos pgTAP y cada comparación de la app para que el
// usuario no notara nada. Lo que lee es esta etiqueta.
export const ETIQUETA_VISIBILIDAD: Record<Visibilidad, string> = {
  private: "Privado",
  contacts: "Seguidores",
  public: "Público",
};

// LOS TRES NIVELES VUELVEN AL MANDO (31-12-2026). §4.6 decía que la interfaz
// solo ofrecía dos —Privado y Contactos— y que 'public' existía en la base
// pero se había retirado de la pantalla; eso se DEROGA, no se silencia: sin
// poder elegir «Público» nadie tenía nada visible para quien no fuera
// contacto suyo, y por eso no había ni reseñas de otros lectores en la ficha
// ni feed público. Era la barrera de entrada que este cambio viene a quitar.
//
// El orden es de más abierto a más cerrado, que es como se lee el control:
// lo que la app propone por defecto va primero.
export const NIVELES_OFRECIDOS: Visibilidad[] = ["public", "contacts", "private"];

// De menos a más público, para comparar niveles.
export const ORDEN_VISIBILIDAD: Visibilidad[] = ["private", "contacts", "public"];

// Clases de Tailwind para la etiqueta de visibilidad, a juego con la paleta
// del resto de la app (ver estado-lectura.ts).
export function clasesVisibilidad(visibilidad: Visibilidad): string {
  switch (visibilidad) {
    case "public":
      return "bg-[#E1F0EC] text-[#2F6F63]";
    case "contacts":
      return "bg-[#FFF3D6] text-[#92650A]";
    case "private":
    default:
      return "bg-[#F1F1F1] text-[#6B7280]";
  }
}
