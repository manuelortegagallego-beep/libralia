const { chromium } = require('playwright');
(async () => {
  const ctx = await (await chromium.launch()).request ? null : null;
  const { request } = require('playwright');
  const api = await request.newContext();
  for (const u of ['https://libbook.app/img/logo-libro.png',
                   'https://libbook.app/icons/icon-192.png',
                   'https://libbook.app/img/ilustracion-home.png']) {
    try {
      const r = await api.get(u);
      const b = await r.body();
      console.log(r.status(), (b.length/1024).toFixed(0)+' KB', r.headers()['content-type'], u);
    } catch (e) { console.log('ERR', u, e.message); }
  }
  await api.dispose();
  process.exit(0);
})();
