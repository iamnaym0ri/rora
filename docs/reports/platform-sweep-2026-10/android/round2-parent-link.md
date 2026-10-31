# Round 2: parent-link lifecycle client (904)

Execution android-mvvfqmc0-71s8g.a1, PLATFORM-SWEEP revision 2. Source: containing client-work commit; base/input #1363 is 205fe73832a4ac7b53de43302dd46e59bc8e299c. Source and isolated fixture proof only. This is an intermediate chunk, not a release candidate or a deployed contract.

## Result and scope

PS-AGE-API-904 lifecycle client facet is implemented on source with fixtures; propose fixed-unverified for this facet only. The canonical finding remains open for the rest of the parent tools and live proof. PS-3.14 remains in_progress. No new finding, no whole-finding closure, no changes to findings.json or the social ledger. Criteria: owner decision 30 October 2026 (mutual-consent adult-account link), parent-link-2026-10-30.3, ASVS 5.0.0 L2, MASVS v2.1.0 and WCAG 2.2 AA for applicable UI checks.

The Settings rail and /settings?section=parentLink open a parent-link section. Teen eligibility comes from the server. Region fallback is sent to the server for a read before inviting; it does not locally grant eligibility. Invitations use an exact typed username with no account search or enrichment. The teen reviews permissions and explicitly confirms; a parent separately confirms acceptance. Either party can close an invitation as allowed by role or end an active link. Capacity, unavailable account/state, expiry and changed-link outcomes are represented without claiming a refusal undoes a prior action. The parent identity is not enriched before consent. Ended, denied or failed-read snapshots disappear from the screen.

Each mutation saves an account-scoped exact operation ID, kind, target and payload through the existing durable recovery store and flushes before dispatch. Double-clicks are fenced. The existing Axios session/CSRF transport is retained. Lost or malformed replies trigger GET operation status, then a fresh root read; historical receipts never replace current link state. A missing operation allows an explicit retry only after a valid current snapshot permits the same action. The retry checks status again, then uses the original ID and payload. There is no automatic resend or cancellation-by-navigation. Unknown/invalid receipts, unavailable status, storage failure and an account/session change cannot unlock a new operation. A corrupt saved request is kept and requires support rather than being discarded. Private snapshots and profiles are memory-only; the recovery row contains only the pending request (including the exact invited username), never avatars or credentials.

parent_link inbox notices route to the fixed Settings section. A notification cannot supply an arbitrary URL or authorize a mutation. Account generation fences abort requests and suppress late results; a new session generation recreates the controller and recovers status without sending.

## Exact contract and source trace

