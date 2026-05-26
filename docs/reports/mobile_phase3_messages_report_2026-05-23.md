# Rora Mobile UI Phase 3 Messages Implementation Report

Date: 2026-05-23
Scope: Phase 3 from `docs/parking3.md`
Primary route: `/main/messages` on phone viewports only

## 1. Summary

Phase 3 turns `/main/messages` into a phone-native, stack-based messaging
experience on top of the Phase 1 shell primitives and the Phase 2 route-scoping
pattern. Below 600px the desktop 3-column messages layout (thread rail + active
conversation + meta panel) is reorganised into a stack:

1. **Thread list screen** — one-column DM / Look Into list.
2. **Active thread screen** — full-screen conversation with a sticky header
   (back + name + call/details) and a keyboard-safe composer pinned above the
   dock/keyboard.
3. **Details bottom sheet** — the desktop meta panel surfaced through the Phase 1
   `MobileBottomSheet`.

All behavior is driven from the existing `MessagesSection` state/data/actions.
No backend files were touched, no new API calls were added, and all phone CSS is
scoped behind `@media (max-width: 599.98px)` + `.main-shell-root.is-phone`.

## 2. What Phase 3 adds on top of Phase 1 and Phase 2

- Phase 1 gave: phone shell, mobile topbar/dock, overlay primitives, safe-area +
  keyboard-inset infrastructure (`--mobile-keyboard-inset`, `--mobile-dock-height`,
  `--mobile-safe-bottom`, etc.).
- Phase 2 gave: phone-only section markers, route-specific phone CSS scoping, the
  bottom-sheet pattern, and route-specific Playwright specs.
- Phase 3 adds: a phone messages root mode (`.is-phone-messages`), a phone stack
  navigation model (`data-phone-view="list" | "thread"`), a full-screen active
  thread surface, a keyboard/dock-safe composer, reply preview safety, a GIF
  picker bottom sheet, a thread details bottom sheet, shared-card width safety,
  Look Into stack support, and overlay z-index hardening for the call/GIF/shared
  overlays. Plus `tests/visual/mobile-messages-phase3.spec.ts`.

## 3. Files changed

- `rora-frontend/src/main/messages/MessagesSection.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/tests/visual/mobile-messages-phase3.spec.ts` (new)
- `docs/reports/mobile_phase3_messages_report_2026-05-23.md` (new)

## 4. Changed files grouped by category

- **Messages / frontend files:** `rora-frontend/src/main/messages/MessagesSection.jsx`
- **Mobile primitive files:** none modified — Phase 1 primitives reused as-is
  (`useMobileViewport`, `MobileBottomSheet`, Phase 1 keyboard/dock variables).
- **CSS files:** `rora-frontend/src/main/main.css` (one appended phone-scoped block).
- **Test files:** `rora-frontend/tests/visual/mobile-messages-phase3.spec.ts`
- **Docs / report files:** this report.
- **Backend files:** none.

## 5. Messages mobile layout strategy

`MessagesSection` reads `useMobileViewport()`. When `isPhone` is true the section
gets `is-phone-messages` and a `data-phone-view` attribute (`"list"` or
`"thread"`) is mirrored onto both the section and `.main-messaging-core`. CSS
keyed on that attribute collapses the desktop grid into a single column, hides the
desktop meta side panel, and toggles which screen is shown. On desktop/tablet
`isPhone` is false, so the attribute is omitted and no phone classes/buttons render
— the desktop/tablet DOM and rules are unchanged. The phone breakpoint
(`<600px`) does not overlap `MAIN_TABLET_MEDIA_QUERY` (`600–1399px`), so tablet
collapse/expand/FAB behavior is untouched.

## 6. Thread list mobile strategy

In `data-phone-view="list"` the `.main-messages-left` rail fills the safe stage
box at full width and `.main-messages-center` is hidden. The existing
`ThreadList` / `LookIntoRail` render unchanged; `.main-thread-list` /
`.main-look-into-list` remain the internal vertical scroll surface. Rows are
width-capped to 100%, avatars compacted, and bottom padding clears the dock (the
Phase 1 stage already reserves dock/safe space). Unread badges, previews,
timestamps, group indicators, contact search, group draft, and DM/Look Into tab
switching are all preserved. The DMs tab auto-selects the first thread underneath
(existing behavior), but the phone view stays on the list because the active-thread
screen only appears after an explicit user tap.

## 7. Active thread mobile strategy

In `data-phone-view="thread"` the `.main-messages-center` becomes
`position: fixed` between the mobile topbar (`--mobile-safe-top +
--mobile-topbar-height`) and the viewport bottom, escaping the stage padding for
precise dock/keyboard control. `z-index: 120` keeps it below the dock (180),
topbar (190) and the details sheet (230) so chrome stays visible/interactive. The
header becomes a compact glass bar (back button + avatar/name + call controls +
details button); the chat body scrolls internally; the composer is pinned at the
bottom. Shared cards, attachment images, and links are width-capped to 100%.
Existing reply previews, date separators, unread markers, optimistic sends, and
load-older controls are unchanged.

