// Mandar una solicitud de contacto (20-12-2026).
//
// Hasta hoy esto vivía copiado y pegado en doce pruebas: ir a
// /contactos?tab=buscar, rellenar #username, pulsar "Buscar" y luego
// "Enviar solicitud". El 20-12-2026 esa pestaña desapareció —el buscador se
// fundió con "Tus contactos" (CLAUDE.md §12)— y las doce se rompieron a la
// vez. Así que vive aquí una sola vez, como anadir-desde-buscar.js.
//
//   const pedirContacto = require('./pedir-contacto');
//   await pedirContacto(page, BASE, bobUser);
//
// Deja la sesión en /perfil/<username>, que es a donde redirige la acción.
//
// Aceptar la solicitud NO está aquí: esa pantalla no cambió, sigue siendo
// /contactos?tab=solicitudes, y cada prueba la usa a su manera.

module.exports = async function pedirContacto(page, BASE, username, opts = {}) {
  const { timeout = 15000 } = opts;

  // networkidle y no domcontentloaded: el campo es controlado (useState), así
  // que un fill antes de la hidratación lo escribe en el DOM y React lo
  // borra después. Mismo motivo que en /registro.
  await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });

  await page.fill('#q', username);

  // "Buscar @x en Libbook" solo aparece cuando lo escrito puede ser un
  // nombre de usuario y no es ya uno de tus contactos. Si no sale, o es que
  // ya lo tienes o es que el nombre no vale: las dos cosas son un fallo de
  // la prueba que la llama, y conviene que lo diga.
  const botonFuera = page.locator(`button:has-text("Buscar @${username} en Libbook")`);
  await botonFuera.waitFor({ timeout }).catch(() => {
    throw new Error(
      `No se ofrece buscar @${username} fuera: ¿ya es contacto, o el nombre no es válido?`
    );
  });
  await botonFuera.click();

  await page.waitForSelector('button:has-text("Enviar solicitud")', { timeout });
  await Promise.all([
    page.waitForURL(new RegExp(`/perfil/${username}$`), { timeout }),
    page.click('button:has-text("Enviar solicitud")'),
  ]);
};
