import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Serve-only focus parity fixture');
  const config = base(env);
  const baseline = env.mode === 'baseline';
  const landingBaseline = env.mode === 'landing-baseline';
  const round226Baseline = env.mode === 'round226-baseline';
  const root = fileURLToPath(new URL('../../..', import.meta.url));
  const baselineFiles = new Set(['rora-frontend/src/verseNav.jsx', 'rora-frontend/src/verse.css',
    'rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx']);
  return { ...config, optimizeDeps: { entries: ['tests/fixtures/focus-parity.html'] },
    server: { ...config.server, host: '127.0.0.1', port: round226Baseline ? 5257 : landingBaseline ? 5256 : baseline ? 5254 : 5253, strictPort: true, proxy: {} },
    plugins: [{ name: 'isolated-focus-parity', enforce: 'pre', resolveId(source) {
      if (/axios\.jsx$/.test(source)) return fileURLToPath(new URL('./focusParityHttp.mjs', import.meta.url));
    }, load(id) {
      const relative = path.relative(root, id.split('?')[0]).replaceAll('\\', '/');
      if (round226Baseline && ['rora-frontend/src/verseNav.jsx', 'rora-frontend/src/platform/useFocusLinkLanding.js'].includes(relative)) return execFileSync('git', ['show', `992c462c260bd11be6af0f95eaddaef9e974eea8:${relative}`], { cwd: root, encoding: 'utf8' });
      if (baseline && baselineFiles.has(relative)) return execFileSync('git', ['show', `0d67f0b2410219f02902ca128037e7b74542ea96:${relative}`], { cwd: root, encoding: 'utf8' });
      if (landingBaseline && relative === 'rora-frontend/src/verseNav.jsx') return execFileSync('git', ['show', `93affa392b63977cb40ae9b9610b5225f849607d:${relative}`], { cwd: root, encoding: 'utf8' });
      if (landingBaseline && relative === 'rora-frontend/src/platform/useFocusLinkLanding.js') return 'export default function useFocusLinkLanding() {}';
    }, configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.headers.accept?.includes('text/html') && /^\/(verse|landing)\//.test(req.url)) req.url = '/tests/fixtures/focus-parity.html';
        next();
      });
    } }, ...config.plugins] };
};
