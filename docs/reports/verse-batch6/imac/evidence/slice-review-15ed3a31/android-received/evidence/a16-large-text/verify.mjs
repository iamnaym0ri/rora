// Read-only evidence validation; run from the repository root. No device access.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url));
const read = name => JSON.parse(readFileSync(dir + name, 'utf8'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args);
const product = 'de6ddf4ac4fc68603678289a747a4f399f29a4e8';
const review = '66fa593f9f8c7335181ec927c642ec937bfc265d';
const prior = JSON.parse(readFileSync(dir + '../long-visit/verification.json', 'utf8'));
const checks = [];
const check = (name, condition) => { assert.ok(condition, name); checks.push(name); };
check('review artifact matches validated input', hash(git('show', `${review}:docs/reports/verse-batch6/imac/slice-review-de6ddf4a.md`)) === '4da2deb783bb774c8b411d0a95659e1ff7d2c63384be6c312a76dfff5ed840dc');
for (const [path, tree] of Object.entries(prior.trees)) {
  check(`${path} product tree equals build`, git('rev-parse', `${product}:${path}`).toString().trim() === tree);
  check(`${path} HEAD tree unchanged`, git('rev-parse', `HEAD:${path}`).toString().trim() === tree);
}
check('working product files unchanged', git('diff', product, '--', '.', ':!docs').toString().trim() === '');
const artifactPaths = {
  ordinary: 'output/b6-unit-b-ordinary.apk',
  fixture: 'output/b6-unit-b-fixture.apk',
  installed: 'output/b6-large-text-installed.apk',
};
const artifacts = Object.fromEntries(Object.entries(artifactPaths).map(([name, path]) => [name, { path, sha256: hash(readFileSync(path)) }]));
check('ordinary APK unchanged', artifacts.ordinary.sha256 === prior.artifacts.ordinary);
check('fixture APK unchanged', artifacts.fixture.sha256 === prior.artifacts.fixture);
check('pulled installed APK equals ordinary', artifacts.installed.sha256 === artifacts.ordinary.sha256);

const before = read('before.json');
const after = read('after.json');
const preservation = snapshot => ({ at: snapshot.at, accountIds: snapshot.accountIds, drafts: snapshot.rows.filter(r => r.type === 'draft').length, actions: snapshot.rows.filter(r => r.type !== 'draft').length, journalHash: snapshot.journalHash });
check('account 30 before and after', JSON.stringify(before.accountIds) === '["30"]' && JSON.stringify(after.accountIds) === '["30"]');
check('12 drafts and zero actions before and after', [before, after].every(s => preservation(s).drafts === 12 && preservation(s).actions === 0));
check('journal and all row hashes preserved', before.journalHash === after.journalHash && JSON.stringify(before.rows) === JSON.stringify(after.rows));
check('durable local storage preserved', JSON.stringify(before.localStorage) === JSON.stringify(after.localStorage));

const results = [];
for (const palette of ['daylight', 'night']) {
  for (const scale of [100, 200]) {
    const setup = read(`${palette}-scale-${scale}.json`);
    check(`${palette} ${scale}% measured text probe`, setup.measuredPx === 16 * scale / 100 && setup.computedFont === `${16 * scale / 100}px`);
    check(`${palette} ${scale}% viewport unchanged`, setup.viewport.width === 384 && setup.viewport.height === 832 && setup.viewport.scale === 1 && setup.systemSettingsChanged === false);
    const child = read(`${palette}-content-${scale}.json`);
    const editor = read(`${palette}-editor-${scale}-keyboard.json`);
    for (const [name, metric] of [['child', child], ['editor', editor]]) {
      check(`${palette} ${scale}% ${name} contrast`, metric.minContrast >= 4.5);
      check(`${palette} ${scale}% ${name} outer scroll and zoom`, metric.outer === 0 && metric.viewportTop === 0 && metric.viewportScale === 1);
      check(`${palette} ${scale}% ${name} measured scale marker`, metric.adjust === `${scale}%` && Number(metric.scale || 1) === scale / 100);
    }
    check(`${palette} ${scale}% focused field above keyboard`, editor.active === 'INPUT' && editor.activeRect.bottom <= 474 && editor.activeRect.top >= 0 && editor.rootRect.bottom === 474);
    results.push({ palette, scale, childMinContrast: child.minContrast, editorMinContrast: editor.minContrast, fieldBottom: editor.activeRect.bottom, usableHeight: editor.rootRect.bottom, outer: editor.outer });
  }
  const normal = read(`${palette}-content-100.json`);
  const large = read(`${palette}-content-200.json`);
  check(`${palette} child title and body fonts double`, normal.roles.every(role => {
    const counterpart = large.roles.find(r => r.text === role.text);
    return counterpart && Math.abs(parseFloat(counterpart.fontSize) - 2 * parseFloat(role.fontSize)) < 0.01;
  }));
  const notice = read(`${palette}-editor-200-notice-top.json`);
  check(`${palette} 200% notice scroller at start`, notice.scrolls.find(s => s.class === 'rd-note-body')?.top === 0);
  check(`${palette} 200% notice palette and outer scroll`, notice.minContrast >= 4.5 && notice.outer === 0 && notice.viewportTop === 0);
}
const creamFrame = JSON.parse(read('daylight-editor-200-frame.json').value);
check('cream native visible-region supplement', creamFrame.visible === '474px' && creamFrame.keyboard === '358px' && creamFrame.dialog.bottom === 474);
const scaleRestored = read('scale-restored.json');
check('isolated scale restored', scaleRestored.measuredPx === 16 && scaleRestored.properties.every(([, value]) => value === ''));
const scaleReadback = JSON.parse(read('scale-restored-readback.json').value);
check('scale observer cleared', scaleReadback.adjust === '' && scaleReadback.scale === null && scaleReadback.zoom === 1 && scaleReadback.outer === 0);
const ordinary = JSON.parse(read('ordinary-readback.json').value);
check('ordinary app has no fixture or scale override', ordinary.origin === 'https://localhost' && ordinary.fixture === false && ordinary.adjust === '' && ordinary.scale === null && ordinary.viewport === 1 && ordinary.dialogs === 0);
const final = read('final-status.json');
check('safe launcher, keyboard hidden, no lock or forwards', final.topActivity.includes('launcher') && !final.screen.keyboardShown && final.lock === null && final.forwards === null);
const captures = readdirSync(dir).filter(name => name.endsWith('.png'));
check('normal and 200% child, notice and keyboard screenshots for both palettes', ['daylight', 'night'].every(palette => [
  `${palette}-content-100.png`, `${palette}-content-200-top.png`,
  `${palette}-content-200-identity${palette === 'daylight' ? '-reached' : ''}.png`,
  `${palette}-editor-100-notice.png`, `${palette}-editor-100-keyboard.png`,
  `${palette}-editor-200-notice-top.png`, `${palette}-editor-200-keyboard.png`,
].every(name => captures.includes(name))));

// Text files are normalized to the repository's LF policy before this receipt.
const files = readdirSync(dir).filter(name => name !== 'verification.json').sort().map(name => ({ name, sha256: hash(readFileSync(dir + name)) }));
const receipt = {
  generatedAt: new Date().toISOString(), requirementIds: ['B6-1.16', 'B6-1.24'], finding: 'I6-SLICE-03',
  productSource: product, executableBuild: prior.buildCommit, trees: prior.trees,
  reviewSource: review, productChanged: false, artifacts,
  carriedSignerSha256: prior.signerSha256, carriedOrdinaryArtifactScan: prior.artifactScan,
  preservation: { before: preservation(before), after: preservation(after), rowsEqual: true, durableStorageEqual: true, cookieHashEqualityClaimed: false },
  device: { model: final.model, serial: final.serial, android: final.android, viewport: { width: 384, height: 832, dpr: 2.8125 }, finalSurface: final.topActivity, lock: final.lock, forwards: final.forwards },
  method: 'Physical A16 native taps/swipes/keyboard with isolated fixture CSS text-size-adjust 100%/200%; 16px probe measured 16px/32px; page zoom 1; no system settings changed.',
  results, checks: { passed: checks.length, names: checks }, captureCount: captures.length, files,
  carriedTests: prior.tests,
  limitations: ['Isolated text scaling, not Android system font-setting coverage.', 'No fresh iPhone run: unchanged product proof and scoped iPhone 200% evidence carried from review 66fa593f.', 'Independent acceptance of I6-SLICE-03 remains pending.', 'No new operation, lifecycle, full Command Panel, other layout, or owner acceptance claim.'],
  ownerAccepted: false,
};
writeFileSync(dir + 'verification.json', JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ passed: checks.length, captures: captures.length, files: files.length, results }) + '\n');
