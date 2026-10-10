# C7 revision3 — exact combined candidate and phone handoff

**C7_RELEASE_CANDIDATE_READY, revision3.** The owner accepted matching iMac review and authorized assembly. Exact client `eeaf3a88` is integrated into the existing combined server lineage, with application runtime equal to the reviewed client. The coordinator authorizes both device agents to build and install in place once this verified receipt meets their accompanying device instructions. Yield at safe boundaries in independent R2 cases; preserve data and signing.

Main and production remain R1. This publication starts no deployment, collector or measured traffic. R2 remains the last reported installed source until each device publishes its new R3 receipt. Corrected-build physical acceptance remains open.

## Pins to relay to both phones

| Field | Exact value |
| --- | --- |
| Batch / revision | `RORA-C7-20261008` / **3** |
| **Combined build source R** | **`1c07b7f12717f69f819e28ba425090dc850ded8e`** |
| Accepted client C | `eeaf3a881d2396bfa2bdd883013bbe9853a83f58` |
| **Combined frontend tree** | **`e4e12200ff5ff5e749cfc0c8106e9944877933b8`** |
| Combined root tree | `4b00bf0ef4ef032a66a74d42327afdd25c18cb46` |
| Client-only frontend tree | `062c36c7120abf38165230e7d37dda5f8b33979a` |
| iMac review publication | `ceddff3639150dfc564ed0670f3e33d3bbaada7d` |
| Android source documentation publication | `1b993a58851b623fc5ee42e3b208f768c3bf546c` |
| Publication branch | `server/c7-main-media-closure` |
| Ready receipt | `docs/mobile/product-readiness/c7-2026-10-08/server-candidate.json` |
| Receipt SHA-256 | `ae1e2cb8cd40f030a92de7699e531ffee6ced7d82d2a12e5afe2dc80dc4b7c3b` |

Fetch the publication branch and read its current receipt. Build **R above**, never the later documentation commit at the branch tip. In the build checkout, `git rev-parse HEAD`, `git rev-parse HEAD^{tree}` and `git rev-parse HEAD:rora-frontend` must produce the R, root and combined frontend pins above. Use an isolated checkout where needed to preserve local work. Do not substitute client-only C or its frontend tree for combined R.

The source merge has parents `388a618f76842ce671c56e15666289c9fb257a05` and `eeaf3a881d2396bfa2bdd883013bbe9853a83f58`. The ready receipt and this report are a subsequent documentation-only publication. There is no new server code or integration-only runtime patch.

## Supersession and preserved lineage

R3 supersedes R2 **as the current candidate source**. R2 `1605270d40847ee95a9d9c869b7c0fa3496cd683`, C `caf423b2f4fd4d6ab202467500c793b26f311a9c`, frontend `21f1ab9f43597c8418f3456e8425e307145f4cd1` remains the last reported installation. R1 `b4642c052118e47f296f9373b494e0deb673d1ae` remains live and on main. Old receipts do not certify R3.

Byte-exact R2 candidate, Android install and iOS install snapshots are archived under `docs/mobile/product-readiness/c7-2026-10-08/history/`, with publication references and hashes in `codex-c7-server-r3-candidate-2026-10-10-evidence/historical-receipts.json`. The original R2 candidate SHA-256 is `58b35721a46d5765c0da5c86cb7c6a1911929e88f794c5564eab7d62713d1e25`. Historical installation/preflight work was not repeated. The R1 `server-live.json` remains unchanged.

The source retains F-MW2 `fd5c45e621f82acac5ffdfed45b37f28cbd1c1d2`, exhausted-retry correction `cbac8e1b28b888930687a1b87c811b4bb328695f`, evidence `e8eccd0c05ce3e03b7c220bf63dc4dc4261840f3`, R2 and all accepted client repair intents. Native Android/iOS projects, backend/worker trees, dependency metadata, deployment workflows, landing/waitlist and legal metadata match R2. Fable is excluded.

The **only frontend difference from accepted C** is the retained server correction in `src/main/contracts/savedSubmissionsLive.test.mjs`. It is a test-only difference and explains the combined frontend hash. Application runtime is exact C. The complete differences against C, R2 and live R1 are recorded in `source-comparison.json`, rather than inferred from branch labels. All306 legal source bindings match at exact R; activation remains false.

## Validation and accepted review

The assembled R has **no non-documentation differences** from preview tree `7f0baac040147e5651887c1e77e6a33300097a74`, which was already tested. The frontend tree is identical. This establishes why the completed checks carry directly to R, without repeating unchanged suites or live sends.

