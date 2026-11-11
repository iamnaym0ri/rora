// Builds the two phone-freeze targets of one rora-frontend tree into kept folders, exactly as
// rora-frontend/scripts/mobile/phoneFreeze.mjs builds them (same profiles, scrubbed env, no .env files,
// the app's start screen written into its index.html). For the 2.2.14 hash-normalised comparison only.
//   node freeze-build.mjs <rora-frontend dir> <out dir>   -> <out>/app, <out>/web-phone
import { mkdtempSync, readFileSync, rmSync, writeFileSync, cpSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [frontend, outRoot] = process.argv.slice(2, 4).map((p) => path.resolve(p));
// --no-minify: the same builds, unminified, only to make a source-level diff of the two trees readable.
const readable = process.argv.includes('--no-minify') ? { minify: false } : {};
const { build } = await import(pathToFileURL(path.join(frontend, 'node_modules/vite/dist/node/index.js')).href);
const { withStartScreen } = await import(pathToFileURL(path.join(frontend, 'scripts/mobile/startScreen.mjs')).href);
const APP_PROFILE = {
  RORA_RELEASE_CHANNEL: 'release', VITE_BACKEND_URL: 'https://api.rorasocial.com', VITE_MOBILE_SITE_ORIGIN: 'https://app.rorasocial.com',
  RORA_APP_ID: 'com.rorasocial.app', RORA_APP_NAME: 'Rora', RORA_LINK_HOST: 'app.rorasocial.com', RORA_APP_VERSION: '1.0.0', RORA_APP_BUILD: '2',
};
const WEB_PROFILE = { VITE_BACKEND_URL: 'https://api.rorasocial.com', VITE_API_BASE_URL: 'https://api.rorasocial.com' };

async function isolatedBuild(profile, inlineConfig) {
  const saved = { ...process.env };
  const emptyEnvDir = mkdtempSync(path.join(os.tmpdir(), 'rora-freeze-env-'));
  const cwd = process.cwd();
  try {
    for (const key of Object.keys(process.env)) if (/^(VITE_|RORA_)/.test(key)) delete process.env[key];
    Object.assign(process.env, profile);
    process.chdir(frontend);
    await build({ envDir: emptyEnvDir, logLevel: 'error', ...inlineConfig });
  } finally {
    process.chdir(cwd);
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
    rmSync(emptyEnvDir, { recursive: true, force: true });
  }
}

mkdirSync(outRoot, { recursive: true });
const appOut = path.join(frontend, 'dist-mobile');
await isolatedBuild(APP_PROFILE, { configFile: path.join(frontend, 'vite.mobile.config.mjs'), mode: 'native-trial', build: { ...readable } });
writeFileSync(path.join(appOut, 'index.html'), withStartScreen(readFileSync(path.join(appOut, 'index.html'), 'utf8')));
cpSync(appOut, path.join(outRoot, 'app'), { recursive: true });
rmSync(appOut, { recursive: true, force: true });
await isolatedBuild({ ...WEB_PROFILE, VITE_RORA_DESKTOP: '0' }, {
  configFile: path.join(frontend, 'vite.config.js'), mode: 'production', build: { outDir: path.join(outRoot, 'web-phone'), emptyOutDir: true, ...readable },
});
console.log(`built ${outRoot}`);
