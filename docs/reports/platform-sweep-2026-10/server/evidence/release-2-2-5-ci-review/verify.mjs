// Offline verification of the saved read-only receipts; no network or credentials.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { evaluateCi } from '../../../../../../infra/release/ciGate.mjs';

const base = '1411632c32059fc8865cc54895d19303249fed7a';
const dir = 'docs/reports/platform-sweep-2026-10/server/';
const ev = `${dir}evidence/release-2-2-5-ci-review/`;
const read = p => JSON.parse(readFileSync(p, 'utf8'));
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const old = p => JSON.parse(git('show', `${base}:${p}`));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const pass = message => process.stdout.write(`PASS ${message}\n`);

const inputs = read(`${ev}validated-inputs.json`);
assert.equal(inputs.reviewedSource, base);
assert.equal(inputs.artifacts.length, 5);
for (const a of inputs.artifacts) {
  assert.equal(a.match, true);
  assert.equal(digest(execFileSync('git', ['show', `${inputs.reviewCommit}:${a.path}`])), a.sha256);
}
pass('5/5 exact fetched review artifact hashes');

const receipt = read(`${ev}ci-exact-head.json`);
assert.equal(receipt.source, base);
assert.equal(receipt.runs.length, 3);
const jobs = receipt.runs.flatMap(r => r.jobs);
assert.equal(jobs.length, 11);
assert.equal(jobs.filter(j => j.conclusion === 'failure').length, 10);
assert.equal(jobs.filter(j => j.conclusion === 'skipped').length, 1);
for (const run of receipt.runs) {
  assert.equal(run.head_sha, base);
  assert.equal(run.event, 'push');
  assert.equal(run.run_attempt, 1);
  assert.equal(run.status, 'completed');
  assert.equal(run.conclusion, 'failure');
  for (const job of run.jobs) assert.equal(job.steps.length, 0);
}
assert.equal(receipt.reads.length, 5);
for (const r of receipt.reads) assert.equal(r.method, 'GET');
assert.equal(receipt.reads.filter(r => r.status === 200).length, 4);
assert.equal(receipt.reads.filter(r => r.status === 403 && r.endpoint.includes('/check-runs')).length, 1);
pass('fresh exact-source receipts: 3 failed push workflows, 10 failed jobs, zero steps, 1 configured skip; GET only');

const connector = read(`${ev}connector-checks.json`);
assert.equal(connector.source, base);
assert.equal(connector.checks.length, 11);
for (const c of connector.checks) {
  const job = jobs.find(j => j.id === c.id);
  assert.ok(job);
  assert.equal(c.head_sha, base);
  assert.equal(c.name, job.name);
  assert.equal(c.conclusion, job.conclusion);
  assert.equal(c.output.annotations_count, c.conclusion === 'failure' ? 2 : 0);
  assert.equal(c.output.title, null);
  assert.equal(c.output.summary, null);
  assert.equal(c.output.text, null);
}
assert.match(read(`${ev}annotation-access.json`).error, /400:.*not an allowed/);
const go = read(`${ev}rerun-gate.json`);
assert.equal(go.go, false);
assert.match(go.reason, /github-actions-rerun.*not in task server-address-review.allowed_side_effects/);
pass('connector corroborates 11 jobs; annotations inaccessible; rerun explicitly denied');

const evaluation = evaluateCi({ sha: base, runs: receipt.runs, jobsByRun: Object.fromEntries(receipt.runs.map(r => [String(r.id), r.jobs])) });
assert.deepEqual(evaluation, read(`${ev}gate-evaluation.json`));
assert.equal(evaluation.ok, false);
assert.equal(evaluation.reasons.length, 13);
pass('unchanged real release CI gate refuses the observed 3 workflows and 10 required jobs');

const before = old(`${dir}findings.json`);
const after = read(`${dir}findings.json`);
assert.equal(after.length, before.length);
for (let i = 0; i < before.length; i++) {
  if (before[i].id === 'PS-SEC-CI-102') {
    assert.equal(after[i].evidence.length, before[i].evidence.length + 1);
    assert.match(after[i].evidence.pop(), /R225-CI-1/);
  }
  assert.deepEqual(after[i], before[i]);
}
const changed = [...git('diff', '--name-only', base).trim().split('\n'), ...git('ls-files', '--others', '--exclude-standard').trim().split('\n')].filter(Boolean);
assert.ok(changed.length > 0);
for (const p of changed) assert.ok(p.startsWith(dir), `Outside report scope: ${p}`);
pass('only server reports/evidence changed; only CI-102 evidence appended, all finding states preserved');

const release = read('shared/legal/release.json');
assert.deepEqual(release, old('shared/legal/release.json'));
assert.equal(release.activationAllowed, false);
assert.equal(Object.keys(release.sourceBindings).length, 357);
for (const [p, hash] of Object.entries(release.sourceBindings)) assert.equal(digest(readFileSync(p)), hash, p);
for (const p of ['rora-frontend/vercel.json', 'rora-landing/vercel.json', 'rora-waitlist/vercel.json']) {
  assert.deepEqual(read(p), old(p));
  assert.equal(read(p).git.deploymentEnabled, false);
}
pass('357 bindings valid and unchanged; activation false; all 3 deployment guards false');
