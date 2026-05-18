# Channel Hub Trust, Moderation, Audit, And Analytics - Implementation Brief

Date: 2026-05-17
Audience: next implementation agent

Goal: turn Channel Hub's currently honest placeholder admin surfaces into real production systems for reports, moderation queue, audit history, and useful analytics. The Command Panel primitive and Channel Hub shell are already strong. This brief targets the unfinished backend/product systems behind the admin promises.

Do not rebuild Channel Hub. Do not fork the Command Panel. Add the missing trust/ops systems underneath the existing recipe and wire them into the current command/action-sheet surfaces.

---

## 1. Current State

Channel Hub now has:

- real rooms/channels with live `channel_id` flow
- channel-scoped fetch/send
- owner/member write restrictions
- pins
- setup tasks
- access requests
- design customization
- command panel provider architecture
- command destinations for support, diagnostics, stats, moderation, and restricted-channel review
- an honest `moderationQueue` sheet that says the backend is not wired
- local/basic stats that say message volume and active users are unavailable

Recent verification showed:

- full Channel Hub Playwright spec: 55 passed, 2 skipped
- command-panel smoke passed
- runtime contract passed
- build and backend syntax passed

Remaining major gaps:

- no real user report creation flow
- no persisted moderation queue
- no moderation action history
- no moderation audit log
- no real activity analytics endpoint
- no analytics time windows
- no report/analytics integration in the Command Panel beyond placeholder/local sheets

This work should make Channel Hub feel like a real owned community product: members can report problems, owners/mods can review and resolve reports, and the owner can inspect activity health without fake metrics.

---

## 2. Product Outcome

After this pass:

- A member can report a message, channel, or user from Channel Hub.
- The report is stored in the database with enough context to review later.
- Owners/mods can open the Command Panel and review a real moderation queue.
- Owners/mods can resolve, dismiss, or escalate a report.
- Every moderation action writes an immutable audit event.
- Owners can open diagnostics/audit history and see recent admin actions.
- Owners can open stats and see real message/activity counts for the Verse and active channel.
- All sensitive actions are permission checked on the backend.
- The frontend remains honest when no reports or no analytics data exist.

---

## 3. Read First

Read these files before editing:

- `docs/reports/command-panel-production-upgrade-2026-05-17.md`
- `docs/reports/channel-hub-chat-persistence-and-restyle-2026-05-17.md`
- `docs/reports/channel-hub-instance-reentry-bug-2026-05-17.md`
- `rora-frontend/src/commands/providers/channelHubCommands.js`
- `rora-frontend/src/blocks/features/actionSheetBlock.jsx`
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`
- `rora-frontend/src/blocks/features/chatBlock.jsx`
- `rora-frontend/src/blocks/features/channelStageBlock.jsx`
- `rora-frontend/src/blocks/features/channelListBlock.jsx`
- `rora-frontend/src/verseNav.jsx`
- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/schemas/`
- existing moderation/audit patterns under `backend-logic/moderationArch/` and privilege/audit routes

Use existing backend patterns:

- existing auth middleware
- existing logger utilities
- existing validation style
- existing rate-limit patterns
- existing Supabase service role/client patterns
- existing owner/mod permission checks around Channel Hub endpoints

---

## 4. Implementation Strategy

Build this in four layers:

1. Database and model contracts
2. Backend services/routes with authorization
3. Frontend Command Panel/action-sheet integration
4. Tests, reports, and verification

Prefer a useful production slice over a giant abstract framework.

The best first slice is:

- report message
- report channel
- list moderation queue
- resolve/dismiss report
- audit every action
- show real queue in Command Panel
- show real stats counts

Then expand to user reports, escalation, filters, and richer analytics.

---

## 5. Database Model

Follow repo rules: for small/medium Supabase changes, run SQL directly against the live database using backend `.env` credentials instead of creating migration files, unless a durable migration file is clearly required. Since this adds new production tables, decide carefully. If the repo has a durable migration convention for feature tables, use it. Otherwise run SQL directly and document exact SQL in the report.

Recommended tables:

