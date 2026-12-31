const { chromium } = require('playwright');
const { crearCuentaConfirmada } = require('./cuenta-confirmada');
const { createClient } = require('c:/Repositorios/Libralia/node_modules/@supabase/supabase-js');
const { readFileSync } = require('fs');

const env = Object.fromEntries(
  readFileSync('c:/Repositorios/Libralia/.env.local', 'utf8')
    .split(/\r?\n/).map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean)
    .map((m) => [m[1], m[2].trim()])
);
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const BASE = 'http://localhost:3000';
const DIR = 'C:/Users/m.ortega.gallego/AppData/Local/Temp/claude/s/814414216555/scratchpad/pw-smoke';
const rand = Math.random().toString(36).slice(2, 8);
const username = `prueba_${rand}`;
const email = `${username}@gmail.com`;
const password = 'ClaveSegura123';

// iPhone, para ver los banners al ancho real en que se leen.
const IPHONE = { width: 402, height: 800 };
const UA_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';

(async () => {
  const browser = await chromium.launch();
  const id = await crearCuentaConfirmada({ username, email, password });

  // Un libro cualquiera del catalogo, para que Inicio considere que la
  // biblioteca no esta vacia (los banners solo salen entonces).
  const { data: obra } = await admin
    .from('works').select('id').eq('data_source', 'catalog').limit(1).single();
  await admin.from('user_books').insert({ user_id: id, work_id: obra.id, reading_status: 'to_read' });

  async function entrar(page) {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', email);
    await page.fill('#password', password);
    await Promise.all([page.waitForURL(BASE + '/', { timeout: 20000 }), page.click('button[type="submit"]')]);
    await page.waitForSelector('text=Hola,', { timeout: 40000 });
    await page.waitForTimeout(1500);
  }

  // 1. Escritorio emulado a iPhone: sale el banner de INVITAR (Chromium no
  //    dispara beforeinstallprompt y la UA no es iOS -> instalar no aplica).
  const p1 = await browser.newPage({ viewport: IPHONE });
  await entrar(p1);
  await p1.screenshot({ path: `${DIR}/b1-inicio-invitar.png` });
  const hayInvitar = await p1.locator('text=Leer es mejor en compañía').count();
  console.log('banner invitar visible :', hayInvitar > 0 ? 'SI' : 'NO');

  // El modal.
  if (hayInvitar) {
    await p1.click('text=Invitar a mis amigos');
    await p1.waitForTimeout(600);
    await p1.screenshot({ path: `${DIR}/b2-modal-invitar.png` });
  }
  await p1.close();

  // 2. Con UA de iPhone: sale el banner de INSTALAR, y el de invitar cede.
  const ctx = await browser.newContext({ viewport: IPHONE, userAgent: UA_IOS });
  const p2 = await ctx.newPage();
  await entrar(p2);
  await p2.screenshot({ path: `${DIR}/b3-inicio-instalar.png` });
  console.log('banner instalar visible:', (await p2.locator('text=Tenla a mano').count()) > 0 ? 'SI' : 'NO');
  console.log('invitar cede el paso   :', (await p2.locator('text=Leer es mejor en compañía').count()) === 0 ? 'SI' : 'NO');
  await ctx.close();

  await browser.close();
  console.log('\ncapturas en', DIR);
})();
