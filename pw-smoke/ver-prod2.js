const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 402, height: 700 } });
  const r = await p.goto('https://libbook.app/login', { waitUntil: 'domcontentloaded' });
  console.log('status:', r.status(), '| url:', p.url());
  console.log('title :', await p.title());
  console.log('body  :', (await p.textContent('body')).replace(/\s+/g, ' ').slice(0, 300));
  await b.close();
})();
