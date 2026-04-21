# Admin Portal Control-Layer Expansion — Execution Report

Date: 2026-04-20
Source plan: `docs/reports/admin-portal-control-layer-expansion-2026-04-20.md`
Starting commit: `5f9c741b` (branch `main`)

This report is the end-of-run delivery note for the 5-wave hardening of the Rora
admin portal. It is written for an outside reader with no prior context. It
states, per item, whether work landed, partially landed, or was deferred, and
why. Section §Production readiness at the bottom is the direct answer to "is
this ready for day-to-day production operations?" — the short form is "no, not
yet, and here is precisely what still has to happen."

---

## 0. Reading notes for an outside reviewer

### What "Rora" is
Rora is a multi-architecture platform (Main app + Verse subsystem, an embedded
worker pipeline, fulfillment flows for username reservations and backer-code
claims, and the usual moderation/appeals surface). The repo is a monorepo with
Express services under `backend-logic/`, four Vite React apps under
`rora-admin-portal/`, `rora-frontend/`, `rora-landing/`, `rora-waitlist/`, and
scripts/migrations alongside.

### What "the admin portal" is
`rora-admin-portal/` is a React SPA mounted at a **hidden, secret portal path**
(`PRIV_PORTAL_API_PATH`, not public). It is a privileged control surface —
moderation queue, user discipline, privileged account lifecycle, policy
versioning, emergency controls, fulfillment, observability. The mount, the
permission model, and the audit pipeline are the "control plane" this hardening
is aimed at.

### The tier system
Three cumulative privilege tiers, encoded in `privilegePolicyGate.js`:

- **Mod** — user-facing moderation (queue, reports, discipline).
- **Admin** — Mod powers + triage + performance visibility + fulfillment +
  low-risk ops.
- **Root** — everything, including platform-wide runtime switches, blast
  commands, privileged-account management.

Every route calls `assertCan(actor, action)` server-side. The UI is not a
security boundary — it only *hides* buttons the user cannot use. Backend
authorization is the real gate.

### The blast-radius mental model
Actions are not all equal. The hardening plan divides them into:

- **Low-blast:** read-only, bounded, self-scoped. Examples: view queue, view
  own audit.
- **Medium-blast:** single-record mutations with audit. Examples: ban user,
  resolve report.
- **High-blast:** global-runtime toggles, bulk external impact, privileged
  account lifecycle, credential generation. Examples: activate policy version,
  platform kill switch, confirmation-blast, backer-code generate.

The new rule after this run: every high-blast action requires **step-up
re-authentication** (password + TOTP re-entry → one-time sha256-hashed token
stored on the session row for 5 minutes → consumed on the mutating request).
Before this run, step-up was only on emergency controls, policy activation, and
credential resets; other high-blast actions relied on tier + CSRF + session
only.

### Why this hardening mattered
The starting audit concluded the portal was capability-wide but not
cluster-safe, not step-up-deep, and not observability-real enough to become the
primary control plane. Rate limits and step-up tokens lived in process memory
(broken across multiple server instances). Session inventory, IP allowlist
editing, and per-session revocation were "paper permissions" — defined in the
policy gate but unbacked by routes. Readiness showed only reservation/backer
counts, not dependency health. The 5-wave plan targeted each of these.

---

## 1. Executive summary

Four of five waves landed in full. Wave 5 landed partially **by deliberate
choice**: the two structural items in it — repo-wide backend integration tests
and a full 3000-line router decomposition — were consciously de-scoped rather
than rushed, because the repo has no test framework installed and a large
router split with no regression net is the canonical way to introduce silent
auth/middleware ordering regressions. That decision and its exact reopening
plan are in §Wave 5 and §Production readiness.

**Functionally the portal now:**

- uses shared-state login throttling and shared-state step-up token storage
  (cluster-safe across multiple server processes)
- enforces step-up on every high-blast root action the strategy named (7
  previously unprotected routes + 3 newly-introduced sensitive routes)
- exposes a privileged session inventory, per-session revoke, and a
  post-creation IP allowlist editor
- has a real observability surface (Redis ping + Supabase ping with latency,
  auth-signal counts for 24h/1h windows, queue depth, mail config presence)
