import fs from 'node:fs';
const dir = new URL('./', import.meta.url);
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const token = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json')).token;
const get = async path => {
  const response = await fetch(`https://api.vercel.com${path}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Vercel read HTTP ${response.status}`);
  return response.json();
};
const ids = ['prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0','prj_8S4ELbZqjsTkOpL9S1gDLmtrMkA5','prj_IGIU03GjYxdsStlsnzaRfM8A6x1N'];
const projects = [];
for (const id of ids) {
  const p = await get(`/v9/projects/${id}?teamId=${team}`);
  projects.push({ id:p.id, name:p.name, accountId:p.accountId, rootDirectory:p.rootDirectory, framework:p.framework, nodeVersion:p.nodeVersion, buildCommand:p.buildCommand, outputDirectory:p.outputDirectory, installCommand:p.installCommand, production:{id:p.targets?.production?.id, readyState:p.targets?.production?.readyState, sha:p.targets?.production?.meta?.githubCommitSha}, gitProvider:p.link?.type });
}
const d = await get(`/v13/deployments/dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6?teamId=${team}`);
const domains = await get(`/v9/projects/${ids[0]}/domains?teamId=${team}`);
const result = {checked_at_utc:new Date().toISOString(),read_only:true,projects,rollback:{id:d.id,readyState:d.readyState,source:d.meta?.githubCommitSha,projectId:d.projectId,url:d.url},domains:domains.domains.map(x=>({name:x.name,verified:x.verified,gitBranch:x.gitBranch})),settings_changed:false};
fs.writeFileSync(new URL(process.argv[2] || 'vercel-before.json',dir),JSON.stringify(result,null,2)+'\n');
if (d.readyState!=='READY' || d.projectId!==ids[0] || result.rollback.source!=='b4642c052118e47f296f9373b494e0deb673d1ae') throw new Error('Rollback identity mismatch');
process.stdout.write(JSON.stringify(result,null,2)+'\n');
