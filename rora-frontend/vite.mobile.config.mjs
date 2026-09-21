import { defineConfig, loadEnv, mergeConfig } from 'vite';
import { cp, mkdir, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import baseConfig from './vite.config.js';
import { trialConfig } from './scripts/mobile/config.mjs';

export default defineConfig(async context => {
  const env = { ...loadEnv('native-trial', process.cwd(), 'VITE_'), ...process.env };
  const config = trialConfig(env, { allowPlaceholders: process.env.RORA_MOBILE_ALLOW_PLACEHOLDERS === '1' });
  const output = path.resolve('dist-mobile');
  return mergeConfig(baseConfig(context), {
    publicDir: false,
    define: {
      'import.meta.env.VITE_BACKEND_URL': JSON.stringify(config.apiOrigin),
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(config.apiOrigin),
      'import.meta.env.VITE_MOBILE_SITE_ORIGIN': JSON.stringify(config.siteOrigin),
      'import.meta.env.VITE_MOBILE_CONFIGURED': JSON.stringify(config.configured ? '1' : '0'),
      'import.meta.env.VITE_RORA_REALTIME': JSON.stringify('1'),
      'import.meta.env.VITE_MOBILE_TRIAL': JSON.stringify('1'),
    },
    build: { outDir: output, emptyOutDir: true, sourcemap: false },
    plugins: [{
      name: 'rora-bundled-mobile-assets',
      transformIndexHtml(html) {
        return html.replace('width=device-width, initial-scale=1.0', 'width=device-width, initial-scale=1.0, viewport-fit=cover');
      },
      async buildStart() {
        // Fail if this exclusion becomes a product dependency in a later commit.
        async function inspect(dir) {
          for (const entry of await readdir(dir, { withFileTypes: true })) {
            const file = path.join(dir, entry.name);
            if (entry.isDirectory()) await inspect(file);
            else if (/\.(jsx?|tsx?|css|json)$/.test(file) && (await readFile(file, 'utf8')).includes('_postponed_avatars')) {
              throw new Error(`Native asset exclusion needs review: ${file}`);
            }
          }
        }
        await inspect(path.resolve('src'));
      },
      async closeBundle() {
        await mkdir(output, { recursive: true });
        for (const entry of await readdir('public')) {
          if (entry === '_postponed_avatars') continue;
          await cp(path.join('public', entry), path.join(output, entry), { recursive: true });
        }
        const index = await stat(path.join(output, 'index.html'));
        if (!index.size) throw new Error('Native product entrypoint missing');
      },
    }],
  });
});