| Server validation carried by exact byte equality | Result |
| --- | --- |
| Affected Chromium history/interaction and keyboard cases |29/29 PASS; zero failed, skipped or flaky;303.3seconds |
| Focused history/polish, saved-submission and legal contracts |18/18 PASS |
| Both changed runtime files: syntax and ESLint |PASS |
| Production-mode build and private-data-plane bundle assertion |PASS;69 text assets,7,751,516bytes, zero forbidden findings |
| Fresh exact-R legal binding check |306/306 match; activation false |
| Source/native/backend/deployment-guard comparison |PASS |

Browser validation used authenticated local fixtures, blocked external/unmocked API requests and external WebSockets, blocked service workers, and an inert local backend proxy. No production credentials entered the browser/build run. Temporary overlays were removed and the tested source tree remained unchanged. The existing large-chunk build advisory remains. Four trailing-space lines in an imported historical Android failing-run log are preserved as original evidence; runtime/source whitespace checks pass.

iMac Update016 is verified at exact publication `ceddff3639150dfc564ed0670f3e33d3bbaada7d`. Its receipt matches C/frontend and has no source blockers. The owner relayed and accepted that PASS in **GO C7-R3 ASSEMBLY**. `IOS-REVIEW-LATEST-REENTRY` is closed for source review and Android keyboard source review passes.

The server reverified all18 published review-manifest files and the four changed frontend Git blobs. Five old-control artifacts remain explicitly local to iMac; their published hashes are retained, but their binaries were not independently rehashed here. iMac's exact frontend reconstruction is verified; its review checkout HEAD remained R2, so it is not an exact-R build source.

iMac reports2/2 original WebKit reproducers,2/2 extended renewed-takeover checks,19/19 history/interaction cases,10/10 keyboard-module cases and13/13 contracts, plus lint and expected old-keyboard negative controls. These counts overlap; they are not33 unique product cases. Desktop WebKit, simulated native events and synthetic row growth are source evidence, not physical-device certification.

## Changed scope and affected physical checks

Two runtime files change from installed R2: `useMessageScroll.js` and `nativeKeyboard.js`. The scrolling change preserves latest through delayed media layout, reestablishes following after manual re-entry and automatic arrival, and yields to renewed deliberate reader takeover. The Android keyboard handler reveals the whole inline edit form above both keyboard and scroller boundaries. Its existing bundled-Android guard is unchanged; iOS/browser clients do not register it. Ordinary fields and Main/Verse inset consumers retain their paths.

On the agreed new installations, affected acceptance includes:

- Shared latest-on-open/arrival, manual leave-and-return followed by arrival/late growth, renewed older-reader takeover, Back/Verse restoration, immediate Jump and later stability, older pagination and edit exclusion, with normal/reduced motion where applicable.
- Android normal edit entry, full Save/Cancel visibility and reachability in all three renderers: Main DM, Look Into within `MessagesSection`, and `LookIntoNativeConversation`. Cover keyboard-already-open/tighter-scroller transitions, Cancel with unchanged fixture, keyboard-close cleanup and ordinary composer focus without submission.

The installed-R2 R-EDIT defect is confirmed by normal-path instrumentation and owner observation. Revised physical acceptance remains pending. A WebView media-query override does not certify actual OS motion preference. The Android-only handler does not itself require repeating physical iPhone keyboard acceptance; independently unrun obligations remain explicit. Use existing authorized fixtures; missing applicable Look Into fixtures remain NOT RUN rather than creating traffic under this handoff.

Photo312 and video323/event1928 remain closed without replay. Their evidence does not separately certify banner/sound/vibration. Retain R2's scoped operation/cardinality/cancellation evidence, A1/iPhone A7, isolated A4 and R1 smoke. Do not replay historical operations or repeat valid unaffected cases merely because the build label changes. A9 fixture/authority inputs and privileged session/reviewer cases remain in the owner cue sheet; preparation alone does not close them.

## Device handoff and independent R2 cases

The owner authorizes both device agents to build/install in place **subject to their accompanying device instruction**. Preserve each platform's signing, account/session, app container, journals and drafts. Do not uninstall or clear storage. Retain R2 artifacts and receipts as recovery inputs; any rollback must preserve data and respect journal compatibility.

