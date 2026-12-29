// De usar y tirar: comprueba de punta a punta que una cuenta creada por la
// bateria sale marcada con is_test = true, y que ninguna otra se mueve.
const { spawn } = require('child_process');
const { censo, marcarNuevas, db } = require('./marcar-de-prueba');

function run(s) {
  return new Promise((res) => {
    const p = spawn('node', [s], { stdio: 'inherit', cwd: __dirname });
    p.on('exit', (c) => res(c === 0));
  });
}

(async () => {
  const marcadasAntes = await db.from('profiles').select('id').eq('is_test', true);
  const antes = await censo();
  console.log('censo antes:', antes.size, '| ya marcadas:', marcadasAntes.data.length);

  const ok = await run('smoke.js');
  console.log('smoke.js:', ok ? 'VERDE' : 'ROJO');

  const { marcadas, omitidas } = await marcarNuevas(antes);
  console.log('marcadas ahora:', marcadas.length, marcadas.join(', '));
  if (omitidas.length) console.log('omitidas:', omitidas.join(', '));

  // Comprobacion contra la base, no contra lo que dice el marcador.
  const { data } = await db.from('profiles').select('username, is_test').eq('is_test', true);
  console.log('is_test = true en la base:', data.length, '->', data.map((r) => r.username).join(', '));

  const nuevas = (await censo()).size - antes.size;
  console.log('cuentas nuevas:', nuevas, '| marcadas:', marcadas.length,
              nuevas === marcadas.length + omitidas.length ? 'CUADRA' : 'NO CUADRA');
})();
