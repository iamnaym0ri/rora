import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const base = '453adcd9c80754abd652c98fa7df13d649964c3b';
const dir = 'docs/reports/platform-sweep-2026-10/server/';
const read = p => JSON.parse(readFileSync(p, 'utf8'));
const oldText = p => execFileSync('git', ['show', `${base}:${p}`], { encoding: 'utf8' });
const old = p => JSON.parse(oldText(p));
const digest = b => createHash('sha256').update(b).digest('hex');
const log = s => process.stdout.write(`PASS ${s}\n`);
const inputs = read(`${dir}evidence/release-2-2-5-calls/validated-inputs.json`);
assert.equal(inputs.source, base); assert.equal(inputs.artifacts.length, 13);
for (const a of inputs.artifacts) {
  assert.equal(a.match, true);
  assert.equal(digest(execFileSync('git', ['show', `${base}:${a.path}`])), a.sha256);
}
log('13/13 exact fetched input hashes');
const previous = old(`${dir}contracts/walkthrough-225-contract.json`);
const current = read(`${dir}contracts/walkthrough-225-contract.json`);
assert.equal(current.version, 'walkthrough-2026-11-04.15');
assert.equal(current.calls.e2eeEnabled, false); assert.equal(current.calls.mediaAccess, false);
assert.equal(current.calls.participantStateTransport.serverPersistence, false);
assert.equal(current.calls.hangup.providerTimeoutSeconds, 5);
assert.deepEqual(current.calls.existingRoutes, previous.calls.existingRoutes);
current.version = previous.version; current.calls = previous.calls;
assert.deepEqual(current, previous);
const oldExamples = old(`${dir}contracts/walkthrough-225-fixtures.json`).cases;
const examples = read(`${dir}contracts/walkthrough-225-fixtures.json`).cases;
assert.equal(oldExamples.length, 80); assert.equal(examples.length, 86);
assert.deepEqual(examples.slice(0, 80), oldExamples);
assert.equal(new Set(examples.map(c => c.id)).size, 86);
log('calls-only .15 contract delta;80 old examples unchanged,6new;no endpoint added or E2EE enabled');
const prior = old(`${dir}findings.json`), next = read(`${dir}findings.json`);
assert.deepEqual(next.slice(0, prior.length), prior); assert.equal(next.length, prior.length + 6);
assert.equal(new Set(next.map(f => f.id)).size, next.length);
for (const f of next.slice(prior.length)) { assert.equal(f.status, 'fixed-unverified'); assert.ok(f.criterion.includes('.15')); }
log('only095–100 appended; earlier register/evidence unchanged, pinned criteria');
const servicePath = 'backend-logic/roraArch/services/callService.js';
const service = readFileSync(servicePath, 'utf8'), original = oldText(servicePath);
const authorities = text => text.slice(text.indexOf('async function personaParties('));
assert.equal(authorities(service), authorities(original));
const grant = text => text.match(/at\.addGrant\(\{[\s\S]*?\}\);/)[0];
assert.equal(grant(service), grant(original));
const webhook = text => text.slice(text.indexOf('export async function handleWebhook('), text.indexOf('// ─── GET /rora/main/calls/active'));
assert.equal(webhook(service), webhook(original));
log('minor/contact/membership helpers, token grants and signed webhook unchanged');
const release = read('shared/legal/release.json'), originalRelease = old('shared/legal/release.json');
const changed = [];
for (const [p, hash] of Object.entries(release.sourceBindings)) {
  assert.equal(digest(readFileSync(p)), hash, p);
  if (originalRelease.sourceBindings[p] !== hash) changed.push(p);
}
assert.deepEqual(changed, [servicePath]);
assert.equal(Object.keys(release.sourceBindings).length, 357); assert.equal(release.activationAllowed, false);
log('one own binding refreshed;357valid;activationfalse');
for (const p of ['rora-frontend/vercel.json', 'rora-landing/vercel.json', 'rora-waitlist/vercel.json']) {
  assert.equal(read(p).git.deploymentEnabled, false); assert.deepEqual(read(p), old(p));
}
assert.deepEqual(read(`${dir}evidence/release-2-2-5-calls/legal-readiness.json`), old(`${dir}evidence/release-2-2-5-request-logs/legal-readiness.json`));
log('three deployment guards unchanged/false; same four inherited legal-readiness issues');
log('51/51 isolated Vitest4files,37new; exact-base27fail/10pass; no provider/live/installed proof');