## 8. Composer / keyboard-safe strategy

The composer (`.main-chat-compose`) is the bottom flex item of the fixed surface.
Its `padding-bottom` is `calc(var(--mobile-safe-bottom) + max(dock-space,
keyboard-space))`:

- Keyboard closed → `--mobile-keyboard-inset` is 0, the `max()` resolves to the
  dock allowance, so the input row sits just above the bottom dock.
- Keyboard open → Phase 1 auto-hides the dock and sets `--mobile-keyboard-inset`;
  the `max()` resolves to the keyboard allowance, lifting the input above the
  keyboard.

No custom keyboard is introduced — native OS keyboard behavior drives the inset
through Phase 1's `useKeyboardInset` (already wired on the shell root). Attachment,
emoji, GIF, send buttons and disabled/sending states are the existing controls.

## 9. Attachments / GIF strategy

- **Attachments:** the existing flow uses a native hidden `<input type="file">`
  triggered by the composer paperclip. This is already the correct mobile pattern
  (native OS file/camera picker), so no extra sheet was added; the brief allows
  relying on native file-input behavior. Upload progress, the 4-file cap, previews,
  and `composerCanSendMedia` gating are unchanged.
- **GIF picker:** `GifPickerModal` (z-index 1200, already above the phone chrome)
  is restyled on phone into a bottom sheet — full width, rounded top, grid
  `minmax(96px,1fr)` to fit 360px, and bottom padding using
  `--mobile-keyboard-inset` so the search field stays keyboard-safe. The existing
  GIPHY provider/preflight/cooldown flow is untouched.

## 10. Reply strategy

Reply uses the existing `composerReply` state and `MessageComposer` reply bar,
which renders above the composer row inside the fixed surface. The reply bar is
width-bounded, the cancel control works, and bubble reply previews remain readable.
No reply data flow was changed.

## 11. Thread details / actions strategy

A phone-only `Info` button in the thread header opens a `MobileBottomSheet`
("Details") reusing the same `panel*` values as the desktop meta panel
(conversation title/handle, reply/media/realtime status, call state/participants/
room) plus an Enter Verse action for Look Into. The desktop meta aside is hidden on
phone. The sheet is given `z-index: 230` so it paints above the fixed conversation
surface, and the Phase 1 sheet already pads for safe-area + keyboard inset.

## 12. Look Into strategy

Look Into is fully preserved on phone. Switching the DMs/Look Into tab stays on the
list screen (tab switch + auto-open use `openLookIntoThread` directly, which does
not push the thread screen). Tapping a Look Into row uses a thin phone wrapper
(`openLookIntoThreadFromList`) that pushes the active-thread screen, which reuses
the same fixed conversation layout, header, reply-target chooser, and Enter Verse
affordance. Reply-target selection, markRead, and verse navigation are unchanged.
No Look Into items were deferred.

## 13. Shared post / board card strategy

`SharedPostCard` already caps at `min(100%, 380px)`; Phase 3 adds phone rules
forcing `.shared-post-card` / `.shared-board-card` to `width/max-width: 100%` and
chat media images to `max-width: 100%`, so cards fit phone width without overflow.
Existing open/join/look-into/deep-link behavior and packet contracts are untouched.
`SharedPostOverlay` (`shared-post-overlay`, z-index 1200) gets safe-area padding on
phone.

## 14. Realtime / polling fallback preservation

No realtime or polling logic was changed. `getRealtimeEnabled`,
`subscribeToThreadInserts`, the token flow, `usePollingLoop` intervals
(`ACTIVE_POLL_MS`, `LIST_POLL_MS`, `BG_POLL_MS`) and the `CallBanner` fallback
indicator are all intact. The phone layout does not assume realtime is on; the
details sheet surfaces the realtime status, and polling continues to drive updates
when realtime is off.

## 15. LiveKit / call overlay strategy

Call controls (Start / Join / End) stay in the phone thread header. `VcRoomOverlay`
defaulted to `z-index: 115`, which on phone sits below the topbar (190) / dock
(180); Phase 3 raises it to `z-index: 260` and adds safe-area padding so a live
call covers the shell chrome and is touch-usable. No call routes, token logic, or
mic-permission logic were changed. Real device mic-permission behavior is hardware
QA (see Known risks).

## 16. State / data ownership preserved

All contacts/threads/active-thread/look-into fetches, send (DM + Look Into),
attachment, GIF, reply, unread/read, call, and realtime/polling logic remain owned
by `MessagesSection`. Phase 3 added only two phone-presentation state values
(`phoneThreadOpen`, `phoneDetailsOpen`) and a derived `phoneThreadScreen` flag. No
message state was duplicated, no data was moved into `MainShell`, and no
mobile-only response shapes were assumed.

## 17. API changes

None. No endpoints were added, removed, or changed; no new `axios` calls were
introduced (verified against the `MessagesSection.jsx` diff).

## 18. Backend changes

None.

## 19. Confirmation

