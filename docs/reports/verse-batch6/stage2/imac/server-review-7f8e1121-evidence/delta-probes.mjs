// Pure source/fixture probes. Argument: isolated combined source root.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
const root = resolve(process.argv[2]);
const read = path => readFileSync(resolve(root, path), 'utf8');
const { buildDestinationBehaviour, __scanner } = await import(pathToFileURL(resolve(root, 'backend-logic/tests/commandPanelFreeze/destinations.mjs')));
let count = 0;
function check(label, fn) { fn(); count++; process.stdout.write(`PASS ${label}\n`); }
const execution = read('backend-logic/tests/commandPanelExecution.contract.mjs');
const predicateSource = execution.match(/const memberReviewStep = \(src\) => ([\s\S]*?);\n  const reviewed/)[1];
const predicate = vm.runInNewContext(`(src) => ${predicateSource}`);
const members = read('rora-frontend/src/blocks/features/commandPanelMembersSection.jsx');
check('real member task page meets the exact execution predicate', () => assert.equal(predicate(members), true));
const mutations = {
  'review button sends directly': members.replace("page === 'note' ? submit() : setConfirm(true)", 'submit()'),
  'a third send site': members + '\n<button onClick={submit}>Extra send</button>',
  'confirmation render loses its guard': members.replace('{confirm && <>', '{true && <>'),
  'member row skips action page': members.replace("setPage('action');", "setPage('member');"),
  'confirm button no longer submits': members.replace('onClick={submit}', 'onClick={other}'),
};
for (const [label, source] of Object.entries(mutations)) check(`execution rejects ${label}`, () => assert.equal(predicate(source), false));

const destinations = buildDestinationBehaviour();
check('split members retains the exact six real request templates', () => assert.deepEqual(destinations.embedded.members.http.direct, [
  { method: 'GET', url: '/verses/:x/audit/events' },
  { method: 'GET', url: '/verses/:x/members' },
  { method: 'GET', url: '/verses/:x/roles' },
  { method: 'POST', url: '/verses/:x/members/:x/moderate' },
  { method: 'POST', url: '/verses/:x/members/:x/notes' },
  { method: 'PUT', url: '/verses/:x/roles' },
]));
check('the parent panel does not absorb members role writes/confirmation', () => {
  assert.equal(destinations.sheets.commandPanel.http.direct.some(x => x.method === 'PUT' && x.url.endsWith('/roles')), false);
  assert.equal(destinations.sheets.commandPanel.confirmation.actions.includes('setRemoving'), false);
});
check('catch with a direct visible notice is seen without CommandTaskState', () => {
  assert.equal(__scanner.outcomeIn("try { work(); } catch (error) { setNotice('Could not save'); } return <p>{notice}</p>").inlineError, true);
});
check('success-only notice plus logged error is not classified as inline error', () => {
  assert.equal(__scanner.outcomeIn("try { work(); setNotice('Saved'); } catch (error) { logger.warn(error); } return <p>{notice}</p>").inlineError, false);
});
const phase4 = read('backend-logic/tests/commandPanelPhase4.contract.mjs');
const ownerOptIn = vm.runInNewContext(phase4.match(/assert\.match\(members, (\/\(\?:isOwner[\s\S]*?\/)\);/)[1]);
check('history opt-in rejects an unguarded true flag', () => {
  assert.equal(ownerOptIn.test("owner ? { include_historical: 'true' } : {}"), true);
  assert.equal(ownerOptIn.test("{ include_historical: 'true' }"), false);
});
const governance = await import(pathToFileURL(resolve(root, 'rora-frontend/src/commands/governanceContract.js')));
const authority = await import(pathToFileURL(resolve(root, 'rora-frontend/src/commands/verseAuthority.js')));
check('review and resolve are both required for custom-role report decisions', () => {
  const { MODERATION_REVIEW: review, MODERATION_RESOLVE: decide } = authority.VERSE_CAPABILITY;
  for (const [capabilities, allowed] of [[[review], false], [[decide], false], [[review, decide], true]]) {
    const actor = authority.resolveVerseActor({ viewerUserId: 7002, ownerUserId: 7001,
      membership: { role: 'member', status: 'active', metadata: { custom_role: 'staff' } },
      customRoles: [{ id: 'staff', label: 'Staff', capabilities }] });
    assert.equal(governance.canDecideReport(actor), allowed);
  }
});
check('final-report resource action excludes status/note rewrite', () => {
  assert.deepEqual(governance.reportChangePayload({ status: 'resolved' }, { status: 'resolved', note: 'fixture', resolutionAction: 'restore_target' }), { resolution_action: 'restore_target' });
});
process.stdout.write(`${count} pure delta probes passed. No UI/runtime writes, network, database or device.\n`);
