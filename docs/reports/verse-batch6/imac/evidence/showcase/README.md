# Showcase evidence — 21 October 2026 UTC

Execution `imac-mvhhduwj-yj3r5`; documentation-only source. [Findings and design](../../showcase-direction.md).

## Methods / provenance

- **P2 iPhone component only:** native XCTest input via WDA16.15.0, local `rora-iphone` skill, exclusive `iphone hold --owner imac-managed` for each sequence. No Android Showcase observation this turn. Device iPhone11/iOS27.0,414×896CSSpx,828×1792 captures. No Rora build/install. `check_go(ios-build)` granted the existing WDA **test-without-building startup only**.
- **C / DOM supplement:** `geometry.js` runs read-only through Web Inspector. It does not emulate input, assert gesture success, expose URLs/tokens, or change storage. Saved rectangle/font/scroll/decoded-image measurements supplement native captures. Some intermediate target reads returned only to the tool log; the table below records the native sequence. Main lower-packet scroll setup used Inspector, explicitly not physical scroll evidence.
- **C:** `source-hashes.json` covers Showcase/Studio source byte-equal to base and Android736c1375. Raw contracts from the prior inventory carry; current presets extracted in the boards directory.
- **I / proposed design:** all drawn frames, vector sample art, names and 48/34 safe areas in the boards are synthetic. Actual registered presets/projections, not an app runtime or round-trip.
- **P2 principles supplement:** `android-aesthetic-supplement.md` is an exact attributed excerpt from Android736c1375; the private screenshot itself was not received. This pairs with the earlier iPhone study but does not prove broad Aesthetic behavior.

## Native sequence and captures

Each tap followed a fresh screenshot, AX or DOM target read; never a remembered coordinate across a changed screen. Native WDA reports in the execution log identify the input method. No calls/social controls were touched.

| Files | Native action and observation |
|---|---|
| `00-main.png`, `preservation-before.json` | Foreground existing Rora; account28,28drafts+3failed; baseline entry script. |
| `baseline-assets.json`, `01-hub-targets.json` | Asset read transport timeout retained, no repeat. The original completed script result was subsequently read:152/152 matching,0mismatches. Native Main Verse Hub tap207,827; Joined list. |
| `02-entry.png`, `02-entry-targets.json` | Native swipe207,703→207,340/650ms; Joined scroll510, Cast and Weld Enter freshly located25,440–129,474. |
| `03-arrival.png`, geometry | Native Enter77,457; empty Promenade. |
| `04-menu-targets.json`, `05-main-return-geometry.json` | Native freshly located menu380,310 then Exit293,97; Main Joined route restored, scroll0. |
| `06-feed-targets.json` | Native Feed66,827. Immediate settling read had no rows; later read found ordinary existing Showcase packets. Not a claimed load failure. |
| `07-gallery.png`, geometry | Inspector positioned existing shower Feed packet; native entry376,501. Populated Promenade has one unfeatured work. |
| `08-work.png`, geometry | Native work thumbnail62,780 opens2898 at start; normal view effect may run. Landscape image delivered. |
| `09-discussion.png`, geometry | Native swipe230,715→230,335/650ms; empty discussion field found at31,467.48–383,559.48. |
| `10-keyboard.png`, geometry; `10b-keyboard-settled-geometry.json`, AX | Native focus180,505; no typing/send. OuterY260, visible508, offset259.5. Field and Post visible; gallery context offscreen. |
| `11-dismiss.png`, geometry | Native accessory Done freshly identified by helper at369,542; outer0, visible896. No Return/Send key. |
| `12-wall-return-geometry.json` | Native downward swipe225,320→225,765/650ms; freshly located Back65,106. Same one-work Promenade wall; dense-position coverage absent. |
| `13-exit-geometry.json` | Menu380,307, then freshly located Exit292,84; `/main/feed`. |
| `14-second-gallery.png`, geometry | Inspector positioned existing caser Feed packet; native entry376,501. Home Rail, featured square image736×736. |
| `15-gallery-scrolled-geometry.json`, `15-scroll-owners.json` | Native swipe220,710→220,325/650ms; actual `.sw-scroll`558. Collection target read at16,246.81–398,724.31. |
| `16-square-work.png`, geometry | Native collection work202,402 opens1943 at start; full square320×320 contain. |
| `17-back.png`, `17-back-position.json`, `17b-back-settled.json` | Fresh Back66,104 returns same wall but collection457, stable across second read; original558 not restored. |
| `18-safe-main.png`, `18-cleanup.json`, `preservation-after.json` | Fresh menu380,310 then Exit292,84; Main Feed. Temporary asset-result global removed. All31 recovery rows/durable/push hashes preserved. |
| `preservation-verification.json`, `wda-stop.json`, `wda-final-status.json` | Comparison asserts identical rows and counts. Main Feed/no keyboard/dialog; WDA runner/forwards stopped. Final status exit1 means correctly unavailable after stop. |

Work2898/1943 opening is ordinary authorized reading, with an existing automatic view recording effect acknowledged. No endpoint was directly replayed or intercepted. No authoring/settings/media writes, feature toggles, joins, social tests, failed-action retries, network changes, account switching, install or storage clear. Keyboard was focused empty and never typed into. No new recovery rows were left behind; all31 hashes exactly match.

## Open coverage

Cabinet; real portrait/held/unavailable media; multi-item gallery/series continuation; Android; large text/assistive technology/reduced-motion and measured responsiveness; all mutation/denial/partial states and Studio round-trips. Synthetic drawings do not fill these gaps. NR-1 applies to the integrated native/client source, not this baseline.
