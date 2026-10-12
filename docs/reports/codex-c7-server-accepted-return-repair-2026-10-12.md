# C7 server reconciliation — accepted iPhone return repair

Recorded 2026-10-12. Documentation and source comparison only; no new candidate, runtime change, device action or production operation.

## Coordinator disposition

iPhone's installed return-latency repair and scoped owner acceptance are reconciled. Update038's completed R6 portrait, fullscreen-position and native-work return observations are also recorded; those completed cases must not be restarted. Update039 supplies the authored repair/installation evidence, and Update040 supplies the subsequent owner acceptance.

The remaining assembly input is Android's complete exact-source handoff and independent review of the accepted repair. The bounded repository check observed Android's device publication `f5efc99d6154f2255f600e1eed093e2a15d4c00d` and no newer repair/review handoff in the available Android C7 refs. iMac's current receipts explicitly retain independent Android review as pending. This is an evidence snapshot, not a claim that Android has stopped work. No polling or redundant provider/build validation was started.

R6 remains the latest published combined candidate. Android remains pr-17/R6. iPhone is separately installed on owner-authorized `15059d79`, descending directly from R6; it is neither unmodified R6 nor a published R7. Once the complete handoff and review/equivalence evidence arrive, existing authority permits final changed-scope validation and coherent successor publication without another readiness-only approval.

## Exact identities and preserved history

| Item | Identity |
| --- | --- |
| Current published combined R6 | `e2f197d765429027857ca5ad7f6e08b3dc7d7ec7` |
| R6 client C | `83cbad5a703c9b3f9600df0d21e36af24e942f06` |
| R6 combined root | `a97ac162fb932e3b850bc2cf71cd26cfadcd4589` |
| R6 combined frontend | `98fae4b653b36f9c7a0b3886e22a026306d190ba` |
| Installed iPhone repair / proposed next client | `15059d79291afc6a5e003e063382d9356162c30a` |
| Repair source branch | `ios/c7-lookinto-return-latency` |
| Repair parent | `e2f197d765429027857ca5ad7f6e08b3dc7d7ec7` |
| Repair root | `e8d21236417e4e3f6695494c8b7c1796c4084974` |
| Repair frontend | `3ad5b9bb1714bfddb62142cde41bd9bb8d059d15` |
| Initial iPhone install publication | `573c19a07964d0751b83d5a892c982312b6a8625` |
| Current iPhone receipts / Update040 publication | `85bd4435bdf76789d3f985ea15d476f4008498b8` |
| Existing R6 server reconciliation | `fa1fe0e64e5391d87c3a844a43bd704eb98a82ed` |

Initial installation publication correctly recorded the owner retry as pending. The later current install receipt changes only the physical-acceptance fields; source, artifact and installation proof are unchanged. Both versions are retained. Historical R6 receipts and earlier platform histories remain intact. The canonical iOS install receipt now represents the actual installed repair; its server candidate revision is null, with base revision 6 explicitly retained.

Android's existing installation and corrected-journey receipts are unchanged. They certify pr-17/R6 and its scoped controller-observed journeys, not this newer repair. Preserve account30, signing/session and all three drafts at any later authorized transition.

## iPhone installation and owner acceptance

The published repair installation/preflight passed, with account28, session, all three empty drafts and signing/entitlements preserved. Drafts are Main209, Main2 and Look Into work3452. The work3452 draft existed before replacement; its timestamp is consistent with earlier navigation, but its exact creation gesture was not observed. Do not force the historical two-draft count.

| Evidence | Verified published value |
| --- | --- |
| Signed Debug app zip SHA-256 | `b9ee6407440fb6c3fd77a5132fbd523f4fd4c8803a3663a257b037079ea3faa5` |
| Zip size | 16,504,277 bytes |
| Actual loaded entry | `capacitor://app.rorasocial.com/assets/index-D_K9dvec.js` |
| On-device loaded web verification | 159 files, zero mismatches, at `2026-10-12T21:06:17.653Z` |
| Web manifest SHA-256 | `7fc4c62130ee1bac75b7daa9e497916f6144c6201ea80afadde8a7320e945803` |
| Installation receipt recorded | `2026-10-12T21:07:49.107832+00:00` |
| Owner journey receipt recorded | `2026-10-12T21:14:14.519395+00:00` |

Debug/Release packaged web inventories match that platform's loaded web evidence. App/extension metadata, bundle identifiers, signer, entitlements, APNs development environment, host/origin configuration and preserved storage hashes match their own retained references. Six generated Swift-package path normalizations resolve to the same packages; no native/runtime overlay was introduced. Before-install, before-first-launch and startup records retain matching durable/working state and five storage hashes; zero pending actions is a timestamped preflight observation.

