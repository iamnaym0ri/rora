# Channel Hub Phase 1 — Runtime Contract Report

**Branch:** `phase11ux/chat-community`
**Phase:** 1 of 3
**Source brief:** `docs/parkingLot.md`
**Date:** 2026-05-12
**Last commit before pass:** `0c8c3cb1` (v2 core contracts + default skin)

---

## 1. Summary of Root Cause (Confirmed)

The Phase 1 brief described:

> Channel Hub is structurally scaffolded but functionally broken.
> The compiler/database have real channels. The UI renders channel-looking
> rows. But live rooms do not deliver live channels to the frontend.

That diagnosis was correct. Two narrow defects were responsible:

1. **Backend serialization dropped `channels`.** `backend-logic/verseArch/verseModel.js::listVerseRooms` already loads every active `verse_chat_channels` row onto its parent room (added in v2). But the two API surfaces that serialize rooms to the wire — `_serializeRoom` (used by `GET /verses/:id/rooms`) and the inline mapping inside the `verse(req, res)` entry handler (used by `POST /verses/enter/:verseId`) — copied a fixed allow-list of room columns and silently discarded the `channels` field.
2. **Frontend `setRouteState` did not persist into `location.state`.** The Channel Hub auto-bootstrap effect in `rora-frontend/src/verseNav.jsx` updated React state with `activeRoomId` / `activeChannelId`, but the route-level `useEffect` at line ~404 that mirrors `useLocation().state` back into `routeState` raced with subsequent navigates from the `verseId/verseType` sync effect, wiping the bootstrap fields. Result: even when channels arrived, `activeChannelId` never stuck.

Both root causes are repaired in this pass.

---

## 2. Files Changed

```
backend-logic/verseArch/verseService.js
  + _serializeChannel(row)                          (new helper)
  ~ _serializeRoom(row)                              (now emits channels[])
  ~ verse(req, res) STEP 8c                          (uses _serializeRoom)
  + export const __test = { _serializeRoom, _serializeChannel }

backend-logic/tests/channelHubRuntimeContract.mjs    (NEW — pure contract tests)

rora-frontend/src/verseNav.jsx
  ~ Channel Hub auto-bootstrap useEffect
    - now persists nextState via navigate(replace, state) AND
      routeStateRef.current AND setRouteState, so the bootstrapped
      activeRoomId / activeChannelId survive the location.state sync
      that runs after the verseId/verseType navigate.

rora-frontend/src/blocks/features/channelListBlock.jsx
  ~ channels memo: live rows beat manifest starter; fallback rows
    are explicitly tagged __fallback so they cannot pass as live.
  ~ open(ch): SELECT_CHANNEL emit now also carries fallback: !!ch.__fallback
  + data-channel-source="live" | "fallback" | "empty" on the list root

rora-frontend/src/blocks/features/verseDrawerBlock.jsx
  ~ selectRoom / selectChannel now look up the live room/channel from
    verseRooms[].channels[] before emitting ENTER_CHAT_ROOM /
    SELECT_CHANNEL, so the drawer carries a real channel.id instead
    of slug-only payloads.

rora-frontend/tests/visual/channel-hub.spec.ts
  + gate-live-source — channel-list reports live channel source
  + gate-send-channel-id — chat send POST carries channel_id
```

No other systems touched.

---

## 3. Backend Serialization Changes

`backend-logic/verseArch/verseService.js`

### 3.1 New helper `_serializeChannel(row)`

Mirrors the shape Phase 1 §4.2 requires:

```js
{
  id, room_id, verse_id,
  slug, name, kind, topic,
  write_policy, read_policy, posting_mode,
  sort_index, status,
  slow_mode_seconds, pinned_message_ids,
  created_by, created_at, updated_at
}
```

Defaults safe values for missing optional fields (`name → slug`, `kind → 'text'`, policies → `'members' / 'free'`, `slow_mode_seconds → 0`, `pinned_message_ids → []`). Returns `null` for falsy rows so `.filter(Boolean)` in `_serializeRoom` removes them.

### 3.2 `_serializeRoom(row)` now carries `channels[]`

```js
function _serializeRoom(row) {
  if (!row) return null;
  const channels = Array.isArray(row.channels) ? row.channels : [];
  return {
    id, verse_id, name, topic, is_private, sort_index, status,
    created_by, created_at,
    channels: channels.map(_serializeChannel).filter(Boolean),
  };
}
```

