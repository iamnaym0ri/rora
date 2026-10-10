# Aesthetic Verse desktop + tablet refinement — implementation report

Date: 2026-10-09 → 2026-10-10, with a coordinator-review closure pass on 2026-10-10 (§12) · Executor: Claude Code session (Claude Fable 5.1; the closure pass ran on Claude Opus 5.5 in the same session) · Coordinator: owner + ChatGPT coordinating session
Brief: `docs/parking3.md` · Evidence: `docs/reports/aesthetic-desktop-tablet-refinement-2026-10-09-evidence/` · Status JSON: `docs/reports/aesthetic-desktop-tablet-refinement-2026-10-09-status.json`

## 1. Outcome and identities

**Status: `AESTHETIC_DESKTOP_TABLET_UI_READY_FOR_COORDINATOR_REVIEW`.** Every gate in the brief is met with evidence, except the two this sandbox cannot produce: WebKit rendering and a physical tablet. Those two are declared, not claimed; `…-evidence/webkit-review-handoff.md` reproduces the evidence in WebKit.

**Coordinator review closure (2026-10-10, §12).** The review found that a phone held in landscape, which the untouched classification routes to the tablet branch, had received this work. That path is now held to R2: 180 of 180 matched protection states are preserved across both browsers, and the phone guard is 63/63 identical in each browser. The tablet discovery drawer and hide menu (L-18, L-19) are fixed on the target tablet. The large-screen results are reproduced pixel-for-pixel: 88 of 88 curated pairs.

| Identity | Value |
|---|---|
| Base (exact combined candidate R2) | `1605270d40847ee95a9d9c869b7c0fa3496cd683` |
| Base frontend tree | `21f1ab9f43597c8418f3456e8425e307145f4cd1` |
| Branch | `fable/aesthetic-desktop-tablet-parity` (worktree `/home/iamnaym0ri/projects/rora-aesthetic-parity`) |
| **Final source head** (last commit outside `docs/`) | **`1c37a9ed053d366d28723897a6038185245cf548`** |
| **Frontend tree at the final source head** | **`17418ef8dfb86495a2dc2fb25cdf1c84068dba7f`** |
| Publication head | The commit that adds this version of the report. It is the single child of the final source head and changes only `docs/`, so its frontend tree is the one above. A file cannot contain its own commit hash, so the full SHA is given in the completion message and in the owner's roraDev receipt. It equals `git rev-parse origin/fable/aesthetic-desktop-tablet-parity` |
| Reviewed head (coordinator review input) | `65f696f5cfddb47efe7b8436e99fd0bc58d1e33b`, whose documentation head was `8c025bfb22870a83d2d751b6f48391cd35601a69` (frontend tree `a6dca563779d3e2854a19459f6d39dd8e1155290`) |
| Implementation | `a7f3192ce997c036d77661718dc826a02ddff702` feat(aesthetic): desktop and tablet carry the phone design language |
| Harness + tests | `52ef614570c9fa3a8b8c9bd46f5cb0de7cafe95a` test(aesthetic): large-screen harness, capture matrices and parity checks |
| Legal re-record | `07c71d64acdfe3c09afa875d02c63f510c9ec011` fix(legal): re-record 1 source binding changed by the Aesthetic desktop/tablet refinement |
| Harness corrections | `a8c1c633ebfa28f22f482f45b23dd7455647687e` (L-28) · `ce51314357c56e8b21d9c7d0cc4b4d3222f1fe58` (L-29) · `ebdbc0c473c31dcdc524f105b279b1ca66580174` (L-30) |
| Documentation (review round) | `8c025bfb22870a83d2d751b6f48391cd35601a69` · `65f696f5cfddb47efe7b8436e99fd0bc58d1e33b` |
| Closure: phone-landscape gate (L-31, L-34) | `67c0c18165e46eecdc6144240570c11ba00af066` fix(aesthetic): keep a phone held in landscape on R2's tablet path |
| Closure: L-18 / L-19 | `0ffcd220d34d6b4e22df68a775a4f0df36ca0c1b` fix(aesthetic): tablet discovery drawer and hide menu dismissal (L-18, L-19) |
| Closure: protection checks, WebKit script | `8a27ebc1365086680b8068dd98130c95f22c3442` test(aesthetic): phone-landscape protection checks and a WebKit review script |
| Closure: legal re-record | `1c37a9ed053d366d28723897a6038185245cf548` fix(legal): re-record 1 source binding changed by the phone-landscape preservation |
| Baseline capture worktree | `/home/iamnaym0ri/projects/rora-aesthetic-baseline` (detached at R2; untracked harness copies only) |

What was done, in one paragraph: the desktop and tablet Aesthetic Verse now use the phone's design system — the same near-black base and ember/gold/bone roles, Playwrite IS display at light weights over Inter micro-labels, the 8/10/12/14/18px radius family with pill actions, hairline borders and `blur(18px) saturate(140%)` glass chrome, on-media chips, the 120–220ms motion curves, the state-box/skeleton/refreshing vocabulary, and the eyebrow-over-section-title identity — expressed in layouts that use the larger canvas (three-column feed with a masonry that breathes, a container-sized post-focus stage, a floating labelled tab-bar dock on tablet). Every new rule is scoped under a marker that the phone branch never renders and that a phone held in landscape no longer receives (§12).