The server reconciled published metadata and evidence; it did not access the phone or extract/hash installed native executables. Development signing is not distribution acceptance. One initial web evaluator host timeout was recovered from its completed result and cleaned up; it is not silently counted as a new successful execution.

For the requested Look Into → Enter Verse → normal return retry, the owner answered **“it works , report if ur done”**. This closes the reported iPhone return-delay experience within that journey. There is no numerical tap-to-render latency or separate per-criterion geometry measurement. No new post-retry storage/park inspection was requested or performed in Update040; do not infer continuously zero pending actions from the earlier preflight.

## Completed R6 physical findings carried forward

| Finding | Current disposition and limits |
| --- | --- |
| Sideways cold launch | Scoped owner PASS with rotation lock off: “yes it does stay vertical , the fix worked”. No frame-timing measurement. Native source remains unchanged in the installed repair. |
| message309 / thread2 native fullscreen → rotate → close | Persistent-position case scoped PASS. Owner: “its all good”. Before/final video Y `245.765625`, scrollTop `6753`, zero final difference. This is not a claim of zero transient movement. |
| Actual fullscreen event sequence | Entry `20:07:15.819Z` presentation-mode change, then begin-fullscreen; inline `20:07:50.863Z`, end-fullscreen `20:07:50.894Z`. A 1770px transient was sampled at `20:07:51.276Z` and restored by `20:07:51.409Z`: approximately 133ms between those samples and 515ms after end-fullscreen. |
| Smoothness/event-order limits | Owner accepted the actual transition. Later touch/scroll and content-size changes after `20:07:55Z` prevent interpreting final geometry as uninterrupted no-input stability. The controlled pre-entry-displacement limitation remains; this actual entry-before-displacement sequence does not prove all possible initiating orders or frame-perfect smoothness. |
| Native Look Into work3452 return | Navigation, selected work identity, same four rows and geometry scoped PASS. Short non-overflowing list; no older-reader, pagination, Jump or takeover certification. The responsiveness defect found here was subsequently repaired and owner-accepted on `15059d79`. |
| Other renderers | iPhone legacy DM/channel retries remain NOT_RUN. Android's existing legacy-renderer proof does not become native-work/channel proof. |
| R6 cleanup | Durable journal at `20:45:47.010Z`: three empty drafts, zero actions, matching working/durable state; trace removed. Owner restored original rotation lock ON and parked on conversation list, with retained snapshot at `20:46:40.052Z`. This cleanup precedes the separately recorded repair installation and owner retry. |

The findings ledger retains historical failed probes and authored/source-review stages with their original limits. Current scoped physical dispositions supersede older pending labels only where evidence supports it. The fixture naming ambiguity remains closed: `missMakim4` and `iamnaym0ri` identify the same counterpart/thread. Different label precedence remains a separate UX-policy finding; no identity or naming-policy change was made.

## Repair and prepared integration comparison

The authored diagnosis is a serial summary-then-conversation reload on return. The repair restores an immediate in-memory snapshot keyed to account/session/route token and revalidates summary and conversation independently. It retains mutation gating until validation, failure feedback, denied/deleted-conversation clearing and the StrictMode anchor guard. Message contents are not newly persisted or placed in router history; pending/failed sends are not accepted as cached server rows.

The exact source commit changes only:

- `rora-frontend/src/main/messages/MessagesSection.jsx` — runtime.
- `rora-frontend/src/main/messages/lib/conversationMemory.js` — runtime.
- `rora-frontend/src/main/contracts/conversationReturn.test.mjs` — focused contract coverage.

The prepared comparison applied those exact three blobs to a disposable Git index based on server documentation HEAD `fa1fe0e64e5391d87c3a844a43bd704eb98a82ed`. Its frontend equals repair C exactly: `3ad5b9bb1714bfddb62142cde41bd9bb8d059d15`. The only top-level difference from C is retained server documentation. That comparison's root is `3f66ac853d53b39439388cc554f2849d84fd55cb`; it is **unpublished preparation, not a candidate or build handoff**, and will change with final documentation/integration.

Backend, worker, shared, admin, workflow/guard and both native-project trees remain equal to R6. F-MW2, the exhausted-retry correction, legal bindings, signing/entitlements/APNs/origins, portrait settings and Fable exclusion are preserved. The `savedSubmissionsLive.test.mjs` correction already exists in repair C, blob `f146897039067e6922b3f70bd3dd3a6c90968a70`; it must not be reapplied or dropped. No implementation files in the server worktree were edited.

If Android's final handoff retains these application/native/configuration bytes, replacing the accepted iPhone artifact is not materially necessary. Final candidate equality still needs verification after the handoff. Keep the iPhone artifact's actual source/build identity and publish an equivalence disposition instead of relabelling it.

