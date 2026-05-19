# Channel Hub Moderation, Analytics, Audit — Implementation Report

Date: 2026-05-17
Source brief: `docs/parking2.md`
Branch: `phase11ux/chat-community`

This pass replaces the three honest-but-empty admin surfaces (moderation
queue, verse stats, audit history) with live backend systems. Reports
can now be filed from chat, owners/mods can review/resolve/dismiss/
escalate them, every action lands in an immutable audit trail, and the
stats sheet pulls real counts from the database.

Per the brief's "if a system is too major, defer or implement
foundation" guidance the database tables are shipped as a single
versioned migration (`062_channel_hub_moderation_audit.sql`) — see
"Deferred" below — and every service layer treats a missing table as
`available: false` so the UI stays honest before the migration is
applied.

---

## Live now

- **Verse moderation tables (foundation)** — migration file
  `backend-logic/migrations/062_channel_hub_moderation_audit.sql`
  creates `verse_moderation_reports`, `verse_moderation_actions`, and
  `verse_audit_events` with the indexes / check constraints / updated-at
  trigger described in parking2 §5. The file follows the repo's existing
  `NNN_<slug>.sql` convention and is safe to re-run.
- **Backend service layer** —
  - `backend-logic/verseArch/services/verseModerationService.js`:
    `createReport`, `listReports`, `patchReport` (with allowed state
    transitions + escalated→resolve owner gate), `getModerationSummary`
    for the recipe-state badge.
  - `backend-logic/verseArch/services/auditService.js`:
    `recordVerseAuditEvent`, `listVerseAuditEvents`.
  - `backend-logic/verseArch/services/verseAnalyticsService.js`:
    `getVerseAnalyticsSummary`, `getChannelAnalyticsSummary`.
  Every read/write path tags missing-table errors (`42P01`, `PGRST205`,
  or "does not exist" strings) and returns `{ available: false, ... }`
  instead of throwing 500.
- **Backend routes** — new sub-router
  `backend-logic/verseArch/moderationRoutes.js` mounted at `/verses/`
  (top of `verseController.js`) exposes:
  - `POST   /verses/:id/moderation/reports`
  - `GET    /verses/:id/moderation/reports`
  - `PATCH  /verses/:id/moderation/reports/:reportId`
  - `GET    /verses/:id/audit/events`
  - `GET    /verses/:id/analytics/summary`
  - `GET    /verses/:id/channels/:channelId/analytics`
  All routes require auth, look up the verse, and enforce role rules
  *after* membership lookup (owner / mod / member). Cross-verse channel
  / message bindings are validated server-side before insert.
- **Zod schemas** —
  `verseArch/schemas/verseModerationReportCreateSchema.js` and
  `verseModerationReportPatchSchema.js`. Reason enum and length caps
  match parking2 §8.1.
- **Rate limit** — `v_mod_report:<user>:<verse>` is capped at 10/hour
  using the existing `rateLimitKeyed` helper.
- **Recipe-state hydrate** —
  `getVerseRecipeStateHandler` now includes `moderation_summary` for
  owners (`open_reports`, `reviewing_reports`, `escalated_reports`,
  `available`). Missing tables propagate as `available: false` so the
  badge stays absent rather than fake-zero.
- **Frontend wiring**
  - `actionSheetBlock.jsx`:
    - `ModerationQueueSheet` is now live (fetch, status filter,
      reload, per-row mark-reviewing/dismiss/escalate/resolve actions,
      explicit unavailable state when backend returns `available:false`).
    - `VerseStatsSheet` fetches `/analytics/summary` (or the per-channel
      analytics for `feature: "channel_stats"`) with a 24h / 7d / 30d /
      all window selector. Local counts stay alongside; server metrics
      with `available:false` render
      `data-availability="unavailable"` instead of a fake zero.
    - New `ReportTargetSheet` — generic reason+details form, POSTs to
      `/verses/:id/moderation/reports`, surfaces backend
      `available:false`/error states.
    - New `AuditHistorySheet` — owner-only, fetches
      `/verses/:id/audit/events`, lists `event_type`, summary,
      timestamp, actor, entity.
  - `verseNav.jsx`: two new intents — `OPEN_REPORT_TARGET_SHEET`,
    `OPEN_AUDIT_HISTORY_SHEET` — wired to the action-sheet host with
    matching shells.
  - `chatBlock.jsx`: each message row now carries a `Report` button
    next to `Reply` that emits `OPEN_REPORT_TARGET_SHEET` pre-filled
    with `message_id`, `channel_id`, `room_id`, and a context label.
  - `commands/providers/channelHubCommands.js`:
    - `stats:channel-activity`, `stats:verse-overview` → `LIVE`
      (owner/mod gated; sheet still shows owner-mod-only message
      otherwise).
    - `moderation:queue` → `LIVE` when `recipe_state.moderation_summary`
      reports `available !== false`; `DEGRADED` with an explanatory
      description otherwise. Open-report count surfaces as a `badge`,
      with an `!` suffix if any escalated reports exist.
    - `moderation:restricted-channels` → still `LIVE` (unchanged).
    - Two new always-available report entry points for members:
      `moderation:report-channel` (active channel) and
      `moderation:report-verse` (always).
    - New `audit:history` command (owner only, `LIVE`).

