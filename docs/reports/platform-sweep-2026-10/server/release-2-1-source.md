# Release 2.1 server source: F1, F2, PS-MON-API-062 and migration 21

- Task: `server-fix-release`, exec `server-mvx03aw1-r0a5p`, PLATFORM-SWEEP r3, 31 Oct 2026.
- Input: release-findings #1592 on R `85b10e22`, plus the owner receipts:
  - `release-2-application.md` @ `9cf3b145` (F1, F2);
  - `apple-column-and-timers.md` @ `95e50ded` (the `oauth_identities` stop and the owner's decision);
  - `findings.json` PS-MON-API-062.
- **Branch and base:** `server/platform-sweep-r`. One server-only delta from the live, verified R `85b10e22` (its docs head was `95e50ded`). The client and iOS trees are unchanged.
- **Correction (31 Oct, `server-address-review`, exec `server-mvx0z6v6-2k563`):** the iMac's CHANGES-REQUIRED #1601 on `37f15ac0` found **PS-SEC-DB-721** (P1): the migration 21 rollback read its token guard before taking the table lock. The fix is in §4.1; it is one more delta on top of `37f15ac0`. F1, F2, 062 and the forward migration were accepted by #1601 and are unchanged.
- **Nothing is deployed or applied**, and no production write, variable or user email happened. The only production access was one READ ONLY catalog read as `rora_audit_ro`, for migration 21's prerequisite.
- Evidence: `evidence/release-2-1/` (`oauth-identities-usage.mjs` and its results).

## 1. F1 (P1): a post video with cover art is never auto-released

- **Cause** (`embed-worker/rora_embed_worker.py`):
  - CS-1 chunk 2c screens a video's registered cover pictures in the same whole-post verdict, so `verdict["completed"]` counts covers too;
  - `release_publication_hold` compared it with `len(media)`, the number of attachments;
  - one video plus one passing cover gives `completed` 2 against 1, so the post stays `hold_review` for a person.
- **Fix:**
  - `screen_post_for_publication` now records, per attachment, how many screens it planned: `expected` (the attachment plus its registered covers) and `attachments`;
  - `release_publication_hold` releases only if all of these hold: `expected` is an integer of at least `len(media)`, `completed == expected`, `scanned == expected` and `attachments == len(media)`;
  - a verdict without `expected` (none in this process) keeps the old rule.
- **Nothing is loosened:**
  - every other release condition is unchanged: the verdict action, hold reason, gate reason codes, operational error, policy, hard policy, text hits, source revision and the `pending_review`/`soft_hidden`/no-human-action UPDATE guard;
  - a missing or uncertain cover still gives `manual`, as before.
- **Proof:** `embed-worker/proofs/scan_parts_contract.py` passes **24/24**. It runs the real `screen_post_for_publication` and the real `release_publication_hold`, compiled from the source, with recorded I/O. The new class `PostCoverRelease` (6 tests):
  - a video plus 1 cover, all passing: released (`expected` 2, `completed` 2);
  - a video plus 2 covers: released;
  - an uncertain cover: held (quarantined);
  - an uncertain video with a passing cover: held;
  - a video without covers, and an image: released exactly as before;
  - a short or inconsistent verdict (`completed`, `scanned` or `attachments` short; a non-integer `expected`; a non-pass action) is never released, the old rule still applies when `expected` is absent, and a gate reason code still holds.
- **Negative control:** on R's own worker, a video plus 1 cover all passing gives `action pass, completed 2, released False`, which is F1 reproduced. A video without a cover is released on both.
- **The other worker proofs** give identical results on R and on this delta: 7/15 files pass and 8 fail on both. The 8 need modules not installed on rora-Server (`fastapi`, `psycopg`, `PIL`, `numpy`, `httpx`, `google`), so the failures are environmental.

## 2. F2 (P2): the same video bytes re-uploaded within 24 h fail with `media_upload_transient`

- **Cause** (`backend-logic/mediaArch/knownContent/parts/scanPartStore.js`):
  - a part's request key includes the parent upload's object key, but its object key didn't;
  - a second upload of the same bytes (a new parent object key) therefore asked `reserve_media_upload_v1` for a new stage at the first upload's part object key;
  - `UNIQUE(bucket, object_key)` on `owned_media_objects` and `media_upload_stages` refused it (`scan_part_reserve_failed`);
  - for a video, that is `stagedMediaUpload.js:170`'s retryable 503.
- **Fix:**
  - the object key now carries a parent tag: sha256 of the owner, bucket and the parent's object key, first 16 hex characters (`scan-parts/<owner>/<parentSha16>/<parentTag>/<index>-<digest16>.jpg`);
  - every parent upload gets its own parts. **A retry of the same upload** (same parent object key) still reuses its own stage. **Nothing is shared between uploads, and never between owners**: the owner is in the path, the tag and the request key;
  - stages and registrations are keyed by stage id, and no SQL or worker code reads the key format (`grep scan-parts/`). In-flight parts keep their key, because the request key is looked up first.
- **Proof:** `tests/childSafetyCs1PartsStore.test.mjs` passes **19/19**. The 4 new tests use a fake that enforces the live `UNIQUE(bucket, object_key)`:
  - a second same-bytes upload registers its own cover: 2 stages, 2 object keys;
  - a same-upload retry reuses its one stage;
  - two owners never share a request key, object key or stage;
  - the uniqueness model itself refuses a reused object key with 23505.
  - The format assertion in the existing first test was updated to the new key shape; its other assertions are unchanged.
- **Negative control:** on R's `scanPartStore.js`, the second-upload test **fails** (F2 reproduced) and so does the old format assertion; the owners test passes on both.

## 3. PS-MON-API-062 (P3): `/health` knownContent says "holding" after every restart

- **Cause:** readiness started as `{ready: false, reason: "not_checked"}` and was computed only inside `admit()`.
- **Fix** (`health.js`, `admissionStage.js`):
  - readiness starts as `ready: null`, which is reported as **`state: "unchecked"`**;
  - `healthSnapshot()` refreshes readiness in the background with **the same check admission uses**: the configuration plus the evidence-store bucket and `known_content_evidence_store_ready_v1`;
  - **never a scan or a matcher call**; at most once a minute, deduplicated, with errors meaning not ready;
  - every admission also stamps the check time;
  - the existing `holding` override for a missing configuration is unchanged;
  - only `/health` and the heartbeat display read `state`, and no alert depends on its value.
- **Proof:** `tests/knownContentHealthReadiness.test.mjs` passes **4/4**:
  - a fresh process reports `unchecked`, then `ready`, with 0 scans and 0 matcher calls;
  - an unavailable store reports `holding` with reason `evidence_store_unavailable`, and `not_ready` stays 0;
  - a missing matcher is `holding` immediately;
  - six reads within a minute make 1 probe, and another follows after 61 s.
- **Negative control:** on R, 3 of the 4 fail; the missing-configuration case passes on both.

## 4. Migration 21: revoke anon/authenticated on `oauth_identities`, then the Apple token column

| | |
|---|---|
| Files | `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-10-31_21_oauth_identities_apple_column.sql` sha256 **`fa181832d9637a8f622456e4959480340edfbdd0553a6b28e7b4c8f9a6f414ee`**<br>rollback `…apple_column.rollback.sql` **`9df8429ac84dafc2e70a54d8cab35b3f7bf61c0b5943afeca6bd48adc803fc34`** (corrected for PS-SEC-DB-721, §4.1; the reviewed defective `918b4bc0…` is superseded) |
| Purpose | O-15 / PS-STORE-IOS-703. Apple stays unavailable until `provider_refresh_token_enc` exists (`appleReadiness.js:71`, `missing: storage_migration`). The owner's grant stopped because anon and authenticated hold table SELECT, and authenticated has an `owner_select` policy |
| What it does | One transaction:<br>1. a drift guard;<br>2. `REVOKE ALL ON TABLE public.oauth_identities FROM anon, authenticated`;<br>3. `ADD COLUMN provider_refresh_token_enc text` with the TRACK_B comment, the content of `TRACK_B_2026-09-22_apple_revocation_token.sql` (`9671efd9`), which 21 supersedes (don't run TRACK_B on its own);<br>4. after-guards: anon and authenticated hold nothing; service_role keeps SELECT, INSERT, UPDATE and DELETE.<br>The policies and service_role are unchanged |
| **Prerequisite proof: nothing uses anon/authenticated on the table** | **Live catalog** (READ ONLY, `rora_audit_ro`; `oauth-identities-usage-results.json`):<br>- ACL exactly anon SELECT and MAINTAIN, authenticated SELECT, DELETE and MAINTAIN; no column ACLs;<br>- RLS on; the only dependents are the 2 `authenticated` policies;<br>- the 3 functions that read the table (`disconnect_oauth_identity_v1`, `protected_fields_progress_v1`, `protected_fields_copies_progress_v1`) are SECURITY DEFINER, with no anon or authenticated EXECUTE;<br>- no view, trigger or publication; PostgreSQL 17.6.<br>**Code:**<br>- the web app, admin portal and embed worker contain no Supabase client;<br>- the backend's client is the service role (the live log of `8e384f6c` says `keyType="service_role"`; `shared/db.js` falls back to the anon key only when no service key is set);<br>- no backend code mints an `authenticated` JWT;<br>- the tests that build `oauth_identities` (`protectedFields*`, `verseHubRepairs`) create their own table and never use those roles on it;<br>- no grants manifest or test pins these grants (migration 10's proof replays its own 30 Oct plan snapshot) |
| Sensitivity | **SENSITIVE**: privileges on an existing table holding provider identities, and auth. A pre-approved class (A3); **the owner approves this file in the 2.1 grant, after the iMac's review** |
| Locks and backfill | ACCESS EXCLUSIVE briefly, catalog only (a nullable column with no default means no table rewrite); `lock_timeout 5s`. No backfill, and no row read or written |
| Rollback (data-preserving) | It **takes `ACCESS EXCLUSIVE` on `oauth_identities` first and holds it to COMMIT** (§4.1), then **refuses while any row holds a sealed token** (keep the column; roll back code only). With none stored, it drops the column and **then** restores exactly anon SELECT and MAINTAIN, and authenticated SELECT, DELETE and MAINTAIN, so the column is never readable by them. A re-run refuses. Before a column rollback, make Apple unavailable (unset `APPLE_*` or roll the API back) |
| **Proof** | `tests/migration21OauthIdentities.pgproof.mjs` (sha256 `225fddb8…`) **16/16** on disposable `postgres:17` (the 9 below plus the 7 concurrency steps of §4.1), rebuilt from the live ACL read:<br>- the baseline equals the live ACL, and authenticated reads its own row;<br>- a drifted ACL refuses with nothing changed;<br>- apply: anon and authenticated hold none of the 8 privileges; service_role and postgres unchanged; 2 policies;<br>- the column is `text`, nullable, with the exact TRACK_B comment;<br>- service_role reads and writes the column; anon and authenticated get 42501 on SELECT and DELETE;<br>- a re-run refuses;<br>- the rollback refuses with a stored token;<br>- a rollback with no token restores the exact ACL and keeps the rows;<br>- a second rollback refuses; forward works after rollback.<br>Added to CI's Security Node Suites (`backend-suites.yml`) |
| Verify after apply (live) | **Catalog:** the ACL has no anon or authenticated entries, the column exists, and service_role holds SELECT, INSERT, UPDATE and DELETE.<br>**D-066 runtime read:** `GET /rora/main/auth/providers` reports **`apple.available: true`** within 60 s. That is the backend's own service-role probe of the column (`appleStorageReady`, re-checked every 60 s, so no restart is needed). Then the iMac's 703 full sign-in and revocation test |
| Order | Any time relative to the deploy: the old and new APIs both tolerate the column's absence and its presence. **Applying it turns Apple sign-in on in the live API** (the six `APPLE_*` variables are set), so apply it when the owner wants Apple offered: after the iMac's review of 21, then the 703 test |

### 4.1 PS-SEC-DB-721 (P1, iMac #1601): the rollback guard raced an in-flight token write

- **Defect** (`918b4bc0`): the token guard (`IF EXISTS … provider_refresh_token_enc IS NOT NULL`) ran before any table lock; the first lock came at `ALTER TABLE … DROP COLUMN`. A service_role token write still uncommitted was invisible to the guard; the DROP then waited for it, and once it committed the rollback dropped the populated column. The iMac reproduced it on a disposable cluster (`imac/evidence/server-review-37f15ac0/reviewer-rollback-race.mjs`, `rollback-race.txt` @ `f0d6d308`).
- **Fix** (rollback only; the forward file is byte-identical, `fa181832`): `LOCK TABLE public.oauth_identities IN ACCESS EXCLUSIVE MODE;` right after `SET LOCAL lock_timeout = '5s';` and before the guard `DO` block. The lock is transaction-scoped, so it is held through the DROP and both GRANTs until COMMIT. As a result:
  - a write in flight must finish before the lock is granted, so the guard sees the committed token and refuses (`P0001`, nothing changed);
  - a writer that stays open past `lock_timeout` makes the rollback fail with `55P03`, nothing changed;
  - a write that starts after the lock waits, then finds no column (`42703`); nothing committed is lost;
  - `SET` and `LOCK` take no snapshot, so the guard's snapshot is taken after the lock at every isolation level.
  - The header documents this. **The operational prerequisite is kept:** make Apple unavailable before a column rollback.
- **Proof** (`tests/migration21OauthIdentities.pgproof.mjs`, disposable `postgres:17`, three connections; only one synthetic row and value): **16/16** (`evidence/release-2-1/m21-721-pgproof.txt`). The 7 new steps:
  1. the statement order is pinned: `BEGIN`, `SET LOCAL lock_timeout`, `LOCK`, the guard, `DROP COLUMN`, the two GRANTs, `COMMIT`;
  2. to 4. **the reviewer's schedule** (the exact file sent as one query while a service_role token write is uncommitted; the rollback is observed waiting for `AccessExclusiveLock`; then the writer commits) under **read committed, repeatable read and serializable**: each refuses with `P0001` "tokens are stored", and the column and the value are kept;
  5. a writer held open: the rollback fails `55P03` with the column and ACL unchanged; the writer's later commit keeps its value;
  6. the file run **statement by statement**: after `LOCK`, the guard, the DROP and each GRANT, the rollback holds the granted lock, and a writer started right after `LOCK` is still waiting; after COMMIT it fails `42703`, the column is gone and the exact prior ACL is back;
  7. **control:** the same file with the `LOCK` line removed (the reviewed order) loses the in-flight token, so the steps discriminate.
- **Negative control** (`evidence/release-2-1/m21-721-negative-control.txt`): the new proof run against the reviewed `37f15ac0` files. The 9 original steps pass; **step 2 fails with "rollback must refuse"** (the old rollback succeeded and dropped the populated column, which is 721 reproduced). Steps 1 and 7 fail as expected (no `LOCK` line). Steps 3 to 6 fail only because the old file had already dropped the column in step 2.
- **CI:** the proof was already in Security Node Suites (`backend-suites.yml`), so CI runs the new steps with no workflow change. The lock-timeout step adds the 5 s `lock_timeout`.
- **Same pattern in older rollbacks (not changed here):** the rollbacks of migrations 01, 04, 06, 11, 12 and 13 (applied live in releases 1 and 2) also check that a table is empty before `DROP TABLE` without taking a lock first. This is recorded as **PS-SEC-DB-063** (P2) in the server register, for the coordinator to schedule. They run only in an owner-granted emergency rollback, after the code rollback.

## 5. Bindings, CI and checks

- **Legal:** one binding refreshed: `embed-worker/rora_embed_worker.py` `b701d783…` → **`8fe285f5…`**. No other changed file is bound. `assertLegalArtifactIntegrity({verifySources: true})` gives **`{"bound":349,"activationAllowed":false}`**; `checkLegalRelease` shows the 4 inherited issues.
- **Whole backend vitest:** **3704/3704** (R: 3696, plus the 4 F2 tests and the 4 new 062 tests). `check:syntax` exit 0; `ciGate.test` 11/11.
- **Security pgproofs** (disposable `postgres:17`), all pass:
  - the 9 CI proofs: `childSafetyL1Evidence` 28, `heldTexts` 20, `accountDeletionReview` 11, `takedownRequests` 16, `leastPrivilegeGrants` 10, `auditReaderRole` 19, `parentLinks` 19, `parentControls` 30, `ageSignalSequences` 11;
  - **`migration21OauthIdentities` 9/9**;
  - `childSafetyCs1PartsSql` 14/14.
- **Frontend:** lint and build are unchanged (no client byte changed since R).
- **GitHub CI on this head:** not readable from rora-Server in relay turns. `rel.mjs ci <head>` at the 2.1 grant is the gate. The iMac read `37f15ac0` green on all three workflows (Backend Suites 41251553958, Secret Scan 41251553970, Baseline Checks 41251554045; #1601). The 721 correction head needs its own green run, which the iMac reads at review and `rel.mjs ci` checks at the grant.
- **After the 721 correction:** `migration21OauthIdentities` **16/16**. `assertLegalArtifactIntegrity({verifySources: true})` gives `{"bound":349,"activationAllowed":false}` (no bound file changed). `checkLegalRelease` shows the same 4 inherited issues. `check:syntax` exits 0. No vitest file, application file, worker file or binding changed, so the whole-vitest 3704/3704 result above carries.

## 6. Deploy units for 2.1

- **API:** backend files `scanPartStore.js` (F2), `health.js` and `admissionStage.js` (062). Through the guarded `rel.mjs deploy` from the API deployment active at P0 (now `8e384f6c`, R).
- **Embed worker:** `rora_embed_worker.py` (F1), by the `rel-worker.mjs` retarget used for release 2. The prior is `853c5a44`.
- **Web and phones:** unchanged; no rebuild, no install.
- **Migration 21:** §4. With the owner's approval, after the iMac's review of the 721 correction. The grant applies forward `fa181832`; rollback `9df8429a` is for emergency use only.

## 7. Not in this delta

- The off-site backup and the website-only backup wording: owner and coordinator steps for the 2.1 grant.
- F3 (fixed by the owner on 31 Oct; mail key not added).
- The iMac's `PhoneNumber` privacy-manifest addition.
- The register update to F1, F2 and 062: they are fixed on source and close by live evidence after 2.1.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-1-source.md
