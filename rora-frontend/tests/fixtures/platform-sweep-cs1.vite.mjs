import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('CS-1 fixture is serve-only');
  return { ...base(env), cacheDir: 'node_modules/.vite-sweep-cs1',
    server: { host: '127.0.0.1', port: 4251, strictPort: true, proxy: {} } };
};
