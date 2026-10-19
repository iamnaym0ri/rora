import original from './batch5-post-chrome.vite.mjs';
import { fileURLToPath } from 'node:url';
export default env => { const config = original(env); return { ...config, server: { ...config.server, fs: { allow: [fileURLToPath(new URL('../../', import.meta.url)), fileURLToPath(new URL('../../../embed-worker/proofs/fixtures/real-encoder', import.meta.url))] } } }; };
