# PLATFORM-SWEEP: server report (Phase 1)

Role: server (Claude Code, rora-Server). Branch `server/platform-sweep`, base `76f721a63c5261de555501afd6469f12a494b2bb`. That is the live API: `/health` `deployedSha` read at 22:54Z and 23:26Z on 28 Oct, equal to the coordinator's named commit.

The register is `findings.json` (Part 2 §4 format; IDs PS-…-001 to 399). It holds **60 findings: 5 P0, 13 P1, 26 P2, 16 P3** (totals in §9, revised after the iMac cross-check in §11). Every finding names its proof label: source, live read-only, local scan, fixture, portal, or disposable DB.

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
| L1 nudity classifier | Vision SafeSearch, asynchronous via `moderation_media_jobs` and the embed worker; `mediaScanning` on in live policy 1.1.0. **Every image surface is held before publication** (§11.2): posts by the publication gate, DMs and slots by a database hold (`media_admissions`: 31 released, 3 awaiting review) | Quarantined media is visible to moderators through the audited byte route (owner decision); a swallowed API enqueue strands a held post (no bypass) | PS-SAFE-API-010 (P1), PS-SAFE-API-002 (P2) |
| L2 text filter | 15 baseline terms (traced to the published terms) hold posts and Showcase works before publication; `autoRemovePatterns` 0 | **On DMs, comments, Verse chat and profile bios a hit is published (flagged, visible)**; Verse identity text is refused before saving (§11.2, §11.5); no slurs, no severity tiers | PS-SAFE-API-011 (**P0**; supersedes R-015) |
| L3 TAKE IT DOWN | Ordinary reports and blocks only (live: 1 report, reason `spam`) | No form, no 48-hour clock, no hash copy removal, no request record | PS-SAFE-API-012 (P0) |
| L4 CSAM handling | Cases (2, both `closed_no_escalation`), report-time preservation for posts and comments (0 rows), the manual NCMEC record, byte-removal refusal for preserved objects | NCMEC ESP registration (owner); account-level hold and upload evidence arrive with CHILD-SAFETY-L1 (unreleased) | PS-SAFE-API-013 (P0) |
| L5 hash matching | Built on the branch (CHILD-SAFETY-L1), not live | Release and owner prerequisites | PS-SAFE-API-001 |
| L6 published standards | Checked passively in §6.1 | No community-guidelines URL | PS-SAFE-WEB-030 |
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
- **The phones may now unsend DMs 336 and 337.** (This proves the server's reversal only; the unsend of each DM is that phone's own ledger item, §9.1.)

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
- OpenAI and Anthropic, through their SDKs (`backend-logic/intelligenceArch/adapters/openaiAdapter.mjs`, `anthropicAdapter.mjs`; `openai` and `@anthropic-ai/sdk` in `package.json`) for AI-assisted Verse setup. **Corrected 29 Oct:** an earlier version of this list said no LLM provider is called, because the hostname search missed SDK-held endpoints. Privacy r6 §p8 names both, so policy and code agree;
- the self-hosted embed worker for embeddings; Spotify (optional connector).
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
- the VERSE-B6S2 carried SR items (`verse-batch6/stage2/server/cp-r2-turn29.md` and `verse-batch6/stage2/server/server-complete-statement.md`; corrected pointer, the earlier `final-report-stage2.md` path does not exist);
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

**The register:** `findings.json`, **60 findings** (IDs 001–060), revised after the iMac cross-check #1127 (§11). Every record follows the Part 2 §4 format, pins its criterion version and labels its proof (source, fixture, disposable DB, installed or live).

| Status | P0 | P1 | P2 | P3 | Total |
|---|---|---|---|---|---|
| open | 5 | 9 | 24 | 10 | 48 |
| fixed-unverified | 0 | 4 | 1 | 3 | 8 |
| verified | 0 | 0 | 0 | 2 | 2 |
| deferred | 0 | 0 | 0 | 1 | 1 |
| accepted-risk | 0 | 0 | 1 | 0 | 1 |
| **all** | **5** | **13** | **26** | **16** | **60** |

