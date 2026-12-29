// Añadir un libro desde /buscar (19-12-2026).
//
// Antes esto eran dos pantallas: "Añadir" daba de alta la obra y navegaba a
// su ficha (o a /leido si la búsqueda traía ?estado=leido). Desde el
// 19-12-2026 la fila despliega el formulario entero ahí mismo y al guardar
// se vuelve a /buscar, al ancla de la fila.
//
// Casi veinte pruebas montaban su escenario con ese patrón, así que vive
// aquí una sola vez. Devuelve la URL de la ficha del libro, que es lo que
// casi todas necesitaban después.
//
//   const ficha = await anadirDesdeBuscar(page, BASE, 'Patria Aramburu', 'pendiente');
//
// `estado` es 'leido' | 'pendiente' | 'lo_quiero'. Con 'leido' se puede
// valorar de paso, por la etiqueta (`estrellas: '5,0 de 5 estrellas'`) o por
// el valor del radio (`nota: '4.5'`), y reseñar con `resena`.

module.exports = async function anadirDesdeBuscar(
  page,
  BASE,
  q,
  estado = 'pendiente',
  opts = {}
) {
  const { estrellas = null, nota = null, resena = null, timeout = 30000 } = opts;

  await page.goto(`${BASE}/buscar?q=${encodeURIComponent(q)}&estado=${estado}`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForSelector('button:has-text("Añadir")', { timeout });

  // El botón pasa a decir "Cerrar" al desplegarse, así que la fila se fija
  // por su id antes de pulsar.
  const idFila = await page
    .locator('li:has(button:has-text("Añadir"))')
    .first()
    .getAttribute('id');
  if (!idFila) throw new Error(`Ningún resultado para «${q}»`);
  const fila = page.locator(`li[id="${idFila}"]`);

  // El titulo del libro que se va a anadir, leido de la propia fila (20-12-2026).
  // Hasta hoy tres pruebas daban por supuesto cual elegiria el buscador y
  // escribian «Patria» a mano en la asercion; al mejorar el ranking (ahora
  // "Patria Aramburu" encuentra el titulo que contiene LAS DOS palabras) se
  // cayeron las tres sin que nada estuviera roto. Una prueba de
  // notificaciones no debe depender del orden del buscador.
  module.exports.titulo = (
    await fila.locator('p.font-bold').first().innerText()
  ).trim();

  await fila.locator('button:has-text("Añadir")').click();

  if (estado === 'leido') {
    await fila.locator('input[name="rating_estrellas"]').first().waitFor({ timeout });
    if (estrellas) await fila.locator(`label:has-text("${estrellas}")`).click();
    if (nota) {
      await fila
        .locator(`input[name="rating_estrellas"][value="${nota}"]`)
        .first()
        .check({ force: true });
    }
    if (resena) await fila.locator('textarea[name="review"]').fill(resena);
    await fila.locator('button:has-text("Guardar lectura")').click();
  } else {
    await fila.locator('button:has-text("Guardar en mi biblioteca")').waitFor({ timeout });
    await fila.locator('button:has-text("Guardar en mi biblioteca")').click();
  }

  // Cuando el libro ya es tuyo su fila deja de ofrecer botón. No vale
  // esperar el texto "En tu biblioteca": el propio formulario lleva un
  // <legend> que dice lo mismo y se cumpliría sin haber guardado nada.
  await fila.locator('button:has-text("Cerrar")').waitFor({ state: 'detached', timeout });

  // Al volver, el ancla la pone el servidor con el id definitivo de la obra
  // (un resultado de Google pasa a ser uno de casa y cambia de fila).
  const hash = new URL(page.url()).hash;
  const id = hash.replace(/^#r-/, '');
  if (!/^[0-9a-f-]{36}$/.test(id)) {
    throw new Error(`No se ha podido averiguar la obra tras guardar: "${page.url()}"`);
  }
  return `${BASE}/libros/${id}`;
};
