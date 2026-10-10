# Phone-landscape preservation closure (coordinator review, 2026-10-10)

The coordinator review of head `65f696f5cfddb47efe7b8436e99fd0bc58d1e33b` found an open protected-boundary issue. A phone held in landscape is wider than 600px, so the untouched classification renders the Aesthetic TABLET branch for it, and that branch received this work's new markup, styles and fixes. The brief's §6 protects phone landscape and says to preserve any path that cannot be safely told apart from a target tablet. This file records the finding, the correction, the reachability of every change, the device states and their coverage, the matched protection checks and their results, and the reassessment of L-18 and L-19.

Ledger rows: L-31 (finding and fix), L-32 (states that cannot be told apart), L-33 (R2 phone-landscape layout, recorded), L-34 (self-verse leak through the old body scope, fixed), L-01, L-18 and L-19 (reassessed).

## 1. What reached a phone held in landscape at `65f696f5`

| Change | How it reached the phone-landscape path |
|---|---|
| `data-aesthetic-large="tablet"` on the runtime root | Computed from `!isVersePhone`. A phone in landscape is not `isVersePhone` (that is width < 600), so it got the marker. That switched on 866 runtime-root selectors in `verse-aesthetic-large.css`. |
| New tablet dock (`AestheticTabletBottomDock` rewritten) | Mounted by the `isAestheticTablet` arm, which a landscape phone takes. New markup, six labelled tabs, `role=tablist`, Arrow/Home/End key handlers and a compose action replaced R2's four-icon dock. |
| 92 body-level selectors `body.is-aesthetic-tablet-ui .aest-tablet-*` | R2 sets `body.is-aesthetic-tablet-ui` for every tablet-branch render, and R2's own tablet chrome uses the `.aest-tablet-*` names (dock, tracker rail, drawers, hide menu, FAB). These selectors therefore restyled R2's chrome on a landscape phone even without the marker. |
| Navbar eyebrow and section title, 40px avatar (`navBarBlock.jsx`) | Gated only on the Aesthetic unified-search flag, which is true on the tablet branch. |
| Feed heading "For you" as `h2` (`aestheticFeedBlock.jsx`) | Applied to every `isTabletFeed` render. |
| Explore toolbar title (`exploreBlock.jsx`) | Not reachable as a difference. On the tablet branch R2 already showed `title`. |
| L-01 crash fix (`AestheticProfile.jsx`) | `safeUrl` and `ProfileEntryCard` run on the tablet branch's profile, so the landscape profile stopped crashing. This is a behaviour change on a protected path. |

The earlier report called the three differing 844×390 captures "intended tablet changes". That reading was wrong under §6. The original differences are retained as evidence in `phone-guard-diff-chromium/` and `phone-guard-diff-firefox/` (diff images and `summary.json`), and in the curated pairs `captures/phone-landscape-844x390--feed/` (before, after, both browsers).

## 2. The correction

The global classification is unchanged. `tabletMedia.js`, `useMobileViewport`, `isVersePhone`, `isAestheticTablet`, R2's `body.is-aesthetic-tablet-ui` effect and the route table are byte-identical to R2. A phone in landscape still renders R2's tablet branch. What changed is whether the new presentation may mount on top of that branch.

- **Device predicate** (`src/verses/aestheticLarge/aestheticLargeScreen.js`, new, target-only). `isAestheticPhoneSizedDevice()` returns true on any one phone signal:
  - a phone user agent, meaning `iPhone`/`iPod`, or `Android` together with `Mobile` (iPad and Android-tablet user agents carry neither);
  - a screen whose short side is under 600 CSS px, Android's `sw600dp` tablet line, on a device with touch input (`maxTouchPoints > 0` or `(any-pointer: coarse)`).

  It reads synchronous values only, with no listener and no effect. The short side of the screen does not change with rotation, split windows or an on-screen keyboard, so the answer is stable across orientation changes.
