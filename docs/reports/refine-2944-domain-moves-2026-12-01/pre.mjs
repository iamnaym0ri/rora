// Read-only snapshot (#2944): rora + the 2 old projects (domains, env var NAMES only, crons, link, production,
// webhooks-ish fields), Vercel domain config for landing./join., and public DNS for the CNAME targets.
import fs from 'node:fs';
import dns from 'node:dns/promises';
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
const headers = { authorization: `Bearer ${token}` };
const read = async (r) => { const res = await fetch(`https://api.vercel.com${r}${r.includes('?') ? '&' : '?'}teamId=${team}`, { headers, signal: AbortSignal.timeout(30000) }); const b = await res.json().catch(() => ({})); return { status: res.status, body: b }; };
const ids = { rora: 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', 'rora-landing-page': 'prj_8S4ELbZqjsTkOpL9S1gDLmtrMkA5', 'rora-waitlist': 'prj_IGIU03GjYxdsStlsnzaRfM8A6x1N' };
const out = { at: new Date().toISOString(), label: process.argv[2] || 'snap', projects: {}, domainConfig: {}, dns: {} };
for (const [n, id] of Object.entries(ids)) {
  const p = await read(`/v9/projects/${id}`);
  if (p.status !== 200) { out.projects[n] = { status: p.status, error: p.body.error?.code }; continue; }
  const b = p.body;
  const doms = await read(`/v9/projects/${id}/domains?limit=50`);
  const env = await read(`/v10/projects/${id}/env`);
  const deps = await read(`/v6/deployments?projectId=${id}&target=production&limit=3`);
  out.projects[n] = {
    id: b.id, name: b.name, link: b.link ? { type: b.link.type, repo: b.link.repo, productionBranch: b.link.productionBranch, deployHooks: (b.link.deployHooks || []).length } : null,
    production: b.targets?.production ? { id: b.targets.production.id, createdAt: new Date(b.targets.production.createdAt).toISOString(), sha: b.targets.production.meta?.githubCommitSha, alias: b.targets.production.alias } : null,
    lastProdDeployments: (deps.body.deployments || []).map((d) => ({ uid: d.uid, state: d.state || d.readyState, created: new Date(d.created).toISOString(), sha: d.meta?.githubCommitSha })),
    domains: (doms.body.domains || []).map((d) => ({ name: d.name, redirect: d.redirect, redirectStatusCode: d.redirectStatusCode ?? null, gitBranch: d.gitBranch, customEnvironmentId: d.customEnvironmentId ?? null, verified: d.verified })),
    envNames: (env.body.envs || []).map((e) => ({ key: e.key, type: e.type, target: e.target })),
    crons: b.crons ? { enabledAt: b.crons.enabledAt ?? null, disabledAt: b.crons.disabledAt ?? null, definitions: (b.crons.definitions || []).length } : null,
    customEnvironments: (b.customEnvironments || []).length, connectConfigurations: (b.connectConfigurations || []).length,
    hasEdgeConfig: !!(b.edgeConfigId || (b.edgeConfigIds || []).length), trustedIps: !!b.trustedIps, passwordProtection: b.passwordProtection ? 'set' : null, ssoProtection: b.ssoProtection ?? null,
  };
}
for (const d of ['landing.rorasocial.com', 'join.rorasocial.com', 'app.rorasocial.com']) {
  const c = await read(`/v6/domains/${d}/config?projectIdOrName=${ids.rora}`);
  const b = c.body;
  out.domainConfig[d] = c.status === 200 ? { configuredBy: b.configuredBy ?? null, misconfigured: b.misconfigured, cnames: b.cnames, aValues: b.aValues, recommendedCNAME: b.recommendedCNAME, recommendedIPv4: b.recommendedIPv4, acceptedChallenges: b.acceptedChallenges, conflicts: b.conflicts } : { status: c.status, error: b.error?.code };
  try { out.dns[d] = { cname: await dns.resolveCname(d) }; } catch (e) { out.dns[d] = { cname: e.code }; }
  try { out.dns[d].a = await dns.resolve4(d); } catch (e) { out.dns[d].a = e.code; }
}
for (const t of ['3b1b8265d0a8f26f.vercel-dns-017.com', 'ceca79666aeb8817.vercel-dns-017.com', '6d0df3247e854f9a.vercel-dns-017.com', '0123456789abcdef.vercel-dns-017.com']) {
  try { out.dns[t] = { a: await dns.resolve4(t) }; } catch (e) { out.dns[t] = { a: e.code }; }
}
fs.writeFileSync(`snap-${out.label}.json`, JSON.stringify(out, null, 1) + '\n');
console.log(JSON.stringify(out, null, 1));
