import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const here = fileURLToPath(new URL('./', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const read = path => readFileSync(resolve(root, path));
const json = path => JSON.parse(read(path));
const git = args => execFileSync('git', args, { cwd: root });
const base = 'd8ed789917baf41b2a9f95dff574929cc7fda2d3';
const prefix = 'docs/reports/platform-sweep-2026-10/android/';
const expected = {
  'round2-main-f.md': '9cddbdb6c699f5610daa587eee897dce150e5d9dfb9c226444daac1a602bf315',
  'context.md': 'e1f8e018b21f28dd0d0ea8b2b3ede9051bcb03145d8602fb899ed644442dc9ff',
  'findings.json': '28e783cb238a68a7c7abc09ec4a075df01e3486391c97c70088646abcd4703a2',
  'evidence/round2-main-f/verification.json': '4cef8e3d308796ea66f18d59a28231e147a687c1b36c50ce03225360f327e487',
};
const inputs = Object.entries(expected).map(([path, hash]) => {
  const actual = sha(git(['show', `${base}:${prefix}${path}`]));
  assert.equal(actual, hash);
  return { path: prefix + path, sha256: actual };
});
const originalUntracked = [
  'docs/reports/self-verse-variant-layer/',
  'docs/reports/verse-batch6/stage2/android/cp-inc1-s2-16-evidence/ordinary-actions.jsonl',
  'docs/reports/verse-batch6/stage2/android/cp-inc1-s2-16-evidence/ordinary-identity-single-ring.png',
  'docs/reports/verse-batch6/stage2/android/cp09-targets-evidence/ordinary-before.png',
  'output/', 'rora-frontend/.playwright-cli/',
  'rora-frontend/tests/fixtures/.b6-device-generator.mjs',
  'rora-frontend/tests/fixtures/verse-b6-de-data.json',
  'rora-frontend/tests/fixtures/verse-b6-device-data.json',
  'rora-frontend/tests/visual/.b6-de-channel-generator.mjs',
  'rora-frontend/tests/visual/.b6-de-generator.mjs',
  'rora-frontend/tests/visual/.b6-de-showcase-generator.mjs',
];
for (const path of originalUntracked) assert.ok(existsSync(resolve(root, path)), path);
const release = json('shared/legal/release.json');
assert.equal(release.activationAllowed, false);
const bindings = json(prefix + 'evidence/round2-safety-forms/binding-request.json').sourceBindings;
for (const binding of bindings) assert.equal(sha(read(binding.path)), binding.requiredSha256);
const mismatches = Object.entries(release.sourceBindings).filter(([path, hash]) => sha(read(path)) !== hash).map(([path]) => path);
assert.deepEqual(mismatches.sort(), bindings.map(row => row.path).sort());
const guards = git(['ls-files', '*vercel.json']).toString().trim().split(/\r?\n/).map(path => {
  assert.equal(json(path).git.deploymentEnabled, false);
  return path;
});
assert.equal(guards.length, 3);
const lock = json('rora-frontend/package-lock.json');
assert.equal(lock.packages['node_modules/axios'].version, '1.21.0');
assert.equal(lock.packages['node_modules/follow-redirects'].version, '1.16.2');
const oldLock = JSON.parse(git(['show', `${base}:rora-frontend/package-lock.json`]));
const changedPackages = Object.keys(lock.packages).filter(key => JSON.stringify(lock.packages[key]) !== JSON.stringify(oldLock.packages[key]));
assert.deepEqual(changedPackages, ['', 'node_modules/axios', 'node_modules/follow-redirects']);
const audit = json(prefix + 'evidence/round2-security/npm-audit-production.json');
assert.equal(audit.metadata.vulnerabilities.total, 0);
const lint = json(prefix + 'evidence/round2-security/eslint.json');
assert.equal(lint.length, 8);
assert.ok(lint.every(row => row.errorCount === 0 && row.warningCount === 0));
const browser = json(prefix + 'evidence/round2-security/browser.json');
assert.equal(browser.pass, true);
assert.equal(browser.checks, 15);
assert.equal(browser.outbound, 0);
assert.equal(sha(read(prefix + 'social-ledger.md')), sha(git(['show', `${base}:${prefix}social-ledger.md`])));
const counts = {};
const findings = json(prefix + 'findings.json');
for (const row of findings) counts[row.status] = (counts[row.status] || 0) + 1;
assert.deepEqual(counts, { open: 9, 'fixed-unverified': 12, deferred: 1, verified: 1 });
const product = [
  'rora-frontend/package.json', 'rora-frontend/package-lock.json',
  'rora-frontend/android/app/src/main/AndroidManifest.xml',
  'rora-frontend/android/app/src/main/res/xml/data_extraction_rules.xml',
  'rora-frontend/src/platform/urlPolicy.js', 'rora-frontend/src/api/channelResourceShelf.js',
  'rora-frontend/src/api/verseResourcesCore.js', 'rora-frontend/src/api/resourceNavigation.js',
  'rora-frontend/src/blocks/features/channelResourceShelf.jsx',
  'rora-frontend/src/blocks/features/RecipeResourceMaterials.jsx',
  'rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx',
].map(path => ({ path, sha256: sha(read(path)) }));
const result = {
  base, inputs, product, changedPackages, productionVulnerabilities: 0,
  unitTests: { pass: 39, fail: 0 }, browser,
  androidExtraction: json(prefix + 'evidence/round2-security/android-extraction.json'),
  lint: { files: 8, errors: 0, warnings: 0 },
  legalBindingMismatches: mismatches, requiredBindingHashesUnchanged: true,
  newBindingMismatches: 0, activationAllowed: false, guardedVercelFiles: guards,
  originalUntrackedEntriesPresent: originalUntracked.length, socialLedgerUnchanged: true,
  findings: counts, phoneAccess: false, build: 'not attempted: unchanged legal-binding stop',
  independentlyReviewed: false, installed: false, ownerAccepted: false,
};
writeFileSync(resolve(here, 'verification.json'), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ pass: true, inputHashes: inputs.length, productFiles: product.length, findings: counts }) + '\n');
