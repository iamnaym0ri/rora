// Local static policy fixture, not an application build or a deploy emulator.
// Uses the exact committed Vercel header values; never proxies to a real service.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { buildGenericShareHtml } from '../../../backend-logic/shareArch/shareMetaHtml.js';
const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url)));
const security = Object.fromEntries(config.headers.find(row => row.source === '/(.*)').headers.map(row => [row.key, row.value]));
const shell = `<!doctype html><html><head><title>CSP fixture</title><link rel="stylesheet" href="/fixture.css"></head><body><h1>CSP fixture</h1><div id="react-style" style="color:rgb(12, 34, 56)">Inline style</div><a href="https://api.rorasocial.com/rora/main/auth/apple/start?intent=login">Mock OAuth</a><form action="https://unlisted.invalid/submit" method="post"><button>Blocked form</button></form><script type="module" src="/fixture.js"></script></body></html>`;
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1:4211').pathname;
  // Unprotected local attacker page tests both same- and cross-origin ancestors.
  if (path === '/attacker') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end('<!doctype html><title>Framing probe</title><iframe src="/login"></iframe><iframe src="http://localhost:4211/login"></iframe>');
  }
  const send = (body, type = 'text/html') => { res.writeHead(200, { ...security, 'Content-Type': type }); res.end(body); };
  if (path === '/s/fixture') return send(buildGenericShareHtml({ canonicalUrl: 'http://127.0.0.1:4211/s/post/999', origin: 'http://127.0.0.1:4211' }));
  if (path === '/share-card-redirect.js') return send(readFileSync(new URL('../../public/share-card-redirect.js', import.meta.url)), 'application/javascript');
  if (path === '/s/compatible' || path === '/s/untrusted') {
    const canonicalUrl = path === '/s/compatible' ? 'http://127.0.0.1:4211/s/post/999' : 'https://unlisted.invalid/s/post/999';
    const card = buildGenericShareHtml({ canonicalUrl, origin: 'http://127.0.0.1:4211' });
    // Proposed server integration only; the imported server renderer is not edited.
    return send(card.replace(/<script>[\s\S]*?<\/script>/, '<script defer src="/share-card-redirect.js"></script>'));
  }
  if (path === '/s/post/999' && new URL(req.url, 'http://127.0.0.1:4211').searchParams.get('rora_web') === '1') return send('<!doctype html><h1>Local share destination</h1>');
  if (path === '/form-only') return send('<!doctype html><title>Form policy probe</title><form action="https://unlisted.invalid/submit" method="post"><button>Blocked form</button></form><script src="/form-event.js"></script>');
  if (path === '/form-event.js') return send('window.formViolations=[];document.addEventListener("securitypolicyviolation",e=>window.formViolations.push(e.effectiveDirective))', 'application/javascript');
  if (path === '/fixture.js') return send(readFileSync(new URL('./platform-sweep-csp-probe.js', import.meta.url)), 'application/javascript');
  if (path === '/module.js') return send('export const ready=true;', 'application/javascript');
  if (path === '/worker.js') return send('postMessage("worker-ok")', 'application/javascript');
  if (path === '/fixture.css') return send('@font-face{font-family:Fixture;src:url(/font.woff2)} h1{font-family:Fixture} body{background:rgb(1, 2, 3)}', 'text/css');
  if (path === '/font.woff2') return send(readFileSync(new URL('../../public/fonts/spectral-latin-rnCu-xNNww_2s0amA9M8qtHEWfSFXQ.woff2', import.meta.url)), 'font/woff2');
  if (path.startsWith('/.well-known/') || path === '/apple-app-site-association') return send('{}', 'application/json');
  if (path === '/fixture-api') return send('{"ok":true}', 'application/json');
  if (path === '/fixture-events') return send('data: {"ok":true}\n\n', 'text/event-stream');
  if (path === '/wrong-type.js') return send('window.badMimeRan=true', 'text/plain');
  return send(shell);
});
server.listen(4211, '127.0.0.1', () => process.stdout.write('CSP fixture ready on 4211\n'));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
