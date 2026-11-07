// Independent review of 5b48bc484d0644c63a2a53b7c316cbc02fcc6a15.
// Copy into that commit's backend-logic/tests to run. All services are injected;
// no provider calls, real images, SDK, credentials, mail or production access.
import { test, expect, vi } from 'vitest';
import crypto from 'node:crypto';
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-only';
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: {} }));
vi.mock('../shared/db.js', () => ({ supabase: {} }));
const n = await import('../mediaArch/knownContent/reporters/ncmecCyberTipline.js');
const cf = await import('../mediaArch/knownContent/cloudflareNotice.js');
const { createKnownContentStage } = await import('../mediaArch/knownContent/admissionStage.js');
const { createPhotoDnaMatcher } = await import('../mediaArch/knownContent/matchers/photoDna.js');
const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { maintainDeletionVerifications } = await import('../roraArch/services/accountDeletionVerification.js');
const log = { info() {}, warn() {}, error() {} };
const env = { NCMEC_CYBERTIP_USERNAME: 'fixture', NCMEC_CYBERTIP_PASSWORD: 'fixture', NCMEC_CYBERTIP_ENVIRONMENT: 'test', RORA_CHILD_SAFETY_ALERT_EMAIL: 'fixture@example.invalid' };
const bytes = Buffer.from('benign generated text, not an image');
const resolve = () => ({ bucket: 'rora-media', objectKey: 'posts/77/generated.png' });
const actorId = '00000000-0000-4000-8000-000000000045';
function noticeDb({ ownerError = false } = {}) {
  let withheld = false, reads = 0;
  return {
    db: {
      rpc: async () => { const data = withheld ? 'already_withheld' : 'withheld'; withheld = true; return { data }; },
      from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ownerError ? { data: null, error: { code: '08006' } } : { data: { owner_user_id: 77 } } }) }) }) }),
      storage: { from: () => ({ download: async () => { reads++; return !ownerError && reads === 1 ? { error: { code: 'temporary' } } : { data: bytes }; } }) },
    },
    reads: () => reads,
  };
}
test('R1 reproduced: retry after temporary storage failure never reaches preservation or reporting', async () => {
  const d = noticeDb(); const handleMatch = vi.fn();
  const args = { location: 'fixture', actorId, resolve, db: d.db, handleMatch, dispatchInvalidation: async () => {}, log };
  expect(await cf.processCloudflareCsamNotice(args)).toEqual({ status: 'withheld', bytes: 'unavailable' });
  expect(await cf.processCloudflareCsamNotice(args)).toEqual({ status: 'already_withheld' });
  expect(d.reads()).toBe(1); expect(handleMatch).not.toHaveBeenCalled();
});
test('R1 reproduced: failed owner lookup becomes completed handling with a null uploader', async () => {
  const d = noticeDb({ ownerError: true });
  const handleMatch = vi.fn(async () => ({ caseReference: 'fixture-case', steps: { sealed: true, recorded: true, suspended: false } }));
  const args = { location: 'fixture', actorId, resolve, db: d.db, handleMatch, dispatchInvalidation: async () => {}, log };
  expect((await cf.processCloudflareCsamNotice(args)).ownerKnown).toBe(false);
  expect(handleMatch.mock.calls[0][0].uploaderUserId).toBeNull();
  await cf.processCloudflareCsamNotice(args); expect(handleMatch).toHaveBeenCalledTimes(1);
});
test('R2 reproduced: absent/empty responseCode and HTTP failure are interpreted as success', async () => {
  for (const xml of ['<reportDoneResponse></reportDoneResponse>', '<reportDoneResponse><responseCode></responseCode></reportDoneResponse>']) {
    expect(n.parseNcmecResponse(xml).responseCode).toBe(0);
    const client = n.createNcmecClient({ base: 'https://fixture.invalid', authorization: 'fixture', fetchImpl: async () => ({ status: 503, text: async () => xml }) });
    expect((await client.finish('fixture-report')).ok).toBe(true);
  }
});
test('R3 reproduced: failed initial state claim has no manual alert and is invisible to stale recovery', async () => {
  const manualAlert = vi.fn(); const submit = vi.fn();
  const db = { rpc: async (name) => name === 'claim_ncmec_report_v1' ? { error: { code: '08006' } } : { data: [] } };
  const reporter = n.createNcmecReporter({ env, db, client: { submit }, manualAlert, log, background: false });
  expect((await reporter.file({ caseReference: 'fixture-case', bytes })).automated).toBe('not_claimed');
  expect(await reporter.recover()).toEqual({ finished: 0, manual: 0, pending: 0 });
  expect(manualAlert).not.toHaveBeenCalled(); expect(submit).not.toHaveBeenCalled();
});
test('R4 reproduced: cached clearance bypasses a configured-but-not-ready image matcher', async () => {
  const { publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 3072 });
  const photo = createPhotoDnaMatcher({ env: { PHOTODNA_SUBSCRIPTION_KEY: 'fixture-only' }, alarm: async () => {}, autoStart: false });
  expect(photo.status().state).toBe('not_ready');
  const shield = { id: 'arachnid_shield', enabled: true, match: vi.fn(async () => ({ status: 'no_match', provider: 'arachnid_shield' })) };
  const stage = createKnownContentStage({
    env: { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: 'spki', format: 'pem' }), RORA_CHILD_SAFETY_ALERT_EMAIL: 'fixture@example.invalid' },
    registry: { enabled: [shield, photo], describe: () => [photo.describe()] }, reporter: {}, handleMatch: vi.fn(), log,
    matchFence: { has: () => false, refresh: async () => true },
    db: { storage: { getBucket: async () => ({ data: { public: false } }) }, rpc: async (name, args) => ({ data: name === 'known_content_evidence_store_ready_v1' ? true : name === 'known_content_clearances_v1' ? args.p_sha256s : [] }) },
  });
  expect((await stage.admit({ bytes, mime: 'image/png', mediaClass: 'image', uploaderUserId: 77 })).reused).toBe(1);
  expect(shield.match).not.toHaveBeenCalled();
});
test('R6 reproduced: first 200 alerted reviews permanently suppress the next new review alert', async () => {
  const rows = Array.from({ length: 201 }, (_, i) => ({
    request_id: i + 1, revision: 1, state: 'pending',
    completed_at: new Date(Date.parse('2026-11-01T00:00:00Z') + i).toISOString(),
    alerted_at: i < 200 ? '2026-11-02T00:00:00Z' : null,
  }));
  const store = createMemoryTables({ account_deletion_verifications: rows });
  const alert = vi.fn(async () => ({ sent: true }));
  const result = await maintainDeletionVerifications({ db: store.client, alert });
  expect(result).toEqual({ alertsPending: 0, awaitingReview: 200 });
  expect(alert).not.toHaveBeenCalled();
  expect(store.tables.account_deletion_verifications[200].alerted_at).toBeNull();
});
