# VERSE-B6 Stage 1: release proposal (ONE owner decision)

Task `server-assemble`, execution `server-mvj8s93p-0f77f`, 2026-10-22. Written by the server agent for the owner.

> **Nothing is deployed and nothing is applied.** No migration has run, no environment variable has changed, and nobody has deployed. Production still answers `/health` `deployedSha` **`1805fe28588588fc8b744c73ba0c0ca0f8d701da`** (read 2026-10-22, the only production contact this turn).
>
> Every step below runs **only** under the owner's one-time written grant, in a **direct server session** with the owner, never through the relay.

## 1. The exact source

**R** = branch `server/verse-b6-r`, the commit named in the `combined-source` handoff (this file is part of it). It is built on the base `dec33f2181d378b97cae4d62e7281a672d27692d` by three merges, with no outside investigation tree and no `verse/*` branch:

| Input | Commit | Gate |
|---|---|---|
| Client candidate (android) | `1557ccdd41e4cea68de20f2ae39e7ece0485ebfe` | client-review PASS #740 (I6-F-AESTHETIC-01 closed; NR-1/C6-NATIVE-01 cleared) |
| Server source | `0381fde8db8534ce417b7d6440653c08803c6242` | server-complete #726; server-review PASS #737 |
| iOS source | `79221d4155078dd3d8fad16f86b65fc720256ef2` | ios-review PASS #736; ios-complete #742 |

**Trees in R**, each byte-equal to its reviewed input:

| Tree | R | Equals |
|---|---|---|
| `rora-frontend/src` | `cff5e2ae128a` | client `1557ccdd` |
| `rora-frontend/android` | `406850ec8e4d` | client `1557ccdd` |
| `rora-frontend/ios` (native `1a00`) | `3c19c1672ae7` | iOS `79221d41` |
| `rora-frontend` outside `ios/` | — | client `1557ccdd` |
| `backend-logic` | `0078060d6e9d` | server `0381fde8` |
| `rora-admin-portal` | `32ac791c2dc6` | base (unchanged: no portal rebuild) |
| `infra` | `05c948f48cb9` | base (unchanged) |

- **One merge conflict:** `docs/reports/verse-batch6/index.md` (added on both sides). It was resolved by section: each role's own section was kept whole.
- **Legal:** merged by path. All **349** bindings equal the bytes in R; `activationAllowed=false`; `checkLegalRelease` reports the four inherited readiness issues only.

**Checks run on R:**
- `npm run build` in `rora-frontend` (`check_go client-build-check`: go):
  - the prebuild gate passes (isolation 17 files clean, operations 18/18, **freeze 9603/9603**);
  - the Vite build succeeds;
  - nothing is committed (`dist/` is ignored).
- Whole backend vitest vs the base: **no new failing file or test** (R: 238 files, 2484/2490 tests pass; the 58 failing files are inherited load failures).

## 2. What differs from production (`1805fe28`)

- **`backend-logic`: differs** (72 files vs `1805fe28`). The deployed commit's backend equals the base: their only difference is two client legal-binding hashes in `shared/legal/release.json`. **A backend deploy is required.**
- **`shared`:** only `shared/legal/release.json` (bindings).
- **`infra`:** unchanged.
- **Approved Main changes the release carries** (no others):
  - "owner Q5 21 Oct": the Verse mute on Main's comment path;
  - "owner Q10 21 Oct": typed upload refusals; server in this API, client mapping in the apps;
  - "owner Q12 21 Oct": Creator placeholder contrast (client only).
- **Configuration / environment:** **no change.** Showcase create uses the existing `RORA_VERIFIER_KEY_ACTIVE`/`RORA_VERIFIER_KEY_K1` (names seen on 21 Oct); confirm they are present at P0.

## 3. The steps, in order (all database items **owner pre-approved 22 Oct, #96**)

