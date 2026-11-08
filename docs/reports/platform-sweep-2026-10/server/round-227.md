# PLATFORM-SWEEP round 2.2.7 (the MVP round): server report

Task `server-fix-release` / exec `server-mw7hotvb-5vgyk`, causation `e6e24385-ca1c-4c3d-99ec-51a8a76bcf37` (my
release-findings #2207). Branch **`server/platform-sweep-227`**, from R2.2.6 `f8b758bf`: the live release, with
client and iOS bytes included, so the legal bindings match without folding.

The server docs from `server/platform-sweep-226` (`ec7771ca`) were carried in the first commit. No production
action, deploy, variable, migration apply or user email. One read-only audit-role catalog read
(`evidence/round-227/owner-audit-catalog.mjs`).

## 1. PS-FUNC-API-117 (P1): Aesthetic image posts never published — FIXED on source

**Owner detail:** the post appears in the author's own posts, then disappears.

**What the live requests show** (`evidence/release-2-2-6-release-verification/`):
- Each phone staged 2 images: `POST /verses/aesthetic/posts/uploads/…` 201 ×2, with the stage statuses 200.
- `POST /verses/aesthetic/posts/create` then answered **503 `text_post_operation_unavailable`**: Android 01:36:34Z,
  iPhone 06:04:51Z, ~700 ms, a 260-byte body.
- **No post was written.** No admission, withhold, removal or worker outcome exists for these posts. The 4 stages are
  still `stored` and unconsumed.
- The post the author saw is the composer's optimistic copy, `local:<uuid>` (the CS-6 instant show). It went away
  because the create never confirmed.

**Cause (server):**
1. `createAestheticPost` took its text-only branch when `!(meta.stagedMedia?.length)`. The composer's `stagedMedia` is
   the object `{operationId, items}`, so it has no `length`.
2. The shared axios interceptor adds an `Idempotency-Key` to every FormData request (`rora-frontend/src/axios.jsx:176`),
   so the text-post receipt (PS-FUNC-IOS-722, migration 40) adopted the create.
3. Its commit `commit_verse_text_post_v1` refuses any post whose media is not `[]` (`invalid_text_post_payload`).
4. The catch answered `sendTextPostError` → 503 without an application log.

This came in with `c6294d6f` (4 Nov) and has been live since 2.2.5. **The client payload is correct; no client change
is needed for 117.**

**Fix:** text-only is now decided by the ABSENCE of `meta.stagedMedia` (undefined, null or `''`, exactly as
`parseComposerStagedMedia` decides it). A staged create keeps its composer-stage contract: one consuming parent per
stage, migration 26.

**Proof** (`tests/aestheticStagedCreate117.test.mjs`, **4/4**). It uses the REAL stage function, the REAL create
handler, in-memory tables, and the AestheticPhoneComposer's exact meta:
- the fields: `verseId`, `verseType`, `caption`, `location`, `mood`, `primaryAesthetic`, `vibeTags`, `hashtags`,
  `visibility`, `contentWarning`, `allowComments`, `showLikes`, `allowRemix`, `style {layout: carousel, grain: 20}`,
  `coverIndex`, `mediaMeta` and `stagedMedia`;
- plus the `Idempotency-Key` header.

The four tests:
1. **2 images:** 200, one post, both stage objects as its media in order with the cover first, caption and layout
   fields stored, and no text receipt.
2. **1 image, keyed and unkeyed:** both post.
3. **A keyed text-only create** (`stagedMedia` absent, null or `''`) still uses the text receipt.
4. **A stage of another operation** answers the typed 410 `media_upload_expired`, never the text 503.

**RED** on the old condition: the same request answers exactly the live `503 text_post_operation_unavailable` body
(`evidence/round-227/ps117-red.txt`). **GREEN** after the fix (`ps117-green.txt`).

**For android:** confirm the frozen "posting" drafts from the walkthrough can be sent again after the fix, or are
released cleanly. Their stages are stored and expire on their own.

## 2. PS-FUNC-API-120 (P3): the feed-event 500 for a `local:` id — server part FIXED

`POST /verses/feed/event` now answers **400 `{ error: "Invalid postId", traceId }`** for a non-integer post id
(`local:<uuid>`, `0`, negative, alphanumeric) before any database work. Explore picks are unchanged.

Test: `tests/versePostOutcomeLog122.test.mjs` (the 120 case). **For android:** never emit feed events or comment
reads for a `local:` placeholder.

## 3. PS-FUNC-APP-118 (P1, video) and PS-FUNC-APP-121 (P1, the iPhone joined muted): no server part

**Server ruled out for both:**
- `callService.js` keeps no mute, microphone or camera state.
- The LiveKit token grants `canPublish` / `canSubscribe` / `canPublishData` with no source restriction.
- Every create, join, token and leave since the deploy answered 200, and all sessions ended.

**Video (118, both phones, no camera prompt):** the trace belongs to android and imac (see findings 118).

**Muted join (121, iPhone only):**
- The shared client connects with `micEnabled: true`.
- `connectRoom` captures the microphone BEFORE `setCallAudioActive(true)` applies the native audio route.
- On iOS that route change (`RoraDevice.setCallAudio`) is the prime suspect for a microphone left muted. imac traces
  the AVAudioSession category and mode against the WebView capture.
- android makes the order platform-aware, or re-checks the microphone publication after the route change.

## 4. PS-FUNC-API-122 (P2, owner): Verse Logs for posts that fail or are refused — BUILT on source

**Record:** `verseArch/services/versePostOutcomeLog.js` writes rows of the EXISTING owner log
`verse_owner_audit_events`, which the Verse Logs page already reads through `GET /verses/:id/admin/audit`.
- No new table and no migration.
- The live table has no CHECK on `action_type`, RLS on, and service_role INSERT (read-only audit catalog,
  `evidence/round-227/owner-audit-catalog.json`).
- No D-066 read is needed: no table was created. The existing writer and reader are already used live, with 1,021
  rows.

**Wording classes** (contract `verse-post-outcome-log-2026-11-08.1`):

| Action type | Summary |
|---|---|
| `verse.post.refused` | "A post wasn't published. It didn't meet the rules for posting here." |
| `verse.post.removed` | "A post was taken down after it was posted. It didn't meet the rules for posting here." |
| `verse.post.failed` | "A post couldn't be published because of a problem on Rora's side. Nothing was posted." |

- The author is the actor (person: user + persona).
- The target is `post`, `showcase_work` or `reader_work`. Its id is set when a post existed.
- `metadata` holds only `{contract, outcome, surface}`.
- Never present: a matcher, a match, a hash, a reason code or a score. A known-content refusal reads like any rule
  removal.

**When an entry is recorded:**
- a Verse post, Reader work or Showcase work refused by the publication gate at create (422);
- a staged-media create failing on Rora's side with nothing posted (5xx);
- a post or work becoming `removed` through ANY moderation write (automated decision, async media review,
  moderator). This is hooked in `moderation/repository.js`, fire-and-forget, once per post.

**Proof:** `tests/versePostOutcomeLog122.test.mjs`, 5/5. Client fixtures are generated from the real writer and the
real reader: `contracts/verse-post-outcome-log-2026-11-08.1.json`, generator in
`evidence/round-227/gen-122-fixture.mjs`.

**Known limit:** a held work whose image is refused only through the database's media-admission refusal, which never
writes `moderation_subject_state` `removed`, is not logged yet.

## 5. Checks

- Whole vitest: **4802/4802** (308 files; the 9 new tests included; `evidence/round-227/whole-vitest-227.json`).
- `checkLegalRelease`: exactly the 4 pre-activation issues, with no source mismatch on this combined tree. Three bound
  files were refreshed, and only those: `verseService.js` `81ead5c1→9544c4f3`, `showcaseRuntimeService.js`
  `fbfabee0→e07a1aa9`, `moderation/repository.js` `c75ed856→7d753ea0`. 357 bindings; `activationAllowed=false`.
- No migration, so no pgproof changed. The Security Node chain carries from R2.2.6 (32/32).

## 6. Release proposal entries (for the 2.2.7 assembly)

- **API only:** `backend-logic` changes (the 3 files above, plus `versePostOutcomeLog.js`).
- No migration, no variable, no worker change.
- Web: the shared client changes come from android's 2.2.7 client-source; the server adds none.
- **Post-deploy checks (read-only):**
  - one owner Aesthetic image post appears to others once its checks clear, and a create answers 200;
  - the HTTP log shows no `aesthetic/posts/create` 503 and no feed-event 500 for `local:` ids;
  - a Verse Logs read on the owner's Verse lists entries only for real refusals or removals.
- **Rollback:** the API to the then-current target. The owner-log rows written by 122 are ordinary log rows and stay.

## 7. Contract-request #2216 (android): 487 Verse Logs and 490 call answer

Task `server-contract-request` / exec `server-mw7ilqou-uce6e`, causation `67171289-…` (android `fe89eb55`, request
`release227-client-contracts-2026-11-08.1`). Same branch, on top of `97472765` + `c835ecd1`. No production action,
deploy, variable, migration or user email.

### 7.1 PS-FUNC-WEB-487: Verse Logs post outcomes, contract `.2`

The 122 record and route stay; contract **`verse-post-outcome-log-2026-11-08.2`** supersedes `.1` (not consumed by
any client yet). What changed:
- **One entry per author operation and outcome.** `metadata.operation` is an opaque `op_` reference (sha-256 of the
  author id and their composer operation or create key, truncated). The raw key never reaches the owner. A
  same-operation retry that is refused or fails again adds no row; another outcome, another author or an unkeyed
  attempt is its own row. Removals stay once per post.
- **Read:** `GET /verses/:id/admin/audit?kind=post_outcomes` lists only `verse.post.*`. `cursor` pages on an opaque
  keyset over `(created_at, id)`, newest first, the same design as 904's event log. Offset paging stays and now
  breaks ties by id.
- **Owner only**, unchanged and now proven from the real handler: the current `verses.owner_user_id` only. A member,
  another Verse's owner and a former owner get 403 `NOT_VERSE_OWNER`; signed out 401; unknown 404; invalid 400.
- **Entry identity:** `entry.id` (the log row). `targetId` is the canonical `rora_posts.id` for all three surfaces
  (a Showcase work's and a Reader work's id are their post ids). It is null when nothing was posted. Showcase image
  Resource ids, persona ids and Feed ids never appear.
- **Not logged:** an upload refused or failed at attach. Nothing was submitted to a Verse, and the stage is scoped by
  verse type, not one Verse. The composer shows the author that file's outcome.
- **Author reconciliation** uses the existing receipts, with no parallel protocol:
  - text-only: the text-post receipt;
  - staged media: the stage status (`published` = committed);
  - Showcase: the same `idempotencyKey`.
  A 422 refusal is final for that content.

**PS-FUNC-API-123 (P2, found while answering; fixed on source, never deployed).** 122 logged `failed: Nothing was
posted` for the stage answer `attachment_status_required`. That is the answer a retry gets when its stage was already
published by a committed post (a lost response). Now:
- `failed` is skipped for that answer;
- `failed` is recorded once per operation;
- its text speaks about that attempt only: "A post didn't go through because of a problem on Rora's side. Nothing
  was posted that time."

**Proof:**
- `tests/verseLogs487.test.mjs` 6/6: the real handler, writer and reader; 15 owner fixtures.
- `tests/aestheticStagedCreate117.test.mjs` 8/8: the real create with the composer's exact payload; 5 author fixtures:
  - lost response then retry: 409 `media_upload_already_used` (stage consumed) and 503 `attachment_status_required`
    (stage published), with no entry;
  - stage status `published` + `reconciliationRequired`;
  - create refused: one `refused` entry;
  - stage read failure: one `failed` entry.
- Both files check the contract's fixtures against the real output on every run.

### 7.2 PS-FUNC-WEB-490: incoming-call answer, contract `call-answer-2026-11-08.1`

**Fact:** Rora sends **no push notification for a call**. There is no inbox event type, no push policy entry and no
call writer. A ringing call reaches a phone only through `GET /calls/incoming` while the app runs. So there is no
notification or lock-screen surface to answer from, and no action identifier exists. A DM notification is never a
call and never consent.

A real lock-screen ring is a new cross-role feature: PushKit + CallKit by imac, CallStyle full-screen by android, plus
a server event, policy and privacy review. That is a coordinator/owner decision (UNRESOLVED in the handoff). If
approved, it resolves through the same authenticated path below.

**What the contract fixes for the paths that exist:**
- **open:** `GET /calls/state` shows the call ringing; it never joins.
- **answer:** `POST /calls/join {sessionId}`, only on an explicit Answer. The server evaluates the current session
  account: membership, blocks and the minor rule.
- **connect:** `POST /calls/token`.
- **order:** preflight permissions, then join.

**Server changes (additive):**
- `/calls/state` and `/calls/history` cards gain `video`: the caller's original intent, the same `call_media` read as
  `/calls/incoming`, now one helper. The server keeps no mute or camera state, so the user's choices stay client
  state.
- The join refusals gain codes: `call_unknown` 404, `call_ended` 400, `call_not_allowed` 403. The texts are
  unchanged.

**Proof:**
- `tests/callAnswer490.test.mjs` 6/6: the exact route lines from `mainController.js`, with 17 fixtures (open: ringing
  video/voice, answered, ended, blocked, wrong account, unknown, unavailable; answer: ringing, repeated same account,
  ended, deadline passed, wrong account, blocked, minor rule, unknown; history).
- `tests/callLifecycle225.pgproof.mjs` 19/19 on disposable PostgreSQL 17, with the real migration 38 SQL and the
  modified `callService.js`: answer latch, one participant, expiry wins, concurrent join/expiry.

### 7.3 Checks

- **RED** on the unchanged tree (git archive of `c835ecd1`): 13 of the 20 new or extended tests fail, each for the
  named defect (`evidence/round-227/contract-request-2216-red.txt`). **GREEN** after.
- Whole vitest (CI placeholder env): **4818/4818**, 310 files, 0 failed (`evidence/round-227/whole-vitest-2216.json`).
- **Known limit (in the contract):** de-duplication is a read before the write, with no unique constraint and no
  migration. Sequential retries never add a row. Two requests under one key refused at the same instant can both
  write.
- `checkLegalRelease`: exactly the 4 pre-activation issues, with no source mismatch. Three bindings were refreshed:
  - `callService.js` `7269461c→1d882c8e`;
  - `verseService.js` `9544c4f3→21f64bff`;
  - `showcaseRuntimeService.js` `e07a1aa9→ecb9912a`.
  357 bindings; `activationAllowed=false`. android's checkpoint requested no binding refresh.
- No migration. The Security Node chain carries (no SQL changed).

**Release entries:** API only, with the same disposition as §6 (no migration, variable or worker change). Add a
post-deploy read-only check: `/calls/state` answers carry `video`.

## 8. iMac #2219/#2224 (767, 768) and the owner's moderation decision (8 Nov)

Task `server-address-review` / exec `server-mw7jmzq6-1dgdr`, causation `d423f11f-…` (iMac #2224 on `0bbc5f51`; #2219
on `97472765`). 487, 123 and 490 were accepted and are unchanged.

### 8.1 PS-FUNC-API-767: once-only, atomically (migration 46)

The iMac reproduced 2 rows from concurrent calls, for both the removal note and the new operation dedupe. Both
read before they wrote. The fix makes once-only the **database's** guarantee:
- `verse_owner_audit_post_removed_once`: a unique index on `(verse_id, target_id)`, where the action is
  `verse.post.removed`.
- `verse_owner_audit_post_operation_once`: a unique index on `(verse_id, action_type, metadata->>'operation')`, where
  the action is refused or failed and an operation exists. Unkeyed attempts stay outside it.
- The API writer no longer reads first. It inserts with `duplicate: "ignore"`, so a 23505 on these indexes means the
  entry exists: it returns null and logs no error.

### 8.2 PS-FUNC-API-768: every removal path (migration 46)

An AFTER trigger `verse_post_outcome_removed` on `moderation_subject_state` (INSERT, or UPDATE OF
`visibility_state`) records a post (subject_type `post`, also Showcase and Reader works) that becomes `removed`, by
any writer:
- the API repository;
- a moderator;
- the media worker;
- migration 27's `reader_work_file_parent_v1`.

The API hook in `moderation/repository.js` is removed, and the file is back to its release bytes (`c75ed856`).

Details:
- The trigger function is SECURITY DEFINER, with a fixed search_path and no EXECUTE for PUBLIC.
- It writes the generic summary only, and uses `ON CONFLICT DO NOTHING` on the removal index.
- Any failure is a WARNING (SQLSTATE only) and never fails the removal.
- It skips predefined-Verse posts (a text key), Verses that no longer exist, and non-post subjects.

### 8.3 Migration 46 (pre-approved; SENSITIVE)

| File | sha256 |
|---|---|
| `PLATFORM_SWEEP_2026-11-08_46_verse_post_outcome_once.sql` | `f68c8987b08fc5166bcf1a006b5512597ef8bc6b1713c379dddc2aad9300f089` |
| `….verify.sql` (catalog, read-only; corrected in §9) | `9a900d6fa6fdb54df1cf6263feaabebe1fd4aaf137770a82f2e58fdb8b567264` (was `95fcdf47…`) |
| `….rollback.sql` (data-preserving) | `b5a602dd15fecb7cf50f773976072cf0fff5370241c70e5e6d1a2e53dfa48216` |

**Sensitivity:** the owner audit log, plus a trigger on the moderation state table. It adds two partial unique indexes
and one trigger. No column, constraint, RLS or grant changes; no backfill; no existing row rewritten. No existing row
is in the indexes' scope: the `verse.post.*` entries were never deployed. The audit role cannot read that table, so
this was confirmed from the code history.

**Locks:** SHARE on the owner log while the indexes build (about 1,000 rows); SHARE ROW EXCLUSIVE on
`moderation_subject_state`. `lock_timeout` 5 s.

**Live catalog** (read-only audit role; `evidence/round-227/m46-and-moderation-catalog.*`):
- PG 17.6;
- `rora_posts.verse_id` is text, `user_id` integer, `verse_subaccount_id` integer;
- `verses.verse_id` is integer;
- the owner log has 3 indexes (PK + 2 non-unique) and no triggers;
- `moderation_subject_state` has 3 triggers (`media_cache_invalidation` AFTER; `media_safety_release_guard` and
  `reader_work_file_release_guard` BEFORE), none conflicting;
- no name collisions.

**D-066:** no table is created. The proof runs the REAL API writer and reader as `service_role`.

**Rollback:** drops the trigger, the function and both indexes. Every owner-log row stays.

**Proof:** `tests/versePostOutcomeOnce.pgproof.mjs` **13/13** on PostgreSQL 17 (`evidence/round-227/m46-pgproof.txt`).
It uses the REAL migration 27 SQL, the hold and release-guard triggers, and the REAL API writer and reader through
pgRestSubset:
- **Negative controls before 46:** 768 (the file is refused, the work is removed, 0 entries) and 767 (concurrent
  identical refusals give 2 rows).
- **After 46:**
  - apply, verify, and a second apply is refused;
  - migration 27's removal gives exactly 1 entry, equal to the contract fixture's row;
  - API, INSERT and Showcase removals each give 1 entry, with their surface;
  - restore then re-remove gives 1;
  - two sessions removing at once give 1;
  - concurrent identical refusals: the second waits on the index, answers null and logs no error, giving 1;
  - sequential and case-changed keys give 1; another outcome, author or unkeyed attempt is its own entry;
  - a failing log insert is a WARNING and the removal still commits;
  - skips are as above;
  - the real reader lists the entries;
  - rollback keeps every row, re-apply works.
- Added to the CI security chain (`backend-suites.yml`).

**Contract** `verse-post-outcome-log-2026-11-08.3`: the API shape is unchanged; `metadata.contract` reads `.3`. The
fixtures are regenerated and checked by the tests.

### 8.4 PS-SAFE-WORKER-124: owner decision, automated NSFW acts only on a certain result

The only mapping from Google's likelihoods to an action is `embed-worker/media_policy.py` (the API has none). A new
versioned mapping, **`sfw-2026-11-08.1`**, is now the default. The launch mapping `sfw-2026-10-06.1` stays resolvable,
so results naming it, and any policy pinning it, keep their meaning.

| Category × likelihood | Before (`sfw-2026-10-06.1`) | After (`sfw-2026-11-08.1`) |
|---|---|---|
| adult VERY_LIKELY | refuse (`adult_policy_violation`) | **refuse** (unchanged) |
| adult LIKELY | refuse | **pass** |
| adult POSSIBLE | review (hold) | **pass** |
| adult UNLIKELY / VERY_UNLIKELY | pass | pass |
| violence VERY_LIKELY | refuse (`violent_imagery`) | **refuse** (unchanged) |
| violence LIKELY | refuse | **pass** |
| violence POSSIBLE | review (hold) | **pass** |
| racy LIKELY / VERY_LIKELY | review (hold) | **pass** (racy never acts) |
| racy POSSIBLE or lower | pass | pass |
| video adult (pornography) VERY_LIKELY / LIKELY / POSSIBLE | refuse / refuse / review | **refuse** / pass / pass |
| any required dimension missing / UNKNOWN | review (`screening_unavailable`) | review (**unchanged** fail-closed) |

**Unchanged and strict:**
- known-content matching (Arachnid Shield, PhotoDNA, the Cloudflare notice), which are separate capabilities;
- every child-safety code and rule (the restricted set, the floor, restricted review);
- the Verse content tiers (`content_tier.py` relaxes only reason codes, so it stays consistent).

**No minor-specific rule exists** in the mapping (it has no age input). Minor mode changes distribution (feed and
discovery), not screening.

**No environment variable** holds a threshold. The worker uses the active policy's `mediaSafety.mappingVersion` if
set, otherwise its default.

**Proofs:**
- `proofs/media_policy_contract.py` **23/23**:
  - all 512 image combinations and every video value against a certain-only oracle;
  - the owner's table row by row, before (launch mapping) and after;
  - the launch mapping's exhaustive checks, named explicitly;
  - no restricted code under either mapping.
- The CI worker set: **7/7** (`evidence/round-227/worker-proofs-ci-2224.txt`).
- Updated, but **not run on this host:** `safety_providers_contract` §3/§4, `video_adapter_contract`,
  `specialist_and_result_contract`, `media_dispatch_pg` and `video_e2e_pg`. They need pillow, google-auth, psycopg and
  Docker images; `check_go` refused a test venv (`worker-proof-test-venv` is not an allowed side effect). They are not
  in CI either. `integration_real_migrations_pg` pins the launch mapping in its seeded policy, so its POSSIBLE-hold and
  LIKELY-refuse checks are unchanged: they show that a pinned policy keeps the old behaviour.

**Holds the new rule would release:**
- **Live (read-only audit role):** `media_admissions` has 4 rows `awaiting_review`. Hold reasons across all states:
  `adult_policy_violation` 6, `violent_imagery` 2, `screening_unavailable` 1, `coverage_incomplete` 1.
  `moderation_subject_state` has 124 `pending_review` across all subject kinds, including text holds.
- **Exact count UNKNOWN:** by design, the audit role cannot join a hold's state to its reason or read the screening
  signals. The grant step below counts it.

### 8.5 Release-proposal entries (for the 2.2.7 assembly)

1. **Migration 46:** apply the forward file (sha above), then run `verify.sql` (expect `migration_46_verify_passed`).
   Apply it with the API deploy. Before 46, the 2.2.7 API writes refused/failed entries without de-duplication and
   logs no removals.
2. **API deploy** from R (as in §6).
3. **Worker deploy** from R (`embed-worker/media_policy.py` changed), by the guarded method used for the worker in
   2.2.6. Rollback: worker deployment `577d7bc1`.
4. **M-1, the policy pin (owner session; read-only first):**
   ```sql
   BEGIN TRANSACTION READ ONLY;
   SELECT count(*) FILTER (WHERE is_active) AS active,
          count(*) FILTER (WHERE is_active AND policy_config->'mediaSafety' ? 'mappingVersion') AS active_pinned,
          max(policy_config->'mediaSafety'->>'mappingVersion') FILTER (WHERE is_active) AS active_mapping
     FROM public.moderation_policy_versions;
   ROLLBACK;
   ```
   - If `active_mapping` is NULL: the new default applies once the worker deploys. No write.
   - If it is `sfw-2026-10-06.1`, the owner decides (a production write):
     ```sql
     UPDATE public.moderation_policy_versions
        SET policy_config = jsonb_set(policy_config, '{mediaSafety,mappingVersion}', '"sfw-2026-11-08.1"')
      WHERE is_active AND policy_config->'mediaSafety'->>'mappingVersion' = 'sfw-2026-10-06.1'
     RETURNING id, version;
     ```
     Expect exactly 1 row. Rollback is the same statement with the two versions swapped.
5. **M-2, holds (owner session; read-only):**
   ```sql
   SELECT hold_reason, count(*) FROM public.media_admissions WHERE state = 'awaiting_review' GROUP BY 1;
   ```
   Rows with `adult_policy_violation` or `violent_imagery` are likelihood holds that the new rule would publish.
   - They are released only on the owner's word, through the portal review queue (Clear), as every held item is.
   - Items already **refused** under the launch mapping (adult or violence LIKELY) are not re-judged automatically.
     That is an owner decision.
6. **Post-deploy checks (read-only):**
   - `/health` `deployedSha`;
   - the worker reports mapping `sfw-2026-11-08.1` (through the authenticated capability route, owner session);
   - a removal of an owner test post writes exactly one Verse Logs entry.

## 9. iMac #2228: PS-SEC-DB-769, migration 46's verify (fails closed now)

Task `server-address-review` / exec `server-mw7kmsmn-n9xee`, causation `2849ed44-…` (iMac #2228 on `04d43b91`). 767,
768 and 124 were accepted, with all 10 hosted jobs green on `04d43b91`. Only the verify script changes.

**The defect (verify only; the forward SQL creates the right protections):**
- **NULL setting:** the function check read `NOT (… = ANY (proconfig))`. A function whose search_path had been RESET
  has `proconfig` NULL, so the condition was NULL, nothing was raised, and the verify printed
  `migration_46_verify_passed`.
- **Wrong table:** the operation-index check was not tied to the owner-log table. An index of the same name on another
  table passed while the owner log accepted duplicates.

**Fix: `….verify.sql`, `95fcdf47…` → `9a900d6fa6fdb54df1cf6263feaabebe1fd4aaf137770a82f2e58fdb8b567264`:**
- Every condition is written `(<expected>) IS NOT TRUE → raise`, so a missing row or a NULL raises.
- Both index checks require `indrelid` = the owner log and match the full definition, including its `ON` clause.
- The trigger's function is bound to `public.verse_post_outcome_note_removed_v1` with no arguments.
- The function must be SECURITY DEFINER, with exactly one setting, `search_path=pg_catalog, public`, and no PUBLIC
  EXECUTE (the default ACL counts as PUBLIC).
- Forward (`f68c8987…`) and rollback (`b5a602dd…`) are **unchanged**.

**Proof:** `tests/versePostOutcomeOnce.pgproof.mjs` **15/15** on PostgreSQL 17 (`evidence/round-227/m46-pgproof.txt`).
It keeps the 13 accepted checks and adds:
- **control A:** RESET search_path. The superseded verify (`tests/fixtures/migration46-superseded/verify-04d43b91.sql`)
  says passed (RED); the new verify raises `migration_46_verify_function`. A different fixed path is refused too, and
  restoring the path passes.
- **control B:** the operation index is dropped from the owner log and recreated under the same name on a decoy table.
  The owner log then takes two identical keyed refusals. The superseded verify says passed (RED); the new one raises
  `migration_46_verify_operation_index (absent from the owner log)`. The same decoy for the removal index is refused,
  and the restored indexes pass.

**Carried from `04d43b91` (no product byte changed):**
- whole vitest 4818/4818;
- worker CI proofs 7/7;
- bindings (357, `activationAllowed=false`).

**Release entry:** run the corrected verify after applying 46.

## 10. Contract-request #2235 (android R227-492-CANONICAL-POST): the author's exact receipt for a lost create

Task `server-contract-request` / exec `server-mw7lop2a-iapw8`, causation `b96528bc-…` (android `2a695302`, request
`release227-post-receipt-request.json`). Base: server-source `3bbac40d` (iMac PASS #2234). No production action,
deploy, variable or user email.

**Gap (android):** after a lost image-create response, the stage status said `published` (or `stored`) but never named
the post. The author's list has no operation join, and caption or newest-row matching cannot identify the exact post.
Migration 26 already records the one consuming parent (`composer_stage_consumers`), but no API role may read that
table.

**Answer: composer-stage `2026-11-01.3`, additive.** The status of a POST stage (`verse_post`, `main_post`) now
carries `consumer`:

| `consumer.state` | Meaning | Client |
|---|---|---|
| `none` | stored; no post consumed it | Try again with the same stagedMedia and key (migration 26 still refuses a second post) |
| `post` | `post = {id, state}`; `id` is the canonical `rora_posts` id, the same for every slot of that create | adopt the id; never resend |
| ↳ `posted` | the author's own post exists, **held posts included** (no scan or review state; owner rule #286) | Posted |
| ↳ `removed` | moderation took it down | the generic removal notice |
| ↳ `unavailable` | committed, then gone (deleted: the live delete removes the row; `rora_posts` has no soft-delete column, read-only catalog) | terminal, no resend |
| `unknown` | published, but no consumer record (consumed before migration 26) | committed: never resend |

Further cases:
- A post stage that is past its 24 h window or cleaned, but WAS consumed (for example a post held longer than the
  stage lives), now answers 200 `state: "consumed"` with its consumer, instead of "pick the file again". Unconsumed: 410
  as before.
- **Author-only:** a stage is (account, kind, Verse type, operation, slot). Another account or another Verse type reads
  `absent`. The read itself is owner-scoped in SQL.
- **Unknown is never `none`:** a failed consumer, post or moderation read answers 503 `media_upload_transient`.
- A server without migration 47 omits `consumer` (the `.2` answer), whose rules stay safe.
- Never present: a caption, media, signed link, reason, scan state, matcher or another account's post id.

**Migration 47 (pre-approved; SENSITIVE: a definer read over a table no API role may read):**

| File | sha256 |
|---|---|
| `PLATFORM_SWEEP_2026-11-08_47_composer_stage_consumer_read.sql` | `9ce11d0d473ccead0306766a3f074aa5e36904476290ea9da7fcd9db210a88b6` |
| `….verify.sql` (fail-closed, read-only) | `03eb24ebeee9378229ee139d8ab33dc4176f060a21740efd51c4d1946d27ff38` |
| `….rollback.sql` (drops the function only) | `17e9b1b078c2798bb80ca9949b2e5abeb6fcfbff3aa501325f239457e50ddea6` |

- `composer_stage_consumer_v1(p_owner, p_request_keys)` is STABLE and SECURITY DEFINER, with a pinned search_path.
- It returns `(request_key, parent_table, parent_id)` only for stages owned by `p_owner`, for 1–6 keys. Anything else
  (NULL, non-positive owner, no keys or too many) returns no rows.
- EXECUTE is granted to `service_role` only. No table, column, RLS or table-grant change; no row written.
- **Live catalog** (read-only audit role; `evidence/round-227/m47-catalog.*`, `m47-posts-catalog.*`):
  - `composer_stage_consumers` exists (20 rows, RLS on), and no API role has SELECT;
  - `media_upload_stages.request_key` is unique and `owner_user_id` is bigint;
  - stage statuses: published 103, stored 4, cleaned 7;
  - no name collision;
  - `delete_owned_verse_post_v1` removes the row.
- **Proof** (`tests/composerStageConsumers.pgproof.mjs`, in the CI chain; PostgreSQL 17; `evidence/round-227/m47-pgproof.txt`):
  migration 26's original steps still pass, plus 5 new ones:
  - apply and verify; a second apply is refused;
  - D-066: `service_role` reads the one consuming post of its owner's stages, the same post for both files; an
    unconsumed stage gives no row;
  - owner scoping and bounds (another owner, NULL, 0, a negative owner, no keys, NULL keys, 7 keys all give no rows);
    anon and authenticated get 42501;
  - the verify fails closed on PUBLIC EXECUTE, EXECUTE revoked from `service_role`, or a RESET search_path;
  - rollback keeps every consumer row, and re-apply works.

**API:** `shared/composerStagedMedia.js` `composerStageStatus` (not legal-bound). Tests are in
`tests/aestheticStagedCreate117.test.mjs`: the real status route handler, the real composer authority, and the real
stage and create functions with the composer's exact payload. **15/15.** It produces 15 fixtures under
`contracts/composer-stage-contract.json` `consumerFixtures`:
- a lost response, stored and published, with both slots naming the same post;
- held (soft_hidden and quarantined) reads posted; removed; deleted gives unavailable with its id;
- same-content posts from another operation;
- a reused stage (409) stays with its first post;
- not consumed;
- another account or Verse reads absent;
- legacy reads unknown;
- a read failure is 503;
- no migration 47 gives the `.2` shape;
- consumed past its window; consumed, cleaned and deleted; expired and not consumed (410).

**RED** on `3bbac40d`: 9 of 15 fail (`evidence/round-227/r227-492-red.txt`). Whole vitest **4825/4825** (310 files; `evidence/round-227/whole-vitest-2235.json`). `tests/readerWorkFileStage.test.mjs` pins the composer-stage contract version: moved to `.3`.

**Logging disposition (android's question):**
- The owner's failure log is written only by the server, for definite outcomes (contract
  `verse-post-outcome-log-2026-11-08.3`). The client never writes an owner-log entry, and an unknown transport outcome
  is not one.
- For the client's own diagnostics, the existing metadata-only endpoint is `POST /platform/client-errors`. It takes
  four scalar fields: `surface` (a route pattern), `errorClass`, `message` (sanitized and cut to 200 characters
  server-side) and `releaseId`. It is aggregated and always answers 202.

**Release entries:** apply migration 47, run its verify (`migration_47_verify_passed`), then deploy the API. No
variable; no worker change.

## 11. Contract-request #2245 (android): the final 2.2.7 binding fold and the 494 Logs freeze surface

Task `server-contract-request` / exec `server-mw7oc3g4-1efek`, causation `f2be8034-…` (android `23c86837`). Base:
server-source `bdb7840f` (iMac PASS #2241). No production action, deploy, variable or user email. No API, contract or
migration change. Evidence: `evidence/round-227/fold-2245.json`.

**Binding fold (`round227Posting`, android's final 2.2.7 request): 8 entries in `shared/legal/release.json`.**
- The files: `axios.jsx`, `main.jsx`, `AestheticPhonePostFocus.jsx`, `platform/composerStages.js`,
  `platform/useComposerStages.js`, `platform/ComposerRecoveryExit.jsx`, `verses/authoredPosts.js`,
  `verses/useAuthoredPosts.js`.
- Each new hash equals the file at `23c86837`, and each old hash equals this branch's value. The other 349 bindings
  already equal android's tree. Nothing else changed; 357 bindings; `activationAllowed=false`.
- **Combined tree** (android `23c86837` + this `release.json`): the CI legal integrity check gives
  `{bound: 357, activationAllowed: false}`, and `checkLegalRelease` shows only the 4 pre-activation issues.

**PS-FUNC-WEB-494: the freeze (server-owned file), `R227-494-LOGS-FREEZE`.**
- `backend-logic/tests/commandPanelFreeze/frozen/destination-behaviour.json`, `10940311…` → `45c5e3ae…`.
- The only change: `/embedded/logs/http/viaImportedHelper` gains `useVersePostOutcomes`, the approved 487 reader's
  hook.
- **Derived, not hand-written:** `regenerate.mjs` on the combined tree changes only that pointer in this file. The two
  other frozen files differ only in source line-number references, which the suite does not assert, so they are not
  taken. The edited file is byte-identical to the regenerated one.
- The freeze on the combined tree: 9812/9813 before (exactly the named surface), **9813/9813** after. No guard or
  workflow change.

**Server-only head, expected and the same single-writer split as 2.2.6:**
- **Legal Artifact Integrity:** exactly 8 `source_mismatch`, the folded files.
- **Frontend Lint And Build:** the client `prebuild` freeze shows 9812/9813 on this one surface, and the Vite legal
  guard flags the same 8 files.

The released client bytes are on this branch; android's bytes live on android's branch, and the single-writer rule
keeps client files off the server branch. android's combined client-source carries both and must be green on every
job. Every other job is unaffected.

**Checks:** whole vitest **4825/4825** (310 files); secret scan.

## 12. Contract-request #2255 (android): the corrective final fold after the 492 scope cap

Task `server-contract-request` / exec `server-mw7ozzzh-m0fbi`, causation `a8b26ff2-…` (android `65ac79cd`). Base:
server-source `cb5ddce5` (iMac PASS #2254 under the coordinator's 2.2.7 CI disposition). Only `shared/legal/release.json`
changed: four entries. No API, contract, migration, freeze, production action, deploy, variable or user email.
Evidence: `evidence/round-227/fold-2255.json`.

**What happened:** the coordinator capped the 492 scope. android reverted its later removal and cache-lifetime delta,
so four of the files folded in `cb5ddce5` are back at android's `1c1bafa7` bytes.

**The four entries:**
- `platform/composerStages.js` `e124143a→a29d3e36`;
- `platform/useComposerStages.js` `e1bfe4e4→f154bafa`;
- `verses/authoredPosts.js` `66031a5a→552e0ae5`;
- `verses/useAuthoredPosts.js` `50f8b4eb→80fb479a`.

Each new hash equals the file at `65ac79cd`, and each old hash equals `cb5ddce5`'s value. android's server paths equal
`cb5ddce5`. 357 bindings; `activationAllowed=false`. The other four `cb5ddce5` entries (`axios.jsx`, `main.jsx`,
`AestheticPhonePostFocus.jsx`, `ComposerRecoveryExit.jsx`) and the 494 freeze surface are unchanged.

**Combined tree** (android `65ac79cd` + this `release.json`): legal integrity 357/357; `checkLegalRelease` shows only the
4 pre-activation issues; freeze **9813/9813**.

**Server-only head:**
- **Legal Artifact Integrity:** 6 `source_mismatch` at `release.json` lines 271, 274, 329, 379, 380 and 382 (`axios.jsx`,
  `main.jsx`, `AestheticPhonePostFocus.jsx`, `composerStages.js`, `useComposerStages.js`, `ComposerRecoveryExit.jsx`).
  This is a subset of the 8 files the `cb5ddce5` disposition named; two have new hash values. `authoredPosts.js` and
  `useAuthoredPosts.js` now match the released bytes on this branch.
- **Frontend Lint And Build:** the prebuild freeze is unchanged: 9812/9813 on the 494 surface.
- The coordinator's disposition was for exact `cb5ddce5`. This head needs the same disposition, asked for in the
  handoff.

**Checks:**
- Backend vitest files that read `release.json` or `releaseGuard`: 7 files, **43/43**.
- No product byte changed, so whole vitest **4825/4825** carries from `cb5ddce5`.

MAIN UI TOUCHED: none (server only). SWEEP-SOCIAL ledger delta 0. Skills used: none.

## 13. Owner input #2265: the 2.2.7 final additions (moderation `sfw-2026-11-08.2`, the one-line call island)

Task `server-owner-input` / exec `server-mw8793sm-ih2vg`, causation `32606c30-…` (owner #2265, 8 Nov). Base: release-source
`54b3f268` on `server/platform-sweep-227-r`. Two product commits on top (fast-forward; nothing force-pushed), then this
docs commit as the head. No migration, production action, deploy, variable or user email.

| Commit | What | Files |
|---|---|---|
| `2785748f` | moderation mapping `sfw-2026-11-08.2` (embed worker) | `media_policy.py`, `media_assessment.py`, `safety_providers.py`, `media_result.py`, `rora_embed_worker.py` (2 lines), 11 proof files (1 new), `shared/legal/release.json` (1 binding) |
| `4e4d2c90` | the incoming call island on one line | `IncomingCallIsland.jsx`, `incoming-call-island.css`, 1 new test fixture |

### 13.1 PS-SAFE-WORKER-125: an image Vision could not check publishes (`sfw-2026-11-08.2`)

The new default mapping keeps the certain-only rules of `.1` (only adult or violence VERY_LIKELY refuses; racy never acts;
nothing is held on a likelihood). What changes is the image that Vision could not check:

| Image case | launch `sfw-2026-10-06.1` | `.1` (never deployed) | **`.2` (new default)** |
|---|---|---|---|
| adult / violence VERY_LIKELY (beside anything, UNKNOWN included) | refuse | refuse | **refuse** |
| adult or violence LIKELY | refuse | pass | **pass** |
| adult or violence POSSIBLE; racy LIKELY / VERY_LIKELY | review | pass | **pass** |
| a dimension UNKNOWN, missing or unrecognised; no SafeSearch answer at all | review | review | **pass, recorded `unchecked`** |
| Vision timeout, transport error, 5xx/429 (after the normal bounded retries), other 4xx, 413, a per-image error, a malformed answer | retry → review | retry → review | **pass, recorded `unchecked`** |
| Vision setup failure: no key, 401, 403 (API disabled / permission) | retry → hold | retry → hold | **retry → hold (unchanged)** |
| Rora's own read: undecodable, over the frame limit, digest mismatch, unreadable, own budget guard | hold | hold | **hold (unchanged)** |
| Video (Video Intelligence), any case | as launch | `.1` | **= `.1` (unchanged; the decision names images)** |
| Known-content / child-safety (Arachnid, PhotoDNA, Cloudflare, priority) | fail-closed | fail-closed | **fail-closed (unchanged)** |

**How:**
- `media_policy.decide_suitability`: the data flag `unchecked_passes: ("image",)` turns an incomplete image answer
  into a pass with `unchecked: true`. A certain answer still refuses beside an UNKNOWN one.
- `safety_providers.VisionSafeSearchAdapter.screen`: a failure of the request to Vision, or of Google's answer, carries
  `visionUnanswered: true`. Rora's own budget guard (`_ProviderFailure(own=True)`), the decoder and a missing key do
  not. An incomplete answer's completed result carries `unchecked: {reason: safesearch_incomplete, frames}`.
- `media_assessment.apply_unchecked_rule` (both worker paths: `screen_admission` and `screen_reference`): a marked
  failure of a required `suitability.image` capability, of kind permanent, timeout or coverage (at once) or transient
  (only once its retries are spent), becomes a completed pass with `unchecked: {reason: vision_unanswered, kind, code}`.
  Every other capability and failure, and every other mapping, is untouched. It logs one warning per subject (counts
  only).
- The database's release check (`media_safety_assessment_releasable_v1`) needs every required capability `completed`
  and `pass`. Recording the unchecked image that way is what lets it publish with **no migration**. `media_result`
  keeps the marker in the stored assessment (per object and aggregated, with the object count), so the record says
  plainly that Vision gave no answer.
- Prescreen bookkeeping is unchanged (the prescreen never applies the rule; the screening store keeps only complete
  answers, so an unchecked image is re-asked at admission).

**Proofs:**
- `proofs/media_policy_contract.py` **29/29**: all 512 image combinations and every video value against independent
  oracles for `.2` and `.1`, and the owner's table row by row across launch, `.1` and `.2`.
- New `proofs/unchecked_image_contract.py` **15/15** (standard library; in the CI set). It runs the real adapter (only
  Pillow rendering stubbed), the rule, `decide_subject`, `build_result`/`validate_result`, and a mirror of the database
  release predicate. It covers both worker paths, setup failures and Rora's own read still holding, the earlier
  mappings, and known-content staying fail-closed beside a published image.
- CI set `run_worker_proofs.py --ci` **8/8**. `scan_failed_contract` and `provider_gif_contract` stub namespaces now
  expose the rule.
- Pillow-dependent proofs (`safety_unanswered`, `safety_providers`, `vision_rendition`) and the comments in the video and
  PG proofs are updated by reading; **not run on rora-Server** (check_go refused `worker-proof-test-venv`).

**Legal:** `embed-worker/rora_embed_worker.py` is bound; refreshed `8097f1a4→279a3ef6`. 357 bindings;
`activationAllowed=false`; integrity with sources OK; `checkLegalRelease` shows only the 4 pre-activation issues.

**Owner step for the grant (the policy pin, M-1):** if the active `moderation_policy_versions` row pins
`mediaSafety.mappingVersion = 'sfw-2026-10-06.1'`, one guarded UPDATE sets it to `"sfw-2026-11-08.2"` (expect 1 row;
rollback = the same statement with the versions swapped). If it pins nothing, the worker default `.2` applies with no
write. No environment variable holds a threshold.

**M-2 (holds), for the re-assembly proposal:** `screening_unavailable` holds may now be publishable too, but only those
caused by a Vision failure; Rora-read failures stay. The owner decides each in the portal. Nothing is re-judged
automatically.

**Limit (owner choice, not done):** a Vision setup failure (no key, 401, 403) still holds, because it means no image is
being checked at all. Video is unchanged. Say if either should publish too: it is a one-line data change.

### 13.2 PS-FUNC-WEB-126: the incoming call island on one line

**Owner-directed write.** The owner's #2265 went to the server alone, and the coordinator's note scoped it to exactly
`IncomingCallIsland.jsx` and its CSS. That is an exception to the single-writer rule for this one change: android owns
the shared client, so android should carry `4e4d2c90` forward.

**What:** "{name} is calling" / "{name} is video calling", then only the three animated dots, on ONE line inside the
island. No wrap, ellipsis, clipping or static "...".
- The line keeps its natural width (max-content, nowrap, fixed 20px line height).
- `fitCallLine` measures it against the text box. Only when it is wider does it shrink the type until it fits (a
  proportional first step, then a bounded refinement). The dots shrink with it through `--incoming-call-line-scale`.
- When the line fits, nothing is written, so the type and the 4px dots are exactly as before.
- `fitCallLineRef` (React 19 ref cleanup) fits on mount, on a width change of the text box (ResizeObserver), and when
  the fonts are ready. The line is keyed by its words.
- The box's size never depends on the type, so a refit never resizes what it measures (no ResizeObserver loop).

**Test:** `rora-frontend/tests/fixtures/incomingCallOneLine227.browser.mjs` (local Chromium; client tests are not in
CI).
- It bundles the real component with esbuild and renders it with React 19. The island appears through its own poll;
  only the data and native seams are stubbed.
- **18/18 cases + 1 refit (414 → 360); 0 external requests.** RED against the release's island
  (`evidence/round-227/island-one-line-RED.txt`).
- Measured widths in `evidence/round-227/island-one-line.json`:

| Viewport | Text box | Short name (`@ana`), voice / video | Longest username (30, realistic), voice / video | Longest (30 × `W`), voice / video |
|---|---|---|---|---|
| 360 px | 194 px | fits, unchanged at 12.6 px (natural 119.8 / 158.2) | natural 330.6 / 369.0 → 7.39 / 6.62 px | natural 510.6 / 549.0 → 4.78 / 4.45 px |
| 384 px | 218 px | fits, unchanged at 13.44 px (126.3 / 167.3) | 351.2 / 392.2 → 8.34 / 7.47 px | 543.3 / 584.3 → 5.39 / 5.01 px |
| 414 px | 248 px | fits, unchanged at 14.49 px (134.4 / 178.6) | 376.9 / 421.0 → 9.53 / 8.53 px | 583.9 / 628.1 → 6.15 / 5.72 px |

**Limits:**
- The widths come from desktop Chromium on Linux with its fallback font, not the phones' system fonts. The fit
  measures at runtime, so on a phone it adapts to the real font. The owner checks the installed release.
- The owner asked for no floor, so a 30-character name ends up small (about 4.5–9.5 px) on the narrowest phones.
- android's older `tests/fixtures/incomingCall227.browser.mjs` (not in CI) asserts the superseded two-line layout from
  static markup, with no `fitCallLineRef` binding. It should be retired in favour of the new fixture.

**Checks:** eslint clean on both files (whole frontend: 0 errors); `sweep226Incorporation` 17/17; freeze **9813/9813**; whole backend vitest **4825/4825** (`evidence/round-227/vitest-whole-2265.json`); worker CI set **8/8** (`worker-proofs-ci-2265.txt`).
The web build is not run here (check_go refused `client-build-check`); hosted CI builds the exact head.

MAIN UI TOUCHED: the incoming call island (an overlay that also shows over Main) by the owner's 8 Nov decision; nothing
else in Main. SWEEP-SOCIAL ledger delta 0. Skills used: none.

### 13.3 iMac #2269 on `4aeb6b01`: PS-SAFE-WORKER-770 and PS-FUNC-WORKER-771 (fixed together)

Task `server-address-review` / exec `server-mw88f60f-e47ql`, causation `8e03dddc-…` (iMac #2269; hosted CI on `4aeb6b01`
was 10/10, the island (126) was accepted). Only the worker changed: `safety_providers.py`, `media_assessment.py`,
`media_result.py` and the CI proof `unchecked_image_contract.py`. No bound file, backend, client, shared, migration,
production action, deploy, variable or user email.

**770 (P1): a refusal Vision returned was discarded when another frame or batch failed, and `.2` then published the
image.**
- **Cause:** `VisionSafeSearchAdapter.annotate` raised on the first per-image error or failed batch, so every answer
  already returned was lost. The capability became a plain failure, and `apply_unchecked_rule` turned it into an
  unchecked pass.
- **Fix:**
  - `annotate` keeps every answer Google returned and attaches them to the failure (`_ProviderFailure.answers`).
  - A per-image error no longer stops the remaining images or batches. A batch-level failure (transport, HTTP,
    malformed body) still stops further requests. The first failure is the one reported.
  - `screen` records `returned` (the verdict, codes and frames answered of the frames Vision did answer) on the failed
    result.
  - `apply_unchecked_rule` (only under `.2`): a returned refusal refuses the image at once, on any marked failure kind
    and any attempt. It carries only the mapping's two refusal codes and a `partial` marker (kept in the stored
    assessment by `media_result`).
  - An unchecked pass is now allowed only when every answered frame passed, or Vision answered none. Any other returned
    verdict, or a refusal without a mapping refusal code, is left failed (it holds).
- **Under `.1` and the launch mapping nothing changes:** the failure still holds for review, with `returned` recorded.
  The iMac's controls (`earlier-mapping-error` → `hold_review`) pass.

**771 (P2): a malformed per-image error crashed the parser.** A string or list `error` raised AttributeError, and
`code: []` raised TypeError. Now `_image_error` reads only an integer RPC code (a boolean, string, float or list is
`None`). Any malformed error, or a non-object entry, is an ordinary per-image error: transient for an RPC 4/8/10/13/14,
permanent otherwise. So it goes through the same `.2` rule, and never over a refusal returned for another frame.

**Boundary, stated:** a refusal in a batch that was never sent (an earlier batch failed at batch level) was never
returned, so it cannot be kept. A transient failure retries the whole image (as before). On the last attempt, the image
publishes unchecked only if every frame that was answered passed.

**Proofs:**
- `unchecked_image_contract.py` grows from **15 to 21 tests** (class `ReturnedAnswersSurvive`):
  - one response, either order: adult and violence × RPC 3, RPC 13 and 7 malformed shapes, at attempts 1 and 3;
  - across batches: refusal then a per-image error, a per-image error then the refusal, HTTP 503, transport, a
    malformed body, 401 and 403;
  - a batch-level stop; a clean frame beside a failed batch (unchecked, with frames answered 1/2);
  - malformed errors and non-object entries;
  - the earlier mappings;
  - nothing but a returned pass or refusal is converted.
- **RED:** the 4aeb6b01 worker + this proof → 56 failures/errors, all in the new class
  (`evidence/round-227/unchecked-2269-RED.txt`).
- **The iMac's own fixture** (`reviewer_vision_boundaries.py` at `c85e352b`) on this tree: **21/21 cases as expected**
  (12 refusals kept, 6 controls, 3 malformed shapes publish with the unchecked marker)
  (`evidence/round-227/imac-2269-reviewer-fixture-after.json`). Its final asserts, which assert the old defect, now fail
  as they should.
- CI worker set **8/8** (`worker-proofs-ci-2269.txt`). Legal integrity OK (no bound file changed; 357;
  `activationAllowed=false`).
- No backend or client byte changed, so whole vitest 4825/4825, freeze 9813/9813 and the island fixture (126, accepted)
  carry from `4aeb6b01`.

**Not changed (pre-existing, outside the named findings):** the optional supplementary video frame sampler
(`SupplementaryVideoFrames`) still drops the answers it got when one of its frame requests fails, as before this round.
It only ever makes a video stricter, and the required Video Intelligence check still decides. Raised as UNRESOLVED.

### 13.4 iMac #2273 on `8358469a`: PS-SAFE-WORKER-770 (residual) and PS-SAFE-WORKER-772 (fixed together)

Task `server-address-review` / exec `server-mw890q7t-tegn1`, causation `bbd45c96-…`. The iMac accepted 771 and the
original 770 fixes, and confirmed hosted CI on `8358469a` at 10/10. Only the worker changed: `safety_providers.py`,
`media_assessment.py` and the CI proof `unchecked_image_contract.py`. No bound, backend, client or shared file, and no
production action, deploy, variable or user email.

**770 residual (P1):**
- **Annotation beside an error:** `annotate` dropped a `safeSearchAnnotation` that came in the same entry as an
  `error`. Google's AnnotateImageResponse says filled-in annotations are correct even when `error` is set.
- **Miscounted responses:** it dropped every annotation of a response whose count did not match the request (short
  or extra).
- **Fix:** `annotate` now also collects `observed`, every annotation object Google returned, from any entry of any
  response. A refusal in any of them refuses the image: every rendition in a request is a frame of the same image, so
  position doesn't matter for a refusal.
- **No attributable pass from those entries:** a frame whose entry carried an error, or that sits in a miscounted
  response, is never counted as an answered pass. Its failure's own rule decides.

**772 (P2): only the first failure was kept, so a later setup failure or transient error was masked.**
- `annotate` keeps every failure in order (`failures`, stored on the result).
- The failure raised (and stored as `error`) is the one that decides the retry path, by precedence: setup
  (`unavailable_required` / `config` / `auth`), then transient, then the rest; within a rank, the first observed.
- The result marks `visionUnanswered` when any failure is Vision's, and `ownFailure` when any is Rora's own guard.
- `apply_unchecked_rule` now follows the coordinator's `.2` precedence exactly:
  1. a refusal Vision returned wins, at once;
  2. any setup failure, or Rora's own guard, holds (retry, then hold);
  3. any transient failure with retries left retries;
  4. else an unchecked pass, only over clean answers and only through the publishable kinds.
- **Under `.1` and the launch mapping:** the rule never runs, so the failure still holds. With several failures, the
  deciding one can now be a setup or transient failure, which retries before holding, where the first-observed
  permanent one held at once. It is never a publish.

**Proofs:**
- `unchecked_image_contract.py` grows from **21 to 25 tests** (class `EveryAnswerAndFailureCounts`):
  - an annotation beside an error in the same entry (adult/violence × RPC 3, RPC 13, two malformed errors; attempts
    1 and 3);
  - a clean annotation beside an error is not an answered pass;
  - short / extra responses, with and without a refusal;
  - every failure order (RPC 3 then 401 / 403 / 503 / RPC 13 / transport / malformed body, and each reversed);
  - two per-image errors in one response, in both orders;
  - Rora's own guard beside a Vision failure (holds), and a returned refusal beside it (refuses).
- **The iMac's `reviewer_vision_aggregation.py` (`6b950bf6`) on this tree: 24/24 cases equal their expected
  outcome.** On `8358469a` it reproduced 14 wrong ones. `reviewer_vision_boundaries_after.py` still passes (exit 0).
  Evidence: `imac-2273-aggregation-probe-after.json` and `imac-2273-boundaries-probe-after.json`.
- **RED** on the `8358469a` worker: 58 failures/errors. 21 are the new behavioural regressions; 37 are two
  exact-shape assertions extended this turn for the new `refusalsReturned` / `failures` fields
  (`evidence/round-227/unchecked-2273-RED.txt`).
- CI worker set **8/8** (`worker-proofs-ci-2273.txt`). Legal integrity OK (no bound file changed).
- No backend or client byte changed, so whole vitest 4825/4825, freeze 9813/9813 and the island (126) carry from
  `8358469a`.
- Unchanged and accepted: 771; known-content and child-safety specialists; the supplementary video frame sampler (it
  still reports the deciding failure; the coordinator's triage of its dropped answers is open).

### 13.5 The `.2` image decision: precedence (accepted at `a40fa619`, iMac PASS #2277)

| Order | Condition, over every Vision entry and batch | Outcome |
|---|---|---|
| 1 | any returned annotation has adult or violence VERY_LIKELY (beside an error or in a miscounted response included) | refuse, at once |
| 2 | else any observed failure is a Vision setup failure (no key, 401, 403) or Rora's own guard | retry, then hold (unchanged) |
| 3 | else any observed failure is transient and retries remain | retry |
| 4 | else only permanent / timeout / coverage / spent-transient failures, and every cleanly answered frame passed | publish, recorded `unchecked` |
| - | a complete answer without VERY_LIKELY | publish |

The first failure is kept only as diagnostics (the full list is `failures`; `error` is the deciding one). The iMac's
`reviewer_vision_aggregation` 24 cases are all correct on `a40fa619` and on the release export (§14).

## 14. Re-assembly of release 2.2.7 (`server-assemble` / `server-mw89jfaz-bp8me`, after iMac PASS #2277)

R = product `a40fa619` + one docs commit on `server/platform-sweep-227-r` (fast-forward). It supersedes `54b3f268`.
Checks on the exported product tree:
- whole vitest 4825/4825 (310 files);
- vite build PASS (freeze 9813/9813; the private-data bundle check 0);
- the island fixture 18 + 1;
- worker CI 8/8, and the iMac probes 24/24 and passing;
- legal 357, integrity OK, the 4 pre-activation issues;
- lockfiles equal live;
- `backend-logic` byte-identical to `54b3f268` (the 33 PG17 proofs carry).

The proposal `release-proposal-2-2-7.md` was updated for:
- the worker mapping `.2`;
- M-1, now covering a `.1` pin too;
- the M-2 class count, checked on disposable PG17;
- the smoke additions.

Video sampler gap: backlog PS-SAFE-WORKER-773. MAIN UI TOUCHED: the call island (126) by the owner's 8 Nov decision.

## 15. Owner decision V-1 (8 Nov): videos follow the image rule (android contract-request #2281)

Task `server-contract-request` / exec `server-mw8a8ppr-oja2b`, causation `1981250d-…`. Base: `server/platform-sweep-227-r`
at `0265966a` (R on product `a40fa619`), fast-forward. The embed worker and its proofs only: no backend, client, SQL,
legal text, contract or binding change (`rora_embed_worker.py` is untouched). No production action, deploy, variable or
user email.

**The video decision under `sfw-2026-11-08.2`** (extended to video; never deployed). It applies only once layer one
(every other required check on the object: known-content and child-safety) has completed clear. Layer one stays strict
and fail-closed, and no layer-one capability is changed.

| Order | Condition | Outcome |
|---|---|---|
| 1 | any RETURNED adult or violence VERY_LIKELY: a Video Intelligence frame (beside a per-video error, in a miscounted annotation list, in an incomplete coverage) or a supplementary sampler frame | refuse; Video Intelligence is never resubmitted over it |
| 2 | (layer one not completed clear) | left as is: waits, retries or holds as before |
| 3 | a setup failure (no credentials, 401, token refresh, 403) or Rora's own read or limit (no operation store, over the inline limit) | retry, then hold |
| 4 | a transient failure with retries left | retry |
| 5 | otherwise: a missing, UNKNOWN or unrecognised likelihood, a Video Intelligence error or timeout (per-video error after the one resubmission, no frames, an operation error, the window exceeded), LIKELY or lower | publish, recorded `unchecked` |

**How:**
- **`media_policy`:** `.2` `unchecked_passes` is now `("image", "video")`, with the new helper `unchecked_passes`.
  A complete video answer decides exactly as `.1`.
- **`VideoIntelligenceAdapter`:**
  - every frame returned in any annotation result is evaluated (`_video_returned_verdict`);
  - under `.2` a returned refusal is final, so it is never resubmitted away, and it is recorded on the failed result
    as `returned`;
  - the final failure carries `returned`;
  - failures from Google are marked `videoUnanswered`, and Rora's own (`no_operation_store`, `inline_size_exceeded`)
    `ownFailure`;
  - an incomplete answer passes, marked `unchecked` (`videointelligence_incomplete`);
  - a non-object `response` body no longer crashes the poll; a non-integer per-video RPC code becomes `None`.
- **PS-SAFE-WORKER-773 (`SupplementaryVideoFrames`):** a Vision failure keeps every returned annotation
  (`failure.observed`). A refusal among them is a completed sampler refusal (`partial`), which refuses the subject.
  Otherwise the sampler failed and, being supplementary, adds nothing. This applies under every mapping, since the
  sampler can only make a video stricter.
- **`media_assessment.apply_unchecked_rule`** covers `suitability.video` in the same precedence, with the layer-one
  gate (`_layer_one_passed`). The image path is unchanged: same branch, markers, reasons and log message. The video
  log lines are their own.

**Proofs:**
- The new stdlib `proofs/unchecked_video_contract.py` **20/20** is in the CI set. It drives the real Video
  Intelligence adapter end to end (fake session, in-memory operation store, fake clock), the real sampler, the rule,
  `decide_subject`, `build_result`/`validate_result`, the release predicate and `screen_admission`. It covers:
  - complete answers by certainty; UNKNOWN/missing unchecked under `.2` and review under `.1`;
  - a returned refusal beside a per-video error (RPC 13, RPC 3, two malformed codes), in a miscounted list in both
    orders, and in incomplete coverage: refused with one submission only;
  - the earlier mappings still resubmit and hold; a non-object body;
  - setup failures (no credentials, 401, 403) retry then hold; Rora's own read or limit holds;
  - transient failures retry then publish; errors and timeouts publish unchecked; the earlier mappings never publish;
  - layer one pending, failed, unconfigured or missing never publishes; a layer-one match refuses with restricted
    review; layer one clear lets the rule publish;
  - the sampler keeps a refusal beside an error, beside another frame's error, in a miscounted response and before a
    failed batch, while without a refusal it adds nothing;
  - `screen_admission` publishes an unchecked video and holds a setup failure; the image path is unchanged.
- **RED** on the `a40fa619` worker: 31 failures/errors (`evidence/round-227/unchecked-video-v1-RED.txt`). The controls
  pass on both trees.
- **The image path:** the iMac's 45 reviewer cases still pass unchanged (`reviewer_vision_aggregation` 24/24,
  `reviewer_vision_boundaries_after` 21 cases, exit 0).
- **The rest:** `media_policy_contract` 29/29 (the video rows); CI set **9/9** (`worker-proofs-ci-v1.txt`); legal
  integrity OK (no bound file changed).
- **Pillow and Docker proofs** updated by reading, not run on rora-Server: `safety_unanswered`, `video_adapter`
  (UNKNOWN now `.2` pass and `.1` review) and `video_e2e_pg` (a per-video error after the resubmission now publishes
  unchecked).

**Limits:**
- The sampler still runs only after Video Intelligence completed, and only with `RORA_VIDEO_FRAME_SAMPLING=on`
  (unchanged).
- A Video Intelligence failure therefore publishes without a sampler check. This is the V-1 rule as decided; nothing
  is added beyond it.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta 0. Skills used: none.

## 16. iMac #2285 on `2548eb28`: PS-SAFE-WORKER-774 (RPC 7 / 16 inside an HTTP-200 Video Intelligence answer)

Task `server-address-review` / exec `server-mw8b3ume-cmxf6`, causation `c3c9649b-…`. The iMac accepted 773 (the
sampler), the rest of V-1, and hosted CI 10/10 on `2548eb28`. Only the worker changed: `safety_providers.py` and the CI
proof `unchecked_video_contract.py`. No bound, backend, client, SQL, legal or contract file.

**Defect (P2):**
- A finished operation's `error` (`_poll`) or a per-video result's `error` carrying RPC 7 (PERMISSION_DENIED, the 403
  equivalent) or 16 (UNAUTHENTICATED, the 401 equivalent) was read as `permanent` or `coverage`.
- `2548eb28` newly marks every failed video `videoUnanswered`, so `.2` published it unchecked. On `a40fa619` the same
  inputs held.

**Fix:** `_rpc_setup_failure` maps these to setup failures, as the HTTP equivalents:
- RPC 16 → `failed`, kind `auth`;
- RPC 7 → `unavailable_required`, kind `config`;
- codes `operation_error` / `video_error`, with the `rpcCode`.

They are stored failed, never resubmitted, and the rule's setup branch holds them (retry, then hold). On the per-video
path, a certain refusal returned beside them still wins: the refusal-first branch of `_resubmit_or_fail`. A non-integer
operation code is now read as `None`; it used to raise TypeError on a list.

**Proofs:**
- `unchecked_video_contract.py` grows from 20 to **24** (class `SetupRpcCodes`):
  - operation and per-video RPC 7 and 16 at attempts 1 (retry) and 3 (hold), with one submission only;
  - a refusing frame beside them refuses;
  - clean frames beside them hold;
  - other and malformed operation codes keep their rule.
- **The iMac's `reviewer_video_boundaries.py` (`fc5e1475`): 59/59** on this tree; 51/59 on `2548eb28` (exactly the 8
  RPC 7/16 cases). Evidence: `imac-2285-video-probe-after.json`.
- **RED** of the new tests on `2548eb28`: 7 (`unchecked-video-2285-RED.txt`).
- CI set **9/9** (`worker-proofs-ci-2285.txt`). The iMac's 45 image cases still pass (24/24 and 21). Legal integrity
  OK.

**Not changed (image path accepted at #2277):** a Vision per-image error with RPC 7 / 16 is still an ordinary
per-image error (`_image_error`: permanent), so under `.2` it publishes unchecked. Rora sends inline image bytes, so a
per-image permission error is not expected. Raised for the coordinator; it is not changed here.

## 17. Second re-assembly of release 2.2.7 (`server-assemble` / `server-mw8bjw1y-totbk`, after iMac PASS #2289)

R = product `7aa8fb40` + one docs commit on `server/platform-sweep-227-r` (fast-forward). It supersedes `54b3f268` (#2264)
and `0265966a` (#2279). Since `0265966a`, only the embed worker changed: V-1, 773 and 774.

**Checks on the exported product tree:**
- whole vitest 4825/4825 (310 files);
- vite build PASS (freeze 9813/9813; the private-data bundle check 0);
- the island fixture 18 + 1;
- worker CI 9/9 (video 24, image 25, policy 29), and the iMac probes: image 24/24 and the 21-case set passing, video
  59/59;
- legal 357, integrity OK, the 4 pre-activation issues;
- lockfiles equal live;
- `backend-logic` byte-identical to `54b3f268`, so the 33 PG17 proofs carry.

**The proposal `release-proposal-2-2-7.md` was updated for:**
- the video rule and its decision table, with layer one first;
- the worker capability report: `.2` for images and videos;
- M-2 split by image and video, with every setup failure under D (Vision `http_401` and `http_403`, RPC 7 / 16,
  token refresh, credentials), checked on disposable PG17 with every class;
- the smoke.

Everything else carries from `0265966a`: 46, 47, M-1, the API, the web, prod-pin, the Aesthetic smoke and the rollback
order. Backlog: PS-SAFE-WORKER-775 (image per-image RPC 7 / 16) and PS-FUNC-WEB-495.
MAIN UI TOUCHED: the call island (126) by the owner's 8 Nov decision.
