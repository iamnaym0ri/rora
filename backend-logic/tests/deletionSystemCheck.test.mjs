// REFINEMENT #2752 (owner, 24 Nov 2026): the automatic deletion verification. The real classifier and runner; the
// database functions (migration 73) are stood in by memoryTables rpc handlers here and proven on a disposable
// Postgres in deletionSystemCheck.pgproof.mjs. Owner's named cases: a copy still present, an unreadable backup
// listing, a legal hold, and the time window not yet passed.
import { expect, test, vi } from 'vitest';
import { createMemoryTables } from './helpers/memoryTables.mjs';
vi.mock('../shared/db.js', () => ({ supabase: {} }));
const { classifyDeletion, runSystemDeletionChecks, readRecoveryListing, CATEGORIES, LONGEST_WINDOW_DAYS, PROVIDER_RETENTION_DAYS } =
  await import('../roraArch/services/deletionSystemCheck.js');

const DAY = 86400000;
const now = Date.parse('2026-12-20T12:00:00Z');
const completedAt = new Date(now - 35 * DAY).toISOString();
const clean = () => ({
  subject: true,
  media: { step: 'completed', cdn_purged: true, objects: 4, still_stored: 0 },
  references: { checked: 144, remaining: 0, incomparable: 1, unknown: 0 },
  staff: { legal_hold: 0, security_30_days: 0, rights_90_days: 1, not_allowed: 0 },
  historical: { legal_hold: 0, child_safety: false },
});
const fresh = { state: 'published', row: { reported_at: new Date(now - 8 * 3600000).toISOString(), local_points: 7,
  local_oldest_at: new Date(now - 6 * DAY).toISOString(), offhost_state: 'listed', offhost_objects: 7, offhost_oldest_at: new Date(now - 6 * DAY).toISOString() } };
const classify = (over = {}) => classifyDeletion({ completedAt, evidence: clean(), listing: fresh, now, ...over });

test('the windows come from the r19 retention facts: 30 days is the longest; Vision and Arachnid store nothing', () => {
  expect(LONGEST_WINDOW_DAYS).toBe(30);
  expect(PROVIDER_RETENTION_DAYS).toMatchObject({ resend_email_records: 30, sentry_error_reports: 30, firebase_undelivered_push: 28, google_cloud_vision: 0, arachnid_shield: 0 });
});

test('all five categories pass after the longest window: verified, with evidence per category', () => {
  const out = classify();
  expect(out.outcome).toBe('verified');
  expect(out.dueAt).toBe(null); expect(out.findings).toBe(null);
  expect(Object.keys(out.record.categories)).toEqual(CATEGORIES);
  expect(Object.values(out.record.categories).every((c) => c.status === 'pass')).toBe(true);
  expect(out.record.categories.staff_records.allowed).toEqual({ erasure_ledger: 1, security_30_days: 0, rights_90_days: 1 });
  expect(out.record.categories.backups).toMatchObject({ basis: 'listing', local_points: 7, offhost: 'listed' });
});

test('OWNER CASE: the time window not yet passed is waiting (no alert), due at the end of the longest window', () => {
  const recent = new Date(now - 10 * DAY).toISOString();
  const out = classify({ completedAt: recent });
  expect(out.outcome).toBe('waiting');
  expect(out.record.categories.backups.status).toBe('pass'); // 8 days have passed
  expect(out.record.categories.provider_derivatives.status).toBe('waiting');
  expect(Date.parse(out.dueAt)).toBe(Date.parse(recent) + 30 * DAY + 10 * 60000);
  const justDone = classify({ completedAt: new Date(now - 3600000).toISOString() });
  expect(justDone.outcome).toBe('waiting');
  expect(justDone.record.categories.backups.status).toBe('waiting');
});

