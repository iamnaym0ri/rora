import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Serve-only entry fixture');
  const config = base(env);
  return { ...config, optimizeDeps: { entries: ['tests/fixtures/sweep225-entry.html'] },
    server: { ...config.server, host: '127.0.0.1', port: 5197, strictPort: true, proxy: {} } };
};
