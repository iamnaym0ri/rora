# C7 R6 — both installations reconciled; iPhone physical disposition remains

**Both exact-R6 installation/preflight receipts independently PASS reconciliation. Android pr-17 corrected journeys PASS in their controller-observed scope, with safe handoff complete. iPhone corrected physical journeys and final cleanup remain pending supplied results.** Both accounts now preserve three drafts. No concrete source-identity, signing/preservation or current-control mismatch was found.

The server only read supplied repository records and updated documentation. No repeat build, installation, baseline validation, provider diagnosis, phone action, polling, collector, send or production change occurred.

## Exact records

| Item | Full identity |
| --- | --- |
| Installed combined R / revision | `e2f197d765429027857ca5ad7f6e08b3dc7d7ec7` / 6 |
| Client C | `83cbad5a703c9b3f9600df0d21e36af24e942f06` |
| Combined frontend | `98fae4b653b36f9c7a0b3886e22a026306d190ba` |
| Combined root | `a97ac162fb932e3b850bc2cf71cd26cfadcd4589` |
| Matching iMac source review | `467d26e690a02f9f0de75a17d6afdc10ba056133` |
| Prior transition control | `4e092331e3644bed96f8250c5e4e8c52366f7d51` |
| Android installation + journeys publication | `f5efc99d6154f2255f600e1eed093e2a15d4c00d` |
| iPhone installation publication | `ec9f680b3909c7172b91d74e5e9cca3d4fc15678` |

R6 remains the candidate; no new source or revision was assembled. Current `android-install.json`, `ios-install.json` and `android-r6-journeys.json` are exact published bytes. Historical R5 receipts and device/control states are preserved; the R6 receipts are separately archived. Documentation publication is not a build source.

## Independent installation checks

| Platform | Artifact and own-platform correspondence | Preserved state |
| --- | --- | --- |
| Android pr-17 | APK SHA-256 `cd87bb06d493f1b35ee8c275756ceb476e2a6cf7ef29c170a42fb150ccb7603b`; existing signer retained. Platform reports the pulled installed APK matches the full artifact, including native bytes. Its 159 packaged web assets match synced assets; actual entry `/assets/index-BWqkr7Q2.js` matches its own packaged entry. | Account30, session, first-install time and all three draft key/value hashes preserved; zero actions at preflight and final cleanup. In-place replacement of pr-15, no uninstall/data clear. |
| iPhone R6 | Signed Debug zip SHA-256 `8b487913f6d9880045ba675fc721bb83b647e816bf729f9d9119f7dd0e4f8a7e`. Actual WKWebView entry `/assets/index-D-ENN-nJ.js`; all 159 loaded web files match its own Debug/Release manifest `37f1c5c1515066920b551d64f17a2b52765e9fd45aa2bd5659acd00b238a1bdf`, zero mismatches. App/extension signing, entitlements, identifiers, origin/config and development APNs remain equal to its own R5 artifact. | Account28, session and three pre-existing empty drafts preserved; before-install, before-first-launch and actual startup journal/push-state hashes match, with zero actions. In-place R5 replacement. |

Android installed at **2026-10-12T19:02:32.3855830Z**. Its bounded startup snapshot ended **19:02:51.083Z**; the separate preflight verification receipt finalized at **19:04:25.666Z**. These are distinct checkpoints, not contradictory install times. The first pr-16 build stopped before installation because the isolated checkout lacked the ignored local Firebase file; pr-17 used the unchanged R5 configuration. No extra installed candidate is inferred.

Android's initial background attach failure was not counted as zero pending actions. Fresh stored-state inspection was followed by a successful live durable/account/instrumentation read immediately before replacement, then matching post-install data. Private copies were removed according to the platform report. This does not add durability-stress certification.

On iPhone, live durable read at **19:20:59.840Z** and authenticated account check at **19:21:10.935Z** preceded replacement. Installation is approximately **19:21:30Z** per its report; actual startup storage/account checks were **19:22:07.520Z / 19:22:07.922Z**, followed by installed-web verification at **19:22:22.194Z**.

The iPhone's third draft, `draft:message:lookInto:aesthetic_club:work:3452`, was present **before replacement**, empty and without attachments/actions. Its **2026-10-11T22:25:36.576000+00:00** timestamp is consistent with prior R5 navigation. The exact creation gesture was not observed. Preserve all three; do not force the historical two-draft count. This is a reconciled baseline change, not replacement-created state or inferred user intent.

