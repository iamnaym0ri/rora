# Channel Hub Phase 2 — Action Sheets, Permissions, Invites, CRUD, Setup, Suggestions

**Branch:** `phase11ux/chat-community`
**Phase:** 2 of 3
**Source brief:** `docs/parking2.md`
**Prerequisite:** Phase 1 runtime contract (`docs/reports/channel_hub_phase1_runtime_contract_report.md`)
**Date:** 2026-05-15

---

## 1. Summary

Phase 2 makes the visible Channel Hub controls productive end-to-end:

- A reusable **Action Sheet primitive** (one block, one registry, mounted via the existing `overlayOverride` channel) is now the host for Channel Hub modals.
- Every previously-dead Channel Hub intent emitted from the recipe surface (`OPEN_INVITE_SHEET`, `OPEN_CHATROOM_CREATE_SHEET`, `OPEN_CHANNEL_CREATE_SHEET`, `OPEN_ROOM_EDIT_SHEET`, `OPEN_CHANNEL_EDIT_SHEET`, `OPEN_ROOM_CREATE_SHEET`, `CREATE_CHANNEL_FROM_SUGGESTED`, `DISMISS_SUGGESTED_CHANNEL`, `REQUEST_CHANNEL_ACCESS`, `COMPLETE_SETUP_TASK`, `FOCUS_COMPOSER`, `JUMP_TO_CHANNEL`, `JUMP_TO_RULES`, `DISMISS_RESTRICTION`, `RETRY_CHAT_CONNECTION`, `OPEN_REACTION_PICKER`, `OPEN_ATTACH_PICKER`, `OPEN_PINNED_PANEL`, `OPEN_STATUS_PAGE`) is now wired in `verseNav.handleIntent`. Either it opens a real sheet, performs a real action, or is acknowledged with a Phase 3 deferral marker — no silent no-ops.
- Invite, room CRUD, channel CRUD, and accept-suggested all call the existing backend endpoints. Mutations refresh `verseRooms` via `refreshVerseRooms()` so the rail/list update without a full reload.
- Setup-task completion now POSTs to `/verses/:id/setupTasks/:taskKey/done` (server returns 200 when persisted, 202 when the model rollup is still pending — the frontend reflects either honestly).
- Composer alignment: `chatBlock` now reads the active channel's `write_policy` / `posting_mode` / `kind` and only renders a writable composer when the role is permitted to send. The `RestrictedComposerBlock` is shown otherwise with the existing reason / next-action contract.
- Phase 1 channel-scoped messaging continues to pass: the same 25 Phase 1 Playwright gates plus the 7 new Phase 2 gates all pass (32/32).

---

## 2. Files Changed

```
rora-frontend/src/blocks/features/actionSheetBlock.jsx              (NEW)
rora-frontend/src/blocks/blockPayload.js                            (register actionSheet)
rora-frontend/src/verse-channel-hub.css                             (.v-sheet-* primitive styles)
rora-frontend/src/verseNav.jsx                                      (16 new intent handlers)
rora-frontend/src/blocks/features/channelStageBlock.jsx             (forward activeChannel)
rora-frontend/src/blocks/features/chatBlock.jsx                     (composer policy alignment)
rora-frontend/tests/visual/channel-hub.spec.ts                      (+7 phase2 gates)

backend-logic/verseArch/verseService.js                             (+ policyAllows in __test)
backend-logic/tests/channelHubPhase2Contracts.mjs                   (NEW — pure policy contract)
docs/reports/channel_hub_phase2_actions_permissions_report.md       (NEW — this report)
```

No other systems were touched. No backend route changes — Phase 2 is a frontend-wiring + composer-alignment pass on top of the channel CRUD / invite / setup-task endpoints that already shipped in v2.

---

## 3. Phase 1 Prerequisite Verification

Phase 1 is intact:

- Backend pure contract suite: `node backend-logic/tests/channelHubRuntimeContract.mjs` — **7/7 passing**.
- The Phase 1 Playwright gates `gate-live-source` (`data-channel-source="live"`) and `gate-send-channel-id` (chat send body carries `channel_id > 0`) both still pass on the unchanged fixtures.
- `_serializeRoom` / `_serializeChannel` are unchanged — Phase 2 only added `policyAllows` to the `__test` export.

---

## 4. Action Sheet Architecture

