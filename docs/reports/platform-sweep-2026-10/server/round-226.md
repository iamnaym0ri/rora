# PLATFORM-SWEEP round 2.2.6 (revision 4): server report

Task: `server-fix` / exec `server-mw68xwln-w8qnd` (attempt a3; a2 ended on an expired runner login with 0 side
effects), causation `4218fbc1-8308-452b-8c8f-d98d6aca1953` (owner fix-plan #2123). Brief Part 6 governs.

## 0. State at this attempt (read first)

- **GitHub access was refused all turn.** `~/.ssh/rora-agent.sock` answers but holds no identity
  (`ssh-add -l`: no identities); every `git fetch` failed with `Permission denied (publickey)`.
- So the coordinator's base **`4f7304b8` (origin/android/platform-sweep-225-ui) could not be fetched**, and
  `server/platform-sweep-226` does not exist yet. Nothing was pushed.
- The work is committed locally on **`local/s226-pre`, branched from `c9f16887`** (live `868614a3` + the migration 42
  receipt; the coordinator states `4f7304b8` is based on it):
  - `49fabda6` S-05, S-06, S-08 (+ the 4 legal binding refreshes)
  - `d296c69e` S-02 PhotoDNA + migration 43
  - the docs commit that carries this report, the register and the context file
- **Retry plan (push-only plus a rebase):**
  1. `git fetch origin`; `git switch -c server/platform-sweep-226 4f7304b8`.
  2. `git cherry-pick c9f16887..local/s226-pre`. Android's UI round touched other server files (calls, the shared
     post card), so no conflict is expected. If `shared/legal/release.json` conflicts, recompute the four sha256
     bindings from the files on the new head.
  3. Re-run on the new head: the whole vitest (placeholder env), `node scripts/checkLegalRelease.mjs`, the
     `assertLegalArtifactIntegrity` guard, and the two pgproofs.
  4. Push `[skip ci]` (guarded branch) and publish `server-work`.
  5. Then continue with S-01 (review the UI round's server parts on `4f7304b8`), S-03, S-04, S-07/S-09 and S-10.

## 1. S-01 UI round server parts

- **Catalog (read-only, audit role):** `call_events.event_type` is plain `text` with no CHECK, enum or trigger. The
  only constraints are the PK and the `session_id` FK. So `'call_media'` is accepted and **no migration is needed**.
  Query and results: `evidence/round-226/catalog-prereq.mjs` and `-results.json`.
- **Not yet done:** the owner's review of `GET /calls/incoming`, `createCall` with `video` and the `verseName` card
  field, plus the contract fixtures. These need the `4f7304b8` source, which could not be fetched.

## 2. S-05 PS-LEGAL-API-DEL-ALERT → register PS-LEGAL-API-110 (P2, fixed-unverified)

**What 2.2.5 already did:** since `9f9cb210`, skipped leased sweeps count as pending
(`pending = due - purged`). So a stuck deletion keeps the job failed and the alert streak continues (the
diagnosis is in `release-2-2-5-application.md` line 166).

**The remaining defect, reproduced:** once the durable verification alert was delivered (`alerted_at` set), a
completed deletion still awaiting verification no longer counted. The job then reported **ok**, although the
review was open. Live today this is completed 2 / alerted 2 / verified 0 (receipt-carried).

**The fix:**
- `maintainDeletionVerifications` now returns `awaitingReview`: completed items that are not yet verified,
  bounded to 200, ids and revisions only. It still alerts only for items not yet alerted.
- `runDeletionSweep` reports `awaitingReview`.
- The scheduler throws `deletion_review_pending` while it is > 0. Health then shows failed, and the durable
  lease records the failure.
- It logs at **warning** level, so the error tracker isn't hit every minute. It sends **no** repeat
  maintenance mail, because the owner was told once, when the review was first needed. It never resets a real
  failure streak.
- A stuck purge at the same time takes precedence (`essential_cleanup_pending`), and that one does alert.

**Tests:**
- `deletionVerificationAlert.test.mjs`: the double now honours the selected columns.
- `maintenanceOperatorAlert.test.mjs`: new review-pending test, plus a source pin on the sweep.
- Negative control: the new tests on base `c9f16887` give 13 failed / 9 passed
  (`evidence/round-226/chunk1-negative-control-base-c9f16887.txt`); on the fix they pass.

**Release note:** after deploy, `/health` shows `essential.account_deletion: failed` until the owner verifies the
two open items in the portal (Deletion requests → record verification). This is the intended state.

## 3. S-06 → register PS-DEL-API-112 (P3, fixed-unverified)

- **Classification:** `verse_outreach_drafts.created_by_user_id` is now in `DELETION_MANIFEST` as **anonymise**.
  It is a logical reference with no FK, by design (TRACK_A 2026-09-21).
  - The draft describes a community, not its builder, and closes with the builder's Verse:
    `finalize_deleted_owner_verses` archives it.
  - A NULL creator fails every owner check in `outreachDraftService.js` (lines 218, 275, 322), so nothing can
    reopen.
- **Live catalog:** the column is `bigint`, nullable, no FK; 6 rows in the table (count only).
- **Proof:** `canonicalActorErasure.pgproof.mjs`, PostgreSQL 17, **14/14**. It now asserts that every draft row is
  retained and only the subject's creator becomes NULL, with a fixture negative control showing a
  subject-built draft exists. Output: `evidence/round-226/s06-canonicalActorErasure-pgproof.txt`.
- No migration: the purge applies manifest entries dynamically.
- **Limit:** `accountLifecycleWorker.pgproof` and `combinedDeletionCandidate.pgproof` are not in CI and use older
  schemas. They were not re-run.

## 4. S-08 → register PS-LEGAL-API-111 (P2, fixed-unverified)

**Check against the texts:**
- The request tells the person "Your content is hidden and your owned Verses are closed" (`accountDeletionService`).
- Terms r5 t16 (served) says "During recovery, your content is hidden from ordinary Rora access".
- A held account that stays in search, opens as a profile with its Subaccounts/Verses counts, and can be sent
  friend requests **contradicts both**, so it is fixed (not recorded as intended).

**The fix:** `roraArch/contracts/pendingDeletionVisibility.js` (db-only) reads the hold
(`account_deletion_requests` pending|purging). The hold then applies here:
- `canViewUserProfile`: for any viewer other than the person, `{ allowed: false, visibility: "unavailable" }`.
  Every profile route asks it, so no profile and no counts are shown.
- `searchUsers`: held accounts are filtered out; an unreadable hold returns an empty list.
- `/pullUser`: 404 "User Not Found".
- Friend request send: 404 "Receiver not found." (an unreadable hold gives the existing 403).
- Accepting a held account's earlier request: 404, and the stored request is kept for a restore.

The person's own view is unchanged. Restoring undoes it all, because nothing is written. The account itself was
already restricted by `requireAuth`.

**Tests:** `tests/deletionHoldVisibility.test.mjs` has 10 tests, all failing on base and passing on the fix.

**Limit (for triage):** people already connected still see the account in their friends lists and existing
conversations. Neither the request nor the texts promise more, so this was left as it is.

## 5. S-02 PhotoDNA, the second image matcher, OFF by default

`mediaArch/knownContent/matchers/photoDna.js` replaces the slot.

**Request and response:** exactly the brief's public "Match Hash" reference.
- `POST {PHOTODNA_ENDPOINT}/MatchHash?enhance=false`, sending `Content-Type: application/json` and the
  `Ocp-Apim-Subscription-Key` header.
- The body is 1–5 `{DataRepresentation:"PreHashV2", Value}` items.
- Results are read by position. A request only ever carries one upload's images (`matchMany`), so a misread
  position can never clear another person's image.
- At most 5 requests start in any rolling second.
- It uses the Arachnid adapter's bounded retry, its 15 s timeout and its 429 Retry-After rule.

**Classification:**

| Answer | Result |
|---|---|
| 3000 + `IsMatch` true | match |
| 3000 + `IsMatch` false | no_match |
| any other code (3002 / 3004 / 3206 / 3208), HTTP error, timeout, wrong shape or wrong count | error, so the upload holds |

- A match whose flags are all from Source `"Test"` is the vendor test class, like Arachnid's `test`.
- A real match's Source, Violations, MatchDistance, MatchId and TrackingId are sealed with the evidence facts
  (`matchHandling.js`, `facts.matchDetails`). The record's `provider` / `providers` show `photodna`.

**Scope:** still images only (`mediaClasses = {image}`). That covers the file and every image L1 extracts (PDF
pages and images, audio artwork, video covers). Videos and animated images stay on Arachnid only. The stage
(`admissionStage.js` `scanBatch`) asks each enabled matcher only for the classes it declares, and an item no
matcher scans holds.

**ON / OFF:**

| State | Condition | Behaviour |
|---|---|---|
| **OFF** | none of `PHOTODNA_SUBSCRIPTION_KEY`, `PHOTODNA_ENDPOINT`, `PHOTODNA_RUNTIME_PINS` set | not a matcher; Arachnid alone; `/health` matchers shows `{provider:"photodna",enabled:false,state:"off"}` |
| **Partly set or malformed** | some but not all set, or a value unusable | a matcher that errors for every image, so images hold; the readiness alarm (child-safety alert route, throttled 15 min) reports the reason |
| **ON** | all three set | see below |

When ON:
1. Download each pinned file from the private bucket `photodna-runtime`.
2. Check each file's sha256 against the pins.
3. Write the files to a 0700 temp directory, each 0600.
4. Import `hasher.mjs` and call its default export `createHasher({ dir })`, which returns
   `{ edgeHash({ bytes, mime, decode }) }`. `decode()` returns 8-bit sRGB without alpha, first frame,
   bounded to 40 MP: `{ data, width, height, channels }`.
5. Self-check at start and hourly: hash `selfcheck.jpg` and expect a Source "Test" match. Until it passes,
   and whenever it fails, images hold and the alarm fires.

Failure codes are constants: `photodna_bundle_unavailable`, `photodna_bundle_pin_mismatch`,
`photodna_hasher_import_failed`, `photodna_hasher_start_failed`, `photodna_hasher_contract`,
`photodna_self_check_failed`. The subscription key is only ever sent in its header. The alarm receives the
address, never the environment.

**Owner tool:** `node backend-logic/scripts/photodna-pins.mjs <folder>` prints
`PHOTODNA_RUNTIME_PINS=name=sha256,…` for the folder's files. It is run locally; it uploads and sends nothing.

### Migration 43: the private runtime bucket

**Files:** `PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.sql` with sha256 `6dbad947…406c6`, and its
rollback with sha256 `cba3dd0e…606470e` (full hashes in `evidence/round-226/migration43-sha256.txt`).

**What it does:**
- Inserts one `storage.buckets` row: `photodna-runtime`, private, 50 MiB, no MIME list.
- Refuses when any `storage.objects` policy for anon, authenticated or PUBLIC is not tied to a named bucket,
  or names this bucket.
- No existing row is rewritten and no grant changes. Locks: the row insert only. Backfill: none.

**Sensitivity:** SENSITIVE, because it is child-safety infrastructure. It is pre-approved (A3).

**Rollback:** takes the lock first (`storage.objects` SHARE ROW EXCLUSIVE), then removes the bucket **only if it
is empty**, so the owner's uploads are never deleted. A storage build that forbids a direct bucket DELETE also
refuses, and nothing changes then.

**Proof:** `tests/photoDnaRuntimeBucket.pgproof.mjs` on PostgreSQL 17, **7/7** (added to the CI proof list). It
covers:
- two negative controls (a policy on every bucket, a policy naming this bucket);
- apply and re-apply;
- other buckets and policies untouched;
- the runtime read: service_role sees the bucket's objects, while anon and authenticated see none;
- the rollback refusing while files exist;
- the lock-first rollback waiting on an upload in flight and then refusing;
- the empty rollback.

**At the grant:**
- Prerequisite read in the owner's session: `pg_policies` for `storage.objects` (the audit role cannot read the
  storage schema; `42501`).
