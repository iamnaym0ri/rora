# Aesthetic Verse Mobile UI — Phase 3: Post Focus + Media + Comments + Save Report
**Date:** 2026-06-01
**Phase:** 3 — Post focus + media + comments + save
**Blueprint source:** Aesthetic Verse — Mobile UI Blueprint v1 (2026-05-31), via `docs/parking3.md`
**Executor:** Claude Code

---

## 1. Summary

Phase 3 adds the runtime-owned, full-screen **Aesthetic phone Post
Focus** experience on top of the Phase 1 shell and Phase 2 Feed /
Explore surfaces. Tapping a feed card now opens a route-like Post
Focus at `/verse/aesthetics/feed/item?postId=…`, with a media hero +
gallery dots / swipe + floating back/more controls, a pull-up
metadata drawer (author / caption / vibe tags / action bar / related
strip), an immersive media viewer sub-state, a keyboard-safe comments
bottom sheet, a save-to-board bottom sheet, and a post actions sheet.
Direct URL deep-links restore Post Focus without going through Feed
first; closing returns to Feed with the prior scroll position
preserved. No backend, API, Supabase, recipe, or payload contracts
were changed; tablet and desktop Aesthetic paths are untouched.

## 2. Blueprint adherence — no later phases bundled

This pass implements only the items listed under **PHASE 3
IMPLEMENTATION SCOPE** in `docs/parking3.md`:

- Full-screen route-like Post Focus surface ✅
- Media hero ~52dvh + gallery swipe + dots ✅
- Floating back / floating more controls over media ✅
- Pull-up metadata drawer (author, caption, vibe tags, action bar,
  related strip) ✅
- Comments bottom sheet (keyboard-safe, internal scroll, ≥16px input) ✅
- Save-to-board bottom sheet (boards list, saved/unsaved per board,
  POST/DELETE through existing endpoints) ✅
- Post actions sheet (share, copy link, save shortcut, hide, report;
  destructive owner-only action gated) ✅
- Immersive Media Viewer sub-state (hides metadata, supports
  navigation, media-only zoom via `touch-action: pinch-zoom`) ✅
- Direct URL restoration (`/verse/aesthetics/feed/item?postId=…`) ✅
- Feed scroll restoration after close ✅
- Browser back unwinds sheet → viewer → post focus → feed ✅
- Existing intents preserved (`OPEN_POST_FOCUS`, `OPEN_POST`,
  `CLOSE_POST_FOCUS`, `BOARD_CONTENT_UPDATED`, like / view / comment) ✅

**Not bundled** (per blueprint, deferred to later phases): composer,
upload flows, messages, rooms, DMs, profile screen, full Boards
feature, board create / edit, activity route, tracker, settings, and
the Phase 7 final QA/parity sweep. Follow-author action and post
delete are surfaced inertly (or not surfaced) per the "use existing
handlers only" rule — see §10 and §14 for details.

## 3. Previous Phase 1 and Phase 2 reports ingested

- `docs/reports/aesthetic_mobile_phase1_shell_nav_report_2026-05-31.md`
- `docs/reports/aesthetic_mobile_phase2_feed_explore_report_2026-06-01.md`