### 5.1 `verse_moderation_reports`

Purpose: persisted queue items.

Fields:

```sql
id bigserial primary key
verse_id bigint not null
channel_id bigint null
room_id bigint null
message_id uuid null
reported_user_id bigint null
reporter_user_id bigint not null
target_type text not null -- message | channel | user | verse
reason text not null
details text null
status text not null default 'open' -- open | reviewing | resolved | dismissed | escalated
severity text not null default 'normal' -- low | normal | high | urgent
created_at timestamptz not null default now()
updated_at timestamptz not null default now()
resolved_at timestamptz null
resolved_by bigint null
resolution_note text null
metadata jsonb not null default '{}'::jsonb
```

Indexes:

```sql
(verse_id, status, created_at desc)
(verse_id, channel_id, created_at desc)
(reported_user_id, created_at desc)
(reporter_user_id, created_at desc)
```

Constraints:

- `target_type` must be one of allowed values.
- `status` must be one of allowed values.
- `severity` must be one of allowed values.
- At least one target field must be present for message/channel/user reports.

### 5.2 `verse_moderation_actions`

Purpose: immutable action trail for each report.

Fields:

```sql
id bigserial primary key
report_id bigint not null references verse_moderation_reports(id)
verse_id bigint not null
actor_user_id bigint not null
action text not null -- created | assigned | status_changed | dismissed | resolved | escalated | note_added
from_status text null
to_status text null
note text null
created_at timestamptz not null default now()
metadata jsonb not null default '{}'::jsonb
```

Indexes:

```sql
(report_id, created_at desc)
(verse_id, created_at desc)
(actor_user_id, created_at desc)
```

### 5.3 `verse_audit_events`

Purpose: broader owner/admin audit history, not only reports.

Fields:

```sql
id bigserial primary key
verse_id bigint not null
actor_user_id bigint null
event_type text not null
entity_type text null
entity_id text null
summary text not null
created_at timestamptz not null default now()
metadata jsonb not null default '{}'::jsonb
```

Initial event types:

- `moderation.report.created`
- `moderation.report.resolved`
- `moderation.report.dismissed`
- `moderation.report.escalated`
- `channel.created`
- `channel.updated`
- `channel.archived`
- `room.created`
- `room.updated`
- `room.archived`
- `pin.created`
- `pin.deleted`
- `access_request.created`
- `access_request.resolved`
- `design.updated`
- `setup_task.completed`

Do not backfill all historical events unless it is easy and safe. Start recording from this pass forward.

Indexes:

```sql
(verse_id, created_at desc)
(verse_id, event_type, created_at desc)
(actor_user_id, created_at desc)
```

### 5.4 Analytics Tables

Do not overbuild analytics storage on day one.

First choice: compute basic stats from existing tables:

- `verse_chat_messages`
- `verse_chat_channels`
- rooms table used by Channel Hub
- `verse_channel_pins`
- `verse_channel_access_requests`
- `verse_moderation_reports`
- setup task table
- membership table

Only add aggregate tables if direct queries are too slow or missing required history.

If adding a rollup table, keep it simple:

```sql
verse_activity_daily
id bigserial primary key
verse_id bigint not null
day date not null
messages_count integer not null default 0
active_senders_count integer not null default 0
reports_count integer not null default 0
resolved_reports_count integer not null default 0
created_at timestamptz not null default now()
updated_at timestamptz not null default now()
unique (verse_id, day)
```

But prefer live SQL counts for the first implementation.

---

## 6. Backend API

Add routes under existing Verse routes.

Recommended endpoints:

### 6.1 Create Report

```http
POST /verses/:id/moderation/reports
```

Body:

```json
{
  "target_type": "message",
  "channel_id": 123,
  "room_id": 456,
  "message_id": "uuid",
  "reported_user_id": 789,
  "reason": "spam",
  "details": "optional text"
}
```

Behavior:

- Requires authenticated user.
- User must be a member or owner/mod of the verse.
- Validate target belongs to the verse.
- Validate channel belongs to verse when provided.
- Validate message belongs to channel/verse when provided.
- Rate limit report creation per user/verse.
- Insert report with `status='open'`.
- Insert moderation action `created`.
- Insert audit event `moderation.report.created`.
- Return created report.

