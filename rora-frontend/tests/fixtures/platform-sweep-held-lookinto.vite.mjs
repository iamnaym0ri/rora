import { execFileSync } from 'node:child_process';
import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Look Into fixture is serve-only');
  const config = base(env);
  return { ...config, server: { ...config.server, host: '127.0.0.1', port: 4241, strictPort: true, proxy: {} },
    plugins: [{ name: 'exact-lookinto-negative-control', enforce: 'pre', load(id) {
      if (id.endsWith('/src/main/messages/MessagesSection.jsx?baseline=3ad374fb')) {
        return execFileSync('git', ['show', '3ad374fb669708ae8f1e750fcd90496a526d03ac:rora-frontend/src/main/messages/MessagesSection.jsx'], { encoding: 'utf8', maxBuffer: 1024 * 1024 });
      }
    } }, ...config.plugins] };
};
