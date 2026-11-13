// Guarded deploy of the embed worker (Railway service `adorable-analysis`, root /embed-worker) to one commit, the
// same GraphQL mutation rel.mjs uses for the API (serviceInstanceDeployV2). Refuses unless the CI gate is green on
// that exact commit (rel.mjs ci) and the live worker is the expected prior. Prints ids and statuses only.
//   node deploy-worker.mjs <sha40> <priorDeploymentId> <priorSha40>
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const [sha, priorId, priorSha] = process.argv.slice(2);
if (!/^[0-9a-f]{40}$/.test(sha || '') || !/^[0-9a-f]{40}$/.test(priorSha || '') || !priorId) { console.error('usage: <sha40> <priorDeploymentId> <priorSha40>'); process.exit(2); }
const P = '694d97d3-76cc-4fac-a1e0-1c376221b722', E = '85b92c97-449a-42ec-9919-0be2d81e43b8', S = '93baea88-56c5-4451-b0dd-e87c3256c05a';
const u = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.railway/config.json'), 'utf8')).user;
const gql = async (query, variables) => { const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { authorization: 'Bearer ' + (u.accessToken || u.token), 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) }); const b = await r.json(); if (b.errors) throw Error(b.errors[0].message); return b.data; };
const out = (o) => console.log(JSON.stringify({ at: new Date().toISOString(), ...o }));
const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../..');
const ci = JSON.parse(execFileSync('node', [path.join(repo, 'infra/release/rel.mjs'), 'ci', sha], { encoding: 'utf8' }).trim().split('\n').pop()).ci;
if (!ci.ok) { out({ step: 'FAIL', error: 'CI gate refused', reasons: ci.reasons }); process.exit(1); }
const deps = (await gql('query($i:DeploymentListInput!){deployments(input:$i,first:5){edges{node{id status meta createdAt}}}}', { i: { projectId: P, environmentId: E, serviceId: S } })).deployments.edges.map((e) => e.node);
// The worker sleeps when idle (Railway serverless); a sleeping deployment is the live one.
const live = deps.find((d) => d.status === 'SUCCESS' || d.status === 'SLEEPING');
if (!live || live.id !== priorId || live.meta?.commitHash !== priorSha) { out({ step: 'FAIL', error: 'live worker is not the expected prior', live: live && { id: live.id, sha: live.meta?.commitHash } }); process.exit(1); }
out({ step: 'preconditions', ci: 'green', prior: { id: live.id, sha: live.meta.commitHash } });
const id = (await gql('mutation($s:String!,$e:String!,$c:String!){serviceInstanceDeployV2(serviceId:$s,environmentId:$e,commitSha:$c)}', { s: S, e: E, c: sha })).serviceInstanceDeployV2;
out({ step: 'triggered', deploymentId: id, sha });
