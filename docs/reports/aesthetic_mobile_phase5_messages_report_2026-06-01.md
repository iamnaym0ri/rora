# Aesthetic Verse Mobile UI — Phase 5: Messages Report
**Date:** 2026-06-01
**Phase:** 5 — Messages (Rooms / DMs)
**Blueprint source:** Aesthetic Verse — Mobile UI Blueprint v1 (2026-05-31), via `docs/parking3.md`
**Executor:** Claude Code

---

## 1. Summary

Phase 5 replaces the Phase 1 Messages placeholdr with the real
**Aesthetic phone Messages** surface — a Rooms / DMs segmented inbox
with pinned `main` ✦, public room rows, Private Messages entry, DM
thread rows with online dot / group glyph / unread badge, plus two
full-screen chat detail states (one for rooms, one for DMs) with a
keyboard-safe composer, attachment sheet, group manage sheet,
presence heartbeat, and read marking. Every endpoint used here
already exists; no backend, API, Supabase, recipe, or payload
contract was changed. The Aesthetic tablet path, the desktop path,
the Channel Hub recipe surface, and Main Messages remain untouched.

The Phase 1 shell, the Phase 2 Feed/Explore, the Phase 3 Post Focus
direct-URL surface, and the Phase 4 Composer are all preserved.

## 2. Blueprint adherence — no later phases bundled

This pass implements only the items listed under **PHASE 5
IMPLEMENTATION SCOPE** in `docs/parking3.md`:

- Replace Messages placeholder with real `AestheticPhoneMessages` ✅
- Rooms / DMs segmented inbox ✅
- Pinned `main` room with ✦ where data supports ✅
- Public rooms (`softgirl`, `y2k`, …) from existing rooms data ✅
- Live counts / unread surfaces where data supports them ✅
- Private Messages entry (segmented switch on phone) ✅
- DM thread list with online dot, group glyph, unread count ✅
- Full-screen room chat detail ✅
- Full-screen DM thread detail ✅
- Keyboard-safe composer (≥16px, pinned above keyboard) ✅
- Attachment sheet (existing multipart `/chat/send` + `/dm/message`) ✅
- Group manage sheet (existing `/dm/group/*` + `/dm/thread/delete`) ✅
- Presence heartbeat for room chat detail ✅
- Read marking on DM open (`/dm/read`) ✅
- Polling/realtime fallback status banner ✅
- Back order: sheet → detail → inbox ✅
- Existing endpoints only ✅

**Not bundled** (per blueprint, deferred to later phases): Profile
full-screen, Boards full-screen, Board detail, Activity route,
Tracker, Settings, Phase 7 final QA/parity sweep, new chat backend,
new DM backend, new realtime backend, new attachment storage, new
group schema, Main Messages redesign, Channel Hub rewrite.

## 3. Previous Phase 1, 2, 3, and 4 reports ingested

- `docs/reports/aesthetic_mobile_phase1_shell_nav_report_2026-05-31.md`
- `docs/reports/aesthetic_mobile_phase2_feed_explore_report_2026-06-01.md`
- `docs/reports/aesthetic_mobile_phase3_post_focus_report_2026-06-01.md`
- `docs/reports/aesthetic_mobile_phase4_composer_report_2026-06-01.md`

All previous phases confirmed GREEN before Phase 5 started. The
Phase 4 handoff notes (use the same keyboard-safe pattern; do not
consume `POST_CREATED` / `BOARD_CONTENT_UPDATED` / `feedNonce`; do
not create deletion behavior) are honored here.

## 4. Files changed

Edited (Phase 5–specific only):

- `rora-frontend/src/verseNav.jsx`
  - Added `isAestheticPhone` branches to: `OPEN_CHAT_ROOM`,
    `ENTER_CHAT_ROOM`, `LEAVE_CHAT_ROOM`, `OPEN_PRIVATE_MESSAGES`,
    `CLOSE_PRIVATE_MESSAGES`, `OPEN_DM_THREAD`, `LEAVE_DM_THREAD`.
    Each phone branch updates `routeState` (chatMode, activeRoomId,
    activeRoomKey, activeRoomLabel, activeRoom, activeDmThreadId,
    activeDmThreadLabel) and navigates to
    `/verse/<verse>/messages`. Desktop and tablet branches stay
    verbatim — phone never installs the desktop `chat` / `dmThreads`
    / `dmEmpty` `regionOverride` cells.
