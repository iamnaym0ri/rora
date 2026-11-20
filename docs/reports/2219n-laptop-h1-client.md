# Release 2.2.19n, laptop helper h1: the Messages count and the conversation ⋮ (20 Nov 2026)

**Owner, 20 Nov** (`rora-coordinator\sweep\owner-message-2026-11-20.md`; IDs from `2219n-task-list.md`):
- "whenver a user recieves a new message, the message button should also show that red circle on its top right like the inbox with the total number of messages the user has from all his friends, it caps at 99 where any more just says +99."
- "the info button at the top, i want u to move it to the furthest right and then turn it into a vertical elipsis button … a small fixed overlay near the button … Close Dm, Block , Mute , report. Each of them prepended with the appropriate icon … a central one will open to show either a confirmation or the neccesary form. If its Close Dm … THe tilt will be Close Dms With @username where the username will be on another line … an x button. or u can tap out of it … Block @username and then list of things of what happens if u block them , what they will see , and what the user will see … mute … 5 sensible option plus a until i unmute option … report … the report form … as a central overly … if any of these option get completed by the user they overlay will close and an internal toast will fire showing that they did X … make sure the actually WORK … IF a user is muted, any incoming message wont be alerted to the user … a mute notifcations icon next to their display name in the dm list".

**Branch:** `laptop/2219n-h1` (worktree `C:\rw\2219n-h1`), on `fe7059e13`. Local commits only, not pushed (hashes in the summary message). Client only: no migration, no server change, no environment variable, no deploy, no legal wording change.

## Status

| ID | Item | Status |
|---|---|---|
| N6 | Messages button: red count at its top right, "+99" beyond 99 | **Fixed (client)**. It counts messages once the server sends `messageCount` (brief S5) and conversations until then. |
| N16 | Header ⋮ furthest right; a small menu beside it with Close DM, Block, Mute, Report, each with an icon | **Fixed** |
| N17 | Close DM: centred "Close DMs With" / "@username", what happens, Close DM, X, tap outside | **Fixed** |
| N18 | Block: the same layout, what they see and what you see, then Block. It must work. | **Fixed**. It sends the real `POST /settings/blocks`; the DM then says why it can't send. |
| N19 | Mute: centred picker, five lengths plus "Until I unmute"; no alerts; a muted icon in the DM list | **Fixed (client)**. The request waits for the server's route (S4). Until it is live, the app says "Mute isn't available yet" and changes nothing. |
| N20 | Report: the existing form, centred. It must work. | **Fixed**. The ⋮ opens the existing form, which was already centred, with its request and its own "Report sent" toast. |
| N21 | Each action, once done, closes its overlay and shows a Rora toast; dark and clean, like Instagram | **Fixed** |

Nothing here was checked on a phone; there was no device in this run. The look needs the A16 / iPhone pass. The browser checks and screenshots are below.

## N6. The Messages button's count
- **Before:** `MainShell` already rendered `<UnreadBadge className="main-dock-badge">` on the dock's Messages button. On phones, `@media (max-width:760px) .main-dock-btn span { display:none }` (main.css) hid it, and it read "99+".
- **Now, on phones:** a 17px circle in Rora's accent (`--mobile-accent`, #ff4f73), with white 0.56rem bold digits and a 2px dark ring, like the inbox badge.
  - It is centred on the icon's top-right corner. A wide "+99" therefore spreads both ways instead of covering the icon. On the active button it sits on the circle's top-right edge.
  - Rule: `unread-badges.css`, `.main-shell-root.is-phone .main-dock-btn > .main-unread-count.main-dock-badge`. It outranks the hiding rule.
- **Cap:** above 99 the button reads "+99" (`UnreadBadge` gained an `overflow` prop; the rails keep "99+"). The accessible label keeps the exact number ("Messages, 150 unread"). It is hidden at 0.
- **Count:** `messagesBadgeCount()` (`lib/conversationActions.js`) uses the summary's `messageCount` when it is a valid number, else `total` (unread conversations, as before).
  - `mergeUnread` (`lib/unreadCounts.js`) now carries `messageCount`. It is null when the server sends none, so the fallback applies.
  - A summary measured with a rail down, a bad date or a bad count keeps the last good count. A 401/403 clears it, as before.
- **Refresh:** unchanged. The store re-reads `GET /rora/main/messages/unread-summary` every 90 s and on realtime signals, focus, resume and "messages read".

