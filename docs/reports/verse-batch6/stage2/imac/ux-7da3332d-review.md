# iPhone FILTER-01 markup successor review

28 October 2026. VERSE-B6S2 r2, CP-05/09 and B6-2.04. Execution `imac-mvrvas6p-9mf6w`, input #1039. Reviewed client **7da3332d39e904e9d88e579901241e1e1a670a0f**, base **76f18436df3feab9fb179ba09204030574534024**. Prior iMac verdict #1038 and documentation **8a8fd6ee5676b324768b2db16fda449ed0e593cc**.

## Verdict

**CHANGES REQUIRED: CP-UX-IOS-FILTER-01 remains P2.** Both exact right +21.5pt native taps still focus Search and open the keyboard. Left, top and bottom edge taps pass. The added middle-field tap focuses Search correctly and dismisses without typing. The installed wrapper is DIV, with no label association, so the proposed label explanation does not resolve this reproduction.

New passive observation identifies the delivered event transition: pointer/touch events target the filter at **x394.5**; subsequent trusted mouse/click events target the search input at **x395**, which is the button's exact right edge. This is evidence of the coordinate/target transition, not a claim to have traced every browser targeting rule. The failed native outcome remains a failure.

Proposed register state: `LG-ALL-res-01` / `UX-ALL-resources-01`, FILTER-01 **residual reproduced**; the supplied markup change is installed, but this finding is not fixed. The shared-client writer/coordinator owns the next correction or disposition. No native change, owner blocker, owner acceptance or batch-verified claim.

## Source and build identity

C: fetched the exact commit into the full detached worktree `.b6-builds/ux-7da3332d`. The only product delta is `<label>` → `<div>` around the search row in `commandPanelResourcesSection.jsx`, plus its explanatory comment. The input retains `aria-label="Search resources"`; the button and input handlers, CSS, capabilities and API contracts are unchanged. Matching CSS selectors use the class, not the label tag. Main, backend, shared/legal and native code are equal to the base. Native tree **3c19c1672ae73f92c270ef583e5d9100c39490c8** also equals current iMac source; shared source tree **8033a5d5d49eadc12be1f1a3ea9c0d064135bac4**. All three deployment guards remain false. iMac changed only its reports, evidence, context and index.

D/I: both check_go grants allowed; **one ordinary signed build and one in-place install**. Debug configuration, ordinary release-channel profile, existing signing team 9W8CN9V8NR, app `com.rorasocial.app`, version 1.0.0/build 1. No fixture markers; activationAllowed=false. Site origin `https://rorasocial.com`, API `https://api.rorasocial.com`; R2a `87ede232` is the supplied API pin. No production operation. Generated SPM dependency paths change only in the build checkout.

- ZIP SHA256: `3fec15f19dc924bbbcc0a89b25960cc5d28f8f9ae6527776272b323eab8d6a47`.
- Executable SHA256: `a9e7faa61a6e1d847b8ba50693cdfded465b3b68d5930251458ef2182297d6de`.
- Signed-app manifest SHA256: `980b8c8594e7ce20c4fdfe50770b90400d9264c0e4626d00aab72b1108614d31`.
- Operations isolation 17 files clean, operations 18/18, freeze 9813/9813 without regeneration; Vite, Capacitor, Xcode and signing pass. Bundle scan 67 text assets, 0 forbidden findings. **152/152 installed assets match**.
- Installed sequence 5340, URL `7834D753-99B8-4FBD-B4B4-3299EA91A65C/ordinary.app/`.

## Requested physical checks

P2: iPhone 11 / iOS 27.0, 414×896pt, WDA 16.15.0 native XCTest input under `imac-managed`; fresh screen and target before each input. I: read-only Inspector geometry and passive native event observation, not substitute touch proof.

State: owner Reader → Command Panel → Resources, top of page, default filters untouched. Button x351,y351.1875,w44,h44; its right edge is 395. Circle 30×30 and both rectangles are identical to #1038. Search input x18,y350.1875,w378,h46, right 396. Installed search wrapper DIV; input has zero associated labels; filter has no label ancestor. Accessible names remain Filters / Search resources.