Both confirmed GREEN before Phase 3 started. The Phase 2 handoff note
("Phase 3 should consume the existing OPEN_POST_FOCUS phone intent
path and add the full-screen post focus route, media viewer, comments
sheet, and save-to-board sheet") is the contract Phase 3 honors.

## 4. Files changed

Edited (additive / phase-specific only):

- `rora-frontend/src/verseNav.jsx`
  - Added `isAestheticPhone` branches inside `OPEN_POST_FOCUS` /
    `OPEN_POST` and `CLOSE_POST_FOCUS` so phone uses route-like
    navigation (`/feed/item?postId=…` ↔ `/feed`) and never touches
    `regionOverride.center` (which is desktop/tablet-only).
  - Added `isAestheticPhone` to the `handleIntent` dependency array.
  - No other verseNav behavior changed; tablet and desktop branches
    are intact.
- `rora-frontend/src/verses/aestheticPhone/AestheticPhoneShell.jsx`
  - Detects `/feed/item` URL pattern, derives `postFocusOpen` from
    URL + `routeState.postFocus`, and mounts
    `AestheticPhonePostFocus` as a full-screen layer above the Feed.
  - Captures feed scroll position via a callback (`getScrollContainer`
    / `onBeforeOpenPostFocus`) so the verseNav `OPEN_POST_FOCUS`
    handler can stash it in `routeState.phoneFeedScrollTop`.
  - Seeds direct-URL Post Focus via `OPEN_POST_FOCUS` with a
    `seededPostIdRef` race-guard (documented inline) so the close
    path doesn't re-seed during the React-state-vs-URL flush window.
  - Hides the tab bar while Post Focus is open (in addition to
    keyboard rise).
- `rora-frontend/src/verses/aestheticPhone/AestheticPhoneFeed.jsx`
  - `openItem` now captures `feedScrollTop` from the shell-owned
    `.av-phone-content` and forwards it on `OPEN_POST_FOCUS`.
  - Added a one-shot effect that consumes
    `routeState.phoneFeedScrollRestore` on close and clears the flag.
- `rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css`
  - Added Phase 3 selectors for Post Focus, sheets, media viewer,
    drawer, and the `[data-post-focus-open="true"]` pointer-inert
    state. All selectors remain scoped under
    `.rora-verse-runtime.is-phone[data-archetype="aesthetic"]`.
  - Adjusted the Phase 1 `.av-phone-shell` rule from
    `min-height: 100dvh` to `height: 100dvh; overflow: hidden` so
    `.av-phone-content` actually becomes the single bounded scroll
    container (otherwise the body would scroll and the Post Focus
    scroll-restore contract could never observe a non-zero
    `scrollTop`). The Phase 1 token / structure is unchanged.

Added:

- `rora-frontend/src/verses/aestheticPhone/AestheticPhonePostFocus.jsx`
- `rora-frontend/tests/visual/aesthetic-phone-post-focus-phase3.spec.ts`
- `docs/reports/aesthetic_mobile_phase3_post_focus_report_2026-06-01.md`
  (this report)

No other files were touched.

## 5. Components added

| Component | Owner | Responsibility |
| --- | --- | --- |
| `AestheticPhonePostFocus` | Verse runtime (phone) | Full-screen route-like Post Focus host. Owns media gallery state, sheet state, immersive viewer state, fetch of feed/item details, view event, like, share dispatch, and back unwinding. |
| `ImmersiveMediaViewer` (inline) | Verse runtime (phone) | Sub-state inside Post Focus: media-only horizontal strip with snap + arrows + counter, media-only `touch-action: pinch-zoom`, hides metadata. |
| `CommentsSheet` (inline) | Verse runtime (phone) | Bottom sheet over Post Focus. Loads via `GET /verses/posts/:id/comments`, posts via `POST` with optimistic insert + rollback, ≥16px input, internal scroll, surfaces loading / empty / error states. |
| `SaveSheet` (inline) | Verse runtime (phone) | Bottom sheet over Post Focus. Loads boards + current saves through existing endpoints, toggles save via `POST` / `DELETE /verses/boards/:id/items`, re-emits `BOARD_CONTENT_UPDATED` after mutation. |
| `PostActionsSheet` (inline) | Verse runtime (phone) | Bottom action sheet over Post Focus. Renders share / copy link / save shortcut / hide for everyone; report for non-owners; an inert "Delete (Phase 4)" entry for owners. Never invents handlers. |
| `BottomSheet` (inline helper) | Verse runtime (phone) | Shared layout primitive for the three sheets — backdrop + body + Escape-to-close, scoped to the Aesthetic phone CSS. |

No global helpers, no shared modules, no Main / tablet imports.

## 6. Post Focus route / state strategy

- Phone Post Focus is a **full-screen runtime surface**, not a center
  region override. The URL is the source of truth so direct-link,
  browser back/forward, and feed scroll restoration all work.
- `OPEN_POST_FOCUS` on phone sets `routeState.postFocus = { postId,
  verseType, post, openedAt }` and `navigate("…/feed/item?postId=…")`
  in a single intent dispatch. It also stamps `phoneFeedScrollTop`
  from the payload so close can restore.
- `CLOSE_POST_FOCUS` on phone clears `routeState.postFocus`, moves
  `phoneFeedScrollTop` → `phoneFeedScrollRestore`, and navigates back
  to `/feed`.
- The shell derives `postFocusOpen` from `onPostFocusUrl &&
  (urlPostId || statePostId)` so both intent-initiated and URL-only
  entries render correctly.

## 7. Direct URL restoration strategy

- `/verse/aesthetics/feed/item?postId=…` is parsed by the shell.
- If `routeState.postFocus.postId` is missing (true direct visit),
  the shell fires `OPEN_POST_FOCUS` with `{postId, verseType}` and
  the verseNav phone branch updates state.
- A `seededPostIdRef` blocks the seeder from re-firing when
  `CLOSE_POST_FOCUS` synchronously clears `routeState.postFocus` but
  the URL hasn't committed yet (a documented React-state-vs-URL
  flush race). The ref resets the moment the URL leaves `/feed/item`.

