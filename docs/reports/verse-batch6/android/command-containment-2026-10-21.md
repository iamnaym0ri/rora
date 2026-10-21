# Ink Command Panel containment repair

Task `android-address-slice`, execution `android-mvht1f5g-t4636`, responding to iMac #637. Requirements B6-1.16 and B6-1.24 remain **in progress**. This is the corrective Ink-only client-slice for I6-SLICE-04, with the requested full page sweep. No Unit C expansion or server merge.

## Result and exact scope

**Implemented and observed on the A16; independent delta review pending.** The Publishing group keeps its left and right content insets at 200%. The sweep also repaired the History group heading, moderation reason selector, History range label/selector, and the light-palette Resources card background. The entire product delta from reviewed `15ed3a31aa06bc039cf40b9653e7e8c34a19ccce` is twelve added lines in `rora-frontend/src/verse-reader-phone.css`. Tests and evidence are separate. No authority, response, mutation, navigation, keyboard, native or Main presentation code changed.

Final executable/build source: **`a9e801abfb28cd62939abc6d25e8a25840777ab5`**. Implementation history: `514d6eae7b5594d542344c28853b8647e0b0022f` bounds task groups and form controls; `0d58489ae88d5aeee4b8e3f0062832ea93e125b6` fixes the range label found on the A16; final `a9e801abf` puts Resources cards on their Verse palette. Publication adds only documentation/evidence after this build. Full trees and source equality are in [verification.json](evidence/command-containment/verification.json).

The reviewed input was fetched from origin. iMac review `fd342d4a90eee30e8b8c5fe08f36662e18f9d721` and both supplied artifact hashes were verified. I6-SLICE-01, -02 and -03 are closed by #637. Their unchanged palette, active-visit return, keyboard/Focus/list and set-8 client evidence carries within its original limits. This CSS delta needs the iMac's affected iPhone checks before Unit B passes. No owner acceptance is claimed.

## What changed and why [C]

- Phone Reader command groups use `minmax(0, 1fr)` and shrinkable children. A word's intrinsic width can no longer enlarge a padded grid beyond its parent.
- Group headings below the page title use the existing configured body-size role, retaining the configured title font and colour. The Publishing label measures 14 px at 100% and 28 px at 200%; scaling is fully applied. Long labels wrap instead of consuming the right inset.
- Form controls may shrink within their parents. The History range label also wraps: merely bounding its select was insufficient because the label itself overflowed.
- Resources cards and their hover/selected state now use the existing panel tokens; their icons use the existing meta colour. The sweep exposed a literal translucent-black background under dark text in the cream preset. [Before capture](evidence/command-containment/resource-before.png). No new palette, font, creator option or typography suppression was introduced.

All selectors are under `.rd-command-page` in the phone stylesheet. Main, desktop/tablet, other recipe roots and the identity editor's own rules are unchanged.

## Reproduction and automated sweep [I]

`npx playwright test --config tests/verse-b6.config.ts -g "Command containment sweep"`: **4/4 pass**, covering **52 surfaces** (13 per configuration). The isolated server is port 4196 with no reuse of another checkout. An initial invocation without this repository-specific config was abandoned; it is not counted as evidence.

Before the first fix, Night 200% fails on the Publishing group, History group heading and moderation reason select: [browser-before.txt](evidence/command-containment/browser-before.txt). The first A16 sweep found another problem: the History select fitted its label while the label extended beyond the page. The expanded assertion reproduces this in [browser-window-before.txt](evidence/command-containment/browser-window-before.txt), with [native capture](evidence/command-containment/window-before.png). The final sweep is in [browser-after.txt](evidence/command-containment/browser-after.txt).

The shared read-only checker measures heading/card/control/label boxes against direct-parent content bounds **and every ancestor's content bounds**, allowing 1 CSS px for rounding. It separately checks heading text fragments, so an apparently contained box cannot hide overflowing text. Offscreen but laid-out content remains measured; hidden elements are excluded. Resources text/icon contrast is checked against the composited ancestor backgrounds at a minimum of 4.5:1. This is a bounded regression over the supplied fixture states, not a proof of every possible configuration or operation.

Both final Android builds pass the mandatory command-panel gate: **17 isolation files clean; operations 18/18; freeze 9568/9568**, then Vite/Capacitor/Gradle succeed. [Ordinary log](evidence/command-containment/build-ordinary.txt), [fixture log](evidence/command-containment/build-fixture.txt). No bypass. Legal source bindings are unchanged; the four inherited readiness failures and `activationAllowed=false` carry.