The immutable contract is copied from c6ec95a57d9ede111ed78eb080e7f5b8e0423c09 (#1324), SHA-256 0ce75c9d96e9dc7425ccdc00867a9c410740b5364d4c97263ea1bfb44b9e0b60. It is a fixture reference, never merged or treated as deployed. The source trace checked backend-logic/roraArch/services/parentLinkService.js at that commit before implementation: readParentLink, shape, readOperation, answerBody, recorded, settle and lifecycle handlers.

Two details matter: the .3 published contract's lifecycle implementation still returns version parent-link-2026-10-30.1; and operation.result omits the outer ok/operationId fields. The client validates the operation envelope and typed result rather than assuming either detail is different. Root GET supports the self-declared region query. Successful operation receipts are checked against exact kind, operation ID, status, target, role and the caller ID wherever the response carries it.

Product entry points in this commit:

| File under rora-frontend/src/ | Responsibility |
| --- | --- |
| main/settings/parentLink.js | Strict shapes, account/role checks, paths, receipts, refusal vocabulary and fixed notice destination |
| main/settings/parentLinkController.js | Durable lifecycle operations, status-first recovery, explicit same-request retry and private-state invalidation |
| main/settings/hooks/useParentLink.js | Account/session/abort boundary and React lifecycle |
| main/settings/components/SettingsParentLink.jsx | Eligibility, invitation and link displays; both confirmations; cancel/decline/end; status recovery |
| main/settings/SettingsPage.jsx | Settings entry and account-keyed mount |
| main/MainShell.jsx | parent_link notice destination |

## Verification

- I: node --test src/main/settings/parentLink.test.mjs: 14 tests pass, zero failures. All five lifecycle receipt kinds, unknown/mismatched responses, double dispatch, exact retry after remount, corrupted recovery, durable flush/retirement failures, authority/role/capacity/region and account changes are covered.
- I: Playwright CLI runs the actual component, hook, Axios interceptors and phone-width SettingsPage through the isolated fixture. 53 assertions pass; zero external requests, zero real API requests, zero runtime page errors. Teen invite/cancel/end, parent accept/decline/end, explicit confirmations, generic refusal, capacity, state fallback, lost committed and uncommitted replies, remount/retry, private-state clearing and reachable confirmation controls are covered. Final screenshots were visually inspected. Chromium at 390px is not physical A16/iPhone evidence.
- C: focused ESLint on ten changed product/test/fixture files: zero errors and warnings; git diff --check passes. The serve-only Vite fixture rejects build mode, is DEV/127.0.0.1 gated, and intercepts every API call. No artifact build or artifact-absence certification this turn. Owned browser sweep-parent-link and Vite port 4243 stopped.
- C: all three #1363 input artifact hashes, exact contract, source territory, binding hashes, deploy guards, unchanged findings/ledger and original twelve untracked entries checked in evidence/round2-parent-link/verification.json.
- Earlier candidate #1348 7f1d6b11372b9754d3654a72270c2ae6a95df90b received client-contract REVIEW-PASS #1362. That targeted verdict carries only at its exact source, not this delta. #1352 iMac parity remains awaiting a buildable delta. Earlier 1003 passes/four macOS skips, iMac 102 checks and #1363 7 Node/99 browser checks carry; none were rerun here.

Test development corrections: a protocol expectation omitted the post-timeout status read; the account-change fixture initially returned the old account's invitations to the new account; mobile Settings correctly has both page and section headings. These fixture assertions were corrected. A hook edit during Vite hot refresh briefly changed hook order; fresh-load final execution has zero runtime errors. No known red test is carried.

## Limits and next chunk

904 remains incomplete: parent controls (including lawful loosening under .3), daily usage/time limits, data review/download/deletion request, events, notification physical proof, and coordinated invalidation/reload of teen Settings when link/controls change. The new lifecycle has no child-control/data cache. The existing Settings limits can be explicitly reloaded using the prior 014 action; automatic reload must preserve unsaved drafts in the next chunk. No real deletion request was made.

A lost request with an absent operation and a changed/inapplicable snapshot stays unresolved and retained, with Check status and support. It does not silently discard uncertain work or manufacture a new operation. This conservative branch requires live/disposable integration review with the server contract before release.

The incorporated server is still eeb1531515f5dc205f9dce9e617fa4d8968caf42 (held-text .6). Newer work is not merged. #1362 confirms the original six binding hashes are in pushed server 5677e76c/e331b26c; consumable reviewed Round 2 source still follows 012 copy removal. The current 349-entry local binding manifest has eight mismatches: those original six, updated SettingsPage.jsx, and newly changed MainShell.jsx. legal-binding-request.json is cumulative for the next delta candidate; no intermediate refresh request. activationAllowed=false and all three Vercel deploy guards remain false.

After remaining 904 fixture chunks, incorporate the reviewed Round 2 server-source; reconcile .3/.1, profile .7 and share CSP, resolve the exact lockfile, apply the one cumulative binding refresh through the server, and run the guarded ordinary build. Then publish delta client-source for contract/parity review and obtain both-phone proofs. O-15 Apple/provider proof, Round 3 records and final release remain. No new owner action is needed for this chunk.

MAIN UI TOUCHED: owner-authorized 904 Parent links Settings entry, eligibility/region and lifecycle confirmations/status recovery, and parent_link inbox navigation. Reuses existing Settings controls/styles; no general Main redesign.

SWEEP-SOCIAL delta: zero. No phone access, build, install, production write, environment change, deploy or owner acceptance. Last A16 preservation remains historical #1363 (account30, five drafts/zero actions/zero mutations, APK46caa42f and journal324e4d1d); it is not fresh install authorization. Skills used: playwright. No subagents.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing client-work commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-parent-link.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-parent-link/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
