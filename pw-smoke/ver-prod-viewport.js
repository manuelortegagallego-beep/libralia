const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 402, height: 700 } });
  await p.goto('https://libbook.app/login', { waitUntil: 'domcontentloaded' });
  console.log('meta viewport :', await p.getAttribute('meta[name="viewport"]', 'content'));
  console.log('clases <main> :', await p.getAttribute('main', 'class'));
  await b.close();
})();
