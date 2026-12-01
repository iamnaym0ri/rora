// #2947 step 4: delete rora-landing-page and rora-waitlist. Usage: node delete-projects.mjs dry|run
// Refuses unless BOTH projects hold only their default <name>.vercel.app domain, 0 env vars, 0 cron definitions and
// 0 deploy hooks, and landing./join. sit on rora verified. Records the last production deployment ids and env NAMES first.
import fs from 'node:fs';
const mode = process.argv[2]; if (!['dry', 'run'].includes(mode)) throw Error('usage: dry|run');
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', rora = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0';
const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
const headers = { authorization: `Bearer ${token}` };
const call = async (method, r) => { const res = await fetch(`https://api.vercel.com${r}${r.includes('?') ? '&' : '?'}teamId=${team}`, { method, headers, signal: AbortSignal.timeout(30000) }); return { status: res.status, body: await res.json().catch(() => ({})) }; };
const targets = [['rora-landing-page', 'prj_8S4ELbZqjsTkOpL9S1gDLmtrMkA5', 'landing.rorasocial.com'], ['rora-waitlist', 'prj_IGIU03GjYxdsStlsnzaRfM8A6x1N', 'join.rorasocial.com']];
const out = { at: new Date().toISOString(), mode, projects: [] };
for (const [name, id, host] of targets) {
  const p = await call('GET', `/v9/projects/${id}`);
  if (p.status !== 200 || p.body.name !== name) throw Error(`${name}: GET ${p.status} name ${p.body.name}`);
  const doms = (await call('GET', `/v9/projects/${id}/domains?limit=50`)).body.domains || [];
  const envs = (await call('GET', `/v10/projects/${id}/env`)).body.envs;
  const onRora = await call('GET', `/v9/projects/${rora}/domains/${host}`);
  const row = { name, id, lastProduction: { id: p.body.targets?.production?.id, sha: p.body.targets?.production?.meta?.githubCommitSha, createdAt: new Date(p.body.targets?.production?.createdAt).toISOString() },
    domains: doms.map((d) => d.name), envNames: (envs || []).map((e) => e.key), cronDefinitions: (p.body.crons?.definitions || []).length, deployHooks: (p.body.link?.deployHooks || []).length,
    hostOnRora: onRora.status === 200 && onRora.body.verified === true };
  const clean = Array.isArray(envs) && envs.length === 0 && row.cronDefinitions === 0 && row.deployHooks === 0 && row.domains.length === 1 && row.domains[0] === `${name}.vercel.app` && row.hostOnRora;
  row.clean = clean; out.projects.push(row);
}
console.log(JSON.stringify(out.projects));
if (mode === 'run') {
  if (!out.projects.every((r) => r.clean)) throw Error('refusing: a project holds something else, or a host is not on rora');
  for (const r of out.projects) {
    const d = await call('DELETE', `/v9/projects/${r.id}`);
    r.delete = d.status; r.after = (await call('GET', `/v9/projects/${r.id}`)).status;
    console.log(JSON.stringify({ name: r.name, delete: r.delete, getAfter: r.after }));
    if (d.status !== 204 && d.status !== 200) break;
  }
}
fs.writeFileSync(`delete-projects-${mode}.json`, JSON.stringify(out, null, 1) + '\n');
