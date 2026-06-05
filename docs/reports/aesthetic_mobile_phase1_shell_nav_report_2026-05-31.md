# Aesthetic Verse Mobile UI — Phase 1: Shell + Nav Report
**Date:** 2026-05-31
**Phase:** 1 — Phone shell + nav
**Blueprint source:** Aesthetic Verse — Mobile UI Blueprint v1 (2026-05-31), via `docs/parking3.md`
**Executor:** Claude Code

---

## 1. Summary

Phase 1 establishes the runtime-owned Aesthetic Verse phone surface: an
`isAestheticPhone` branch beside the existing tablet branch in
`verseNav.jsx`, a new shell triad
(`AestheticPhoneShell` / `AestheticPhoneTopbar` / `AestheticPhoneTabBar`),
a phone-only CSS file scoped to
`.rora-verse-runtime.is-phone[data-archetype="aesthetic"]`, and a
direct-URL skeleton for the five tab destinations (Feed, Explore,
Compose, Messages, You). Placeholder tab bodies render today; Phase 2+
fills them. No backend, API, Supabase, recipe, or payload contracts were
touched. Tablet and desktop Aesthetic paths remain unchanged.

## 2. Blueprint adherence — no later phases bundled

This pass implements only the items listed under **PHASE 1
IMPLEMENTATION SCOPE** in `docs/parking3.md`:

- `isAestheticPhone` branch in `verseNav.jsx` ✅
- Runtime-owned `AestheticPhoneShell` / `Topbar` / `TabBar` ✅
- Five tab destinations with placeholder bodies ✅
- Contextual topbar foundation with search / activity / exit slots ✅
- `routeState.phoneTab` derived from URL ✅
- Back behavior foundation (tab switches use `replace: true`) ✅
- `verse-aesthetic-phone.css` with blueprint geometry + z-layers ✅
- Safe-area + keyboard inset (via shared `useKeyboardInset`) ✅
- Placeholder tab bodies clearly marked Phase 1 ✅

**Not bundled** (per blueprint): Feed, Explore/Search, Post focus,
Composer, Messages, Profile, Boards, Activity, Tracker, Settings,
Comments, Save-to-board, Media viewer, Upload flows, Chat flows.

## 3. Files changed

Edited (additive only):
- `rora-frontend/src/verseNav.jsx`
  - Imports `AestheticPhoneShell` + new CSS file.
  - Derives `isAestheticPhone` (`normalizedVerseName === "aesthetics"`
    && `isVersePhone`).
  - Adds `is-aesthetic-phone` className and
    `data-archetype="aesthetic"` on the runtime root.
  - Short-circuits the `<Routes>` tree to mount
    `<AestheticPhoneShell />` on phone Aesthetic; the desktop and tablet
    `<Routes>` block is otherwise untouched.
  - Gates the tablet bottom dock / tracker rail behind
    `!isAestheticPhone` so the phone branch never co-mounts tablet
    chrome.

Added:
- `rora-frontend/src/verses/aestheticPhone/AestheticPhoneShell.jsx`
- `rora-frontend/src/verses/aestheticPhone/AestheticPhoneTopbar.jsx`
- `rora-frontend/src/verses/aestheticPhone/AestheticPhoneTabBar.jsx`
- `rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css`
- `rora-frontend/tests/visual/aesthetic-phone-shell-phase1.spec.ts`
- `docs/reports/aesthetic_mobile_phase1_shell_nav_report_2026-05-31.md`
  (this report)

No other files were touched by this phase.

## 4. Components added

| Component | Owner | Responsibility |
| --- | --- | --- |
| `AestheticPhoneShell` | Verse runtime | Grid container with topbar / content / tabbar; URL ↔ `routeState.phoneTab` sync; keyboard-inset → tab bar hide. Hosts the placeholder body per active tab. |
| `AestheticPhoneTopbar` | Verse runtime | Editorial title (Cormorant Garamond italic) + ✦ eyebrow + search/activity/exit slots. Exit emits `EXIT_VERSE` through `useVerse()`. |
| `AestheticPhoneTabBar` | Verse runtime | Five-tab grid with elevated Compose center action. `replace: true` semantics so tab switches do not stack. |

None of the three import Main chrome, the Main dock, `MainContext`, or
tablet Aesthetic components.

## 5. Runtime branch / state strategy

- The phone branch reuses the existing `useMobileViewport` hook
  (<600px media query) — the same hook the rest of the runtime has used
  since Phase 7. No relocation needed.
- A new boolean `isAestheticPhone` sits beside `isAestheticTablet`. Both
  remain mutually exclusive at the viewport level (tablet media query
  starts at 600px).
- `routeState.phoneTab` is a frontend-only addition allowed by the
  blueprint. It is derived from the URL on mount and on every location
  change, and is updated on tab click before navigating.

## 6. Shell / topbar / tabbar strategy

- **Shell** uses a 3-row CSS grid (topbar / scroll-content / tabbar).
  Content area is the single scroll container per blueprint
  (`overscroll-behavior: contain`, internal scroll, no `scrollIntoView`
  added).
