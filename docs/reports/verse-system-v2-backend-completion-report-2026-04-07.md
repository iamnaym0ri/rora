Verse System V2 Backend Completion Report

Execution date: 2026-04-07
Scope: final backend completion pass per docs/parking3.md. This pass landed
the remaining backend contracts so the frontend can move verse invites into
Inbox, make My Verses owned-only, surface real private-room management,
remodel Browse/Discover with search, and deepen owner control without fake
frontend-only hacks.

1. SUMMARY

Six gaps closed without architectural change. No new verse types, no new
invite system, no speculative analytics, no new permission tiers. Predefined
and user-created verses still coexist. The only new DB migration is a
pure-addition extension of `get_my_verses` (no schema/table changes).

Agent-docs upsert (for reference; not executed in this pass, write it from
any Supabase-connected runner):

```js
await supabase
  .from('agent_docs')
  .upsert({
    doc_type: 'report',
    doc_key: 'verse_system_v2_backend_completion_report',
    content: reportContent,
    updated_at: new Date().toISOString()
  }, { onConflict: 'doc_key' });
```

2. PRE-EXECUTION CHECKLIST RESULTS

Verified before editing:

- Inbox infrastructure: `inbox_events` table with `event_type`, `bucket`,
  `action_payload`, `nav_target`, `focus_target`, idempotency key, RLS
  (backend-logic/migrations/028_inbox_events_rls.sql).
  Routes: `/inbox`, `/inbox/unread-count`, `/inbox/read`, `/inbox/read-all`,
  `/inbox/dismiss`, `/inbox/dismiss-batch`, `/inbox/action`
  (backend-logic/roraArch/mainController.js:499-505).
  Actionable-event handler already exists for `friend_request_received`
  (backend-logic/roraArch/services/inboxService.js:508-621). Verse invites
  were wrapped into the same contract.

- `/verses/mine` response shape: RPC `get_my_verses(p_user_id)` returns
  `{ owned, joined, invited: [] }`
  (supabase/migrations/20260406000051_get_my_verses_v2_analytics.sql).
  Joined list already excludes role='owner'. Scope parameter did not exist.

- Room routes: `GET/POST/PATCH/DELETE /verses/:id/rooms[/:roomId]` and
  `POST /verses/:id/rooms/:roomId/members` exist
  (backend-logic/verseArch/verseController.js:47-52). No list, no remove,
  no eligible-members contract before this pass.

- Owner config PATCH flow: `PATCH /verses/:id/admin/config` correctly
  shallow-merges `builder_config`, calls `compileAndValidate`, patches
  `compiled_payload` and bumps `payload_version`
  (backend-logic/verseArch/verseService.js:11436-11534). Compiler honors
  all V2 fields (feedFamily, feedCompositionMode, layoutPreset, useDrawer,
  navbar.slots, chatRooms, features.*)
  (backend-logic/verseArch/templateCompiler/compiler.cjs).

- Owned-verse response data: `get_my_verses` already returned `member_count`,
  `room_count`, `total_likes`, plus `compiled_payload->routes`. Missing:
  `tagline`, `description`, `accent_color`, hero identity, `last_activity_at`.

- Browse endpoint: `GET /verses/browse` in mainController returns
  `getBrowsableVerses()` — predefined verses only, keyed to `verse_metadata`,
  no q=, no template_key=, no user-created verses
  (backend-logic/roraArch/mainController.js:705-712,
  backend-logic/roraArch/contracts/verseMetadataRegistry.js:93-98).

3. IMPLEMENTATION — GAP BY GAP

GAP 1 — OWNED-ONLY MY VERSES CONTRACT

Extended `GET /verses/mine` with `?scope=owned` (default `scope=all`).

- `scope=owned` → `{ owned: [...], joined: [], invited: [], scope: "owned" }`
- `scope=all`   → `{ owned, joined, invited: [], scope: "all" }`
- unrecognized values fall back to `all` so no caller can accidentally get
  a narrower response.

`joined` and `invited` are never removed from the backend model: the
narrower projection is a client-facing view, not a data deletion. Existing
callers expecting `owned + joined` keep working unchanged because the
default is still `all`.

Files:
- backend-logic/verseArch/verseService.js (`getMyVerses`)

Chose param over separate endpoint because:
- service/controller already supports the same response model
- frontend can flip projections without a new route tree
- the alternative `/verses/owned` would fork two nearly identical handlers

GAP 2 — INBOX-NATIVE VERSE INVITES

Token-based invite flow preserved verbatim. Added a thin directed-invite
wrapper that reuses the existing inbox event/action infrastructure. Nothing
new was built: no new table, no new auth path, no second invite system.

