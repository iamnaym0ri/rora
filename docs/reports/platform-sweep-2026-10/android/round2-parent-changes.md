# Round 2: parent-link invalidation and settings drafts

PLATFORM-SWEEP revision 2, `android-fix-continue`, execution `android-mvvi6tjr-nsmeu.a1`. Source is this containing client-work commit on `android/platform-sweep`; exact fetched base `81f8b06bfaee3b8656ea10dce7b7f39c3d1fd8d8`, input #1383 / `ed761dcb-dd5d-4f25-b198-caad9cd68318`. The start check verified the four dispatch artifact hashes and preserved the twelve original untracked entries. No new inbox input was supplied; no board polling.

## Disposition

**PS-AGE-API-904:** notification-driven invalidation, draft-preserving Main/Verse settings reload and detached deletion-status recovery are implemented on source and isolated fixtures. The planned independent 904 client work is ready for reconciliation with the corrected server source. Canonical 904 remains fixed-unverified/partial across roles, not verified live; PS-3.14 remains in_progress. No duplicate Android finding is created. Existing PS-SAFE-API-014 presentation passes its focused regression.

The incorporated server remains `eeb1531515f5dc205f9dce9e617fa4d8968caf42`. Fixtures use parent-link-2026-10-30.3 at `c6ec95a57d9ede111ed78eb080e7f5b8e0423c09` and minor-mode-2026-10-30.1 at `8fedf215096827b3fe31c9ce4c220c582bb26534`. Neither is deployed or merged here. The iMac's #1377/#1379 on ef6d8c8a/bc7626fe are changes-required. This turn does not incorporate either source or manufacture a pass.

## Changes and boundaries

- `parentLinkChanges.js` / `parentLinkRuntime.js` provide account-and-generation-fenced invalidation hints. The inbox hook observes validated parent-link notices and publishes a content-free hint on a realtime insert. Notice payloads never supply permissions, settings values, a new relationship or permission to clear a time limit. Duplicate inbox rows are bounded and deduplicated in memory. Unknown/malformed notices are ignored.
- Parent-link, controls and data hooks subscribe to those hints. A known end notice removes that relationship from the private view immediately; older reads cannot restore it. Controls/usage clear while rereading. Data/history clear immediately without automatically invoking their audited review/download endpoints. Account changes retire listeners and pending views. Local receipts publish hints, with origin suppression to avoid feedback loops.
- Main and Verse-root settings now reread on a hint while keeping the route and draft mounted. A field changed locally relative to its previous server value stays unsaved if the fresh policy permits it. Untouched fields follow the new server response. A newly forbidden field follows the server and shows a notice. Pending/failed refresh blocks edits and saving; retry preserves the remaining draft. During a multi-section save, a notice queues a read after the current receipt and stops before the next section. Only a subsequent explicit save submits that remaining draft. Read ordering and save/session fences reject late responses. Existing request shapes and CSRF transport remain.
- Parent controls rebase only edited fields, so an untouched control cannot overwrite a newer saved value on another device. Invalidated or unavailable choices reconcile independently from unrelated daily-limit edits; no mutation is sent by refresh.
- If an active link disappears while a deletion receipt is unknown, `ParentDataRecovery` exposes only operation-status checking and support. The exact durable record supplies identifiers, never profile data or permission to read the teen's data. A missing operation stays UNKNOWN. No replay or new deletion is offered. Only a matching positive receipt retires the original request.
- The mounted time runtime rereads usage on hints and foreground return, using its existing bounded check path. A failed usage read cannot clear a known reached limit. Session reset rebinds the listener. Existing Settings/contact/legal/removal exits, already-open report/block dialogs, warm drafts, and update-required precedence carry.

MAIN UI TOUCHED: authorized 904 Main and Verse settings refresh/retry notices and draft handling; parent-control refresh; detached saved-data-request status panel; inbox invalidation and time-runtime refresh wiring. No unrelated Main redesign. No bound source file changed. **BOUND FILES FINAL: yes.**

## Verification

I — isolated source/fixture proof:

- `node --test src/main/settings/parentLinkChanges.test.mjs src/main/settings/parentLink.test.mjs src/main/settings/parentControls.test.mjs src/main/settings/parentData.test.mjs src/main/settings/settingRestrictions.test.mjs src/platform/parentTime.test.mjs`: **77/77 pass**, no skips/failures.
- Playwright CLI, actual hooks/components/pages: **40** change/invalidation assertions, **47** controls, **40** data, **53** lifecycle, **36** time-runtime/safety-dialog, and **101** minor-settings assertions (**317 total**). All six runs reported zero external and real API requests. The five parent suites additionally count runtime errors and reported zero. The minor-settings suite retains its exact historical baseline reproduction, with its reload assertion updated to prove the new draft-preserving behavior.
- Covered a notice during Main and Verse saves, late reads and old-session replies, no automatic second mutation, changed limits, failed refresh, duplicate notices, immediate private-view removal, unknown deletion after link end, and positive status-only recovery. Time checks cover failed usage after a controls notice and subscription renewal after a session boundary.
- The local serve-only fixture configuration supplied the historical minor-settings hook baseline from git. Existing scripts used only a localhost-port substitution to 4246; changed browser scripts are committed. No release build or fixture artifact was installed.
- Inspected the actual Main Settings retry screen at 390×844 and the time-limit screen. The failed-refresh explanation and retry are reachable; no horizontal overflow. This is desktop layout evidence, not phone touch certification.

C — source checks: **27-file ESLint clean**, `git diff --check`, input/source/evidence hashes, unchanged 349 bindings with the same eight known mismatches, all three deployment guards false and activationAllowed false. `legal-binding-request.json` carries the same eight required hashes with this turn's base and order. No intermediate binding refresh requested. The server owns the one final binding fold.

P2 / D / O: none. No physical phone, native build/install, production/environment/migration action or owner-acceptance claim. Native data export remains prior mock-only evidence. SWEEP-SOCIAL ledger delta zero; findings and ledger contents unchanged. Skills used: playwright. Owned `sweep-parent-changes` browser and Vite4246 stopped.

Evidence: [verification.json](evidence/round2-parent-changes/verification.json), [Settings retry](evidence/round2-parent-changes/platform-sweep-parent-changes.png), [time-limit screen](evidence/round2-parent-changes/platform-sweep-parent-time.png).

## Remaining gates

1. Server fixes R1–R4 on bc7626fe, including atomic erasure/status, serialized controls, fail-safe known time limits and copy-removal continuation, then publishes one corrected source for iMac delta review. Carry the existing source-only timestamp-pagination observation from round2-parent-data.md for reconciliation; no backend edits here.
2. Once that corrected source is consumable under the coordinator order, Android incorporates it once, reconciles the real contracts/lockfile and bindings, calls check_go before the guarded ordinary build, then publishes one buildable delta client-source. No remaining independent 904 screen chunk is being held for another implementation turn.
3. Server client review, iPhone parity and physical proofs on both phones remain required, including native export and integrated safety exemptions. The desktop fixture does not certify real store signals, parental identity, installed UI, production revocation or native share behavior. O-15/provider and store facts remain their existing owner gates.
4. No deploy, environment change, migration application or phone install before the release grant. Prior exact-source verdicts carry only for their source. No owner step is requested by this checkpoint.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-parent-changes.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-parent-changes/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
