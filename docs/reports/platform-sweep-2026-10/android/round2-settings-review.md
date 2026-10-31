# Round 2: Verse settings held-save recovery

Task `android-fix-continue`, execution `android-mvv51pfs-yd5f0.a1`, causation #1314 / `3a438938-530d-42ad-840b-abbd46d6469e`. Exact base and fetched input: `ee970269b8f140df86d0b6efb62648f63c3c2639`. Source is the containing commit, named by the relay handoff. Start check found the prior .6 correction complete and the remaining settings work actionable. Group updates through #1311 were read together; the server pass remains bound to `eeb1531515f5dc205f9dce9e617fa4d8968caf42`.

## Result

PS-SAFE-API-011: the two generic Verse settings PATCH editors are implemented and fixture-verified for held-text .6. Overall finding remains open for the remaining client surfaces and release proof; PS-3.04 remains **in_progress**. This is client-work, not a reviewed candidate or a deployed fix.

Both `settingsBlock.jsx` and `AestheticPhoneSettings.jsx` previously used the submitted draft when a response omitted `settings`, then cleared dirty state. A valid 202 hold therefore looked like a completed save. The exact-base negative control reproduces this on both actual components: no held notice, no retained operation, disabled Save after the 202. The new components retain submitted text, show the review receipt, and never project that text into canonical settings.

## Implementation

- Both screens share `useVerseSettingsReview.js`. Before PATCH it durably records the operation UUID in the existing account-scoped recovery journal. Every write uses the same server route and body contract, adding only the supported Idempotency-Key. Held receipts must match the Verse/predefined identity, operation namespace, operation ID, context, kind and exact fields. Actual gate receipts name `patch.profile.*`; the `/settings/path` read projection uses `profile.*`.
- Minimal patches compare the current draft to fetched settings. The grouped generic profile editor no longer injects unrelated crop defaults or unchanged media when editing biography. Arrays, empty text, false and null remain deliberate values. Real mixed changes are sent together; the server may refuse them with its existing policy. Nothing is silently saved in a second request.
- A held save is shown with the field list and fixed Community guidelines link. The submitted editor stays locked while status is pending or uncertain; Reset, Discard and concurrent saves cannot retire the original operation. A phone Back closes the editor with its submitted text retained; it does not cancel server work.
- Lost/malformed ACKs recover through exact namespace + operation GET. A canonical GET updates known saved settings without overwriting the author draft. Missing held records, equal canonical text, unresolved status and malformed field receipts cannot authorize another write. No native profile PATCH replay is attempted.
- Final .6 released/committed or explicit non-write decisions require a canonical settings read, then retire the pending operation. The draft remains, including across restart as a separate author draft; a deliberate revised Save gets a new ID. Unknown outcomes retain the pending journal and lock. Ordinary 200 success requires an explicit settings object; no fallback can claim the draft was saved.
- Held lists use the existing full cursor reader. Old unkeyed settings holds remain readable without inventing an operation identity. Reader-profile holds are filtered out of this editor. Account, Verse, unmount and request-generation checks reject late reads and writes. Media callbacks cannot edit a newer pending operation.
- Only the author's changed fields are retained. Canonical profiles/settings and image URLs are not copied into the recovery journal. Image clears survive; non-empty picture/banner values are omitted from durable recovery with visible reselection copy. These route operations are never replayed from the kept patch.

**MAIN UI TOUCHED: none.** Only the Verse settings views and new Verse helpers change. Existing Aesthetic colors are inherited; the review notice adds an in-place border and text. No Main styling, backend/admin/iOS code, shared contract, migration or legal text was authored or altered.

## Verification

- **I:** 26 Node tests, 0 failures: six settings helper boundaries plus 20 existing held-text identity/cursor/.5/.6 tests. These cover deliberate clears/null, image URL exclusion, malformed success, identity and field mismatches, Reader/predefined isolation and old unkeyed path receipts.
- **I:** 133 actual-component Chromium assertions on both settings screens: ordinary save, refusal and screening failure, held and uncertain ACKs, lost ACK, malformed held/normal ACK, restart, six decision states, new ID only on deliberate revision, storage refusal, account retirement, close/reopen, and predefined Verse identity. Zero external and real API requests.
- **I:** 29 additional component assertions: exact-base negative control on both screens, refused-draft restart, late prior-Verse status, held-list failure, denied canonical read, two-page completion and looping-cursor preservation. Zero external and real API requests. The final unkeyed-list compatibility addition was subsequently verified by the added Node boundary; it does not change these keyed fixture paths.
- **C:** Seven-file lint has 0 errors and 0 warnings; staged diff checks and exact hashes are in `evidence/round2-settings-review/verification.json`. Source guard mismatches are exactly the three carried sign-in files plus the two edited settings screens. Cumulative `legal-binding-request.json` now tracks all five; no intermediate refresh requested. Backend/admin/shared/server and iOS territory are unchanged. Deployment guards and activationAllowed stay false.
- **P2/D/O:** none this turn. No ordinary bundle, APK/AAB, install, physical gesture, production request/write, database proof or owner-acceptance claim. The local serve-only fixture was allowed by check_go(android-build). The owned sweep-settings browser and Vite 4237 process were stopped. The styled screenshot was inspected for readable review state; it does not certify phone touch, keyboard or insets.

Original 12 untracked entries are preserved. SWEEP-SOCIAL ledger delta: **none**; findings.json unchanged because 011 is server-owned. Historical A16 preservation carries without a fresh-read claim. Skills used: **playwright**, `C:/Users/Joshua/.codex/skills/playwright/SKILL.md` (isolated CLI component fixtures).

## Remaining work and limits

- Continue 011: audit remaining curator/owner profile path, Channel Hub reliable composer/review, MainLookInto/VerseDM and legacy comments. The `/settings/path` intent handler has no active producer in the current source search and was not rewritten; existing holds from it are readable here. This report does not claim every Verse profile path complete.
- A lost ordinary settings PATCH has no durable normal receipt in this route. Its missing held lookup cannot prove an outcome; this client intentionally retains the draft and stays locked. No equal-text correlation or blind resend. Required source/independent/physical/release acceptance remains pending.
- 904 screens remain contingent on the server-owned option-A contract, requested in the carried `parent-link-contract-request.json`. No new owner action or second structured post is needed here.
- Candidate-only binding refresh, guarded ordinary build, A16 in-place dev proof, server client-contract and iPhone client-parity remain. Release1 receipts carry unchanged; no repeat upload/cleanup. No closure of P0 011, no store/seal or owner-acceptance claim.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-settings-review.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-settings-review/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
