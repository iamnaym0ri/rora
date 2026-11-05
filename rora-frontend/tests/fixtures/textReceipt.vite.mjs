import { fileURLToPath } from 'node:url';
import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Serve-only text receipt fixture');
  const config = base(env);
  return { ...config, optimizeDeps: { ...config.optimizeDeps, entries: ['tests/fixtures/text-receipt.html'] },
    server: { ...config.server, host: '127.0.0.1', port: 5251, strictPort: true, proxy: {},
      fs: { allow: [fileURLToPath(new URL('../../../', import.meta.url))] } },
    plugins: [{ name: 'isolated-text-receipt', enforce: 'pre', resolveId(source) {
      if (/axios\.jsx$/.test(source)) return fileURLToPath(new URL('./textReceiptHttp.mjs', import.meta.url));
    } }, ...config.plugins] };
};