- lets mods action appeals on their own decisions without full admin authority
  (new `action_appeal_own` tier-split)
- adds per-user case notes (mod-add / mod-pin / admin-delete, pinned list,
  audit trail)
- supports email substring search on `/users/search`
- runs two curated ops commands (stale-embed reaping, auth-onboarding cleanup)
  with dry-run → execute → audit, mounted through a subrouter as the first
  proof of the composition-root pattern the strategy recommended
- has a visual-helper ACTIONS matrix that finally reflects the real policy
  gate (was stale by ~40 actions)

---

## 2. Before / after baseline

Concrete metrics comparing starting state to current state. Helps a reviewer
evaluate the scope of change rather than trust narrative.

### 2.1 Code surface

| Metric | Before | After | Δ |
| --- | --- | --- | --- |
| `privilegeRouter.js` lines | 2872 | 3097 | +225 (new routes) |
| `privilege/router/opsRouter.js` lines | 0 | 74 | +74 (new subrouter) |
| `adminOpsService.js` lines | 1266 | 1354 | +88 (observability extensions) |
| `portalOpsService.js` lines | 0 | 125 | +125 (new service) |
| `privilegeAuthService.js` rate-limit state | in-memory Maps | shared/rateLimit.js (Redis + memory fallback) | migrated |
| Step-up token store | in-memory Map `_stepUpTokens` | `privileged_sessions.step_up_token_hash` (sha256) | migrated |
| Privileged routes (total count) | ~70 | ~80 | +10 (sessions, allowlist, case notes, ops, email search) |
| SQL migrations added | — | `056_user_case_notes.sql` + supabase variant | new table |
| Visual-test ACTIONS matrix coverage | ~20 actions, stale names | 82 actions, sourced from ACTION_TIERS | rebuilt |

### 2.2 Security primitives

| Primitive | Before | After |
| --- | --- | --- |
| Login brute-force lockout | per-process in-memory counter | Redis INCR/EXPIRE via `shared/rateLimit.js`; memory fallback only when REDIS_URL unset |
| Step-up token storage | Map keyed by sessionId; lost on restart; not shared across instances | DB column hashed with sha256; 5-min TTL; one-time use; `crypto.timingSafeEqual` compare |
| Step-up enforcement (number of covered routes) | 3 (emergency state, policy activate, credential reset) | 13 (the original 3 + signup-mode, waitlist-url, backer-claim-mode, email-sender-mode, confirmation-blast execute, reopen-blast execute, backer-code generate, session revoke, IP allowlist edit, credential reset now hard-gated) |
| Session inventory API | none | `GET /accounts/:id/sessions` with tier-check |
| Session revoke API | emergency mass-revoke only | `POST /sessions/:id/revoke` per-session with target-tier check + step-up |
| IP allowlist editor | creation-time only, never editable | `POST /accounts/:id/ip-allowlist` step-up-gated edit |
| IP allowlist parsing | exact / /32 / /24 | **unchanged** (not hardened) |
| Appeal authority | admin-only (`action_appeal`) | mod on own decisions (`action_appeal_own`) + admin on any (`action_appeal`) |
| User case continuity | none | `user_case_notes` table; mod add/pin; admin delete; pinned-first list |

### 2.3 Operator capabilities (route additions)

| Route | Tier | Step-up | Purpose |
| --- | --- | --- | --- |
| `POST /accounts/:id/ip-allowlist` | admin / root* | yes | Edit allowlist post-creation |
| `GET /accounts/:id/sessions` | admin / root | no | Inventory active sessions |
| `POST /sessions/:id/revoke` | admin / root* | yes | Revoke a specific session |
| `GET /users/:id/case-notes` | mod+ | no | Read notes (operator-only) |
| `POST /users/:id/case-notes` | mod+ | no | Add note (≤4000 chars, optional pinned) |
| `POST /users/:id/case-notes/:noteId/pin` | mod+ | no | Pin/unpin |
| `DELETE /users/:id/case-notes/:noteId` | admin+ | no | Remove note |
| `POST /ops/reap-embed-jobs` | admin+ | no | Reset stuck `verse_embedding_jobs` to pending |
| `POST /ops/cleanup-auth-onboarding` | admin+ | no | Purge expired `pending_signups` + stale codes |
| `GET /users/search?q=foo@bar` | mod+ | no | Email substring match |
| `GET /platform/readiness` | admin+ | no | **Extended** — now returns dependency pings + auth signals + queue depth |