## Validation provenance and remaining source gate

Fresh server work comprises record reconciliation, exact Git/blob/tree comparisons and documentation consistency checks. The evidence receipt records 55 successful reconciliation assertions and 23 fetched files matched to their published Git blob identities. These are not new phone or runtime tests. All current JSON records parse, all63 existing history files are unchanged, and authored-document whitespace checks pass. The exact raw patch snapshot retains11 single-space blank context lines flagged by the full whitespace check; preserving those published bytes is intentional.

Carried iMac author evidence: 26 focused contracts, four final WebKit cases and the old-source delayed-summary negative control. Old-source failure and the initial incomplete evaluator attempt remain recorded. Existing network observations include summary durations around 1737–2633ms; they are not a numeric post-repair owner latency benchmark. No repeated baseline/browser suites, build, provider diagnosis or live measurement ran in this server preparation.

Android's independent review must supply the complete final source identity and cover concrete isolation/failure risks: account/session changes, stale refresh after navigation, denied/deleted conversation clearing, failed refresh, and attempted mutation before validation. It must confirm cache boundaries and authorization gating without a competing implementation. Additional Android runtime changes need matching iMac review; unchanged accepted bytes need equivalence confirmation rather than a repeated full review or owner replay. Authored iMac checks cannot substitute for that independent review.

After this gate, finish bounded, serial changed-scope integration/build/bundle verification, carry applicable proof by exact equivalence and publish one combined successor with exact R/C/revision/root/frontend, supersession and device handoff. No intermediate candidate was created.

## Device alignment and website release

After the ready successor receipt is published, Android may perform the already-authorized exact-R build, fresh safe-boundary inspection, in-place installation/preflight and one relevant return journey, preserving account30, signer/session and all three drafts. Current R6 receipts do not certify the repair. iPhone replacement depends on final application/native/configuration comparison; no accepted journey replay or reinstall solely for a revision label.

The next production scope remains the **main website only** on the prepared runtime comparison. The exact releasable website artifact cannot yet be finalized: final reviewed Android handoff → complete combined source → website build/asset manifest are still required. The installed iPhone Debug bundle is not the website artifact. `server-website-alignment.json` explicitly leaves the final R and bundle manifest null rather than presenting the preparation tree or documentation tip as a release source.

An explicit coordinator release cue/window remains required for main advancement and deployment, followed by scoped final currency, guard and rollback checks. This reconciliation grants no release. Existing source/runtime comparisons retain the following production records without a fresh provider read:

| Target | Actual retained source/deployment |
| --- | --- |
| Main website / rollback | R1 `b4642c052118e47f296f9373b494e0deb673d1ae`; `dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6`, prior verification `2026-10-10T19:44:29.544Z` |
| API | R1; `68126557-d466-4e12-8f82-690704dead69` |
| Push dispatcher | R1; `4298cb76-8597-4866-b04a-c53ff9ffded6` |
| Media worker | `ae7211531cbbd0205b60b13a9c6245eec07c8f5f`; `c5a9faa0-9c95-45aa-b745-e8fbeb3be624` |

Unchanged API/dispatcher/worker require no deployment for commit-label alignment. No landing, waitlist, admin, configuration, credentials, migrations or APNs changes are involved. Vercel access diagnosis remains closed; no repeat provider query or deployment probe was made. Automatic deployments remain held disabled.

## Published records and boundaries

Current control/device/acceptance/preparation records, the single findings ledger and compact journey map reflect the accepted iPhone repair and the remaining Android alignment gate. The previous eight central records are archived before replacement; older history is byte-preserved. Exact original/current iPhone receipts, source patch, artifact/state evidence and comparison/reconciliation records are in the adjacent evidence directory.

Source and record comparisons do not certify overall beta acceptance. Broader accessibility, missing renderer fixtures, coordinated arrivals/recovery/calls/live mutations and assigned server A4/A8/A9/account/session obligations remain within their previously recorded scope. The recovery/arrival plan is inactive. No watcher, SERVER_WATCH_READY, send, replay, moderation action or account change occurred. Photo312/event1917, Video323/event1928 and all closed correlations are preserved; never replay `0947aa67` or `20dcb1ce`.

The old scripted owner checklist remains stopped. Finish the coherent repair alignment and explicitly coordinate website alignment before cross-surface owner walkthroughs across Main, all three Verse recipes and Command Panel.

Evidence: `docs/reports/codex-c7-server-accepted-return-repair-2026-10-12-evidence/`.

Current authority: `docs/mobile/product-readiness/c7-2026-10-08/coordinator-return-repair-consolidation.json`.

Current candidate: `docs/mobile/product-readiness/c7-2026-10-08/server-candidate.json` (R6 unchanged; this documentation is not build source).
