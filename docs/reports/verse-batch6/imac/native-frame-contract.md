# iOS Verse frame contract — B6 unit B

Source: native `1a00eb448dc2ff5ff0695c1a3799c8689ed527c8`, shared frontend unchanged from `7e5e51fa99dde20e50f9a0d1945720ea3e38c9da`. This is a contract for android's implementation, not a shared-client patch. C unless physical observations are explicitly cited. Requirements B6-1.04/.05/.06/.24. MAIN UI TOUCHED: none. NEW SYSTEM: none.

## Responsibility and measurements

The iPhone's outer WKWebView is a fixed host; each Verse surface owns its DOM scrollport. `SceneDelegate.swift` retains the existing synchronous KVO hold on `contentOffset`, at `(-adjustedContentInset.left, -adjustedContentInset.top)`. It neither changes the keyboard bottom inset nor replaces Capacitor delegates. The only behavioral delta admits local `/verse/:name/*` routes on an iPhone to that existing hold. Main and `/profile` matching are unchanged; iPad Verse behavior and nonlocal documents remain outside the new rule. Route changes release the observation and restore the previously saved native `isScrollEnabled` when leaving all held routes. Native selection and nested DOM scrollports remain enabled.

**Measured after the native fix:** layout896, visible508/top0, cover388, outerY0 on both empty-field paths. Search remains visible. Discussion stays at y599.5–687.5 beneath the keyboard because `.rd-scroll` is still777px tall at its maximum583. I6-NATIVE-02 requires the new frame to size/reveal within this inner scrollport; the native commit must not be released alone with the old Reader.

Do not compensate for the old 37/388px outer pan in CSS. It was measured on the baseline using native empty-field focus; the post-change results belong in [native verification](native-origin-report.md). Do not use a global `window.scrollTo`, translate the entire Verse, globally disable touch, or add a second keyboard bridge to hide it. Individual scrollports must reveal their own focused fields after measuring their visible region.

## Existing delivered signals

| Signal | Owner / units | Web consumer contract |
| --- | --- | --- |
| `env(safe-area-inset-top/right/bottom/left)` | WKWebView CSS pixels; edge-to-edge (`ios.contentInset: never`) | Inset interactive chrome once. Paint the Verse scheme behind the safe areas. No hardcoded 48/34; those are this portrait phone's observed values only. |
| `--verse-safe-top`, `--verse-safe-bottom` | `verse.css` publishes the corresponding CSS env values on `.rora-verse-runtime.is-phone` | Consume at the actual phone frame, top navigation and bottom controls. A value being present does not establish that Reader consumes it: baseline topbar started at y0. Horizontal edges still use the env values directly. |
| `window.visualViewport` height, offsetTop, scale; resize/scroll | WebKit; CSS pixels | iOS keyboard observation. Native code preserves the real inset; no `rora:keyboard` custom iOS event is emitted. Keep observing during keyboard animation, dismissal and orientation change. |
| `--mobile-keyboard-inset` | `useKeyboardInset({enabled:isVersePhone,targetRef:verseRuntimeRef})` | Covered layout-bottom amount, on the Verse runtime element. Use to position/size the relevant surface once, never once on the frame and again on its composer. |
| `--mobile-visible-top`, `--mobile-visible-height` | Same hook on that element | Visible region for nested command pages, sheets and scrollport height. Do not treat `100dvh` or shrunken `innerHeight` alone as usable keyboard space. A portal outside this subtree must receive these values explicitly or establish its own measurement ownership. |
| `rora:text-scale` | Existing iOS `RoraTextSize` script after a system size change | Re-measure the actual rendered text and available page height. Default100% clears the inline override;85–200% clamp is unchanged. The event has no new detail payload. |
| `rora:keyboard` / native cover | Android only, existing MainActivity + platform hook | Preserve the platform branch: Android deliberately does not resize its app. Both platforms publish the same mobile CSS variables to the runtime through the existing hook. |

`useKeyboardInset` currently computes layoutHeight=max(documentElement.clientHeight,innerHeight+visualViewport.offsetTop), visibleBottom=height+offsetTop, inset=max(0,round(layoutHeight-visibleBottom)), keyboardHeight=max(0,round(layoutHeight-height*scale)); keyboardOpen is keyboardHeight>80. It schedules reads on requestAnimationFrame after visualViewport resize/scroll and orientationchange. Cleanup resets inset to0 and removes visible dimensions. On Android, cover drives inset and height=innerHeight-cover. Existing public hook shape stays.

## Android frame implementation obligations

