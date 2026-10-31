# Round 2: parent controls and time-use client (904)

Execution android-mvvgflqd-z3z9k.a1, PLATFORM-SWEEP revision 2. Source is the containing client-work commit; exact base/input #1366 is dcef355086aa84f4c830f3c55e61d3a92f11d4a2. Source and isolated fixture evidence only. No deployed-contract, phone or complete-904 claim.

## Result

The PS-AGE-API-904 controls/time-use client facet is implemented with fixtures; proposed fixed-unverified for this facet. Canonical 904 remains open, and PS-3.14 remains in_progress. Criteria: owner decision 30 October 2026, parent-link-2026-10-30.3, ASVS 5.0.0 L2, MASVS v2.1.0 and applicable WCAG 2.2 AA checks. No new finding, no findings.json change, no social-ledger change.

An active parent link now opens eleven controls from the server's allowed choices, including owner-approved loosening. The parent sees effective values, parent values, minor defaults and restoration rules. Removing a parent value is distinct from false; it does not promise restoration of an older setting. Daily limits accept none or 15-1440 minutes in 15-minute steps. Purchases remain unavailable, and other non-editable protections are shown as read-only. The teen sees the same controls without save actions. Each save needs a changed draft, review, explicit confirmation and the current revision.

Time use shows the last seven calendar days requested from the server, unknown versus recorded zero, incomplete coverage, timezone fallback and today's server limit status. Failed usage reads show no estimate while valid controls remain usable. Inaccessible or failed controls reads clear the visible controls/time snapshot. Unsent choices survive a failed refresh and subsequent successful retry. Ending a link is fenced while its controls draft or save is unresolved; the lifecycle controller also checks durable pending controls before dispatching end.

## Recovery and exact source facts

Before editing, traced parentControlsService.js, parentLinkService.js, parentTimeLimit.js and migration 13 at exact c6ec95a57d9ede111ed78eb080e7f5b8e0423c09. These files were read only, not incorporated or changed. The published .3 contract hash remains 0ce75c9d96e9dc7425ccdc00867a9c410740b5364d4c97263ea1bfb44b9e0b60 (previous evidence/round2-parent-link/parent-link-contract.json).

The implementation's controls response is a flat path map. The operation status returns raw event kind controls_changed and a SQL controls row; it does not normalize this kind to controls. The client validates the exact operation ID, link, teen, revision and submitted values. PUT responses are shaped, have no role field, and carry the operation ID. The client uses separate typed readers for these two responses.

Crucially, the server records controls before applying them to the settings document. A 503 can therefore leave a recorded operation whose settings application did not finish. A successful operation lookup alone is never shown as saved. Recovery checks status and current controls, keeps the exact durable request, and requires an explicit same-ID/same-payload PUT to finish application. This rechecks status first. There is no automatic mutation on remount. A successful PUT is followed by fresh reads so historical receipts cannot replace current state. Known revision conflict keeps the draft for another explicit review with a fresh operation ID; unknown outcomes retain their original request. Invalid status, durability failure, concurrent lifecycle operation and account/session changes fail closed. Reads are abortable and late results cannot cross account boundaries. Recovery persists only the pending request, never child data exports or usage snapshots.

This source discrepancy is documented for server incorporation, not a new contract request. Existing source replay only applies a recorded row if its revision is still current. The client always rereads current controls after a successful answer and does not overwrite them with historical receipt values. Server review/integration must confirm these exact semantics in the consumable Round 2 source.

## Files and verification

New product modules: main/settings/parentControls.js (typed contract and receipt validation); parentControlsController.js (durable recovery and reads); hooks/useParentControls.js (account/session fence); components/ParentControlsPanel.jsx (controls, review and usage). Existing SettingsParentLink.jsx mounts the panel and fences end; parentLinkController.js rejects end while the relevant controls request is pending. No bound product file changed this turn.

- I: node --test src/main/settings/parentControls.test.mjs src/main/settings/parentLink.test.mjs: 28 pass, 0 fail (14 controls, 14 lifecycle). Covers roles/types, exact payload, revision, recorded-before-application recovery, explicit retry, persistence failure, session change, read failures, draft retention, unknown usage and lifecycle exclusion.
- I: Playwright CLI actual component/hook/SettingsPage controls suite: 47 assertions pass. Existing lifecycle suite: 53 pass. Both have 0 external requests, 0 real API requests and 0 runtime page errors. The 390px Settings confirmation is reachable with no horizontal overflow. Screenshot inspected. This is Chromium fixture evidence, not physical A16/iPhone proof.
- C: focused ESLint on ten changed product/test/fixture files: exit 0, no errors/warnings. git diff --check passes. npm wrapper notices are retained in lint.txt. The first lifecycle CLI invocation exceeded Windows command-line length before execution; calling the same installed CLI entry directly succeeded. An initial favicon404 was outside the routed test runs. No product runtime error remains.
- C: a final review found unsent choices could be lost after a failed read. The controller now preserves only draft intent while hiding failed-read authority; the additional protocol and browser checks pass. The previous 43-check controls run is superseded by the final 47-check run.
- C: evidence/round2-parent-controls/verification.json verifies supplied input hashes, exact source, eight cumulative binding hashes, all three deployment guards, activationAllowed=false, territory, unchanged findings/ledger and original twelve untracked entries.
- C: serve-only Vite fixture is DEV/127.0.0.1 gated, rejects build mode and intercepts APIs. Owned Vite4243 and browser sweep-parent-controls stopped. No build attempted, so no release-artifact absence certification.

## Bindings, review state and remaining work

BOUND FILES FINAL: yes, for the currently planned client work. The latest cumulative legal-binding-request.json has the same eight required hashes as #1366: original six from #1348 plus SettingsPage.jsx and MainShell.jsx. All 349 bindings checked; exactly eight local mismatches remain. Existing Settings seams are in place; remaining data/events controls stay in unbound components, and runtime/invalidation can use unbound App.jsx and hooks. Server must fold this latest request immediately BEFORE publishing Round 2 server-source. No separate intermediate refresh request. Any contract-required bound edits during incorporation must be listed in the delta candidate.

Incorporated server remains eeb1531515f5dc205f9dce9e617fa4d8968caf42 (held-text .6, iMac #1311). Parent .3 and minor-mode .1 remain fixtures. The original six hashes are present in server e331b26c. Client-contract pass #1362 applies only to #1348/7f1d6b11; iMac #1352 still needs a buildable delta. No new client-source until reviewed Round 2 incorporation, exact lockfile and guarded ordinary build. No independent review of this new delta is claimed.

Next coherent work: global foreground heartbeat and 423 parent_time_limit_reached screen with permitted exits; explicit data review/download/deletion-request tools and event history; notification/end/control invalidation across screens with draft-preserving teen Settings reload. The new usage panel alone does not measure time; no complete time-enforcement claim. Data exports need explicit audited reads and must not be persisted; deletion remains parent-authorized scoped data actions, never phone account deletion. Final contract/parity review, both-phone proof, O-15 Apple end-to-end, Round3 store records and final release remain. No owner step for this chunk.

MAIN UI TOUCHED: owner-authorized 904 Parent links controls, daily-limit selection, confirmation/recovery, read-only teen view, time-use display and end-link draft/pending fences. Existing Settings styling reused; no general redesign.

SWEEP-SOCIAL delta: zero. P2/D/O: none. No phone access, build, install, production mutation, environment change, deploy or owner acceptance. Historical A16 account30/drafts/APK evidence carries only as historical #1363, not current availability. Skills used: playwright. No subagents.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing client-work commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-parent-controls.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-parent-controls/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