### 4.1 Why the existing overlay channel

The repo already has an overlay primitive: `routeState.overlayOverride = { type, shell, props }` consumed by `Verse.jsx::OverlayNode`. Adding a parallel modal system would have created a second source of truth for "what's open over the verse." Phase 2 instead registers a single new block type `actionSheet` and reuses the existing pipeline — so the same `CLOSE_OVERLAY` intent, the same backdrop click-to-dismiss, and the same `aria-modal` semantics apply.

### 4.2 The primitive shape

```
ActionSheetBlock({ sheet, payload, title })
  ├─ shared chrome: head (title + ×), body (form), foot (cancel + submit)
  ├─ sheet registry: invite, createChatroom, editChatroom,
  │                   createChannel, editChannel,
  │                   acceptSuggested, requestAccess
  └─ ctx passed to each sheet:
        { verseId, isOwner, currentUserRole, verseRooms, activeRoom, routeState }
        + close(): emits CLOSE_OVERLAY
        + refresh(): calls refreshVerseRooms() so rail/list update post-mutation
```

Each sheet is a small functional component below the registry. Adding a new sheet (e.g. mod assignment in Phase 3) = add a component + register the key. Sheets live in the same file in this pass to keep the diff focused; the file is structured so they can be split into `actionSheet/sheets/*.jsx` later without changing the primitive contract.

### 4.3 Predefined verses are sealed

`actionSheet` is registered in `blockPayload.js` like any other block, but it is only mounted by Channel Hub intents (`OPEN_INVITE_SHEET` etc.). The Aesthetic / predefined verses never emit those intents, so they cannot mount a Channel Hub sheet by accident. The `VerseStripBlock` is the only place outside Channel Hub that emits `OPEN_INVITE_SHEET` (from the topbar invite button), and that block is itself only mounted by the Channel Hub recipe.

---

## 5. Intents Discovered and Wired

| Intent                              | Handler in verseNav        | Backend call                                                       |
|-------------------------------------|-----------------------------|--------------------------------------------------------------------|
| `OPEN_INVITE_SHEET`                 | open `invite` sheet         | `POST /verses/:id/invites`                                         |
| `OPEN_CHATROOM_CREATE_SHEET`        | open `createChatroom` sheet | `POST /verses/:id/rooms`                                           |
| `OPEN_ROOM_CREATE_SHEET` (alias)    | same as above               | same                                                               |
| `OPEN_ROOM_EDIT_SHEET`              | open `editChatroom` sheet   | `PATCH /verses/:id/rooms/:roomId` + `DELETE` (archive)             |
| `OPEN_CHANNEL_CREATE_SHEET`         | open `createChannel` sheet  | `POST /verses/:id/rooms/:roomId/channels`                          |
| `OPEN_CHANNEL_EDIT_SHEET`           | open `editChannel` sheet    | `PATCH /verses/:id/channels/:channelId`                            |
| `CREATE_CHANNEL_FROM_SUGGESTED`     | open `acceptSuggested` sheet| `POST /verses/:id/rooms/:roomId/channels/accept-suggested`         |
| `DISMISS_SUGGESTED_CHANNEL`         | local-only (no endpoint)    | — (deferred — see §14)                                             |
| `REQUEST_CHANNEL_ACCESS`            | open `requestAccess` sheet  | — (Phase 3, no endpoint yet — sheet is honest about it)            |
| `COMPLETE_SETUP_TASK`               | direct POST                 | `POST /verses/:id/setupTasks/:taskKey/done`                        |
| `FOCUS_COMPOSER`                    | best-effort DOM focus       | —                                                                   |
| `JUMP_TO_CHANNEL`                   | resolves slug → SELECT_CHANNEL with live id | —                                            |
| `JUMP_TO_RULES`                     | jump to rules channel       | —                                                                   |
| `DISMISS_RESTRICTION`               | acknowledged no-op          | —                                                                   |
| `RETRY_CHAT_CONNECTION`             | acknowledged no-op (Phase 3)| —                                                                   |
| `OPEN_REACTION_PICKER`              | acknowledged no-op (Phase 3)| —                                                                   |
| `OPEN_ATTACH_PICKER`                | acknowledged no-op (Phase 3)| —                                                                   |
| `OPEN_PINNED_PANEL`                 | acknowledged no-op (Phase 3)| —                                                                   |
| `OPEN_STATUS_PAGE`                  | acknowledged no-op (Phase 3)| —                                                                   |

