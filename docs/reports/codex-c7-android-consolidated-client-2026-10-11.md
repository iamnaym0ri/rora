# C7 consolidated client proposal — Android integration and independent review

## Disposition

**One final client proposal is published and its matching iMac source review has passed.** Android’s focused source/Chromium checks pass. Exact C/frontend/root/parents match iMac publication `df84b5df`; source and matching review are now available for server R5 assembly under the existing authorization. This is a client C, not a combined R or an installation receipt. Installed Android remains **pr-14/R4, account30**, with existing signing/session and all three drafts preserved. No phone access, APK build/install, send, collector, live inbox action or deployment occurred.

| Pin | Exact identity |
| --- | --- |
| **Final C** | **`afe687f6a2f644bf8d8d277c134998f3ec97de11`** |
| **Frontend tree** | **`b35762a985dde8c21a7c3d415bed1c83c9222ff9`** |
| **Root tree** | **`eab283cc5d51cd4ae4d7abc3680f6bf1bdecfbcf`** |
| Published source branch | `android/c7-client-consolidated` |
| Complete isolated checkout | `C:/rw/c7next` |
| Accepted R4 client base | `41d97a3a574d97d79fa651478e250cd389ee4be3` |
| Installed R4 R | `f68cfcbfa0cc1cd392928c4f02184bbca8de5451` |
| Installed combined frontend/root | `6336fb88af7e7dfd6b99d4bfd94aca8ae9a3051f` / `62fbfeed7dca34eb1b90fd0923f07b6536627c3a` |

Source is a real two-parent merge of Android `b13a92a2802b95c3536d74e4a9f093daaa69ceca` and iMac `2dfede21baa5a72a7cf50253a364c7752ef34ebc`. Both original commit histories survive. No conflict or runtime correction was needed during integration. `233e00c47cd90f2b9936176c47b56907a5d6ef57` and `b13a92a2` remain preserved on their original branches; older receipts were not repointed. This proposal consolidates those partial proposals for review without superseding accepted R4.

## Exact input acquisition and provenance

| Contribution | Source and frontend | Publication/evidence |
| --- | --- | --- |
| Android header/filter/Look Into/zoom | `233e00c47cd90f2b9936176c47b56907a5d6ef57`; `1b3396484a3ed399fc8a663796d5d90e06a1df57` | Android UI receipt; exact iMac source PASS at `7221ede160b64207ff8b947f9b7b7eb4c32516eb` |
| Android portrait | `b13a92a2802b95c3536d74e4a9f093daaa69ceca`; `aa08da8909dd7132bda1bbc280cf3064da7d8dc1` | Android source handoff; iMac’s scoped manifest review in Update027 |
| iMac connection screen | `0a3374b3c5eaea0ca5d3622db1c35a2732f56547`; `c2b3b60873ade3e40520f012174c90c43542f04e`; parent233e | Update026 initially portable patch at documentation `a41409865e5909120db928a732c21cabde85ef2d` |
| iMac iPhone portrait | `2dfede21baa5a72a7cf50253a364c7752ef34ebc`; `21ef2c3a2df2fa54fc16de976807a019df1076b1`; parent0a3374b3 | Update027 exact two-commit Git bundle at documentation `83f70851` |

At the first fetch the connection source object was absent. Android reviewed the published patch in isolation and proved its reconstructed frontend `c2b3b608…` and root `53e809912df068504b134a084f7d08c8cedd7052`; this intermediate reconstruction was not called the original commit. At the next meaningful boundary, Update027 supplied the exact Git bundle. Its SHA256 matched `c375d62e456760d93247b895c5073b1ca9f11f04d607a8812b214395fda8f74d`, `git bundle verify` passed, and both exact commits/parents/root/frontend identities were imported and verified. The temporary patch application was reversed before merging the actual commits. No iOS documentation-branch runtime was integrated.

The final merge preserves every contributed file byte-for-byte against its source commit. `source-verification.json` proves the entire delta is exactly eleven files, including seven runtime/config files and four test files. Authentication, session boundary, storage, scrolling, keyboard, editor and browser-build paths checked in that receipt are unchanged from R4 C. All three Vercel deployment guards remain false; backend and Fable paths have no delta.

### Portable final source for iMac

The evidence directory below contains `consolidated-client.bundle`, preserving the final merge and both contribution histories. Its prerequisite is complete `233e00c4`, already held by the iMac review checkout. Bundle SHA256:

`47ac41ae6cefce3329bee7a413b97787118d6c660629e590dc26ef0a880388d9`

```text
git bundle verify consolidated-client.bundle
git fetch consolidated-client.bundle refs/heads/android/c7-client-consolidated:refs/remotes/android/c7-client-consolidated
git rev-parse refs/remotes/android/c7-client-consolidated
git rev-parse afe687f6a2f644bf8d8d277c134998f3ec97de11^{tree}
git rev-parse afe687f6a2f644bf8d8d277c134998f3ec97de11:rora-frontend
```

Normal fetch of `origin/android/c7-client-consolidated` is equally valid. Review the exact complete C; do not build from a review reconstruction or documentation tip.

## Complete runtime delta from accepted R4 C

All paths are under `rora-frontend/`.

| File | Change, purpose and platform reach |
| --- | --- |
| `src/main/main.css` | Cosmetic inbox title/action alignment; owner-requested compact single-row six-filter layout with local control/badge font caps. Ordinary content still enlarges. Phone Look Into Enter Verse/info controls compacted, spacing/avatar reduced, names wrap instead of clipping. Shared Android/iOS and narrow browser layout. Existing accepted footer wrap, tab/keyguard and gesture behavior retained. |
| `capacitor.config.ts` | Explicit `zoomEnabled:false`, preserving Capacitor’s existing native default. Bundled Android/iOS policy; no OS preference change. |
| `vite.mobile.config.mjs` | App bundle viewport min/max1 and user-scalable=no; viewport-fit retained. Website HTML and ordinary browser build unchanged. |
| `android/app/src/main/AndroidManifest.xml` | `.MainActivity` fixed to portrait. Functional correction for owner-reported rotation/layout break; Android app activity only. External picker/camera/share activities and OS large-screen policies are not controlled by this attribute. |
| `src/components/AccountStateScreen.jsx` | Functional connection-state presentation: explicit offline, recognized server failure, uncertain transport and rate-limit variants; icon/copy; Retry-only controls for backend-unavailable states; online/offline subscription with cleanup. Existing account-state classification and callbacks retained. Shared Android/iOS/browser account screen. |
| `src/mobile/mobileExperience.css` | Scoped 64px connection icon presentation/spacing on account-state surface; Galaxy background remains. Shared wherever that screen renders. |
| `ios/App/App/AppDelegate.swift` | iPhone app-level orientation mask returns portrait; other idioms return all. iPad plist/controller policy remains unchanged. Native UIKit presentations require compatibility acceptance. iOS only. |

The four test files are `tests/visual/inbox-large-text.spec.ts`, `tests/visual/mobile-messages-phase3.spec.ts`, `tests/visual/c7-connection-state.spec.ts` and `tests/visual/mobile-phase3-experience.spec.ts`. `complete-client.patch` contains the full-index eleven-file delta. No dependencies or service contracts changed.

Recorded owner requests, cosmetic versus functional classification, original header negative controls and portrait scope are in [the accepted source/evidence handoff](codex-c7-android-source-handoff-and-portrait-2026-10-11.md). Connection refinement provenance is iMac Update026’s explicit owner request during offline testing; Update027 records the requested iPhone portrait counterpart. No additional permission or live window is inferred from these source changes.

## Independent connection review

The changed component receives existing `status`/`code` projection; it does not classify authentication responses or clear account data. `Auth.jsx`, `accountState.js`, `accountGate.js`, `sessionBoundary.js`, `DeletionRecovery.jsx`, warm-session `ConnectivityBanner.jsx` and durable journal/action modules are byte-identical to accepted C.

| Signal | Reviewed behavior |
| --- | --- |
| `navigator.onLine === false` | Dedicated offline heading/guidance and crossed Wi-Fi icon. Offline takes presentation priority; it is not a logout verdict. |
| Online + `backend_error` or `account_status_unavailable` | Recognized server-failure guidance. Existing classification supplies these codes for known failures. |
| Online + transport/unknown/custom/no code | Cautious “Can’t connect” copy, not a definite server-outage claim. Online alone does not prove reachability. Custom 5xx/429 codes can retain this fallback because the unchanged projection passes a code, not HTTP status. |
| `rate_limited` | Separate wait-and-retry guidance. No automatic retry loop, timer or claim to honor a server Retry-After deadline was added. |
| Retry | Existing `retryAccountState` refresh uses `clearOnError:false`; existing single-flight/account handling stays intact. New screen prevents duplicate activation while its callback is pending and shows recoverable feedback if that callback rejects. Real Auth failures may update the projection and resolve null rather than reject; the screen still remains truthful/retryable. |
| Other account states | Suspended appeal eligibility, banned/eligibility controls, legal/birthday primary actions, support/legal links and sign-out remain. Pending deletion still delegates to the unchanged recovery component when a deadline is supplied. No privileged action was exercised against a real account. |

