const fs = require('fs');
const { createClient } = require('c:/Repositorios/Libralia/node_modules/@supabase/supabase-js');
const env = {};
for (const l of fs.readFileSync('c:/Repositorios/Libralia/.env.local','utf8').split(/\r?\n/)) {
  const m = l.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim();
}
const a = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken:false, persistSession:false } });
(async () => {
  const { data } = await a.from('editions').select('cover_url').not('cover_url','is',null).limit(3);
  for (const e of data) console.log(e.cover_url);
  const base = data[0].cover_url;
  console.log('\n--- probando zooms ---');
  for (const z of ['1','2','3','0']) {
    const u = base.replace(/^http:/,'https:').replace(/([?&])zoom=\d/, `$1zoom=${z}`);
    try {
      const r = await fetch(u);
      const buf = Buffer.from(await r.arrayBuffer());
      // Dimensiones de un JPEG/PNG leyendo la cabecera.
      let dim = '?';
      if (buf[0] === 0xFF && buf[1] === 0xD8) {
        for (let i = 2; i < buf.length - 9;) {
          if (buf[i] !== 0xFF) { i++; continue; }
          const mk = buf[i+1];
          if (mk >= 0xC0 && mk <= 0xCF && mk !== 0xC4 && mk !== 0xC8 && mk !== 0xCC) {
            dim = buf.readUInt16BE(i+7) + 'x' + buf.readUInt16BE(i+5); break;
          }
          i += 2 + buf.readUInt16BE(i+2);
        }
      } else if (buf.slice(1,4).toString() === 'PNG') {
        dim = buf.readUInt32BE(16) + 'x' + buf.readUInt32BE(20);
      }
      console.log('zoom=' + z, '|', r.status, '|', r.headers.get('content-type'), '|', buf.length, 'bytes |', dim);
    } catch (err) { console.log('zoom=' + z, '| FALLO', err.message); }
  }
})().catch(e => { console.error('FALLO:', e.message); process.exit(1); });
