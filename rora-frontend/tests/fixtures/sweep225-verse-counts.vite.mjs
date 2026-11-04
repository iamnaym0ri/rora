import { execFileSync } from 'node:child_process';
import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Verse count fixture is serve-only');
  const config = base(env);
  return { ...config, plugins: [...config.plugins, {
    name: 'local-verse-counts-enabled', enforce: 'pre',
    load(id) {
      if (id.endsWith('AestheticPhoneFeed.jsx?sweepCountsBase')) return execFileSync('git', ['show', '21ca37e9198fa6386af759a5e4bf9d29ef0a08ad:rora-frontend/src/verses/aestheticPhone/AestheticPhoneFeed.jsx'], { encoding: 'utf8' });
    },
    transform(code, id) {
      if (id.replaceAll('\\', '/').endsWith('/src/main/feed/postCounts.js')) {
        return code.replace("enabled: false, contract: 'walkthrough-2026-11-04.4'", "enabled: true, contract: 'walkthrough-2026-11-04.4'");
      }
    },
  }], server: { ...config.server, host: '127.0.0.1', port: 5217, strictPort: true, proxy: {} } };
};
