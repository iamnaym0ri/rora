# PLATFORM-SWEEP: server report (Phase 1)

Role: server (Claude Code, rora-Server). Branch `server/platform-sweep`, base `76f721a63c5261de555501afd6469f12a494b2bb`. That is the live API: `/health` `deployedSha` read at 22:54Z and 23:26Z on 28 Oct, equal to the coordinator's named commit.

The register is `findings.json` (Part 2 §4 format; IDs PS-…-001 to 399). It holds 55 findings: 4 P0, 15 P1, 21 P2, 15 P3. Every finding names its proof label: source, live read-only, local scan, portal (read-only views), or disposable DB.

CHILD-SAFETY-L1 (Part 3) has its own report, `child-safety-l1.md`.

## Status by pinboard item

| Item | State | This report |
|---|---|---|
| PS-1.01 security walk | assessed: catalog, secrets, CORS, dependencies, sessions, Node, OAuth state, rate limits, IDOR sample, logging, uploads (GAP 7), portal controls | §3, §6 |
| PS-1.02 D1 deletion and purge | traced (the fix is an owner action) | §1 |
| PS-1.03 D2 inventory and D3 age facts | assessed: L1–L7 and D3 | §2, §6.1 |
| PS-1.04 D4–D7 | assessed (documentation; the restore proof is Phase 3) | §6.4 |
| PS-1.05 portal pass | done: the read-only pass (28 Oct), and the action pass on both SWEEP-SOCIAL test reports (29 Oct: triage, soft-hide, restore, close, audit trail). The appeal step can be filed only by the content owner from the app, so the server did not exercise it | §6.3 |
| PS-1.06 D8 legal code facts | assessed: requirement table, served documents, processor list | §7 |
| PS-U.01–U.03 CHILD-SAFETY-L1 | implemented; the iMac review passed (#1103) on `656d99b1`. Release 1 is assembled as a draft on `server/platform-sweep-r` (`release-proposal-1.md`), waiting only on the portal dist rebuild gate | `child-safety-l1.md` |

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

## 5. Chunk 2 at a glance

Commit: this revision of the report. The chunk covers:
- L6 and D3 (§6.1);
- the rest of §6 A (§6.2);
- the portal pass (§6.3);
- D4–D7 (§6.4);
- D8 (§7).

## 6. Chunk 2

### 6.1 L6 published standards and D3 age facts

**L6** (PS-SAFE-WEB-030), from passive GETs on 28 Oct:
- `rorasocial.com` and `app.rorasocial.com` return one 1,447-byte SPA shell titled "Rora" for every path. The pages render client-side; a no-JS fetch sees the empty shell.
- The web app's `/child-safety` names Rora, the operator (individual, Texas), the contact address `rora-contact@rorasocial.com`, how to report in the app and by email, and the public CyberTipline form. The `/contact`, `/delete-account`, `/privacy` and `/terms` routes exist.
- **There is no community-guidelines URL:** the rules are a section of the Terms. The L2 block message the brief wants needs one.
- `join.rorasocial.com` serves none of these.

**D3** (PS-AGE-API-031):
- `MINIMUM_AGE = 16`, server-checked.
- No store age signal is read (Declared Age Range, Play Age Signals). No consent-revocation notification is handled, and no significant-change notification exists.
- Texas SB 2420, Utah and Louisiana apply to the US launch.

### 6.2 §6 A (server), remainder

| Area | Result | Finding |
|---|---|---|
| OAuth `state` (Google, Discord, Apple) | 32 random bytes, session-bound, single-use, 15-minute expiry, constant-time compare, bound to the initiating account for connect; the Discord denial path consumes state too | pass (source) |
| Sign in with Apple readiness | Coded, enabled only when `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, the private key and `APPLE_CALLBACK_URL` are all set. Which are set: UNKNOWN (owner supplies; Part 2 §10 item 5) | — |
| Auth throttling | login per account and per IP; signup per email and per IP; email verification per token; password change; 2FA; deletion; register per IP; signup eligibility | pass (source) |
| Other rate limits | Reports 10/5 min; invite creation per Verse (internal); Verse and Channel Hub routes per route. **The legacy `POST /upload` has none** | PS-SEC-API-032 |
| IDOR sample | DM thread read is scoped to the viewer (`getThreadForUser(userId, …)`, 404 otherwise); media bytes go through `authorize_owned_media` (viewer, audience, friendship, privacy, blocks, copyright); the Verse read rule is shared | pass (sample, source) |
| Messaging runtime fallback | The JSON-file store needs both non-production `NODE_ENV` and `RORA_ALLOW_MAIN_RUNTIME_FALLBACK=1`, so it can't engage in production | pass (source) |
| A07 session IDs in logs | The logger removes `*sessionid`, token and OAuth-state keys and credential-like text | PS-SEC-API-035 (fixed-unverified, supersedes A07) |
| Logger drops error messages | `serializeError` keeps type, code and frames only; lowercase `code` fields are dropped too | PS-MON-API-034; L1 nit PS-SAFE-API-043 |
| Upload bytes (GAP 7) | Every path is signature-checked; images are re-encoded in an isolated, memory-capped decoder with pixel limits; no SVG; video, PDF and audio are not re-encoded | PS-SEC-API-033 (P3, supersedes GAP 7) |
| Portal controls | password + TOTP; 5 attempts per 15 minutes per IP and per username with lockout; root/admin 8 h (4 h idle), mod 4 h (2 h idle); 5-minute step-up; double-submit CSRF; **IP allowlist unused (0 of 3 root/admin)** | PS-ADMIN-API-039 |

### 6.3 Portal pass (§1.4; PS-1.05)

**What ran:**
- Login read from `~/.config/rora-sweep/portal.env` at use time, with the TOTP generated locally; nothing was printed.
- `csrf` 200, `auth/login` 200 (tier `admin`, not refused from rora-Server), `auth/me` 200.
- Views: `reports` 200, `held-media` 200 (3 items), `safety/cases` 200 (2), `appeals` 200 (0), `audit` 200.
- `auth/logout` 200.
- The audit trail holds this pass's own `login` and `logout` (`evidence/catalog/portal-audit-check-results.json`).

**No action was taken:**
- The **one open report** is a spam report from 6 Oct on a user profile that **isn't** owner-controlled test content (`portal-test-report-results.json`). §1.4 forbids acting on it. It has waited three weeks for triage (PS-MOD-ADMIN-040, owner).
- The held media is released only on your word.

**Action pass, 29 Oct 02:21Z** (`evidence/portal/portal-action-pass.mjs` and its output; read-only preflight and postcheck in `evidence/catalog/portal-pass-*.mjs`). One login, TOTP generated locally, signed out.

| Report | Reporter → subject (owner) | Triage | Reversible action | Reversed | Closed | Audit trail |
|---|---|---|---|---|---|---|
| `7b819c68-2ede-4e19-b566-132a852236f9` | 28 → `main_dm_message:336` (30) | open, spam | soft-hide → `soft_hidden`/`actioned` | restore → `visible`/`clean` | `resolved_no_action` (02:21:37.649Z) | `content_soft_hidden`, `content_restored`, `report_resolved`; moderation events `soft_hidden`, `restored` |
| `6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73` | 30 → `main_dm_message:337` (28) | open, spam | soft-hide → `soft_hidden`/`actioned` | restore → `visible`/`clean` | `resolved_no_action` (02:21:40.448Z) | the same |

- **Scope held.** The preflight confirmed that reporter and subject owner are both in {28, 30}. The only other open report (6 Oct) was not touched, and it is still the only open report.
- **The appeal path** exists only as an owner-filed appeal from the app (`POST /moderation/appeal`). The portal can only uphold or overturn one. No appeal existed for either subject, and the server never acts as a user, so the step was not exercised. Exercising it needs one of the phones to file an appeal on its own DM while that DM is hidden.
- **Residue:** after restore, both state rows keep reason code `spam` while `visible`/`clean`. That is normal restore behaviour; nothing is hidden.
- **The phones may now unsend DMs 336 and 337.**

### 6.4 D4–D7

| Area | Facts | Finding |
|---|---|---|
| D4 backups | `infra/vps/recovery-backup.py`: encrypted (OpenSSL CMS AES-256-GCM) daily recovery points (`rora-recovery.timer` 04:15 UTC) to an approved mounted destination, described as single-host staging; bounded retention. Restore: `restore-database.sh` → `scripts/restoreQuarantine.mjs` | PS-OPS-INFRA-036 (P1, supersedes A08, R-004): off-host copy and a restore to another host are unproven; destination and timer state are UNKNOWN (owner supplies) |
| D5 monitoring | No error tracker or APM; the logger drops messages; email alerts for media cleanup and L1; `/health` and the in-process heartbeat | PS-MON-API-034 |
| D6 deploy | `rel.mjs` is not in the repo or on rora-Server; `main` is 963 / 965 / 763 commits behind the server / android / iOS bases; the Railway source branch is UNKNOWN (owner) | PS-OPS-INFRA-037 |
| D7 runbooks | `docs/runbooks/standby/README.md` still names managed Supabase as production; the child-safety escalation runbook's Play contact entry, reporting channel, response time and backup are open. Hosting fact: the data plane is self-hosted over the tailnet | PS-OPS-DOCS-038 |

## 7. D8: legal code facts

**Served today** (live `GET /rora/main/legal/catalog`): terms `2026-03-12` and privacy `2026-09-05` as current, alongside the r5 drafts. `release.json` intends terms `2026-09-08.r5` and privacy `2026-09-09.r6`, with `activationAllowed` false (PS-LEGAL-API-042). Neither discloses the CHILD-SAFETY-L1 checks; the drafts are in `child-safety-l1-disclosures.md`.

**Processors the code actually calls** (hostnames in source):
- Google: OAuth, Vision, Video Intelligence, FCM;
- Apple: Sign in with Apple, APNs;
- Giphy, Resend (email), Cloudflare (cache purge), LiveKit (calls);
- Project Arachnid (on the branch only);
- the self-hosted embed worker for AI and embeddings. No LLM provider is called.
- Hosting: Railway (API), Vercel (web), the self-hosted data plane.

**The 10 false requirements** (PS-LEGAL-API-041, P0 for the seal):

| Requirement | What's missing | Who supplies | Proposed concrete setting or flow (Phase 3) |
|---|---|---|---|
| `contact_and_market_scope` | Launch markets and the published contact | Owner (country table, PS-1.16) | Per-country availability in both stores from the §2 exclusion rule; policy text naming the launch markets and `rora-contact@rorasocial.com` |
| `origin_and_cdn` | Cloudflare cache-rule and purge verification (403 with the available tokens) | Owner (Cloudflare token with cache-rule read) | Verify the purge path against the media gateway; record the zone settings |
| `retained_copies` | Copy-review attestations (the same gate as PS-DEL-API-008) | Owner / root | The per-request scripts now, or a root-only portal flow (PS-DEL-API-008) |
| `deployed_scheduling` | The purge executor's credentials, retry and alerts in production | Owner (deploy operator) | Worker alerts routed to email; verified after the first completed purge |
| `provider_configuration` | Hosting plan, region and DPA facts per provider | Owner (§8 console facts) | One provider table in the privacy policy: the processor list above |
| `mailbox_delivery` | Proof of the contact-inbox reply loop | Owner | One recorded round trip from the public contact address |
| `absence_and_removal` | Inbox and register checking, and absence cover; alerts reach only the local journal | Owner | Alerts to email/push; a written cover arrangement |
| `age_and_regions` | Regional scope plus the D3 build items | Owner + server/android/imac | Store age signals (PS-AGE-API-031) and the country exclusions |
| `advance_notice` | Publication date and the in-app and email notice for r5/r6 | Owner | The existing notice flow, at least 30 days before activation |
| `admin_data_handling` | Private intake and audit-writer staging | Owner + server | Activate with the release; verify one intake end to end |

**Data export:** operator-only export is recorded as an owner-accepted P2 for the launch markets (Part 2 §6 D8); a self-service export is the fix.

## 8. Chunk 3: carried IDs, audit coverage, CI gates

### 8.1 Carried IDs (Part 2 §4: "close each one by its old ID")

The sources:
- the 11 Sep recon (`mobile-security-recon-2026-09-11/findings.json`, R-001 to R-036);
- the 12 Sep avoidable-risk audit (`avoidable-risk-repairs-2026-09-12/report.md`, A01 to A10);
- the 13 Sep protected-data closure (`protected-data-2026-09-13/CLOSURE.md`; its open items are owner actions already carried in D1 and D8);
- the VERSE-B6S2 carried SR items (`verse-batch6/stage2/final-report-stage2.md` §6);
- the brief's GAP list and W-6.

| Old ID | Disposition | PS finding |
|---|---|---|
| R-001, A01 (invite-only previews) | repaired after the recon (source), not re-proven live | PS-SEC-API-051 fixed-unverified |
| R-002, A03 (blocks across feeds, chat, DMs) | repaired (`filterContactContent` on every read path) | PS-SEC-API-051 fixed-unverified |
| A06 (linked identity exposure) | linked accounts default to `self` | PS-SEC-API-051 fixed-unverified |
| R-003 (deletion/retention not automatic) | jobs run; deletion stops at the copy review | PS-DEL-API-008 |
| A02 (future-document gate blocked essential jobs) | jobs run in production | PS-OPS-API-053 **verified (live)** |
| R-004, A08 (backups and restore) | encrypted daily points; off-host and restore unproven | PS-OPS-INFRA-036 |
| R-006, R-008, R-028 | not re-verified | PS-SEC-API-050 |
| R-009, A10, GAP 7 (upload validation, EXIF) | every path checked; images re-encoded (EXIF dropped) | PS-SEC-API-033 |
| R-010 (rate-limit gaps) | one gap left: legacy `POST /upload` | PS-SEC-API-032 |
| R-011 (Railway origin bypass) | not re-checked; domain UNKNOWN | PS-SEC-INFRA-047 |
| R-012 (embed worker debug endpoints) | **still open** | PS-SEC-INFRA-045 |
| R-013 (CI scanner placeholders) | 32 placeholder matches still in the tree; the scan scope gap matters more | PS-SEC-CI-021 |
| R-014, A05 (policy vs behaviour) | the served documents still differ | PS-LEGAL-API-042 |
| R-015 (no objectionable-content filter) | L2 in part | PS-SAFE-API-011 |
| R-017 (Play child-safety standards) | `/child-safety` exists; no guidelines URL | PS-SAFE-WEB-030 |
| R-019 (DMCA agent) | unverified | PS-LEGAL-API-049 |
| R-025 (heartbeat stale) | **live again** | PS-MON-INFRA-052 **verified (live)** |
| R-026 (sessions unbounded) | still open | PS-SEC-API-046 |
| R-027 (production env copies) | rora-Server holds one too | PS-OPS-INFRA-048 |
| R-029, A09 (moderation pipelines unexercised) | one real report waiting; the portal action pass is pending | PS-MOD-ADMIN-040 |
| R-034 ("IP-allowlisted" positive) | regressed: 0 of 3 allowlists set | PS-ADMIN-API-039 |
| A04 (teens inherit adult defaults) | protective defaults exist; discovery gap | PS-SAFE-API-014 |
| A07 | logger strips session IDs | PS-SEC-API-035 fixed-unverified |
| SR-PURGE-COPYREVIEW-01 | carried | PS-DEL-API-008 |
| SR-MODHIST-GRANT-01 | fixed on the branch (migration 02) | PS-SEC-DB-003 |
| W-6 | parking files, due at the seal | PS-SEC-REPO-020 |
| GAP 2, GAP 3 | CI gating and dependency automation | PS-SEC-CI-055 |
| GAP 4 | RLS on `verse_recipe_instances` | PS-SEC-DB-017 |
| GAP 5 | CORS dev origins | PS-SEC-API-015 |
| GAP 6, GAP 10 | session legacy reads; Node versions | PS-SEC-API-023, PS-SEC-INFRA-024 |
| R-030, R-031, R-032 (positives: auth, Verse boundary, media gateway) | re-confirmed by the chunk 1 and 2 evidence. They were **never open findings**, so nothing is carried and there is no register row; recorded here as closed positives | — (closed positive) |
| R-033 (positive: no injection sinks, links guarded) | **corrected 29 Oct (android cross-check):** still true for HTML sinks. Its "links are guarded" scope no longer holds for Verse resource links (now under PS-SEC-API-056's `supersedes`), and its CSP limitation is superseded by android | PS-SEC-API-056 (server half), android PS-SEC-WEB-402 and PS-SEC-WEB-400 |
| R-035 (positive: dependencies, secrets, transport) | **corrected 29 Oct:** its "npm audit backend 0, frontend 0" no longer holds; secrets and transport scopes stand | PS-SEC-DEP-025 (backend), android PS-SEC-WEB-408 (frontend) |
| R-022 (client-version contract) | the header exists now; there is no minimum-version policy | PS-COMPAT-API-057 (server half), android PS-COMPAT-ANDROID-409 |
| R-007 (auth read count; catalog mismatch → global 503) | carried (it matters for the seal's legal activation order) | PS-OPS-API-058 |
| R-036 (operator image exceptions until 10 Sep 2027) | carried; 8 rows read-only on 29 Oct | PS-MEDIA-API-059 (deferred) |

**Client and native recon items (android/imac territory, for their own registers and the cross-checks):**
- R-005 (Overview covers blocked by response headers);
- R-016 (Sign in with Apple);
- R-018 (Play deletion web path: `/delete-account` exists);
- R-020 (installable web layer and links);
- R-021 (native OAuth with PKCE);
- R-023 (crash reporting);
- R-024 (accessibility);
- CP09-IOS-SEARCH-FOCUS-01, CP09-IOS-LIGHT-ACTION-01;
- the post-R2 CP-UX items.

**Backlog (outside the four workstreams, so by the brief's exclusion not register findings; Part 2 §1):**
- SR-ADMINCONFIG-FROZEN-ECHO-01;
- SR-TEST-WALLCOUNT-01. It is still failing: the "M1 … wall host" test is one of the 7 inherited failures at `76f721a6`.
- SR-ORPHAN-VIS-01;
- CP06-ATTN-REVIEWONLY-01;
- G11, G13–G22 (Stage 2 paths proven by source only).

### 8.2 Audit coverage of privileged actions (portal)

A source scan of `privilegeRouter.js` found 76 mutating routes. 59 audit in the handler; 17 audit in their service or database function, or are read-like previews.

- **Fail-closed (required) audit:** restricted content decisions, held-media decisions (an audit ID is returned), contact lookups.
- **Best-effort audit:** privileged-account management (create, suspend, revoke, reactivate, reset credentials, IP allowlist) and the emergency controls. A failed audit write is logged and the change stands (PS-ADMIN-API-054).

### 8.3 CI gates (GAP 2, GAP 3)

| Workflow job | Runs | Gates |
|---|---|---|
| frontend | `npm ci`, build, lint (rora-frontend) | PRs and pushes to main/master |
| backend-syntax | `check:syntax` | same |
| protected-data | `test:protected-data` | same |
| admin-control-plane | privilege phases 1–4, `test:privilege`, command-panel phase 6, portal build | same |
| public-schema-exposure | schema exposure check | same |
| secret-scan | scanner self-test, regression DB config, HEAD-tree scan | same |

Nothing runs on the `server/*`, `android/*` or `ios/*` branches that releases are built from. No check ties a deployed SHA to a green run, and there is no dependency automation or CodeQL. The proposal, not implemented, is in PS-SEC-CI-055.

### 8.4 Legal bindings

`checkLegalRelease` on the branch reports the 4 inherited issues plus 8 `source_mismatch`, one for each legally bound file that CHILD-SAFETY-L1 changed (PS-LEGAL-API-044). **Update (L1 review round 1):** the 10 bound files L1 now changes are refreshed, and `checkLegalRelease` shows only the 4 inherited issues (PS-LEGAL-API-044 → fixed-unverified; `child-safety-l1.md` §12.7).
- Runtime is unaffected: only the activation, migration and check scripts verify sources.
- The bindings are refreshed in the next L1 revision, before assembly.

## 9. Phase 1 complete: server findings (29 Oct)

**The register:** `findings.json`, **59 findings** (IDs 001–059). Every record follows the Part 2 §4 format, pins its criterion version and labels its proof (source, fixture, disposable DB, installed or live).

| Status | P0 | P1 | P2 | P3 | Total |
|---|---|---|---|---|---|
| open | 4 | 11 | 23 | 10 | 48 |
| fixed-unverified | 0 | 4 | 1 | 3 | 8 |
| verified | 0 | 0 | 0 | 2 | 2 |
| deferred | 0 | 0 | 0 | 1 | 1 |
| **all** | **4** | **15** | **24** | **16** | **59** |

30 findings need an owner decision.

**P0 (must be fixed before the seal; risk acceptance is not available):**
- **PS-DEL-API-008:** account deletion never completes. Requests 3 and 4 are stopped at the copy-review gate, and no account has ever been purged. Owner action per request (§1).
- **PS-SAFE-API-012:** D2-L3 TAKE IT DOWN notice-and-removal does not exist (no form, no 48-hour clock, no copy removal, no record).
- **PS-SAFE-API-013:** D2-L4 CSAM handling exists only in part: NCMEC ESP registration is absent. L1's manual reporter covers known-content matches once live.
- **PS-LEGAL-API-041:** D8: 10 of 14 legal-release requirements are false.

**P1 (15):** 001 (L1 built, fixed-unverified; the release is parked for the final combined release), 002, 003, 005, 006, 010, 011, 014, 018, 020, 025, 031, 036, 037, 042. Details are in the register.

**Added by the android cross-check (29 Oct):**
- 056 (resource link schemes; the server half of android 402);
- 057 (minimum client version; supersedes R-022);
- 058 (supersedes R-007);
- 059 (supersedes R-036, deferred).

**Carried IDs (§8.1).** Every open old ID sits under a finding's `supersedes`: R-, A-, GAP, W-6 and SR- items. The exceptions:
- the recon positives R-030 to R-032, which were never open (closed positives);
- the client and native items, which belong to android's and the iMac's registers;
- two backlog SR items outside the four workstreams (SR-ADMINCONFIG-FROZEN-ECHO-01, SR-TEST-WALLCOUNT-01).

**What Phase 1 covered:**
- the audit (§1–§8);
- CHILD-SAFETY-L1, which passed the iMac review (#1103 on `656d99b1`). Release 1 is assembled on `server/platform-sweep-r` but is not applied (owner decision, 29 Oct: the variables and the L1 go-live come with the final combined release);
- the portal pass (§6.3);
- the cross-check of android (`crosscheck-android-bdf97cd4.md`, #1113), then its delta re-check: **review-pass** on `a8356cc8` (`crosscheck-android-a8356cc8.md`). It adds android's PS-UX-ANDROID-422 (P2, a dark DM timestamp at 3.985:1), and no ID is contested.

### 9.1 The server's SWEEP-SOCIAL ledger: reversed, with proof

The server performs no phone or account social actions. Its ledger is the portal pass (`social-ledger.md`). Read-only proof, 29 Oct (`evidence/catalog/ledger-reversal-proof.mjs` and its results; BEGIN TRANSACTION READ ONLY; the sweep account is looked up by a parameter and never printed):

| Ledger item | Reversal and proof |
|---|---|
| Sweep-agent portal logins (28 Oct read-only pass; 29 Oct action pass) | 2 sessions since 28 Oct, **0 open now**. Audit trail: `login` 2, `logout` 2 |
| Soft-hide of DMs 336 and 337 | Both restored. State now `visible`/`clean`; audit `content_soft_hidden` 2, `content_restored` 2. **0 subjects** left non-visible by the sweep account |
| The two test reports `7b819c68…` and `6d6a1ae2…` | Closed `resolved_no_action` (the intended end state); audit `report_resolved` 2 |
| Other reports | Untouched. The only open report is still the 6 Oct one (count 1) |

**Disclosed residue (not reversible through any product path, and with no visibility effect):**
- the two state rows keep reason code `spam`;
- the audit and moderation-event history is append-only by design.

The phones have since unsent the DMs: 336 by android, with the proof in android `final-findings.md`; 337 is the iMac's.

## 10. Next

1. Phase 2: owner triage of the merged register (the coordinator).
2. Phase 3 fixes join `server/platform-sweep-r`. The release proposal lists every build that `check_go` refuses (the `priv-portal-dist` rebuild with `npm ci`) as an owner-direct-session step.
