# C7 revision 5 — combined candidate ready

R5 is assembled and validated from the accepted consolidated client. `C7_RELEASE_CANDIDATE_READY`, revision **5**, supersedes R4 as the candidate. Both actual phones remain on R4. This publication starts no build/install action, physical window, collector, send, fixture mutation, deployment or main advancement. The coordinator can relay the exact source handoff and separately cue each device at its safe boundary; no additional source/readiness approval is needed.

## Exact identities and handoff

| Identity | Full value |
| --- | --- |
| **Build exact combined R5** | `73e1f01db954f3ff482d79ee545d76d8c688e412` |
| Client C | `afe687f6a2f644bf8d8d277c134998f3ec97de11` |
| Combined root tree | `e5e09ad760ffc5973eda6542b2f5c6df4bce6743` |
| Combined frontend tree | `6c1ef2825fad1a171e7ba5045f145ecfc80eb62a` |
| Client root tree | `eab283cc5d51cd4ae4d7abc3680f6bf1bdecfbcf` |
| Client frontend tree | `b35762a985dde8c21a7c3d415bed1c83c9222ff9` |
| Matching iMac Update028 PASS publication | `df84b5df1fe92b206a8ed593990f905a09188851` |
| Android final receipt/report publication | `955fef7fdeaa1593419845ddfe18811de4c20ec3` |
| Combined source first parent | `6d4fc62fec62490e98affb8a3e1d16cae1cb5618` |
| Superseded R4 | `f68cfcbfa0cc1cd392928c4f02184bbca8de5451` |

Publication branch: `server/c7-main-media-closure`. Ready receipt: [`server-candidate.json`](../mobile/product-readiness/c7-2026-10-08/server-candidate.json). Exact platform instructions: [`coordinator-device-handoff.json`](../mobile/product-readiness/c7-2026-10-08/coordinator-device-handoff.json). **Build R above, never the later documentation publication tip or C alone.** R has two parents: the preserved server lineage and exact C. C's ordered parents are `b13a92a2802b95c3536d74e4a9f093daaa69ceca` and `2dfede21baa5a72a7cf50253a364c7752ef34ebc`.

## Integration and preservation

All 11 client delta files (seven runtime/configuration, four tests) match the published C blobs. The full reconstructed C root/frontend and commit/parent identities match the authoritative receipt and iMac review. The merge was clean. The combined application runtime is byte-for-byte equal to C. Its **only additional frontend difference** is the retained `src/main/contracts/savedSubmissionsLive.test.mjs` server test correction; no runtime repair was added. Complete source differences against C, R4, the server parent and production R1 are recorded in the evidence.

Backend tree remains `36f6708168a0db4d30efe244b509b4270cf6865b`; worker tree remains `4c0ffe3e0aa2b494c8eb8a3d03e5e51b321a9770`. F-MW2, cbac8e1b, all existing migrations and backend/safety lineage are preserved. All 306 legal source bindings match, shared legal metadata/documents are unchanged, and legal activation remains disabled. Dependencies, build helpers, workflows and Vercel deployment guards are unchanged. All three Vercel `git.deploymentEnabled` guards remain false. Provider autodeploy-disabled evidence is carried from the verified prior records; this stage made no provider configuration request. Fable is excluded: the source diff from the server parent consists exactly of the approved 11 client paths.

The intentional native/configuration changes are MainActivity portrait, iPhone AppDelegate portrait, Capacitor `zoomEnabled:false` and the mobile-only viewport transform. Only the Android manifest and iOS AppDelegate change inside native projects. Removing the new MainActivity portrait attribute yields the prior manifest structure exactly. All other native paths, signing settings, entitlements, identifiers, APNs environment, SceneDelegate, bridge controller and Info.plist/iPad orientation policy match R4. Browser viewport remains unchanged.

## Validation disposition

| Evidence | Disposition and limits |
| --- | --- |
| Server focused integration contracts | **New execution:10/10** (savedSubmissionsLive3, C6 messages polish7) |
| Server legal binding and native/guard/tree checks | **New execution:PASS**,306/306 bindings |
| Web Vite production build/private-data guard | **New execution:PASS**;69 text assets,7,757,046 bytes,zero forbidden findings |
| Mobile bundle/stock start screen/private-data guard | **New execution:PASS**;67 text assets,7,805,192 bytes,zero forbidden findings |
| Built viewport | **New inspection:PASS**;fixed scale applies only to mobile bundle |
| Android exact-C proof | **Carried**,8 Chromium cases,25 account contracts,19 component checks,ESLint and modeled zoom/focus/typing proof |
| iMac exact-C connection proof | **Carried**,4 desktop WebKit cases; actual source matches |
| Earlier applicable review | **Carried**,Update026 authored7 WebKit/25 contracts and Update027 SDK signature evidence; header/Look Into/zoom review7221 within its model limits |
| Swift/plist/compiler evidence | **Carried** from iMac; not executed on Linux and not device certification |

Builds ran serially with two CPUs,3GiB heap and420-second ceilings (actual13.917s web,13.092s mobile), sanitized environment, no private credentials or loadable `.env` files. The unchanged backend prebuild suite was carried; direct Vite plus the stock mobile start-screen/guard steps were executed. Existing chunk-size warnings remain non-fatal. The initial local runner classified a tracked example env file too broadly; its preflight was corrected before validation, without source changes. No duplicate browser suite or provider diagnosis was run. Prior stalled local browser attempts remain incomplete historical evidence.

