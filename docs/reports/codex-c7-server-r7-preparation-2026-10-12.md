# C7 consolidated return repair — server validation and website artifact

## Outcome

Android's complete source and independent review are received and verified. The missing-input status in `bff0745fe2254439b56267e3581fa6ea355363b7` is superseded. Exact client `b4ebb0e42bbcc9f11955b65dedf21989d805a4e6` is integrated in an isolated preparation checkout; focused integration, website and mobile bundle validation pass.

**The remaining publication gate is matching iMac PASS for the added stale-refresh guard.** The bounded review lookup still found iOS publication `85bd4435bdf76789d3f985ea15d476f4008498b8` (Update040), with no review receipt for b4ebb0e4. Older R6 review and Android's authored guard proof do not satisfy that gate. No source defect was found by the executed server checks. This report is completed preparation, not another approval request, an intermediate candidate or a device handoff.

R6 remains the published candidate. Android remains pr-17/R6, and iPhone remains the separately accepted15059 repair. Neither installed artifact is relabelled. Once matching review arrives, existing authority permits coherent successor publication directly, binding the reusable validation and artifact evidence to the final source after confirming equivalence.

## Exact source and integration

| Item | Pin |
| --- | --- |
| Complete Android C | `b4ebb0e42bbcc9f11955b65dedf21989d805a4e6` |
| Source branch | `android/c7-return-consolidated` |
| Android documentation publication | `f8c0fe2b70ed37b9e0bc879a55cdb501b1e5f8ff` |
| C frontend | `50eea0d0ec79f5fe6dbba73ec81bd17aa904536f` |
| C root | `53d82dbdab881c34befe40768fec6ed09c198a58` |
| Parent / installed iPhone source | `15059d79291afc6a5e003e063382d9356162c30a` |
| Combined R6 ancestor | `e2f197d765429027857ca5ad7f6e08b3dc7d7ec7` |
| Tested preparation root | `cd28b60dfd1c969f797eb6f950ecee1fc8afee51` |
| Tested combined frontend | `50eea0d0ec79f5fe6dbba73ec81bd17aa904536f` |
| Prepared checkout | `/home/iamnaym0ri/projects/rora-c7-r7` |
| Published successor R / revision | None; intended next revision7 awaits matching review |

The tested preparation applies the published complete four-file delta from R6 onto server documentation base `bff0745`. Complete root comparison with exact C differs only in `docs`. There is **no frontend difference from C**, including tests. The existing server `savedSubmissionsLive.test.mjs` correction is already present once, blob `f146897039067e6922b3f70bd3dd3a6c90968a70`.

Changed from R6: `MessagesSection.jsx`, `conversationMemory.js`, `conversationReturn.test.mjs` and new `lookIntoReturnRefresh.test.mjs`. Changed from installed iPhone15059: only `MessagesSection.jsx` and the new test. The original memory module and its accepted return contracts remain unchanged from15059.

Backend, worker, shared/legal, admin, workflow guards and both native trees match R6. F-MW2, cbac8e1b, fullscreen/Back/portrait/anchor/native-renderer protections, identifiers, signing, entitlements, APNs environment, origins and Fable exclusion are preserved. No backend/native/configuration implementation was replaced from an older client branch. Source comparison and all13,059 tracked checkout files were verified, with no omissions; the sole checkout-byte normalization was repository-prescribed CRLF for `gradlew.bat`.

The preparation root is not a phone build source or a frozen candidate. Final combined root may differ through retained documentation; prepared results may carry only after final runtime/configuration equivalence is verified. No source commit was published before the review gate.

## Repair review provenance and finding

Android independently reviewed iMac's accepted immediate in-memory return repair and retained its account/session/route-token isolation, independent summary/conversation refresh, mutation gates, failure feedback, denied/deleted clearing and StrictMode anchor guard. Original author checks and iPhone owner acceptance remain distinct from that independent review.

The added finding is `C7-LOOKINTO-RETURN-STALE-REFRESH`: on source15059, two controlled StrictMode refreshes can finish newer403 then older200, restoring rows and enabling the composer despite the denial. Actual callback fixtures also reproduced stale responses across session generation and Verse-instance identity. This is an isolated client response-ownership failure, not evidence that the live backend accepted an unauthorized mutation or leaked another account's live messages.

Android's correction adds request ordering, captured session generation, full Verse-instance matching, unmount/StrictMode cleanup retirement, independent summary ownership, poll-versus-opening ownership and current-response-only state updates. Reopening remains gated until validation; denied/deleted responses clear rows and retain feedback/gates. Immediate cached return is preserved without placing message contents in router history or new persistent storage.

iMac's remaining review covers this added Android guard, including independent reproduction of newer-denial/older-success before/after behavior. Its authored original repair and Android's independent original-repair review are not substitutes for that additional-delta review. Race/denial verification stays in isolated fixtures; no production failures are manufactured.

## Executed validation and carried evidence

| Check | Result | Provenance / limit |
| --- | --- | --- |
| Focused return integration contracts | 40 PASS,0 FAIL | Fresh server execution on prepared exact-C frontend; conversationReturn19 plus actual callback/handler21 |
| Focused ESLint | PASS | Four affected runtime/test files |
| Legal source integrity | 306 bindings,0 mismatches | Activation remains false; no policy selection/publication change |
| Website build and exposure guard | PASS | Serial Vite production build; approximately14.58s; no private environment loaded |
| Mobile bundle, stock start screen and exposure guard | PASS | Serial native-trial bundle; approximately14.18s; no native artifact compilation or phone operation |
| Viewport separation | PASS | Scalable website; reviewed fixed-zoom policy only in mobile bundle |
| Complete checkout/tree/guards | PASS | 13,059 tracked files; exact C frontend; native/backend/legal/guard preservation |
| Android original-repair independent review | COMPLETE | Published review at f8c0fe2b, not a new server execution |
| Android guard fixtures | Carried40 contracts and6 Chromium passes | Controlled actual-handler/app fixtures; authored guard proof |
| Negative source15059 cases | Preserved expected failure | Callback6 expected failures/9 passes, and actual browser newer403/older200 failure |
| Matching iMac guard review | PENDING | No review for b4ebb0e4 observed in the published iOS branch at the bounded lookup |

