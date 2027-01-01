const { execFile } = require('child_process');
const path = require('path');

const fs = require('fs');
const { censo, marcarNuevas } = require('./marcar-de-prueba');

// smoke14 (listas) y smoke25 (escaneo de ISBN en vivo) se borraron el
// 14-12-2026, junto con las propias funciones.
// El rango se quedo en smoke61 y desde entonces han entrado el 62, el 63, el
// 64 y el 65 (01-01-2027). `smoke58-safe-area.js` no sigue el patron del
// numero y tambien se quedaba fuera: va aparte.
const scripts = [
  'smoke.js',
  ...Array.from({ length: 70 }, (_, i) => `smoke${i + 2}.js`),
  'smoke58-safe-area.js',
].filter((s) => fs.existsSync(path.join(__dirname, s)));

function run(s) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    execFile(process.execPath, [path.join(__dirname, s)], { timeout: 600000 }, (err, stdout) => {
      const seg = ((Date.now() - t0) / 1000).toFixed(0);
      const ok = !err && !/FALLO:/.test(stdout);
      const resumen = (stdout.split('\n').find((l) => l.startsWith('OK:') || l.startsWith('FALLO:')) || '').trim();
      console.log(`${ok ? 'OK  ' : 'FALLA'} ${s.padEnd(11)} ${seg}s  ${resumen.slice(0, 120)}`);
      if (!ok) console.log(stdout.split('\n').filter((l) => /FALLO|Error/.test(l)).slice(0, 4).join('\n'));
      resolve(ok);
    });
  });
}

// Las cuentas que deja cada script se marcan con `is_test` nada mas crearse
// (20-12-2026). Se hace AQUI y no dentro de los 53 scripts porque este es el
// unico sitio por el que pasan todos, y porque run-todos los ejecuta EN SERIE:
// eso deja una ventana de un script, no de la bateria entera.
//
// Un fallo marcando no tumba la bateria: lo que no puede pasar es perder una
// tanda de pruebas por esto. La limpieza avisa de las cuentas que parecen de
// prueba y no estan marcadas, asi que un fallo aqui se ve alli.
async function runYMarcar(s) {
  let antes = null;
  try {
    antes = await censo();
  } catch (e) {
    console.log(`  (no se ha podido leer el censo antes de ${s}: ${e.message})`);
  }

  const ok = await run(s);

  if (antes) {
    try {
      const { marcadas, omitidas } = await marcarNuevas(antes);
      if (marcadas.length) console.log(`  marcadas de prueba (${marcadas.length}): ${marcadas.join(', ')}`);
      if (omitidas.length) console.log(`  NO marcadas: ${omitidas.join(', ')}`);
    } catch (e) {
      console.log(`  (no se han podido marcar las cuentas de ${s}: ${e.message})`);
    }
  }

  return ok;
}

(async () => {
  const res = [];
  for (const s of scripts) res.push([s, await runYMarcar(s)]);
  const fallos = res.filter(([, ok]) => !ok).map(([s]) => s);
  console.log(`\nTOTAL: ${res.length - fallos.length}/${res.length} en verde`);
  if (fallos.length) console.log('fallan:', fallos.join(', '));
})();