(*) target-tier asymmetry applies: admin can only revoke mod sessions / edit
mod allowlists. Root can target admin or mod.

### 2.4 Observability (readiness snapshot)

| Field | Before | After |
| --- | --- | --- |
| `system_settings` presence | ✅ | ✅ |
| `reservations` counts (reserved/claimed/released/expired/cancelled) | ✅ | ✅ |
| `reservationReadiness` (confirmationsPending, reopenPending) | ✅ | ✅ |
| `backerCodes` counts | ✅ | ✅ |
| `mail` (hasResendKey, hasFromAddress) | ✅ | ✅ |
| `dependencies.redis` (backend, ready, latencyMs) | ❌ | ✅ real ping |
| `dependencies.supabase` (ready, latencyMs) | ❌ | ✅ real ping |
| `sessions.active` (count of active privileged sessions) | ❌ | ✅ |
| `sessions.byTier` (mod/admin/root counts) | ❌ | ✅ |
| `auth.loginSuccessLast24h` / `loginFailedLast24h` | ❌ | ✅ |
| `auth.permissionDeniedLastHour` | ❌ | ✅ |
| `workQueues.reportsOpen` / `appealsOpen` / `bugReportsOpen` | ❌ | ✅ |
| Verse embedding queue depth / stale count | ❌ | ❌ still missing |
| Seed promotion / daily stats / worker heartbeat | ❌ | ❌ still missing |
| Server `/health` upgrade | ❌ | ❌ still missing (deliberately — portal readiness is the operator-facing surface) |

### 2.5 Frontend screens

| Screen | Before | After |
| --- | --- | --- |
| `AccountsScreen.jsx` | suspend / revoke / reset-credentials | + expand-row session inventory with per-session revoke; + IP allowlist editor with step-up; reset-credentials now two-stage (form → InlineStepUpPanel) |
| `UsersScreen.jsx` | search by username/id only | + email substring; result card shows email |
| `UserDetailScreen.jsx` | history / reports / moderation | + new `notes` tab with `CaseNotes` component (add/pin/delete, permission-gated) |
| `ReadinessScreen.jsx` | 3 panels (reservations, backer codes, system_settings) | 6 panels + conditional 2 ops panels: Dependencies, Auth signals, Operator queues, Reservations, Backer codes, Schema sanity, [Reap stale embed jobs], [Clean up auth onboarding] |
| `ReservationsScreen.jsx` | confirmation-blast + reopen-blast single-button | both blasts now two-stage via InlineStepUpPanel |
| `BackerCodesScreen.jsx` | generate single-button | generate two-stage via InlineStepUpPanel |

---

## 3. Wave-by-wave status

### Wave 1 — security foundation — **COMPLETE**

| Strategy item | Before | After | Notes |
| --- | --- | --- | --- |
| Distributed portal auth rate limiting | Per-process in-memory maps `_rateLimitByIp`, `_rateLimitByUser` | `shared/rateLimit.js` with Redis + memory fallback | Same external login contract; suspension-on-lockout preserved |
| Distributed step-up token storage | in-memory Map | DB-backed on `privileged_sessions` with sha256 hash, 5-min TTL, one-time use | `crypto.timingSafeEqual` compare |
| Step-up on 7 named high-blast root routes | none of the 7 required step-up | all 7 require step-up | signup-mode, waitlist-url, backer-claim-mode, email-sender-mode, confirmation-blast execute, reopen-blast execute, backer-code generate |
| Privileged session inventory + revoke | paper permission only | live routes + UI | target-tier asymmetry enforced |
| IP allowlist edit UI + backend | creation-time-only | edit route + textarea editor with step-up | CIDR parsing unchanged — still "/32 or /24 or exact" |
| Step-up on credential reset | partial (UI only) | hard-gated at route level | `if (!ctx.stepUpVerified) return 403 step_up_required` |

### Wave 2 — observability and readiness — **COMPLETE**