Contract shape:
- New event type: `verse_invite_received`
  - status: `actionable`
  - bucket: falls through to default `social` (no bucket change needed)
  - action_payload: `{ token, verseId, verseSlug, verseName, verseTemplateKey,
    verseTagline, inviteUrl, expiresAt, actions: ["accept", "decline"] }`
  - navTarget: `{ route: "verse_invite", token, verseId }`
  - focusTarget: `{ surface: "verse_invite", entityType: "verse", entityId,
    token }`
  - idempotencyKey: `verse_invite_<verseId>_<recipientId>_<token[:16]>` so
    repeat emits for the same token are deduped; a fresh token creates a
    fresh event.

- New emitter: `emitVerseInviteReceived({ inviterId, inviterUsername,
  inviterPfp, inviterDisplayName, recipientId, verseId, verseSlug,
  verseName, verseTemplateKey, verseTagline, inviteToken, inviteUrl,
  expiresAt })`. Gated by `isNotificationEnabled(recipientId,
  "friendRequests")` and `blockModel.isBlocked`. Fails soft; returns null
  on suppression or error.

- `POST /verses/:id/invites` now accepts optional `recipient_user_id`.
  When present and the recipient is not already a verse member, the server
  emits the directed inbox event after inserting the invite row. The
  response now also includes `recipient_user_id` and `inbox_emitted`.
  Token-based sharing (no recipient_user_id) is unchanged; the canonical
  `invite_url` is always returned.

- `handleInboxAction` extended with a case for
  `event_type === "verse_invite_received"`:
  - `accept`: routes through the existing invite flow. Fetches the invite
    by token via `verseModel.fetchInviteByToken`, re-validates
    revoked/expired/exhausted, checks for idempotent membership, increments
    use_count, upserts verse_memberships, creates the subaccount via
    `identityModel.subAccCreation`, and resolves the inbox event. Returns
    the verse payload so the client can enter the verse immediately.
  - `decline`: resolves the event with a "You declined..." resolvedMessage.
    Does NOT revoke the invite — owners can still cancel it explicitly.

Rules honored:
- no new inbox system (reused `inbox_events`, `inbox_action`, `inboxService`,
  and `inboxActionSchema` — the schema only requires `eventId` + `action:
  string`, so `accept`/`decline` pass without a schema change).
- token-based invites still work (both as the default and as the underlying
  mechanism for inbox accept).
- verse invites are conceptually detached from My Verses entirely.

Files:
- backend-logic/roraArch/services/inboxService.js
  (`EVENT_TO_SETTING`, new `emitVerseInviteReceived`, `handleInboxAction`
  verse_invite_received branch)
- backend-logic/verseArch/verseService.js (`createVerseInvite`)

Question resolutions:
- Inbox events are created ONLY for directed invites (recipient_user_id
  present), not for every token-based invite. Rationale: undirected tokens
  have no target user, so there is nothing to route. A token generated for
  sharing in a non-Rora channel (e.g. Signal, email) remains fully
  functional.
- Reused the existing inbox action endpoint and handler rather than adding
  a parallel verse-invite-specific endpoint.

GAP 3 — PRIVATE ROOM MEMBER MANAGEMENT CONTRACT

Three new endpoints, all owner-only for private rooms:

- `GET /verses/:id/rooms/:roomId/members`
  - Public rooms return `{ room_id, is_private: false, members: [] }` so
    the UI can render the "public" state without a second check.
  - Private rooms return `{ room_id, is_private: true, members: [...] }`
    where each member row carries `user_id`, `invited_by`, `joined_at`,
    `status`, `display_name`, `username`, `avatar_url` (pulled from the
    first `verse_sub_accounts` row per user).

- `DELETE /verses/:id/rooms/:roomId/members/:userId`
  - Owner-only, 400 on public rooms.
  - Cannot remove the verse owner from a private room (design: owners
    stay visible in their own private rooms).
  - Soft-remove (`status: 'removed'`) so audit trail survives and future
    rejoin flows can distinguish.
  - Idempotent: removing an already-inactive member returns
    `{ removed: false }` without erroring.

- `GET /verses/:id/rooms/:roomId/eligible-members?q=<query>&limit=<n>`
  - Returns users who are active members of the verse but not yet active
    members of the room. Search is a simple in-process ilike on
    profiledata.username / profiledata.displayName (matches the shape of
    `searchVerseUsers`).
  - limit clamped to 1..20 to keep the search-before-add flow small.
  - 400 on public rooms.

All three endpoints reuse the existing `_requireVerseOwner` /
`getVerseRoomById` helpers so ownership and existence checks stay
consistent with the Phase B4 room CRUD handlers.

