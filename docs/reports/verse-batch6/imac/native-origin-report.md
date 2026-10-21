# iPhone outer-origin repair — B6 unit B

21 October 2026 UTC. Requirements B6-1.04, B6-1.05 (classification), B6-1.06 and B6-1.24. Native code commit **1a00eb448dc2ff5ff0695c1a3799c8689ed527c8**; final report tip is documentation, not a second build identity. MAIN UI TOUCHED: none. NEW SYSTEM: none.

## Change and cause (C)

The existing Main-scoped native hold explicitly excluded Verse routes. WebKit pans the outer WKWebView on keyboard focus even if native user scrolling is disabled; baseline native taps moved Reader37px for menu search and388px for discussion. The prior Main repair already observes the outer contentOffset and synchronously restores its adjusted rest origin without suppressing keyboard insets or nested DOM scrolling. This change extends its route admission to local `/verse/:name/*` on an iPhone. Main and Profile matching, the hold itself, saved scroll-enabled restoration, Capacitor delegates, text scaling and all shared web bytes remain unchanged. iPad Verse behavior remains unchanged. No native dependency, bridge, authorization, configuration or legal binding change.

The [frame contract](native-frame-contract.md) gives android the exact existing safe-area/visualViewport/CSS-variable behavior and source-based position classification. It deliberately separates outer pan suppression from the web frame's responsibility to fit and reveal fields. The untouched baseline Reader/panel is not the B6 visual implementation.

## Build / install evidence (C, device receipt)

- 66 Swift route checks pass: original Main/Profile paths on phone/iPad; nested Verse routes on phone only; nil, wrong host/scheme/port and neighboring paths excluded. [Route tests](evidence/native-origin/route-tests.txt).
- Clean detached checkout `.b6-builds/native-origin` at the exact native commit; normal B5 release-channel Debug profile. `npm ci`, mobile build, Capacitor sync and Xcode build succeeded. No tracked build-tree changes. Native iOS tree`3c19c1672ae73f92c270ef583e5d9100c39490c8`; [full source trees](evidence/native-origin/source-trees.json). No signing/config/dependency change.
- All152 web assets equal the baseline `dec33f21`/code`7e5e51fa` artifact. Entry `index-CoUpniGg.js`. Private-data-plane assertion67 text assets/0 findings; existing service-notice fixture-absence check passes.
- ZIP `e2441cc9d72027e18b216b4c07befacd7710a6a93ab7f52144f162f1d454fba2`; certificate `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4`. Signature verified; app1.0.0/build1 and all entitlements equal B5. Executable and debug dylib hashes in [build.json](evidence/native-origin/build.json).
- Fresh pre-install: unlocked, Rora foreground Main Feed, no focused editor/modal. Ten-second95-frame native record shows no owner interaction; first/last captures retained. Account28,28 drafts+3failed+0mutation rows; every row, working/durable journal and push hash equal the turn's before snapshot.
- `check_go` allowed build and install. Exactly one installation of this native test build succeeded via `devicectl` in place at01:07:31Z; new app bundle container0B35A612-FF02-4863-AC7F-FE24D4DA2918. No uninstall/data clear/logout/account switch/network change. [Install receipt](evidence/native-origin/install.json).
- Existing four legal readiness issues remain; activationAllowed=false. No new binding mismatch. [Legal check](evidence/native-origin/legal-check.txt).

## Physical verification

Single iPhone evidence is explicitly scoped; P2 from the paired baseline does not certify this new native delta on Android. Device iPhone11/iOS27.0(24A437),414×896pt. Real input: WebDriverAgent16.15 XCTest taps/swipes/keyboard dismissal; geometry: read-only Web Inspector, separately labeled. No typed text or social action.

## Remaining scope

The native contribution is not ios-complete. The first shared client slice must combine this native source and prove keyboard field visibility, safe areas, modal isolation and text scaling on both phones. Main UI is frozen; restore only its necessary entry/exit seam. Other recipes and role/layout fixtures remain future physical review obligations, not waived Stage1 defects. No production deployment, release install, owner design acceptance or full server review occurred in this turn.

## Focus and return results (physical iPhone component of P2; not a paired delta pass)

| Check on exact native source | Before native repair (Unit A) | After native repair | Disposition |
| --- | --- | --- | --- |
| Empty People search, member panel | outerY37 / visualViewport top36.5 | outerY0 / top0; input y270.375,height40 inside visible508 | I6-NATIVE-01 outer pan fixed for this path |
| Empty discussion, Reader219/work2922 | outerY388 / viewport top388 | outerY0 / top0; runtime y0, inner scroller y56 | I6-NATIVE-01 outer pan fixed for this path |
| Discussion field visibility | baseline outer pan brought field onscreen | field y599.5–687.5, below visible bottom508; rd-scroll still583 and height777 | **I6-NATIVE-02 integration required, release-blocking with old frame** |
| Keyboard signals, both Reader fields | pan distorted cover/top interpretation | root cover388, visible top0/height508, layout896 | Native keeps keyboard geometry; web must consume it |
| Native Done, both fields | restores896/top0 | restores896/top0; no text typed | Dismissal works; empty value unchanged |
| Main empty search + Done | existing Main hold | outer0/top0;896→508→896; input visible | Scoped Main regression pass |
| Collection/work/Back |611→583→0 |595→583→0 | Existing web position defect persists with outer0 throughout |
| Main origin exit |1956→0, correct route |1951→0, correct `/main/verses` | Existing Main DOM-scroller seam defect persists |
| Safe area | native48/34, Reader topbar at0 | same | Native signal exists; new frame still must consume it |

