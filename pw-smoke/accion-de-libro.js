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

  // Toda peticion que salga ANTES del click se apunta para poder descartarla
  // luego. Hace falta por `obtenerSinopsis`, que el modal dispara al abrirse
  // y que tambien es un POST a la misma URL (es una accion de servidor), asi
  // que no se distingue por metodo ni por ruta. Una espera armada "despues de
  // abrir el modal" casaba con ella igual, porque seguia en vuelo, y la
  // prueba continuaba antes de que se guardara nada (01-01-2027).
  const enVuelo = new Set();
  const apuntar = (req) => enVuelo.add(req);
  page.on('request', apuntar);

  try {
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
    const accion = modal
      .locator(`button:has-text("${boton}"), a:has-text("${boton}")`)
      .first();
    await accion.waitFor({ state: 'visible', timeout });

    // Si es un <button>, detras hay una accion de servidor que NO navega, asi
    // que hay que esperar a su POST o la prueba sigue sin que se haya escrito
    // nada. Si es un <a>, navega y no hay nada que esperar aqui.
    const esBoton = (await accion.evaluate((el) => el.tagName)) === 'BUTTON';
    page.off('request', apuntar);
    const guardado = esBoton
      ? page.waitForResponse(
          (r) =>
            r.request().method() === 'POST' &&
            !enVuelo.has(r.request()) &&
            r.status() < 400,
          { timeout },
        )
      : null;
    await accion.click({ timeout });
    if (guardado) await guardado;
  } finally {
    page.off('request', apuntar);
  }
}

/** Cierra el modal si quedo abierto, para no dejarlo tapando la pantalla.
 *
 * POR `aria-label` Y NO POR TEXTO (02-01-2027): el boton "Cerrar" del pie se
 * fue y en su lugar hay una «×» arriba a la derecha, igual en los cuatro
 * <dialog> de la app. El caracter no se puede buscar por texto sin casar con
 * cualquier otra cosa, pero la etiqueta accesible sigue diciendo "Cerrar".
 */
async function cerrarModal(page) {
  const modal = page.locator('dialog[open]');
  if (await modal.count()) {
    await modal
      .getByRole('button', { name: 'Cerrar' })
      .first()
      .click()
      .catch(() => {});
  }
}

module.exports = { pulsarEnLibro, cerrarModal };