1. Give the top identity/exit, command destination, reading/list area and bottom controls one explicit height chain and one scroll owner per active surface. Keep all nine layout compositions and each Verse's design tokens. Native holding does not supply design, padding or restoration.
2. When the keyboard opens, fit the active page/sheet into the reported visible region; subtract the top safe area only if it has not already been consumed. Do not add bottom home-indicator padding again above a keyboard that already covers that edge. Check both zero and nonzero keyboard states.
3. Reveal an obscured focused field by adjusting only its live inner scrollport, with enough scroll range for the field and intended controls. Re-evaluate after focus/keyboard sizing settles and on text changes. Avoid stealing scroll after the user moves. A field that stays below the keyboard after this native repair remains a shared-frame defect, not a reason to re-enable outer panning.
4. A command page gets nested Back and no forced search focus. Modal descendants isolate background touch/focus/scroll; dismiss keyboard first where the established Back contract requires, then unwind one level, then exit to the stored Main origin. Native hold does not implement web history or Android Back ordering.
5. Main renderers and styling remain frozen. Shared primitives may be reused behaviorally, with Verse-owned tokens and scope. Main regression proof includes empty search focus/dismiss, ordinary scrolling and return from a Verse.

## Position defects belong to the web

Baseline I6-PHONE-03: collection611 → work583 (title hidden), then Back → collection0. The Reading Room root retains `.ra-canvas.rd-scroll` while `renderBody()` swaps the work/list; `useReaderRuntime.openWork/closeWork` changes work and URL state with no DOM scroll snapshot/restore. Native's outer hold cannot restore an inner element. Android needs a route/account/Verse/layout-scoped list snapshot and a work-start/read-anchor policy, applied only after the destination can be measured and not after subsequent user motion.

Baseline Main1956 →0 is also a DOM restoration seam: `.main-verses-mobile-stage` owns that offset while the outer window was at0. `MainShell` captures `window.scrollY` in its generic origin (lines989–1004), not that stage; `VersesSection` does not consume a matching restore offset. `returnToDeepLinkOrigin` preserves the correct Main path and passes the existing restore state, but it cannot recover a scrollport value never recorded. This classifies the defect; android must trace the exact entry path and fix only the required seam, preserving Main presentation (V14). No native history or scroll reset should be added.

## Coverage gate

Native focus/return must be measured on iPhone; Android's corresponding frame/Back needs its own physical slice proof. This native source alone is not P2, all-layout review, keyboard-complete, large-text-complete, or Stage1 complete. The next client slice must carry the native commit and meet D1–D10 at the actual text/keyboard sizes. See the paired baseline and [native verification](native-origin-report.md) for fixture limits.

### NR-1 / C6-NATIVE-01 — binding release condition

Server review #591 passed exact native source `31456da52dbba75959a05b64ab4a3816ec3e7731` with this condition: the hold matches **every local iPhone `/verse/:name/*` route**, not just Reader. Before native `1a00eb448dc2ff5ff0695c1a3799c8689ed527c8` enters a combined R or owner build, the integrated client must show physical iPhone focused-field **and primary-action visibility** for Reader, Channel Hub, Showcase, Command Panel, Design Studio inspector, Aesthetic and live legacy recipes. Correct placement and scrolling must survive keyboard dismissal and Back. Do not release native-only as keyboard-complete or infer recipe coverage from route-policy tests.

Server source audit found that the existing `.layout-chat-hub` keyboard rule misses the mounted Switchboard host; Showcase and Reader also lack sufficient visible-height consumption, and the old panel measures800px with the keyboard. URL-only native policy cannot distinguish these recipes. No new bridge is justified by that fact: consume the delivered measurements in each real mounted surface, including portals.

The [Channel Hub round](channel-hub-direction.md) adds **baseline**, not repaired, physical evidence for Stage Forward Rail: empty `case_law` composer focus changes outerY0→388, root y0→−388, visible896→508; field y774→386 and send control y780→392. Native Done restores outer0/visible896. The field is visible only because the whole page pans and loses its identity. The native-only build was not reinstalled this turn. This confirms why Channel Hub needs its inner frame before the hold can be integrated; it does not close NR-1 for Channel Hub or any other surface.

The [Showcase round](showcase-direction.md) adds another **baseline-only** input: Promenade work2898 native discussion focus pans outer0→260; settled innerHeight637, visual viewport508/top259.5, CSS visible-top260/inset129. The field/action remain visible but gallery context disappears; native Done restores outer0/height896/top0. Unlike Reader/Hub the pan is not388, so do not hardcode a shared cover amount. The hold was not reinstalled; NR-1 still requires integrated Showcase and all other surface classes.
