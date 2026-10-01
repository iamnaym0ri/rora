import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withStartScreen } from './startScreen.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const prepareOnly = process.argv.includes('--prepare-only');
// Default stays "refuse placeholders", which is what stops an unconfigured
// bundle being built by accident. `--prepare-only` allows them, and so does an
// inherited RORA_MOBILE_ALLOW_PLACEHOLDERS=1 — the release runner sets that
// deliberately when it is assembling the provisional trial artifact, and the
// profile it prints says `configured false` when it has.
const allowPlaceholders = prepareOnly || process.env.RORA_MOBILE_ALLOW_PLACEHOLDERS === '1';
const env = { ...process.env, RORA_MOBILE_ALLOW_PLACEHOLDERS: allowPlaceholders ? '1' : '0' };
function run(command, args, cwd = root) {
  // On Windows `npm` is `npm.cmd`, which Node will only start through a shell.
  // The arguments here are fixed strings, so the shell adds nothing to parse.
  const shell = process.platform === 'win32' && command === 'npm';
  const result = spawnSync(command, args, { cwd, env, stdio: 'inherit', shell });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
run('npm', ['--prefix', '../backend-logic', 'run', 'test:command-panel-phase2']);
run(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--config', 'vite.mobile.config.mjs', '--mode', 'native-trial']);
// The app's start screen goes into the app's index.html only; the website's
// index.html is never touched (startScreen.mjs).
const appIndex = path.join(root, 'dist-mobile', 'index.html');
writeFileSync(appIndex, withStartScreen(readFileSync(appIndex, 'utf8')));
// Reuse the unchanged exposure guard, which intentionally reads cwd/dist.
const guard = path.join(root, '.cache/mobile-bundle-guard');
mkdirSync(guard, { recursive: true });
rmSync(path.join(guard, 'dist'), { recursive: true, force: true });
symlinkSync(path.join(root, 'dist-mobile'), path.join(guard, 'dist'), 'junction');
run(process.execPath, [path.join(root, 'scripts/assertPrivateDataPlaneBundle.mjs')], guard);