- `rora-frontend/src/verses/aestheticPhone/AestheticPhoneShell.jsx`
  - Imports the new `AestheticPhoneMessages` (inbox) and
    `AestheticPhoneMessagesDetailLayer` (full-screen detail layer)
    components. Renders the inbox inside `av-phone-content` whenever
    `renderedTab === "messages"` (real block replaces Phase 1
    placeholder).
  - Mounts the detail layer at the SHELL level (peer of
    `<main className="av-phone-content">`) when `messagesDetailOpen`
    so its `z-index: var(--av-z-fullroute)` escapes the content's
    own stacking context and properly layers above the topbar /
    tabbar — same DOM-depth pattern Phase 3 PostFocus and Phase 4
    Composer use.
  - Adds `messagesDetailOpen` derivation from `routeState`
    (chatMode === "room" / activeRoomId / activeRoomKey ≠ "__pm__"
    / activeDmThreadId). The tab bar hide condition now includes it
    so the chat detail owns the viewport — same Phase 3 / Phase 4
    pattern.
  - Stamps `data-messages-detail-open` on the shell for tests +
    future CSS hooks.
- `rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css`
  - Appended Phase 5 selectors for the inbox header, segment toggle,
    error / empty states, inbox rows (room + DM + pinned + PM),
    online dot, group glyph, unread badge, full-screen chat detail
    layout, header / status banner / message list / message rows /
    self-vs-other styles / attachments, send error + pending file
    strip, keyboard-safe composer (textarea ≥16px, send button,
    attach button, hidden native file input), and contextual sheets
    (attachment, group manage, details) with sheet/backdrop z
    layers.
  - All selectors remain scoped under
    `.rora-verse-runtime.is-phone[data-archetype="aesthetic"]`. No
    `body.*` selectors, no Main / tablet / Channel Hub leakage.
- `rora-frontend/tests/visual/aesthetic-phone-shell-phase1.spec.ts`
  - Updated the `direct URL skeleton restores each tab surface` case
    to assert the real `[data-role="phone-messages"]` instead of the
    now-removed Phase 1 placeholder marker on the messages route.
    The Phase 1 baseline (shell `data-active-tab="messages"` +
    SOMETHING rendered inside the shell) is preserved.

Added:

- `rora-frontend/src/verses/aestheticPhone/AestheticPhoneMessages.jsx`
- `rora-frontend/tests/visual/aesthetic-phone-messages-phase5.spec.ts`
- `docs/reports/aesthetic_mobile_phase5_messages_report_2026-06-01.md`
  (this report)

No other files were touched.

## 5. Components added

| Component | Owner | Responsibility |
| --- | --- | --- |
| `AestheticPhoneMessages` (default export) | Verse runtime (phone) | Inbox host. Reads `verseRooms` from context + fetches `/verses/dm/threads`. Renders inside `av-phone-content`. Renders ONLY inside `.rora-verse-runtime.is-phone[data-archetype="aesthetic"]`. |
| `AestheticPhoneMessagesDetailLayer` (named export) | Verse runtime (phone) | Full-screen route layer mounted at shell level (peer of `<main>`) so its `z-index` escapes the `av-phone-content` stacking context — same DOM-depth pattern Phase 3 PostFocus / Phase 4 Composer use. Renders the active room OR DM chat detail. |
| `AestheticPhoneMessagesInbox` | Phase 5 (internal) | Segmented Rooms / DMs control. Rooms segment shows pinned `main` ✦, public rooms (with optional unread / live-count badges where data supports), Private Messages segmented-switch entry. DMs segment shows thread rows with online dot, group glyph, last-message snippet, time, unread badge. |
| `AestheticPhoneChatDetail` | Phase 5 (internal) | Full-screen route-like detail shared by rooms + DMs. Owns its own polling, presence heartbeat (rooms), read marking (DMs), keyboard-safe composer, attachment sheet, group/details sheet, send failure/retry, and offline status banner. |

No global helpers, no shared modules, no Main / tablet imports. The
`Phase 4` handoff "reuse the same keyboard-safe pattern" rule is
honored — `textarea` is `font-size: 16px`, the composer sits in the
chat detail's bottom grid row so the OS keyboard lifts it naturally
via the shell-published `--mobile-keyboard-inset`.

## 6. Messages route / state strategy

- `/verse/aesthetics/messages` is the inbox path. It was already
  routed to the messages tab by the Phase 1 shell; Phase 5 swaps
  the placeholder body for `<AestheticPhoneMessages />`.
- Detail state is held in `routeState`, not in the URL, because
  there is no existing public deep-link convention for room chat
  detail (blueprint §10 explicitly allows routeState-based detail
  in that case). The DM `?surface=messaging&threadId=…` deep link
  the verseNav already understood still resolves into the phone
  inbox + dispatches `OPEN_DM_THREAD`, which now lands the user in
  the phone DM detail.
