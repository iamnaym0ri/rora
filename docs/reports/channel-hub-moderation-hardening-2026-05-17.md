# Channel Hub Moderation Primitive Hardening

Date: 2026-05-17
Scope: Channel Hub moderation/audit service hardening after the
`channel-hub-moderation-analytics-audit-2026-05-17.md` recheck.

## Fixed

- Hardened report target validation in
  `backend-logic/verseArch/services/verseModerationService.js`.
  - Message reports now look up `verse_chat_messages.id` using the
    supplied string value, so UUID/string ids are validated instead of
    bypassing verse binding.
  - Message reports reject cross-verse rows when `verse_id` is present.
  - Message reports validate channel and room bindings when those fields
    are present.
  - Message reports reject rows with no usable `verse_id`, `channel_id`,
    or `room_id` binding.
  - User reports now require the target user to be an active verse member
    or the verse owner.
- Made moderation action writes explicit and checked.
  - `createReport` now records the `created` action through a checked
    helper.
  - If action recording fails during report creation, the inserted report
    row is cleaned up and the service returns an error instead of silently
    creating an unaudited report.
  - `patchReport` now records the state-change/note action through the
    same checked helper.
  - If action recording fails after a patch update, the report update is
    rolled back to its previous moderation fields where possible and the
    service returns an error.
- Expanded moderation audit emission.
  - `created`, `resolved`, `dismissed`, and `escalated` still emit audit
    events.
  - `reviewing` / other status changes now emit
    `moderation.report.status_changed`.
  - note-only patches now emit `moderation.report.note_added`.
  - audit metadata includes the moderation action id when available.
- Added dependency-injection seams to the moderation service functions so
  the contracts can be tested without a live Supabase fixture while
  preserving existing route call signatures.
- Upgraded `backend-logic/scripts/smokeChannelHubModeration.mjs` so the
  live DB smoke exercises `createReport` and `patchReport` service paths,
  then verifies action rows, audit events, moderation summary, and cleanup.
- Fixed one frontend lint error in
  `rora-frontend/src/blocks/features/actionSheetBlock.jsx` by removing an
  unused `payload` parameter from `AuditHistorySheet`.

## Added Tests

- `backend-logic/tests/channelHubModerationServiceContracts.mjs`
  verifies:
  - UUID/string message ids are looked up and verse-bound.
  - cross-verse message targets are rejected.
  - orphan message rows without verse/channel/room binding are rejected.
  - user targets are restricted to active members or the owner.
  - report creation records a checked action and audit event.
  - report creation cleans up the report row if action insertion fails.
  - `reviewing` transitions emit `moderation.report.status_changed`.
  - patch updates roll back if action insertion fails.

## Verification

- `node --check backend-logic/verseArch/services/verseModerationService.js`
  — PASS
- `node --check backend-logic/scripts/smokeChannelHubModeration.mjs` — PASS
- `node backend-logic/tests/channelHubModerationServiceContracts.mjs` — PASS
- `npm --prefix backend-logic run check:syntax` — PASS
- `node backend-logic/scripts/smokeChannelHubModeration.mjs` — PASS
  against live Supabase:
  - service-created report row
  - created action row
  - service patch to `reviewing`
  - `status_changed` action row
  - audit write/read
  - moderation summary
  - cleanup
- `node backend-logic/tests/channelHubRuntimeContract.mjs` — PASS
- `node backend-logic/tests/channelHubPhase3Contracts.mjs` — PASS
- `git diff --check` — PASS

Frontend checks already run after the `AuditHistorySheet` lint fix:

- targeted ESLint for action sheet / command panel / chat / commands —
  PASS with only the existing Fast Refresh warning.
- `npm --prefix rora-frontend run build` — PASS.

## Still Deferred

- Moderation and audit writes are still not a true database transaction.
  The service now checks action writes and performs best-effort cleanup or
  rollback, but the durable production-grade answer is a Supabase RPC or
  Postgres function that creates/patches reports, writes actions, and
  writes audit events atomically.
- Dedicated route-level tests for `moderationRoutes.js` are still absent.
  The new service contract test covers the core risks; route tests should
  later verify owner/mod/member/outsider behavior at the HTTP layer.
