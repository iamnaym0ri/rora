import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { readFileSync } from 'node:fs';

// Separate debug artifact. Never imported by ordinary/mobile/release configs.
export default defineConfig({
  root: 'tests/fixtures', publicDir: false, plugins: [react(), { name: 'preview-default-avatar', generateBundle() { this.emitFile({ type: 'asset', fileName: 'brand/default-avatar.png', source: readFileSync(path.resolve('public/brand/default-avatar.png')) }); } }],
  server: { host: '127.0.0.1', fs: { allow: [process.cwd()] } },
  build: {
    outDir: path.resolve('.cache/call-preview/public'), emptyOutDir: true,
    rollupOptions: { input: path.resolve('tests/fixtures/call-ui-preview.html') },
  },
});
