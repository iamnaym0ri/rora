// PLATFORM-SWEEP release 2, step 6 (owner grant amendment 1, item 6): R's rel.mjs (sha256 83ab9619…) retargeted from the
// API service to the embed worker service adorable-analysis (93baea88…), deploy only. Changes: SERVICE = the worker;
// the trigger guard is "the worker has no deploy trigger" (P0); the variables fingerprint is the worker's; health is the
// worker's /health (it carries no sha, so the source is proven by the deployment's commitHash). Everything else as rel.mjs.
// Original header:
// Rora API release helper (the owner-granted direct session only). Brought into the repo by PLATFORM-SWEEP
// (O-3, PS-OPS-INFRA-037, PS-SEC-CI-055) from the R2a/Stage 2 rel.mjs (sha256 7ac58dbf…) as used for release 1
// (rel-ps1.mjs, sha256 687a34b4…: the trigger guard is "exactly the one prod-pin trigger", owner O-5).
// Changes from rel-ps1.mjs: no hard-coded home paths and no read of the backend .env (PS-OPS-INFRA-048 removes that
// privileged copy); `deploy` first requires a green CI run on the exact commit (ciGate.mjs, owner C6); a `ci` command.
// Never prints tokens, connection strings or variable values.
//   node infra/release/rel.mjs health
//   node infra/release/rel.mjs rail                          -> triggers, API active/latest deployments, variable fingerprint
//   node infra/release/rel.mjs envnames <NAME>...           -> whether each variable NAME exists on the API (never its value)
//   node infra/release/rel.mjs dep <deploymentId>            -> one deployment (status, commitHash, canRollback)
//   node infra/release/rel.mjs logs <deploymentId> <pattern>...  -> per pattern: count and the matching log lines only
//   node infra/release/rel.mjs ci <sha40>                    -> the CI gate for that commit (no deploy)
//   node infra/release/rel.mjs deploy <sha40> <priorDeploymentId> <priorSha40>
// Credentials (read at use, never printed):
//   Railway: RAIL_TOKEN=cli uses the Railway CLI login (~/.railway/config.json); otherwise RAILWAY_PROJECT_TOKEN
//            (a project token for project 694d97d3 / environment 85b92c97, sent as Project-Access-Token).
//   GitHub:  REL_GITHUB_TOKEN, else ~/.config/rora-release/github-token (mode 600): read-only Actions access to the repo.
//   Fingerprint key: REL_FINGERPRINT_KEY, else ~/.config/rora-release/fingerprint-key (created 600 if absent).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { readCi } from '/home/iamnaym0ri/rora-ps-release227/src/infra/release/ciGate.mjs'; // R2.2.7's (91201d7b…); release 2.2.7 retarget of release-2-2-5-application/tools/rel-worker.mjs (636175f0…): this import only
const HOME = os.homedir();
const privateFile = (file) => {
  if (!fs.existsSync(file)) return null;
  if (fs.statSync(file).mode & 0o077) throw Error(`${path.basename(file)} is readable by others; chmod 600 first`);
  return fs.readFileSync(file, 'utf8').trim();
};
const cliUser = () => JSON.parse(fs.readFileSync(path.join(HOME, '.railway/config.json'), 'utf8')).user || {};
const TOKEN = process.env.RAIL_TOKEN === 'cli' ? (cliUser().accessToken || cliUser().token) : process.env.RAILWAY_PROJECT_TOKEN;
// A project token goes in the Project-Access-Token header, not as a Bearer. RAIL_TOKEN=cli keeps the Bearer CLI login.
const AUTH = process.env.RAIL_TOKEN === 'cli' ? { authorization: `Bearer ${TOKEN}` } : { 'project-access-token': TOKEN };
const githubToken = () => process.env.REL_GITHUB_TOKEN || privateFile(path.join(HOME, '.config/rora-release/github-token'));
const P = '694d97d3-76cc-4fac-a1e0-1c376221b722', E = '85b92c97-449a-42ec-9919-0be2d81e43b8', API = '93baea88-56c5-4451-b0dd-e87c3256c05a'; // the worker
// The variables fingerprint key. P0 records the baseline with it; keep one key per release session.
const KEY = process.env.REL_FINGERPRINT_KEY || path.join(HOME, '.config/rora-release/fingerprint-key');
const must = (v, label) => { if (!v) throw Error(label); };
const now = () => new Date().toISOString();
const out = (o) => console.log(JSON.stringify({ at: now(), ...o }));

