// Pulsar una accion de biblioteca sobre un libro (01-01-2027).
//
// POR QUE EXISTE. Hasta el 28-12-2026 "Lo he leido", "Me lo apunto" y
// "Lo he terminado" colgaban de la propia tarjeta, y catorce pruebas los
// pulsaban ahi. Ese dia se fueron AL MODAL (CLAUDE.md §12): una rejilla de
// nueve libros con dos botones cada uno son dieciocho pildoras en pantalla.
// Las pruebas se quedaron afirmando lo de antes y fallaban todas igual, con
// un timeout que no dice por que.
//
// `smoke60` y `smoke63` ya abrian el modal a mano; esto es eso mismo escrito
// una vez, para que no diverja — que es lo que le paso a "Me lo apunto"
// cuando estaba copiado en cuatro ficheros (§12, 17-12-2026).
//
//   const { pulsarEnLibro } = require('./accion-de-libro');
//   await pulsarEnLibro(page, tarjeta, 'Lo he leido');
//   await pulsarEnLibro(page, page, 'Me lo apunto', { titulo: LIBRO });

/**
 * Abre el modal del libro y pulsa `boton` dentro.
 *
 * @param ambito Locator de la tarjeta (un `li`, una fila...) o la propia
 *   `page`. Si se pasa `page`, hay que dar `titulo` para saber cual.
 * @param opts.titulo Titulo del libro, cuando el ambito no lo acota.
 * @param opts.enlace El "boton" es un <a> (p. ej. "Lo he leido", que lleva al
 *   formulario). Por defecto se aceptan los dos.
 */
async function pulsarEnLibro(page, ambito, boton, opts = {}) {
  const { titulo, timeout = 30000 } = opts;

  // El disparador del modal es el PRIMER boton de la tarjeta: la tarjeta
  // entera es un <button> desde el 28-12-2026.
  const disparador = titulo
    ? ambito.locator(`button:has-text("${titulo}")`).first()
    : ambito.locator('button').first();
  await disparador.click({ timeout });

  const modal = page.locator('dialog[open]');
  await modal.waitFor({ state: 'visible', timeout });

  // Dentro puede ser <button> ("Me lo apunto") o <a> ("Lo he leido", que
  // lleva al formulario de siempre), asi que se aceptan los dos.
  await modal
    .locator(`button:has-text("${boton}"), a:has-text("${boton}")`)
    .first()
    .click({ timeout });
}

/** Cierra el modal si quedo abierto, para no dejarlo tapando la pantalla. */
async function cerrarModal(page) {
  const modal = page.locator('dialog[open]');
  if (await modal.count()) {
    await modal.locator('button:has-text("Cerrar")').first().click().catch(() => {});
  }
}

module.exports = { pulsarEnLibro, cerrarModal };
