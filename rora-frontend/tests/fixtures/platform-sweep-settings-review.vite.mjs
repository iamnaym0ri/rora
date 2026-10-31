import base from '../../vite.config.js';
import { execFileSync } from 'node:child_process';
export default env => {
  if (env.command !== 'serve') throw Error('Settings review fixture is serve-only');
  const config = base(env);
  return { ...config, plugins: [...config.plugins, {
    name: 'exact-settings-baseline', enforce: 'pre',
    load(id) {
      if (!id.endsWith('?sweep-settings-baseline')) return;
      const path = id.replaceAll('\\', '/').split('/rora-frontend/')[1].split('?')[0];
      if (!['src/blocks/features/settingsBlock.jsx', 'src/verses/aestheticPhone/AestheticPhoneSettings.jsx'].includes(path)) throw Error('Unapproved baseline fixture');
      return execFileSync('git', ['show', `ee970269b8f140df86d0b6efb62648f63c3c2639:rora-frontend/${path}`], { encoding: 'utf8' });
    },
  }], server: { ...config.server, host: '127.0.0.1', port: 4237, strictPort: true, proxy: {} } };
};