Changes in §11: 011 P1 → **P0**; 002 P1 → P2; 060 added (P2, accepted-risk under the brief's D8 direction).

30 findings need an owner decision.

**P0 (must be fixed before the seal; risk acceptance is not available):**
- **PS-DEL-API-008:** account deletion never completes. Requests 3 and 4 are stopped at the copy-review gate, and no account has ever been purged. Owner action per request (§1).
- **PS-SAFE-API-012:** D2-L3 TAKE IT DOWN notice-and-removal does not exist (no form, no 48-hour clock, no copy removal, no record).
- **PS-SAFE-API-013:** D2-L4 CSAM handling exists only in part: NCMEC ESP registration is absent. L1's manual reporter covers known-content matches once live.
- **PS-SAFE-API-011:** D2-L2 text filter: on DMs, comments, Verse chat and profile bios a baseline-term hit is published (flagged, still visible). Only posts and Showcase works are held, and Verse identity text is refused before saving (§11.2, §11.5).
- **PS-LEGAL-API-041:** D8: 10 of 14 legal-release requirements are false.

**P1 (13):** 001 (L1 built, fixed-unverified; the release is parked for the final combined release), 003, 005, 006, 010, 014, 018, 020, 025, 031, 036, 037, 042. Details are in the register.

**Added by the android cross-check (29 Oct):**
- 056 (resource link schemes; the server half of android 402);
- 057 (minimum client version; supersedes R-022);
- 058 (supersedes R-007);
- 059 (supersedes R-036, deferred).

**Added by the iMac cross-check (29 Oct):** 060 (operator-only data export, P2 accepted-risk, §11.3).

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

This table proves the reversal of the **server's** actions only. It does not prove either message was unsent. Android unsent 336 (android `final-findings.md`); DM 337 is the iMac's, and iMac #1125 shows it still present and the iMac's own cleanup open.

## 10. Next

1. Phase 2: owner triage of the merged register (the coordinator).
2. Phase 3 fixes join `server/platform-sweep-r`. The release proposal lists every build that `check_go` refuses (the `priv-portal-dist` rebuild with `npm ci`) as an owner-direct-session step.

## 11. Cross-check revisions (iMac #1127 on `939c6f37`)

The iMac's whole-set cross-check (`imac/crosscheck-server-939c6f37.md` at `d17bf8a2`) asked for three revisions (§3.1 to §3.3) and some cleanup. All of them are below. Nothing here is a product change. The server ledger and the accepted evidence carry.

**Labels:**
- **C** source at `76f721a6`, which equals live and is unchanged on this branch;
- **fixture**: an isolated test (no database, no network). It is not installed-app evidence; this section first labelled it "I", relabelled after #1134;
- **D** a read-only production read (`BEGIN TRANSACTION READ ONLY`, checked, rolled back, counts only).

### 11.1 §6 A and portal coverage (PS-1.01, PS-1.05)

| Row | Disposition | Evidence |
|---|---|---|
| CSRF, ordinary cookie-authenticated API | **pass**, with one aggravation registered | **C:** `csrfDoubleSubmit` is mounted at `server.js:500`, after the session and before every route `attachRoutes` registers. POST, PUT, PATCH and DELETE need the `XSRF-TOKEN` cookie and the `x-csrf-token` header to be equal (timing-safe).<br>**Exemptions:**<ul><li>`/calls/webhook` (provider, own auth);</li><li>the Google and Discord callbacks (GET, plus OAuth `state`);</li><li>the Apple form_post callback, by exact path (`state` plus `nonce`);</li><li>`/rora/main/csrf` (mints the token);</li><li>`/p/` (the portal's own `csrfCheck`, PS-ADMIN-API-039);</li><li>`/waitlist` (public, no session);</li><li>`/verses/internal/` (one bearer-token route, `verseController.js:365`).</li></ul>The routes mounted before it are `/internal/*` (bearer, mounted before the session) and the media routers (GET only).<br>**fixture:** `evidence/a/csrf-boundary.test.mjs` 11/11 (missing, absent or mismatched → 403; PUT, PATCH and DELETE enforced; the Apple exemption is exact-path only; Main and Verse mutations are not exempt). `tests/authOAuthContract.mjs` 88/88.<br>**Aggravation:** `/rora/main/csrf` returns the token to any origin CORS allows, so the two production dev origins can make authenticated mutations. This is added to **PS-SEC-API-015** (P2 stands: it needs a page on the victim's own `localhost:5173` or that Tailscale IP) |
| Input validation beyond the zod count | **pass, representative**: not a per-route proof | **C:** 212 zod parse sites in 101 files (the brief's 135 is an older count). Global `express.json` limit is 2 MB (`server.js:179`).<br>Sampled caps: post text 5,000 (`createContentSchema`), comment 2,000 (`commentMutationSchema`), DM 4,000 (`sendMessageSchema`), username 3–30, appeal statement 2,000.<br>Registered gaps: 056 (resource link scheme) and 032 (legacy `/upload` without a limit) |
| Rate limits, IDOR sample | carried | §6.2 |
| Dependencies | **backend, portal and frontend: done** (025, 026; android 408)<br>**aestheticBuilder: done**<br>**root: done, not a deployed surface**<br>**embed-worker: gap** (027)<br>**landing and waitlist: excluded by the brief**<br>**`docs/**` baseline lockfiles: archived copies, excluded** | `npm audit --omit=dev`, 29 Oct:<ul><li>`aestheticBuilder`, a Railway service per `infra/standby/runtime-failover-manifest.yaml`: 1 moderate (`fast-copy` via `pino-pretty`);</li><li>root: 0.</li></ul>**pip-audit:** `check_go pip-audit-install` → `go=false` ("not in task server-address-crosscheck.allowed_side_effects []"). Its requirements are unpinned anyway, so no audit could name what production runs. Recorded in **PS-SEC-DEP-027** |
| Portal: triage, soft-hide, restore, close, audit trail | **pass, live** | §6.3 (both SWEEP-SOCIAL reports) |
| Portal: user actions (restrict, ban) | **isolated pass; unverified live** | **Not run live:** restricting or banning account 30 or 28 would sign out or restrict a phone the other roles use, and logout and account disruption are outside the fence.<br>**fixture:** `tests/privilegeRouteContracts.test.mjs` 73/73 (a restriction requires a stated reason and blocks at the normal auth boundary; a Main ban waits for session revocation) |
| Portal: appeal | **unverified live** | An appeal is filed only by the content owner from the app. No phone filed one, so the portal's uphold/overturn step had nothing to act on (§6.3). The existing isolated proof `tests/reviewedPostDecisions.pgproof.mjs` (an overturn binds the reviewed snapshot and refuses a stale edit) is cited, **not re-run** this turn: it needs a current-schema clone |

### 11.2 D2: visibility gates per surface, and severity

**Where each surface's image (L1) and text (L2) checks run (C):**

| Surface | Image: Vision (D2-L1) | Text: blocklist (D2-L2) | If the API enqueue fails |
|---|---|---|---|
| Main post (`mainContentService.js:212`, legacy `feedService.js:96`) | publication gate: HELD until a verdict | gate step 2: **held** | stays held, no job |
| Verse post, including Reader works and Atlas entries (`verseService.js:14059`) | the same | **held** | stays held, no job |
| Showcase work (`showcaseRuntimeService.js:1252`) | the same | **held** | stays held, no job |
| Main and Verse DMs, Look Into, Channel Hub | `media_admissions` written HELD; the job comes from a database trigger in the same transaction | write-time decision: **published, flagged only** | not applicable (database job) |
| Comments (Main, Verse, Reader, Showcase) | no media | write-time: **published, flagged only** | — |
| Profile and Verse-persona media and bios, group avatar, anonymous card, board covers | slot admission held (database job) | bios, moderated after the save (`identityService.js:553`, `verseModel.js:655`): **published, flagged only** | not applicable |
| Verse identity text: config name, tagline, description, slug, author description, Showcase/Reader identity; Reader notes; setup-generated names | Verse visuals: slot admission held | `moderateVerseIdentityField` before the save; not clean = blocked (`moderationHooks.js:369-374`): **refused** (fails open on an engine error, :376-379) | not applicable |
| Verse Resources | resource admission; served only while `clean`; on enqueue failure, 503 and it stays pending | — | stays pending |

**Live, read-only (D):** `evidence/catalog/d2-media-gates.mjs` and `d2-text-policy.mjs`.

- **Media jobs:** done 49, skipped 36, failed 0. The skip reasons:
  - `covered_by_admission` 31 (the API-lane duplicate of an admission subject; the admission job scans it);
  - `already_decided` 2;
  - `human_decision_preserved` 1;
  - `source_unavailable` 1;
  - `attachment_obsolete` 1.
- **Holds:** gate-held subjects with media and no job: **0**. All 9 publication-gate blocks are `enforce`/held.
- **Text policy:** the active policy has 15 blocklist entries, all plain strings. Quarantine is 0.9 and flag is 0.6.

**Fixture:** `evidence/d2/text-filter-boundary.test.mjs` and `identity-hook-boundary.test.mjs`, 6/6 (receipt `evidence/d2/d2-fixtures.tap`). They use the baseline policy shape, the real decision code and one benign baseline phrase:
- the publication gate **holds** the phrase;
- the write-time decision gives it 0.7 (the default for a string entry), so it is **flagged and visible**, and `readFilter` shows it;
- the Verse identity hook **refuses** that same flagged decision;
- the profile hook, which runs after the save, leaves it flagged and visible.

**Severity, reconciled:**

| ID | Before → after | Why |
|---|---|---|
| PS-SAFE-API-002 | P1 → **P2** | The swallowed enqueue never publishes unscreened media: posts are already held, and admission subjects get a database job. Its effect is a **stranded hold**: no job, and recovery never re-creates one. None exists live. The residual lever is `RORA_PUBLICATION_GATE=observe`, which publishes held posts (live value UNKNOWN; all live blocks are `enforce`). It is still recorded against D2/Apple 1.2 as Part 3 §4 asks, for the owner's triage |
| PS-SAFE-API-010 | **P1** (unchanged) | Every image surface holds until the classifier verdict, so this is not publication without the filter (not P0). The open part is the brief's "never shown to moderators": quarantined nudity is visible to moderators through the audited route. That is an owner decision. The skipped jobs are explained above |
| PS-SAFE-API-011 | P1 → **P0** | The brief makes D2-L2 a launch P0 (Apple 1.2). The filter stops publication only on posts, Showcase works and Verse identity text (refused before saving). On DMs, comments, Verse chat and profile bios, a hit is published. The term set also has no slurs |

The prior known-content (L1 Arachnid) review is unchanged. None of this reopens it.

### 11.3 D8: policy claims against code facts, and the export row

Intended documents (`release.json`): terms `2026-09-08.r5`, privacy `2026-09-09.r6`. The served ones differ (PS-LEGAL-API-042). The comparison is against the intended text, with code facts at `76f721a6` (C) and live facts from earlier reads (D).

| Claim (privacy r6 / terms r5) | Code or live fact | Result | Register |
|---|---|---|---|
| Birthday checked before signup, 16+ minimum, full date stored, not shown (p2, p13; t2) | `MINIMUM_AGE = 16` server-side (`shared/auth/birthdayPolicy.js`); `under_16` held at eligibility | match | (D3 store signals: PS-AGE-API-031) |
| Technical data collected: IP, device, session, request timing (p3) | Request logging and sessions; sessions sealed (D: 7 sealed, 0 legacy) | match | PS-SEC-API-023 |
| Deletion: a 30-day recovery deadline, then cleanup (p10; t16) | Requests 3 and 4 are overdue since 23 Oct; no purge has ever completed (D) | **mismatch: the policy overpromises today** | PS-DEL-API-008 (P0) |
| Routine privileged-action records kept 30 days; closed rights records 90 days (p10) | The retention registry exists (`scripts/sql/2026-09-08_legal_essential_retention.sql`). The live effect was not re-verified in this turn | source match | PS-OPS-API-053 (essential jobs run) |
| Moderation and legal-evidence copies "need separate handling" (p10) | L1 adds a 1-year legal hold and append-only moderation history (on R, not live) | match once released | PS-SAFE-API-001, PS-SEC-DB-003 |
| AI-assisted setup uses OpenAI; Anthropic integrated (p8) | `intelligenceArch/adapters/openaiAdapter.mjs`, `anthropicAdapter.mjs` | **match** (the earlier §7 processor list was wrong; corrected) | — |
| Aesthetic image naming and trend discovery paused (p8; t14) | `AESTHETIC_IMAGE_NAMING_RELEASED !== true` → null; `discoverEmergentSeeds.js` returns unless `EMERGENT_SAMPLING_RELEASED` | match | — |
| "An enabled image-safety service may assess eligible material" (p8) | Vision SafeSearch on every image surface (D: 49 jobs done). Arachnid on R only | generic match; **Google Vision and Arachnid not named**, as the L1 brief §8 requires | drafts in `child-safety-l1-disclosures.md`; PS-LEGAL-API-041 `provider_configuration` |
| Processors by category: CDN, sign-in, calling, GIF, Spotify (p8) | Cloudflare, Google/Apple, LiveKit, Giphy, Spotify, Resend (email), FCM/APNs | categories match; named list missing | PS-LEGAL-API-041 `provider_configuration` |
| Restricted media not offered for shared CDN caching (p8) | Cloudflare cache-rule verification blocked (403 with the available tokens) | unverified | PS-LEGAL-API-041 `origin_and_cdn` |
| TAKE IT DOWN: 48-hour removal and known-copy removal through Contact (t13) | No form, no clock, no copy removal, no record | **mismatch** | PS-SAFE-API-012 (P0) |
| Reporting tools and Contact; the operator handles the inbox (t11) | Report flow live (§6.3); mailbox round trip unproven | partial | PS-LEGAL-API-041 `mailbox_delivery` |
| Rights requests by email; "an in-product export is a convenience" (p11) | No self-service export; requests go through `shared/legalCaseWorkflow.js` (intake, deadline, closure) | match as written; the export limitation is registered | **PS-LEGAL-API-060** (new, P2, accepted-risk) |
| No sale, no targeted advertising (p8) | No ad or analytics SDK in the API. The client AAB has no Analytics/AdID markers (android `play-readiness.md`) | match | — |

**Store-form mapping:**
- android's Data safety draft: `android/play-readiness.md` §"Data safety form draft" at `a8356cc8`. It asks the server for processors, retention, logging and exports; the table above supplies them.
- The iMac's App Privacy notes: `imac/store-drafts.md` and `imac/privacy-storage-audit.md` at `d17bf8a2`.
- The submitted answers are **at seal (owner registers)**.

**PS-LEGAL-API-060 (new):** operator-only data export. P2, `accepted-risk`, under the brief's own direction (Part 2 §6 D8: "Record it as an owner-accepted P2"); no other approval is claimed. The remedy is a self-service export.

### 11.4 Cleanup

- The opening paragraph and §9 now state 60 findings.
- The D2 table's L6 row points to §6.1, and the "next chunk" fixes in 010, 011 and 024 are replaced.
- §6.3 and §9.1 no longer imply that both phones unsent their DMs: 337 is the iMac's open item (#1125).
- The §8.1 Stage 2 pointer is corrected.

**Production reads made this turn (D):**
- `d2-media-gates.mjs`: jobs by status and subject type; skip reasons by subject type; failed count; post gate blocks by mode; posts with media since 26 Sep; posts since 23 Sep; subject-state gate blocks by hold and mode; gate-held subjects with media, with and without a job;
- `d2-text-policy.mjs`: the active policy's blocklist element types and thresholds; decision × visibility counts.

Both ran in one READ ONLY transaction each, with results beside the scripts. Counts and system codes only.

### 11.5 Correction after the iMac delta re-check (#1134 on `144e9fe3`)

The iMac accepted every §11 revision except one description in PS-SAFE-API-011. The first version said Verse identity text was published like bios. It is not.
- `moderateVerseIdentityField` (`moderationHooks.js:329-378`) runs **before** the save. It sets `blocked` when the decision is not clean (:369-374), so a flagged hit is refused.
- Its callers refuse before writing: the Verse config fields (`verseService.js:5698-5718`; route :18836-18869), Reader notes (`readerRuntimeService.js:934-949`) and setup-generated names (`translationRoutes.js:487-501`).
- Main and Verse-persona **bios** are moderated **after** the save (`identityService.js:553`, `verseModel.js:655`), and a flagged result stays visible.

011's title, evidence, §2, §9 and §11.2 now separate the two paths. **P0 stands**, on DMs, comments, Verse chat and bios. One residual is noted in 011's evidence: an engine error inside the identity hook returns `blocked: false` (:376-379), so that path fails open on error.

The fixture `evidence/d2/identity-hook-boundary.test.mjs` proves the contrast with the real decision code (3/3; 6/6 together with the earlier text fixture, `d2-fixtures.tap`). The isolated-test label in §11 is now **fixture**, as the iMac asked, so it isn't read as installed-app evidence.

Register counts are unchanged: 60 findings, 5 P0 / 13 P1 / 26 P2 / 16 P3.


## Release 2.2.4 reconciliation (3 November 2026)

See `release-receipt-2-2-4.md` for exactR77f4db665, phone hashes/preservation,
new read-only aggregate evidence and the release-findings disposition.
732/740 scoped installed paths pass on both phones; server070 is verified live
(4 total/4 complete/0 open). Existing067/069 P3 records are formalized in
findings.json; other role IDs remain in their own registers, with proposed
reconciliation states in the receipt. 731 cold direct-focus and carried
071/734/735/736/737 proof gaps are not silently closed by ordinary author flows.
No new product failure or code change is claimed. The prior blocked deploy
checkpoint was superseded by coordinator decision and deploy-verified#1844.


## Release 2.2.5 early contracts (3 November 2026)

The owner lifted the walkthrough hold. `release-2-2-5-contracts.md` and
`contracts/walkthrough-225-contract.json` version walkthrough-2026-11-03.1
freeze the first client-facing package shapes. 43 synthetic examples and
12/12 pure baseline-schema/contract probes are recorded in
`evidence/release-2-2-5-contracts/`. This is a server-work contract checkpoint,
not an implemented fix, independent review, installation or live verification.
W-10/W-15 implementation comes next. Register states and prior evidence carry.
No runtime/client/native/legal bytes, SQL, production or social actions changed.

## Release 2.2.5 media checkpoint (3 November 2026)

W-15 / PS-FUNC-API-074: server projection fixed-unverified; configured predefined
GIF and hero now reach the Overview descriptor without borrowing template art
for self-Verses or falling back to backgrounds. W-10 / PS-FUNC-API-073 remains
open: null-dimension validation corrected and configured-provider ID imports
verified; L1-only delivery, Hub and comment routes still pending.

Source/fixture evidence:144 Vitest tests,23 node tests,54 membership checks;
all357 legal bindings match after four mechanical refreshes. No live/installed
claim. Full report: `release-2-2-5-media.md`; next work in `context.md`.


## Release 2.2.5 provider provenance checkpoint (3 November 2026)

W-10 / PS-FUNC-API-073 remains open/partially implemented. Verified provider
imports now bind their original bytes, stored stage, owner and actual L1 matcher
clearance in a service-only record. Ordinary admission/L2 and holds remain;
immediate delivery and Hub/comment routes are the next chunk. Migration31 and
its data-preserving rollback passed14 disposable PostgreSQL checks, including
the runtime identity, concurrency and a nonempty rollback. Live catalog reads
used the audit role in a read-only transaction; nothing was applied live.

143 Vitest and28 node tests pass; two own backend bindings refreshed. W-15 and
prior iOS review evidence carry. No phone/production behavior claim. Full report
and grant entry: `release-2-2-5-provider-gif.md`; resume in `context.md`.

## 2.2.5 W-10 database delivery checkpoint (3 November)

PS-FUNC-API-073 stays OPEN/partial. Migration32 implements provider-only Main/Look
Into DM release through the existing transaction and durable outbox, with ordinary
media and policy boundaries intact.22 disposable PostgreSQL checks and5 offline
worker checks pass. Fresh API returned-row projection, mixed media, Hub/comments
remain pending; no installed/live claim. See release-2-2-5-gif-delivery.md and its
evidence folder for sensitivity, exact hashes, read-only catalog and rollback proof.
MAIN UI TOUCHED:none; social ledger delta0; skills:none.


## 2.2.5 W-10 fresh response checkpoint (3 November)

PS-FUNC-API-073 stays OPEN/partial. Fresh Main send/forward and legacy Look Into
responses now correlate a released admission and read the authorized current
message, preserving moderation redactions and sealed text. Postcommit read or
authority failures remain unknown, with no cleanup/resend. Existing outbox wakes
carry recipient effects; staged receipts retain committed/refreshThread replay.
204 focused Vitest and37 node checks pass; no SQL change or live/installed proof.
Remaining W-10: mixed-provider isolation, Hub/comments and combined-release proof.
Full report: release-2-2-5-gif-responses.md; resume in context.md.
MAIN UI TOUCHED:none; social delta0; skills:none.

## 2.2.5 W-10 mixed-provider checkpoint (4 November UTC)

PS-FUNC-API-073 stays OPEN/partial. Migration33 and the worker exempt only
canonical database-proven provider objects inside mixed Main/Look Into DMs.
Ordinary media retains assessment; expiry at apply/release leaves retryable work.
15 disposable PostgreSQL checks,10 new worker checks within7 passing CI proof
files and5 released-job controls pass. Migration33 is preapproved, applied only
on disposable DB, with sensitive authority/grant order and lock-first rollback
recorded. One worker legal binding refreshed; no client/native/UI change.
Next: Hub/comments, then remaining package. No live/installed claim.
Report: release-2-2-5-gif-mixed.md; resume in context.md.
MAIN UI TOUCHED:none; social delta0; skills:none.


## 2.2.5 W-10 Hub provider staging checkpoint (4 November UTC)

PS-FUNC-API-073 remains OPEN/partial. The JSON provider stage route reads current
receipts before provider access, binds private provenance and L1 to canonical
Hub stages, and retains existing private storage/retry/receipt behavior.
Migration34 is additive and preapproved, applied only on disposable Postgres.
21 Vitest,15 ordinary lifecycle and16 database checks pass, including runtime
identity, raw-stage isolation, actual authority/writers, concurrency and nonempty
lock-first rollback/reapply. Four own legal bindings refreshed. Hub send consumer
and comments remain; client gate stays false. No live/installed claim.
Full report/grant entry: release-2-2-5-hub-gif-stage.md. Resume: context.md.
MAIN UI TOUCHED:none; social delta0; skills:none.


## 2.2.5 W-10 Hub provider-only delivery checkpoint (4 November UTC)

PS-FUNC-API-073 remains OPEN/partial. Migration35 releases only complete,
canonical provider-only Hub sends after all attachment bindings/stage commits.
Existing release/outbox and receipt-first recovery retained; API nudges the same
drainer.18 PostgreSQL,26 Vitest,14 reliable-service and6 worker checks pass;
ordinary/mixed, human/restricted, concurrent replay, atomic failure and lock-first
nonempty rollback covered. SQL applied only on disposable DB. Mixed Hub provider
isolation and comments still pending; client gate false. No bound source changed,
357 bindings valid. No live/installed claim or Main UI/social action.
Report/grant entry: release-2-2-5-hub-gif-delivery.md. Resume: context.md.
MAIN UI TOUCHED:none; social delta0; skills:none.


## 2.2.5 W-10 scope and public wording checkpoint (4 November UTC)

Coordinator PASS on ea4014ff carries. Its newer scope decision withdraws the
five comment GIF routes and defers mixed Hub isolation beyond2.2.5.073/W-10 is
proposed FIXED-UNVERIFIED for server scope;075 is a separate DEFERRED P3 for
mixed Hub messages retaining ordinary assessment for every attachment.
Two scoped catalog notices qualify the broad nudity-screening claim, preserving
published documents, hashes, acceptance and the2December date. Android's exact
UpcomingPolicy summary correction is requested, not applied by the server.
9 actual-reader/immutability checks,5 notice tests,6 reader regressions and
12 contract probes/44 examples PASS.357 bindings unchanged/valid;activation=false.
No new backend/worker/migration, build or production action. No installed/live
claim. Next W-04, then package order; not comments/mixed isolation.
Report: release-2-2-5-gif-wording.md. Resume: context.md. MAIN UI TOUCHED:none;
SWEEP-SOCIAL delta0;skills:none. Client copy adoption/review/release proof pending.


## 2.2.5 W-04 counts checkpoint — server-fix-continue

PS-FUNC-API-076/W-04 OPEN/partial. GET /rora/main/content/counts now accepts
1–50 canonical unique IDs with authentication/rate limiting/no-store. Existing
Main/Verse authority before/after the aggregate; unreadable references uniformly
null; read failure503, never fabricated zero. Migration36 counts current like
and top-level comment rows with privacy/moderation/lifecycle exclusions. Shares
remain the persisted total (external shares have no per-event rows), clarified
in walkthrough-2026-11-04.3. Actor mutation-response additions remain next.
38 focused Vitest checks,16 disposable PG17 checks and12 contract probes pass.
READ ONLY catalog capture under rora_audit_ro; new helper absent live. Migration
applied only disposable, runtime service_role proven, data-retaining ACL rollback
and reapply proven. Two own legal bindings refreshed; activation staysfalse.
Full report release-2-2-5-counts.md and evidence/release-2-2-5-counts/. No Main UI,
phone/social, production write, deploy, env change or email. Source/fixture only.


## 2.2.5 W-04 committed action counts — server-fix-continue

PS-FUNC-API-076/W-04 server scope FIXED-UNVERIFIED. Successful/replayed post
like/comment handlers and receipt recovery return fresh authorized counts.
Counts/cache read failure cannot turn a committed action into a retryable error;
counts:null/countsUnavailable:true, legacy like-count aliases null. Main/V2,
legacy Verse and Reader/Showcase paths covered, safe persona/receipt fields kept.
walkthrough-2026-11-04.4 specifies null handling and quiet client refresh.
223 focused Vitest tests (38 new),10 participation gates,12 contract probes/47 examples pass. Migration36
and previous PG/catalog evidence carry unchanged; no new SQL or production read.
Three own bindings refreshed,357 valid, activationfalse. Client integration and
review/release/live/installed proof pending. No Main UI/social delta or production
action. Report release-2-2-5-count-outcomes.md; evidence same-name folder; resume
context.md. Next W-05, then package order; calls/E2EE OFF last. Skills:none.

## 2.2.5 W-05 public crawler cards — server-fix-continue

PS-SEC-API-077/W-05 server scope FIXED-UNVERIFIED. Public/released/live preview
authority, identical generic refusal/failure cards, no parent-Verse fallback,
no item image caches or raw-media fallback, approved Main reread, no crawler
share-count writes. JSON errors/catalog and human navigation retained; unproven
legacy board/tracker crawler models use brand cards.122/122 Vitest (30 new),
12/12 contract probes/47 examples; source and isolated IO only. No migration,
production read/write, deployment or phone action.357 bindings unchanged/valid;
activationfalse. Independent review/combined release/live proof remain.
Full report: release-2-2-5-share-cards.md; evidence directory of same name.
Next W-06 then W-09/22/24/26 and remaining package order.

## 2.2.5 W-06 delivery / W-07 cold entry — server-fix-continue

PS-FUNC-WEB-078/W-06 OPEN/partially prepared: exact dev/upload/legacy association
payload and iOS identity/path attestation; bare/app200 JSON live, www307 live;
website edit belongs to Android and hosting correction to combined owner grant.
Cause of hosting redirect UNKNOWN; no setting changed. PS-FUNC-API-079/W-07
FIXED-UNVERIFIED: identity.recipeKey from active canonical instance after existing
gates; absent/unknown/failure null; predefined omission and name/font preserved.
39 isolated resolver/access tests (15 new),4 existing header tests,5 association
checks,12 package contract probes/47 examples PASS. walkthrough-2026-11-04.5
adds cold-entry contract and association attestations; other shapes unchanged.
1 own binding refreshed,357 valid,activationfalse. No Main UI/social delta,
production write/build/deploy/env/install/email. Six passive association GETs
only. Report release-2-2-5-links.md; evidence same-name folder; context.md.
Next server W-09, then package order. Website/hosting/review/parity outstanding.


## 2.2.5 W-09 unread count failures / DM correction — server-fix-continue

PS-FUNC-API-080/W-09 OPEN, partially implemented, not release-ready. Independent
rail availability and measuredAt; strict Main scalar/DM per-thread counters;
remove own-latest/cached-tail unread suppression and capped content fallbacks;
exclude purged/deactivated seats and propagate row dependency errors. Legacy
numeric zero with available=false is not a fresh zero. walkthrough-2026-11-04.6
records failure semantics and remaining work; other sections unchanged.
61 isolated Vitest cases (53 new),13 Overview polling contracts,12 package
probes/48 desired examples pass. No SQL/production/installed proof. Native recipe
aggregate/target authority, discovery ceilings, ten-target parity and discussion
read markers remain required next, before W-22. Two own bindings refreshed,
357 valid,activationfalse. No client fold, UI/social delta or production action.
Full report: release-2-2-5-unread.md; evidence directory same basename; context.md.


## 2.2.5 W-09 shared DM target discovery — server-fix-continue

PS-FUNC-API-080 remains OPEN/partial. Rows and DM aggregate now share owned
active/unpurged seats, nonterminal Verse/medium and thread-type discovery.
Exact-count paging500 and ID batches100 detect truncation; collection budget
10000 refuses partial results. Complete DM targets[]/threads[] remove the ten
item cutoff. Aggregate avoids preview/profile/body hydration.57 focused Vitest
cases (16 new),12 package probes/49 desired examples pass;1001-seat/thread and
cross-batch budget proofs use isolated IO. No SQL/live/installed claim.
walkthrough-2026-11-04.7; other package sections unchanged.1 own binding refreshed,
357 valid,activationfalse. Native counts/read markers, aggregate integration and
SQL runtime policy verification remain next before W-22. No production or social
action. Report release-2-2-5-unread-targets.md; evidence same-name folder; context.md.


## Release 2.2.5 W-09 bounded server completion — 4 November 2026

PS-FUNC-API-080 / W09 proposed fixed-unverified; PS-FUNC-API-081 deferredP3 under
the coordinator scope bound. Existing authorized Hub target counts now join DM
counts in the total, with shared strict row summation and existing failure flags.
76/76 isolated Vitest (13new),12/12 probes/51 desired examples. Mixed fixture
rows14 vs prior aggregate6 now14. No new discovery, read-marker system, SQL or
migration. No live/installed/owner acceptance claim. Expanded unread coverage
is deferred; next W22. Full report: release-2-2-5-unread-finish.md and its evidence
folder. MAIN UI TOUCHED:none; socialdelta0; skills:none; no production action.


## Release2.2.5 W22 image-save policy and W09 scope correction — 4November2026

PS-FUNC-API-082/W22 fixed-unverified: persisted defaulttrue preference, actual-owner
revision-guarded PATCH and authorized GET, Reader/Showcase/public-wall/recipe-state
capabilities; missing state failsclosed. Migration37 applied only disposablePG,
9/9 proofs, runtime access and data-preserving rollback; owner grant applies live.
138/138 focused Vitest6files (30new W22),25/25 public-wall rerun,12/12 desired
probes53examples. Live catalog read-only before editing: columns/function absent,
RLS/ACL recorded; no user rows. Five own bindings refreshed/357valid,activationfalse.
Latest coordinator stop supersedes .8 Hub aggregate: W09 now DM-only; native rows
and targets explicitly unavailable/excluded. 081 carries aliasPS-FUNC-API-080b
as deferredP3. No native expansion next; proceed W24,W26,C-PRIV/P3,calls/E2EE OFF.
Full report: release-2-2-5-image-save.md; evidence same-name folder; context.md.
MAIN UI TOUCHED:none; socialdelta0; skills:none; no production write/deploy/env/email.

## Release 2.2.5 W24 sharing capabilities — 4 November 2026

PS-FUNC-API-083 fixed-unverified for the server capability gap. Reader/Showcase
and recipe_state expose public share permission; work reads add canonical targets
using existing anonymous authority. Private/held/unknown targets cannot share;
own-held rendering stays intact. Exact owner incident remains uncorrelated.
Baseline public work succeeds; members/private work reproduces the exact refusal
while Share was offered. Android consumes walkthrough.10; no visibility promotion.
178 distinct passing isolated Vitest cases (41new),12/12 probes56desired examples.
No new migration, production read/write or installed proof. NextW26, then C-PRIV/P3
and calls/E2EE OFF. Full report release-2-2-5-share-capability.md and same-name
evidence folder. MAIN UI TOUCHED:none; socialdelta0; skills:none.

## Release 2.2.5 W26 and corrected W09 scope — 4 November 2026

PS-FUNC-API-084/085 fixed-unverified: Aesthetic new-room refusal/capability and
table-backed tracker readback, scoped refresh coalescing and truthful persistence
outcomes. Existing rooms and tracker algorithm retained; no migration. Coordinator
correction restores existing listed Hub counts to W09 rows/aggregate; Reader/
Showcase placeholders excluded.080 fixed-unverified;081/080b deferredP3.
123/123 Vitest in5files (28new),57 tracker contract checks,12/12 package probes
with62 desired examples. IsolatedIO/source only, no SQL/live/installed claim.
Next C-PRIV/P3, calls/E2EE OFF last. Full report release-2-2-5-aesthetic.md,
evidence/release-2-2-5-aesthetic/, contracts/walkthrough-225-contract.json and
context.md. MAIN UI TOUCHED:none; socialdelta0; skillsnone.

## Release 2.2.5 — Verse-like outcomes and C-PRIV checkpoint

`release-2-2-5-privacy-counts.md` fixes coordinator-confirmed Android1936 under
PS-FUNC-API-086: unavailable optional like counts are null/countsUnavailable,
never fabricated zero or a failed response after commit. Additional reproduced
PS-FUNC-API-087 fixes predefined lookup/write error handling and auxiliary-cache
failure after commit. Both fixed-unverified. Contract .12 adds the Verse-like
ACK semantics; post/Verse identity domains stay separate.

125/125 isolated Vitest cases in4files,34new;12/12 contract probes67desired
examples. C-PRIV071/734/735/736/737 gains fresh transition regressions, with no
reproduced privacy defect or privacy implementation change. Original071 is
formalized in findings.json; all five remain fixed-unverified for outstanding
live signed-in/moderation/installed proof. The report gives the combined-release
verification matrix; suitable live fixtures and outcomes remain UNKNOWN.
No live/production/phone action. W09/W26 carry; next069/067/counts/061, then calls
and E2EE groundwork OFF. MAIN UI TOUCHED:none; socialdelta0; skills:none.

## Release 2.2.5 — portal holds and private create metadata (069/067)

Source checkpoint over `28ab80dba2165baaa575c8943b4333fc96c62f19`: both IDs are
fixed-unverified. The portal queue/detail APIs already preserved files-hold data
(audit mismatch corrected); shared screen labels now respect current decisions
and detail explains the attached-file release dependency. The embedded portal
build passed under a current check_go grant. Post response projection omits raw
moderationGate while preserving stored gates, ordinary author content and safe
recovery receipts. 200/200 isolated tests,23new; no live/installed closure.
Full implementation, release entry and limits: [release-2-2-5-portal-projection.md](release-2-2-5-portal-projection.md).
Evidence: `evidence/release-2-2-5-portal-projection/`. MAIN UI TOUCHED:none;
SWEEP-SOCIAL delta0; skills:none applicable. C-PRIV live matrix carries.


## Release 2.2.5 — readable board totals and Verse-card count snapshots

Basef5685dfc, server-fix-continue server-mw1mdghm-bhqwu.088/089/090/091/092
fixed-unverified: board totals after complete existing reader authority and
before page/preview; owner-account detail gate repaired; save summary filtered
and postcommit failure truthful; card aggregate missing/invalid state never0.
285/285 isolated tests5files/48new; exact-base39fail124pass; authority-window
negative control1000vs1001 then corrected.13/13 contract probes74examples.
Walkthrough.13 adds only counts subsections;67previous examples preserved.
Two own bindings refreshed/357valid, activationfalse, three guardsfalse.
Whole-Verse content aggregates and061 next, calls/E2EE OFF last. C-PRIV live
proof remains open. No production/SQL/build/phone/social/email. MAIN UI TOUCHED:none.
Skills:none applicable. Detailed evidence and release entry:
`release-2-2-5-board-counts.md`, `evidence/release-2-2-5-board-counts/`.

## 2.2.5 whole-Verse metrics — server-mw1n25ds-qce7i

093/094 proposed fixed-unverified: public likes use canonical, public/released
reader authority; owner metrics use existing authenticated authority; unknown
and truncated reads are unavailable, not0.148/148 isolated tests/47new; exact-base
42fail/43pass. Contract.14 adds one counts section and6examples (80total).
Source/fixture only; C-PRIV live matrix remains pending. Full release entry and
limits: `release-2-2-5-verse-metrics.md`, evidence samebasename. Next061, then
calls/E2EE OFF. MAIN UI TOUCHED:none; socialdelta0; skills:none applicable.

## 2.2.5 request completion route logs — server-mw1noyz2-smwqh

PS-MON-API-061 proposed fixed-unverified. Actual pino completion now includes
a safe router-relative route pattern (null when unknown), preserving correlation,
method/status and existing privacy minimization.51/51 isolated tests across5files,
23new; exact-base21fail/2pass. No production or installed claim. Full report and
release entry: `release-2-2-5-request-logs.md`; evidence samebasename. Calls and
E2EE groundwork OFF next. MAIN UI TOUCHED:none; socialdelta0; skills:none.

## 2.2.5 call termination and state contract — server-mw1o0789

PS-FUNC-API-095/097/098/099/100 and PS-SEC-API-096 proposed fixed-unverified.
Direct hang-up, authorized terminal receipts, cleanup retry, room isolation,
join/token race checks and truthful recovery; walkthrough.15 state contract
for Android with unchanged token grants.51/51 isolated tests,37new; exact-base
27fail/10pass. No live/provider/device claim. E2EE remainsOFF; next groundwork
step and final source/binding preparation remain. MAIN UI TOUCHED:none; social
ledger delta0; skills:none applicable. Detailed evidence and limits:

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-calls.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-calls/

## 2.2.5 disabled call setup and W-22 freeze — server-mw1ojlzv

PS-PRIV-API-101 (911 server groundwork facet) proposed fixed-unverified:
existing token route gains optional strict v1 setup, transport-only ready/pending
envelope,409 for required E2EE before mint. No keys/media/persistence/variables;
E2EE OFF. Walkthrough.16 changes only newSetupEnvelope,92examples(86carried).
73/73 isolated Vitest5files,22new; exact-base route/service15fail/7pass.
082 retains fixed-unverified: Android972bd13f exact GET content-policy freeze
addition; real scanner derives it from94 peer blobs with no client writes.
Two own bindings refreshed/357valid; three guardsfalse,activationfalse,same4
readiness issues. No production/build/phone/social/email; MAIN UI TOUCHED:none.
Next cumulative package/source preparation; review/live/provider/parity pending.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-call-setup.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-call-setup/


## Release 2.2.5 cumulative server source — server-mw1ozsbg

Ordered server implementation complete through disabled call setup; cumulative
review base e3465cd9 (product equals receipt-bound R2.2.4), turn base aa899c449.
Walkthrough.17 readiness metadata only, all92examples unchanged. New102 CI proof
coverage31–37;103 stale Hub L1 assertion corrected;104 catalog SQL double
corrected. All proposedfixed-unverified; no runtime repair in this turn.082exact
Android69e83457 second requested freeze GET added;94virtual Git blobs prove both
cumulative additions. No guard/client change or intermediate binding fold.
Fresh whole Vitest4,609/4,609 in294files; focused52+94; worker7/7files;
CI gate11/11;14contractprobes. Carried disposable110/110 and portalbuild pinned
by source/log/output hashes.357localbindingsvalid,3guardsfalse,activationfalse;
same4legalreadinessissues. Review, finalclient, combinedownergrant, www200JSON,
C-PRIV/provider live matrix and finalphysicalparity remain. E2EE OFF.
MAIN UI TOUCHED:none; SWEEP-SOCIALdelta0; skills:none applicable. No production,
build/install/deploy/environment/email/phone action. Full current index supersedes
historical NEXT sections; it is a server-source, not an approved combined release.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-server-source.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-source/


## R225-CI-1 hosted execution diagnosis — server-mw1qjclb

Exact iMac1969 review accepts source/fixture facets of1411632c; only hosted CI
remains required. Fresh read-only GitHub receipts confirm3failed workflows,
10failed required jobs,0recordedsteps,1configuredskip. Cause UNKNOWN; no product
or billing diagnosis. Read-only release credential gets403 onChecks; connector
annotation endpoint unsupported400. Existing evaluateCi correctly refuses.
check_go github-actions-rerun denied because task permits only dependency-update
and admin-portal-build. No rerun/workaround. Owner annotations/execution restoration
and reruns needed; coordinator must allow an explicit action for any agent rerun.
CI102 evidence appended, states unchanged; no duplicate product finding. Accepted
source/fixture evidence carries; no suites rerun or gates changed. MAIN UI TOUCHED:
none; socialdelta0; skillsnone; no production/phone/email/build/install action.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-ci-review.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-ci-review/


## W24 command supply and CI retry — server-mw1qjclb.a2

Exact Android fa722622 request folded into server-owned test contexts only.
Explicit allowed/denied/missing capability; unchanged supply and freeze guards.
Fresh whole Vitest 4609, disposable assertions 110, ciGate 11, peer operations 18,
freeze 9813 and 120 permission cases pass; original context fails supply.
Owner confirms Actions allowance exhausted. New source push carries exact-head
CI; no old-run rerun, workflow change, product change or intermediate binding fold.
Final hosted result is receipt-bound separately.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-share-supply.md

Final retry result: source `b1e666f7fcfdb1060759fce477ba9f60eb097a8f` has three failed hosted workflows,
ten failed jobs with zero recorded steps and one configured skip. Account-level
stop persists; no code failure established. Owner restores execution and reruns
new b1e666f7 workflows, then retries this task. No old1411632c rerun.


## W26 room command supply and resolved CI account stop — attempt3

Explicit room capability added to fixture; existing supply/ownership assertions
unchanged. Actual Android operations18/18, share120 and room69 cases pass;
whole Vitest4609, disposable110, ciGate11 fresh. Prior hosted rerun confirms
only the approved two-GET freeze exception; final new-source result receipt-bound.
Exact peer freeze9811/9813 identifies two intended W26 handler hashes for final
client fold, not an additional server-only exception. No runtime/baseline change.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-room-supply.md


### 2.2.5 room/share supply — final hosted receipt

Source83dcb9dc99fa000e42ba30e56edc3aaf6a3bf306 is ready for delta review from1411632c.
Fresh hosted checks:9 required jobs passed; frontend only the approved two-GET
freeze mismatch9812/9813;1configured skip. Raw ciGate remains false and no guard
changed. Combined release still requires every job green. Context and full report:
`release-2-2-5-room-supply.md`; exact receipts under its matching evidence folder.
PS-FUNC-API-084 and PS-SEC-CI-102 remain fixed-unverified; PS-3.01/3.11 in_progress.
No runtime/client/native/production change in this delta. MAIN UI TOUCHED:none;
SWEEP-SOCIAL delta0; skills:none. Final client fold still owns the two W26 handler
hash refreshes and final bindings, as explicitly recorded in the report.


### 2.2.5 final fix-phase binding fold — Android #1988

Exactly8 requested existing hashes refreshed from pinned a0dd0cc8; all24 bound and
117 listed inventory hashes verified. Actual guard357/357 with exact client bytes;
base manifest and current server-only negative controls each fail precisely8 paths.
Existing capability/GET fixtures unchanged; peer18+120+69 pass; full peer freeze
retains exactly the two known W26 hash deltas9811/9813. No new CI exception.
Intermediate server-work [skip ci] per coordinator note; reviewed83d source/CI
carried, combined release still needs all jobs green. Report:
`release-2-2-5-final-bindings.md`; PS-LEGAL-API-044 evidence only, statuses unchanged.


### Final 2.2.5 server source — deliberate W26 regeneration

The coordinator approved exactly2 room-intent handler hashes. The unchanged
`commandPanelFreeze/regenerate.mjs#buildAll` derives both from pinned Androida0dd0cc8;
only those two fields are written. Cumulative review delta83dcb9dc..head is the
accepted8 legal bindings plus2 freeze hashes, with no other product/test change.
Actual pinned-client freeze9813/9813,operations18/18,share120,room69 pass. Exact
prior negative9811/9813 carries by hash. `release-2-2-5-final-source.md` records
before/after SHA256s and the intended change. Latest coordinator decision requires
this final server-source [skip ci], iMac hash review, then full all-green hosted
CI on BOTH combined client-source and release-source; no guard change or waiver.
PS-FUNC-API-084 evidence only; all finding statuses/criteria unchanged.


### W18 call lifecycle and history — input Android #2012

PS-FUNC-API-105/106 implemented, proposed fixed-unverified; PS-3.25 stays
in_progress. Exact request70132ce9; delta from reviewed8044e7af, workingbase3626b4e8.
Migration38 persists 30s ringing/60s waiting, serialized answer/expiry and keyed
create receipt; durable authorized call cards remain separate from chat messages.
E2EE OFF. Four Android binding gaps and three server-bound hashes refreshed;
activationfalse. PG13/13, focused90/90, wholebackend4621/4621; legal357/357 with
pinned-client bytes, source-only11client mismatch and oldmanifest7negative.
No production apply or provider/phone claim. Hosted CI exact source receipt in
release-2-2-5-call-lifecycle.md and evidence/release-2-2-5-call-lifecycle/.
722/742 text-only receipt/reconciliation remain separately unresolved. MAIN UI
TOUCHED:none; SWEEP-SOCIAL0; skills:none. Full current context in context.md.

W18 hosted receipt: source9b58627cc71850960661e893f1dcbdde62f55570,8/10 required
green; frontendfreeze9810/9813 and legal11client-only mismatches are the onlyred.
RawciGatefalse, no guard/exception change. Exactpeer70132freeze9813/9813 and
legal357/357 pass. Combined client/release still must be allgreen. Final report
includes job links and separate untriaged client npm3high/9moderate signal.

## 2.2.5 call review corrections — 743/744

PS-SEC-API-107 supersedes743; PS-FUNC-API-108 supersedes744. Both proposed fixed-unverified by their old IDs: canonical replay/conflict authority and atomic durable webhook recovery.20handler tests,19disposable-PG checks, wholebackend296/4641 pass. Migration39 prepared/disposable-only; exact source CI and independent review follow. Details: release-2-2-5-call-review.md.722/742 remain separately scheduled; no production/phone/user email action.

## 2.2.5 text-only create receipt — Android #2024

PS-FUNC-API-109 supersedes722/461 for the source duplicate-prevention class.
Frozen UUID + current account/persona/target; atomic post/receipt; status-only
unknown recovery; compact terminal fence survives post deletion and30-day expiry.
Existing read/moderation/age gates govern projections; no scan state exposed.
Migration40 sensitive/preapproved, applied on disposable PostgreSQL17 only;
13proof checks including D-066.17real-handler fixtures, baseline2-post negative.
No call/client/native/env/dependency change. Details and exact CI jobs:
release-2-2-5-text-receipt.md. Account28 reconciliation remains separate.

722 exact-source CI: c6294d6fa6cbcc7a521a6ee39af845fe4b9f746e, all3runs complete; hosted297files/4658tests
pass,8/10required jobs green. Frontend3inherited freeze fields and legal11client
hashes only; raw gatefalse, coordinator disposition still required. Report
release-2-2-5-text-receipt.md lists every job. No production apply/deploy.

## 2.2.5 text receipt independent review — iMac #2029

No product defect found; API109 source/fixture/disposable-DB facets accepted.
Seven exact review artifacts verified at4c5bacd2; carried42/42fixtures,13/13PG18.4
and exact hosted297files/4658tests. Formal changes-required concerns ONLY exact
c6294d6fa CI disposition:3inherited freeze assertions and11client binding hashes;
8/10required green, raw gatefalse. No approval assumed and no reruns.
Coordinator decision requested as server-work, not an owner blocked flow.
API109 remains fixed-unverified;722/461 installed/live and742/original account28
reconciliation stay open. Details: release-2-2-5-text-receipt-review.md.

## 2.2.5 final text receipt client bindings — Android #2035

Folded exactly four existing sourceBindings from add4e8a29: composerStages,
useComposerStages, ComposerRecoveryExit and authoredPosts. Six input artifacts
and25 requested file hashes verified; unchanged actual legal artifact guard
passes357/357 with exact client Git bytes, old-manifest negative fails exactly4.
Activationfalse; all other release metadata unchanged. No functional change.
iMac backend PASS#2036 carries. New fold is [skip ci]/hash-review only by explicit
coordinator note; combined client/release require all-green CI. API109 remains
fixed-unverified,722/461 and742/462 physical/live remain open. Details:
release-2-2-5-text-receipt-bindings.md and its evidence directory.

## 2.2.5 author parity bindings — Android #2048

Prior four-binding fold aeebc5afa has iMac PASS#2041. Active c1fcfd075 request
changes exactly3 existing sourceBindings: composerStages,useComposerStages,
authoredPosts.8/8 input hashes,25/25 requested Git hashes verified; actual legal
guard357/357 with exact pinned-client bytes; old-manifest negative exactly3.
Other354 bindings/allmetadata unchanged,activationfalse. Hash-review/[skip ci]
fold only; final client/release all-green CI and iMac parity remain. No backend
change or new product finding. API109 installed/live fixed-unverified; historical
account28 reconciliation andPS466 separate. See release-2-2-5-author-parity-bindings.md.


## Release 2.2.5 assembly — server-mw3a2fzk-ycedf

Approved sources f780f221 + Android8c98051d + iOSd2c298e7 are combined at
product654b5b42, descendant of live77f4db66. Only server documentation on top;
no new product bytes. Proposal release-proposal-2-2-5.md and evidence/
release-2-2-5-assembly record exact trees, locks, twenty migration hashes, local
whole Vitest4658/4658, ordinary build17/18/9813, legal357/357 and PG17 proofs
19/19+13/13. Final release-source requires exact-head all-green hosted CI,
reported in its handoff; no server-only exception. iMac#2056 physical parity
blocked before new install; historical account28 unknown stays separate.
PS-3.11/3.26/4.02 remainin_progress. No production/phone/social/email action.

## R2.2.5 canonical author fold — Android #2062

Current e47ce614 request verified:8 artifact hashes,25 requested source hashes.
Only verseNav.jsx binding and OPEN_POST_MODAL bodyHash/bodyChars changed;356
bindings and all other metadata/frozen fields unchanged,activationfalse.
Unchanged scanner derives both values; full freeze9813/9813, old negative
9812/9813 exactlyOPEN_POST_MODAL; actual legal357/357 with peer bytes, old
negative exactlyverseNav. No backend runtime/client/native/guard change.
Prior release#2059 f3f5a861 had all10 required CI green, but its8c client now
has iMac changes-required#2060. Corrected final client/fullCI/parity and new
approved assembly remain. Both account28 unknowns (4Nov21:11:14Z,5Nov09:19:03Z
Verse138 operationf7fa063d-9353-47aa-8acf-6a7507b1667e) preserved; no resend or
absence inference. Read-only reconciliation separately scheduled at release.
PS-3.11/3.26/4.02 remainin_progress. Detailed report:
release-2-2-5-canonical-author-bindings.md; evidence directory of the same name.

## Corrected Release2.2.5 assembly — server-mw3el3il-tdkr4.a2

Exact reviewed inputs77f4db66/1d4f0f5a/0d67f0b2/d2c298e7 combined without product
edits;11componenttrees,357bindings,20migration/rollbackhashes verified.
Fresh ordinarybuild9813freeze and wholeVitest4658PASS; exactR hostedCI required
before handoff. Full proposal: release-proposal-2-2-5.md; evidence and limits:
release-2-2-5-corrected-assembly.md. Audit-role READ ONLY22queries returned0rows
in both unknown-create windows across5tables; no identity-bound proof, both
remainUNKNOWN and noresend/cleanup. No productionwrite/deploy/env/phone/email.
PS-3.11/3.26/4.02 remainin_progress; all live/physical/owner acceptance limits carry.

## Release2.2.5 focus binding — server-mw3zapem-txt4a

Android#2081 b65dda027d3795d8262caa6e52f51ef2897ca348 requests exactly one
verseNav.jsx binding.8 artifacts/25 requested hashes verified;356 other bindings
and allmetadata unchanged; no freeze edit; activationfalse. Actual combined
legal guard357PASS and old-manifest negative onlyverseNav. Report and evidence:
release-2-2-5-focus-binding.md, evidence/release-2-2-5-focus-binding/.
iMac#2079 scoped742/745/746 pass carries;747/748/749 corrected source remains
phone-unverified. Confirmed Private3511 cleanup due through corrected iMac UI;
both older unknowns remain separate/no resend or cleanup. No new finding closure.
Push[skip ci], hash review then Android intact build/all10CI and targeted parity.
No production/phone/build/install/CI/env/email action in this fold.


## Release2.2.5 deployment verification — 6 November

Deploy-verified bound to release-sourceddfbe34e8 with owner-granted API868614a3
and worker/web9f9cb210. Fresh health19workers/knownContent/G0/version/refusal,
six association URL hashes, three privacy pages,29 reconciled catalog checks,
357 bindings/activationfalse,24 migration/rollback hashes31–42 PASS.52 older
05–30 SQL files unchanged. PS-FUNC-WEB-078 website delivery verified; phone and
Play registration remain separate.073/109 carry explicit operator smoke proof.

Provider metadata/D-066/re-check ON carried from exact operator receipts213f9013
andc9f16887: Railway Not Authorized, Vercel403, audit re-check42501; no fallback.
Fresh purged2 and healthy account_deletion corroborate the automatic purge;
operator deletion verification and worker natural-batch heartbeat remain pending.
No production/phone/social/email action. Details, limitations, SQL, corrected
harness checks and source hashes: release-2-2-5-deploy-verification.md and
evidence/release-2-2-5-deploy-verification/.

## Release 2.2.5 installed verification — 6 November

Scoped release-verified bound to ddfbe34e8, live API868614a3, under the owner's
6 November UI-round disposition. Both installed reports bind to R;16 supplied
artifact hashes match. Binary/device readbacks are carried from the exact peer
receipts. Fresh19-worker health/knownContent,39 read-only diagnostic SELECTs,
three generic share cards and peer cleanup reconciliation are recorded in
release-receipt-2-2-5.md and evidence/release-2-2-5-release-verification/.

082 policy and109 keyed text-create duplicate prevention are newly verified;
historical account28 outcomes remain UNKNOWN.073/076/077/095 gain only partial
proof. Calls59/60 are terminal in authenticated peer receipts; window aggregates
corroborate2 endings/2 provider closures and webhook storage is empty. Exact
row reads and Railway logs are denied: Feed/Forward timeout cause, counts-route
error frequency and per-admission no-L2 correlation remain explicit limitations.
Two deletion requests purged, two verification items completed/alerted but not
operator-reviewed. Worker577 natural-batch heartbeat remains pending.

Owner small UI fix round:750/751/474 P2 and475 P3, all Android shared-client
ownership, coordinator-checked outside relay.473 stays2.2.6; PS466 separate.
No phone replay, product change, production write, deployment, variable change
or user email. No new P1 or server defect established by this bounded verification.