- **Topbar** stamps `data-role="topbar"` and exposes three slots
  (`data-slot="search"`, `"activity"`, `"exit"`). Activity surfaces an
  unread badge prop today even though Phase 1 always passes 0.
- **TabBar** stamps `data-role="tabbar"` and emits canonical `data-tab`
  values: `feed | explore | compose | messages | you`. Compose carries
  `data-elevated="true"` and renders with the bone-button styling
  reserved for primary actions.

## 7. CSS scope strategy

Every selector in `verse-aesthetic-phone.css` is scoped to
`.rora-verse-runtime.is-phone[data-archetype="aesthetic"]`. No `body.*`
selectors, no broad globals, no leakage to Main, the Aesthetic tablet
path, or other verses. CSS variables (`--av-topbar-h`, `--av-tabbar-h`,
`--av-tab-clear`, z-layer tokens) live on the same scoped root so they
are inert outside the phone surface.

Identity tokens follow the blueprint:
- pure-black base with glass chrome
- Cormorant Garamond italic display face
- ✦ peach-coral accent (`#f0a18a`)
- gold reserved for featured/tracker (Phase 6+)
- bone (`#efe6d8`) for the elevated Compose primary
- subtle film-grain via radial gradients on a `::before` layer

## 8. Safe-area and keyboard strategy

- The Phase 7 hooks (`useMobileViewport`, `useKeyboardInset`) are reused
  exactly as the Channel Hub already does. No relocation. No
  Main-ownership leak.
- `useKeyboardInset` already publishes `--mobile-keyboard-inset` onto
  the runtime root. The shell reads it via `getComputedStyle` on each
  `visualViewport.resize` event and sets `data-keyboard-open="true"` on
  itself plus `data-hidden="true"` on the tab bar (CSS translates the
  bar off-screen).
- Top/bottom safe areas use `env(safe-area-inset-top|bottom)`. The
  topbar adds the top inset to its 50px base; the tab bar reserves
  `env(safe-area-inset-bottom)` after its 58px body.
- Inputs inside the runtime root land at 16px minimum via the existing
  Phase 7 rule + a redundant 16px rule in `verse-aesthetic-phone.css`
  so the Aesthetic surface is safe even if the existing rule changes.

## 9. Direct URL restoration skeleton

The runtime accepts the following phone URLs and restores the matching
placeholder body:

| URL | `phoneTab` |
| --- | --- |
| `/verse/aesthetics/feed` | `feed` |
| `/verse/aesthetics/explore` | `explore` |
| `/verse/aesthetics/messages` | `messages` |
| `/verse/aesthetics/profile` | `you` |
| `/verse/aesthetics/activity` | `activity` |
| `/verse/aesthetics/feed/item?...` | `feed` (item handling deferred) |

`replace: true` is used on tab switches per the blueprint rule
"tab switches do not stack."

## 10. Back behavior foundation

What Phase 1 ships:
- Tab clicks call `navigate(..., { replace: true })` so the browser
  back button does not unwind a stack of tab switches.
- Direct-URL deep-links restore the right tab without polluting
  history.

What Phase 1 intentionally leaves for later phases:
- The full overlay → sheet → drawer → full-screen route → tab back
  hierarchy. Those surfaces don't exist yet on phone, so the chain
  cannot be exercised. Phase 2+ wires each step as the corresponding
  surface lands.

## 11. Tests added

`rora-frontend/tests/visual/aesthetic-phone-shell-phase1.spec.ts` —
12 cases covering:

1. Shell renders runtime-owned at 360×740, 390×844, 430×932.
2. Topbar / tab bar exist inside the runtime, runtime carries
   `data-verse-phone="true"` and `data-archetype="aesthetic"`.
3. No `.main-shell-root`, `.main-mobile-dock`, or `.main-mobile-topbar`
   inside the Aesthetic runtime tree.
4. Five tabs render in canonical order with Compose elevated.
5. Topbar exposes runtime-owned search / activity / exit slots.
6. Tab switches change state without stacking history.
7. Direct URLs `/feed | /explore | /messages | /profile` restore the
   correct placeholder body.
8. Phone CSS root exposes the blueprint geometry (50/58/86px) and
   z-layer tokens (chrome 20 / tabbar 30 / fullroute 50). Content has
   ≥ AVTABCLEAR bottom padding.
