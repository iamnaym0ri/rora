import base from './platform-sweep-minor-settings.vite.mjs';
export default env => ({ ...base(env), cacheDir: 'node_modules/.vite-round2-carry',
  server: { host: '127.0.0.1', port: 4250, strictPort: true, proxy: {} } });