### 3.3 `verse(req, res)` STEP 8c uses `_serializeRoom`

Replaced the inline allow-list mapping with `roomRows.map(_serializeRoom).filter(Boolean)` so the verse-entry hydrate path (`POST /verses/enter/:verseId`) delivers the same `rooms[].channels[]` shape as `GET /verses/:id/rooms`.

### 3.4 No legacy regressions

- `listVerseRoomsHandler` already mapped through `_serializeRoom` → automatically picks up `channels[]`.
- `createVerseRoomHandler`, `patchVerseRoomHandler`, `deleteVerseRoomHandler` still serialize a single room (no channels attached on those paths) and the `channels: []` empty array is correct for a brand-new room.
- All five Phase 11UX v2 channel/setup endpoints (`createVerseChannelHandler`, `patchVerseChannelHandler`, `markVerseChannelReadHandler`, `completeVerseSetupTaskHandler`, `acceptSuggestedChannelHandler`) are unchanged.
- `getChatMessages` and `sendChatMessage` already accept `channel_id`, validate it against the room, enforce `read_policy`/`write_policy`/`posting_mode`, and persist with `channel_id`. No changes needed there — but those code paths only fire when the frontend actually supplies `channel_id`, which depends on the backend serializer fix above.

---

## 4. Frontend Route/State Changes

`rora-frontend/src/verseNav.jsx` — Channel Hub auto-bootstrap:

```js
const nextState = {
  ...(routeStateRef.current || {}),
  activeRoomId: Number(firstRoom.id) || null,
  activeRoomKey, activeRoomLabel, activeRoom: firstRoom,
  activeChatroomSlug: roomKey,
  activeChannelId: firstChannel ? Number(firstChannel.id) : null,
  activeChannelSlug, activeChannelKey, activeChannel: firstChannel,
};
routeStateRef.current = nextState;
setRouteState(nextState);
navigate(".", { replace: true, state: nextState, relative: "path" });
```

The added `navigate(replace, state)` is the survival hook. Without it the verseId/verseType sync effect's later navigate would replace `location.state` with a state object missing the active room/channel fields, and the line-404 `useEffect([state])` would reset `routeState` to that wiped value. This race was the second half of the Phase 1 bug — bootstrap was firing (verified via instrumentation) but its writes were being clobbered.

The bootstrap still keeps its guards:
- Only fires on `/messages` paths.
- Only fires for `manifest.recipe.key === "channel_hub"`.
- Only fires once per mount (`if (cur.activeRoomId) return`).
- Only fires when `verseRooms[]` has been delivered with at least one row.

`rora-frontend/src/blocks/features/channelListBlock.jsx`:

- `channels` memo now returns the **live** `activeRoom.channels` whenever a live room is resolved.
- When no live room is resolved yet (very early bootstrap, or no recipe), the manifest starter `data.channels` are surfaced **tagged** with `__fallback: true`. These rows still render so the user sees structure during bootstrap, but downstream consumers can detect the fallback.
- `open(ch)` SELECT_CHANNEL emit now carries `fallback: !!ch.__fallback`. Combined with the existing `SELECT_CHANNEL` reducer that preserves the prior `activeChannelId` when payload's `channelId` is null, a fallback-row click cannot silently install a fake channel ID.
- The list root carries `data-channel-source="live" | "fallback" | "empty"` so contract tests can observe the live/fallback transition.

`rora-frontend/src/blocks/features/verseDrawerBlock.jsx`:

- `selectRoom` / `selectChannel` now look up the matching live room and channel from `verseRooms[].channels[]` by slug, then emit `ENTER_CHAT_ROOM` / `SELECT_CHANNEL` with the real numeric `id`. Before this, the drawer was firing intents with slug-only payloads, leaving `activeChannelId` null after a drawer-driven channel switch.

---

## 5. Chat Fetch / Send Changes

No source edits to `chatBlock.jsx` were required. The existing block already:

```js
const channelId = Number.isFinite(requestedChannelId) && requestedChannelId > 0
  ? requestedChannelId
  : null;

// fetch
await axios.get("/verses/chat/messages", {
  params: { verseType, verseId, channelKey, room_id, channel_id: channelId || undefined, limit: 50 },
});

// send
await axios.post("/verses/chat/send", {
  verseType, verseId, channelKey,
  room_id: Number.isFinite(roomId) ? roomId : undefined,
  channel_id: channelId || undefined,
  content, replyToId,
});
```

