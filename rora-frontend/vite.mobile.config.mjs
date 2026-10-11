import { defineConfig, loadEnv, mergeConfig } from 'vite';
import { cp, mkdir, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import baseConfig from './vite.config.js';
import { resolveProfile } from './scripts/mobile/releaseProfile.mjs';

export default defineConfig(async context => {
  const env = { ...loadEnv('native-trial', process.cwd(), 'VITE_'), ...process.env };
  const config = resolveProfile(env, { allowPlaceholders: process.env.RORA_MOBILE_ALLOW_PLACEHOLDERS === '1' });
  const output = path.resolve('dist-mobile');
  return mergeConfig(baseConfig(context), {
    publicDir: false,
    define: {
      'import.meta.env.VITE_BACKEND_URL': JSON.stringify(config.apiOrigin),
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(config.apiOrigin),
      'import.meta.env.VITE_MOBILE_SITE_ORIGIN': JSON.stringify(config.siteOrigin),
      'import.meta.env.VITE_MOBILE_LINK_ORIGIN': JSON.stringify(`https://${config.linkHost}`),
      // The iOS build serves its document as capacitor://<link host> (see
      // ios/App/App/SceneDelegate.swift) so the API's cookies are first-party.
      'import.meta.env.VITE_MOBILE_IOS_HOST': JSON.stringify(config.linkHost),
      'import.meta.env.VITE_MOBILE_CONFIGURED': JSON.stringify(config.configured ? '1' : '0'),
      'import.meta.env.VITE_RORA_REALTIME': JSON.stringify('1'),
      // The installed-client header has read these two since Phase 4 and
      // nothing ever defined them, so every build so far has reported itself
      // as `undefined`. Compatibility and update-required decisions are made
      // from this value; an artifact that cannot say which build it is cannot
      // be told it is too old.
      'import.meta.env.VITE_MOBILE_APP_VERSION': JSON.stringify(String(config.version)),
      'import.meta.env.VITE_MOBILE_APP_BUILD': JSON.stringify(String(config.build)),
      // "This is the bundled app" and "this is the provisional trial" were one
      // flag until there was a second channel. They are different questions:
      // native share, attachment export, the OAuth browser, the back stack and
      // the installed-client header all belong to the first, and only the
      // trial's own affordances belong to the second. Keeping them merged
      // would have made a release build behave like the web one.
      'import.meta.env.VITE_MOBILE_BUNDLED': JSON.stringify('1'),
      'import.meta.env.VITE_MOBILE_TRIAL': JSON.stringify(config.channel === 'trial' ? '1' : '0'),
    },
    build: { outDir: output, emptyOutDir: true, sourcemap: false },
    plugins: [{
      name: 'rora-bundled-mobile-assets',
      transformIndexHtml(html) {
        return html.replace(
          'width=device-width, initial-scale=1.0',
          'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover',
        );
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
          // `.well-known` holds the website's app-link association files. They
          // mean nothing inside the app, and Android's packager drops dot
          // directories anyway, which the artifact check would report.
          if (entry === '_postponed_avatars' || entry === '.well-known') continue;
          await cp(path.join('public', entry), path.join(output, entry), { recursive: true });
        }
        const index = await stat(path.join(output, 'index.html'));
        if (!index.size) throw new Error('Native product entrypoint missing');
      },
    }],
  });
});
