// Read only the failed frontend job; persist selected freeze diagnostics, not raw logs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const input = process.argv[2];
if (!['ci-prior-source.json','ci-exact-head.json'].includes(input)) throw new Error('Receipt name required');
const receipt = JSON.parse(fs.readFileSync(new URL(input, import.meta.url), 'utf8'));
const job = receipt.runs.flatMap(r => r.jobs).find(j => j.name === 'Frontend Lint And Build' && j.conclusion === 'failure');
if (!job) throw new Error('No failed frontend job in receipt');
const credential = path.join(os.homedir(), '.config/rora-release/github-token');
if ((fs.statSync(credential).mode & 0o077) !== 0) throw new Error('Credential is not private');
const token = fs.readFileSync(credential, 'utf8').trim();
const response = await fetch(`https://api.github.com/repos/iamnaym0ri/rora/actions/jobs/${job.id}/logs`, {
  method:'GET', redirect:'manual', signal:AbortSignal.timeout(30000),
  headers:{accept:'application/vnd.github+json',authorization:`Bearer ${token}`,'x-github-api-version':'2022-11-28'},
});
let bodyResponse = response;
if (response.status === 302) {
  const location = new URL(response.headers.get('location'));
  if (location.protocol !== 'https:') throw new Error('Unexpected log transport');
  // Never forward the GitHub credential or print the signed download URL.
  bodyResponse = await fetch(location, { method:'GET', redirect:'error', signal:AbortSignal.timeout(30000) });
}
const lines = bodyResponse.ok ? (await bodyResponse.text()).split('\n').filter(l => /✗ |Command Panel freeze \(Phase|Error: Process completed/.test(l)).map(l => l.replaceAll(token,'[REDACTED]')) : [];
const result = { source:receipt.source, jobId:job.id, method:'GET', apiStatus:response.status, logStatus:bodyResponse.status, selectedLines:lines };
fs.writeFileSync(new URL(input.replace('.json','-freeze-log.json'), import.meta.url), JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify(result)+'\n');
