// Read-only exact-source GitHub Actions diagnosis. Never reads backend .env.
// The release credential is read at use, retained only in memory, never emitted.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { evaluateCi } from '../../../../../../infra/release/ciGate.mjs';
const source = process.argv[2];
if (!/^[a-f0-9]{40}$/.test(source || '')) throw Error('exact source SHA required');
const tokenPath = path.join(os.homedir(), '.config/rora-release/github-token');
const mode = fs.statSync(tokenPath).mode & 0o777;
if ((mode & 0o077) !== 0) throw new Error('GitHub credential file is not private');
const token = fs.readFileSync(tokenPath, 'utf8').trim();
if (!token) throw new Error('GitHub read-only credential unavailable');
const reads = [];
const scrub = value => String(value ?? '').replaceAll(token, '[REDACTED]').replace(/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{30,})\b/g,'[REDACTED]');
async function get(endpoint) {
  if (!endpoint.startsWith('/repos/iamnaym0ri/rora/')) throw new Error('Endpoint outside read scope');
  const response = await fetch(`https://api.github.com${endpoint}`, {
    method:'GET', headers:{accept:'application/vnd.github+json',authorization:`Bearer ${token}`,'x-github-api-version':'2022-11-28','user-agent':'rora-sweep-ci-read/1'},
    signal:AbortSignal.timeout(30000), redirect:'error',
  });
  reads.push({method:'GET',endpoint,status:response.status});
  if (!response.ok) return {unavailable:true,status:response.status};
  return await response.json();
}
const runsResult = await get(`/repos/iamnaym0ri/rora/actions/runs?head_sha=${source}&per_page=100`);
const runs = [];
for (const run of runsResult.workflow_runs || []) {
  if (run.head_sha !== source) throw new Error('Head mismatch');
  const jr = await get(`/repos/iamnaym0ri/rora/actions/runs/${run.id}/jobs?filter=latest&per_page=100`);
  runs.push({id:run.id,name:run.name,head_sha:run.head_sha,event:run.event,status:run.status,conclusion:run.conclusion,run_attempt:run.run_attempt,html_url:run.html_url,
    jobs:(jr.jobs||[]).map(j=>({id:j.id,name:j.name,status:j.status,conclusion:j.conclusion,started_at:j.started_at,completed_at:j.completed_at,steps:(j.steps||[]).map(s=>({name:s.name,status:s.status,conclusion:s.conclusion})),html_url:j.html_url}))});
}
const checksResult = await get(`/repos/iamnaym0ri/rora/commits/${source}/check-runs?per_page=100`);
const checks=[];
for (const c of checksResult.check_runs || []) {
  if (c.head_sha !== source) throw new Error('Check head mismatch');
  const annotations = c.output?.annotations_count ? await get(`/repos/iamnaym0ri/rora/check-runs/${c.id}/annotations?per_page=100`) : [];
  checks.push({id:c.id,name:c.name,head_sha:c.head_sha,status:c.status,conclusion:c.conclusion,html_url:c.html_url,
    output:{title:scrub(c.output?.title),summary:scrub(c.output?.summary),text:scrub(c.output?.text),annotations_count:c.output?.annotations_count||0},
    annotations:Array.isArray(annotations)?annotations.map(a=>({annotation_level:a.annotation_level,title:scrub(a.title),message:scrub(a.message)})):annotations});
}
const gate = evaluateCi({sha:source,runs,jobsByRun:Object.fromEntries(runs.map(r=>[r.id,r.jobs]))});
const receipt={gate,source,checkedAt:new Date().toISOString(),method:'GitHub REST GET only; documented private read-only release credential; no dotenv, rerun or setting change',reads,runs,checks};
fs.writeFileSync(new URL('../../../../../../tmp/r225-assembly-mw3el3il/a2/ci-exact-head.json',import.meta.url),JSON.stringify(receipt,null,2)+'\n');
const annotations = [...new Set(checks.flatMap(c=>(Array.isArray(c.annotations)?c.annotations:[]).map(a=>a.message)))];
process.stdout.write(JSON.stringify({source,runs:runs.length,gate,jobs:runs.flatMap(r=>r.jobs).length,checks:checks.length,annotations,httpFailures:reads.filter(r=>r.status!==200)},null,2)+'\n');