- After applying: verify the bucket's private flag and limit, and do the D-066 runtime read through the API's
  service identity (a download of a missing name answers not-found, not permission-denied).

### Tests

- `tests/photoDnaMatcher.test.mjs` has 14 tests. It uses a stand-in hasher (base64 of sha256 of the decoded
  pixels, not Microsoft's code) and mocked responses shaped like the reference. It covers:
  - configuration states, pins and endpoint;
  - bundle download, pins and file modes;
  - every refusal and the self-check;
  - every result code, batching (7 images = 5 + 2) and the per-second throttle;
  - 429 / 5xx / 401 / timeout / network errors;
  - the real stage (an image goes to both matchers, a match blocks with its details, a video goes to Arachnid
    only while its cover goes to both, PhotoDNA not ready holds images but not a cover-less video);
  - the key never appearing in logs, answers, alarms or descriptions;
  - the pins tool.
- `childSafetyL1Stage.test.mjs`: the old slot test was replaced by the OFF/partial test.
- `cs6ObjectFence.test.mjs`: the bundle download is classified as an internal read.
- Whole backend vitest: **4717/4717** (938 files; `evidence/round-226/whole-vitest-chunk2.json`).

### Confidentiality (licence, binding)

No SDK file, sample, term, Microsoft email, test hash or evaluation result was asked for, fetched, read or
committed. Public wording is limited to the allowed sentence. Nothing claims anything about effectiveness.

### Release proposal entries (for S-11)

- Migration 43 (above).
- **No variable is set now.**
- Switch-on runbook (owner, later, after Microsoft's SDK setup):
  1. Upload `hasher.mjs`, the SDK's WebAssembly files and `selfcheck.jpg` into `photodna-runtime`.
  2. Run the pins tool locally.
  3. Set `PHOTODNA_SUBSCRIPTION_KEY`, `PHOTODNA_ENDPOINT` (the service base, https) and `PHOTODNA_RUNTIME_PINS`.
  4. The guarded deploy picks them up; never the dashboard Deploy.
  5. Confirm `/health` `knownContent.matchers` shows photodna `ready`.
  6. Activate the staged PhotoDNA privacy text (S-09).
- If `/health` shows `not_ready`, image uploads hold. Remove all three variables to return to Arachnid alone.

## 6. Legal bindings

- Four bound files changed in `49fabda6`: `accountDeletion.js`, `accountDeletionService.js`,
  `accountLifecycleScheduler.js` and `identityService.js`. Only those four sha256 entries were refreshed.
- The release still has 357 bindings and `activationAllowed=false`.
- `checkLegalRelease` shows only the four expected pre-activation issues, and `assertLegalArtifactIntegrity`
  passes.
- No android binding request was folded this turn: android's 2.2.6 client work had not landed.

## 7. Production reads (§1.3)

One session, audit role `rora_audit_ro`, `BEGIN … READ ONLY`, savepoint per query. Every query is in
`evidence/round-226/catalog-prereq.mjs`, with results beside it: column shapes and constraint text, two counts
(`verse_outreach_drafts` 6, `child_safety_report_submissions` 0), and child-safety function md5s for S-03. The
`storage` schema answered `42501`. No row values were read.

## 8. Open, in order

1. **S-01:** review the UI-round server parts on `4f7304b8` and add contract fixtures.
2. **S-03 (NCMEC, OFF):** reuse `child_safety_report_submissions` (live: state machine submitted / finished /
   retracted / unknown, 0 rows) and `childSafetyReportingService.js`. Then the per-case state machine, the
   public-docs XML, mocks, and the manual fallback.
3. **S-04:** research Cloudflare's CSAM-tool detections (cite the docs), then build the intake or the portal
   action.
4. **S-07/S-09:** the deletion wording and the Cloudflare line (legal release process). Also the staged PhotoDNA
   text.
   - Note for the coordinator: the noticed v2 r9 texts also carry "beta: manual processing" (p10/t16). Changing
     r9 changes its hashes after the 31 Oct notice, so the route (an r10 with its own notice, or an interim
     notice) is a coordinator/owner decision. It is named here, not decided.
5. **S-10:** only if the code shows a cause.
6. **S-11:** at assembly.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: none (no social action). Skills used: none applicable.
