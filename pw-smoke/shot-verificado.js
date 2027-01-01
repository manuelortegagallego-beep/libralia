require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const aliceU = `alice_${rand}`;
const bobU = `bob_${rand}`;
const email = (u) => `${u}@gmail.com`;
const password = 'ClaveSegura123';
const titulo = `Manuscrito oculto ${rand}`;

(async () => {
  const browser = await chromium.launch();
  const alice = await browser.newPage();
  const bob = await browser.newPage();

  async function registrar(page, username) {
    await altaDeCuenta(page, BASE, { username: username, email: email(username), password: password });
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });
  }

  try {
    await registrar(alice, aliceU);
    await alice.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await alice.fill('#original_title', titulo);
    await alice.check('input[name="estado"][value="lo_quiero"]');
    await alice.click('button[type="submit"]');
    await alice.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 15000 });

    // Alice (la creadora) debe seguir encontrando su propio libro sin verificar
    await alice.goto(`${BASE}/buscar`, { waitUntil: 'networkidle' });
    await alice.fill('input[name="q"]', 'Manuscrito oculto');
    await alice.click('button:has-text("Buscar")');
    await alice.waitForSelector(`text=${titulo}`, { timeout: 10000 });

    // Bob (otro usuario) NO debe encontrarlo en el buscador
    await registrar(bob, bobU);
    await bob.goto(`${BASE}/buscar`, { waitUntil: 'networkidle' });
    await bob.fill('input[name="q"]', 'Manuscrito oculto');
    await bob.click('button:has-text("Buscar")');
    await bob.waitForSelector('text=No hemos encontrado nada', { timeout: 10000 });
    const bodyBob = await bob.innerText('body');
    if (bodyBob.includes(titulo)) {
      throw new Error('Bob ve en el buscador el alta manual sin verificar de Alice');
    }

    console.log('OK: alta manual sin verificar oculta para otros, visible para su creadora.');
    console.log('alice:', aliceU, '| bob:', bobU, '| libro:', titulo);
  } catch (err) {
    console.log('FALLO:', err.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
