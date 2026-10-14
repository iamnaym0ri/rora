# Android independent review of iMac network-path contribution

Reviewed exact N `c66950087f6ce0fce70cbee211fd7c3c7731ea2b` on `ios/service-error-network-path`, based on installed R10. **Source review PASS; incorporated into complete C `ea5721e1b3aaecff3635caa450956699022a62ca`.** All five files have identical Git blobs to N (`source.json`). No competing iOS or shared-file reimplementation.

Read the Swift helper, SceneDelegate registration/bridge method, Xcode source membership, Swift fixtures and Node runner, plus authored report/publication84e92fe3. Verified:

- A fresh monitor callback is required; initial cached `currentPath` is not used. True requires unsatisfied plus notAvailable. Policy/permission/inactive-VPN/unknown states remain false. Native evidence alone never chooses product copy.
- Deadline is900ms with minimum/maximum clamping at the fixture seam. Callback and timeout serialize on the private queue; completion is consumed once and clears observer handler, monitor and timer. Concurrent calls use separate state. Late observation and bridge-queue delay cannot promote stale evidence.
- Plugin registration exists; trusted bundled-origin checks occur before observation and before resolution. Only one boolean crosses the bridge; no endpoint, network identifier, permission prompt, settings mutation, credential or session access added.
- New Swift source is in the Xcode target. Existing signing/entitlements/native interactions are unchanged. Shared networkEvidence combines current browser offline with a fresh true result, rejects HTTP/cancel evidence before calling native, rechecks browser state afterward and caps its own wait at1s. Missing/denied/timeout bridge results remain uncertain.
- Authored fixture assertions exercise mapping, duplicate/late callbacks, timeout, concurrency and cleanup. Android independently verified the test/source relationship; it did not substitute source inspection for executing Swift.

Evidence limits: iMac's46 Swift assertions and unsigned Simulator arm64/x86_64 build are carried as **iMac-authored PASS**. `node --test rora-frontend/scripts/mobile/networkPath.test.mjs` on Windows reports **1 SKIP,0 PASS** because Xcode is unavailable. Android counterpart Java compilation passes; physical iPhone and Android native no-path transitions await reviewed combined-source device checks. No phone network settings were changed for these fixtures.

No source-review blocker found. iMac retains independent review of the Android-authored shared successor; server requires both this native incorporation/source review and the matching shared-client PASS before assembly.
