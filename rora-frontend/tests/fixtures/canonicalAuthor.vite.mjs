import { fileURLToPath } from 'node:url';
import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Serve-only canonical author fixture');
  const config = base(env);
  return { ...config, optimizeDeps: { entries: ['tests/fixtures/canonical-author.html'] },
    server: { ...config.server, host: '127.0.0.1', port: 5252, strictPort: true, proxy: {} },
    plugins: [{ name: 'isolated-canonical-author', enforce: 'pre', resolveId(source) {
      if (/axios\.jsx$/.test(source)) return fileURLToPath(new URL('./canonicalAuthorHttp.mjs', import.meta.url));
    } }, ...config.plugins] };
};
