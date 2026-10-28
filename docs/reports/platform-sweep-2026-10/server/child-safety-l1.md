# CHILD-SAFETY-L1: known-content matching in media admission (server, chunk 1)

PLATFORM-SWEEP, batch brief Part 3. Naming: **pipeline-L1 / D2-L5** (hash matching) plus the reporting half of **D2-L4**. The nudity check (**pipeline-L2 / D2-L1**, Vision SafeSearch) is a separate, later stage and is not changed here.

- Branch `server/platform-sweep`, base `76f721a63c5261de555501afd6469f12a494b2bb` (live `/health` `deployedSha` at turn start, 28 Oct 22:54Z).
- Status: **implemented on source, proven on mocks and a disposable Postgres. Not reviewed, not released, not live.** Nothing in production changed: no deploy, no migration applied, no environment change.
- Pinboard: PS-U.01, PS-U.02 and PS-U.03 are `in_progress`. The open parts are listed in §9.

## 1. Entry-point inventory (also D2 and GAP 7)

Every path that writes request bytes to storage was enumerated by a source scan. `tests/childSafetyL1Stage.test.mjs` test 14 finds every `.storage.from(..).upload(` in `backend-logic` outside tests and fails on any new one. Line numbers are at this chunk's commit.

**The choke point.** `shared/stagedMediaUpload.js:69`: `stageUpload` calls `admitKnownContent` after byte preparation. That is before `getBucket`, `reserve_media_upload_v1` and the upload.

| Surface | Call site | Route to the stage |
|---|---|---|
| Main post create | `roraArch/services/mainContentService.js:167`, `roraArch/services/feedService.js:78` | `uploadToBucket` → `stageMediaUpload` |
| Main DM attachments | `roraArch/services/mainMessageAttachments.js:117`; `roraArch/services/messagingService.js:231` (group avatar, legacy) | `stageMessageAttachmentUpload` / `uploadToBucket` |
| Look Into (DM) attachments, picked or imported media | `roraArch/services/lookIntoMessageAttachments.js:95`; `roraArch/services/lookIntoService.js:1134`, `:1140` (remote import) | `stageMessageAttachmentUpload` / `uploadToBucket` |
| Profile picture, banner, background | `roraArch/services/profileMediaAdmission.js:102` | `uploadToBucket` |
| Anonymous Verse card picture | `roraArch/services/verseEngagementService.js:528` | `uploadToBucket` |
| Verse posts, boards, covers, visuals | `verseArch/verseService.js:839`, `:6028`, `:16646`, `:16722`, `:18467` | `uploadToBucket` |
| Verse Resources, recipe media (Reader and Showcase works, profile images, resource packs, translations, Design Studio visuals) | `verseArch/resources/verseResourceService.js:1251` (`createProfileImageResource`), `:1783` (`createResource`) | `uploadResourceObject` (`shared/resourceStorage.js:111`) → `stageMediaUpload` |
| Channel Hub attachments (private bucket) | `verseArch/channelHub/attachments/attachmentService.js:140`, before `allocateStage` and `storage.upload` (`:175`) | its own call, mapped to the inspector's refusal or the retryable 503 |
| Operator source import | `shared/operatorMediaUpload.js:17` (from `scripts/licensedAssetFetcher.js:390`) | its own call, before the upload |
| Not reachable from a request | `scripts/migrate_uploads_to_supabase.js`, `scripts/primeSeedEmb.js` | operator scripts over historical or seed bytes; covered by the backfill (§6 of the brief) |

**Request facts.** Every multipart parser attaches the request's facts to the file (`middlewares/multer.js` `attachUploadContext`; the Channel Hub stage parser in `middlewares/messageUploadTransport.js`). The facts are the address, user agent and receive time. They are sealed only on a match and otherwise discarded.

**Video.** Rora accepts MP4, QuickTime and WebM. Shield classifies video by its frames: the OpenAPI document accepts `video/*`, and the SDK enum documentation says "Video files are classified based on their frames". So videos are sent too; no frame sampling was invented. Audio, PDF and text are not sent, because Shield accepts only `image/*` and `video/*`.

**Media hostnames** (for the DNS step). Media is served through the API origin, the Media Gateway at `/media/v1/o/…` (`mediaArch/mediaReference.js:62`: `RORA_PUBLIC_MEDIA_ORIGIN` → `PUBLIC_API_URL` → `BASE_URL`). The API is `api.rorasocial.com`; the web app is `app.rorasocial.com`. The exact value of `RORA_PUBLIC_MEDIA_ORIGIN`: UNKNOWN (owner supplies; names only).

