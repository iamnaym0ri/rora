# Round 2: Reader member-profile review and durable status recovery

Phase 3 revision 2; task android-fix-continue; execution android-mvv2yz8n-k6g84.a1; input #1307 / b36c3580-8323-4cd3-879b-269eeb6654df. Base d24e9f24b674ffed18142fb675702687006752c2. Source is the containing commit; this is client-work, not a release or candidate.

## Result and register disposition

PS-SAFE-API-011 remains **open P0** in the server-owned register. Its Reader member-profile client facet is implemented and fixture-verified. PS-3.04 remains in_progress. No Android finding is duplicated or closed. Android findings.json and social-ledger.md are unchanged.

A Reader member-profile save no longer treats HTTP 202/content_held as a saved profile. The editor retains its submitted draft, shows each held field, explains that a sent avatar change (including a clear) will not be applied by the review, and links to the local community guidelines. Only a validated ordinary HTTP 200 profile response produces the saved toast and clears the editor.

## Implementation

- `readerProfileReview.js` checks the exact Reader route namespace, operation ID, Verse context, persona on canonical reads, kind, every sent text field including clears, and every unkept field. Settings holds sharing the Verse target stay outside this editor. Older unkeyed Reader holds remain readable; they never gain a guessed operation ID.
- `useReaderProfileReview.js` saves and flushes an account/Verse-scoped recovery mutation before one PATCH with Idempotency-Key. It persists author input and stable avatar descriptors only, never signed URLs or another member's profile. Existing recovery boundaries, mutation retention, CSRF and credential handling are reused.
- A lost or malformed reply uses GET /held-text/operation with the exact route namespace and UUID. There is no POST/PATCH retry, text matching, speculative saved profile or automatic release. A missing held record can be an ordinary write whose reply was lost: the client rereads the canonical profile and keeps the unresolved operation. A newer canonical profile never overwrites the draft.
- Holds are read through the existing complete, context-filtered cursor chain. Incomplete lists retain the last complete view. A pending operation, existing hold or unavailable review list prevents another save. Double clicks are fenced before React renders. Normal validation failures (400/READER_PROFILE_INVALID), the route's pre-gate 429/RATE_LIMITED and the exact screening refusals retain the editable draft without claiming delivery. Arbitrary 4xx/5xx remain uncertain.
- Close/reopen and restart preserve uncertain drafts and staged resource IDs. Close does not withdraw a held operation or dispose of media that an unknown write might have used. Superseded operation_committed recovery rereads canonical data and prevents later staged-media disposal. Confirmed held release leaves an unapplied avatar in the draft for a separate explicit save.
- Session, Verse, close and newer-profile-read boundaries retire stale responses. A different member cannot display the author's review/draft; loss of profile-edit authority hides them while retaining durable operation evidence.

The change is limited to the Reader member-profile editor shared by the three Reader layouts. Curator/archive identity saves and generic Verse settings are not claimed covered. No redesign or CSS changes.

## Evidence (source/fixture only)

- **I, negative control:** exact d24e9f24 original save callback with a mocked 202 held reply reproduces all three defects: draft becomes null, viewer becomes undefined, and toast says Profile saved. The extraction/script and source hash are in negative-control.mjs/json. No network.
- **I:** 26 focused Node tests pass (Reader metadata and unsent classification, Reader recovery, held-text .5 metadata/cursors/operations and screening outcomes).
- **I:** 131 browser assertions pass against the actual useReaderRuntime and ReaderOverlays (111 save/recovery checks plus 20 edge checks). Final passes make zero external/real API requests. They cover held/lost/uncertain ACKs, avatar clears and staged resources, restart, exact status, malformed replies, all conservative terminal states, ordinary success, definite refusal/validation/rate limits, failed persistence/flush, same-tick duplicate saves, session retirement, target races, authorization loss, 61-row cursor reads and partial-chain failure.
- **C:** five production/fixture JSX/JS files lint with zero errors and warnings; diff check passes. verification.json pins source and evidence hashes, input hashes, unchanged territories, three legal-binding mismatches, deploy guards, activationAllowed=false and preservation of the original 12 untracked entries.
- **P2/D/O:** none this turn. No phone interaction, production read/write, database proof, install, ordinary build, release artifact or owner acceptance is claimed. The browser is an isolated Reader overlay fixture, not full-shell or physical parity certification.

The first edge harness incorrectly expected every GET to be a held-list query; canonical profile refreshes are legitimate. Its assertion now filters list queries. Its synthetic avatar now uses a local generated blue rectangle; an earlier invalid-host request was blocked by the fixture route guard. Final passes have no such requests. No real imagery or text-filter terms beyond the canary were used.

## Remaining work and limits

The client consumes server de0dae8a and held-text-2026-10-30.5 as source/fixture contracts, not deployed behavior. iMac #1301 still requires server correction of terminal outcome fencing and superseded operation recovery. Until dispatched correction is consumed, held refusal/expiry/cancellation/unresolved outcomes remain conservative and can keep the Reader save locked. Missing normal-write receipts likewise cannot prove non-delivery. There is no withdrawal or discard-of-uncertainty control.

Remaining 011 clients: generic Verse profile/settings saves, Channel Hub reliable composer/review, Main LookInto/VerseDM, legacy comments, unkeyed ChatBlock/Aesthetic/Main-profile lost acknowledgments and curator/identity paths where the contract applies. 904 screens await the server's mutual-consent parent contract. No new contract request is sent this turn.

The same three legal-binding mismatches (Auth.jsx, Login.jsx, oauthErrorCopy.js) carry; cumulative legal-binding-request.json is byte-unchanged and is sent only at client-source. A16/iPhone physical proof, independent client-contract/client-parity, the guarded ordinary candidate build and combined release remain outstanding. Release 1 phone receipts carry unchanged; no new preservation claim.

MAIN UI TOUCHED: none. This chunk changes only the decided 011 Reader member-profile review/save behavior.

SWEEP-SOCIAL ledger delta: zero. Phone untouched. Skills used: playwright (local actual-component fixture; CLI). No subagents. No backend, admin, iOS, migration or legal-binding edits. No production environment/deploy/store actions. Owned Vite 4235 and sweep-reader browser are stopped after verification; other processes and checkouts remain untouched.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-reader-profile.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-reader-profile/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
