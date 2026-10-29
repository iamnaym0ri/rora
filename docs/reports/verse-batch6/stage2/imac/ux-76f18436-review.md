# iPhone FILTER-01 successor review

28 October 2026. VERSE-B6S2 r2, CP-05/09 and B6-2.04, execution `imac-mvrun8lm-l8qcg`, task `imac-adapt-round`, input #1036. Exact client **76f18436df3feab9fb179ba09204030574534024**, base **d93fdbeac51881d472f40163ef78a14793559ae5**. Previous verdict #1035, iMac documentation **eeaf4baf713b174f1ed86465a7b2cae7633cb15c**. API R2a `87ede232` is the supplied pin; no production operation by iMac.

## Verdict

**CHANGES REQUIRED: CP-UX-IOS-FILTER-01 remains P2.** On the ordinary installed successor, both requested right +21.5pt native taps still focus Search and open the keyboard. The other three edges open Filter resources without the keyboard. The actual button now measures 44×44, and its 30pt visible circle stays in exactly the previous position. Neither source geometry nor the three passing edges closes the reproduced right-edge defect.

Proposed register disposition: `LG-ALL-res-01` / `UX-ALL-resources-01`, FILTER-01 remains partially fixed with its residual **reproduced**, not reviewed/installed as fixed. No native change is indicated. The temporary shared-client writer/coordinator owns the next correction or disposition. No owner prerequisite blocks standby; no batch-verified or owner acceptance claimed.

Implemented: the exact supplied CSS successor. Independently reviewed: the one product-file delta and five physical boundary trials. Installed and observed: ordinary signed app below. Owner accepted: not claimed. Unverified: installed lit state because no filter was already active; source-reviewed only, per the instruction not to change filters.

## Exact source and build

C: fetched the exact remote commit into a full detached worktree `.b6-builds/ux-76f18436`. The only product change from d93fdbea is `rora-frontend/src/commands/pages/commandResources.css`; other changes are Android's report and screenshot. Source tree `512dc5a6`; native **3c19c1672ae73f92c270ef583e5d9100c39490c8** equals the current iMac native tree. Main, backend, shared contracts/legal and all handlers are unchanged. All three deployment guards remain false. iMac authored reports/context/evidence only.

The new rule at CSS line 95 gives the real button 44×44, right 1px, no border/background. `::before` draws the 30pt circle with inset 7 and z-index −1 inside the transform stacking context. `::after` is removed. Active/focus styles move to the circle while retaining Verse tokens and icon foreground. The existing button handler at `commandPanelResourcesSection.jsx:1153` opens local sheet state; the surrounding search `<label>` and input are unchanged. Opening/closing Filters does not select a filter or save anything. The exact activation cause beyond the observations below is unproven; do not label this a rounding PASS or claim that replacing the pseudo-element resolved it.

Both `check_go(ios-build)` and `check_go(ios-install)` allowed. **One ordinary build, one in-place install.** Debug configuration with ordinary release-channel profile, existing team 9W8CN9V8NR, app `com.rorasocial.app`, version 1.0.0/build 1; source identity comes from hashes, not the reused version string. Site `https://rorasocial.com`; API `https://api.rorasocial.com`. No fixture markers; activationAllowed=false. Only generated SPM dependency paths differ inside the build checkout.

- ZIP SHA256: `8d08e6e94bff94c1657b2f7f253c208e15ea9cf84d1deea4072ac75f6a782ad8`.
- Executable SHA256: `05c415cdcb3b7238970608f409ca55cd830b45fc6dd83976dcaea94bdb069475`.
- Signed-app manifest SHA256: `add2cc2bc5cfb24fb41671d83f80005062057ce47ae7a830b9ee6203b776f96d`.
- I: operations isolation 17 files clean, operations 18/18, freeze 9813/9813 without regeneration; Vite/Capacitor/Xcode/signing pass. Bundle scan 67 text assets, 0 forbidden findings.
- D: **152/152 installed assets match**. Install sequence 5324, URL `D9768E1D-C968-420E-9F96-E52E39D10793/ordinary.app/`.

## Physical delta

P2: iPhone 11 / iOS 27.0, 414×896pt, WDA 16.15.0 native XCTest input, fresh screenshot and current target before every input. I: read-only Web Inspector geometry, focus and keyboard state; not touch evidence by itself. All five trials start with Filters closed, keyboard 0, outer scroll 0. All five Inspector hit tests identify the filter button.

