# C7 accepted return repair — Android independent review and consolidated source

## Exact handoff

- Final client C: `b4ebb0e42bbcc9f11955b65dedf21989d805a4e6`.
- Branch: `android/c7-return-consolidated`.
- Frontend: `50eea0d0ec79f5fe6dbba73ec81bd17aa904536f`.
- Root: `53d82dbdab881c34befe40768fec6ed09c198a58`.
- Direct parent: accepted iMac repair `15059d79291afc6a5e003e063382d9356162c30a`, itself directly based on combined R6 `e2f197d765429027857ca5ad7f6e08b3dc7d7ec7`.
- Android installed baseline remains pr-17 / R6. This publication is source and review evidence, not a new installation receipt.

The complete accepted iPhone implementation is incorporated through ancestry. Its memory module and authored conversation-return tests are unchanged. R6 backend/safety lineage, server `savedSubmissionsLive.test.mjs` correction, native configuration, fullscreen/Back/portrait/anchor and native-renderer fixes remain unchanged. No cherry-pick reconstruction, API contract, authentication policy, naming-policy, migration or deployment change.

## Independent review and confirmed correction

Read Update039, Update040, current iOS installation and owner-acceptance receipts at iOS publication `85bd4435bdf76789d3f985ea15d476f4008498b8`. Installation publication `573c19a07964d0751b83d5a892c982312b6a8625` identifies the actual iPhone artifact. Android independently reviewed immediate in-memory restoration, token/account lookup, session-boundary clearing, separate summary/conversation loading, mutation handlers, failure UI, denied/deleted conversation clearing and the StrictMode anchor guard.

Accepted source correctly removes the serial summary wait. Author WebKit proof and the owner's scoped “it works” acceptance carry; neither is mislabelled Android physical acceptance. The snapshot contains server rows only; router state contains target/token/anchor metadata, not message content. No new persistent store is added. Account changes clear memory through the existing session boundary; bundled account changes also remount/drop the old account document. Those mechanisms are preserved.

**New finding: C7-LOOKINTO-RETURN-STALE-REFRESH.** The accepted thread-refresh handler compared only verse template/thread IDs. It had no request ordering or captured session generation. Two real StrictMode restore requests can finish newest403 then older200: the older success restores rows and re-enables the composer after denial. Actual callback tests also reproduced publication after a session reset and a stale result for the same thread ID under another Verse instance. These are isolated response-ownership failures, not evidence that a live backend accepted an unauthorized mutation or that another account's live messages leaked.

The actual Chromium app reproduces the newest403/older200 failure on exact accepted source. Browser feedback remains the denial while the rendered composer becomes enabled. The successor retains immediate cached paint and adds:

- Request sequence and captured session-generation checks on conversation responses; full Verse-instance identity participates in matching.
- Cleanup invalidation for unmount/StrictMode effect lifetimes, including independent summary requests.
- Newest/current responses alone update rows, feedback and loading state. Older errors cannot erase a later detour's memory.
- Poll/since loads cannot supersede an opening or return-validation request; polling resumes when it completes.
- Reopening keeps mutations gated until successful validation; 401/403/404 clears rows and keeps actions gated. Failure can be retried through the existing reopen flow.

This is a narrow extension of the accepted repair in `MessagesSection.jsx`, plus actual-handler regression tests in `lookIntoReturnRefresh.test.mjs`. It affects bundled Android, iOS and browser Look Into legacy/native previews. Main DM loading, scrolling hook, fullscreen observer, all native files and all backend files are unchanged. Existing server enforcement remains authoritative.

## Focused verification

| Check | Result | Scope |
|---|---|---|
| Existing conversation return contracts | 19 PASS | Real memory/anchor helpers and source contracts, including account/token/session isolation |
| Added actual callback/handler checks | 21 PASS | Legacy/native stale ordering, session/account changes, instance mismatch, 403/404/500, navigation, unmount, poll ownership and pre-validation send/edit/delete gating |
| Accepted-source negative callback cases | 6 expected failures / 9 passes | Source15059; exact callback executed with controlled transport/setters |
| Actual Chromium accepted-source negative | Expected failure | Two real StrictMode refreshes, newer403 then older200 re-enables rendered composer |
| Chromium successor legacy cases | 4 PASS | Successful refresh and403/404/500, instant anchor, rendered action gates, failure feedback, no message text in router/local/session storage |
| Chromium successor native work cases | 2 PASS | Reused author fixtures independently executed: delayed refresh and403 clearing; initial30 rows/anchor retained before refresh |
| Focused ESLint / diff check | PASS | Changed runtime/test and memory module |

