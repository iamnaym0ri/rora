# Media safety implementation: shared contracts (v1, 2026-10-06)

These are the binding contracts across the worker, database and backend workstreams of branch `server/media-safety-implementation`. Owner direction:
- Google Vision covers images.
- Google Video Intelligence covers video explicit-content detection.
- The launch is SFW-only.
- Specialist capabilities (PhotoDNA, CSAI Match, Content Safety API) are built but inactive.
- Mature content stays disabled.

Sources:
- `docs/parking.md` (coordinator handoff, revision 2, 2026-10-06);
- `rora-p8b-main/docs/reports/rora-google-media-safety-investigation-2026-10-06.md` (investigation, corrected by the handoff).

A change to anything in this file needs the lead's agreement, because other workstreams depend on it.

## 0. Ground rules

1. **No publish-first, ever.**
   - Recipients and the public get no access to new media before its required checks complete for the exact bytes, revision and policy.
   - Rollback never restores publish-first. The safe fallbacks are `hold_all` (new media is admitted but stays held for a human) or `refuse_new` (new media uploads get a typed refusal while text keeps working).
   - Both are selected by `RORA_MEDIA_ADMISSION_MODE` (`enforce` is the default, then `hold_all`, then `refuse_new`).
2. **Creation time is immutable.** Delivery order uses a separate `visible_at` (§3).
3. **Unscreened is never clean.** `manual`, `unavailable_required`, `failed` and `pending` never release.
4. **A general classifier never produces a child-safety code, a case or an external report.**
5. **Human decisions win** for the revision they reviewed (`actioned_by`, `metadata.humanClearedAt`, and the new `media_admissions.human_decision`).
6. **Existing content is not swept, re-screened or released** as a side effect of deploying this. Backfill is a separate, explicit proposal.
7. Every migration ships with a rollback file. Each is rehearsed on disposable Postgres from the production schema: apply twice, catalog check, runtime-identity read (D-066), behaviour proof, rollback, re-apply. **Nothing in this batch is applied to production**; application belongs to the coordinated release. Items AGENTS.md marks "stop and ask" are listed in the release package for one owner decision.

## 1. Media classes and required capabilities (launch policy `mediaSafety.v1`)

| Class (from authoritative stage MIME) | Required at launch | Admission behaviour |
|---|---|---|
| `image` (jpeg/png/webp; static gif/webp) | `suitability.image` (Vision SafeSearch on a bounded rendition) | Automatic release on pass |
| `animated_image` (gif/webp with >1 frame) | `suitability.image` over **every** frame up to a declared limit (`framesTotal` read from the decoder, never inferred) | Above the limit: held for a human (`coverage_incomplete`), never "complete" |
| `video` (mp4, quicktime, webm) | `suitability.video` (Video Intelligence `EXPLICIT_CONTENT_DETECTION`, service-account auth) | Automatic release on a complete pass covering the whole duration. Optional supplementary Vision frame sampling records honest timestamps and coverage; it never replaces the required check |
| `audio`, `pdf`, `text` | **None available.** Declared unsupported for automated screening | Held for human review (`awaiting_review`, reason `unsupported_media_class`). Never auto-released |
| External URL (GIF provider, `mediaUrl` strings) | Must first be fetched from an allowlisted host into a staged object, then treated as above | Unverified external URLs are refused (`external_media_unverified`) and never bypass admission |

Specialist capabilities (`child_safety.known_image`, `child_safety.known_video`, `child_safety.priority`) are `unavailable_not_required` at launch: recorded, never shown as a pass, never blocking.

## 2. Normalized result `rora.media-safety.v1`

The worker writes this into `moderation_media_jobs.result` and into `media_admissions.assessment`:

```json
{ "schema":"rora.media-safety.v1",
  "subject":{"type":"main_dm_message","id":"…","revision":"<sha256 hex>"},
  "objects":[{"objectId":"<owned_media_objects.id|null>","sha256":"…","mime":"video/webm","bytes":4351895,"class":"video"}],
  "policy":{"versionId":"<uuid>","version":"1.1.0","mappingVersion":"sfw-2026-10-06.1","required":["suitability.video"]},
  "capabilities":{
    "suitability.video":{"status":"completed","outcome":"pass","provider":"google.videointelligence","model":"builtin/stable",
       "coverage":{"kind":"provider_frames","durationMs":10010,"firstOffsetMs":0,"lastOffsetMs":9500,"frames":10,"complete":true},
       "operationRef":"projects/…/operations/…","startedAt":"…","completedAt":"…","attempt":1},
    "child_safety.known_video":{"status":"unavailable_not_required","reason":"not_activated_by_policy"}},
  "suitability":{"verdict":"pass|review|refuse","reasonCodes":[]},
  "childSafety":{"status":"not_screened","restrictedReview":false,"caseReference":null},
  "decision":{"action":"release|hold_review|refuse|retry","complete":true,"writer":"system:media-worker","jobId":0,"decidedAt":"…"},
  "timings":{"enqueuedAt":"…","claimedAt":"…","workerBootAt":"…","fetchMs":0,"normalizeMs":0,"providerSubmitMs":0,"providerWaitMs":0,"applyMs":0} }
```

**Capability status:** `completed | pending | failed | unavailable_required | unavailable_not_required | not_applicable`.

**Suitability outcome:** `pass | review | refuse`.

**Child-safety status:** `match | suspicion | no_match | unknown | not_screened`.

**Reason codes, new or corrected.** The JS contract is in `moderationArch/shared/contracts.js`; the Python mirror is in `embed-worker/media_policy.py`.
- `adult_policy_violation` (unchanged).
- `violent_imagery` replaces violence→`credible_threat` for classifier output. `credible_threat` stays a user-report and text reason.
- `screening_unavailable`, `coverage_incomplete`, `unsupported_media_class`, `required_capability_unavailable`, `external_media_unverified`.
- `csam_suspected_derived` is **legacy, never emitted again**. It stays in the floor lists so historic holds remain restricted.

**Restricted child-safety codes (one shared set):** `csam`, `csam_match`, `csam_uncertain`, `csam_suspected_derived`, `child_safety_review_priority`. The worker, queue filters, clear guards and byte withholding all use this set.

## 3. Database contract

Prefix for new objects: `media_safety_`. Migration files: `backend-logic/scripts/sql/MEDIA_SAFETY_2026-10-06_<nn>_<name>.sql` + `.rollback.sql`.

### 3.1 `public.media_admissions` (one reusable admission ledger)

| Column | Notes |
|---|---|
| `id` | uuid primary key |
| `subject_type` | text, CHECK in the moderation subject types, plus `board_cover`, `verse_visual`, `verse_resource` |
| `subject_id` | text |
| `revision` | text: sha256 of the subject's media digests and text revision |
| `owner_user_id` | bigint |
| `state` | text CHECK `checking \| awaiting_review \| refused \| released \| cancelled \| superseded` |
| `required_capabilities` | text[] |
| `objects` | jsonb: `[{objectId, sha256, mime, class, bytes}]` |
| `policy_version_id` | uuid |
| `mapping_version` | text |
| `assessment` | jsonb (§2) |
| `hold_reason` | text |
| `human_decision` | jsonb: `{actor, decision, revision, at}` |
| `pending_target` | jsonb: for slot-replacement surfaces (profile picture etc.), the value to install at release |
| Timestamps | `admitted_at`, `decided_at`, `released_at` |

- Unique `(subject_type, subject_id, revision)`.
- RLS on; service_role only; no anon/authenticated grants.

### 3.2 Delivery order for message tables

- Add `visible_at timestamptz` to `main_messages`, `dm_messages` and `verse_chat_messages`.
- The BEFORE INSERT commit-order trigger sets `visible_at := created_at` for unheld rows and leaves it NULL for held rows.
- Release sets `visible_at := greatest(clock_timestamp(), max(visible_at in conversation) + 1 µs)` under the same conversation lock.
- **`created_at` is never rewritten.**
- Since-mode paging uses `(visible_at, id)`: `nextSince` is emitted from `visible_at`, and a client-built `created_at|id` cursor still works because unheld rows have `visible_at = created_at`.
- History paging (`before`) stays on `(created_at, id)`.
- Unread counts and read marks compare `visible_at` against `last_read_at`.