The phone source, dependency graph, breakpoints and rendered output are unchanged. That covers a phone in portrait, a phone held in landscape, rotation between the two, and zoom and phone-user-agent states. It is proven by matched R2-against-branch captures that compare pixels, DOM, markers and stylesheet reach.

## 2. Routes, layouts and surfaces reviewed

The live predefined payload (`verses.compiled_payload` for verse_id 1, read-only SELECT; saved as `rora-frontend/tests/visual/aesthetic-large-screen.fixture.json`) has three routes: `feed` (grid 320/360: navbar topbar, `aestheticDiscovery` left, `aestheticFeed` centre, `chatLobby` + tracker card right), `messages` (chat layout, legacy `messages` block) and `settings` (grid: navbar topbar, vertical navbar, `settings`). Profile, explore, post focus, chat room, DM threads and board views are region overrides on the feed grid; the expanded profile, user overlay, tracker, activity, composer and board creation are overlays. Tablet renders `routes.feed` for every section and swaps the centre (explore / tablet messages / tablet board / profile / viewer / viewProfile / viewBoard) with a dock and a tracker rail. Form-factor selection is unchanged: phone `(max-width: 599.98px)`; tablet `(min-width: 600px) and (max-width: 1099px)` or 600–1399px with coarse pointer / no hover; desktop otherwise.

Reviewed (before and after, controlled fixtures): feed (populated, filtered, searched, hide mode, keyboard focus), explore, post focus (open, Escape), profile (right rail), expanded profile, tracker overlay, composer, activity popover, user overlay, chat room (entered), private messages, messages route, settings (General, Privacy), tablet feed / explore / messages / messages room / board / profile / post focus / tracker rail / tracker overlay / composer / activity / settings, at 1280×800, 1440×900, 1920×1080, 1100×800 (edge), 768×1024, 820×1180, 1024×768, 1180×820, 1366×1024 (touch), 600×960 and 1099×800 (edges). Empty, error and loading states were reviewed through the mock's `feedMode`/`profileMode` options on the key surfaces (feed empty/error, profile private, tracker forming) and through the restyled state recipes; they are listed honestly in the coverage matrix.

Absent / not applicable: desktop `/profile`, `/profile/:id` and `/board` URLs render "This section is unavailable" because the payload has no such routes (L-13; unchanged). The messages route's legacy block has no send handler (L-14; unchanged). WebKit rendering could not be exercised in this sandbox (L-21). No physical tablet or phone was operated.

## 3. Phone-derived design rules and how desktop/tablet implement them

Source: `…-evidence/phone-reference-atlas.md` (atlas of `verses/aestheticPhone/**`, 8,398 CSS lines and 16 JSX files, with file:line provenance). Mapping: `…-evidence/implementation-plan-and-mapping.md`.

| Rule (phone) | Desktop / tablet implementation |
|---|---|
| Near-black base `#020203`, ember/gold `.012–.016` radial whisper; three white surface tiers `.024/.042/.066`, card `.028`, borders `.105/.065` | Tokens copied value-for-value as `--al-*` on the runtime root; legacy `--bg/--panel/--text/--muted/--border/--r` re-pointed on `.verse-surface`; whisper on `.verse-surface::before` |
| Ember `#d96f68` for signal, gold `#d6b56a` reserved for tracker/featured, bone `#efe6d8` for the primary action, warm near-black ink on bone/accent | Active chips/tabs ember, tracker widget + overlay gold (fallback accent re-pointed from `#9cb5d8`), Post / Compose / Save / Retry / Open Tracker bone, exit red only on the topbar X |
| Playwrite IS display at 360–380 for titles, synthesized italic only for small names and empty-state titles; Inter body; uppercase micro-labels `.62–.74rem` tracked `.08–.18em` | Topbar eyebrow + section title, feed kicker + "For you", section heads, state titles, stat numerals |
| Radius family: pills for actions/labels, 8px media cards, 10–12px rows/inputs, 14px state boxes, 18px sheets/bubbles | Feed cards 8, rows/inputs 10–12, state boxes 14, overlay panels 18, every CTA a pill |
| 1px hairlines; glass chrome `rgba(5,5,7,.88)` + `blur(18px) saturate(140%)`; on-media chips `rgba(0,0,0,.46–.48)` + `rgba(255,255,255,.12)` + `blur(10px)` | Topbar, chat header/composer, settings header, tablet dock are glass; feed/profile/board on-media pills |
| Motion 120–180ms ease hover/press, 220ms `cubic-bezier(.32,.72,0,1)` sheet, 320ms route rise; reduced-motion honoured | Overlay panels rise 18px/.985 over 220ms; tracker cards 260ms in; `prefers-reduced-motion` zeroes every transition and animation the sheet adds |
| Feedback vocabulary: `.av-phone-state` boxes with display title + bone Retry, dashed "nothing here", ember shimmer skeletons, "Refreshing…" pills | Feed error/empty, discovery empty/notice, explore notice, profile empty/private, chat empty, tracker request/empty, activity empty/error use the same recipes |
| Masonry with index-cycled 4/5 · 1/1 · 3/4 · 5/7 ratios and a caption gradient from 34% | Desktop 3 columns (4 at ≥1800px), tablet 2 portrait / 3 landscape, same cycle and gradient |
| Inbox rows 12px with ember unread edge and gold pinned edge; DM bubbles bone-for-self; rooms flat | Lobby rooms (pinned main gold-edged), DM threads, tablet inbox rows |
| Tracker: gold eyebrows, display-italic values, 7px gold meters, neutral cards | Tracker widget, tablet mini widget and the four-tab overlay |
| Tab bar: five destinations, 32px icon chip radius 12, ember active soft fill + ring, elevated bone Compose 48px, `.62rem` uppercase labels, keyboard roving | Tablet dock (six destinations: + Boards, which the tablet reaches from the dock) |
| Phone-only consequences not copied: 16px gutters, 50px topbar, 58px tab bar, 86px clearance, 16px input floor, safe-area paddings, single column, full-screen z-50 route layers, `58dvh` hero | Desktop gutter 20px / tablet 14px, topbar 64/58px, dock clearance token, three regions, overlays as centred panels |

