// Solo lectura. Cada consulta comprueba su error: un select mal escrito
// devuelve data=null y, si no se mira, se lee como "cero", que es peor que
// un fallo porque parece un dato.
const fs = require('fs');
const { createClient } = require('c:/Repositorios/Libralia/node_modules/@supabase/supabase-js');
const env = {};
for (const l of fs.readFileSync('c:/Repositorios/Libralia/.env.local', 'utf8').split(/\r?\n/)) {
  const m = l.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim();
}
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } });

// La red corporativa corta a ratos, y un fallo de red llega aqui como
// error de consulta: sin reintentar, "no hay filas" y "no he podido
// preguntar" se leen igual, que es justo lo que paso la vez anterior.
async function pedir(tabla, cols) {
  for (let i = 1; i <= 4; i++) {
    const { data, error } = await admin.from(tabla).select(cols);
    if (!error) return data;
    const msg = error.message || JSON.stringify(error);
    if (i === 4) { console.error('!! ' + tabla + ': ' + msg); return null; }
    await new Promise((r) => setTimeout(r, 1500 * i));
  }
}

(async () => {
  const perfiles  = await pedir('profiles', 'id, username, created_at, avatar_url');
  const libros    = await pedir('user_books', 'user_id');
  const lecturas  = await pedir('reading_sessions', 'user_id, review');
  const contactos = await pedir('contacts', 'requester_id, addressee_id, status');
  const mensajes  = await pedir('messages', 'sender_id');
  const push      = await pedir('push_subscriptions', 'user_id');

  const reales = perfiles.filter(p => p.username && !/^(prueba|alice|bob|sug|isbn|busca|bus|inv|cate|reg|fec|rea|fot|not|tam|img|tab|rkn|cmt|ctc|cab|wbp|jpg|car|hil|tar|fin|priv|blq|acc|vol|gua|anc|dup|inst|ini|msg|amz|push)[_0-9]/.test(p.username));
  const ids = new Set(reales.map(p => p.id));

  const cuenta = (arr, k) => { const m = {}; for (const r of arr||[]) m[r[k]] = (m[r[k]]||0)+1; return m; };
  const nL = cuenta(libros,'user_id'), nM = cuenta(mensajes,'sender_id'), nP = cuenta(push,'user_id');
  const nS = cuenta(lecturas,'user_id');
  const resenas = {};
  for (const r of lecturas||[]) if (r.review && r.review.trim()) resenas[r.user_id]=(resenas[r.user_id]||0)+1;

  const acep = {}, pend = {};
  let totalAcep = 0, totalPend = 0;
  for (const c of contactos||[]) {
    if (c.status === 'accepted') { acep[c.requester_id]=(acep[c.requester_id]||0)+1; acep[c.addressee_id]=(acep[c.addressee_id]||0)+1;
      if (ids.has(c.requester_id) && ids.has(c.addressee_id)) totalAcep++; }
    else { pend[c.addressee_id]=(pend[c.addressee_id]||0)+1;
      if (ids.has(c.addressee_id)) totalPend++; }
  }
  const estados = {}; for (const c of contactos||[]) estados[c.status]=(estados[c.status]||0)+1;
  console.log('estados en contacts:', JSON.stringify(estados));
  console.log('entre cuentas reales -> aceptados:', totalAcep, '| solicitudes sin responder:', totalPend);
  console.log('');
  console.log('usuario                | libros | lect | reseñas | contact | pend | msgs | push | foto');
  console.log('-'.repeat(92));
  for (const p of reales.sort((a,b)=> new Date(a.created_at)-new Date(b.created_at))) {
    console.log(
      p.username.padEnd(22),
      '|', String(nL[p.id]||0).padStart(6),
      '|', String(nS[p.id]||0).padStart(4),
      '|', String(resenas[p.id]||0).padStart(7),
      '|', String(acep[p.id]||0).padStart(7),
      '|', String(pend[p.id]||0).padStart(4),
      '|', String(nM[p.id]||0).padStart(4),
      '|', String(nP[p.id]||0).padStart(4),
      '|', p.avatar_url ? 'si' : 'no');
  }
})().catch(e => { console.error('FALLO:', e.message); process.exit(1); });
