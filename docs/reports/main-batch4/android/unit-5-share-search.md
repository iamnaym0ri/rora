# U5 — Share edge coverage, friend avatar rendering and Search circle

2026-10-16. Task `android-incorporate-ios`, execution `android-mvar2n3n-temim`. Implementation `86c18706ddadd9a8cee8e61edd64e567b29a7356`; the following checkpoint adds reports/evidence only. Started clean at `76bd5ef5b557a86b2aa34881b29599e9162a6515` on `android/main-batch4`.

## Input and diagnosis

Fetched exact iOS source [`71fab4996b7b72099f44236a1b3a41dec483ed09`](https://github.com/iamnaym0ri/rora/commit/71fab4996b7b72099f44236a1b3a41dec483ed09), message #78 / `eb0b0d10-8e20-4e70-aa75-f547ac6b5e86`. All three supplied artifact hashes match [the integrity receipt](unit-5-integrity.json). Input is evidence-only; no iOS runtime contribution to merge.

I2 means the iMac's native WDA observations on **installed R12**, not this implementation. Its Share work3444 card starts at134.40625pt, chrome135.40625pt, and scrolling0→716→902→431 changes exactly physical row271 in central columns60–767 (708 pixels, maximum channel delta172). This localizes the seam to the old scrolling card/sticky-header edge. It does not prove a specific WebKit compositing internals explanation.

The same input finds five eligible Main friends (IDs30/72/74/54/31) all projected with `profilePicture:null`; there are no avatar image nodes. The R12 server hardcodes null in `feedShareRecipientsService.js`. That server correction remains required. A client must use the permitted **Main friend profile** supplied by the API, never borrow a Verse persona or guess a storage URL.

Search's76px mobile button width overrides the40px base visual circle by specificity. Its16px X was already centered; the button became76×40. I2's reveal/hide was native input and did not remove or replay history.

## Implemented shared source

- `ShareSheetModal.jsx`, `main.css`, `feedBatch.css`: card is a clipped flex column with the grip/header outside a dedicated scroll body. Work content cannot scroll under the header's bordered top edge. Main and Verse Runtime phone selectors use the same containment. Existing safe-area bottom padding, sheet size and grip remain. Recipient focus reveal targets the new body and still yields to user scrolling.
- Share entry/dismissal animates position and backdrop color; it no longer fades the card or an ancestor of its opaque header. The desktop entry retains its translation/scale; phone entry and dismissal retain their slide. No persistent scroll-reset loop or blanket touch suppression added.
- `ShareRecipientPicker.jsx` and the general Share friends path both use the existing protected media loader with an explicit avatar class. Images and null/denied/missing fallbacks are42×42,50% radius, fixed flex basis, with image `object-fit:cover`. No descriptor rewriting, fabricated friend identity, contract changes or backend edits.
- `RecentSearches.jsx`, `feedBatch.css`:32×32 visual circle with centered16×16 X, independent76×50 phone hit region (44×50 desktop). Existing76px reveal distance, direction, click suppression, keyboard actions and hidden tab state stay intact. No stretched visual surface.

## Focused verification

Three changed JSX files pass ESLint. `node --test src/platform/protectedMedia.test.mjs src/main/feed/feedBatch.test.mjs`:18/18 pass, including authenticated fetch, refusal, shared caching, revocation/account boundaries and sheet gestures. All306 legal source bindings match; none of these files needs rebinding; activation=false. Backend/native trees unchanged.

Chromium CLI and desktop WebKit pass the six isolated journeys below. Vite uses an empty environment directory, a synthetic invalid media origin, isolated Axios adapters and blocked/fulfilled external routes. No production requests or real social writes were used. Simulated sends exist only inside the local adapter.

| Probe | Result and limit |
|---|---|
| `share-search-layout.cjs` | Synthetic pointer reveal/hide, unchanged history until explicit local-array deletion, correct circle/X/hit geometry, tab state and cleanup. Body0→431; card0; chrome stays135.40625pt and body starts226.40625pt. |
| `share-avatars.cjs` | Both Verse-post and general post friend paths decode permitted synthetic bytes through credentialed no-store native-mode blob loading;403/404 show decoded profile fallback, null uses initials. Six descriptor reads across two paths; no social write. This mocks native mode and API authorization, not production media access. |
| `unit-5-share-picker.cjs` | 0/1/4/5/27 recipients, four-row budget, continuation, server-query matching beyond first page, stale-query rejection and simulated keyboard reveal. |
| `unit-5-share-boundaries.cjs` | Enlarged320×568 layout with32px root font, last recipient reachable, in-flight close/reopen keeps send locked, matched receipt reconciles once without another POST. |
| `unit-5-share-recovery.cjs` | Lost response, stopped/reloaded late commitment, refused then legitimate send, exact payload/ID status-first retry; no server-cancel call. |
| `share-visual.cjs` | Sampled entry0/50/150ms and grip dismissal keep overlay/card/header opacity1, header black and body below it. Browser pointer grip dismisses and isolation cleans up. Screenshots inspected. |

[WebKit functional results](unit-5-final.webkit.json), [WebKit transition results](unit-5-visual-settled.webkit.json), and all six Chromium results are linked by filename and parsed into [integrity](unit-5-integrity.json). The final transition-only adjustment was followed by the visual probes in both engines; unrelated recovery tests were not restarted.

Settled unmodified screenshot comparison: zero differing header pixels in CSS crop(30,134)–(384,226), before/after body scroll431, for Chromium828×1792/DPR2 and desktop WebKit414×896/DPR1. Chromium physical rows268–275, including271, have zero differing pixels. [Pixel receipt](unit-5-pixels.json), [reproducer](compare-share-pixels.ps1). This is browser regression evidence, **not iPhone seam closure**. Captures: [Chromium before](unit-5-chromium-before.png), [after](unit-5-chromium-after.png), [Search](unit-5-chromium-search.png); [WebKit before](unit-5-webkit-before.png), [after](unit-5-webkit-after.png), [Search](unit-5-webkit-search.png). Keyboard-focus rings in these fixtures are intentional, not native touch appearance.

## Retained failures and corrections

`unit-5-first.webkit.json`, `unit-5-diagnostic.webkit.json`, `unit-5-avatar-corrected.webkit.json` and `unit-5-diagnostic2.webkit.json` retain early failures. Harness corrections: hidden remove must be queried outside the accessibility role tree; SVG intrinsic size is browser-dependent (WebKit84×42 for120×60 source), so require decoded bytes/aspect and fixed crop; generic post fixture needs its real internal-share contract. No source weakening was needed.

The historical boundary probe closed the reopened chooser again while its receipt read was settling, then demanded a UI callback from that dismissed visit. Diagnostic evidence shows one committed POST, one receipt GET, no remaining journal and no callback; `acknowledge` deliberately suppresses the callback while inactive. The corrected probe keeps the reopened active chooser until reconciliation. Its earlier in-flight close/reopen and duplicate prevention assertions remain, and the separate stopped/reopen recovery probe still passes. Delivery implementation was not changed.

The initial Chromium avatar run reused a CLI context containing an older fetch recorder and double-counted instrumentation. A fresh named session passes; the recorder now guards duplicate setup. `unit-5-share-avatars.chromium.txt` retains the failure. The first pixel comparison caught1462 changed Chromium pixels from the close icon still rotating after entry; top-edge rows were already identical. Waiting for all descendant animations/font readiness gives zero differences. `unit-5-pixels-first.json` retains the original result. The first raw captures remain in ignored local output. Python Pillow was unavailable; the checked-in Windows System.Drawing comparer uses existing host support without installing dependencies.

## Remaining work and handoff

Sections5/6 are **partial source work**, independently unreviewed and not installed. Actual permitted friend projection and production image decode remain server/combined-device work. I2's native R12 failures are recorded separately from U5 browser results. Both phones must recheck scrolling/transition clipping, circles, recipient search/focus and permitted/denied avatar behavior on the reviewed combined R. No owner acceptance claimed. No build/install, phone access, production settings, native edits or protected replay.

Latest consumed server remains `b9921b889539d0bb18a279ab2a0ddeaa7bdf32a9`; later context-only server publications await validated dispatch. Other batch units, comments scrim coverage and physical caret/keyboard/root/header-paint checks remain open. Next independent unit: remaining section1 shared work using I1, then Messages history, subject to peer inputs. No contract-request blocks independent work.

Reproduce: run `prepare-share-search-probe.py`; serve frontend Vite at127.0.0.1:4194 with `output/playwright/main-batch4-share-search/vite.config.mjs`. Run probes via Playwright CLI; the existing `run-comments-browser.mjs webkit <label> <probes...>` is the Windows WebKit fallback. `share-visual.cjs` writes labelled local captures under this managed worktree. Named browser sessions and Vite stopped; CLI diagnostics archived under that ignored output directory. Other checkouts and phones untouched.