Route ordering is important: `/eligible-members` is declared BEFORE the
`:userId` DELETE catch-all to avoid `eligible-members` being captured as
a userId parameter.

Files:
- backend-logic/verseArch/verseModel.js
  (`listRoomMembersWithProfiles`, `removeRoomMember`,
   `fetchEligibleRoomMembers`)
- backend-logic/verseArch/verseService.js
  (`listVerseRoomMembersHandler`, `removeVerseRoomMemberHandler`,
   `listEligibleRoomMembersHandler`)
- backend-logic/verseArch/verseController.js (three new routes)

Deferred intentionally:
- No role tiers inside rooms.
- No bulk-add endpoint.
- No member invitations (would require a new acceptance flow; the current
  contract is "owner adds, member is in").

GAP 4 — OWNER CONFIG RECOMPILE VERIFICATION

Verified end-to-end: `updateVerseAdminConfig` correctly persists and
recompiles every V2 field. No code change was required to the update path.
Added an explicit doc comment so the contract is memorialized and future
edits cannot accidentally break it.

Verification matrix:

| builder_config field       | compiled_payload effect                                             |
|----------------------------|---------------------------------------------------------------------|
| feedFamily                 | routes.feed.features[feed].behavior.contentFamily + default layout  |
| feedCompositionMode        | routes.feed.features[feed].behavior.compositionMode                 |
| layoutPreset               | routes.feed.layout + feature set (drawer/discovery/boards)          |
| useDrawer                  | verseDrawer feature in left region + navbar drawer_toggle prepend    |
| navbar.slots.{left,center,right} | routes.feed.features[navbar].props.slots                     |
| chatRooms                  | payload.chatRooms (declarative seed)                                |
| features.discovery_rail    | aestheticDiscovery feature mount / omit                             |
| features.boards            | grungeBoard feature mount / omit                                    |
| features.chat_room         | messages route mount / omit                                         |
| name / tagline / accent    | verseIdentity + navbar + creator-controlled identity                 |

Update-flow invariants:

- shallow merge `{ ...stored, ...incoming }` → recompile from the merged
  object. `compiled_payload` is replaced, never merged, so stale fields
  cannot survive a legitimate edit.
- `payload_version = payload_version + 1` so any client holding a cached
  payload can detect staleness.
- moderation re-check fires only on edited identity fields (name, tagline,
  description, slug) via `findFailingVerseIdentityField`.
- slug collision check fires only when slug changes.
- governance patch is optional and idempotent through
  `mergeVerseGovernance`.

Room DB sync is intentionally NOT coupled to admin/config: `payload.chatRooms`
is a declarative seed used at verse creation; live room CRUD flows through
`/verses/:id/rooms` so the owner can evolve rooms independently. This keeps
the admin/config path safe to recompile repeatedly without risking
data-destructive room archival.

Files:
- backend-logic/verseArch/verseService.js
  (doc comment on `updateVerseAdminConfig`)

No behavioral fix required.

GAP 5 — OWNED-VERSE CARD DATA ENRICHMENT

Extended `get_my_verses(p_user_id)` with a small set of fields the owned-
verse hero card actually needs. Pure-addition migration, no schema/table
changes, no new indexes.

New owned-list fields (joined list unchanged):

- tagline            — `builder_config->>'tagline'`
- description        — `builder_config->>'description'`
- accent_color       — compiled hero accent, falls back to
                       `builder_config->>'accent_color'`
- hero_type          — `builder_config->hero->>'type'`
- hero_value         — `builder_config->hero->>'value'`
- last_activity_at   — `greatest(max(verse_chat_messages.created_at)
                                  across active rooms in the verse,
                                  max(rora_posts.created_at) across posts
                                  whose verse_subaccount_id belongs to a
                                  membership of this verse)`

Unchanged: `member_count`, `room_count`, `total_likes`, `name`, `routes`,
`created_at` ordering. The `last_activity_at` derivation reuses the same
subaccount path already used for `total_likes`, so no new joins or
indexes are introduced.

Intentionally NOT added:
- weekly visit count (requires events instrumentation that still does not
  exist — flagged as deferred in the original report, still deferred here).
- ranking / engagement scoring.
- owner display name (already resolvable via existing
  `fetchOwnerDisplayName` when actually needed, and adding it to the hot
  path would force a join per owned verse).

Files:
- supabase/migrations/20260407000052_get_my_verses_v2_card_enrichment.sql

GAP 6 — BROWSE / DISCOVER SEARCH CONTRACT

Added `GET /verses/discover` (new endpoint, new contract) without
touching the existing `GET /verses/browse` in mainController. The
predefined-verse browse endpoint stays exactly as-is for backward
compatibility; the new endpoint fills the user-created-verse search gap.

