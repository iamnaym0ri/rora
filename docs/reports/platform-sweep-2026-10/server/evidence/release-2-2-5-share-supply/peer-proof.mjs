// Actual Android modules and scanners, read from exact Git blobs in memory.
// No client file writes, provider rewriting, network, database, or gate changes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks, syncBuiltinESMExports } from 'node:module';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const peer = 'fa7226224afa79bfcc6d51c3f66894523f210c11';
const base = '5956e8743a3dd8e6ca5ef3faf91a33bddc3275bc';
const contextPath = 'backend-logic/tests/commandPanelFreeze/contexts.mjs';
const useBase = process.argv.includes('--base-context');
const show = (ref, path) => execFileSync('git', ['show', `${ref}:${path}`], { cwd: root });
const request = JSON.parse(show(peer, 'docs/reports/platform-sweep-2026-10/android/share-capability-contract-request.json'));
for (const [path, hashes] of Object.entries(request.files)) {
  assert.equal(createHash('sha256').update(show(base, path)).digest('hex'), hashes.serverSourceSha256);
}
const prefix = resolve(root, 'rora-frontend/src') + '/';
const names = new Set(execFileSync('git', ['ls-tree', '-r', '--name-only', peer, '--', 'rora-frontend/src'], { cwd: root, encoding: 'utf8' }).trim().split('\n'));
const cache = new Map();
const read = fs.readFileSync, stat = fs.statSync;
const pathOf = p => p instanceof URL ? fileURLToPath(p) : typeof p === 'string' ? resolve(p) : '';
function blob(p) {
  const full = pathOf(p);
  if (useBase && full === resolve(root, contextPath)) return show(base, contextPath);
  if (!full.startsWith(prefix)) return null;
  const relative = full.slice(root.length);
  if (!names.has(relative)) throw Object.assign(new Error(`Missing peer fixture: ${relative}`), { code: 'ENOENT' });
  if (!cache.has(relative)) cache.set(relative, show(peer, relative));
  return cache.get(relative);
}
fs.readFileSync = (p, options) => {
  const bytes = blob(p);
  if (!bytes) return read(p, options);
  const encoding = typeof options === 'string' ? options : options?.encoding;
  return encoding ? bytes.toString(encoding) : Buffer.from(bytes);
};
fs.statSync = (p, options) => blob(p) ? { isFile: () => true } : stat(p, options);
syncBuiltinESMExports();
const hook = registerHooks({ load(url, context, nextLoad) {
  if (url.startsWith('file:')) {
    const bytes = blob(new URL(url));
    if (bytes) return { format: 'module', source: bytes.toString('utf8'), shortCircuit: true };
  }
  return nextLoad(url, context);
} });
try {
  // Existing assertions, supply checks and ownership controls are unchanged.
  await import('../../../../../../backend-logic/tests/commandPanelOperationsContract.mjs');
  const { buildContext, RECIPE_LAYOUT_PAIRS, generateMatrix } = await import('../../../../../../backend-logic/tests/commandPanelFreeze/contexts.mjs');
  const { getVerseCommands } = await import('../../../../../../rora-frontend/src/commands/commandRegistry.js');
  let cases = 0;
  for (const pair of RECIPE_LAYOUT_PAIRS.filter(p => ['reader', 'showcase_wall'].includes(p.recipeKey))) {
    for (const actor of [
      { role: { value: 'owner' }, ownership: 'owner' },
      { role: { value: 'owner' }, ownership: 'drifted' },
      { role: { value: 'mod' }, ownership: 'legacy' },
      { role: { value: 'member' }, ownership: 'legacy' },
    ]) {
      for (const permission of ['allowed', 'denied', 'missing', 'string', 'null']) {
        const context = buildContext({ ...pair, ...actor, lifecycle: 'active', designAuthority: 'absent', panelEnabled: true,
          sharePermission: ['string', 'null'].includes(permission) ? 'denied' : permission });
        if (permission === 'string') context.recipeState.capabilities.canShare = 'true';
        if (permission === 'null') context.recipeState.capabilities.canShare = null;
        const commands = getVerseCommands(context);
        const shares = commands.filter(c => ['reader:share-archive', 'showcase:share-wall'].includes(c.id));
        assert.equal(shares.length, permission === 'allowed' ? 1 : 0, `${pair.recipeKey}/${pair.layoutId}/${actor.ownership}/${actor.role.value}/${permission}`);
        if (permission === 'missing') assert.equal(Object.hasOwn(context.recipeState, 'capabilities'), false);
        if (permission === 'allowed') assert.equal(context.recipeState.capabilities.canShare, true);
        cases++;
      }
    }
  }
  assert.equal(cases, 120);
  assert.equal(generateMatrix({ full: true }).generated, 3024);
  process.stdout.write(`PASS ${cases} actual peer command cases: six layouts, four actors, allowed/denied/missing/string/null\n`);
  await import('../../../../../../backend-logic/tests/commandPanelFreeze.contract.mjs');
  process.stdout.write(`PASS exact Android ${peer}; ${cache.size} blobs read virtually; no client writes\n`);
} finally {
  hook.deregister(); fs.readFileSync = read; fs.statSync = stat; syncBuiltinESMExports();
}