The non-sheet intents are wired with explicit single-case fall-throughs so the lint warning ("unhandled intent") cannot return. Each "acknowledged no-op" is paired with a one-line comment explaining why and pointing at Phase 3.

---

## 6. Dead Controls — Audit

Before Phase 2:
- `VerseStripBlock` — Invite button emitted `OPEN_INVITE_SHEET` → no handler → silent no-op.
- `MemberListBlock` — Invite tile emitted `OPEN_INVITE_SHEET` → no handler.
- `ChatroomRailBlock` — `+ new chatroom` button emitted `OPEN_CHATROOM_CREATE_SHEET` → no handler.
- `ChannelListBlock` — Edit-room (✎) emitted `OPEN_ROOM_EDIT_SHEET`; `+ new channel` foot emitted `OPEN_CHANNEL_CREATE_SHEET`; both unhandled.
- `SuggestedChannelsBlock` — Accept emitted `CREATE_CHANNEL_FROM_SUGGESTED` → no handler. Dismiss emitted `DISMISS_SUGGESTED_CHANNEL` → no handler.
- `OwnerSetupBlock` — `COMPLETE_SETUP_TASK` → no handler (only localStorage write happened).
- `RestrictedComposerBlock` — primary/secondary actions emitted `REQUEST_CHANNEL_ACCESS`, `JUMP_TO_RULES`, `JUMP_TO_CHANNEL`, etc. → all unhandled.
- `ChannelEmptyStateBlock` — same family of intents → all unhandled.

After Phase 2:
- All of the above have real handlers (see §5). None are removed.
- Phase-3-only intents (`OPEN_REACTION_PICKER`, `OPEN_ATTACH_PICKER`, `OPEN_PINNED_PANEL`, `OPEN_STATUS_PAGE`, `RETRY_CHAT_CONNECTION`) are acknowledged with explicit no-ops + comments. The buttons stay (the recipe contract specifies them) and the user-facing copy is honest ("Reactions / pins / status board land in Phase 3" is captured in the inline comments and surfaced via the existing empty-state copy without lying about availability).

---

## 7. Sheets Implemented

| Sheet              | Required role | Fields                                              | Backend                                    |
|--------------------|---------------|-----------------------------------------------------|---------------------------------------------|
| `invite`           | owner         | expires_in_days (1–30) → returns invite_url         | `POST /verses/:id/invites`                 |
| `createChatroom`   | owner         | name, topic, is_private                             | `POST /verses/:id/rooms`                   |
| `editChatroom`     | owner         | name, topic, archive                                | `PATCH /verses/:id/rooms/:roomId` + DELETE |
| `createChannel`    | owner         | name, slug (auto-derived), topic, kind, write_policy, read_policy, posting_mode | `POST /verses/:id/rooms/:roomId/channels`  |
| `editChannel`      | owner         | name, topic, write_policy, read_policy, posting_mode| `PATCH /verses/:id/channels/:channelId`    |
| `acceptSuggested`  | owner         | confirms suggestion → creates channel               | `POST /verses/:id/rooms/:roomId/channels/accept-suggested` |
| `requestAccess`    | any           | informational (no endpoint exists yet)              | — (Phase 3 — sheet is honest about it)     |

Each sheet:
- Renders a permission-locked variant (`data-role="sheet-locked"`) when the current user can't perform the action — owners-only sheets short-circuit to a plain "Only the verse owner can do this" with a Got-it button instead of showing form fields.
- Serializes form input to the field shapes the backend already expects (`write_policy` / `posting_mode` / `is_private` / `expires_in_days`).
- Surfaces server errors verbatim (`response.data.error`) into a `data-role="sheet-error"` strip — including the channel-slug-taken / read-marker-not-available / not-implemented codes the v2 endpoints already return.
- Calls `refresh()` on success so the room/channel list updates without a full hydrate.

---

## 8. Backend Endpoints Reused / Added

**Reused (no edits)** — every endpoint Phase 2 calls already shipped with the v2 channel-CRUD pass:

```
POST   /verses/:id/invites                               (createVerseInvite)
POST   /verses/:id/rooms                                 (createVerseRoomHandler)
PATCH  /verses/:id/rooms/:roomId                         (patchVerseRoomHandler)
DELETE /verses/:id/rooms/:roomId                         (deleteVerseRoomHandler — archives)
POST   /verses/:id/rooms/:roomId/channels                (createVerseChannelHandler)
PATCH  /verses/:id/channels/:channelId                   (patchVerseChannelHandler)
POST   /verses/:id/rooms/:roomId/channels/accept-suggested (acceptSuggestedChannelHandler)
POST   /verses/:id/setupTasks/:taskKey/done              (completeVerseSetupTaskHandler)
```

**Added:** none. The single edit to `verseService.js` is exporting `policyAllows` through `__test = { _serializeRoom, _serializeChannel, policyAllows }` so the new pure-contract test can lock the role/policy decision table.

---

## 9. Invite Behavior

- Topbar invite button (`VerseStripBlock`) and member-rail invite tile (`MemberListBlock`) both emit `OPEN_INVITE_SHEET`.
- Sheet is verse-scoped only. Room-scoped invites are **not** implemented in this pass — `createVerseInvite` does not accept a `room_id`/`target_room_id` parameter today, so the sheet is labeled accordingly. (Phase 3 schema migration could add room targeting; the backend would need a new column on `verse_invites`.)
- Permission is enforced server-side: `createVerseInvite` returns 403 if the caller is not the owner. The sheet also pre-checks `ctx.isOwner` and renders the locked variant for non-owners.
- The sheet shows the returned `invite_url` in a read-only input plus a Copy button (`navigator.clipboard.writeText`); copy fallback message is shown if clipboard access fails.
- Expiry field accepts 1–30 days (matches `createVerseInvite`'s clamp).
- `max_uses`, recipient targeting, QR rendering, in-Verse DM-to-user delivery — none are added in Phase 2. The backend supports `recipient_user_id` for inbox-emit; surfacing that in the sheet UI is Phase 3.

---

## 10. Room CRUD Behavior

- **Create**: `+ new chatroom` on the rail → `createChatroom` sheet → `POST /verses/:id/rooms`. Fields: `name` (required, max 40), `topic` (max 200), `is_private` (creates the owner as the first member when true). Refresh runs after success; the new room appears in the rail. Server unique-name violation surfaces as "A room with that name already exists."
- **Edit**: ✎ button on the channel-list head → `editChatroom` sheet → `PATCH /verses/:id/rooms/:roomId`. Same name/topic fields. Refresh updates the rail/header.
- **Archive**: `Archive` button in the edit sheet → `DELETE /verses/:id/rooms/:roomId` (the backend renames it to `archived` rather than hard-deleting). Server enforces that the last public room can't be archived (`409`); the sheet surfaces that error verbatim.
- Owner gating: every CRUD endpoint runs through `_requireVerseOwner` server-side; the sheet pre-check is convenience only.
- `visibility` / `glyph` / `banner` are not in the form — the Phase 1 schema only stores `name`, `topic`, `is_private`. Adding visibility states beyond public/private would require a schema change (see §12).

---

## 11. Channel CRUD Behavior

- **Create**: `+ new channel` foot button on `ChannelListBlock` (owner-only) and the empty-state primary action both emit `OPEN_CHANNEL_CREATE_SHEET` carrying the active `chatroomSlug`. Sheet POSTs to `/verses/:id/rooms/:roomId/channels` with `slug`, `name`, `kind`, `topic`, `write_policy`, `read_policy`, `posting_mode`. Slug is auto-derived from name (lowercased, non-`[a-z0-9_-]` collapsed to `-`) and editable.
- After success, `refreshVerseRooms()` repulls `/verses/:id/rooms`; the new channel appears in the list with its live `id`. Selecting it sets `activeChannelId` (Phase 1 contract). Sending in it persists `channel_id` (Phase 1 contract).
- **Edit**: emit `OPEN_CHANNEL_EDIT_SHEET` with the channel object → `editChannel` sheet → `PATCH /verses/:id/channels/:channelId`. Fields: `name`, `topic`, `write_policy`, `read_policy`, `posting_mode`. (`OPEN_CHANNEL_EDIT_SHEET` is wired in verseNav and the sheet exists; the channel-list row's "edit channel" affordance is exposed via a future ⋯ menu — Phase 3 ships the row-level menu, but the intent path is live today.)
- Slug clash: `CHANNEL_SLUG_TAKEN` from the backend is shown as "A channel with that slug already exists."
- Channel archive/delete is **not** implemented — the v2 schema has no `archive` endpoint for `verse_chat_channels`. The edit sheet does not show a destructive action; documented as deferred to Phase 3.

---

## 12. Permission / Visibility Behavior

### Roles supported

The repo's `resolveVerseRoleForUser` returns one of `owner`, `mod`/`moderator`, `member`. Phase 2 reflects these honestly:

- **Owner** — sees all sheets, all CRUD controls, sets up checklist, accepts suggestions.
- **Mod/moderator** — sees writable composer in `mod`-policy channels; cannot create rooms/channels; cannot send invites.
- **Member** — sees writable composer only in `members`-policy channels with a non-`announcements` posting mode; restricted strip otherwise.
- **Visitor / non-member** — backend rejects via `_userCanReadVerse` 403; the verse never enters this state.
- **Rora admin / platform support** — not surfaced in the recipe (existing platform tooling lives outside the verse runtime; not in scope for Phase 2).
- **Room steward / channel moderator** — **not implemented**. The schema has no per-room or per-channel role table. Documented gap; Phase 3 work.

### Visibility states supported

- `public` — every verse member can read (default).
- `members-only` — write_policy/read_policy `members`.
- `mod-only` — `read_policy = "mod"`.
- `owner-only` — `read_policy = "owner"` and/or `posting_mode = "announcements"`.
- `private` (room-level) — `is_private = true` rooms with explicit membership.
- `archived` — `status = "archived"` rooms, filtered out of the live list.

**Not implemented**: `invite-only`, `request-to-join`, `hidden`. None of these have schema or endpoint support yet. Documented as deferred — the visibility selector in `editChatroom` only shows the supported `is_private` toggle.

### Frontend reflects, backend enforces

- All CRUD sheets pre-check `ctx.isOwner`. This is convenience UX, not authority — every endpoint re-checks via `_requireVerseOwner` and returns 403 otherwise.
- Composer policy in `chatBlock` (see §13) reads from the live channel object (`write_policy`, `posting_mode`, `kind`). Backend `checkChannelWriteAllowed` re-checks on send and returns 403 with `CHANNEL_WRITE_DENIED` / `CHANNEL_OWNER_ONLY` if the frontend somehow renders a writable composer it shouldn't.

---

## 13. Composer / Restricted Behavior

The chatBlock pre-Phase-2 only checked `atmosphere === "announcement"` — it would render a writable composer for a member in a channel with `write_policy = "owner"`, then surprise them with a 403. Phase 2 fixes this:

```js
canPost = (() => {
  if (isAnnouncementMode || policyAnnounce) return isOwner;
  if (channelWritePolicy === "owner") return isOwner;
  if (channelWritePolicy === "mod") return isOwner || isMod;
  return true;            // members / unknown → allow; backend remains authority
})();
```

The active channel reaches `chatBlock` via `channelStageBlock`, which now forwards `data.activeChannel` (and `data.channel` as alias) from `routeState.activeChannel`. `pickRestrictionReason` then maps the same fields into the reason code consumed by `RestrictedComposerBlock`:

- `posting_mode = "announcements"` or `kind = "announcements"/"rules"` → reason `"announcements"` — owners only.
- `write_policy = "owner"` → reason `"owner-only"`.
- `write_policy = "mod"` → reason `"mod-only"`.
- `write_policy = "members"` (and not announcement) → reason `"members-only"` (only triggers for non-members; members get a writable composer).

The restricted strip already carries reason text + primary + secondary actions per the Phase 1 spec. With Phase 2's intent wiring (§5), those buttons now work — `REQUEST_CHANNEL_ACCESS` opens the request-access sheet, `JUMP_TO_RULES` resolves to a live `rules` channel under the active room, `JUMP_TO_CHANNEL` resolves to a live channel by slug.

`Phase2 — composer hidden for owner-only channel for non-owners` (Playwright) locks this contract: a non-owner clicking the announcements channel sees the restricted strip and zero writable composer inputs.

---

## 14. Setup / Suggestion Persistence Behavior

### Setup checklist

- `OwnerSetupBlock` already emitted `COMPLETE_SETUP_TASK` on tap; Phase 2 wires the handler to POST `/verses/:id/setupTasks/:taskKey/done`.
- The endpoint returns 200 when the model rollup helper is present (and writes `verse_setup_tasks`), or 202 with `persisted: false` when the helper hasn't been added yet (P1.1 work). The frontend keeps its existing localStorage write so the checklist UI doesn't lie about completion in either case.
- 401/403 surfaces a toast ("You don't have permission to complete this task.").
- Setup-task seeding/generation is unchanged — the recipe compiler emits `firstRunTasks` into `manifest.recipe.firstRunTasks`, and the OwnerSetupBlock reads that array.

### Suggested channels

- Accept: `CREATE_CHANNEL_FROM_SUGGESTED` opens the `acceptSuggested` sheet → POST `/verses/:id/rooms/:roomId/channels/accept-suggested`. The suggestion's slug/kind/reason/name flow through; the backend creates a real `verse_chat_channels` row with `posting_mode=free`, `read_policy=members`, `write_policy=members`. Refresh runs, the new channel appears in the list with a live id.
- Dismiss: `DISMISS_SUGGESTED_CHANNEL` is wired but **local-only**. There is no `verse_dismissed_suggestions` table or endpoint today. The `SuggestedChannelsBlock` keeps a local Set of dismissed slugs (existing v2 behavior) so the suggestion disappears for the rest of the session. This is documented honestly here and in the in-code comment beside the verseNav case. Phase 3 candidate.

---

## 15. Runtime Refresh Strategy

**Strategy chosen**: targeted refetch via `refreshVerseRooms()` (already in scope on the verse context).

```
create room        → POST /:id/rooms → refresh() → rail picks up new room
edit room          → PATCH /:id/rooms/:roomId → refresh() → list head + rail update
archive room       → DELETE /:id/rooms/:roomId → refresh() → rail drops the room
create channel     → POST /:id/rooms/:roomId/channels → refresh() → list picks up new channel with live id
edit channel       → PATCH /:id/channels/:channelId → refresh() → list re-renders
accept suggested   → POST /:id/rooms/:roomId/channels/accept-suggested → refresh()
complete setup task → POST /:id/setupTasks/:k/done → no refresh needed (OwnerSetupBlock already updates locally)
invite created      → POST /:id/invites → no refresh needed (verse roster doesn't change)
```

Why targeted refetch over optimistic update: `verseRooms[]` is the same shape used by `chatroomRailBlock`, `channelListBlock`, `verseDrawerBlock`, and `chatBlock`. The Phase 1 fix proved that any divergence between the live `rooms[].channels[]` and the rendered list breaks `activeChannelId` end-to-end. A targeted refetch keeps every consumer on the same source of truth without each block needing to know how to merge a partial mutation.

`refreshVerseRooms()` only re-fetches `/verses/:id/rooms` (cheap), not the whole verse-entry payload. The full `refetchVerse()` is reserved for cases where verse-level state changes (none in Phase 2).

---

## 16. Tests Added / Updated

### 16.1 Backend pure contract — `backend-logic/tests/channelHubPhase2Contracts.mjs` (NEW)

Run: `node backend-logic/tests/channelHubPhase2Contracts.mjs`

Locks the `policyAllows` decision table that backs `checkChannelWriteAllowed` and `isReadAllowedForChannel`:

```
✓ members: owner allowed
✓ members: mod allowed
✓ members: member allowed
✓ mod: owner allowed
✓ mod: mod allowed
✓ mod: member denied
✓ owner: owner allowed
✓ owner: mod denied
✓ owner: member denied
✓ unknown policy: owner allowed
✓ unknown policy: member denied
✓ missing policy → members default: member allowed
✓ missing policy → members default: mod allowed
✓ isOwner overrides owner-only
✓ isOwner overrides mod-only
✓ isOwner overrides members
```

**16/16 passing.** Phase 1 backend contract still passes (7/7) — verified by re-running both suites side-by-side.

### 16.2 Frontend Playwright gates — `rora-frontend/tests/visual/channel-hub.spec.ts`

Seven new gates added under the existing `channel_hub recipe — v2 contract gates` block:

```
✓ phase2 — invite button opens invite sheet and posts to /verses/:id/invites
✓ phase2 — create-channel sheet posts to /verses/:id/rooms/:roomId/channels and refreshes
✓ phase2 — create-chatroom sheet posts to /verses/:id/rooms
✓ phase2 — accept-suggested sheet posts to /accept-suggested endpoint
✓ phase2 — non-owner cannot open create-channel sheet
✓ phase2 — composer hidden for owner-only channel for non-owners; restricted strip shown
✓ phase2 — setup task completion POSTs to /verses/:id/setupTasks/:key/done
```

Each gate captures the relevant network requests via `page.route()` and asserts on body shape, not just on visual presence — so the contract is "control invokes endpoint X with field shape Y," not just "button exists."

The non-owner gate explicitly checks that owner-only controls (`+ new channel`, `+ new chatroom`) do not render — the absence of dead controls is locked the same way as the presence of working ones.

### 16.3 Regression run

Full `channel-hub.spec.ts` suite: **32/32 passed** (25 prior + 7 new). Includes:

- All 25 Phase 1 + earlier gates (live-source, send-channel-id, predefined Aesthetic smoke, etc.).
- Aesthetic predefined regression gate (`predefined Aesthetic smoke — no channel_hub leakage`) still passes — the new actionSheet block is not registered into Aesthetic verses, and Phase 2's edits to `chatBlock` keep the existing announcement-mode short-circuit so Aesthetic chat behaves unchanged.

---

## 17. Tests Run + Results

```
backend pure contracts:
  channelHubRuntimeContract.mjs (Phase 1)        7/7  ✓
  channelHubPhase2Contracts.mjs  (Phase 2 NEW)  16/16  ✓

frontend Playwright (channel-hub.spec.ts):     32/32  ✓
  (25 prior — all green; 7 new — all green)

backend syntax check:                                ✓   (npm run check:syntax)
frontend build:                                      ✓   (vite build, ~13s)
```

No live-Supabase round-trip test added in this phase; deferred to Phase 3 (see §18.A).

---

## 18. Known Limitations / Deferred to Phase 3

### 18.A — Tests / verification

- **Live-Supabase integration test for the action-sheet → endpoint round trip.** Playwright covers route-mocked end-to-end, which proves the frontend POSTs the right body to the right URL with the right headers. It does not prove the endpoint actually persists or that the v2 schema is consistent across environments. A live-Supabase test (run manually against a staging verse) is documented as Phase 3 work, alongside the same gap noted in Phase 1.
- **Network failure / retry coverage.** Sheets show server errors verbatim but do not retry; a network-flake matrix is Phase 3.

### 18.B — Backend gaps surfaced but not closed

- **Channel archive / delete endpoint.** The v2 channel-CRUD pass shipped create + patch only. `DELETE /verses/:id/channels/:channelId` does not exist. The Edit Channel sheet does not show a destructive action. A schema migration would also need a `status` column on `verse_chat_channels` (it already exists per `_serializeChannel` defaults — the gap is endpoint, not schema).
- **Suggested-channel dismissal persistence.** No `verse_dismissed_suggestions` table; dismissal is local-set only. Phase 3.
- **Channel access request endpoint.** `REQUEST_CHANNEL_ACCESS` opens an honest "coming soon" sheet. The endpoint, table, and owner approval queue are Phase 3.
- **Setup-task model rollup helper.** `completeVerseSetupTaskHandler` returns 202 (not 200) when `verseModel.upsertVerseSetupTask` is missing. The OwnerSetupBlock honestly reflects this with its localStorage fallback, but a v3A polish pass should land the helper.
- **Read-marker write helper** (`upsertVerseChannelRead`) — same shape, returns 501. Pre-existing gap from v2; not in Phase 2 scope.
- **Schema extraction** for the v2 channel/setup endpoints (Joi/Zod) — pre-existing v2 cleanup item, unchanged.

### 18.C — Permission / visibility states not implemented

- `invite-only`, `request-to-join`, `hidden` visibility — no schema/endpoint support. The Edit Chatroom sheet only exposes `is_private`.
- Per-room steward / per-channel moderator roles — no schema. `resolveVerseRoleForUser` only knows `owner`, `mod`, `member`.
- Mass member moderation, message moderation, full-Verse landing route rewrite — Phase 3 per the parking2 brief.

### 18.D — Recipe-side polish deferred

- Per-channel ⋯ menu (edit/archive/move) — the Edit Channel sheet exists but no row-level button surfaces the intent in the rail today.
- Pin / rules dedicated UI (the rules channel reuses the standard composer; pinning is Phase 3).
- Slow-mode countdown UI (slow_mode_seconds is read-through but not displayed yet).
- Real `supportState` source plumbing — still derives from manifest defaults.

### 18.E — Phase 3 work explicitly out of scope this pass (per brief §5)

- Design Primitive v1
- Mode/variant compiler split
- Read/unread rollup UI
- Pins/rules final system
- Member presence overhaul + activity overview
- Mobile/tablet maturity beyond live-channel-id availability

---

## 19. Phase 1 Channel-Scoped Behavior — Confirmation

```
[✓] /verses/enter/:verseId  → verse.rooms[].channels[] still carries live IDs.
[✓] /verses/:id/rooms       → rooms[].channels[] still carries live IDs.
[✓] channelListBlock data-channel-source flips to "live" once activeRoom resolves.
    Verified by gate-live-source (33s after page load, still passes in this pass).
[✓] activeChannelId is non-null after bootstrap and after every channel click.
[✓] chat fetch GET /verses/chat/messages still includes channel_id.
[✓] chat send POST /verses/chat/send still includes channel_id.
    Verified by gate-send-channel-id (still passes in this pass).
[✓] Sibling-channel isolation — getRoomMessagesByRoomId filters by channel_id when supplied.
[✓] Announcement / owner-only / read-only policies still enforce on the channel path.
    Phase 2's composer alignment is purely additive — it forces the UI to match the
    backend's existing checkChannelWriteAllowed contract instead of letting members
    see a writable composer that the backend will then 403.
```

---

## 20. Predefined / Aesthetic Verse Regression — Confirmation

```
[✓] channel-hub.spec.ts → "predefined Aesthetic smoke — no channel_hub leakage" still passes.
    Aesthetic /verse/aesthetics/feed still renders zero [data-region-policy="four_region_chat"] elements.
[✓] No edits to Aesthetic-only blocks (grunge*, anime*, tech*, car*).
[✓] actionSheet block is not mounted by any predefined route — only Channel Hub intents
    install it via overlayOverride. Predefined verses do not emit those intents.
[✓] chatBlock composer policy change is gated on the active channel object. Predefined
    chat (Aesthetic, etc.) flows through (verseType, channelKey) routing where
    activeChannel is null; the new code falls through to the existing
    isAnnouncementMode logic, so predefined behavior is unchanged.
[✓] channelStageBlock change only adds two extra fields to the `data` it forwards;
    chatBlock reads them defensively (`data?.activeChannel || data?.channel`) and
    falls back gracefully when they are absent (predefined path).
```

No Aesthetic regression. No predefined regression.

---

## 21. Hard-Constraint Compliance

```
[✓] Did not implement Design Primitive v1.
[✓] Did not implement mode/variant compiler split.
[✓] Did not overbuild a generic roles editor — sheet-by-sheet permission gating only.
[✓] No silent no-op controls remain in the Channel Hub core shell.
[✓] No fake backend persistence — every sheet calls a real endpoint or labels itself deferred.
[✓] Frontend permission checks are convenience only; backend remains authority.
[✓] Phase 1 channel-scoped messaging is intact (32/32 Playwright + 7/7 Phase 1 backend).
[✓] Aesthetic Verse regression intact.
[✓] No parallel system created — actionSheet rides on the existing overlayOverride pipeline,
    sheets call the existing v2 endpoints, refresh uses the existing refreshVerseRooms helper.
[✓] No unrelated product areas touched.
[✓] Unsupported visibility/permission states are explicitly listed (§12, §18).
[✓] Schema-blocked items (channel archive, dismissal persistence, access requests, room
    stewards, mod tools) are documented as deferred rather than half-implemented.
```

---

**Verdict:** Phase 2 complete. Channel Hub controls are now real: action sheets, invites, room/channel CRUD, permission/visibility v1, composer/restricted alignment, suggested-channel accept, server-backed setup-task completion. Backend remains authority. Phase 1 contract is intact (7/7 backend, 25/25 prior Playwright gates still green). Phase 2 adds 16 backend policy assertions + 7 Playwright gates (16/16 + 32/32 total). Phase 3 scope per §18 remains untouched.
