# iOS update021 — exact R4 installed and preflight PASS

**Revision4 build/archive/install/preflight PASS.** Installed exact R4 directly over R2 on the iPhone, preserving account28, signing, entitlements, session and both existing empty drafts. No runtime blocker, source patch, intermediate R3 installation, uninstall or data reset. Affected physical acceptance remains pending a separately coordinated window.

## Exact source and current authority

- R `f68cfcbfa0cc1cd392928c4f02184bbca8de5451`; C `41d97a3a574d97d79fa651478e250cd389ee4be3`; combined frontend `6336fb88af7e7dfd6b99d4bfd94aca8ae9a3051f`; root `62fbfeed7dca34eb1b90fd0923f07b6536627c3a`.
- Matching accepted iMac review `fbce96de8331ff0f16eb01a2b6d53b880cfb14d7` on client frontend `a46d44f2daf7c99c948f6645252a048da7a6ea47` carries by verified application-runtime equivalence.
- Complete isolated checkout `/Users/josh/Projects/rora-ios-c7-r4`: detached HEAD, HEAD^{tree} and HEAD:rora-frontend match all pins. All12,726 tracked paths materialized from the authorized nontruncated GitHub tree. Verified185 fetched text blobs, six binary evidence blobs, all trees and the exact commit hash, reusing local hash-addressed objects. Complete parent history was not required or claimed. This is a full R checkout, not the frontend-only review reconstruction or documentation tip.
- Current server receipt/control fetched and rechecked before installation: revision4 current, not superseded, installation hold false. Historical source-embedded receipts/holds did not override current published control. Server validation has no outstanding source checks and records exact non-documentation equivalence with its tested preview.
- Only combined frontend delta from C is the retained `savedSubmissionsLive.test.mjs` correction; all3 tests pass locally. Runtime delta from installed R2 is exactly MainInboxItem.jsx, main.css, useMessageScroll.js and nativeKeyboard.js. Backend, worker, native iOS tree, lockfile and build helper are byte-identical to R2. All306 legal bindings match; all three Vercel deployment guards remain false.

## Build and artifact provenance

Maintained rora-build.sh built Release then Debug using Node22.23.3 and Xcode26.3(17C529). Native release profile retains com.rorasocial.app1.0.0(1), app.rorasocial.com origin, API api.rorasocial.com and site rorasocial.com. No toolchain or distribution-signing change. App and notification extension signatures verify; leaf certificates and full entitlements match the respective R2 artifacts, including team9W8CN9V8NR, development APNs, associated domains, communication notifications and shared keychain group. Release has no debug dylibs.

The only generated tracked change is six Capacitor SPM dependency paths; each resolves to the identical locked package through the shared node_modules cache. This is recorded in build-path-equivalence.json and not published as a runtime patch. No other tracked build-source change exists.

| Artifact | SHA-256 |
| --- | --- |
| Signed Debug app zip | `028b3d4591656b833dd332168b8c83d31d57efc19aab5edfc7a41427a7d50940` |
| Debug App executable | `5f3e9699faf8f94013b7d8eff9c8cebba4172d6eea372a348757638cbb8e5621` |
| Debug bundle manifest | `321991c8df0300cd2003bf8ca25510efeb80c29e7c0e58ddbf64f337de0bf527` |
| Release App executable | `bfe21923ad447fa3c5a055d00d7248e8202c3ce0842f094a41d14bf60ce1957b` |
| Release bundle manifest | `f17e59bad725f352afca7156939e7dc9938f063173c9a11af579766178941d04` |
| Shared159-file web manifest | `896ee8cee8dd54ae891840d8f33d28b08f9cbffe77648ae04093a9c87b0c3d5b` |

Debug package: `/Users/josh/Projects/rora-ios-c7-r4/rora-frontend/ios/build/c7-r4-f68cfcbf-debug.app.zip` (16,501,236 bytes). Matching Release archive: `/Users/josh/Projects/rora-ios-c7-r4/rora-frontend/ios/build/c7-r4-f68cfcbf-release.xcarchive`. Full app/NSE hashes, certificates, entitlements and native config are in artifact evidence. Version/build remains1.0.0(1); exact identity is established through source/artifact/web hashes.