Personalization: the tracker's per-aesthetic tint (set inline by the card from `aestheticThemeMap`) still wins over the gold fallback; `data-accent` / `data-theme` on `.verse-surface` are untouched; the Verse keeps its stored style settings.

## 4. Complete changed-file list

Implementation (5 modified, 5 new), as of the closure source head in §1:

| File | Change | Mixed-source boundary |
|---|---|---|
| `rora-frontend/src/verseNav.jsx` | (a) Imports: R2's five `assets/svg` dock icons kept, six lucide glyphs added for the new dock, plus the device predicate, the body-scope component and the `verse-aesthetic-large.css` import. (b) R2's `AestheticTabletBottomDock` kept byte-for-byte; a new `AestheticLargeTabletBottomDock` with its own classes, labels, roving focus and an `onCompose` prop. (c) The `aestheticLargeScreen` marker (`"desktop" \| "tablet" \| undefined`), `undefined` on the phone branch, for self-verses and on phone-sized devices (`isAestheticPhoneSizedDevice()`, evaluated last). (d) `data-aesthetic-large` on the three runtime roots. (e) `aestheticLargeScreen` added to the Verse context value. (f) `AestheticLargeBodyScope` mounted only while the marker is `"tablet"`. (g) At the dock render site, the new dock mounts under the tablet marker and R2's dock otherwise; R2's inline navigation handler is lifted unchanged into `navigateFromTabletDock`. | Mixed file. No `handleIntent` case body changed (freeze contract 9526/9526 PASS). The phone arm (`isAestheticPhone`, the `AestheticPhoneShell` mount, `useMobileViewport`, `useKeyboardInset`) and the classification (`isTabletViewport`, `isAestheticTablet`, the `is-aesthetic-tablet-ui` body-class effect, the routes) are unchanged. On the phone the attribute and the context value are `undefined`, the predicate is never evaluated, and no new component mounts. |
| `rora-frontend/src/blocks/features/navBarBlock.jsx` | Eyebrow plus section title and a 40px avatar chip, gated on `aestheticLargeNav` (the Aesthetic unified-search flag AND the large-screen marker); `tabletSection` and `aestheticLargeScreen` read from context. | Shared block. Never rendered on the Aesthetic phone; R2 output for other verses, self-verses and a phone held in landscape. |
| `rora-frontend/src/blocks/features/grunge/aestheticFeedBlock.jsx` | Under the marker: the "For you" heading as `h2`, the "Find a vibe" explore pill, and labelled Post and Hide controls with `aria-pressed`. Under the tablet marker: the L-19 drawer and L-18 hide-menu layers. R2 markup otherwise. | Aesthetic desktop/tablet-only file; R2 markup on every unmarked path. |
| `rora-frontend/src/blocks/features/exploreBlock.jsx` | Toolbar title names the surface under the marker (R2 already did so on the tablet branch). | Aesthetic-only block. |
| `rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx` | L-01: under the marker the profile resolves URLs with `safeUrlTolerant` and entry media with `pickEntryMediaUrl`. Without it, R2's `safeUrl` and R2's entry expression are used unchanged, including the crash a phone held in landscape still has. | Aesthetic desktop/tablet-only file. |
| `rora-frontend/src/verses/aestheticLarge/verse-aesthetic-large.css` (new) | Every large-screen rule: tokens, shell, topbar, feed, discovery, rooms, tracker, overlays, activity, composer, tracker overlay, post focus, explore, profile, chat/DM, settings, tablet dock, floats, drawers, boards, and the L-18 outside-tap layer. No `!important` and no bare element selectors. Every selector carries `[data-aesthetic-large`: 866 on the runtime root, and 93 body-level selectors as `body[data-aesthetic-large="tablet"] .aest-tablet-*`. A test enforces this and rejects R2's `is-aesthetic-tablet-ui` class as a scope. | New file. |
| `rora-frontend/src/verses/aestheticLarge/aestheticLargeScreen.js` (new) | `isAestheticPhoneSizedDevice()`, the target-only device predicate (§12). | New file. |
| `rora-frontend/src/verses/aestheticLarge/AestheticLargeBodyScope.jsx` (new) | Mirrors the tablet marker onto `<body>` for portaled chrome. | New file, mounted only under the tablet marker. |
| `rora-frontend/src/verses/aestheticLarge/AestheticLargeTabletLayers.jsx` (new) | `AestheticLargeDiscoveryDrawer` (L-19) and `AestheticLargeHideMenu` (L-18). | New file, mounted only under the tablet marker. |
| `shared/legal/release.json` | `sourceBindings["rora-frontend/src/verseNav.jsx"]` re-recorded twice: in `07c71d64`, and again in the closure (§1). verseNav.jsx is a bound implementation file. Legal text, catalog and activation are unchanged. Precedent: `ff7fb46f`. | Recording-process edit only. |