### P0: before anything (owner-run, read-only; directive #86)
1. Re-read the current Railway target; it is the API rollback target (expected `446995f5`).
2. **Catalog checks:**
   - a. `md5(pg_get_functiondef('public.assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)'::regprocedure))` and the same for `public.authorize_owned_media_v4(uuid,bigint)` equal the fixtures in `backend-logic/tests/fixtures/verseB6LiveChannelAuthority.json` (the step 1 migration's anchors refuse on drift anyway);
   - b. `verse_channel_access_requests`: no member has two `pending` rows for one channel;
   - c. `md5` of `public.purge_account_database_v2(bigint,uuid,jsonb,text)` is `9772ff20bb95261259ab035613c2f616`;
   - d. the duplicate-open-report query (step 3) returns no rows.

### Step 1: BEFORE the API: channel access grants migration (owner Q6, C6-CH-GRANT)

| | |
|---|---|
| File | `backend-logic/scripts/sql/VERSE_B6_2026-10-21_channel_access_grants.sql`, sha256 **`6f383961acd21599ab87c3acd24cfa3180947683f19d925aed9cb0682f2b2d92`** |
| What | new table `verse_chat_channel_grants` (RLS on; service_role SELECT/UPDATE only); `approve_channel_access_request_v1`; request key → one pending per member and channel; anchored exactly-once patches so two SECURITY DEFINER authorities honour an active grant |
| Sensitivity | **SENSITIVE**: authorization (a new admission path; two SECURITY DEFINER functions) **and** account deletion (`user_id` purge; `granted_by_user_id`/`revoked_by_user_id` anonymise) |
| Locks / backfill | SHARE ROW EXCLUSIVE on `verses`, `verse_chat_channels`, `verse_channel_access_requests` for the CREATE TABLE; ACCESS EXCLUSIVE then SHARE on the requests table for the key swap; `lock_timeout` bounded; one transaction, atomic. No backfill; no row rewritten |
| Compatibility | safe under the deployed API (with no grants, every rule answers as today) |
| Proof | disposable PostgreSQL 17, `tests/verseB6ChannelGrants.pgproof.mjs` 9/9, including the D-066 runtime read and the live purge loop |
| Verify after | catalog: the table, RLS and grants (service_role SELECT/UPDATE only; anon/authenticated none), both function md5s changed exactly as proven, the new partial index; a **service_role read** of `verse_chat_channel_grants` (D-066) |
| Rollback | `…_channel_access_grants.rollback.sql`, sha256 **`370c1675ef471b7de270f680290762cf31265e92764651dcea6e3682f53856c1`**: **roll the API back FIRST, then run this at once**. It restores both function md5s and drops the grants table (approved requests remain as history) |

### Step 2: the API deploy

| | |
|---|---|
| What | the backend of R, by the guarded GitHub-sourced Railway method (never `main`) |
| Carries | Q10 (`shared/stagedMediaUpload.js` `4390be34…`); **Q11 + siblings** (deletion manifest `roraArch/contracts/accountDeletion.js` `707e700b…`); E-CREATE-RECOVERY-01; every B6 backend repair (contracts revision 21) |
| Q11 + siblings | **SENSITIVE (account deletion), no SQL.** `audience_token_verse_grants.granted_by_user_id` and `audience_service_tokens.created_by_user_id` anonymise; `audience_token_verse_grants.granted_owner_user_id` purge (void or cascading rows only). Proof `tests/verseB6TrackADeletion.pgproof.mjs` 7/7 |
| Verify after | `/health` `deployedSha` equals R; read-only probes: `GET /verses/showcase/public/<a public slug>/wall` carries `share.wallUrl`; an owner's `GET /verses/:id/reader/runtime` carries `runtime.operations.keyedCreateReplay: true`. **No writes, no social actions** |
| Rollback | Railway **`446995f5`** (or the target re-read at P0). **Never `79b56524` or `4d2327da`.** After an API rollback, run the step 3 rollback (if applied), then the step 1 rollback. Ids cleared by Q11 stay cleared (that is the deletion) |
| Ordering note | E-CREATE-RECOVERY-01 needs none: clients resend a create only after a fresh runtime read says `keyedCreateReplay === true`. Schedule no API rollback without the owner |

### Step 3: AFTER the API is live and verified: report open-uniqueness index (SR6-04)

| | |
|---|---|
| File | `backend-logic/scripts/sql/VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql`, sha256 **`d41a871bd14dca75dec8939f125010c1566ae011784d13a2e3e9b23cf44adb59`** |
| What | partial unique index: one OPEN report per member and target (NULLS NOT DISTINCT) |
| Sensitivity | low (a new index; moderation-adjacent) |
| Locks / backfill | SHARE on `verse_moderation_reports` for the build (writes wait, reads don't); `lock_timeout 5s`. No backfill |
| Pre-check | the duplicate-open-report query (`server/sr6-address-2026-10-21.md` §3) returns no rows; otherwise the file fails atomically |
| Verify after | `pg_index` `indisunique` and `indnullsnotdistinct`; a service_role read of the table |
| Rollback | `…_verse_report_open_uniqueness.rollback.sql`, sha256 **`0d275188b8752bc42ba3f1998836a3169b0018287506055f115613be04b90d8f`** (drops only the index). Also run it before an API rollback to pre-B6 |

### Website

**Not in this release** unless the owner asks for it. The phones are the reference.
- Current Vercel production: `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`; its rollback is `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs`.
- If the owner wants it, it is a deliberate Vercel deploy of R's `rora-frontend` after step 2.

### Phones (after `deploy-verified`, under `phones-available`)

- Both phones build exactly R and install in place, with preservation (no uninstall, no data clearing, no logout).
- **C6-NATIVE-01 is cleared by #740:** iOS native `1a00` (tree `3c19c167`) ships with every /verse input surface proven on iPhone.
- The install receipts bind to R, and the release checks are the exact build plus a short smoke test (directive: delta checks only).

## 4. Named follow-ups (not in this release)

- The wider deletion census: about 60 actor-style columns outside the manifest (`server/evidence/set12-wider-census.txt`), for their own deletion-audit track.
- Main post create and the legacy Feed post still answer 500 for an inspector refusal; Q10 does not cover them.
- L13 (android, named serious limitation): there is no stored-image position-only API.

## 5. What the owner is asked

**A one-time written grant for a direct server session** to run P0, then steps 1, 2 and 3 in order (the website only if wanted). The session verifies each step, takes the rollbacks above if any check fails, and records the receipts. "Backend live" is then the owner's confirmation. After it, the server verifies the deployment read-only (`deploy-verified`), and the phones install R.

MAIN UI TOUCHED: the release carries only the approved owner Q5, Q10 and Q12 (21 Oct) changes.
