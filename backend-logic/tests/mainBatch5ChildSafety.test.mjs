// MAIN-B5 C5-6.7 (B5-06.7, owner decision 2026-10-18, CSAM option A) through
// the real privilege router over isolated rows. Fixture reports only: no real
// report, content or media. The database functions are modelled here; D6 is
// proven on disposable PostgreSQL (mainBatch5ChildSafetyPreservation.pgproof.mjs).
import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, tier: 'admin', audits: [], events: [], requiredAuditFails: false, calls: [], preserveFails: false }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...args) => h.store.client.from(...args), rpc: (...args) => h.store.client.rpc(...args) } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: { from: (...args) => h.store.client.from(...args), rpc: (...args) => h.store.client.rpc(...args) } }));
vi.mock('../shared/rateLimit.js', () => ({ rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock('../moderationArch/shared/audit.js', () => ({ recordUserEvent: async () => {}, recordSystemEvent: async () => {},
  recordPrivilegedEvent: async (event) => { h.events.push(event); }, getSubjectAuditTrail: async () => [] }));
vi.mock('../moderationArch/privilege/privilegeSessionMiddleware.js', () => ({
  default: (req, _res, next) => { req.privilegedActor = { id: '11111111-1111-4111-8111-111111111111', username: 'operator', tier: h.tier, status: 'active' };
    req.privilegedSession = { id: '22222222-2222-4222-8222-222222222222' }; next(); },
  cookieOptions: {}, getCookieName: () => 'priv_session' }));
vi.mock('../moderationArch/privilege/privilegeAuditService.js', async () => ({
  ...(await vi.importActual('../moderationArch/privilege/privilegeAuditService.js')),
  recordAuditEvent: vi.fn(async (event) => { h.audits.push({ ...event, required: false }); }),
  recordAuditEventRequired: vi.fn(async (event) => {
    h.calls.push(['audit', event.payload?.phase || 'done']);
    if (h.requiredAuditFails) throw Object.assign(new Error('audit unavailable'), { status: 503, code: 'privilege_audit_unavailable' });
    h.audits.push({ ...event, required: true }); return { ok: true };
  }) }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { default: privilegeRouter } = await import('../moderationArch/privilege/privilegeRouter.js');

const admin = express(); admin.use(cookieParser()); admin.use(express.json()); admin.use('/priv', privilegeRouter);
const csrf = (r) => r.set('Cookie', 'priv_csrf=fixture-token').set('x-priv-csrf-token', 'fixture-token');
const CSAM = 'c5c5c5c5-0000-4000-8000-000000000001';
const SPAM = 'c5c5c5c5-0000-4000-8000-000000000002';
const CASE = 'RORA-0f0f0f0f-0000-4000-8000-000000000001';

function seed() {
  h.calls = [];
  h.store = createMemoryTables({
    rora_posts: [{ id: 1950, user_id: 28, verse_id: null, verse_type: null, post_type: 'post', created_at: '2026-10-10T00:00:00Z' }],
    rora: [{ id: 30, username: 'fixture_reporter' }, { id: 28, username: 'fixture_uploader' }],
    moderation_subject_state: [{ id: 1, subject_type: 'post', subject_id: '1950', visibility_state: 'visible', decision_state: 'clean',
      reason_codes: [], owner_user_id: 28, metadata: {}, updated_at: '2026-10-10T00:00:00Z' }],
    content_reports: [
      { id: CSAM, reporter_user_id: 30, subject_type: 'post', subject_id: '1950', origin_architecture: 'main', reason_code: 'csam', status: 'open', created_at: '2026-10-12T00:00:00Z' },
      { id: SPAM, reporter_user_id: 30, subject_type: 'post', subject_id: '1950', origin_architecture: 'main', reason_code: 'spam', status: 'open', created_at: '2026-10-13T00:00:00Z' },
    ],
    child_safety_cases: [],
  }, { rpc: {
    open_child_safety_case_v1: async (args, tables) => {
      h.calls.push(['open_case', args.p_assessment]);
      tables.child_safety_cases.push({ case_reference: CASE, subject_type: args.p_subject_type, subject_id: args.p_subject_id, state: 'open',
        external_report_status: 'not_reported', opened_at: '2026-10-18T02:00:00Z' });
      return CASE;
    },
    preserve_child_safety_report_subject_v1: async (args) => {
      h.calls.push(['preserve', args.p_case, args.p_report]);
      if (h.preserveFails) throw { code: '57014', message: 'canceling statement due to statement timeout' };
      return '2027-10-18T02:00:00.000Z';
    },
    child_safety_preservation_status_v1: async (args) => (args.p_cases.includes(CASE) && h.calls.some((c) => c[0] === 'preserve')
      ? [{ case_reference: CASE, preserve_until: '2027-10-18T02:00:00.000Z', media_count: 2 }] : []),
    record_child_safety_report_v1: async (args, tables) => {
      h.calls.push(['record', args.p_reference]);
      Object.assign(tables.child_safety_cases.find((row) => row.case_reference === args.p_case),
        { external_report_status: 'reported', external_report_reference: args.p_reference, external_reported_at: args.p_reported });
      return args.p_reported;
    },
  } });
}
beforeEach(() => { seed(); h.tier = 'admin'; h.audits = []; h.events = []; h.requiredAuditFails = false; h.preserveFails = false; });

const list = () => request(admin).get('/priv/reports?status=open&groupBy=reason');
const remove = (id = CSAM) => csrf(request(admin).post(`/priv/reports/${id}/decide`)).send({ decision: 'remove' });
const report = (id) => h.store.tables.content_reports.find((row) => row.id === id);
const state = () => h.store.tables.moderation_subject_state[0];

describe('C5-6.7 listing: pinned, flagged, never grouped', () => {
  test('CSAM reports come first in their own section, flagged and blurred; ordinary rows, pages and counts exclude them', async () => {
    const response = await list();
    expect(response.status).toBe(200);
    expect(response.body.childSafetyReports.map((row) => row.id)).toEqual([CSAM]);
    expect(response.body.childSafetyReports[0].childSafety).toEqual({ pinned: true, mediaBlurred: true, revealTier: 'root', case: null, preservation: null });
    expect(response.body.childSafetyCount).toBe(1);
    expect(response.body.reports.map((row) => row.id)).toEqual([SPAM]);
    expect(response.body.page.total).toBe(1);
    expect(response.body.reasonCounts.map((entry) => entry.reasonCode)).not.toContain('csam');
    expect(response.body.reasonCounts.find((entry) => entry.reasonCode === 'spam').count).toBe(1);
    // Filtering by the CSAM reason shows only the pinned section.
    const filtered = await request(admin).get('/priv/reports?status=open&reasonCode=csam');
    expect(filtered.body.reports).toEqual([]); expect(filtered.body.childSafetyReports.map((row) => row.id)).toEqual([CSAM]);
  });
});

describe('C5-6.7 Remove on a CSAM report', () => {
  test('a moderator is refused; nothing changes', async () => {
    h.tier = 'mod';
    const response = await remove();
    expect(response.status).toBe(403); expect(response.body.code).toBe('child_safety_restricted');
    expect(report(CSAM).status).toBe('open'); expect(state().visibility_state).toBe('visible'); expect(h.calls).toEqual([]);
  });
  test('an admin: audit first, then the case, then preservation, then the removal; the uploader is not notified', async () => {
    const response = await remove();
    expect(response.status).toBe(200);
    expect(response.body.childSafety).toEqual({ caseReference: CASE, preservedUntil: '2027-10-18T02:00:00.000Z' });
    expect(h.calls.slice(0, 3)).toEqual([['audit', 'authorized'], ['open_case', `content-report:${CSAM}`], ['preserve', CASE, CSAM]]);
    expect(state()).toMatchObject({ visibility_state: 'removed', decision_state: 'actioned' });
    expect(state().reason_codes).toContain('csam');
    expect(report(CSAM).status).toBe('resolved_action'); expect(report(SPAM).status).toBe('resolved_action');
    expect(Object.keys(h.store.tables).filter((name) => /notif|inbox|push/i.test(name))).toEqual([]);
    const listed = await list();
    expect(listed.body.childSafetyReports).toEqual([]);
    const all = await request(admin).get('/priv/reports?groupBy=reason');
    expect(all.body.childSafetyReports[0].childSafety.case).toMatchObject({ caseReference: CASE, state: 'open', externalReportStatus: 'not_reported' });
    expect(all.body.childSafetyReports[0].childSafety.preservation).toEqual({ preserveUntil: '2027-10-18T02:00:00.000Z', mediaCount: 2 });
  });
  test('no preservation, no removal: 503 with Retry-After, the claim given back, the content still up', async () => {
    h.preserveFails = true;
    const response = await remove();
    expect(response.status).toBe(503); expect(response.body.code).toBe('child_safety_preservation_unavailable');
    expect(response.headers['retry-after']).toBe('5');
    expect(report(CSAM).status).toBe('open'); expect(state().visibility_state).toBe('visible');
    h.preserveFails = false;
    expect((await remove()).status).toBe(200);
  });
  test('no audit, no decision: the fail-closed intent audit refuses before any case or preservation', async () => {
    h.requiredAuditFails = true;
    const response = await remove();
    expect(response.status).toBe(503);
    expect(h.calls.filter((call) => call[0] !== 'audit')).toEqual([]);
    expect(report(CSAM).status).toBe('open'); expect(state().visibility_state).toBe('visible');
  });
  test('Keep is still refused for a CSAM report (the child-safety workflow decides it)', async () => {
    const response = await csrf(request(admin).post(`/priv/reports/${CSAM}/decide`)).send({ decision: 'keep' });
    expect(response.status).toBe(409); expect(response.body.code).toBe('child_safety_workflow_required');
  });
});

describe('C5-6.7 media and the NCMEC record', () => {
  test('the media route answers a blurred placeholder without the flag, and refuses a reveal by anyone but root', async () => {
    const blurred = await request(admin).get(`/priv/reports/${CSAM}/media`);
    expect(blurred.body).toEqual({ available: false, reason: 'child_safety_blurred', revealTier: 'root', items: [] });
    const refused = await request(admin).get(`/priv/reports/${CSAM}/media?reveal=child_safety`);
    expect(refused.status).toBe(403); expect(refused.body.code).toBe('child_safety_reveal_restricted');
  });
  test('the NCMEC CyberTipline number and date are audited fail-closed before they are recorded', async () => {
    h.tier = 'root';
    await remove();
    h.requiredAuditFails = true;
    const refused = await csrf(request(admin).post(`/priv/safety/cases/${CASE}/record-report`))
      .send({ externalReference: 'CT-123456789', reportedAt: '2026-10-18T01:00:00.000Z' });
    expect(refused.status).toBe(503);
    expect(h.calls.some((call) => call[0] === 'record')).toBe(false);
    h.requiredAuditFails = false;
    const recorded = await csrf(request(admin).post(`/priv/safety/cases/${CASE}/record-report`))
      .send({ externalReference: 'CT-123456789', reportedAt: '2026-10-18T01:00:00.000Z' });
    expect(recorded.status).toBe(200);
    const audits = h.audits.filter((row) => row.actionType === 'child_safety_report_recorded');
    expect(audits.map((row) => [row.required, row.payload.phase || 'done'])).toEqual([[true, 'authorized'], [false, 'done']]);
    expect(h.store.tables.child_safety_cases[0]).toMatchObject({ external_report_status: 'reported', external_report_reference: 'CT-123456789' });
  });
  test('recording the NCMEC report stays root-only', async () => {
    await remove();
    const response = await csrf(request(admin).post(`/priv/safety/cases/${CASE}/record-report`))
      .send({ externalReference: 'CT-1', reportedAt: '2026-10-18T01:00:00.000Z' });
    expect(response.status).toBe(403);
    expect(h.calls.some((call) => call[0] === 'record')).toBe(false);
  });
});
