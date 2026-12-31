// Crea una cuenta de prueba YA CONFIRMADA, sin mandar ni un correo.
//
// POR QUE EXISTE (22-12-2026). Con `enable_confirmations` encendido, pasar
// por /registro deja la cuenta sin sesion y MANDA UN CORREO. La bateria son
// 56 scripts que se registran, asi que serian cientos de correos a
// direcciones inventadas, todos rebotados, contra la reputacion del dominio
// y contra el limite del SMTP. `admin.createUser` con `email_confirm: true`
// crea la cuenta confirmada y NO envia nada.
//
// La cuenta queda ademas marcada como de prueba (CLAUDE.md §9).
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
  auth: { autoRefreshToken: false, persistSession: false },
});

async function crearCuentaConfirmada({ username, email, password }) {
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username, display_name: username },
  });
  if (error) throw new Error(`No se ha podido crear la cuenta: ${error.message}`);
  // La marca de prueba la pone la bateria, nunca el codigo de la aplicacion.
  await db.from('profiles').update({ is_test: true }).eq('id', data.user.id);
  return data.user.id;
}

module.exports = { crearCuentaConfirmada };
