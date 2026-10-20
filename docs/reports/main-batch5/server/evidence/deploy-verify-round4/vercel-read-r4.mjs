// MAIN-B5 round 4 (read-only): the Vercel project's current production deployment and its gitSource (GET only; never prints the token).
//   node vercel-read-r4.mjs <out.json>
import fs from 'node:fs';
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0';
const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
const get = async (path) => { const r = await fetch(`https://api.vercel.com${path}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`Vercel read HTTP ${r.status}`); return r.json(); };
const p = await get(`/v9/projects/${project}?teamId=${team}`);
const id = p.targets?.production?.id;
const d = await get(`/v13/deployments/${id}?teamId=${team}`);
const sel = { checked_at_utc: new Date().toISOString(),
  project: { id: p.id, name: p.name, rootDirectory: p.rootDirectory, repoId: p.link?.repoId, productionTarget: id },
  deployment: { id: d.id, readyState: d.readyState, target: d.target, url: d.url, createdAt: d.createdAt, ready: d.ready, alias: d.alias, gitSource: d.gitSource,
    meta: { githubCommitSha: d.meta?.githubCommitSha, githubCommitRef: d.meta?.githubCommitRef } } };
fs.writeFileSync(process.argv[2], JSON.stringify(sel, null, 2) + '\n'); console.log(JSON.stringify(sel));
