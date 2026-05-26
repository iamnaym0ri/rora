# RORA MOBILE UI — PHASE 5 REPORT
## Profile + Settings + Share / deep-link phone polish
Date: 2026-05-24

---

## 1. Summary

Phase 5 makes the **identity / account / share** slice of Rora phone-native below
600px, on top of the Phase 1 shell primitives and the Phase 2/3/4 route-specific
patterns. Three surfaces are converted:

- **`/profile` + `/profile/:username`** (inside `MainShell`) — a one-column,
  black/glass phone profile: stacked identity header, a real **phone action row**
  (Edit / Share, or Message / Share, or Share), a **More** `MobileActionSheet`
  (Account settings / Delete posts / Unfriend / Friends), a **Friends**
  `MobileBottomSheet`, dock-safe stats + tabs + content stream, a full-screen
  keyboard-safe **edit profile** overlay, a phone-safe **share** sheet, and
  intentional **private / redacted / outsider** states.
- **`/settings`** (outside `MainShell`) — the desktop rail + multi-column grid
  collapses to a dense single-column control deck: a sticky horizontal section
  rail, full-width section cards, label-over-control rows, touch-safe
  toggles/selects, and a phone-safe pending-changes footer. Privacy, connected
  accounts, legal and session surfaces stay first-class.
- **`/s/:type/:id/:slug?`** (outside `MainShell`) — the logged-out share landing
  card fits the phone, with obvious stacked CTAs, preserved `next=` return-path
  routing through login, and preserved profile-share `share=1` routing.

Every phone branch is gated behind `isPhone` (JS) and behind
`@media (max-width: 599.98px)` + a route-specific phone root (CSS), so desktop
and tablet render paths are unchanged. **No backend changes, no new API calls,
no new endpoints, no second shell, no duplicated MainContext state.**

---

## 2. What Phase 5 adds on top of Phases 1–4

- **Phase 1** gave: phone shell, mobile topbar/dock, overlay primitives
  (`MobileBottomSheet`, `MobileActionSheet`, `MobileDrawer`), keyboard/safe-area
  tokens, `useMobileViewport` / `useBodyScrollLock`.
- **Phase 2** gave: route-specific phone marker class, scoped route CSS, mobile
  bottom-sheet usage, route-specific Playwright spec.
- **Phase 3** gave: `data-*` route-state attribute pattern, full-screen subview,
  details bottom sheet, overlay z-index hardening, desktop/tablet snapshot
  protection.
