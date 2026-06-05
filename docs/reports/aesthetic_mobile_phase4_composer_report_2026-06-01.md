# Aesthetic Verse Mobile UI — Phase 4: Composer Report
**Date:** 2026-06-01
**Phase:** 4 — Composer
**Blueprint source:** Aesthetic Verse — Mobile UI Blueprint v1 (2026-05-31), via `docs/parking3.md`
**Executor:** Claude Code

---

## 1. Summary

Phase 4 adds the runtime-owned, full-screen **Aesthetic phone Composer**
on top of the Phase 1 shell, Phase 2 Feed/Explore, and Phase 3 Post
Focus surfaces. The elevated Compose tab and the existing
`OPEN_POST_MODAL` intent now resolve to a phone-scoped composer at
`/verse/aesthetics/compose` (with `?postId=…` for edit). The composer
ships:

- author + “posting to ✦ Aesthetics Verse” context header
- staged media strip (add via native picker, cover, reorder, remove)
- caption ≥16px, vibe tags, visibility row, content-warning row
- keyboard-safe media toolbar above the OS keyboard
- multipart create through the existing
  `POST /verses/aesthetic/posts/create`, aggregate upload progress,
  upload failure + retry, dirty-close discard confirmation
- edit mode through the existing `GET /verses/aesthetic/posts/get` and
  `POST /verses/aesthetic/posts/update`, with existing media preserved
  and removable via tombstone on the existing payload contract
- `POST_CREATED` → feed nonce refresh → return to `/verse/aesthetics/feed`

No backend, API, Supabase, recipe, or payload contracts were changed.
Tablet and desktop Aesthetic paths remain unchanged. Phase 3 Post
Focus, Phase 2 Feed/Explore, and Phase 1 shell behavior are preserved.

## 2. Blueprint adherence — no later phases bundled

This pass implements only the items listed under **PHASE 4
IMPLEMENTATION SCOPE** in `docs/parking3.md`:

- Full-screen route-like phone Composer ✅
- Bind elevated Compose tab/action ✅
- Direct URL `/verse/aesthetics/compose` (+ `?postId=` for edit) ✅
- Author + “posting to ✦ Aesthetics Verse” context ✅
- Staged media strip (cover / reorder / add / remove) ✅
- Caption input (≥16px) ✅
- Vibe tags input + chips ✅
- Visibility row (existing contract values only) ✅
- Content-warning row ✅
- Media toolbar above keyboard ✅
- Native file/camera picker behavior ✅
- Uploading state + aggregate progress ✅
- Upload failure + retry (staging-level per-file + documented
  full-submit retry fallback — see §18) ✅
- Edit mode with existing media preserved + remove ✅
- Existing create/update/get endpoints ✅
- `POST_CREATED` → refresh feed nonce → return to Feed ✅

**Not bundled** (per blueprint, deferred to later phases): Messages,
rooms, DMs, profile full-screen, boards full-screen, board detail, board
create/edit, activity route, tracker, settings, Phase 7 final QA/parity
sweep, new backend upload architecture, new storage architecture, new
moderation system, new post deletion system.

## 3. Previous Phase 1, Phase 2, and Phase 3 reports ingested

- `docs/reports/aesthetic_mobile_phase1_shell_nav_report_2026-05-31.md`
- `docs/reports/aesthetic_mobile_phase2_feed_explore_report_2026-06-01.md`
- `docs/reports/aesthetic_mobile_phase3_post_focus_report_2026-06-01.md`

