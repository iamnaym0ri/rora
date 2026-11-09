// Read-only fallback: the GitHub connector exposes job steps, not annotations.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const dir = 'docs/reports/platform-sweep-2026-10/android/evidence/round228-final';
const gate = JSON.parse(readFileSync(`${dir}/ci-exact-head.json`, 'utf8'));
const credential = execFileSync('git', ['credential', 'fill'], {
  input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8',
  env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, stdio: ['pipe', 'pipe', 'ignore'],
});
const token = credential.split(/\r?\n/).find(line => line.startsWith('password='))?.slice(9);
if (!token) throw Error('Read credential unavailable');
async function get(url) {
  if (!url.startsWith('https://api.github.com/repos/iamnaym0ri/rora/')) throw Error('Unexpected read target');
  const result = await fetch(url, { headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28' }, signal: AbortSignal.timeout(30000) });
  if (!result.ok) throw Error(`GitHub read failed: HTTP ${result.status}`);
  return result.json();
}
const workflows = await Promise.all(gate.workflows.map(async workflow => {
  const body = await get(`https://api.github.com/repos/iamnaym0ri/rora/actions/runs/${workflow.run}/jobs?filter=latest&per_page=100`);
  const jobs = await Promise.all(body.jobs.filter(job => Object.hasOwn(workflow.jobs, job.name)).map(async job => {
    const annotations = await get(`${job.check_run_url}/annotations`);
    return { id: job.id, name: job.name, status: job.status, conclusion: job.conclusion, steps: job.steps?.length ?? 0, runnerId: job.runner_id, url: job.html_url, annotations: annotations.map(item => ({ level: item.annotation_level, title: item.title, message: item.message })) };
  }));
  return { name: workflow.workflow, run: workflow.run, jobs };
}));
const report = { head: gate.sha, readAt: new Date().toISOString(), workflows };
writeFileSync(`${dir}/ci-annotations.json`, JSON.stringify(report, null, 2) + '\n');
process.stdout.write(JSON.stringify(report) + '\n');