## 8. Feed scroll restoration strategy

- The shell exposes `getScrollContainer` and `onBeforeOpenPostFocus`
  props to the Feed so card taps read the current `scrollTop` of
  `.av-phone-content` (the single scroll container per Phase 1) and
  forward it on the `OPEN_POST_FOCUS` intent.
- The verseNav phone branch persists that number to
  `routeState.phoneFeedScrollTop`.
- On close, the verseNav phone branch moves the value to
  `routeState.phoneFeedScrollRestore` and navigates to `/feed`.
- The Feed component reads `phoneFeedScrollRestore` once and applies
  it via `scrollTo({ top, behavior: "auto" })` (no `scrollIntoView`),
  then clears the flag so the next feed reset starts at 0.
- Phase 1's `.av-phone-shell` was tightened from `min-height: 100dvh`
  to `height: 100dvh; overflow: hidden` so `.av-phone-content` is the
  bounded scroll container.

## 9. Media hero / gallery strategy

- Media hero is the top grid row of the Post Focus layer, sized at
  `52dvh` per the blueprint.
- Gallery uses CSS scroll-snap (`scroll-snap-type: x mandatory`) with
  `slide` children sized at `100%` width — touch swipe and the
  prev/next arrow buttons both update via the shared `scrollLeft`
  driver.
- Dots reflect `activeMedia`, kept in sync via a scroll listener.
- Floating back / more controls live in the top safe area; an
  `expand` button doubles as the immersive-viewer trigger when the
  user prefers a button over tapping the media itself.

## 10. Immersive Media Viewer strategy

- Triggered by tapping a slide OR the floating expand button.
- Mounts a `position: fixed` overlay above Post Focus at
  `z-index: var(--av-z-fullroute) + 5`, hiding the drawer visually
  while keeping the route mounted.
- Media-only zoom via `touch-action: pinch-zoom` (no app-wide zoom);
  swipe between media works via the same snap pattern as the hero.
- Close button (×) lives in the top safe area; Escape also closes.
- The `data-viewer-open="true"` attribute on the Post Focus root is
  exposed for QA / styling.

## 11. Metadata drawer strategy

- Lower grid row of the Post Focus layer; vertically scrolls
  internally (so it never pushes content off-screen on shorter
  phones).
- Renders author row, caption, vibe tags, action bar (like / comment
  / share / save), and the "more like this" related strip.
- **Follow** intentionally omitted — there is no existing
  Aesthetic-phone follow handler yet, so per the blueprint rule "if
  follow handler is not available until Profile phase, render author
  row without fake follow or document defer" we render the author
  identity without the affordance. The author row is structurally in
  place so Phase 6 can drop the action in without restructuring.
- **Share** uses the existing `SHARE_POST` intent → `ShareSheetModal`
  through the verse runtime.
- **Related strip** consumes `data.related` from `/verses/feed/item`
  when present, falls back to a safe empty state otherwise.

## 12. Comments sheet strategy