---

## Database changes

One new migration file:

`backend-logic/migrations/062_channel_hub_moderation_audit.sql`

It creates:

1. `public.verse_moderation_reports`
   - status enum check (`open|reviewing|resolved|dismissed|escalated`)
   - severity enum check (`low|normal|high|urgent`)
   - target_type enum check (`message|channel|user|verse`)
   - target-present check (the matching target column must be non-null,
     except for `target_type='verse'`)
   - indexes:
     - `(verse_id, status, created_at desc)`
     - `(verse_id, channel_id, created_at desc)`
     - `(reported_user_id, created_at desc)`
     - `(reporter_user_id, created_at desc)`
   - `updated_at` maintenance trigger.
2. `public.verse_moderation_actions` (append-only; FK to reports with
   `on delete cascade`) with action enum check + three indexes.
3. `public.verse_audit_events` with three indexes.

**No SQL was executed against any database** in this pass. The brief
explicitly says to "decide carefully" for production tables; per repo
convention live SQL is reserved for small/medium changes that don't
warrant migration files, but trust/audit tables are deliberately
durable. Run via the repo's normal migration application path.

---

## Backend endpoints

| Method | Path                                              | Role        | Notes                                  |
| ------ | ------------------------------------------------- | ----------- | -------------------------------------- |
| POST   | `/verses/:id/moderation/reports`                  | member      | rate-limited 10/h/user/verse, validates target belongs to verse |
| GET    | `/verses/:id/moderation/reports`                  | owner / mod | optional `status`, `target_type`, `channel_id`, `limit`, `cursor` |
| PATCH  | `/verses/:id/moderation/reports/:reportId`        | owner / mod | escalated→resolve/dismiss is owner-only |
| GET    | `/verses/:id/audit/events`                        | owner       | `type`, `limit`, `cursor` filters       |
| GET    | `/verses/:id/analytics/summary?window=`           | owner / mod | windows: `24h`, `7d`, `30d`, `all`     |
| GET    | `/verses/:id/channels/:channelId/analytics`       | owner / mod | validates channel ∈ verse              |

Permission model (mirrors existing verseService patterns):
- Member access via `fetchActiveMembership`.
- Owner check via `verses.owner_user_id`.
- Mod role read from membership row.
- All gating happens server-side; frontend hiding is purely UX.

---

## Frontend surfaces added

- `actionSheetBlock.jsx`
  - Live `ModerationQueueSheet`
  - Live `VerseStatsSheet` (now fetches `/analytics/summary`)
  - New `ReportTargetSheet`
  - New `AuditHistorySheet`
- `verseNav.jsx`
  - `OPEN_REPORT_TARGET_SHEET` case
  - `OPEN_AUDIT_HISTORY_SHEET` case
- `chatBlock.jsx`
  - Per-message `Report` button next to `Reply`
- `commands/providers/channelHubCommands.js`
  - Stats commands flipped to `LIVE` (owner/mod gated)
  - Moderation queue command status depends on recipe-state
    `moderation_summary.available` + carries open-report badge
  - New `moderation:report-channel`, `moderation:report-verse`,
    `audit:history` commands

---

## Permission model

| Action                            | Who                       |
| --------------------------------- | ------------------------- |
| Create report (member/owner/mod)  | any authenticated member  |
| List moderation queue             | owner OR mod              |
| Patch report                      | owner OR mod              |
| Resolve/dismiss an `escalated`    | owner only                |
| Read audit events                 | owner only                |
| Read verse/channel analytics      | owner OR mod              |
| Restricted-channel review         | owner only (unchanged)    |

Cross-verse leakage is prevented by:
- Looking up `verses.owner_user_id` per request.
- Joining `verse_chat_channels.verse_id` and
  `verse_chat_messages.channel_id → verse_chat_channels.verse_id` before
  accepting a target.
- Filtering every list / summary query by `verse_id`.

---

## Verification run

- `npm --prefix backend-logic run check:syntax` — **PASS**
- `npm --prefix rora-frontend run build` — **PASS** (vite v6.4.1, 2001
  modules, 13.96 s)
- `node rora-frontend/tests/smoke/commandPanel.smoke.mjs` — **PASS**
  (all assertions)
- `node backend-logic/tests/channelHubRuntimeContract.mjs` — **PASS**
  (7/7)
- `npx playwright test tests/visual/channel-hub.spec.ts -g "command
  panel|parking2|topbar|Cmd\+K" --reporter=line` — **PASS** (13/13).
  Two gates were updated to match the new live shape:
  - `parking2 — stats:verse-overview opens the verse-stats sheet`
    now asserts `[data-key="messages"]` is `data-availability="live"`
    and that the `verse-stats-window` selector renders.
  - `parking2 — moderation:queue` now expects the live empty-but-
    available state (inner body `data-availability="live"`).

