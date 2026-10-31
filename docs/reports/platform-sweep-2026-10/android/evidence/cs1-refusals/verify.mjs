import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const here = fileURLToPath(new URL('.', import.meta.url));
const read = path => readFileSync(resolve(root, path));
const json = path => JSON.parse(read(path).toString('utf8').replace(/^\uFEFF/, ''));
const hash = value => createHash('sha256').update(value).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const prefix = 'docs/reports/platform-sweep-2026-10/android/evidence/cs1-refusals/';
const base = '3eef61b3212a2a24bbebf739abd1d13b20a643ce';
const inputs = json(prefix + 'inputs.json');
for (const input of inputs) assert.equal(hash(execFileSync('git', ['show', `${input.commit}:${input.path}`], { cwd: root })), input.sha256);
assert.equal(hash(read(prefix + 'cs1-scan-contract.json')), inputs.at(-1).sha256);
assert.equal(inputs.at(-1).sha256, 'a66c844cd3170d130e5c5c317b32d4cd1d6fe87c7dd31f2a252d6ae454b8a8fa');
assert.equal(json(prefix + 'cs1-scan-contract.json').version, 'cs1-scan-2026-10-30.1');
const legal = json('shared/legal/release.json');
assert.equal(legal.activationAllowed, false);
for (const [path, expected] of Object.entries(legal.sourceBindings)) assert.equal(hash(read(path)), expected, path);
const request = json('docs/reports/platform-sweep-2026-10/android/legal-binding-request.json');
for (const [path, entry] of Object.entries(request.files)) { assert.equal(hash(read(path)), entry.required); assert.equal(entry.current, entry.required); }
for (const dir of ['rora-frontend', 'rora-landing', 'rora-waitlist']) assert.equal(json(dir + '/vercel.json').git.deploymentEnabled, false);
assert.equal(git('diff', '--name-only', base, '--', 'backend-logic', 'rora-admin-portal', 'shared', 'rora-frontend/ios', 'rora-frontend/package-lock.json', 'docs/reports/platform-sweep-2026-10/android/social-ledger.md'), '');
const browser = json(prefix + 'browser-results.json');
assert.deepEqual(browser, { checks: 49, errors: [], external: 0, realApi: 0 });
const node = read(prefix + 'node-final-after.txt').toString('utf8');
assert.match(node, /pass 83/); assert.match(node, /fail 0/);
assert.equal(read(prefix + 'lint.txt').toString('utf8').trim(), '');
const contracts = json(prefix + 'channel-contracts.json');
assert.equal(Object.values(contracts.checks).reduce((n, r) => n + r.pass, 0), 33);
const paths = git('diff', '--name-only', base, '--', 'rora-frontend/src').split('\n').filter(Boolean);
for (const path of paths) assert.ok(!read(path).toString('utf8').includes('platform-sweep-cs1'), `no production fixture import: ${path}`);
const result = { status: 'pass', at: new Date().toISOString(), base, fixtureSource: inputs.at(-1).commit,
  contractSha256: inputs.at(-1).sha256, proof: 'source and isolated fixture only',
  nodeTests: 83, channelContractChecks: 33, browser, legalBindings: Object.keys(legal.sourceBindings).length,
  cumulativeBindings: Object.keys(request.files).length, boundFileChanges: 0, guardedBuild: 'not run for this progress chunk',
  changedProductFiles: Object.fromEntries(paths.map(path => [path, hash(read(path))])),
  limits: ['Remaining Main/Aesthetic/Reader/Showcase/profile/Verse DM refusal consumption needs the next client chunk',
    'No later server source incorporated; no production or physical proof', 'No install/build/deploy/env change/social action',
    'Canonical PS-SAFE-API-906 remains open; this is partial client implementation'] };
writeFileSync(resolve(here, 'verification.json'), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ ...result, changedProductFiles: paths }) + '\n');
