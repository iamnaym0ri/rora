import { createServer } from '../../../../../../rora-frontend/node_modules/vite/dist/node/index.js';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { renderPublicDocuments } from '../../../../../../rora-frontend/scripts/publicDocumentsPlugin.mjs';

const root = new URL('../../../../../../rora-frontend/', import.meta.url);
const template = await readFile(new URL('index.html', root), 'utf8');
const rendered = await renderPublicDocuments(root, template);
const byUrl = new Map(rendered.map(page => [page.url, page]));
await mkdir(new URL('../../../../../../output/playwright/platform-sweep-public/', import.meta.url), { recursive: true });
await writeFile(new URL('../../../../../../output/playwright/platform-sweep-public/rendered-summary.json', import.meta.url), JSON.stringify(rendered.map(({ url, fileName, html }) => ({ url, fileName, bytes: Buffer.byteLength(html) })), null, 2));
const server = await createServer({
  root: fileURLToPath(root),
  configFile: fileURLToPath(new URL('vite.config.js', root)),
  server: { host: '127.0.0.1', port: 4193, strictPort: true },
  plugins: [{ name: 'isolated-sweep-public-verification', enforce: 'pre', configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const url = new URL(req.url, 'http://127.0.0.1:4193');
      if (/^\/(rora|api|verses)(\/|$)/.test(url.pathname)) {
        res.setHeader('Content-Type', 'application/json');
        res.statusCode = url.pathname === '/rora/main/me' ? 401 : 200;
        res.end(JSON.stringify(url.pathname.includes('csrf') ? { csrfToken: 'local-fixture-only' } : {}));
        return;
      }
      const page = byUrl.get(`${url.pathname}${url.search}`) || byUrl.get(url.pathname);
      if (!page) return next();
      try {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(await server.transformIndexHtml(url.pathname, page.html));
      } catch (error) { next(error); }
    });
  } }],
});
await server.listen();
process.stdout.write('Isolated public-document fixture http://127.0.0.1:4193; all local API requests mocked; 21 rendered documents.\n');
const close = async () => { await server.close(); process.exit(0); };
process.on('SIGINT', close);
process.on('SIGTERM', close);