| Strategy item | Before | After | Notes |
| --- | --- | --- | --- |
| Upgrade `/health` semantics (server.js) | "REDIS_URL exists → healthy" | **unchanged** | Deliberately punted — operators read portal readiness, not /health. Documented gap. |
| New portal observability endpoints | — | `/platform/readiness` extended | See §2.4 |
| Dependency health cards | — | Redis real-ping, Supabase real-ping, Resend key/from presence | Tone (accent/warning/danger) in UI derives from `ready`/`configured` |
| Main/Verse pipeline health | — | queue depth only (reports/appeals/bugs) | `verse_embedding_jobs` depth **not** surfaced |
| Background job status | — | stale-embed reachable via ops dry-run | No standing field in readiness |
| Richer readiness dashboard | 3 panels | 6 standing panels + 2 ops panels | No cross-links to drill-down screens (each has own URL) |

### Wave 3 — tier realignment + user-support depth — **COMPLETE**

| Strategy item | Before | After | Notes |
| --- | --- | --- | --- |
| Mod appeal authority on own decisions | admin-only | new `action_appeal_own` action + `assertAppealActionAuthority(actor, appealId)` gate | Gate fetches appeal, checks `state.actioned_by === actor.id` |
| User case notes | — | `user_case_notes` table + 4 routes + UserDetail tab | Migration 056 + supabase variant (RLS deny-all) |
| Deeper user timeline | 3 tabs (history/reports/moderation) | 4 tabs (+ notes) | Unified chronological timeline **not** built |
| Search by email | username/numeric ID only | + email substring when `@` present | Result card shows email |
| Report/appeal bulk tools | — | — | **deferred** |
| Split feedback/bug queues by type | — | — | **deferred** |

### Wave 4 — curated ops commands — **COMPLETE (narrow)**

| Strategy item | Before | After | Notes |
| --- | --- | --- | --- |
| Command registry abstraction | — | **not built** | Two commands too few to justify the abstraction. Direct routes with service-layer bounds. |
| Reap stale embed jobs | script only (`scripts/reapStaleEmbedJobs.js`) | `POST /ops/reap-embed-jobs` dry-run default, 5–720 min bound | service owns logic |
| Cleanup auth onboarding | script only | `POST /ops/cleanup-auth-onboarding` dry-run default, 1–365 day bound | service owns logic |
| 7 other named commands (backfill moderation, daily stats, retention cleanup, requeue embed jobs, seed promotion/fetch) | scripts only | scripts only | **deferred** per strategy's own "start narrow" instruction |
| Per-command: param schema + dry-run + preview + audit + run log + summary | — | dry-run ✅, audit ✅, summary ✅, param schema via service clamps (not declarative), **no run ledger** | |

### Wave 5 — architecture + verification — **PARTIAL, BY DESIGN**

| Strategy item | Before | After | Notes |
| --- | --- | --- | --- |
| Split `privilegeRouter.js` by domain | 2872 lines monolith | Extracted `/ops/*` into `router/opsRouter.js` as first subrouter; main dropped to 3097 lines (after +225 new routes) | Proof of composition-root pattern; remaining split deferred until tests exist |
| Split `adminOpsService.js` by domain | 1266 lines | 1354 lines, unsplit | **deferred** — same reason as router split |
| Backend integration tests for privileged routes | 0 | 0 | **deferred** — no test framework installed in repo |
| Command contract tests | 0 | 0 | **deferred** — same |
| Refresh visual helpers to match real action matrix | Stale (~20 actions, wrong names like `restore_content`, `action_appeal`) | 82 actions, cumulative tier snapshots from ACTION_TIERS | Playwright run not executed this session |
| Replace `PRIV_PORTAL_API_PATH` regex | monolithic regex in routes.js | **unchanged** | **deferred** |

#### Why the router/service split was not force-completed

Three reasons, in order of weight:

1. **No safety net.** There are zero unit or integration tests covering the
   privileged router or its services. Moving ~3000 lines of route code across
   files without tests is the canonical way to introduce silent auth /
   middleware-ordering regressions. The existing file imports ~25 modules —
   `crypto`, `supabase`, `repository`, `appealService`, `seedAssetModerationService`,
   `policyService`, `systemSettings`, `adminOpsService`, etc. — any bad split
   will touch many of them.