## Physical A16 sweep [P2 Android component, I]

Samsung A16 `SM-A166U`, serial `R5GL54K932P`, Android 16, 1080x2340 physical pixels, 384x832 CSS viewport, DPR 2.8125. Synthetic owner fixtures: Night Margins and cream Daylight Letters, same Ink layout with distinct existing configuration. All 13 surfaces were reached by native taps/scrolls in each palette at both scales, with a fresh screen/target read before each tap or swipe. No Save, submit, share, report, join or real-account social action was used.

`fixture-text-scale.mjs` requires the exclusive device lock, isolated hostname and fixture marker. It changes only the fixture document's `text-size-adjust`; a hidden 16 px probe measures 16/32 px at 100/200%, with visual viewport scale 1. It restores the original inline properties after each case. This is **isolated text scaling, not Android system-font-setting coverage**. No phone setting or network configuration changed.

The final 52 captures and 676 measured boxes have no inset violations. The identity editor naturally opens its keyboard and is captured in that state; no temporary text was entered. The earlier detailed IME/focus evidence carries because those rules are untouched. Each case returns to the fixture Main screen and restores text scale. `phone-events.jsonl` retains earlier exploratory runs as well as four final source/artifact bindings; only the four final `a9e801abf` runs supply the final page captures.

| Surface | Night 100% | Night 200% | Daylight 100% | Daylight 200% |
|---|---|---|---|---|
| Menu index | [capture](evidence/command-containment/night-100-index.png) | [capture](evidence/command-containment/night-200-index.png) | [capture](evidence/command-containment/daylight-100-index.png) | [capture](evidence/command-containment/daylight-200-index.png) |
| Verse Home | [capture](evidence/command-containment/night-100-overview.png) | [capture](evidence/command-containment/night-200-overview.png) | [capture](evidence/command-containment/daylight-100-overview.png) | [capture](evidence/command-containment/daylight-200-overview.png) |
| Insights | [capture](evidence/command-containment/night-100-insights.png) | [capture](evidence/command-containment/night-200-insights.png) | [capture](evidence/command-containment/daylight-100-insights.png) | [capture](evidence/command-containment/daylight-200-insights.png) |
| Verse Logs | [capture](evidence/command-containment/night-100-logs.png) | [capture](evidence/command-containment/night-200-logs.png) | [capture](evidence/command-containment/daylight-100-logs.png) | [capture](evidence/command-containment/daylight-200-logs.png) |
| Resources | [capture](evidence/command-containment/night-100-resources.png) | [capture](evidence/command-containment/night-200-resources.png) | [capture](evidence/command-containment/daylight-100-resources.png) | [capture](evidence/command-containment/daylight-200-resources.png) |
| Content and identity | [capture](evidence/command-containment/night-100-recipe.png) | [capture](evidence/command-containment/night-200-recipe.png) | [capture](evidence/command-containment/daylight-100-recipe.png) | [capture](evidence/command-containment/daylight-200-recipe.png) |
| Analytics | [capture](evidence/command-containment/night-100-analytics.png) | [capture](evidence/command-containment/night-200-analytics.png) | [capture](evidence/command-containment/daylight-100-analytics.png) | [capture](evidence/command-containment/daylight-200-analytics.png) |
| Members | [capture](evidence/command-containment/night-100-members.png) | [capture](evidence/command-containment/night-200-members.png) | [capture](evidence/command-containment/daylight-100-members.png) | [capture](evidence/command-containment/daylight-200-members.png) |
| Moderation | [capture](evidence/command-containment/night-100-moderation.png) | [capture](evidence/command-containment/night-200-moderation.png) | [capture](evidence/command-containment/daylight-100-moderation.png) | [capture](evidence/command-containment/daylight-200-moderation.png) |
| Design | [capture](evidence/command-containment/night-100-design.png) | [capture](evidence/command-containment/night-200-design.png) | [capture](evidence/command-containment/daylight-100-design.png) | [capture](evidence/command-containment/daylight-200-design.png) |
| Setup | [capture](evidence/command-containment/night-100-setup.png) | [capture](evidence/command-containment/night-200-setup.png) | [capture](evidence/command-containment/daylight-100-setup.png) | [capture](evidence/command-containment/daylight-200-setup.png) |
| Diagnostics | [capture](evidence/command-containment/night-100-diagnostics.png) | [capture](evidence/command-containment/night-200-diagnostics.png) | [capture](evidence/command-containment/daylight-100-diagnostics.png) | [capture](evidence/command-containment/daylight-200-diagnostics.png) |
| Archive identity editor | [capture](evidence/command-containment/night-100-identity-editor.png) | [capture](evidence/command-containment/night-200-identity-editor.png) | [capture](evidence/command-containment/daylight-100-identity-editor.png) | [capture](evidence/command-containment/daylight-200-identity-editor.png) |