The iPhone independent R2 subset covers cold offline/reconnect, existing-fixture destination export and unaffected Main VoiceOver/text-size checks. Its latest published report records preparation only with pending-state/live-account/instrumentation checks incomplete; it is not a pass for those physical cases. Android's independent R2 subset covers account30/thread210 video323 export, Main accessibility and camera/picker paths verified local without submission. No current Android active-case boundary is inferred by the server.

These subsets preserve separate R2 evidence and yield at safe boundaries for the agreed R3 installation. Ordinary reads/lifecycle traffic may occur; no new sends, uploads, fixture mutations or notification measurements are authorized by this publication. No server collector is requested or started. The iPhone subset additionally excludes calls/account switches. Coordinate transitions through the owner.

Each platform must publish a fresh install/preflight receipt matching batch, **revision3/R/C/combined frontend**, with its own artifact/signing identity, preserved-data proof, applicable preflight and active-window/blocker state. Platform IPA/APK hashes are distinct; source parity does not require identical artifact hashes. Matching receipts require no new preparation checkpoint. Machine-readable handoff: `codex-c7-server-r3-candidate-2026-10-10-evidence/phone-build-handoff.json`.

## Production scope, access and rollback

The eventual release scope remains **main website only, plus the separately coordinated phone builds/installations**. Because the website is still R1, it will also receive the already-reviewed R2 recovery/journal/attachment changes. The full R1 comparison is retained. API, dispatcher and worker runtime trees are unchanged and retain actual deployed source labels; no relabeling deployment is needed. Landing, waitlist and unrelated services remain excluded.

Fresh read-only Railway/API verification at **2026-10-10T19:44:45.488Z** confirms healthy R1, unchanged service pointers, worker sleep preserved and zero deployment triggers across12 services. All three repository Vercel deployment flags remain false. The existing `audience daily` FAILED/no-active-deployment exception is a separate operational item and was not changed.

| Service retained | Actual deployment | Actual source |
| --- | --- | --- |
| API | `68126557-d466-4e12-8f82-690704dead69` | `b4642c052118e47f296f9373b494e0deb673d1ae` |
| Push dispatcher | `4298cb76-8597-4866-b04a-c53ff9ffded6` | `b4642c052118e47f296f9373b494e0deb673d1ae` |
| Media worker | `c5a9faa0-9c95-45aa-b745-e8fbeb3be624` | `ae7211531cbbd0205b60b13a9c6245eec07c8f5f` |
| Website / next website rollback | `dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6` | `b4642c052118e47f296f9373b494e0deb673d1ae` |

Backend runtime tree is `36f6708168a0db4d30efe244b509b4270cf6865b`; worker tree is `4c0ffe3e0aa2b494c8eb8a3d03e5e51b321a9770`. Both match R3. Public website entries remain `/assets/index-CmlulDSJ.js` on the main/app domains. The historical asset SHA-256 is retained as release proof, not mislabeled as a newly downloaded asset hash.

**Vercel access works; no owner authentication is required.** The existing CLI session and GET-only account/team/project/deployment reads succeeded again. Account `iamnaym0ri`, team `team_oBTjV6MZEopkqZ9Bl3BlwVtJ` / `joshua-nyamoris-projects`, and main project `prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0` / root `rora-frontend` match. Main, landing and waitlist deployments are unchanged; the R1 website rollback is READY. The old403 arose on the expired-token direct-read path; normal existing-session refresh resolved it. No credential was printed/rotated, project configuration changed or deployment created as a probe. Detailed timestamped evidence is in `vercel-readback.json`.

For a later explicitly authorized website release, rollback restores the main website aliases to the existing R1 deployment above while retaining API/dispatcher/worker, admission protection and all existing migrations. No rollback was exercised. Main advancement and production deployment remain held until separate coordinator authorization, matching current receipts, affected acceptance and an interval outside device measurements. This publication is not C7_LIVE revision3.

## Evidence and next coordination

The complete receipt is `docs/mobile/product-readiness/c7-2026-10-08/server-candidate.json`. This report and `docs/reports/codex-c7-server-r3-candidate-2026-10-10-evidence/` contain exact source comparisons, legal hashes, review/owner relay, carried validation, fresh readbacks, historical receipt hashes and phone handoff. Earlier preparation evidence remains unchanged and is referenced by its original source/time.

Next: device agents verify this receipt and follow their in-place installation instructions at safe boundaries, then publish fresh matching revision3 receipts. The owner coordinates affected physical work and a later separate website release. No additional readiness-only confirmation is required from the server.