## N16. The ⋮ menu (phones)
- **The button:** the half sheet's info button is gone. The ⋮ (`EllipsisVertical`) is now the header's last control, after the call pill, at the pill's height (44px; 32px in a Look Into chat). It keeps the header's round control style.
- **The menu** (`components/ConversationActions.jsx` `ConversationOptionsMenu`) is a pure-black, fixed menu portalled to `<body>`, 8px below the ⋮ and right-aligned with it. Each item has an icon:
  - Close DM (`MessageCircleX`);
  - Block (`Ban`, red);
  - Mute (`BellOff`);
  - Report (`Flag`, red).
- **Its three phone problems from the desktop menu are fixed:**
  - Android Back closes it (`useDismissLayer`).
  - A scroll in the chat (an arriving message) no longer closes it. A viewport resize (keyboard, rotation) moves it with its button.
  - It is placed by its measured size, not an assumed 280px.
- **Dismissing:** a tap anywhere else closes it on a transparent layer, so the tap never reaches what is underneath (a call button, a message). Escape and Back close it too, and focus returns to the ⋮.
- **Keyboard:** the arrow keys, Home and End move between items. Tab closes it.
- **Motion:** it zooms in from the top right in 0.16 s, and only fades with reduced motion.
- **States:**
  - Block reads **Unblock** while the viewer's block stands.
  - Mute reads **Unmute** with "Muted until 9:30 PM" (today), "Muted until Sat 2:00 AM" (this week), "Muted until Nov 27", or "Muted until you unmute".
  - With no one to block or report (an account that is gone), only Close DM and Mute remain.
- **Groups and Look Into** (assumption, as briefed):
  - A group's ⋮ offers **Group details** (the existing group sheet) and **Mute/Unmute**.
  - A Look Into chat's ⋮ offers **Enter Verse** ("Coming soon", disabled, for a coming-soon Verse). Its threads are Verse threads, and the S4 mute route is for Main threads, so it offers no Mute. With nothing to offer, there is no ⋮.
- **Wider screens:** the existing `ConversationMenu` stays. It gains the same Mute / Unmute, so a mute set on a phone can be lifted on a tablet or computer. Its Close DM and Block flows are unchanged.

