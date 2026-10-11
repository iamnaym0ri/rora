# Update028 — exact consolidated client source review

## Verdict
**PASS for exact-source integration review** of C afe687f6a2f644bf8d8d277c134998f3ec97de11, frontend b35762a985dde8c21a7c3d415bed1c83c9222ff9, root eab283cc5d51cd4ae4d7abc3680f6bf1bdecfbcf. No lost change, unexplained runtime delta or demonstrated runtime blocker found. This is NOT physical acceptance of orientation, new connection screens, changed layout/zoom or accessibility. iOS27 scene-callback dispatch remains an explicit compatibility/physical acceptance gap, not a claimed pass or confirmed failure.

Installed iPhone remains exact R4/account28. No phone action, build/install or production action.

## Exact reconstruction and integration
Isolated complete tracked source: /Users/josh/Projects/rora-ios-c7-consolidated-review. Reused exact2dfede21 complete tree, applied Android's hash-verified manifest blob, and matched the entire published root/frontend. Reconstructed canonical merge commit from API metadata and verified raw Git SHA. 12,018 tracked paths; complete checkout, not a frontend-only reconstruction. Ancestor object completeness is not claimed.

Published parents are b13a92a2802b95c3536d74e4a9f093daaa69ceca and2dfede21baa5a72a7cf50253a364c7752ef34ebc. Compare to2dfede21 changes only AndroidManifest.xml. Compare to b13a92a2 adds only AppDelegate.swift, AccountStateScreen.jsx, mobileExperience.css and the two expected visual test files. Header/filter/Look Into CSS, bundled zoom policy, ordinary website viewport, scroll/recovery/keyboard code and native text scaling survive unchanged. No Fable branch was imported or modified.

## Evidence and independence
- **Exact combined source:** four desktop WebKit connection cases PASS (offline,503,unknown transport,429), each with retry into authenticated mocked app; single Retry/no auxiliary links, icon/background and online-event transition verified. Mock APIs, no live sends.
- Combined AppDelegate/SceneDelegate Swift syntax parsing PASS; Info.plist lint PASS; tracked source remains clean. Untracked test-only Playwright config/dependency link/output only.
- Carry unchanged seven original WebKit connection/adjacent cases,25 contracts and ESLint from Update026; exact orientation-method iPhoneOS SDK typecheck from Update027. Do not add these counts as new unique exact-combined executions.
- Carry independent Android header/filter/Look Into/zoom review7221ede160b64207ff8b947f9b7b7eb4c32516eb only within its documented model/physical limitations. Independent Android manifest review Update027 carries because its exact blob survived.
- Connection and iPhone portrait changes are my authored code. The checks above are author validation and integration review, not independent review of my own implementation. Android reports8 Chromium cases,25 contracts, Retry/listener and app-only zoom checks; these are Android-reported independent evidence, not iMac WebKit/phone results.

## iOS27 scene-lifecycle compatibility assessment
Apple's current documentation metadata confirms AppDelegate application(_:supportedInterfaceOrientationsFor:) has deprecatedAt27.0 with a replacement recommendation, but unavailable=false. The new UIWindowSceneDelegate.supportedInterfaceOrientations(for:) starts at27.0. Deprecation alone is not removal or evidence that this source fails at runtime.

Rora uses UIApplicationSceneManifest, AppDelegate's scene-configuration method and SceneDelegate: UIWindowSceneDelegate. SceneDelegate creates UIWindow(windowScene:) and TrialBridgeViewController; it currently has no new scene-orientation callback. AppDelegate returns portrait for phones, all for other idioms. Unchanged Capacitor builds its view-controller mask from the unqualified plist array. Both native scene registration routes point to the same SceneDelegate; the implementation is not accidentally placed in an unused delegate class.

The local compiler is Xcode26.3/build17C529 with **iPhoneOS SDK26.2**, targeting iOS15. That SDK declares the old callback without this deprecation and has no new scene callback declaration. Thus the prior successful typecheck proves signature compatibility with the shipping build toolchain, NOT iOS27 SDK conformance or actual dispatch on the iOS27 phone. No toolchain upgrade was attempted.

Apple describes the new scene callback as replacing the scene's plist orientation policy and using the plist if omitted. The documentation consulted does not establish precedence/fallback to an older AppDelegate callback for this SDK26-built scene-based app on iOS27. I cannot infer either successful routing or a runtime failure from those pages. Accordingly: retain this compatibility question as an explicit physical acceptance item; do not certify portrait lock from source/typecheck alone. If the agreed candidate rotates on iPhone with system rotation lock disabled, report a concrete source correction through the coordinator; do not silently patch/install. A future SDK27 migration should assess the scene API with availability guarding and retain old-OS compatibility. No speculative successor was authored during this review.

Primary sources:
- [Apple AppDelegate orientation callback](https://developer.apple.com/documentation/uikit/uiapplicationdelegate/application(_:supportedinterfaceorientationsfor:))
- [Apple scene orientation callback](https://developer.apple.com/documentation/uikit/uiwindowscenedelegate/supportedinterfaceorientations(for:))
- Structured availability metadata URLs and exact fields retained in apple-orientation-availability.json. The web renderer could not read Apple's Markdown content type; the same official content/metadata was read directly. No third-party API claim relied on.

## Precise affected physical reruns
1. **Portrait:** actual iPhone with rotation lock disabled: sideways cold launch, rotate both directions during ordinary navigation, background/foreground, and native media/file/camera/share presentations and dismissal. Verify scene remains portrait and no invalid-mask/presentation failure. Restore owner rotation settings. Android verifies its activity policy independently. iPad was not newly locked and its controller/app-mask behavior is not certified by phone tests.
2. **Connection screen:** cold offline launch, large Wi-Fi icon/clear message/Retry only; reconnect and Retry preserve account/drafts. Controlled server503, unknown transport and429 UI should use an authorized local/mock fixture, not a manufactured production outage. Desktop checks do not replace device proof.
3. **Header/filter/Look Into/zoom:** six filters visible/hit-testable, normal and actual enlarged system text with capped-control limitation explicit; populated row/list access; applicable Look Into long-name/actions/composer/Edit-Cancel; app pinch/double-tap and ordinary tap/swipe/focus. Browser viewport remains unchanged. WebKit CDP touch exclusion and root-rem model limitations remain.
4. Separately coordinated scrolling/Back/Jump, recovery fault boundaries, broad accessibility and live mutations remain open. Update025 export/picker/local-removal/quiescent-offline/reconnect functional results carry within verified equivalence; they do not certify new orientation/presentation interactions. First-use/denial permissions remain unrun.

No new physical window or R5 installation is inferred from this PASS. Server must assemble and pin the next exact candidate through its existing control/receipt workflow. Update025 historical limitations and closed Photo312/Video323/A1/A7 proof remain intact.
