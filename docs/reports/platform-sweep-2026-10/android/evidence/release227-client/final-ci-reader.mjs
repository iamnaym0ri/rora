// Read-only push-run verification. Credentials stay in process memory.
// Run from the repository root: node <this-file> <40-hex-head> <receipt.json>
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [sha, output] = process.argv.slice(2);
if (!/^[a-f0-9]{40}$/.test(sha || '') || !output) throw Error('Exact head and receipt path required');
const { readCi } = await import(pathToFileURL(resolve('infra/release/ciGate.mjs')));
const credential = execFileSync('git', ['credential', 'fill'], {
  input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8',
  env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, stdio: ['pipe', 'pipe', 'ignore'],
});
const token = credential.split(/\r?\n/).find(line => line.startsWith('password='))?.slice(9);
if (!token) throw Error('GitHub read credential unavailable');
const receipt = await readCi({ sha, token });
receipt.readAt = new Date().toISOString();
receipt.urls = receipt.workflows.filter(row => row.run)
  .map(row => `https://github.com/iamnaym0ri/rora/actions/runs/${row.run}`);
writeFileSync(output, JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify(receipt) + '\n');