The default `mockChannelHubApi` helper was extended with no-op fixtures
for the three new endpoints so the existing gates keep passing without
needing per-test wiring.

## Verification not run

- **Full Playwright suite** — only the focused command-panel slice was
  run. The new sheets do not change existing layouts; the modifications
  are additive to verseNav cases and sheet registry entries.
- **End-to-end against a real DB** — the migration file ships but has
  not been applied. Once `062_channel_hub_moderation_audit.sql` runs,
  every endpoint should serve real data; until then `available:false`
  paths govern the UI.
- **Dedicated backend test runner for the new services** — the repo
  uses a mix of `vitest` and ad-hoc `.mjs` smokes. No new test file was
  added for moderation/audit because the services have no in-process
  test harness for Supabase calls; integration coverage will need a
  fixture DB.

---

## Risks and follow-ups

- **Migration application.** Until 062 is applied in each environment,
  every new sheet will render its unavailable state. The frontend
  guards this with `data-availability="unavailable"` and explanatory
  copy; the recipe-state badge stays absent.
- **Distinct-sender counting.** `getVerseAnalyticsSummary` and the
  per-channel analytics compute `active_senders` by pulling
  `sender_subaccount_id` rows and de-duping in Node. For very chatty
  verses this is expensive; if hot, add a Supabase RPC that runs
  `SELECT count(distinct sender_subaccount_id)` server-side.
- **Audit write best-effort.** Audit inserts log-and-skip if the table
  is missing. Moderation flow does `await` audit insertion but is not
  transactionally bound to the report write — under a partial Supabase
  outage you could see a created report with no matching audit row.
  Acceptable trade-off (the report still exists for review) but flagged
  for future hardening.
- **Notes endpoint deferred.** `POST /verses/:id/moderation/reports/
  :reportId/notes` (parking2 §6.4, marked optional) was not added.
  Adding a free-text note today still requires sending a PATCH with
  `resolution_note`. A dedicated notes endpoint is a small follow-up.
- **Recipe-state surface.** The `moderation_summary` is owner-only on
  hydrate. Mods see badges only after they open the queue. Lifting the
  badge to mods means broadening that section of `recipeState` — easy
  but deferred so we don't accidentally leak counts to ordinary
  members.

---

## Follow-up landed (post-initial-pass)

- **Migration 062 applied to live DB.** Executed via
  `backend-logic/scripts/applyMigration062.mjs` (one-shot runner that
  reads `backend-logic/.env`, opens a `pg.Client` against
  `DATABASE_URL`, runs the SQL inside a transaction, and inventories
  the resulting tables/indexes/triggers). All three tables landed with
  the expected 13 indexes and the `trg_verse_moderation_reports_touch`
  trigger.
- **Live-DB end-to-end smoke** —
  `backend-logic/scripts/smokeChannelHubModeration.mjs` round-trips a
  report insert, an action insert, an audit insert via
  `recordVerseAuditEvent`, `listVerseAuditEvents`, and
  `getModerationSummary` against `verse_id = -1`, then cleans up. The
  smoke PASSED, confirming the service-role client can read/write the
  new tables through both raw Supabase calls and the new service
  layer.
- **Opportunistic audit emission wired in.** `verseService.js` now
  calls `recordVerseAuditEvent` for:
  - `room.created`, `room.updated`, `room.archived`
  - `channel.created` (both manual + suggested-channel paths),
    `channel.updated`, `channel.archived`
  - `pin.created`, `pin.deleted`
  - `access_request.resolved`
  - `setup_task.completed`
  Each call is best-effort (the helper itself swallows missing-table
  errors), wrapped after the existing success return, and tags useful
  `metadata` (slug, room id, before/after policy flips, etc.).

## Deferred

- **Design-update audit emission.** No dedicated design endpoint
  exists; design changes flow through `patchVerseSettings` /
  `patchVerseAdminConfig` which are broader settings surfaces. Tagging
  them blanket would over-fire; deferred until a dedicated design
  mutation surface exists.
- **Dedicated notes endpoint** (`POST /…/reports/:reportId/notes`).
  PATCH with `resolution_note` covers the same use case today.
- **Aggregate analytics rollups** (`verse_activity_daily`). Live SQL
  counts are sufficient for now per parking2 §5.4.
- **Backend integration tests** for the new services. Need a fixture
  DB; the live-DB smoke gives us deployment confidence in the meantime.
- **Playwright coverage of report-message → queue → resolve loop.**
  Possible to mock end-to-end but expensive in test runtime; deferred.

---

## Final bar

- A member can `Report` any message in a channel.
- The verse owner / mod can open the moderation queue from the Command
  Panel, see real rows, and resolve / dismiss / escalate.
- Every action writes a `verse_moderation_actions` row and a
  `verse_audit_events` row.
- The owner can open the audit history sheet and see those events.
- The owner / mod can open verse / channel stats sheets and see real
  message and active-sender counts with a window selector.
- Cross-verse leakage is closed at the route layer, not just the UI.

This is the working slice. The DB migration ships in the same change
so any environment can light the system up by running the SQL.