### 3.3 Holds at insert (no recipient effect before release)

A message table insert carrying admission metadata creates, **in the same transaction**:
- a `moderation_subject_state` row `soft_hidden` + `pending_review` with `metadata.admission = {admissionId, state:'checking'}`, and
- the `media_admissions` row.

Admission metadata travels in `main_messages.meta.mediaAdmission`, and in new nullable `media_admission jsonb` columns on `dm_messages` and `verse_chat_messages`.

While held:
- `enqueue_main_message_notification_v1` does not arm the push job;
- unread functions exclude the row;
- inbox events, doorbells and `signalUnread` are not emitted by the API;
- `authorize_owned_media_v4` already denies non-visible message media to everyone, sender included. The sender keeps the local preview.

### 3.4 One release path

`media_safety_release_v1(p_admission_id uuid, p_revision text, p_actor jsonb)` is SECURITY DEFINER and service_role only. It is the only path from held to released.
- It is called by `media_safety_apply_automated_decision_v1` (worker) and by the human clear paths (privilege clear, `decide_reviewed_post_v1`, subject media review).
- It verifies the revision and that the admission state is releasable.
- It sets the subject state to `visible`/`clean` and `visible_at`.
- It re-arms the push job (`main_message_notification_jobs` → pending, attempts 0, 4 h expiry).
- It inserts **one** row into `media_safety_release_outbox` (unique on `admission_id`) and writes the `cleared` moderation event.
- Idempotent: a second call returns `already_released` and has no effect.

Slot-replacement surfaces (profile picture, banner, Verse profile picture, board cover, Verse visual) copy `pending_target` to the live field in the same transaction.

### 3.5 Release outbox

`media_safety_release_outbox(id bigserial, admission_id uuid unique, subject_type, subject_id, created_at, lease_owner, lease_until, attempts, done_at, last_error)`.

The API drains it with leased claims and performs the logical-delivery effects:
- doorbells, `signalUnread`, `reopenAllSeats`, inbox events (idempotency key `dm:<msg>:<seat>`), mentions, activity;
- an embedding job for posts.

Each effect is idempotent per admission.

### 3.6 Automated decision writer

`media_safety_apply_automated_decision_v1(p_job_id bigint, p_worker_id text, p_attempt int, p_admission_id uuid, p_revision text, p_policy_version_id uuid, p_result jsonb)`, SECURITY DEFINER.

It checks:
- the job claim (status `claimed`, `claimed_by`, `attempts`);
- the revision and object digests;
- that the policy is active;
- that every required capability is `completed`.

It refuses with `human_decision_preserved` when a human decision covers this revision, or when a restricted code or open case exists.

Allowed actions:
- release (calls `media_safety_release_v1`);
- hold for review (`quarantined`);
- refuse (`removed`/`actioned`);
- retry (leave held, set `available_at`).

It writes `moderation_events` (actor_type `system`, `new_state.automation = {jobId, workerId, attempt, revision, digests, policyVersionId, mappingVersion}`) atomically. It never lowers a human decision and never clears a floor code.

### 3.7 Operation identity and cancellation

- New `client_operation_tombstones(user_id, kind, operation_id, cancelled_at, reason)`, primary key `(user_id, kind, operation_id)`.
- `cancel_client_operation_v1(p_user, p_kind, p_operation)` and `record_client_operation_v1` (receipt trigger) serialize on `pg_advisory_xact_lock(hashtextextended('client-op:'||user||':'||kind||':'||op, 0))`.
- A BEFORE INSERT guard on `main_messages` refuses an insert whose operation is tombstoned (`operation_cancelled`) under the same lock.