Supported query params:
- `q=`            : in-process ilike search on name / slug / tagline
- `template_key=` : exact filter
- `limit=`        : clamp 1..60, default 30

Inclusion rule (kept narrow on purpose):
- `status = 'active'`
- `visibility = 'public'`
- `is_predefined = false`

Response shape per verse:
```
{
  verse_id, slug, name, template_key, visibility,
  tagline, description,
  accent_color, hero_type, hero_value,
  is_predefined: false, created_at
}
```

Ranking, trending, category bucketing, and recommendation logic are
deliberately absent. This endpoint is a filterable list, nothing more.
The future shelf/row library remodel can build richer surfaces on top of
this without another backend pass.

Why a new endpoint instead of extending `/verses/browse`:
- `/verses/browse` is tied to `verse_metadata` (predefined verses) and
  returns the `getBrowsableVerses()` shape. Mixing user-created verses
  into it would force a shape change and risk breaking existing callers.
- The frontend report says Browse/Discover will later be remodeled into a
  shelf/row library. A separate endpoint lets that remodel consume the
  new contract incrementally while the old browse shelves keep rendering
  from the predefined catalog.

Files:
- backend-logic/verseArch/verseModel.js (`fetchDiscoverUserVerses`)
- backend-logic/verseArch/verseService.js (`discoverVerses`)
- backend-logic/verseArch/verseController.js (`GET /discover`)

4. FILES CHANGED

Edits:
- backend-logic/verseArch/verseService.js
- backend-logic/verseArch/verseModel.js
- backend-logic/verseArch/verseController.js
- backend-logic/roraArch/services/inboxService.js

New files:
- supabase/migrations/20260407000052_get_my_verses_v2_card_enrichment.sql
- docs/reports/verse-system-v2-backend-completion-report-2026-04-07.md

5. VERIFICATION

- `node --check` passed cleanly for every modified backend JS file:
  - backend-logic/verseArch/verseService.js
  - backend-logic/verseArch/verseModel.js
  - backend-logic/verseArch/verseController.js
  - backend-logic/roraArch/services/inboxService.js
- Migration is additive (CREATE OR REPLACE FUNCTION with no drop/recreate
  of the signature) and preserves the existing `created_at` derivation
  verbatim.
- No new dependencies, no schema changes, no table changes, no index
  changes.
- Runtime proof (live DB + HTTP) was NOT executed in this pass — same
  posture as the B5/B1-C verification steps in the earlier data report.

6. DELIBERATELY NOT DONE

- No analytics infrastructure, no engagement scoring, no trending.
- No advanced room permission tiers, role matrices, or subchannels.
- No visit-tracking system.
- No new frontend surfaces (contracts only).
- No second invite system.
- No raw payload editing.
- No change to predefined-verse governance or moderation doctrine.
- No rewrite of the existing `/verses/browse` endpoint.

7. FRONTEND-FACING CONTRACT SUMMARY (for the next pass)

- `GET /verses/mine?scope=owned` → `{ owned, joined: [], invited: [], scope }`
- `POST /verses/:id/invites` body: `{ expires_in_days?, max_uses?,
  recipient_user_id? }` → `{ token, invite_url, expires_at, max_uses,
  recipient_user_id, inbox_emitted }`
- Inbox event `verse_invite_received` with `action_payload.token`,
  `action_payload.actions = ["accept", "decline"]`, routed through
  `POST /inbox/action` with `{ eventId, action: "accept" | "decline" }`.
- `GET /verses/:id/rooms/:roomId/members` → owner-only, private rooms only.
- `DELETE /verses/:id/rooms/:roomId/members/:userId` → owner-only, cannot
  remove verse owner.
- `GET /verses/:id/rooms/:roomId/eligible-members?q=&limit=` →
  verse-members-minus-room-members.
- `GET /verses/mine?scope=owned` owned rows now include: `tagline`,
  `description`, `accent_color`, `hero_type`, `hero_value`,
  `last_activity_at`, `member_count`, `room_count`, `total_likes`.
- `GET /verses/discover?q=&template_key=&limit=` → user-created public
  verses for the shelf/row library remodel.

8. NEXT STEPS (FRONTEND PASS — NOT IN THIS PASS)

- Switch My Verses to `scope=owned`, consume the new card enrichment
  fields, drop the "invited" list from the My Verses section.
- Mount verse invites as a first-class Inbox event type; wire accept/
  decline to `POST /inbox/action`.
- Surface the private-room member panel using the three new endpoints.
- Remodel Browse/Discover onto `/verses/discover` with the minimum q=/
  template_key= filtering.
- Owner panel: no behavior change required; the deep recompile contract
  is already truthful end-to-end.