## 2. Design (coordinator note §3)

`backend-logic/mediaArch/knownContent/`:

| File | Role |
|---|---|
| `contract.js` | The two interfaces. MATCHER `{id, enabled, match(bytes, ctx) → {status: match\|no_match\|error, provider, matchRef}}`; REPORTER `{id, mode, file(case)}`. Conformance asserts, environment variable names, fail-closed aggregation |
| `matchers/arachnidShield.js` | The Shield adapter (§3) |
| `matchers/photoDna.js` | The PhotoDNA slot: conforms, `enabled: false` always, **no endpoint code** (test 2 checks the source), reports `configured_not_implemented` if its names are set |
| `matchers/index.js` | The registry: the only list of matchers |
| `reporters/manualCyberTipline.js` | Answers `report_pending`. The owner files the report and records the NCMEC ID through the existing `record_child_safety_report_v1` |
| `evidenceSeal.js` | Hybrid seal to the owner's RSA public key (RSA-OAEP-256 + AES-256-GCM). The API can write evidence and can never read it |
| `matchHandling.js` | Brief §4 steps 1–7 (§4 below) |
| `health.js` | Success rate, p50/p95 latency, holds, last error; the sustained-failure owner email |
| `admissionStage.js` | Composes the above; `admitKnownContent()` and `getKnownContentHealth()` |

Matchers, reporters and L2 don't import each other. Only `admissionStage.js` imports both registries.

**Aggregation:** any `match` → match handling; otherwise any `error` → hold; only all `no_match` → continue.

**Readiness, fail closed.** Images and videos are held when any of these is missing:
- at least one enabled matcher;
- a valid evidence public key (RSA, at least 3072 bits);
- the private `child-safety-evidence` bucket.

Zero matchers holds; it never skips. No environment value, setting, flag, mode or per-Verse option skips the stage. A test seam exists, `__setKnownContentStageForTests`. It refuses when `NODE_ENV=production`, only in-process code can call it, and test 14 proves no backend source outside `tests/` calls it.

**User-facing answers (brief §7).** No answer reveals which layer fired:
- **Match:** the ordinary byte refusal `invalid_media_bytes` (400), with no reason field. In Channel Hub it is the inspector's own `CHANNEL_HUB_ATTACHMENT_CONTENT_MISMATCH`.
- **Hold:** the ordinary `media_upload_transient` (503, `Retry-After: 3`). Nothing is staged, so a retry under the same key rescans.

The brief's preferred copy ("This upload couldn't be posted") would need a client copy change. That is a finding for android, not shipped (§9).

## 3. Arachnid Shield facts (read, not guessed)

Sources:
- **API:** the live OpenAPI document `https://shield.projectarachnid.com/openapi.json`, "Arachnid Shield API" **1.1.0**, sha256 `b1940f89…` (copy: `evidence/child-safety-l1/arachnid-shield-openapi-1.1.0.json`).
- **SDKs:** `CdnCentreForChildProtection/arachnid-shield-sdk-ts` 1.0.0-rc @ `37c633fb`; `arachnid-shield-sdk-python` 0.2.2 @ `3dc3b198`.

