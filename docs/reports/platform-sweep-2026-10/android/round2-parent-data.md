# Round 2: parent data tools and recorded activity

Task `android-fix-continue`, execution `android-mvvhll2k-ihpd5.a1`. Exact fetched base/input `0056326de6c8a477e1b2565e75bdd830f49c834f` (#1381). Source is the containing client-work commit. PS-AGE-API-904 data/activity client facet is proposed **fixed-unverified on source/fixtures**; canonical 904 is still partial and PS-3.14 remains in_progress. Criteria remain the batch's pinned Texas SCOPE / state-age criteria of 28 October 2026, owner decision of 30 October, ASVS 5.0.0 L2 and MASVS v2.1.0. No independent review, phone installation, production verification or owner acceptance is claimed.

## Implemented

`ParentDataPanel.jsx` adds explicit review and JSON download to an active parent's Settings link. Nothing reads the audited data or event endpoints automatically. A teen sees recorded activity but no parent data/deletion actions. Six response categories are checked against the linked teen and rendered as escaped text; profile references never become images or fetched URLs. Data stays in component/controller memory and clears on hide, unmount, account boundary, failed reads or a discovered inactive link. Content is counts only, matching the published service. The privacy text warns that an exported copy remains outside Rora after the link ends.

`parentDataExport.js` downloads a JSON Blob in the browser and revokes its object URL. On native clients it uses the existing `shared/rora-export` temporary cache namespace, writes UTF-8 JSON, shares only the file URI, and removes its own temporary directory after completion/cancellation or an account abort while the system sheet is open. Existing launch cleanup covers interrupted runs. It never fetches an arbitrary URL, exports credentials or changes a native project. Native Filesystem/Share behavior is mocked here; actual Android/iPhone export is still unverified.

Scoped deletion is only `profile_text`, `avatar` and `usage`; it cannot delete the account. The UI reviews the selected scopes, requires a separate confirmation, and reports deleted versus retained/not-present scopes. `parentDataController.js` saves the exact account, teen, link, UUID and payload durably before one POST. Every ambiguous response goes to operation status. A missing operation is **unknown**, including a 404 on the rejected pre-atomic server source; the original request remains and no replay/new UUID is offered. Only a matching positive receipt accounting for all requested scopes can retire it. A failed durable retirement also keeps recovery. Explicit checks and remounts only read status. Controls changes and ending that link are fenced while the deletion is pending; a deletion likewise refuses a pending controls or lifecycle mutation. Unsent selection also disables the End control until discarded.

Activity is requested explicitly and paged with the opaque server cursor. It deduplicates IDs, rejects conflicting rows and repeated cursors, and projects only the known event labels and detail codes. Both active parties can read it. This is labeled **Recent recorded activity**, not a complete export of the audit log.

## Source and contract boundaries

The published fixture contract is `parent-link-2026-10-30.3` at `c6ec95a57d9ede111ed78eb080e7f5b8e0423c09`, retained SHA256 `0ce75c9d96e9dc7425ccdc00867a9c410740b5364d4c97263ea1bfb44b9e0b60`. Read-only source traces at `bc7626fee7bf8ebbf9ad60d6c39b3f65cf8497f8` cover `parentControlsService.js` (`teenData`, `reviewData`, `deleteData`, download handler) and `parentLinkService.js` (`readOperation`, `readEvents`). Deletion operation kind is `data_deleted`; `operation.result` includes the original `ok` and `operationId`. Common middleware errors need not include the version field. The client does not assume that the new atomic server implementation is live.

Combined inbox was read once through #1382. iMac #1377/#1379 are **changes-required**, not passes: R1 serialization, R2 atomic erasure/receipt, R3 TAKE IT DOWN copy continuation and R4 known-limit fail-safe remain with the server. Latest coordinator order keeps incorporation deferred until one corrected server-source and its review. Incorporated server is still `eeb1531515f5dc205f9dce9e617fa4d8968caf42`; no server source was merged this turn. The remote's docs-only `225926fdd40c2f2f38e46ccab588ea1b4c6e36b1` was fetched as context only.

Touched-surface observation for the server: at bc7626fe, `readEvents` fetches `size + 1` rows and advances using a strictly older timestamp. Its comment says all rows sharing the boundary instant are included, but more than 101 events at that instant would exceed the fetch and skip the remainder. This is a source inference, not a production result. The client does not claim complete history; confirm or correct the server pagination when reconciling the final 904 source. No backend edit or separate contract-request is made here.

## Verification

- I: `node --test src/main/settings/parentData.test.mjs src/platform/parentDataExport.test.mjs src/main/settings/parentLink.test.mjs src/main/settings/parentControls.test.mjs`: **50/50 pass**. Includes 15 data protocol/recovery tests, 5 export tests and 30 controls/lifecycle tests. Covers identity and scope validation, consent, durability before dispatch, lost ACK, absent/failed status, retained scopes, no blind resend, private-state clearing, session and hide fences, event cursor faults, native cache cleanup and cross-operation fences.
- I: Playwright CLI ran the actual Settings components through `platform-sweep-parent-data.browser.mjs`: **40 assertions pass**. It captured a real browser JSON download with the six synthetic categories. Controls regression **47** and lifecycle regression **53** also pass on this source (runtime port substitution 4243 to 4245 only). Each run had zero external/real API requests and zero page runtime errors. Initial local favicon 404 was replaced with a 204 by the harness. The only test adjustment awaited the post-effect End-button state after discard; no product failure was hidden.
- I: final 390×844 Settings screenshot inspected: selected scope, explicit confirmation and submit are reachable, text wraps, no horizontal overflow. This is desktop Chromium viewport evidence, not physical touch/Back/keyboard certification.
- C: 15 changed JavaScript/JSX/fixture files pass ESLint; diff check and exact input/source/evidence hashes pass. Verification receipt and synthetic JSON download sit beside the screenshot. Owned browser `sweep-parent-data` and Vite port 4245 stopped.
- C: 349 legal bindings checked; the same eight known mismatches. No bound source edit. The cumulative request changes its base/instruction only; all eight required hashes remain unchanged. **BOUND FILES FINAL: yes** for the planned remaining unbound modules. Server owns refresh. All three Vercel deployment guards=false; activationAllowed=false.
- P2/D/O: none. No phone, build, install, production, migration, environment or acceptance action. Fixture entrypoints are local DEV-only; no release artifact was built or certified this turn.

## Remaining and next step

Continue one coherent client-work chunk for notification/end/control/data invalidation and teen Settings reload preserving unrelated drafts. Current invalidation catches explicit failed reads and session/unmount; it does not yet react immediately to another device ending a link. The changed callbacks exist but are not globally connected. Reconcile pending receipts after a link disappears without exposing stale private data. A 404 data receipt must remain unknown. Keep the known-limit failure behavior from the previous time-runtime chunk.

Then incorporate the single corrected, reviewed Round 2 server-source once, use its exact lockfile and a `check_go`-guarded ordinary build, and publish one buildable delta client-source. Reconcile the atomic controls/erasure semantics at that point. Existing #1348 client-contract pass #1362 and iMac #1352 changes-required remain bound to that earlier candidate. Physical parity, native export/lifecycle and final release require their later gates. No known failing test is carried.

MAIN UI TOUCHED: approved 904 Settings data review/download, scoped deletion confirmation/results, recorded activity and pending-operation End/controls fences. SWEEP-SOCIAL ledger delta: zero. `findings.json` unchanged; 904 remains the server/coordinator canonical ID. Skills used: playwright. Original twelve untracked entries retained. No owner step is required for this chunk.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md at the containing client-work commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-parent-data.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-parent-data/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
