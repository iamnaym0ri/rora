import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const here = new URL('./', import.meta.url), root = new URL('../../', here);
const source = 'bdf97cd4a5df8903d37b65a983d3d501b1e4c605';
const review = '951401a7053d4ea7294f4dd26a67fc46092b59e6';
const prefix = 'docs/reports/platform-sweep-2026-10/android/';
const hash = data => createHash('sha256').update(data).digest('hex');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const blob = (commit, path) => execFileSync('git', ['show', `${commit}:${path}`]);
const json = url => JSON.parse(readFileSync(url, 'utf8').replace(/^\uFEFF/, ''));
const artifacts = [
  ['docs/reports/platform-sweep-2026-10/server/crosscheck-android-bdf97cd4.md', '480aa35bec6a4faa5126b6bfb683d3a94cb591ed46deed0c98d399179f3f2a14'],
  ['docs/reports/platform-sweep-2026-10/server/findings.json', 'cb3a71e802e2bf07e982dc4ba05b343b433bffa9dc541d405e9edc83e944981e'],
  ['docs/reports/platform-sweep-2026-10/server/context.md', 'dbe33983e3da37cda1c3ac0bad8880706ef19e52167c650fe0bdd618907651d3']
];
for (const [path, expected] of artifacts) assert.equal(hash(blob(review, path)), expected, path);
const peers = JSON.parse(blob(review, artifacts[1][0]));
for (const [legacy, id] of [['R-007', 'PS-OPS-API-058'], ['R-036', 'PS-MEDIA-API-059']]) assert.ok(peers.find(f => f.id === id)?.supersedes.includes(legacy));
const old = JSON.parse(blob(source, `${prefix}findings.json`)), findings = json(new URL('findings.json', root));
assert.equal(old.length, 22); assert.equal(findings.length, 23);
assert.equal(new Set(findings.map(f => f.id)).size, 23);
const required = ['id', 'workstream', 'surface', 'title', 'criterion', 'severity', 'evidence', 'status', 'supersedes', 'proposed_fix', 'owner_decision_needed'];
for (const f of findings) {
  for (const key of required) assert.ok(Object.hasOwn(f, key), `${f.id}:${key}`);
  assert.match(f.id, /^PS-[A-Z]+-[A-Z]+-\d{3}$/);
  assert.ok(f.evidence.length && f.criterion && Array.isArray(f.supersedes));
  assert.equal(typeof f.owner_decision_needed, 'boolean');
}
for (const prior of old) {
  const next = findings.find(f => f.id === prior.id);
  if (prior.id !== 'PS-UX-ANDROID-407') { assert.deepEqual(next, prior); continue; }
  for (const key of required.filter(k => !['evidence', 'proposed_fix'].includes(k))) assert.deepEqual(next[key], prior[key]);
  assert.deepEqual(next.evidence.slice(0, prior.evidence.length), prior.evidence);
  assert.equal(next.evidence.length, prior.evidence.length + 1);
  assert.match(next.evidence.at(-1), /directive #188/); assert.match(next.proposed_fix, /directive #188/);
  assert.equal(next.proposed_fix.split('TalkBack')[0], prior.proposed_fix.split('TalkBack')[0]);
}
const newFinding = findings.find(f => f.id === 'PS-UX-ANDROID-422');
assert.equal(newFinding.severity, 'P2'); assert.equal(newFinding.status, 'open');
assert.match(newFinding.criterion, /WCAG 2.2 AA SC 1.4.3/); assert.deepEqual(newFinding.supersedes, []);
const counts = Object.fromEntries(['P0', 'P1', 'P2', 'P3'].map(k => [k, findings.filter(f => f.severity === k).length]));
const states = Object.fromEntries(['open', 'fixed-unverified', 'verified'].map(k => [k, findings.filter(f => f.status === k).length]));
assert.deepEqual(counts, { P0: 1, P1: 5, P2: 14, P3: 3 });
assert.deepEqual(states, { open: 17, 'fixed-unverified': 5, verified: 1 });
assert.deepEqual(findings.filter(f => f.severity === 'P0').map(f => f.id), ['PS-STORE-ANDROID-410']);
const contrast = json(new URL('contrast.json', here));
assert.equal(contrast.source, source); assert.equal(contrast.count, 13); assert.equal(contrast.passed, 12); assert.equal(contrast.failed, 1);
for (const surface of ['Feed', 'DM thread', 'Settings', 'Reader Broadsheet']) {
  for (const criterion of ['1.4.3', '1.4.11']) assert.ok(contrast.samples.some(s => s.surface === surface && s.criterion.endsWith(criterion)));
}
assert.deepEqual(contrast.samples.filter(s => !s.passes).map(s => s.id), ['dm-time']);
assert.ok(Math.abs(contrast.samples.find(s => s.id === 'dm-time').ratio - 3.985415688699328) < 1e-12);
for (const s of contrast.sources) assert.equal(hash(blob(source, s.path)), s.sha256);
for (const file of ['final-findings.md', 'final-audit-readiness.md']) assert.match(readFileSync(new URL(file, root), 'utf8'), /directive #188/);
const coverage = readFileSync(new URL('final-audit-readiness.md', root), 'utf8').split('\n').find(l => l.startsWith('|PS-1.09'));
assert.match(coverage, /directive #188/); assert.match(coverage, /422/);
const cleanupFiles = git('ls-tree', '-r', '--name-only', source, '--', `${prefix}evidence/cleanup/`).split('\n').filter(Boolean);
const carried = [`${prefix}social-ledger.md`, ...cleanupFiles];
const carriedHashes = [];
for (const path of carried) {
  // Account for Git's CRLF checkout conversion on text; evidence images stay byte-exact.
  const before = blob(source, path), after = readFileSync(path);
  if (/\.(?:md|json|jsonl|mjs|txt)$/.test(path)) assert.equal(after.toString('utf8').replace(/\r\n/g, '\n'), before.toString('utf8').replace(/\r\n/g, '\n'), path);
  else assert.equal(hash(after), hash(before), path);
  carriedHashes.push({ path, gitBlobSha256: hash(before) });
}
assert.equal(git('branch', '--show-current'), 'android/platform-sweep');
assert.equal(git('rev-parse', 'HEAD:rora-frontend'), 'd41216028d5c9331694ea911e73a62e1c191ccd7');
assert.equal(git('diff', '--name-only', source, '--', 'rora-frontend', 'rora-landing', 'rora-waitlist', 'backend-logic', 'rora-admin-portal', 'shared'), '');
for (const site of ['rora-frontend', 'rora-landing', 'rora-waitlist']) assert.equal(JSON.parse(readFileSync(`${site}/vercel.json`)).git.deploymentEnabled, false);
assert.equal(JSON.parse(readFileSync('shared/legal/release.json')).activationAllowed, false);
const modifiedTracked = git('diff', '--name-only', source).split('\n').filter(Boolean);
assert.ok(modifiedTracked.every(p => p.startsWith(prefix)));
const files = ['context.md', 'report.md', 'final-findings.md', 'final-audit-readiness.md', 'findings.json', 'crosscheck-response-1113.md'].map(p => new URL(p, root));
files.push(...readdirSync(here).filter(p => /\.(?:mjs|json)$/.test(p) && !['verify.mjs', 'verification.json'].includes(p)).map(p => new URL(p, here)));
const patterns = [/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, /\bAKIA[A-Z0-9]{16}\b/, /\bAIza[0-9A-Za-z_-]{35}\b/, /\bgh[pousr]_[A-Za-z0-9]{30,}\b/, /\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b/];
const hits = files.filter(p => patterns.some(r => r.test(readFileSync(p, 'utf8')))).length;
assert.equal(hits, 0);
execFileSync('git', ['diff', '--check']);
const result = {
  at: new Date().toISOString(), reviewedAndroidSource: source, reviewSource: review,
  proof: 'Input/source/arithmetic/register/receipt consistency only. No new phone or production observation.',
  artifacts: artifacts.map(([path, sha256]) => ({ path, sha256 })),
  priorRecordsCarried: 22, priorUnchangedRecords: 21, citationOnlyRecord: 'PS-UX-ANDROID-407', newFinding: newFinding.id,
  findings: findings.length, counts, states, onlyP0: 'PS-STORE-ANDROID-410 (seal prerequisite)',
  contrast: { samples: contrast.count, passes: contrast.passed, failures: contrast.failed, surfaces: 4, textAndNonTextEach: true, sha256: hash(readFileSync(new URL('contrast.json', here))) },
  talkBackDirective: 188, requestedCitationLocations: 3,
  carriedCleanupFiles: carriedHashes, phoneAccess: false, socialDelta: 0,
  productTree: git('rev-parse', 'HEAD:rora-frontend'), guardsFalse: 3, activationAllowed: false,
  boundedTextFiles: files.length, boundedSecretPatternHits: hits, diffCheck: 'pass',
  peerMappings: { 'R-007': 'PS-OPS-API-058', 'R-036': 'PS-MEDIA-API-059' },
  result: 'ready for server delta recheck; no independent approval inferred'
};
writeFileSync(new URL('verification.json', here), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ findings: result.findings, counts, states, contrast: result.contrast, carriedFiles: carriedHashes.length, inputHashesVerified: artifacts.length, priorStatesCarried: old.length, boundedTextFiles: files.length, hits, guards: 3, result: result.result }, null, 2) + '\n');