## Safe direct R2 → R4 transition

Owner confirmed iPhone connected/unlocked and Android's owner step finished. Initial CoreDevice discovery alone did not establish USB Web Inspector readiness; the early USB attempt found no device and made no app change. After owner readiness, USB inspection succeeded. Private pre-upgrade Library backup contains44 files; only sanitized counts/hashes are published, never auth/cookies/raw storage or keychain.

Before baseline launch, the copied working journal had two empty account28 drafts and zero actions; the sole serialized IndexedDB record contained the exact working journal. Subsequent actual readonly IndexedDB transaction confirmed it matched. Baseline authenticated account28, expected R2 entry index-psEP4H8n.js, no storage gate/error, no diagnostic globals/completed inspector results or input-click override. Rora was normally terminated at a safe boundary before installation.

devicectl in-place installation succeeded. New bundle directory4C4F465F-330D-476A-A4D3-84329A9DC41B identifies the app bundle, not a claimed private-data-container ID. A copy after install **before first R4 launch** proved all five journal/binding/tap/installation/owner hashes unchanged and retained the matching durable record. This is data-preservation evidence independent of later hydration. No R3 was installed.

## Actual iPhone R4 preflight

- First observation **2026-10-10T22:47:39.999Z**, actual `capacitor://app.rorasocial.com`, entry `/assets/index-C6mPYwK-.js`, authenticated account28 via ordinary /rora/main/me200.
- Startup gate dismissed, no visible storage warning. Existing IDB version1 journal/current matches the working and pre-upgrade journal SHA-256 `9398cc55fc938add2d4d39d81af990a59e2243444489980ef83e786eb56af1cf`. Both empty drafts preserved, zero actions. All five storage hashes remain unchanged.
- No send/action resource observed in the bounded first-launch ResourceTiming snapshot. This is not a collector or full network/server audit. Ordinary authenticated reads/lifecycle requests occurred; zero network writes is not claimed.
- All159 installed public files hash-match Debug and Release, zero mismatches, at 2026-10-10T22:47:55.933Z. Native executable correspondence relies on verified signed artifact, successful install and device inventory; native executable bytes were not extracted from the phone.
- Final check at 2026-10-10T22:48:13.957Z: no leftover inspector results/diagnostic globals, native input click intact, no file inputs or pending actions. No collector, settings change, notification action, recipient-thread inspection, live fixture mutation, send/upload or account change was performed.
- R2 legacy migration, strict support and normal-relaunch evidence carry by unchanged persistence source. No repeated baseline suite or new migration/readwrite probe. R4 first-start hydration is independently observed; abrupt-stop durability and affected behavior are not certified by this preflight. Current414x896 viewport has no horizontal overflow, which is not large-text/keyboard acceptance.

## Coordinator handoff and remaining work

Fresh platform-specific ios-install.json pins revision4/R/C/root/combined frontend and matching source review, includes artifact hashes, signing, preservation and actual startup proof. R2 receipt is archived byte-for-byte at `docs/mobile/product-readiness/c7-2026-10-08/history/ios-install-revision-2.json`; R1 history and all prior evidence remain intact. Android receipt remains separately owned. No deployment or physical window starts from this handoff.

Remaining cases are consolidated in remaining-physical-plan.md: shared scrolling/latest re-entry/Back/Jump with original2s/2px and later stability; real normal/increased-text inbox and footer/accessibility; physical durability/removal feedback/reselection; and still-unrun cold-offline/reconnect, existing-fixture destination export and Main accessibility. R2 independent cases were **not completed** and are not credited as passes. Android-only keyboard correction does not itself add an iPhone keyboard rerun; independently pending iPhone cases remain pending. Carry closed A1/iPhone A7/Photo312 without replay; retain other unrun gaps and platform/model limits.

**Current blockers: none for build/install/preflight. Physical acceptance: pending separate owner/coordinator window.** Installed R4, account28, data and signing are preserved for that handoff.