Authorship stays explicit: Android authored the header/zoom/Android portrait paths and iMac independently reviewed them. iMac authored the connection/iPhone portrait paths; its checks are authored validation plus integration review. Android published independent review of those contributions. Server newly verified the complete combination and executed the integration/build checks above. Carried/overlapping counts are not new server executions or additive independent proofs.

The tree built and tested is exactly R5's root `e5e09ad760ffc5973eda6542b2f5c6df4bce6743`. Documentation is published afterward. Server bundle manifests are validation artifacts; platform agents must produce and verify their own signed artifacts. Do not compare Android and iOS bundle hashes to each other.

## Actual device state and next transition

Android remains **pr-14/R4**, account30; preserve its existing signer, session and **all three current drafts**. iPhone remains **R4**, account28; preserve signing/entitlements, session and **both drafts**. The prior R4 installation publications `2695e3fab2c25597280ddf4800a776d8ce4398d2` and `8934e5f18f21e0f95bcf5f675ee364abad93b6e6` and their reconciliation `9fad1fca452c40032d72746ee0e268f8faf1f519` are unchanged historical proof. Candidate and control archives preserve R4 as published; actual platform state is not rewritten to R5.

After a separate coordinator device cue at each safe boundary, build exact R5 in an isolated checkout, keep existing signing/identity/origins, install in place without uninstall/data clearing, and publish fresh `android-install.json` / `ios-install.json` with revision5,R,C,combined frontend/root,own artifact and packaged/installed asset proof,data preservation and bounded preflight. Reconcile each platform independently. Existing R4 receipts do not certify R5. Native executable byte-verification limits and development-signing versus distribution limits must remain explicit.

## Physical and operational gates remain open

- Portrait/native-presentation behavior on each platform and iOS27 scene-callback dispatch. SDK26.2 signature/parse proof does not establish iOS27 callback behavior. No observed runtime failure or speculative source change was inferred.
- Actual device header/filter/Look Into layout, system text and bundled zoom/keyboard behavior; new connection-state/Retry behavior. Source/browser models do not certify native enlargement, touch or platform preference behavior.
- Still-unrun/affected recovery, reentry, late growth and edit cases, including Android Main DM and both Look Into inline editors. Broader accessibility is deferred, not passed.
- Calls, live inbox mutations, missing native Look Into fixtures and server-led A4/A8/A9/account/session cases retain their existing owners and pending authority/fixtures. Fixture preparation alone does not close A9.

Photo312/event1917 and video323/event1928 remain closed without replay; banner/sound/vibration were not separately certified. Prior recovery/cardinality/cancellation correlations and scoped R4 core passes remain attached to their tested sources/scopes. iPhone Update025's completed reconnect/cleanup continues to supersede Update026's stale pending note; automatic retry timing and in-flight durability remain unproven.

The recovery/arrival plan stays **inactive**, maximum two arrival fixtures. It explicitly requires manual departure from latest, manual return to bottom **before** a fresh arrival, actual late growth and renewed older-reader takeover. Record motion-mode cells separately; no silent added sends or dual-mode certification. No collector or SERVER_WATCH_READY is issued. The unrelated audience-daily exception remains a separate operational item.

## Production and rollback

Future production scope remains **main website only**, subject to separate release authority/currency checks. New phone builds are needed; API/dispatcher/worker runtime trees are unchanged and retain their actual deployment labels.

| Target | Retained deployment / source |
| --- | --- |
| API | `68126557-d466-4e12-8f82-690704dead69` / R1 `b4642c052118e47f296f9373b494e0deb673d1ae` |
| Push dispatcher | `4298cb76-8597-4866-b04a-c53ff9ffded6` / same R1 |
| Media worker | `c5a9faa0-9c95-45aa-b745-e8fbeb3be624` / `ae7211531cbbd0205b60b13a9c6245eec07c8f5f` |
| Main website / rollback | `dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6` / R1 |

Deployment and rollback/provider facts are carried from the completed access/currency stage, not newly queried. `server-live.json` intentionally stays R1. Main and production remain held, automatic deployments disabled. No worker, landing, waitlist, admin, migration, credential, provider/configuration or APNs change. A future website rollback preserves the backend admission protection and existing migrations. No phone rollback is requested.

## Evidence

[`validation.json`](codex-c7-server-r5-candidate-2026-10-11-evidence/validation.json), [`source-comparison.json`](codex-c7-server-r5-candidate-2026-10-11-evidence/source-comparison.json), [`execution.json`](codex-c7-server-r5-candidate-2026-10-11-evidence/execution.json), [`coverage-equivalence.json`](codex-c7-server-r5-candidate-2026-10-11-evidence/coverage-equivalence.json), [`published-evidence-verification.json`](codex-c7-server-r5-candidate-2026-10-11-evidence/published-evidence-verification.json) and [`preserved-history.json`](codex-c7-server-r5-candidate-2026-10-11-evidence/preserved-history.json). Nineteen published text records were fetched and Git-blob/content-hashed; ten applicable Android manifest entries were cross-checked. Remote screenshots/local-only raw artifacts were not independently rehashed here. Source review snapshots and the exact build logs/manifests are adjacent.
