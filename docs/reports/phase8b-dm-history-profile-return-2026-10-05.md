# DM history after a profile round trip (Phase 8B, Main closure)

Branch `helper/dm-history` (base `android/phase8b-device-testing` @ 32b75fb0). Fix commit `ac14f0e0`.
Shared web code: the same change runs on Android, iPhone and the website.

## Defect

In a DM, 40 messages load, then "Load older" brings 80 (or 120). With the view parked at scrollTop 500, the header name opens the participant's profile. "Back from profile" brought the conversation back with only the newest 40 messages, at scrollTop 0. The lead reproduced it on Android: conversation 2, 80 rows went back to 40, and scrollTop 500 went to 0. With one page loaded, the position was kept exactly (698 → 698). Reconnect (background and return) was fine.

## Root cause (file:line at 32b75fb0)

1. **The profile is a separate route, so Messages unmounts.** `/profile/:username` sits outside the App shell that holds `/main/messages` (`src/main.jsx:115` vs `:126-133`). All component state is lost; only module memory survives.
2. **The memory kept only the newest 40 rows and no paging.** See `MessagesSection.jsx:146` (`CONVERSATION_MEMORY_MESSAGES = 40`) and `:163` (`messages.slice(-40)`). Nothing about "Load older" was kept: no `hasMore` or `nextBefore`, and no since cursor.
3. **The opening load on remount was one page, and it replaced the list.** `loadedThreadRef` is empty on a fresh mount, so `reread` is false and the limit is 40 (`:853-854`). The opening effect also reset the older cursor (`:1268-1269`), and the full merge kept nothing older (`:888-905`).
4. **The position was restored as a distance from the bottom.** That distance was measured on the 80/120-row list (`:678`) and applied to a 40-row list (`hooks/useMessageScroll.js:53`). The result is negative, so it clamps to scrollTop 0. With one page loaded both lists match, which explains 698 → 698.
5. **Related: rows added above the reader could scroll them to the bottom.** At `useMessageScroll.js:86`, when the newest message is the viewer's own, any growth of the list scrolled to the bottom. That includes the restore render and "Load older".

## Fix (commit ac14f0e0)

- **New module `src/main/messages/lib/conversationMemory.js`.**
  - The conversation open last is remembered whole: server rows, the server's pagination answer, and the since cursor.
  - Every other conversation keeps only its newest page and no paging. Reopening it is a normal opening load, and no cursor is ever constructed.
  - At most 12 conversations are kept, and only server rows: a send in flight stays with its own durable journal.
  - The memory is scoped to one account and is forgotten on every session reset (`nativeSessionBoundary.onReset`), which covers logout, account change, session end and restriction.
- **`MessagesSection.jsx`, restoring a conversation that comes back whole.** Before the first paint, it restores the rows, the `pagination` state, the older cursor (`olderCursorAfter`) and the since cursor, and marks the conversation as held (`loadedThreadRef`). Its quiet load is then the existing covering reread (c05bb6c8 / `threadPaging.js`):
  - It asks for as many rows as are shown, up to 200.
  - It is authoritative for edits and unsends made while away.
  - It keeps rows older than its answer, together with their cursor.
  - Read credit still waits for that load to land.
- **The opening effect.** It keeps the older cursor of a conversation that `messages` still holds. It no longer shows "Loading" for a conversation already on screen.
- **New module `src/main/messages/lib/readingAnchor.js`, used by `useMessageScroll`.**
  - The return snapshot records `scrollAnchor`: the first message in view and the offset of its top.
  - Main rows carry `data-message-id`, on server rows only.
  - On return, that message goes back where it sat and is held there while pictures settle.
  - `fromBottom` remains the fallback, and it still decides "was at the bottom".
- **Scroll after list growth.** A growth only scrolls down for the viewer's own message when the newest message itself changed. "Load older" and a restored list no longer pull the reader down.

## Status

| Item | Status |
|---|---|
| Profile round trip from the header name, or from a row's avatar or name (`openProfileFromConversation`): all pages, "Load older" with the server's cursor, reading position, no Loading | **Fixed**. Browser-verified; device check pending (recipe below) |
| Messages that arrive while the profile is open | **Fixed**. They join below and the reader does not move |
| Reconnect / background and return | Unchanged (was already fine). The since cursor is restored, so polls and resyncs keep using `since=<created_at>\|<id>` |
| Attachment viewer (image) | **Not on this path.** It is an overlay inside Messages (`imageViewer`), so the list stays mounted and the position is untouched. File links open in a new tab or the browser, which is the reconnect path |
| Shared Main post → the owner's profile → Back (`deepLinkToMainPost`) | **Partially fixed.** The pages stay in memory. No return snapshot is recorded, so the conversation is not reselected (on the phone, the return can land on the list) and the position is not recorded. Follow-up: pass a `returnTo` built like `openProfileFromConversation`'s snapshot |
| Shared Verse post or board → `/verse/...` → system Back | **Partially fixed**, for the same reason: no snapshot in history state. Same follow-up: write the snapshot to the current entry before `navigate` |
| Shared Verse card → `/main/:slug/preview` → its Back | **Deferred.** No `versePreviewOrigin` is passed, so the preview's Back goes to `/main/verses`, never to the conversation (`resolveVersePreviewReturn`) |
| Old `messageThreadReturn` left in history state | **Audit note, not changed.** If a profile is opened from the list after the conversation was closed, the old snapshot reopens that conversation. This is existing behaviour |

