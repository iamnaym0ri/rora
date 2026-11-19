// Release 2.2.19k (owner brief S6, R1-R3): "check if it actually submits a report and same for the feedback overlay".
// End to end over isolated in-memory rows, no real report filed: the payloads exactly as the two app surfaces send
// them (rora-frontend/src/main/support/MainSupportContext.jsx and main/settings/components/SettingsSupportSection.jsx),
// every category each surface offers, through the REAL moderation router, schema and services, into bug_reports and
// feedback_submissions; then read back by the same service functions the admin portal's routes call
// (privilegeRouter: getBugReports / getBugReportDetail, getFeedbackList / getFeedbackDetail).
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ store: null }));
vi.mock('../shared/db.js', () => ({ supabase: { from: (...args) => h.store.client.from(...args), rpc: (...args) => h.store.client.rpc(...args) } }));
vi.mock('../middlewares/requireAuth.js', () => ({ default: (req, res, next) => (req.session?.user?.id ? next() : res.status(401).json({ error: 'Unauthorized' })) }));
vi.mock('../shared/rateLimit.js', () => ({ rateLimitKeyed: async () => ({ allowed: true }) }));

const { createMemoryTables } = await import('./helpers/memoryTables.mjs');
const { default: router } = await import('../moderationArch/moderationController.js');
const bugs = await import('../moderationArch/bugReport/bugReportService.js');
const feedback = await import('../moderationArch/feedback/feedbackService.js');
const { ALL_BUG_CATEGORIES, ALL_FEEDBACK_CATEGORIES } = await import('../moderationArch/shared/contracts.js');

const app = express();
app.use(express.json());
app.use((req, _res, next) => { req.session = { user: { id: 30 } }; next(); });
app.use(router);
beforeEach(() => {
  h.store = createMemoryTables({ bug_reports: [], bug_report_events: [], feedback_submissions: [], rora: [{ id: 30, account_id: 'acct-30' }] });
});

// The vocabularies each surface offers today (mirrored from the client files named above).
const SUPPORT_BUG_CATEGORIES = ['authentication_issue', 'data_integrity', 'feature_broken', 'content_display_error', 'verse_behavior',
  'notification_failure', 'search_failure', 'visual_glitch', 'performance_minor', 'edge_case'];
const SETTINGS_BUG_CATEGORIES = ['feature_broken', 'visual_glitch', 'content_display_error', 'notification_failure', 'search_failure',
  'verse_behavior', 'dm_failure', 'integration_failure', 'security_vulnerability', 'edge_case'];
const FEEDBACK_CATEGORIES = ['feature_request', 'praise', 'complaint', 'experience_feedback', 'other'];
// The shape captureClientContext() (main/support/supportConfig.js) builds on a phone.
const clientContext = { capturedAt: '2026-11-19T09:00:00.000Z', route: '/main/feed', viewport: '412x915', pointer: 'touch',
  browser: 'Chrome 141', platform: 'Android', language: 'en-GB', timeZone: 'Europe/London' };

describe('Report a bug', () => {
  test('every category either surface offers is one the server accepts', () => {
    for (const c of [...SUPPORT_BUG_CATEGORIES, ...SETTINGS_BUG_CATEGORIES]) expect(ALL_BUG_CATEGORIES, c).toContain(c);
    for (const c of FEEDBACK_CATEGORIES) expect(ALL_FEEDBACK_CATEGORIES, c).toContain(c);
  });

  test.each(SUPPORT_BUG_CATEGORIES)('the guided overlay (%s) stores a row the admin list and detail read back', async (category) => {
    const sent = {
      title: 'Feed: posts stop loading', description: 'The feed shows a spinner after a few posts.', category,
      affected_area: 'Main › Feed', steps_to_reproduce: '1. Open the feed\n2. Scroll', origin_architecture: 'main',
      impact: 'workaround', frequency: 'sometimes', client_context: clientContext,
    };
    const response = await request(app).post('/bug-report').send(sent);
    expect(response.status).toBe(201);
    const [row] = h.store.tables.bug_reports;
    expect(row).toMatchObject({ reporter_user_id: 30, title: sent.title, description: sent.description, category,
      steps_to_reproduce: sent.steps_to_reproduce, affected_area: sent.affected_area, origin_architecture: 'main' });
    expect(row.attachments).toMatchObject({ impact: 'workaround', frequency: 'sometimes' });
    expect(h.store.tables.bug_report_events.length).toBeGreaterThan(0);
    // What the admin portal's list and detail routes call (root tier sees every severity).
    const list = await bugs.getBugReports({ limit: 50, offset: 0 }, 'root');
    expect(JSON.stringify(list)).toContain(sent.title);
    const detail = await bugs.getBugReportDetail(row.id, 'root');
    expect(JSON.stringify(detail)).toContain(sent.description);
  });

  test('the Settings form (Verse-less, no triage fields) stores its row too', async () => {
    const response = await request(app).post('/bug-report').send({
      title: 'Settings toggle does nothing', description: 'Turning it off and on has no effect.', category: 'dm_failure',
      steps_to_reproduce: undefined, affected_area: 'Settings', origin_architecture: 'main', client_context: clientContext,
    });
    expect(response.status).toBe(201);
    expect(h.store.tables.bug_reports).toHaveLength(1);
  });

  test('a context field the strict schema does not name is refused (the client sends none)', async () => {
    const response = await request(app).post('/bug-report').send({ title: 'x', description: 'y', category: 'edge_case',
      client_context: { ...clientContext, appVersion: '2.2.19i' } });
    expect(response.status).toBe(400);
    expect(h.store.tables.bug_reports).toHaveLength(0);
  });

  test('an unknown category is refused with a clear error and stores nothing', async () => {
    const response = await request(app).post('/bug-report').send({ title: 'x', description: 'y', category: 'made_up' });
    expect(response.status).toBe(400);
    expect(h.store.tables.bug_reports).toHaveLength(0);
  });
});

describe('Send feedback', () => {
  test.each(FEEDBACK_CATEGORIES)('the overlay (%s) stores a row the admin list and detail read back', async (category) => {
    const sent = { category, subject: 'Rating 4/5 · Feed', body: 'Love the new feed. The share sheet feels slow.', origin_architecture: 'main' };
    const response = await request(app).post('/feedback').send(sent);
    expect(response.status).toBe(201);
    const [row] = h.store.tables.feedback_submissions;
    expect(row).toMatchObject({ reporter_user_id: 30, category, subject: sent.subject, body: sent.body, origin_architecture: 'main' });
    const list = await feedback.getFeedbackList({ limit: 50, offset: 0 });
    expect(JSON.stringify(list)).toContain(sent.body);
    const detail = await feedback.getFeedbackDetail(row.id);
    expect(JSON.stringify(detail)).toContain(sent.subject);
  });
});
