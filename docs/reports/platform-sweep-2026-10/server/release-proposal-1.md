# PLATFORM-SWEEP Release 1 proposal: CHILD-SAFETY-L1 (server only)

**Nothing is deployed or applied.** No migration has run on production, no environment variable is set, and nothing has been pushed to `main`. Every production step below is the owner's, as **one** grant for the server's direct session.

**Status: FINAL.** The release commit **R = `662e3cf2f48468b657189c424bf9c95a12ab5f41`** on `server/platform-sweep-r` is `656d99b1` (L1), plus the base client `ca86a9e1` and the base iOS line `1023f9a1` merged, plus the portal dist rebuilt under `check_go admin-portal-build` (go, 29 Oct). The proposal itself sits in the commit after R and changes no product file. Every assembly check below passes.

## 1. The source

### 1.1 Inputs (coordinator approval: Release 1 = CHILD-SAFETY-L1 only, server only)

| Input | Commit | Review |
|---|---|---|
| Server source | `656d99b1b9b923d75588c5225a64440763dd5fe0` (`server/platform-sweep`) | iMac **review-pass #1103**, after #1080 and #1097; carried under revision 2 by #1162 and, for the decoupling republish #1176, by #1181. Delta chain `9f0b33fa` → `01e3457f` → `8a34c002` → `656d99b1` |
| Client (base) | android `ca86a9e12a9b201c861f00a720cb6d5dedc5e991` = product `ccee4b3f`, which both phones run | no client-source in this release: no rebuild, no install |
| iOS (base) | `1023f9a1f3dbc62a0d32963a267a15183f731a7f` | docs only since its merge base; native tree unchanged |
| Live base | `76f721a63c5261de555501afd6469f12a494b2bb` | `/health` `deployedSha` (passive read, 29 Oct, this turn) |

`server/platform-sweep-r` starts at `656d99b1` and merges `ca86a9e1` and `1023f9a1` without conflicts. No outside investigation tree is included.

### 1.2 Tree checks (R against its inputs)

| Path | Equals | Result |
|---|---|---|
| `backend-logic` | `656d99b1` (reviewed) | equal except `backend-logic/priv-portal-dist` (the rebuilt dist: 4 files) |
| `shared` | `656d99b1` | equal |
| `rora-admin-portal` | `656d99b1` | equal |
| `rora-frontend` (incl. `ios`, `android`) | `ca86a9e1`, the phones' client | equal |
| Vercel guards (`rora-frontend`, `rora-landing`, `rora-waitlist`) | `git.deploymentEnabled: false` | all three kept |

**Against live `76f721a6`:**
- `backend-logic`: 47 files;
- `shared/legal/release.json`: the 10 L1 bindings;
- `rora-admin-portal/src`: 4 files;
- `rora-frontend`: 28 files. This is the phones' existing client, and **nothing is built or deployed from it**.

`infra`, `scripts`, `rora-landing` and `rora-waitlist` are unchanged. **The backend bytes change, so the API redeploys.**

### 1.3 Assembly checks

