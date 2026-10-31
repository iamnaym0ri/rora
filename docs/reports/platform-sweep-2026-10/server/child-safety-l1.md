# CHILD-SAFETY-L1: known-content matching in media admission (server, chunks 1 and 2, review round 1)

PLATFORM-SWEEP, batch brief Part 3. Naming: **pipeline-L1 / D2-L5** (hash matching) plus the reporting half of **D2-L4**. The nudity check (**pipeline-L2 / D2-L1**, Vision SafeSearch) is a separate, later stage and is not changed here.

- Branch `server/platform-sweep`, base `76f721a63c5261de555501afd6469f12a494b2bb` (live `/health` `deployedSha` at turn start, 28 Oct 22:54Z).
- Status: **implemented on source, proven on mocks and a disposable Postgres. Review round 1 (iMac #1080, changes-required on `9f0b33fa`) is addressed in §12; the owner's evidence-fallback decision (#1087: a database table, no Railway volume) is §13. Both await the iMac's delta review. Not released, not live.** Nothing in production changed: no deploy, no migration applied, no environment change.
- Pinboard: PS-U.01, PS-U.02 and PS-U.03 → `implemented`. The chunk 2 additions are §11; the review-round changes are §12; the database fallback is §13. What is left is §9.

## 1. Entry-point inventory (also D2 and GAP 7)

Every path that writes request bytes to storage was enumerated by a source scan. `tests/childSafetyL1Stage.test.mjs` test 14 finds every `.storage.from(..).upload(` in `backend-logic` outside tests and fails on any new one. Line numbers are at this chunk's commit.

**The choke point.** `shared/stagedMediaUpload.js` `stageUpload`: the non-transforming size/MIME/signature inspection, then `admitKnownContent` on the **original** bytes, then the safe decoder, then `getBucket`, `reserve_media_upload_v1` and the upload (§12.1, PS-SAFE-API-709).

| Surface | Call site | Route to the stage |
|---|---|---|
| Main post create | `roraArch/services/mainContentService.js:167`, `roraArch/services/feedService.js:78` | `uploadToBucket` → `stageMediaUpload` |
| Main DM attachments | `roraArch/services/mainMessageAttachments.js:117`; `roraArch/services/messagingService.js:231` (group avatar, legacy) | `stageMessageAttachmentUpload` / `uploadToBucket` |
| Look Into (DM) attachments, picked or imported media | `roraArch/services/lookIntoMessageAttachments.js:95`; `roraArch/services/lookIntoService.js:1134`, `:1140` (remote import) | `stageMessageAttachmentUpload` / `uploadToBucket` |
| Profile picture, banner, background | `roraArch/services/profileMediaAdmission.js:102` | `uploadToBucket` |
| Anonymous Verse card picture | `roraArch/services/verseEngagementService.js:528` | `uploadToBucket` |
| Verse posts, boards, covers, visuals | `verseArch/verseService.js:839`, `:6028`, `:16646`, `:16722`, `:18467` | `uploadToBucket` |
| Verse Resources, recipe media (Reader and Showcase works, profile images, resource packs, translations, Design Studio visuals) | `verseArch/resources/verseResourceService.js:1251` (`createProfileImageResource`), `:1783` (`createResource`) | `uploadResourceObject` (`shared/resourceStorage.js:111`) → `stageMediaUpload` |
| Channel Hub attachments (private bucket) | `verseArch/channelHub/attachments/attachmentService.js`: inspect, then the check on the original, then the decoder, `allocateStage` and `storage.upload` | its own call, mapped to the inspector's refusal or the retryable 503 |
| Operator source import | `shared/operatorMediaUpload.js` (from `scripts/licensedAssetFetcher.js:390`) | its own call, after inspection and before the decoder and the upload |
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
| `matchHandling.js` | Brief §4 steps 1–7 (§4 below), the durable match record, recovery and the owner-alert outbox (§12) |
| `health.js` | Success rate, p50/p95 latency, holds, last error; the sustained-failure and sustained-not-ready owner alarm |
| `admissionStage.js` | Composes the above; `admitKnownContent()` and `getKnownContentHealth()` |

Matchers, reporters and L2 don't import each other. Only `admissionStage.js` imports both registries.

**Aggregation:** any `match` → match handling; otherwise any `error` → hold; only all `no_match` → continue.

**Readiness, fail closed.** Images and videos are held when any of these is missing:
- at least one enabled matcher;
- a valid evidence public key (RSA, at least 3072 bits);
- the private `child-safety-evidence` bucket;
- an owner alert route, `RORA_CHILD_SAFETY_ALERT_EMAIL` or `RORA_MEDIA_ALERT_EMAIL` (reason `alert_route_absent`; §12.4);
- migration 01 applied (probe: `known_content_match_status_v1`).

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
2. **Preserve.** The **original** bytes (before any decode) are sealed to `RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY` and written exactly once, status-first, to the private bucket `child-safety-evidence` (`known-content/<evidence>.seal`), beside the replayable operation `known-content/pending/<evidence>.record.json`. If a Storage write fails, both go to the restricted database table `child_safety_known_content_pending` (§13); only if the database is unreachable too do they go to a local spool (§12.2, §12.3). The exact address, user agent and original name exist only inside the seal; the table keeps the /24 or /48 coarse address. The account snapshot follows the MAIN-B5 preservation precedent: no password, no birth date.
3. **Record, in ONE transaction:** `record_known_content_match_v1` writes:
   - the case (`upload_admission`, origin `specialist_match`, `awaiting_external_report` + `not_reported` = **report_pending**);
   - the evidence row (`preserve_until` ≥ +1 year);
   - the `child_safety_preserved_media` row, which the existing single byte-removal gate already refuses to remove;
   - the **suspension**: a `moderation_subject_state` user_profile row set `removed`/`actioned`, reason `child_safety_match`, any `suspended_until` removed so it can't lapse;
   - two `moderation_events` audit rows;
   - the owner-alert outbox row (§12.4).

   It is idempotent on the evidence id, and called status-first: after an error, `known_content_match_status_v1` decides.
4. **Sessions.** `revoke_user_sessions` and the realtime stream close, as the portal's suspend does.
5. **Report.** The manual CyberTipline reporter answers `report_pending`.
6. **Alert.** "Child-safety match — report required" is delivered from the outbox to `RORA_CHILD_SAFETY_ALERT_EMAIL` (falling back to `RORA_MEDIA_ALERT_EMAIL`) and retried until sent or failed. If the record is still pending, a truthful "recording pending" notice goes instead. Either carries case, evidence id, time, provider and step states only: no image, no link, no account id, no address (proof check 6).
7. **Audit.** The `moderation_events` rows are written in the same transaction and are append-only after migration 02.

**Deletion and purge honour the hold:**
- `runCleanupPrerequisites` refuses with `child_safety_legal_hold` while `account_child_safety_hold_v1` returns a date, and with `legal_hold_unverified` if that check can't be read.
- The evidence has no FK to `rora`, so the purge's FK walk never reaches it (plus 3 vitest gate tests).
- A database trigger on `rora` refuses deleting a held account for any code version (§12.6).

Failures never unblock: a failed step is logged with IDs and a fixed failure word only, stated truthfully in the alert, and finished by recovery from the same operation (§12.2).

## 5. Migrations (pre-approved, A3; not applied)

| # | File | sha256 | Sensitivity |
|---|---|---|---|
| 01 | `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-10-28_01_known_content_evidence.sql` | `b3452392c7521b390d2ef329eaf65d280e6ec3ba49b6989faa3ffa558dd57305` (714 fix; was `929647c2…` at `01e3457f`/`8a34c002`, `94ca0897…` at `9f0b33fa`) | **Sensitive:** legal hold, deletion semantics (a new BEFORE DELETE trigger on `rora` that refuses only while a hold is in force), child-safety records, a CHECK widening on `child_safety_cases`, a new private bucket, a new restricted alert outbox. No row rewritten, no existing grant or RLS changed |
| 01 rollback | `…01_known_content_evidence.rollback.sql` | `30d050b2f374c60a20e5a956ee09ab27fe4b89e867652702749560bc76e80a72` | Data-preserving: **refuses while 04's table exists (roll back 04 first) and while any evidence or access-log row exists** (so the hold trigger stays while evidence does); keeps the bucket |
| 02 | `…02_moderation_history_append_only.sql` | `36b0915f72d299a38b88cbcc751359469cd4029d8a40ded481fa85b4487d54fa` | **Sensitive:** grants on existing audit tables (SR-MODHIST-GRANT-01). Revokes UPDATE/DELETE/TRUNCATE on `moderation_events`, `privilege_audit_log` and `verse_moderation_actions` from anon, authenticated and service_role. INSERT and SELECT unchanged |
| 02 rollback | `…02_moderation_history_append_only.rollback.sql` | `f09b51c58ff61524979b942b46a945e3a14f688a012c8e5ef6685cabab2171bb` | Grants only; restores the 28 Oct ACLs exactly |
| 03 | `…03_heartbeat_components.sql` | `50d0863b55907880080d04973083fed55e78e28e756f8f5af26b50a8c5b23a58` | Low: one nullable `components` jsonb column (object-only CHECK) on `platform_heartbeats`; catalog-only change, no backfill |
| 03 rollback | `…03_heartbeat_components.rollback.sql` | `15c474224d15be71732cd87fe64493333cad44cce68ef4aeb108d4da0ee66aa7` | Data-preserving: keeps the column (the old code ignores it); dropping it is a separate destructive decision |
| 04 | `…04_known_content_pending.sql` | `30a21e5c86d170ce313a9e175e0dac97a5083d1af8010d900a71ea6eaba5878b` | **Sensitive:** child-safety evidence, legal hold and deletion semantics. A new restricted, write-once table for the database evidence fallback (§13); replaces 01's `account_child_safety_hold_v1` and `child_safety_hold_guard_v1` bodies so pending rows count toward the hold. Requires 01. No row rewritten, no existing grant or RLS changed |
| 04 rollback | `…04_known_content_pending.rollback.sql` | `cedabaafc0e4bcf8dda627b256324a0298bcdee758c7b69ea5b219467ff8ed86` | Data-preserving: **refuses while any pending row exists**; restores 01's two function bodies byte for byte (proven) |

**Prerequisite reads, done read-only on 28 Oct** (`evidence/catalog/*.mjs` and `*-results.json`; every query is recorded in those scripts; names and counts only):
- `child_safety_cases` columns and constraints as the migration expects; 2 existing cases (count only);
- `moderation_subject_state` has the unique `(subject_type, subject_id)` index;
- the `rora` snapshot columns exist;
- storage holds 3 private buckets with 511 objects in total (the backfill scope);
- **02's guard is empty on live.** The only SECURITY INVOKER function that mutates history is `purge_user_mod_records`: no API role can execute it, it has been revoked since 7 Sep, and current code doesn't call it. Every other mutator is SECURITY DEFINER, owned by postgres.

**Proof on a disposable Postgres:** `tests/childSafetyL1Evidence.pgproof.mjs`, **28/28** (18 in chunk 1, 2 in chunk 2, 4 new and 3 extended in review round 1, 3 new and 2 extended for 04, 1 new and 2 extended for 714) (`evidence/child-safety-l1/childSafetyL1Evidence.pgproof.txt`). It runs on the docker `postgres:17` beside the live byte-removal gate fixture, MAIN-B5 D6 and the live operator-session function. It drives the **real** match handler as `service_role` through `pgRestSubset`; that is not PostgREST, but it issues the same RPC shape. It proves:
- idempotent apply;
- restricted tables and function grants;
- the one-transaction record and its atomicity;
- seal round trip, a wrong key failing, and the facts-only open;
- an IDs-only alert;
- suspension merge;
- the vendor test path;
- the removal gate refusing the evidence object;
- the hold function;
- the hold trigger refusing a held account's deletion, and evidence surviving the deletion once the hold lapses;
- the root-only logged export, with the reporting metadata (713);
- status-first recovery functions, digest-checked preservation marking;
- the alert outbox: lease, retry, failed after 8 attempts, portal states;
- the recovery replay of a failed record through the real SQL (710);
- 02's guard negative control, append-only and definer paths still working;
- both rollbacks, including 01 refusing while evidence exists.

**D-066 runtime read:** on the disposable database, `service_role` executes `record_known_content_match_v1`, `account_child_safety_hold_v1`, the status, mark, claim, finish and alert-state functions, and is refused every privilege on the evidence and alert tables. **Live, it is owed after the owner applies 01** (§7, step 4). For 04: `service_role` runs `known_content_evidence_store_ready_v1()` → true and `list_known_content_pending_v1`, and is refused every privilege on `child_safety_known_content_pending`.

## 6. Tests and evidence (mocks only, no real or simulated illegal imagery)

| Proof | Result | Evidence |
|---|---|---|
| `tests/childSafetyL1Stage.test.mjs` (vitest): contract, PhotoDNA slot, Shield request shape, every classification, fail-closed retry/timeout/429/4xx/5xx/network/malformed, readiness holds (incl. no alert route, unapplied migration), outcomes, scope, leak-free answers, inspect → check → decode order on all three paths, health, `/health` wiring, entry-point inventory and seam use, credentials | **15/15** | `evidence/child-safety-l1/childSafetyL1-review-round-vitest.txt` |
| `tests/childSafetyL1LegalHoldGate.test.mjs` | **3/3** | same file |
| `tests/childSafetyL1Chunk2.test.mjs` (vitest): case clock and queue order, the route filter, portal clock helpers and screen wiring, the restricted code and its portal mirror, the lift guard, heartbeat components and the schema-tolerant model | **11/11** | `childSafetyL1-chunk2-vitest.txt` |
| `tests/childSafetyL1Review.test.mjs` (vitest, review round 1): original bytes (709), status-first evidence writes (711), durable record, ambiguous commit, restart recovery (710), alert route and readiness alarm (712), the database fallback (§13) | **14/14** | `childSafetyL1-review-round-vitest.txt` |
| `tests/childSafetyL1Evidence.pgproof.mjs` | **28/28** | `childSafetyL1Evidence.pgproof.txt` |
| 33 upload-touching suites, base vs branch | 7 changed outcome (the stage failing closed, as designed); after an explicit test-only pass-through, all pass. Inherited failures are equal on both sides | `upload-suites-base-vs-branch.txt`, `upload-suites-after-passthrough.txt` |
| Whole backend vitest, base `76f721a6` vs branch | base 2861/2868. Chunk 1: 2943/2950; chunk 2: 2954/2961; review round 1: see §12.8. **The same 7 inherited failing tests, none new** | `whole-suite-comparison.json` |
| 11 plain-node contracts touching the heartbeat, reason codes, the portal and uploads (Command Panel phases 4 and 7, health probes and extension, control plane core, mature rules, child-safety audit coverage, privilege contract, Channel Hub lifecycle, operator and staged uploads) | all pass, at `490ff2e1` and now | `chunk2-contracts.txt` |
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
| `RORA_CHILD_SAFETY_ALERT_EMAIL` | **yes** | Where match alerts and the readiness alarm go. **Owner fact (29 Oct): `rora-contact@rorasocial.com`**, the platform mailbox. **Without it (or the fallback below), the stage holds every image and video upload** (`alert_route_absent`, §12.4) |
| `RORA_MEDIA_ALERT_EMAIL` | yes (the fallback route) | Set to the same `rora-contact@rorasocial.com` (owner fact 29 Oct): L1 falls back to it, and the existing media alerts use it |
| `RORA_CHILD_SAFETY_SPOOL_DIR` | **do not set; no volume** (owner decision #1087, 29 Oct) | The local spool is now only the last resort, used when Storage **and** the database are both unreachable (§13). It defaults to the OS temp dir, which on Railway survives a process restart but not a redeploy. The durable fallback is the restricted database table (migration 04) |
| `PHOTODNA_SUBSCRIPTION_KEY`, `PHOTODNA_ENDPOINT` | **do not set yet** | Slot only; no adapter until approval and documentation |

The server's direct session checks the names exist, never their values. Nobody presses the Railway dashboard Deploy after setting them: the guarded SHA deploy picks them up.

**B. DNS TXT (owner, Arachnid portal).**
- Verify `rorasocial.com` by DNS TXT.
- Media is served from the API origin (`api.rorasocial.com`, Media Gateway). Add it if the portal verifies per hostname.

**C. Order.**
1. Variables, and the DNS TXT step.
2. Read-only P0: re-read live `/health` `deployedSha` and the rollback deployment id.
3. Apply 01, then 02, then 03, then 04, in the owner-granted direct session.
4. Catalog verification:
   - the tables, RLS and zero grants;
   - the function ACLs (record, hold, status, mark, claim, finish and alert states: `service_role` only; the export and the hold guard: no API role);
   - 04: `child_safety_known_content_pending` (RLS on, no grants), its two triggers (`…_immutable`, `…_guard`), the hold, list, read, clear and store-ready functions (`service_role` only), and the two guard functions (no API role); `account_child_safety_hold_v1` and `child_safety_hold_guard_v1` now read the pending table;
   - the `rora_child_safety_hold_guard` trigger on `rora`;
   - the bucket is private;
   - the 02 ACLs.

   Then the **D-066 runtime read**: as `service_role`, `SELECT account_child_safety_hold_v1(0)` → NULL, `SELECT * FROM known_content_match_status_v1('00000000-0000-0000-0000-000000000000')` → `recorded = false`, and `SELECT … FROM child_safety_known_content_evidence` and `… FROM child_safety_known_content_alerts` → permission denied. For 04 (a new table): `SELECT known_content_evidence_store_ready_v1()` → true, `SELECT count(*) FROM list_known_content_pending_v1(1)` → 0, and `SELECT … FROM child_safety_known_content_pending` → permission denied.
5. Guarded SHA deploy of the release commit.
6. `/health`:
   - `deployedSha` is the release commit;
   - `knownContent.configuration.enabledMatchers = 1`;
   - `knownContent.configuration.evidenceKey = "present"`;
   - after the first upload, `knownContent.state = "ready"` (which now also needs the alert route and migrations 01 and 04).
7. A benign generated-image upload on both phones (`android-release`, `ios-release`).

01 must precede the API, because the cleanup gate fails closed (`legal_hold_unverified`) without `account_child_safety_hold_v1`. 02 is independent. 03 may come before or after: the heartbeat model writes the tick without `components` when the column is missing. 04 requires 01 and must also precede the API: the readiness probe `known_content_evidence_store_ready_v1` exists only once 04 is applied, so the new code holds uploads until then.

**Assembly step (not a production step):** rebuild `backend-logic/priv-portal-dist` from `rora-admin-portal` (`vite build`, under `check_go` at `server-assemble`). The Safety screen's report-pending clock and blocked-upload view (§11.2) are in portal source only. `server-fix-continue` may not build, and the committed dist is still the `76f721a6` build.

**D. Rollback.**
- **API:** the then-current Railway target, re-read at P0 (the deployment of `76f721a6` today; never `79b56524` or `4d2327da`). The old code ignores the new objects. **Hold condition:** an API rollback can't remove hold protection. The `rora` delete trigger (migration 01) refuses deleting a held account under any code version, and the hold stays until the 01 rollback, which refuses while any evidence exists. The old code has no known-content stage, so a rollback also stops the scanning. Roll back the API only together with that decision.
- **03:** its rollback keeps the column (no action).
- **02:** its rollback (grants only).
- **04, before 01:** its rollback refuses while any pending row exists (a pending row may be the only copy of sealed evidence) and restores 01's hold functions.
- **01:** its rollback refuses while 04's table exists and while any evidence exists. That is deliberate: evidence under a legal hold is not dropped by a rollback.

**E. Backfill (§6 of the brief).** A separate owner grant, after L1 is verified live: 511 stored objects across 3 buckets on 28 Oct. Not started; it can suspend accounts.

## 8. Owner runbook (draft)

- **On an alert.** Don't download, open or forward the material. File the CyberTipline report (the ESP account once registered; the public form until then) from the case metadata: case reference, upload time, provider classification and hashes, account snapshot. The exact IP and user agent come from the **facts-only** opener, `openEvidenceFacts` in `mediaArch/knownContent/evidenceSeal.js`, which decrypts the facts with the private key and never the image. Then record the NCMEC report ID on the case (`record_child_safety_report_v1`, root or admin), which moves it to `reported`.
- **The related conversation (CS-3, migration PLATFORM_SWEEP 18).** A match in a DM, or a `csam` report on a DM message, account or persona, preserves the conversation window automatically. To include its ids and text in the report, follow the four steps in `phase3-round3.md` §12: find the preservation, run the logged root export, open the sealed copies with `scripts/openPreservedConversation.mjs`, and attach the text. Media stays sealed.
- **The reporting facts.** In the owner's direct session, `SELECT * FROM export_known_content_evidence_v1(<evidence>, <root account>, <live session>, '<purpose>')`. Root only, with a live session; every read is logged in `child_safety_evidence_access_log`. It returns the reporting metadata (account snapshot, uploader id, provider, classification, match type, provider hashes, surface and context, content sha256, MIME, size, coarse address, detection time) plus the envelope and object location; never bytes (§12.5).
- **On a lawful preservation request.** The same export; the sealed object is opened offline with `openEvidence` only for that purpose.

## 9. Open after review round 1

None of these blocks review.

1. **Release and phone proof** (PS-U.04): after the iMac review and under the owner's grant, with the §7 prerequisites set first. The owner has the DNS TXT step, the offline evidence key pair and the variable names (coordinator, 28 Oct).
2. **Backfill** (PS-U.05): a separate owner grant after L1 is verified live.
3. **Client copy (android finding, not a commit; PS-SAFE-WEB-028, P3).** If the owner wants "This upload couldn't be posted" instead of the shared byte-refusal copy, it is a shared-client change. Leak-free either way.
4. **Look Into remote imports** carry no request facts into the seal (no multipart file). The coarse address is null there (PS-SAFE-API-029, P3).
5. **Shield account rate limits:** UNKNOWN, owner supplies (PS-SAFE-INFRA-007).
6. **Disclosure drafts:** `child-safety-l1-disclosures.md` goes to D8. It is not published until L1 is live.
7. **Evidence durability without a volume** (owner decision #1087): the database fallback (§13) replaces the volume. The spool remains the last resort and is lost on a redeploy. Pending rows can be as large as the largest upload (50,000,000 bytes).
8. **Not live-proven:** Supabase Storage semantics (no-upsert conflict, `list` prefix) are modelled on fakes and on the documented API, not exercised against the self-hosted Storage. The first benign phone upload after the release exercises the clear path only.

## 10. What not to redo

- The Shield facts (§3) are read from the pinned sources, and the spec copy is in evidence.
- The live catalog reads for 01 and 02 are done and recorded.
- The entry-point inventory is in test 14; rerun it, don't re-derive it.

## 11. Chunk 2 (coordinator note: items 1 to 4)

### 11.1 Existing-media quarantine (brief §4.4; PS-SAFE-API-005 → fixed-unverified)

The quarantine reuses the **live** ban layer (`TRACK_B_2026-10-03_ban_hides_content.sql`); it adds no new read hook. Read-only on 28 Oct: `account_is_banned_v1` and `account_content_hidden_v1` exist, and the readers call the latter (`evidence/catalog/l1-quarantine-live-results.json`):
- `lifecycle_hidden_existing_subjects`: 9 call sites;
- `media_account_unavailable_v1`;
- `media_verse_is_available_v1`.

`account_is_banned_v1` treats a `removed` user_profile as a ban in force unless it is a suspension whose `suspended_until` has passed. The L1 suspension writes `removed`, `ban_type: suspension` and **no** `suspended_until`, and removes an existing one. So from the moment of the match:
- the uploader's existing posts, comments, Main and Verse messages, Verse chat, profile, personas and resources drop out of every reader that filters through `lifecycle_hidden_subjects`;
- the byte authority refuses the uploader's media;
- the uploader's own Verse becomes unavailable.

This holds "pending review" because lifting is a lowering decision on a restricted code (§11.4). Proof: pgproof check "existing content is quarantined", with the live predicates loaded verbatim.

### 11.2 Portal report-pending clock (brief §4.6; PS-SAFE-ADMIN-006 → fixed-unverified, dist rebuild at assembly)

**API** (`childSafetyCaseService.js`, `privilegeRouter.js`):
- Every case carries `origin`, `reportPending` (awaiting an external report not yet recorded), `reportPendingSince` and `subjectKind` (`blocked_upload` for `upload_admission`).
- `GET /safety/cases?reportPending=true` lists the pending queue oldest first.
- The evidence table is still unreadable to the API, so a case view can only ever hold metadata.

**Portal** (`rora-admin-portal/src/lib/caseClock.js`, `src/screens/SafetyScreen.jsx`, `src/index.css`):
- a ticking "Report pending · 3h 12m" clock on the row and the detail, which turns to attention after a day;
- a "Report pending only (oldest first)" filter;
- the blocked-upload subject label, and a detail note that nothing is shown for these cases at any tier, so the operator reports from metadata and records the NCMEC ID with the existing action.

The committed `priv-portal-dist` must be rebuilt at assembly (`check_go` denied `admin-portal-build` in this task).

### 11.3 Shield in the platform heartbeat (brief §5)

- `platformHeartbeatWriter.js` takes a `components` provider. `server.js` passes `{ knownContent: knownContentHeartbeatSummary() }`: state, enabled matchers, scans, success rate, p95, holds. There is never a match count.
- A provider that throws adds nothing and the tick still writes.
- Migration 03 adds the nullable `components` column.
- If the column is missing, the model retries the tick without it, so the heartbeat can never gap over this change.
- The sustained-failure owner email (`health.js`) is unchanged.

### 11.4 The restricted code (brief §4.4: reason `child_safety_match`)

**The suspension's codes are `["csam_match", "child_safety_match"]`.** `csam_match` is the existing specialist-match code and comes first, so every existing database, worker and portal list already treats the account as restricted. `child_safety_match`:
- is added to `SYSTEM_REASON_CODES` and `CHILD_SAFETY_RESTRICTED_CODES`, so the owner never sees it;
- is added to the guard's not-human-applicable set, so a person can't attach it;
- is mirrored in the portal's restricted set, with a parity test.

**Lifting:** `lift_ban` on this account is a lowering decision on a restricted code, so only a safety operator (admin) can do it, with the required audit (test).

**The Python worker's restricted mirror is deliberately unchanged.** `child_safety_match` exists only on account-level suspensions beside `csam_match`, which the worker set already holds, so L1 needs no worker redeploy.

### 11.5 Disclosure drafts (brief §8)

`child-safety-l1-disclosures.md` holds the privacy-policy section, the Play Data safety mapping and the Apple App Privacy rows. Each claim cites the code it rests on.
- Owner facts: Arachnid's retention terms, the Vision per-surface list (D8).
- Not to be published before L1 is live.

## 12. Review round 1 (iMac #1080, changes-required on `9f0b33fa`)

This round addresses exactly the review's findings: PS-SAFE-API-709 to 713 (the iMac register; server implementation), plus PS-SAFE-API-043 and PS-LEGAL-API-044 (the server register). Each item states what changed and the proof. Nothing outside these findings changed.

### 12.1 Original bytes first (709, P0) → fixed-unverified

- **The split.** `shared/uploadBytes.js` now has two kinds of call:
  - `inspectUploadBytes` and `inspectMessageAttachmentBytes` run the size, MIME and signature checks without transforming anything;
  - `prepareUploadBytes` and `prepareMessageAttachmentBytes` still inspect and then decode safely.
- **The order, on all three paths:** inspect → `admitKnownContent` on the **original** bytes and name → decode → normal storage.
  - **Shared staging:** `stagedMediaUpload.js` `stageUpload`.
  - **Channel Hub:** `attachmentService.js`. It inspects and admits, then decodes and re-inspects, then calls `allocateStage` and uploads.
  - **Operator import:** `operatorMediaUpload.js`.
- **Callers that prepare earlier: none.** Only those three modules call `prepare*`; every other match is a comment. `imageUploadWorker.mjs` is the decoder itself, and `sharePreviewImage.js` renders media that was already admitted.
- **Proof** (`childSafetyL1Review.test.mjs`):
  - the matcher receives exactly the original buffer;
  - `file.buffer` is unchanged after a match or a hold;
  - neither the transformer nor storage is ever called on a match or a hold;
  - the sealed evidence opens to the original bytes and the original name;
  - a cleared upload is decoded only after the check, then goes getBucket → reserve → upload → finish;
  - the operator path behaves the same way.

  The Stage test's source-order checks cover all three paths.
- **A consequence.** An undecodable PNG now meets L1 before the decoder. `verseB6ReaderUploadRefusals.test.mjs` tests the decoder's refusals, so it gets the explicit test pass-through, as the 8 other upload-behaviour files have.

### 12.2 Durable, recoverable match handling (710, P0) → fixed-unverified

**The handler:**
1. Seals the original bytes and the request facts to the owner key.
2. Writes the seal (`known-content/<id>.seal`) and the replayable operation (`known-content/pending/<id>.record.json`) to the private bucket, exactly once and status-first (§12.3). The operation is the exact RPC payload, including the envelope and the ciphertext digest. If either write fails, both go to a local spool: `RORA_CHILD_SAFETY_SPOOL_DIR`, mode 0600, never overwritten. The step outcome `durable` is `bucket`, `spool` or `memory_only`.
3. Records status-first: at most 2 calls. After an error, `known_content_match_status_v1` decides, so an ambiguous commit is never recorded twice.
4. Removes the pending record only once the database holds both the match and the bytes.
5. Revokes the sessions. The reporter is called only for a recorded case.
6. Sends an alert whose content matches what actually happened:
   - **recorded:** the outbox alert (§12.4);
   - **not recorded:** "Child-safety match — recording pending", stating "Case recorded: NO (pending recovery)" and "Account suspended: NO".

**Recovery** is the essential scheduler job `essential.known_content_recovery`. Its name matches the live claim guard `^essential\.[a-z_]{1,50}$`, and the job registers on its first claim. Each run:
- moves spooled files into the bucket. The ciphertext is the same one, checked by digest, and is never re-sealed.
- for each pending record:
  1. checks the status first;
  2. replays the **identical stored operation**;
  3. marks the bytes preserved (`mark_known_content_bytes_preserved_v1`; the digest must equal the sealed ciphertext's);
  4. revokes the sessions;
  5. removes the record when the work is complete.
- delivers the alerts that are due.

Each run handles at most 50 spool files and 100 listed records, and it returns no counts.

**Safety properties:**
- The upload is refused whatever fails, and the normal bucket is never reached on a match.
- Logs carry IDs and a fixed failure word only. Emails carry IDs and step states only. Neither ever carries the envelope or the facts.

**Found and fixed while proving it.** Supabase Storage's `list` `search` filters by name **prefix**. A suffix search would have listed nothing, and recovery would never have found a bucket record. The fix:
- pending records now live in their own folder;
- both storage fakes model one folder level with prefix search;
- negative control: with the old call restored, 2 recovery tests fail.

**Honest limit (superseded by §13).** The spool was the fallback when the evidence bucket was down, and it is lost on a redeploy. The owner chose a database fallback instead of a volume (#1087); §13 implements it, and the spool is now only the last resort.

**Proofs:**
- **vitest:**
  - both record calls fail: the record is durable with its envelope, the alert says "pending", the reporter is not called, and recovery replays the identical operation (`toEqual` on the stored record), followed by the suspension and the outbox alert;
  - an ambiguous commit is resolved by status, with exactly 1 record call;
  - an alert failure after the commit is retried by recovery;
  - the spool and restart case.
- **pgproof** check "PS-SAFE-API-710", through the real SQL as service_role:
  - the replay stores the original envelope;
  - the account is suspended with `child_safety_match`;
  - the preserved-media row exists;
  - the pending record is removed;
  - the outbox alert says "Account suspended: yes".

### 12.3 Evidence write, status first (711, P1) → fixed-unverified

`putExactlyOnce` uploads without upsert. On an error it downloads the key and compares digests:
- equal → `stored` (recovered);
- different → `conflict`, and the object is never overwritten;
- unreadable → `unknown`.

The locator is planned at sealing, and the payload and the evidence row keep it whatever the state. Nothing is re-encrypted under the same id.

**Proofs** (fault-injecting fake):
- response lost after the commit → stored;
- conflict → the other object is left untouched;
- unavailable → the spool;
- restart → the same ciphertext is moved.

### 12.4 Alerts (712, P1) → fixed-unverified

- **Readiness.** It now requires an alert route (`alert_route_absent`) and migration 01 (a status-function probe). `/health` `configuredReady` includes both. §7 marks the alert email as required.
- **The outbox.** `child_safety_known_content_alerts` is written in the record transaction. It has RLS on and no API grants.
  - `claim_known_content_alerts_v1` claims under a lease (`FOR UPDATE SKIP LOCKED`) with a backoff of min(3600 s, 30·2^attempts).
  - `finish_known_content_alert_v1` marks an alert sent, or failed after 8 attempts. Failure words are allowlisted (`^[a-z0-9_]{1,60}$`).
- **Portal.** An upload-admission case shows "Owner alert": `sent`, `pending (N attempts)`, `FAILED after N attempts: report from this case`, or `unknown` (`known_content_alert_states_v1`). The portal dist rebuild happens at assembly.
- **Sustained readiness failures** (5 holds within 10 minutes) raise the same throttled health alarm as sustained scan failures. The alarm carries the reason only, with no match counts.
- **Proofs:**
  - vitest: `alert_route_absent` at delivery; the throttled not-ready alarm; the readiness holds;
  - pgproof: the outbox (lease, retry, failed after 8, states, allowlist).

### 12.5 Audited export with the reporting metadata (713, P1) → fixed-unverified

**What it returns.** `export_known_content_evidence_v1` returns:
- the IDs: `evidence_id`, `case_reference`, `detected_at`, `uploader_user_id`, `account_snapshot`;
- the match: `provider`, `providers`, `classification`, `match_type`, `provider_match` (the provider hashes);
- the context: `surface`, `verse_id`, `conversation_id`, `intent`;
- the object facts: `content_sha256`, `mime`, `media_class`, `size_bytes`, `coarse_address`, `bytes_preserved`;
- the storage: the bucket and key, the seal, `preserve_until`.

It never returns bytes.

**Its guard.** Root only, with a live session. Every read is logged. No API role can execute it. The exact address and user agent stay inside the seal, readable only through the facts-only opener.

**Proof** (pgproof):
- root gets every reporting fact, and no column holds bytes;
- one access-log row per read (3 reads, 3 rows);
- admin is refused (`evidence_owner_required`);
- a dead session is refused;
- service_role gets 42501.

No portal path or image-rendering path exists for it.

### 12.6 Rollback hold condition (release-proposal correction) → fixed-unverified

`child_safety_hold_guard_v1` is a BEFORE DELETE trigger on `public.rora` that refuses deleting an account while its hold is in force (`child_safety_legal_hold`). It is in migration 01, so:
- an API rollback to any earlier code still can't delete a held account;
- the 01 rollback refuses while evidence exists, so the trigger outlives the evidence.

**Proof** (pgproof): the delete is refused and the row stays. After the hold lapses, the delete succeeds and the evidence survives (it has no FK).

§7.D now states the condition.

### 12.7 Log field (043) and legal bindings (044) → fixed-unverified

- **043.** Every handler and recovery log uses `failure` with a fixed word: `seal_failed`, an `evidence_key_*` reason (`absent`, `invalid`, `not_rsa`, `too_short`), `record_failed`, `spool_failed`, `spool_move_failed`, `record_replay_failed`, `pending_replay_failed`, `pending_store_unverified` (§13), `claim_unavailable`, `send_failed` or `alert_route_absent`. There is no `code` key and no provider error text.
- **044.** Exactly the 10 bound files L1 changed were refreshed: the 8 the review named, plus `shared/uploadBytes.js` and `roraArch/services/accountLifecycleScheduler.js`, which changed in this round. Each hash is the sha256 of the file bytes, as `releaseGuard.mjs` computes it. `activationAllowed` stays `false`. `checkLegalRelease` shows **only the 4 inherited issues**.

### 12.8 Verification this round

| Proof | Result | Evidence (`evidence/child-safety-l1/`) |
|---|---|---|
| L1 vitest: Stage 15, LegalHoldGate 3, Chunk2 11, **Review 12**, plus 4 upload suites (`uploadBytes`, `mainBatch4MessageBytes`, `mainBatch4ImageQueue`, `verseB6ReaderUploadRefusals`) | **74/74** | `childSafetyL1-review-round-vitest.txt` |
| Disposable Postgres 17 (`childSafetyL1Evidence.pgproof.mjs`) | **24/24** at `01e3457f`; **27/27** with 04 (§13) | `childSafetyL1Evidence.pgproof.txt` |
| Whole backend vitest vs base `76f721a6` | **2966/2973**, the same 7 inherited failures, **none new**. The first run of this round found 1 new failure (SR6-06), fixed in §12.1 | `whole-suite-comparison.json` (`branchReviewRound1`) |
| 15 plain-node contract commands | 13 pass. `essentialScheduler` (embedded-postgres `libpq.so.5` missing) and `mobileRetention.proof` (needs its own disposable harness) fail **identically at the base**. Both are inherited and environmental | `review-round-contracts.txt` |
| `checkLegalRelease` | only the 4 inherited issues | this section |
| Negative control: the Storage `list` prefix | the old call fails 2 recovery tests, and the fix passes them | this section |
| Credential and private-fact grep over the saved logs (fixture addresses, usernames, envelope fields, user agent) | **no match** | this section |

**Not done:**
- a negative control of the whole review suite against `9f0b33fa`: it imports this round's new exports, so it can't load there;
- the portal build (`check_go` was denied earlier; the dist is rebuilt at assembly);
- any live Storage, Shield or email call.

**Images** are generated solid-colour PNGs, and every provider answer is mocked.

## 13. Owner decision #1087: a database fallback for match evidence, no Railway volume

**The decision** (owner, 29 Oct, through the coordinator):
- no Railway volume;
- if the private Storage write fails during a match, keep the sealed evidence and the replay operation in a restricted database table, as ciphertext only and under the legal hold;
- the recovery job moves them to Storage when Storage is back;
- the local spool is only the last resort, when the database is unreachable too.

This is a delta on `01e3457f`. The 709 to 713 fixes are unchanged.

### 13.1 Migration 04 (`…04_known_content_pending.sql`, pre-approved, sensitive)

**`child_safety_known_content_pending`** holds one write-once row per match whose Storage write failed:
- the **exact record operation**: the RPC payload recovery replays. It holds the same metadata as the evidence row, never the bytes, and never the exact address or user agent, which exist only inside the seal;
- the **sealed ciphertext** (`bytea`) when it didn't reach Storage, or NULL when it did;
- `preserve_until`, at least one year after `held_at`.

**Envelope and digest consistency (corrected in §14, PS-SAFE-API-714).** The API's sealer (`evidenceSeal.js`) does the encryption. The constraints validate consistency: a sealed row needs a well-formed envelope, and the stored bytes' sha256, `seal_sha256` and the envelope's `contentCiphertextSha256` must all agree. That is not, by itself, a mathematical proof of encryption. Size: from 1 byte up to the evidence bucket's 64 MiB object limit. The largest upload today is 50,000,000 bytes (`MESSAGE_ATTACHMENT_MAX_BYTES`), so **a row can be as large as the largest upload**. In transit it is base64 (about 4/3 of that size) through the API's RPC.

**Restricted.** RLS is on, with no policy, and nothing is granted to anon, authenticated or service_role. Only these definer functions touch the table, all `service_role` EXECUTE:
- `hold_known_content_pending_v1`: an idempotent insert. A retry returns `held`; other content under the same id returns `conflict`;
- `list_known_content_pending_v1`: returns no ciphertext, at most 50 rows;
- `read_known_content_pending_seal_v1`: one row's ciphertext, base64;
- `clear_known_content_pending_v1`;
- `known_content_evidence_store_ready_v1`: the new readiness probe, so an unapplied 01 or 04 holds uploads.

**Write-once, and the last copy is protected:**
- a BEFORE UPDATE trigger refuses every update;
- a BEFORE DELETE trigger refuses deletion, by any role and under any code version, until the match is recorded **and**, for sealed evidence, the evidence row says the bytes are preserved under the same digest.

**Under the legal hold.** 04 replaces 01's `account_child_safety_hold_v1` (the purge gate) and `child_safety_hold_guard_v1` (the `rora` delete trigger) so that they count pending rows too. A match held only in the database already blocks the purge and any delete of the account.

**The rollback** (`…04_…rollback.sql`):
- refuses while any pending row exists;
- otherwise restores 01's two function bodies byte for byte (proven) and drops the table and its functions.

01's rollback now refuses while 04's table exists, so the order is enforced: 04 first.

### 13.2 The handler and recovery (`matchHandling.js`, `admissionStage.js`)

**At a match**, after sealing, the two Storage writes (seal, then record) run status-first as before. Then the evidence goes to the first of these that works:
1. **Both stored:** `durable: bucket`, as before.
2. **Either write failed:** `hold_known_content_pending_v1`, called twice at most (the second call settles a lost response), holds the exact operation and, if the seal didn't reach Storage, the ciphertext. Result: `durable: database`.
3. **The database is unreachable too:** the 0600 local spool. Result: `durable: spool`.

Recording then proceeds unchanged and status-first. A database copy with no ciphertext (the seal did reach Storage) is cleared at once when the record succeeds. A copy holding ciphertext waits for recovery.

**Recovery** (`essential.known_content_recovery`) runs in this order:
1. **Spool:** to Storage; if Storage is still down, into the database. Spool files are deleted only after one of the two holds them.
2. **Database rows, oldest first, 20 per run:** each run
   - reads the ciphertext and checks it against `seal_sha256`;
   - stores it with `putExactlyOnce`;
   - **reads it back and checks the digest again**, because the database copy may be the last one;
   - replays the identical operation if the match isn't yet recorded, marks the bytes preserved and revokes the sessions;
   - only then clears the row.

   A conflict, or a read-back that can't be verified, leaves the row in place.
3. **Bucket records,** as before.
4. **Alerts.**

The pending alert names the place: "sealed, in the restricted database fallback", or for the spool, "sealed, in the local recovery spool (lost on a redeploy)".

### 13.3 Proof

**vitest** (`childSafetyL1Review.test.mjs`, 14/14), with a fake database that models 04's semantics:
- **Storage down at a match:** the database holds the identical operation and the ciphertext. The ciphertext's digest equals the envelope's, it opens to the original, and the stored bytes don't contain the plaintext. No spool file is written.
- **Storage still down:** recovery keeps the copy.
- **Storage back:** the same ciphertext is stored, read back and marked, the copy is cleared, and the record is called once.
- **Conflict under the key:** the copy is kept, the evidence stays unmarked, and no clear is attempted.
- **Storage and database both down:** spool. Restart 1 (database back, Storage down): the spool moves into the database and the match is recorded. Restart 2 (Storage back): the same ciphertext is stored and the copy is cleared.

**Disposable Postgres 17** (`childSafetyL1Evidence.pgproof.mjs`, 27/27). It runs the **real** handler and recovery as service_role through `pgRestSubset`:
- **04 itself:** it applies idempotently; the table is restricted; function grants are service_role only, and the guards have none; D-066 reads as service_role.
- **Storage down at a match:**
  - the row's bytes, digest and envelope agree, it carries the 1-year hold, it opens to the original, and the stored bytes don't contain the plaintext;
  - an UPDATE is refused, and a DELETE is refused even for the table owner;
  - `clear` refuses a wrong digest, and refuses before the bytes are preserved;
  - a retried hold returns `held`; other content under the id is `conflict`;
  - both CHECKs refuse wrong bytes and a wrong digest (23514);
  - 04's rollback refuses while the row exists, and 01's refuses while 04 exists;
  - recovery stores the same ciphertext, marks it preserved, writes the preserved-media row and clears the copy.
- **Database-only hold:** a match held only in the database puts the account under the hold. The purge gate and the delete trigger both see it, and recovery records the match and then clears the copy.
- **Rollback and re-apply:** 04's rollback restores 01's bodies byte for byte, keeps the grant, and keeps the 01 hold in force. 04 refuses without 01 (`migration_01_required`). 01 and 04 re-apply.

**Also:**
- the Stage suite gains a readiness case: the probe returning false (04 absent) holds;
- L1 + upload vitest: **76/76**;
- whole backend suite: **2968/2975**, the same 7 inherited failures, none new (`whole-suite-comparison.json` `branchOwnerFallback04`);
- the 15 contract commands: unchanged (13 pass; the 2 inherited environment failures);
- `checkLegalRelease`: only the 4 inherited issues. No bound file changed in this delta.

### 13.4 Limits

- **Not live-proven.** The PostgREST request-body limit of the self-hosted API, for a base64 row of up to about 67 MB, is UNKNOWN (owner supplies). If the RPC is refused for size, the match falls to the spool and the alert says so. Storage and PostgREST behaviour remain modelled.
- **Database load.** A large row is written once and read once by recovery. It is never updated (no lease column), so its CHECK hashes run only at insert.
- **Order.** Recovery handles at most 20 database rows per run, oldest first. A row whose store can't be verified (Storage still down, or a conflict under the key) is kept and logged with its id only (`pending_store_unverified`). Newer rows wait behind it only if 20 or more are stuck.

## 14. Review of `8a34c002` (iMac #1097): PS-SAFE-API-714, NULL-safe seal gates → fixed-unverified

**The finding (P1, iMac register).** Three SQL predicates passed on SQL NULL when the seal metadata was missing:
1. 04's digest CHECK compared the operation envelope's digest with `seal_sha256`. A missing envelope digest made that NULL, and a CHECK accepts NULL.
2. 01's `mark_known_content_bytes_preserved_v1` accepted an empty envelope and a NULL digest (`IS DISTINCT FROM` of two NULLs is false), and marked the bytes preserved.
3. 04's delete guard evaluated `NOT (…)` to NULL, so PL/pgSQL skipped the refusal and `clear_known_content_pending_v1` removed the row.

The iMac reproduced the chain on PostgreSQL 18.4 through the service-role functions, with benign text bytes and `envelope = {}`.

**The fix: one strict, never-NULL definition, used by every gate.**
- **Migration 01** adds `known_content_seal_envelope_valid_v1(jsonb)`. It is IMMUTABLE and returns false rather than NULL. It requires:
  - the exact algorithm `rora-evidence-seal.v1:RSA-OAEP-256+A256GCM`;
  - a 64-hex `contentCiphertextSha256`;
  - `wrappedKey`, `contentIv`, `contentTag`, `factsIv`, `factsTag` and `factsCiphertext`, each as a base64 string.

  It also adds `known_content_seal_digest_v1(jsonb)`: the digest, or NULL when the envelope isn't valid. Callers compare its result explicitly as TRUE. Neither function is granted to anon or authenticated.
- **The evidence table's seal CHECK** uses the validator. An invalid seal is refused even for the table owner.
- **`record_known_content_match_v1`:** an envelope that is present must be valid, and preserved bytes need a valid one (`evidence_envelope_invalid`).
- **`mark_known_content_bytes_preserved_v1`:**
  - refuses a NULL or non-64-hex digest first (`evidence_digest_invalid`);
  - requires a valid stored seal (`evidence_not_sealed`);
  - requires an explicitly TRUE digest match (`evidence_digest_mismatch`);
  - applies all of this to rows already marked too. The early return now comes after the checks.
- **04's CHECKs** distinguish the two legitimate shapes:
  - **metadata-only:** no envelope, no digest, no bytes (a vendor test, or no seal key);
  - **sealed:** a valid envelope whose digest is explicitly `seal_sha256`. Bytes, when present, must hash to it.

  Every comparison sits inside `coalesce(…, false)`. A sealed operation can't be downgraded to metadata-only.
- **04's delete guard** refuses whenever `(bytes_preserved AND seal digest = seal_sha256)` is not TRUE. A NULL refuses.
- **The order guard:** 04 refuses unless 01's validator exists (`migration_01_required`).
- **The rollback:** 01's rollback drops the validators after the tables whose CHECKs use them. 04's rollback is unchanged (`cedabaaf…`).
- **Wording corrected.** The guarantee is the API's sealer plus validated envelope and digest consistency. It is not "never plaintext by constraint" (§13.1, the 04 header and the table comment).

**Proof on a real PostgreSQL 17** (docker `postgres:17`, `childSafetyL1Evidence.pgproof.mjs`, **28/28**). The new check runs through the real service-role functions:
- **The hold refuses (23514), and no row is written, for 11 shapes:**
  - envelope missing;
  - `{}` (the iMac's probe);
  - JSON null with a digest;
  - the digest key missing;
  - the digest null;
  - the digest malformed;
  - the digest wrong;
  - a field missing;
  - a wrong algorithm;
  - a sealed operation downgraded to metadata-only;
  - bytes without a digest.

  The legitimate metadata-only and sealed shapes still hold.
- **The record function refuses** an empty envelope, a NULL-digest envelope, a string envelope, and preserved bytes with no envelope.
- **The mark function** refuses NULL, `""`, `"ZZ"` and uppercase hex as invalid, and a wrong digest as a mismatch. It does so both before and after marking, and accepts only the exact digest.
- **`clear`** refuses before preservation, and refuses a NULL stored digest. It clears only once the match is settled.
- **The evidence table's CHECK** refuses `seal = '{}'` from the table owner.
- **Defence in depth:** inside a rolled-back transaction, the evidence CHECK is dropped and an evidence row claims preserved bytes under an empty seal. The guard still refuses deleting the sealed fallback row. The rollback restores the CHECK, and the proof asserts it.
- **The rollback checks** now also assert that 01's rollback removes both validators. Everything earlier still passes: the real handler, recovery replays and the byte-exact 04 rollback.

**Negative control:** the same new proof against the `8a34c002` SQL (`git archive`, with only the two new validator-grant assertions removed). The first 21 checks pass, then the 714 check fails at its first case, because the old CHECK accepts a hold with no envelope (`evidence/child-safety-l1/pgproof-714-negative-control-8a34c002.txt`).

**Carried.** No JavaScript changed in this delta, so these results stand:
- L1 + upload vitest 76/76;
- the whole suite 2968/2975 (the same 7 inherited failures);
- the 15 contract commands (13 pass, plus the 2 inherited environment failures).

No other test reads these migration files. `checkLegalRelease` shows only the 4 inherited issues; no bound file changed.

**Migrations at this commit:**

| File | sha256 |
|---|---|
| 01 | `b3452392c7521b390d2ef329eaf65d280e6ec3ba49b6989faa3ffa558dd57305` |
| 01 rollback | `30d050b2f374c60a20e5a956ee09ab27fe4b89e867652702749560bc76e80a72` |
| 04 | `30a21e5c86d170ce313a9e175e0dac97a5083d1af8010d900a71ea6eaba5878b` |
| 04 rollback | `cedabaafc0e4bcf8dda627b256324a0298bcdee758c7b69ea5b219467ff8ed86` (unchanged) |

02 and 03 and their rollbacks are unchanged.

**Not in this delta:**
- the portal action pass for the two SWEEP-SOCIAL test reports. It is the owner's standing directive, but this task is limited to the review's findings, so it runs in its own server-audit turn;
- PS-STORE-IOS-715, which is the iMac's and the owner's.
