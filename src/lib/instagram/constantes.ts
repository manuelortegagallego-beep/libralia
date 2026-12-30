// Lo que no puede vivir en `instagram-actions.ts`.
//
// En un fichero con "use server" TODAS las exportaciones tienen que ser
// funciones async: una constante o un tipo exportado allí deja el módulo sin
// exportaciones y el build falla con "The module has no exports at all".
// Lo caza `npm run build`, no `tsc` ni `eslint`.

export const COOKIE_ESTADO = "libbook_ig_estado";

export type EstadoSync = { ok?: string; error?: string } | undefined;
