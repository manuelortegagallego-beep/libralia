import { enlaceAmazon, type DatosDeCompra } from "@/lib/compra";
import {
  BOTON_ACCION_LIBRO,
  BOTON_FICHA_BLANCO,
  BOTON_MODAL_COMPRA,
  BOTON_TARJETA,
  PULSABLE,
} from "./botones";

// El botón "Regálatelo" / "Regálaselo" (21-12-2026).
//
// Sale en las dos listas de deseos: "Los quiero" de tu biblioteca y "Los
// quiere" de la estantería de un contacto. Es el mismo gesto —ir a comprar un
// libro que alguien quiere— contado desde los dos lados, y por eso es un solo
// componente con el texto cambiado: si fueran dos, divergirían, que es lo que
// ya pasó con "Me lo apunto" (src/components/botones.ts).
//
// NO lleva rueda de espera, al revés que el resto de botones de una fila:
// esos lanzan una acción de servidor o una navegación interna y hay que decir
// que están trabajando (CLAUDE.md §12), pero este abre otra pestaña y la
// nuestra no cambia. Una rueda que no se va nunca sería mentira. Sí lleva el
// hundido al pulsar, que es acuse de recibo del toque y no promesa de nada.
//
// `rel="sponsored"` es obligatorio y además es lo correcto: declara que el
// enlace es comercial. `noopener` evita que la página de destino pueda tocar
// la nuestra por `window.opener`, y `noreferrer` no se pone a propósito —
// Amazon necesita ver de dónde viene la visita.
// VA A LO ANCHO Y DEBAJO DE LA FILA, no a la derecha con los demás
// (21-12-2026). En la lista de deseos de un contacto competía con "Lo he
// leído" y "Me lo apunto", y tres píldoras apiladas a 390 px dejaban el
// título en dos puntos suspensivos ("El infinito en un junco: …"). Abajo y a
// lo ancho, el título recupera la fila entera y la acción gana el peso que le
// toca: es la única de las tres que te saca de la aplicación.
//
// Se hace igual en las DOS listas aunque en la propia esté solo y cupiera a
// la derecha. Si cada una lo pintara a su manera acabarían divergiendo, que es
// exactamente lo que le pasó a "Me lo apunto" (src/components/botones.ts).
//
// Sigue siendo de contorno y no morado sólido: §12 reserva el sólido a la
// acción principal de la pantalla, y la de Biblioteca es "+ Añadir".
export function BotonComprar({
  datos,
  texto,
  variante = "lista",
}: {
  datos: DatosDeCompra;
  // "Regálatelo" en tu lista, "Regálaselo" en la de un contacto, "Cómpralo"
  // en la ficha.
  texto: string;
  // Dónde va. "lista" es la píldora estrecha que se apila al pie de una fila
  // de deseos; "ficha" es la mitad de la cabecera de /libros/[id], al lado de
  // "Compartir libro" y midiendo lo mismo que él; "tarjeta" es la de 104 px
  // de ancho que va bajo la portada en las rejillas de tres (28-12-2026), con
  // la misma medida exacta que "Lo he leído" y "Me lo apunto" para que los
  // tres se lean como botones del mismo rango. Es una lista cerrada y no una
  // clase suelta a propósito: dos sitios que pintaran el mismo botón a su
  // manera acabarían divergiendo, que es justo lo que le pasó a "Me lo
  // apunto" (ver la cabecera de ./botones.ts).
  // "modal" es la pila ancha del modal de un libro (28-12-2026), en morado
  // sólido por decisión expresa: ver BOTON_MODAL_COMPRA.
  variante?: "lista" | "ficha" | "tarjeta" | "modal";
}) {
  const href = enlaceAmazon(datos);
  // Sin ISBN ni título no hay nada que buscar: antes que un enlace a una
  // búsqueda vacía, ningún botón. En la ficha eso no deja un hueco: su
  // compañero lleva `flex-1` y se queda la fila entera.
  if (!href) return null;

  const estilo =
    variante === "ficha"
      ? BOTON_FICHA_BLANCO
      : variante === "tarjeta"
        ? BOTON_TARJETA
        : variante === "modal"
          ? BOTON_MODAL_COMPRA
          : `${BOTON_ACCION_LIBRO} w-full`;

  return (
    <a
      href={href}
      target="_blank"
      rel="sponsored noopener"
      className={`${estilo} ${PULSABLE}`}
      title={`${texto} — comprar en Amazon (enlace de afiliado)`}
    >
      {texto}
    </a>
  );
}

// La nota de afiliado. Va al pie de cada lista que pinta el botón, no dentro
// del botón: tiene que leerse ANTES de pulsar, y repetirla en cada fila sería
// ruido en una lista de veinte libros. Es condición del programa de Amazon y
// de CLAUDE.md §7, y dice las dos cosas que importan: que cobramos y que a
// quien compra no le cuesta más.
export function NotaAfiliado() {
  return (
    <p className="px-1 text-[10px] leading-[13px] text-[#6B7280]">
      Los enlaces de compra son de afiliación de Amazon. Si compras a través de
      ellos, Libbook recibe una pequeña comisión; a ti no te cuesta nada más.
    </p>
  );
}