2. **The strategy itself sequences it this way.** `§3.E` of the plan
   (Workstream E) explicitly says *"the larger refactor should wait until the
   new domain boundaries are proven by real features."* Waves 1–4 added those
   features; the boundaries are newly visible. A test-first split will land
   cleaner than a rushed one.
3. **The unblocker is test setup, not more code movement.** Whoever picks this
   up next should install `vitest` + `supertest` + a Supabase mock strategy
   first, lock the current route contract with tests, **then** split.

#### What *was* done structurally

- `privilege/router/opsRouter.js` exists and works. It proves the inheritance
  pattern: parent router's `csrfCheck` + `privilegeSessionMiddleware` run
  before the sub-router's handlers, so sub-routers don't re-register
  middleware.
- The `portalOpsService` import moved out of the main router entirely.
- Path contract unchanged — `/ops/reap-embed-jobs` and
  `/ops/cleanup-auth-onboarding` still resolve identically.

---

## 4. Security-requirements checklist (strategy §A–F)

| Requirement | Status | Notes |
| --- | --- | --- |
| A. Move auth rate-limit + step-up off process-local memory | ✅ | `shared/rateLimit.js` for throttling; `privileged_sessions` columns for step-up |
| B. Step-up on all high-blast root actions | ✅ | 7 strategy-named routes + 3 newly-introduced sensitive routes |
| C. Strong-approval model (typed ack / required reason / two-person approval) | ❌ deferred | Preview/execute split exists; typed-ack + reason text + two-person approval **not** added |
| D. Persistent command-run ledger table | ❌ deferred | Current state: audit log only; no dedicated `ops_command_runs` table |
| E. Harden IP allowlists (CIDR, IPv6, normalized client-IP, mandatory-on-root) | ⚠️ partial | Edit UI + route landed; CIDR parsing still exact / /32 / /24; mandatory-on-root not enforced at account creation |
| F. Keep dangerous power curated, not arbitrary | ✅ | No shell, SQL console, secret editing, or migration runner introduced |

---

## 5. Paper-permissions audit (strategy §10)

The original report flagged 11 actions in the policy gate with no route/UI.
Post-wave state:

| Action | Implemented now? |
| --- | --- |
| `override_decision` | ❌ still paper |
| `reverse_mod_decision` | ❌ still paper |
| `reverse_admin_decision` | ❌ still paper |
| `configure_portal_path` | ❌ still paper |
| `set_ip_allowlist` | ✅ backs `POST /accounts/:id/ip-allowlist` |
| `revoke_sessions` | ✅ backs `POST /sessions/:id/revoke` |
| `export_audit` | ❌ still paper |
| `backfill_moderation` | ❌ still paper |
| `view_user_mod_record` | ❌ still paper |
| `view_platform_config` | ❌ still paper |
| `view_admin_root_audit` | ❌ still paper |

**2 of 11** resolved. The remaining 9 exaggerate system completeness and
should be either implemented or removed from `ACTION_TIERS`.

---

## 6. Production readiness assessment

This is the direct answer to "is the portal ready for day-to-day operations in
production?" Short form: **no, not yet.** The hardening pushed it from
"capability-wide but not cluster-safe or observable" to "cluster-safe with
genuine observability", but several gates that must be cleared before a team
can rely on the portal without fallback to shell/scripts are still open.

### 6.1 What "production-ready for day-to-day ops" means here

The bar is not "does it work" — it does. The bar is: **can a rotating on-call
operator use this portal alone, under load and under incident pressure,
without needing to SSH into the app server or run arbitrary scripts?**

That bar decomposes into five gates:

- **Gate A — Safety.** Dangerous actions cannot be fat-fingered; all mutations
  audit; step-up covers every high-blast path; session/IP controls are real.
- **Gate B — Visibility.** Operators can tell what is broken *before* a user
  complaint; health is real, not inferred from config presence.
- **Gate C — Verifiability.** The code claims behaviors that tests actually
  prove; silent regressions during future changes are caught.
- **Gate D — Recovery.** When something goes wrong, there is a curated
  repair command in the portal for the common cases, with history and rollback
  state visible.
- **Gate E — Operability.** Runbooks exist. Incident drills have been run.
  Alerting points at portal endpoints. The portal itself is monitored.

