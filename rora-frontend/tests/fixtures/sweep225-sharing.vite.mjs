import { execFileSync } from 'node:child_process';
import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Share fixture is serve-only');
  const config = base(env);
  return { ...config, plugins: [...config.plugins, {
    name: 'share-exact-base', enforce: 'pre', load(id) {
      if (!id.endsWith('?sweepShareBase')) return null;
      const path = id.split('?')[0].replaceAll('\\', '/').split('/rora-frontend/')[1];
      return execFileSync('git', ['show', `673cd4aabc60501b5607b3586652e1e233831a74:rora-frontend/${path}`], { encoding: 'utf8' });
    },
  }], server: { ...config.server, host: '127.0.0.1', port: 5223, strictPort: true, proxy: {} } };
};
