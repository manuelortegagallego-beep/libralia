// Lo que no puede vivir en `instagram-actions.ts`.
//
// En un fichero con "use server" TODAS las exportaciones tienen que ser
// funciones async: una constante o un tipo exportado allí deja el módulo sin
// exportaciones y el build falla con "The module has no exports at all".
// Lo caza `npm run build`, no `tsc` ni `eslint`.

export const COOKIE_ESTADO = "libbook_ig_estado";

// `nuevas` es lo que deja decidir a quien llama si hay algo que ir a ver.
// Mirar el texto de `ok` para averiguarlo sería atarse a cómo está redactado.
export type EstadoSync = { ok?: string; error?: string; nuevas?: number } | undefined;


// El correo de quien entró con Instagram es SINTÉTICO: lo inventamos
// nosotros, no hay buzón detrás y no le sirve para entrar (ver
// `instagram/sesion.ts`). La forma vive aquí porque hacen falta las dos
// caras: componerlo al crear la cuenta y RECONOCERLO al pintar la pantalla
// de Mi cuenta, que si no enseña "ig-17841400678890162@…" como si fuera su
// dirección de correo.
export const DOMINIO_CORREO_INSTAGRAM = "instagram-login.libbook.app";

export function esCorreoDeInstagram(correo: string | undefined | null): boolean {
  return !!correo && new RegExp(`^ig-\\d+@${DOMINIO_CORREO_INSTAGRAM}$`).test(correo);
}
