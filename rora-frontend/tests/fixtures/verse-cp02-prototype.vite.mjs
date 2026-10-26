// Review-only entry. Never imported by build:mobile or an ordinary release.
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react(), {
    name: 'cp02-isolated-review',
    transformIndexHtml: { order: 'pre', handler: html => html.replace('/src/main.jsx', '/tests/fixtures/verse-cp02-prototype.jsx')
      .replace('width=device-width, initial-scale=1.0', 'width=device-width, initial-scale=1.0, viewport-fit=cover')
      .replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="connect-src \'self\' ws://127.0.0.1:4197; img-src \'self\' data: blob:; media-src \'none\';">') },
    load(id) {
      if (!id.endsWith('commandPanelControlSurface.jsx?cp02Before')) return;
      return execFileSync('git', ['show', '01b9bddb:rora-frontend/src/blocks/features/commandPanelControlSurface.jsx'], { encoding: 'utf8' });
    },
  }],
  resolve: { alias: { '@': path.resolve('src') } },
  server: { host: '127.0.0.1', port: 4197, strictPort: true },
});