Results:
- Cancel with no receipt: writes a tombstone, returns `cancelled`.
- Cancel with a receipt: returns `committed` and the message id. It never deletes the message; withdrawal is the separate owner delete.

### 3.8 Screening results and video operations

`media_screening_results(sha256, capability, provider, model, rendition_version, owner_user_id, status, operation_name, signals jsonb, coverage jsonb, submitted_at, completed_at, error jsonb)`, primary key `(sha256, capability, provider, model, rendition_version, owner_user_id)`.

- Persists Google operation names, so a restarted worker resumes polling instead of resubmitting.
- Stores raw signals only for complete answers.
- Reuse is only for the same owner and only for `completed` rows. Decisions are recomputed under the current mapping.

### 3.9 Other database items

| Item | Status |
|---|---|
| Specialist and reporting tables (`child_safety_report_submissions` outbox: `submitted \| finished \| retracted \| unknown`, dedupe by case + object) | **No auto-submit path**; activation is disabled by the absence of credentials and a policy flag |
| `child_safety_cases` columns `origin`, `resolved_by`, `acknowledged_by`; partial unique index on open cases | Additive |
| Clear and restore guards for restricted codes | SQL + JS |
| Least-privilege worker role `rora_media_worker` | Plan + disposable proof; production cutover is an operator step at release |

## 4. Backend API contract

### 4.1 Typed errors on `POST /messages/send`, Look Into, Verse DM, Verse chat, forward and edits

| Condition | HTTP | Body `code` | Client meaning |
|---|---|---|---|
| Unsupported MIME or class policy refusal | 400 | `unsupported_media_type` | Permanent; stop |
| Bytes fail validation | 400 | `invalid_media_bytes` | Permanent |
| Too large / too many | 400 | `file_too_large` / `too_many_files` | Permanent |
| Storage MIME refusal (provider says unsupported) | 400 | `unsupported_media_type` (`source:"storage"`) | Permanent |
| Same key, different payload | 409 | `idempotency_conflict` | Recover the original |
| Upload stage key conflict | 409 | `media_upload_key_conflict` | Start a new submission |
| Operation cancelled | 409 | `operation_cancelled` | Stop |
| Stage expired | 410 | `media_upload_expired` | Re-pick |
| Transient storage, provider or DB failure **before** commit | 503 + `Retry-After` | `media_upload_transient` / `temporarily_unavailable` | Retry with the same key |
| Commit outcome unknown (error after the insert could have committed) | 503 | `outcome_unknown` | Reconcile with `GET /actions` before retrying |
| Media admission mode `refuse_new` | 503 | `media_uploads_paused` | Text unaffected |

Never a bare 500 for these. A truly unexpected error stays 500, and the client treats it as unknown and reconciles.

### 4.2 Status and cancel

- `GET /rora/main/actions/:kind/:operationId` returns the authoritative `{state:'not_found'|'cancelled'|'committed', committed:bool, result?: <owner view including _moderation and admission>}`. An owner's held or removed message returns 200 with the owner view, not 410.
- `POST /rora/main/actions/:kind/:operationId/cancel` returns `{state:'cancelled'}`, `{state:'committed', result}` or `{state:'not_found_but_tombstoned'}`.

### 4.3 Owner-visible admission fields (additive)

- `_moderation.admission = {state:'checking'|'awaiting_review'|'refused'|'released', since, reasonCode?}`
- `_moderation.review = {stage:'automated'|'human'}`

`viewerVisibility` is unchanged for C5 compatibility. Recipients never see held items.

### 4.4 Worker dispatch

After an admission or job insert commits, the API calls `POST {EMBED_WORKER_URL}/moderation/dispatch` (Bearer worker token, debounced). The worker returns 202 and drains in its bounded executor. The 60 s essential tick stays as the recovery sweeper and respects `available_at`.

## 5. Worker contract

- `embed-worker/google_credentials.py`: an explicit loader.
  1. `RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON` (raw JSON),
  2. else `RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_FILE`,
  3. else ADC through `GOOGLE_APPLICATION_CREDENTIALS` (a path).
  - Scope `cloud-platform`.
  - It never logs key material.
  - `GOOGLE_VIDEO_INTELLIGENCE_API_KEY` is ignored.