| Check | Result |
|---|---|
| `checkLegalRelease` on R | only the 4 inherited issues (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`). `activationAllowed=false`. The 28 client files are not bound, so no binding changed in assembly |
| Client build check (`check_go client-build-check`: go, 29 Oct) | The prebuild passes (Command Panel freeze 9813/9813, operations contract 18/18), and `vite build` of the base client passes, written to a /tmp directory. Nothing is committed |
| Backend on R | The L1 suites `childSafetyL1*.test.mjs` **43/43**. The whole vitest suite: **2968/2975**, the same 7 inherited failures as at `76f721a6`, none new. The disposable PostgreSQL 17 proof (`childSafetyL1Evidence.pgproof.mjs`): **28/28**, rerun on R |
| Disposable PostgreSQL 17 proof on R (`childSafetyL1Evidence.pgproof.mjs`) | **28/28** |
| **Portal dist rebuild** (`backend-logic/priv-portal-dist`) | **DONE.** `check_go admin-portal-build` → go; `npm ci` (102 packages) and `vite build` in `rora-admin-portal` from the reviewed `656d99b1` portal source; only the dist is committed (`662e3cf2`). The Safety screen's report-pending clock (PS-SAFE-ADMIN-006) and the owner-alert state label (PS-SAFE-API-712) ship with it |

## 2. Owner prerequisites (before the deploy)

**A. Railway variables (names only; the owner sets them before the deploy).** The stage fails closed: without the required variables, every image and video upload is held with a 503.

| Name | Set | Value |
|---|---|---|
| `ARACHNID_SHIELD_USERNAME`, `ARACHNID_SHIELD_PASSWORD` | **required** | from the Arachnid portal |
| `ARACHNID_SHIELD_URL` | optional | default `https://shield.projectarachnid.com/` |
| `ARACHNID_SHIELD_TIMEOUT_MS` | optional | default 15000 |
| `RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY` | **required** | the owner's RSA public key, at least 3072 bits, SPKI PEM. Generated offline (`child-safety-l1.md` §7.A). **The private key never goes to Railway, git or a message** |
| `RORA_CHILD_SAFETY_ALERT_EMAIL` | **required** | `rora-contact@rorasocial.com` (owner fact, 29 Oct) |
| `RORA_MEDIA_ALERT_EMAIL` | set | `rora-contact@rorasocial.com` (L1's fallback route, and the existing media alerts) |
| `RORA_CHILD_SAFETY_SPOOL_DIR` | **do not set** | no volume (owner decision #1087). The database fallback, migration 04, is the durable path |
| `PHOTODNA_SUBSCRIPTION_KEY`, `PHOTODNA_ENDPOINT` | **do not set** | a slot only; there is no adapter |

**B. DNS TXT.** In the Arachnid portal, verify `rorasocial.com`. Add `api.rorasocial.com` too if the portal verifies per hostname, because media is served through the API's Media Gateway.

**C. Never press the Railway dashboard Deploy.** The source branch is UNKNOWN, and `main` is far behind (PS-OPS-INFRA-037). Only the guarded SHA method below deploys.

## 3. Production steps, in order (the owner-granted direct session)

**P0 (read-only):**
- `/health` `deployedSha` = `76f721a6`;
- Railway: the active API deployment = `8bb1a0cd-e29c-45a2-b881-a1c11fc3105e` (SUCCESS, `76f721a6`; read on 29 Oct), and 0 automatic triggers;
- the variables fingerprint after the owner set them, and that the §2.A names are present (names only);
- R's tree equals §1.2, and `checkLegalRelease` passes;
- the prerequisite catalog reads, in BEGIN TRANSACTION READ ONLY, names and counts only:
  - `child_safety_cases` has its columns and `child_safety_cases_subject_type_check`;
  - `moderation_subject_state` has the unique `(subject_type, subject_id)` index;
  - the `rora` snapshot columns exist;
  - `storage.buckets` exists;
  - the 02 guard is empty (no API-executable SECURITY INVOKER function that mutates history);
  - `child_safety_operator_session_v1` and `preserve_child_safety_report_subject_v1` exist;
  - `essential_worker_v1` exists and its name guard accepts `essential.known_content_recovery`;
  - none of the new tables or functions exists yet (`to_regclass` / `to_regprocedure`).

  These were all read on 28 and 29 Oct (`evidence/catalog/`); the reading is repeated at P0.

`essential.account_deletion: failed` on `/health` is the known copy-review stall (PS-DEL-API-008). It is not a P0 mismatch.

**Migrations, applied 01 → 02 → 03 → 04 before the API** (each in its own transaction, with `lock_timeout 5s`; a lock wait fails fast and is retried):

| # | File (`backend-logic/scripts/sql/`) | sha256 | Sensitivity | Locks and backfill |
|---|---|---|---|---|
| 01 | `PLATFORM_SWEEP_2026-10-28_01_known_content_evidence.sql` | `b3452392c7521b390d2ef329eaf65d280e6ec3ba49b6989faa3ffa558dd57305` | **Sensitive:** legal hold, deletion semantics (BEFORE DELETE trigger on `rora`), child-safety records, a CHECK widening on `child_safety_cases`, a new private bucket, the alert outbox, the seal validators | Brief `ACCESS EXCLUSIVE` on `child_safety_cases` (CHECK re-validation of 2 rows) and `SHARE ROW EXCLUSIVE` on `rora` (trigger creation). No backfill, no row rewritten. Its only DROPs are `IF EXISTS` no-ops on live, plus the constraint replaced by its widened form |
| 02 | `…_02_moderation_history_append_only.sql` | `36b0915f72d299a38b88cbcc751359469cd4029d8a40ded481fa85b4487d54fa` | **Sensitive:** grants on existing audit tables (revokes UPDATE/DELETE/TRUNCATE from anon, authenticated and service_role on `moderation_events`, `privilege_audit_log` and `verse_moderation_actions`) | Grants only |
| 03 | `…_03_heartbeat_components.sql` | `50d0863b55907880080d04973083fed55e78e28e756f8f5af26b50a8c5b23a58` | Low: one nullable `components` jsonb column (object-only CHECK) | Brief `ACCESS EXCLUSIVE` on `platform_heartbeats`; catalog only |
| 04 | `…_04_known_content_pending.sql` | `30a21e5c86d170ce313a9e175e0dac97a5083d1af8010d900a71ea6eaba5878b` | **Sensitive:** the database evidence fallback (restricted, write-once table) under the legal hold. Replaces 01's hold function and guard bodies. Requires 01 | A new table; no backfill |

**Catalog verification after 04** (read-only):
- **Tables:** `child_safety_known_content_evidence`, `child_safety_evidence_access_log`, `child_safety_known_content_alerts` and `child_safety_known_content_pending` have RLS on, and anon, authenticated and service_role hold **no** privilege on them.
- **Function EXECUTE:**
  - service_role only: `record_known_content_match_v1`, `account_child_safety_hold_v1`, `known_content_match_status_v1`, `mark_known_content_bytes_preserved_v1`, `claim_known_content_alerts_v1`, `finish_known_content_alert_v1`, `known_content_alert_states_v1`, `hold_known_content_pending_v1`, `list_known_content_pending_v1`, `read_known_content_pending_seal_v1`, `clear_known_content_pending_v1` and `known_content_evidence_store_ready_v1`;
  - no API role: `export_known_content_evidence_v1`, `child_safety_hold_guard_v1`, `known_content_pending_guard_v1` and `known_content_pending_immutable_v1`;
  - not anon or authenticated: the two seal validators.
- **Triggers:** `rora_child_safety_hold_guard` (`rora`, BEFORE DELETE), and `child_safety_known_content_pending_immutable` and `…_guard` on the pending table.
- **Constraints:** `child_safety_cases_subject_type_check` includes `upload_admission`, and the evidence seal CHECK calls `known_content_seal_envelope_valid_v1`.
- **Bucket:** `child-safety-evidence` is private, 67108864 bytes, `application/octet-stream`.
- **02:** the three history tables are append-only for the three API roles.
- **03:** the column exists.

**D-066 runtime reads** (four new tables; as the backend's runtime identity, in `BEGIN TRANSACTION READ ONLY; SET LOCAL ROLE service_role; … ROLLBACK`):

| Read | Expect |
|---|---|
| `SELECT account_child_safety_hold_v1(0)` | NULL |
| `SELECT * FROM known_content_match_status_v1('00000000-0000-0000-0000-000000000000')` | `recorded = false` |
| `SELECT known_content_evidence_store_ready_v1()` | true |
| `SELECT count(*) FROM list_known_content_pending_v1(1)` | 0 |
| `SELECT 1 FROM` each of the 4 new tables `LIMIT 1` | 42501 (permission denied) |

**Deploy: the guarded SHA method.**
- **The tool:** the owner session's `tools/rel.mjs`: `rel.mjs deploy <R> 8bb1a0cd-e29c-45a2-b881-a1c11fc3105e 76f721a63c5261de555501afd6469f12a494b2bb` (`serviceInstanceDeployV2` with `commitSha = R`). The guards are: variables unchanged during the deploy, unrelated services unchanged, 0 triggers, then `/health`.
- **Where the tool lives (O-3):** NOT in the repo (PS-OPS-INFRA-037). On rora-Server, copies exist in the owner's earlier release worktrees (`~/rora-r2a-release/tools/rel.mjs`, plus two more under `~/rora-b6s2-*`; found by name, not opened). The reference copy is the R2a receipt's appendix B, `docs/reports/verse-batch6/stage2/evidence/release-application-r2a.md`, `tools/rel.mjs` sha256 `7ac58dbf…`. **The direct session verifies the hash before using it.**

**Verification after the deploy:**
1. **`/health`:** `deployedSha = R`. In the `knownContent` block: `configuration.enabledMatchers = 1`, `evidenceKey = "present"` and the alert route present. After the first scan, `state = "ready"`.
2. **The recovery job:** an `essential.known_content_recovery` row appears in `essential_worker_state` after its first claim (read-only).
3. **Benign generated-image upload on both phones** (`android-release` and `ios-release`, the existing install, no rebuild): the upload posts (Shield no-known-match), and `/health` `knownContent.window.scans` grows with `successRate` 1.

**Old-client compatibility.** The phones' `ccee4b3f` client needs no change:
- a match answers the existing `400 invalid_media_bytes`, with no layer field;
- a hold answers the existing `503 media_upload_transient` with `Retry-After: 3`;
- Channel Hub answers its existing inspection and transient codes.

**No web build.** The website and Vercel are not in this release.

**After `deploy-verified` (owner, Part 4 Round 1 step 7):** move `prod-pin` to R (`662e3cf2`), so the dashboard can only ever redeploy what is live. Until O-5 is set up, `prod-pin` doesn't exist and the dashboard Deploy button stays untouched.

## 4. Rollback

**API.** Railway `8bb1a0cd-e29c-45a2-b881-a1c11fc3105e` (`76f721a6`, live 28 Oct: R2a plus the portal admin-create fix), re-read at P0, by the same guarded method. Never `446995f5`, `79b56524` or `4d2327da`.
- **The hold condition:** the `rora` delete trigger (01) keeps every held account undeletable under any code version. The old code has **no** known-content stage, so an API rollback stops the scanning. Roll back only with that decision.

**Database, in this order, each data-preserving.** Each rollback DROPs only empty structures, so name a verified backup first (backups: PS-OPS-INFRA-036).

| Order | Rollback | sha256 | Behaviour |
|---|---|---|---|
| 1 | 04 rollback | `cedabaafc0e4bcf8dda627b256324a0298bcdee758c7b69ea5b219467ff8ed86` | **Refuses while any pending row exists.** Restores 01's hold functions byte for byte (proven) |
| 2 | 01 rollback | `30d050b2f374c60a20e5a956ee09ab27fe4b89e867652702749560bc76e80a72` | **Refuses while 04's table exists**, and while any evidence row, access-log row or `upload_admission` case exists. Keeps the bucket. Drops the validators after their tables |
| 3 | 02 rollback | `f09b51c58ff61524979b942b46a945e3a14f688a012c8e5ef6685cabab2171bb` | Restores the 28 Oct grants exactly |
| 4 | 03 rollback | `15c474224d15be71732cd87fe64493333cad44cce68ef4aeb108d4da0ee66aa7` | Keeps the column (the old code ignores it) |

## 5. Not in this release, and open facts

- **Backfill** of the existing stored objects (PS-U.05): a separate owner grant, after L1 is verified live. It can suspend accounts.
- **UNKNOWN (owner supplies):**
  - the self-hosted PostgREST request-body limit for a full-size fallback row (base64, about 67 MB). Over the limit, a match falls to the spool and the alert says so;
  - whether the transactional mail provider delivers to `rora-contact@rorasocial.com` (no test match is sent to prove it);
  - Shield account limits, and a vendor test input (PS-SAFE-INFRA-007);
  - the Railway source branch (PS-OPS-INFRA-037);
  - the value of `RORA_PUBLIC_MEDIA_ORIGIN`.
- **Not live-proven:** Storage semantics (no-upsert conflict, the `list` prefix) are modelled in fixtures. Release verification exercises only the clear path.

References:
- `child-safety-l1.md` §5–§7 and §12–§14;
- `child-safety-l1-disclosures.md` (drafts, not published);
- the iMac reviews `server-review-9f0b33fa.md`, `-8a34c002.md` and `-656d99b1.md` on `ios/platform-sweep`.
