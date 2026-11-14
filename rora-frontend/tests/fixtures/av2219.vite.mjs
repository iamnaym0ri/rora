import base from '../../vite.config.js';
// Release 2.2.19 laptop fixture (tests/fixtures/av2219.jsx): serve-only, local, no proxy.
export default env => {
  if (env.command !== 'serve') throw Error('av2219 fixture is serve-only');
  const config = base(env);
  return { ...config, server: { ...config.server, host: '127.0.0.1', port: 5229, strictPort: true, proxy: {} } };
};
