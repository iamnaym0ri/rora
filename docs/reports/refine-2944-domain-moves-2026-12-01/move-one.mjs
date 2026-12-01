// #2944: move ONE domain from its old project to rora (Production; no Vercel redirect). Usage:
//   node move-one.mjs dry|run landing.rorasocial.com|join.rorasocial.com
// Refuses unless rora's production is dpl_CEVPi6dx (z.16), the domain sits on its expected old project with no
// redirect, and it is not on rora yet. One POST /v1/projects/{from}/domains/{domain}/move {projectId: rora}.
import fs from 'node:fs';
const [mode, domain] = process.argv.slice(2);
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const rora = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0';
const websiteProd = 'dpl_CEVPi6dxKq4mrq5CmtDpJAHgeUvf';
const from = { 'landing.rorasocial.com': 'prj_8S4ELbZqjsTkOpL9S1gDLmtrMkA5', 'join.rorasocial.com': 'prj_IGIU03GjYxdsStlsnzaRfM8A6x1N' }[domain];
if (!['dry', 'run'].includes(mode) || !from) throw Error('usage: dry|run landing.rorasocial.com|join.rorasocial.com');
const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
const call = async (method, r, body) => {
  const res = await fetch(`https://api.vercel.com${r}${r.includes('?') ? '&' : '?'}teamId=${team}`, { method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};
const p = await call('GET', `/v9/projects/${rora}`);
if (p.status !== 200 || p.body.targets?.production?.id !== websiteProd) throw Error(`rora production is ${p.body.targets?.production?.id}, expected ${websiteProd}`);
const at = await call('GET', `/v9/projects/${from}/domains/${domain}`);
const onRora = await call('GET', `/v9/projects/${rora}/domains/${domain}`);
const row = { at: new Date().toISOString(), mode, domain, from, onOld: at.status === 200 ? { verified: at.body.verified, redirect: at.body.redirect ?? null, gitBranch: at.body.gitBranch ?? null } : at.status, onRoraBefore: onRora.status };
if (mode === 'run') {
  if (at.status !== 200 || at.body.redirect || onRora.status !== 404) throw Error(`refusing: ${JSON.stringify(row)}`);
  const moved = await call('POST', `/v1/projects/${from}/domains/${encodeURIComponent(domain)}/move`, { projectId: rora });
  row.move = { status: moved.status, name: moved.body.name, projectId: moved.body.projectId, verified: moved.body.verified, redirect: moved.body.redirect ?? null, gitBranch: moved.body.gitBranch ?? null, error: moved.body.error?.code, message: moved.body.error?.message };
  const after = await call('GET', `/v9/projects/${rora}/domains/${domain}`);
  row.onRoraAfter = after.status === 200 ? { verified: after.body.verified, redirect: after.body.redirect ?? null, gitBranch: after.body.gitBranch ?? null, customEnvironmentId: after.body.customEnvironmentId ?? null } : after.status;
  const old = await call('GET', `/v9/projects/${from}/domains/${domain}`);
  row.onOldAfter = old.status;
  const dep = await call('GET', `/v13/deployments/${websiteProd}`);
  row.prodAliasIncludes = (dep.body.alias || []).includes(domain);
}
fs.writeFileSync(`move-${mode}-${domain.split('.')[0]}.json`, JSON.stringify(row, null, 1) + '\n');
console.log(JSON.stringify(row, null, 1));