Harness and tests (new, under `rora-frontend/`):

- **Config.** `playwright.aesthetic.config.ts`: port 4195; Chromium, WebKit and Firefox projects. The Firefox project pins fine + hover pointer capabilities (L-28).
- **Fixtures.** `tests/visual/aestheticLargeScreenMock.ts` and `tests/visual/aesthetic-large-screen.fixture.json`.
- **Specs.**
  - `tests/visual/aesthetic-large-screen-explore.spec.ts` (DOM probe).
  - `tests/visual/aesthetic-large-screen-capture.spec.ts`.
  - `tests/visual/aesthetic-phone-guard-capture.spec.ts`.
  - `tests/visual/aesthetic-phone-guard-protection.spec.ts` (closure: landscape, rotation, zoom and user-agent states, plus portrait DOM).
  - `tests/visual/aesthetic-desktop-tablet-parity.spec.ts` (focused checks).
- **Scripts.**
  - `scripts/aestheticCaptureDiff.mjs` (pixel diff with Playwright's bundled pixelmatch).
  - `scripts/aestheticProtectionDiff.mjs` (closure: pixels, DOM, markers and stylesheet reach, R2 against the branch).
  - `scripts/aestheticWebkitReview.sh` (closure: the WebKit review in one command).

Not changed: `verse.css`, `verseNav.css`, `theme.css`, `index.css`, `main.css`, fonts, icons, `Verse.jsx`, `layout.jsx`, the block registry and shell, `verseContext.js`, `useMobileViewport.js`, `tabletMedia.js`, `verses/aestheticPhone/**`, `components/**`, `platform/**`, backend, native projects, dependencies, lockfile, and the Vercel/Railway configuration.

## 5. Phone preservation

**Correction (coordinator review, 2026-10-10).** The first version of this section accepted three differing 844×390 captures as "intended tablet changes" on the grounds that the untouched classification already sends that viewport down the tablet branch. That did not meet the brief. §6 protects phone landscape and requires an ambiguous path to be preserved. The finding is L-31. The original differences remain as evidence (`…-evidence/phone-guard-diff-chromium/`, `…-evidence/phone-guard-diff-firefox/`, `…-evidence/captures/phone-landscape-844x390--*`). §12 and `…-evidence/phone-landscape-preservation.md` give the fix and its proof. What follows is the corrected position.

- **Source boundary.**
  - `verses/aestheticPhone/**`, `main/mobile/**`, `tabletMedia.js`, `verse.css`, `verseNav.css`, `theme/**`, `index.css`, `main.css`, `components/**`, `platform/**`, `Verse.jsx`, `layout.jsx`, `verseContext.js`, `blockPayload.js`, `package.json` and the native projects are unchanged (`…-evidence/source-preservation-audit-closure.md`).
  - The phone's dependency graph is untouched: `AestheticPhoneShell` and its 15 siblings, `MessageRow`, `ProtectedVideo`, `NativeFileInput`, `useBodyScrollLock`, `aestheticTrackerTag`, `trackerStore`, `aestheticAccentChoices`, `editOutcome` and lucide.
  - verseNav.jsx changes sit outside the phone arm. The new device predicate is never evaluated on the phone branch, and no new component, effect, listener or portal mounts there.
- **Phone held in landscape (the tablet branch on a phone-sized device).**
  - The new presentation is withheld. This covers the runtime-root marker, the body marker, the new dock, the navbar title, the feed heading and controls, the L-01 tolerance and the L-18/L-19 layers.
  - The classification still routes the phone to R2's tablet branch, which now renders exactly as on R2.
- **Style boundary.**
  - The new sheet is loaded globally, as the phone sheet is, but every selector requires `data-aesthetic-large`.
  - That attribute is absent on the phone root, on a phone held in landscape, and on `<body>` in both cases.
  - A static test parses the sheet and fails on any unscoped selector, on R2's `is-aesthetic-tablet-ui` class used as a scope, and on `!important`.
  - The protection run evaluates every rule of the sheet in the page (dynamic pseudo-classes removed, which can only widen a selector) and records the number of matched elements in each phone state. That number is 0.
  - The global sheets the inventory flagged as phone-reaching (`verse.css:375/7736/18327`, `index.css`, `main.css`, `threadActions.css`) were not edited.
- **Responsive boundary.**
  - Breakpoints and classification are untouched.
  - The phone-sized test is target-only. Its signals, its states and the few states it cannot separate are in `…-evidence/phone-landscape-preservation.md` §3 (ledger L-32).
- **Rendered and DOM parity** (closure source, R2 against the branch, same fixtures, same steps, same browser builds):
  - **Protection spec.** 93 of 93 states in Chromium and 87 of 87 in Firefox are preserved, with identical pixels, identical `<body>` DOM, no marker and zero stylesheet matches. The states cover phones held in landscape at five sizes through feed, drawer, hide menu, tracker rail, post focus and every dock destination; rotation in both directions; zoom and phone user agents; and portrait DOM. A control on the target tablet shows the same measurement finding 273 matched elements.
  - **Original phone guard.** 63 of 63 pairs are identical in each browser, the 844×390 landscape set included.
  - **The landscape profile** crashes on both trees, which is R2's behaviour preserved (L-01).
  - Details are in §12 and `…-evidence/phone-landscape-preservation.md` §4.
- **Interaction parity.**
  - The phone guard exercises feed → post focus, explore, compose + visibility sheet, messages → room detail, profile → boards tab, boards, tracker, settings and activity on every portrait viewport.
  - The protection spec exercises drawer, Escape, long press, tracker rail, post focus and the dock on every landscape size, in Chromium and Firefox, on both trees.

## 6. Visual evidence

`…-evidence/capture-index.md` indexes the curated before/after pairs (`…-evidence/captures/<viewport>--<surface>/before-*.png|after-*.png`: 58 viewport × surface pairs, each with a before and an after image in Chromium and again in Firefox, 232 images; 50 MB on disk, the bulk of the documentation commit) and `…-evidence/coverage-matrix.md` lists every viewport × surface × side × browser that was captured. The full matrices stayed in the session scratchpad: per browser, 246 captures of the untouched R2 tree and 247 of this branch (the extra one is the landscape profile that crashes on R2, L-01), so 986 images in all; the curated set covers every surface at the primary sizes, every edge size on the feed, and the protected phone set. The desktop and tablet sets were re-taken on both trees in both browsers before curation, for two harness reasons recorded in the ledger: Firefox had rendered the tablet branch at 1280×800 and 1100×800 until the harness pinned its pointer capabilities (L-28), and six capture steps had fallen back silently on both trees (desktop "explore" was the filtered feed because `history.state` survives a same-URL reload, desktop "settings-privacy" and the tablet "messages-room", "tracker-overlay", "composer-overlay" and "activity-popover" steps used selectors that hit the wrong control; L-29). The step notes in `capture-index.md` are the audit trail: a surface whose note records a timeout did not reach the state its name claims. After the re-take the only remaining timeout note on this branch's desktop and tablet surfaces is the desktop "chat-room-entered" step, which is benign: clicking the room row already enters the room with this payload, and the optional Enter/Join button the step then looks for does not exist, so the image shows the entered room (verified by eye). The untouched R2 tree additionally carries the profile crash notes (L-01) and two timeouts that follow from defects this branch fixes: desktop "profile-expanded" (nothing left to expand after the crash, L-01) and tablet "composer-overlay" (the R2 tablet dock has no compose action, L-06), so those "before" images show the state R2 was left in rather than the state their name claims. Interaction transitions that a still image cannot show (overlay rise, dock active state, drawer, tracker rail) were reviewed live through the DOM probe spec and are asserted by the focused tests.

**Closure evidence (2026-10-10).**

- `…-evidence/phone-protection-captures/<browser>/` holds the phone-landscape states at 844×390 and both rotation flows. These images are identical on R2 and on the branch.
- `…-evidence/phone-protection-diff/` holds the per-state comparison of all 180 protection states.
- `…-evidence/phone-guard-diff-closure-<browser>/` holds the original phone guard re-run.

The curated desktop and tablet pairs above were not re-curated. The closure source reproduces them; see §7, "Large-screen results preserved".

## 7. Tests and checks

Results at the closure source head (§1). The reviewed head's results are kept in git history at `8c025bfb`.

| Check | Command | Result |
|---|---|---|
| Focused parity tests | `playwright test --config=playwright.aesthetic.config.ts --project=chromium tests/visual/aesthetic-desktop-tablet-parity.spec.ts` | **23/23 PASS**. The original 14 cover the scope marker ×4, the stylesheet scope guard (now also rejecting R2's body class as a scope), post-focus width at 1440/1280, Escape + focus return, labels/`aria-pressed`, section titles, no horizontal overflow ×3, the tablet dock contract and the tablet dock+drawer+rail in portrait and landscape. The closure adds 9: a phone held in landscape at 844×390, 667×375 and 932×430 keeps R2's tablet branch; rotation never mounts the presentation; a phone user agent keeps R2's path on a wide viewport; a tablet keeps the presentation with its keyboard up; a touch-less screen under 600px keeps it; the discovery drawer is a dialog (L-19); the hide menu dismisses (L-18). |
| Same, Firefox | `… --project=firefox …` | **22 PASS + 1 skipped by design**. The skipped test is the keyboard-shortened tablet, because Firefox reports the viewport as the screen and the test skips itself when screen emulation is absent. An earlier full run under a load average of about 40 timed out on its first test before any page rendered (`waitForLoadState` after network idle). That test then passed twice alone, and the whole file passed on the rerun |
| Phone protection, R2 against the branch | `aesthetic-phone-guard-protection.spec.ts` on both trees, then `node scripts/aestheticProtectionDiff.mjs` | Chromium 93/93 and Firefox 87/87 preserved (pixels, DOM, marker, stylesheet reach, step notes). The control on the target tablet finds 273 matched elements in each browser (§12) |
| Original phone guard, R2 against the branch | `aesthetic-phone-guard-capture.spec.ts` on both trees, then `node scripts/aestheticCaptureDiff.mjs` | 63/63 pixel-identical in Chromium and in Firefox, landscape included. The landscape profile step crashes identically on both trees (L-01, preserved) |
| Large-screen results preserved | `aesthetic-large-screen-capture.spec.ts` on the branch, all 11 desktop and tablet viewports, compared with the curated "after" images of the reviewed head | 44/44 curated pairs pixel-identical in Chromium and 44/44 in Firefox (`…-evidence/large-screen-preservation/summary.json`). Step notes unchanged (benign set, §6) |
| Command Panel freeze (prebuild) | `npm --prefix ../backend-logic run test:command-panel-phase2` | isolation clean; operations 18/18; freeze 9526/9526 PASS |
| `pipelineReconstructionPhase4.contract.mjs` | `node tests/…` | 63 checks PASS |
| `pipelineReconstructionPhase5Frontend.contract.mjs` | `node tests/…` | 44 checks PASS |
| `test:settings` (incl. `verseSettingsDeclaration`) | `npm --prefix backend-logic run test:settings` | 15/15 PASS |
| `test:account-state` | `npm run test:account-state` | 274 pass / 0 fail |
| `accessibility.test.mjs` | `node --test src/main/contracts/accessibility.test.mjs` | 12 pass / 0 fail |
| `overviewActionIntegrity.contract.mjs` and `backend-logic npm test` | — | Not re-run in the closure (no backend change). **Baseline** results unchanged from the reviewed head: 6/1 and 5/4, identical on untouched R2 |
| ESLint on the changed and new source files | `eslint src/verses/aestheticLarge/ …` | 3 errors, all pre-existing in `exploreBlock.jsx` (identical on R2); 8 warnings, the same 8 as on R2 for these files; 0 in the new files |
| Legal artifact integrity | `assertLegalArtifactIntegrity()` | PASS at the final source head (306 bindings). The verseNav binding was re-recorded `cd35189e…` → `1c0c3a4b…` in `1c37a9ed`; it also runs in the build's `buildStart` hook, which throws on failure |
| Production build | `npm run build` | PASS (exit 0) at the final source head: prebuild isolation 17 files clean, operations 18/18, freeze 9526/9526; legal integrity in `buildStart`; Vite build; private-data-plane bundle assertion 69 text assets, 7,898,694 bytes, 0 forbidden findings (reviewed head 7,891,803; the delta is the gate, the restored R2 dock kept beside the new one, and the L-18/L-19 layers) |
| Existing Aesthetic specs | `aesthetic-settings-layout`, `joined-aesthetic-deep-link`, `phase10b-evidence`, `channel-hub` (predefined Aesthetic smoke), against the branch's 4195 server through a temporary config, never two servers on one root (L-26) | **8/8 PASS** (55s, started at load 2.5). Untouched R2 is also 8/8 under the same conditions. Two earlier attempts under loads of 25–134 (L-30) failed 4–5 of 8 by timeout, with the same four failing on untouched R2 under the same load. One of them passed alone in 6s, so the run was repeated once the load fell below 4 for a minute |
| Owner control room pixel snapshot | `owner-control-room.spec.ts -g 1440x900` | Not re-run. **Baseline** failure identical on untouched R2 (L-27); the self-verse does not carry the marker |
| `git diff --check` | — | clean |

**Environments.** WSL2 (Linux 6.18), Node 24.14, Playwright 1.58.2 with its Chromium and Firefox builds. Mocks only: no backend and no production writes.

**Genuine limitations.**

- **WebKit** cannot launch here (L-21). The handoff in `…-evidence/webkit-review-handoff.md` reproduces everything above in WebKit.
- **Device emulation** is not a physical iPad or phone.
- **Firefox** ignores Playwright's `screen` option, so the keyboard-shortened-tablet test and the three zoomed-viewport protection states are Chromium-only.
- **Raw matrices lost.** The session scratchpad holding the reviewed head's 986 raw matrix images was cleared between sessions. The curated pairs and the original phone-guard summaries had been committed and are the comparison base for the closure. Every phone comparison was re-captured fresh, on both trees, in the same session.
- **Load (L-30).** The earlier tablet re-take ran one viewport per invocation because other sessions pushed the load average to 50–75.

## 8. Logic defects found

Fixed on the target (desktop and tablet under the large-screen marker):

- **L-01**: profile black screen (`startsWith` on a media array).
- **L-02**: post-focus column collapse at 1351–1700px.
- **L-03**: explore title.
- **L-04**: `__pm__` shown as a room name.
- **L-05**: unlabelled feed controls.
- **L-06**: tablet dock borrowing Main's chrome.
- **L-07**: infinite drift animations on drag handles.
- **L-09**: 60vw two-pane overlays.
- **L-10**: missing focus rings.
- **L-11**: hover lifts on touch.
- **L-12**: explore double scroller.
- **L-18 and L-19** (closure): tablet hide-menu and discovery-drawer dismissal and focus, reassessed against their real dependency graph and found confined to authorised desktop/tablet mechanics (§12).
- **L-31** (closure): the protected-boundary finding.
- **L-34** (closure): the old body-level scope reaching a self-verse on the `aesthetics` slug.

Full ledger with file:line: `…-evidence/issues-ledger.md`.

Kept on the protected phone-landscape path, by contract, and assigned to the broader Verse work. A phone held in landscape renders R2's tablet branch unchanged. It therefore still has:

- the L-01 black screen on the profile, which is live in production today;
- the L-18 and L-19 dismissal gaps;
- the cramped R2 layout at 360–430px heights (L-33).

The corrections are named in `…-evidence/phone-landscape-preservation.md` §6–§7. Each is a deliberate change to phone-landscape behaviour that the owning track must approve.

Shared, payload and phone findings left untouched and relayed to the coordinator:

- **L-13**: desktop `/profile`, `/profile/:id` and `/board` have no payload route.
- **L-14**: the messages route's legacy block emits an unhandled `SEND_MESSAGE`.
- **L-15 and L-16**: global `button { width: fit-content }`, a generic `.is-danger` and a phone-reaching `font-size: 16px !important` live in `verse.css`. One of them is contract-pinned.
- **L-20**: a React key warning in `ExploreTrending`.
- **L-32**: device states the phone-sized test cannot separate (documented coverage).
- **Phone atlas §10**: 23 phone-side observations, notably no `<img onError>` fallback anywhere and a Camera toolbar button identical to Media.

None of these is fixed here, because the phone is immutable in this task.

## 9. Confirmation of what was not done

No deployment, no Vercel preview, no Railway trigger, no production environment variable change; `rora-frontend/vercel.json`, `rora-landing/vercel.json`, `rora-waitlist/vercel.json` still read `"deploymentEnabled": false` at the pushed tree. No phone build was installed; no device was operated. No production data mutation: the one live-database action was a read-only `SELECT` of the Aesthetic verse's compiled payload (verse_id 1) to render the true desktop route map. No migration, no backend change and no dependency change. The C7 candidate branch and the other agents' branches were not touched.

The closure pass changed none of this:

- **No merge.** `main` was not merged, as the owner decided on 2026-10-10. A momentary local fast-forward of the owner's `main` pointer was reverted with `git reset --keep` before anything was pushed. The owner's uncommitted files were verified unchanged.
- **No phones or deployments.** The C7 phones were not operated. Nothing was deployed.
- **No reach into shared findings.** No shared finding (L-13 to L-16, L-20, the phone atlas) was expanded into.
- **The one push** was the branch itself, fast-forward only.

## 10. Integration instructions

- **Branch.** `fable/aesthetic-desktop-tablet-parity` is a fast-forward from R2 `1605270d`. Every push has been fast-forward only, with no force and no rewrite, and the three `vercel.json` guards (`git.deploymentEnabled: false`) were re-verified before each push. The exact source, documentation and publication identities are in §1.
- **The branch is excluded from C7 and from production.** It is not merged into `main`, as the owner decided on 2026-10-10. A plain fast-forward of `main` would also carry the 19 C7 client and documentation commits between R `b4642c05` and R2 `1605270d`. The coordinator decides when it joins the shared source.
- **Likely conflict paths.**
  - `rora-frontend/src/verseNav.jsx`: imports, the two dock components, the marker computation near `canonicalWriteVerseType`, the context value, the three root `<div>`s, the body-scope mount, and the dock render site with `navigateFromTabletDock`.
  - `rora-frontend/src/blocks/features/navBarBlock.jsx`.
  - `rora-frontend/src/blocks/features/grunge/aestheticFeedBlock.jsx`.
  - `shared/legal/release.json` (one binding line).

  Everything else is additive or confined to Aesthetic-only files.
- **Smallest regression set after integration.**
  - `tests/visual/aesthetic-desktop-tablet-parity.spec.ts` in Chromium and Firefox.
  - `tests/visual/aesthetic-phone-guard-protection.spec.ts` on R2 and on the integrated tree, then `node scripts/aestheticProtectionDiff.mjs <r2> <integrated> --out <dir>`. Every state must be PRESERVED.
  - `tests/visual/aesthetic-phone-guard-capture.spec.ts` with a before/after pixel diff, which must stay identical.
  - `npm --prefix ../backend-logic run test:command-panel-phase2`.
  - `node backend-logic/tests/pipelineReconstructionPhase4.contract.mjs`.
  - `npm run test:settings` and `npm run test:account-state`.
  - `aesthetic-settings-layout.spec.ts`.
  - `npm run build`, which includes the legal integrity check.

  If verseNav.jsx changes again at integration, re-record its binding in `shared/legal/release.json` in the same way.
- **WebKit.** `…-evidence/webkit-review-handoff.md` and `rora-frontend/scripts/aestheticWebkitReview.sh` reproduce the Chromium/Firefox evidence in WebKit against the exact source in §1.
- **Provenance.** A later integration changes source provenance for the installed phones even though phone runtime is unchanged. Track it as the coordinator sees fit.

## 11. Remaining work for the broader Verse acceptance phase

This report certifies only the large-screen UI language and the protected phone, including a phone held in landscape. Still open for the broader phase:

- **WebKit/Safari rendering** on a machine with the libraries, using the handoff in `…-evidence/webkit-review-handoff.md`.
- **A physical iPad** in portrait, landscape and split view, with the on-screen keyboard up.
- **The phone-landscape defects kept by contract**: L-01 black screen, L-18/L-19 dismissal and the L-33 layout. Each needs a deliberate phone-landscape change.
- **The payload-level gaps** L-13 and L-14, and the **shared global CSS leaks** L-15 and L-16.
- **The phone-side observations** in the atlas.
- **The tracker's per-aesthetic tints**, to be reviewed on real data against the new gold fallback.
- **The light theme**, which was partial before this work and remains so.

## 12. Phone-landscape preservation closure (coordinator review, 2026-10-10)

Full record: `…-evidence/phone-landscape-preservation.md`. Ledger rows: L-31 to L-34; L-01, L-18 and L-19 were revised.

**Finding (L-31).** At the reviewed head `65f696f5`, a phone held in landscape (667×375 to 932×430, wider than 600px) rendered the Aesthetic tablet branch, as the untouched classification decides. That branch received this work's marker and stylesheet, the new dock, the navbar and feed-heading changes and the L-01 fix. Through `body.is-aesthetic-tablet-ui`, which R2 sets for every tablet-branch render, it also received 92 body-level rules on R2's own tablet chrome. The three differing 844×390 captures were that leak, not "intended tablet changes".

**Fix.**

- **Gate.** A target-only device predicate, `isAestheticPhoneSizedDevice()`, withholds the large-screen marker on phone-sized devices. A device counts as phone-sized if it sends a phone user agent, or if it has touch input and a screen whose short side is under 600 CSS px. The predicate has no listener and no effect, and the phone branch never evaluates it.
- **Everything new is gated on the marker.** That covers the stylesheet, the new dock, the navbar title, the feed heading and controls, the L-01 tolerance, and the L-18/L-19 layers.
- **R2's own pieces restored.** R2's dock is restored byte-for-byte for the unmarked path. Body-level rules hang off a mirrored `body[data-aesthetic-large="tablet"]` that only the target mounts.
- **Unchanged.** Global classification, the phone source and shared phone behaviour.

A phone held in landscape now renders R2's tablet branch exactly as R2 did. That includes R2's own defects there: the L-01 profile crash, L-18/L-19, and the L-33 layout. They are assigned to the broader Verse work, with named corrections. They were not fixed here, because that path is protected.

**Proof.**

| Check | Chromium | Firefox |
|---|---|---|
| Protection states, R2 against the branch. Landscape at five phone sizes × 11 steps, rotation both ways, zoom and phone user agents, portrait DOM. Pass means identical pixels, identical DOM, no marker on root or body, zero stylesheet matches and the same step notes | 93/93 preserved | 87/87 preserved (Firefox cannot emulate a separate screen size, so the three zoomed-viewport states are Chromium-only) |
| Control: the same measurement on the target tablet | marker on root and body; 273 matched elements | same |
| Original phone guard re-run on both trees (60 portrait + 844×390 landscape) | 63/63 pixel-identical | 63/63 pixel-identical |
| Original differences, kept as evidence | `phone-guard-diff-chromium/` (3 differing) | `phone-guard-diff-firefox/` (3 differing) |

**Device states the predicate cannot separate (L-32).**

- **Would receive the new presentation.** A phone browser that reports a zoomed screen of 600 CSS px or more without a phone user agent. A phone in desktop-site mode with a mouse and no touch.
- **Keep R2's tablet UI (narrower coverage).** An Android tablet or unfolded foldable that sends a phone user agent. A touch laptop zoomed in Firefox until its screen reads under 600px.

**L-18 and L-19 reassessed.**

- **Dependency graph.** Both layers have a single owner, `AestheticFeedBlock` (registry key `aestheticFeed`). They render only while `isTabletFeed`. They depend on `FeedBlock`'s long-press callback and on `AestheticDiscoveryBlock`, and neither of those changed. Phone portrait never renders them; desktop never renders them.
- **Fix.** The flaws are confined to authorised desktop/tablet mechanics, so they are fixed on the target tablet (`AestheticLargeTabletLayers.jsx`). The drawer is a labelled modal dialog with a focus trap, Escape and focus return. The hide menu is a labelled menu with focus, Escape and an outside-tap layer with a release grace period.
- **Tests.** Two focused tests cover them.
- **Protected paths.** On a phone held in landscape, and on a self-verse on the `aesthetics` slug, the R2 layers render unchanged.

**WebKit.** `…-evidence/webkit-review-handoff.md` and `rora-frontend/scripts/aestheticWebkitReview.sh` run the focused checks, both protection specs on R2 and on this source, the comparisons and the large-screen captures in WebKit, against the identities in §1. WebKit and a physical tablet remain explicit gaps. The C7 phones were not operated.
