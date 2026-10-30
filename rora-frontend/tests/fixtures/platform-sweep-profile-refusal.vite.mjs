import base from '../../vite.config.js';
import { execFileSync } from 'node:child_process';
export default env => {
  if (env.command !== 'serve') throw Error('Profile refusal fixture is serve-only');
  const config = base(env);
  return { ...config, plugins: [...config.plugins, {
    name: 'exact-profile-refusal-baseline', enforce: 'pre',
    load(id) {
      if (!id.endsWith('?sweep-profile-baseline')) return;
      const path = id.replaceAll('\\', '/').split('/rora-frontend/')[1].split('?')[0];
      if (!['src/blocks/features/reader/useReaderRuntime.js', 'src/blocks/features/channel-hub/profile/profileTransport.js'].includes(path)) throw Error('Unapproved baseline fixture');
      return execFileSync('git', ['show', `cfdefc74963acf7d563be86ab6864371f70b26ae:rora-frontend/${path}`], { encoding: 'utf8' });
    },
  }], server: { ...config.server, host: '127.0.0.1', port: 4238, strictPort: true, proxy: {} } };
};
