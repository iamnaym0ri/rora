import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve, relative } from 'node:path';
const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const here = fileURLToPath(new URL('.', import.meta.url));
const read = p => readFileSync(resolve(root, p));
const json = p => JSON.parse(read(p).toString('utf8').replace(/^\uFEFF/, ''));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const server = '1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318';
const evidence = 'docs/reports/platform-sweep-2026-10/android/evidence/round2-carry/';
const legal = json('shared/legal/release.json');
assert.equal(legal.activationAllowed, false);
for (const [path, expected] of Object.entries(legal.sourceBindings)) assert.equal(hash(read(path)), expected, path);
for (const project of ['rora-frontend', 'rora-landing', 'rora-waitlist']) assert.equal(json(project + '/vercel.json').git.deploymentEnabled, false);
const request = json('docs/reports/platform-sweep-2026-10/android/legal-binding-request.json');
assert.equal(request.mergedServer, server);
for (const [path, entry] of Object.entries(request.files)) {
  assert.equal(hash(read(path)), entry.required); assert.equal(entry.current, entry.required);
}
assert.equal(git('diff', '--name-only', server, '--', 'backend-logic', 'rora-admin-portal', 'shared'), '');
const inputs = json(evidence + 'input-hashes.json');
for (const [path, expected] of Object.entries(inputs.artifacts)) {
  const bytes = execFileSync('git', ['show', server + ':docs/reports/platform-sweep-2026-10/server/' + path], { cwd: root });
  assert.equal(hash(bytes), expected);
}
assert.equal(hash(read(evidence + 'parent-link-contract.json')), inputs.artifacts['contracts/parent-link-contract.json']);
assert.equal(json(evidence + 'parent-link-contract.json').version, 'parent-link-2026-10-30.5');
const locks = Object.fromEntries(['rora-frontend', 'backend-logic'].map(p => [p, hash(read(p + '/package-lock.json'))]));
assert.equal(locks['rora-frontend'], '2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e');
assert.equal(locks['backend-logic'], '9e8bda3121120e79fcabc8e48bbfc78d612f3430ef2715f87b9e4e640405ad95');
const browser = json(evidence + 'browser-results.json');
for (const result of Object.values(browser)) { assert.equal(result.external, 0); assert.equal(result.realApi, 0); assert.equal(result.pageErrors?.length || 0, 0); }
assert.equal(Object.values(browser).reduce((sum, r) => sum + r.checks, 0), 327);
const build = read(evidence + 'build.txt').toString('utf8');
for (const marker of ['9813/9813 passed', '2964 modules transformed', 'Private-data-plane bundle assertion passed']) assert.ok(build.includes(marker), marker);
const assets = {};
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else {
      const bytes = readFileSync(path);
      assets[relative(resolve(root, 'rora-frontend/dist'), path).replaceAll('\\', '/')] = hash(bytes);
      if (/\.(?:js|html)$/.test(path)) {
        const body = bytes.toString('utf8');
        for (const marker of ['fixtureControlsLoseAfterRecord', 'fixtureSettingsHook', 'platform-sweep-parent-link.html', 'sweep-minor-baseline']) assert.ok(!body.includes(marker), marker);
      }
    }
  }
}
walk(resolve(root, 'rora-frontend/dist'));
const productionPaths = git('ls-files', 'rora-frontend/src', 'rora-frontend/scripts', 'rora-frontend/public', 'rora-frontend/package.json', 'rora-frontend/package-lock.json', 'rora-frontend/vite.config.js', 'rora-frontend/index.html').split('\n').filter(Boolean).sort();
const productionInputSha256 = hash(productionPaths.map(path => path + '\0' + hash(read(path))).join('\n'));
const result = { status: 'pass', at: new Date().toISOString(), base: '15b80762752be54c081c35409858128dcd8b401b', server,
  reviewBase: '7f1d6b11372b9754d3654a72270c2ae6a95df90b', contract: 'parent-link-2026-10-30.5',
  bindings: Object.keys(legal.sourceBindings).length, cumulativeRequest: Object.keys(request.files).length, newBindingEdits: 0,
  locks, productionInputSha256, productionInputFiles: productionPaths.length, browser,
  ordinaryBuild: { prebuildIsolationFiles: 17, operationChecks: 18, freezeChecks: 9813, modules: 2964, privatePlaneFindings: 0,
    assets, assetManifestSha256: hash(JSON.stringify(assets)) },
  limits: ['No phone install or physical candidate proof', 'Server review #1405 changes-required for 012', 'No production or migration application', 'No owner acceptance'] };
writeFileSync(resolve(here, 'verification.json'), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ ...result, browser: undefined, ordinaryBuild: { ...result.ordinaryBuild, assets: undefined } }) + '\n');
