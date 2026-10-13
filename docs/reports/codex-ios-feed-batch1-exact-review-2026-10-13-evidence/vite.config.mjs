import original from '/Users/josh/Projects/rora-ios-feed1-c6587/rora-frontend/vite.config.js';
export default (env) => ({ ...original(env), envDir: new URL('./empty-env', import.meta.url).pathname, cacheDir: new URL('./vite-cache', import.meta.url).pathname });