Exact state: owner Reader → Command Panel → Resources at top, unmodified defaults All types / All visibility / Active. Button rectangle x351,y351.1875,w44,h44, centre373,373.1875. Visible circle x358,y358.1875,w30,h30 is exactly the previous d93fdbea circle rectangle; screenshot comparison agrees. `::after` content none. Accessible label Filters. No active filter was present; active CSS reviewed, installed lit-state proof deliberately not claimed.

| Requested native trial | Point (pt) | Observed | Verdict |
|---|---|---|---|
| Right +21.5, first | 394.5,373.1875 | Filters closed; Search INPUT focus; keyboard388pt | FAIL |
| Right +21.5, second | 394.5,373.1875 | Same closed Filters / Search focus / keyboard388pt | FAIL |
| Left −21.5 | 351.5,373.1875 | Filter resources opens; keyboard0 | PASS |
| Top −21.5 | 373,351.6875 | Filter resources opens; keyboard0 | PASS |
| Bottom +21.5 | 373,394.6875 | Filter resources opens; keyboard0 | PASS |

Expected for each: Filters opens without keyboard. Outer scroll remains 0 throughout. Each passing sheet is closed with Close; the failed attempts are followed by the native keyboard Done, with fresh foreground/target checks. No text entered in Resources. The defaults remain identical across all successful openings; no filter is changed. Raw first assertion failure is retained, then remaining trials recorded independently; no failed result renamed PASS. No extra inset tests or unrelated page re-review.

Evidence: `ux-76f18436-evidence/filter-edges.json`, `review-results.json`, `filter-first-assertion.py`, `filter-remaining-edges.py`. Paired native screenshots and complete UI records remain private in `.b6-builds/ux-76f18436-artifacts/private/`; 38 captures have a published hash index. No synthetic DOM events, app-state mutation or fixture setup was used.

## Preservation and cleanup

WDA connected first attempt; no passcode prerequisite this turn. Before-build 08:27:18Z, preinstall 08:29:31Z, postinstall 08:30:15Z and final 08:33:37Z all preserve **account 28, 0 drafts / 3 failed actions / 0 mutations**, every row, durable journal and push state. Journal SHA256 **2d1bd4a73f3e24b840f18dd4a73b6adcc507e5f94bfca283e086c244b20541f8** matches #1035. Copied WebKit storage independently agrees using SQLite mode=ro; private snapshots are not committed.

A transient notification banner caused the first foreground guard to refuse the preservation read (SpringBoard over Feed); no input was sent. Fresh preservation passed after the banner cleared. An initial source-identity reader addressed deploymentEnabled at the wrong JSON level; corrected to `git.deploymentEnabled`, all false. These are retained as harness outcomes, separate from the actual FILTER-01 failures.

Final state: **Feed / BODY / 0 dialogs / 0 keyboard**, no temporary text remains. WDA, forwards and runner stopped; holder null. No uninstall, clearing, logout, account switch, network or OS-setting change, real save/send/invite/report/upload/join/role action. Normal entry/read/presence telemetry may occur; this is not a zero-HTTP-write claim.

## Carry and limits

Carry every unchanged #1024 and #1035 pass, especially SHEET-BACK-02 long/flick/short/nested isolation, SCROLL-03 Members start/Setup return, and create Visibility. Earlier #1010/#1008/#1004/#950/#962/#996/#1001/#1000/#983 and the eighteen partial proof rows/withheld-item dispositions remain unchanged. This CSS-only delta changes no declaration, capability, request, authorization, persistence, fresh-read or receipt contract; their earlier proofs and limitations carry. New installed evidence covers only the filter destination and Close/re-entry. It adds no write proof and closes no broader CP-09 item.

MAIN UI TOUCHED: none. VERSE DIRECTION: D12 actual 44pt sizing source/installed geometry verified, residual native right-edge failure retained; 30pt visual and Verse scheme preserved. Skills-used: **rora-iphone** fresh-screen native input, exclusive `imac-managed` lock and preservation; **Impeccable 08d5b470** SKILL/operate/adapt.native/ios/layout/typeset/harden/audit.native read as text only, existing 123/123 kit verification carried. Decision changed: distinguish visible mark from real touch area, test the exact prior failure boundary, preserve the identity, and report source/installed evidence separately. No launcher/hooks, native UI edit or new dependency.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md` at the pushed documentation commit in the handoff. Standby after one verdict; never batch-verified.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/ux-76f18436-review.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/ux-76f18436-evidence/install-receipt.json
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/ux-76f18436-evidence/