## N17–N21. The centred dialogs
**One small dialog** (`main/components/CenteredActionDialog.jsx` and `centeredActionDialog.css`) is centred on phones too:
- pure black (#0b0b0d), a 1px subtle border and a 24px radius;
- Main's reading face, with the @username in Main's name face (`--main-font-name`);
- a lucide icon per line, and an X at the top right.

**It follows the modal contract:**
- A tap that starts and ends outside closes it; a drag out of the card does not. Escape and Android Back close it too.
- None of these closes it while its request is in flight.
- `aria-modal`; focus moves to the X, never to the destructive button; the app behind is inert; Tab stays inside.
- Focus returns to the ⋮.
- It fades instead of zooming with reduced motion, including the Verse's own setting.
- It sits below Rora's toast pill, so a failure raised while it stays open shows above it.

**The four dialogs:**
- **Close DM (N17):** "Close DMs With" / "@username", then four lines:
  - it leaves your messages, and they keep the chat and aren't told;
  - a message from them brings it back with its history;
  - Talk To on their profile reopens it;
  - if they close it too, it is deleted for both.

  Then a red **Close DM** button, which calls `POST /threads/:id/close` as before. Toast: "You closed your DMs with @username" (on a purge, "… It's deleted for both of you."). The phone returns to the list.
- **Block (N18):** "Block" / "@username", in three short groups:
  - *What happens:* no messages either way; the friendship ends (unblocking won't restore it); no notifications.
  - *What they'll see:* your profile as unavailable, you gone from their search; no notice.
  - *What you'll see:* this chat and its history, but no sending; their profile as unavailable and them gone from your search; unblock any time, here or in Settings.

  Then a red **Block** button. Each line matches the server code: `blockService.addBlock` (bidirectional `isBlocked`, friendship rows deleted both ways, `identityService` 404 and search filter both ways).
  - It lives in the moderation provider (`moderation/BlockConfirmDialog.jsx`, `openBlock(target, { confirm: true })`), so a parent's time limit still leaves it usable, as for the existing block and report modals.
  - It reads `GET /settings/blocks/relation/:id` on open. While the viewer's block stands it becomes **Unblock** (`DELETE /settings/blocks/:id?kind=block`) with its own four lines; it never re-blocks.
  - Toast: "You blocked @username" / "You unblocked @username".
  - The DM stays open with its history. Its composer gives way to a quiet notice:
    - "You blocked @username. Unblock in Settings to message.";
    - or, when they blocked you, "You can't message this account."

    Before, the composer stayed enabled and every send ended "Not sent · Refused". The relation is read when a DM opens and after each block (`MessagesSection`, `blockedComposerNotice`). A restriction still lets you write.
- **Mute (N19):** "Mute" / "@username" (a group: its name), "You won't be alerted to their new messages. They aren't told.", then one tap on a length mutes for it:
  - 15 minutes, 1 hour, 8 hours, 24 hours, 7 days;
  - Until I unmute.

  It sends `POST /rora/main/messages/threads/:id/mute { duration: '15m'|'1h'|'8h'|'1d'|'1w'|'forever' }`, and the tapped row spins.
  - On success the thread's `mutedUntil` is set from the answer. It is estimated from the length if the answer has none.
  - Toast: "You muted @username for 8 hours" / "… until you unmute".
  - Unmute is one tap in the menu (`DELETE …/mute`). Toast: "You unmuted @username".
  - A 404 or 501 (route not deployed yet) closes the picker and says "Mute isn't available yet". Nothing changes.
  - While muted:
    - the in-app DM island skips the thread (`mainDmNotice`), until the mute ends;
    - the DM list shows a crossed-out bell (`BellOff`, 14px, muted grey) right after the name, before a group's member count;
    - the row keeps its "N new messages".
  - Push notifications and the badge totals are the server's (S4).
- **Report (N20):** the ⋮ opens the existing `ReportUserModal` through `openReport`, with the same `user_profile` subject. It was already centred on phones (`.rora-report-overlay`). Its own toast says "Report sent" / "Already reported", so no second toast was added. The file is untouched (it is legally bound).
- **Toasts (N21):** `confirmRora` (the Rora island pill) on success. Failures use `failRora`, and the dialog stays open to retry.

## Files
- **New:**
  - `rora-frontend/src/main/messages/lib/conversationActions.js`: menu items, mute and badge logic, the dialogs' words, the requests.
  - `rora-frontend/src/main/messages/components/ConversationActions.jsx` and `conversationActions.css`: the ⋮ menu, Close DM and Mute dialogs, the muted bell and the blocked notice.
  - `rora-frontend/src/main/components/CenteredActionDialog.jsx` and `centeredActionDialog.css`.
  - `rora-frontend/src/main/moderation/BlockConfirmDialog.jsx`.
  - `rora-frontend/src/platform/conversationActions2219n.test.mjs`.
- **Changed:**
  - `MessagesSection.jsx`: the ⋮, the dialogs, block relation and composer notice, mute calls. The half sheet and its 210 ms nested-sheet timer are removed.
  - `ConversationMenu.jsx`: Mute/Unmute on wider screens.
  - `ThreadList.jsx`: muted bell.
  - `notifications/mainDmIsland.js`: muted threads don't ring.
  - `lib/unreadCounts.js` and `components/UnreadBadge.jsx` / `unread-badges.css`: `messageCount`, "+99", the phone badge.
  - `moderation/UserModerationProvider.jsx`: `openBlock(target, { confirm })`.
  - `MainShell.jsx`: the count source and "+99".
  - `tests/visual/mobile-messages-phase3.spec.ts`: the menu and dialogs; also stale expectations from earlier releases, see Tests.
  - `tests/unreadCounts.test.mjs`: the shapes gain `messageCount: null`.
- **Legal:** `MainShell.jsx` is bound and was re-recorded in `shared/legal/release.json` with the rebind script: "357 bound files checked, 0 problem(s)". No other bound file changed.
- **Not run:** `phone:freeze-record` (the coordinator records the freeze for the release).
- **Left in main.css:** the old sheet's rules (`.main-messages-conversation-sheet`, `.main-messages-mobile-detail-sheet/-actions/-enter`) are now unused. I left them to keep this diff off main.css; they can go in a cleanup.

## Tests
- **`npm run test:mobile`:** 830 tests, **826 passed, 0 failed, 4 skipped**.
  - That includes the 24 new tests in `src/platform/conversationActions2219n.test.mjs`: badge cap and count source, `messageCount` merging, mute durations, labels, `isMuted`, "Muted until …", toasts, the mute and unmute requests, 404/501, island suppression, menu items per thread kind, and the rendered menu, Close DM, Mute and Block dialogs.
  - My run on the base commit had 806 tests: 801 passed, 1 timing-flaky failure, 4 skipped.
  - `stageTransport.test.mjs` "verse_room progressing upload…" is timing-flaky under the parallel run, on the base commit too. It passed 3/3 alone and in the final run.
- **Unit tests outside `test:mobile`:** `tests/unreadCounts.test.mjs` and `tests/unit/mainDmIsland.test.mjs` pass 45/45, with their shapes updated for `messageCount`.
- **`tests/visual/mobile-messages-phase3.spec.ts`** (Playwright, private port 4191): **16 of 20 pass**. Every test of this work passes:
  - "the conversation ⋮ opens a small menu beside itself, and its dialogs sit in the centre": position, items, tap outside without click-through, no close on scroll, Escape and focus return, each dialog centred;
  - "the conversation menu's Block, Mute and Close DM really act, then say so": request bodies, toasts, the blocked notice, Unblock, Unmute, back to the list;
  - "a mute the server cannot take yet says so and changes nothing";
  - "a muted conversation shows a muted bell right after the name";
  - "the Messages button counts unread messages, red at its top right, +99 beyond 99";
  - the Look Into (⋮ after Enter Verse) and group (Group details, Mute) tests.
- **The 4 failures predate this work.** On the base commit `fe7059e1` the original spec failed 8 of 15, measured from an export of that commit.
  - I updated their stale expectations to the owner-approved current behaviour, each with its source: the rail tab's red count (d89bcb63f), the 56px list picture (cf1939eb6), the app's 44px chat picture, the create-group sheet's 60% / 90% heights (d89bcb63f), and sheet handles that follow pointer events (useSheetHandle). That turned 4 of them green, among them the group-sheet swipe.
  - Two still fail further in, on things outside this brief:
    - "reply preview and gif sheet": the GIF picker is now a bottom sheet, not `.main-gif-modal`;
    - "create group … half sheet" ×3: the keyboard check sets `--mobile-keyboard-inset`, which the sheet no longer reads.

    Both need their owners' current design and are left as **pre-existing**.
- **`tests/visual/large-display-scaling.spec.ts` "4K messages: the conversation menu…":** passes, with the wider-screen menu's new Mute item.
- **ESLint:** 0 errors, 0 warnings on every changed source file.
- **`npx vite build`:** OK.
- **Legal rebind:** "357 bound files checked, 0 problem(s)".
- **Looked at, not only asserted:** screenshots of the menu, the Close DM, Block, Mute and Report dialogs at 360×740 and 390×844, the muted row, and the badge (3× density). Block fits without scrolling at 360×740 (card 643px).

## For the laptop: server fields this relies on (please confirm against `docs/contracts/2219n-client-contract.md` when it lands)
1. **Mute routes (S4).** `POST /rora/main/messages/threads/:id/mute { duration }` returns `{ ok, mutedUntil }`, and `DELETE` the same path returns `{ ok, mutedUntil: null }`.
   - Durations: `15m`, `1h`, `8h`, `1d`, `1w`, `forever`.
   - `ok: false` is treated as a failure. 404/501 reads as "not deployed".
2. **`mutedUntil` on every thread** in `GET /threads`, one thread and realtime updates: `null | ISO | 'forever'`.
   - The column's `'infinity'` is accepted too, and an ended mute reads as not muted.
   - All reads go through `readMutedUntil()`, which also accepts `muted_until`, so a rename is a one-line change.
3. **`messageCount` in `GET /messages/unread-summary` (S5):** unread messages, closed and muted left out. While it is absent, the button shows unread conversations (`total`), as before.
4. **Block relation:** `GET /settings/blocks/relation/:id` → `{ relation, blocked, blockedByTarget }`. This exists today (`blockService.getRelation`), unchanged.
5. **Close (`purged`), block, unblock and report routes:** unchanged and existing.

## Notes
- **The toast pill twice.** On a phone-width website the Rora toast pill is drawn twice, one exactly over the other. The website's `<Toaster>` and the web-phone `AppNoticeHost` both render `RoraConfirmation`, which portals out of the hidden toaster. This was already so before this work; it is invisible but would be announced twice. The app has only `AppNoticeHost`. The spec reads the pill by its words for that reason.
- **The desktop toast.** The wider screens' Close DM now uses the same toasts ("You closed your DMs with @username"). Before, it used react-hot-toast's "Conversation closed."
