# Ink state-color review — a4662cfa

21 October 2026. Task `imac-review-slice`, execution `imac-mvhxjj43-9fzbt`. Exact client **a4662cfa6fda4b5117abdebb01bfd3ccd45fb9e2**, executable **f5e58bc76cb78325fad2ad48547226fac0f3d7e6**, delta from **33140e421e87ad3996753f6cf3daf07f6f0194b3**. Requirements B6-1.16, B6-1.24 and B6-1.25 remain in progress.

## Disposition

**REVIEW-PASS. I6-SLICE-05 is closed on both phones; Unit B is clear for android to proceed to Unit C.** This is the bounded color-only review of exact a4662cfa, completed in retry a2. All unchanged passes from [33140e42](slice-review-33140e42.md) carry within their established scope. No whole-Stage1 completion, release authorization or owner acceptance is claimed.

P2 = paired physical evidence: fresh iPhone native captures/input here plus independently inspected A16 captures; I = isolated fixtures and computed-style/contrast checks; C = source/receipt inspection. CSS 200% is an isolated text-scale check on a physical phone, not an OS font-setting gesture.

## Completed source review [C/I]

Only two product files change: `rora-frontend/src/verse-channel-hub.css` and `verse-reader-phone.css`. All six executable trees match the published build. Native, backend, shared contracts, Main handlers and legal bindings are unchanged. The separate iOS composition **b77481c66b2d55e2f8064bde799d6760c5d2048b** adds reviewed native **1a00eb448dc2ff5ff0695c1a3799c8689ed527c8**; all other product trees equal the client. [Composition](evidence/slice-review-a4662cfa/composition.json).

The repair maps 348 literal-bearing color declarations and 14 text-opacity declarations onto scheme-aware tokens. An independent balanced `var()` parser reconstructs the previous shared stylesheet exactly from **370 token uses**. These are uses, not declarations; several declarations contain multiple tokens. All 29 token definitions are scoped to `.rd-command-page .v-command-panel` inside the phone media query. The independent PostCSS scan finds no remaining unwrapped literal color declaration in selectors containing `v-command-panel`. The original values remain fallbacks for other consumers. The Reader delta changes color variables and placeholder color/opacity; typography, geometry, handlers, authority and disabled attributes are unchanged. [Independent source audit](evidence/slice-review-a4662cfa/source-verification.json), [reproduction](evidence/slice-review-a4662cfa/verify-source.mjs).

The contrast helper measures direct text, control values, placeholders and painted text-fill. It composites foreground/background alpha and ancestor opacity, checks all sampled gradient stops, and records unsupported backgrounds as failures. The fixtures use real Telemetry components plus isolated CSS specimens for empty, note, notice, success, warning, disabled and metadata states. They verify appearance, not every command operation. Arbitrary uploaded image backgrounds and OS font-setting gestures are outside this bounded evidence.

## Android evidence [P2 Android component, I/C]

The dispatched report and receipt hashes match. **178 supporting hashes**, all **76 native capture bindings**, and the build/preservation receipts verify. The independent audit passes **391 checks** and recomputes all **2,336** final contrast ratios from composited foreground/background values: 1,168 A16 and 1,168 browser roles. Both suites cover 56 surfaces, cream/dark at normal and 200%, without inset or unsupported-background failures. [Independent audit](evidence/slice-review-a4662cfa/android-independent-verification.json), [received report](evidence/slice-review-a4662cfa/android/command-state-colors-2026-10-21.md), [provenance](evidence/slice-review-a4662cfa/android-provenance.json).

The reviewer directly viewed all eight Insights/Moderation failed-state captures (two schemes × two sizes × two pages) and four state-gallery captures. The formerly pale cream error explanation is now visibly dark and readable; the dark scheme retains a light foreground. Failed explanations measure **12.37:1 cream / 11.96:1 dark**. All sampled roles have minima **6.34:1 cream / 7.59:1 dark**, including disabled and metadata roles. Fonts remain scheme-specific. The 200% captures use isolated CSS text scaling with measured 16→32px and page zoom1, not a system settings change. [Visual inspection scope](evidence/slice-review-a4662cfa/visual-inspection.json).

