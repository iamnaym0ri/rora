# Release 2.2.5: W-10 fresh released-message responses

Base: `95eff93820cf23ced5a3b3449df740693c27eb23` (#1882).
Task: `server-fix-continue`, execution `server-mw1ckp24-s3b09`, attempt1.
Criterion: owner PLATFORM-SWEEP 2.2.5 W-10 directive305, pinned 3 November 2026;
ASVS 5.0.0 Level 2. PS-FUNC-API-073 remains **open, partially implemented**.

## Result

Main send, Main forward and legacy Look Into now return the current authorized
message after a correlated database release. Migration32 can release in an AFTER
trigger while INSERT RETURNING still reports `visible_at=NULL`. The previous
handlers shaped that stale row as held. Merely setting its visibility timestamp
would also have restored outgoing content over later moderation decisions.

The new shared predicate requires a released ledger row with a release timestamp,
matching owner, subject type/ID, admission ID and revision. A proven release skips
the legacy unheld-insert withdrawal. Main then uses its existing participant read
and owner/moderation/shared-post projection. Look Into reauthorizes the native
seat and canonical Verse/thread, reads the exact sender/message/thread, opens any
sealed body, and uses the existing normal message/media/moderation projection.
Both paths require a visible current row with the same persisted admission.
They never fill a released response with outgoing text or attachment fallbacks.

Missing/deleted, unreadable, mismatched, still-hidden or unauthorized current
content produces the existing `503 outcome_unknown`, without cleanup, Retry-After,
a fresh operation or another insert. A confirmed related bug was corrected in the
same class: a postcommit Main read error named `blocked_contact` previously could
be mapped to a definitive precommit refusal. Committed-phase failures now take
precedence over those mappings. Look Into likewise prioritizes the committed
phase over typed dependency errors. Genuine precommit refusals remain unchanged.

Released/held logging reflects the correlated ledger. Ordinary held messages keep
their existing response and screening path. The normal worker is not nudged for a
release already proven by the ledger; its existing skip logic carries unchanged.
Recipient reopening, previews, unread signals and notifications remain in the
existing durable release outbox. The send paths only wake that drainer. Nudge
failure cannot turn a proven current response into a refusal. Staged Look Into
also wakes it, keeping its content-free `committed`/`refreshThread` receipt and
receipt-first replay before any provider fetch or file work.

## Verification

I / isolated fixtures, real services and mocked database/storage/provider edges:

- `msgMediaSafetySend.test.mjs`: **106/106**. Covers JSON/multipart GIF + text,
  fresh Main send/forward/legacy Look Into, matching release with stale or visible
  insert result, owner/subject/admission/revision mismatches, current read errors,
  late block errors, missing rows, wrong sender/thread, denied projection,
  still-hidden rows, revoked Look Into authority, removed/stripped projections,
  current sealed Look Into body, outbox wake failure and no duplicate recipient
  effects. Existing ordinary held, text-only, precommit refusal and operation
  recovery cases remain green.
- `mainBatch4StagedLookIntoMessage.test.mjs`: **21/21**. The registered route
  keeps sealed canonical content and content-free receipts; wake failure still
  returns committed and replay performs no second commit/stage/provider fetch.
- `mainBatch4LookIntoMessageAttachments.test.mjs`: **64/64**, including the real
  authorization function's membership/account/Verse/body-read boundaries.
- `modMediaSafetyReadFilter.test.mjs`: **13/13**, existing moderation boundaries.
- Node `msgMediaSafetyRelease.test.mjs` + `msgMediaSafetyUnits.test.mjs`:
  **37/37**, existing outbox delivery, held suppression and upload/media behavior.

Total: **204 distinct Vitest checks in four files, 37 node checks**. The final
four-file run is in `vitest.txt`; `projection-access.txt` records the earlier
sealed-body/access run. `before.txt` preserves the pre-wiring NULL-visibility
failure excerpt. Initial forward test setup lacked the existing full-visibility
annotation; those setup failures were corrected and are not counted as bug proof.

Commands use the existing `evidence/release-2-2-5-media/run-tests.mjs` wrapper:
synthetic credentials, no backend .env, no provider or production network. No
build, dependency install or check_go action was needed. All content is synthetic;
no safety report, real account or phone action was performed.

C / source: exact input fetched,8/8 input artifact hashes match; SSH push dry-run
passed. Three changed bound backend files mechanically refreshed;357 bindings
remain valid, activationAllowed=false. No client/native/legal-text bytes changed.
Diff whitespace, syntax and changed-file secret scan evidence is in `checks.txt`.
All three Vercel deployment guards remain false.

Carried unchanged: migration31 provenance, migration32's22 disposable PostgreSQL
checks and5 actual-worker offline checks at95eff938. No SQL, worker or authority
implementation changed here. No new production reads or writes. No live catalog
or installed-device result is inferred from these fixtures.

## Remaining work and release disposition

W-10 is not complete: provider exemption within mixed ordinary-media admissions,
Hub provider staging/send, five comment GIF routes, provider wording alignment
and combined installed/live proof remain. The exact owner's failed request is
still not live-correlated. The new Hub client gate stays false on old R.
Migration31/32 remain pending the owner's combined release grant; this task writes
no migration and applies none. Release/assembly readiness has not advanced.
Next follow the package order in context.md: W-10 completion; then W-04/05/06/09/
22/24/26; C-PRIV/P3s; call server needs and encryption groundwork kept OFF last.

D/O: live/installed R2.2.4 receipts carry. No deploy, environment change, user
email, production mutation, social action or device operation. MAIN UI TOUCHED:
none (backend responses only). SWEEP-SOCIAL ledger delta:0. Skills used:none.

Report: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-gif-responses.md
Context: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/context.md
Evidence: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-gif-responses/
