import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { assertLegalArtifactIntegrity } from '../../../../shared/legal/releaseGuard.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../../..');
const git = (...args) => execFileSync('git', args, { cwd: root });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const start = 'd6a0620db8a0ceaebd89b576164f0a55401887e3';
const implementation = '48e7fb0823449d734d51562baafd01ea0986fc7b';
const inputs = {
  'unit-10-look-into.md': 'cdd47bbf1bfe71004c6aa2400c87318a850f1164acaf08d62e09a0586c36fbb9',
  'unit-10-integrity.json': 'ca7d90b55329f4b14850f0b40a562be5af81fc3f7a8bca08aca2b217f9ffe119',
};
for (const [file, hash] of Object.entries(inputs)) assert.equal(sha(git('show', `${start}:docs/reports/main-batch4/android/${file}`)), hash, file);
const changed = git('diff', '--name-only', start, implementation, '--', 'rora-frontend/src').toString().trim().split('\n');
assert.equal(changed.length, 4);
const sourceHashes = Object.fromEntries(changed.map(file => [file, sha(git('show', `${implementation}:${file}`))]));
for (const [file, hash] of Object.entries(sourceHashes)) assert.equal(sha(fs.readFileSync(path.join(root, file))), hash, file);
for (const dir of ['backend-logic', 'rora-frontend/android', 'rora-frontend/ios', 'shared', 'infra']) assert.equal(git('diff', start, implementation, '--', dir).length, 0, dir);
const read = file => fs.readFileSync(path.join(here, file), 'utf8');
const cli = file => { const raw = read(file); assert(!raw.includes('### Error'), file); return JSON.parse(raw.match(/### Result\s*\r?\n([^\r\n]+)/)[1]); };
const wk = file => JSON.parse(read(file)).results.map(result => { assert.equal(result.pass, true, `${file}: ${result.error}`); return result.result; });
const chromium = { composer: cli('unit-11-settled.chromium.txt'), boundaries: cli('unit-11-boundaries-final.chromium.txt'), app: cli('unit-11-app-final.chromium.txt') };
const webkitHead = wk('unit-11-head.webkit.json');
const webkit = { composer: wk('unit-11-settled.webkit.json')[0], boundaries: webkitHead[0], app: webkitHead[1] };
for (const browser of [chromium, webkit]) {
  for (const result of Object.values(browser)) { assert.deepEqual(result.errors, []); assert.deepEqual(result.external, []); }
  assert.equal(browser.composer.cases.length, 6); assert.equal(browser.boundaries.cases.length, 3); assert.equal(browser.app.cases.length, 2);
  const posts = browser.composer.proof.requests.filter(row => row.method === 'post');
  assert.equal(posts.length, 1); assert.equal(posts[0].body.operationId, posts[0].operationId);
  assert(browser.composer.proof.requests.some(row => row.path.includes('/actions/main_comment/')));
  assert(browser.composer.proof.journal.some(row => row.key === 'draft:message:lookInto:reader:work:104' && row.value.text === 'Legacy outcome unknown'));
  assert.deepEqual(browser.boundaries.reads.filter(row => row.path.endsWith('/replies')).map(row => row.params.cursor), ['reply-A', 'reply-B', 'reply-B']);
  assert(browser.boundaries.cases[2].idleRefresh && browser.boundaries.cases[2].expandedPaginationPollGuard);
  assert.equal(browser.app.requests.filter(row => row.method === 'PATCH').length, 1);
  assert.equal(browser.app.requests.filter(row => row.method === 'POST').length, 0);
  assert(browser.app.requests.filter(row => row.path.endsWith('/discussion')).every(row => !row.query));
  assert.equal(browser.app.layout.scroll, 0); assert(browser.app.layout.preview.height < 200);
  assert(browser.app.layout.body.bottom <= browser.app.layout.composer.top + 1);
}
const regression = JSON.parse(read('unit-11-fifth.webkit.json')).results.at(-1);
assert(regression.pass); assert.equal(regression.result.cases.length, 7); assert.deepEqual(regression.result.errors, []);
assert(/pass 59/.test(read('unit-11-tests-final.txt'))); assert(/fail 0/.test(read('unit-11-tests-final.txt')));
const lint = JSON.parse(read('unit-11-lint-final.json')); assert.equal(lint.length, 3);
assert(lint.every(row => row.errorCount === 0 && row.warningCount === 0));
const captures = Object.fromEntries(['chromium', 'webkit'].map(engine => {
  const file = `unit-11-integrated.${engine}.png`, bytes = fs.readFileSync(path.join(here, file));
  return [file, { sha256: sha(bytes), width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), kind: 'unmodified synthetic full-app screenshot; inspected' }];
}));
const legal = assertLegalArtifactIntegrity({ verifySources: true }); assert.equal(legal.activationAllowed, false);
const ids = text => [...text.matchAll(/^\| (B4-\S+) \|/gm)].map(m => m[1]);
const ledger = fs.readFileSync(path.join(root, 'docs/reports/main-batch4/ledger.md'), 'utf8');
assert.deepEqual(ids(ledger), ids(git('show', `${start}:docs/reports/main-batch4/ledger.md`).toString()));
const evidenceHashes = Object.fromEntries(fs.readdirSync(here).filter(file => file.startsWith('unit-11-') && !['unit-11-integrity.json', 'unit-11-look-discussion.md'].includes(file)).map(file => [file, sha(fs.readFileSync(path.join(here, file)))]));
const receipt = {
  start, implementation, inputMessage: '7afd60cf-247d-4e75-af25-9247ddee3aca', inputs,
  task: 'android-continue', execution: 'android-mvb7as9k-i73f0', sourceHashes, evidenceHashes,
  frontendTree: git('rev-parse', `${implementation}:rora-frontend`).toString().trim(),
  backendTree: git('rev-parse', `${implementation}:backend-logic`).toString().trim(),
  backendNativeSharedInfraUnchanged: true, focusedTests: 59, lint: '0 errors, 0 warnings',
  legalBindingsMatched: Object.keys(legal.sourceBindings).length, activationAllowed: legal.activationAllowed,
  ledgerIdsPreserved: ids(ledger).length, chromium, webkit, regression: regression.result, captures,
  latestConsumedServer: '2739c3428e54a94cfb33c2b6cf9633c10a312d5f', latestConsumedIos: 'd3a0d724f4cd57ed95fe189487e43922aed11acb',
  limits: ['Desktop browser proof only; native keyboard/caret/selection/gestures/decode and owner acceptance open.',
    'Older unreceipted Look Into reply text is evidence, never automatically replayed or erased.',
    'Idle refresh pauses for expanded/paginated/mutating discussion; explicit refresh remains.',
    'Native work-comment report subject/persistence and Caser195/work1943 media remain pending contracts/repair.',
    'No build/install/phone/production/schema/environment/deploy or real social actions.'],
};
fs.writeFileSync(path.join(here, 'unit-11-integrity.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ inputs: 2, runtimeFiles: 3, tests: 59, browsers: 2, legalBindings: receipt.legalBindingsMatched, ledgerIds: receipt.ledgerIdsPreserved }) + '\n');