- **Phase 4** gave: action/detail sheets for rich cards, spec-local route
  override testing pattern (don't edit shared `helpers.ts`).

**Phase 5 adds:**
- Phone profile root mode: `.main-profile-section.is-phone-profile` +
  `data-phone-profile-view="self|friend|outsider|limited"`.
- A phone profile **action row** + **action sheet** + **friends sheet** wired to
  the existing profile handlers.
- A full-screen phone **edit-profile** overlay and phone-safe **share** sheet.
- Phone settings root mode via a route marker `.main-settings-shell.is-phone-settings`
  (settings renders outside the shell, so it owns its own phone root + safe-area
  tokens) with a dense single-column layout.
- Phone share/deep-link root via `.main-share-public-shell` (+ `.is-phone-share`),
  with safe-area-aware layout and stacked CTAs.
- Phase 5 mobile Playwright specs (profile / settings / share) at 360 / 390 / 430.

---

## 3. Files changed

| File | Type |
|------|------|
| `rora-frontend/src/main/sections/ProfileSection.jsx` | Profile frontend (modified) |
| `rora-frontend/src/main/settings/SettingsPage.jsx` | Settings frontend (modified) |
| `rora-frontend/src/main/settings/components/SettingsLayout.jsx` | Settings frontend (modified) |
| `rora-frontend/src/pages/ShareLandingPage.jsx` | Share/deep-link frontend (modified) |
| `rora-frontend/src/main/main.css` | CSS (one Phase 5 phone block appended) |
| `rora-frontend/tests/visual/mobile-profile-phase5.spec.ts` | Test (new) |
| `rora-frontend/tests/visual/mobile-settings-phase5.spec.ts` | Test (new) |
| `rora-frontend/tests/visual/mobile-share-phase5.spec.ts` | Test (new) |
| `docs/reports/mobile_phase5_profile_settings_share_report_2026-05-24.md` | Docs/report (new) |

> Other files in `git status` (deleted `backend-logic/migrations/**`, modified
> backend controllers/models, `index.css`, Phase 1–4 frontend files,
> `.claude/settings.local.json`) are **pre-existing uncommitted working-tree
> changes from earlier phases**. Phase 5 did **not** touch any of them. Phase 5's
> only source edits are the five frontend files above plus the three new specs
> and this report.

---

## 4. Changed files grouped by category

- **Profile frontend files:** `src/main/sections/ProfileSection.jsx`
- **Settings frontend files:** `src/main/settings/SettingsPage.jsx`,
  `src/main/settings/components/SettingsLayout.jsx`
- **Share / deep-link frontend files:** `src/pages/ShareLandingPage.jsx`
- **Mobile primitive files:** none changed (Phase 1 `useMobileViewport`,
  `useBodyScrollLock`, `MobileBottomSheet`, `MobileActionSheet` reused as-is).
- **CSS files:** `src/main/main.css` (one new `@media (max-width: 599.98px)`
  block appended at end of file).
- **Test files:** `tests/visual/mobile-profile-phase5.spec.ts`,
  `tests/visual/mobile-settings-phase5.spec.ts`,
  `tests/visual/mobile-share-phase5.spec.ts` (all new).
- **Docs / report files:** this report.
- **Backend files:** **none.**

---

## 5. Profile mobile layout strategy

`ProfileSection` is ~5.7k lines. Per the brief's escape hatch ("If the existing
ProfileSection is too large to safely branch, use minimal conditional JSX and
phone-scoped CSS first"), Phase 5 uses a **hybrid** approach instead of a full
parallel phone tree:

1. `useMobileViewport()` → `isPhone`. A marker class `is-phone-profile` +
   `data-phone-profile-view` is added to all three `.main-profile-section`
   return sites (loading / error / main).
2. **Minimal phone-only JSX** is inserted at two clean seams: a phone **action
   row** right after the identity header, and the phone **action sheet** +
   **friends sheet** right before the closing `</section>`. Both are gated
   `{isPhone ? … : null}` and reuse existing handlers only.
3. **Phone-scoped CSS** reflows the existing real desktop tree into a single
   column: the 2-col `.main-profile-grid` becomes a block, the friends sidebar
   `<aside>` and the floating corner-action menu are hidden (their actions are
   re-surfaced through the phone action row/sheet), the content panel becomes the
   scroll surface with dock-safe bottom padding, and post/tweet cards go
   full-width single-column.

Below 600px `isTabletProfileLayout` is **false** (the tablet query is
`min-width: 600px`), so the tablet-only JSX (focused-posts, tablet friends
drawer, tablet FAB) never renders on phone and the desktop main tree is what
gets reflowed.

---

## 6. Own profile strategy

- `data-phone-profile-view="self"`.
- Identity header stacks (92px avatar, centered name/username/bio).
- Phone action row: **Edit profile** (`openProfileEditOverlay`) + **Share**
  (`shareProfilePage`) + **More**.
- More sheet (`MobileActionSheet`): **Friends** (opens friends sheet, when
  friends exist), **Account settings** (`navigate("/settings")` — the same real
  route the tablet actions pill uses), **Delete posts** (`enterDeleteSelectionMode`,
  which on phone enters the existing desktop-style selection mode; the delete
  toolbar is made phone-safe + sticky).
- Stats row (Friends / Subaccounts / Joined verses / Content) → 2×2 grid.
- Tabs (`content` / `saved`) → sticky full-width segmented control.

---

## 7. Public / other profile strategy

- `data-phone-profile-view="friend"` or `"outsider"`.
- The existing header friend-request stack (Send / Sent+Unsend / Accept+Reject)
  is preserved and made full-width — Phase 5 does **not** re-implement that
  multi-state logic, it only restyles it.
- **Friend:** action row = **Message** (`openDmWithProfileUser`) + **Share** +
  **More**; More sheet adds **Unfriend** (destructive, `unfriendProfileUser`,
  `closeOnSelect:false` so it can show its busy label) and **Friends**. The
  duplicate inline header Message button is hidden on phone (CSS) so the action
  row owns Message.
- **Outsider:** action row = **Share profile**; the header keeps the
  friend-request CTA. The **More** button only renders when there are extra
  actions (i.e. when the profile exposes friends), so an outsider with no listed
  friends doesn't get an empty sheet.

---

## 8. Private / redacted / blocked profile strategy

- A private profile resolves through the existing
  `/rora/main/profile/resolve/:username` → `isPrivate:true` path, which sets
  `routeProfileState.status = "private"` and renders
  `buildLimitedProfilePayload(...)`. On phone this is
  `data-phone-profile-view="limited"`.
- The limited render keeps the real identity header + count row and shows the
  existing **"This profile is private. Become friends to view Main content."**
  message — styled as an intentional centered empty state, not a broken shell.
- `not_found` / `unavailable` / `error` resolve states still flow into the
  existing error return (`Profile unavailable.` + Retry), which carries the
  phone marker too.
- Privacy/redaction logic in `resolveRouteProfile` / `buildLimitedProfilePayload`
  / `profileVisibility` was **not** bypassed or weakened; the phone path renders
  exactly what the server-enforced state produces.

---

## 9. Profile actions strategy

Every phone action routes to an existing `ProfileSection` handler — no fabricated
actions, no fake owner tools:

| Action | Handler (existing) |
|--------|--------------------|
| Edit profile | `openProfileEditOverlay` |
| Share profile | `shareProfilePage` → `openShareModal` (`ShareSheetModal`) |
| Message | `openDmWithProfileUser` |
| Account settings | `navigate("/settings")` |
| Delete posts | `enterDeleteSelectionMode` |
| Unfriend | `unfriendProfileUser` |
| Friends list | opens `MobileBottomSheet` rendering `renderFriendsList(false)` |
| Send/Accept/Reject/Unsend friend request | existing header buttons (unchanged) |

`useBodyScrollLock(isPhone && (phoneActionsOpen || phoneFriendsOpen))` locks the
body while a phone sheet is open.

---

## 10. Edit profile strategy

- Opened from the phone action row; reuses the existing `profileEditOpen` overlay
  and the existing `POST /rora/main/updateProfile` save flow (`saveProfileVisuals`).
- Phone CSS turns `.main-profile-edit-modal` into a full-viewport
  (`100vw`/`100dvh`) single-column sheet with safe-area padding; the 2-col
  `.main-profile-edit-layout` becomes a vertical scroll column; the actions row is
  sticky at the bottom; the form bottom-pads by `--mobile-keyboard-inset` so the
  native OS keyboard (Phase 1 keyboard infra) never covers inputs.
- Native file-picker behavior is preserved (the existing hidden `<input
  type="file">` and dropzones are untouched).

---

## 11. Share profile / content strategy

- Profile/content share uses the existing `ShareSheetModal`
  (`shareProfilePage` / `shareProfilePost` → `openShareModal`) and the existing
  canonical-URL flow. No new endpoint.
- Phone CSS docks `.main-share-sheet-overlay` to the bottom, makes
  `.main-share-sheet-card` full-width with safe-area bottom padding, and raises
  its z-index above the dock — the same hardening pattern Phase 3 used. Copy-link
  and any native share affordances the modal already exposes are unchanged.

---

## 12. Friends drawer / sheet strategy

- The desktop friends sidebar `<aside>` is hidden on phone; friends are surfaced
  through a **`MobileBottomSheet`** that renders the existing
  `renderFriendsList(false)` markup, so each row keeps its real
  `openProfileForUser(friend.userId)` open-profile behavior and presence dot.
- Opened from the **More** sheet's **Friends · N** action; the row min-height is
  bumped to 52px for touch. Internal list scrolls inside the sheet body.

---

## 13. Settings mobile layout strategy

- Settings renders **outside** `MainShell`, so a route-specific phone root marker
  is used: `SettingsPage` calls `useMobileViewport()` and passes
  `rootClassName="is-phone-settings"` to `SettingsLayout`, which applies it to
  `.main-settings-shell`. All settings phone CSS is scoped to
  `.main-settings-shell.is-phone-settings` under `@media (max-width: 599.98px)`,
  and defines its own `env(safe-area-inset-*)` tokens (the shell's
  `--mobile-*` tokens live on `.main-shell-root`, which isn't an ancestor here).
- `.main-settings-body` (rail | content | status grid) becomes a flex column:
  a sticky **horizontal** section rail at top, full-width content, status card
  ordered last. The right-hand status panel is kept (not removed) but full-width
  and de-prioritised; the desktop head's "last update" status line is hidden to
  save vertical space.

---

## 14. Settings group / detail strategy

- The existing scroll-to-section model is preserved (the desktop
  IntersectionObserver-driven rail still works; on phone the rail is a horizontal
  pill strip and tapping a pill scrolls to that section card). This keeps Phase 5
  free of any new stack/navigation state.
- Section cards (`.main-settings-card`) become compact full-width; rows
  (`.main-settings-row`) flip to **label block above a full-width control**;
  selects/text inputs get `min-height: 44px`; toggles get a ≥52×30 touch target.
- No settings controls were removed; no fake settings were added.

---

## 15. Privacy settings strategy

Privacy stays first-class and real (driven entirely by the existing settings
schema/registry + `PATCH /rora/main/settings`):
- **Profile Visibility** (select: public / friends / private),
- **Friend Request Policy** (select: everyone / friends-of-friends / nobody),
- **Show Online Status** (toggle).

These render as touch-safe rows with clear labels and current values; save/persist
behavior is unchanged. A Playwright case opens the Privacy group and asserts the
real controls are present.

---

## 16. Connected accounts / OAuth strategy

- The existing Connected Accounts card (Google when `AUTH_PROVIDER_FLAGS.google`,
  Discord always, plus Refresh) is reused. Connect buttons still call
  `startProviderLink` → `buildBackendUrl("/rora/main/auth/connect/{provider}/start")`
  and status still comes from `GET /rora/main/auth/connect/status`. The existing
  `?connected=`/`?error=` callback handling and `refreshUser` are untouched.
- Phone CSS makes the connected-control rows wrap and gives the
  connect/refresh/legal/session buttons a 44px touch height. No backend routes
  added; OAuth start/callback contracts preserved.

---

## 17. Legal / session / account strategy

- Legal links (Terms / Privacy) keep `target="_blank"` so the settings draft
  survives, and are made touch-safe.
- Session **Log Out** (`handleLogout` → existing `logout()` + redirect) is
  full-width and reachable; the pending-changes footer (`SettingsFooterBar`,
  only visible when dirty) is given safe-area bottom padding and full-width
  buttons so it never traps content.
- Legal **consent** remains Auth/axios-owned (Phase 5 touched neither); no token
  auth invented, no consent bypass.

---

## 18. Share / deep-link strategy

- `ShareLandingPage` gets `useMobileViewport()`; the public shell renders with
  `.main-share-public-shell.is-phone-share`. Phone CSS (scoped to
  `.main-share-public-shell` under the phone media query, with its own safe-area
  tokens) makes the layout full-width/centered, the preview card fit 360px, long
  headings/messages wrap, and the CTA row stack vertically with 48px buttons.
- The bot/OG handling and the `/api/share/resolve` + `/api/share/canonical`
  contracts are backend-owned and were not touched.

---

## 19. Login return path strategy

The existing return-path behavior is preserved exactly:
- Auth-gated shares (post / verse-post / board) for a logged-out viewer →
  `navigate(withNextQuery("/login", authTargetPath))`, i.e. `/login?next=<path>`.
  A Playwright case asserts the redirect lands on `/login` with a `next=` that
  contains the intended content path.
- Profile shares → `navigate(withShareModePath(authTargetPath))`, i.e.
  `/profile/:username?share=1`, so a logged-out viewer previews the public
  profile (guest mode) before the login CTA. A Playwright case asserts the
  redirect to `/profile/sablefox?share=1`.
- No share/auth routing logic was rewritten; only the phone marker + phone CSS
  were added.

**Remaining gap (documented, not a regression):** after completing login from a
share-gated link, the post-auth bounce back to the intended content is owned by
the existing `next=` handling in Auth/Login (unchanged by Phase 5). Phase 5 did
not extend that flow; it preserves it.

---

## 20. State / data ownership preserved

- Profile: all fetches (`/profile/resolve`, `/profile/public/resolve`,
  `/profile/:id`, `/profile/public/:id`, `/profile/:id/activity`, `/friends`) and
  all friend/edit/share/delete handlers are unchanged. Phase 5 added only
  **phone-local UI state**: `phoneActionsOpen`, `phoneFriendsOpen`.
- Settings: `useMainSettings` fetch/save flow, `dirtySections`, connected-account
  flow, and the scroll-to-section model are unchanged. Phase 5 added only the
  `isPhone` flag + a `rootClassName` prop pass-through.
- Share: resolve/redirect/return-path logic unchanged; Phase 5 added only the
  `isPhone` flag + a marker class.
- No MainContext state duplicated; no profile/settings data moved into MainShell;
  Auth/axios/CSRF/legal/session behavior untouched.

---

## 21. API changes

**None.** No endpoints added, removed, or reshaped. No mobile-only payloads
invented. Every call routes through the existing `axios.jsx` instance
(auth/CSRF/session preserved).

---

## 22. Backend changes

**None by Phase 5.** Zero backend files touched. No verified blocker was
encountered — the prior backend audit's conclusion (existing Profile/Settings/
Share contracts support mobile) held.

> `git status` shows pre-existing `backend-logic/**` churn (deleted migrations,
> modified controllers) from earlier work; those were present before this session
> and were not modified by Phase 5.

---

## 23. Confirmation checklist

- [x] No backend files changed.
- [x] No new API calls added.
- [x] `MAIN_TABLET_MEDIA_QUERY` not modified (still imported/used in
      `ProfileSection`; untouched).
- [x] `index.css` / `App.css` not used for phone rules (all phone CSS is in
      `main.css`, scoped to route-specific phone roots under
      `@media (max-width: 599.98px)`).
- [x] Desktop/tablet snapshots not updated.
- [x] No fake Profile/Settings/Share UI — every visible control maps to a real
      existing handler/route.
- [x] Profile privacy/redaction preserved (private/limited/not-found/unavailable
      states render through the existing server-enforced flow).
- [x] Auth / axios / CSRF / legal / session behavior unchanged.
- [x] Phase 1 / 2 / 3 / 4 mobile tests still pass (28/28).
- [x] All phone CSS scoped through `.main-shell-root.is-phone .…is-phone-profile`
      (profile), `.main-settings-shell.is-phone-settings` (settings), and
      `.main-share-public-shell(.is-phone-share)` (share), each under
      `@media (max-width: 599.98px)`.

---

## 24. Tests added / run

**Added (new specs, 360×740 / 390×844 / 430×932):**
- `tests/visual/mobile-profile-phase5.spec.ts` — 10 tests: own-profile phone-safe
  ×3 viewports (marker, header fit, action-row dock-safe, no overflow), tabs
  switch, content-card width fit, edit sheet open/close, share sheet open/close,
  friends sheet from action sheet, public/other profile phone-safe, private
  profile intentional state.
- `tests/visual/mobile-settings-phase5.spec.ts` — 7 tests: index phone-safe ×3
  viewports, rows fit width, Privacy group opens with real controls, toggle
  touch-safe, connected/legal/session rows reachable + dock-safe.
- `tests/visual/mobile-share-phase5.spec.ts` — 5 tests: logged-out preview
  phone-safe + CTAs ×3 viewports, auth-gated `next=` return-path preserved,
  profile-share `share=1` routing.

All Phase 5 specs use **spec-local route overrides registered after
`mockAuthenticatedApi`** (Playwright reverse-order precedence) — the shared
`helpers.ts` was not modified.

**Run (all passing) on a clean dev server:**
- `mobile-profile-phase5.spec.ts` → **10 passed**
- `mobile-settings-phase5.spec.ts` → **7 passed**
- `mobile-share-phase5.spec.ts` → **5 passed**
- `mobile-shell-phase1.spec.ts` → **6 passed**
- `mobile-feed-phase2.spec.ts` → **5 passed**
- `mobile-messages-phase3.spec.ts` → **7 passed**
- `mobile-verses-phase4.spec.ts` → **10 passed**
- Targeted `eslint` on the four changed source files → **no new problems**. The
  only two errors (`promptGuestProfileAuth` unused @1192, `hasMedia` unused
  @1580) are **pre-existing** on lines Phase 5 did not touch.
- `git diff --check` on changed files → the only trailing-whitespace flags are
  **pre-existing** (`main.css:5993,5995,12908`, the same lines noted in the
  Phase 4 report); the appended Phase 5 block is clean.

---

## 25. Tests not run and why

- **Desktop/tablet Profile snapshot (`profile.spec.ts`):** attempted at
  1366×768. It fails, **but it fails identically at committed `HEAD` with all
  Phase 5 changes stashed** — i.e. a **pre-existing stale-baseline / environment
  mismatch**, not a Phase 5 regression. This was verified by `git stash -u` →
  run → fail → `git stash pop`. Per the brief, **snapshots were not updated** and
  no desktop/tablet source was changed. Phase 5's profile edits cannot affect the
  desktop screenshot: all JSX is `isPhone`-gated (false at 1366px → identical
  DOM) and all CSS is under `@media (max-width: 599.98px)`.
- **`tablet-layout.spec.ts` / `verses.spec.ts` / other desktop suites:** not
  re-run for Phase 5; they are snapshot suites in the same pre-existing
  baseline-drift state, and Phase 5 changes nothing at ≥600px by construction.
- **Settings/Share desktop snapshots:** there are no dedicated desktop snapshot
  specs for these routes in the suite; their desktop DOM/CSS are unchanged.

---

## 26. Known risks

- **Profile is reflow-based, not a parallel tree.** Phase 5 reflows the real
  desktop profile tree with phone CSS + minimal inserted JSX (sanctioned by the
  brief for this oversized component). The trade-off: future structural changes
  to the desktop profile markup could shift phone layout, so the phone CSS is
  pinned to stable container classes (`.main-profile-grid`,
  `.main-profile-content-panel`, `.main-profile-header`, `.main-profile-tabs`,
  `.main-profile-stream`, the post/tweet row classes).
- **Delete-posts on phone uses the existing desktop selection mode** (long-press
  is tablet-only). The phone "Delete posts" action enters
  `isDesktopDeleteSelectionMode` and the toolbar is made phone-safe/sticky; tap
  to select + confirm works, but there's no phone-specific long-press affordance
  (matches what `ProfileSection` exposes today; no fabricated tooling).
- **Settings status panel** is kept but de-prioritised at the bottom on phone
  (it's diagnostic, not a control). No controls were removed.
- **Post-login bounce-back** for share-gated links remains owned by the existing
  Auth `next=` handling (§19); Phase 5 preserved but did not extend it.
- **Pre-existing desktop snapshot drift** (§25) means desktop visual suites can't
  be used as a clean regression gate right now; this is unrelated to Phase 5.

---

## 27. Instructions for Phase 6 (`/main/overview` Overview cockpit mobile)

1. **Same pattern.** `OverviewSection` (rendered by `MainOverviewRoute` inside
   `MainShell`) should call `useMobileViewport()`, render a phone branch gated by
   `isPhone`, add a marker (`.main-overview-section.is-phone-overview` +
   `data-phone-overview-view=...`), and keep all phone CSS under
   `@media (max-width: 599.98px) { .main-shell-root.is-phone … }` in `main.css`.
   Do not touch `index.css`/`App.css`, `MAIN_TABLET_MEDIA_QUERY`, or desktop/
   tablet paths.
2. **Reuse fixtures.** The shared `helpers.ts` already mocks the cockpit:
   `DEFAULT_OVERVIEW_COCKPIT` (visible/overflow/deactivated slots),
   `/rora/main/overview/poll`, `/overview/panel-data/:verse/:panel`,
   `/overview/subaccount/:id/profile`, `/overview/subaccount/:id/content`. Drive
   the phone spec with `mockAuthenticatedApi(page, { usePinnedWorkbenchFixture:true })`
   and add spec-local overrides only if you need a specific slot/panel state.
3. **Cockpit → phone model.** Convert the desktop slot-rail + multi-panel grid to
   a one-column **slot list** with **panel drill-ins** (use `MobileBottomSheet`
   or the Phase 3 `data-phone-view` stack for drill-in), surface unread/badge
   summaries inline, and put **pin / default / deactivate** actions in a
   `MobileActionSheet`. Wire every action to the real Overview handlers — do not
   fabricate control-surface tooling.
4. **Empty/loading/error** states must be dock-safe (stage already reserves the
   dock); add bottom padding on the scroll surface like Phases 2/4.
5. **Tests:** add `tests/visual/mobile-overview-phase6.spec.ts` (360/390/430):
   phone marker, no horizontal overflow, slot cards fit width, primary actions
   above the dock, a panel drill-in open/close, and a pin/default/deactivate
   action sheet open/close. Re-run Phase 1–5 mobile specs.
6. **Regression caveat:** desktop snapshot suites are currently in a pre-existing
   baseline-drift state (§25) — don't treat their failures as Phase 6 regressions
   and **do not** update snapshots; verify desktop is unaffected by construction
   (`isPhone`-gated JS + phone-media-gated CSS).