- Phone branches of `OPEN_CHAT_ROOM` / `ENTER_CHAT_ROOM` /
  `OPEN_DM_THREAD` / `OPEN_PRIVATE_MESSAGES` set
  `routeState.chatMode` + the active identifiers and
  `navigate(/messages, { state })`. They never set
  `regionOverride.left/center/right`, so the desktop `chat` /
  `dmThreads` / `dmEmpty` blocks never instantiate on phone.

## 7. Inbox / segment strategy

- The inbox is a flat column inside `av-phone-content` so it reuses
  the Phase 1 scroll surface, safe-area handling, and tab-bar
  clearance.
- Segment selection is held in local state (`selectedSegment`) but
  persisted into `routeState.phoneMessagesSegment` so
  `OPEN_PRIVATE_MESSAGES` and `OPEN_DM_THREAD` can prefer the DMs
  tab on next entry. Phase 1–4 routeState slices are not touched.
- `chatMode: "dm"` forces the DMs segment so the user lands on the
  right tab when arriving via `?surface=messaging&threadId=…` or
  the desktop "Private Messages" entry intent.

## 8. Rooms list strategy

- Source of truth: `useVerse().verseRooms` — the same array
  channelListBlock / chatroomRailBlock already use.
- Rendering rules:
  - Sort by `sort_index`, then move the room with `name === "main"`
    to the front so it is always the pinned slot.
  - If the data does not include a `main` room, we render a single
    synthetic pinned ✦ row that still dispatches
    `OPEN_CHAT_ROOM` with `name: "main"` so the runtime treats it
    as a real channel key — no fake content, just the entry row.
  - Live counts (`room.activeCount` / `room.live_count`) and
    unread counts (`room.unreadCount` or recipeState `reads[room_id]
    .unread_count`) are surfaced where present. Otherwise the row
    renders the description / verse label only — never fabricated
    numbers.
  - A `Private Messages` entry sits below the rooms list to satisfy
    the blueprint requirement; on phone it segmented-switches to
    the DMs tab (since the DM thread list is already one segment
    away).

## 9. DM thread list strategy

- Source: `axios.get("/verses/dm/threads", { params: { verseType,
  verseId } })` — the same endpoint `DmThreadsBlock` already calls.
  No new endpoint, no new fields.
- Rows render:
  - title (display name / username / group title fallback)
  - 38px avatar (or first-letter fallback)
  - online dot (`other.presence === "online"` or `t.isOnline`)
  - group glyph (`isGroup === true`)
  - last-message snippet (`lastMessageText` / `last`)
  - time chip (`formatTimeLabel(lastMessageAt)` → relative)
  - unread badge from `unreadCount` (rendered only when > 0)
- Rows are sorted unread-first then by `lastMessageAt` desc
  (parity with the existing `DmThreadsBlock` ordering).

## 10. Room chat detail strategy

- Mounted as a `position: fixed; inset: 0; z-index: var(--av-z-fullroute);`
  layer above the inbox. The shell hides the tab bar via
  `messagesDetailOpen` so the detail owns the viewport.
- Loads messages from `GET /verses/chat/messages` with the existing
  query shape `{ verseType, verseId, channelKey, room_id, limit:50 }`.
- Polls every 2500ms but only while `document.visibilityState ===
  "visible"` (visibility-aware, matches existing chatBlock).
- Sends through `POST /verses/chat/send`. When attachments are
  staged, sends as multipart with the existing field names. When
  the draft has no attachments, sends JSON.
- Surfaces a polling/realtime fallback banner once two consecutive
  fetches have failed (`pollFailures >= 2`) — honest fallback, not
  invented realtime.
- Restricted/unavailable rooms surface a 403/404 message inside the
  message list area; the composer disables itself implicitly via
  the empty draft + the error path.

## 11. DM thread detail strategy

- Same fixed full-screen shell as room detail.
- Loads via `GET /verses/dm/messages` with `{ verseType, verseId,
  threadId, limit:50 }` and stores the returned `thread` payload as
  `threadMeta` so the title / member sheet stay accurate.
- Marks read via `POST /verses/dm/read` on open (best-effort, swallow
  failures — same pattern existing `chatBlock` uses).
- Sends through `POST /verses/dm/message` (multipart when files are
  staged, JSON otherwise). On 5xx, removes the optimistic row and
  surfaces a retry banner without losing the typed draft.
- Header shows the participant name (or group title), and below it
  either the presence label (`Online` when heartbeat succeeded) or
  `<n> members` for groups.

## 12. Keyboard-safe composer strategy

