import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Call admission fixture is serve-only');
  const config = base(env);
  return { ...config, cacheDir: 'node_modules/.vite-call-admission', optimizeDeps: { ...config.optimizeDeps, entries: ['tests/fixtures/platform-sweep-call-admission.html'] }, server: { ...config.server, host: '127.0.0.1', port: 4246, strictPort: true, proxy: {} },
    plugins: [{ name: 'isolated-call-admission', enforce: 'pre',
      resolveId(source) {
        if (source === 'livekit-client') return fileURLToPath(new URL('./platform-sweep-call-sdk.mjs', import.meta.url));
      },
      load(id) {
        if (id.endsWith('/src/main/messages/MessagesSection.jsx?baseline=d7e03fbc')) {
          return execFileSync('git', ['show', 'd7e03fbcd0166f75f2a555b175230a2836c64a18:rora-frontend/src/main/messages/MessagesSection.jsx'], { encoding: 'utf8', maxBuffer: 1024 * 1024 });
        }
        if (id.endsWith('/src/main/messages/MessagesSection.jsx?baseline=adba6bd8')) {
          return execFileSync('git', ['show', 'adba6bd8f0c59c5aee04a06530ecf75f2cd66b6a:rora-frontend/src/main/messages/MessagesSection.jsx'], { encoding: 'utf8', maxBuffer: 1024 * 1024 });
        }
      },
    }, ...config.plugins] };
};