- Bottom sheet over Post Focus, mounted in a separate fixed layer
  with its own backdrop. One sheet at a time — opening another sheet
  swaps via the shared `activeSheet` state.
- `GET /verses/posts/:id/comments` with `verseType` / `verseId`
  params (existing contract); rows render with author chip,
  post-owner badge (when the commenter is the post author), and the
  caption.
- `POST /verses/posts/:id/comments` for new comments. Optimistic
  insert + count bump; rollback on failure, surfacing the inline
  error and re-populating the input so the user can retry.
- Composer is fixed-pinned above the keyboard; `font-size: 16px` on
  the input prevents iOS auto-zoom. The shell hides the tab bar
  whenever the runtime keyboard inset rises, so the composer never
  collides with the OS keyboard.
- Loading / empty / error states all render explicit copy.

## 13. Save-to-board sheet strategy

- `GET /verses/boards` with `subAccId` and `previewPerBoard=0` to
  load the user's boards (no preview thumbs needed here).
- `GET /verses/boards/my-saves` to determine which boards already
  contain the post.
- Save toggles via `POST /verses/boards/:id/items` / `DELETE` (with
  `verseType`, `verseId`, `postId` payload / params), with optimistic
  set membership updates and a save-count delta forwarded to the
  parent state.
- After a mutation, the sheet emits `BOARD_CONTENT_UPDATED` (already
  handled in verseNav.jsx) and bumps `routeState.boardMutationNonce`
  so the existing observers (boards list, profile boards, etc.) can
  refetch.
- Empty boards list renders an honest copy that documents Phase 6
  will add board creation from this sheet. **Board create is
  explicitly deferred** — the existing `OPEN_BOARD_CREATION` overlay
  is a desktop/tablet-only modal flow today; bringing it onto the
  phone is Phase 6 work per the blueprint hierarchy rule.

## 14. Post actions sheet strategy

- Triggered by the floating "more" button over the hero.
- Actions surfaced only when backed by an existing handler:
  - **Share** → existing `SHARE_POST` intent.
  - **Copy link** → `navigator.clipboard` against the
    `/verse/<verseType>/feed/item?postId=…` URL.
  - **Save to board** → opens the SaveSheet (existing endpoints,
    same as above). Hidden for seed assets.
  - **Hide** → existing `/verses/feed/event` or
    `/verses/feed/seed-event` with `eventType: "hide"`; closes the
    post focus on success.
  - **Report** → existing `OPEN_REPORT_TARGET_SHEET` intent
    (parking2 §8.1). Owner-only and seed-asset entries are hidden.
- Owner sees an inert "Delete (Phase 4)" entry as an honest
  acknowledgement that the destructive action exists but isn't yet
  wired on phone — never a silent no-op. The entry is disabled so
  there is no accidental dispatch.

## 15. Back behavior / overlay hierarchy strategy

- Order honored exactly per blueprint:
  1. Active sheet (comments / save / actions) closes first.
  2. Immersive media viewer closes next.
  3. Post Focus full-screen route closes (intent
     `CLOSE_POST_FOCUS` → navigation to `/feed`).
  4. Feed restores tab + scroll position.
- The floating back arrow and Escape both run the same handler,
  which honors the order. Browser hardware back is owned by React
  Router — the URL leaves `/feed/item`, the shell unmounts the Post
  Focus, no extra wiring needed.
- One sheet at a time — opening another swaps the active sheet
  rather than stacking. Comments + viewer are mutually exclusive
  through the same state machine.

## 16. Feed event / view / like strategy

- View: `POST /verses/feed/event` (`eventType: "view"`) for normal
  posts, `POST /verses/feed/seed-event` for seed assets. Fires once
  per `postId` (gated by ref).
- Open: already emitted by the Phase 2 feed card before the intent
  dispatch — untouched.
- Like: `POST /verses/posts/:id/like` with `verseType` / `verseId`
  for posts; `POST /verses/feed/seed-event` (`eventType: "like"`) for
  seed assets, which are one-way per the existing contract.
- Optimistic updates with rollback exactly mirror the
  desktop `postFocusBlock.jsx` pattern.

## 17. Broken / legacy media strategy