All browser traffic was intercepted in disposable localhost fixtures; no production fault or mutation was sent. A fixture read-credit POST was intercepted and rejected locally, separately recorded from prohibited sends/edits/deletion. The send handler was directly invoked behind the disabled control to check its internal gate; it emitted no send request. Edit/delete gating is covered by actual-handler execution.

Evidence limitations: the first browser observer read a stale React fiber rather than committed DOM state; that invalid result is retained separately and excluded. Final assertions use rendered `disabled` properties. One native fixture reused a page with an outstanding route callback; a fresh browser run resolved the harness failure. No phone failure is inferred. Session/account tests exercise actual boundary and callbacks, not a fresh end-to-end live logout/account-switch. No source test is promoted to physical closure.

## Findings reconciliation and carried proof

The fetched server ledger at `fa1fe0e64e5391d87c3a844a43bd704eb98a82ed` predates the supplied iPhone physical results. `findings-reconciliation.json` provides the exact corrections for its owner:

- Android fullscreen Back and legacy Look Into return remain scoped R6 device passes.
- Update038 closes scoped iPhone portrait cold launch and persistent message309 fullscreen position loss. Retain the observed transient correction (~133ms sampled displacement, ~515ms after endfullscreen), owner-accepted transition and synthetic pre-entry limitation.
- Update038 work3452 return preserved destination/geometry; Update040 closes its reported latency on installed15059, owner-observed and untimed.
- iPhone legacy/channel and overflowing-work reader/Jump/pagination coverage remain explicit NOT_RUN. Android missing native renderer fixtures remain NOT_RUN.
- Verified name/username labels refer to the same counterpart/thread; identity ambiguity stays closed. Label precedence remains a separate unchanged UX policy finding.
- Photo312, Video323/event1928 and historical recovery/cancellation correlations remain closed; no replay. Broader deferred accessibility and separately coordinated live actions are neither passed nor waived.

## Device alignment and smallest remaining work

Additional Android guard bytes require iMac review; the previously accepted iMac implementation does not need re-authoring or a full repeat review. The final source now differs materially from the iPhone's installed15059 in shared request ownership/gating. If this successor is assembled unchanged, iPhone replacement would therefore carry a real behavioral correction, not merely a revision label. Its existing artifact must retain its original identity; compare the final combined runtime/native/config trees before the platform decides the replacement step under coordinator authority.

Server can preserve full lineage and assemble one coherent successor after the guard review. Publish exact R/C/revision/root/frontend and current control. Android's existing authorization then covers exact-R pr-18 build, fresh account30/durable-action/draft/instrumentation boundary, same-signer in-place install and artifact/loaded-asset preflight, preserving all three drafts. No intermediate APK installation.

After that preflight, Android will perform one short existing-fixture Look Into→Verse→return journey. Confirm immediate conversation/target/position return and usable composer after refresh, with no send. Unchanged fullscreen/portrait/Back proof carries. No historical micro-action checklist restart. Provide the owner one consolidated walkthrough sheet for Main, all three Verse recipes and Command Panel; website alignment requires the explicit server release cue, and live sends/calls/mutations remain separately coordinated.

No phone action is required during source review. ADB sees the authorized A16; historical zero pending actions is not reused as a fresh installation boundary. Current source-review and combined-candidate receipts are the remaining external prerequisites to installation. Production, website/main, deployment settings and installed pr-17 are unchanged.

## Documents

- Source/review receipt: `docs/mobile/product-readiness/c7-2026-10-08/android-return-repair-source.json`.
- Evidence: `docs/reports/codex-c7-android-return-review-2026-10-12-evidence/` (source identity, exact deltas, reviewed upstream receipts/reports, findings reconciliation, contracts and browser negative/positive results).
- Historical Android installation/journeys: `android-install.json`, `android-r6-journeys.json` and `docs/reports/codex-c7-android-r6-journeys-2026-10-12.md` in the guarded Android testing publication `f5efc99d6154f2255f600e1eed093e2a15d4c00d`.

## Final handoff boundary

At the publication boundary, server head `bff0745fe2254439b56267e3581fa6ea355363b7` now reconciles Updates038/039/040 exactly as above. Its current candidate is still R6; iMac publication remains85bd4435. Matching review of the new guard and the exact combined successor are genuine external dependencies. No new installation is claimed. Local browser/Vite probes are stopped, no ADB forward or phone instrumentation remains, and pr-17/data are untouched. See `handoff-boundary.json`. C and frontend/root pins remain unchanged.

