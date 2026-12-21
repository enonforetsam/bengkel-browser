// Local development only. Serve just the generated site on the loopback interface.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, 'dist');
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.png':'image/png', '.webp':'image/webp', '.json':'application/json', '.mjs':'text/javascript', '.wasm':'application/wasm', '.bcmap':'application/octet-stream',
  '.ttf':'font/ttf', '.pfb':'application/octet-stream', '.gz':'application/gzip',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
const assets = new Map();
for (const name of fs.readdirSync(root, { recursive: true })) {
  const file = path.join(root, name);
  const type = types[path.extname(name)];
  if (type && fs.lstatSync(file).isFile()) {
    assets.set('/' + name.split(path.sep).join('/'), { type, data: fs.readFileSync(file) });
  }
}
const server = http.createServer((req, res) => {
  if (req.headers.host !== '127.0.0.1:' + server.address().port) {
    res.writeHead(403).end();
    return;
  }
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const pathname = req.url.split('?')[0];
  if (/^\/[a-z]+$/.test(pathname) && assets.has(pathname + '/index.html')) {
    res.writeHead(302, { Location: pathname + '/' }).end();
    return;
  }
  const entry = assets.get(pathname.endsWith('/') ? pathname + 'index.html' : pathname);
  if (!entry) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    'Content-Type': entry.type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  }).end(entry.data);
});
module.exports = server;
if (require.main === module) server.listen(Number(process.env.PORT || 4173), '127.0.0.1', () => {
  console.log('Open http://127.0.0.1:' + server.address().port + '/');
});
