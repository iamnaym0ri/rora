// Assembly read-only baseline: /health and Railway deployment metadata only.
// CLI credential is read at use, never printed; no backend .env or variable query.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const healthResponse = await fetch('https://api.rorasocial.com/health', { signal: AbortSignal.timeout(30000) });
const h = await healthResponse.json();
const user = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.railway/config.json'), 'utf8')).user || {};
const token = user.accessToken || user.token;
if (!token) throw new Error('Railway CLI login unavailable');
const query = 'query($p:String!){project(id:$p){environments{edges{node{id serviceInstances{edges{node{serviceId serviceName activeDeployments{id status createdAt meta}}}}}}}}}';
const response = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables: { p: '694d97d3-76cc-4fac-a1e0-1c376221b722' } }), signal: AbortSignal.timeout(30000) });
const payload = await response.json();
if (!response.ok || payload.errors) throw new Error(`Railway metadata read failed (${response.status}): ` + (payload.errors || []).map(e => /^(Syntax Error|Cannot query field)/.test(e.message || "") ? e.message : "read refused").join("; "));
const env = payload.data.project.environments.edges.find(e => e.node.id === '85b92c97-449a-42ec-9919-0be2d81e43b8').node;
const services = env.serviceInstances.edges.map(({node:s}) => ({name:s.serviceName,id:s.serviceId,active:s.activeDeployments.map(d => ({id:d.id,status:d.status,sha:d.meta?.commitHash ?? null}))}));
const result = { at:new Date().toISOString(), productionWrites:0, health:{httpStatus:healthResponse.status,status:h.status,deployedSha:h.deployedSha,workerStatus:Object.fromEntries(Object.entries(h.workers||{}).map(([k,v])=>[k,v.status]))}, services };
process.stdout.write(JSON.stringify(result,null,2)+'\n');
