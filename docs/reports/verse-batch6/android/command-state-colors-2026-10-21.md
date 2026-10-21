# I6-SLICE-05 — Command state colours, 21 October 2026

Corrective **Ink-only client-slice**, B6-1.16 and B6-1.24. Implemented and observed on the A16; the iMac's exact colour-delta review remains pending. No owner acceptance or Stage 1 completion claim.

## Source and scope [C]

- Executable/build: `f5e58bc76cb78325fad2ad48547226fac0f3d7e6`; the publication adds documentation/evidence only.
- Reviewed predecessor: `33140e421e87ad3996753f6cf3daf07f6f0194b3`.
- Validated iMac review: `b10e91595f59b9116263533ead6d753304254073`, report `slice-review-33140e42.md` (#643). All three supplied artifact hashes verified. SLICE-01–04 are closed there; unchanged navigation, Focus, keyboard/NR-1, long-visit return and set-8/Q5 evidence carry.
- Product delta: only `src/verse-channel-hub.css` and `src/verse-reader-phone.css`. Android, iOS, backend and shared/legal trees are unchanged from the reviewed source. No server merge or Unit C work.

Full trees and exact captured-source bindings are in [verification.json](evidence/command-state-colors/verification.json). The shared client src tree is `e55be25b317d39e270f998c810a935618beb7458`.

## Repair [C]

The reviewed cream failed-state body was about 1.21:1 because a literal pale red ignored the Verse's scheme. The same class of problem existed in secondary text, notices and opacity-based availability states. This repair maps **all 348 literal-bearing Command colour declarations and 14 text-opacity declarations** to semantic tokens, defined only inside the Reader phone Command page. The [complete selector/property map](evidence/command-state-colors/color-map.json) includes foreground, background, border, outline, shadow and gradient colours. Transparent/currentColor remain structural/inherited values.

| Role | Reader mapping |
|---|---|
| Body/title and metadata | Existing Verse foreground; secondary text mixed with the Verse panel |
| Failed/error, success, warning and information | Foreground-led status colour, matching faint surface and border |
| Empty/loading/not-here/pending | Existing panel and readable secondary text; state wording remains distinct |
| Disabled/unavailable | Text stays opaque and readable; disabled attributes, capability checks and state labels remain |
| Image-preview washes/scrims | Verse colours with the original transparency retained |
| Chart bars | Visible foreground token rather than a faint state background |
| Placeholder | Verse secondary text; fixes an additional 3.90:1 dark Moderation placeholder exposed by the sweep |

The original literal values remain exact `var()` fallbacks. [Static audit](evidence/command-state-colors/static-audit.json) reconstructs every fallback and compares it byte-for-byte, after line-ending normalization, with the reviewed shared CSS. Thus non-Reader phone consumers, Main and desktop/tablet keep their previous styling. Fonts, sizes, spacing, geometry, action handlers and authority are unchanged. No configuration or creation-time lock changes.

## Verification [I; physical Android component of P2]

`npx playwright test --config tests/verse-b6.config.ts --grep 'Command containment sweep'`: **4/4 passed**, covering cream and dark at 100% and 200%. Each configuration checks the Menu index, all eleven child pages, the identity editor and state specimens: **56 surfaces and 1,168 text-role checks**. The A16 repeats the same matrix with native navigation: **56 primary screenshots plus 20 overlapping state-scroll captures**, also 1,168 text-role checks. All sampled headings/cards/controls retain their inset bounds.

The contrast checker visits every rendered direct text role and control value (including selected options and placeholders), uses the painted text-fill colour, and composites foreground alpha, background layers and ancestor opacity. CSS Color 4 resolves through canvas; gradient stops are conservatively bounded. Every body-text role must meet 4.5:1, including disabled roles. It never silently skips an unsupported background. The older Resource checker was corrected to parse CSS Color 4 channels and still runs its existing assertions.

Actual Telemetry components supply loading/read-failed/source-failed/pending/not-here and value/reason states. Additional isolated specimens use exact production CSS roles for history empty, notes, success/error feedback, warning/info/success notices, disabled commands/tools/actions, unavailable metrics, compatibility and timestamps. These prove typography, not that every corresponding operation works.

| Preset, both scales | Failed explanation (Insights/Moderation/Diagnostics) | Minimum across all sampled roles | Minimum state-specimen role |
|---|---:|---:|---:|
| Daylight Letters | 12.37:1 | 6.34:1 | 8.73:1 |
| Night Margins | 11.96:1 | 7.59:1 | 9.68:1 |

Physical device: Samsung A16 `R5GL54K932P`, Android 16, WebView 155.0.8059.43, 384×832 CSS pixels / DPR 2.8125. Isolated CSS `text-size-adjust` measured 16/32px with viewport zoom 1; **no system font settings or networking changed**. Both presets retain their own scheme/fonts. Representative failure and state-scroll captures were visually inspected; the complete set is hashed in the receipt.

Initial harness runs found the placeholder issue and a legacy RGB-parser false failure, both resolved. Native capture helpers were adjusted to fresh-hit-test scroll space above Main's navigation and to match a CSS-uppercase fixture label by textContent. Final captures all bind to `f5e58bc76cb78325fad2ad48547226fac0f3d7e6` and the final fixture hash. These harness corrections do not change product input handling.

Both final builds passed mandatory isolation **17 files**, operations **18/18**, freeze **9568/9568**, Vite and Gradle. Focused fixture lint passed. Legal readiness still has exactly the four inherited issues; `activationAllowed=false`, no binding changed. The final receipt passes **394 checks** and hashes all supporting files.

## Installation and preservation [physical Android/C]

- Ordinary APK, installed and pulled back equal: `786497d376c46c9170efbffb01fec15821a34f7dced1bfc64c3b86cbee6ab404`.
- Isolated fixture APK: `5adf92ff6341fc01990d6843bb0b913fe220027042e5640b5568a6fd87266589`. It is no longer installed.
- Signer unchanged: `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`; app `com.rorasocial.app`, 1.0.0/code 2.
- Ordinary artifact has **152 assets**, hostname `localhost`, and no fixture/clock/state-gallery markers. Final readback has no fixture, no scale override, zoom 1.
- Before 09:15:12 UTC, interim 09:31:47 UTC, after 09:42:50 UTC: account **30, 12 drafts, 0 actions**. Every journal row and durable value is identical. Journal SHA-256 `3ad100fcecea82067a53344afc70f6c4bfe55591dee44b1b9844ca9b7e722304`. Session remains valid; normal cookie rotation is not presented as byte equality.
- Final phone surface: launcher; keyboard dismissed, device lock released, forwards absent. No real social/moderation actions, saves, sends, network changes, logout or data clearing.

## Remaining scope and handoff

The iMac should re-review only `33140e42..publication`, carrying prior unaffected passes, and physically confirm the colour delta in cream/dark at 100/200%. New iPhone colour evidence is **pending**; its latest peer baseline is account28/26 drafts+3 failed actions, with the two prior empty TTL expiries independently reconciled in #643. This turn makes no fresh iPhone claim.

**I6-C-CMD-01** (engineering failure copy and inherited worded task controls) remains the named, nonblocking Unit C follow-up. Arbitrary uploaded imagery behind preview text, OS font settings and the full command-operation matrix are outside this bounded colour proof. Latest server work and Unit C remain unmerged/unstarted as directed. Stage/owner acceptance remain open.

**VERSE DIRECTION:** D2/D5/D8 advanced by scheme-aware state colours and the paired A16/isolated sweeps; D10 protected by fallback source equality. **MAIN UI TOUCHED:** none this turn; earlier approved mute remains bound to **owner Q5 21 Oct**. **NEW SYSTEM:** none. No new worded product-button exception; the state-gallery controls exist only in the isolated fixture and are absent from the ordinary APK.

Resume at the [Android index](../index.md#android), [live ledger](../ledger.md), this report and the [receipt](evidence/command-state-colors/verification.json).