The server verified 26 selected fetched record blobs against immutable publication Git hashes and eight selected Android install evidence entries against its manifest, plus receipt/source/control and before/after consistency. These are documentation checks, not new application tests. No full platform-evidence manifest audit, binary download, native extraction or device access is claimed. Android's native-byte claim is platform-reported; iPhone explicitly does **not** claim an extracted installed native executable hash. Existing development/debug signing and the development-signed Release archive do not certify distribution. Cross-platform bundle hashes need not equal each other. Bounded startup observations do not prove zero HTTP writes or a continuous server audit.

## Android corrected journeys and limits

Seven PASS receipt groups comprise six scoped corrected-journey groups plus cleanup; two remaining-scope groups are NOT_RUN. Evidence uses real A16 touch/key events and read-only CDP geometry/rendered identity. **No new owner visual confirmation was supplied or inferred.**

- Existing paused video323 in already-read thread210: actual fullscreen exits on one system Back, retaining conversation and video offset **206.055557px** / scrollTop **4272.355469px**, also at the later settled check.
- Two sequential Back events exit fullscreen and reach the list. Recorded DOM state does not show list navigation while fullscreenElement remains set. Callback/OS animation completion and every pending-promise timing branch are not certified.
- Legacy Aesthetics Look Into → fully rendered Verse → explicit exit and system Back return to the same thread, target1 and anchor `41b63677-a0e9-43ef-b40f-81958e7519f4`. The known `iamnaym0ri` / `missMakim4` labels map to the same counterpart; label policy remains a separate UX finding.
- Natural content height grew **2392→2601px** while anchor offset stayed **−85.299999px**. Real Jump reached **0.333374px** from bottom; a real swipe moved away **322.466675px** and was not pulled back after roughly 2.2 seconds.
- Cleanup completed **19:12:54.906Z**: account30, original three draft hashes, zero actions, settings preserved, no temporary hooks/forwards/editor/attachment/fullscreen; Main Feed then Home. Safe handoff to iPhone is complete. Android needs no further owner action for this batch.

Initial incomplete probes remain incomplete: loading-shell sampling, transient query assumptions, an inappropriate Main-only inspector, and controls covered by conversation detail were corrected in the final bounded probe. They were not retroactively labelled passing runs. Host UTC and phone/event clocks are distinct; no submillisecond cross-clock guarantee.

Native channel/work Look Into fixtures, real fresh arrivals, actual OS reduced-motion behavior and broader deferred/live-operation cases remain NOT_RUN. Paused presentation does not repeat Video323 delivery/playback certification. Source and Android DOM fullscreen proof do not close iOS27 native event ordering, cold-launch appearance or transition smoothness. A retained sanitized image-fetch CORP error in the Look Into trace is not a broad media PASS or a diagnosed new journey defect; this reconciliation did not replay or investigate production traffic.

## Remaining iPhone action, already authorized

Continue only the remaining short owner-assisted journeys, carrying any results already obtained:

1. Sideways cold launch: record actual first-frame appearance.
2. Existing message309/thread2 fullscreen → rotate → close: record watched position and transition quality.
3. Applicable Look Into → Verse → return, folding available anchor/late-layout/Jump/user-takeover observations into these journeys. Missing renderer fixtures remain explicit.
4. Finish settings/temporary instrumentation/attachment cleanup, preserve legitimate draft state, park safely and publish concise PASS/FAIL/NOT_RUN disposition.

The pre-entry displacement limitation stays visible. If actual iPhone position shifts, retain bounded event/geometry evidence and report that narrow sequence. Do not silently patch/reinstall or promote source review to physical closure. No additional readiness approval, build or install is required. iPhone physical settings restoration/final park are **pending**, not inferred from its preflight.

## Controls and next workflow

Main, production and website deployment remain held. Automatic-deployment settings remain unchanged; website alignment is an explicit coordinated release. No new sends, calls, Edit Save, live inbox/shared-fixture mutations, recovery faults or persistent collectors. Ordinary authorized lifecycle and already-read acknowledgements in the published device evidence are retained; this is not zero-network-write proof. Preserve Photo312/event1917 and Video323/event1928; never replay 0947aa67 or 20dcb1ce.

The historical scripted checklist remains stopped. After this disposition, the working method is owner-led exploration across Main, all three Verse recipes, Command Panel and the website, with agents handling targeted hidden-layer checks and batched reviewed repairs. Broader accessibility, missing fixtures and assigned A4/A8/A9/account/session obligations remain explicit; no overall beta PASS is claimed.

Current state: `docs/mobile/product-readiness/c7-2026-10-08/server-device-state.json`. Current authority: `coordinator-r6-installation-reconciliation.json`; current control/handoff and single findings ledger carry the independently scoped results. Verification and immutable publication snapshots: `docs/reports/codex-c7-server-r6-install-reconciliation-2026-10-12-evidence/`.