async function gql(query, variables = {}) {
  must(TOKEN, 'No Railway credential: set RAIL_TOKEN=cli (CLI login) or RAILWAY_PROJECT_TOKEN');
  const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST',
    headers: { ...AUTH, 'content-type': 'application/json', 'user-agent': 'Rora-owner-granted-release/2' },
    body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(30000) });
  const b = await r.json();
  must(r.ok && !b.errors, 'Railway request failed: ' + (b.errors?.[0]?.message || r.status));
  return b.data;
}
function fingerprint(v) {
  if (!fs.existsSync(KEY)) { fs.mkdirSync(path.dirname(KEY), { recursive: true, mode: 0o700 }); fs.writeFileSync(KEY, crypto.randomBytes(32), { mode: 0o600 }); }
  const sorted = JSON.stringify(v, (k, val) => val && typeof val === 'object' && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort()) : val);
  return crypto.createHmac('sha256', fs.readFileSync(KEY)).update(sorted).digest('hex').slice(0, 16);
}
const variables = async () => (await gql('query($p:String!,$e:String!,$s:String!){variables(projectId:$p,environmentId:$e,serviceId:$s)}', { p: P, e: E, s: API })).variables;
const deployment = async (id) => (await gql('query($id:String!){deployment(id:$id){id status canRollback canRedeploy createdAt meta}}', { id })).deployment;
const safe = (d) => d && ({ id: d.id, status: d.status, sha: d.meta?.commitHash ?? null, repo: d.meta?.repo ?? null, branch: d.meta?.branch ?? null, createdAt: d.createdAt, canRollback: d.canRollback });
async function services() {
  const d = await gql('query($p:String!){project(id:$p){environments{edges{node{id serviceInstances{edges{node{serviceId serviceName latestDeployment{id status createdAt meta} activeDeployments{id status createdAt meta}}}}}}}}}', { p: P });
  return d.project.environments.edges.find((x) => x.node.id === E).node.serviceInstances.edges.map((x) => ({
    id: x.node.serviceId, name: x.node.serviceName, latest: safe(x.node.latestDeployment), active: (x.node.activeDeployments || []).map(safe) }));
}
async function triggers() {
  const d = await gql('query($p:String!,$e:String!,$s:String!){deploymentTriggers(projectId:$p,environmentId:$e,serviceId:$s){edges{node{id}}}}', { p: P, e: E, s: API });
  return d.deploymentTriggers.edges.length;
}
// PLATFORM-SWEEP release 1 (owner O-5, 29 Oct): the API now carries exactly one expected trigger, on the protected prod-pin branch.
async function noTrigger() { return (await triggers()) === 0; }
async function health() {
  const r = await fetch('https://adorable-analysis-production.up.railway.app/health', { signal: AbortSignal.timeout(60000) });
  const b = await r.json();
  return { httpStatus: r.status, status: b.ok === true ? 'ok' : 'not_ok', has_db: b.has_db, emb_version: b.emb_version, label_version: b.label_version };
}
const unrelated = (sv) => sv.filter((s) => s.id !== API).map((s) => ({ id: s.id, name: s.name, active: s.active.map((a) => a.id + ':' + a.sha) }));

