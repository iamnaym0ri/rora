// Test-only server for the archived browser suite. No API proxy or external egress.
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import { createServer } from 'vite';
import baseConfig from '../../vite.config.js';
import focusConfig from './focusParity.vite.mjs';

const counts = { forwarded: 0, denied: 0, deniedHosts: {} };
const port = process.env.SWEEP226_BASELINE === '1' ? 4183 : 4173;
const allowed = (url) => ['127.0.0.1', 'localhost'].includes(url.hostname) && [String(port), String(port + 2)].includes(url.port);
const denied = (host) => {
  counts.denied++;
  counts.deniedHosts[host] = (counts.deniedHosts[host] || 0) + 1;
};
const proxy = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url); } catch { res.writeHead(400).end(); return; }
  if (!allowed(url)) { denied(url.hostname); res.writeHead(403).end('Fixture egress denied'); return; }
  counts.forwarded++;
  const upstream = http.request(url, { method: req.method, headers: req.headers }, (reply) => {
    res.writeHead(reply.statusCode, reply.headers); reply.pipe(res);
  });
  upstream.on('error', () => res.writeHead(502).end()); req.pipe(upstream);
});
proxy.on('connect', (req, socket, head) => {
  const url = new URL(`http://${req.url}`);
  if (!allowed(url)) { denied(url.hostname); socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
  counts.forwarded++;
  const upstream = net.connect(Number(url.port), '127.0.0.1', () => {
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    upstream.write(head); upstream.pipe(socket); socket.pipe(upstream);
  });
  upstream.on('error', () => socket.destroy()); socket.on('error', () => upstream.destroy());
});
proxy.listen(port + 1, '127.0.0.1');
const base = baseConfig({ command: 'serve', mode: 'development' });
const vite = await createServer({
  ...base, configFile: false, cacheDir: `node_modules/.vite-sweep226-archive-${port}`,
  server: { ...base.server, host: '127.0.0.1', port, strictPort: true, proxy: {} },
});
await vite.listen();
const focusBase = focusConfig({ command: 'serve', mode: 'development' });
const focus = await createServer({ ...focusBase, configFile: false,
  cacheDir: `node_modules/.vite-sweep226-focus-${port}`,
  server: { ...focusBase.server, host: '127.0.0.1', port: port + 2, strictPort: true, proxy: {} },
});
await focus.listen();
const persist = () => fs.writeFileSync('test-results/sweep226-network.json', JSON.stringify(counts, null, 2));
fs.mkdirSync('test-results', { recursive: true });
const timer = setInterval(persist, 1000);
const stop = async () => { clearInterval(timer); persist(); proxy.close(); await Promise.all([vite.close(), focus.close()]); process.exit(0); };
process.once('SIGINT', stop); process.once('SIGTERM', stop);
