// Añadir un libro desde /buscar.
//
// HISTORIA, porque explica la forma. Hasta el 19-12-2026 eran dos pantallas:
// "Añadir" daba de alta la obra y navegaba a su ficha. Ese día la fila pasó a
// desplegar el formulario entero ahí mismo. Y el 28-12-2026 /buscar pasó a
// REJILLA CON MODAL (CLAUDE.md §12): pulsar la tarjeta abre el modal de
// siempre, con los cuatro destinos de un toque y "Lo he leído" llevando al
// formulario. Este helper se quedó en la versión de diciembre y por eso
// dieciséis pruebas fallaban todas igual, esperando un botón "Añadir" que ya
// no existe.
//
//   const ficha = await anadirDesdeBuscar(page, BASE, 'Patria Aramburu', 'pendiente');
//
// `estado` es 'leido' | 'pendiente' | 'lo_quiero'. Con 'leido' se puede
// valorar de paso, por la etiqueta (`estrellas: '5,0 de 5 estrellas'`) o por
// el valor del radio (`nota: '4.5'`), y reseñar con `resena`.
//
// Devuelve la URL de la ficha, que es lo que casi todas necesitan después.

const BOTON = {
  leido: 'Lo he leído',
  pendiente: 'Lo tengo pendiente',
  lo_quiero: 'Me lo apunto',
};

module.exports = async function anadirDesdeBuscar(
  page,
  BASE,
  q,
  estado = 'pendiente',
  opts = {}
) {
  const { estrellas = null, nota = null, resena = null, timeout = 30000 } = opts;
  if (!BOTON[estado]) throw new Error(`Estado desconocido: ${estado}`);

  await page.goto(`${BASE}/buscar?q=${encodeURIComponent(q)}&estado=${estado}`, {
    waitUntil: 'domcontentloaded',
  });

  // Las tarjetas llevan `id="r-<clave>"`, que es lo que identifica la fila en
  // la URL al volver. La primera es la mejor coincidencia: lo de casa va
  // antes que lo de Google (§5.2).
  const tarjeta = page.locator('li[id^="r-"]').first();
  await tarjeta.waitFor({ timeout }).catch(() => {
    throw new Error(`Ningún resultado para «${q}»`);
  });

  // El titulo del libro que se va a anadir, leido de la propia tarjeta
  // (20-12-2026). Tres pruebas daban por supuesto cual elegiria el buscador y
  // escribian «Patria» a mano; al mejorar el ranking se cayeron las tres sin
  // que nada estuviera roto. Una prueba de notificaciones no debe depender
  // del orden del buscador.
  // El titulo es el primer `span` en negrita de la tarjeta. Era un `p` hasta
  // que la lista paso a rejilla (28-12-2026): dentro de un <button> no cabe
  // un <p>, porque seria HTML invalido (§12).
  module.exports.titulo = (
    await tarjeta.locator('span.font-bold').first().innerText()
  ).trim();

  // La tarjeta entera es el disparador del modal.
  await tarjeta.locator('button').first().click({ timeout });
  const modal = page.locator('dialog[open]');
  await modal.waitFor({ state: 'visible', timeout });

  const accion = modal
    .locator(`button:has-text("${BOTON[estado]}"), a:has-text("${BOTON[estado]}")`)
    .first();
  await accion.waitFor({ timeout }).catch(() => {
    throw new Error(`El modal de «${q}» no ofrece "${BOTON[estado]}": ¿ya lo tienes?`);
  });

  // LOS CUATRO ESTADOS SON DE UN TOQUE desde el 01-01-2027 (§4.23): "Lo he
  // leido" ya NO abre el formulario de seis campos, que era justo el paso que
  // la mitad de la beta no daba. El helper se habia quedado en lo de antes y
  // esperaba una navegacion a /libros/<id>/leido que no llega nunca.
  //
  // Queda UN caso en que si navega, y no se puede saltar: si el libro ya
  // tiene una lectura terminada, guardar en silencio anadiria una relectura
  // por sorpresa, asi que lleva al formulario, que es donde esta el aviso
  // (§5.10). Se aceptan los dos finales.
  await accion.click({ timeout });
  await page.waitForFunction(
    () => /#r-/.test(location.hash) || /\/leido$/.test(location.pathname),
    null,
    { timeout },
  );

  const rellenar = async () => {
    if (estrellas) await page.locator(`label:has-text("${estrellas}")`).first().click();
    if (nota) {
      await page
        .locator(`input[name="rating_estrellas"][value="${nota}"]`)
        .first()
        .check({ force: true });
    }
    if (resena) await page.locator('textarea[name="review"]').first().fill(resena);
  };

  // Camino de relectura: se esta en el formulario de siempre.
  if (/\/leido$/.test(new URL(page.url()).pathname)) {
    const id = page.url().match(/\/libros\/([0-9a-f-]{36})\/leido/)[1];
    await rellenar();
    // POR TEXTO, no `button[type="submit"]`: ese coge el primero del
    // documento y hay uno antes que no se ve, dentro de un <dialog> cerrado.
    await page.click('button:has-text("Guardar lectura")');
    await page.waitForURL((u) => !/\/leido/.test(u.toString()), { timeout });
    return `${BASE}/libros/${id}`;
  }

  // Tras guardar, el servidor devuelve al ancla con la clave definitiva: un
  // resultado de Google pasa a ser uno de casa y cambia de id.
  const id = new URL(page.url()).hash.replace(/^#r-/, '');
  if (!/^[0-9a-f-]{36}$/.test(id)) {
    throw new Error(`No se ha podido averiguar la obra tras guardar: "${page.url()}"`);
  }
  const ficha = `${BASE}/libros/${id}`;

  // La valoracion y la resena se ponen DESPUES, en la ficha, sobre la lectura
  // que se acaba de crear. No se vuelve al formulario de "leido": alli una
  // segunda visita crearia una RELECTURA (§5.10), que no es lo que pide nadie
  // que solo queria puntuar el libro.
  if (estado === 'leido' && (estrellas || nota || resena)) {
    await page.goto(ficha, { waitUntil: 'networkidle' });
    await rellenar();
    await page.click('button:has-text("Guardar cambios")', { timeout });
    await page
      .locator('text=Cambios guardados')
      .first()
      .waitFor({ timeout })
      .catch(() => {});
  }
  return ficha;
};