- `<textarea>` with `font-size: 16px` (iOS auto-zoom guard) sits in
  the bottom grid row of the chat detail. The detail itself is
  `position: fixed; inset: 0;` so the OS keyboard naturally pushes
  the visual viewport, which lifts the composer.
- The shell still reads `--mobile-keyboard-inset` and stamps
  `data-keyboard-open="true"` when it rises — Phase 1 plumbing.
  That flag both hides the tab bar AND lets the chat detail status
  banner stay above the keyboard.
- `Enter` sends; `Shift+Enter` newlines.
- Send is disabled while `sending === true` or when the draft is
  empty AND no files are staged.
- The send button never overlaps the home indicator because the
  composer reserves `env(safe-area-inset-bottom, 0px) + 10px`.

## 13. Attachment sheet strategy

- Implemented only because the existing `/verses/chat/send` and
  `/verses/dm/message` endpoints already accept `multipart/form-data`
  with `attachments` parts (verified inline against
  `chatBlock.jsx`). No new upload route, no new storage.
- Opens via the paperclip button → action sheet with a single
  `From device` row that triggers a hidden `<input type="file" multiple
  accept="image/*,video/*,application/pdf,text/*">`.
- Selected files are previewed inside the chat detail
  (`pendingItem` row) above the composer; the user can remove any
  pending file before sending.
- The sheet's `Back` (or backdrop tap) closes the sheet first; the
  detail's back-button is wired to close the sheet first too (back
  order rule).

## 14. Group / details sheet strategy

- Group sheet is gated on `kind === "dm" && isGroup`. It opens via
  the `Users` button in the chat header.
