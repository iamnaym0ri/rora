// Read-only: every service's deploy triggers (branch, repo, watch paths) and its active deployment's commit.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const u = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.railway/config.json'), 'utf8')).user;
const gql = async (query, variables) => { const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { authorization: 'Bearer ' + (u.accessToken || u.token), 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) }); const b = await r.json(); if (b.errors) throw Error(b.errors[0].message); return b.data; };
const P = '694d97d3-76cc-4fac-a1e0-1c376221b722', E = '85b92c97-449a-42ec-9919-0be2d81e43b8';
const d = await gql('query($p:String!){project(id:$p){environments{edges{node{id serviceInstances{edges{node{serviceId serviceName rootDirectory watchPatterns source{repo} activeDeployments{meta}}}}}}}}}', { p: P });
const env = d.project.environments.edges.map((e) => e.node).find((n) => n.id === E);
for (const { node: s } of env.serviceInstances.edges) {
  let trig = [];
  try { trig = (await gql('query($p:String!,$e:String!,$s:String!){deploymentTriggers(projectId:$p,environmentId:$e,serviceId:$s){edges{node{branch repository checkSuites}}}}', { p: P, e: E, s: s.serviceId })).deploymentTriggers.edges.map((x) => x.node); } catch (e) { trig = ['(' + e.message + ')']; }
  console.log(JSON.stringify({ service: s.serviceName, repo: s.source?.repo || null, root: s.rootDirectory || null, watch: s.watchPatterns || [], triggers: trig, active: (s.activeDeployments || []).map((a) => `${a.meta?.branch || '-'}@${String(a.meta?.commitHash || '').slice(0, 8)}`) }));
}
