import { BotonEnvio } from "@/components/boton-accion";
import { BOTON_SEGUIR, BOTON_SIGUIENDO, PULSABLE } from "@/components/botones";
import { dejarDeSeguir, seguir } from "@/lib/contactos-actions";
import { etiquetaDeSeguir, sigueYa, type Vinculo } from "@/lib/seguir";

// El botón de seguir, escrito UNA VEZ (31-12-2026).
//
// Lo pintan el directorio de personas, la búsqueda exacta, el perfil ajeno y
// las dos listas de Personas. Son cinco sitios, y ya pasó con "Me lo apunto"
// que la misma acción acabara escrita de dos maneras y divergiera: en la
// estantería de un contacto había heredado el morado sólido (§12, 17-12-2026).
//
// NO SE OFRECE "ACEPTAR" AQUÍ, a propósito. Quien te ha pedido seguirte sale
// en su pestaña, donde hay sitio para "Aceptar" y "Rechazar" uno al lado del
// otro; meter un tercer botón en una fila de lista a 390 px deja el nombre en
// dos puntos suspensivos. Aquí el vínculo `me_sigue` solo cambia la etiqueta a
// "Seguir también", que es lo que de verdad se quiere hacer al verlo.
export function BotonSeguir({
  id,
  username,
  vinculo,
  volverA = null,
  ancho = false,
}: {
  id: string;
  username: string;
  vinculo: Vinculo;
  volverA?: string | null;
  ancho?: boolean;
}) {
  const deshace = sigueYa(vinculo);
  const accion = deshace ? dejarDeSeguir : seguir;
  const estilo = `${deshace ? BOTON_SIGUIENDO : BOTON_SEGUIR} ${PULSABLE} ${
    ancho ? "w-full" : "flex-none"
  }`;
  return (
    <form action={accion.bind(null, id, username, volverA)} className={ancho ? "w-full" : undefined}>
      <BotonEnvio className={estilo}>{etiquetaDeSeguir(vinculo)}</BotonEnvio>
    </form>
  );
}
