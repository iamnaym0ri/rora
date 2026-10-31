// Executes the real Reader launcher and VerseNav handler, with closure-only
// doubles. This is runtime/authority evidence, not a physical gesture proof.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { sourceFunction } from './cpSourceHarness.mjs';
import { PANEL_TIER, VERSE_ROLE, resolvePanelTier, resolveVerseActor } from '../../src/commands/verseAuthority.js';
import { COMMAND_FOCUS, COMMAND_REASON, accepted, failed, unavailable } from '../../src/commands/commandResult.js';
import { isLegacyChannelHubDesignIntentRetired } from '../../src/main/utils/channelHubDesignAuthority.js';

const source = readFileSync(new URL('../../src/verseNav.jsx', import.meta.url), 'utf8');
const tree = ts.createSourceFile('verseNav.jsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
const nav = tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'VerseNav');
const declarations = nav.body.statements.filter(ts.isVariableStatement)
  .flatMap(node => [...node.declarationList.declarations]);
const declaration = name => {
  const matches = declarations.filter(node => node.name.getText(tree) === name);
  assert.equal(matches.length, 1, `one top-level VerseNav ${name}`);
  return matches[0].initializer;
};
function evaluate(expression, bindings) {
  const compiled = ts.transpileModule(`return (${expression});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
  }).outputText;
  return new Function(...Object.keys(bindings), compiled)(...Object.values(bindings));
}

const customRoles = [
  { id: 'reader_helper', label: 'Reader', capabilities: [] },
  { id: 'resource_helper', label: 'Librarian', capabilities: ['verse.resources.view', 'verse.resources.manage'] },
];
const actors = [
  ['member', { role: 'member', status: 'active' }, 1001, PANEL_TIER.MEMBER],
  ['visitor', null, 1001, PANEL_TIER.VISITOR],
  ['inactive moderator', { role: 'mod', status: 'left' }, 1001, PANEL_TIER.VISITOR],
  ['custom audience', { role: 'member', metadata: { custom_role: 'reader_helper' } }, 1001, PANEL_TIER.MEMBER],
  ['claimed owner disproven', { role: 'owner' }, 1001, PANEL_TIER.MEMBER],
  ['canonical owner', { role: 'member' }, 1002, PANEL_TIER.OPERATOR],
  ['unknown role is not an operator', { role: 'admin' }, 1001, PANEL_TIER.MEMBER],
  ['moderator', { role: 'mod' }, 1001, PANEL_TIER.OPERATOR],
  ['custom operator', { role: 'member', metadata: { custom_role: 'resource_helper' } }, 1001, PANEL_TIER.OPERATOR],
];
function harness(row, { enabled = false, mode = 'self-verse', unauthorized = false, loaded = true } = {}) {
  const [, membership, viewerUserId] = row;
  const bindings = {
    useMemo: callback => callback(), PANEL_TIER, VERSE_ROLE, resolvePanelTier, resolveVerseActor,
    subAccnt: { user_id: viewerUserId, membership }, currentUserRole: membership?.role ?? null,
    verse: { owner_user_id: 1002, governance: { roles: customRoles } },
    verseManifest: { runtime: { commandPanel: { enabled } } },
    canonicalVerseMode: mode, rawPayload: loaded ? {} : null, verseRouteUnauthorized: unauthorized,
  };
  bindings.verseActor = evaluate(declaration('verseActor').getText(tree), bindings);
  bindings.commandPanelDisabled = evaluate(declaration('commandPanelDisabled').getText(tree), bindings);
  const routeLock = evaluate(declaration('commandPanelRouteLockEnabled').getText(tree), bindings);
  const patches = [], routes = [], requests = [], embedded = [];
  const explicitVerseExitRef = { current: false }, routeStateRef = { current: { preserved: true } };
  const handler = sourceFunction('verseNav.jsx', 'handleIntent', {
    ...bindings, COMMAND_FOCUS, COMMAND_REASON, accepted, failed, unavailable,
    actorIsVerseOwner: bindings.verseActor.role === VERSE_ROLE.OWNER,
    isLegacyChannelHubDesignIntentRetired, recipeState: {},
    patchState: value => patches.push(value), setRouteState: value => patches.push(value),
    navigate: (...args) => routes.push(args), explicitVerseExitRef, routeStateRef,
    returnToDeepLinkOrigin: () => false, verseName: 'fixture-reader', resolvedVerseId: 9001,
    toast: { error() {} }, axios: { patch: (...args) => requests.push(args) },
  });
  return { handler, routeLock, patches, routes, requests, embedded, explicitVerseExitRef, routeStateRef, actor: bindings.verseActor };
}

// Run the actual onClick from the real phone header, not a fixture dispatcher.
const readerSource = readFileSync(new URL('../../src/blocks/features/reader/roots/ReaderPhoneLayout.jsx', import.meta.url), 'utf8');
const readerTree = ts.createSourceFile('ReaderPhoneLayout.jsx', readerSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
let launch;
function visit(node) {
  if (ts.isJsxOpeningElement(node) && node.tagName.getText(readerTree) === 'button') {
    const attrs = node.attributes.properties;
    if (attrs.some(attr => attr.name?.getText(readerTree) === 'data-role' && attr.initializer?.text === 'verse-command-launcher')) {
      launch = attrs.find(attr => attr.name?.getText(readerTree) === 'onClick').initializer.expression.getText(readerTree);
    }
  }
  ts.forEachChild(node, visit);
}
visit(readerTree);
assert.ok(launch, 'real Reader launcher found');

for (const row of actors) test(`${row[0]}: real launcher/help/Exit preserve tier under opt-out`, async () => {
  const h = harness(row), operator = row[3] === PANEL_TIER.OPERATOR;
  assert.equal(resolvePanelTier(h.actor), row[3]);
  const before = JSON.stringify(h.actor);
  const onClick = evaluate(launch, { verse: { emitIntent: h.handler } });
  const opened = await onClick();
  assert.equal(opened.state, operator ? 'unavailable' : 'accepted');
  if (operator) assert.equal(opened.reason, COMMAND_REASON.PANEL_DISABLED);
  else assert.equal(h.patches.at(-1).overlayOverride.props.sheet, 'commandPanel');
  assert.equal(h.routeLock, !operator);
  const help = await h.handler({ type: 'OPEN_COMMAND_HELP' });
  assert.equal(help.state, operator ? 'unavailable' : 'accepted');
  assert.equal(h.patches.length, operator ? 0 : 2);
  const embedded = await h.handler({ type: 'OPEN_COMMAND_PANEL', from: 'CommandPanelBlock', payload: { initialSection: 'about' }, onPanelNavigate: value => h.embedded.push(value) });
  assert.equal(embedded.state, operator ? 'unavailable' : 'accepted');
  assert.equal(h.embedded.length, operator ? 0 : 1);
  // Structural Exit never changes membership or posts a Leave operation.
  await h.handler({ type: 'EXIT_VERSE', from: 'CommandPanelBlock' });
  assert.equal(h.explicitVerseExitRef.current, true);
  assert.equal(h.routes.at(-1)[0], '/main/verses');
  assert.deepEqual(h.requests, []);
  assert.equal(JSON.stringify(h.actor), before);
});

for (const row of actors) test(`${row[0]}: enabled panel still opens and locks self-Verse`, async () => {
  const h = harness(row, { enabled: true });
  assert.equal((await h.handler({ type: 'OPEN_COMMAND_PANEL', from: 'ReaderFrame' })).state, 'accepted');
  assert.equal(h.routeLock, true);
});

test('route lock stays off for unauthorized, unloaded and predefined routes', () => {
  for (const options of [{ unauthorized: true }, { loaded: false }, { mode: 'predefined' }]) {
    assert.equal(harness(actors[0], options).routeLock, false);
  }
});
test('legacy audience Exit goes through its shell, while operator opt-out retains exit fallback', async () => {
  const member = harness(actors[0]);
  await member.handler({ type: 'EXIT_VERSE', from: 'LegacyFrame' });
  assert.equal(member.patches[0].overlayOverride.props.sheet, 'commandPanel');
  assert.equal(member.routes.length, 0);
  const owner = harness(actors[5]);
  await owner.handler({ type: 'EXIT_VERSE', from: 'LegacyFrame' });
  assert.equal(owner.routes.at(-1)[0], '/main/verses');
});
test('audience navigation cannot execute owner-only operations', async () => {
  const h = harness(actors[0]);
  const result = await h.handler({ type: 'RESET_DESIGN_TO_DEFAULT', from: 'CommandPanelBlock' });
  assert.equal(result.state, 'failed');
  assert.equal(result.reason, COMMAND_REASON.PERMISSION_DENIED);
  assert.deepEqual(h.requests, []);
});
test('dispatch callback observes tier/opt-out changes instead of retaining its old closure', () => {
  const deps = declaration('handleIntent').arguments[1].elements.map(node => node.getText(tree));
  assert.ok(deps.includes('commandPanelDisabled'));
});
