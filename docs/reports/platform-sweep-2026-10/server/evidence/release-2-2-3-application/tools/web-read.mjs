// PLATFORM-SWEEP release 2.2: read-only Vercel state of project rora (production target and the three hosts' aliases).
// GET only; never prints the token. Uses the Vercel CLI login, as w1-deploy.mjs does.
//   node web-read.mjs
import fs from 'node:fs';
const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
const headers = { authorization: `Bearer ${token}` };
const read = async (p) => { const r = await fetch(`https://api.vercel.com${p}`, { headers, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`Vercel read HTTP ${r.status} ${p.split('?')[0]}`); return r.json(); };
const p = await read(`/v9/projects/${project}?teamId=${team}`);
const hosts = {};
for (const h of ['rorasocial.com', 'app.rorasocial.com', 'www.rorasocial.com']) {
  const a = await read(`/v4/aliases/${h}?teamId=${team}`).catch((e) => ({ error: e.message }));
  hosts[h] = a.error ? a : { deploymentId: a.deploymentId, projectId: a.projectId };
}
const prodId = p.targets?.production?.id;
const d = prodId ? await read(`/v13/deployments/${prodId}?teamId=${team}`) : null;
console.log(JSON.stringify({ at: new Date().toISOString(), project: { id: p.id, accountId: p.accountId, rootDirectory: p.rootDirectory, repoId: p.link?.repoId, productionTarget: prodId },
  production: d && { id: d.id, state: d.readyState, target: d.target, sha: d.gitSource?.sha || d.meta?.githubCommitSha, ref: d.gitSource?.ref || d.meta?.githubCommitRef, createdAt: new Date(d.createdAt).toISOString(), aliases: d.alias },
  hosts }, null, 1));
