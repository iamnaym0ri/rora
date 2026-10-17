# MAIN-B4 iPhone R2 installation — observations interrupted

**Resumed and completed:** [R2 delivery and native diagnosis](release-4bc50183-resume.md). This file preserves the original interrupted-attempt receipt. Do not repeat the installation; the successor completes preservation and observations while retaining IOS-01 as a confirmed defect.

Exact combined R2: **4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35**. Task `ios-release`, execution `imac-mvc1qn14-7d23k`, responding to deployment verification #279. **Built and installed in place; verification is incomplete. IOS-01 still reproduces.** No owner acceptance or complete `ios-installed` dependency is claimed by this checkpoint.

## Build and replacement boundary

Fetched exact R2 and deployment-receipt commit9293399 from origin. All six supplied artifact pins match raw Git bytes. A new detached checkout, `node_modules/.ios-release-4bc50183`, remained clean through the build. Both relay build/install gates returned GO. `npm ci`, guarded mobile build, Capacitor iOS sync and Xcode Debug/device compilation passed. App and notification extension passed strict signature validation. Bundle IDs, version/build, certificate, entitlements/keychain groups and Capacitor configuration equal installed R2ccb0ec0. Development signing is retained; this is not store-distribution certification.

Archive: `node_modules/.ios-release-evidence-4bc50183/Rora-4bc50183.app.zip`, SHA256 **a4cf3ca53d6df33130f686899096227b194c034382816f75bef77654f3a86d1b**. [Build receipt](release-4bc50183/build-receipt.json), [artifact](release-4bc50183/artifact.json), [signing equivalence](release-4bc50183/signing-equivalence.json), [install](release-4bc50183/install.json).

USB iPhone11/iOS27.0 (24A437), WDA16.15.0, 414×896 points. Fresh native captures at07:02 and07:04 UTC showed idle Main Feed, no keyboard or overlay. Immediately before replacement, account28 `/main/me` returned200, all24 draft/reply values and four push-binding hashes matched the prebuild snapshot, the recovery journal was byte-identical to its durable IndexedDB copy, and actions/mutations/unknown types were zero. The legitimate one-character Aesthetic3443 draft was not touched.

Device install and launch succeeded at07:05 UTC without uninstall, data clear or account change. Immediate post-install inspection again returned account28/200: journal byte equality, all24 value hashes, four push bindings and secure HttpOnly session-cookie value hash were preserved. All98 installed app-origin web resources match the signed bundle; entry is `index-B6SM81l3.js`. The installed native executable was not extracted: its identity rests on the signed artifact and device installation chain. The first asset-inspection transport timed out; its completed result was retrieved and retained, not rerun or represented as an initial success.

## Physical findings

Native input is XCTest/WDA touch and keyboard input; DOM measurements are read-only Web Inspector observations. [Measurements](release-4bc50183/measurements.json) and [48 command receipts](release-4bc50183/actions.jsonl) preserve the sequence.

| Item | R2 result |
| --- | --- |
| **B4-R-IOS-01; B4-01.10/.11** | **FAIL, still open.** Reader303/work3452 empty ordinary composer: native tap145,837 in half mode moves `scrollY`, HTML scrollTop and visualViewport.offsetTop from0 to388. Header/stage y becomes−388. Native Done restores0. Grip drag expands the sheet to848pt; the same empty-composer tap in full mode again yields388. Both paths use installed R2, including native742fe44d and shared e18aadd4. No speculative new root cause is certified. |
| **B4-03.6** | Caret remains inside the empty field in sampled native half/full captures. The root pan is separate. [Half frame](release-4bc50183/captures/reader-half-caret-frame.jpg), [full capture](release-4bc50183/captures/reader-full-focus-screen.png). |
| **B4-01.6, partial repeat** | Direct **full-mode Edit** after native Done keeps document/offset0; composer shows original five-character comment and editing context, sheet bottom508 meets keyboard boundary, no background gap. [Edit capture](release-4bc50183/captures/reader-full-edit-screen.png). Cancel edit succeeded without submit. Half-mode repeat was interrupted and is not counted. Prior R half-mode evidence carries only as prior evidence. |
| **B4-01.7, partial repeat** | Full Reader Reply lower-left swipe35,477→35,555 retained document/offset0 and bottom508. Aesthetic repeat not reached. |
| Background isolation |33 inert nodes and nine named Main controls absent from the native AX snapshot while comments are open. This is not VoiceOver navigation proof. The planned later scrim test was invalidated by foreground interruption. |
| **B4-12.1/.3/.5; IOS-02; IOS-03; B4-08.10** | Not reached: Create keyboard/reveal, MOV first-frame-before-Play, DM placeholder and50MB local picker. No new physical clearance. |

## Interruption and safe stopping point

At07:07:47 the intended half-Edit screenshot unexpectedly captured an external app's image view. Rora DOM still showed the previous full Reply sheet. Native AX subsequently identified **Discord** in the foreground, and Rora app-state was2 (background/suspended). The cause is not established: a transient notification may have intercepted a queued coordinate tap, or external use may have occurred. This is not reported as an iOS system prompt or as proof of owner activity.

After the unexpected capture, the already queued Cancel-edit lookup failed, keyboard dismissal reported no keyboard, and one queued249,76 tap ran. I interrupted the remaining sequence, then performed only read-only foreground checks. No other app content/captures are published. The intended close/reopen/half-Edit/scrim actions after the last valid Reply state do **not** count as successful tests. No Send/Post/Like/Report/Share was deliberately activated; no Rora social mutation was dispatched in the captured pre/post-install journal. A final preservation check could not run because there was no inspectable Rora page, so there is no blanket post-interruption side-effect or preservation claim.

Exclusive device hold is released. Rora was not forcibly foregrounded over possible owner use. Removing this turn's completed asset-result slot `__wi_8037a13f27` also failed because no Rora page was available; remove that owned slot if it still exists on resume. No diagnostic listener/collector was installed. No temporary text or selected attachment was added by this turn; the last inspectable state was an empty Reply composer. Final Feed return, cleanup and preservation remain pending.

**Owner action:** return the unlocked iPhone to Rora at an idle safe stopping point and leave it available, then run `relay admin retry imac imac-mvc1qn14-7d23k`. This uses the existing phones-available authorization; do not consume the one-shot `iphone-observation` request. Resume the installed R2 artifact after fresh verification, without rebuilding/reinstalling unnecessarily. Finish Create, MOV, DM, large-file and regression observations, cleanup and final preservation; then publish the complete install receipt. Server should retain IOS-01 as a confirmed R2 defect in reconciliation.

[Verification and limits](release-4bc50183/verification.json), [source pins](release-4bc50183/source-verification.json), [private capture hashes](release-4bc50183/private-capture-manifest.json), [installed asset result](release-4bc50183/assets-completed-result.json). Private originals and build logs remain local; published captures contain only the relevant Rora surfaces.
