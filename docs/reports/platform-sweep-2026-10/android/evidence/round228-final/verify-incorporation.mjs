import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { assertLegalArtifactIntegrity } from '../../../../../../shared/legal/releaseGuard.mjs';
const server = '1d87fca820350e6139d3f0ea96f25d1ffcab1e48';
const before = 'e76f4696a30adc56173ca382cba89ae12d34dee7';
const client = 'b18d4d5e005403c67dade7a522470d5b98f129bf';
const merged = 'ef83b7cad45c6f2c4220c6bd21aa9478545f00d6';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }).trim();
const blob = (ref, path) => execFileSync('git', ['show', `${ref}:${path}`]);
const json = (ref, path) => JSON.parse(blob(ref, path));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const root = 'docs/reports/platform-sweep-2026-10/android/';
const request = JSON.parse(readFileSync(`${root}legal-binding-request.json`, 'utf8'));
const release = json(server, 'shared/legal/release.json');
const expected = json(before, 'shared/legal/release.json');
const bindings = [];
for (const [path, entry] of Object.entries(request.files)) {
  assert.equal(expected.sourceBindings[path], entry.current);
  assert.equal(release.sourceBindings[path], entry.required);
  assert.equal(sha256(blob(client, path)), entry.required);
  expected.sourceBindings[path] = entry.required;
  bindings.push({ path, sha256: entry.required });
}
assert.deepEqual(release, expected);
const frozenPath = 'backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json';
const oldFreeze = json(before, frozenPath), newFreeze = json(server, frozenPath);
assert.deepEqual(oldFreeze.arms[102].intents, ['OPEN_POST_FOCUS', 'OPEN_POST']);
assert.equal(oldFreeze.arms[102].bodyHash, '02185f8b2b5de6f1');
oldFreeze.arms[102].bodyHash = 'edc55d0d6ccadd04';
assert.deepEqual(newFreeze, oldFreeze);
assert.equal(git('diff', '--name-only', client, merged, '--', 'rora-frontend'), '');
assert.equal(git('diff', '--name-only', server, merged, '--', 'backend-logic', 'rora-admin-portal', 'embed-worker', 'shared'), '');
git('merge-base', '--is-ancestor', server, merged);
const checked = assertLegalArtifactIntegrity({ verifySources: true });
assert.equal(checked.activationAllowed, false);
assert.equal(JSON.parse(readFileSync('rora-frontend/vercel.json', 'utf8')).git.deploymentEnabled, false);
const lockCoverage = [];
for (const dir of ['rora-frontend', 'backend-logic']) {
  const lock = JSON.parse(readFileSync(`${dir}/package-lock.json`, 'utf8'));
  const installed = JSON.parse(readFileSync(`${dir}/node_modules/.package-lock.json`, 'utf8'));
  let packages = 0;
  for (const [path, pkg] of Object.entries(installed.packages)) {
    assert.equal(pkg.version, lock.packages[path]?.version, `${dir}/${path} installed version`);
    packages++;
  }
  const manifest = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'));
  for (const name of Object.keys({ ...manifest.dependencies, ...manifest.devDependencies })) {
    assert.ok(installed.packages[`node_modules/${name}`], `${dir} direct dependency ${name}`);
  }
  assert.equal(git('diff', '--name-only', '1813399ec330a78223034c69073ac228effcea32', merged, '--', `${dir}/package-lock.json`), '');
  lockCoverage.push({ directory: dir, installedPackages: packages, sha256: sha256(readFileSync(`${dir}/package-lock.json`)), method: 'all installed lock package versions match exact unchanged lock; all direct dependencies present; prior release npm ci dependencies reused' });
}
const result = { server, before, client, merged, bindings, frozen: { path: frozenPath, pointer: '/arms/102/bodyHash', value: newFreeze.arms[102].bodyHash }, legalBindings: Object.keys(checked.sourceBindings).length, activationAllowed: false, deploymentEnabled: false, productClientUnchanged: true, serverTerritoryEqualsInput: true, lockCoverage, independentBackendReview: '#2316 on e76f4696; fold compared exactly here', installed: false };
writeFileSync(`${root}evidence/round228-final/incorporation.json`, JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify(result) + '\n');