- **Marker gate** (`verseNav.jsx`). The marker is `undefined` when the device is phone-sized. The predicate is the last term of the condition, so it is never evaluated on the phone branch, which is excluded first by `!isVersePhone`. The value is also exposed as `aestheticLargeScreen` in the Verse context. Phone components never read it, and on the phone it is always `undefined`.
- **R2's dock restored** byte-for-byte as `AestheticTabletBottomDock`, with R2's imports restored. The new dock is `AestheticLargeTabletBottomDock` and mounts only when the marker is `"tablet"`. R2's inline dock navigation handler is lifted unchanged into `navigateFromTabletDock`, which both docks share.
- **Body-level scope** (`AestheticLargeBodyScope.jsx`, new). This `useLayoutEffect` component mirrors `data-aesthetic-large="tablet"` onto `<body>`. It mounts only while the marker is `"tablet"`. All 93 body-level selectors now read `body[data-aesthetic-large="tablet"] .aest-tablet-*`, which has the same specificity as the old scope, so the cascade order is unchanged. The scope guard test now rejects `is-aesthetic-tablet-ui` anywhere in the sheet.
- **Blocks gated on the marker.** The navbar (`aestheticLargeNav`), feed heading, explore pill, labels and `aria-pressed`, the explore title rule, and the L-01 code (`safeUrlTolerant`, `pickEntryMediaUrl`, through `resolveMediaUrl` and a `largeScreen` prop) all apply only under the marker. Without it each renders R2's exact markup and expression.

### Reachability after the correction

| Change | Phone portrait (< 600px) | Phone held in landscape | Target tablet | Desktop |
|---|---|---|---|---|
| Marker on runtime root and `<body>` | never (phone branch) | withheld | `tablet` | `desktop` |
| 866 runtime-root selectors | cannot match | cannot match (no marker) | apply | apply |
| 93 body-level selectors | cannot match | cannot match (no body marker) | apply | n/a |
| New dock | not mounted | R2 dock mounted | mounted | n/a |
| `AestheticLargeBodyScope` effect | not mounted | not mounted | mounted | not mounted |
| Navbar eyebrow/title, avatar | block not rendered | R2 navbar | new | new |
| Feed heading, pill, labels | block not rendered | R2 markup | new | new |
| L-01 tolerance | block not rendered | R2 `safeUrl` (crash kept) | applied | applied |
| L-18/L-19 layers (§6) | block not rendered | R2 drawer and menu | new | n/a (tablet-only layers) |
| Device predicate evaluated | no | yes (render-time read, no listener) | yes | yes |

The only new code that runs on a phone held in landscape is the predicate itself and the marker test in each block. Both are synchronous reads that change nothing in the DOM, attach no listener or effect, and create no portal.

## 3. Telling a phone from a target tablet

| Device state | Signals | Outcome |
|---|---|---|
| iPhone, any browser, portrait | width < 600 | phone branch (protected source) |
| iPhone held in landscape (667×375–932×430) | `iPhone` UA; screen short side 375–430 | R2 tablet branch, no marker |
| iPhone, Safari "Request Desktop Website" | Macintosh UA; screen short side 390 + touch | R2 path, no marker |
| Android phone held in landscape, any browser or WebView | `Android` + `Mobile`; short side 360–480 dp | R2 path, no marker |
| Phone with page zoom-out (viewport up to 1688×780 at 50%), screen unscaled | screen short side 390 + touch (and the UA) | R2 path. At 50% R2 itself renders the desktop branch, which is preserved too |
| Phone whose browser reports a zoomed screen | UA phone token | R2 path |
| iPad (any size), portrait or landscape, split view ≥ 600px | Macintosh/iPad UA; short side ≥ 744 | new tablet presentation |
| Android tablet, 7" and up | no `Mobile` token; short side ≥ 600 dp | new tablet presentation |
| Tablet with the on-screen keyboard up (viewport shortened) | screen short side unchanged | new tablet presentation (no flip mid-typing) |
| Desktop window 600–1099px, or desktop Firefox zoomed until the screen reads < 600px | no touch, no phone UA | new presentation |
| Touch laptop, Firefox, zoomed until the screen reads < 600px | touch + short side < 600 | R2 path (narrower coverage, toward the phone) |

States that cannot be told apart (L-32):

- **Would receive the new presentation.** These are a phone browser that reports its screen in zoomed CSS pixels while zoomed out far enough that the short side reaches 600px, and that sends no phone user agent. Also a phone in desktop-site mode with a mouse attached and no touch input. Neither is a phone configuration the brief lists, and no available signal separates them from a small tablet or a desktop window.
- **Narrower redesign coverage.** An Android tablet or unfolded foldable whose browser or WebView sends a phone user agent keeps R2's tablet UI. So does a touch laptop zoomed as in the last row of the table. Both err toward the phone.

Emulation limits: Playwright's Firefox driver ignores the `screen` option and reports the viewport, so the zoom and keyboard states that need a separate screen size were checked in Chromium only. The phone user-agent states run in both browsers. Real browser page zoom cannot be driven from Playwright, so the zoom rows model its CSS-pixel outcome.

## 4. Matched protection checks

