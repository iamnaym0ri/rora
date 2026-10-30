import base from '../../vite.config.js';
import { execFileSync } from 'node:child_process';
export default env => {
  if (env.command !== 'serve') throw Error('Channel review fixture is serve-only');
  const config = base(env);
  return { ...config, plugins: [...config.plugins, {
    name: 'exact-hub-review-baseline', enforce: 'pre',
    load(id) {
      if (!id.endsWith('?sweep-hub-baseline')) return;
      const path = id.replaceAll('\\', '/').split('/rora-frontend/')[1].split('?')[0];
      if (!['reliableSendTransport.js', 'reliableSendController.js'].some(file => path === `src/blocks/features/channel-hub/runtime/send/${file}`)) throw Error('Unapproved baseline fixture');
      return execFileSync('git', ['show', `c668d287df2cc9547fbc1fefd22ae487b446fc44:rora-frontend/${path}`], { encoding: 'utf8' });
    },
  }], server: { ...config.server, host: '127.0.0.1', port: 4239, strictPort: true, proxy: {} } };
};