test('OWNER CASE: a copy still present in storage is copies_found managed_media with its count', () => {
  const evidence = clean(); evidence.media.still_stored = 2;
  const out = classify({ evidence });
  expect(out.outcome).toBe('copies_found');
  expect(out.findings).toEqual({ managed_media: 2 });
  expect(out.record.categories.managed_media).toMatchObject({ status: 'copies_found', still_stored: 2 });
  // Found at once, even while a window is still open.
  expect(classify({ evidence, completedAt: new Date(now - DAY).toISOString() }).outcome).toBe('copies_found');
});

test('OWNER CASE: an unreadable or stale backup listing is an exception (rechecked in a day); not yet published uses the window', () => {
  for (const listing of [{ state: 'unreadable' }, { state: 'published', row: { ...fresh.row, reported_at: new Date(now - 40 * 3600000).toISOString() } },
    { state: 'published', row: { ...fresh.row, offhost_state: 'unreadable', offhost_objects: null, offhost_oldest_at: null } }]) {
    const out = classify({ listing });
    expect(out.outcome).toBe('exception');
    expect(out.record.categories.backups.status).toBe('exception');
    expect(Date.parse(out.dueAt)).toBe(now + DAY);
  }
  const unpublished = classify({ listing: { state: 'not_published' } });
  expect(unpublished.outcome).toBe('verified');
  expect(unpublished.record.categories.backups).toMatchObject({ status: 'pass', basis: 'retention_window', listing: 'not_published' });
});

test('a recovery copy made before the erasure still listed after the window is an exception', () => {
  const listing = { state: 'published', row: { ...fresh.row, offhost_oldest_at: new Date(Date.parse(completedAt) - 3600000).toISOString() } };
  expect(classify({ listing }).record.categories.backups).toMatchObject({ status: 'exception', reason: 'pre_erasure_backup_retained' });
});

