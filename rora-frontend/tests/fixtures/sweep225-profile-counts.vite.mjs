import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Profile count fixture is serve-only');
  const config = base(env);
  return { ...config, plugins: [...config.plugins, {
    name: 'local-profile-counts-enabled', enforce: 'pre',
    transform(code, id) {
      if (id.replaceAll('\\', '/').endsWith('/src/main/feed/postCounts.js')) {
        return code.replace("enabled: false, contract: 'walkthrough-2026-11-04.4'", "enabled: true, contract: 'walkthrough-2026-11-04.4'");
      }
    },
  }], server: { ...config.server, host: '127.0.0.1', port: 5215, strictPort: true, proxy: {} } };
};
