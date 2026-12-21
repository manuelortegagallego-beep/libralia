// El enlace para comprar un libro (21-12-2026).
//
// CLAUDE.md §7: el enlace se GENERA a partir del ISBN, o de título+autor si
// no lo hay. El usuario no pega URLs, y no hay redirección propia nuestra
// para contar clics ni para esconder a dónde va: el enlace es el que se ve.
//
// POR QUÉ UNA BÚSQUEDA Y NO UNA FICHA. Con el ISBN se podría construir
// `amazon.es/dp/<isbn10>`, pero eso solo vale si el ISBN empieza por 978
// (los 979 no tienen ISBN-10) y si ESA edición concreta está en Amazon con
// ese ASIN. Cuando no lo está, `/dp/` da un 404, que es la peor salida
// posible desde una lista de deseos. La búsqueda por ISBN acierta la ficha
// cuando existe y enseña las ediciones cercanas cuando no, así que nunca
// deja al usuario en una página muerta.
//
// LA AFILIACIÓN SE DECLARA, NO SE ESCONDE. El `tag` va a la vista en la URL,
// el enlace lleva `rel="sponsored"` y cada lista que lo usa pinta debajo la
// nota de afiliado. Es condición del programa de Amazon y es §7.

// La cuenta de afiliado de Amazon.es. El sufijo `-21` es el de la tienda
// española: el mismo identificador no vale para .com ni para .co.uk, así que
// si algún día se añade otra tienda hará falta otra cuenta, no otra URL.
const TAG_AMAZON = "libbook-21";

export type DatosDeCompra = {
  isbn13?: string | null;
  titulo?: string | null;
  autor?: string | null;
};

// Lo que se busca: el ISBN si lo hay, porque identifica una edición exacta y
// no se parece a nada más. Si no, título y autor, que es lo que haría una
// persona a mano.
function terminoDeBusqueda({ isbn13, titulo, autor }: DatosDeCompra): string | null {
  const isbn = (isbn13 ?? "").replace(/[^0-9Xx]/g, "");
  if (isbn.length === 13 || isbn.length === 10) return isbn;

  const texto = [titulo, autor].filter(Boolean).join(" ").trim();
  return texto || null;
}

// La URL, o null si no hay ni ISBN ni título: sin eso el enlace llevaría a
// una búsqueda vacía, y un botón que no lleva a ninguna parte no se pinta.
export function enlaceAmazon(datos: DatosDeCompra): string | null {
  const q = terminoDeBusqueda(datos);
  if (!q) return null;

  const url = new URL("https://www.amazon.es/s");
  url.searchParams.set("k", q);
  // Acota a libros: sin esto, un título corto puede sacar una camiseta.
  url.searchParams.set("i", "stripbooks");
  url.searchParams.set("tag", TAG_AMAZON);
  return url.toString();
}
