// Owner-authorized website release (2.2.16, 12 Nov 2026; the 2.2.14 tool unchanged). One production POST, exact Git
// source, unchanged project settings. No Railway, environment or phone action.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.dirname(fileURLToPath(import.meta.url));
const source = process.argv[2];
if (!/^[a-f0-9]{40}$/.test(source || '')) throw Error('Expected exact commit SHA');
const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0';
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const before = JSON.parse(fs.readFileSync(path.join(out, 'vercel-before.json')));
const checks = JSON.parse(fs.readFileSync(path.join(out, 'checks-complete.json')));
if (checks.sha !== source || !checks.passed) throw Error('Candidate checks do not match');
const ci = JSON.parse(fs.readFileSync(path.join(out, 'ci.json'))).ci;
if (!ci?.ok || ci.sha !== source) throw Error('Hosted release CI must pass on the exact source');
const requestFile = path.join(out, 'deployment-request.json');
if (fs.existsSync(requestFile)) throw Error('An attempt is already recorded. Inspect provider state; do not redeploy speculatively.');
const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
const read = async resource => {
  const response = await fetch(`https://api.vercel.com${resource}${resource.includes('?') ? '&' : '?'}teamId=${team}`, { headers, signal: AbortSignal.timeout(30000) });
  const body = await response.json();
  if (!response.ok) throw Error(`Vercel read HTTP ${response.status}: ${body.error?.code}`);
  return body;
};
const p = await read(`/v9/projects/${project}`);
if (p.targets?.production?.id !== before.production.id || p.accountId !== team || p.rootDirectory !== 'rora-frontend' || p.link?.repoId !== 1120928789) throw Error('Project or production baseline changed');
const body = { name: 'rora', project, target: 'production', gitSource: { type: 'github', repoId: 1120928789, ref: 'main', sha: source } };
fs.writeFileSync(requestFile, JSON.stringify({ at: new Date().toISOString(), body, rollback: before.production.id }, null, 2) + '\n', { flag: 'wx' });
const response = await fetch(`https://api.vercel.com/v13/deployments?teamId=${team}`, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
const created = await response.json();
if (!response.ok || !created.id) {
  fs.writeFileSync(path.join(out, 'deployment-failure.json'), JSON.stringify({ http: response.status, code: created.error?.code, message: created.error?.message }, null, 2) + '\n');
  throw Error(`Deployment creation failed: HTTP ${response.status}`);
}
fs.writeFileSync(path.join(out, 'deployment-created.json'), JSON.stringify({ id: created.id, url: created.url }, null, 2) + '\n');
console.log(JSON.stringify({ step: 'created', id: created.id, url: created.url }));
let last = '';
const deadline = Date.now() + 15 * 60 * 1000;
while (Date.now() < deadline) {
  const d = await read(`/v13/deployments/${created.id}`);
  const receipt = { at: new Date().toISOString(), id: d.id, projectId: d.projectId, state: d.readyState, target: d.target, url: d.url, aliases: d.alias, source: d.gitSource?.sha || d.meta?.githubCommitSha, ref: d.gitSource?.ref || d.meta?.githubCommitRef };
  fs.writeFileSync(path.join(out, 'deployment.json'), JSON.stringify(receipt, null, 2) + '\n');
  if (receipt.source && receipt.source !== source) throw Error('Provider source mismatch');
  if (d.readyState !== last) { console.log(JSON.stringify(receipt)); last = d.readyState; }
  if (['READY', 'ERROR', 'CANCELED'].includes(d.readyState)) {
    if (d.readyState !== 'READY') throw Error(`Deployment ${d.readyState}`);
    process.exit(0);
  }
  await new Promise(resolve => setTimeout(resolve, 10000));
}
throw Error('Deployment completion timeout; inspect the recorded deployment before further action.');
