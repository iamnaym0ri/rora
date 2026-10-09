# iOS update011 — revision2 installed, archived and preflight passed

**C7_IOS_INSTALLED, revision2.** Exact R built and installed over R1 with matching Release archive. Actual iPhone startup, legacy migration and normal-relaunch hydration passed at `capacitor://app.rorasocial.com`. Account28, both existing drafts and notification enrollment records remain intact. No runtime blocker or source correction was found. Physical affected-case acceptance remains pending its separately named coordinator window.

## Exact source and additional test correction

- R: `1605270d40847ee95a9d9c869b7c0fa3496cd683`; C: `caf423b2f4fd4d6ab202467500c793b26f311a9c`.
- Combined frontend tree: `21f1ab9f43597c8418f3456e8425e307145f4cd1`; complete root tree: `9ffe1d1ccd66526c63b7827655d21800b6e2e5c5`.
- Complete isolated checkout: `/Users/josh/Projects/rora-ios-c7-r2`, detached HEAD equals R. Built the source commit, not the later receipt tip.
- Authorized GitHub fallback retrieved the non-truncated recursive tree. Reused existing hash-addressed objects, fetched and SHA-1-verified71 missing text blobs and3 binary evidence traces, verified every tree, then reproduced the exact commit hash from its metadata. All12,497 tracked paths were checked out. This is complete R source equivalence, not the earlier frontend-only reconstruction. Complete parent history was not fetched or claimed. No application code was patched locally.
- Whole frontend comparison with accepted C differs only in `src/main/contracts/savedSubmissionsLive.test.mjs`. Its two assertions now recognize `confirmed && !row.removal` and `row.removal || remove_pending`, preserving the live-row checks rather than changing runtime. All3 tests pass. Review `fa7ffa1b` and unaffected passes carry forward; no full-suite restart.
- Backend, worker, native iOS tree, dependency lock and build helper match R1. All306 legal bindings match. Three Vercel guards remain false. The candidate receipt was re-read immediately before installation and remained current revision2/non-superseded.

## Safe upgrade baseline and signing

Before R2 installation/first launch, copied the existing app Library privately through devicectl; the published evidence contains only backup counts/hash, not cookies, credentials or raw storage. Read-only Web Inspector baseline confirmed account28, two empty drafts, zero actions and no IndexedDB database. A second WebKit copy **after installation but before first R2 launch** confirmed the exact journal/binding/tap/installation/owner values survived installation and no IndexedDB journal had yet been created. This distinguishes preservation from successful later migration.

Built Debug and Release using the maintained helper, Node22.23.3 and Xcode26.3(17C529), with existing Apple Development signing. App and notification extension certificate hashes and complete entitlements match R1, including team9W8CN9V8NR, development APNs, associated domains, communication notifications and existing shared keychain group. No toolchain/distribution-signing change, uninstall, container reset or account switch occurred. Keychain was not exported.

Capacitor sync changed only six generated SPM package paths due to the dependency-cache symlink; every path resolves to the same locked package. This local generated difference is recorded, not published as runtime source. Debug and Release use the same159-file web manifest.

| Artifact | SHA-256 |
| --- | --- |
| Debug App | `46ef53c903563c0a8e713b7f0fc11af867d4790222f03d7af4a50512109706fb` |
| Debug NSE | `70257fb0aa01c48057ff1cb53f1f86ffa2815fe123c3e57e23352384181b24e8` |
| Debug bundle manifest | `89887513cd08ba683192100a58f7aac8a38cbbbb4845b301b14689eb699cc592` |
| Release App | `8c97a9e2190e0a582f17243d4f057e700c73fa61f8cfc09ebd2b86c0660ccaad` |
| Release NSE | `42217477a8280723084352276a5ec384fed50efe97a4e2affb3123eeef0dbd12` |
| Release bundle manifest | `6e6e2b50f5c774ef19455b15e5b9d41f1c75f088e9a29a6d8ce3dbd78906b2fd` |
| Shared159-file web manifest | `0e5b3cd0174c1db47eb2b9b0f382e61694b0f99338f5c459544a96da864dc9c6` |

Release archive: `/Users/josh/Projects/rora-ios-c7-r2/rora-frontend/ios/build/c7-r2-1605270d-release.xcarchive`. Release has no debug dylibs. Version/build stays1.0.0(1); exact identity is established by source/entry/artifact hashes and receipt, not a changed build-number claim.

## Actual iPhone preflight

- In-place devicectl installation succeeded; inventory identifies com.rorasocial.app at the new app **bundle** directory4748E15F-6294-45F6-ABF1-A90A360898B1. This is not represented as the private data-container identifier.
- First R2 observation: **2026-10-09T21:03:33.049Z**. Account28 authenticated (read-only `/rora/main/me`200), native origin correct, entry`index-psEP4H8n.js`, startup gate dismissed, no visible storage warning.
- Legacy migration created`rora.recovery.durable.v1` version1 with `journal/current`. Its raw journal SHA-256 equals the pre-upgrade localStorage hash`9398cc55fc938add2d4d39d81af990a59e2243444489980ef83e786eb56af1cf`. All five recorded storage hashes remain equal before install, before first launch and after migration/relaunch.
- Actual WKWebView accepted and completed an empty strict readwrite transaction (zero writes), establishing strict transaction support without altering drafts. Read-only IDB inspection matched the working journal. This is successful migration/readiness evidence, not power-loss or immediate-stop durability proof.
- Normal process termination/relaunch at **2026-10-09T21:05:08.481Z** restored the same journal/account/drafts without error. It was a hydration preflight, not an abrupt-stop scenario.
- Zero pending actions before/after. No send/action resource was observed in first-launch/relaunch ResourceTiming snapshots and no recovery was unexpectedly started. These bounded snapshots are not a full network/server audit. No collectors were installed.
- SHA-256 verification of all159 installed public files matched Debug/Release exactly, zero mismatches. Native executable correspondence is evidenced by the verified signed artifact, install result and device inventory; native bytes were not extracted from the phone.
- Web Inspector timed out returning the completed bundle check. Bringing Rora forward recovered its already completed result; no file-check replay was needed. The temporary result was removed. Final instrumentation check is clean. No notification API, tap, test message, account change or live case was performed.
- Current profile viewport414x896 has no horizontal overflow. This is not keyboard, large-text or full Main layout certification.

## Remaining owner actions, consolidated

The source PASS is carried; revision2 installation/preflight is now PASS. Server/coordinator can consume `ios-install.json`; historical R1 receipt is preserved byte-for-byte as `ios-install-r1.json`, and earlier reports/evidence remain intact. Existing API/dispatcher backend remains compatible; no production action was performed or required.

`physical-check-plan.md` prepares grouped deletion failure/feedback, checkpoint preparation/recovery and original identity, original-file reselection, cold offline/reconnect, reading-position/early Jump in both motion modes and keyboard layout. It specifies UTC plus monotonic timing, checkpoint/dispatch/termination separation and owner observations; no timing collector is running. Only two empty draft rows existed, so nonempty draft/action migration, immediate-stop recovery and physical failure feedback are not certified by this preflight.

Wait for the separately named owner window before those affected physical checks. Retain incoming-video, U1 cold-tap, live F-MW2 labels and remaining Main/media gaps. Carry historical A1/iPhone A7 and incoming-photo312 passes; do not replay them. Website durability, Channel Hub synchronous dispatch and broader Verse acceptance remain outside this repair's certification. No automatic deployment or test window follows this receipt.
