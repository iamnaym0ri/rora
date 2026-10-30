// node --test infra/release/ciGate.test.mjs  (PLATFORM-SWEEP PS-SEC-CI-055)
import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateCi, readCi, REQUIRED } from './ciGate.mjs';

const SHA = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
let nextId = 100;
const run = (name, over = {}) => ({ id: nextId += 1, name, head_sha: SHA, event: 'push', status: 'completed', conclusion: 'success', run_attempt: 1, created_at: '2026-10-30T10:00:00Z', ...over });
function green() {
  const runs = REQUIRED.map((r) => run(r.workflow));
  const jobsByRun = Object.fromEntries(runs.map((r, i) => [String(r.id), REQUIRED[i].jobs.map((name) => ({ name, status: 'completed', conclusion: 'success' }))]));
  return { runs, jobsByRun };
}

test('every required workflow and job green on the exact commit passes', () => {
  const g = green();
  const out = evaluateCi({ sha: SHA, ...g });
  assert.equal(out.ok, true, out.reasons.join('; '));
  assert.equal(out.workflows.length, REQUIRED.length);
});

test('a missing workflow run refuses', () => {
  const g = green();
  g.runs = g.runs.filter((r) => r.name !== 'Secret Scan');
  const out = evaluateCi({ sha: SHA, ...g });
  assert.equal(out.ok, false);
  assert.match(out.reasons.join(';'), /Secret Scan: no push run/);
});

test('runs of another commit or of a pull request do not count', () => {
  const g = green();
  g.runs = g.runs.map((r) => (r.name === 'Rora Backend Suites' ? { ...r, head_sha: OTHER } : r.name === 'Secret Scan' ? { ...r, event: 'pull_request' } : r));
  const out = evaluateCi({ sha: SHA, ...g });
  assert.equal(out.ok, false);
  assert.equal(out.reasons.length, 2);
});

test('the newest run decides: a later failure is not hidden by an earlier success', () => {
  const g = green();
  const later = run('Rora Backend Suites', { conclusion: 'failure', created_at: '2026-10-30T11:00:00Z' });
  g.runs.push(later);
  g.jobsByRun[String(later.id)] = REQUIRED[2].jobs.map((name) => ({ name, conclusion: 'success' }));
  const out = evaluateCi({ sha: SHA, ...g });
  assert.equal(out.ok, false);
  assert.match(out.reasons.join(';'), /concluded failure/);
});

test('an unfinished run refuses', () => {
  const g = green();
  g.runs[0].status = 'in_progress'; g.runs[0].conclusion = null;
  assert.equal(evaluateCi({ sha: SHA, ...g }).ok, false);
});

test('a skipped or absent required job refuses (the legal check runs only on release branches)', () => {
  const g = green();
  const suites = g.runs.find((r) => r.name === 'Rora Backend Suites');
  g.jobsByRun[String(suites.id)] = g.jobsByRun[String(suites.id)].map((j) => (j.name === 'Legal Artifact Integrity' ? { ...j, conclusion: 'skipped' } : j));
  let out = evaluateCi({ sha: SHA, ...g });
  assert.equal(out.ok, false);
  assert.match(out.reasons.join(';'), /Legal Artifact Integrity" skipped/);
  g.jobsByRun[String(suites.id)] = g.jobsByRun[String(suites.id)].filter((j) => j.name !== 'Legal Artifact Integrity');
  out = evaluateCi({ sha: SHA, ...g });
  assert.match(out.reasons.join(';'), /Legal Artifact Integrity" absent/);
});

test('a malformed commit refuses', () => {
  assert.equal(evaluateCi({ sha: 'abc', runs: [], jobsByRun: {} }).ok, false);
  assert.equal(evaluateCi({ sha: undefined, runs: [], jobsByRun: {} }).ok, false);
});

test('readCi reads runs of the commit and jobs of the newest runs only; the token is sent, never echoed', async () => {
  const g = green();
  const old = run('Rora Baseline Checks', { created_at: '2026-10-29T10:00:00Z', conclusion: 'failure' });
  const calls = [];
  const token = 'proof-token-value';
  const fetchImpl = async (url, init) => {
    calls.push(url);
    assert.equal(init.headers.authorization, `Bearer ${token}`);
    const u = new URL(url);
    if (u.pathname.endsWith('/actions/runs')) {
      assert.equal(u.searchParams.get('head_sha'), SHA);
      return { ok: true, json: async () => ({ workflow_runs: [...g.runs, old] }) };
    }
    const id = /\/runs\/(\d+)\/jobs$/.exec(u.pathname)[1];
    assert.notEqual(id, String(old.id), 'jobs of a superseded run are not read');
    return { ok: true, json: async () => ({ jobs: g.jobsByRun[id] }) };
  };
  const out = await readCi({ sha: SHA, token, fetchImpl });
  assert.equal(out.ok, true, out.reasons.join('; '));
  assert.equal(calls.length, 1 + REQUIRED.length);
});

test('readCi refuses without a token, and a GitHub error names no token', async () => {
  await assert.rejects(readCi({ sha: SHA, token: '', fetchImpl: async () => { throw new Error('no call expected'); } }), /no GitHub token/);
  const err = await readCi({ sha: SHA, token: 'secret-proof-token', fetchImpl: async () => ({ ok: false, status: 404 }) }).catch((e) => e);
  assert.match(err.message, /HTTP 404/);
  assert.equal(err.message.includes('secret-proof-token'), false);
});

test('every required workflow and job name exists in the workflow files', async () => {
  const fs = await import('node:fs');
  const dir = new URL('../../.github/workflows/', import.meta.url);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.yml')).map((f) => fs.readFileSync(new URL(f, dir), 'utf8'));
  for (const need of REQUIRED) {
    const file = files.find((text) => new RegExp(`^name: ${need.workflow}$`, 'm').test(text));
    assert.ok(file, `workflow "${need.workflow}" exists`);
    for (const job of need.jobs) assert.match(file, new RegExp(`^    name: ${job.replace(/[()]/g, '\\$&')}$`, 'm'), `job "${job}" exists in ${need.workflow}`);
  }
});

test('Actions minutes (coordinator #225): the heavy suites run only on *-r, main, PRs and by hand; every job has a timeout', async () => {
  const fs = await import('node:fs');
  const dir = new URL('../../.github/workflows/', import.meta.url);
  const suites = fs.readFileSync(new URL('backend-suites.yml', dir), 'utf8');
  const push = suites.slice(suites.indexOf('  push:'), suites.indexOf('permissions:'));
  assert.match(push, /- '\*\*-r'/);
  assert.doesNotMatch(push, /server\/\*\*|android\/\*\*|ios\/\*\*/);
  assert.match(suites, /^  workflow_dispatch:$/m);
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.yml'))) {
    const text = fs.readFileSync(new URL(f, dir), 'utf8');
    const jobs = (text.match(/^    runs-on: /gm) || []).length;
    const limits = [...text.matchAll(/^    timeout-minutes: (\d+)$/gm)].map((m) => Number(m[1]));
    assert.equal(limits.length, jobs, `${f}: every job has timeout-minutes`);
    assert.ok(limits.every((m) => m <= 30), `${f}: timeouts are tight`);
  }
});
