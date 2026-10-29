# Roster pictures fix (R2a): release application receipt

Server agent, direct operator session on rora-Server, under the owner's one-time grant of 2026-10-28 ("OWNER GRANT, roster pictures fix (R2a)"). The release had no SQL, no environment change and no data change. Nothing went through the relay.

## Result

| | |
|---|---|
| **R2a** | `87ede2323246258f94a8b6c5f22a38c820ee956f` on `server/verse-b6-s2-pfp`. Parent `46926ccf` (R2 `f02d252d` plus docs); `backend-logic` tree `d199640fad6ab3a3e959ce884791fa782af677b6`. The branch head `a4cf95c3` is a docs-only descendant. **R2a is the deployed commit**; this receipt is a docs commit after it |
| **API** | Railway deployment **`c4ee5334-20d9-4b64-872c-07b17f99f1ee`**: SUCCESS at 06:44:33Z, source R2a. `/health`: `deployedSha=87ede232…`, `status=ok`, checks healthy |
| **Start log** | "Platform heartbeat armed" at 06:44:26Z; no "writers are DISABLED" line; no "earliest-tick read failed" or "latest-observation read failed" line |
| **API rollback target** | Railway **`b2e87990-1ce2-4f57-a73d-a9583957df8c`** (R2 `f02d252d`), the deployment P0 found active. Never `9df352ba`, `446995f5`, `79b56524`, `4d2327da`, `663f546c` or `5a09f517` |
| **Unchanged** | API variables fingerprint `fdf24c3dcb09c28d` (the same key as the R2 release) at P0, before and after the deploy. Every other Railway service unchanged; 0 automatic triggers. No SQL, environment variable, worker or setting change. Website not touched. `main` not pushed |

## Steps

