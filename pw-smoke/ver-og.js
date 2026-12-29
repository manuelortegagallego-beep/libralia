(async () => {
  const u = 'https://books.google.com/books/content?id=Tp7KEQAAQBAJ&printsec=frontcover&img=1&zoom=3&edge=none&source=gbs_api';
  const r = await fetch(u);
  const b = Buffer.from(await r.arrayBuffer());
  let dim = '?';
  if (b[0] === 0xFF && b[1] === 0xD8) {
    for (let i = 2; i < b.length - 9;) {
      if (b[i] !== 0xFF) { i++; continue; }
      const mk = b[i+1];
      if (mk >= 0xC0 && mk <= 0xCF && mk !== 0xC4 && mk !== 0xC8 && mk !== 0xCC) {
        dim = b.readUInt16BE(i+7) + 'x' + b.readUInt16BE(i+5); break;
      }
      i += 2 + b.readUInt16BE(i+2);
    }
  }
  console.log('og:image ->', r.status, r.headers.get('content-type'), b.length + ' bytes', dim);
})();
