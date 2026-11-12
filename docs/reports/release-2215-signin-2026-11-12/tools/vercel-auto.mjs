// Read-only: does a push to main create a Vercel deployment by itself? Project git settings + recent deployments.
import fs from 'node:fs';
const token = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json')).token;
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0';
const get = async (r) => { const x = await fetch('https://api.vercel.com' + r + (r.includes('?') ? '&' : '?') + 'teamId=' + team, { headers: { authorization: 'Bearer ' + token } }); if (!x.ok) throw Error(r + ' ' + x.status); return x.json(); };
const p = await get('/v9/projects/' + project);
console.log(JSON.stringify({ commandForIgnoringBuildStep: p.commandForIgnoringBuildStep ?? null, gitProviderOptions: p.gitProviderOptions ?? null, linkType: p.link?.type ?? null, productionBranch: p.link?.productionBranch ?? null, gitDeploymentEnabled: p.git?.deploymentEnabled ?? p.gitDeploymentEnabled ?? null, productionTarget: p.targets?.production?.id }));
const d = await get('/v6/deployments?projectId=' + project + '&limit=12');
for (const x of d.deployments) console.log(x.uid, x.target || 'preview', x.state, (x.meta?.githubCommitSha || '').slice(0, 8), x.meta?.githubCommitRef || '-', x.source || '-', new Date(x.created).toISOString());
