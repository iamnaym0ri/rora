# PLATFORM-SWEEP round 2.2.6 (revision 4): server report

Task: `server-fix` / exec `server-mw68xwln-w8qnd` (attempt a3; a2 ended on an expired runner login with 0 side
effects), causation `4218fbc1-8308-452b-8c8f-d98d6aca1953` (owner fix-plan #2123). Brief Part 6 governs.

## 0. State (read first)

- **a3:** the SSH agent was empty, so the work was done on a local branch from `c9f16887` and the turn ended
  `blocked` (#2132). The ios review `server-mw69h0k0-z2bv2` was blocked for the same reason (#2134).
- **a4 (this attempt):** the owner reloaded the agent (`ssh -T` and fetch both work).
  `server/platform-sweep-226` was created from `4f7304b8`, and `c9f16887..local/s226-pre` was cherry-picked
  cleanly, with no conflict, `release.json` included. Then S-01 was finished.
- **Rechecked on the combined head:**
  - whole vitest 4723/4723;
  - the `assertLegalArtifactIntegrity` guard passes, and `checkLegalRelease` shows only the 4 expected
    pre-activation issues;
  - pgproofs 7/7 and 14/14.
- Pushed `[skip ci]` (intermediate work, CI-minutes rule #326).
- **server-fix-continue `server-mw6bkono-foxxx` (this turn):** S-07 (5f), S-09 (5g) and S-10 (5h, no server cause).
  Whole vitest 4754/4754.
- **server-contract-request `server-mw6d3j5g-s13aj`:** android's binding fold (3 hashes) + PS-FUNC-API-115 (5i).
  Whole vitest 4758/4758.
- **server-address-review `server-mw6dgzla-qu10t`:** iMac #2152 R1–R7 (756–762) fixed together (5j). Migration 45
  corrected before any apply. Whole vitest 4782/4782.
- **server-address-review `server-mw6epyod-86370`:** iMac #2159 remaining 756 (R1a durable completion, R1b fenced
  single writer) and 757 (strict XML) (5k). Whole vitest 4788/4788.
- **server-address-review `server-mw6fcilb-fzhkq`:** iMac #2163 last edges: 756 unresolved and reconcile by the same
  id; 757 identity before completion (5l). Whole vitest 4791/4791.
- **server-address-review `server-mw6fz594-3kcam`:** iMac #2167: unresolved read failures counted toward the
  hand-off (5m). Whole vitest 4793/4793.
- **server-contract-request `server-mw6wedc5-jc63w`:** android #2179, the L1 evidence proof's sealed-facts expectation
  (5n). The full Security Node chain was run locally.
- **server-assemble `server-mw6wr58h-k8070`:** release 2.2.6 assembled on `server/platform-sweep-226-r` (5o).
- **server-urgent `server-mw6yn6xs-kt0a2`:** the grant stopped in P0 (7 Nov 22:02Z, nothing applied). PS-SAFE-DB-116
  (P1): migration 43's verify and rollback corrected for live storage's delete-protection triggers; forward
  unchanged; proof 18/18, red on the old scripts and green on the new (5p). R2.2.6 `72e9a814` is superseded for 43.
- **server-address-review `server-mw6zprgq-s41jw`:** iMac #2192 on `1526317c`, PS-SEC-DB-763 (P2). The verify now
  walks the full SET-enabled role closure of `authenticator` and `supabase_storage_admin`; proof 21/21; live closure
  read (5q). Verify `fbeb0777`; forward and rollback unchanged.
- **server-assemble `server-mw7081ua-sl16n`:** release 2.2.6 re-assembled, revision 2, on `server/platform-sweep-226-r`
  (5r). The product commit merges `1d81fa09` into `72e9a814`.

## 1. S-01 UI round server parts (reviewed as owner; accepted)

- **Catalog (read-only, audit role):** `call_events.event_type` is plain `text`, with no CHECK, enum or trigger,
  so `'call_media'` is accepted and **no migration** is needed.
- **`GET /calls/incoming`** (`callService.getIncomingCalls`, rate limit 30 per 60 s; the island polls every 5 s
  while visible):
  - Reads the newest 50 ringing, unanswered, unended v2 Main calls.
  - Keeps only those in threads the account is a participant of, and drops its own calls.
  - Then applies the **same join gates** as `/calls/token`: `verifyCallAccess` (the contact boundary, which
    includes blocks, plus thread membership) and `callPeersAllowed` (the CS-2 minor call rule).
  - Refreshes the lifecycle through `transition_call_v2`, the same as `getCallState`, and keeps only
    ringing or waiting calls. At most 3 are returned.
  - Answers ids and lifecycle only; the client names the caller from its own authorized thread list.
  - A failed read answers 503 `call_state_unavailable`, never an empty list.
  - `video` comes from the caller's own `call_media` event; an unreadable event reads as voice.
- **`createCall` `video`:** an optional boolean that is not an access input. A NEW call (not `isExisting`, not a
  replay) with `video: true` records one `call_media` event through `logCallEvent`, which catches its own
  errors, so it is best effort and never fails the create.
- **Shared Verse post card `verseName`:** `compiled_payload.name`, or null. The client already prefers the
  identity name (`verse.name || shared.verseName`), so null for a predefined Verse falls back cleanly. The card
  is built only after the access decision.
- **Fixtures:** contract `contracts/call-incoming-226.json` (`call-incoming-2026-11-07.1`). The real route lines
  run in `tests/callIncoming226.test.mjs`, 6 tests, covering:
  - the voice and video examples, which equal the contract;
  - every exclusion: own call, non-member thread, blocked caller, minor rule, answered, ended, expired, verse
    scope, no longer ringing;
  - the cap of 3 with newest first;
  - 503 on both reads;
  - create recording `call_media` only for a new video call (not for voice, an existing call or a replay), and
    refusing a non-boolean.
- **Limit (P3, recorded in the contract):** the 50-row global scan of ringing calls comes before the membership
  filter. At today's scale that covers every ringing call.
- **Privacy:** calls are encrypted in transit and not recorded. Nothing here carries media.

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
rollback, originally sha256 `cba3dd0e…606470e`. **Superseded by 5p (PS-SAFE-DB-116):** the rollback is now
`fe5c5d52…` and the verify `f2050d4a…`; the forward is unchanged. Full hashes are in
`evidence/round-226/migration43-sha256.txt`.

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

## 5b. S-03 Automated NCMEC CyberTipline reporting, OFF by default (UNVERIFIED AGAINST NCMEC)

**Source.** NCMEC's public documentation (`https://report.cybertip.org/ispws/documentation/index.html`, read
7 Nov 2026).

| Item | Value |
|---|---|
| Production base | `https://report.cybertip.org/ispws` |
| Test base | `https://exttest.cybertip.org/ispws` |
| Authentication | HTTP Basic |
| Calls | `/submit` (text/xml `<report>`), `/upload` (multipart `id`, `file`; the answer carries `fileId` and the MD5 `hash`), `/fileinfo` (text/xml `<fileDetails>`), `/finish` (`id`), `/retract` (`id`, only before finish) |
| Answers | `<reportResponse>` / `<reportDoneResponse>`; `responseCode` 0 means success, 5102 means already finished |

Element order follows the documentation. The schema is not checked yet: before production, validate against
`GET /xsd` in the test environment.

**ON/OFF.** `mediaArch/knownContent/reporters/index.js` turns it on only when `NCMEC_CYBERTIP_USERNAME`,
`NCMEC_CYBERTIP_PASSWORD` and `NCMEC_CYBERTIP_ENVIRONMENT` (test|production) are all set. Otherwise, or when they
are only partly set (a warning is logged), the existing manual reporter runs exactly as today. The manual reporter
is also the fallback for every failure.

**Flow (`reporters/ncmecCyberTipline.js`).** At match time the reporter claims the case's one report and returns
at once, so the upload refusal never waits on NCMEC. In the background it runs, from the ORIGINAL bytes still in
memory:

1. submit;
2. store the NCMEC report ID;
3. upload the file and check the returned MD5 against the bytes;
4. send the file details (`fileViewedByEsp=false`, `exifViewedByEsp=false`; `publiclyAvailable=false` for a
   block before storage, true only when the caller says the item was public, for S-04; `industryClassification`
   only from a PhotoDNA violation A1/A2/B1/B2);
5. finish.

**Reconciling "decrypted in memory only" with key custody.** The brief says the sealed evidence file is "uploaded,
decrypted in memory only". The API holds only the owner's PUBLIC key, so it can never open the sealed copy. The
file sent is therefore the in-memory original: the same buffer that is sealed, at the moment it is sealed. This is
the coordinator's CS-4 recommendation. The sealed copy stays the preservation record, and a report whose upload
did not complete before a crash is finished by hand, never from storage.

**What a report contains (only what Rora already holds).**
- incident type "Child Pornography (possession, manufacture, and distribution)";
- incident time (ISO 8601 with Z, never in the future);
- reporter email `rora-contact@rorasocial.com`;
- the uploader's Rora account id (`espIdentifier`) and username (`screenName`);
- the upload IP address and time (`ipCaptureEvent`);
- the original file name if one was uploaded.

Nothing new is collected.

**Exactly one report per case (migration 44).** `child_safety_cases` gains `ncmec_report_state`
(claimed | opened | uploaded | described | finished | manual), `ncmec_environment`, `ncmec_report_id`, a claim
token with a lease, `ncmec_detail` (fileId, md5, failure codes) and `ncmec_updated_at`. Three SECURITY DEFINER
functions do the work, for service_role only:

- `claim_ncmec_report_v1` claims only an open, not-yet-reported `specialist_match` case. A reclaim after an expired
  lease returns the stored state.
- `advance_ncmec_report_v1` allows only the listed transitions; the report ID is set once.
  - A finished **production** report records the NCMEC ID as the case's external report, as the manual path does,
    unless a report was recorded by hand meanwhile.
  - A finished **test** report changes nothing else.
- `list_stale_ncmec_reports_v1` lists reports that stopped mid-way.

**Recovery and the manual fallback.** Recovery runs inside `essential.known_content_recovery`:

| Stopped at | Recovery |
|---|---|
| claimed (submit outcome unknown) | manual |
| opened (no bytes after a crash) | retract, then manual |
| uploaded | send the file details, then finish |
| described | finish (5102 counts as finished) |

- A finish whose outcome is unknown stays `described`, so the owner is never told to file a report that may
  already exist.
- Every failure (refused, unknown, MD5 mismatch) retracts an opened report and moves the case to `manual`.
  NCMEC also deletes unfinished reports automatically.
- `manual` sends the owner "the automated report did not complete; file it by hand".

**Owner-facing changes.**
- While ON, the owner alert says an automated report is being filed, and to check the portal case before filing
  by hand. In the test environment it adds that a real report is still required.
- The portal Safety screen shows the state and the NCMEC report ID. `childSafetyCaseService` reads the 4 new
  columns; the token and detail are never exposed.
- The manual path (`record_child_safety_report_v1`) is unchanged and still records a hand-filed ID.
- **Portal build:** `SafetyScreen.jsx` changed, so the served `priv-portal-dist` is rebuilt from reviewed source
  in the owner's grant session (`admin-portal-build` is not allowed in relay turns) before the API deploy.

**Migration 44** (`PLATFORM_SWEEP_2026-11-07_44_ncmec_report_state.sql`, sha256 `dcd7c7a6…c3f1`; rollback
`effb65f3…cb26`).
- **SENSITIVE** (child-safety records): new nullable columns plus three functions. No row is rewritten.
- The ALTER takes ACCESS EXCLUSIVE briefly (5 s lock timeout); the table has 2 rows, no trigger, RLS with no
  policy.
- The rollback is data-preserving: it drops the functions only and keeps every report ID and state.
- Proof: `tests/ncmecReportState.pgproof.mjs` on PostgreSQL 17, **11/11**, with the table built from the live
  catalog shape. It covers:
  - apply leaves existing rows unchanged, and a re-apply is refused;
  - eligibility;
  - the happy path in production and in test;
  - fencing (token, transitions, report-ID rules);
  - crash reclaim;
  - a hand-filed report not being overwritten;
  - a two-connection race that exactly one claim wins;
  - the constraints;
  - the grants: service_role can run the functions, anon and authenticated cannot;
  - the rollback.

  It is added to the CI proof list.
- Prerequisite read (audit role, READ ONLY): `evidence/round-226/catalog-s03.mjs` and its results file.
- **Order at the grant:** apply 44 BEFORE the API deploy. The portal case read selects the new columns, so it
  would fail on a database without them.

**Tests.** `tests/ncmecReporter.test.mjs` has 12 tests. It uses mocked XML responses from the documented shapes
and a JS model of migration 44's functions. It covers:
- configuration (off, partial and invalid environment are manual);
- XML order and escaping, the time rules, fileDetails flags;
- response parsing;
- the happy path in order, with Basic auth to the test base, the MD5 check and the exact form fields;
- production recording the report on the case;
- one report per case;
- six failure classes falling back to manual, with retraction where a report was opened;
- an unknown finish later finished by recovery (5102);
- recovery of claimed, opened and uploaded reports;
- not eligible, no bytes, and a failed state write (nothing continued; recovery hands the case to manual);
- the credentials, Basic header, bytes and IP never appearing in logs, alerts or returns;
- the owner alert text in automated and manual modes;
- match handling passing the bytes.

The whole vitest passes 4735/4735, and the privilege contract 29/29. `safetyCaseHandoff.proof` needs its phase8a
disposable harness, which isn't on this host; it is not in CI and was not run.

**Switch-on runbook (owner, after NCMEC issues credentials).**
1. Set the three variables with `NCMEC_CYBERTIP_ENVIRONMENT=test` first. The guarded deploy picks them up; never
   the dashboard Deploy.
2. Check the test environment. Agents never send real material, so no live dry run is possible; the check is the
   owner's: call `GET /status` with the credentials, then validate `buildReportXml` output against `GET /xsd`.
3. Only then switch to `production`.

Until then: **unverified against NCMEC**.

## 5c. Coordinator review of 5b140fbb: migration 43 behavioural check (added)

**Why:** the coordinator passed S-01, S-05, S-06, S-08 and S-02, with one addition. Migration 43's
`storage.objects` policy guard is a text match: a policy such as `bucket_id <> 'x'` passes it, yet reaches
`photodna-runtime`.

**Added:**
- `scripts/sql/PLATFORM_SWEEP_2026-11-07_43_photodna_runtime_bucket.verify.sql` (sha256 `babab905…e784`) is a
  BEHAVIOURAL post-apply check:
  - It writes one probe object, then, as `anon` and as `authenticated` (with JWT claims set), proves that neither
    can list or read, upload, update or delete in the bucket.
  - It proves `service_role` reads the probe.
  - It then rolls everything back, so nothing persists.
  - Any exposure raises `migration_43_verify_<role>_can_<action>`; success raises the notice
    `migration_43_verify_passed`.
- **Release step:** the owner's grant session runs this verify right after migration 43. A failure means remove the
  offending policy, or roll back 43, before the API deploy.

**Proof:** `tests/photoDnaRuntimeBucket.pgproof.mjs` is now **9/9** on PostgreSQL 17. The fixture now carries
Supabase's default storage grants (`GRANT ALL` to the API roles, so RLS decides).
- The verify passes on the clean apply, and the probe is rolled back.
- **Negative control:** a `bucket_id <> 'avatars'` SELECT policy for `anon` passes the migration's text guard, and
  the verify catches it (`anon_can_list`). An INSERT policy for `authenticated` is caught too
  (`authenticated_can_upload`). Dropping both makes the verify pass again.

## 5d. S-04 Cloudflare CSAM Scanning Tool: research, cited (build follows)

**Answer: Cloudflare exposes NO programmatic detection feed.**
- **Tool documentation** (`https://developers.cloudflare.com/cache/reference/csam-scanning/`, last updated
  1 May 2026):
  - A match is notified by email to the configured address, batched as one email per day covering the previous
    24 hours. The email lists the file paths of matched content.
  - Cloudflare blocks the matched content where it can, and the email says if it could not.
  - The customer must report to NCMEC, preserve a secure copy and related data, keep the report information for
    one year, and remove the content, then notify Cloudflare.
  - It scans only content served through the Cloudflare cache.
- **Notifications** (`https://developers.cloudflare.com/notifications/notification-available/`, updated
  21 Oct 2026): no notification type covers the CSAM Scanning Tool. The Trust & Safety types (Abuse report; New,
  Removed and Rejected Blocks) do not name it, and the page gives them no delivery details.
- **API** (`https://developers.cloudflare.com/api/resources/csam_scanner/`): only
  `GET/PATCH /zones/{zone_id}/settings/csam_scanner_third_party`, which carries the settings: enabled, the
  notification email and its state, sources, plan. **No endpoint or field returns detections.**

**So: the brief's "If no" path.** An owner portal action, **"Cloudflare CSAM notice"**: the owner pastes a URL or
file path from Cloudflare's email, and the same match flow runs. Design (next chunk):
1. **Resolve the object:**
   - `resolveOwnMediaUrl` for a gateway URL (`/media/v1/o/<reference>`), with the origin prepended for a bare
     path, and `resolveTrustedStorageUrl` for a storage URL;
   - media buckets only, never the evidence bucket;
   - the owner comes from `owned_media_objects`, and may be none for seed or shared media.
2. **Withhold at once on every byte path:** a new service_role function (migration 45) inserts into
   `media_object_withholds` and its append-only events, enqueues the existing durable CDN invalidation
   (`enqueue_media_invalidation_v1`), and reports "already withheld" for an idempotent re-paste. The process set is
   updated too (`noteMediaObjectWithheld`), and the invalidation is dispatched. This is how the cache is purged.
3. **Read the bytes from storage with service authority, never through the public edge.** Then run the NORMAL
   `handleKnownContentMatch` with provider `cloudflare_csam_scanning` and `publiclyAvailable: true`. That covers:
   sealing, the case and 1-year hold, suspending the owner, revoking sessions, the reporter (S-03 automated with
   `publiclyAvailable=true`, or manual) and the owner alert.
4. **Answer ids only:** case reference, evidence id, withheld, suspended, reporter state.

The route is root only, a privileged session with step-up, and audited (the `auditedChange` pattern), with the
portal form on the Safety screen.

## 5e. S-04 built: the owner portal action "Cloudflare CSAM notice"

(Research and sources: section 5d. Cloudflare exposes no detection API; it emails the matched file paths.)

**Portal.** A new screen `CloudflareNoticeScreen.jsx` with route `/cloudflare-notice`, destination "Cloudflare CSAM
notice" in the Today workspace, root only. The owner pastes one path or URL from Cloudflare's email and confirms
with password and TOTP step-up. The portal binds the SHA-256 of the location into the execution intent and shows
ids and states only.

**Route.** `POST /priv/safety/cloudflare-notices`:
- New capability `record_cloudflare_csam_notice`, root only, in the execution-intent-required and safety-guard
  lists. The route is in the portal allowlist.
- Order of checks: an admin or mod is refused before anything else; an unresolvable location gets 400 before the
  intent; the intent is bound to `{ step: "notice", locationSha256 }`.
- The audit row (`cloudflare_csam_notice_recorded`, the digest only, never the location) is written BEFORE the
  change.

**Service** (`mediaArch/knownContent/cloudflareNotice.js`):
1. Resolve the location: a gateway URL `/media/v1/o/<reference>` (signed reference checked), a bare path with the
   public media origin prepended, or a trusted storage URL. Media buckets only; the evidence bucket is refused.
2. **Withhold first** (migration 45) and in-process (`noteMediaObjectWithheld`), then dispatch the CDN
   invalidation. A re-paste answers `already_withheld` and runs nothing again, so one notice never opens two cases
   or two reports.
3. Look up the owner (`owned_media_objects`; it may be none for seed or shared media) and read the bytes from
   storage with service authority.
4. Run the NORMAL `createMatchHandler` with provider `cloudflare_csam_scanning`, context `surface:
   cloudflare_notice` and `publiclyAvailable: true`. That covers the seal, the case and 1-year hold, the
   suspension, session revocation, the S-03 reporter (automated with `publiclyAvailable=true`, or manual) and the
   owner alert.
5. If the stored bytes can't be read: the object stays withheld and the answer says `bytes: unavailable`, so the
   owner files by hand.

**Migration 45** (`PLATFORM_SWEEP_2026-11-07_45_cloudflare_notice_withhold.sql`, sha256 `891c9bcd…6564`; rollback
`037d3a38…2f6e`).
- **SENSITIVE** (child-safety, byte authority): one SECURITY DEFINER function `withhold_media_object_v1`, for
  service_role only. It writes migration 24's object fence (`media_object_withholds` and its append-only events)
  and calls `enqueue_media_invalidation_v1()`.
- No table or grant changes. Withhold-only: no byte is deleted, and only the operator releases a withhold
  (`release_media_withhold_v1`, unchanged).
- The rollback drops the function only; every withhold stays in force.
- Proof: `tests/cloudflareNoticeWithhold.pgproof.mjs` on PostgreSQL 17, **7/7**, added to CI. It covers:
  - the negative control (refused without migration 24's tables);
  - withhold, event and invalidation;
  - an idempotent re-paste (no second event or invalidation);
  - a re-withhold after an operator release;
  - refusals (evidence bucket, empty key, bad digest, malformed actor; nothing written);
  - service_role executes and the write lands, while anon and authenticated cannot;
  - the data-preserving rollback.
- **Order at the grant:** migrations 43 → 44 → 45, then the API. Migration 45 needs 24, which is live.

**Tests.** `tests/cloudflareNotice.test.mjs` has 8 tests:
- **Service:** location resolution and refusals; withhold FIRST, then the owner read, the download and the match
  handling, with the exact arguments (provider, `publiclyAvailable`, folder, owner, mime); the idempotent re-paste;
  unreadable bytes; no owner; refusals writing nothing; a withhold failure gives 503.
- **The real privilege route:** the allowlisted shape; root only; an admin refused before anything; a bad location
  refused before the intent; the intent bound to the location digest; with a valid intent, the audit row (digest
  only) before the withhold.

`cs6ObjectFence.test.mjs` classifies the notice's storage read as internal: it reads an object it has already
withheld, only to seal and report it. The privilege contract passes 29/29.

**Portal build:** the screen, route, destination and AccessGate tier changed, so `priv-portal-dist` is rebuilt in
the grant session (as for S-03).

## 5f. S-07 deletion wording → register PS-LEGAL-WEB-113 (P2, fixed-unverified)

Full texts, diffs and the grant step: `legal-226.md`.

**Coordinator route decision (7 Nov), recorded; the owner may overrule it before the grant:**
- never edit the bytes of the noticed v2 r9 texts;
- r10 = r9 plus ONLY the factual deletion correction, with a visible changelog line;
- r10 is the revision that activates, and it does not restart the 30-day notice;
- non-noticed copy is corrected now.

**Where the inaccurate wording actually is** (the brief said "r9 p10/t16"):
- the literal "beta: manual processing" is in the CURRENT policy `privacy:2026-09-05` ("Your choices and rights" ¶2);
- r9 p10 ¶5 and t16 ¶2 say the operator checks records and copies **before** erasure.

Since 2.2.5, erasure is automatic, and verification and the operator alert come after the purge.

**Built on source:**
- **r10** `privacy:2026-11-07.r10:d9d31006a4682a3d` and `terms:2026-11-07.r10:061447ce159b0e4f`:
  - effective date 2026-12-02;
  - each is r9 with one paragraph corrected plus a "Changes in this version" section;
  - catalog `upcoming` = r10, and the r9 documents stay;
  - `release.json` selects r10 with `activationAllowed=false`;
  - `reviewedFinalDocuments=false` until the owner confirms the r10 diff.
- **The three r9 correction notices** (backups, two GIF notices) also list r10. Their hashes are unchanged.
- **`deletion-interim`** (interim notice on the current policy only) corrects "manual processing" until r10 takes
  effect.
- **Grant step L10** (`release-2-2-6/legal-r10-notice.sql` `1315ee24…`, rollback `bfd6e6bc…`, generator
  `860d11b1…`): repoints the live notice record from r9 to r10, keeping both events, the 31-day interval and the
  2026-12-02 date. Its disposable PG17 proof passes 10/10, from the real release-2 step L state.
- **Live precondition** (passive public read, 7 Nov 11:43Z): the notice record is exactly the step-L state.
- **Non-noticed copy:** nothing to change. The server's deletion responses and the client's deletion screens have no
  manual wording, and the client legal archive stays as published.

**Tests:**
- `tests/legalR10Correction.test.mjs` 9/9;
- `tests/legalInterimNotices.test.mjs` 7/7 (+2);
- client `UpcomingPolicy.test.mjs` + `CurrentPolicy.test.mjs` 6/6.

## 5g. S-09 Privacy Policy: automated detection → PS-LEGAL-WEB-114 (P2, deferred to the NCMEC switch-on)

**Checked:**
- the current policy carries `safety-checks-interim` (Arachnid Shield, Cloud Vision, block, seal, suspend, NCMEC);
- r9/r10 p16 describe the same.

**Added now:** `cloudflare-edge-check` (interim notice on the current policy, r9 and r10; sha256 `3913849c…`). It is
minimal, and states that a file Cloudflare finds was already public. Its claims are pinned to the S-04 intake code.

- **Grant precondition:** the owner confirms the tool is ON for Rora's zone, otherwise the notice is dropped.
- **Placement:** a notice, not r10, because r10 is deletion-only.

**Finding against the brief's assumption:** automated reporting DOES change what users are told once it is switched
on. p16 says the operator files each report and the file is not sent with the report, but the S-03 reporter files
automatically and uploads the original. Both sentences are true while it is OFF. The correction notice is staged for
the NCMEC switch-on runbook.

**PhotoDNA:** the licence-bound text is staged in `legal-226.md` only. The test asserts no active PhotoDNA wording.

## 5h. S-10 Feed and Forward read timeouts (iPhone, 6 Nov, #2116): no server cause → no server fix

**Read-only:** Railway HTTP logs for the API, 6 Nov 19:00–19:45Z. That is 1992 requests, all HTTP/2, reduced to
counts in `evidence/round-226/s10-http-window.json`. No IP, user agent, query string, id or body was recorded, and the
raw log was deleted.

**What the logs show:**
- Every iPhone request that reached the API was answered: 200, 201, 204, 304 or 206 media, plus one 400 on
  `calls/active`. No iPhone request returned 5xx, and the slowest iPhone non-stream request was a 5.9 s message send.
- **The Main Feed read never reached the API.** There were 0 iPhone `GET /verses/feed` and 0 preflights in the
  window, while Android made 8.
- **The friends reads were answered.** `GET /rora/main/friends` arrived 4 times (19:28:00Z, :03, :33, 19:29:03),
  each 200 in about 0.2 s. The 30-second spacing looks like client retries after a client-side timeout, but the
  server answered each one at once.
- **Polling while the app is open:** about 23 requests per minute from the iPhone. In 45 minutes:
  - `calls/active` ×174 and `calls/history` ×163 (about every 11 s, about 0.8 s each);
  - `held-text` ×61.

  This is not a timeout cause on the server side, but it is load worth trimming.

**Verdict:** the failure is upstream of the API: the WebView/client request path, or the Cloudflare edge in front of
Railway, which these logs can't see. That is for android (the shared client's read path and timeout/abort handling)
and the iMac. The owner could also check the Cloudflare zone's security events for 6 Nov 19:25–19:40Z, which is an
owner console read.

**Found in passing:** PS-FUNC-API-115 (P3, open). `POST /verses/event` answers 500 for a client-side validation
rejection (Android, 19:44:51Z). Not fixed this round.

## 5i. Android's 2.2.6 binding fold and PS-FUNC-API-115 (task `server-contract-request` / `server-mw6d3j5g-s13aj`)

**Fold (android contract-request #2150, commit `7cffda6c`).**
- The artifacts' sha256 match the dispatch: `185cc781…`, `227e6fa1…`, `04fbc223…`.
- The request has 25 entries, and exactly 3 have current ≠ required. Each required hash equals the bytes at
  `7cffda6c`, and our bindings held the old values:

  | File | Old binding | New binding |
  |---|---|---|
  | `rora-frontend/src/main/MainShell.jsx` | `96d33572…` | `02d3295d…` |
  | `rora-frontend/src/main/sections/FeedSection.jsx` | `ae74ab04…` | `966162c7…` |
  | `rora-frontend/src/verseNav.jsx` | `2a47e387…` | `ec89ba49…` |

- The other 22 entries already equal our bindings.
- No client file is carried on this branch (single writer).
- The 2.2.6 legal selections, prerequisites and `activationAllowed=false` are unchanged.

**PS-FUNC-API-115 fixed (P3 → fixed-unverified).** The `/verses/event` catch maps
`err.code === "SELF_VERSE_EVENT_IDENTITY_INCOMPLETE"` to 400 `{ message }`, the existing rejection shape. Real
failures stay a logged 500. `mainController.js` is bound, so its binding was refreshed (`868d074e…` → `3d53fcf4…`).

`tests/verseEventRejection115.test.mjs` passes 4/4. It runs the exact route block, the real schema and validate, and
the REAL `recordEvent` rejection, and covers:
- the 400 for the coded rejection;
- the four word-matched rejections unchanged;
- a coded database failure still a logged 500;
- success 200, a schema refusal 400 and no session 401, all unchanged.

The negative control on the `5b48bc48` controller fails with "expected 500 to be 400".

**Checks:**
- Whole vitest 4758/4758.
- **On this server-only head,** `checkLegalRelease` shows the 4 expected issues plus `source_mismatch` for exactly
  the 3 folded android files, because the bindings already point at android's bytes (the #282/#283 pattern).
- **On the combined tree** (an archive of `7cffda6c` plus this head's two changed files; android's server
  directories equal `5b48bc48`): only the 4 expected issues, and `assertLegalArtifactIntegrity` passes.

## 5j. iMac #2152 R1–R7 (PS-SAFE-API-756 … PS-SEC-API-762): fixed together (task `server-address-review` / `server-mw6dgzla-qu10t`)

Review: `docs/reports/platform-sweep-2026-10/imac/server-review-5b48bc48.md` @ `4223b0c7` (#2152), carried by #2155 on
`d1fb0eb1`, which accepted the binding fold and the 115 fix.

**Coordinator disposition, recorded:** S-03 uploads the ORIGINAL in-memory bytes. The sealed copy stays unreadable to
the API, private-key custody is unchanged, and a crash without the bytes goes to manual. This supersedes Part 6's
"sealed evidence decrypted in memory" wording.

**R1 — PS-SAFE-API-756 (P0): the Cloudflare notice is a resumable intake.**
- `cloudflareNotice.js` was rewritten around migration 45.
- **One serialized step: `begin_cloudflare_notice_v1`.**
  - It takes an advisory lock on the object, so two FIRST callers are serialized (FOR UPDATE cannot lock an absent row).
  - It withholds the object.
  - It creates or resumes the ONE intake for this withhold episode, with a 120 s claim.
  - A completed intake answers its outcome. A live claim answers in_progress.
- **Owner lookup.** A failed lookup is NOT ownerless: the intake stays `open` and the answer is `incomplete` (paste it
  again). Only an empty answer is `absent`.
- **Bytes.**
  - Missing bytes (Storage 404) go to `manual`, with the owner alert.
  - A failed read is `incomplete`; on the 3rd attempt it goes to `manual`.
  - The alert is retried and names the intake and the reason only.
- **Handling.**
  - The evidence id is recorded (`handling`) BEFORE the normal match handler runs; the handler now accepts a fixed
    `evidenceId`.
  - On resume, `knownContentAttemptState` decides:
    - the attempt left a record (a recorded match, the 04 fallback, the bucket pending record or the local spool):
      `handled`, with no second case;
    - it left nothing and is older than 15 min: run again with a NEW evidence id;
    - it is newer than that: `in_progress`;
    - the state cannot be established: `incomplete`, and nothing runs.
- **Portal.** `CloudflareNoticeScreen.jsx` reports `handled`, `already_handled` (handled or manual), `in_progress`,
  `incomplete` and `manual` truthfully. It no longer says "handled before".
- **Migration 45 was corrected before any apply** (it was never applied):
  - **Adds:** table `cloudflare_notice_intakes` (RLS on, no policy, service_role SELECT only, writes through the
    functions only; unique per withhold episode) and the functions `begin_`, `advance_cloudflare_notice_v1` and
    `known_content_attempt_recorded_v1`.
  - **Keeps:** `withhold_media_object_v1` unchanged.
  - **Rollback:** drops the functions, and drops the table only when empty (locked first). Withholds and events stay.
  - **sha256:** `f06f5b3c34cdad41caec0a8e2a1e695aca06929554f9bbd1be7ce17acd722d24`; rollback
    `8c35c5d0338bb2e44b34c044824ffdf3785d59725e6283af776a4349190fb63d`.
  - **Sensitivity:** SENSITIVE (child-safety, byte authority; pre-approved).
- **PG17 proof `cloudflareNoticeWithhold.pgproof.mjs` 12/12:**
  - negative controls;
  - the first notice;
  - **two connections submitting first concurrently: one intake, one withhold event, one claim, the other busy;**
  - resume after a failure note;
  - the claim fence and lease;
  - every transition;
  - a new episode after release;
  - the attempt check;
  - refusals that write nothing;
  - service_role runs and reads (D-066-style), anon and authenticated get neither, and service_role cannot write the
    table directly;
  - both rollback branches.
- **Tests:** `tests/cloudflareNotice.test.mjs` 14 (the service plus the route):
  - the iMac's two fixtures;
  - each interruption point (before the evidence record, after it, after the handler);
  - concurrent first submissions;
  - bytes gone;
  - repeated failures;
  - the alert carries no path.

**R2 — PS-SAFE-API-757 (P1): NCMEC answers are strict.**
- `parseNcmecResponse` takes only a whole, well-formed `<reportResponse>` or `<reportDoneResponse>` with an explicit
  numeric `responseCode`. An empty or missing code, a truncated document or another root gives null.
- `interpretNcmecAnswer` counts success only for HTTP 2xx, plus the operation's own root (docs §6.1–6.5: `/finish` →
  `reportDoneResponse`, the others `reportResponse`), plus code 0, plus the same report id (for `/submit`, a
  well-formed new id; for `/upload`, a fileId and an MD5 too).
- A definite refusal is a non-zero code in a 2xx/4xx answer, or a 4xx with no body. Everything else is `unknown`.
- An unknown `/finish` stays `described`, and recovery finishes it.
- Tests (`ncmecReporter.test.mjs`):
  - the iMac's 503 fixtures;
  - the full state transition (a malformed finish leaves `described` with no alert, then a valid one finishes);
  - a production finish carrying another report's id is not recorded as the external report;
  - a submit with no id or an upload for another report hands over and retracts.

**R3 — PS-SAFE-API-758 (P1): a failed initial claim is handed to the owner, truthfully.**
- A database error is told apart from an ineligible case. Claims are retried (250 ms, then 1 s) while the bytes are in
  memory; then the case is handed to the owner with the alert retried. The case's report state stays NULL, so
  recovery never starts it later, which avoids a duplicate behind the owner's back.
- The outbox alert now reads the CASE's `ncmec_report_state` (`reportStatusLine`), not the configuration:
  - NULL gives "No automated report was started … file it";
  - claimed through described gives "being filed";
  - `finished` and `manual` each say so;
  - an unreadable state gives "check the portal".
  This covers a case recorded by match recovery after the bytes were gone.
- Tests: the iMac's fixture, retry-then-success, an ineligible case versus a database error, and the alert texts.
- 20/20.

**R4 — PS-SAFE-API-759 (P1): clearance and forward reuse respect matcher readiness and generation.**
- `admissionStage.js` reuses a remembered clearance (the owner's own, or a forward's source) only while every enabled
  matcher that scans the items reports `ready`.
- The clearance matcher set names a matcher with its runtime generation. PhotoDNA's is `photoDnaGeneration(pins)`, a
  digest of `PHOTODNA_RUNTIME_PINS`, so replaced pins never reuse an old verdict.
- Arachnid's matcher set (`v1:arachnid_shield`) is unchanged, so live clearances are unaffected. Video and class
  routing are unchanged.
- `tests/knownContentReuseReadiness.test.mjs` 5:
  - ready → not ready → ready;
  - the iMac's partial-restart fixture with the real adapter;
  - stale pins;
  - forward reuse;
  - class routing.
- The neighbouring admission suites stay green: 73 tests in 7 files.

**R5 — PS-FUNC-API-760 (P2): incoming calls.**
- `getIncomingCalls` reads the recipient's own thread memberships first (paged, bounded; beyond the bound it answers
  unavailable, never a silent omission).
- It then reads ringing calls only in those threads, per chunk of 150, excluding the account's own calls, newest
  first, merged, and only then applies the 50 bound.
- Every gate (access, contact, minor rule, lifecycle) is unchanged.
- `callIncoming226.test.mjs` 8, including the iMac's fixture and own-calls / 400-thread chunking.

**R6 — PS-LEGAL-API-761 (P2): deletion alerts.**
- An exact count of ALL awaiting reviews (the health signal) is separate from a bounded read (200, oldest first) of the
  UNALERTED ones. Older alerted reviews can no longer starve a new first alert.
- `deletionVerificationAlert.test.mjs` is rewritten on the realistic `memoryTables` stand-in, which honours `limit`
  and exact counts. 6 tests: the iMac's 200 + 1 fixture, 450 alerted 200/200/50 over three runs, and an unreadable read
  failing closed.

**R7 — PS-SEC-API-762 (P1): a held account on lookup failure.**
- `/pullUser` (`identityService.searchUser`) establishes the hold for any non-self viewer before answering. Held gives
  404. Unreadable gives **503 with no account fields**.
- Self-view and restored accounts are unchanged.
- `deletionHoldVisibility.test.mjs` 11.

**The iMac's own fixtures run on this tree** (`evidence/round-226/imac-2152-fixtures-on-fix.txt`): all 8 reproductions
now FAIL (none of the defects reproduces):
- R2: the parser returns null;
- R3: `claim_unavailable`;
- R4: held;
- R5: the call is listed;
- R6: the alert is sent;
- R7: 503;
- the two R1 stubs: they model the old single withhold call, which no longer exists; the corrected behaviour for the
  same scenarios is asserted in `cloudflareNotice.test.mjs`.

**Bindings:** `callService.js` and `identityService.js` were refreshed (357 bindings, `activationAllowed=false`). The
other changed files are not bound. `checkLegalRelease` shows the 4 expected issues plus `source_mismatch` for exactly
the 3 folded android files (the #283 pattern, as at `d1fb0eb1`).

**Other checks:**
- Whole vitest **4782/4782** (`evidence/round-226/whole-vitest-226-r2152.json`).
- Admin portal build ok (check_go go).
- Migrations 43 and 44 unchanged.
- `legalInterimNotices` pins the withhold inside `begin` (the notice's claim stands).
- `childSafetyL1Stage`'s bucket pin now lists the attempt check's one READ of the evidence bucket. The handler still
  writes only through `putExactlyOnce`.

## 5k. iMac #2159 on 270b7815: the remaining 756 and 757 boundaries (task `server-address-review` / `server-mw6epyod-86370`)

Review: `docs/reports/platform-sweep-2026-10/imac/server-review-270b7815.md` @ `2274c144`.
- **Accepted on source** (fixed-unverified, carried unchanged): R3–R7 (758–762), the binding fold and 115.
- **Corrected here:** the remaining R1a, R1b and R2 boundaries.

**R1a (756): completion only on the handler's ACTUAL outcome.** `cloudflareNotice.js` step 7 now marks the intake
`handled` only when the handler recorded the case, or left a durable record recovery replays (the evidence bucket or
the database fallback):
- **A record only in this host's spool:** `pending_recovery`. The intake stays `handling`; a later re-paste finishes
  it once recovery moved the record.
- **Nothing durable** (`memory_only`/`none`): the worker that observed it (holding the claim) puts the intake back
  to `open` (`match_not_durable`). The next paste runs a NEW attempt with a NEW evidence id. That is safe because this
  worker has finished, so no other attempt can be writing. After 3 attempts it goes to `manual` with the owner alert.
- **Proven with the REAL `createMatchHandler`** (the iMac's fixture): every durable path fails (the store, the
  database fallback, an unwritable spool), and the intake goes incomplete → incomplete → manual with 3 distinct
  evidence ids. It is never `handled`.

**R1b (756): one writer per intake; a delayed worker is fenced at the side-effect boundary.**
- **The guard.** The match handler takes an optional `guard`. The intake passes a heartbeat (migration 45's new
  `heartbeat` transition, under the live claim, which also extends it). The handler asks the guard immediately before
  each durable side effect (storage writes, the record, the report). A lost claim stops it there, returning
  `aborted`, with nothing further written. Admission passes no guard, so it is unchanged.
- **No replacement.** A handling attempt is never replaced: `handling → handling` is now refused, and a new attempt
  starts only from `open`. A re-paste of an attempt whose worker never reported back takes the claim, so that worker's
  next heartbeat fails. Then:
  - durable record: `handled`, with no second case;
  - spool only: `in_progress`;
  - nothing, within 15 min of the last activity: `in_progress`;
  - nothing, after that: `manual` (the owner checks Safety cases first, then finishes by hand);
  - the state cannot be established: `incomplete`, with nothing decided.

  A second handler is never started.
- **Proven:**
  - **the iMac's delayed-worker fixture:** the second paste answers manual with no handler; the first resumes, its
    guard fails and it returns `stopped`; 0 cases;
  - **the real handler with a lost guard:** zero storage writes, records or reports;
  - **the real handler with a held guard:** heartbeats at `durable` and `record`.
- **Residual:** a worker that passed a heartbeat and then stalls past its claim before the next write is the narrow
  window left. The 600 s claim, the heartbeat at each stage, and a hand-off only after 15 min of inactivity bound it.

**R2 (757): a strict XML reader.** `parseStrictXml` is in-house: no XML dependency exists, and a dependency update is
not a relay action. It is bounded (64 KB, depth 16, 512 nodes) and requires well-formedness:
- one root and matched tags;
- quoted, unique attributes;
- only the 5 predefined and numeric character references;
- nothing after the root except whitespace or comments.

A DTD, an entity declaration, CDATA or any processing instruction other than the declaration refuses the document, so
no external entity can ever be resolved. Comments are skipped, never read as fields. `parseNcmecResponse` takes only
UNIQUE DIRECT-CHILD, text-only fields, with an explicit numeric code; anything else is null and stays recoverable.

**Tests (`ncmecReporter.test.mjs` 23, +3):**
- the iMac's three bodies (unclosed child, duplicate codes, commented-out success then a refusal for another report)
  through the full production-mode reporter: `described`, `not_reported`, no hand-off;
- 15 refusal shapes and the documented shapes;
- a 5102 for another report stays recoverable, while the same report's 5102 finishes.

**Migration 45 (still never applied):**
- `heartbeat` and `handling → open` (claim holder only) are added; `handling → handling` is refused; `begin` returns
  `lastActivityAt`.
- sha256 `8eab2c997e9328acf42b4231ed0edd0be8930a8e468630455c1aa4d1f3381576`; the rollback is unchanged
  (`8c35c5d0…`). SENSITIVE.
- **PG17 13/13,** with two new checks:
  - **resumed handling on two connections:** the later claim fences the delayed worker; its heartbeat, completion and
    reopen are refused; a replacement attempt is refused; manual;
  - **the worker's own non-durable result:** reopened, then a new evidence id only.

**The iMac's fixtures on this tree** (`evidence/round-226/imac-2159-fixtures-on-fix.txt`): all 3 new defect
assertions FAIL:
- R1a: incomplete, not handled;
- R1b: the second paste is manual, not handled;
- R2: never finished.

**Bindings:** no bound file changed in this delta. `checkLegalRelease` shows the 4 expected issues plus the 3 folded
android files (#283 pattern).

**Other checks:**
- Whole vitest **4788/4788** (`evidence/round-226/whole-vitest-226-r2159.json`).
- `cloudflareNotice.test.mjs` 17.
- Admin portal build ok (check_go go).

**CI (the iMac's note):** at `270b7815`, Baseline run 42373765807's Frontend Lint And Build failed only on the 3
folded client bindings, the same root cause as #282/#283. This is a server-only head: the coordinator decides the
disposition, and the combined release head must be green on every job.

## 5l. iMac #2163 on e3a7c0f6: the last 756 and 757 edges (task `server-address-review` / `server-mw6fcilb-fzhkq`)

Review: `docs/reports/platform-sweep-2026-10/imac/server-review-e3a7c0f6.md` @ `d74730f0`. The coordinator's rule
(directive) is applied exactly. Accepted facets carry: 758–762, the fold, 115, R1b's guard, the first-intake
serialization, the strict XML reader and same-id 5102.

**756: an ambiguous outcome is never "no write".**
- **The worker marks the attempt unresolved.** A handler result that is not proven durable (no recorded case; no
  bucket or database record) can hide a committed record behind a lost reply. The worker marks the attempt
  **unresolved** (new state) and **keeps its evidence id**. It no longer reopens the intake with a new id.
- **The next paste reconciles by that SAME id** (`knownContentAttemptState`):
  - recorded or durable: `handled`, with no second case;
  - unreadable: `manual`, with the text "a case MAY already exist: check Safety cases first", never "no case";
  - only in the spool: wait;
  - positively proven absent (database none, bucket 404, spool absent): a new attempt with a new evidence id, at most
    3 attempts.
- **Migration 45 fences the replacement in the same transaction.** `unresolved → handling` is refused when a recorded
  OR fallback row exists for the old id (`cloudflare_notice_attempt_recorded`), and within 120 s of the unresolved
  moment (`cloudflare_notice_attempt_settling`).
- **Two bugs the new proofs found, both fixed:**
  - `begin` bumped `updated_at` when issuing a claim. The settle check would always refuse, and re-pastes would keep
    restarting the 15-min orphan window. Issuing a claim is now not activity.
  - A constraint forbade an unresolved intake from holding the claim it needs to reconcile.
- **ONE claim duration.** `NOTICE_CLAIM_SECONDS = 600` in the service for begin, handling and every heartbeat. Both
  SQL functions default to 600. The report says 600. The heartbeat used to pass 120; this is fixed and pinned by a
  test that reads the calls and the SQL text.
- **Migration 45 (still never applied):**
  - sha256 `18573d0e34767abfbc856f13bc55001876d468cc5c1c092846b38acdb6307747`; the rollback is unchanged
    (`8c35c5d0…`). SENSITIVE.
  - **PG17 13/13 → 14/14,** with these checks added:
    - **committed write, lost reply:** a fallback row, then an evidence row, refuse any replacement, then reconcile
      to handled; ONE case;
    - **proven-absent replacement only after the settle,** measured from the unresolved moment (a claim doesn't move
      it), with the 600 s defaults.
- **Tests (`cloudflareNotice.test.mjs` 19):**
  - **the iMac's committed-write / lost-reply / unreadable-status fixture,** with the real handler: incomplete
    (unresolved, same id), then manual "may exist"; one handler call; ONE case;
  - **readable status:** handled with no second case; proven absent: in_progress inside the settle, then a new id;
    a database row refuses it;
  - **the one-constant pin.**

**757: identity before completion.**
- `interpretNcmecAnswer` requires the expected report id for EVERY completion code: 0, 5102 (already finished) and
  5101 (already retracted). A missing or different id is `unknown` and stays recoverable, never finished.
- Other codes are refusals, unchanged.
- Test (`ncmecReporter.test.mjs` 24):
  - the iMac's fixture (production `described`, 5102 with no reportId) and a 0 with no reportId: `described`,
    `not_reported`, no hand-off;
  - a 5101 retract without an id is not taken as retracted;
  - a refusal without an id stays a refusal.

**The iMac's fixtures on this tree** (`evidence/round-226/imac-2163-fixtures-on-fix.txt`): both new defect assertions
FAIL.
- R1 now answers `match_outcome_unknown` with the intake unresolved and the same id. It is no longer reopened, and
  the next paste reconciles it.
- R2 is not finished.

**Bindings:** no bound file changed. 357 bindings; `activationAllowed=false`.

**Whole vitest:** 4791/4791 (`evidence/round-226/whole-vitest-226-r2163.json`).

**CI:** the coordinator's disposition for e3a7c0f6 is recorded: Frontend Lint And Build red solely on the 3 folded
android bindings is accepted for the server-only head. Every other required job must be green, and so must the
combined head.

## 5m. iMac #2167 on 68448e90: unresolved read failures count toward the hand-off (task `server-address-review` / `server-mw6fz594-3kcam`)

Review: `docs/reports/platform-sweep-2026-10/imac/server-review-68448e90.md` @ `58348271`.
- **Accepted on source:** 757 (identity before completion).
- **Carried:** 758–762, the fold, 115, and the 756 reconcile, one-case and one-claim corrections.

**What was left (756):** while reconciling an UNRESOLVED attempt, a failed owner or media read called
`incomplete()`, which wrote an `open` failure note. Migration 45 refuses `unresolved → open`, the service swallowed
the error, and the answer said attempt 2 while the stored count stayed 1. So repeated pastes never reached the
3-attempt manual hand-off.

**Fixed:**
- **Migration 45 (never applied):** the failure note is allowed IN the unresolved state (`unresolved → unresolved`).
  It counts the attempt, records the failure and releases the claim. The evidence id and every safeguard stay: the
  database row check, the settle window (the note is activity, so the window restarts), and the 600 s claim.
- **Service:** `incomplete()` writes the note for the state the intake is in (open stays open, unresolved stays
  unresolved) and answers only a count that was actually saved. The old ambiguous-result reopen is NOT restored.
- **Migration 45:** sha256 `ea0750fee13516aacbc6763962fc672ed22a5ca912f9fae60c10584ab33404c1`; the rollback is
  unchanged (`8c35c5d0…`). SENSITIVE.

**Proof:**
- **Service (`cloudflareNotice.test.mjs` 21, +2):**
  - the owner-read and media-read variants: an unresolved attempt with 1 attempt, then a read failure gives
    `incomplete`, attempts 2 (saved, same evidence id, claim released), then `manual` with the owner alert; one
    handler call, one alert;
  - the open-state retry unchanged: open, open, manual.
- **PG17 `cloudflareNoticeWithhold.pgproof.mjs` 15/15 (+1):**
  - the note keeps `unresolved` and the evidence id, counts, and releases the claim;
  - it requires a failure, and `unresolved → open` is refused;
  - the replacement then waits for the settle again;
  - manual is still reachable, with attempts 3.
- **The iMac's fixtures on this tree** (`evidence/round-226/imac-2167-fixtures-on-fix.txt`): both new defect
  assertions FAIL. Their two corrected-case checks and the supplied suites pass.
- **Whole vitest:** 4793/4793 (`evidence/round-226/whole-vitest-226-r2167.json`).
- **Bindings:** no bound file changed.

## 5n. Android contract-request #2179: the sealed-facts proof expectation (task `server-contract-request` / `server-mw6wedc5-jc63w`)

**Context:**
- The iMac passed `b6efd663` (#2171).
- Android incorporated it (#2173) and ran every required hosted job on its candidate `f1243f8e`: 9/10 green.
- Security Node Suites (run 42413999925, job 128528026958) stopped at its first proof:
  `childSafetyL1Evidence.pgproof.mjs:189` deep-equals the sealed request facts and did not expect `matchDetails`.
- That field is round 2.2.6 S-02's intended change: `matchHandling.js` seals each matcher's own answer with the bytes.
  The CI job stopped at the first proof, so the rest of the chain had not run.

**Fixed (PS-FUNC-INFRA-484, android's register id):**
- The proof's exact expectation now includes `matchDetails: [{ provider: "arachnid_shield", classification: "csam" }]`.
- It is still a strict deep-equal.
- Every metadata, encryption and privacy assertion is unchanged: the facts open only with the private key, without
  decrypting the image, and a different key is refused.
- No product code changed.

**The complete Security Node Suites chain, run locally exactly as CI runs it:**
- `node --test infra/release/ciGate.test.mjs` 11/11;
- **all 32 proofs PASS** on disposable `postgres:17`. `childSafetyL1Evidence` is 28 checks; the others carry their own
  counts, among them `cloudflareNoticeWithhold` 15, `ncmecReportState` 11 and `photoDnaRuntimeBucket` 9. No further
  stale assertion exists. Results in `evidence/round-226/security-node-chain.txt`.
- Whole vitest carries from `b6efd663` (4793/4793): only this proof file changed, and it is not a vitest file.
- No bound file changed.

## 5o. Release 2.2.6 assembled (task `server-assemble` / `server-mw6wr58h-k8070`)

**R** is the head of the new `server/platform-sweep-226-r` (the release-source handoff names the SHA).

**Inputs:**
- live `868614a3` (prod-pin);
- server `42eb6073` (iMac #2184);
- client `6e479c01` (#2185, 10/10 green);
- iOS `2578550d` (#2145).

**Commits above the client:**
- `afe55ad9`: the 7 iOS native files by path;
- `16d75ba3`: `reviewedFinalDocuments` true, the owner's 7 Nov r10 confirmation;
- `18b689d1`: the portal dist rebuilt from the reviewed source under check_go, deterministic;
- then docs only.

**Checks:**
- Whole vitest 4793/4793 on the final tree.
- Security Node: ciGate 11/11 and 32/32 PG17 proofs.
- Web and portal builds pass.
- `checkLegalRelease` shows the 4 expected issues with no source mismatch; integrity passes.
- L10 regenerates to the same hashes.

**The proposal:** `release-proposal-2-2-6.md`. Evidence: `evidence/release-2-2-6-assembly/`.

Nothing is deployed or applied. Hosted CI on R must be green on every job, which P0 checks.

## 5p. PS-SAFE-DB-116 (P1): migration 43's verify and rollback vs live storage delete protection (task `server-urgent` / `server-mw6yn6xs-kt0a2`)

**Why:** the owner's release 2.2.6 grant stopped in P0 at 7 Nov 22:02Z and applied nothing (owner request #2188;
receipt `~/rora-ps-release22/wt/…/evidence/release-2-2-6-application.md`, local to the operator checkout). Live
`storage.objects` and `storage.buckets` carry Supabase's statement-level `BEFORE DELETE` triggers
`protect_objects_delete` / `protect_buckets_delete` → `storage.protect_delete()`. They raise 42501 *"Direct deletion
from storage tables is not allowed"* unless `storage.allow_delete_query` is `'true'` (the trigger body). Supabase's
storage announcement says the trigger rejects DELETE unless that session flag is set, and that the Storage API sets
the flag automatically
(https://supabase.com/blog/supabase-storage-performance-security-reliability-updates).

So the verify `babab905` stops at its anon `DELETE` probe, which has no exception handler, and never raises
`migration_43_verify_passed`. The rollback `cba3dd0e` is refused by the same trigger. The repo proof had modelled
storage without the triggers, so it stayed green. My 5 rollback note ("a storage build that forbids a direct
bucket DELETE also refuses") described that refusal but did not make the rollback work.

**Live facts** (audit role `rora_audit_ro`, `BEGIN … READ ONLY`, 7 Nov 22:24Z; every query is in
`evidence/round-226/m43-storage-catalog.mjs`, results beside it). The audit role has no storage-schema usage, so it
read only `pg_*` catalogs by OID and the privilege-inquiry functions. Names, booleans, digests and counts only:
- both protect triggers are enabled, statement-level, `BEFORE DELETE`. The `protect_delete()` source md5 is
  `998d324e`, and the trigger definition md5s are `50288cfc` (buckets) and `45c5692d` (objects). All three equal
  the grant's replica byte for byte;
- 0 policies on `storage.buckets` and on `storage.objects`;
- `postgres`, anon, authenticated and service_role hold SELECT/INSERT/UPDATE/DELETE on both tables;
- `authenticator` can assume exactly anon, authenticated and service_role. `postgres` (NOSUPERUSER, BYPASSRLS,
  PostgreSQL 17.6) can `SET ROLE` to all three, and is in `pg_read_all_data`;
- no database or role default sets `storage.allow_delete_query`;
- buckets are referenced by `objects`, `s3_multipart_uploads` and `s3_multipart_uploads_parts`, all NO ACTION.

**Fixed (coordinator items 1–4):**
1. **Verify, now `f2050d4a…`** (superseded by 5q: `fbeb0777…` walks the full role closure). It covers every non-backend role: anon and authenticated, plus any other role
   `authenticator` can assume, except service_role. If the identity cannot assume one of them, it stops with
   `migration_43_verify_cannot_assume_<role>`. Each role must fail to list, upload, update and delete in the
   bucket, twice, inside the rolled-back transaction:
   - **trigger active** (flag `'false'`): a refused DELETE counts as refused;
   - **trigger bypassed** (flag `'true'`, transaction-local): only grants and RLS may refuse. A 42501 while the role
     holds the DELETE grant fails as `…_delete_refused_by_trigger_not_rls`.

   Controls run as the migration identity. While active, its own DELETE of a control row tells whether the
   protection is `present` or `absent`; this is reported, not required. While bypassed, the same DELETE must remove
   exactly that row, or the verify fails as `migration_43_verify_delete_bypass_ineffective`. Then service_role
   must read the probe. It ends with
   `NOTICE migration_43_verify_roles: anon,authenticated; delete protection: present`, then
   `NOTICE migration_43_verify_passed`, then `ROLLBACK`. Error names keep the old prefix with the mode appended,
   e.g. `migration_43_verify_anon_can_list (trigger bypassed)`.
2. **Rollback, now `fe5c5d52…`.** It takes the lock first (`storage.objects` SHARE ROW EXCLUSIVE, then the bucket
   row FOR UPDATE). It refuses with `…_bucket_not_empty` when an object exists, and with
   `…_bucket_has_unfinished_uploads` when an `s3_multipart_uploads` row exists. Only then does it set
   `storage.allow_delete_query` transaction-locally, delete the one bucket row, and clear the flag straight after.

   That flag is the opt-in the trigger itself defines, and the one the Storage API sets for its own deletes. The
   API's bucket delete likewise refuses a non-empty bucket. The equivalent operator alternative is the Storage
   API's bucket delete with service authority. It needs the service key, so it is an operator step, never a relay
   one.
3. **Forward unchanged:** `6dbad947…406c6`. It only inserts, and it applies on the live shape (grant replica, and
   the proof below). Its rollback comment is still true.
4. **Proof:** `tests/photoDnaRuntimeBucket.pgproof.mjs` is now **18/18** (was 9). Output is in
   `evidence/round-226/ps116-migration43-pgproof.txt`.
   - **Stand-in:** `protect_delete()` and both triggers, md5-asserted equal to live; RLS on both tables; an
     `s3_multipart_uploads` stand-in; `authenticator`; and the migration identity run as `operator`, NOSUPERUSER
     and BYPASSRLS as live. The superseded files are kept as sha-asserted fixtures in
     `tests/fixtures/migration43-superseded/`.
   - **RED:** the old verify stops at the trigger with no pass notice. The old rollback is refused even on an empty
     bucket.
   - **GREEN:** the new verify passes with protection `present` and leaves nothing behind or set. The new rollback
     refuses while files exist, refuses while a multipart upload is unfinished, waits on an upload in flight and
     then refuses, and removes only the empty bucket. Afterwards the flag is off and the protection is intact.
   - **Compatibility:** without the triggers, the new verify passes and reports `absent`, and the new rollback
     works. The old verify also passed there, which was the old proof's blind spot.
   - **Exposure controls:**
     - list and upload exposures are caught in the active pass;
     - a policy that opens the bucket only once the flag is on survives the active pass and is caught in the
       bypassed one;
     - a protection that ignores the flag is caught (`…_bypass_ineffective`);
     - a protection that refuses anon even with the flag set is caught (`…_refused_by_trigger_not_rls`);
     - a revoked anon DELETE grant counts as refused, because grants alone protect;
     - an extra BYPASSRLS role granted to `authenticator` is caught as `can_list`, and stops the verify with
       `cannot_assume` once the identity loses it.

   A delete-only exposure cannot be built separately: a `DELETE … WHERE` needs SELECT visibility under RLS, so
   the list check meets it first. The delete check is defence in depth.
5. **The grant's own method, re-run** (`evidence/round-226/m43-replica-proof.mjs` → `m43-replica-proof.txt`): its
   exact replica (`m43-live-shape-replica.sql`, copied unedited from the grant's `p0/proof43-replica.sql`) and
   `psql -X -v ON_ERROR_STOP=1` as `operator`.

   | Script | Live shape | Control (protect triggers dropped) |
   |---|---|---|
   | Forward `6dbad947` | exit 0 | exit 0 |
   | Old verify | exit 3 at the trigger | passes |
   | New verify | exit 0, `migration_43_verify_passed`, protection `present` | exit 0, protection `absent` |
   | New rollback, object present | exit 3 `bucket_not_empty` | exit 3 `bucket_not_empty` |
   | Old rollback, empty bucket | exit 3 at the trigger | exit 0 |
   | New rollback, empty bucket | exit 0, bucket removed, `media` kept; a re-run is a no-op | exit 0, bucket removed, `media` kept |

**Checks:**
- Security Node chain locally: ciGate 11/11 and all 32 PG17 proofs PASS, `photoDnaRuntimeBucket` now 18 checks (`evidence/round-226/security-node-chain-ps116.txt`).
- Whole vitest: 4793/4793 (`evidence/round-226/whole-vitest-226-ps116.json`); no vitest file changed.
- `checkLegalRelease`: the 4 expected pre-activation issues plus the 3 standing android `source_mismatch` (MainShell, FeedSection, verseNav: the accepted server-only-head disposition); 357 bindings, `activationAllowed=false`. No 43 file is bound.

**For the release:** the 43 verify and rollback hashes change, so R2.2.6 `72e9a814` and its grant are superseded for
43. A re-assembled R, CI on it, and a fresh owner grant with a fresh P0 are needed. That P0 includes the Railway
login refresh (blocker 1 of the stop) and must read the restore point again. The new hashes are in
`evidence/round-226/migration43-sha256.txt`. Nothing was applied or deployed. No variable was touched and no
user was emailed.

## 5q. iMac #2192 on 1526317c: PS-SEC-DB-763 (P2), the verify's role closure (task `server-address-review` / `server-mw6zprgq-s41jw`)

**Finding (accepted):** the `f2050d4a` verify built its targets from `authenticator`'s *direct* `pg_auth_members`
rows, plus anon and authenticated. PostgreSQL 16+ allows `SET ROLE` through any chain of memberships whose SET
option is true, whatever INHERIT says. So a role reachable through a chain was never checked. Example:
`GRANT api_nested TO anon WITH INHERIT FALSE, SET TRUE`. The 22:24Z catalog query had the same direct-only blind
spot. The iMac reproduced it on PGlite (PostgreSQL 18.6, WASM); I reproduced it on PostgreSQL 17 (below). No
live exposure: see the closure read.

**Fixed (verify only):**
- New verify `fbeb0777…` (full hash in `evidence/round-226/migration43-sha256.txt`). Forward `6dbad947` and
  rollback `fe5c5d52` are unchanged, and so are the accepted trigger-active/bypassed logic and the rollback.
- **Targets** = anon + authenticated + the SET-enabled closure of the API connection roles:
  - `authenticator` (PostgREST);
  - `supabase_storage_admin` (the Storage API, the main path to the bucket).

  The closure comes from a recursive walk over `pg_auth_members` edges with `set_option`. service_role is
  excluded, and so is anything reachable only through it (backend authority). PostgreSQL < 16 stops with
  `migration_43_verify_requires_postgres_16`, because there is no SET option to walk; live is 17.6.
- **The migration identity** must pass `pg_has_role(current_user, r, 'SET')` for each target (was `MEMBER`).
  Otherwise the verify stops with `migration_43_verify_cannot_assume_<role>`.
- **Truthful refusals:** a target may hold no storage privileges at all (live `authenticator` has no storage
  USAGE). A 42501 on list, update or bypassed delete counts as refused only when the role really lacks that table
  privilege or the schema USAGE. Privileges are checked by OID, so the check cannot itself fail on the schema. A
  role that holds the privilege and still gets 42501 stops the verify (`…_list_refused_unexpectedly`,
  `…_update_refused_unexpectedly`, `…_delete_refused_by_trigger_not_rls`).

**Live closure** (audit role, `BEGIN … READ ONLY`, 7 Nov 22:45Z and 22:48Z):
- **Two derivations, which agree.** `evidence/round-226/m43-role-closure-catalog.mjs` cross-checks the
  recursive walk against `pg_has_role(seed, r, 'SET')` over every role:
  - `authenticator` reaches anon, authenticated and service_role;
  - `supabase_storage_admin` reaches authenticator, anon, authenticated and service_role;
  - anon, authenticated and service_role are members of nothing.
- **The refreshed receipt** (`m43-storage-catalog.mjs`) now uses the verify's exact walk. Its targets are anon,
  authenticated and authenticator, all non-BYPASSRLS; postgres can SET each; authenticator has no storage USAGE.
- **Expected live notice:** `migration_43_verify_roles: anon,authenticated,authenticator; delete protection:
  present`.
- Names and flags only.

**Proof:** `tests/photoDnaRuntimeBucket.pgproof.mjs` is now **21/21** (`evidence/round-226/ps763-migration43-pgproof.txt`).
- **Stand-in:** it now has the live closure: `supabase_storage_admin` holds authenticator and the API roles, and
  operator is a member of authenticator. The superseded `f2050d4a` verify is kept as a sha-pinned fixture.
- **Indirect and non-inheriting:** `api_nested` (BYPASSRLS) is granted to anon `WITH INHERIT FALSE, SET TRUE`.
  - `pg_has_role('authenticator','api_nested','SET')` is true.
  - As session `authenticator`, `SET ROLE api_nested` reads the private probe.
  - **RED:** the `f2050d4a` verify passes.
  - **GREEN:** the new verify stops with `api_nested_can_list (trigger active)`.
- **SET-disabled sensitivity:** with `INHERIT FALSE, SET FALSE` the role is not assumable ("permission denied to
  set role"), is not enumerated, and the verify passes. With `INHERIT TRUE, SET FALSE` plus a policy `TO
  api_nested`, the policy applies to anon, and the verify catches it as `anon_can_list`.
- **Boundaries:**
  - a role reachable only through service_role is not a target, and the verify passes;
  - a role granted to `supabase_storage_admin` is a target. If the identity cannot SET it, the verify stops with
    `cannot_assume`; once the identity can, it is caught as `can_list`;
  - a direct extra role on authenticator is still caught;
  - a 42501 list refusal despite SELECT stops the verify.
- **Carried unchanged:** every trigger, bypass and rollback check.

**The grant's method re-run** (`m43-replica-proof.txt`): the grant's replica, unedited, plus the live closure.
- The new verify exits 0 on both variants, with roles `anon,authenticated,authenticator` and protection present or
  absent.
- The old verify and old rollback are red on the live shape; the rollback rows are unchanged.

**Checks:**
- Security Node chain locally: ciGate 11/11 and all 32 PG17 proofs PASS, `photoDnaRuntimeBucket` 21 checks (`evidence/round-226/security-node-chain-ps763.txt`).
- Whole vitest carries 4793/4793 from 1526317c: no vitest or product file changed.
- `checkLegalRelease`: unchanged: the 4 expected pre-activation issues plus the 3 standing android `source_mismatch` (accepted server-only-head disposition); no bound file, `shared`, client, infra or workflow file changed; 357 bindings, `activationAllowed=false`.

**For the release:** unchanged from 5p, except that the verify hash is now `fbeb0777`. R2.2.6 stays superseded; a
re-assembled R needs CI and a fresh grant/P0.

## 5r. Release 2.2.6 re-assembled, revision 2 (task `server-assemble` / `server-mw7081ua-sl16n`)

**Why:** revision 1's R `72e9a814` is superseded for migration 43 (5p, 5q). The iMac passed `1d81fa09` (#2196),
and the coordinator approved a re-assembly that carries everything else unchanged.

**How:**
- R stays on `server/platform-sweep-226-r`, fast-forwarded from `72e9a814` (no force push).
- The product commit `a5dec546615e49d0a412d42437ab266d3f3b6870` is a two-parent merge (`72e9a814`, `1d81fa09`), written with git plumbing; the checkout
  was not touched.
- `git merge-tree` conflicted only on three server docs (context, round-226, the proposal). Their R copies were
  byte-identical to the server branch's `2e84a834`, so the server side, which supersedes them, was taken.
- The product delta over `72e9a814` is exactly the 6 migration 43 files: verify, rollback, pgproof and 3 fixtures.
- Docs only on top.

**Trees** (`evidence/release-2-2-6-reassembly/assembly-inputs.json`):
- `backend-logic` (except the dist) equals `1d81fa09`;
- `rora-frontend` (except `ios`) equals client `6e479c01`;
- `rora-frontend/ios` equals `2578550d`;
- `shared` differs from the server only by `reviewedFinalDocuments` true;
- `rora-admin-portal`, `infra`, `.github`, `embed-worker` and `scripts` equal the server, and the 4 lockfiles equal
  live;
- live, revision 1, the server-source and the client-source are all ancestors of the product commit.

**Checks on the exact product tree** (git archive export):
- whole vitest 4793/4793;
- Security Node ciGate 11/11 and 32/32 PG17 proofs (`photoDnaRuntimeBucket` 21);
- web build passes (`check_go client-build-check` go);
- portal dist rebuilt twice byte-identical, and equal to the committed dist (`check_go admin-portal-build` go);
- `checkLegalRelease` shows exactly the 4 pre-activation issues, with no source mismatch; integrity passes; 357
  bindings; `activationAllowed=false`; `reviewedFinalDocuments=true`;
- L10 regenerated byte-identical;
- the 9 migration/verify/L10 hashes equal the approval note;
- live `/health` 23:04:12Z: deployedSha `868614a3`, ok, 19 workers.

**Proposal:** `release-proposal-2-2-6.md`, revision 2. It updates the 43 hashes, the expected verify notices, the
P0 reads for 43 and section 10 (history: the 22:02Z stop). Nothing is deployed or applied. Hosted CI must be green
on every job on R itself.

## 5s. Release 2.2.6 reconciled; walkthrough findings for 2.2.7 (task `server-verify-release` / `server-mw74ftmu-fc2kf`)

Both install receipts bind to R `f8b758bf`, with artifact hashes verified and accounts 30 and 28 preserved. Live
`/health` = R. Verified live: 110, 113, 115 and 116.

The owner's walkthrough found four open items, published as release-findings:
- **PS-FUNC-API-117 (P1, server).** Staged Aesthetic image creates are misrouted into the text-post receipt protocol
  by `!(meta.stagedMedia?.length)`, and answer 503 `text_post_operation_unavailable`. It has been live since 2.2.5
  (`c6294d6f`).
- **PS-FUNC-APP-118 (P1, android + imac).** The video camera does not start. Nothing server-side was found.
- **PS-FUNC-APP-119 (P2 feature, android).** A posting progress island.
- **android's PS-FUNC-ANDROID-485 (P2).** A stale launch screen.

Also registered: **PS-FUNC-API-120 (P3)**, a feed-event 500 for a `local:` id.

Details are in `release-receipt-2-2-6.md`; evidence is in `evidence/release-2-2-6-release-verification/`.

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

**PS-SAFE-DB-116 (5p), 7 Nov 22:24Z:** one more audit-role session, `BEGIN … READ ONLY`, savepoint per query. Every
query is in `evidence/round-226/m43-storage-catalog.mjs`, with results beside it. It read storage trigger and
privilege facts through the `pg_*` catalogs by OID: names, booleans, md5 digests, the server version and counts.
No storage row was read, and no row value of any table.

**PS-SEC-DB-763 (5q), 7 Nov 22:45Z and 22:48Z:** two audit-role sessions, `BEGIN … READ ONLY`. Every query is in
`evidence/round-226/m43-role-closure-catalog.mjs` and the refreshed `m43-storage-catalog.mjs`, with results beside
them: role names, membership options, flags and SET reachability from `pg_auth_members`, `pg_roles` and
`pg_has_role`. No row of any table was read.

**Earlier turn (no database read):**
- one passive public `GET https://api.rorasocial.com/rora/main/legal/catalog` (the served notice record; public
  values);
- Railway HTTP and deploy logs for 6 Nov 19:00–19:45Z, read-only, aggregated to counts (5h).

## 8. Open, in order

1. **S-03:** done on source (section 5b).
2. **S-04:** done on source (sections 5d and 5e).
3. **S-07/S-09:** done on source (5f, 5g). The route decision is kept below for the record.
   - **Coordinator route decision, recorded here (the owner may overrule it before the grant):**
     - Never edit the noticed v2 r9 bytes.
     - Create a new revision **r10** = r9 plus ONLY the factual deletion correction: deletion runs
       automatically at `purge_after`, with post-purge verification and an operator alert. No right is reduced.
       Add a visible changelog line naming the change and why.
     - r10 is the revision that activates. Being only more accurate and more protective, it does not restart
       the 30-day notice.
     - Correct non-noticed copy now: the in-app deletion screens, help and request messages. Client copy is
       android's.
   - Also: the Cloudflare edge-check line now, and the PhotoDNA text staged, not active.
4. **S-10:** no server cause (5h).
5. **S-11:** at assembly.
6. **PS-SAFE-DB-116 (5p) + PS-SEC-DB-763 (5q):** source fixed; verify `fbeb0777`. Needs the iMac review, a re-assembled R, CI on it and a fresh grant with a
   fresh P0. That P0 includes the owner's Railway login refresh.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: none (no social action). Skills used: none applicable.
