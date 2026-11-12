// Release 2.2.16 website (copied unchanged from the 2.2.14 tool): read-only "before" capture (Vercel production, env digest, live hosts, association files).
import fs from 'node:fs'; import crypto from 'node:crypto'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const out = path.dirname(fileURLToPath(import.meta.url));
const token = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json')).token;
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0';
const get = async (r) => { const res = await fetch('https://api.vercel.com' + r + (r.includes('?') ? '&' : '?') + 'teamId=' + team, { headers: { authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(30000) }); if (!res.ok) throw Error('Vercel read ' + res.status); return res.json(); };
const p = await get('/v9/projects/' + project);
const prod = await get('/v13/deployments/' + p.targets.production.id);
const hosts = ['rorasocial.com', 'www.rorasocial.com', 'app.rorasocial.com'];
const aliases = []; for (const host of hosts) { const a = await get('/v4/aliases/' + host); aliases.push({ host, deploymentId: a.deploymentId, projectId: a.projectId }); }
fs.writeFileSync(out + '/vercel-before.json', JSON.stringify({ at: new Date().toISOString(), project: { id: p.id, rootDirectory: p.rootDirectory, repoId: p.link?.repoId }, production: { id: prod.id, readyState: prod.readyState, sha: prod.gitSource?.sha || prod.meta?.githubCommitSha }, aliases }, null, 2) + '\n');
const env = await get('/v10/projects/' + project + '/env');
const fields = env.envs.filter(e => e.target?.includes('production')).map(({ id, key, value, target, type, updatedAt }) => ({ id, key, value, target, type, updatedAt })).sort((a, b) => a.key.localeCompare(b.key));
fs.writeFileSync(out + '/vercel-env-before.json', JSON.stringify({ sha256: crypto.createHash('sha256').update(JSON.stringify(fields)).digest('hex'), names: fields.length }, null, 2) + '\n');
const live = [], assoc = [];
for (const host of hosts) {
  const r = await fetch(`https://${host}/login`, { headers: { 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(30000) }); const html = await r.text();
  live.push({ host, http: r.status, entry: html.match(/src="([^" ]*assets\/index-[^" ]+\.js)"/)?.[1] || null, csp: r.headers.get('content-security-policy') });
  for (const file of ['apple-app-site-association', 'assetlinks.json']) { const a = await fetch(`https://${host}/.well-known/${file}`, { signal: AbortSignal.timeout(30000) }); const body = await a.text(); assoc.push({ host, file, status: a.status, sha256: crypto.createHash('sha256').update(body).digest('hex') }); }
}
fs.writeFileSync(out + '/live-before.json', JSON.stringify(live, null, 2) + '\n');
fs.writeFileSync(out + '/associations-before.json', JSON.stringify(assoc, null, 2) + '\n');
console.log(JSON.stringify({ production: prod.id, sha: prod.gitSource?.sha || prod.meta?.githubCommitSha, aliases: aliases.map(a => a.deploymentId === prod.id), entries: live.map(l => l.entry), assoc: assoc.map(a => a.status) }));