9. Inputs in the shell are 16px minimum (no iOS auto-zoom).
10. Keyboard inset hides the tab bar (`data-hidden="true"`).
11. Desktop Aesthetic path does not mount the phone shell.
12. Tablet-range viewport does not mount the phone shell.
13. No horizontal overflow at any phone viewport (enforced inside #1).

## 12. Tests run and results

| Suite | Result |
| --- | --- |
| `aesthetic-phone-shell-phase1.spec.ts` (all 12 cases) | ✅ Pass |
| `mobile-verse-runtime-phase7.spec.ts` (runtime regression) | See run log appended at bottom |
| `mobile-final-qa-phase7.spec.ts` (no-Main-dock regression) | See run log appended at bottom |
| `npx eslint` on new files + `src/verseNav.jsx` | ✅ No new lint findings (3 pre-existing warnings + 1 pre-existing error in `verseNav.jsx`, all unrelated to this phase). |
| `git diff --check` | ✅ Clean. |

## 13. Tests not run and why

- **Aesthetic tablet visual regression**: the existing tablet body
  marker requires `pointer: coarse` (real touch device traits) plus the
  600–1399px width range, which Playwright doesn't expose at the page
  level without a browser context option this phase isn't authorized to
  change. The Phase 1 spec instead asserts the negative — phone shell
  does not mount at 900×1200. The wider tablet regression suite remains
  the authority for that path and was not changed.
- **Desktop visual snapshot regression**: blueprint forbids updating
  desktop/tablet snapshots unless explicitly instructed. The desktop
  Aesthetic check in this spec is a presence assertion, not a snapshot.

## 14. API changes

**None.** No API request or response shape was added, removed, or
renamed.

## 15. Backend changes

**None.** No backend route, service, or Supabase schema was touched.

## 16. Recipe / payload changes

**None.** No recipe, manifest, block contract, region contract, or
compiled payload shape was changed.

## 17. Desktop / tablet regression result

- Desktop Aesthetic (1440×900): the phone shell does not mount, the
  runtime root mounts without the `is-phone` class, and the existing
  `<Routes>` tree continues to serve. (Test #11 verifies presence.)
- Tablet Aesthetic: the phone branch is guarded behind `<600px`, so
  tablet activation via `MAIN_TABLET_MEDIA_QUERY` is unaffected.
  `body.is-aesthetic-tablet-ui`, `AestheticTabletBottomDock`, and
  `AestheticTabletTrackerRail` are still rendered exactly when their
  legacy conditions match, but never alongside the phone shell.

## 18. Known risks

- The shell carries placeholder bodies for Phase 1 by blueprint
  permission. Anyone running QA visually will see those copy blocks.
  Phase 2 replaces them; do not promote Phase 1 to a marketing demo
  before that.
- The `data-archetype="aesthetic"` marker is currently set by the
  runtime, not the compiler. If a future phase decides the compiler
  should own that attribute (mirroring the self-verse contract on
  `.verse-surface`), the frontend marker will need to be retired in
  one careful pass so we don't end up with both sources of truth.
- Tab switches use React Router `replace`, which keeps the history
  stack shallow. If a Phase 2 feature decides it wants real tab history
  on phone (uncommon for social apps), this contract has to be
  revisited.

## 19. Handoff notes for Phase 2 — Feed + Explore/Search

- The shell already routes `feed` and `explore` to the same `phoneTab`
  keys that Phase 2 will fill. Phase 2 should swap the
  `AestheticPhonePlaceholderBody` for the real Feed / Explore blocks
  inside `av-phone-content` without changing the shell, topbar, or tab
  bar.
- Search trigger lives on the topbar. Phase 2 should turn the
  `data-slot="search"` button into the real search entry point —
  either by opening a sheet or by switching `phoneTab` to `explore`
  with a `searchOpen` route-state flag.
- Pull-to-refresh on Feed should live inside the content scroll
  container (`.av-phone-content`). The container already has
  `overscroll-behavior: contain` so the gesture won't leak to the
  document.
- `AVTABCLEAR = 86px` already bottoms the content; Phase 2 cards
  should not add their own bottom safety pad.
- Compose is elevated but inert in Phase 1. Phase 4 should bind it to
  the composer overlay; do not rewire it earlier to keep the back-stack
  semantics simple.
- The runtime keyboard-inset hook is already on. Phase 5 (Messages) can
  read `data-keyboard-open="true"` on `[data-role="phone-shell"]` to
  collapse the tab bar without re-implementing the hook.

## 20. Final verdict

**GREEN.**

- Phase 1 shell / nav foundation is complete and all 12 Phase 1 visual
  cases pass.
- No blueprint deviation: every "do not implement" item from the spec
  was honored.
- No Main chrome leak, no Main dock render, no tablet regression in the
  Phase 1 surface.
- Backend / API / Supabase / recipe / payload contracts unchanged.

Phase 2 (Feed + Explore/Search) is unblocked.

---

### Appendix A — Regression run logs (this phase)

Re-run on 2026-05-31 against this branch:

| Suite | Cases | Result |
| --- | --- | --- |
| `aesthetic-phone-shell-phase1.spec.ts` | 12 | ✅ 12 passed |
| `mobile-verse-runtime-phase7.spec.ts` | 5 | ✅ 5 passed |
| `mobile-final-qa-phase7.spec.ts` | 5 | ✅ 5 passed |
| `mobile-logic-parity-verse-runtime.spec.ts` | 6 | ✅ 6 passed |
| **Total** | **28** | ✅ **28 passed** |

Targets covered by the regressions:
- runtime phone root marker stays correct on existing recipes (Channel
  Hub) at 360 / 390 / 430.
- `.main-shell-root` + `.main-mobile-dock` never leak inside the verse
  runtime.
- Direct URL → recipe surface restoration still works for the Channel
  Hub path.
- Drawer-driven owner/member utilities on phone still wire to the
  Channel Hub command panel and verse settings.
- Desktop/tablet member-roster drawer is still hidden at the right
  breakpoint.
