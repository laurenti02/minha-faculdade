// Servidor local, igual ao da Vercel: node dev.js
const http = require('http'), fs = require('fs'), path = require('path'), api = require('./api'), cab = require('./vercel.json').headers[0].headers;
const tipos = { html: 'text/html; charset=utf-8', js: 'text/javascript', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', zip: 'application/zip', css: 'text/css' };
http.createServer((q, r) => { if (q.url.startsWith('/api')) return api(q, r);
  const f = path.join(__dirname, 'public', path.normalize(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end('404'); } cab.forEach(h => r.setHeader(h.key, h.value)); r.setHeader('Content-Type', tipos[f.split('.').pop()] || 'text/plain'); r.end(d); });
}).listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