- `embed-worker/media_policy.py`: the versioned `decide_suitability(signals, mapping_version)`, reason codes and restricted set.
- Video:
  - submit through service-account auth;
  - persist the operation in `media_screening_results`;
  - resume on the next pass;
  - check `VideoAnnotationResults.error` and segment coverage against the probed duration (ffprobe);
  - incomplete → `retry` until a bounded window, then `hold_review` with `coverage_incomplete`.
- Vision:
  - the key goes in the `x-goog-api-key` header;
  - bounded rendition (≤2048 px long edge, JPEG, total request ≤ 8 MiB after base64, including batches);
  - EXIF orientation applied;
  - per-frame animated screening with actual `framesTotal`;
  - decode errors → `review`.
- `POST /moderation/dispatch`: 202, bounded executor (images 4, video 2), atomic claims, no overlapping scans per subject.
- `GET /moderation/capabilities`: non-secret capability status.

## 6. File ownership (no two workstreams edit the same file)

| Workstream | Owns |
|---|---|
| **WK** (worker) | `embed-worker/**`, `infra/legal-release/embed.Dockerfile` |
| **DB** (database) | `backend-logic/scripts/sql/MEDIA_SAFETY_*`, `backend-logic/tests/mediaSafety*.pgproof.mjs`, `backend-logic/tests/helpers/mediaSafetySchema*.mjs` |
| **MSG** (messaging and upload) | `backend-logic/roraArch/**`, `backend-logic/shared/**` (except `shared/legal/**`), `backend-logic/middlewares/**`, `backend-logic/pushArch/**`, `backend-logic/realtimeArch/**`, `backend-logic/server.js`, their tests |
| **MOD** (moderation, Verse and media) | `backend-logic/moderationArch/**`, `backend-logic/verseArch/**`, `backend-logic/mediaArch/**`, `rora-admin-portal/**`, their tests |
| **LEAD** | `shared/legal/release.json` bindings, `docs/**`, integration, production reads, provider probes, the release package, the C6 patch |

## 7. As-built deltas (2026-10-07; these supersede the sections above where they differ)

- **Holds are enforced by the database for any media-bearing insert** (migration 04), whether or not the API sent an envelope. API metadata only adds detail; origin is `db_default` or `api`. One job per checking admission (`moderation_media_jobs.media_url = 'admission:<id>'`).
- **Slot subjects:** one subject per slot, `subject_id` = key or `key:<slot>`, where the slot is the target column or last path element. API slot inserts are allowed by an INSERT-only grant, constrained by the write guard. `main_group_avatar` was added.
- **Restricted check:** `media_safety_admission_restricted_v1` also counts an admission's own hold reason and assessment codes. `human_decision.restricted` is recorded on the restricted path.
- **Worker:** uses the DB claim/decide/fail/active-policy functions when present, so it can run as `rora_media_worker`.
  - Retries with a pending capability do not consume attempts.
  - `retryAfterSeconds` decimals are accepted.
  - Posts are screened only while under an active machine hold, so visible posts are never re-screened incidentally.
- **Upload classes:** DMs and Verse chat accept images and video only (D-010); audio, PDF and text are refused at the parser. Channel Hub and Resources keep PDF/text under human review.
- **Mature rules:** a MATURE relaxation returns `classify_mature` (held at launch), never `pass`, in both JS and Python, with parity proven.
- **Release effects:** `verseArch/services/mediaReleaseEffects.js` handles Verse subjects; the drainer loads it before its first claim. A canonical Verse visual is written through the canonical configuration writer (the DB records `canonicalWriter=true`).
- **Errors:** RMS01 (release required), RMS02 (write forbidden), RMS03 (automated result invalid), RMS10 (operation cancelled), `safety_operator_session_required`.
- **Migration 15** (stage lifetime) and the decision function changes are listed in `RELEASE-PACKAGE.md`.