### 6.2 Gate status after this run

| Gate | Status | Evidence |
| --- | --- | --- |
| A. Safety | **~80% there** | Step-up on 13 routes ✅; session revoke ✅; IP allowlist edit ✅; target-tier asymmetry ✅. Missing: typed-ack + reason text on platform-mode switches; two-person approval on highest-blast; CIDR/IPv6 for allowlists. |
| B. Visibility | **~70% there** | Real dependency pings ✅; auth signals ✅; queue depth ✅. Missing: Verse embedding job depth + stale count as standing fields; worker heartbeat; seed promotion / daily stats run timestamps; server `/health` upgrade. |
| C. Verifiability | **~5% there** | Build passes; `node --check` passes; visual helpers refreshed. Missing: **every form of automated behavior verification** — no unit tests, no integration tests, no contract tests for ops commands, no step-up token lifecycle tests, no rate-limit tests. Playwright visual suite exists but was not run this session and will need spec updates to exercise the new flows. |
| D. Recovery | **~25% there** | 2 ops commands landed (reap stale embed jobs, cleanup auth onboarding). Missing: backfill moderation state, recompute daily stats, retention cleanup (activity/inbox), requeue embed jobs, seed promotion, release expired reservations, cleanup expired backer reservations. No `ops_command_runs` ledger — only audit log. |
| E. Operability | **~10% there** | Audit log writes on every mutation ✅. Missing: incident runbooks, on-call paging that points at portal endpoints, portal-uptime monitoring, drill history, rollback procedures per command, rate-limit breach alerting. |

### 6.3 Must-have before the portal is trusted alone in production

In strict priority order. Each item is a concrete deliverable, not a theme.

1. **Apply migration `056_user_case_notes.sql`** against production Supabase.
   Until this runs, the notes UI errors on first load for any user.
2. **Install a test framework and write the first tests.** `vitest` at repo
   root. First coverage targets:
   - step-up enforcement: confirm 403 `step_up_required` for each of the 13
     step-up-gated routes without a valid token; confirm success with one;
     confirm token is single-use (second call 403).
   - session revoke target-tier asymmetry: admin cannot revoke admin or root
     sessions.
   - IP allowlist edit target-tier asymmetry: same.
   - appeal authority gate: mod blocked from acting on an appeal whose
     underlying decision was actioned by another mod; permitted when
     `actioned_by === actor.id`.
   - rate limit: Redis path increments; memory fallback engages only when
     `REDIS_URL` is unset.
3. **Run the Playwright visual suite** (`npm run portal:test:visual`) end-to-end
   and fix anything that breaks under the new helpers. Add specs for session
   revoke, allowlist edit, case notes, and the two ops commands. Green suite
   is a merge gate.
4. **Provision Redis in production env.** Rate-limiting quietly falls back to
   memory without `REDIS_URL`, which re-introduces the multi-instance
   brute-force bypass this hardening was meant to close. Deploy config must
   set it.
5. **Configure session store for multi-instance deploys.** Confirm the session
   cookie store is shared (DB-backed or Redis-backed). Review what happens
   when an operator's step-up is issued on instance A and consumed on
   instance B — must succeed.
6. **Implement or remove the 9 remaining paper permissions.** Leaving them
   lies about completeness to future operators and auditors.
7. **Real CIDR + IPv6 parsing for IP allowlists.** `privilegeAuthService.js`
   currently accepts only exact / /32 / /24. Use a library (e.g.
   `ipaddr.js`). Without this, the allowlist editor is misleading — operators
   can type a /16 and it will silently never match.
8. **Mandatory allowlist on root accounts** (and probably admin). Enforce at
   account-creation and block login attempts from outside the list with a
   distinct audit event.
9. **Server-side bounds confirmation.** Every ops command service clamps its
   inputs — reconfirm each route passes user input to the service unchanged
   (no pre-clamp sanitization that would widen bounds). This is a code-read
   audit, not new code.
10. **Backup & rollback for destructive ops.** Before `reap-embed-jobs` or
    `cleanup-auth-onboarding` execute, capture affected rows to a
    pre-delete/pre-mutate artifact (or confirm the source table has
    point-in-time recovery in Supabase). Current code has no pre-mutate
    snapshot.