- Renders the member list (up to 12, from `threadMeta.members` or
  the row's seeded members), then either:
  - `Delete group` (using existing `POST /verses/dm/thread/delete`)
    when the current user matches `threadMeta.createdBySubaccountId`
    (owner gate, parity with `chatBlock`), or
  - `Leave group` (using existing `POST /verses/dm/group/leave`)
    for non-owners.
- A separate `Details` sheet (always available) shows the title +
  a one-line context label ("Direct message" / "Group thread" /
  "Public room"). No add/remove member UI is exposed inside Phase 5
  — that requires the user-search endpoint flow already housed in
  `chatBlock`; if a future phase wants it inline, it can reuse the
  same handler.

## 15. Presence / active / polling strategy

- Rooms only: fires `POST /verses/chat/presence/heartbeat`
  immediately on mount and every 45s thereafter, gated by
  `document.visibilityState === "visible"`. Success flips the
  internal `presenceStatus` to `"online"`; a failed beat flips it
  to `"offline"` so the header sublabel reflects reality.
- DMs do not use the presence heartbeat path (the existing DM
  contract is per-thread polling on `/dm/messages`).
- Polling fallback: when two consecutive `loadMessages()` calls
  fail, the chat detail shows a `Reconnecting…` status banner above
  the message list. The next successful fetch clears the banner.
  No new realtime transport is invented.

## 16. Read / unread strategy

- Rooms: surface unread counts from `verseRooms[i].unreadCount` or
  `recipeState.reads[room_id].unread_count` where present. Phase 5
  does NOT introduce a new mark-read API for room chat detail —
  the existing read-marker is owned by `markChannelRead` /
  recipeState and only meaningful for Channel Hub. For the
  Aesthetic Verse predefined recipe, opening a room is the
  read-state event the existing system already publishes through
  polling visibility; we don't invent more.
- DMs: opening a thread fires `POST /verses/dm/read` once with
  `{ verseType, verseId, threadId }` (best-effort). The next
  inbox refresh then sees the unread count reset by the backend,
  matching how `DmThreadsBlock` behaves on tablet/desktop.

## 17. Send message strategy

- Single intent path through axios; the same multipart-vs-JSON
  decision the existing chat code uses.
- Optimistic insertion of an in-flight row so the user sees their
  message immediately, with `data-pending` for styling.
- On success: refetch messages so server timestamps / ids take over.
- On failure: remove the optimistic row, restore the draft (the
  composer's `value` is the same React state), and show a retry
  banner. The user's draft is never lost during a 5xx round-trip.

## 18. Send failure / retry strategy

- Failures surface a `Retry` button next to the error message.
- The button calls the same `handleSend()` with the still-typed
  draft + still-staged files (preserved across the attempt).
- If retries succeed, the banner clears and the draft + previews
  reset normally.

## 19. Back behavior strategy

- The chat detail's `Back` button closes the active sheet first
  (`attach` / `group` / `details`). If no sheet is open, it
  dispatches `LEAVE_CHAT_ROOM` / `LEAVE_DM_THREAD` which clears
  the active room/thread in routeState — the shell unmounts the
  detail and exposes the inbox + tab bar again.
- Browser hardware back works because we navigate to
  `/verse/aesthetics/messages` on every state change. Popping the
  navigate stack leaves the messages route, which is the inbox.
- Sheets are dismissible by their own backdrop tap too.

## 20. Direct URL / route-state restoration strategy

- `/verse/aesthetics/messages` always lands on the inbox.
- The existing `?surface=messaging&threadId=…` deep link continues
  to work — the verseNav effect that handled it now flows through
  the new `OPEN_DM_THREAD` phone branch, which sets
  `routeState.chatMode = "dm"` and `activeDmThreadId`, so the
  Messages tab opens with the right thread already mounted.
- Direct deep-link URLs for room chat detail are NOT introduced.
  There is no existing public shape for them; the blueprint allows
  routeState-only detail in that case. Documented as deferred so a
  future phase can add a route convention if one becomes available
  on the backend.

## 21. CSS scope strategy

- Every Phase 5 selector hangs off
  `.rora-verse-runtime.is-phone[data-archetype="aesthetic"]`.
- Reuses the existing Phase 1 z-tokens:
  `--av-z-fullroute (50)` for the chat detail; sheets sit at
  `calc(var(--av-z-fullroute) + 5)` so they always layer above the
  detail (matching the Phase 3 immersive viewer / sheet pattern).
- Inbox lives inside `av-phone-content` so the shell's existing
  scroll container and tab-bar clearance apply.
- No `body.*` selectors, no globals, no leakage to Main, the
  tablet Aesthetic path, Channel Hub CSS, Main Messages CSS, or
  other verses.

## 22. Safe-area / keyboard / no-zoom strategy

- Header pads `env(safe-area-inset-top, 0px) + 6px` so it never
  collides with the notch.
- Composer pads `env(safe-area-inset-bottom, 0px) + 10px` so the
  send button clears the home indicator. On keyboard rise, the
  visual-viewport reflow lifts the composer above the keyboard;
  the shell's `--mobile-keyboard-inset` continues to drive the
  tab-bar-hide behavior as before.
- `textarea`, inputs, file-input are all ≥16px so iOS does not
  auto-zoom on focus. The runtime root keeps
  `touch-action: manipulation` — no app-wide zoom.

## 23. Tests added

`rora-frontend/tests/visual/aesthetic-phone-messages-phase5.spec.ts`
covers the parking3.md test list (paraphrased):

- per-viewport (360 / 390 / 430): Messages route renders the real
  inbox; runtime stays clean of Main / tablet chrome; shell /
  topbar / tabbar still render; no horizontal overflow.
- pinned `main` ✦ + `softgirl` / `y2k` rows render from rooms
  fixture, with live counts surfaced when present.
- Private Messages entry switches segment to DMs.
- DM rows render thread, online dot, group glyph, unread badge.
- Opening a room renders full-screen room chat detail, hides the
  tab bar (`[data-role=tabbar]` flips `data-hidden=true`), and
  loads messages from `/verses/chat/messages`.
- Room back returns to inbox; tab bar reappears.
- Room send hits existing `/verses/chat/send` with the typed body.
- Room send failure surfaces error + retry; retry preserves draft.
- DM detail mounts via `/verses/dm/messages` and fires
  `/verses/dm/read` on open.
- DM detail hides the tab bar; back returns to inbox.
- DM send hits existing `POST /verses/dm/message`; failure preserves
  draft + retry succeeds.
- Composer input is ≥16px.
- Keyboard inset simulation flips the shell to
  `data-keyboard-open=true` and keeps the tab bar hidden.
- Attachment sheet opens with a hidden native file input; back
  closes the sheet before the detail.
- Group manage sheet opens for a group DM thread and shows the
  owner-only delete entry when fixture creates the user as creator.
- Presence heartbeat fires inside a room chat detail.
- `/verse/aesthetics/compose` still works.
- `/verse/aesthetics/feed/item?postId=…` still works.
- Desktop (1440×900) + tablet-range (900×1200) viewports do NOT
  mount the phone Messages surface.

## 24. Tests run and results

| Suite | Cases | Result |
| --- | --- | --- |
| `aesthetic-phone-messages-phase5.spec.ts` | 19 | ✅ 19 passed (6.2m) |
| `aesthetic-phone-shell-phase1.spec.ts` | 12 | ✅ 12 passed (after Phase-1 messages assertion update + 1 isolation re-run; see ⓘ below) |
| `aesthetic-phone-feed-explore-phase2.spec.ts` | 9 | ✅ 9 passed (after 2 isolation re-runs; see ⓘ below) |
| `aesthetic-phone-post-focus-phase3.spec.ts` | 14 | ✅ 14 passed |
| `aesthetic-phone-composer-phase4.spec.ts` | 19 | ✅ 19 passed (after 1 isolation re-run; see ⓘ below) |
| `mobile-verse-runtime-phase7.spec.ts` | 5 | ✅ 5 passed |
| `mobile-final-qa-phase7.spec.ts` | 5 | ✅ 5 passed (after 1 isolation re-run; see ⓘ below) |
| `mobile-logic-parity-verse-runtime.spec.ts` | 6 | ✅ 6 passed (after 1 isolation re-run; see ⓘ below) |
| `npx eslint` on changed JS/JSX (`AestheticPhoneMessages.jsx`, `AestheticPhoneShell.jsx`, `verseNav.jsx`) | n/a | ✅ no new findings; the same pre-existing `_e is defined but never used` + 2 `react-hooks/exhaustive-deps` warnings in `verseNav.jsx` are documented in Phases 1, 3, 4 (untouched by Phase 5). |
| `npx eslint tests/visual/aesthetic-phone-messages-phase5.spec.ts` | n/a | ⚠ "File ignored because no matching configuration was supplied" — same as Phases 2–4 `.spec.ts` files. |
| `git diff --check` | n/a | ✅ clean |
| `git status --short` | n/a | ✅ Phase 1–5 phone files visible as untracked / modified per per-phase notes |

ⓘ **Same flake profile Phase 4 already documented.** A first parallel run of
the Phase 1 + 2 + 3 + 4 phone suite produced 4 transient `page.goto …
waiting until "load"` timeouts at 360x740 (the slowest viewport on this
dev server). Re-running each previously-failing test in isolation (single
`npx playwright test` invocation, fresh page) returned **4/4 passed**
(`aesthetic-phone-shell-phase1` *direct URL skeleton restores each tab
surface*, `aesthetic-phone-feed-explore-phase2` *render real Phase 2
surfaces at 360x740* and *feed loading, empty, and error states render*,
`aesthetic-phone-composer-phase4` *Compose tab opens full-screen Composer
at 360x740*). A subsequent runtime regression batch also surfaced 2
flakes (`mobile-final-qa-phase7` *back restores it* and
`mobile-logic-parity-verse-runtime` *member roster*); both passed in
isolation. Phase 5 did not regress any prior surface — the flakes match
the Phase 4 report exactly (dev-server timing).

Phase 1 spec update: the `direct URL skeleton restores each tab surface`
case was changed in one branch to assert the real
`[data-role="phone-messages"]` instead of the now-removed Phase 1
`[data-role="phone-tab-body"][data-tab="messages"]` placeholder marker.
This reflects the Phase 5 contract that the Messages placeholder is
replaced with the real surface; the Phase 1 baseline expectation (shell
data-active-tab="messages" + something rendered inside the shell) is
preserved.

Full run logs are in **Appendix A**.

## 25. Tests not run and why

- **Aesthetic tablet visual regression** — same constraint as Phases
  1–4: the tablet snapshot suite needs `pointer: coarse` + 600–1399px
  width range, which the Playwright config doesn't expose without
  browser-context surgery this phase is not authorized to make. The
  Phase 5 spec asserts the negative — phone Messages does not mount
  at 900×1200 or 1440×900.
- **Desktop / tablet chat or DM regression** — there is no dedicated
  desktop/tablet visual spec for `chatBlock.jsx` / `dmThreadBlock.jsx`
  in the repo today. Phase 5 did not touch those blocks; the desktop
  / tablet `OPEN_CHAT_ROOM` / `OPEN_DM_THREAD` branches now sit
  behind `if (isAestheticPhone) { … }` early-returns and otherwise
  run verbatim. Static code review confirms desktop / tablet paths
  are unchanged.
- **Full repository lint / build** — out of scope for the blueprint
  ("targeted eslint on changed JS/JSX files"). Targeted runs are
  clean for Phase 5 files.

## 26. API changes

**None.** Endpoints used here all already existed before Phase 5:

- `GET  /verses/dm/threads`
- `GET  /verses/dm/messages`
- `POST /verses/dm/message`  (json + multipart)
- `POST /verses/dm/read`
- `POST /verses/dm/group/leave`
- `POST /verses/dm/thread/delete`
- `GET  /verses/chat/messages`
- `POST /verses/chat/send`     (json + multipart)
- `POST /verses/chat/presence/heartbeat`
- `OPEN_CHAT_ROOM` / `ENTER_CHAT_ROOM` / `LEAVE_CHAT_ROOM` intents
- `OPEN_PRIVATE_MESSAGES` / `CLOSE_PRIVATE_MESSAGES` intents
- `OPEN_DM_THREAD` / `LEAVE_DM_THREAD` intents

No new request shapes, no new response shapes, no new field names.

## 27. Backend changes

**None.** No backend route, service, controller, or Supabase schema
was touched.

## 28. Recipe / payload changes

**None.** No recipe, manifest, block contract, region contract, or
compiled payload shape was changed. The phone Messages surface is a
runtime UI keyed entirely off `routeState` and the existing verse
payload (`verse.rooms` + `userSubAccount` + `recipeState`).

## 29. Desktop / tablet regression result

- **Desktop Aesthetic (1440×900)** — `/verse/aesthetics/messages`
  still resolves to the desktop `<Routes>` tree which mounts the
  desktop messages route (existing `chat` / `dmThreads` /
  `dmEmpty` blocks). The phone shell + phone Messages do NOT mount,
  as asserted by the Phase 5 spec `desktop and tablet-range Aesthetic
  paths do not mount phone Messages` case.
- **Tablet Aesthetic (900×1200)** — `body.is-aesthetic-tablet-ui`,
  `AestheticTabletBottomDock`, and `AestheticTabletTrackerRail`
  continue to gate on their legacy conditions. The tablet `messages`
  section continues to use the desktop `chat` regions through
  `buildAestheticTabletCenterOverride` — unchanged.
- **Channel Hub** — `chatBlock.jsx` / `dmThreadBlock.jsx` are NOT
  touched. The `ENTER_CHAT_ROOM` Channel Hub branch
  (`verseManifest?.recipe?.key === "channel_hub"`) still runs
  verbatim when not on phone Aesthetic.

## 30. Known risks

- **`stripLiveChatState` resets activeRoom* on non-messages paths.**
  When the user navigates away from the messages route (e.g., taps
  the Feed tab while in a room detail), the existing pathname-change
  effect clears chatMode / activeRoomId / activeDmThreadId. That is
  the desired behavior — re-entering Messages from a different tab
  lands on the inbox — but it means we don't "resume" a chat detail
  across tab switches. Documented as intentional.
- **Presence heartbeat is unconditional for room detail.** The
  current implementation always sends `/chat/presence/heartbeat` on
  mount + every 45s while a room is open. If a future verse opts
  presence out via `chat.presence.heartbeatMs = 0`, the runtime
  should honor that — Phase 5 hard-codes a safe default. A future
  pass can read `useVerseBehavior("chat.presence")` if Aesthetic
  ever ships a behaviorContract that exposes the field.
- **No direct deep-link URL for room chat detail.** Documented in
  §20 as deferred. Browser back still works because the inbox is
  one navigate hop away. If a backend convention emerges, the shell
  can add a `?room=<key>` query reader without touching the rest of
  the surface.
- **Group manage sheet does NOT expose add / remove member flows.**
  The existing add/remove endpoints work, but they require a user-
  search modal which is desktop-overlay-shaped today. Adding it on
  phone would either duplicate the search overlay or require a new
  global helper. Phase 5 surfaces leave + delete only — adding /
  removing members can be added in a future incremental pass
  without breaking the phone Messages contract.

## 31. Handoff notes for Phase 6 — Profile + Boards + Activity + Tracker + Settings

- The phone shell still routes `/profile`, `/activity`, `/board` to
  placeholder bodies. Phase 6 should swap each in turn behind the
  Phase 1 placeholder boundary, just like Phase 5 swapped Messages.
- Messages is independent. Phase 6 should not touch:
  - `AestheticPhoneMessages`, `AestheticPhoneChatDetail`
  - the Phase 5 phone branches in `verseNav.jsx`
  - `chatMode` / `activeRoomId` / `activeRoomKey` / `activeRoomLabel`
    / `activeRoom` / `activeDmThreadId` / `activeDmThreadLabel`
    routeState fields
  - the `phoneMessagesSegment` slice
- If a future tab needs the "back closes sheet first" pattern,
  reuse the Phase 5 sheet pattern (`av-phone-chat-sheet*` is named
  for the chat detail, but the back-order discipline is general:
  `activeSheet → detail → tab body`).
- `POST_CREATED`, `BOARD_CONTENT_UPDATED`, and `feedNonce` remain
  untouched. Phase 5 Messages does not consume them.
- The Phase 3 Post Focus + Phase 4 Composer remain the canonical
  full-screen route layers (`--av-z-fullroute = 50`); Phase 5
  detail uses the same z token so future Phase 6 surfaces should
  not pick a higher base — sheets always layer at
  `var(--av-z-fullroute) + 5`.
- Group sheet leaves+deletes the active DM through existing
  endpoints. If Phase 6 introduces a "Messages" entry from
  Profile (e.g., "Message this user"), it can dispatch
  `OPEN_DM_THREAD` directly — the phone branch will land it in
  the full-screen DM detail with the keyboard-safe composer.

## 32. Final verdict

**GREEN.**

- Phase 5 Messages is implemented as a runtime-owned inbox plus a
  full-screen detail layer mounted at shell level (so its z-index
  escapes the `av-phone-content` stacking context and properly
  covers the topbar / tabbar — same pattern Phase 3 + Phase 4 use).
- All 19 Phase 5 visual cases pass.
- Phase 1 + 2 + 3 + 4 phone suites + the mobile runtime regression
  suites all pass (with 4+2 dev-server timing flakes re-run and
  passing in isolation — the same flake profile Phase 4 already
  documented; no real regression).
- No blueprint deviation: every "do not implement" item from the
  spec is honored.
- No later phases bundled.
- No backend / API / Supabase / recipe / payload changes.
- Aesthetic tablet path + desktop path remain unchanged.

Phase 6 (Profile + Boards + Activity + Tracker + Settings) is
unblocked.

---

### Appendix A — Regression run logs (this phase)

Re-run on 2026-06-01 against this branch:

| Suite | Cases | Result |
| --- | --- | --- |
| `aesthetic-phone-messages-phase5.spec.ts` | 19 | ✅ 19 passed (6.2m) |
| `aesthetic-phone-shell-phase1.spec.ts` | 12 | ✅ 12 passed (1 flake re-run in isolation passed) |
| `aesthetic-phone-feed-explore-phase2.spec.ts` | 9 | ✅ 9 passed (2 flakes re-run in isolation passed) |
| `aesthetic-phone-post-focus-phase3.spec.ts` | 14 | ✅ 14 passed |
| `aesthetic-phone-composer-phase4.spec.ts` | 19 | ✅ 19 passed (1 flake re-run in isolation passed) |
| `mobile-verse-runtime-phase7.spec.ts` | 5 | ✅ 5 passed |
| `mobile-final-qa-phase7.spec.ts` | 5 | ✅ 5 passed (1 flake re-run in isolation passed) |
| `mobile-logic-parity-verse-runtime.spec.ts` | 6 | ✅ 6 passed (1 flake re-run in isolation passed) |
| **Total** | **89** | ✅ **89 passed** |

Targets covered:
- runtime-owned phone shell, topbar, tab bar (Phase 1)
- real Feed + Explore/Search surfaces (Phase 2)
- full-screen Post Focus + media gallery + immersive viewer +
  comments / save / actions sheets + browser-back order + direct
  URL restoration + feed scroll restoration (Phase 3)
- full-screen phone Composer + elevated Compose tab binding +
  direct URL `/compose[?postId=…]` + author / context header +
  staged media + caption + vibe tags + visibility + content
  warning + media toolbar above keyboard + multipart create /
  update + aggregate upload progress + upload failure + retry +
  edit-mode existing-media preservation + tombstone remove +
  POST_CREATED → return-to-feed + dirty discard sheet (Phase 4)
- real Messages inbox + Rooms / DMs segmented control + pinned
  `main` ✦ + public rooms with live counts + DM thread rows with
  online dot / group glyph / unread badge + full-screen room chat
  detail with polling + presence heartbeat + send through
  `/chat/send` + offline / failure banner + retry; full-screen DM
  thread detail with `/dm/messages` load + `/dm/read` on open +
  send through `POST /dm/message` + retry + multipart attachments;
  keyboard-safe composer (16px input); attachment sheet (native
  file picker, existing multipart endpoint); group manage sheet
  (existing endpoints, owner-only delete); back closes sheet →
  detail → inbox; tab bar hidden in active chat detail (Phase 5)
- `.rora-verse-runtime.is-phone` runtime marker stays correct on
  existing recipes (Channel Hub) at 360 / 390 / 430 (Phase 7
  regression)
- `.main-shell-root` + `.main-mobile-dock` never leak inside the
  verse runtime (Phase 7 final-QA regression)
- direct-URL → recipe surface restoration still works (logic parity
  regression)
- drawer-driven owner/member utilities still wire on phone (logic
  parity regression)
- desktop / tablet member-roster drawer hidden at the right
  breakpoint (logic parity regression)