One bounded host assessment found about3907MiB available memory, low load and828GiB free disk. Builds were serial with two CPU affinity slots,3072MiB Node heap and timeouts. Existing Vite chunk-size warnings remain; both builds exited0. Unchanged backend/command-panel prebuild and savedSubmissions integration proof carry from accepted R6 by source equivalence rather than running baseline suites again. No duplicate browser suite or provider diagnosis was performed.

Android's initial invalid React-fiber observation and reused-page native-route fixture attempt remain excluded as described in its report; final positive evidence uses rendered state and isolated fresh fixtures. A read-credit POST in the browser fixture was locally intercepted/rejected; it is not production traffic. Controlled callbacks do not certify a full live logout/account-switch journey. Source tests do not become physical acceptance.

## Prepared exact website artifact

The actual website bundle is retained at `/home/iamnaym0ri/projects/rora-c7-r7/rora-frontend/dist`. It is built from the exact prepared runtime/frontend above using the recorded public API/site origins, with no credential or private environment file loaded.

| Artifact property | Value |
| --- | --- |
| Files / total bytes | 170 /132,111,615 |
| Website entry | `/assets/index-EgzP8sAw.js` |
| Entry SHA-256 | `7f8860fa3c22665fbf7d86831cc576337f73b104788ff553b06bf6aee8c993e6` |
| Manifest SHA-256 | `1e10b6cc1e3f851ffe53053a89a0345e3882560a3963b532ca4f7ee5c168ef51` |
| Full manifest | `docs/reports/codex-c7-server-r7-preparation-2026-10-12-evidence/dist-manifest.json` |
| Artifact/control receipt | `docs/mobile/product-readiness/c7-2026-10-08/server-website-artifact.json` |

The manifest is exact for this build; final combined-R binding is intentionally null until review and publication. This distinction prevents a client SHA, preparation tree or documentation tip from becoming the phone/release source. The mobile validation bundle has157 files/21,409,074 bytes and its own separate manifest; neither manifest is a platform installation receipt.

Future production scope remains **main website only**. API/dispatcher runtime tree `36f6708168a0db4d30efe244b509b4270cf6865b` and worker tree `4c0ffe3e0aa2b494c8eb8a3d03e5e51b321a9770` are unchanged. Their actual deployments remain API `68126557-d466-4e12-8f82-690704dead69`, dispatcher `4298cb76-8597-4866-b04a-c53ff9ffded6`, worker `c5a9faa0-9c95-45aa-b745-e8fbeb3be624`; labels alone do not require deployment. Website rollback remains R1 `b4642c052118e47f296f9373b494e0deb673d1ae` / `dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6`, carried from the previously verified preparation record without a new provider query.

Remaining release prerequisites: matching exact-source iMac review; final combined source/control publication and artifact-equivalence binding; platform alignment/results reported to the coordinator; explicit website release cue/window followed by scoped final currency/guard/rollback checks. No website deployment or main advancement is authorized by this preparation.

## Current devices and conditional transition

The shared guard materially differs from installed iPhone15059, so the coordinator's updated authority covers **both** exact combined successor replacements after the ready receipt. This supersedes the earlier possibility of retaining the iPhone artifact through mere source equivalence. Current Android pr-17/R6 and iPhone15059 remain unchanged until each platform completes its own transition; their original artifact identities and all historical receipts are preserved.

Host builds may run in parallel after readiness. Owner/device actions must not overlap. At each actual replacement boundary obtain fresh reliable account, durable pending-action, draft and instrumentation state; preserve signing/accounts/sessions and all legitimate drafts, currently three on each phone. Install in place without uninstall/data clearing. Each platform publishes its own artifact/install/preflight and one brief relevant return result. Device hashes are compared with that platform's own artifact; Android and iOS bundle hashes need not equal one another.

Carry completed Android fullscreen/Back/legacy return and iPhone Update038 portrait/fullscreen/native-work observations, plus Update040 latency owner acceptance. Retain the sampled fullscreen transient and pre-entry limitation. No unaffected owner replay, historical micro-action checklist or unsolicited walkthrough questionnaire is needed.

## Records and boundaries

Current preparation/control/authority, website alignment, findings ledger and journey map now identify Android handoff as received and iMac guard review as the sole outstanding source gate. Previous central records are archived before this update. Canonical Android/iPhone installation receipts and `server-live.json` remain byte-unchanged.

No live sends, calls, Edit Save, shared-fixture mutation, recovery fault, phone action, collector or SERVER_WATCH_READY occurred. Automatic deployments remain disabled; main and production are held. Photo312/event1917, Video323/event1928 and closed correlations remain preserved; never replay `0947aa67` or `20dcb1ce`. Missing/deferred renderer, accessibility and assigned server A4/A8/A9/account/session scopes retain their existing limits and owners.

Evidence: `docs/reports/codex-c7-server-r7-preparation-2026-10-12-evidence/`.

Prepared successor is not ready until the matching review. No additional readiness-only approval is required once that evidence is supplied.
