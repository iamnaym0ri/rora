import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Settings keyboard fixture is serve-only');
  const config = base(env);
  return { ...config, cacheDir: 'node_modules/.vite-sweep-settings719',
    define: { ...config.define, 'import.meta.env.VITE_MOBILE_BUNDLED': JSON.stringify('1') },
    server: { host: '127.0.0.1', port: 4256, strictPort: true, proxy: {} } };
};
