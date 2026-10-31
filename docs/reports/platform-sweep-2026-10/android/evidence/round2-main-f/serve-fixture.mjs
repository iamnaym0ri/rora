import { createServer } from '../../../../../../rora-frontend/node_modules/vite/dist/node/index.js';
import { fileURLToPath } from 'node:url';
const root = new URL('../../../../../../rora-frontend/', import.meta.url);
const server = await createServer({ root: fileURLToPath(root),
  configFile: fileURLToPath(new URL('vite.config.js', root)),
  server: { host: '127.0.0.1', port: 4195, strictPort: true },
  plugins: [{ name: 'isolated-main-f', enforce: 'pre', configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (/^\/(rora|api|verses)(\/|$)/.test(req.url)) {
        res.statusCode = 404; res.setHeader('Content-Type', 'application/json'); res.end('{}'); return;
      }
      next();
    });
  } }],
});
await server.listen();
process.stdout.write('Isolated Main F fixture: http://127.0.0.1:4195; API proxy blocked.\n');
const close = async () => { await server.close(); process.exit(0); };
process.on('SIGINT', close); process.on('SIGTERM', close);
