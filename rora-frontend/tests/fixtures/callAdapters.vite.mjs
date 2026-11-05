import { fileURLToPath } from 'node:url';
import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Serve-only call adapter fixture');
  const config = base(env);
  return { ...config, optimizeDeps: { ...config.optimizeDeps, entries: ['tests/fixtures/call-adapters.html'] }, server: { ...config.server, host: '127.0.0.1', port: 5246, strictPort: true, proxy: {} },
    plugins: [{ name: 'isolated-call-adapters', enforce: 'pre', resolveId(source) {
      if (source === 'livekit-client') return fileURLToPath(new URL('./callAdaptersSdk.mjs', import.meta.url));
    } }, ...config.plugins] };
};
