// MAIN-B5 §6 (C5-6.1 … C5-6.3): Main report reasons, intake error codes, and the
// admin Reports list and remove/keep decision. Real controllers, services and
// repositories over isolated in-memory rows; no real report is filed.
import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, allowed: true, tier: 'admin', audits: [], events: [], requiredAuditFails: false }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...args) => h.store.client.from(...args), rpc: (...args) => h.store.client.rpc(...args) } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: { from: (...args) => h.store.client.from(...args), rpc: (...args) => h.store.client.rpc(...args) } }));
vi.mock('../middlewares/requireAuth.js', () => ({ default: (req, res, next) => (req.session?.user?.id ? next() : res.status(401).json({ error: 'Unauthorized' })) }));
vi.mock('../shared/rateLimit.js', () => ({ rateLimitKeyed: async () => ({ allowed: h.allowed }) }));
vi.mock('../moderationArch/moderation/policyService.js', () => ({ getActivePolicyId: async () => null,
  getAutoQuarantineThresholds: async () => ({ reportCount: 5 }), getAutoFlagThresholds: async () => ({ reportCount: 2 }) }));
vi.mock('../moderationArch/shared/audit.js', () => ({ recordUserEvent: async () => {}, recordSystemEvent: async () => {},
  recordPrivilegedEvent: async (event) => { h.events.push(event); }, getSubjectAuditTrail: async () => [] }));
vi.mock('../moderationArch/privilege/privilegeSessionMiddleware.js', () => ({
  default: (req, _res, next) => { req.privilegedActor = { id: '11111111-1111-4111-8111-111111111111', username: 'operator', tier: h.tier, status: 'active' };
    req.privilegedSession = { id: '22222222-2222-4222-8222-222222222222' }; next(); },
  cookieOptions: {}, getCookieName: () => 'priv_session' }));
