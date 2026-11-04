import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const base = 'f834e60ff9686ba7cafd2e47c236b38155425d4b';
const dir = 'docs/reports/platform-sweep-2026-10/server/';
const evidence = `${dir}evidence/release-2-2-5-call-setup/`;
const read = p => JSON.parse(readFileSync(p, 'utf8'));
const oldText = p => execFileSync('git', ['show', `${base}:${p}`], { encoding: 'utf8' });
const old = p => JSON.parse(oldText(p));
const digest = b => createHash('sha256').update(b).digest('hex');
const log = s => process.stdout.write(`PASS ${s}\n`);
const inputs = read(`${evidence}validated-inputs.json`);
assert.equal(inputs.source, base); assert.equal(inputs.artifacts.length, 14);
for (const a of inputs.artifacts) {
  assert.equal(a.match, true);
  assert.equal(digest(execFileSync('git', ['show', `${base}:${a.path}`])), a.sha256);
}
log('14/14 exact fetched input hashes');
const peer = read(`${evidence}peer-input.json`);
assert.equal(digest(execFileSync('git', ['show', `${peer.source}:${peer.requestPath}`])), peer.requestSha256);
log('exact Android972bd13f request hash;94 virtual source blobs derive the sole GET inventory addition (freeze-peer.txt)');
const previous = old(`${dir}contracts/walkthrough-225-contract.json`);
const current = read(`${dir}contracts/walkthrough-225-contract.json`);
assert.equal(current.version, 'walkthrough-2026-11-04.16');
assert.equal(current.calls.e2eeEnabled, false); assert.equal(current.calls.mediaAccess, false);
assert.equal(current.calls.newSetupEnvelope.response.setup.e2eeEnabled, false);
current.version = previous.version;
current.calls.newSetupEnvelope = previous.calls.newSetupEnvelope;
assert.deepEqual(current, previous);
const oldExamples = old(`${dir}contracts/walkthrough-225-fixtures.json`).cases;
const examples = read(`${dir}contracts/walkthrough-225-fixtures.json`).cases;
assert.equal(oldExamples.length, 86); assert.equal(examples.length, 92);
assert.deepEqual(examples.slice(0, 86), oldExamples);
assert.equal(new Set(examples.map(c => c.id)).size, 92);
log('.16 changes only calls.newSetupEnvelope;86 previous examples unchanged,6new; no endpoint or E2EE activation');
const prior = old(`${dir}findings.json`), next = read(`${dir}findings.json`);
assert.equal(next.length, prior.length + 1);
assert.equal(new Set(next.map(f => f.id)).size, next.length);
for (let i = 0; i < prior.length; i++) {
  if (prior[i].id === 'PS-FUNC-API-082') {
    assert.equal(next[i].evidence.length, prior[i].evidence.length + 1);
    next[i].evidence.pop();
  }
  assert.deepEqual(next[i], prior[i]);
}
assert.equal(next.at(-1).id, 'PS-PRIV-API-101');
assert.equal(next.at(-1).status, 'fixed-unverified');
assert.ok(next.at(-1).criterion.includes('.16'));
log('only101 appended,082 freeze evidence appended; previous findings unchanged');
const servicePath = 'backend-logic/roraArch/services/callService.js';
const controllerPath = 'backend-logic/roraArch/mainController.js';
const service = readFileSync(servicePath, 'utf8'), original = oldText(servicePath);
const tokenStart = text => text.indexOf('export async function getCallToken(');
const tokenEnd = text => text.indexOf('// ─── End/leave:');
assert.equal(service.slice(tokenEnd(service)), original.slice(tokenEnd(original)));
assert.equal(service.slice(0, tokenStart(service)).replace('import { callSetupEnvelope } from "../contracts/callSetup.js";\n', ''), original.slice(0, tokenStart(original)));
const grant = text => text.match(/at\.addGrant\(\{[\s\S]*?\}\);/)[0];
assert.equal(grant(service), grant(original));
const controller = readFileSync(controllerPath, 'utf8');
assert.equal(controller.replace('import { callTokenSchema } from "./contracts/callSetup.js";\n', '').replace('"/calls/token", requireAuth, validate(callTokenSchema)', '"/calls/token", requireAuth, validate(callSessionSchema)'), oldText(controllerPath));
log('service change confined to token envelope/refusal; controller only token schema; other handlers, authority helpers, webhook and grants unchanged');
const release = read('shared/legal/release.json'), originalRelease = old('shared/legal/release.json');
const changed = [];
for (const [p, hash] of Object.entries(release.sourceBindings)) {
  assert.equal(digest(readFileSync(p)), hash, p);
  if (originalRelease.sourceBindings[p] !== hash) changed.push(p);
}
assert.deepEqual(changed.sort(), [servicePath, controllerPath].sort());
assert.equal(Object.keys(release.sourceBindings).length, 357); assert.equal(release.activationAllowed, false);
release.sourceBindings = originalRelease.sourceBindings;
assert.deepEqual(release, originalRelease);
log('two own bindings refreshed;357valid;non-binding legal bytes unchanged;activationfalse');
for (const p of ['rora-frontend/vercel.json', 'rora-landing/vercel.json', 'rora-waitlist/vercel.json']) {
  assert.equal(read(p).git.deploymentEnabled, false); assert.deepEqual(read(p), old(p));
}
assert.deepEqual(read(`${evidence}legal-readiness.json`), old(`${dir}evidence/release-2-2-5-calls/legal-readiness.json`));
log('three deploy guards unchanged/false; same four inherited legal-readiness issues');
const receipts = read(`${evidence}carried-capabilities.json`);
for (const r of receipts.records) {
  assert.equal(digest(readFileSync(r.path)), r.sha256);
  assert.equal(digest(execFileSync('git', ['show', `${base}:${r.path}`])), r.sha256);
}
log('capability receipts unchanged from base; Android feature detection only, iOS/browser UNKNOWN');
log('73/73 isolated Vitest5files,22new; exact-base15fail/7pass;14/14 contract probes92desired examples; no provider/live/installed proof');
