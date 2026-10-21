# Ink containment delta review — 33140e42

21 October 2026. Task `imac-review-slice`, execution `imac-mvhub1k5-fn8bi`. Exact reviewed client **33140e421e87ad3996753f6cf3daf07f6f0194b3**, delta from **15ed3a31aa06bc039cf40b9653e7e8c34a19ccce**. Executable **a9e801abfb28cd62939abc6d25e8a25840777ab5**. Evidence codes: P2 means paired physical components, with iPhone input performed here and A16 evidence independently inspected; I means isolated checks; C means source/receipt inspection. Neither an Inspector measurement nor a browser test alone proves touch.

## Verdict

**CHANGES-REQUIRED — one readable-text defect, I6-SLICE-05.** I6-SLICE-04 is fixed on both phones. The expanded sweep exposes an inherited failed-state color that remains unreadable on cream Command Panel pages; this is not a regression introduced by the 12 new CSS lines. It lies inside the coordinator's Unit B acceptance for readable text and Command Panel pages, so it is the sole remaining slice gate. All other unchanged passes carry.

### I6-SLICE-05 — failed-state body text ignores the light Verse palette

**B6-1.16 / B6-1.24; D5/D8; P2, I, C.** Phones/builds: iPhone11 on exact a9e801ab+native1a00, and physical A16 on the exact a9e801ab fixture recorded in 33140e42. State: Daylight Letters (Ivory Dossier / cream) → Menu → Insights, or another child with the shared failed-state container. The isolated fixture supplies an unavailable/invalid read; no live fault or real mutation was induced.

Expected: the error explanation remains readable against this Verse's own light scheme at normal and 200% text, while preserving its configured font. Observed: the error body inherits literal `rgba(255,190,190,0.9)` from `.v-command-panel-insights-state.is-unavailable.is-tone-failed`; its warm translucent background is laid over cream. iPhone 14px body contrast is **1.209:1** after foreground/background alpha compositing. The heading and retry control are dark and readable, but the explanation is pale pink. The native 200% capture measures the same 1.209:1 at 28px, with no background images in the compositing chain. Increasing text size does not repair that color pair. Cream Moderation’s shared error body is 1.213:1. The dark control has 9.409:1 in Insights, confirming why this inherited rule escaped the dark-only view.

Decisive evidence: [iPhone cream normal Insights](evidence/slice-review-33140e42/iphone-daylight-100-insights.png), [computed colors/contrast](evidence/slice-review-33140e42/iphone-daylight-100-insights.json), [iPhone cream200% Insights](evidence/slice-review-33140e42/iphone-daylight-200-insights.png), [200% metrics](evidence/slice-review-33140e42/iphone-daylight-200-insights.json), [A16 cream normal Insights](evidence/slice-review-33140e42/android/evidence/command-containment/daylight-100-insights.png), [A16 cream200% Moderation](evidence/slice-review-33140e42/android/evidence/command-containment/daylight-200-moderation.png). The same shared treatment is visible in the supplied cream Verse Home, Analytics and Diagnostics captures; this is one rule-family finding, not separate defects per page. [Source trace](evidence/slice-review-33140e42/error-source-trace.txt): `verse-channel-hub.css:146–150`, used by `commandPanelTelemetry.jsx:201` and the diagnostics failed-state path. The Reader phone palette overrides do not cover this failed-state body. The peer's contrast assertion covers Resource rows only; all 344 receipt/containment checks can pass while this text fails.

**Requested repair:** use a light/dark-aware foreground for the failed-state body/note within the Reader Command Panel, retaining each Verse's font and scheme and a meaningful error treatment. Cover the shared failed-state family, not just the Insights instance. Add a composited-color assertion for these error explanations and show cream/dark normal / 200% error captures on both phones. Preserve the repaired grid/card widths. Carry SLICE-01–04 and unaffected keyboard/return evidence; no full journey repeat is requested for a color-only correction.

### Named Unit C follow-up; not an extra Unit B gate