| Native trial | Point (pt) | Actual outcome |
|---|---|---|
| Right +21.5, first | 394.5,373.1875 | **FAIL:** Filters closed, Search INPUT focus, keyboard388pt |
| Right +21.5, second | 394.5,373.1875 | **FAIL:** same; passive event trace below |
| Left −21.5 | 351.5,373.1875 | PASS: Filter resources open, keyboard0 |
| Top −21.5 | 373,351.6875 | PASS: Filter resources open, keyboard0 |
| Bottom +21.5 | 373,394.6875 | PASS: Filter resources open, keyboard0 |
| Middle of field | 207,373.1875 | PASS: Search focuses, keyboard388; native Done dismisses to0, value remains empty |

Outer scroll remains 0. Each successful sheet closes via Close. All types / All visibility / Active remain unchanged; no active filter existed, so the prior installed lit-state coverage limit carries. No typing in Resources and no filter selection. The first failed assertion is retained; remaining requested trials were completed separately after native keyboard dismissal.

**Event trace on right trial 2:** pointerdown, touchstart, pointerup and touchend are trusted, x394.5,y373, target `BUTTON/resource-filter-open`. Mousedown then becomes trusted x395,y373, target `INPUT/resource-search-input`; focusin targets that input, followed by mouseup and click at 395 on the input. All sampled events have defaultPrevented=false. `right-native-events.json` records this. The once-only passive listeners send no event, prevent no default, and change no app/form value; listeners and temporary sample are removed after capture.

**Precise shared-writer suggestion, not implemented:** make the real button cover the delivered x395 click while retaining the 30pt circle and its centre. A 46pt button, right 0, circle inset 8 would geometrically cover x350–396 while keeping the circle at x358–388; assess that small CSS option against the accepted layout and repeat the existing ±21.5pt boundary. This is a proposed correction, not a tested fix or permission to alter Main. The label removal alone is not sufficient on this device.

Evidence: `filter-edges.json`, `right-native-events.json`, `search-mid-field.json`, `review-results.json`. Full live UI captures stay private at `.b6-builds/ux-7da3332d-artifacts/private/`; 42 captures have a published hash index. No simulated DOM interaction or fixture was used.

## Preservation and cleanup

WDA connected on the first start; no passcode request or prompt. Before-build 08:44:42Z, preinstall 08:47:37Z, postinstall 08:48:23Z and final 08:52:24Z preserve **account 28, 0 drafts / 3 failed actions / 0 mutations**, every row, durable journal and push state, matching #1038. Journal SHA256 **2d1bd4a73f3e24b840f18dd4a73b6adcc507e5f94bfca283e086c244b20541f8**. Copied WebKit storage independently agrees via SQLite mode=ro. Raw storage stays private.

Final **Feed / BODY / 0 dialogs / 0 keyboard**, no temporary text remains. WDA, forwards and runner stopped; holder null. No uninstall, clearing, logout, account switch, network or OS-setting change; no real save/send/invite/report/upload/join/role action. Normal entry/read/presence telemetry may occur.

One harness mistake is retained: the source-identity reader initially requested the shared CSS blob from the older native-only iMac branch where it is absent. It was corrected to compare CSS across the exact two client commits and native source against iMac. This is unrelated to the recorded product failures; no failed test was relabelled PASS.

## Carry and limits

Every unchanged #1024/#1035/#1038 pass carries: sheet long/flick/short/nested isolation, Members start/Setup return, create Visibility, actual 44pt sizing and unchanged 30pt visual. Earlier #1010/#1008/#1004/#950/#962/#996/#1001/#1000/#983, the eighteen partial proof rows and withheld dispositions remain unchanged. The markup delta changes no declaration/capability/request/authorization/persistence/fresh-read/receipt contract. Their prior source/fixture/disposable-DB evidence and limits carry; this turn adds only installed destination, close/re-entry and direct focus observations. No new write proof or full-batch verdict.

MAIN UI TOUCHED: none. VERSE DIRECTION: D12 physical boundary still fails; visual identity and the other passing edges are preserved. Skills-used: **rora-iphone** fresh native input, lock and preservation; **Impeccable 08d5b470** SKILL/operate/adapt.native/ios/layout/typeset/harden/audit.native, text only, existing 123/123 pinned kit proof carried. Decision: preserve the established visual, distinguish source semantics from native activation, and retain exact failures while investigating the same requested trial. No hooks, native UI edit or new dependency.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md` at the pushed documentation commit named in the handoff. Standby after one round-parity verdict; never batch-verified.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/ux-7da3332d-review.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/ux-7da3332d-evidence/install-receipt.json
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/ux-7da3332d-evidence/right-native-events.json