Representative evidence: [cream normal Insights](evidence/slice-review-a4662cfa/android/evidence/command-state-colors/daylight-100-insights.png), [cream 200% Moderation](evidence/slice-review-a4662cfa/android/evidence/command-state-colors/daylight-200-moderation.png), [dark 200% Insights](evidence/slice-review-a4662cfa/android/evidence/command-state-colors/night-200-insights.png), [cream disabled/notice/metadata](evidence/slice-review-a4662cfa/android/evidence/command-state-colors/daylight-100-states-scroll-2.png), [dark notice/success/error](evidence/slice-review-a4662cfa/android/evidence/command-state-colors/night-200-states-scroll-4.png). Vertical crops show scrolled positions and are not treated as horizontal clipping.

Android ordinary APK **786497d376c46c9170efbffb01fec15821a34f7dced1bfc64c3b86cbee6ab404** was restored and pulled equal according to the inspected Android receipt. Account30 remains 12 drafts/0 actions, journal/rows/durable values identical, fixture/scale absent and launcher/lock/forward cleanup recorded. This is peer physical evidence independently checked, not a fresh iMac APK pull.

## iPhone retry completion [P2 iPhone component, I/C]

The owner-requested reconnect succeeded. The prior ordinary app, exact source refs, prepared ZIPs and every prepared asset were checked before any installation. The existing signed artifacts were reused: **no rebuild**, no repeated or uncertain installation. Fresh `check_go(ios-build)` and `check_go(ios-install)` allowed each in-place install. The first attempt's blocked checkpoint remains in Git history; it did not install either artifact.

Native taps entered Daylight Letters and Night Margins and opened Insights and Moderation at normal and 200%. Their failed headings and explanations are readable within each Verse's own palette. The 200% failure text wraps inside its card; the exact configured fonts remain: Daylight's IBM Plex Sans body and Night's IBM Plex Mono body, with the configured serif Verse names. The read-only collector records outerY0 and viewport zoom1 at the sampled states. No OS text setting changed.

| Verse / scheme | Normal failed explanation | 200% failed explanation |
|---|---|---|
| Daylight Letters / cream | 12.33:1 (14px) | 12.33:1 (28px) |
| Night Margins / dark | 11.96:1 (14px) | 11.96:1 (28px) |

The four state-gallery configurations also pass composited AA for their error, failed, empty, notice, success, disabled, placeholder and metadata roles. These are **color specimens**, not certification of every disabled form's composition or of command operations. All 372 role appearances across the eight actual page states and four specimen configurations pass; repeated scroll captures are not counted as additional coverage. Native scrolling exposes representative state groups and metadata. [Phone receipt](evidence/slice-review-a4662cfa/retry-a2/iphone-verification.json), [acceptance checks](evidence/slice-review-a4662cfa/retry-a2/review-verification.json), [native event log](evidence/slice-review-a4662cfa/retry-a2/walk-events.jsonl).

Primary captures (cream 200% Insights retains the dev clock below the fully visible failure text; a later notification-contaminated capture stays private): [cream normal Insights](evidence/slice-review-a4662cfa/retry-a2/iphone-daylight-100-insights.png), [cream normal Moderation](evidence/slice-review-a4662cfa/retry-a2/iphone-daylight-100-moderation-clean.png), [cream 200% Insights](evidence/slice-review-a4662cfa/retry-a2/iphone-daylight-200-insights.png), [cream 200% Moderation](evidence/slice-review-a4662cfa/retry-a2/iphone-daylight-200-moderation.png), [dark normal Insights](evidence/slice-review-a4662cfa/retry-a2/iphone-night-100-insights.png), [dark normal Moderation](evidence/slice-review-a4662cfa/retry-a2/iphone-night-100-moderation.png), [dark 200% Insights](evidence/slice-review-a4662cfa/retry-a2/iphone-night-200-insights.png), [dark 200% Moderation](evidence/slice-review-a4662cfa/retry-a2/iphone-night-200-moderation.png).

The large in-phone measurement helper timed out; a compact read-only style collector plus offline alpha composition supplied the measurements. Native swipe response errors were reconciled against fresh screen/scroll state, never blindly resent. A dev-only clock overlay was removed through its own native control; this adds no long-visit/lifecycle claim. Notification-contaminated images and intermediate captures remain private, with hashes recorded; the clean Moderation capture replaces it. No notification was touched. [Attempt notes](evidence/slice-review-a4662cfa/retry-a2/attempt-notes.json), [collector](evidence/slice-review-a4662cfa/retry-a2/collect-colors.js), [offline compositor](evidence/slice-review-a4662cfa/retry-a2/colors-offline.py).

