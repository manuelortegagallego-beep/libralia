require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const aliceU = `alice_${rand}`;
const bobU = `bob_${rand}`;
const email = (u) => `${u}@gmail.com`;
const password = 'ClaveSegura123';

(async () => {
  const browser = await chromium.launch();
  const alice = await browser.newPage();
  const bob = await browser.newPage();

  async function registrar(page, username) {
    await altaDeCuenta(page, BASE, { username: username, email: email(username), password: password });
  }

  await registrar(alice, aliceU);
  await registrar(bob, bobU);

  // Alice's profile_visibility defaults to 'contacts' (no la toca). Bob no
  // es su contacto todavía: visita su enlace directamente, sin buscarla.
  await bob.goto(`${BASE}/perfil/${aliceU}`, { waitUntil: 'networkidle' });
  await bob.screenshot({ path: 'invite-link-1-tarjeta-minima.png' });
  const bodyText = await bob.innerText('body');
  if (!bodyText.includes(aliceU)) throw new Error('No se ve la tarjeta mínima con el username de Alice');
  if (!bodyText.includes('privado')) throw new Error('No se indica que el perfil es privado');
  if (bodyText.includes('Biblioteca')) throw new Error('¡Fuga! se está mostrando contenido que no debería (biblioteca)');

  await bob.click('button:has-text("Añadir contacto")');
  await bob.waitForLoadState('networkidle');
  await bob.screenshot({ path: 'invite-link-2-solicitud-enviada.png' });

  // Alice ve la solicitud en Contactos
  await alice.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
  const aliceBody = await alice.innerText('body');
  if (!aliceBody.includes(bobU)) throw new Error('Alice no ve la solicitud de Bob en Contactos');
  console.log('OK: el enlace al perfil privado de Alice sirvió de invitación para Bob');

  await browser.close();
})();