| Time (UTC, 2026-10-28) | Step | Result |
|---|---|---|
| 06:36:02 | Inputs | **Stopped:** GitHub fetch refused. The server's SSH agent held no key (its lifetime had expired). Told the owner |
| 06:36:29 | P0, Railway and health (no GitHub needed) | `/health` R2 `f02d252d`, ok. The workers were ok except `essential.account_deletion: failed`, the known copy-review hold on deletion requests 3 and 4 (Stage 2 receipt addendum, `SR-PURGE-COPYREVIEW-01`), not a new condition. The only active deployment was `b2e87990` (R2); 0 triggers; fingerprint `fdf24c3dcb09c28d` |
| 06:39:14 | P0, inputs (after the owner reloaded the key) | R2a's parent is `46926ccf`, its tree `d199640f…`. `git diff --name-only f02d252d 87ede232 -- . ':!docs'` lists **exactly** `backend-logic/tests/verseMemberRosterMedia.test.mjs`, `backend-logic/verseArch/verseModel.js` and `shared/legal/release.json`. `release.json` changes only `verseModel.js`'s binding, `40ef8252…` → `c7faee38013f9d64e915fca63e780afff506fadbd4cb6762c3e798eca26c750f`, which equals the file's sha256 at R2a. The head `a4cf95c3` adds docs only |
| 06:39:55 | P0, legal | `node scripts/checkLegalRelease.mjs`: only the 4 inherited issues (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`). **349** bindings; `assertLegalArtifactIntegrity({verifySources:true})` passes; `activationAllowed=false` |
| 06:40:16 | Tests at R2a | `npx vitest run tests/verseMemberRosterMedia.test.mjs tests/mainBatch5R2MemberRail.test.mjs tests/verseB6S2Governance.test.mjs tests/verseB6Q10ProfileMediaRefusal.test.mjs`: **4 files, 137 tests passed**, exit 0 |
| 06:40:35 | Deploy | `rel.mjs deploy 87ede232… b2e87990-… f02d252d…`: triggered `c4ee5334` at 06:40:38. BUILDING 06:40:48, DEPLOYING 06:44:22, SUCCESS 06:44:33; the guard checks passed at 06:44:34 (variables unchanged, unrelated services unchanged, 0 triggers) |
| 06:44:46 | Checks | Start log as above. `/health` `deployedSha=R2a`, ok. Railway: `c4ee5334` the only active deployment, fingerprint unchanged |
| 06:45:03 | Final health | `deployedSha=R2a`, ok; `poller` registered (the essential workers register on their first run) |

## Disclosures

1. **The GitHub key had expired.** The P0 inputs waited for the owner to reload the SSH agent (`ssh-add -t 24h`). Nothing ran against production in between except the read-only Railway and health readings.
2. **Where the checks ran.** The legal check and the tests ran on a `git archive` export of R2a: `backend-logic`, `shared`, `scripts`, the root `package.json` and all 349 bound files, into a plain directory (`~/rora-r2a-release/src`). There was no git worktree (the whole tree is 2.6 GB) and no change to the repository's configuration.
   - `backend-logic/node_modules` is a symlink to the shared checkout's. R2a's `package.json` and lockfile equal R2's.
   - The tests used placeholder `SUPABASE_URL=http://127.0.0.1:54321` and a non-secret placeholder key. No `.env` exists in the export.
   - The test log's "Error" lines are WARN logs from tests that deliberately exercise failure paths on a fixture Verse.
3. **`essential.account_deletion`.** At P0 it read `failed`: the known, pre-existing copy-review gate, carried as a named issue since the Stage 2 receipt. It was not treated as a P0 mismatch, and this release doesn't touch it.
4. **No SQL was run** (the grant authorizes none beyond P0, and P0 named none). So the platform-heartbeat slot continuity across this redeploy was not read. The start log shows the heartbeat re-armed within the deploy.

## Rollback

API first, to **`b2e87990`** (R2), by the same guarded method (`serviceInstanceDeployV2`, `commitSha=f02d252d…`). There is no schema or data change to undo.

## Appendix A: logs, verbatim

### logs/inputs.txt

````text
### Inputs 2026-10-28T06:39:14Z
origin/server/verse-b6-s2-pfp = a4cf95c34e3a987ad4f9653292a2320027243286
R2a is an ancestor of the branch head
branch head beyond R2a, non-docs paths: 0
  a4cf95c34 docs(verse-members): roster pictures diagnosis and fix report
R2a parent: 46926ccf91acf71c81c435e0d0c370e1aedef56f
R2a commit: 87ede2323246258f94a8b6c5f22a38c820ee956f 2026-10-28T01:27:56-05:00 fix(verse-members): roster pictures go through the Media Gateway
R2a backend-logic tree: d199640fad6ab3a3e959ce884791fa782af677b6
$ git diff --name-only f02d252d 87ede232 -- . ":!docs"
backend-logic/tests/verseMemberRosterMedia.test.mjs
backend-logic/verseArch/verseModel.js
shared/legal/release.json
$ git diff f02d252d 87ede232 -- shared/legal/release.json (changed lines)
-    "backend-logic/verseArch/verseModel.js": "40ef8252b3119e4858702434cb1e4139a8f40603045257aa4c55deb0114974dd",
+    "backend-logic/verseArch/verseModel.js": "c7faee38013f9d64e915fca63e780afff506fadbd4cb6762c3e798eca26c750f",
verseModel.js sha256 at R2a: c7faee38013f9d64e915fca63e780afff506fadbd4cb6762c3e798eca26c750f
 .../tests/verseMemberRosterMedia.test.mjs          | 64 ++++++++++++++++++++++
 backend-logic/verseArch/verseModel.js              | 23 +++++++-
 shared/legal/release.json                          |  2 +-
 3 files changed, 85 insertions(+), 4 deletions(-)
````

### logs/P0-railway.txt

````text
### P0 Railway/health 2026-10-28T06:36:29Z  (project token; Stage 2 fingerprint key)
$ node rel.mjs health
{"at":"2026-10-28T06:36:29.903Z","health":{"httpStatus":200,"status":"ok","deployedSha":"f02d252d59dccdc2b92b4cc285495b340b8ee91f","version":"f02d252d59dc","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":false,"workers":{"poller":"ok","essential.legal_expired_records":"ok","essential.signup_eligibility":"ok","essential.reviewed_admin_records":"ok","essential.closed_rights_records":"ok","essential.audience_snapshots":"ok","essential.safety_media_holds":"ok","essential.account_deletion":"failed","essential.blocked_calls":"ok","essential.learning_cleanup":"ok","essential.action_receipts":"ok","essential.push_retention":"ok","essential.moderation_media":"ok","drift":"ok"},"action_receipts":{"status":"ok","lastStartedAt":"2026-10-28T06:35:43.481Z","lastSucceededAt":"2026-10-28T06:35:43.551Z","scanned":null,"alertCount":null,"processed":0,"halted":false,"totalRuns":363,"successRuns":363}}}
$ node rel.mjs rail
{"at": "2026-10-28T06:36:30.954Z", "automaticApiTriggers": 0, "api": {"latest": {"id": "b2e87990-1ce2-4f57-a73d-a9583957df8c", "status": "SUCCESS", "sha": "f02d252d59dccdc2b92b4cc285495b340b8ee91f", "repo": "iamnaym0ri/rora", "branch": "main", "createdAt": "2026-10-27T18:34:07.819Z"}, "active": [{"id": "b2e87990-1ce2-4f57-a73d-a9583957df8c", "status": "SUCCESS", "sha": "f02d252d59dccdc2b92b4cc285495b340b8ee91f", "repo": "iamnaym0ri/rora", "branch": "main", "createdAt": "2026-10-27T18:34:07.819Z"}]}, "apiVariablesFingerprint": "fdf24c3dcb09c28d"}
````

### logs/P0-legal.txt

````text
### P0 legal check at R2a 2026-10-28T06:39:55Z  (git archive export of R2a: backend-logic, shared, scripts, package.json and the 349 bound files)
$ node scripts/checkLegalRelease.mjs
{"ready":false,"code":"legal_release_not_ready","issues":["release_prerequisites_unresolved","terms_selection_mismatch","privacy_selection_mismatch","release_evidence_incomplete"]}
exit=1
$ assertLegalArtifactIntegrity({verifySources:true}) + binding count
{"bindings":349,"activationAllowed":false,"integrityOk":true,"err":null}
````

### logs/step2-tests.txt

````text
### Step 2: tests at R2a 2026-10-28T06:40:13Z  (export of 87ede232; placeholder SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY; no .env present)
$ SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=placeholder npx vitest run tests/verseMemberRosterMedia.test.mjs tests/mainBatch5R2MemberRail.test.mjs tests/verseB6S2Governance.test.mjs tests/verseB6Q10ProfileMediaRefusal.test.mjs

 RUN  v4.1.11 /home/iamnaym0ri/rora-r2a-release/src/backend-logic

[23:40:16.132] WARN: REDIS_URL not set — rate limiting using in-memory store. This is not suitable for multi-instance deployments. Set REDIS_URL before scaling horizontally.
    service: "rora-backend"
    context: "rateLimit"
[23:40:17.390] WARN: Role holders unreadable; refusing a change that depends on them
    service: "rora-backend"
    verseId: 71
    where: "verseRolesRoutes.holderRows"
    err: {
      "type": "Error",
      "frames": []
    }
[23:40:17.480] WARN: report target summary read failed
    service: "rora-backend"
    verseId: 71
    label: "messages"
    err: {
      "type": "Error",
      "frames": []
    }
[23:40:17.551] ERROR: listReports failed
    service: "rora-backend"
    verseId: 71
    err: {
      "type": "Error",
      "frames": []
    }
[23:40:17.560] ERROR: listVerseAuditEvents failed
    service: "rora-backend"
    verseId: 71
    err: {
      "type": "Error",
      "frames": []
    }
[02:00:00.000] ERROR: patchReport decision function unavailable
    service: "rora-backend"
    verseId: 71
    reportId: 1
    err: {
      "type": "Error",
      "code": "PGRST202",
      "frames": []
    }
[02:00:00.000] ERROR: listVerseAuditEvents failed
    service: "rora-backend"
    verseId: 71
    err: {
      "type": "Error",
      "frames": []
    }
[23:40:17.748] ERROR: patchReport decision failed
    service: "rora-backend"
    reportId: 1
    err: {
      "type": "Error",
      "frames": []
    }
[23:40:17.750] ERROR: patchReport decision function unavailable
    service: "rora-backend"
    verseId: 71
    reportId: 1
    err: {
      "type": "Error",
      "code": "PGRST202",
      "frames": []
    }
[23:40:17.761] ERROR: verseService error
    service: "rora-backend"
    traceId: "tr_1793169617761_8900041818dbc"
    where: "readVerseChannelGrantHandler"
    userId: 7
    extra: {}
    ts: "2026-10-28T06:40:17.761Z"
    err: {
      "type": "Error",
      "code": "PGRST205",
      "frames": []
    }
[23:40:17.762] ERROR: verseService error
    service: "rora-backend"
    traceId: "tr_1793169617762_9dfaa2ecef978"
    where: "readVerseChannelGrantHandler"
    userId: 7
    extra: {}
    ts: "2026-10-28T06:40:17.762Z"
    err: {
      "type": "Error",
      "code": "42P01",
      "frames": []
    }

 Test Files  4 passed (4)
      Tests  137 passed (137)
   Start at  23:40:13
   Duration  4.18s (transform 6.89s, setup 0ms, import 9.19s, tests 2.30s, environment 0ms)

exit=0
````

### logs/step3-deploy.txt

````text
### Step 3: API deploy of R2a 2026-10-28T06:40:35Z  (project token)
$ node rel.mjs deploy 87ede2323246258f94a8b6c5f22a38c820ee956f b2e87990-1ce2-4f57-a73d-a9583957df8c f02d252d59dccdc2b92b4cc285495b340b8ee91f
{"at":"2026-10-28T06:40:36.932Z","step":"preconditions","source":"87ede2323246258f94a8b6c5f22a38c820ee956f","prior":{"id":"b2e87990-1ce2-4f57-a73d-a9583957df8c","status":"SUCCESS","sha":"f02d252d59dccdc2b92b4cc285495b340b8ee91f","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-27T18:34:07.819Z","canRollback":true},"varsBefore":"fdf24c3dcb09c28d","health":{"status":"ok","deployedSha":"f02d252d59dccdc2b92b4cc285495b340b8ee91f"}}
{"at":"2026-10-28T06:40:38.268Z","step":"triggered","deploymentId":"c4ee5334-20d9-4b64-872c-07b17f99f1ee","source":"87ede2323246258f94a8b6c5f22a38c820ee956f"}
{"at":"2026-10-28T06:40:38.454Z","step":"status","deployment":{"id":"c4ee5334-20d9-4b64-872c-07b17f99f1ee","status":"INITIALIZING","sha":"87ede2323246258f94a8b6c5f22a38c820ee956f","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-28T06:40:37.789Z","canRollback":false}}
{"at":"2026-10-28T06:40:48.670Z","step":"status","deployment":{"id":"c4ee5334-20d9-4b64-872c-07b17f99f1ee","status":"BUILDING","sha":"87ede2323246258f94a8b6c5f22a38c820ee956f","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-28T06:40:37.789Z","canRollback":false}}
{"at":"2026-10-28T06:44:22.996Z","step":"status","deployment":{"id":"c4ee5334-20d9-4b64-872c-07b17f99f1ee","status":"DEPLOYING","sha":"87ede2323246258f94a8b6c5f22a38c820ee956f","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-28T06:40:37.789Z","canRollback":false}}
{"at":"2026-10-28T06:44:33.199Z","step":"status","deployment":{"id":"c4ee5334-20d9-4b64-872c-07b17f99f1ee","status":"SUCCESS","sha":"87ede2323246258f94a8b6c5f22a38c820ee956f","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-28T06:40:37.789Z","canRollback":true}}
{"at":"2026-10-28T06:44:34.360Z","step":"PASS","deploymentId":"c4ee5334-20d9-4b64-872c-07b17f99f1ee","deployment":{"id":"c4ee5334-20d9-4b64-872c-07b17f99f1ee","status":"SUCCESS","sha":"87ede2323246258f94a8b6c5f22a38c820ee956f","repo":"iamnaym0ri/rora","branch":"main","createdAt":"2026-10-28T06:40:37.789Z","canRollback":true},"health":{"httpStatus":200,"status":"ok","deployedSha":"87ede2323246258f94a8b6c5f22a38c820ee956f","version":"87ede2323246","checks":{"supabase":"healthy","sessionStore":"healthy","redis":"healthy"},"workersAllOk":true,"workers":{}},"varsUnchanged":true,"unrelatedUnchanged":true,"automaticApiTriggers":0}
exit=0
````

### logs/step3-checks.txt

````text
### Step 3 checks 2026-10-28T06:44:46Z
$ node rel.mjs logs c4ee5334-… "Platform heartbeat armed" "writers are DISABLED" "earliest-tick read failed" "latest-observation read failed"
{"at": "2026-10-28T06:44:46.728Z", "step": null, "error": null, "deploymentId": "c4ee5334-20d9-4b64-872c-07b17f99f1ee", "lines": 23, "first": "2026-10-28T06:44:26.017256331Z", "last": "2026-10-28T06:44:42.521133828Z", "counts": {"Platform heartbeat armed": 1, "writers are DISABLED": 0, "earliest-tick read failed": 0, "latest-observation read failed": 0}}
   Platform heartbeat armed | 2026-10-28T06:44:26.173122950Z info Platform heartbeat armed
$ node rel.mjs health
{"httpStatus": 200, "status": "ok", "deployedSha": "87ede2323246258f94a8b6c5f22a38c820ee956f", "checks": {"supabase": "healthy", "sessionStore": "healthy", "redis": "healthy"}, "workersAllOk": true, "workers": {}}
$ node rel.mjs rail
{"at": "2026-10-28T06:44:47.941Z", "automaticApiTriggers": 0, "api": {"latest": {"id": "c4ee5334-20d9-4b64-872c-07b17f99f1ee", "status": "SUCCESS", "sha": "87ede2323246258f94a8b6c5f22a38c820ee956f", "repo": "iamnaym0ri/rora", "branch": "main", "createdAt": "2026-10-28T06:40:37.789Z"}, "active": [{"id": "c4ee5334-20d9-4b64-872c-07b17f99f1ee", "status": "SUCCESS", "sha": "87ede2323246258f94a8b6c5f22a38c820ee956f", "repo": "iamnaym0ri/rora", "branch": "main", "createdAt": "2026-10-28T06:40:37.789Z"}]}, "apiVariablesFingerprint": "fdf24c3dcb09c28d"}
````

### logs/final-health.txt

````text
{"at": "2026-10-28T06:45:03.045Z", "httpStatus": 200, "status": "ok", "deployedSha": "87ede2323246258f94a8b6c5f22a38c820ee956f", "workersAllOk": true, "workers": {"poller": "ok"}}
````

## Appendix B: tool

`tools/rel.mjs` sha256 `7ac58dbfcaf26c7365da80d3ba9881ae526bcf61dc3ec07dad2b31f19cc126bd` (the Stage 2 `rel.mjs` with a new header and user agent; the same fingerprint key, which is not published).

````js
// R2a roster-pictures release helper (operator session, owner grant 2026-10-28; the Stage 2 rel.mjs, same fingerprint key
// and a start-log check). Modeled on
// docs/reports/feed-batch2-release-evidence/execution-record/{runtime,deploy-api}.mjs.
// Never prints tokens, connection strings or variable values.
//   node rel.mjs health
//   node rel.mjs rail                          -> triggers, API active/latest deployments, variable fingerprint
//   node rel.mjs envnames <NAME>...           -> whether each variable NAME exists on the API (never its value)
//   node rel.mjs dep <deploymentId>            -> one deployment (status, commitHash, canRollback)
//   node rel.mjs logs <deploymentId> <pattern>...  -> per pattern: count and the matching log lines only (never the rest)
//   node rel.mjs deploy <sha> <priorDeploymentId> <priorSha>
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire('/home/iamnaym0ri/projects/rora/backend-logic/package.json');
const local = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
// 2026-10-22: the .env BUILD_RAILWAY_TOKEN answers Not Authorized; RAIL_TOKEN=cli uses the Railway CLI login instead
// (~/.railway/config.json user.accessToken, else user.token), refreshed by `railway login` / `railway whoami`.
const cliUser = () => JSON.parse(fs.readFileSync('/home/iamnaym0ri/.railway/config.json', 'utf8')).user || {};
const TOKEN = process.env.RAIL_TOKEN === 'cli' ? (cliUser().accessToken || cliUser().token) : local.BUILD_RAILWAY_TOKEN;
// The owner's replacement BUILD_RAILWAY_TOKEN (2026-10-22) is a PROJECT token (project 694d97d3, env 85b92c97): Railway
// takes it in the Project-Access-Token header, not as a Bearer. RAIL_TOKEN=cli keeps the Bearer CLI login.
const AUTH = process.env.RAIL_TOKEN === 'cli' ? { authorization: `Bearer ${TOKEN}` } : { 'project-access-token': TOKEN };
const P = '694d97d3-76cc-4fac-a1e0-1c376221b722', E = '85b92c97-449a-42ec-9919-0be2d81e43b8', API = '6c69ae7e-7a42-40a1-9cf7-45936d7e298c';
// This session's fingerprint key (the MAIN-B5 key was in a wiped scratchpad). P0 records the baseline with it.
const KEY = new URL('./fingerprint-key', import.meta.url).pathname;
const must = (v, label) => { if (!v) throw Error(label); };
const now = () => new Date().toISOString();
const out = (o) => console.log(JSON.stringify({ at: now(), ...o }));

async function gql(query, variables = {}) {
  const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST',
    headers: { ...AUTH, 'content-type': 'application/json', 'user-agent': 'Rora-R2a-owner-granted-release/1' },
    body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(30000) });
  const b = await r.json();
  must(r.ok && !b.errors, 'Railway request failed: ' + (b.errors?.[0]?.message || r.status));
  return b.data;
}
function fingerprint(v) {
  if (!fs.existsSync(KEY)) fs.writeFileSync(KEY, crypto.randomBytes(32), { mode: 0o600 });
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
async function health() {
  const r = await fetch('https://api.rorasocial.com/health', { signal: AbortSignal.timeout(30000) });
  const b = await r.json();
  const workers = Object.fromEntries(Object.entries(b.workers || {}).map(([k, w]) => [k, w.status]));
  return { httpStatus: r.status, status: b.status, deployedSha: b.deployedSha, version: b.version, checks: b.checks, workersAllOk: Object.values(workers).every((s) => s === 'ok'),
    workers, action_receipts: b.workers?.['essential.action_receipts'] };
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
  else if (cmd === 'logs') {
    const [id, ...patterns] = a; must(id && patterns.length, 'usage: logs <deploymentId> <pattern>...');
    const logs = (await gql('query($d:String!,$l:Int){deploymentLogs(deploymentId:$d,limit:$l){timestamp message severity}}', { d: id, l: 5000 })).deploymentLogs || [];
    const hits = Object.fromEntries(patterns.map((pt) => [pt, logs.filter((l) => String(l.message || '').includes(pt)).map((l) => ({ at: l.timestamp, severity: l.severity, message: String(l.message).slice(0, 300) }))]));
    out({ deploymentId: id, lines: logs.length, first: logs[0]?.timestamp ?? null, last: logs.at(-1)?.timestamp ?? null, counts: Object.fromEntries(Object.entries(hits).map(([k, v]) => [k, v.length])), hits });
  }
  else if (cmd === 'deploy') {
    const [S, PRIOR, OLD] = a; must(/^[0-9a-f]{40}$/.test(S) && PRIOR && /^[0-9a-f]{40}$/.test(OLD), 'usage: deploy <sha40> <priorDeploymentId> <priorSha40>');
    must(await triggers() === 0, 'Automatic API deployment trigger present');
    const varsBefore = fingerprint(await variables());
    const before = await services(); const api = before.find((s) => s.id === API);
    must(api.active.some((d) => d.id === PRIOR && d.sha === OLD), 'Prior deployment is not the active one');
    const p = await deployment(PRIOR); must(p.canRollback, 'Prior deployment rollback no longer available');
    const h0 = await health(); must(h0.status === 'ok' && h0.deployedSha === OLD, 'Health is not ok on the prior sha before deploy');
    out({ step: 'preconditions', source: S, prior: safe(p), varsBefore, health: { status: h0.status, deployedSha: h0.deployedSha } });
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
    for (let i = 0; i < 36; i++) { h = await health(); if (h.httpStatus === 200 && h.status === 'ok' && h.deployedSha === S) break; await new Promise((r) => setTimeout(r, 5000)); }
    must(h.httpStatus === 200 && h.status === 'ok' && h.deployedSha === S, 'Health/source verification failed: ' + JSON.stringify({ s: h.status, sha: h.deployedSha }));
    const varsAfter = fingerprint(await variables()); must(varsAfter === varsBefore, 'API variables changed during deploy');
    const after = await services(); must(JSON.stringify(unrelated(after)) === JSON.stringify(unrelated(before)), 'Unrelated service deployments changed');
    out({ step: 'PASS', deploymentId: id, deployment: done, health: h, varsUnchanged: true, unrelatedUnchanged: true, automaticApiTriggers: await triggers() });
  } else { console.error('usage: health | rail | dep <id> | deploy <sha> <prior> <priorSha>'); process.exitCode = 2; }
} catch (e) { out({ step: 'FAIL', error: e.message }); process.exitCode = 1; }
````
