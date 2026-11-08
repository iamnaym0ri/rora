// Generates the Verse Logs (PS-FUNC-API-122) client fixtures from the REAL writer and the REAL owner-log reader, so
// the contract file is what GET /verses/:id/admin/audit returns. In-memory tables; nothing real is written.
process.env.SUPABASE_URL = 'http://127.0.0.1:9'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture';
const root = '/home/iamnaym0ri/projects/rora-main-b4/backend-logic/';
const { createMemoryTables } = await import(root + 'tests/helpers/memoryTables.mjs');
const tables = createMemoryTables({ verse_owner_audit_events: [] });
const { recordOwnerAuditEvent } = await import(root + 'verseArch/controlPlane/ownerAuditService.js');
const m = await import(root + 'verseArch/services/versePostOutcomeLog.js');
const { projectAuditActivity } = await import(root + 'verseArch/controlPlane/ownerAuditService.js');
const rows = [];
const record = async (args) => { const row = { id: String(rows.length + 1), verse_id: args.verseId, actor_user_id: args.actorUserId, actor_subaccount_id: args.actorSubaccountId,
  action_type: args.actionType, target_type: args.targetType, target_id: args.targetId, summary: args.summary, before_state: null, after_state: null, impact: null,
  metadata: args.metadata, trace_id: args.traceId, created_at: `2026-11-08T12:0${rows.length}:00.000Z` }; rows.push(row); return row; };
await m.recordVersePostOutcome({ verseId: 77, userId: 30, personaId: 12, outcome: 'refused', surface: 'showcase_work' }, { record });
await m.recordVersePostOutcome({ verseId: 77, userId: 30, personaId: 12, postId: 501, outcome: 'removed', surface: 'post' }, { record });
await m.recordVersePostOutcome({ verseId: 77, userId: 28, personaId: 13, outcome: 'failed', surface: 'post' }, { record });
const entries = rows.reverse().map((row) => ({ activity: projectAuditActivity(row), id: row.id, verseId: row.verse_id, actorUserId: row.actor_user_id,
  actorSubaccountId: row.actor_subaccount_id, actionType: row.action_type, targetType: row.target_type, targetId: row.target_id, summary: row.summary,
  beforeState: null, afterState: null, impact: null, metadata: row.metadata, traceId: row.trace_id, createdAt: row.created_at }));
const contract = {
  version: m.VERSE_POST_OUTCOME_CONTRACT, finding: 'PS-FUNC-API-122', owner: 'server', consumers: ['android (Verse Logs / Activity page)', 'imac (parity read)'],
  route: 'GET /verses/:id/admin/audit?limit=100 (unchanged; owner only, verse.settings.manage)',
  actions: m.VERSE_POST_OUTCOME_ACTIONS, summaries: m.VERSE_POST_OUTCOME_SUMMARIES, surfaces: m.VERSE_POST_OUTCOME_SURFACES,
  rules: [
    'An entry is authored: activity.kind "authored", actor.kind "person" (the post\'s author: userId + subaccountId, resolved like any member entry).',
    'targetType is post, showcase_work or reader_work; targetId is the post id when a post existed (removed), null when nothing was posted (refused, failed).',
    'The summary is one of the three texts above. Render it as-is; never derive a reason. No matcher, match, hash, reason code or score is ever present: a known-content refusal reads like any rule removal.',
    'metadata carries only { contract, outcome, surface }.',
    'Recorded when: a create is refused before publication (Aesthetic/Verse post, Showcase work: 422 content_refused); a create fails on Rora\'s side with nothing posted (5xx from the staged media boundary); a post becomes removed by any moderation path (automated, async media review, moderator), once per post.',
    'Posts of predefined Verses without a numeric Verse id are not logged (no owner log).'],
  fixtures: { audit: { available: true, entries, limit: 100, offset: 0, count: entries.length } },
};
(await import('node:fs')).writeFileSync(process.argv[2], JSON.stringify(contract, null, 2) + '\n');