Primary captures: [search](evidence/native-origin/10-search-focus.png), [discussion](evidence/native-origin/14-discussion-focus.png), [Main search](evidence/native-origin/02-main-search.png). The matching `*-geometry.json` files distinguish DOM readings from native input/capture evidence. Both native focus problems were reproduced at the baseline and retested on otherwise identical executable web bytes, isolating this native delta. No claim about every animation frame, hardware keyboard, selection, IME, orientation, large text or other recipe composers is made.

I6-NATIVE-02 is expected to be handled by android's unit-B frame: size the active Reader scrollport to the reported visible region and reveal its focused field inside that scrollport. Do not re-enable outer panning, remove security controls or add a duplicate inset bridge. At this measured state the scrollport already sits at its maximum583, so simply calling `scrollIntoView` without shrinking/adding inner scroll range is insufficient. Existing panel height800 likewise still extends under the keyboard even though its search field is visible. Native-origin correction is ready for integration and independent native review; the combined keyboard journey is not cleared.

To avoid leaving the owner with a discussion field hidden by this intentionally isolated native test, the exact previously installed B5 artifact was restored in place after verification, under a second allowed `check_go(ios-install)`. There were two intentional installs total: the native test and the known baseline restoration. This does not revert the new native source branch. Its ZIP and both native executable hashes were verified before restoration; no source rebuild, old investigation tree, data reset or blind install retry is involved. The next dev installation should combine this native commit with android's new frame.

VERSE DIRECTION: D2/D3/D8 advanced by stable outer frame and measured focus/return boundaries; D10 preserved by unchanged Main code and physical empty-search regression. D1 safe-area obligation remains explicit; D4–D7/D9 unchanged, no new design approval claimed. NEW SYSTEM: none. MAIN UI TOUCHED: none.

## Preservation, cleanup and current phone disposition

The iPhone is returned to **baseline `dec33f2181d378b97cae4d62e7281a672d27692d`**, executable frontend`7e5e51fa`, ZIP`d9b568b7392846110806912e87d7d53f8b2ce434506afeaa8f6d2c86dcdf5f85`. [Restoration artifact proof](evidence/native-origin/restore-artifact.json) and [restoration install receipt](evidence/native-origin/restore-install.json) are separate from the native test's receipt. The branch retains the new native code for combination with the frame; this is not a Stage1 release installation.

At before, preinstall, after native install, native-final, after restoration and final checkpoints: account28, **28 drafts +3failed actions**,0mutation rows. Every retained row, raw journal (`0ff31d78669cf46835838cfa819323c50aef1098d97c9371021a10e0a23e6419`), durable copy and push hash is identical. Final Main Feed, BODY focus, zero dialogs, viewport896/top0. [Machine-checked observations](evidence/native-origin/observation-verification.json), [checker](evidence/native-origin/verify-observations.py).

The native test's installed web assets verified152/152; one Inspector connection timed out while reading the manifest, but the completed page-side result was recovered by a fresh read (`post-asset-probe.json`). No second test installation was attempted. The restored baseline also verifies152/152. Inspector result globals are removed; phone automation is stopped at completion. No actual text was entered. Opening existing Verse/work screens invokes their normal entry/presence behavior (carried UnitA source finding); no call/send/join/follow/share/engagement/report/block test was performed.

Aesthetic smoke on the native build: Main → Aesthetic Feed → Explore → explicit exit → Main Feed, outer0 throughout; the existing distinct topbar and tabbar remain. Captures were taken during content loading, so this establishes navigation/frame only, not media completion, motion quality or a new D9 design acceptance.

No new design-kit decision was needed for the native fix. The existing `rora-iphone` skill supplied the exclusive-device/native-input workflow; prior pinned design-kit use remains recorded in the Reader direction. Server-source set3 was received as context; formal backend review is deferred to its queued bundle.

Next: android combines native`1a00eb448` with the unit-B frame and proves I6-NATIVE-02 closed, then publishes the first client slice for physical P2 review. Server reviews this native-only source; assembly must retain the frame dependency. Keep .04/.05/.06/.24 in progress; do not turn this source into an ios-complete or keyboard-complete verdict.

Local build artifacts remain under `/Users/josh/Projects/rora-main-b4/.b6-builds/` (untracked, never add wholesale). Unrelated B5 readiness note remains untouched/uncommitted. Evidence hash manifest: [SHA256SUMS.json](evidence/native-origin/SHA256SUMS.json).
