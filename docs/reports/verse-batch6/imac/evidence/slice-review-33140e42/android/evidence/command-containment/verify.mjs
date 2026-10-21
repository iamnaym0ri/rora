// Receipt audit only: no phone interaction or network request.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url));
const json = name => JSON.parse(readFileSync(dir + name, 'utf8'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args);
const source = 'a9e801abfb28cd62939abc6d25e8a25840777ab5';
const reviewed = '15ed3a31aa06bc039cf40b9653e7e8c34a19ccce';
const review = 'fd342d4a90eee30e8b8c5fe08f36662e18f9d721';
const checks = [];
function check(name, ok) { assert.ok(ok, name); checks.push(name); }
check('validated review report', hash(git('show', `${review}:docs/reports/verse-batch6/imac/slice-review-15ed3a31.md`)) === '2de967ef5773a8ebf0ef52854054640a169168092e6d65a757f7bab089da13bc');
check('validated independent review receipt', hash(git('show', `${review}:docs/reports/verse-batch6/imac/evidence/slice-review-15ed3a31/independent-verification.json`)) === '9ea0775a7899c7cd8d249363d604f39d787237eeecfa46e2c7ac3d2b6803d590');
const trees = {};
for (const path of ['rora-frontend', 'rora-frontend/src', 'rora-frontend/android', 'rora-frontend/ios', 'backend-logic', 'shared']) {
  trees[path] = git('rev-parse', `${source}:${path}`).toString().trim();
  check(`${path} publication equals build`, trees[path] === git('rev-parse', `HEAD:${path}`).toString().trim());
}
check('production delta is only Reader phone CSS', git('diff', '--name-only', reviewed, source, '--', 'rora-frontend/src', 'rora-frontend/android', 'rora-frontend/ios', 'backend-logic', 'shared').toString().trim() === 'rora-frontend/src/verse-reader-phone.css');
const expected = ['index', 'overview', 'insights', 'logs', 'resources', 'recipe', 'analytics', 'members', 'moderation', 'design', 'setup', 'diagnostics', 'identity-editor'];
const sweeps = [];
for (const palette of ['night', 'daylight']) for (const scale of [100, 200]) {
  const browser = json(`browser-${palette}-${scale}.json`);
  check(`${palette} ${scale} browser all pages`, JSON.stringify(browser.results.map(row => row.name)) === JSON.stringify(expected));
  check(`${palette} ${scale} browser no overflow`, browser.results.every(row => row.failures.length === 0));
  let boxes = 0;
  for (const page of expected) {
    const result = json(`${palette}-${scale}-${page}.json`);
    check(`${palette} ${scale} ${page} native inset bounds`, result.rows.length > 0 && result.failures.length === 0 && result.outer === 0);
    check(`${palette} ${scale} ${page} native screenshot`, readFileSync(dir + `${palette}-${scale}-${page}.png`).subarray(1, 4).toString() === 'PNG');
    boxes += result.rows.length;
  }
  const setup = json(`${palette}-${scale}-scale-${scale}.json`);
  check(`${palette} ${scale} actual text scaling`, setup.measuredPx === 16 * scale / 100 && setup.viewport.scale === 1 && !setup.systemSettingsChanged);
  const restored = json(`${palette}-${scale}-scale-restore.json`);
  check(`${palette} ${scale} fixture scale restored`, restored.measuredPx === 16 && restored.properties.every(([, value]) => value === ''));
  const resource = json(`${palette}-${scale}-resources.json`);
  check(`${palette} ${scale} resource contrast`, resource.resourceContrast.length > 0 && resource.resourceContrast.every(row => row.contrast >= 4.5));
  const recipe = json(`${palette}-${scale}-recipe.json`);
  const heading = recipe.rows.find(row => row.text === 'Publishing controls');
  check(`${palette} ${scale} heading preserves both insets`, !!heading && heading.left >= heading.allowedLeft - 1 && heading.right <= heading.allowedRight + 1 && parseFloat(heading.size) === 14 * scale / 100);
  sweeps.push({ palette, scale, resourceContrastMin: Math.min(...resource.resourceContrast.map(row => row.contrast)), pages: expected.length, measuredBoxes: boxes, heading });
}
const ordinarySha = hash(readFileSync('output/b6-unit-b-ordinary.apk'));
const fixtureSha = hash(readFileSync('output/b6-unit-b-fixture.apk'));
const installedSha = hash(readFileSync('output/b6-containment-installed.apk'));
check('installed ordinary artifact matches', ordinarySha === installedSha);
const scan = json('artifact-scan.json');
check('ordinary signer preserved', readFileSync(dir + 'signer.txt', 'utf8').includes('2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'));
for (const logName of ['build-fixture.txt', 'build-ordinary.txt']) {
  const log = readFileSync(dir + logName, 'utf8');
  check(`${logName} mandatory checks and Gradle`, log.includes('17 files clean') && log.includes('18/18 checks passed') && log.includes('9568/9568 passed') && log.includes('BUILD SUCCESSFUL'));
}
check('ordinary bundle has no fixture', scan.apkSha256 === ordinarySha && scan.hostname === 'localhost' && scan.fixtureMarkers.length === 0);
const events = readFileSync(dir + 'phone-events.jsonl', 'utf8').trim().split('\n').map(line => JSON.parse(line));
check('four final native sweeps bind exact source/artifact', events.filter(row => row.evidence === 'source-binding' && row.source === source && row.fixtureSha256 === fixtureSha).length === 4);
const preserve = name => { const data = json(name); return { at: data.at, accountIds: data.accountIds, drafts: data.rows.filter(r => r.type === 'draft').length, actions: data.rows.filter(r => r.type !== 'draft').length, journalHash: data.journalHash }; };
const before = json('before.json');
for (const name of ['interim-preservation.json', 'pre-palette-preservation.json', 'after.json']) {
  const data = json(name);
  const compact = preserve(name);
  check(`${name} preserves account and all drafts`, JSON.stringify(data.accountIds) === '["30"]' && compact.drafts === 12 && compact.actions === 0 && data.journalHash === before.journalHash && JSON.stringify(data.rows) === JSON.stringify(before.rows));
  check(`${name} durable values preserved`, JSON.stringify(data.localStorage) === JSON.stringify(before.localStorage));
}
const ordinary = JSON.parse(json('ordinary-readback.json').value);
check('ordinary origin and scale cleanup', ordinary.origin === 'https://localhost' && !ordinary.fixture && ordinary.adjust === '' && ordinary.scale === null && ordinary.zoom === 1);
const final = json('final-status.json');
check('safe surface and cleanup', final.topActivity.includes('launcher') && !final.screen.keyboardShown && !final.lock && !final.forwards);
const files = readdirSync(dir).filter(name => name !== 'verification.json').sort().map(name => ({ name, sha256: hash(readFileSync(dir + name)) }));
const receipt = { source, reviewedSource: reviewed, reviewSource: review, trees, productDelta: ['rora-frontend/src/verse-reader-phone.css'], artifacts: { ordinarySha, fixtureSha, installedSha, signerSha256: '2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556' }, sweeps, checks: { passed: checks.length, names: checks }, preservation: { before: preserve('before.json'), interim: preserve('interim-preservation.json'), after: preserve('after.json') }, finalSurface: final.topActivity, fixtureLimit: 'Isolated CSS text-size-adjust on physical A16; populated/empty/unavailable fixture states, not every Command Panel operation or OS font-setting coverage.', priorPassesCarried: ['I6-SLICE-01', 'I6-SLICE-02', 'I6-SLICE-03', 'unchanged native keyboard and root/list return evidence'], independentDeltaReview: 'pending', ownerAccepted: false, files };
writeFileSync(dir + 'verification.json', JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ checks: checks.length, nativeSurfaces: sweeps.reduce((sum, row) => sum + row.pages, 0), measuredBoxes: sweeps.reduce((sum, row) => sum + row.measuredBoxes, 0), files: files.length, source, artifacts: receipt.artifacts }) + '\n');