**I6-C-CMD-01 (C/P2): operational error copy and utility labels.** The expanded fixture shows engineering-facing reasons such as “Telemetry returned an invalid response” / “The service read returned an invalid response”, and legacy worded Refresh controls. Finish their user-facing wording and V18 utility-button treatment with the already-outstanding full operational Command Panel work. This follow-up does not expand the bounded containment review or reopen Reader's utility/icon passes. No new word exception is granted here.

## Review scope and source [C]

The publication's six build trees equal a9e801ab. The only product delta is **12 added lines in `rora-frontend/src/verse-reader-phone.css`**. It makes phone Command Panel grids and controls shrink, wraps the History range, sizes subordinate group labels with the existing body-size/title-font tokens, and applies existing Verse tokens to Resources cards and icons. It does not change Main, native code, backend, shared contracts, Reader reading/Focus behavior or return logic. The other code changes are fixture/test assertions. [Exact composition and diff](evidence/slice-review-33140e42/composition.json).

The separate iPhone composition is **ac794fd9c2294e66fccdbe98990baa8f85248528**, consisting of a9e801ab plus reviewed native **1a00eb448dc2ff5ff0695c1a3799c8689ed527c8**. The shared-client/backend/shared/Android trees equal33140e42; the iOS tree equals1a00eb44. No shared-client product edit was authored in this review.

## Containment and sweep [P2, I, C]

The received [Android report](evidence/slice-review-33140e42/android/command-containment-2026-10-21.md) and verification hash match dispatch. All 147 imported files are pinned by [provenance](evidence/slice-review-33140e42/android-provenance.json). **344 independent checks pass**, covering all 145 supporting hashes, source equality, all 52 surfaces/676 measured boxes, real 16→32px scale probes at pagezoom1, four final native source bindings, preservation and build receipts. [Independent audit](evidence/slice-review-33140e42/android-independent-verification.json).

The checker now tests direct-parent and ancestor insets and heading text fragments, with 1px tolerance, rather than only control boxes. Normal/200% cream/dark Publishing headings and cards retain both insets. A16 heading bounds are 34.71–349.29px, matching the allowed content bounds, at 14/28px; the configured fonts remain distinct. Resources sampled contrast minima are 6.335:1 cream and 7.432:1 dark. Native screenshots and metrics cover the index, Verse Home, Insights, Logs, Resources, Content and identity, Analytics, Members, Moderation, Design, Setup, Diagnostics and archive identity editor. This is populated/empty/unavailable fixture coverage, not certification of every live operation.

**I6-SLICE-04 is closed.** Fresh iPhone 200% Night Publishing heading and card fit exactly within 35–379px, retaining IBM Plex Mono at 28px; native input opens the section and outer scroll remains0. [Capture](evidence/slice-review-33140e42/iphone-night-200-recipe.png), [metrics](evidence/slice-review-33140e42/iphone-night-200-recipe.json). The earlier loss of the right group inset is the issue closed here; the previous review did not establish a missing glyph. Vertical scrolling and single-line input-value scrolling are not treated as clipping defects.

## Fresh iPhone containment and native input [P2 component, I]

On iPhone11/iOS27,414×896, native input visits Content and identity, Insights/History range, Resources (including card scrolling), Moderation select/textarea and the archive identity editor. Normal and 200% checks use the existing native text bridge's CSS effect in the isolated fixture, with pagezoom1; this is not an OS font-setting gesture. The paired A1616→32px probes have the same limitation.

At200%, both iPhone Publishing headings/cards remain within 35–379px; the group label is28px. The Night title font is IBM Plex Mono and cream uses its own configured sans font; the body and card colors remain scheme-specific. **22 fresh iPhone captures / 360 measured boxes pass the inset assertions**, alongside the 52 A16 captures / 676 boxes. Resources cards retain readable text/icon contrast in both schemes. Native scrolling makes the below-viewport content reachable; the captures intentionally include scrolled states, not an assertion that every page fits in one viewport.

