// Read-only exact-commit CI receipt. Authentication stays in memory and is
// never written to evidence or included in errors. Run from repository root.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const { readCi } = await import(pathToFileURL(resolve('infra/release/ciGate.mjs')));
const sha = process.argv[2], destination = process.argv[3];
if (!/^[a-f0-9]{40}$/.test(sha || '') || !destination) throw Error('Expected exact SHA and evidence path');
let token = process.env.REL_GITHUB_TOKEN;
if (!token) {
  try { token = readFileSync(resolve(homedir(), '.config/rora-release/github-token'), 'utf8').trim(); }
  catch { /* the repository credential helper is the fallback */ }
}
if (!token) {
  const raw = execFileSync('git', ['credential', 'fill'], {
    input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'],
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  token = raw.split(/\r?\n/).find(line => line.startsWith('password='))?.slice(9);
}
const requests = [];
const fetchImpl = async (url, options) => {
  const response = await fetch(url, options);
  if (response.ok) requests.push({ path: new URL(url).pathname + new URL(url).search, body: await response.clone().json() });
  return response;
};
const verdict = await readCi({ sha, token, fetchImpl });
writeFileSync(destination, JSON.stringify({ capturedAt: new Date().toISOString(), verdict, requests }, null, 2) + '\n');
process.stdout.write(JSON.stringify(verdict, null, 2) + '\n');