### 6.4 Strongly-recommended before going fully live

These are not hard blockers but should land before operators depend on the
portal for incident response:

11. **Persistent `ops_command_runs` ledger table.** Capture `command_key,
    actor, tier, params, dry_run, started_at, completed_at, status,
    summary, error`. UI: history panel on ReadinessScreen or a new
    `OpsHistoryScreen`. Feeds incident debugging.
12. **Strong-approval UI: typed acknowledgement + required reason text** on
    platform-mode switches and blast commands. The strategy called this out;
    the UI still goes to step-up alone.
13. **Two-person approval** on the highest-blast commands
    (`platform_kill_switch`, `export_audit`, `backfill_moderation`,
    `generate_backer_code_batch`). Design: one operator arms, a second
    operator confirms within 10 minutes; audit event ties both actors.
14. **Verse pipeline observability.** Add to the readiness snapshot:
    - `verse_embedding_jobs` queue depth, stale count, error count
    - seed embedding job stats
    - last successful daily stats run timestamp
    - embed worker heartbeat / last seen
15. **Server `/health` real-ping parity** with portal readiness. Same
    Redis + Supabase pings so external uptime monitors see the truth.
16. **Ops command catalog expansion** to 6–8 curated commands covering:
    - backfill moderation state (dry-run-first)
    - recompute verse daily stats
    - retention cleanup (activity + inbox)
    - requeue embed jobs
    - release expired reservations
    - cleanup expired backer-code reservations
17. **Router and service decomposition.** Once tests exist, split
    `privilegeRouter.js` into `accountsRouter`, `fulfillmentRouter`,
    `systemRouter`, `moderationRouter`, `appealsRouter`, `observabilityRouter`.
    Split `adminOpsService.js` along `platformReadinessService`,
    `reservationOpsService`, `backerOpsService`. Each step gated on tests
    green before and after.
18. **Monitor the portal itself.** Alerts for: privilege_denied rate spike,
    login-failure rate spike, step-up-issue/consume divergence, session count
    anomaly, readiness endpoint 500 rate. Today the portal generates these
    signals in audit/readiness but nothing consumes them.

### 6.5 Nice-to-have post-launch

19. **Unified user timeline** tab combining reports, moderation events,
    appeals, case notes.
20. **Bulk resolve/escalate** on reports and appeals.
21. **Split feedback/bug queues** by product-vs-system classification.
22. **Replace `PRIV_PORTAL_API_PATH` regex** in `routes.js` with a less brittle
    mount pattern.
23. **Moderation macros / canned dispositions / notification templates** for
    mod efficiency.

### 6.6 Readiness verdict

- **Safe to use for active moderation and fulfillment today**, with caveat
  that the notes UI requires migration 056 applied first and visual tests
  haven't been re-run.
- **Not yet safe to rely on as the sole operational control plane.** Items
  #1–#10 above are the narrowest set of gates that must close first. Items
  #11–#18 are the "trust this during a 3 AM incident" set and should close
  before on-call relies on the portal instead of shell.
- **The step-up and cluster-safety story is genuinely closed** (was the
  biggest structural risk in the starting audit). The remaining gaps are
  verification, recovery breadth, and operability practice — not security
  primitives.

---

## 7. Deferred work — concrete reopening list

Consolidated ordering from §6.3–§6.5, re-grouped by owning workstream for a
future agent:

**Workstream A (verification — blocker for everything else):**
- install vitest + supertest + Supabase mock strategy
- contract tests for step-up enforcement on all 13 gated routes
- contract tests for target-tier asymmetry (session revoke, allowlist)
- contract tests for appeal-own-authority gate
- contract tests for rate-limit Redis/memory behavior
- Playwright run + new visual specs (sessions, allowlist, notes, ops)

**Workstream B (architecture, gated on A):**
- split `privilegeRouter.js` into 5–6 domain sub-routers
- split `adminOpsService.js` into domain services
- replace `PRIV_PORTAL_API_PATH` regex

**Workstream C (security hardening):**
- real CIDR + IPv6 parsing in `privilegeAuthService.js`
- mandatory allowlist on root/admin account creation
- typed-ack + reason-text UI on platform-mode switches and blasts
- two-person approval on the 4 highest-blast root commands
- implement or remove 9 remaining paper permissions

