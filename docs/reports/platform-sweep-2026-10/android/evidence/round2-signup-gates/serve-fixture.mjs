import { createServer } from '../../../../../../rora-frontend/node_modules/vite/dist/node/index.js';
import { fileURLToPath } from 'node:url';
const root = new URL('../../../../../../rora-frontend/', import.meta.url);
const server = await createServer({ root: fileURLToPath(root), configFile: fileURLToPath(new URL('vite.config.js', root)),
  server: { host: '127.0.0.1', port: 4223, strictPort: true },
  plugins: [{ name: 'isolated-signup-gates', enforce: 'pre', configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (/^\/(rora|api|verses|uploads)(\/|$)/.test(req.url)) { res.statusCode = 404; res.end('{}'); return; }
      next();
    });
  } }],
});
await server.listen();
process.stdout.write('Isolated signup fixture: http://127.0.0.1:4223; API proxy blocked.\n');
const close = async () => { await server.close(); process.exit(0); };
process.on('SIGINT', close); process.on('SIGTERM', close);