- No backend files changed. ✓
- No new API calls added. ✓
- `MAIN_TABLET_MEDIA_QUERY` not modified (`rora-frontend/src/main/utils/tabletMedia.js` unchanged this phase). ✓
- `index.css` / `App.css` not used for phone rules (Phase 3 added zero rules there; verified no Phase 3 markers present). ✓
- Desktop/tablet snapshots not updated (no `--update-snapshots` run). ✓
- Polling fallback preserved. ✓
- Realtime behavior preserved. ✓
- Phase 1 and Phase 2 mobile tests still pass. ✓
- All Phase 3 phone CSS scoped under `@media (max-width: 599.98px)` + `.main-shell-root.is-phone` (every selector verified rooted; braces balanced). ✓

## 20. Tests added / run

Added `rora-frontend/tests/visual/mobile-messages-phase3.spec.ts` covering, at
360x740 / 390x844 / 430x932:

- `/main/messages` renders in phone mode with the phone root marker active.
- No horizontal overflow (doc / shell / section).
- Thread list renders as one-column phone layout; `.main-messages-center` hidden.
- Thread list is the internal vertical scroll surface; rows fit width.
- Opening a thread shows the active-thread screen (`data-phone-view="thread"`),
  with back affordance, messages fitting width, and a dock-safe composer row.
- Back returns to the list.
- Reply preview opens/cancels and fits width.
- GIF picker bottom sheet opens/closes and fits width.
- Details sheet opens/closes.
- Look Into: tab switch stays on the list; row tap opens the active-thread screen.
- Empty thread list is dock-safe.

Commands run:

```bash
npx playwright test tests/visual/mobile-messages-phase3.spec.ts   # 7 passed
npx playwright test tests/visual/mobile-shell-phase1.spec.ts        # 6 passed
npx playwright test tests/visual/mobile-feed-phase2.spec.ts         # 5 passed
npx eslint src/main/messages/MessagesSection.jsx                    # clean (exit 0)
git diff --check -- (MessagesSection.jsx, main.css, mobile-messages-phase3.spec.ts)  # no whitespace errors
npx playwright test tests/visual/messages.spec.ts                   # 7 passed (desktop, no snapshots updated)
npx playwright test tests/visual/tablet-layout.spec.ts -g "messages-"  # 2 passed (tablet, no snapshots updated)
```

Desktop/tablet snapshot protection was verified by stashing the Phase 3 source
edits and re-running the desktop (`1366x768`) and tablet (`820x1180`, `1024x768`)
messages snapshots on the baseline — they passed identically with and without the
Phase 3 changes, confirming the phone work does not alter desktop/tablet rendering.

## 21. Tests not run and why

- Full desktop/tablet visual suites beyond the messages cases were not run end to
  end; only the messages-relevant desktop and tablet snapshot tests were exercised
  to confirm protection, per scope. No snapshots were updated anywhere.
- Interactive LiveKit call connection is not asserted because the test backend mock
  returns no live session/token; only the phone-safe presence/placement of the
  call controls and overlay is covered.
- Shared post/board card phone width is enforced by CSS but not asserted in
  Playwright because the default message fixtures do not include a shared-content
  message; adding one would require editing shared `tests/visual/helpers.ts`
  fixtures, intentionally avoided to keep that helper stable.

## 22. Known risks

- **Full-page screenshot flakiness:** the desktop/tablet snapshot suites capture
  large full-page screenshots and intermittently grab a pre-settle frame when run
  back-to-back after heavy activity. Isolated/stable re-runs pass; this is
  environmental timing, not a Phase 3 regression (confirmed via baseline stash
  comparison).
- **Device keyboard / mic:** composer keyboard lift relies on Phase 1
  `--mobile-keyboard-inset` and is viewport-verified, but real iOS/Android keyboard
  and LiveKit mic-permission behavior should be validated during device QA.
- **Background-mounted center on list screen:** on the list screen the active
  conversation stays mounted (hidden) and continues existing polling — no new
  calls, matching desktop behavior, but worth noting for future cleanup.

## 23. Instructions for Phase 4 Verse Hub implementation

- Reuse the Phase 3 phone pattern: `useMobileViewport()` for `isPhone`, a section
  `is-phone-*` marker, and a `data-phone-view` (or equivalent) attribute when a
  route needs stack navigation; keep all phone CSS appended under
  `@media (max-width: 599.98px)` + `.main-shell-root.is-phone` in `main.css`.
- For `/main/verses` (Joined / Discover / Owned / Create), prefer surfacing
  secondary panels via `MobileBottomSheet` rather than side columns, mirroring the
  Phase 3 details sheet, and remember that overlays defaulting to low z-index
  (e.g. modals < the phone dock/topbar at 180/190) must be raised on phone.
- Keep `MAIN_TABLET_MEDIA_QUERY` (600–1399px) and the tablet rail/FAB behavior
  untouched; the phone breakpoint stops at 599.98px so the two never overlap.
- Add a `tests/visual/mobile-verses-phase4.spec.ts` mirroring the three required
  phone viewports, no-horizontal-overflow checks, and dock-safe assertions; prove
  desktop/tablet protection by stashing source edits and re-running the relevant
  desktop/tablet snapshot cases without updating snapshots.