const [cmd, ...a] = process.argv.slice(2);
try {
  if (cmd === 'health') out({ health: await health() });
  else if (cmd === 'rail') {
    const sv = await services(); const api = sv.find((s) => s.id === API);
    out({ automaticApiTriggers: await triggers(), api: { latest: api.latest, active: api.active }, otherServices: unrelated(sv), apiVariablesFingerprint: fingerprint(await variables()) });
  } else if (cmd === 'envnames') { const v = await variables(); out({ names: Object.fromEntries(a.map((n) => [n, Object.prototype.hasOwnProperty.call(v, n)])) }); }
  else if (cmd === 'dep') out({ deployment: safe(await deployment(a[0])) });
  else if (cmd === 'worker') { const sv = await services(); const w = sv.find((x) => x.id === API); out({ worker: { latest: w.latest, active: w.active }, triggers: await triggers(), varsFingerprint: fingerprint(await variables()), health: await health() }); }
  else if (cmd === 'ci') { const gate = await readCi({ sha: a[0], token: githubToken() }); out({ ci: gate }); if (!gate.ok) process.exitCode = 1; }
  else if (cmd === 'logs') {
    const [id, ...patterns] = a; must(id && patterns.length, 'usage: logs <deploymentId> <pattern>...');
    const logs = (await gql('query($d:String!,$l:Int){deploymentLogs(deploymentId:$d,limit:$l){timestamp message severity}}', { d: id, l: 5000 })).deploymentLogs || [];
    const hits = Object.fromEntries(patterns.map((pt) => [pt, logs.filter((l) => String(l.message || '').includes(pt)).map((l) => ({ at: l.timestamp, severity: l.severity, message: String(l.message).slice(0, 300) }))]));
    out({ deploymentId: id, lines: logs.length, first: logs[0]?.timestamp ?? null, last: logs.at(-1)?.timestamp ?? null, counts: Object.fromEntries(Object.entries(hits).map(([k, v]) => [k, v.length])), hits });
  }
  else if (cmd === 'deploy') {
    const [S, PRIOR, OLD] = a; must(/^[0-9a-f]{40}$/.test(S) && PRIOR && /^[0-9a-f]{40}$/.test(OLD), 'usage: deploy <sha40> <priorDeploymentId> <priorSha40>');
    // Owner C6: never deploy a commit without a green CI run on that exact commit.
    const gate = await readCi({ sha: S, token: githubToken() });
    out({ step: 'ci', ci: gate });
    must(gate.ok, 'CI gate refused: ' + gate.reasons.join('; '));
    must(await noTrigger(), 'the worker has a deploy trigger');
    const varsBefore = fingerprint(await variables());
    const before = await services(); const api = before.find((s) => s.id === API);
    must(api.active.some((d) => d.id === PRIOR && d.sha === OLD), 'Prior deployment is not the active one');
    const p = await deployment(PRIOR); must(p.canRollback, 'Prior deployment rollback no longer available');
    const h0 = await health(); must(h0.httpStatus === 200 && h0.status === 'ok', 'Worker health is not ok before deploy');
    out({ step: 'preconditions', source: S, prior: safe(p), varsBefore, health: h0 });
    const res = await gql('mutation($s:String!,$e:String!,$c:String!){serviceInstanceDeployV2(serviceId:$s,environmentId:$e,commitSha:$c)}', { s: API, e: E, c: S });
    const id = res.serviceInstanceDeployV2; must(typeof id === 'string', 'Deployment response missing ID');
    out({ step: 'triggered', deploymentId: id, source: S });
    const deadline = Date.now() + 25 * 60 * 1000; let last, done;
    while (Date.now() < deadline) {
      const d = await deployment(id);
      if (d.status !== last) { last = d.status; out({ step: 'status', deployment: safe(d) }); }
      if (['FAILED', 'CRASHED', 'REMOVED', 'SKIPPED'].includes(d.status)) throw Error('Deployment ended ' + d.status);
      if (d.status === 'SUCCESS') { must(d.meta?.commitHash === S, 'Deployment source mismatch: ' + d.meta?.commitHash); done = safe(d); break; }
      await new Promise((r) => setTimeout(r, 10000));
    }
    must(done, 'Deployment completion timeout');
    let h;
    for (let i = 0; i < 36; i++) { h = await health().catch((e) => ({ httpStatus: 0, status: e.name })); if (h.httpStatus === 200 && h.status === 'ok') break; await new Promise((r) => setTimeout(r, 5000)); }
    must(h.httpStatus === 200 && h.status === 'ok', 'Worker health verification failed: ' + JSON.stringify(h));
    const act = (await services()).find((x) => x.id === API).active; must(act.length === 1 && act[0].id === id && act[0].sha === S, 'The new worker deployment is not the only active one');
    const varsAfter = fingerprint(await variables()); must(varsAfter === varsBefore, 'Worker variables changed during deploy');
    const after = await services(); must(JSON.stringify(unrelated(after)) === JSON.stringify(unrelated(before)), 'Unrelated service deployments changed');
    out({ step: 'PASS', deploymentId: id, deployment: done, health: h, varsUnchanged: true, unrelatedUnchanged: true, workerTriggers: await triggers() });
  } else { console.error('usage: health | rail | envnames <NAME>... | dep <id> | logs <id> <pattern>... | ci <sha> | deploy <sha> <prior> <priorSha>'); process.exitCode = 2; }
} catch (e) { out({ step: 'FAIL', error: e.message }); process.exitCode = 1; }
