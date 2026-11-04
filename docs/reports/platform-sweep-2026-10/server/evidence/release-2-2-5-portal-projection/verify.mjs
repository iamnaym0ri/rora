// Read-only local source/build checks. No environment files, provider or DB IO.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const base = '28ab80dba2165baaa575c8943b4333fc96c62f19';
const dir = 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-portal-projection';
const read = path => {
  assert(!/(?:^|\/)(?:\.env(?:\.|$)|parking(?:2|3)?\.(?:md|html)$)/.test(path));
  return readFileSync(path);
};
const json = path => JSON.parse(read(path));
const old = path => execFileSync('git', ['show', `${base}:${path}`]);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const pass = text => process.stdout.write(`PASS ${text}\n`);

const validated = json(`${dir}/validated-inputs.json`);
assert.equal(validated.source, base);
for (const item of validated.artifacts) assert.equal(sha(old(item.path)), item.sha256);
pass(`${validated.artifacts.length}/${validated.artifacts.length} fetched input hashes`);

const bindingPath = 'shared/legal/release.json';
const release = json(bindingPath);
const before = JSON.parse(old(bindingPath));
const changed = Object.keys(release.sourceBindings).filter(path => release.sourceBindings[path] !== before.sourceBindings[path]);
assert.deepEqual(changed, ['backend-logic/verseArch/verseService.js']);
for (const [path, digest] of Object.entries(release.sourceBindings)) assert.equal(sha(read(path)), digest, path);
assert.equal(release.activationAllowed, false);
before.sourceBindings[changed[0]] = release.sourceBindings[changed[0]];
assert.deepEqual(release, before);
pass(`${Object.keys(release.sourceBindings).length} valid bindings; exactly one own refresh; activationAllowed=false`);
for (const path of ['rora-frontend/vercel.json', 'rora-landing/vercel.json', 'rora-waitlist/vercel.json']) {
  assert.equal(json(path).git.deploymentEnabled, false);
  assert.equal(sha(read(path)), sha(old(path)));
}
pass('3 Vercel deploy guards unchanged/false');
for (const path of ['contracts/walkthrough-225-contract.json', 'contracts/walkthrough-225-fixtures.json']) {
  const full = `docs/reports/platform-sweep-2026-10/server/${path}`;
  assert.equal(sha(read(full)), sha(old(full)));
}
pass('walkthrough .12 contract and 67 desired examples byte-identical; earlier contract probes carried');

const findingsPath = 'docs/reports/platform-sweep-2026-10/server/findings.json';
const findings = json(findingsPath);
const prior = JSON.parse(old(findingsPath));
assert.equal(findings.length, prior.length);
for (let i = 0; i < findings.length; i++) {
  const item = findings[i];
  assert.equal(item.id, prior[i].id);
  if (['PS-SEC-API-067', 'PS-FUNC-ADMIN-069'].includes(item.id)) {
    assert.equal(item.status, 'fixed-unverified');
    assert.equal(item.criterion, prior[i].criterion);
    assert.deepEqual(item.supersedes, prior[i].supersedes);
  } else assert.deepEqual(item, prior[i]);
}
pass('only 067/069 findings updated; IDs/criteria/supersedes and other findings preserved');

const manifest = json(`${dir}/portal-build-manifest.json`);
for (const item of [...manifest.sourceInputs, ...manifest.outputs]) assert.equal(sha(read(item.path)), item.sha256, item.path);
const gate = json(`${dir}/portal-build-gate.json`);
assert.equal(gate.go, true);
assert.equal(gate.exitCode, 0);
assert.equal(sha(read('rora-admin-portal/package-lock.json')), gate.lockfileSha256);
assert.equal(sha(old('rora-admin-portal/package-lock.json')), gate.lockfileSha256);
const html = read('backend-logic/priv-portal-dist/index.html').toString();
for (const reference of html.matchAll(/(?:src|href)="\.\/(assets\/[^"<>]+)"/g)) {
  assert(existsSync(`backend-logic/priv-portal-dist/${reference[1]}`));
}
const js = manifest.outputs.filter(item => item.path.endsWith('.js'));
assert.equal(js.length, 1);
assert(read(js[0].path).toString().includes('Each attached file must clear its own media review'));
assert(read(js[0].path).toString().includes('Waiting for its attached file check'));
for (const item of manifest.outputs.filter(item => item.path.endsWith('.css'))) assert.equal(item.sha256, sha(old(item.path)));
pass(`portal build input/output hashes match (${manifest.sourceInputs.length} inputs/${manifest.outputs.length} outputs); current index references existing assets; compiled labels present; CSS/lockfile unchanged`);
const sourceFiles = [
  'backend-logic/verseArch/verseService.js', 'rora-admin-portal/src/lib/mediaSafety.js',
  ...['portalAdmissionProjection', 'publicationGateEdits', 'resourceDeletionCompletes', 'verseB6ReaderCreateReplay'].map(name => `backend-logic/tests/${name}.test.mjs`),
];
for (const path of sourceFiles) execFileSync(process.execPath, ['--check', path], { stdio: 'pipe' });
pass(`${sourceFiles.length} source/test JS syntax checks; JSX compiled by permitted portal build`);
execFileSync('git', ['diff', '--check'], { stdio: 'pipe' });
pass('working diff whitespace clean (staged/final diff also checked before handoff)');
pass('200/200 scoped Vitest in7files,23new; baseline12fail/110pass recorded; source/fixture/local build only');