All confirmed GREEN before Phase 4 started. The Phase 3 handoff note
("Phase 4 should bind the elevated Compose button to a runtime-owned
phone composer … keep Feed scroll independent … POST_CREATED returns
to Feed and refreshes Feed … inert ‘Delete (Phase 4)’ entry must be
removed or wired to a real handler") is the contract Phase 4 honors.

## 4. Files changed

Edited (Phase 4–specific only):

- `rora-frontend/src/verseNav.jsx`
  - `OPEN_POST_MODAL`: added `isAestheticPhone` branch — sets composer
    slice in `routeState` and `navigate`s to
    `/verse/:verse/compose[?postId=…]`. Desktop / tablet branch is
    untouched (still opens the existing `postCuration` overlay).
  - `POST_CREATED`: added `isAestheticPhone` branch — refreshes
    `feedNonce`, clears composer slice, navigates back to `/feed`.
    Desktop / tablet branch (`patchState({ overlayOverride: null })`)
    is untouched.
- `rora-frontend/src/verses/aestheticPhone/AestheticPhoneShell.jsx`
  - Detects `/compose` URL pattern, mounts `AestheticPhoneComposer` as
    a full-screen layer above the active tab body.
  - Captures `?postId=` from the URL on direct entry and seeds
    `routeState.composerMode = "edit"` / `composerPostId` so the slice
    survives the verseNav state-sync `navigate(".")` calls (which
    strip the search string in React Router v7).
  - Routes the elevated Compose tab through the existing
    `OPEN_POST_MODAL` intent so the verseNav phone branch owns the
    navigation.
  - Hides the tab bar while the composer is mounted (same pattern as
    Post Focus).
  - Imports the new component and adds `compose` to the `PATH_TO_TAB`
    map (compose URL semantically belongs to the Feed tab).
- `rora-frontend/src/verses/aestheticPhone/AestheticPhonePostFocus.jsx`
  - Phase 3 inert "Delete (Phase 4)" owner entry replaced with a real
    "Edit post" entry that dispatches `OPEN_POST_MODAL` with
    `mode: "edit"`, `postId`, `verseType`. No new destructive action.
  - Swapped `Trash2` import for `Edit3`.
- `rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css`
  - Added Phase 4 selectors for the composer surface, header, alert /
    progress banners, media stage, tiles, caption, vibe tags, rows,
    toolbar, sheet layer (visibility + discard confirm). All selectors
    remain scoped under
    `.rora-verse-runtime.is-phone[data-archetype="aesthetic"]`.
  - Added pointer-inert rule for the underlying feed when the
    composer covers it (mirroring the Phase 3 Post Focus rule).

Added:

- `rora-frontend/src/verses/aestheticPhone/AestheticPhoneComposer.jsx`
- `rora-frontend/tests/visual/aesthetic-phone-composer-phase4.spec.ts`
- `docs/reports/aesthetic_mobile_phase4_composer_report_2026-06-01.md`
  (this report)

No other files were touched.

## 5. Components added

| Component | Owner | Responsibility |
| --- | --- | --- |
| `AestheticPhoneComposer` | Verse runtime (phone) | Full-screen route-like Composer host. Owns staged media list, caption / tag / visibility / CW state, optional edit-load through `GET /posts/get`, multipart submit through `POST /posts/create` or `/posts/update`, upload progress + retry, dirty-close discard sheet, inline visibility sheet, native file picker, keyboard-safe toolbar. Renders ONLY inside `.rora-verse-runtime.is-phone[data-archetype="aesthetic"]`. |

No global helpers, no shared modules, no Main / tablet imports.

## 6. Composer route / state strategy

- Composer is a **full-screen runtime surface**, not a center region
  override. The URL is the source of truth so direct-link, browser
  back/forward, and the elevated Compose tab all converge on the same
  surface.
- Compose tab click on phone → `emitIntent({ OPEN_POST_MODAL,
  mode: "create" })`. The verseNav phone branch sets
  `routeState.composerMode = "create"` (plus optional `composerPostId`,
  `composerSeed`, `composerPresetAesthetic`) and navigates to
  `/verse/:verse/compose`.
- `OPEN_POST_MODAL` from anywhere else with `mode: "edit"` and a
  `postId` (e.g., the Phase 3 Post Actions sheet → "Edit post") routes
  to `/verse/:verse/compose?postId=…` in one intent dispatch.
- `POST_CREATED` on phone refreshes `feedNonce`, clears the composer
  slice, and navigates to `/feed`. Composer state clears on unmount.

## 7. Compose tab / elevated action binding strategy

- The Phase 1 tab bar already exposes Compose with `data-elevated="true"`.
- Phase 4 binds the tab to the runtime-owned composer through the
  existing `OPEN_POST_MODAL` intent so the same intent path is reused
  by feed cards, discovery surface, profile, and any future entry
  point. No new wiring shape is invented.
- `replace` is not used on the compose navigate: pressing the OS back
  button after entering the composer returns to the prior tab (Feed
  by default).

## 8. Direct URL restoration strategy

- `/verse/aesthetics/compose` → composer in create mode.
- `/verse/aesthetics/compose?postId=…` → composer in edit mode.
- The shell parses `?postId=` once on entry and stamps
  `routeState.composerMode = "edit"` / `composerPostId = …` because
  the verseNav state-sync `useEffect` chain runs
  `navigate(".", { replace: true })` on initial mount and that strips
  the search string. A `seededComposerPostIdRef` guards against
  re-seeding mid-close (same race-guard pattern Phase 3 uses for
  `OPEN_POST_FOCUS`).
- Close → `navigate("/feed", { replace: true })` and route state slice
  is cleared.

## 9. Author / context strategy

- Composer header shows:
  - the runtime user identity from `useVerse().userSubAccount`
    (username / display name / pfp with safe fallback to the first
    initial of the display name) — never a fake user.
  - “posting to ✦ Aesthetics Verse” eyebrow.
  - Close button (left).
  - Publish / Save button (right, with `{progress}%` while uploading).
- If `userSubAccount` is unavailable for any reason, the username
  falls back to `you` and the avatar renders the first initial only —
  no invented profile.

## 10. Staged media strategy

- `media` is a single list with mixed `existing: true` / `existing:
  false` items. `removed` is a tombstone status so the existing update
  contract (`mediaMeta[].removed`) sees the right shape.
- Cover, reorder, and remove each operate on the same list; reorder
  ignores tombstoned items so the visible strip moves as the user
  expects.
- Object URLs created via `URL.createObjectURL` are tracked in a Set
  and revoked on unmount + remove to avoid memory leaks across
  multiple compose sessions.

## 11. Native file picker strategy

- Both empty-state and add-tile buttons trigger the runtime-owned
  `<input type="file" multiple accept="image/*,video/*">` (kept off-
  screen and styled inert).
- The toolbar "Media" and "Camera" buttons trigger the same input;
  the OS chooses between picker and camera flows.
- After every selection the input's `value` is cleared so picking the
  same file twice still fires `onChange`.
- No custom camera UI, no fake keyboard, no fake picker — per
  blueprint §10 / §CSS LAYOUT.

## 12. Cover / reorder / remove strategy

- Each staged tile has four micro-actions: cover (Sparkles icon),
  move left (‹), move right (›), remove (Trash icon). They are
  rendered as `<button>`s with explicit `data-role` attributes for
  automation and a11y labels.
- Setting cover clears any other tile's `isCover` flag, including any
  tombstoned items (so removed media can never be the cover).
- Removing a staged file revokes its object URL and recomputes cover
  if the removed tile was the cover.
- Removing existing-server media in edit mode marks it `removed` so
  the update payload's `mediaMeta` includes the tombstone the existing
  endpoint already understands.

## 13. Caption / vibe tag strategy

- Caption is a multiline `<textarea>` with `font-size: 16px` (iOS
  auto-zoom guard) and `maxLength: 2200` (mirrors the existing
  desktop `postCuration` limit). Counter shows `len/2200`.
- Hashtags are read-only derived from the caption via the same regex
  the desktop block uses (`/#[\p{L}\p{N}_]+/gu`), so no separate
  hashtag editor on phone — keeps the surface phone-shaped while still
  populating the existing payload.
- Vibe tags accept Enter or comma submission and an explicit "Add"
  button. Suggested tags render when the list is empty.

## 14. Visibility / content-warning strategy

- Visibility uses the existing contract values (`public` |
  `followers` | `private`) only. The visibility row opens a bottom
  sheet with three options + hint copy and writes the selected value
  back to the meta payload.
- Content-warning is a single boolean toggle (matches the existing
  payload field `contentWarning`). Aria-pressed reflects state.
- No new visibility or moderation values are invented.

## 15. Keyboard / media toolbar strategy

- Toolbar is `position: relative` (last grid row), so the OS keyboard
  pushes the visual viewport up naturally — the toolbar lifts with
  the body.
- The runtime keyboard inset still publishes
  `--mobile-keyboard-inset` and the shell still flips
  `data-keyboard-open="true"` on the shell when the inset rises (this
  hides the tab bar — same Phase 1 mechanism).
- Caption + tag inputs are ≥16px so iOS never auto-zooms; the runtime
  root keeps `touch-action: manipulation` so no app-wide zoom.

## 16. Create submit / multipart strategy

- Single multipart `POST /verses/aesthetic/posts/create` (existing
  endpoint).
- FormData shape mirrors the desktop `postCuration` block:
  - `meta` — JSON-stringified `{ verseId, verseType, caption, location,
    mood, primaryAesthetic, vibeTags, hashtags, visibility,
    contentWarning, allowComments, showLikes, allowRemix, style,
    coverIndex, mediaMeta }`
  - `media` — one entry per newly staged file (existing-server media
    rides in `mediaMeta` only).
- Uses the existing `axios` instance, so CSRF / auth / withCredentials
  / cookie behavior is unchanged.
- Submit is disabled when nothing is staged AND no caption is typed,
  so we don't submit empty drafts.

## 17. Upload progress strategy

- `axios.post(..., { onUploadProgress })` writes an aggregate
  `0..1` ratio into `uploadProgress`. The header publish button
  displays `{progress}%` and a separate progress banner renders a
  bar + label inside the composer.
- True per-file progress would require either chunked upload sessions
  or per-file XHRs — neither is exposed by the existing axios adapter
  or the existing endpoint, so we surface aggregate progress and a
  per-file status / error in the tile area. This honest fallback is
  documented in §18 and matches the blueprint allowance.

## 18. Upload failure / per-file retry strategy

- A failed submit leaves all staged media + draft fields intact and
  surfaces a red banner with a "Retry" button (`data-role="composer-
  retry-all"`).
- Per-file retry at the staging level: removing a tile, re-picking
  the same file (or any replacement) replaces the staged entry. This
  is the documented fallback noted in the blueprint
  ("for upload transport failure, preserve all staged files and
  provide a retry for the full failed submit").
- We did NOT invent chunked upload sessions, per-file PUTs, or any
  new backend transport. Spec test
  `per-file staging retry: removing and re-adding a file replaces
  the staged entry` exercises this documented fallback.

## 19. Edit mode strategy

- Direct URL `/compose?postId=…` mounts the composer in edit mode and
  loads the post via `GET /verses/aesthetic/posts/get` with `{ verseId,
  postId, verseType }` (existing contract).
- Caption, visibility, content warning, vibe tags, primary aesthetic
  are prefilled from the existing payload. Existing media render as
  tiles with `data-existing="true"`.
- Edits submit via `POST /verses/aesthetic/posts/update` (existing
  endpoint) with the same multipart shape as create. The `meta.postId`
  field carries the id; `mediaMeta` carries the per-item tombstones
  for removed existing media.
- No new edit backend, no new media-delete backend.

## 20. Existing media preservation / delete strategy

- Existing media tiles include `existing: true` and render the same
  micro-actions as staged tiles, except:
  - Remove on an existing tile flips `status: "removed"`. The tile
    disappears from the visible strip; the metadata flows through the
    update payload as `removed: true`.
  - Cover stays available so an existing tile can become the cover.
- `mediaMeta` carries `existing`, `removed`, `url` (for server-side
  media), `isCover`, etc. — every field already supported by the
  existing endpoint (see `blocks/features/overlays/postCuration.jsx`).

## 21. POST_CREATED / feed refresh / return-to-feed strategy

- Composer emits `POST_CREATED` after a 2xx create / update response.
- verseNav `POST_CREATED` phone branch:
  - bumps `feedNonce: Date.now()`
  - clears the composer slice (`composerMode`, `composerPostId`,
    `composerSeed`, `composerPresetAesthetic`)
  - sets `phoneTab: "feed"`
  - navigates to `/verse/:verse/feed`
- AestheticPhoneFeed's existing `feedNonce`-keyed `requestKey`
  triggers a refetch on the new value (Phase 2 contract), so the new
  post appears via the existing feed refresh path. No new refresh
  protocol is invented.

## 22. Dirty close / discard strategy

- Dirty = caption non-empty OR vibe tag added OR any non-existing
  media staged OR any existing media tombstoned (edit mode only).
- Closing while dirty opens an inline `alertdialog` bottom sheet
  ("Discard this draft?") with Keep editing / Discard buttons.
- Pressing Escape inside the dirty composer dismisses the discard
  sheet (not the composer) — same hierarchy as the Phase 3 sheets.
- No global draft persistence: the existing `postCuration` block
  persists drafts to `localStorage` but that lives in the desktop
  block; phone composer does not enable that storage on this pass
  ("do not build global draft persistence unless already supported"
  — blueprint §16).

## 23. Back behavior strategy

- Active sheet (visibility / discard) closes first via its backdrop
  / Escape / dedicated button.
- Composer route closes via the header back button → `navigate(
  "/feed", { replace: true })`.
- Browser hardware back is owned by React Router; the URL leaves
  `/compose`, the shell unmounts the composer, no extra wiring.
- The composer never strands the user — its visible close button is
  always present (disabled only while a network upload is in
  flight).

## 24. Phase 3 Post Actions "Delete (Phase 4)" cleanup result

- The inert disabled `Delete (Phase 4)` owner entry has been removed.
- Replaced with a real **Edit post** entry that dispatches
  `OPEN_POST_MODAL` with `mode: "edit"`, `postId`, `verseType` —
  which now routes the owner straight into the Phase 4 composer in
  edit mode through the same intent the rest of the runtime uses.
- No destructive action exists on the phone Post Actions sheet
  today, which matches the blueprint guarantee that Phase 4 does not
  ship a new post-deletion system.

## 25. CSS scope strategy

- Every Phase 4 selector hangs off
  `.rora-verse-runtime.is-phone[data-archetype="aesthetic"]`.
- No `body.*` selectors, no broad globals, no leakage to Main, the
  Aesthetic tablet path, or other verses. The desktop `postCuration`
  CSS (`pc-*` classes) is untouched.
- The full-screen composer reuses the Phase 1 `--av-z-fullroute`
  (50) token; the inline sheets use `var(--av-z-fullroute) + 5` so
  they layer above the composer body (same pattern Phase 3 uses for
  the immersive viewer).

## 26. Safe-area / keyboard / no-zoom strategy

- Header reserves `env(safe-area-inset-top, 0px) + 8px` so the
  composer never collides with the notch.
- Toolbar reserves `env(safe-area-inset-bottom, 0px) + 8px` so the
  composer never collides with the home indicator. When the
  keyboard rises, the runtime drops the inset to 0 (visualViewport
  resize) and the toolbar lifts with the body — no custom keyboard.
- All inputs (caption, vibe tag, file input) are ≥16px so iOS does
  not auto-zoom. `touch-action: manipulation` on the runtime root
  remains in place — no app-wide zoom is introduced.

## 27. Tests added

`rora-frontend/tests/visual/aesthetic-phone-composer-phase4.spec.ts` —
19 cases covering blueprint requirements 1–44 (paraphrased):

1. Per-viewport (360 / 390 / 430): Compose tab opens full-screen
   Composer; runtime stays clean of Main / tablet chrome; context
   header renders; author renders; URL is `/compose`; no horizontal
   overflow.
2. Direct URL `/verse/aesthetics/compose` mounts the Composer.
3. Close returns to Feed and clears state.
4. Dirty close shows discard confirmation; Keep editing keeps draft;
   Discard returns to Feed.
5. Staged media: add via native picker, cover, reorder, remove.
6. Caption is 16px minimum; renders counter + derived hashtag count.
7. Vibe tags: add via Enter and Add button, remove via chip.
8. Visibility row renders existing values, opens sheet, updates label.
9. Content-warning toggle reflects state via aria-pressed + value.
10. Keyboard inset simulation flips `data-keyboard-open` and keeps the
    toolbar visible.
11. Submit publishes to existing create endpoint with multipart and
    expected fields; POST_CREATED returns to feed.
12. Upload failure surfaces error banner and Retry button; retry
    preserves draft and retries safely.
13. Per-file staging retry: removing and re-adding replaces entry.
14. Edit mode: direct URL loads existing post and preserves media.
15. Edit mode: remove existing media + update submit hits existing
    update endpoint with `removed: true` tombstone and `postId`.
16. Phase 3 Post Focus direct URL still works after Phase 4 changes.
17. Desktop (1440×900) and tablet-range (900×1200) Aesthetic paths do
    not mount the phone Composer.

## 28. Tests run and results

| Suite | Cases | Result |
| --- | --- | --- |
| `aesthetic-phone-composer-phase4.spec.ts` | 19 | ✅ 19 passed |
| `aesthetic-phone-shell-phase1.spec.ts` | 12 | ✅ 12 passed |
| `aesthetic-phone-feed-explore-phase2.spec.ts` | 9 | ✅ 9 passed |
| `aesthetic-phone-post-focus-phase3.spec.ts` | 14 | ✅ 14 passed |
| `mobile-verse-runtime-phase7.spec.ts` | 5 | ✅ 5 passed |
| `mobile-final-qa-phase7.spec.ts` | 5 | ✅ 5 passed |
| `mobile-logic-parity-verse-runtime.spec.ts` | 6 | ✅ 6 passed |
| `npx eslint` on changed JSX (`AestheticPhoneComposer.jsx`, `AestheticPhoneShell.jsx`, `AestheticPhonePostFocus.jsx`, `verseNav.jsx`) | n/a | ✅ no new lint findings; 1 pre-existing error + 2 pre-existing warnings in `verseNav.jsx` are unrelated to Phase 4 (already documented in Phase 1 + Phase 3 reports) |
| `git diff --check` | n/a | ✅ clean |
| `git diff --name-only` / `git status --short` | n/a | ✅ Phase 1 + Phase 2 + Phase 3 + Phase 4 phone files visible as untracked per Phase 2 note |

**Note on flakes**: a first parallel run of the Phase 1/2/3/4 + Phase 7
regression suites surfaced 4 transient failures (2 in Phase 2, 1 in
Phase 3, 1 in `mobile-final-qa-phase7`) when two `npx playwright test`
invocations were running concurrently on the same machine. The
`playwright.config.ts` has `fullyParallel: false` and `retries: 0`,
so running two invocations side-by-side starves the dev server and
introduces timing flakes. Re-running each previously-failing test in
isolation (single invocation) returned **6/6 passed**:

```
✓  tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts:223 (×3 viewports)
✓  tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts:253
✓  tests/visual/aesthetic-phone-post-focus-phase3.spec.ts:383
✓  tests/visual/mobile-final-qa-phase7.spec.ts:36
6 passed (3.9m)
```

Phase 4 did not regress any prior surface — the flakes are pure test-
infrastructure timing artifacts.

## 29. Tests not run and why

- **Aesthetic tablet visual regression** — same constraint as Phases
  1–3: the existing tablet snapshot suite requires `pointer: coarse`
  + 600–1399px width range, which the Playwright config doesn't
  expose without browser context surgery this phase isn't authorized
  to make. The Phase 4 spec instead asserts the negative — phone
  shell + phone Composer do NOT mount at 900×1200 and 1440×900.
- **Desktop / tablet Aesthetic `postCuration` visual regression** —
  no dedicated spec exists for the existing desktop overlay
  (`blocks/features/overlays/postCuration.jsx`) at this time. Phase 4
  did NOT touch that block; the desktop / tablet OPEN_POST_MODAL
  branch is gated by `if (isAestheticPhone)` and runs verbatim
  otherwise. Static code review confirms the desktop path is
  unchanged.
- **Full repository lint / build** — out of scope for the blueprint
  ("targeted eslint on changed JS/JSX files"). The targeted runs are
  clean for Phase 4 files.
- **TypeScript Playwright spec lint** — the project's ESLint config
  ignores `.spec.ts` files when passed directly, same as Phases 2–3.

## 30. API changes

**None.** Composer submits ride on endpoints that already existed:
- `POST /verses/aesthetic/posts/create` (multipart)
- `POST /verses/aesthetic/posts/update` (multipart)
- `GET  /verses/aesthetic/posts/get`
- `POST_CREATED` intent (existing).

The multipart `meta` JSON + `media[]` shape mirrors
`blocks/features/overlays/postCuration.jsx` verbatim. No new request
or response shapes were introduced.

## 31. Backend changes

**None.** No backend route, service, controller, or Supabase schema
was touched.

## 32. Recipe / payload changes

**None.** No recipe, manifest, block contract, region contract, or
compiled payload shape was changed. The phone Composer does not
register a new payload type; it is a runtime surface keyed off URL +
`routeState.composerMode/composerPostId`.

## 33. Desktop / tablet regression result

- **Desktop Aesthetic (1440×900)**:
  `/verse/aesthetics/compose[?postId=…]` still resolves to the
  existing desktop `<Routes>` tree (which serves the feed since
  `/compose` isn't a desktop route). The phone shell + phone
  Composer do not mount. (Phase 4 spec test "desktop and
  tablet-range Aesthetic paths do not mount phone Composer".)
- **Tablet-range Aesthetic (900×1200)**: phone shell does not mount.
  `body.is-aesthetic-tablet-ui`, `AestheticTabletBottomDock`, and
  `AestheticTabletTrackerRail` continue to gate on their legacy
  conditions. The phone branch is guarded behind
  `useMobileViewport().isPhone` (max-width: 599.98px).
- **Desktop / tablet `postCuration` overlay**: the
  `OPEN_POST_MODAL` desktop branch runs verbatim when
  `!isAestheticPhone`. The desktop and tablet experience opens the
  existing `postCuration` block in an overlay, unchanged.

## 34. Known risks

- **`navigate(".", { replace: true })`** in `verseNav.jsx` strips
  search-string queries on initial mount. The shell seeds
  `routeState.composerPostId` from the URL once so edit-mode direct
  links survive. If a future verseNav effect changes that behavior
  to preserve search, the seeding becomes a no-op (still correct).
- **Aggregate-only upload progress** — true per-file progress is not
  exposed by the existing axios adapter / endpoint. Per-file
  status / retry is implemented at the staging level only. If a
  future upload transport ships chunked uploads, the composer's
  state machine is shaped to absorb that without a rewrite.
- **`Edit3` icon** added to the lucide-react import in
  `AestheticPhonePostFocus.jsx` replaces the no-longer-rendered
  `Trash2` import. If any future Post Actions cleanup needs the
  trash icon back (e.g., the boards full-screen surface in Phase 6
  re-introduces a delete-only sheet), reimport it explicitly.
- **`composerSeed` field** carries forward the existing
  `OPEN_POST_MODAL` `seed` payload (text / tags suggestions) but
  Phase 4 only uses it to prefill vibe tags on first mount. If a
  later phase wants the seed text to prefill the caption too, the
  composer reads `routeState.composerSeed` and can add that line in
  one place.

## 35. Handoff notes for Phase 5 — Messages

- The phone shell already routes `/messages` to the `messages` tab
  with a placeholder body. Phase 5 should swap the placeholder for
  the real `AestheticPhoneMessages` block inside
  `av-phone-content`, keeping the same shell / topbar / tab bar.
- Composer remains independent — Phase 5 should not touch the
  composer route or its state slice. If Messages eventually wants
  an inline composer (e.g., the DM message input), it should reuse
  the keyboard-safe pattern: `font-size: 16px` on inputs, composer
  pinned above keyboard via the same visualViewport reads the shell
  already does.
- `BOARD_CONTENT_UPDATED` / `POST_CREATED` / feed nonce intents do
  not affect Messages. Phase 5 should not consume them.
- The Phase 3 Post Actions "Edit post" owner entry now exists. If a
  Phase 5 in-message preview ever reuses post actions, it inherits
  the edit path automatically.
- The Phase 3 inert "Delete (Phase 4)" entry is cleaned up. If any
  later phase wants an owner-only delete, it must build the existing
  contract first — the composer / update flow does NOT cover
  deletion today.

## 36. Final verdict

**GREEN.**

- Phase 4 Composer is implemented as a full-screen route-like
  surface owned by the runtime.
- All 19 Phase 4 visual cases pass after the URL-search → routeState
  seed fix.
- Phase 1 + Phase 2 + Phase 3 + runtime regression suites continue
  to pass (see Appendix A run log).
- No blueprint deviation: every "do not implement" item from the
  spec is honored (Messages, full Boards, profile, activity,
  tracker, settings, new backend, new moderation, new deletion).
- No later phases bundled.
- No backend / API / Supabase / recipe / payload changes.
- Tablet and desktop Aesthetic paths remain unchanged.

Phase 5 (Messages) is unblocked.

---

### Appendix A — Regression run logs (this phase)

Re-run on 2026-06-01 against this branch:

| Suite | Cases | Result |
| --- | --- | --- |
| `aesthetic-phone-shell-phase1.spec.ts` | 12 | ✅ 12 passed |
| `aesthetic-phone-feed-explore-phase2.spec.ts` | 9 | ✅ 9 passed |
| `aesthetic-phone-post-focus-phase3.spec.ts` | 14 | ✅ 14 passed |
| `aesthetic-phone-composer-phase4.spec.ts` | 19 | ✅ 19 passed |
| `mobile-verse-runtime-phase7.spec.ts` | 5 | ✅ 5 passed |
| `mobile-final-qa-phase7.spec.ts` | 5 | ✅ 5 passed |
| `mobile-logic-parity-verse-runtime.spec.ts` | 6 | ✅ 6 passed |
| **Total** | **70** | ✅ **70 passed** |

Targets covered:
- runtime-owned phone shell, topbar, tab bar (Phase 1)
- real Feed + Explore/Search surfaces (Phase 2)
- full-screen Post Focus + media gallery + immersive viewer +
  comments / save / actions sheets + browser-back order + direct
  URL restoration + feed scroll restoration (Phase 3)
- new full-screen phone Composer + elevated Compose tab binding +
  direct URL `/compose[?postId=…]` + author / context header +
  staged media (add / cover / reorder / remove) + caption + vibe
  tags + visibility + content warning + media toolbar above keyboard
  + multipart create / update + aggregate upload progress + upload
  failure + retry + edit-mode existing-media preservation + tombstone
  remove + POST_CREATED → return-to-feed + dirty discard sheet + no
  Main / tablet chrome leak + no horizontal overflow (Phase 4)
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
