# PLATFORM-SWEEP: server report (Phase 1)

Role: server (Claude Code, rora-Server). Branch `server/platform-sweep`, base `76f721a63c5261de555501afd6469f12a494b2bb`. That is the live API: `/health` `deployedSha` read at 22:54Z and 23:26Z on 28 Oct, equal to the coordinator's named commit.

The register is `findings.json` (Part 2 §4 format; IDs PS-…-001 to 399). It holds 27 findings: 3 P0, 11 P1, 8 P2, 5 P3. Every finding names its proof label: source, live read-only, local scan, or disposable DB.

CHILD-SAFETY-L1 (Part 3) has its own report, `child-safety-l1.md`.

## Status by pinboard item

| Item | State | This report |
|---|---|---|
| PS-1.01 security walk | in progress: catalog, secrets, CORS, dependencies, session and Node facts are done. The ASVS walk of auth/OAuth/IDOR/rate limits/logging, the upload magic-byte table and the portal security controls are next | §3 |
| PS-1.02 D1 deletion and purge | **traced** (assessment complete; the fix is an owner action) | §1 |
| PS-1.03 D2 inventory and D3 age facts | in progress: L1, L2, L3, L4, L5 and L7 assessed; L6 published URLs and D3 store signals are next | §2 |
| PS-1.04 D4–D7 | not started (D7 hosting partly: the data plane is reached over the tailnet; the old managed project's API host is gone) | §3.5 |
| PS-1.05 portal pass | not started (`portal.env` not read yet) | — |
| PS-1.06 D8 legal code facts | not started | — |
| PS-U.01–U.03 CHILD-SAFETY-L1 | in progress (chunk 1) | `child-safety-l1.md` |

## 1. D1: account deletion and purge (PS-DEL-API-008, P0; PS-DEL-API-009)

**Requests 3 and 4** (ids and states only):

| Request | Status | Requested | Due (`purge_after`) | Attempts | Last error |
|---|---|---|---|---|---|
| 3 | `purging` | 23 Sep | 23 Oct | 233 | `copy_review_required` |
| 4 | `purging` | 23 Sep | 23 Oct | 233 | `copy_review_required` |

- In `account_cleanup_steps`, only `retained_copies` has run (failed, 233 attempts). `database`, `derived_data`, `media` and `sessions` are still `pending` from 23 Sep.
- No account has ever been purged: 0 `purged` requests, 0 erasure ledger rows.

**Why every claim stops** (source at `76f721a6`):
- `runDeletionSweep` → `purgeAccount` claims the request (30-minute lease) → `runCleanupPrerequisites`.
- That function requires an `account_copy_reviews` row (`inventory_complete`, `copy_actions_complete`, a future `next_review_at`) before anything else.
- **There are 0 such rows, and 0 open `privacy_request` legal tasks**, which are what the supported writer needs. The writer is `scripts/recordAccountCopyReview.mjs`: a root actor holding an open `privacy_request` task created with `scripts/legalAdminRecords.mjs`.
- Nothing in code is broken here. The gate is a deliberate named-person attestation that nobody has made.

**Next gates (not yet reached, unverified):**
1. `assert_admin_erasure_ready_v1`, the staff-record review over `admin_privacy_candidates_internal_v` / `admin_record_controls`.
2. Apple token revocation.
3. `purge_account_database_v2`. Its manifest guard **would pass**: 48 live FKs to `rora`, 0 unclassified against the branch manifest (`d1-purge-results.json` `manifestGuard`).
4. The legal-hold gate added by CHILD-SAFETY-L1 sits before the copy review once released, and holds only accounts with known-content evidence.

**`/health` `essential.account_deletion`.** At 23:26Z it read `ok` (30 runs, 26 succeeded). Each claim that stops at the gate makes the job record `essential_cleanup_pending` → failed. While both leases are held the sweep "skips 2" and succeeds. So the field alternates; it is not a separate fault.

**Store impact.** Apple 5.1.1(v) and Play require deletion that actually completes. Until a person records the reviews (or Phase 3 gives root a portal flow for them), every deletion stalls here. **Owner decision:** run the two operator scripts per request under a granted session, or build the portal flow in Phase 3.

## 2. D2: child safety and harmful content (assessment only)

| Layer | Exists today (live `76f721a6`) | Gap | Finding |
|---|---|---|---|
| L1 nudity classifier | Vision SafeSearch, asynchronous via `moderation_media_jobs` and the embed worker; `mediaScanning` on in live policy 1.1.0; DMs and slots admitted under a database hold (`media_admissions`: 31 released, 3 awaiting review) | Not synchronous; held media is visible to moderators through the audited byte route; the enqueue failure is swallowed | PS-SAFE-API-010, PS-SAFE-API-002 |
| L2 text filter | Live policy holds content matching 15 baseline terms (traced to the published terms), before publication; `autoRemovePatterns` 0 | Per-surface coverage unverified; no severity tiers | PS-SAFE-API-011 (supersedes R-015) |
| L3 TAKE IT DOWN | Ordinary reports and blocks only (live: 1 report, reason `spam`) | No form, no 48-hour clock, no hash copy removal, no request record | PS-SAFE-API-012 (P0) |
| L4 CSAM handling | Cases (2, both `closed_no_escalation`), report-time preservation for posts and comments (0 rows), the manual NCMEC record, byte-removal refusal for preserved objects | NCMEC ESP registration (owner); account-level hold and upload evidence arrive with CHILD-SAFETY-L1 (unreleased) | PS-SAFE-API-013 (P0) |
| L5 hash matching | Built on the branch (CHILD-SAFETY-L1), not live | Release and owner prerequisites | PS-SAFE-API-001 |
| L6 published standards | Not yet checked | Next chunk: passive check of `/child-safety`, guidelines and contact URLs | — |
| L7 minor defaults | Under-18 and unknown-age accounts get friends-only profile and DMs and no personalization at settings creation. Live: 1 account in band 16–17, 31 with no stored band | Discovery doesn't exclude minors from adults; defaults are not enforced | PS-SAFE-API-014 |

**Moderators and blocked media:** bytes are withheld at every tier only for the restricted child-safety codes. Other held media (a nudity hold) is shown to moderators through the audited route (`subjectMediaReviewService.js`).

**Deletion and legal hold:** preserved objects are refused by `begin_media_storage_removal_v1`. The CHILD-SAFETY-L1 branch adds the account-level hold to the purge.

**D3 facts:**
- `MINIMUM_AGE = 16`, checked by the server (`shared/auth/birthdayPolicy.js`); `under_16` accounts are held at eligibility.
- No store age-signal intake (Declared Age Range, Play Age Signals) exists. That is a build item.

## 3. §6 A: security (server), first part

### 3.1 Catalog (read-only, §1.3)

Compared with the 11 Sep baseline:
- **Anon table write grants:** 336 grants across 84 tables (was 252 across 84). Authenticated: 348 across 89.
- **Anon EXECUTE:** 188 of 520 public functions (was 194 of 271). PUBLIC-executable: 183 (the brief's baseline was 187).
- **RLS** is on for every public table except `platform_audience_daily`, where anon has no privilege.
- **`verse_recipe_instances`** has RLS on with 2 policies, which closes GAP 4 (PS-SEC-DB-017).

**Anon or PUBLIC policies.** 27 policies apply. The "Service role full access" ones key on `auth.role()`; the rest key on `get_app_user_id()` and membership. With no JWT claims, anon gets no rows.

**The exposure that remains** (PS-SEC-DB-016): 6 SECURITY DEFINER membership helpers that anon can execute, 5 of which take arbitrary IDs.
- From rora-Server the data plane resolves to a tailnet address, and clients never use supabase-js.
- Whether its HTTP port is reachable from the internet: UNKNOWN (owner supplies the VPS firewall fact).

**Moderation history** is mutable by the API roles: PS-SEC-DB-003, fixed on the branch by L1 migration 02. PS-SEC-DB-004 is open.

### 3.2 Secrets (by name and history; `docs/parking*` never opened)

- **Parking files** (names and history only):
  - `docs/parking2.md`: 29 commits since 4 May, in 83/83 remote branch tips, including `origin/main`;
  - `docs/parking2.html`: 4 commits since 14 Aug, 82/83 tips;
  - also `parking.md` (10 commits), `docs/parking3.md` (54) and the root `parking3.md` (3).

  This is PS-SEC-REPO-020, carrying W-6; it is due at the seal by A7.
- **Tracked tree** (redacting scan with the repository's own rules, 36,830 files minus parking*): 32 database-URL matches, all placeholder passwords on loopback, docker, template or test hosts. No live credential.
- **History** (2,431 commits): 27 distinct values flagged.
  - **A real browser profile** was committed on 21 Mar (`e37ede79`, deleted 5 Apr): `Login Data`, `Network` (cookies), `History`, a signed-in Google account. It is in every branch's history (PS-SEC-REPO-018, P1). The "API key" hits inside it are extension bundles and filter lists, not Rora keys.
  - **A managed-Supabase database URL with a real password** was committed on 5 Apr and later removed. It is not today's password, and the managed API host no longer resolves; whether the project is deleted: UNKNOWN, owner supplies (PS-SEC-REPO-019).
- **CI:** the secret scan runs only on pull requests and pushes to `main`/`master`, over the HEAD tree only (PS-SEC-CI-021, with the GAP 2/3 proposal).
- **`test-codes.csv`:** 2 plaintext backer codes. Both exist in production and are redeemed (PS-SEC-API-022).

### 3.3 CORS and headers (passive)

- **CORS:** `http://localhost:5173` and `http://100.70.158.44:5173` receive credentialed CORS from the production API, and cookies are `SameSite=None` (PS-SEC-API-015, GAP 5). An unknown origin and `null` get nothing.
- **Headers:** HSTS (preload), CSP, nosniff, `X-Frame-Options SAMEORIGIN`, `Referrer-Policy no-referrer`, COOP/CORP same-origin. Server: cloudflare.

### 3.4 Sessions, Node, dependencies

| Area | Fact | Finding |
|---|---|---|
| Sessions | `RORA_SESSION_LEGACY_READS` defaults to true, but there are 0 legacy plaintext sessions (7 sealed) | PS-SEC-API-023, GAP 6 |
| Node | engines 22.x and CI 22, but `.nvmrc` 24.11.1; the Railway runtime is unconfirmed | PS-SEC-INFRA-024, GAP 10 |
| Backend dependencies | `npm audit --omit=dev`: 1 critical, 6 high, all fixable without a major version | PS-SEC-DEP-025, P1 |
| Portal dependencies | react-router high advisories | PS-SEC-DEP-026 |
| `embed-worker` | requirements unpinned; pip-audit not run | PS-SEC-DEP-027 |
| Frontend (android's territory, for its own audit) | axios 1.19 and follow-redirects high advisories | — |

### 3.5 Hosting fact (D7, partial)

- The backend's data plane is self-hosted and reached over the tailnet: `SUPABASE_URL` resolves to a CGNAT/tailnet address from rora-Server, on port 8000.
- The old managed project (`tsghhaohnxlbdsrawsbc`) API host does not resolve.
- `mediaArch/mediaReference.js` still trusts that origin for URL resolution, which is harmless while it doesn't resolve.

## 4. Production reads made (read-only, §1.3)

Every query sits in the script beside its results, under `evidence/catalog/`:
- `l1-catalog.mjs`, `l1-storage-catalog.mjs`, `l1-modhist-guard.mjs` (CHILD-SAFETY-L1);
- `d1-purge.mjs`;
- `a-grants-rls.mjs`, `a-anon-policies.mjs`, `a-test-codes.mjs`, `a-session-text.mjs`.

Each ran in one `BEGIN … READ ONLY` transaction checked with `transaction_read_only=on` and rolled back.
- Outputs are names, statuses, IDs of deletion requests (as the brief asks) and counts.
- The test codes were hashed in memory and compared by hash.
- Passive HTTP: `/health` and the CORS responses (`evidence/cors-passive-localhost.txt`, `evidence/health-2026-10-28T2326Z.json`).
- No scanner, fuzzer or brute force touched production.

## 5. Next chunk (P0 risk first)

1. L6 published URLs and D3 store signals.
2. The ASVS walk: OAuth `state`, Apple sign-in readiness, IDOR sampling (Verse, DM, media), zod and rate-limit coverage (auth, report, upload, invite), A07 session IDs in logs, the logger path that drops error messages.
3. The upload magic-byte table (GAP 7; the L1 inventory is §1 of `child-safety-l1.md`).
4. Admin portal controls and the portal pass (`portal.env`, TOTP).
5. D4–D7.
6. D8 and the 10 false `release.json` requirements.