**Workstream D (observability depth):**
- Verse embedding / seed / daily-stats / worker-heartbeat fields in readiness
- server `/health` real-ping parity
- portal-level alerting on audit-signal anomalies

**Workstream E (operations breadth):**
- `ops_command_runs` ledger table + history UI
- 6 new ops commands (backfill moderation, recompute stats, retention cleanup,
  requeue embed, release expired reservations, cleanup backer reservations)
- pre-mutate snapshot/rollback pattern for destructive commands
- runbooks + incident drill for each ops command

**Workstream F (UX polish — post-launch):**
- unified user timeline tab
- bulk resolve/escalate
- feedback/bug queue split
- moderation macros / templates

---

## 8. Verification performed in this run

- `npm run build` in `rora-admin-portal` — clean, 473.53 kB bundle, 0 errors.
  Ran twice: once mid-Wave-4, once post-Wave-5.
- `node --check` on `privilegeRouter.js` and
  `privilege/router/opsRouter.js` — both pass after the ops extraction.
- Manual cross-check that `portalOpsService` import no longer appears in the
  main router after extraction.
- Manual trace of middleware inheritance: parent router calls `router.use(csrfCheck)`
  on line 190 and `router.use(privilegeSessionMiddleware)` on line 191; the
  ops sub-router is mounted after those, so every request through it runs
  both middlewares before hitting the sub-router's handlers.
- No automated behavior tests were run because none exist in the repo.

---

## 9. Honest limits of what this run can claim

- Nothing here has been exercised by an automated integration test. The
  correctness argument for each changed route is "existing pattern + narrow
  change + syntax check + production bundle build." For a control plane with
  the blast radius described in §0, that is not sufficient — it is why §6.3
  lists the test framework as priority #2 after applying the migration.
- The migration `056_user_case_notes.sql` was authored but **not applied**
  this session. The notes UI will 500 against any environment where the
  migration hasn't run.
- The Playwright visual suite (`npm run portal:test:visual`) was not executed.
  The helper-matrix refresh is likely sufficient for the existing specs, but
  that is a claim until the run is green.
- The `/users/search` email path is not rate-limited distinctly from username
  search. If email substring queries become cheap enumeration, tighten.
- The session-revoke target-tier check is enforced; there is no equivalent
  check that an admin cannot revoke *their own* admin session (self-DoS).
  Low blast but documented.
- The step-up token is one-time but the hash column is not cleared on expiry,
  only on consume or overwrite. A background sweep is not strictly required
  (the `step_up_expires_at` guards the compare) but would keep the table
  clean.
- The extension of `adminOpsService.js` added sessions-by-tier counting that
  does N+1 queries (one per tier). Harmless at current scale; flag for the
  observability-depth workstream.

---

## 10. How to replicate this report's conclusions

For an outside reviewer who wants to spot-check:

- Count routes: `grep -n '^router\.\(get\|post\|put\|delete\)' backend-logic/moderationArch/privilege/privilegeRouter.js | wc -l` plus the opsRouter subrouter.
- Confirm step-up coverage: `grep -n 'stepUpVerified\|requireStepUp' backend-logic/moderationArch/privilege/privilegeRouter.js`.
- Confirm rate limit source: `grep -n 'rateLimitKeyed\|shared/rateLimit' backend-logic/moderationArch/privilege/privilegeAuthService.js`.
- Confirm step-up storage: `grep -n 'step_up_token_hash\|step_up_expires_at' backend-logic/moderationArch/privilege/`.
- Confirm paper permissions still exist: `grep -n '^router\..*override_decision\|reverse_mod_decision\|export_audit\|backfill_moderation\|view_user_mod_record\|view_platform_config\|view_admin_root_audit\|configure_portal_path' backend-logic/moderationArch/privilege/privilegeRouter.js` (empty means still paper).
- Confirm the two implemented-now permissions do back routes: same command with `set_ip_allowlist` and `revoke_sessions` (should return matches).
- Confirm no test framework: `find . -name '*.test.*' -not -path '*/node_modules/*'` returns nothing.
- Confirm bundle builds: `npm --prefix rora-admin-portal run build`.