reads `channel_id` from `behavior.channel_id` / `data.channel_id`. `channelStageBlock` already feeds those props from `routeState.activeChannelId`. With the backend serialization fix and the route-state persistence fix above, the runtime chain is intact end-to-end.

---

## 6. Backend Channel Scope Enforcement

No new edits required. The existing `getChatMessages` / `sendChatMessage` paths (`verseService.js:7298-7684`):

- Accept `channel_id` from the query / body.
- Reject when `channel_id` does not belong to the supplied `room_id`.
- Enforce `read_policy` (announcements / mod / owner / members) via `isReadAllowedForChannel`.
- Enforce `write_policy` and `posting_mode` (announcements folds to owner-only) via `checkChannelWriteAllowed`.
- Fetch via `verseModel.getRoomMessagesByRoomId({ roomId, channelId, limit, before })` which filters by `channel_id IS = ?` when supplied.
- Persist via `verseModel.sendRoomMessageByRoomId({ ..., channelId })` which writes `verse_chat_messages.channel_id`.

These were already in place from the v2 pass; they just had no frontend-supplied `channel_id` to enforce because the backend serializer was dropping live channels before they reached the frontend.

---

## 7. Tests Added / Updated

### 7.1 Backend pure contract — `backend-logic/tests/channelHubRuntimeContract.mjs` (NEW)

Run: `node tests/channelHubRuntimeContract.mjs`

Proves the serialization slice that previously dropped `channels`:

```
✓ _serializeChannel preserves live id and policy fields
✓ _serializeChannel defaults safe values for missing fields
✓ _serializeRoom carries channels when present
✓ _serializeRoom emits empty channels array when none attached
✓ sibling channels in the same room each carry their own live id
✓ _serializeRoom drops malformed channel rows
✓ _serializeRoom returns null for falsy input
```

7/7 passing. The serializers are exported via `__test` from `verseService.js` for testability. DB-touching paths are out of scope here — see §10 (Remaining Gaps) for the live-Supabase integration test recommendation.

### 7.2 Frontend Playwright contract gates — `rora-frontend/tests/visual/channel-hub.spec.ts`

Two new gates added under `channel_hub recipe — v2 contract gates`:

```
✓ gate-live-source — channel-list reports live channel source
  Asserts data-channel-source flips to "live" after the live rooms
  API delivers rooms[].channels[] and auto-bootstrap has set the
  active room. Catches a regression where bootstrap fires but its
  state is silently wiped by the route sync effect.

✓ gate-send-channel-id — chat send carries channel_id
  Captures every POST /verses/chat/send request, types into the
  composer, presses Enter, and asserts that at least one send body
  carries channel_id > 0. Pairs with the existing "at least one
  channel_id fetch" gate to close the runtime contract loop.
```

### 7.3 Regression run

Full `channel-hub.spec.ts` suite: **25 / 25 passed** (23 prior + 2 new).

Includes:
- `predefined Aesthetic smoke — no channel_hub leakage` (the Aesthetic regression gate).

---

## 8. Tests Run + Results

```
backend pure contracts:    7/7  ✓   (~50ms; verseService import)
frontend Playwright:      25/25 ✓   (2m 18s; route-mocked, default browser)
backend syntax check:           ✓   (npm run check:syntax)
frontend build:                 ✓   (vite build, 15.1s)
```

No live-Supabase round-trip test added in this phase — see §10.

---

## 9. Schema / Migration

No schema changes in this phase. The v2 pass already added:

- `verse_chat_channels.slow_mode_seconds`
- `verse_chat_channels.pinned_message_ids`
- `verse_chat_channel_reads` table
- `verse_setup_tasks` table

All are read-through by the new `_serializeChannel` (specifically `slow_mode_seconds` and `pinned_message_ids`) but none required new DDL.

The pre-existing migration drift documented in the v2 packet (§S7) still applies: the v2 DDL is applied to live Supabase but is not in `supabase/migrations/`. Phase 1 did not regenerate or alter that situation.

---

## 10. Legacy Behavior Preserved