The adapter implements the documented HTTP contract directly with the runtime's fetch, with no new dependency:
- `POST {base}/v1/media/`, raw bytes as the body, `Content-Type` set to the media MIME, HTTP Basic auth.
- The default base is `https://shield.projectarachnid.com/` (the Python SDK's default). The TS SDK names `.ca`. The base is overridable by `ARACHNID_SHIELD_URL`, https only.

Reading of the answer, stricter than the SDK's `is_match`:

| `classification` | Outcome |
|---|---|
| `no-known-match` | no_match |
| `csam`, `harmful-abusive-material`, or any future value | match |
| `test` (the vendor's test class, present in the spec) | match flagged `test`: blocked and recorded, but no suspension, no preserved bytes, no case |
| null or missing, a body that isn't ScannedMedia, non-JSON | error → hold |

- **HTTP errors:** 4xx is final (error). 5xx, timeout and network failures retry boundedly (250 ms, then 750 ms; 3 attempts).
- **429:** waits its `Retry-After` when that is at most 2 s, otherwise holds at once. The per-attempt timeout defaults to 15 s (`ARACHNID_SHIELD_TIMEOUT_MS`, bounded 2–60 s).
- **Rate limits:** not published in the SDKs or the OpenAPI document. The account's limits are UNKNOWN (owner supplies, Arachnid portal).
- **Test inputs:** neither the SDKs nor the spec publish an official test image or hash that returns a match. The Python SDK's integration image (`tests/dog.jpg`) returns `no-known-match`. It was not downloaded and isn't needed. **So the match path is proven with mocked answers only** (brief §9).
- **Domain verification:** the spec requires authorized domains only for `/v1/url` scans. Rora scans bytes (`/v1/media`). The brief's DNS TXT verification stays an owner onboarding step.

## 4. Match handling (brief §4)

1. **Block.** The bytes never reach the media bucket, Vision, a thumbnailer, the gateway or a cache. Test 11 shows the staging client gets no call at all on a match or a hold, and cleared bytes take exactly the previous calls.
2. **Preserve.** The bytes are sealed to `RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY` and written to the private bucket `child-safety-evidence` (`known-content/<evidence>.seal`, no upsert). The exact address, user agent and original name exist only inside the seal; the table keeps the /24 or /48 coarse address. The account snapshot follows the MAIN-B5 preservation precedent: no password, no birth date.
3. **Record, in ONE transaction:** `record_known_content_match_v1` writes:
   - the case (`upload_admission`, origin `specialist_match`, `awaiting_external_report` + `not_reported` = **report_pending**);
   - the evidence row (`preserve_until` ≥ +1 year);
   - the `child_safety_preserved_media` row, which the existing single byte-removal gate already refuses to remove;
   - the **suspension**: a `moderation_subject_state` user_profile row set `removed`/`actioned`, reason `child_safety_match`, any `suspended_until` removed so it can't lapse;
   - two `moderation_events` audit rows.

   It is idempotent on the evidence id.
4. **Sessions.** `revoke_user_sessions` and the realtime stream close, as the portal's suspend does.
5. **Report.** The manual CyberTipline reporter answers `report_pending`.
6. **Alert.** "Child-safety match — report required" goes to `RORA_CHILD_SAFETY_ALERT_EMAIL` (falling back to `RORA_MEDIA_ALERT_EMAIL`). It carries case, evidence id, time, provider and step states only: no image, no link, no account id, no address (proof check 6).
7. **Audit.** The `moderation_events` rows are written in the same transaction and are append-only after migration 02.

**Deletion and purge honour the hold:**
- `runCleanupPrerequisites` refuses with `child_safety_legal_hold` while `account_child_safety_hold_v1` returns a date, and with `legal_hold_unverified` if that check can't be read.
- The evidence has no FK to `rora`, so the purge's FK walk never reaches it (proof check 13, plus 3 vitest gate tests).

Failures never unblock: a failed step is logged with IDs only and named in the alert.

## 5. Migrations (pre-approved, A3; not applied)

| # | File | sha256 | Sensitivity |
|---|---|---|---|
| 01 | `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-10-28_01_known_content_evidence.sql` | `b50f066979d2cf7ee4b6d1697c8b6914965e7a837150b24dcc702004839d3f73` | **Sensitive:** legal hold, deletion semantics, child-safety records, a CHECK widening on `child_safety_cases`, a new private bucket. No row rewritten, no existing grant or RLS changed |
| 01 rollback | `…01_known_content_evidence.rollback.sql` | `c810abf19ddc643a27c55951912c686d52a1d9b96fabb38970a80503b8ac35ae` | Data-preserving: **refuses while any evidence or access-log row exists**; keeps the bucket |
| 02 | `…02_moderation_history_append_only.sql` | `36b0915f72d299a38b88cbcc751359469cd4029d8a40ded481fa85b4487d54fa` | **Sensitive:** grants on existing audit tables (SR-MODHIST-GRANT-01). Revokes UPDATE/DELETE/TRUNCATE on `moderation_events`, `privilege_audit_log` and `verse_moderation_actions` from anon, authenticated and service_role. INSERT and SELECT unchanged |
| 02 rollback | `…02_moderation_history_append_only.rollback.sql` | `f09b51c58ff61524979b942b46a945e3a14f688a012c8e5ef6685cabab2171bb` | Grants only; restores the 28 Oct ACLs exactly |

**Prerequisite reads, done read-only on 28 Oct** (`evidence/catalog/*.mjs` and `*-results.json`; every query is recorded in those scripts; names and counts only):
- `child_safety_cases` columns and constraints as the migration expects; 2 existing cases (count only);
- `moderation_subject_state` has the unique `(subject_type, subject_id)` index;
- the `rora` snapshot columns exist;
- storage holds 3 private buckets with 511 objects in total (the backfill scope);
- **02's guard is empty on live.** The only SECURITY INVOKER function that mutates history is `purge_user_mod_records`: no API role can execute it, it has been revoked since 7 Sep, and current code doesn't call it. Every other mutator is SECURITY DEFINER, owned by postgres.

**Proof on a disposable Postgres:** `tests/childSafetyL1Evidence.pgproof.mjs`, **18/18** (`evidence/child-safety-l1/childSafetyL1Evidence.pgproof.txt`). It runs on the docker `postgres:17` beside the live byte-removal gate fixture, MAIN-B5 D6 and the live operator-session function. It drives the **real** match handler as `service_role` through `pgRestSubset`; that is not PostgREST, but it issues the same RPC shape. It proves:
- idempotent apply;
- restricted tables and function grants;
- the one-transaction record and its atomicity;
- seal round trip, a wrong key failing, and the facts-only open;
- an IDs-only alert;
- suspension merge;
- the vendor test path;
- the removal gate refusing the evidence object;
- the hold function;
- evidence surviving account deletion;
- the root-only logged export;
- 02's guard negative control, append-only and definer paths still working;
- both rollbacks, including 01 refusing while evidence exists.

**D-066 runtime read:** on the disposable database, `service_role` executes `record_known_content_match_v1` and `account_child_safety_hold_v1`, and is refused SELECT on the evidence table. **Live, it is owed after the owner applies 01** (§7, step 4).

## 6. Tests and evidence (mocks only, no real or simulated illegal imagery)

| Proof | Result | Evidence |
|---|---|---|
| `tests/childSafetyL1Stage.test.mjs` (vitest): contract, PhotoDNA slot, Shield request shape, every classification, fail-closed retry/timeout/429/4xx/5xx/network/malformed, readiness holds, outcomes, scope, leak-free answers, before-storage order, health, `/health` wiring, entry-point inventory and seam use, credentials | **15/15** | `evidence/child-safety-l1/childSafetyL1-vitest.txt` |
| `tests/childSafetyL1LegalHoldGate.test.mjs` | **3/3** | same file |
| `tests/childSafetyL1Evidence.pgproof.mjs` | **18/18** | `childSafetyL1Evidence.pgproof.txt` |
| 33 upload-touching suites, base vs branch | 7 changed outcome (the stage failing closed, as designed); after an explicit test-only pass-through, all pass. Inherited failures are equal on both sides | `upload-suites-base-vs-branch.txt`, `upload-suites-after-passthrough.txt` |
| Whole backend vitest, base `76f721a6` vs branch | base 2861/2868, branch 2943/2950; **the same 7 inherited failing tests, none new** | `whole-suite-comparison.json` |
| Credential grep: fixture password and Basic string over every test log and evidence file | **no match** | this section |

The images are generated 8×8 solid-colour PNGs. Every Shield answer is a mocked HTTP response shaped from the OpenAPI schema. No request left the machine, and no illegal or simulated imagery was searched for, downloaded or generated.

## 7. Release-proposal entries (for `server-assemble`; the owner's single decision)

**A. Environment variables (names only; the owner sets them in Railway BEFORE the deploy).** Because the stage fails closed, a deploy without them holds every image and video upload with a 503.

| Name | Required | What |
|---|---|---|
| `ARACHNID_SHIELD_USERNAME`, `ARACHNID_SHIELD_PASSWORD` | yes | Shield API credentials from the Arachnid portal |
| `ARACHNID_SHIELD_URL` | no | default `https://shield.projectarachnid.com/` |
| `ARACHNID_SHIELD_TIMEOUT_MS` | no | default 15000 |
| `RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY` | yes | The owner's RSA public key, PEM (SPKI), at least 3072 bits; `\n` escapes accepted. Generate it offline: `openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -aes-256-cbc -out rora-evidence-private.pem`, then `openssl pkey -in rora-evidence-private.pem -pubout -out rora-evidence-public.pem`. **The private key never goes to Railway, git or a message** |
| `RORA_CHILD_SAFETY_ALERT_EMAIL` | recommended | Where match alerts go; falls back to `RORA_MEDIA_ALERT_EMAIL` |
| `PHOTODNA_SUBSCRIPTION_KEY`, `PHOTODNA_ENDPOINT` | **do not set yet** | Slot only; no adapter until approval and documentation |

The server's direct session checks the names exist, never their values. Nobody presses the Railway dashboard Deploy after setting them: the guarded SHA deploy picks them up.

**B. DNS TXT (owner, Arachnid portal).**
- Verify `rorasocial.com` by DNS TXT.
- Media is served from the API origin (`api.rorasocial.com`, Media Gateway). Add it if the portal verifies per hostname.

**C. Order.**
1. Variables, and the DNS TXT step.
2. Read-only P0: re-read live `/health` `deployedSha` and the rollback deployment id.
3. Apply 01, then 02, in the owner-granted direct session.
4. Catalog verification:
   - the tables, RLS and zero grants;
   - the function ACLs;
   - the bucket is private;
   - the 02 ACLs.

   Then the **D-066 runtime read**: as `service_role`, `SELECT account_child_safety_hold_v1(0)` → NULL, and `SELECT … FROM child_safety_known_content_evidence` → permission denied.
5. Guarded SHA deploy of the release commit.
6. `/health`:
   - `deployedSha` is the release commit;
   - `knownContent.configuration.enabledMatchers = 1`;
   - `knownContent.configuration.evidenceKey = "present"`;
   - after the first upload, `knownContent.state = "ready"`.
7. A benign generated-image upload on both phones (`android-release`, `ios-release`).

01 must precede the API, because the cleanup gate fails closed (`legal_hold_unverified`) without `account_child_safety_hold_v1`. 02 is independent.

**D. Rollback.**
- **API:** the then-current Railway target, re-read at P0 (the deployment of `76f721a6` today; never `79b56524` or `4d2327da`). The old code ignores the new objects.
- **02:** its rollback (grants only).
- **01:** its rollback refuses while any evidence exists. That is deliberate: evidence under a legal hold is not dropped by a rollback.

**E. Backfill (§6 of the brief).** A separate owner grant, after L1 is verified live: 511 stored objects across 3 buckets on 28 Oct. Not started; it can suspend accounts.

## 8. Owner runbook (draft)

- **On an alert.** Don't download, open or forward the material. File the CyberTipline report (the ESP account once registered; the public form until then) from the case metadata: case reference, upload time, provider classification and hashes, account snapshot. The exact IP and user agent come from the **facts-only** opener, `openEvidenceFacts` in `mediaArch/knownContent/evidenceSeal.js`, which decrypts the facts with the private key and never the image. Then record the NCMEC report ID on the case (`record_child_safety_report_v1`, root or admin), which moves it to `reported`.
- **On a lawful preservation request.** In the owner's direct session, `SELECT * FROM export_known_content_evidence_v1(<evidence>, <root account>, <live session>, '<purpose>')`. It is logged in `child_safety_evidence_access_log` and returns the envelope and object location. The sealed object is opened offline with `openEvidence` only for that purpose.

## 9. Open, and next chunk (blocks server-source for L1)

1. **Existing media quarantine** (brief §4.4, second half). The suspension removes the profile and signs the account out, but the uploader's *existing* posts and media stay visible until a person acts. That needs a read-path hook (the account-level `child_safety_match` hold read by `readFilter`). Finding PS-SAFE-API-004.
2. **Portal case timer** (brief §4.6). Show `report_pending` cases from `upload_admission` with an age timer in the admin portal (the portal is server territory; a build needs `check_go`). PS-SAFE-ADMIN-006.
3. **Heartbeat.** `/health` and the owner email exist; adding Shield to the platform heartbeat rows is still to do.
4. **§8 drafts.** Privacy policy, Data safety and App Privacy text: images, including DM images, checked by Project Arachnid (and later PhotoDNA); nudity scanned by Google Cloud Vision; matches reported to NCMEC. The text goes to D8.
5. **Client copy (android finding, not a commit).** If the owner wants "This upload couldn't be posted" instead of the shared byte-refusal copy, it is a shared-client change. Leak-free either way.
6. **Look Into remote imports** carry no request facts into the seal (no multipart file). The coarse address is null there. P3.

## 10. What not to redo

- The Shield facts (§3) are read from the pinned sources, and the spec copy is in evidence.
- The live catalog reads for 01 and 02 are done and recorded.
- The entry-point inventory is in test 14; rerun it, don't re-derive it.