## Design note: covering reread instead of a since-only refresh

The brief suggested refreshing with the since-cursor flow. The restore uses the existing covering reread instead, for three reasons:

- A since load alone does not show edits or unsends made while the profile was open.
- A since load does not set `loadedThreadKey`, so new messages would not be credited as read.
- That reread is the path c05bb6c8 made safe for loaded history.

The since cursor is still restored, so the poll and the resync since loads continue from the newest message, as on reconnect. The cost is one request with `limit` = rows shown (at most 200). To switch to since-only, the opening effect would issue `loadThread(id, { since })` for a held conversation, and `loadedThreadKey` would also have to be set there.

## Verification

| Check | Result |
|---|---|
| `src/main/contracts/conversationReturn.test.mjs` (runs under test:account-state) | **18/18 pass.** Covers: memory retention of every page and both cursors, including a legacy timestamp cursor kept opaque; demotion of other conversations; server rows only, with intentional duplicates kept; account isolation; session reset; the 12-conversation bound; the reread after return keeping every page; anchor selection and math; a fake-layout model of the defect (old distance restore clamps to 0, the anchor restores 500 exactly, including with messages that arrived meanwhile); wiring. The 4 wiring tests fail on the old component and hook |
| `tests/visual/messages-profile-return-history.spec.ts` (Playwright, phone 390×844, 200-message thread answering in the server's shape) | **3/3 pass on the fix**: newest message theirs, newest message mine, 3 arrivals while away. Checked: 120 rows, same first id, same anchor and offset, scrollTop 500 ±1, "Load older" offered, no Loading, refresh `limit=120`, then "Load older" sends `before=` the server's cursor. **On the old code, 3/3 fail**: 40 rows, first id from the newest page, scrollTop 500 → 0, refresh `limit=40` |
| `npm run -s test:account-state` | 168/168 pass (baseline 150 + 18) |
| `npm run -s test:mobile` | 155 pass, 1 skipped (baseline unchanged) |
| ESLint on changed files | Clean |
| `npx vite build` (scratch outDir) | OK |

The Playwright run used its own Vite server on port 4317, with its cache in the helper's scratch space (`node_modules` is a junction into the lead's checkout). No phone was used.

## Risks

- **Memory size.** The open conversation is held whole: the same row objects already in React state, bounded by what the reader loaded. The others are trimmed to 40 rows.
- **iOS scroll anchoring.** iOS WebKit has no CSS scroll anchoring. Once the 2 s settle window has passed, content that changes above the anchor (for example an unsend) can still shift the view, as any doorbell reread could before.
- **Own message from another device.** If the viewer's own message, sent from another device, arrives while they read older messages, it still scrolls down (unchanged behaviour).
- **Not device-verified.** Not yet checked on a phone; the recipe is below.

## Device recipe (Android over Chrome DevTools: chrome://inspect → the WebView → Console)

The steps assume the lead's case: conversation 2, 80 rows after one "Load older".

1. Open the conversation and tap "Load older messages" once (80 rows) or twice (120). Then park the view:
   `document.querySelector('.main-chat-body').scrollTop = 500`
2. Read the view (run again after step 5):
   ```js
   (() => { const s = document.querySelector('.main-chat-body'); const top = s.getBoundingClientRect().top; const ids = [...s.querySelectorAll('[data-message-id]')]; const v = ids.find(n => n.getBoundingClientRect().bottom > top); return JSON.stringify({ rows: s.querySelectorAll('.main-chat-row').length, firstId: ids[0]?.dataset.messageId, scrollTop: Math.round(s.scrollTop), anchorId: v?.dataset.messageId, anchorOffset: v && Math.round(v.getBoundingClientRect().top - top), loadOlder: [...s.querySelectorAll('button')].some(b => /Load older/.test(b.textContent)) }); })()
   ```
3. Watch for a Loading flash:
   `window.__loadingSeen = false; new MutationObserver(() => { if (document.querySelector('.main-chat-body .main-empty-state')) window.__loadingSeen = true; }).observe(document.body, { subtree: true, childList: true })`
4. Open the profile from the header name, then check the path:
   `document.querySelector('.main-chat-head-profile-link').click()`
   `location.pathname` should return `/profile/<username>` (for example `/profile/iamnaym0ri`).
5. Go back:
   `[...document.querySelectorAll('button[aria-label="Back from profile"]')].find(b => b.offsetParent !== null).click()`
   Wait about 3 s, then run step 2 again and check `window.__loadingSeen`.

**Expected after step 5:**
- `rows`, `firstId` and `anchorId` are the same as in step 2. `rows` is 80, not 40.
- `anchorOffset` is within ±1 and `scrollTop` is 500 (±1 unless something changed above the anchor).
- `loadOlder` is true while older history remains, and `window.__loadingSeen` is false.
- In the Network tab, the first `GET …/messages/threads/<id>` after Back has `limit=80` (or 120) and no `before`/`since`. Later polls or resyncs use `since=<created_at>|<id>`.
- Tapping "Load older messages" adds 40 rows. Its request has `before=` set to the server's cursor for the oldest loaded message.

**Optional checks:**
- Repeat with the newest message sent by you: the view must not jump to the bottom.
- Repeat with the peer sending a message while the profile is open: the message appears at the bottom and the reader does not move.