test('OWNER CASE: a legal hold is an exception at once (historical copies), never verified; a child-safety record too', () => {
  const held = clean(); held.historical.legal_hold = 1; held.staff.legal_hold = 1;
  const out = classify({ evidence: held, completedAt: new Date(now - DAY).toISOString() });
  expect(out.outcome).toBe('exception');
  expect(out.record.categories.historical_copies).toEqual({ status: 'exception', reason: 'legal_hold', legal_hold: 1 });
  const child = clean(); child.historical.child_safety = true;
  expect(classify({ evidence: child }).record.categories.historical_copies).toEqual({ status: 'exception', reason: 'child_safety_record' });
  expect(JSON.stringify(classify({ evidence: child }).record)).not.toMatch(/child_safety":\s*\d/);
});

test('staff records: references or records outside the allowed retention are copies_found; an unreadable check is an exception', () => {
  const refs = clean(); refs.references.remaining = 1; refs.staff.not_allowed = 2;
  expect(classify({ evidence: refs })).toMatchObject({ outcome: 'copies_found', findings: { staff_records: 3 } });
  const unknown = clean(); unknown.references.unknown = 1;
  expect(classify({ evidence: unknown }).record.categories.staff_records).toMatchObject({ status: 'exception', reason: 'reference_check_unreadable' });
  const noLedger = { subject: false, media: clean().media };
  expect(classify({ evidence: noLedger }).outcome).toBe('exception');
  expect(classify({ evidence: null }).record.categories.managed_media.reason).toBe('evidence_unreadable');
});

test('media removal not confirmed or the CDN purge unconfirmed is an exception, and provider copies cannot pass', () => {
  const pending = clean(); pending.media.cdn_purged = false;
  const out = classify({ evidence: pending });
  expect(out.record.categories.managed_media.reason).toBe('cdn_purge_unconfirmed');
  expect(out.record.categories.provider_derivatives.status).toBe('exception');
});

function store(rows, evidence, { record } = {}) {
  const calls = [];
  const db = createMemoryTables({ account_deletion_verifications: rows, recovery_point_listing: [] }, { rpc: {
    deletion_system_evidence_v1: async ({ p_request, p_manifest }) => {
      expect(Array.isArray(p_manifest) && p_manifest.length > 100).toBe(true);
      const value = evidence(p_request); if (value instanceof Error) throw value; return value;
    },
    record_system_deletion_verification_v1: async (args, tables) => {
      calls.push(args);
      if (record) return record(args);
      const row = tables.account_deletion_verifications.find((r) => r.request_id === args.p_request);
      Object.assign(row, { system_outcome: args.p_outcome, system_check: args.p_check, system_check_due_at: args.p_due_at });
      if (args.p_outcome === 'verified' || args.p_outcome === 'copies_found') { row.state = args.p_outcome; row.revision += 1; }
      return row;
    },
    // Migration 74's guards are proven on Postgres (deletionRecheck.pgproof.mjs); this records like it does.
    record_system_deletion_recheck_v1: async (args, tables) => {
      calls.push({ ...args, recheck: true });
      const row = tables.account_deletion_verifications.find((r) => r.request_id === args.p_request);
      if (args.p_outcome === 'copies_found') Object.assign(row, { copy_findings: args.p_findings, system_check_due_at: null });
      else Object.assign(row, { state: args.p_outcome === 'verified' ? 'verified' : 'pending', copy_findings: {},
        system_outcome: args.p_outcome, system_check: args.p_check, system_check_due_at: args.p_due_at });
      row.revision += 1;
      return row;
    },
  } });
  return { db, calls };
}

test('runner: due items only, one record per item, counts per outcome and no ids out', async () => {
  const rows = [
    { request_id: 1, revision: 1, state: 'pending', completed_at: completedAt, system_check_due_at: null },
    { request_id: 2, revision: 1, state: 'pending', completed_at: new Date(now - 10 * DAY).toISOString(), system_check_due_at: null },
    { request_id: 3, revision: 1, state: 'pending', completed_at: completedAt, system_check_due_at: new Date(now + DAY).toISOString() },
    { request_id: 4, revision: 2, state: 'verified', completed_at: completedAt, system_check_due_at: null },
    { request_id: 5, revision: 1, state: 'pending', completed_at: completedAt, system_check_due_at: new Date(now - 1000).toISOString() },
  ];
  const evidence = (id) => (id === 5 ? { ...clean(), media: { ...clean().media, still_stored: 1 } } : clean());
  const { db, calls } = store(rows, evidence);
  const out = await runSystemDeletionChecks({ db: db.client, now: () => now });
  expect(out).toEqual({ checked: 3, waiting: 1, exception: 0, copies_found: 1, verified: 1, skipped: 0, unrecorded: 0, rechecked: 0 });
  // Oldest completion first.
  expect(calls.map((c) => [c.p_request, c.p_outcome])).toEqual([[1, 'verified'], [5, 'copies_found'], [2, 'waiting']]);
  // The empty listing table means "not published yet": the window is the backups evidence.
  expect(calls[0].p_check.categories.backups).toMatchObject({ basis: 'retention_window', listing: 'not_published' });
  expect(calls[1].p_findings).toEqual({ managed_media: 1 });
  // Second run: the waiting item is not due again until its window ends.
  expect(await runSystemDeletionChecks({ db: db.client, now: () => now })).toMatchObject({ checked: 0 });
});

test('runner (#2780): a copies_found item is re-checked only after its fix was recorded (due), then waits like any other', async () => {
  const rows = [
    // The system found copies; the fix was recorded (due now): re-checked, open again, waiting for its windows.
    { request_id: 7, revision: 2, state: 'copies_found', system_outcome: 'copies_found', completed_at: new Date(now - 18 * DAY).toISOString(),
      system_check_due_at: new Date(now - 1000).toISOString(), copy_findings: { staff_records: 3 } },
    // The system found copies, nothing recorded yet: never touched.
    { request_id: 8, revision: 2, state: 'copies_found', system_outcome: 'copies_found', completed_at: completedAt, system_check_due_at: null },
    // A person reported copies (no system outcome): never touched by the system.
    { request_id: 9, revision: 3, state: 'copies_found', system_outcome: null, completed_at: completedAt, system_check_due_at: new Date(now - 1000).toISOString() },
  ];
  const { db, calls } = store(rows, () => clean());
  const out = await runSystemDeletionChecks({ db: db.client, now: () => now });
  expect(out).toEqual({ checked: 1, waiting: 1, exception: 0, copies_found: 0, verified: 0, skipped: 0, unrecorded: 0, rechecked: 1 });
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({ p_request: 7, p_revision: 2, p_outcome: 'waiting', p_findings: null, recheck: true });
  expect(calls[0].p_check.categories.staff_records.status).toBe('pass');
  expect(db.tables.account_deletion_verifications[0]).toMatchObject({ state: 'pending', system_outcome: 'waiting', revision: 3 });
  // Not due again until its provider window ends; the untouched items stay as they were.
  expect(await runSystemDeletionChecks({ db: db.client, now: () => now })).toMatchObject({ checked: 0, rechecked: 0 });
  expect(db.tables.account_deletion_verifications[1]).toMatchObject({ state: 'copies_found', revision: 2 });
  expect(db.tables.account_deletion_verifications[2]).toMatchObject({ state: 'copies_found', revision: 3 });
});

test('runner (#2780): a re-check that still finds the copy keeps the item copies_found and not due again', async () => {
  const rows = [{ request_id: 7, revision: 2, state: 'copies_found', system_outcome: 'copies_found', completed_at: completedAt,
    system_check_due_at: new Date(now - 1000).toISOString(), copy_findings: { managed_media: 1 } }];
  const { db, calls } = store(rows, () => ({ ...clean(), media: { ...clean().media, still_stored: 1 } }));
  expect(await runSystemDeletionChecks({ db: db.client, now: () => now })).toMatchObject({ checked: 1, copies_found: 1, rechecked: 1 });
  expect(calls[0]).toMatchObject({ p_outcome: 'copies_found', p_findings: { managed_media: 1 }, p_due_at: null });
  expect(db.tables.account_deletion_verifications[0]).toMatchObject({ state: 'copies_found', system_check_due_at: null });
  expect(await runSystemDeletionChecks({ db: db.client, now: () => now })).toMatchObject({ checked: 0 });
});

test('runner: a person who acted first wins (skipped); a failed evidence read is retried, never recorded as an exception', async () => {
  const rows = [{ request_id: 1, revision: 1, state: 'pending', completed_at: completedAt, system_check_due_at: null },
    { request_id: 2, revision: 1, state: 'pending', completed_at: completedAt, system_check_due_at: null }];
  const { db, calls } = store(rows, (id) => (id === 2 ? Object.assign(new Error('timeout'), { code: '57014' }) : clean()),
    { record: async () => { throw new Error('deletion_verification_changed'); } });
  expect(await runSystemDeletionChecks({ db: db.client, now: () => now })).toMatchObject({ checked: 0, skipped: 1, unrecorded: 1 });
  expect(calls.map((c) => c.p_request)).toEqual([1]);
});

test('readRecoveryListing: an error is unreadable, an empty table is not published', async () => {
  const empty = createMemoryTables({ recovery_point_listing: [] });
  expect(await readRecoveryListing(empty.client)).toEqual({ state: 'not_published' });
  const row = { id: 1, ...fresh.row };
  expect(await readRecoveryListing(createMemoryTables({ recovery_point_listing: [row] }).client)).toMatchObject({ state: 'published' });
  const broken = createMemoryTables({ recovery_point_listing: [] }, { failures: { 'recovery_point_listing:select': { code: '42501' } } });
  expect(await readRecoveryListing(broken.client)).toEqual({ state: 'unreadable' });
});
