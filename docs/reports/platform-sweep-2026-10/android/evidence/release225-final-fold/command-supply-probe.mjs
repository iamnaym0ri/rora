// Offline integration fixture: load ONE exact upstream context module into the
// unchanged local operations test and current client registry. Not an ordinary
// build, a guard override, a server merge, or a review verdict.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root = new URL('../../../../../../', import.meta.url);
const source = '83dcb9dc99fa000e42ba30e56edc3aaf6a3bf306';
const path = 'backend-logic/tests/commandPanelFreeze/contexts.mjs';
const url = new URL(path, root).href;
const bytes = execFileSync('git', ['show', `${source}:${path}`], { cwd: root });
const { readFileSync } = await import('node:fs');
const inputs = JSON.parse(readFileSync(new URL('./server-inputs.json', import.meta.url), 'utf8'));
assert.equal(createHash('sha256').update(bytes).digest('hex'), inputs.files[path]);
const hook = process.argv.includes('--local-base') ? null : registerHooks({
  load(target, context, next) {
    return target === url ? { format: 'module', source: bytes.toString('utf8'), shortCircuit: true } : next(target, context);
  },
});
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
  // Server capability fixture: this does not execute or certify server policy.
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
    context.rawPayload.verse.capabilities = { canCreateRooms: false };
    assert.equal(context.rawPayload.verse.capabilities.canCreateRooms, false);
    assert.equal(getVerseCommands(context).some(c => c.id === 'owner:create-room'), false, 'predefined Aesthetic refuses even for owner');
    roomCases++;
  }
  assert.equal(roomCases,69);
  process.stdout.write(`PASS ${roomCases} actual peer room command cases; independent owner gate, false-wins, Aesthetic refusal\n`);
  process.stdout.write('PASS only upstream context injected; current client; no files modified\n');
} finally { hook?.deregister(); }