Both Night and cream focused identity fields remain visible above the native keyboard: visible region 508px, viewport top0, outerY0; input font 32px and horizontal bounds 19–395px. Native Done dismisses the keyboard. The editor is opened from a command destination that closes the Menu; closing it returns to the Reader root, as in the carried behavior. No Save, Send, Report, Join, Like or Share action is pressed. [Native input log](evidence/slice-review-33140e42/walk-events.jsonl), [Night editor](evidence/slice-review-33140e42/iphone-night-200-editor.png), [cream editor](evidence/slice-review-33140e42/iphone-daylight-200-editor.png).

Tooling limits are retained honestly: an initial Main reveal swipe started over the dock and did not move the list; its start was corrected from a fresh screenshot. Intermittent Inspector read timeouts were retried read-only. One native Resources swipe returned an error although fresh inspection established that it had completed (scrollTop 1093); it was not repeated. A helper expected a Menu Back after editor close, found no target and did not tap; fresh inspection showed the Reader root, and the root exit was used. None required a restart, reinstall or data change.

## Carried passes and convergence boundary

Every unaffected pass from [31a7b2f3](slice-review-31a7b2f3.md), [de6ddf4a](slice-review-de6ddf4a.md) and [15ed3a31](slice-review-15ed3a31.md) carries by scoped source equality. This includes title-start reading, continuous reading/Focus/list position, Reader/Command NR-1 with native1a00, nested/root Back, isolated28-minute return and stale/account/path defenses, modal isolation, safe areas, the prior icon targets, last-index Exit Verse, typed SR6-06 client outcomes and Q5 mute behavior. SLICE-01/02/03 remain closed. No actual28-minute background-lifecycle claim is added.

The round 5 convergence rule is applied: full operational command coverage, other recipes, Studio round-trips and other-layout NR-1 remain their own units. A readable-text defect on the reviewed Command Panel pages is within Unit B acceptance. Other observations are named Unit C follow-ups rather than added Unit B gates.

MAIN UI TOUCHED: none in this delta or by the reviewer. The carried Main mute presentation remains the approved **owner Q5 21 Oct** change; the return seam is unchanged.

NEW SYSTEM: none. No creator option, mutable layout, recipe expansion or native dependency was added. No new V18 word exception is approved by this review.

## Build, installation and preservation [C, I, physical iPhone]

Ordinary ZIP SHA256 **115ece908966fdfcafc7b0c933c3d1acbe9555839927598cb99bf89c93771c80**; isolated fixture ZIP **e93e1a3ced0accc4369b54c8ef69a1c382ea61eabbefc535659b892aa1e052c3**. Both use bundle `com.rorasocial.app`,1.0.0/build1, unchanged certificate **f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4** and unchanged entitlements. [Artifact manifests](evidence/slice-review-33140e42/artifacts.json).

Both builds pass the mandatory operation 18/18 and freeze 9568/9568 checks, Vite and Xcode; ordinary isolation 17 passes. The ordinary artifact contains no fixture markers. Legal-bearing product files are unchanged from the previously reviewed client; its four inherited readiness issues and activationAllowed=false carry. No new legal clearance or production readiness is implied.

Fresh prebuild and immediately preinstall checks show account 28, **28 drafts + 3 failed**, all 31 row hashes, durable journal and push hashes unchanged; journal **0ff31d78669cf46835838cfa819323c50aef1098d97c9371021a10e0a23e6419**. The installed predecessor matched 152/152 asset hashes before any installation. The ordinary replacement was built before the fixture. The fixture uses `b6-reader-fixture.local`, synthetic account 1001, isolated storage, blocked external transports and inert notification bindings. Native input is recorded separately from read-only Inspector measurements. No real social controls, networking settings, login/logout or owner data were changed.

## Direction score within this delta

