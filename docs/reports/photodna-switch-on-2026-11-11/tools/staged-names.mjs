// Staged (not yet applied) Railway changes for the production environment: service names and VARIABLE NAMES only.
// Values are dropped in memory before anything is printed. Read-only.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const user = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.railway/config.json'), 'utf8')).user || {};
const token = user.accessToken || user.token;
const E = '85b92c97-449a-42ec-9919-0be2d81e43b8';
const SERVICES = { '6c69ae7e-7a42-40a1-9cf7-45936d7e298c': 'rora (API)', 'd1aadb19-79ef-4302-a31b-efa420cf9b0d': 'push dispatcher', '93baea88': 'adorable-analysis' };
const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST',
  headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'Rora-owner-granted-release/2' },
  body: JSON.stringify({ query: 'query($e:String!){ environmentStagedChanges(environmentId:$e){ id status patch } }', variables: { e: E } }) });
const b = await r.json();
if (b.errors) { console.log(JSON.stringify({ error: b.errors[0].message })); process.exit(1); }
const staged = b.data?.environmentStagedChanges;
const patch = staged?.patch || {};
const names = {};
for (const [serviceId, svc] of Object.entries(patch.services || {})) {
  const label = SERVICES[serviceId] || Object.entries(SERVICES).find(([k]) => serviceId.startsWith(k))?.[1] || serviceId.slice(0, 8);
  const vars = svc?.variables || {};
  names[label] = Object.keys(vars).sort().map((k) => (vars[k] === null ? `${k} (removed)` : k));
  const other = Object.keys(svc || {}).filter((k) => k !== 'variables');
  if (other.length) names[label + ' other staged keys'] = other;
}
const envVars = Object.keys(patch.sharedVariables || patch.variables || {});
console.log(JSON.stringify({ at: new Date().toISOString(), status: staged?.status ?? null, services: names, ...(envVars.length ? { sharedVariableNames: envVars.sort() } : {}) }, null, 1));
