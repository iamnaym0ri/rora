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
const start = '84c909907c2530748970ac73fb3196f7adcf9436', implementation = '8af021434f95bf36edcb499377c8a1e4af1a248e';
const inputs = {
  'server-6-upload-transport.md': '5196c44b7bee88ffe9066e3b431f5f631fd1bd88ec94b53386554d96e4388da9',
  'server-6-consumption.json': 'fdcc58746c7c7ff4a8763655659bb5a3b16fd5ab04508fd7e44bcabec52652cb',
};
for (const [file, hash] of Object.entries(inputs)) assert.equal(sha(git('show', `${start}:docs/reports/main-batch4/android/${file}`)), hash);
const changed = git('diff', '--name-only', start, implementation, '--', 'rora-frontend/src').toString().trim().split('\n'); assert.equal(changed.length, 6);
const sourceHashes = Object.fromEntries(changed.map(file => [file, sha(git('show', `${implementation}:${file}`))]));
for (const [file, hash] of Object.entries(sourceHashes)) assert.equal(sha(fs.readFileSync(path.join(root, file))), hash);
for (const dir of ['backend-logic', 'rora-frontend/android', 'rora-frontend/ios', 'shared', 'infra']) assert.equal(git('diff', start, implementation, '--', dir).length, 0, dir);
const read = file => fs.readFileSync(path.join(here, file), 'utf8');
const cli = file => { const text = read(file); assert(!text.includes('### Error')); return JSON.parse(text.match(/### Result\s*\n([^\n]+)/)[1]); };
const chromium = cli('unit-12-isolated.chromium.txt'), webkitReceipt = JSON.parse(read('unit-12-isolated.webkit.json'));
assert(webkitReceipt.results[0].pass); const webkit = webkitReceipt.results[0].result;
for (const result of [chromium, webkit]) {
  assert.equal(result.cases.length, 7); assert.deepEqual(result.errors, []); assert.deepEqual(result.external, []); assert.equal(result.documentScroll, 0);
  const tabs = result.cases[0];
  for (const tab of ['dm', 'look']) { assert.equal(tabs[`${tab}Before`].scroll, tabs[`${tab}After`].scroll); assert.equal(tabs[`${tab}Before`].key, tabs[`${tab}After`].key); }
  assert.equal(tabs.dmAfter.scroll, 620); assert.equal(tabs.lookAfter.scroll, 890); assert.equal(result.cases[1].laterUserScroll, 1320);
  assert.equal(result.cases[2].beforeOpen.key, result.cases[2].returned.key);
  assert.equal(result.cases[2].returned.key, result.cases[3].inserted.key);
  assert(Math.abs(result.cases[2].returned.offset - result.cases[3].inserted.offset) < 3);
  assert.deepEqual(result.cases[4].removedAnchor, { top: 0, max: 0 }); assert(result.cases[5].sessionResetAndOldCallbacks);
  assert.equal(result.cases[6].desktopAfter.scroll, result.cases[6].desktopBefore.scroll);
  assert(result.writes.every(row => row.path.endsWith('/presence/heartbeat') || row.path.endsWith('/read')));
}
assert(read('unit-12-before.chromium.txt').includes('tab positions lost'));
assert(JSON.parse(read('unit-12-before.webkit.json')).results[0].error.includes('tab positions lost'));
const regression = JSON.parse(read('unit-12-final.webkit.json')).results[1]; assert(regression.pass); assert.equal(regression.result.cases.length, 7); assert.deepEqual(regression.result.errors, []);
assert(/pass 45/.test(read('unit-12-tests.txt')) && /fail 0/.test(read('unit-12-tests.txt')));
const lint = JSON.parse(read('unit-12-lint-final.json')); assert.equal(lint.length, 6); assert(lint.every(row => !row.errorCount && !row.warningCount));
const legal = assertLegalArtifactIntegrity({ verifySources: true }); assert.equal(legal.activationAllowed, false);
const ids = text => [...text.matchAll(/^\| (B4-\S+) \|/gm)].map(m => m[1]);
const ledger = fs.readFileSync(path.join(root, 'docs/reports/main-batch4/ledger.md'), 'utf8'); assert.deepEqual(ids(ledger), ids(git('show', `${start}:docs/reports/main-batch4/ledger.md`).toString()));
const proxyAudit = JSON.parse(read('unit-12-proxy-audit.json')); assert.equal(proxyAudit.finalProxyEntries, 0); assert(read('prepare-list-position.mjs').includes('server:{...original(env).server,proxy:{}}'));
const captures = Object.fromEntries(['chromium', 'webkit'].map(engine => { const file = `unit-12-look.${engine}.png`, bytes = fs.readFileSync(path.join(here, file)); return [file, { sha256: sha(bytes), width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), kind: 'original synthetic desktop browser capture; inspected' }]; }));
const evidenceHashes = Object.fromEntries(fs.readdirSync(here).filter(file => file.startsWith('unit-12-') && !['unit-12-integrity.json', 'unit-12-list-position.md'].includes(file)).map(file => [file, sha(fs.readFileSync(path.join(here, file)))]));
const receipt = { start, implementation, inputMessage: '2438dabd-6dcc-43cd-a4bb-d15f56497514', task: 'android-continue', execution: 'android-mvbi3yi6-a9kml', inputs, sourceHashes, evidenceHashes,
  frontendTree: git('rev-parse', `${implementation}:rora-frontend`).toString().trim(), backendTree: git('rev-parse', `${implementation}:backend-logic`).toString().trim(), backendNativeSharedInfraUnchanged: true,
  proxyAudit, fixturePreparationSha256: sha(fs.readFileSync(path.join(here, 'prepare-list-position.mjs'))), chromium, webkit, regression: regression.result, captures, focusedTests: 45, lint: 'six files; zero errors/warnings', legalBindingsMatched: Object.keys(legal.sourceBindings).length, activationAllowed: false, ledgerIdsPreserved: ids(ledger).length,
  latestConsumedServer: '01c4f7f4a50853fb8a18b7d4c9849cc7d1e2f98e', latestConsumedIos: 'd3a0d724f4cd57ed95fe189487e43922aed11acb',
  limits: ['Desktop browser wheel and synthetic navigation; no native touch/keyboard/accessibility acceptance.', 'Different-conversation attachment/GIF/edit state remains partial.', 'Pre-existing unrelated Look Into group activeSelectedTarget presentation requires separate correction.', 'No build/install/phone/deploy or real social writes. Earlier localhost favicon proxy attempts have unproven downstream destination; final fixture proxies are disabled.'] };
fs.writeFileSync(path.join(here, 'unit-12-integrity.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ inputHashes: 2, runtimeFiles: 5, tests: 45, browsers: 2, bindings: receipt.legalBindingsMatched, ledgerIds: ids(ledger).length }) + '\n');
