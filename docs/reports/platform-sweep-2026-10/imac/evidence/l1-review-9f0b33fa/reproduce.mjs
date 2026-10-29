// Reviewer reproductions against an extracted, unchanged 9f0b33fa snapshot.
// Only solid-colour generated PNG bytes and mocked matcher answers; no network.
// Usage: REVIEW_SOURCE_ROOT=<snapshot> node reproduce.mjs
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const root = process.env.REVIEW_SOURCE_ROOT;
assert.ok(root);
const backend = path.join(root, 'backend-logic');
const require = createRequire(path.join(backend, 'package.json'));
const sharp = require('sharp');
globalThis.fetch = async () => { throw new Error('review_network_forbidden'); };
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-key';
const mod = (p) => import(pathToFileURL(path.join(backend, p)));
const { stageMediaUpload } = await mod('shared/stagedMediaUpload.js');
const { __setKnownContentStageForTests, createKnownContentStage } = await mod('mediaArch/knownContent/admissionStage.js');
const { createMatchHandler } = await mod('mediaArch/knownContent/matchHandling.js');
const { openEvidence } = await mod('mediaArch/knownContent/evidenceSeal.js');
const { createKnownContentHealth } = await mod('mediaArch/knownContent/health.js');
const { createManualCyberTiplineReporter } = await mod('mediaArch/knownContent/reporters/manualCyberTipline.js');
const original = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#229944' } }).png({ compressionLevel: 0 }).toBuffer();
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 3072 });
const env = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: 'spki', format: 'pem' }), RORA_CHILD_SAFETY_ALERT_EMAIL: 'owner@example.invalid' };
const silent = { info() {}, warn() {}, error() {} };
const match = { status: 'match', provider: 'mock_reviewer', matchRef: { classification: 'csam', test: false } };
const args = { bytes: original, mime: 'image/png', mediaClass: 'image', uploaderUserId: 70, matches: [match], context: { folder: 'verse/215/posts/70', originalName: 'colour.png' } };
function harness({ uploadMode = 'ok', recordMode = 'ok', handlerEnv = env, mailFailure = false } = {}) {
  const stored = new Map(), records = [], mails = [], rpcCalls = [], logs = [];
  let uploads = 0;
  const db = { storage: { from: () => ({ upload: async (key, body) => {
    uploads++;
    if (uploadMode === 'response-lost') {
      if (!stored.has(key)) { stored.set(key, Buffer.from(body)); return { error: { code: 'transport_lost' } }; }
      return { error: { code: 'duplicate' } };
    }
    if (uploadMode === 'down') return { error: { code: 'storage_unavailable' } };
    stored.set(key, Buffer.from(body)); return { error: null };
  } }) }, rpc: async (name, payload) => {
    rpcCalls.push(name);
    if (name === 'record_known_content_match_v1') {
      if (recordMode === 'down') return { error: { code: 'db_unavailable' } };
      records.push(payload); return { data: [{ case_reference: 'RORA-fixture' }], error: null };
    }
    return { error: null };
  } };
  const handle = createMatchHandler({ env: handlerEnv, db, reporter: createManualCyberTiplineReporter(), send: async (mail) => { mails.push(mail); if (mailFailure) throw new Error('fixture_mail_unavailable'); return { sent: true }; }, endStreams() {}, log: { warn: (...a) => logs.push(a), error: (...a) => logs.push(a) } });
  return { stored, records, mails, rpcCalls, logs, handle, uploads: () => uploads };
}
const out = {};
// Capture exactly what the real staging function sends into L1 and what a real
// match handler seals. Reject after handling so no normal storage call can run.
const rawHarness = harness();
let scanned;
__setKnownContentStageForTests({ admit: async (a) => {
  scanned = Buffer.from(a.bytes);
  await rawHarness.handle({ ...a, matches: [match] });
  throw Object.assign(new Error('fixture refusal'), { code: 'invalid_media_bytes' });
} });
const file = { buffer: Buffer.from(original), originalname: 'colour.png', mimetype: 'image/png' };
await assert.rejects(stageMediaUpload({ file, bucket: 'rora-media', folder: 'verse/215/posts/70', ownerId: 70 }, new Proxy({}, { get() { throw new Error('normal_storage_touched'); } })), { code: 'invalid_media_bytes' });
const evidence = rawHarness.records[0].p_evidence;
const opened = openEvidence({ envelope: evidence.envelope, contentCiphertext: rawHarness.stored.get(evidence.objectKey), privateKey });
assert.notEqual(hash(original), hash(scanned));
assert.equal(hash(scanned), hash(opened.content));
out.original_bytes = { originalBytes: original.length, scannedBytes: scanned.length, originalSha256: hash(original), scannedSha256: hash(scanned), preservedOriginal: opened.content.equals(original), preservedReencodedCopy: opened.content.equals(scanned), normalStorageTouched: false };
__setKnownContentStageForTests(null);
// An acknowledged-lost storage response followed by duplicate is not recovered.
const lost = harness({ uploadMode: 'response-lost' });
const lostResult = await lost.handle(args);
assert.equal(lost.stored.size, 1); assert.equal(lostResult.steps.bytesPreserved, false);
assert.equal(lost.records[0].p_evidence.objectKey, null);
out.storage_response_lost = { uploads: lost.uploads(), actualObjects: lost.stored.size, recordedPreserved: lostResult.steps.bytesPreserved, recordedObjectKey: lost.records[0].p_evidence.objectKey, ciphertextReferenceLost: true };
// A post-scan database outage leaves ciphertext, but the only envelope is the
// failed in-memory RPC argument. No durable replay work or legal hold is saved.
const failedRecord = harness({ recordMode: 'down' });
const failResult = await failedRecord.handle(args);
assert.equal(failedRecord.stored.size, 1); assert.equal(failedRecord.records.length, 0);
assert.equal(failResult.steps.recorded, false); assert.equal(failResult.caseReference, null);
assert.equal(failResult.steps.reported, 'report_pending');
assert.equal(failedRecord.mails[0].text.includes('account suspended'), true);
out.record_failure = { actualObjects: failedRecord.stored.size, durableRecords: 0, recordAttempts: failedRecord.rpcCalls.filter(n => n === 'record_known_content_match_v1').length, returnedSteps: failResult.steps, alertClaimsSuspended: true, alertHasEnvelope: failedRecord.mails[0].text.includes('wrappedKey'), logHasEnvelope: JSON.stringify(failedRecord.logs).includes('wrappedKey') };
// Readiness ignores alert-route absence, and repeated readiness failures never
// enter the alert function. No real email or storage is used.
let calls = 0;
const noAlertStage = createKnownContentStage({ env: { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: env.RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY }, registry: { enabled: [{ id: 'mock_reviewer', match: async () => { calls++; return { status: 'no_match', provider: 'mock_reviewer' }; } }], describe: () => [] }, db: { storage: { getBucket: async () => ({ data: { public: false } }) } }, log: silent, handleMatch: async () => {} });
await noAlertStage.admit(args);
out.missing_alert_route = { scanAllowed: calls === 1, healthState: noAlertStage.healthSnapshot().state, alertRoute: noAlertStage.healthSnapshot().configuration.alertRoute };
const missingMail = harness({ handlerEnv: { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: env.RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY } });
const missingMailResult = await missingMail.handle(args);
assert.equal(missingMailResult.steps.alerted, false); assert.equal(missingMail.mails.length, 0);
out.missing_alert_route.matchRecorded = missingMailResult.steps.recorded;
out.missing_alert_route.mailAttempts = missingMail.mails.length;
const mailDown = harness({ mailFailure: true });
const mailDownResult = await mailDown.handle(args);
assert.equal(mailDownResult.steps.alerted, false); assert.equal(mailDown.mails.length, 1);
out.alert_send_failure = { attempted: mailDown.mails.length, alerted: mailDownResult.steps.alerted, databaseCalls: mailDown.rpcCalls };
let notices = 0;
const health = createKnownContentHealth({ env, send: async () => { notices++; return { sent: true }; } });
for (let i = 0; i < 20; i++) health.recordNotReady('evidence_store_unavailable');
await new Promise(resolve => setImmediate(resolve));
assert.equal(notices, 0);
out.readiness_failure_alert = { failures: 20, alerts: notices };
process.stdout.write(JSON.stringify(out, null, 2) + '\n');
