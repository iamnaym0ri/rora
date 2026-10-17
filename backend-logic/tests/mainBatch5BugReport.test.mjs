// MAIN-B5 §1.5 (C5-1.5): "Report bug" on a failed delivery. Real controller,
// schema and service over isolated in-memory rows; no real bug report is filed.
import express from 'express';
import request from 'supertest';
import { beforeEach, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null, allowed: true }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...args) => h.store.client.from(...args), rpc: (...args) => h.store.client.rpc(...args) } }));
vi.mock('../middlewares/requireAuth.js', () => ({ default: (req, res, next) => (req.session?.user?.id ? next() : res.status(401).json({ error: 'Unauthorized' })) }));
vi.mock('../shared/rateLimit.js', () => ({ rateLimitKeyed: async () => ({ allowed: h.allowed }) }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { default: router } = await import('../moderationArch/moderationController.js');
const app = express(); app.use(express.json()); app.use((req, _res, next) => { req.session = { user: { id: 30 } }; next(); }); app.use(router);

const failure = { operationType: 'comment_edit', operationId: 'op_8f4c2a10-5b1e-4c2d-9e3f-000000000001', surface: 'joined_feed.comments',
  errorClass: 'server', outcome: 'failed', httpStatus: 503, errorCode: 'outcome_unknown', attempts: 2, appVersion: '1.5.0', buildId: 'b5-dev',
  platform: 'ios', targetType: 'comment', targetId: '501', occurredAt: '2026-10-17T21:00:00.000Z' };
beforeEach(() => { h.store = createMemoryTables({ bug_reports: [], bug_report_events: [] }); h.allowed = true; });

test('a failure alone files one composed, categorised report with the structured details attached', async () => {
  const response = await request(app).post('/bug-report').send({ failure });
  expect(response.status).toBe(201);
  const [row] = h.store.tables.bug_reports;
  expect(response.body.reportId).toBe(row.id);
  expect(row).toMatchObject({ reporter_user_id: 30, category: 'feature_broken', severity_level: 'moderate', affected_area: 'joined_feed.comments',
    title: 'Delivery failed: comment edit (joined_feed.comments)' });
  expect(row.description).toContain('Operation: comment_edit op_8f4c2a10-5b1e-4c2d-9e3f-000000000001 after 2 attempt(s)');
  expect(row.description).toContain('App: ios 1.5.0 (b5-dev)');
  expect(row.attachments.failure).toEqual(failure);
  expect(h.store.tables.bug_report_events.map((event) => event.event_type)).toEqual(['submitted', 'severity_classified']);
});

test('message operations route to the DM category; typed words still win over the composed text', async () => {
  await request(app).post('/bug-report').send({ failure: { ...failure, operationType: 'message_attachments', operationId: 'op-2' } });
  expect(h.store.tables.bug_reports[0].category).toBe('dm_failure');
  await request(app).post('/bug-report').send({ failure: { ...failure, operationId: 'op-3' }, description: 'It went red twice.' });
  expect(h.store.tables.bug_reports[1].description).toBe('It went red twice.');
});

test('a second tap for the same failed operation answers with the first report, never a second row', async () => {
  const first = await request(app).post('/bug-report').send({ failure });
  const second = await request(app).post('/bug-report').send({ failure });
  expect(second.status).toBe(200);
  expect(second.body).toMatchObject({ reportId: first.body.reportId, duplicate: true });
  expect(h.store.tables.bug_reports).toHaveLength(1);
});

test('no content is accepted: unknown fields, free text in identifiers and unknown vocabularies are refused', async () => {
  for (const bad of [{ ...failure, commentText: 'what the member wrote' }, { ...failure, surface: 'joined feed: my words' },
    { ...failure, operationType: 'post_text' }, { ...failure, platform: 'desktop' }, { ...failure, targetId: 'hello world' }]) {
    const response = await request(app).post('/bug-report').send({ failure: bad });
    expect(response.status).toBe(400);
  }
  expect(h.store.tables.bug_reports).toHaveLength(0);
});

test('ordinary bug reports are unchanged: all three fields still required without a failure', async () => {
  expect((await request(app).post('/bug-report').send({ title: 'x' })).status).toBe(400);
  const ok = await request(app).post('/bug-report').send({ title: 'Broken', description: 'Steps', category: 'visual_glitch' });
  expect(ok.status).toBe(201);
  expect(h.store.tables.bug_reports[0].attachments).toBeNull();
});

test('rate limit answers 429 with a stable code and nothing is stored', async () => {
  h.allowed = false;
  const response = await request(app).post('/bug-report').send({ failure });
  expect(response.status).toBe(429); expect(response.body.code).toBe('bug_report_rate_limited');
  expect(h.store.tables.bug_reports).toHaveLength(0);
});
