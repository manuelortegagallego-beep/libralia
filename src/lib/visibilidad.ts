export type Visibilidad = "private" | "contacts" | "public";

export const ETIQUETA_VISIBILIDAD: Record<Visibilidad, string> = {
  private: "Privada",
  contacts: "Solo contactos",
  public: "Pública",
};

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
