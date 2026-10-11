# Update027 — exact connection transfer, iPhone portrait proposal, Android delta review

## Disposition
Authored source checks PASS; Android independent review and final consolidated-C review PENDING. Installed iPhone remains exact R4/account28. No phone action, app build/install, production action or new physical window.

Update026 stale reconnect language is corrected using Update025's completed06:06UTC observations: online, /me200/account28, both empty drafts unchanged, matching working/durable journals, zero actions and owner-restored connectivity/closed Control Centre. No repeated physical test.

## Exact source / transfer
Local branch ios/c7-connection-state-refinement contains:
- Connection source0a3374b3c5eaea0ca5d3622db1c35a2732f56547; frontend c2b3b60873ade3e40520f012174c90c43542f04e; root53e809912df068504b134a084f7d08c8cedd7052; parent233e00c47cd90f2b9936176c47b56907a5d6ef57.
- Final iPhone proposal2dfede21baa5a72a7cf50253a364c7752ef34ebc; frontend21ef2c3a2df2fa54fc16de976807a019df1076b1; rootcd393dac91266451a7b408eaeca4db896965707f; direct parent0a3374b3.

SSH branch push failed with Permission denied(publickey). A remote source branch is NOT claimed. The authorized fallback is a published Git bundle plus portable patches on the guarded documentation branch. The bundle preserves BOTH exact commits and advertises refs/heads/ios/c7-connection-state-refinement at2dfede21. Its prerequisite is exact233e00c4, available in Android's own source history. Bundle SHA256 c375d62e456760d93247b895c5073b1ca9f11f04d607a8812b214395fda8f74d. Git blob7dfe571de3d48aadad1dc037c110ed083e47b964.

Each full-index patch was applied to a fresh temporary index at its exact base; the resulting whole root tree matched the source, and raw commit bytes reproduced its SHA. A separate bare receiver seeded only with the complete233e base (neither authored commit) successfully fetched the bundle and verified both exact commit hashes. An initial receiver containing only the base commit but no base tree was insufficient; the complete-base proof passed. No claim of complete ancestor history reconstruction.

Android transfer from this report's sibling evidence folder:
```
git bundle verify connection-portrait.bundle
git fetch connection-portrait.bundle refs/heads/ios/c7-connection-state-refinement:refs/remotes/imac/c7-connection-state-refinement
git rev-parse refs/remotes/imac/c7-connection-state-refinement
git rev-parse 0a3374b3c5eaea0ca5d3622db1c35a2732f56547:rora-frontend
git rev-parse 2dfede21baa5a72a7cf50253a364c7752ef34ebc:rora-frontend
```
Fetch the guarded iOS documentation branch normally to obtain the binary bundle. transfer-verification.json records patch hashes/base/root/frontend, and raw commit files are also supplied. Do not cherry-pick the documentation branch's application runtime; it is an evidence carrier, not the new client.

## iPhone orientation finding and authored correction
The existing phone Info.plist allows portrait/landscapeLeft/landscapeRight; iPad-qualified plist allows all four. Debug and Release use that same plist; device family remains1,2. SceneDelegate constructs TrialBridgeViewController, inheriting Capacitor's supported orientation behavior. Installed Capacitor8.5.2 reads the unqualified orientation array and builds its controller mask; no app-owned orientation override existed. Storyboard portrait canvas and an owner's enabled rotation lock are not portrait-policy proof.

The narrowly scoped correction adds UIApplicationDelegate.application(_:supportedInterfaceOrientationsFor:) in AppDelegate.swift: phone returns .portrait; other idioms return .all. Info.plist, SceneDelegate and bridge defaults remain byte-identical. This uses the app-level orientation mask, which UIKit intersects with the root/presented controller mask ([Apple documentation](https://developer.apple.com/documentation/uikit/uiapplicationdelegate/application(_:supportedinterfaceorientationsfor:)), so phone native presentations also require physical compatibility checks.

**iPad:** not newly locked. Existing all-four app mask remains allowed, while existing Capacitor/controller behavior still restricts what any given screen supports. In particular, do not infer upside-down bridge support from the iPad plist: the unchanged Capacitor code reads the unqualified array. No UIRequiresFullScreen, device-family, multitasking or iPad-specific layout change. OS-managed/resizable window behavior is not physically certified. Browser behavior and Fable remain untouched.

Verification: actual AppDelegate parses with Swift; exact new method typechecks against the installed iPhoneOS SDK for arm64/iOS15; plist lints and equals parent; git diff whitespace check passes. No app artifact built. These are AUTHORED checks, not independent acceptance. The unchanged connection source carries Update026's7 desktop WebKit checks,25 account contracts and ESLint; no unrelated suite repeated.

## Independent Android source review
PASS for the scoped delta at b13a92a2802b95c3536d74e4a9f093daaa69ceca; frontend aa08da8909dd7132bda1bbc280cf3064da7d8dc1; rootcc011e5eee38ec4b2e76f5aeda255d516deb948e. GitHub compare establishes direct parent233e00c4 and exactly one added manifest attribute, android:screenOrientation="portrait", on .MainActivity. Reconstructed that blob from the verified base, matched published blob8439e19e89a439d9b3293d91ab75c1b504a4393b and entire root tree. Launcher/exported/configChanges/permissions/deep-links untouched. This is a source-policy review, not Android rotation/device acceptance.

Header/filter/Look Into/zoom source is byte-identical to233e; carry review7221ede160b64207ff8b947f9b7b7eb4c32516eb within its documented scope only:11 WebKit inbox cases,1 Look Into case and bundled/browser zoom model. One CDP touch case remains excluded from WebKit. Native text autosizing/physical gestures are not certified by rem or browser models. Explicit owner-approved compact control text caps remain a known accessibility limitation requiring usability acceptance; unchanged ordinary content text scaling is not a claim that capped controls enlarge. Website viewport behavior and Fable isolation remain unchanged by portrait deltas.

## Exact consolidated C dependency and reruns
Android must independently review authored connection/orientation changes and publish one final C/frontend. No such exact consolidated identity was supplied in this cue. Its final review remains PENDING, not PASS: inspect actual integration delta, verify all authored/Android changes survived, carry unchanged proofs, run only affected checks and publish a matching review receipt. Do not build/install from either partial proposal.

Affected physical scope for the later agreed candidate:
- iPhone/Android phone rotation with system rotation lock disabled, cold launch while held sideways, normal navigation and return from background; restore owner settings afterward. iPad is preservation scope, not a newly authorized portrait requirement.
- Native photo/file/camera/export presentation and dismissal plus applicable media fullscreen/keyboard behavior under the phone orientation mask; no new sends or uploads without a coordinated cue. Existing core functional passes carry only with verified equivalence, not as proof of changed orientation interactions.
- Connection failure screens: real offline cold start, visible Wi-Fi icon/copy/Retry, no account switch, recovery to same account/drafts; controlled server failure/unknown transport/rate limit via authorized fixture or mock, never manufacture a production outage. Physical acceptance of new screen remains open.
- Carry Update024's phone header/filter reachability, actual text scaling/readability, long-name Look Into/action/composer/Edit-Cancel checks, bundled pinch/double-tap and ordinary taps/swipes/keyboard-focus scope. Broader accessibility, scrolling/recovery fault boundaries and live mutations remain separately coordinated.

Completed Update025 limitations and all closed historical proofs remain preserved. No pending operation was created or replayed.
