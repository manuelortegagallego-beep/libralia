require('./marcar-al-salir'); // marca las cuentas que cree este script
const { chromium } = require('playwright');
const { seguirA, aceptarSeguidor, perfilPrivado } = require('./seguir-a');
const apagarCompartir = require('./apagar-compartir');

const { registrar: altaDeCuenta } = require('./registrar');
const BASE = 'http://localhost:3000';
const rand = Math.random().toString(36).slice(2, 8);
const aliceUser = `alice_${rand}`;
const aliceEmail = `${aliceUser}@gmail.com`;
const bobUser = `bob_${rand}`;
const bobEmail = `${bobUser}@gmail.com`;
const password = 'ClaveSegura123';
const titulo = `Libro social ${rand}`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shots = [];
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 300));
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  async function shot(name) {
    const path = `C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke/${name}.png`;
    await page.screenshot({ path });
    shots.push(path);
  }

  async function registrar(username, email) {
    await altaDeCuenta(page, BASE, { username: username, email: email, password: password });
    await apagarCompartir(page, BASE);
    await page.waitForSelector(`text=Hola, ${username}`, { timeout: 10000 });
  }

  async function logout() {
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Cerrar sesión")');
    await page.waitForURL(BASE + '/login', { timeout: 10000 });
  }

  async function login(email) {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', email);
    await page.fill('#password', password);
    await Promise.all([
      page.waitForURL(BASE + '/', { timeout: 15000 }),
      page.click('button[type="submit"]'),
    ]);
    await apagarCompartir(page, BASE);
  }

  try {
    // 1. Alice se registra, luego cierra sesión.
    await registrar(aliceUser, aliceEmail);
    await logout();

    // 2. Bob se registra, se pone el PERFIL EN PRIVADO y la visibilidad por
    //    defecto en "Seguidores", y crea un libro "leido" con resena: libro y
    //    lectura heredan ese valor, asi que los dos quedan visibles solo para
    //    quien el haya aceptado.
    //
    //    EL PERFIL EN PRIVADO ES LO QUE MANTIENE EN PIE ESTA PRUEBA
    //    (01-01-2027, CLAUDE.md §4.24). Lo que mide es que antes de aceptar
    //    Alice NO ve su libro, y con un perfil publico eso ya no se sostiene:
    //    el trigger acepta el seguimiento al insertarlo y no hay un "antes".
    //    O sea que no es un rodeo para que pase, es el unico caso en el que
    //    la regla que prueba sigue existiendo.
    await registrar(bobUser, bobEmail);
    await perfilPrivado(page, BASE);
    await page.goto(`${BASE}/perfil?editar=1`, { waitUntil: 'networkidle' });
    await page
      .locator('label:has(input[name="default_visibility"][value="contacts"])')
      .first()
      .click();
    await page.click('button:has-text("Guardar cambios")');
    await page.waitForSelector('text=Perfil guardado.', { timeout: 10000 });

    await page.goto(`${BASE}/libros/nuevo`, { waitUntil: 'networkidle' });
    await page.fill('#original_title', titulo);
    await page.check('input[name="estado"][value="leido"]');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+\/leido$/, { timeout: 15000 });
    await page.click('label:has-text("4,0 de 5 estrellas")');
    await page.fill('#review', 'Reseña de Bob, solo para contactos.');
    const visibilidadInicial = await page
      .locator('input[name="visibility"]:checked')
      .locator('visible=true')
      .first()
      .getAttribute('value');
    if (visibilidadInicial !== 'contacts') {
      throw new Error(`Esperaba que la lectura heredase "contacts", es "${visibilidadInicial}"`);
    }
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/libros\/[0-9a-f-]+$/, { timeout: 10000 });
    // La ficha ya no enseña "Visibilidad del libro" (13-12-2026): el libro
    // hereda del perfil y no se toca desde aquí. Lo que se comprueba es el
    // efecto, no el mando: Alice lo verá más abajo por ser contacto.
    await page.waitForSelector('textarea[name="review"]', { timeout: 10000 });
    const sobraMando = await page.locator('text=Quién ve este libro').count();
    if (sobraMando > 0) {
      throw new Error('La ficha sigue enseñando "Quién ve este libro"');
    }
    await shot('32-libro-de-bob-visible-contactos');
    await logout();

    // 3. Alice entra y pide seguir a Bob. Como su perfil es privado, queda
    //    PENDIENTE, y mientras tanto no puede ver su ficha completa: la
    //    busqueda se resuelve con una tarjeta minima + boton, no con una
    //    redireccion a /perfil/{username}.
    await login(aliceEmail);
    const vinculo = await seguirA(page, BASE, bobUser);
    await shot('33-resultado-busqueda-bob');
    if (vinculo !== 'pendiente') {
      throw new Error(`Seguir a un perfil privado deberia quedar pendiente, quedo "${vinculo}"`);
    }
    let body = await page.innerText('body');
    if (body.includes(titulo)) {
      throw new Error('Alice ve el libro de Bob antes de que acepte su solicitud');
    }
    await shot('34-solicitud-enviada');
    await logout();

    // 5. Bob entra, ve la solicitud en /contactos y la acepta.
    await login(bobEmail);
    await page.goto(`${BASE}/contactos?tab=solicitudes`, { waitUntil: 'networkidle' });
    body = await page.innerText('body');
    if (!body.includes(aliceUser)) {
      throw new Error('Bob no ve la solicitud de Alice en /contactos');
    }
    await aceptarSeguidor(page, BASE, aliceUser);
    await shot('35-bob-acepta-a-alice');
    await logout();

    // 6. Alice vuelve a entrar: ahora sí ve el libro, la valoración y la reseña de Bob.
    await login(aliceEmail);
    await page.goto(`${BASE}/perfil/${bobUser}`, { waitUntil: 'networkidle' });
    body = await page.innerText('body');
    if (!body.includes(titulo)) {
      throw new Error('Alice, ya aceptada, sigue sin ver el libro de Bob');
    }
    // Desde el 18-12-2026 la valoración de la estantería ajena se pinta con el
    // componente de estrellas (moradas, con su "4,0 / 5"), no con los ★ grises
    // que ADEMÁS la repetían debajo de la fila.
    // El chip "4,0 / 5" se fue de la estanteria ajena el 28-12-2026, al pasar
    // esa lista a rejilla de tres: a 104 px se comia el ancho y quedaron solo
    // las estrellas, con el numero en un `sr-only` (§12). Esta linea buscaba
    // el chip; ahora mira lo que quedo.
    if (!body.includes('4,0 de 5')) {
      throw new Error('No se anuncia la valoracion de Bob');
    }
    if (!body.includes('Reseña de Bob')) {
      throw new Error('No se ve la reseña de Bob');
    }
    await shot('36-perfil-bob-con-contacto');

    await page.goto(`${BASE}/contactos`, { waitUntil: 'networkidle' });
    body = await page.innerText('body');
    // Antes se exigia ademas el texto "Tus contactos", nombre que la pestana
    // tuvo hasta el 21-12-2026. Con el nombre nuevo esa mitad no vale: a
    // secas, "Contactos" sale tambien en la barra inferior, asi que se
    // cumpliria siempre y no probaria nada. Lo que importa es que Bob este.
    if (!body.includes(bobUser)) {
      throw new Error(`Bob no aparece en la lista de contactos de Alice: ${body.slice(0, 300)}`);
    }

    console.log('OK: perfiles públicos, solicitudes de contacto y visibilidad por contactos funcionaron.');
    console.log('alice:', aliceUser, '| bob:', bobUser, '| libro:', titulo);
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
  } catch (err) {
    console.log('FALLO:', err.message);
    await shot('ERROR10-estado-final');
    console.log('screenshots:', shots.join(', '));
    if (errors.length) {
      console.log('CONSOLE ERRORS:', JSON.stringify(errors, null, 2));
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
