// Marca en la base las cuentas que crea la batería (20-12-2026).
//
// POR QUÉ EXISTE. La batería corre contra Supabase Cloud, no contra una base
// local (no hay Docker), así que cada ejecución deja unos cientos de cuentas
// de prueba en producción. Hasta hoy la limpieza las distinguía POR LA FORMA
// DEL NOMBRE, y eso es frágil por los dos lados: que un script nuevo nombre a
// sus cuentas de otra manera deja una de prueba viva, y que una persona elija
// un nombre con esa forma se la lleva por delante. Para una operación
// irreversible no vale.
//
// Ahora la cuenta lleva la marca encima: `profiles.is_test`.
//
// CÓMO SE DECIDE QUÉ MARCAR, sin usar el nombre: por diferencia de censo.
// `censo()` apunta qué cuentas hay antes de lanzar un script y `marcarNuevas()`
// marca las que han aparecido mientras corría. Como run-todos.js ejecuta los
// scripts EN SERIE, la ventana es la duración de uno solo —entre 20 y 90
// segundos—, no la de la batería entera.
//
// NO TOCA EL CÓDIGO DE LA APLICACIÓN, a propósito: la marca es una necesidad
// de las pruebas, no del producto, y el camino de registro es el punto más
// frágil del embudo.
//
// EL RIESGO QUE QUEDA, dicho en voz alta: si una persona se registra en
// libbook.app justo durante esos segundos, se marcaría su cuenta. Por eso
// esto IMPRIME SIEMPRE lo que marca, y por eso la limpieza enseña la lista y
// obliga a un ensayo antes de borrar. Dos salvaguardas reducen el riesgo casi
// a cero sin volver a depender del nombre:
//
//   1. No se marca a quien entra con un proveedor externo (Google). La
//      batería solo se registra con correo y contraseña.
//   2. No se marca a quien ya tenga contactos, libros o lecturas en el
//      momento de mirar: una cuenta recién creada por un script puede tener
//      libros, pero no los tiene ANTES de que el script los añada, y para
//      cuando se mira el script ya ha terminado. Una persona que llegue por
//      una invitación tiene contacto desde el primer segundo.
//
// Ninguna de las dos usa el nombre.

const { createClient } = require('c:/Repositorios/Libralia/node_modules/@supabase/supabase-js');
const { readFileSync } = require('fs');

const env = Object.fromEntries(
  readFileSync('c:/Repositorios/Libralia/.env.local', 'utf8')
    .split(/\r?\n/)
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].trim()])
);

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// Los ids que hay ahora mismo. Se llama antes de lanzar un script.
async function censo() {
  const { data, error } = await db.from('profiles').select('id');
  if (error) throw new Error(`No se ha podido leer el censo: ${error.message}`);
  return new Set(data.map((p) => p.id));
}

// Marca las cuentas que han aparecido desde ese censo. Devuelve los nombres
// marcados y los que se han dejado fuera por las salvaguardas.
async function marcarNuevas(antes) {
  const { data: ahora, error } = await db
    .from('profiles')
    .select('id, username, is_test');
  if (error) throw new Error(`No se ha podido leer el censo: ${error.message}`);

  const nuevas = ahora.filter((p) => !antes.has(p.id) && !p.is_test);
  if (nuevas.length === 0) return { marcadas: [], omitidas: [] };

  const marcadas = [];
  const omitidas = [];

  // El conjunto de ids nuevos: hace falta para la segunda salvaguarda, que
  // mira CON QUIÉN tiene contacto y no si lo tiene.
  const idsNuevos = new Set(nuevas.map((p) => p.id));

  for (const p of nuevas) {
    const motivo = await porQueNoMarcar(p.id, idsNuevos);
    if (motivo) {
      omitidas.push(`${p.username} (${motivo})`);
      continue;
    }
    marcadas.push(p);
  }

  if (marcadas.length) {
    // El trigger profiles_is_test_inmutable deja pasar esta escritura porque
    // la clave de servicio no lleva auth.uid(): es justo lo que impide que
    // nadie se marque o se desmarque desde la aplicación.
    const { error: errUpd } = await db
      .from('profiles')
      .update({ is_test: true })
      .in('id', marcadas.map((p) => p.id));
    if (errUpd) throw new Error(`No se ha podido marcar: ${errUpd.message}`);
  }

  return { marcadas: marcadas.map((p) => p.username), omitidas };
}

// Devuelve el motivo por el que NO hay que marcar esta cuenta, o null.
// `idsNuevos` son los ids aparecidos en este mismo lote.
async function porQueNoMarcar(id, idsNuevos) {
  const { data: u } = await db.auth.admin.getUserById(id);
  const proveedores = (u?.user?.identities ?? []).map((i) => i.provider);
  if (proveedores.some((p) => p !== 'email')) {
    return `entra con ${proveedores.filter((p) => p !== 'email').join('+')}`;
  }

  // La segunda salvaguarda mira CON QUIÉN se relaciona, no si se relaciona.
  //
  // La primera versión decía "tiene contactos, no la marco", y la batería
  // demostró el mismo día que era inservible: la mitad de los scripts crean
  // sus cuentas YA EMPAREJADAS entre ellas (bus_a con bus_b, dup_a con
  // dup_b...), así que dejaba sin marcar decenas de cuentas de prueba por
  // ejecución, que entonces no se borrarían nunca.
  //
  // Lo que de verdad distingue a una persona es con quién se empareja: una
  // cuenta de prueba solo tiene contacto con otras del mismo lote, porque los
  // scripts se crean su propio mundo. Una persona que llega por una
  // invitación tiene contacto con alguien QUE YA ESTABA — justamente con
  // quien le invitó. Esa es la señal, y no se parece a ninguna otra.
  // MIRA `follows`, NO `contacts` (01-01-2027). Esta consulta iba contra
  // `contacts`, que quedo INERTE con el modelo de seguir (CLAUDE.md §4.24):
  // la app ya no escribe ahi. O sea que la salvaguarda devolvia siempre
  // vacio y no protegia a nadie — una persona que llegara por una invitacion
  // y empezara a seguir a quien le invito se habria marcado como de prueba, y
  // la siguiente limpieza se la lleva. Es el tipo de fallo que no se ve hasta
  // que borra algo, que es justo para lo que esta el doble chivato.
  const { data: vinculos } = await db
    .from('follows')
    .select('follower_id, followee_id')
    .or(`follower_id.eq.${id},followee_id.eq.${id}`);

  const ajenos = (vinculos ?? [])
    .map((f) => (f.follower_id === id ? f.followee_id : f.follower_id))
    .filter((otro) => !idsNuevos.has(otro));
  if (ajenos.length) return `sigue o le sigue ${ajenos.length} cuenta(s) de antes`;

  return null;
}

module.exports = { censo, marcarNuevas, db };

// Lanzado a mano (`node marcar-de-prueba.js`) marca lo que haya aparecido en
// los últimos N minutos, por si se ha ejecutado un script suelto. Por defecto
// 10; se le puede pasar otro número.
if (require.main === module) {
  (async () => {
    const minutos = Number(process.argv[2] ?? 10);
    const desde = new Date(Date.now() - minutos * 60000).toISOString();
    const { data } = await db.from('profiles').select('id').lt('created_at', desde);
    const antes = new Set((data ?? []).map((p) => p.id));
    const { marcadas, omitidas } = await marcarNuevas(antes);
    console.log(`Marcadas (${marcadas.length}):`, marcadas.join(', ') || '-');
    if (omitidas.length) console.log(`NO marcadas:`, omitidas.join(', '));
  })();
}
