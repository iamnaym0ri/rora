# Platform Growth — a live growth section for the admin portal

**Date:** 12 September 2026 · **Status:** delivered, applied to production, portal rebuilt, NOT pushed
**Brief:** "Can I check if the admin panel records new users? Basically shows you if the platform is
growing: new users, overall, active users. If not, build such a system. There is a cron in Railway that is
supposed to send such data — inspect it, because I can't see anything about growth in the admin panel.
Make it its own section with a graph, how many users, new users, maybe realtime. Immediate, polling or
24-hourly — whatever the best architecture is."

---

## 1. What was found

### 1.1 There was a growth section. It has been switched off, twice over.

**Platform → Audience** (`rora-admin-portal/src/screens/AudienceScreen.jsx`, backend
`GET /platform/audience`) was built on 6–7 September: daily signups, returning/inactive accounts, the
running total and an age distribution, backed by a `platform_audience_daily` table (365 rows backfilled,
2025-09-08 → 2026-09-07) and a Railway cron service `audience daily` (`55 23 * * *` UTC, `npm run
compute:audienceDaily`).

On 9 September the legal release package (`c326823e`) rewrote the feature into a paused state:

| Layer | State today | Evidence |
|---|---|---|
| Code constant | `AUDIENCE_PROCESSING_APPROVED = false` — "an environment variable cannot override this versioned boundary" | `roraArch/contracts/audiencePrivacy.js` |
| Legal gate | `getAudienceRange()` calls `assertLegalReleaseReady()` first, and that **throws today** (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`) — so the endpoint answers an error and the screen shows nothing | `shared/legal/releaseGuard.mjs`, run in this pass |
| Database | `audience_processing_authority.enabled = false`; the release RPC applies differential-privacy noise and **suppresses any result under 250 noisy accounts**. The platform has 40. Even fully approved, every release would come back `protected_small_population` | `scripts/sql/2026-09-07_legal_audience_controls.sql`, live row read |
| Daily record | `platform_audience_daily` still holds its 365 rows; production code now refuses to read it (`legacy_audience_review_required`) | `roraArch/models/audienceDailyModel.js` |
| Privacy drafts | r6 and r7 (not in effect) say "New internal audience measurement and its dashboard are paused" and "New use of account birthdays for audience statistics is paused" | `shared/legal/catalog.json` |

The engineer's own data-handling review of the original feature
(`docs/archive/…/admin-portal-data-handling-2026-09-07/DATA-HANDLING-REVIEW.md` §8) concluded that the
only genuinely new processing was **using date of birth for aggregate age statistics**; signup and total
counts are "aggregate, identifier-free and derived from data you already hold". The legal package froze
everything, including the counts.

### 1.2 The Railway cron crashes every night, and would refuse even if it didn't

`railway service list` in project `reasonable-integrity` shows `audience daily` with `crashed: 1` on every
run since 7 September. Its deploy log:

```
Error: ❌ Missing required environment variable: SUPABASE_URL
    at requireEnv (file:///app/backend-logic/shared/db.js:13:11)
```

The service carries only Railway's own injected variables. Its sibling crons (`verse rec worker`,
`scrapper`) carry `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; this one was created without them. And
setting them would only change the failure: the script now calls `assertLegalReleaseReady()` and
`assertAudienceProcessingApproved()` and exits with `audience_processing_not_approved` by design.

**Nothing in this pass changed the Audience feature, its table, its RPCs, its cron or the legal drafts.**

### 1.3 Live facts this was built against

| | |
|---|---|
| accounts (`rora`) | 40 · first 2026-03-25 (23 that day) · last 2026-06-17 |
| signup channel (`created_via`) | password 29 · discord 7 · not recorded 4 |
| live sessions | 85 rows, 73 signed-in, 3 distinct accounts; 2 active in the last 24 h |
| `rora.last_login_at` | never populated (0 of 40) — not usable as an activity signal |
| `rora.birth_date` | 4 of 40 — not read by this feature |
| index on `rora.created_at` | none before this pass |

---

## 2. What was built — Platform → Growth

**Counts only, computed on read, no scheduled job.** Signups and totals come from `rora.created_at`,
which is the complete history of every account that exists, so any day can be asked for at any time and a
day with no signups is a real zero (not a gap to shade). Activity comes from the live session store,
reduced inside the database to (account id, last activity). No birthday is read; no per-user history is
stored; no new table exists. This is the distinction the data-handling review drew, kept in code.

### 2.1 Architecture — why not the cron, and how "immediately" works

| Question | Answer |
|---|---|
| 24-hourly cron? | Not needed. A cron exists to *record* something that cannot be recomputed later (the paused feature's activity columns). Counts of accounts can always be recomputed, and a cron that fails silently has already cost this feature five days. |
| Polling? | Yes, as the floor: the screen refetches once a minute while its tab is visible, so a deletion (which changes the total but is not an "event") shows up within that. |
| Immediately? | Yes: the portal already has a privileged SSE stream (R6, `/p/<token>/stream`). A fifth topic, `growth`, was added. The account-creation path emits it the moment `createUserAndSetSession` persists the session; the stream's watcher also polls an index-backed "latest account" revision every 3 s for signups completed on another instance. The screen refetches on either. |

### 2.2 Files

**Database** — `backend-logic/scripts/sql/2026-09-12_platform_growth.sql` (applied to production in this pass)

- `rora_created_at_idx` on `rora(created_at)`.
- `platform_growth_series_v1(from, to)` → one row per UTC day: `new_users`, `total_users` (cumulative);
  refuses reversed or >366-day ranges with `invalid_range`.
- `platform_growth_summary_v1()` → `accounts` {total, newToday, newYesterday, new7d, prev7d, new30d,
  prev30d, firstSignupAt, lastSignupAt}, `channels` histogram, `active` {online15m, active24h, active7d,
  active30d, withSession, liveSessions}, `pendingDeletion`, `takenAt`.
- Both `SECURITY DEFINER`, `EXECUTE` granted to `service_role` only, revoked from `PUBLIC`/`anon`/`authenticated`.

**Backend**

| File | Role |
|---|---|
| `roraArch/contracts/platformGrowth.js` | Pure definitions: day keys (never `new Date(null)`), range, series fill (a missing day carries its total), `percentChange` (null, not ∞, when the previous period was empty), channel labels. |
| `roraArch/models/platformGrowthModel.js` | The two RPC reads, the recent-signups read, and the watcher's revision. A missing function is reported as `growth_migration_missing` naming the SQL file. |
| `roraArch/services/platformGrowthService.js` | Composes one payload from three reads taken together. Model injectable. |
| `moderationArch/privilege/privilegeRouter.js` | `GET /platform/growth?from&to` — `assertCan(actor, "view_platform_growth")`, no-store. |
| `moderationArch/privilege/privilegePolicyGate.js` | `view_platform_growth: "admin"` (admin and root; deliberately not mod). |
| `moderationArch/privilege/privPortalRouteAllowlist.js` | `/platform/growth` — the dev proxy is derived from this list. |
| `moderationArch/privilege/privStreamContract.js` | `PRIV_TOPIC.GROWTH`, gated by the same action. |
| `moderationArch/privilege/privStreamWatcher.js` | `pollGrowth()` — revision = latest account id + created time; frame carries a time only. |
| `moderationArch/privilege/privStreamNotify.js` | New small module holding `notifyPrivilegedChange` (the router re-exports it) so a product path can emit without importing the privilege surface. |
| `roraArch/services/authOnboardingService.js` | One line after the session is persisted: `notifyPrivilegedChange(PRIV_TOPIC.GROWTH, { change: "signup", at })`. Failure is swallowed inside; signup does not depend on it. |
| `scripts/applyPlatformGrowth.mjs` | `preflight | apply | verify`. Reads `DATABASE_URL` in-process; never prints it. |

**Portal**

| File | Role |
|---|---|
| `src/screens/GrowthScreen.jsx` | Headline figures (total, new today, last 7/30 days with deltas; online now, active 24 h/7 d/30 d), two charts (new signups per day, total accounts), signups by channel, most recent signups (linking to the account), a signup flash when a `growth` frame arrives, `LiveStatus`, range picker, once-a-minute refresh. |
| `src/portal/destinations.js` | `Growth` — first entry of the Platform workspace. |
| `src/App.jsx`, `src/components/AccessGate.jsx` | Route and tier mirror. |
| `src/index.css` | `.growth-*` additions; reuses the audience figure/chart classes. |
| `backend-logic/priv-portal-dist/` | Rebuilt (`vite build`) — this is what production serves. |

### 2.3 Rules the screen keeps (and the tests enforce)

- An unavailable number renders **unavailable**, never `0`.
- "Up from nothing" is worded, never `+Infinity%` or `NaN`.
- A migration that has not been applied is **named** in the screen, not drawn as an empty chart.
- A moderator is refused, told Admin would grant it, and is not offered the destination.
- A stream frame carries a time, not an account; the screen refetches through the tier-checked endpoint.
- Transport state and data freshness are shown apart (`LiveStatus`), as the rest of R6 does.

---

## 3. Verification

| Check | Result |
|---|---|
| `node scripts/applyPlatformGrowth.mjs verify` against production | **43 / 43** — functions and index present, grants exact, series reconciles with `count(*)` (40), a full-history series is one row per day (173), reversed/oversized ranges refused, summary keys complete, signed-in sessions match the store (73), activity windows monotonic, channel histogram sums to the total |
| `vitest run tests/platformGrowth.test.mjs` | 17 / 17 — definitions, composition, topic, tier, watcher revision |
| `tests/privilegeListContracts.test.mjs` (+5 growth route tests) | passes with the existing 40 |
| `tests/privilegePortalRouteAllowlist.test.mjs`, `tests/privilegeDevProxyParity.test.mjs` | pass — allowlist and dev proxy agree on the new path |
| `node --test tests/privStreamIsolated.test.mjs` | 11 / 11 |
| `node tests/privilegeContract.mjs` | 29 / 29 |
| `tests/audienceMetrics.test.mjs`, `tests/audienceLegalBoundary.test.mjs`, `tests/privilegeRouteContracts.test.mjs`, `tests/systemSettingsRealtime.test.mjs` | 116 / 116 — the paused feature's own boundary is untouched |
| `node --test tests/legalArtifactGuard.test.mjs` | 2 / 2 |
| `playwright test tests/visual/growth.spec.ts` (port 4191) | 4 / 4 — evidence in `evidence/` |
| `playwright test tests/visual/portal.spec.ts` | see §6 |

`evidence/growth-admin.png` — the screen as an admin. `evidence/growth-migration-missing.png` — the
pre-migration state. `evidence/growth-mod-refused.png` — the refusal.

### 3.1 One trap found while applying

Through the transaction-mode pooler (`:6543`), a standalone `SET lock_timeout` issued *before* the
migration's `BEGIN` produced `cannot execute CREATE INDEX in a read-only transaction` (SQLSTATE 25006) —
while the same `CREATE INDEX` inside a transaction on a fresh connection succeeded. The applier now sends
`BEGIN; SET LOCAL …; <body>; COMMIT;` as one multi-statement query, the shape `applyLegalMigration.mjs`
already uses. Do not issue session-level `SET`s ahead of a transaction on that connection.

---

## 4. Operator decisions (not made here)

1. **The `audience daily` Railway cron.** It crashes nightly and, once its variables are set, would refuse
   by design. Options: (a) pause or remove the service until the audience review concludes — recommended,
   since Growth no longer depends on it; (b) add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` as
   references to the `rora` service (`${{rora.SUPABASE_URL}}`), which stops the crash but not the refusal.
   Removing a service is destructive, so it was left to you.
2. **The privacy drafts.** r6/r7 say "New internal audience measurement and its dashboard are paused". This
   pass treats *counts of accounts and live sessions* as operating the service rather than audience
   measurement — the same line the data-handling review drew — and reads no birthday. If the legal track
   considers Growth to fall under that sentence, the wording should say so, or Growth should be gated the
   same way. Flagging it is the point; the decision is the legal track's.
3. **Deploy.** Push to `main` deploys the backend (Railway) and the rebuilt portal (`priv-portal-dist`).
   The SQL is already applied, so the route works the moment the backend restarts.

---

## 5. Data-at-rest encryption — the second question

A read-only audit ran alongside this work and is in `ENCRYPTION-AUDIT.md` beside this file. The short
version: nothing is encrypted below the application (plain ext4 on the OVH VPS, no Postgres TDE, no
backups running); the worst single finding is the **session store** — raw `sid` and plaintext `sess` JSON
carrying the signed-in user — which makes a database read a takeover of every live session. Existing
application crypto (bcrypt, AES-256-GCM for privileged TOTP secrets and connector tokens, HMAC tokenization,
log minimization) is sound. The audit ranks exposures and costs three options; its recommended order is:
hash `sid` + encrypt `sess` and switch the sealed backup timer on (≤ 1 day each), then a LUKS volume for
`/opt/rora-data`, then application-level field encryption with blind indexes for emails, birth dates and
message bodies in phases. No encryption change was made in this pass.

---

## 6. Portal visual suite — baseline, not regression

`tests/visual/portal.spec.ts` was run against the rebuilt source and against a clean worktree at `HEAD`
(`73333277`) with no change from this pass. Both runs: **7 passed, 10 failed, and the ten failing tests
are the same ten** (navigation link tests written before the R4 workspace sidebar, the iPad drawer,
queue confirmations, panel headers, system controls, policy step-up, emergency overlay). None touches
Growth. `intelligence-shell.spec.mjs` hard-codes port 4174, which a stale server holds on this machine,
and could not run — also pre-existing. The new `tests/visual/growth.spec.ts` is 4 / 4.