Do not allow anonymous spam reports unless the product explicitly supports guests. For now: authenticated members only.

### 6.2 List Moderation Queue

```http
GET /verses/:id/moderation/reports?status=open&limit=50&cursor=...
```

Behavior:

- Requires owner or mod.
- Returns reports with enough context to review:
  - report id
  - target type
  - reason/details
  - status/severity
  - reporter id/display if available
  - reported user id/display if available
  - channel/room metadata if available
  - message excerpt if target is message
  - created at
  - latest action
- Supports `status`, `target_type`, `channel_id`, `limit`, and cursor/pagination.

### 6.3 Update Report

```http
PATCH /verses/:id/moderation/reports/:reportId
```

Body:

```json
{
  "status": "resolved",
  "resolution_note": "Handled by owner."
}
```

Behavior:

- Requires owner or mod.
- Validate report belongs to verse.
- Allowed status transitions:
  - open -> reviewing
  - open/reviewing -> resolved
  - open/reviewing -> dismissed
  - open/reviewing -> escalated
  - escalated -> resolved/dismissed only if owner
- Update report.
- Insert moderation action.
- Insert audit event.
- Return updated report.

### 6.4 Add Moderation Note

```http
POST /verses/:id/moderation/reports/:reportId/notes
```

Optional but high value.

Behavior:

- Requires owner or mod.
- Adds a moderation action with `action='note_added'`.
- Does not change report status unless status is also provided.

### 6.5 List Audit Events

```http
GET /verses/:id/audit/events?limit=50&type=...
```

Behavior:

- Requires owner.
- Mods may be allowed later, but start owner-only unless the existing role model clearly supports mod audit access.
- Returns recent audit events.
- Exclude sensitive metadata.

### 6.6 Get Analytics

```http
GET /verses/:id/analytics/summary?window=7d
GET /verses/:id/channels/:channelId/analytics?window=7d
```

Behavior:

- Owner or mod can view.
- Members should not see owner analytics unless product says otherwise.
- Start with direct counts:
  - messages count
  - active senders count
  - room count
  - channel count
  - pins count
  - open reports count
  - resolved reports count
  - access request count
  - setup completion count
  - restricted channel count
- Support windows:
  - `24h`
  - `7d`
  - `30d`
  - `all`
- Return `available: true` for real metrics.
- If a metric cannot be computed, include it with `available: false`, not a fake zero.

---

## 7. Backend Implementation Notes

Add model functions in `backend-logic/verseArch/verseModel.js` or a focused model/service file if the existing file is already too large.

Recommended service layer:

- `backend-logic/verseArch/services/moderationService.js`
- `backend-logic/verseArch/services/auditService.js`
- `backend-logic/verseArch/services/analyticsService.js`

If the codebase does not use service files for this area, follow existing local patterns.

Must use existing logger utilities. Do not use raw `console.log/error`.

Permission helpers:

- Reuse existing owner checks where possible.
- Add a shared helper for owner/mod membership checks if one exists or can be added cleanly.
- Backend authorization is mandatory even if frontend hides buttons.

Validation:

- Add Zod schemas under `backend-logic/verseArch/schemas/`.
- Validate route bodies.
- Trim and cap text fields:
  - reason: short enum or max 80 chars
  - details: max 2000 chars
  - resolution note: max 2000 chars

Rate limiting:

- Apply existing rate-limit pattern to report creation.
- Initial default suggestion: max 10 reports per user per verse per hour.

Audit events:

- Add helper:

```js
recordVerseAuditEvent({
  verseId,
  actorUserId,
  eventType,
  entityType,
  entityId,
  summary,
  metadata,
})
```

- Call it from moderation actions first.
- Then opportunistically add calls to existing Channel Hub mutations:
  - create room
  - update/archive room
  - create/update/archive channel
  - create/delete pin
  - resolve access request
  - design update
  - setup task completion