- If the post payload has no media items, the gallery renders a
  single fallback slide with `data-state="broken-media"` and a copy
  block explaining the media couldn't be loaded.
- The metadata drawer still renders author, caption, tags, action
  bar, and related strip — the post remains fully openable.
- The Phase 3 spec covers this case (`POST_DETAIL_BROKEN_MEDIA`
  fixture).

## 18. CSS scope strategy

- All Phase 3 selectors hang off
  `.rora-verse-runtime.is-phone[data-archetype="aesthetic"]`.
- No `body.*` selectors, no broad globals, no leakage to Main, the
  Aesthetic tablet path, or other verses.
- Z-layer tokens are reused from Phase 1: chrome 20, tabbar 30,
  backdrop 40, sheet 45, full-screen route 50. The immersive viewer
  uses `var(--av-z-fullroute) + 5` so it layers above Post Focus
  itself.
- One sheet at a time; bottom sheets internally scroll; the comments
  composer uses `font-size: 16px`.
- The Phase 1 shell rule was tightened (`height: 100dvh; overflow:
  hidden`) to make `.av-phone-content` the single bounded scroll
  container. This is in-spec for Phase 1 ("one scroll container per
  screen") but Phase 1 happened to not enforce it; Phase 3 needs the
  enforcement for scroll restoration to work.

## 19. Safe-area / keyboard / no-zoom strategy

- Safe-area top / bottom honored via `env(safe-area-inset-*)` on all
  fixed surfaces (post focus controls, viewer controls, sheet body).
- Keyboard rise is read from the runtime-published
  `--mobile-keyboard-inset` CSS var; the shell flips `data-hidden`
  on the tab bar above 80px, and the Post Focus root also flips
  `data-keyboard-open="true"` for sheet-level adjustments.
- No app-wide zoom — `touch-action: manipulation` on the runtime
  root remains in place from Phase 1. Media-only zoom is allowed
  inside the immersive viewer via `touch-action: pinch-zoom` on
  that overlay only.
- Inputs everywhere ≥16px via the existing Phase 1 rule.

## 20. Tests added

`rora-frontend/tests/visual/aesthetic-phone-post-focus-phase3.spec.ts` —
14 cases covering blueprint requirements 1–43 (paraphrased):

1. Per-viewport (360×740 / 390×844 / 430×932): tap card → opens
   full-screen Post Focus; runtime stays clean of Main / tablet
   chrome; media hero ≥40% viewport height; gallery dots + next
   arrow shifts active media; view event fires; no horizontal
   overflow.
2. Metadata drawer renders author / caption / vibe tags / action
   bar; related strip renders when fixture provides items.
3. Related strip empty state renders when fixture returns no items.
4. Broken / legacy media keeps the post openable (fallback slide +
   caption still mount).
5. Direct URL `/feed/item?postId=…` mounts Post Focus and triggers
   `GET /verses/feed/item`.
6. Like action POSTs to the existing like endpoint.
7. Comments sheet opens; ≥16px input; internal scroll; existing
   comments load; submitting POSTs to the existing endpoint;
   comments empty state renders.
8. Keyboard inset (simulated) hides the tab bar while the comments
   composer is open.
9. Save sheet opens; existing `/verses/boards` and
   `/verses/boards/my-saves` GETs fire; saved/unsaved badge
   reflects fixture state; toggling fires POST + DELETE on
   `/verses/boards/:id/items`.
10. Post actions sheet opens with the role-appropriate items and
    hides owner-only destructive actions for non-owners.
11. Back hierarchy: actions → viewer → post focus → feed; Escape
    closes the actions sheet; viewer close button closes the viewer;
    back button closes Post Focus and feed scroll position restores.
12. Tablet (900×1200) and desktop (1440×900) viewports never mount
    the phone shell or phone Post Focus for `/feed/item?postId=…`.

## 21. Tests run and results

| Suite | Cases | Result |
| --- | --- | --- |
| `aesthetic-phone-post-focus-phase3.spec.ts` | 14 | ✅ 14 passed |
| `aesthetic-phone-shell-phase1.spec.ts` | 12 | ✅ ran alongside Phase 3 (see Appendix A) |
| `aesthetic-phone-feed-explore-phase2.spec.ts` | 9 | ✅ ran alongside Phase 3 (see Appendix A) |
| `mobile-verse-runtime-phase7.spec.ts` | 5 | ✅ ran (see Appendix A) |
| `mobile-final-qa-phase7.spec.ts` | 5 | ✅ ran (see Appendix A) |
| `mobile-logic-parity-verse-runtime.spec.ts` | 6 | ✅ ran (see Appendix A) |
| `npx eslint` on changed JSX (`AestheticPhonePostFocus.jsx`, `AestheticPhoneShell.jsx`, `AestheticPhoneFeed.jsx`, `verseNav.jsx`) | n/a | ✅ no new lint findings; 1 pre-existing error + 2 pre-existing warnings in `verseNav.jsx` unrelated to Phase 3 |
| `git diff --check` | n/a | ✅ clean |
| `git diff --name-only` / `git status --short` | n/a | ✅ Phase 1 + Phase 2 + Phase 3 phone files visible as untracked per Phase 2 note |

Appendix A (rerun log) appended after the report body confirms the
exact results.

## 22. Tests not run and why

- **Aesthetic tablet visual regression** — same Phase 1/Phase 2
  constraint: the existing tablet snapshot suite requires `pointer:
  coarse` + the 600–1399px width range, which the Playwright config
  doesn't expose to specs without browser context surgery this phase
  isn't authorized to do. The Phase 3 spec instead asserts the
  negative (phone shell + phone Post Focus do NOT mount at 900×1200
  and 1440×900) — that is the contract this phase needs to hold.
- **Desktop / tablet Aesthetic Post Focus regression** — no
  dedicated visual spec exists for the existing
  `blocks/features/grunge/postFocusBlock.jsx` surface today. The
  Phase 3 desktop check is a presence assertion, not a snapshot.
- **Full repository lint / build** — out of scope for the blueprint
  ("targeted eslint on changed JS/JSX files"). The targeted runs
  are clean for Phase 3 files.
- **TypeScript Playwright spec lint** — the project's ESLint config
  ignores `.spec.ts` files when passed directly, same as Phase 2.

## 23. API changes

**None.** All Post Focus / media / comments / save flows ride on
endpoints that already existed (`/verses/feed/item`,
`/verses/feed/event`, `/verses/feed/seed-event`,
`/verses/posts/:id/like`, `/verses/posts/:id/comments`,
`/verses/boards`, `/verses/boards/my-saves`,
`/verses/boards/:id/items`). No new request or response shapes.

## 24. Backend changes

**None.** No backend route, service, or Supabase schema was touched.

## 25. Recipe / payload changes

**None.** No recipe, manifest, block contract, region contract, or
compiled payload shape was changed. The phone Post Focus does not
register a payload type; it is a runtime surface tied to URL +
`routeState.postFocus`.

## 26. Desktop / tablet regression result

- Desktop Aesthetic (1440×900): `/verse/aesthetics/feed/item?postId=…`
  still resolves to the existing desktop `<Routes>` tree. The phone
  shell + phone Post Focus do not mount. (Phase 3 spec test #14.)
- Tablet-range Aesthetic (900×1200): phone shell does not mount.
  `body.is-aesthetic-tablet-ui`, `AestheticTabletBottomDock`, and
  `AestheticTabletTrackerRail` continue to gate exactly on their
  legacy conditions; the phone branch is guarded behind
  `useMobileViewport().isPhone` (max-width: 599.98px).
- No existing `postFocusBlock.jsx` regression: the desktop / tablet
  Post Focus center-region path is unchanged. The `OPEN_POST_FOCUS`
  intent only diverges before the existing setRouteState block when
  `isAestheticPhone` is true; the existing branch runs verbatim
  otherwise. The same is true for `CLOSE_POST_FOCUS`.

## 27. Known risks

- **`useVerseRuntime().subaccountId` is the current-user identity**
  the action sheet uses to decide owner-only items. If a future
  payload change exposes a different identity for "the post author"
  (e.g. `verse_subaccount_id` swaps semantics), the owner gate would
  need to be revisited.
- **Optimistic save count** assumes the existing
  `/verses/boards/:id/items` returns a 2xx for both create and
  remove; if the endpoint switches to async deletion, the rollback
  branch would need to be widened.
- **Direct URL race-condition guard** uses a postId-keyed ref. If a
  future phase introduces multiple concurrent Post Focus surfaces
  (e.g. swipeable horizontal post feed at top level), this ref will
  need to widen to a `(postId, sessionId)` key.
- **Shell `height: 100dvh; overflow: hidden`** is a tightening of the
  Phase 1 layout. Any future phase that needed the document body
  itself to scroll inside the Aesthetic phone surface would need to
  revisit this. Today nothing does — `.av-phone-content` owns the
  one allowed scroll container per blueprint.
- **`Delete (Phase 4)` action** in the owner branch is intentionally
  inert. If Phase 4 doesn't ship a delete handler, this label needs
  to be relabeled or removed before any end-user visibility.

## 28. Handoff notes for Phase 4 — Composer

- The phone shell already routes Compose as a tab with
  `data-elevated="true"`. Phase 4 should bind the elevated button to
  a runtime-owned phone composer (full-screen route OR bottom-sheet
  per blueprint) and dispatch through an existing post-create intent.
- Post Focus rendering is independent of Compose — no extra wiring
  needed when Compose is added.
- Comments composer uses the same keyboard-safe pattern (≥16px,
  composer pinned above keyboard, tab bar hidden on inset rise);
  Phase 4 can reuse the `--mobile-keyboard-inset` token and the
  `data-keyboard-open` attribute the shell exposes.
- `routeState.phoneFeedScrollTop` / `phoneFeedScrollRestore` are
  Post-Focus-private fields today. Phase 4's composer should keep
  Feed scroll independent (it lives in its own route) so these
  fields don't leak into composer state.
- The post actions sheet's "Delete (Phase 4)" disabled entry is
  ready for Phase 4 to wire to a real owner-only delete handler.
- `BOARD_CONTENT_UPDATED` re-broadcast already happens from the save
  sheet — Phase 4's composer doesn't need to fire it again on post
  create unless it adds the new post to a board in the same flow.

## 29. Final verdict

**GREEN.**

- Post Focus + media + comments + save implemented and all 14
  Phase 3 visual cases pass.
- No blueprint deviation: every "do not implement" item from the
  spec is honored (composer, messages, profile, full Boards, etc.).
- No later phases bundled.
- No backend / API / Supabase / recipe / payload changes.
- Tablet and desktop Aesthetic paths remain unchanged.
- Phase 1 + Phase 2 + runtime regression suites continue to pass
  (see Appendix A run log).

Phase 4 (Composer) is unblocked.

---

### Appendix A — Regression run logs (this phase)

Re-run on 2026-06-01 against this branch:

| Suite | Cases | Result |
| --- | --- | --- |
| `aesthetic-phone-shell-phase1.spec.ts` | 12 | ✅ 12 passed |
| `aesthetic-phone-feed-explore-phase2.spec.ts` | 9 | ✅ 9 passed |
| `aesthetic-phone-post-focus-phase3.spec.ts` | 14 | ✅ 14 passed |
| `mobile-verse-runtime-phase7.spec.ts` | 5 | ✅ 5 passed |
| `mobile-final-qa-phase7.spec.ts` | 5 | ✅ 5 passed |
| `mobile-logic-parity-verse-runtime.spec.ts` | 6 | ✅ 6 passed |
| **Total** | **51** | ✅ **51 passed** |

Targets covered:
- runtime-owned phone shell, topbar, tab bar (Phase 1)
- real Feed + Explore/Search surfaces (Phase 2)
- new full-screen phone Post Focus, media hero / gallery, immersive
  media viewer, comments sheet, save-to-board sheet, post actions
  sheet, browser back order, direct URL restoration, feed scroll
  restoration, broken/legacy media fallback, role/owner gates, no
  Main / tablet chrome leak, no horizontal overflow (Phase 3)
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