Every screenshot above has a same-name JSON geometry/contrast receipt. Complete per-case results are `{palette}-{scale}-sweep.json`; `verification.json` binds all supporting files by SHA-256.

The receipt audit passes **151 checks** and records **145 supporting file hashes**. Final A16 measurements:

| Preset / scale | Heading bounds | Allowed content bounds | Font size | Resources minimum contrast |
|---|---|---|---|---|
| night 100% | 34.71–349.29px | 34.71–349.29px | 14px | 7.43:1 |
| night 200% | 34.71–349.29px | 34.71–349.29px | 28px | 7.43:1 |
| daylight 100% | 34.71–349.29px | 34.71–349.29px | 14px | 6.34:1 |
| daylight 200% | 34.71–349.29px | 34.71–349.29px | 28px | 6.34:1 |

## Preservation, artifacts and cleanup [C, physical observation]

All builds and installs used fresh relay `check_go` approval. Installs were in place under an exclusive device session, while the phone was available and unlocked. The fixture uses its separate local hostname and restrictive CSP; it does not use the real account's origin or backend writes.

- Ordinary APK: `a79e978646c9048b022d0517fd17f02e7db5a3ffc24f7dfb814c27f99bd3f71f`.
- Isolated fixture APK: `f8d78b871ae16c7f8e706696b6af2b0be63c54f6ed17c0fc7747e98708929f31`.
- Signer SHA-256: `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`; package `com.rorasocial.app`, version 1.0.0/code 2.
- Before, interim, before-final-palette and after receipts preserve account **30**, **12 drafts**, **0 actions**, every journal row hash and every captured durable local-storage value. Journal SHA-256 remains `3ad100fcecea82067a53344afc70f6c4bfe55591dee44b1b9844ca9b7e722304`.
- An early read immediately after an interim restore hit a boot-context IndexedDB SecurityError; a later backgrounded read timed out. Neither is counted as preservation proof. Successful ordinary-origin reads before further testing and after final restoration are the receipts used. No data clear, logout or account switch occurred.
- Final ordinary APK is pulled back and compared byte-for-byte. The ordinary bundle has no fixture markers; its origin is `https://localhost`, fixture marker absent, inline scale cleared, zoom 1. Phone returned to launcher, no keyboard, lock released and no ADB forward.

## Limits and next action

**I6-SLICE-04 implementation and A16 evidence are complete; independent iPhone delta review remains open.** The reviewer should inspect the final source delta from 15ed3a31, the Publishing/History/range/select bounds at 100/200% in both palettes, and the Resources palette correction. Carry all unaffected proofs. No new backend or native source was merged.

The broader child sweep includes the available populated, empty and unavailable fixture states. Some telemetry/add-on endpoints intentionally lack successful fixture payloads and display their existing local failure surface. This does not establish a live backend failure or successful completion of those operations. The full Command Panel task/copy/V18 audit, Design Studio combinations and other Reader layouts remain Unit C; grants and Channel Hub history remain Unit D. Stage 1 is not complete, and these limits do not become Stage 2 deferrals.

Skill-use record: `rora-android-phone` local skill/README guided locking, fresh native targeting, evidence labels and restoration; `playwright` guided the isolated browser regression. No new design-kit skill or vendor install informed this narrow repair.

**VERSE DIRECTION:** D2/D5 preserve each Verse's configured font/palette across the repaired groups and Resources cards; D8 gains bounded large-text containment evidence; D10 preserved. **MAIN UI TOUCHED:** none this turn; carried product contains only the approved mute change, **owner Q5 21 Oct**. **NEW SYSTEM:** none. No new V18 worded-button exception.

Resume from `docs/reports/verse-batch6/index.md` (Android) and `ledger.md`.