| Check | Disposition |
| --- | --- |
| D1/D2 | Existing arrival/chrome passes carry; palette/typography remain distinct in the checked pages |
| D3 | Nested/root Back and long-return passes carry; fresh native navigation does not change their scope |
| D4 | Ink only; no new certification of the other eight layouts |
| D5 | Publishing/Resources/editor configuration passes; failed-state light text is SLICE-05 |
| D6 | Read-only page navigation and prior isolated operation outcomes carry; full operation coverage remains outstanding |
| D7 | Existing preset projection only; no full Studio save/round-trip claim |
| D8 | SLICE-04 containment passes; SLICE-05 failed-state readability is changes-required |
| D9 | No copied Aesthetic assets or new design system |
| D10 | No new Main delta; approved Q5 and permitted return seam carry |
| D11 | Prior Ink utility/44pt accessible-name checks carry; legacy operational labels are named Unit C follow-up |
| D12 | Last-index worded Exit Verse and prior role reachability carry by source equality |

VERSE DIRECTION: D2/D5/D8 advanced by the paired containment review and concrete failed-state readability finding. D3/D10/D11/D12 carry only their previously verified scope. No whole Stage 1 or owner acceptance is claimed.

## Preservation reconciliation and final receipt

**C/I: two empty draft rows expired during the round; no unexplained loss.** The initial and immediate preinstall journal contained 28 drafts + 3 failed actions. A fresh private read-only WebKit copy immediately before ordinary restoration still contained that exact 31-row journal. On ordinary startup, two empty Reader2922 rows were absent: an empty comment string and a false reply marker, both stamped 14 October 08:48:44.847Z. Their existing seven-day TTL ended **21 October 08:48:44.847Z**, during the fixture round.

The first post-restoration count assertion intentionally failed; input stopped while the difference was investigated. [Actual-source isolated expiry proof](evidence/slice-review-33140e42/verify-expiry.mjs) runs the reviewed, unchanged recoveryStore against that private pre-restoration snapshot in memory. It produces the **exact observed whole-journal hash**, not merely the same count. All **29 retained rows are identical**, all three failed actions remain, push hashes are unchanged, and the durable journal matches the working copy. No row was manually removed, rewritten or recreated. This establishes consistency with existing expiry, without claiming to have instrumented the runtime caller. [Receipt](evidence/slice-review-33140e42/expiry-verification.json).

Current preservation baseline is **account 28, 26 drafts + 3 failed actions**, journal **3031897531c6577c3d45c2253b73e0a45bd152952e2da408e3af55bb85be8fcb**. Do not reuse the older 28-draft count or claim that all 31 remained unchanged. The private SQLite snapshot and real-account screenshots stay outside committed evidence; only hashes, counts and structural observations are published.

**P2 component/C: ordinary restoration verified.** Exactly one fixture install and one ordinary restoration occurred, each under a successful check_go and fresh preservation/availability check. Installed fixture assets match **153/153** expected hashes; restored ordinary assets match **152/152**, with no fixture hook and no text-scale override. [Ordinary installed assets](evidence/slice-review-33140e42/ordinary-installed-assets.json), [final preservation](evidence/slice-review-33140e42/final-preservation.json), [final safe state](evidence/slice-review-33140e42/final-safe-state.json). The final native Feed tap uses a freshly located and hit-tested target. Main Feed is foreground, zero dialogs, BODY focus, viewport896/top0/outer0. WDA runner and both forwards are stopped ([cleanup](evidence/slice-review-33140e42/wda-final-status.json)). The ordinary dev build remains installed under owner decision5; no release claim is made.

[Review verification](evidence/slice-review-33140e42/review-verification.json) passes all 22 fresh capture inset assertions and preservation/asset checks, while explicitly retaining the measured error-contrast failure. The A16 ordinary-restoration and account30/12-draft receipts remain independently inspected evidence from Android, not a new remote install by this reviewer.

Requirements moved: B6-1.16, B6-1.24 and B6-1.25 remain in progress. SLICE-04 is independently verified; SLICE-05 blocks this exact Unit B slice. Unit C copy/utility-label follow-up is named but does not block this verdict. No claim of owner acceptance or Stage 1 completion.

Fresh-session context: [iMac index](../index.md). Phone automation used the [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) and exclusive device holds.

