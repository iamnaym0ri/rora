import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Verse hold fixture is serve-only');
  const config = base(env);
  return { ...config, server: { ...config.server, host: '127.0.0.1', port: 4231, strictPort: true, proxy: {} } };
};
