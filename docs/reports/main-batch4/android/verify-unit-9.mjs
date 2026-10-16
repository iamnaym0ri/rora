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
const start = '47bcb917265a0929b8c6f19334660222a9fb493b';
const implementation = 'f78ed1c1df50943bf9c74c44a289427ef3cc69ff';
const inputs = {
  'unit-8-comments-viewport.md': '4650358fba87498c14fba24bc8d0e2cd2250c33f5cf76be998a2c8de562b3032',
  'unit-8-integrity.json': '839e74d81edbaee1626c55900e5cf3c29cf72759c12a239f15b220210a33e4a8',
};
for (const [file, expected] of Object.entries(inputs)) assert.equal(sha(git('show', `${start}:docs/reports/main-batch4/android/${file}`)), expected, file);
const changed = git('diff', '--name-only', start, implementation, '--', 'rora-frontend/src').toString().trim().split('\n');
assert.equal(changed.length, 6); // five runtime files and the focused test
const sourceHashes = Object.fromEntries(changed.map(file => [file, sha(git('show', `${implementation}:${file}`))]));
for (const [file, hash] of Object.entries(sourceHashes)) assert.equal(sha(fs.readFileSync(path.join(root, file))), hash, file);
for (const dir of ['backend-logic', 'rora-frontend/android', 'rora-frontend/ios', 'shared']) assert.equal(git('diff', start, implementation, '--', dir).length, 0, dir);
const cliText = fs.readFileSync(path.join(here, 'unit-9-final.chromium.txt'), 'utf8');
assert(!cliText.includes('### Error'));
const chromium = JSON.parse(cliText.match(/### Result\s*\r?\n([^\r\n]+)/)[1]);
const wk = JSON.parse(fs.readFileSync(path.join(here, 'unit-9-final.webkit.json'), 'utf8')).results;
assert.equal(wk.length, 1); assert.equal(wk[0].pass, true);
const webkit = wk[0].result;
for (const result of [chromium, webkit]) {
  assert.equal(result.cases.length, 7);
  assert.deepEqual(result.errors, []); assert.deepEqual(result.external, []);
  assert(result.url.endsWith('/main/feed'));
  assert(result.fixtureWrites.every(row => /presence\/heartbeat|\/read$/.test(row.path)));
  const dm = result.cases.find(row => typeof row === 'object' && row.before);
  const look = result.cases.find(row => typeof row === 'object' && row.lookBefore != null);
  assert(Math.abs(dm.before.top - dm.after.top) < 4);
  assert(Math.abs(look.lookBefore - look.lookAfter) < 4);
}
const tests = fs.readFileSync(path.join(here, 'unit-9-tests.txt'), 'utf8');
assert(/(?:#|ℹ) pass 47/.test(tests)); assert(/(?:#|ℹ) fail 0/.test(tests));
const lint = fs.readFileSync(path.join(here, 'unit-9-lint.txt'), 'utf8');
assert(lint.includes('0 errors, 1 warning'));
const legal = assertLegalArtifactIntegrity({ verifySources: true }); assert.equal(legal.activationAllowed, false);
const ids = value => [...value.matchAll(/^\| (B4-\S+) \|/gm)].map(match => match[1]);
const ledger = fs.readFileSync(path.join(root, 'docs/reports/main-batch4/ledger.md'), 'utf8');
assert.deepEqual(ids(ledger), ids(git('show', `${start}:docs/reports/main-batch4/ledger.md`).toString()));
const receipt = {
  start, implementation, inputMessage: 'e58faca7-9c6e-44ed-8003-ebb10b6bfc9f', inputs,
  task: 'android-continue', execution: 'android-mvb4z85x-na2io', sourceHashes,
  frontendTree: git('rev-parse', `${implementation}:rora-frontend`).toString().trim(),
  backendTree: git('rev-parse', `${implementation}:backend-logic`).toString().trim(),
  backendNativeSharedUnchanged: true, focusedTests: 47, focusedLint: 'zero errors; one inherited MainContext Fast Refresh warning',
  legalBindingsMatched: Object.keys(legal.sourceBindings).length, activationAllowed: legal.activationAllowed,
  ledgerIdsPreserved: ids(ledger).length, chromium, webkit,
  latestConsumedServer: '2739c3428e54a94cfb33c2b6cf9633c10a312d5f', latestConsumedIos: 'c7f8c0083a92f913e429f1255f753ab01fb68b4d',
  limits: ['Desktop browsers with synthetic touch; no native gesture/selection proof or installed correction.', 'Different-conversation local attachment bytes still require re-pick; transient GIF/edit state clears. Native discussion reading state open.', 'Full-document Chromium reload timeout retained, cause unestablished; final probe starts with fresh-entry fallback and covers in-app routing.', 'No build, install, phone, production/deployment/environment/schema or real social action.'],
};
fs.writeFileSync(path.join(here, 'unit-9-integrity.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ inputs: 2, runtimeFiles: 5, focusedTests: 47, browsers: 2, legalBindings: receipt.legalBindingsMatched, ledgerIds: receipt.ledgerIdsPreserved }) + '\n');
