import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { execFileSync } from 'node:child_process';
export default defineConfig({ plugins: [react(), { name: 'cp0607-isolated-fixture',
  enforce: 'pre',
  load(id) { if (id.endsWith('commandPanelResourcesSection.jsx?cp05Before')) return execFileSync('git', ['show', '3c2f9194:rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx'], { encoding: 'utf8' }); },
  transformIndexHtml: { order: 'pre', handler: html => html.replace('/src/main.jsx', '/tests/fixtures/verse-cp0607-round.jsx')
    .replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="connect-src 'self' ws://127.0.0.1:4197; img-src 'self' data: blob:; media-src 'none';">`) },
}], server: { host: '127.0.0.1', port: 4197, strictPort: true } });
