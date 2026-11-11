// Release 2.2.13 retarget of release-2-2-8-application/tools/w1-deploy.mjs 4b16cedd… (source R c1e0562f, ref server/platform-sweep-2213-r, current production dpl_7zzpcjfq..., log path). Its header: Release 2.2.8 retarget of release-2-2-7-application/tools/w1-deploy.mjs b4decc85…; Release 2.2.7 retarget of release-2-2-6-application/tools/w1-deploy.mjs 18691399…; Release 2.2.6 retarget of release-2-2-5-application/tools/w1-deploy.mjs. Original header: PLATFORM-SWEEP release 2.2.4 §3.6 (owner grant 2 Nov 2026; the round 3 w1-deploy.mjs 953375b0… with source, ref, rollback and log path changed): one deliberate production deployment of R2.2.4's exact rora-frontend source to
// Vercel project rora, Git-sourced and pinned to the commit; Git deploys stay disabled (vercel.json at R, unchanged since R3). Same method
// as docs/reports/codex-c7-website-r7-aesthetic-2026-10-13-evidence/deploy-website.mjs. Never prints the token.
import fs from 'node:fs';
const out = '/home/iamnaym0ri/rora-ps-release22/wt/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-13-application/web/logs/';
const source = 'c1e0562f607591bb36cc0bd63363f01a8894f86e', ref = 'server/platform-sweep-2213-r';
const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', rollback = 'dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e';
if (fs.existsSync(out + 'W1-request.json')) throw new Error('Deployment attempt already recorded; inspect actual state before any further action');
const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
const read = async (path) => { const r = await fetch(`https://api.vercel.com${path}`, { headers, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`Vercel read HTTP ${r.status}`); return r.json(); };
const p = await read(`/v9/projects/${project}?teamId=${team}`);
if (p.targets?.production?.id !== rollback || p.accountId !== team || p.rootDirectory !== 'rora-frontend' || p.link?.repoId !== 1120928789) throw new Error('Production currency/project changed');
const body = { name: 'rora', project, target: 'production', gitSource: { type: 'github', repoId: 1120928789, ref, sha: source } };
fs.writeFileSync(out + 'W1-request.json', JSON.stringify({ at_utc: new Date().toISOString(), body, rollback }, null, 2) + '\n');
const response = await fetch(`https://api.vercel.com/v13/deployments?teamId=${team}`, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
const created = await response.json();
if (!response.ok || !created.id) {
  fs.writeFileSync(out + 'W1-failure.json', JSON.stringify({ http: response.status, code: created.error?.code, message: created.error?.message }, null, 2) + '\n');
  throw new Error(`Website deployment creation failed: HTTP ${response.status}`);
}
console.log(JSON.stringify({ at_utc: new Date().toISOString(), created: created.id, url: created.url }));
let last = ''; const started = Date.now();
while (Date.now() - started < 15 * 60 * 1000) {
  const d = await read(`/v13/deployments/${created.id}?teamId=${team}`);
  const sel = { at_utc: new Date().toISOString(), id: d.id, projectId: d.projectId, state: d.readyState, url: d.url, aliases: d.alias, source: d.gitSource?.sha || d.meta?.githubCommitSha, ref: d.gitSource?.ref || d.meta?.githubCommitRef, target: d.target };
  fs.writeFileSync(out + 'W1-deployment.json', JSON.stringify(sel, null, 2) + '\n');
  if (sel.source && sel.source !== source) throw new Error('Provider source mismatch');
  if (d.readyState !== last) { console.log(JSON.stringify(sel)); last = d.readyState; }
  if (['READY', 'ERROR', 'CANCELED'].includes(d.readyState)) { if (d.readyState !== 'READY') throw new Error(`Website deployment ${d.readyState}`); process.exit(0); }
  await new Promise((r) => setTimeout(r, 10000));
}
throw new Error('Website deployment incomplete at bounded deadline; inspect this deployment without speculative redeployment');
