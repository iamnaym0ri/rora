import base from '../../vite.config.js';
import { execFileSync } from 'node:child_process';
export default env => {
  if (env.command !== 'serve') throw Error('Minor settings fixture is serve-only');
  const config = base(env);
  return { ...config, plugins: [...config.plugins, {
    name: 'exact-minor-settings-baseline', enforce: 'pre',
    load(id) {
      if (!id.endsWith('?sweep-minor-baseline')) return;
      const path = id.replaceAll('\\', '/').split('/rora-frontend/')[1].split('?')[0];
      if (!['src/main/settings/hooks/useMainSettings.js', 'src/main/verseSettings/hooks/useVerseRootSettings.js'].includes(path)) throw Error('Unapproved baseline fixture');
      return execFileSync('git', ['show', `86e0e009c5146044f3880556efdd11f15138ebb7:rora-frontend/${path}`], { encoding: 'utf8' });
    },
  }], server: { ...config.server, host: '127.0.0.1', port: 4242, strictPort: true, proxy: {} } };
};