The stable `useSyncExternalStore` subscription registers online/offline handlers and removes both on unmount. Connectivity events only update copy; they do not invoke Retry, authenticate or mutate storage. StrictMode mount/replacement/unmount checks ended with zero handlers and zero sign-outs. The hook runs consistently before conditional rendering, including deletion recovery.

## Independent iPhone orientation review and limits

Exact method/source matches iMac `2dfede21`; no Android rewrite was made. The app mask is portrait only for `.phone`, while the existing `TrialBridgeViewController` and Capacitor8.5.2 still supply controller masks. `Info.plist` and `SceneDelegate.swift` are identical to accepted C: the unqualified plist includes portrait and both landscapes; iPad includes four orientations. Capacitor reads the unqualified list, so an all-orientation app mask does not establish upside-down support for its iPad controller. No full-screen requirement, device-family, multitasking or iPad-layout change is introduced.

Apple documents rotation as agreement between the app and relevant controller masks. Current documentation marks this AppDelegate callback deprecated at iOS27 and names the UIWindowSceneDelegate replacement. That is **not evidence the callback fails**, but scene-lifecycle compatibility on the installed iOS27 lineage is explicitly referred to iMac’s final exact-source review. Android did not substitute an untested API. [Apple orientation callback documentation](https://developer.apple.com/documentation/uikit/uiapplicationdelegate/application(_:supportedinterfaceorientationsfor:)).

Update027’s authored evidence reports actual AppDelegate parse, exact-method arm64/iOS15 SDK typecheck, plist lint/equality and transfer checks. Android independently reviewed the source, mask intersection and installed Capacitor code, and parsed the plist. **No Windows-run UIKit compile or independent Swift test is claimed.** Physical sideways cold launch, rotation, native modal/camera/picker/export/fullscreen/keyboard interactions remain pending on the eventual combined build. OS-managed windows and external applications are not certified by this source review.

## Focused checks and evidence

Evidence root:

`docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/consolidated-client-20261011/`

| Check | Result | Evidence/limits |
| --- | --- | --- |
| Four new connection scenarios + cold-start Retry + suspended + banned + anonymous route | **8/8 Chromium PASS** | `chromium.log`, `results.json`; actual app with mocked APIs and phone viewport. No real outage/account action. |
| Account-state and gate contracts | **25/25 PASS** | `contracts.log`; classification/session-preservation and gate distinctions. |
| Component ESLint | **PASS** | Empty `lint.log`; changed component only. |
| Independent component behavior | **19 focused checks PASS** | `interaction-results.json`; actual component, disposable MemoryRouter, mocked callbacks/navigator. Offline/online events, failed/pending Retry, no duplicate activation, recognized/unknown codes, six other account-state controls, deletion delegation, short-layout Retry reachability at320/384/412×568, strict listener cleanup. DOM/touch/keyboard model, not Android WebView or TalkBack. |
| App-only zoom + interaction | **PASS** | `zoom-keyboard-verification.json`, `verify-zoom-keyboard.mjs`, successful profile log. Actual mobile Vite transform/Capacitor loader; browser control pinch1→1.789132; app pinch/double-tap1; button activates, text input retains focus/typed value without scaling, pan235px. This does not certify an OS keyboard or native pinch. |
| Source equivalence/integration | **PASS** | `source-verification.json`, `verify-source.py`; exact parents/trees, all11 files attributed,17 sensitive/adjacent paths unchanged, deployment guards false, bundle valid. |

The source passed by these checks carries to final C through exact blob equality. The test-stage runtime was Android’s portrait source plus the exact verified connection patch; merging the original commits produced identical checked JS/CSS/config. The only additional runtime path is iPhone AppDelegate, reviewed separately above. No unrelated baseline suite was rerun after the merge.

Retained tooling limits: the first CLI probe exceeded Windows’ command-line length before running; it passed when loaded with `--filename`. The first zoom probe stopped at missing local profile values before browser execution; it passed with nonproduction `.test` profile origins and locally fulfilled browser requests. A first audit script used the wrong filename for `sessionBoundary.js`, corrected before the complete audit passed. These were harness/setup errors, not application failures. The supplied iMac patch/WebKit proof and earlier header/zoom negative controls remain in their original publications.

Local CLI browser and Vite4202 server were stopped; the test runner stopped its Vite4201 server. Component listeners were zero before browser closure. No phone instrumentation/settings were changed. Disposable source-worktree browser harnesses/config remain local evidence only, outside the committed application delta.

## Carried proof and affected acceptance

Use [R4 inbox/Edit-Cancel receipt report](codex-c7-android-r4-pass1-and-header-polish-2026-10-11.md), `android-physical-pass1.json`, and [core-functional report](codex-c7-android-core-finish-2026-10-11.md) / `android-core-status.json` at their original identities. The complete mapping is in the accepted [source handoff](codex-c7-android-source-handoff-and-portrait-2026-10-11.md).

- Main DM and legacy Look Into: owner-confirmed Edit/Cancel passes cover closed and keyboard-open **starting** paths. Native `LookIntoNativeConversation` lacks a qualifying fixture; continuous-IME/tighter-scroller coverage remains open. Save was not tested. No three-renderer pass is inferred.
- Camera/picker, Bluetooth export/file opening, existing-conversation latest, Back and early Jump retain their scoped R4 results. Changed orientation/native presentation interactions require new acceptance. CDP reduced-motion emulation does not certify the Android OS preference.
- Photo312, Video323/event1928 and closed recovery/cancellation/reconnect correlations stay closed. No replay0947aa67/20dcb1ce. Fresh-arrival/manual-reentry/late-growth cases remain open.
- All three account30 drafts remain preserved. The resolved two-to-three provenance is carried without further count investigation or migration rerun. Pending-action migration was not tested with an absent historical action.
- Broader accessibility remains deferred. Existing owner-authorized compact-control caps are documented limitations, not a claim of broad accessibility acceptance.

Smallest affected physical groups on the later agreed combined build:

1. Inbox header/filter initial visibility/hit testing, six safe selections and focus, populated99+ header, list/last-row and sheet gestures; applicable Look Into long-name/action/info/Verse-return and ordinary composer/Edit-Cancel geometry.
2. Native app pinch/double-tap suppression with ordinary taps/pan/swipes/keyboard focus; website zoom remains unrestricted.
3. Phone portrait policy with system rotation enabled: sideways launch, tilt, navigation/background return; camera/photo/file/export/native modal/fullscreen/keyboard compatibility. Restore original settings. iPad is preservation scope, not a newly authorized portrait requirement.
4. Real cold offline screen/icon/Retry and reconnect to same account/drafts. Recognized server/unknown transport/rate-limit variants use authorized mocks/fixtures, never production outage injection. Warm-session banner behavior carries by unchanged source.

These groups are queued, not started. Source/config/native changes do not inherit physical acceptance merely because related R4 flows passed.

## Next handoff

The owner confirmed relay of final C/root/frontend to iMac for exact combined review, and relay of the iOS27 API compatibility note. At the final meaningful handoff fetch, iMac published matching **PASS_SOURCE_REVIEW** at `df84b5df`. Android verified C, frontend, root, both parents and verdict against the actual receipt. Archived `matching-ios-review.json`, `matching-ios-review.md` and `matching-review-verification.json` preserve this gate.

That review adds four exact-combined WebKit connection passes, combined AppDelegate/SceneDelegate syntax parsing and plist lint; prior authored/independent evidence carries within its stated limits. iMac assessed the iOS27 callback note: its SDK26.2 typecheck establishes compatibility with the shipping compiler, not actual iOS27 scene callback dispatch. The older API is deprecated, not unavailable; no runtime failure is established. Physical rotation/native-presentation compatibility remains explicitly open. No source correction was requested, so final C stays pinned.

Coordinator/server can now use this exact reviewed C for R5 assembly under existing authority, preserving backend fixes, applicable `savedSubmissionsLive.test.mjs` correction, legal bindings and guards, and distinguishing the resulting combined frontend/root identities. The earlier server preparation at `6d4fc62f` still awaited this input; it is not an R5 receipt. No new readiness-only approval is requested.

If review requires a correction, publish a successor C and updated pins before assembly. Do not build/install from this partial gate. New receipt: `docs/mobile/product-readiness/c7-2026-10-08/android-consolidated-client-source.json`. Old proposal and installation receipts remain historical and unchanged.
