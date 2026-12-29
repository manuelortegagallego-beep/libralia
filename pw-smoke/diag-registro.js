// Diagnostico del FORMULARIO de registro. Es el unico script que pulsa
// "Crear cuenta" de verdad, y por eso es el unico que puede mandar un correo.
//
// Desde el 22-12-2026 la confirmacion del alta esta ENCENDIDA (CLAUDE.md §9):
// cada envio manda un correo real a una direccion @gmail.com inventada, que
// rebota contra el SMTP de Strato del titular y contra su reputacion de
// dominio. Por eso aqui NO se envia salvo que se pida a mano.
//
//   node diag-registro.js            -> rellena y comprueba el formulario, sin enviar
//   node diag-registro.js --enviar   -> envia de verdad, y manda un correo
//
// Para crear una cuenta de prueba usable, NO uses este script: usa
// registrar() de ./registrar.js, que la crea con la clave de servicio
// (email_confirm: true) y no envia nada.
const { chromium } = require('playwright');
const ENVIAR = process.argv.includes('--enviar');
const rand = Math.random().toString(36).slice(2, 8);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 402, height: 700 } });
  p.on('console', m => { if (m.type() === 'error') console.log('CONSOLA:', m.text()); });
  await p.goto('http://localhost:3000/registro', { waitUntil: 'networkidle' });
  await p.fill('#username', `prueba_${rand}`);
  await p.fill('#email', `prueba_${rand}@gmail.com`);
  await p.fill('#password', 'ClaveSegura123');
  if (!ENVIAR) {
    const v = await p.evaluate(() => {
      const f = document.querySelector('form');
      return { valido: f ? f.checkValidity() : null, boton: !!document.querySelector('button[type="submit"]') };
    });
    console.log('SIN ENVIAR (usa --enviar para enviar de verdad, y manda un correo)');
    console.log('URL:', p.url(), '| formulario valido:', v.valido, '| hay boton:', v.boton);
    await b.close();
    return;
  }
  await p.click('button[type="submit"]');
  await p.waitForTimeout(8000);
  console.log('URL:', p.url());
  console.log('BODY:', (await p.textContent('body')).replace(/\s+/g, ' ').slice(0, 600));
  await b.close();
})();
