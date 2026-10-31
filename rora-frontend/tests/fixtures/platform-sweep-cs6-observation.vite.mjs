import { fileURLToPath } from 'node:url';
import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('CS-6 observation fixture is serve-only');
  const config = base(env);
  return { ...config, server: { ...config.server, host: '127.0.0.1', port: 4256, strictPort: true, proxy: {} },
    plugins: [{ name: 'no-call-sdk', enforce: 'pre', resolveId(source) {
      if (source === 'livekit-client') return fileURLToPath(new URL('./platform-sweep-call-sdk.mjs', import.meta.url));
    } }, ...config.plugins] };
};