vi.mock('../moderationArch/privilege/privilegeAuditService.js', async () => ({
  ...(await vi.importActual('../moderationArch/privilege/privilegeAuditService.js')),
  recordAuditEvent: vi.fn(async (event) => { h.audits.push(event); }),
  recordAuditEventRequired: vi.fn(async (event) => {
    if (h.requiredAuditFails) throw Object.assign(new Error('audit unavailable'), { status: 503, code: 'audit_unavailable' });
    h.audits.push(event); return { ok: true };
  }) }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { default: moderationRouter } = await import('../moderationArch/moderationController.js');
const { default: privilegeRouter } = await import('../moderationArch/privilege/privilegeRouter.js');
const { ALL_REASON_CODES, CHILD_SAFETY_RESTRICTED_CODES, MAIN_REPORT_REASONS } = await import('../moderationArch/shared/contracts.js');

const user = express(); user.use(express.json()); user.use((req, _res, next) => { req.session = { user: { id: 30 } }; next(); }); user.use(moderationRouter);
const admin = express(); admin.use(cookieParser()); admin.use(express.json()); admin.use('/priv', privilegeRouter);
const csrf = (r) => r.set('Cookie', 'priv_csrf=fixture-token').set('x-priv-csrf-token', 'fixture-token');
const body = { subject_type: 'post', subject_id: '1943', origin_architecture: 'verse', verse_type: 'self_verse', reason_code: 'spam' };

function seed({ withState = true } = {}) {
  h.store = createMemoryTables({
    rora_posts: [{ id: 1943, user_id: 28, verse_id: '195', verse_type: 'self_verse', verse_subaccount_id: 90, post_type: 'post', created_at: '2026-10-10T00:00:00Z' }],
    rora_comments: [{ id: 501, post_id: 1943, user_id: 41, verse_subaccount_id: null }],
    verses: [{ verse_id: 195, slug: 'caser', template_key: 'aesthetic_club', is_predefined: false, compiled_payload: { name: 'Caser' } }],
    rora: [{ id: 30, username: 'fixture_reporter' }, { id: 28, username: 'fixture_author' }, { id: 41, username: 'fixture_commenter' }],
    moderation_subject_state: withState ? [{ id: 1, subject_type: 'post', subject_id: '1943', visibility_state: 'visible', decision_state: 'clean',
      reason_codes: [], owner_user_id: 28, metadata: {}, updated_at: '2026-10-10T00:00:00Z' }] : [],
    child_safety_cases: [],
  });
}
beforeEach(() => { seed(); h.allowed = true; h.tier = 'admin'; h.audits = []; h.events = []; h.requiredAuditFails = false; });

describe('C5-6.1/6.2 intake', () => {
  // PLATFORM-SWEEP CS-3 (owner, 31 Oct): the eleventh, child_grooming, directly after CSAM.
  test('the reasons route lists the eleven owner reasons in order; only Other needs details', async () => {
    const response = await request(user).get('/report-reasons');
    expect(response.status).toBe(200);
    expect(response.body.reasons.map((reason) => reason.label)).toEqual(['Spam', 'Harassment or bullying', 'Hate speech', 'Violence or gore',
      'Nudity or sexual content', 'Child sexual abuse material (CSAM)', 'A child is being groomed or exploited', 'Self-harm or suicide',
      'Copyright or intellectual property', 'Misinformation', 'Other']);
    expect(response.body.reasons.filter((reason) => reason.detailsRequired).map((reason) => reason.code)).toEqual(['other']);
    expect(response.body).toMatchObject({ detailsMinLength: 4, detailsMaxLength: 2000 });
    for (const reason of MAIN_REPORT_REASONS) expect(ALL_REASON_CODES).toContain(reason.code);
  });
  test('hate_speech and violent_content are stored with their category and do not quarantine on arrival', async () => {
    expect((await request(user).post('/report').send({ ...body, reason_code: 'hate_speech' })).status).toBe(201);
    h.store.tables.rora_posts.push({ id: 1944, user_id: 28, verse_id: '195', verse_type: 'self_verse' });
    expect((await request(user).post('/report').send({ ...body, subject_id: '1944', reason_code: 'violent_content' })).status).toBe(201);
    expect(h.store.tables.content_reports.map((row) => row.reason_code)).toEqual(['hate_speech', 'violent_content']);
    expect(h.store.tables.moderation_subject_state[0].visibility_state).toBe('visible');
  });
  test('Other without enough words is refused before anything is stored', async () => {
    for (const details of [undefined, '', '   ', 'abc']) {
      const response = await request(user).post('/report').send({ ...body, reason_code: 'other', details });
      expect(response.status).toBe(400); expect(response.body.code).toBe('report_details_required');
    }
    expect(h.store.tables.content_reports || []).toHaveLength(0);
    expect((await request(user).post('/report').send({ ...body, reason_code: 'other', details: 'fixture words' })).status).toBe(201);
  });
  test('stable codes: duplicate keeps the exact old text, rate limit, unknown reason, own content, missing target', async () => {
    await request(user).post('/report').send(body);
    const duplicate = await request(user).post('/report').send(body);
    expect(duplicate.status).toBe(409); expect(duplicate.body).toEqual({ error: 'You have already reported this content', code: 'report_duplicate' });
    h.allowed = false;
    const limited = await request(user).post('/report').send(body);
    expect(limited.status).toBe(429); expect(limited.body.code).toBe('report_rate_limited'); expect(limited.headers['retry-after']).toBe('300');
    h.allowed = true;
    expect((await request(user).post('/report').send({ ...body, reason_code: 'invented' })).body.code).toBe('invalid_report_reason');
    h.store.tables.rora_posts.push({ id: 77, user_id: 30, verse_id: null, verse_type: null });
    expect((await request(user).post('/report').send({ ...body, subject_id: '77' })).body.code).toBe('report_own_content');
    expect((await request(user).post('/report').send({ ...body, subject_id: '999' })).body.code).toBe('report_target_not_found');
  });
  test('a CHECK refusal (release order) is a truthful 503, never a stored or 500 report', async () => {
    h.store = createMemoryTables({ rora_posts: [{ id: 1943, user_id: 28, verse_id: '195', verse_type: 'self_verse' }] },
      { failures: { 'content_reports:insert': { code: '23514', message: 'violates check constraint' } } });
    const response = await request(user).post('/report').send({ ...body, reason_code: 'hate_speech' });
    expect(response.status).toBe(503); expect(response.body.code).toBe('report_unavailable');
  });
});

describe('C5-6.3 admin Reports', () => {
  async function file(extra = {}) { await request(user).post('/report').send({ ...body, ...extra }); return h.store.tables.content_reports.at(-1); }

  test('rows carry post, Verse, author and reporter coordinates (no content) and reason counts group the filtered set', async () => {
    await file({ reason_code: 'hate_speech' });
    h.store.tables.content_reports.push({ id: 'b0b0b0b0-0000-4000-8000-000000000001', reporter_user_id: 28, subject_type: 'comment', subject_id: '501',
      origin_architecture: 'verse', reason_code: 'spam', status: 'open', created_at: '2026-10-11T00:00:00Z' });
    const response = await request(admin).get('/priv/reports?status=open&groupBy=reason');
    expect(response.status).toBe(200);
    const post = response.body.reports.find((row) => row.subject_type === 'post');
    expect(post.context).toEqual({ post: { id: '1943', postType: 'post', createdAt: '2026-10-10T00:00:00Z' }, comment: null,
      verse: { verseId: 195, name: 'Caser', slug: 'caser', isPredefined: false }, author: { userId: 28, username: 'fixture_author' },
      reporter: { userId: 30, username: 'fixture_reporter' } });
    const comment = response.body.reports.find((row) => row.subject_type === 'comment');
    expect(comment.context).toMatchObject({ comment: { id: '501', postId: '1943' }, verse: { verseId: 195 }, author: { userId: 41 } });
    expect(JSON.stringify(response.body.reports)).not.toMatch(/text_content|caption|media/);
    const counts = Object.fromEntries(response.body.reasonCounts.map((entry) => [entry.reasonCode, entry.count]));
    expect(counts).toMatchObject({ hate_speech: 1, spam: 1, violent_content: 0 });
    // C5-6.7: CSAM codes are never grouped with ordinary reasons.
    expect(response.body.reasonCounts).toHaveLength(ALL_REASON_CODES.filter((code) => !CHILD_SAFETY_RESTRICTED_CODES.has(code)).length);
    expect(response.body.reasonCounts.map((entry) => entry.reasonCode)).not.toContain('csam');
    expect(response.body.childSafetyCount).toBe(0);
    expect((await request(admin).get('/priv/reports?status=open')).body.reasonCounts).toBeUndefined();
  });

  test('remove takes the post down through the removal path and closes every open report on it, recorded and audited', async () => {
    const own = await file({ reason_code: 'violent_content' });
    h.store.tables.content_reports.push({ id: 'b0b0b0b0-0000-4000-8000-000000000002', reporter_user_id: 41, subject_type: 'post', subject_id: '1943',
      origin_architecture: 'verse', reason_code: 'spam', status: 'open' });
    const response = await csrf(request(admin).post(`/priv/reports/${own.id}/decide`)).send({ decision: 'remove', note: 'fixture decision' });
    expect(response.status).toBe(200);
    expect(response.body.resolvedReportIds.sort()).toEqual([own.id, 'b0b0b0b0-0000-4000-8000-000000000002'].sort());
    expect(h.store.tables.moderation_subject_state[0]).toMatchObject({ visibility_state: 'removed', decision_state: 'actioned',
      actioned_by: '11111111-1111-4111-8111-111111111111' });
    expect(h.store.tables.moderation_subject_state[0].reason_codes).toContain('violent_content');
    for (const row of h.store.tables.content_reports) expect(row).toMatchObject({ status: 'resolved_action', resolved_by: '11111111-1111-4111-8111-111111111111' });
    expect(h.events.map((event) => event.eventType)).toContain('removed');
    expect(h.audits.map((audit) => audit.actionType)).toEqual(expect.arrayContaining(['content_removed', 'report_resolved']));
    expect(h.audits.find((audit) => audit.actionType === 'report_resolved').payload).toMatchObject({ decision: 'remove', reasonCode: 'violent_content', note: 'fixture decision' });
    const again = await csrf(request(admin).post(`/priv/reports/${own.id}/decide`)).send({ decision: 'keep' });
    expect(again.status).toBe(409); expect(again.body.code).toBe('report_already_decided');
  });

  test('remove on a post no automated check touched creates its state first, never replacing an existing row', async () => {
    seed({ withState: false });
    const own = await file();
    const response = await csrf(request(admin).post(`/priv/reports/${own.id}/decide`)).send({ decision: 'remove' });
    expect(response.status).toBe(200);
    expect(h.store.tables.moderation_subject_state).toHaveLength(1);
    expect(h.store.tables.moderation_subject_state[0]).toMatchObject({ subject_id: '1943', owner_user_id: 28, visibility_state: 'removed' });
  });

  test('keep closes only that report and leaves the content; held or child-safety subjects are refused here', async () => {
    const own = await file();
    const kept = await csrf(request(admin).post(`/priv/reports/${own.id}/decide`)).send({ decision: 'keep' });
    expect(kept.status).toBe(200);
    expect(h.store.tables.content_reports[0]).toMatchObject({ status: 'resolved_no_action' });
    expect(h.store.tables.moderation_subject_state[0].visibility_state).toBe('visible');

    h.store.tables.content_reports.push({ id: 'b0b0b0b0-0000-4000-8000-000000000003', reporter_user_id: 41, subject_type: 'post', subject_id: '1943',
      origin_architecture: 'verse', reason_code: 'csam', status: 'open' });
    const csam = await csrf(request(admin).post('/priv/reports/b0b0b0b0-0000-4000-8000-000000000003/decide')).send({ decision: 'keep' });
    expect(csam.status).toBe(409); expect(csam.body.code).toBe('child_safety_workflow_required');

    h.store.tables.moderation_subject_state[0].visibility_state = 'quarantined';
    h.store.tables.content_reports.push({ id: 'b0b0b0b0-0000-4000-8000-000000000004', reporter_user_id: 42, subject_type: 'post', subject_id: '1943',
      origin_architecture: 'verse', reason_code: 'spam', status: 'open' });
    const held = await csrf(request(admin).post('/priv/reports/b0b0b0b0-0000-4000-8000-000000000004/decide')).send({ decision: 'keep' });
    expect(held.status).toBe(409); expect(held.body.code).toBe('subject_held_decide_in_queue');
    expect(h.store.tables.content_reports.find((row) => row.id === 'b0b0b0b0-0000-4000-8000-000000000004').status).toBe('open');
  });

  test('invalid decisions, unknown reports and non-removable subjects are refused without writes', async () => {
    const own = await file();
    expect((await csrf(request(admin).post(`/priv/reports/${own.id}/decide`)).send({ decision: 'delete' })).body.code).toBe('invalid_report_decision');
    expect((await csrf(request(admin).post('/priv/reports/b0b0b0b0-0000-4000-8000-00000000ffff/decide')).send({ decision: 'keep' })).status).toBe(404);
    h.store.tables.content_reports.push({ id: 'b0b0b0b0-0000-4000-8000-000000000005', reporter_user_id: 42, subject_type: 'user_profile', subject_id: '28',
      origin_architecture: 'main', reason_code: 'spam', status: 'open' });
    expect((await csrf(request(admin).post('/priv/reports/b0b0b0b0-0000-4000-8000-000000000005/decide')).send({ decision: 'remove' })).body.code)
      .toBe('report_subject_not_removable');
    expect(h.store.tables.moderation_subject_state[0].visibility_state).toBe('visible');
  });
});

describe('R2 (iMac review of bf9bbc79): a decision is claimed before any effect', () => {
  async function file() { await request(user).post('/report').send(body); return h.store.tables.content_reports[0]; }
  // Pause the first decide request right after it read the report, run the
  // other decision to completion, then let the first one continue.
  async function race(first, second) {
    const own = await file();
    const repository = await import('../moderationArch/moderation/repository.js');
    const realGetReport = repository.getReport;
    let release; let signal; let paused = true;
    const gate = new Promise((resolve) => { release = resolve; });
    const readStarted = new Promise((resolve) => { signal = resolve; });
    const spy = vi.spyOn(repository, 'getReport').mockImplementation(async (...args) => {
      const snapshot = await realGetReport(...args);
      if (paused) { paused = false; signal(); await gate; }
      return snapshot;
    });
    try {
      const stale = csrf(request(admin).post(`/priv/reports/${own.id}/decide`)).send({ decision: first }).then((r) => r);
      await readStarted;
      const winner = await csrf(request(admin).post(`/priv/reports/${own.id}/decide`)).send({ decision: second });
      release();
      return { winner, stale: await stale };
    } finally { release(); spy.mockRestore(); }
  }

  test('a stale Remove after a completed Keep is refused and removes nothing', async () => {
    const { winner, stale } = await race('remove', 'keep');
    expect(winner.status).toBe(200);
    expect(stale.status).toBe(409); expect(stale.body.code).toBe('report_already_decided');
    expect(h.store.tables.moderation_subject_state[0].visibility_state).toBe('visible');
    expect(h.store.tables.content_reports[0].status).toBe('resolved_no_action');
    expect(h.audits.filter((a) => a.actionType === 'content_removed')).toHaveLength(0);
  });

  test('a stale Keep after a completed Remove is refused; the removal and its record stand', async () => {
    const { winner, stale } = await race('keep', 'remove');
    expect(winner.status).toBe(200); expect(winner.body.resolvedReportIds).toHaveLength(1);
    expect(stale.status).toBe(409); expect(stale.body.code).toBe('report_already_decided');
    expect(h.store.tables.moderation_subject_state[0].visibility_state).toBe('removed');
    expect(h.store.tables.content_reports[0].status).toBe('resolved_action');
  });

  test('a removal that fails after the claim gives the claim back: the report is undecided again', async () => {
    const own = await file();
    // The effect fails after the claim: the reported post is gone and has no
    // state row to act on. (A child-safety subject is now refused before any
    // claim, C5-6.7/R6, so it can no longer stand in for this failure.)
    const [stateRow] = h.store.tables.moderation_subject_state.splice(0);
    const postRow = h.store.tables.rora_posts.find((row) => row.id === 1943);
    h.store.tables.rora_posts = h.store.tables.rora_posts.filter((row) => row !== postRow);
    const failed = await csrf(request(admin).post(`/priv/reports/${own.id}/decide`)).send({ decision: 'remove' });
    expect(failed.status).toBe(404); expect(failed.body.code).toBe('report_subject_not_found');
    expect(h.store.tables.content_reports[0]).toMatchObject({ status: 'open', resolved_by: null, resolved_at: null });
    h.store.tables.moderation_subject_state.push(stateRow); h.store.tables.rora_posts.push(postRow);
    expect(h.store.tables.moderation_subject_state[0].visibility_state).toBe('visible');
    const retried = await csrf(request(admin).post(`/priv/reports/${own.id}/decide`)).send({ decision: 'remove' });
    expect(retried.status).toBe(200);
    expect(h.store.tables.content_reports[0].status).toBe('resolved_action');
  });
});