Do not block user-facing operations if audit insertion fails unless the action is security-critical. Log the failure and continue, except for moderation report/action writes where audit should be part of the transaction-like flow as much as Supabase allows.

---

## 8. Frontend Integration

Use the existing Command Panel surfaces:

- `moderation:queue`
- `moderation:restricted-channels`
- `stats:channel-activity`
- `stats:verse-overview`
- `diagnostics:recipe`

### 8.1 Report Creation UI

Add report entry points:

- Message row action: "Report message"
- Channel menu action: "Report channel"
- Member row action: "Report user" if member identity is available

Keep UI small:

- reason select
- optional details textarea
- submit/cancel
- success/error state

Suggested reasons:

- spam
- harassment
- hate
- sexual_content
- violence
- scam
- off_topic
- other

Members can report. Owners/mods can report too.

### 8.2 Moderation Queue Sheet

Replace the current honest unavailable `ModerationQueueSheet` with a live sheet.

It should:

- fetch `/verses/:id/moderation/reports`
- show loading/error/empty states
- group or filter by status
- show report target, reason, details, reporter, channel/message excerpt, created time
- allow owner/mod to:
  - mark reviewing
  - resolve
  - dismiss
  - escalate
  - add note if implemented
- refresh after action

Keep the current unavailable copy only when the endpoint returns unavailable or feature flag is off.

### 8.3 Audit History Sheet

Add a command if useful:

- `audit:history`
- group: diagnostics or moderation
- intent: `OPEN_AUDIT_HISTORY_SHEET`

Or add audit history as a section inside `recipeDiagnostics`.

Recommended: separate sheet from Command Panel:

- label: "Open audit history"
- owner-only
- source: recipe/runtime

UI:

- recent audit events
- event type
- summary
- actor id/name if available
- timestamp
- entity type/id

### 8.4 Analytics Sheets

Upgrade:

- `VerseStatsSheet`
- channel stats mode

Instead of local-only counts, fetch:

- `/verses/:id/analytics/summary`
- `/verses/:id/channels/:channelId/analytics`

UI:

- window selector: 24h / 7d / 30d / all
- cards/rows for real metrics
- "unavailable" badges only for truly missing metrics
- no fake zeros

Keep dense admin style. Do not turn the sheet into a marketing dashboard.

### 8.5 Command Provider Updates

Update `rora-frontend/src/commands/providers/channelHubCommands.js`:

- `moderation:queue` should be `LIVE` once endpoint is wired.
- Add badge for open report count if available in `recipeState` or analytics response.
- Add `audit:history` command if implemented.
- Stats commands should be `LIVE` once real endpoint is wired.

If `recipeState` does not hydrate open report count yet, do not fake it. Either:

- fetch within sheet only, or
- extend recipe state endpoint to include `moderation_summary`.

---

## 9. Recipe State Hydration

Consider extending the Channel Hub recipe state endpoint to include:

```json
{
  "moderation_summary": {
    "open_reports": 3,
    "reviewing_reports": 1,
    "escalated_reports": 0
  },
  "analytics_summary": {
    "messages_24h": 18,
    "active_senders_24h": 5
  }
}
```

Use this only for badges and quick summaries. The moderation queue sheet should still fetch the actual list on open.

Do not overload initial verse entry with large report lists.

---

## 10. Security Requirements

This is trust/safety work. Treat it as high risk.

Rules:

- Members can create reports only inside verses they can access.
- Owners/mods can list and act on reports only inside verses they moderate.
- Report target validation must prevent cross-verse leakage.
- Message excerpt must not leak restricted channel content to unauthorized users.
- Queue list is owner/mod only.
- Audit list is owner only unless explicitly broadened.
- Frontend hiding is not enough. Backend must enforce.
- Rate limit report creation.
- Sanitize returned metadata.
- Never expose service role errors or raw database details to users.
- Use existing logger, not console.

Privacy:

- Reporters may be visible to owners/mods, but do not expose reporter identity to ordinary members.
- Audit history is operational data; keep it owner-only.

---

## 11. Testing Requirements

### 11.1 Backend Tests

Add focused tests, preferably under `backend-logic/tests/`:

- member can create message report in own verse
- non-member cannot create report
- report cannot target a message/channel from another verse
- owner can list reports
- member cannot list reports
- mod can list reports if mod role exists and is supported
- owner can resolve/dismiss/escalate
- member cannot resolve/dismiss/escalate
- every report creation writes moderation action
- every moderation status change writes audit event
- analytics summary returns real counts from fixture data
- channel analytics only counts target channel

### 11.2 Frontend Playwright

Add or update `rora-frontend/tests/visual/channel-hub.spec.ts`:

- report message opens report sheet
- submitting report POSTs to moderation endpoint
- moderation queue command opens real queue sheet
- queue shows open report
- resolve/dismiss action PATCHes report endpoint
- queue empty state is honest
- audit history opens and shows event row
- verse stats sheet fetches real analytics summary
- channel stats sheet fetches channel analytics
- member cannot see owner-only queue actions

### 11.3 Smoke

Add a small Node smoke if useful:

- moderation command provider marks queue live
- open report count badge appears when `recipeState.moderation_summary.open_reports > 0`
- analytics commands remain visible only when capability enabled

### 11.4 Existing Checks

Run:

```bash
npm --prefix backend-logic run check:syntax
npm --prefix rora-frontend run build
node backend-logic/tests/channelHubRuntimeContract.mjs
node rora-frontend/tests/smoke/commandPanel.smoke.mjs
npx playwright test tests/visual/channel-hub.spec.ts --reporter=line
```

Run relevant backend test commands if a test runner exists for the new tests.

---

## 12. Acceptance Criteria

This pass is complete when:

- Reports can be created from the Channel Hub UI.
- Reports persist to the database.
- Owners/mods can open a real moderation queue from Command Panel.
- Owners/mods can resolve/dismiss/escalate reports.
- Each report action is recorded in `verse_moderation_actions`.
- Each report action is recorded in `verse_audit_events`.
- Audit history is visible to owner.
- Analytics sheets show real message/activity counts for Verse and channel.
- Restricted-channel privacy is preserved.
- Members cannot access queue/audit/admin actions.
- All new routes validate input and enforce permissions.
- Channel Hub Playwright tests pass.
- Backend tests cover permissions and cross-verse leakage.
- The implementation report clearly states what is live, partial, and deferred.

---

## 13. Non-Goals

Do not:

- rebuild Channel Hub layout
- rebuild Command Panel
- add AI moderation
- add automated bans/suspensions unless existing systems support them cleanly
- create global platform moderation for all of Rora
- expose raw private message content outside authorized moderation context
- fake analytics values
- add huge dashboards
- change existing request/response contracts unless required and documented
- silently swallow moderation write failures

---

## 14. Recommended Order

1. Inspect existing moderation/audit/permission patterns.
2. Add database tables or SQL changes.
3. Add Zod schemas.
4. Add model/service functions.
5. Add create/list/update report routes.
6. Add audit event helper and wire moderation actions.
7. Add analytics summary endpoints using existing tables.
8. Add report creation sheet/action entry points.
9. Replace moderation queue placeholder with live queue.
10. Add audit history sheet/command.
11. Upgrade stats sheets to fetch real analytics.
12. Add backend tests.
13. Add Playwright tests.
14. Run verification.
15. Write report under `docs/reports/channel-hub-moderation-analytics-audit-YYYY-MM-DD.md`.

---

## 15. Reporting Requirement

Create:

```txt
docs/reports/channel-hub-moderation-analytics-audit-YYYY-MM-DD.md
```

Report must include:

- database changes made
- exact SQL if SQL was run directly
- backend endpoints added
- frontend surfaces added
- permission model
- tests run
- tests not run and why
- remaining risks
- what is still deferred
- whether moderation queue is truly live
- whether analytics are real or partial

---

## 16. Final Bar

The highest-impact outcome is not "more UI." It is this:

Members can report real problems, owners can review and resolve them, every action leaves a trace, and the owner can see real activity signals for the community.

If that is true, Channel Hub moves from a polished chat recipe to a credible community product.
