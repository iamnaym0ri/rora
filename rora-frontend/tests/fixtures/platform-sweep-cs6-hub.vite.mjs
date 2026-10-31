import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('CS-6 Hub fixture is serve-only');
  const config = base(env);
  return { ...config, server: { ...config.server, host: '127.0.0.1', port: 4241, strictPort: true, proxy: {} } };
};