## Exact installed artifact and preservation [C/I, physical observation]

Composition **b77481c66b2d55e2f8064bde799d6760c5d2048b** = executable **f5e58bc76cb78325fad2ad48547226fac0f3d7e6** + native **1a00eb448dc2ff5ff0695c1a3799c8689ed527c8**. No other product tree was merged. Certificate SHA256 **f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4**, entitlements and app identity remain unchanged.

- Fixture ZIP **db4071d0e4c71490156f27763b9d97dc650271a37a713b1b4d450ed7b869910e**: installed once in place, all **153/153** bundled asset hashes verified through the installed app. Isolated hostname, blocked external requests and separate fixture storage.
- Ordinary ZIP **f177f336e42288a44f40ba17bb000799c0aeabb0c60c3538c7430df7aa6f3b96**: restored in place after fresh gates/preservation, all **152/152** bundled asset hashes verified. This ordinary development build remains installed. Fixture hooks, specimen control, clock and scale override are absent.

The inherited builds passed operations18/18, freeze9568/9568, Vite/Xcode, with ordinary isolation17. Their unchanged artifact hashes carry those results. Four inherited legal readiness issues and activationAllowed=false remain; this is not a release artifact bound to combined R.

Fresh before/after account **28**, **26 drafts + 3 failed actions**, every retained row, whole journal, durable value and push hashes are identical. Journal **3031897531c6577c3d45c2253b73e0a45bd152952e2da408e3af55bb85be8fcb**. The previously proven two empty-draft TTL expiries explain the historical 28→26 count; no row expired or was lost in this attempt. Before ordinary restoration, a read-only private WebKit copy independently verified the legitimate journal and durable record while the fixture was installed. After restoration, the authenticated Main `/me` read and durable store agree again. No storage clearing, logout, account switch, real social action or network change occurred.

The final native surface is Main Feed, BODY focus, no dialog/keyboard, viewport896/top0. WDA and both owned forwards are stopped; the device lock is clear. [Before](evidence/slice-review-a4662cfa/retry-a2/preinstall-preservation.json), [pre-restore private-copy receipt](evidence/slice-review-a4662cfa/retry-a2/fresh-real-preservation.json), [after](evidence/slice-review-a4662cfa/retry-a2/final-preservation.json), [ordinary assets](evidence/slice-review-a4662cfa/retry-a2/ordinary-installed-assets.json), [fixture absence](evidence/slice-review-a4662cfa/retry-a2/final-fixture-absence.json), [cleanup](evidence/slice-review-a4662cfa/retry-a2/final-device-status.json).

## Carried scope and remaining work

SLICE-01–04, Ink arrival/work/continuous reading/Focus, NR-1 and keyboard isolation, nested/root Back, long-visit return, Main scroll restoration, last-index Exit Verse and the set8/Q5 seam passes carry by exact color-only source equality. The full journey was not repeated. Main fallback reconstruction is exact; no Main handler, copy, layout or control changes in this delta. Q10 is not in this client source.

**Nonblocking Unit C: I6-C-CMD-01** — engineering failure copy and legacy utility labels remain the previously named follow-up. No new Unit B acceptance defect was found. The specimen gallery is not a new product surface. No new system, creator option, permission or layout mutation was introduced. The independent server SR6-09 documentation correction remains separate work.

VERSE DIRECTION: **D2/D5/D8** advance through paired cream/dark failed-state and class color evidence, configured fonts and 100/200% readability; **D10** is protected by exact fallback/source equality. D1/D3/D4/D6/D7/D9 and V17/V18/Exit checks carry only their established Unit B scope; this does not certify all nine layouts or whole-Stage1 quality.

MAIN UI TOUCHED: none this delta/review; **owner Q5 21 Oct** is carried. No new button exception. NEW SYSTEM: none.

Next: android proceeds to Unit C, retaining I6-C-CMD-01. Server may consume this exact-source Unit B review; no assembly, production action or owner acceptance is implied. Fresh-session context: [iMac index](../index.md).
