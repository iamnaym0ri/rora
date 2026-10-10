import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Run existing-session `vercel whoami` first. Never print or retain credentials.
// Only GET user/team/project/deployment metadata; no deployment probe or writes.
const dir = fileURLToPath(new URL('.', import.meta.url));
const previous = JSON.parse(fs.readFileSync(new URL('../codex-c7-server-r3-preparation-2026-10-10-evidence/vercel-access-and-currency.json', import.meta.url)));
const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const get = async path => {
  const response = await fetch(`https://api.vercel.com${path}`, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`Vercel read HTTP ${response.status}`);
  return response.json();
};
try {
  const [u, teams, list, deployment] = await Promise.all([
    get('/v2/user'), get('/v2/teams?limit=100'),
    get(`/v9/projects?limit=100&teamId=${team}`),
    get(`/v13/deployments/dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6?teamId=${team}`),
  ]);
  const wanted = new Set(previous.projects.map(p => p.id));
  const projects = list.projects.filter(p => wanted.has(p.id)).map(p => ({
    id: p.id, name: p.name, accountId: p.accountId, rootDirectory: p.rootDirectory,
    production: p.targets?.production ? {
      id: p.targets.production.id, readyState: p.targets.production.readyState,
      sha: p.targets.production.meta?.githubCommitSha,
    } : null,
  }));
  const unchanged = previous.projects.every(p => projects.some(n => n.id === p.id && n.production?.id === p.production.id && n.production?.sha === p.production.sha));
  const rollbackReady = deployment.readyState === 'READY' && deployment.meta?.githubCommitSha === 'b4642c052118e47f296f9373b494e0deb673d1ae';
  const accountMatches = u.user?.username === 'iamnaym0ri' && teams.teams.some(t => t.id === team);
  fs.writeFileSync(`${dir}vercel-readback.json`, `${JSON.stringify({
    checked_at_utc: new Date().toISOString(), read_only: true,
    account: { id: u.user?.id, username: u.user?.username },
    team: teams.teams.filter(t => t.id === team).map(t => ({ id: t.id, slug: t.slug })),
    account_matches: accountMatches, projects, production_unchanged: unchanged,
    rollback: { id: deployment.id, readyState: deployment.readyState, source: deployment.meta?.githubCommitSha, projectId: deployment.projectId },
    rollback_ready: rollbackReady, owner_authentication_required: false,
    prior_access_diagnosis: '../codex-c7-server-r3-preparation-2026-10-10-evidence/vercel-access-and-currency.json',
    writes_or_deployment_probes: 0,
  }, null, 2)}\n`);
  if (!unchanged || !rollbackReady || !accountMatches) throw new Error('Vercel metadata differs from expected account/production/rollback');
  process.stdout.write('Vercel read PASS; production unchanged; rollback READY.\n');
} catch (error) {
  // Keep network errors useful without leaking request/header objects.
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