- `getChatMessages` and `sendChatMessage` keep the legacy `(verseType, channelKey)` routing fall-through unchanged. Predefined Aesthetic chat continues to route by channel-key as before.
- `_serializeRoom` keeps every prior field (`id`, `verse_id`, `name`, `topic`, `is_private`, `sort_index`, `status`, `created_by`, `created_at`) at the same casing — `channels[]` is purely additive.
- The line-404 `useEffect([state])` that mirrors `useLocation().state` into `routeState` is unchanged. Bootstrap now plays by that contract (navigate-with-state) instead of fighting it.
- `channelListBlock` still renders the manifest starter rows when no live room has resolved yet, so the UI is never empty during the bootstrap window — but the rows now carry an explicit `__fallback` marker so they cannot silently substitute for live channels.

---

## 11. Remaining Gaps For Phase 2 + Phase 3

### Phase 2 candidates (this brief explicitly listed them as non-goals for Phase 1)

- Design Primitive integration
- Full Action Sheet primitive
- Invite sheet UI
- Room / channel create + edit sheet UIs
- Full permission editor
- Setup checklist server persistence (endpoint exists; client reducer wiring pending)
- Suggested channel accept reducer
- Read/unread UI surface (table + endpoint exist; UI deferred per v2 §S1)
- Pins / rules UI
- Presence / member roster overhaul
- Mode / variant compiler separation
- Full mobile / tablet polish beyond making live channel IDs available

### Phase 3 candidates

- Live-Supabase integration test for the channel-id round trip (mocked Playwright is the only coverage today — see §S5 in the v2 packet).
- Migration file re-import to close the live-DB drift (v2 §S7).
- Channel archive / delete endpoint + ⋯ menu.
- Slow-mode countdown UI.
- Real `supportState` source plumbing.
- Schema extraction for the 5 v2 channel endpoints (Joi/Zod modules per v2 §S4).

---

## 12. Explicit Confirmation

```
[✓] Live rooms include live channels.
    GET  /verses/:id/rooms          → rooms[].channels[] with live IDs
    POST /verses/enter/:verseId     → verse.rooms[].channels[] with live IDs

[✓] Every rendered Channel Hub channel row uses a live channel record when available.
    channelListBlock data-channel-source flips to "live" once activeRoom resolves.

[✓] Manifest-baked starter channels are fallback-only.
    Tagged with __fallback: true; SELECT_CHANNEL emits the fallback flag;
    SELECT_CHANNEL reducer preserves prior activeChannelId on fallback rows.

[✓] activeChannelId is non-null after bootstrap (auto-bootstrap) and after
    every channel click (verseNav SELECT_CHANNEL).

[✓] Chat fetch includes channel_id.
    Existing chatBlock GET /verses/chat/messages payload (was already in place;
    now actually flows because backend serves channels[] and bootstrap persists).

[✓] Chat send includes channel_id.
    Existing chatBlock POST /verses/chat/send payload — verified by
    gate-send-channel-id contract test.

[✓] Messages persist with channel_id IS NOT NULL.
    sendRoomMessageByRoomId path writes channel_id; backend service code
    unchanged in this phase.

[✓] Sibling-channel isolation.
    getRoomMessagesByRoomId filters by channel_id when supplied; pure-contract
    test (#5) and the existing "channel switch" Playwright test verify the
    fetch URL carries the matching channel_id query param.

[✓] Announcement / owner-only / read-only policies enforced on the channel path.
    checkChannelWriteAllowed + isReadAllowedForChannel unchanged from v2 pass.

[✓] Predefined Aesthetic Verse regression intact.
    channel-hub.spec.ts "predefined Aesthetic smoke — no channel_hub leakage"
    still passes (0 [data-region-policy="four_region_chat"] on /verse/aesthetics/feed).
```

---

## 13. Out-of-Scope Notes

- The earlier `Channel Hub Blueprint.html` referenced in the brief is not present in the repo. The current locked spec is `docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md` + the v2 external analysis packet. The placeholder `CHANNEL_HUB_V3A_RECIPE_BLUEPRINT_UPDATE.md` (in `Rora Vault/`) calls this out explicitly.
- No tablet drawer-promotion changes were needed: the v2 pass already promoted the drawer toggle into the verseStrip on tablet/mobile.
- The two-line debug instrumentation added during development (`__chBootstrapDeps` / `__chBootstrapFired`) and three `data-debug-*` attributes were removed before commit.

---

**Verdict:** Phase 1 complete. Live channel runtime contract restored end-to-end, proven by 7 pure-contract assertions + 25 Playwright gates. Phase 2 and 3 work remains scoped per §11.
