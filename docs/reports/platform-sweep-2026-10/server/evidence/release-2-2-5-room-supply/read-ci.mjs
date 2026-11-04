// Read-only exact-source Actions receipt; no rerun and no environment-file read.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { evaluateCi, REQUIRED } from '../../../../../../infra/release/ciGate.mjs';
const source = process.argv[2];
if (!/^[0-9a-f]{40}$/.test(source || '')) throw new Error('Exact source SHA required');
const credential = path.join(os.homedir(), '.config/rora-release/github-token');
if ((fs.statSync(credential).mode & 0o077) !== 0) throw new Error('Credential is not private');
const token = fs.readFileSync(credential, 'utf8').trim();
if (!token) throw new Error('Read-only credential unavailable');
const reads = [];
async function get(endpoint) {
  const response = await fetch(`https://api.github.com/repos/iamnaym0ri/rora${endpoint}`, {
    method: 'GET', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28' },
  });
  reads.push({ method: 'GET', endpoint, status: response.status });
  if (!response.ok) throw new Error(`GitHub GET failed: ${response.status}`);
  return response.json();
}
const raw = await get(`/actions/runs?head_sha=${source}&per_page=100`);
const runs = [];
for (const r of raw.workflow_runs || []) {
  if (r.head_sha !== source || !REQUIRED.some(x => x.workflow === r.name)) continue;
  const jr = await get(`/actions/runs/${r.id}/jobs?filter=latest&per_page=100`);
  runs.push({ id: r.id, name: r.name, head_sha: r.head_sha, event: r.event, status: r.status,
    conclusion: r.conclusion, run_attempt: r.run_attempt, created_at: r.created_at, html_url: r.html_url,
    jobs: (jr.jobs || []).map(j => ({ id: j.id, name: j.name, status: j.status, conclusion: j.conclusion,
      html_url: j.html_url, steps: (j.steps || []).map(s => ({ name: s.name, status: s.status, conclusion: s.conclusion })) })) });
}
const evaluation = evaluateCi({ sha: source, runs, jobsByRun: Object.fromEntries(runs.map(r => [r.id, r.jobs])) });
const receipt = { source, checkedAt: new Date().toISOString(), reads, runs, evaluation };
fs.writeFileSync(new URL('./ci-exact-head.json', import.meta.url), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify({ source, ok: evaluation.ok, runs: runs.map(r => ({ id: r.id, name: r.name, status: r.status, conclusion: r.conclusion,
  jobs: r.jobs.map(j => ({ name: j.name, status: j.status, conclusion: j.conclusion, steps: j.steps.length })) })) }) + '\n');
