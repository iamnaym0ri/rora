// The CI gate for releases (PLATFORM-SWEEP PS-SEC-CI-055, owner decision C6):
// rel.mjs refuses to deploy a commit unless every required GitHub Actions
// workflow ran on that exact commit (a push run) and passed, including the
// named jobs that only run on release branches.
//
// Pure evaluation (evaluateCi) is separate from the GitHub reads (readCi), so
// the rule is tested without a network. No token is ever printed.

export const REPOSITORY = 'iamnaym0ri/rora';

// Workflow names and job names exactly as the workflow files declare them.
// `jobs` lists jobs that must have run AND passed (a skipped job fails the gate).
export const REQUIRED = Object.freeze([
  { workflow: 'Rora Baseline Checks', jobs: ['Frontend Lint And Build', 'Backend Syntax Gate', 'Protected Data Codec', 'Admin Control Plane'] },
  { workflow: 'Secret Scan', jobs: ['Tracked Source Secret Guardrail', 'History Secret Scan'] },
  { workflow: 'Rora Backend Suites', jobs: ['Backend Vitest (whole suite)', 'Security Node Suites', 'Embed Worker Proofs', 'Legal Artifact Integrity'] },
]);

const SHA = /^[0-9a-f]{40}$/;

/**
 * @param {{ sha: string, runs: object[], jobsByRun: Record<string, object[]>, required?: typeof REQUIRED }} input
 *   runs: GitHub workflow runs (name, head_sha, event, status, conclusion, id, run_attempt, created_at)
 *   jobsByRun: run id -> jobs of that run's latest attempt (name, status, conclusion)
 * @returns {{ ok: boolean, sha: string, workflows: object[], reasons: string[] }}
 */
export function evaluateCi({ sha, runs, jobsByRun, required = REQUIRED }) {
  const reasons = [];
  if (!SHA.test(String(sha))) return { ok: false, sha, workflows: [], reasons: ['not a 40-hex commit'] };
  const workflows = [];
  for (const need of required) {
    // Only push runs of this exact commit count; a pull_request run tests a merge commit, not this tree.
    const candidates = (runs || []).filter((r) => r && r.name === need.workflow && r.head_sha === sha && r.event === 'push');
    if (!candidates.length) {
      reasons.push(`${need.workflow}: no push run on this commit`);
      workflows.push({ workflow: need.workflow, run: null });
      continue;
    }
    // The newest run decides: a later red run (e.g. a re-run) is never hidden by an older green one.
    const latest = candidates.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || Number(b.run_attempt || 0) - Number(a.run_attempt || 0) || Number(b.id) - Number(a.id))[0];
    const entry = { workflow: need.workflow, run: latest.id, status: latest.status, conclusion: latest.conclusion, jobs: {} };
    if (latest.status !== 'completed') reasons.push(`${need.workflow}: run ${latest.id} is ${latest.status}`);
    else if (latest.conclusion !== 'success') reasons.push(`${need.workflow}: run ${latest.id} concluded ${latest.conclusion}`);
    const jobs = jobsByRun?.[String(latest.id)] || [];
    for (const jobName of need.jobs || []) {
      const job = jobs.find((j) => j && j.name === jobName);
      entry.jobs[jobName] = job ? job.conclusion || job.status : 'absent';
      if (!job) reasons.push(`${need.workflow}: job "${jobName}" absent`);
      else if (job.conclusion !== 'success') reasons.push(`${need.workflow}: job "${jobName}" ${job.conclusion || job.status}`);
    }
    workflows.push(entry);
  }
  return { ok: reasons.length === 0, sha, workflows, reasons };
}

async function github(path, token, fetchImpl) {
  const response = await fetchImpl(`https://api.github.com${path}`, {
    headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28', 'user-agent': 'rora-release-ci-gate/1' },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`GitHub read failed: HTTP ${response.status} on ${path.split('?')[0]}`);
  return response.json();
}

/** Read the runs of one commit and the jobs of each required workflow's newest push run. */
export async function readCi({ sha, token, fetchImpl = fetch, repository = REPOSITORY, required = REQUIRED }) {
  if (!SHA.test(String(sha))) throw new Error('not a 40-hex commit');
  if (!token) throw new Error('no GitHub token (REL_GITHUB_TOKEN or ~/.config/rora-release/github-token)');
  const runs = [];
  for (let page = 1; page <= 5; page += 1) {
    const body = await github(`/repos/${repository}/actions/runs?head_sha=${sha}&per_page=100&page=${page}`, token, fetchImpl);
    runs.push(...(body.workflow_runs || []));
    if (!body.workflow_runs || body.workflow_runs.length < 100) break;
  }
  const jobsByRun = {};
  const preliminary = evaluateCi({ sha, runs, jobsByRun: {}, required });
  for (const w of preliminary.workflows) {
    if (!w.run) continue;
    const body = await github(`/repos/${repository}/actions/runs/${w.run}/jobs?filter=latest&per_page=100`, token, fetchImpl);
    jobsByRun[String(w.run)] = body.jobs || [];
  }
  return evaluateCi({ sha, runs, jobsByRun, required });
}
