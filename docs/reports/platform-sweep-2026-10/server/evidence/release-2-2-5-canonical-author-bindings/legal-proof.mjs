// Exact Git-backed source verification; no client writes or production IO.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncBuiltinESMExports } from 'node:module';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const input = JSON.parse(fs.readFileSync(new URL('./inputs.json', import.meta.url)));
const releasePath = resolve(root, 'shared/legal/release.json');
const release = JSON.parse(fs.readFileSync(releasePath));
const show = (ref, path) => execFileSync('git', ['show', `${ref}:${path}`], { cwd: root });
const oldBytes = show(input.base, 'shared/legal/release.json');
const old = JSON.parse(oldBytes);
const expected = structuredClone(old);
for (const change of input.changes) {
  assert.equal(old.sourceBindings[change.path], change.before);
  expected.sourceBindings[change.path] = change.after;
}
assert.deepEqual(release, expected);
assert.equal(release.activationAllowed, false);
assert.equal(Object.keys(release.sourceBindings).length, 357);
const expectedIssues = input.changes.map(x => `source_mismatch:${x.path}`).sort();
const guard = await import('../../../../../../shared/legal/releaseGuard.mjs');
const outcome = (fn) => {
  try { fn(); return { passed: true, issues: [] }; }
  catch (error) { return { passed: false, code: error.code, issues: error.issues }; }
};
const serverOnly = outcome(() => guard.assertLegalArtifactIntegrity());
assert.equal(serverOnly.passed, false);
assert.equal(serverOnly.code, 'legal_artifact_mismatch');
const serverIssues = Object.entries(release.sourceBindings).filter(([p,h]) => createHash('sha256').update(fs.readFileSync(resolve(root,p))).digest('hex')!==h).map(([p])=>'source_mismatch:'+p).sort();
assert.equal(serverIssues.length, input.serverOnlyMismatchCount);
assert.ok(serverIssues.every(p=>p.startsWith('source_mismatch:rora-frontend/')));
assert.deepEqual(serverOnly.issues.slice().sort(), serverIssues);

const originalRead = fs.readFileSync;
const prefix = resolve(root, 'rora-frontend') + '/';
const cache = new Map();
let useOldRelease = false;
fs.readFileSync = (path, options) => {
  const full = path instanceof URL ? fileURLToPath(path) : typeof path === 'string' ? resolve(path) : '';
  let bytes;
  if (full === releasePath && useOldRelease) bytes = oldBytes;
  else if (full.startsWith(prefix)) {
    const relative = full.slice(root.length);
    if (!cache.has(relative)) cache.set(relative, show(input.peer, relative));
    bytes = cache.get(relative);
  }
  if (!bytes) return originalRead(path, options);
  const encoding = typeof options === 'string' ? options : options?.encoding;
  return encoding ? bytes.toString(encoding) : Buffer.from(bytes);
};
syncBuiltinESMExports();
let combined, negative, readiness;
try {
  combined = outcome(() => guard.assertLegalArtifactIntegrity());
  assert.deepEqual(combined, { passed: true, issues: [] });
  readiness = outcome(() => guard.assertLegalReleaseReady({ forCollection: false, verifySources: true }));
  assert.equal(readiness.passed, false);
  assert.deepEqual(readiness.issues.slice().sort(), [
    'privacy_selection_mismatch', 'release_evidence_incomplete',
    'release_prerequisites_unresolved', 'terms_selection_mismatch',
  ]);
  useOldRelease = true;
  negative = outcome(() => guard.assertLegalArtifactIntegrity());
  assert.equal(negative.passed, false);
  assert.equal(negative.code, 'legal_artifact_mismatch');
  assert.deepEqual(negative.issues.slice().sort(), expectedIssues);
} finally {
  fs.readFileSync = originalRead;
  syncBuiltinESMExports();
}
const result = {
  base: input.base, peer: input.peer, changedBindings: input.changes.length,
  bindingsVerified: Object.keys(release.sourceBindings).length,
  exactPeerBlobsRead: cache.size, serverOnly, combined, negative, readiness,
  activationAllowed: false, allOtherReleaseMetadataUnchanged: true,
  proof: 'actual guard with exact Git-backed client bytes; not a build, assembly, activation or CI waiver',
};
fs.writeFileSync(new URL('./legal-proof.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify(result) + '\n');