**Method.** `tests/visual/aesthetic-phone-guard-protection.spec.ts` ran the same steps, fixtures and viewports against the untouched R2 tree (dev server on 4196, harness copied in untracked) and this branch (4195). The run was refused unless the two trees' harness files were byte-identical. Per state it records:

- a screenshot;
- the `<body>` markup with script, style and link nodes removed;
- the `data-aesthetic-large` attribute on the runtime root and on `<body>`;
- every style rule of `verse-aesthetic-large.css` evaluated in the page with dynamic pseudo-classes and pseudo-elements removed (which can only widen a selector), together with the count of elements it matches;
- the classification inputs (`screen`, viewport, touch points, pointer, phone user agent);
- step notes and page errors.

`scripts/aestheticProtectionDiff.mjs` then requires, for every R2 state, that the branch shows identical pixels, identical DOM, no marker, zero stylesheet matches and the same step notes.

**States.**

- **landscape**: phones held in landscape at 667×375, 800×360, 844×390, 915×412 and 932×430. Each covers feed, discovery drawer open, Escape with the drawer open, the long-press hide menu, Escape with the menu open, the tracker rail, post focus, and the dock to Explore, Messages ("Chats"), Boards and Profile.
- **rotate**: 390×844 → 844×390 → dock Explore → 390×844 → 844×390, and 844×390 → 390×844 → 844×390 → discovery → 390×844.
- **zoom**:
  - page-zoom outcomes on an iPhone screen (Chromium only, because Firefox ignores Playwright's `screen` option): 50% zoom-out at 1688×780, 80% at 1055×488 and 115% zoom-in at 734×339;
  - phone user agents on wide viewports (iPhone UA at 1024×768, Android-Mobile UA at 1180×820), feed and post focus each.
- **portrait**: DOM and pixels for 390×844 and the 599×900 edge (feed, post focus, explore, messages, profile, boards, tracker, activity, settings).

**Fixtures.** Landscape, rotate and zoom use the large-screen mock (the Phase 7 phone mock plus the live predefined Aesthetic payload), because a real phone held in landscape receives that payload. Under the phone-only mock the tablet branch renders only the dock and an empty main region. Portrait uses the phone mock.

**Results** (`phone-protection-diff/summary.md`, `phone-protection-diff/summary.json`):

| Browser | States | Preserved | Pixels identical | DOM identical | No marker (root and body) | Stylesheet matches 0 | Same step notes |
|---|---|---|---|---|---|---|---|
| Chromium | 93 | 93 | 93 | 93 | 93 | 93 | 93 |
| Firefox | 87 | 87 | 87 | 87 | 87 | 87 | 87 |

- **Steps.** Every step reached its state on both trees; there are no step notes.
- **Page errors.** The only one is R2's profile crash (`u.startsWith is not a function`, L-01). It occurs on both trees at all five landscape sizes in both browsers, which is the preserved R2 behaviour (§7).
- **Stylesheet.** On the branch it was present in every state (634 style rules), with 0 unparsed selectors and 0 matched elements.
- **Zoom-out at 50%.** At 1688×780 R2 renders its desktop branch; the branch renders the same, without the marker.

**Control.** The same in-page measurement, taken on the target tablet (820×1180, large-screen mock), finds the marker on the root and on `<body>` and 273 elements matched by the stylesheet in Chromium and in Firefox. On R2 the sheet is absent. The zero in every phone state is therefore a measured result, not a blind spot of the method (`control-manifest--tablet-820x1180.json`, written by the spec's control test, not compared by the diff).

**Original phone guard re-run.** `aesthetic-phone-guard-capture.spec.ts` was run on both trees again in both browsers (60 portrait states, plus the 844×390 landscape set under the phone mock): in Chromium and in Firefox, **63 of 63 pairs are pixel-identical**. This includes the three 844×390 landscape captures (feed, explore, messages) that differed at the reviewed head. The landscape profile pair has no image on either tree: R2's tablet branch crashes on it (L-01), the step waits for the app until the test times out, and the branch now does the same. So the guard's landscape test reports "failed" on both trees for that one step, identically. Summaries: `phone-guard-diff-closure-chromium/summary.json`, `phone-guard-diff-closure-firefox/summary.json`. The reviewed head's summaries (60 identical, 3 differing, 1 missing) stay in `phone-guard-diff-chromium/` and `phone-guard-diff-firefox/` as the record of the original difference.

**Images.** `phone-protection-captures/<browser>/` keeps the branch's images for the 844×390 landscape states and both rotation flows. Their R2 counterparts are pixel-identical (above), so one image documents both. The full image and DOM sets, 32 MB per tree, stayed outside the repository.

## 5. Large-screen results preserved

The closure touched the tablet path (the marker gate, the renamed dock, the rescoped body-level rules and the L-18/L-19 layers) and the desktop path (block gating). Both were therefore re-captured on the closure source, in Chromium and in Firefox, at all 11 desktop and tablet viewports. Each capture was compared with the curated "after" image of the reviewed head committed in `captures/<viewport>--<surface>/after-<browser>.png`.

| Browser | Curated desktop and tablet pairs compared | Pixel-identical |
|---|---|---|
| Chromium | 44 | 44 |
| Firefox | 44 | 44 |

Summary: `large-screen-preservation/summary.json`. The capture step notes on the closure source are the same benign set the report already explains: the explore key warning (L-20), the desktop "chat-room-entered" optional button, and the feed-keyboard-focus tab count. The phone pairs in the curated set are covered by §4 instead. The reviewed large-screen results are valid as they stand, and they were not re-curated.

## 6. L-18 and L-19 reassessed against the dependency graph

The dependency graph of both layers:

- `blocks/blockPayload.js` maps the `aestheticFeed` key to `AestheticFeedBlock` (`blocks/features/grunge/aestheticFeedBlock.jsx`).
- The predefined Aesthetic payload's `feed` route places it in the centre region. Tablet renders `routes.feed` for every section.
- `isTabletFeed = isAestheticTablet && tabletSection === "feed"`. Only then does the block portal its tablet layers into `<body>`. These are:
  - the backdrop, the discovery FAB and the **discovery drawer** (L-19), which holds `AestheticDiscoveryBlock` (`blocks/features/aestheticDiscovery.jsx`) with `tabletDrawer`;
  - the **hide menu** (L-18), opened by `FeedBlock`'s `onLongPress` callback (`blocks/features/feedBlock.jsx`, the shared feed component). That callback is unchanged.
- Reachability:
  - Phone portrait: never. `AestheticPhoneShell` replaces `<Routes>`, so the block does not render.
  - Desktop: never, because `isTabletFeed` is false.
  - Self-verses on another slug: never, because `isAestheticTablet` needs the `aesthetics` slug.
  - A self-verse on the `aesthetics` slug at tablet width, and a phone held in landscape: R2's layers.
  - Target tablet: the new layers.
- Shared logic touched by the fix: none. `FeedBlock`, `AestheticDiscoveryBlock`, the `rora:aesthetic-tablet-close-ui` event, the backdrop and the hide action itself (`onHidePost`, which posts the existing best-effort hide analytics) are all unchanged.

The flaws are confined to the desktop/tablet UI mechanics the brief authorises ("missing keyboard dismissal" is its own example), so they are fixed on the target tablet:

- **Drawer (L-19).** `AestheticLargeDiscoveryDrawer` adds `role=dialog`, `aria-modal`, `aria-label="Discovery"`, focus on the close button, a Tab/Shift+Tab trap, Escape, and focus returned to the discovery button after it remounts. The R2 classes and content are kept.
- **Hide menu (L-18).** `AestheticLargeHideMenu` adds `role=menu`, `aria-label="Post actions"`, a `menuitem` that takes focus, Escape, and a transparent outside-tap layer, `.aest-tablet-hideMenu-backdrop` at z-index 99996, just under R2's menu at 99997. A 300ms grace period stops the release of the opening long press from counting as an outside tap.

Escape is handled in the window capture phase only while a layer is open. It closes that layer and stops other Escape handlers from also acting, which is the topmost-layer rule.

On the protected paths, a phone held in landscape and a self-verse on the `aesthetics` slug, R2's markup renders unchanged, so L-18 and L-19 remain there. They are assigned to the broader Verse work. The correction is to drop the `isLargeTabletFeed` condition in the two portal branches of `aestheticFeedBlock.jsx`.

## 7. L-01 on a phone held in landscape

R2's tablet-branch profile crashes to a black screen when a post's `media` is a collection (`u.startsWith is not a function`). This is live in production today. The protection checks record that page error on both trees at every landscape size ("dock-profile"). On the target the crash is fixed. On a phone held in landscape the R2 behaviour is preserved, as §6 requires, and the defect is assigned to the broader Verse work. The correction is to use `safeUrlTolerant` and `pickEntryMediaUrl` unconditionally in `AestheticProfile.jsx`, two expressions, as a deliberate and reviewed change to phone-landscape behaviour.
