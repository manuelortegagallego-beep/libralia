// Marca las cuentas de prueba que haya creado ESTE proceso, pase lo que pase
// (21-12-2026).
//
// EL PROBLEMA QUE RESUELVE. Hasta hoy solo marcaba `run-todos.js`, es decir
// la batería entera. Lanzar un script suelto —que es lo que se hace todo el
// rato mientras se trabaja— dejaba su cuenta sin marcar, y la limpieza, que
// borra POR LA MARCA, no la tocaba nunca. El 21-12-2026 se habían acumulado
// así 70 cuentas; las cazó el chivato del nombre, que está puesto justo para
// eso, pero vivir de la alarma no es un plan.
//
// POR QUÉ NO SE UNIFICÓ `registrar()`, que era lo primero que se pensó: hay
// 98 ficheros que van a /registro, 20 con una función `registrar()` —en ONCE
// variantes distintas— y 78 que rellenan el formulario en línea. Reescribir
// eso a mano es mucho riesgo para la batería y no arregla el siguiente
// script que alguien escriba copiando y pegando.
//
// CÓMO FUNCIONA. Una línea al principio del script:
//
//     require('./marcar-al-salir');
//
// y ya está: toma censo al cargarse y marca lo nuevo cuando el proceso se
// queda sin trabajo. No hay que acordarse de nada al final, no hay que
// envolver nada, y un script nuevo lo hereda copiando esa línea como copia
// todo lo demás.
//
// `beforeExit` y no `exit`: `exit` NO admite trabajo asíncrono, y marcar
// exige hablar con la base. `beforeExit` salta cuando el bucle de eventos se
// vacía y permite programar más trabajo, que es exactamente lo que estos
// scripts hacen al cerrar el navegador. El precio: no salta si alguien llama
// a `process.exit()` a pelo; por eso los scripts marcan el fallo con
// `process.exitCode = 1` y dejan terminar, como ya hacían.
//
// Es idempotente y convive con `run-todos.js`: `marcarNuevas` solo mira las
// que NO están marcadas, así que si el lanzador ya marcó, aquí no queda nada
// y no se escribe nada.

const { censo, marcarNuevas } = require('./marcar-de-prueba');

// El censo se pide al cargar el módulo, o sea antes de que el script haya
// registrado a nadie. Si falla no se tumba la prueba: marcar es higiene, no
// lo que se está probando.
let antes = null;
const listo = censo()
  .then((c) => { antes = c; })
  .catch((e) => { console.log(`  (sin censo previo: ${e.message})`); });

let yaHecho = false;
process.on('beforeExit', async () => {
  if (yaHecho) return;
  yaHecho = true; // beforeExit puede saltar varias veces.
  await listo;
  if (!antes) return;
  try {
    const { marcadas, omitidas } = await marcarNuevas(antes);
    if (marcadas.length) console.log(`  marcadas de prueba (${marcadas.length}): ${marcadas.join(', ')}`);
    if (omitidas.length) console.log(`  NO marcadas: ${omitidas.join(', ')}`);
  } catch (e) {
    console.log(`  (no se han podido marcar las cuentas: ${e.message})`);
  }
});
