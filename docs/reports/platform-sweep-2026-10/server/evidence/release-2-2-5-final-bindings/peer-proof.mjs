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
const peer = 'a0dd0cc8ff4a0adfb28c74e9a9ea418a0715f587';
const base = 'e26c7882ece38ed3053c9ed4651089c4c0982f7b';
const contextPath = 'backend-logic/tests/commandPanelFreeze/contexts.mjs';
const useBase = process.argv.includes('--base-context');
const show = (ref, path) => execFileSync('git', ['show', `${ref}:${path}`], { cwd: root });
const request = JSON.parse(show(peer, 'docs/reports/platform-sweep-2026-10/android/share-capability-contract-request.json'));
for (const [path, hashes] of Object.entries(request.files)) {
  assert.equal(createHash('sha256').update(show(request.serverSource, path)).digest('hex'), hashes.serverSourceSha256);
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
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') || specifier.startsWith('file:')) {
      const url = new URL(specifier, context.parentURL);
      if (url.protocol === 'file:' && fileURLToPath(url).startsWith(prefix) && names.has(fileURLToPath(url).slice(root.length))) {
        return { url: url.href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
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
  const { roomCreationCapabilities } = await import('../../../../../../backend-logic/verseArch/recipes/aestheticRoomPolicy.js');
  let roomCases = 0;
  for (const pair of RECIPE_LAYOUT_PAIRS.filter(p => p.recipeKey === 'channel_hub')) {
    for (const actor of [
      { role: { value: 'owner' }, ownership: 'owner' },
      { role: { value: 'owner' }, ownership: 'drifted' },
      { role: { value: 'mod' }, ownership: 'legacy' },
      { role: { value: 'member' }, ownership: 'legacy' },
    ]) {
      for (const permission of ['allowed', 'denied', 'missing', 'string', 'null']) {
        const context = buildContext({ ...pair, ...actor, lifecycle: 'active', designAuthority: 'absent', panelEnabled: true,
          roomPermission: ['string', 'null'].includes(permission) ? 'denied' : permission });
        if (permission === 'string') context.rawPayload.verse.capabilities.canCreateRooms = 'true';
        if (permission === 'null') context.rawPayload.verse.capabilities.canCreateRooms = null;
        const command = getVerseCommands(context).find(c => c.id === 'owner:create-room');
        assert.equal(!!command, permission === 'allowed', `${pair.layoutId}/${actor.ownership}/${actor.role.value}/${permission}`);
        if (permission === 'allowed') assert.equal(command.enabled, actor.role.value === 'owner');
        if (permission === 'missing') assert.equal(Object.hasOwn(context.rawPayload.verse, 'capabilities'), false);
        roomCases++;
      }
    }
    for (const [verseFlag, recipeFlag] of [[true,false],[false,true]]) {
      const context = buildContext({ ...pair, role:{value:'owner'}, ownership:'owner', lifecycle:'active', designAuthority:'absent', panelEnabled:true });
      context.rawPayload.verse.capabilities.canCreateRooms = verseFlag;
      context.recipeState.capabilities.canCreateRooms = recipeFlag;
      assert.equal(getVerseCommands(context).some(c => c.id === 'owner:create-room'), false, 'explicit false wins across projections');
      roomCases++;
    }
    const context = buildContext({ ...pair, role:{value:'owner'}, ownership:'owner', lifecycle:'active', designAuthority:'absent', panelEnabled:true });
    Object.assign(context.rawPayload.verse, { is_predefined:true, slug:'aesthetics', owner_user_id:7 });
    context.rawPayload.verse.capabilities = roomCreationCapabilities(context.rawPayload.verse, 7);
    assert.equal(context.rawPayload.verse.capabilities.canCreateRooms, false);
    assert.equal(getVerseCommands(context).some(c => c.id === 'owner:create-room'), false, 'predefined Aesthetic refuses even for owner');
    roomCases++;
  }
  assert.equal(roomCases,69);
  process.stdout.write(`PASS ${roomCases} actual peer room command cases; independent owner gate, false-wins, Aesthetic refusal\n`);
  if (process.argv.includes('--full-freeze')) {
    await import('../../../../../../backend-logic/tests/commandPanelFreeze.contract.mjs');
  }
  process.stdout.write(`PASS exact Android ${peer}; ${cache.size} blobs read virtually; no client writes\n`);
} finally {
  hook.deregister(); fs.readFileSync = read; fs.statSync = stat; syncBuiltinESMExports();
}
