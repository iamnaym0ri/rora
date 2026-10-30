import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Server incorporation fixture is serve-only');
  const config = base(env);
  return { ...config, server: { ...config.server, host: '127.0.0.1', port: 4230, strictPort: true, proxy: {} },
    plugins: [...config.plugins, { name: 'local-signin-route', configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (/^\/login(?:\?|$)/.test(req.url)) req.url = req.url.replace('/login', '/tests/fixtures/platform-sweep-signin-region.html');
        next();
      });
    } }] };
};
