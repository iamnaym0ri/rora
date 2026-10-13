import original from '/Users/josh/Projects/rora-ios-feed1-c3e4/rora-frontend/vite.config.js';
export default (env) => {
 const config = original(env);
 return { ...config, envDir: new URL('./empty-env', import.meta.url).pathname, cacheDir: new URL('./vite-cache', import.meta.url).pathname,
  server: { ...config.server, fs: { allow: ['/Users/josh/Projects/rora-ios-feed1-c3e4/rora-frontend', new URL('.', import.meta.url).pathname] } }
 };
};
