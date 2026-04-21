# Admin Portal — Foundation Layer Batch Report

Date: 2026-04-20
Scope: `docs/instructions.md` — "heavy-lifting logic + foundational wiring"
pass. Follow-on to `admin-portal-expansion-execution-report-2026-04-20.md`.
Branch: `main`

This report documents the architectural-foundation batch that sits on top of
the five-wave expansion already in the repo. It adds action-bound execution
authorization, a persistent ops-run ledger, a shared preflight/safety layer
for dangerous privileged mutations, readiness truth about degraded protection
modes, and a contract-test harness — then proves the pattern by wiring four
representative flows and leaves the fan-out work for Codex.

---

## 1. Catch-up summary from repo artifacts

### Documents read
- `docs/reports/admin-portal-control-layer-expansion-2026-04-20.md` (primary plan)
- `docs/reports/admin-portal-expansion-execution-report-2026-04-20.md` (five-wave execution)
- `docs/reports/admin-portal-audit-resolution-2026-04-19.md`
- `docs/admin-portal-audit-2026-04-19.md`

### Code areas inspected before writing
- `backend-logic/moderationArch/privilege/privilegeRouter.js` (~3100 lines)
- `backend-logic/moderationArch/privilege/privilegeAuthService.js`
- `backend-logic/moderationArch/privilege/privilegeManagementService.js`
- `backend-logic/moderationArch/privilege/privilegePolicyGate.js`
- `backend-logic/moderationArch/privilege/privilegeSessionMiddleware.js`
- `backend-logic/moderationArch/privilege/privilegeAuditService.js`
- `backend-logic/moderationArch/privilege/router/opsRouter.js`
- `backend-logic/roraArch/services/adminOpsService.js`
- `backend-logic/shared/rateLimit.js`
- `backend-logic/migrations/055_privileged_session_step_up.sql`
- `backend-logic/migrations/056_user_case_notes.sql`
- `backend-logic/tests/confidence.mjs`

### Drift from report vs. repo at start of batch
The five-wave report is an accurate map. One structural claim — "`adminOpsService.js`
is still a single 1354-line file" — remains true; this batch does not split it.
The report's §6.4 recommendation #11 (persistent `ops_command_runs` ledger) and
§7 Workstream C (action-bound authorization, typed-ack) were **explicitly
listed as deferred**; this batch closes the first two and lays the hook for
the rest.

### Reconstructed current-state truth

| Subsystem | State before batch | Source |
| --- | --- | --- |
| Step-up authorization | Session-level token (`privileged_sessions.step_up_token_hash`), 5-min TTL, one-time | migration 055 |
| Action-bound authorization | Not present | — |
| Ops run ledger | Not present (audit log only) | — |
| Shared preflight/safety helper | Not present (rules duplicated in-line) | — |
| Readiness degraded-mode truth | Dependency pings only (Redis/Supabase), no synthesis | `adminOpsService.getPlatformReadinessSnapshot` |
| Privileged session invalidation seam | Ad-hoc (`authService.invalidateAllSessions` called by each site) | — |
| Test framework | None; only `tests/confidence.mjs` (imperative asserts) | — |

---

## 2. Executive summary

**New foundation added (5 pieces):**

1. **Execution-intent service** — single-use action-bound tokens, canonical
   scope hashing, preview-fingerprint binding, timing-safe compare, structured
   denial codes. Plaintext returned once, only sha256 stored.
2. **Ops run ledger** — durable `privileged_ops_runs` table with started/
   succeeded/failed lifecycle, scope snapshot, scope hash, preview fingerprint,
   intent linkage, cheap correlation id.
3. **Privilege safety guard** — centralizes target-tier asymmetry, self-target,
   self-session-revoke, execution-intent eligibility, and the canonical
   privileged-session invalidation hook.
4. **Readiness protection-mode rollup** — `protections` block on the readiness
   snapshot stating overall mode (`full` / `degraded` / `unsafe`), throttling
   backend, step-up store state, intents/ledger presence, and a
   `degradedReasons` list.
5. **Contract test harness** — `backend-logic/tests/privilegeContract.mjs`, 25
   canonical proofs covering scope canonicalization, safety-guard denials, and
   protection-mode synthesis; wired into `npm run test:privilege`.

**Representative flows converted (4 routes):**

| Route | Action key | Gates applied | Ledger | Session invalidation |
| --- | --- | --- | --- | --- |
| `POST /fulfillment/reservations/confirmation-blast/execute` | `execute_username_confirmation_blast` | intent-or-step-up | ✅ | — |
| `POST /fulfillment/reservations/reopen-blast/execute` | `execute_username_reopen_blast` | intent-or-step-up | ✅ | — |
| `POST /fulfillment/backer-codes/generate` | `generate_backer_code_batch` | intent-or-step-up | ✅ | — |
| `POST /sessions/:sessionId/revoke` | `revoke_sessions` | intent-or-step-up + target-tier + self-session | ✅ | via safety-guard hook |
| `POST /accounts/:accountId/ip-allowlist` | `set_ip_allowlist` | intent-or-step-up + target-tier | ✅ | via safety-guard hook |

(Confirmation-blast had been wired before this conversation resumed; the other
four were converted in this batch.)

**Deliberately left for Codex:**

- Fan-out of the intent-or-step-up pattern to the remaining step-up-gated
  routes (policy activate, emergency state, signup-mode, waitlist-url,
  backer-claim-mode, email-sender-mode, credential-reset).
- Typed-acknowledgement / required-reason UI on platform-mode switches.
- Two-person approval for the highest-blast commands.
- DB-touching integration tests (issueIntent/consumeIntent paths require a
  Supabase stub strategy).
- Router decomposition (strategy sequenced behind tests; this batch added the
  tests but not the split).

---

## 3. Design decisions

### 3.1 Action-bound authorization — dedicated intent table, not an evolved session row

**Chosen model:** new `privileged_execution_intents` table, plaintext token
returned once, only sha256 stored, single-use via conditional update
(`is('consumed_at', null)`), bound to action + actor + session + scope_hash +
optional target + optional preview fingerprint + expiry.

**Why not evolve the session row:** session-bound step-up is already encoded
as `step_up_token_hash` on `privileged_sessions`. Multiplexing one slot for
one action at a time would couple unrelated actions (pair intent with
action A + step-up with action B → one clobbers the other) and make
concurrency reasoning harder. A dedicated intents table cleanly supports
multiple in-flight intents per session, explicit lifecycle
(issued/consumed/expired), and per-intent audit rows without overloading the
session primitive.

**Why scope hashing is canonical:** two operators reviewing "the same" scope
must produce the same hash regardless of key ordering. `canonicalizeScope`
sorts object keys recursively, preserves array order (semantic), rejects
`NaN`/`Infinity`, and omits `undefined`. Scope mismatch is one of eight
structured denial codes.

**Transitional fallback:** `requireExecutionIntentOrStepUp` in the router
accepts a bare `stepUpToken` when no `intentToken` is present, and writes an
`execution_intent_fallback` audit event. Once the frontend is migrated,
Codex can drop the fallback in one commit and the action becomes strictly
intent-bound.

### 3.2 Ops run ledger — append-only lifecycle, not a state machine

**Chosen model:** three states (`running` → `success` | `failed`), no resume
semantics, no mid-run update path. `startRun` inserts, `completeRun`/`failRun`
finalize.

**Correlation id:** sha256 of `(commandKey | actorId | scopeHash |
minute-bucket)`, 32 hex chars. Cheap idempotency key visible in the ledger;
two genuine duplicate submits within the same minute share a correlation id,
making "double-click" vs. "retry from different operator" a one-column query.

**Intent linkage:** when the intent path is taken, `attachIntentToRun` stores
`run_id` on the intent row so `consumed_by_run_id` is queryable. This is how
an auditor answers "did this intent actually authorize a run?" without joining
through multiple tables.

### 3.3 Preflight/safety layer — thin, action-labeled, structured denials

`privilegeSafetyGuard.js` is intentionally not a policy engine. It is four
helpers (target-tier asymmetry, self-target, self-session-revoke, intent
eligibility) plus one hook (`invalidatePrivilegedSessionsFor`). Every denial
throws `PrivilegeSafetyError` with a specific `code`, so the audit log can
tell "tried to self-DoS" from "target above authority" from "unrecognized
action." Policy-gate (`assertCan`) runs first for the tier check; the safety
guard runs after for mutation-specific guards. They do not overlap.

The session-invalidation hook is the single seam through which any
privilege-relevant state change routes. IP allowlist edit and session revoke
use it in this batch; Codex can fan out role-downgrade, password-reset,
TOTP-reset, and suspend through the same call so the invalidation contract
stays authoritative in one place.

### 3.4 Readiness protection truth — one mode + reason list, not a dozen booleans

`summarizeProtectionState` rolls up five inputs (redis health, supabase
health, intents table present, runs table present, and derived step-up store
state) into:

- `mode` — `full` | `degraded` | `unsafe`
- named sub-states — `throttling`, `stepUpStore`, `executionIntents`, `opsLedger`
- `degradedReasons` — array of short tokens (e.g., `rate_limit_memory_fallback`,
  `execution_intents_table_missing`) that a future alerting rule can match on

The `unsafe` tier is reserved for cases where a load-bearing table is missing
or Supabase itself is unreachable — i.e., the action-bound authorization
contract cannot be enforced at all. An operator reading the portal knows
immediately whether it is the protection contract that is broken vs. a side
dependency that is optional.

### 3.5 Test harness — no framework install, matches repo convention

`backend-logic/tests/confidence.mjs` is the existing test file; it uses plain
`node`, imperative asserts, and no deps. Installing `vitest` + `supertest`
would have introduced 120+ transitive packages and a configuration footprint
for 25 tests — rejected as over-investment for this batch. The new
`tests/privilegeContract.mjs` follows the exact same shape, so Codex can
either grow it in-place or migrate to vitest later when integration tests
are added.

The tests cover only pure contract surface (canonicalization, safety-guard
denials, protection-mode rollup). The DB-touching paths — `issueIntent`,
`consumeIntent`, `startRun`, `completeRun`, `failRun`, and
`invalidatePrivilegedSessionsFor` — require a Supabase stub strategy that is
deliberately out of this batch's scope and listed as Workstream A-1 in §10.

---

## 4. Files changed

### Backend (service / router layer)
- **new** `backend-logic/moderationArch/privilege/executionIntentService.js` — issue/consume/attach + canonicalization + hashing
- **new** `backend-logic/moderationArch/privilege/opsRunLedgerService.js` — start/complete/fail + recent queries + correlation id
- **new** `backend-logic/moderationArch/privilege/privilegeSafetyGuard.js` — target-tier/self-target/self-session/intent-eligibility + session-invalidation hook
- **modified** `backend-logic/moderationArch/privilege/privilegeRouter.js` — imports new services; adds `/auth/execution-intent/issue` route; adds `requireExecutionIntentOrStepUp` helper; converts four representative flows (reopen-blast, backer-code generate, session revoke, IP allowlist) to the new pattern; confirmation-blast already used this pattern before this conversation resumed
- **modified** `backend-logic/roraArch/services/adminOpsService.js` — adds `summarizeProtectionState` (exported for tests); extends readiness snapshot with `schema` and `protections` blocks

### Frontend
- **modified** `rora-admin-portal/src/screens/ReadinessScreen.jsx` — adds "Protection mode" panel rendering the new `protections` block with per-sub-state tones and a `degradedReasons` line

### Migrations
- **new** `backend-logic/migrations/057_privileged_execution_intents.sql`
- **new** `supabase/migrations/20260420000057_privileged_execution_intents.sql`

Both copies create `privileged_execution_intents` and `privileged_ops_runs`
with deny-all RLS. See §5 for exact columns.

### Tests
- **new** `backend-logic/tests/privilegeContract.mjs` — 25 tests, all passing
- **modified** `backend-logic/package.json` — adds `npm run test:privilege`

---

## 5. Schema and migration changes

### `privileged_execution_intents`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | BIGSERIAL PK | |
| `intent_token_hash` | TEXT UNIQUE | sha256 of the plaintext |
| `action_key` | TEXT | matches `ACTION_TIERS` key |
| `target_type` / `target_id` | TEXT / TEXT | optional, string-coerced |
| `scope_hash` | TEXT | sha256 of canonicalized scope |
| `preview_fingerprint` | TEXT | optional, sha256 of canonicalized preview |
| `issued_by_account_id` | BIGINT FK `privileged_accounts` | ON DELETE CASCADE |
| `issued_by_session_id` | BIGINT FK `privileged_sessions` | ON DELETE CASCADE |
| `issued_at` / `expires_at` / `consumed_at` | TIMESTAMPTZ | |
| `consumed_by_run_id` | BIGINT | nullable, linked after `startRun` |

Indexes: `(expires_at) WHERE consumed_at IS NULL`,
`(issued_by_account_id, issued_at DESC)`,
`(action_key, issued_at DESC)`. RLS enabled, no policies = deny-all.

### `privileged_ops_runs`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | BIGSERIAL PK | |
| `command_key` | TEXT | stable action/command identifier |
| `actor_account_id` / `actor_tier` | BIGINT / TEXT | `actor_account_id` ON DELETE RESTRICT |
| `scope` | JSONB | raw snapshot |
| `scope_hash` / `preview_fingerprint` | TEXT / TEXT | |
| `intent_id` | BIGINT FK `privileged_execution_intents` | ON DELETE SET NULL |
| `dry_run` | BOOLEAN | |
| `started_at` / `completed_at` | TIMESTAMPTZ | |
| `status` | TEXT | `running` \| `success` \| `failed` |
| `summary` / `error` | JSONB / JSONB | |
| `ip_address` / `session_id` / `correlation_id` | TEXT / BIGINT / TEXT | |

Indexes: `(command_key, started_at DESC)`,
`(actor_account_id, started_at DESC)`,
`(status, started_at DESC) WHERE status = 'running'`. RLS deny-all.

**Applied?** Migrations are authored only, not applied this session. The notes
migration `056_user_case_notes.sql` remains unapplied from the prior batch and
now migration `057_privileged_execution_intents.sql` joins it. Both must run
against production Supabase before the portal is deployed.

---

## 6. Representative route/flow coverage

Five routes now live on the new pattern (confirmation-blast was already wired
before this conversation; the other four were converted in this batch):

1. **confirmation-blast execute** — chosen as the canonical bulk-external-email
   action. Already wired.
2. **reopen-blast execute** — chosen as a parallel blast-style action with a
   different scope shape (`limit`, `days`). Proves the pattern generalizes
   across scopes.
3. **backer-code generate** — chosen as the credential-generation shape. Scope
   is `count`/`tier`/`source`. Different target semantics than the blasts.
4. **session revoke** — chosen as the privileged-account security mutation.
   Exercises all four safety-guard helpers:
   `assertCan('revoke_sessions', { targetTier })`,
   `assertTargetTierAsymmetry` (defense-in-depth behind the policy gate),
   `assertNoSelfSessionRevoke`, and
   `invalidatePrivilegedSessionsFor`.
5. **IP allowlist edit** — chosen as the second privileged-account mutation.
   Exercises `assertTargetTierAsymmetry` and
   `invalidatePrivilegedSessionsFor`.

The pattern is the same every time: `assertCan` → safety-guard preflight →
`requireExecutionIntentOrStepUp` → `startRun` → do the mutation → audit +
`completeRun` on success / `failRun` on error. Fan-out to the remaining
step-up routes is mechanical (§10 Workstream A-2).

---

## 7. Tests added and run

### Added
- `backend-logic/tests/privilegeContract.mjs` — 25 tests:
  - 6 on `canonicalizeScope` / `hashScope` / `hashPreviewFingerprint`
  - 6 on `assertTargetTierAsymmetry` (root/admin/mod cells)
  - 3 on `assertNoSelfTarget`
  - 2 on `assertNoSelfSessionRevoke`
  - 2 on `requiresExecutionIntent` whitelist
  - 1 on `PrivilegeSafetyError` shape
  - 5 on `summarizeProtectionState` (full / degraded variants / unsafe variants)

### Commands run this session
```
cd backend-logic
npm run check:syntax                          # pass
node --check moderationArch/privilege/privilegeRouter.js   # pass
node --check moderationArch/privilege/executionIntentService.js   # pass
node --check moderationArch/privilege/opsRunLedgerService.js      # pass
node --check moderationArch/privilege/privilegeSafetyGuard.js     # pass
node --check moderationArch/privilege/router/opsRouter.js         # pass
node --check roraArch/services/adminOpsService.js                 # pass
node tests/privilegeContract.mjs              # 25/25 pass
node tests/confidence.mjs                     # 8/9 pass (1 pre-existing RLS inventory fail unrelated)
```

### What remains untested
- `issueIntent` / `consumeIntent` DB paths (need Supabase stub)
- `startRun` / `completeRun` / `failRun` DB paths (same)
- `invalidatePrivilegedSessionsFor` DB path (same)
- End-to-end HTTP through `requireExecutionIntentOrStepUp` (needs supertest)
- Readiness snapshot full-path from route to DB (same)

All listed under §10 Workstream A-1.

---

## 8. Build / verification checks

- `npm run portal:build` (admin portal) — clean, `474.61 kB` bundle,
  `23.20 kB` CSS, built in 6.26s. No errors.
- `npm run check:syntax` (backend) — pass.
- `node --check` on every new/touched file — pass.
- `npm run test:privilege` — 25/25 pass.
- `npm run test` (existing confidence) — 8/9 pass; the single failure is the
  pre-existing RLS migration inventory check (`20260316000016_rora_rls.sql`)
  and is unrelated to this batch. Flag: confidence.mjs currently expects a
  sequence that doesn't match what's in `supabase/migrations/` — left for a
  separate cleanup.

No manual UI verification was performed this session — visual-spec run is
listed as a Codex follow-up.

---

## 9. Risks and assumptions

### Environment
- **Migration 057 not applied.** `privileged_execution_intents` and
  `privileged_ops_runs` tables do not exist in any deployed environment yet.
  Until applied, every execute-path converted in §6 will 500 on the first DB
  write. Migration 056 (notes) also remains unapplied from the prior batch.
- **REDIS_URL must be set in production.** Without it, `protections.mode`
  degrades to `degraded` with reason `redis_unconfigured` — correctly
  reported, but the underlying throttle falls back to per-process memory.
- **Supabase service-role key required.** The `privileged_execution_intents`
  and `privileged_ops_runs` tables are RLS deny-all by design; they must be
  written by service-role, not by any anon/authenticated client.

### Dependency
- The `consumed_at IS NULL` conditional update is the single-use primitive.
  It relies on Supabase's `update().eq().is().select().maybeSingle()`
  returning `null` on a missed row. Confirmed against Supabase v2 JS docs;
  flagged as a review point.
- `attachIntentToRun` is a best-effort update that swallows errors; the intent
  still records its consumption via `consumed_at`, so a failed link only
  affects the "which run used this intent" cross-reference, not the
  single-use guarantee.

### Still-open degraded modes
- Admin cannot revoke **their own** admin session (self-DoS guard), but there
  is no equivalent guard for a root revoking a **different** root's session
  when only one root remains. The tier-asymmetry rule permits it, and the
  hard-cap check lives on creation not revocation.
- Preview fingerprint binding is enforced only when the intent was issued
  with one. An intent issued without a preview accepts any execute payload.
  This is intentional (dry-run-less flows still want intents) but documented.
- `failRun` does not retry on Supabase errors; a failed ledger finalize leaves
  the run in `running` status until a background sweep (not yet built).

---

## 10. Codex follow-up pack

Concrete, ordered tasks. Each task is one-shot safe for an automated agent
once the earlier dependency closes.

### Workstream A — verification depth
1. **Install `vitest` + `supertest`** at `backend-logic/` and add a Supabase
   stub. Start with a minimal mock of `supabase.from(...).insert(...).select(...).single()`
   and its update variants — enough to exercise `issueIntent` / `consumeIntent` /
   `startRun` / `completeRun` / `failRun`.
2. **Integration-test each of the four newly-converted routes.** For each:
   - reject without intent and without step-up
   - accept with a valid step-up (fallback path), audit event emitted
   - accept with a valid intent, audit + ledger both populated
   - reject on replayed intent (second consume → 403)
   - reject on scope mismatch (execute with different limit than intent)
   - reject on target/action/session mismatch
3. **Fan out the pattern** to the step-up-gated routes still on the legacy
   `requireStepUp(...)` helper: platform-mode switches (signup-mode,
   waitlist-url, backer-claim-mode, email-sender-mode), credential-reset,
   emergency state, policy-activate. Each conversion is mechanical after §6.
4. **Add visual specs** for the new UI surface:
   `rora-admin-portal/tests/visual/` — cover the Protection-mode readiness
   panel, the session-revoke inline flow, and the IP-allowlist edit flow.

### Workstream B — architecture (gated on A)
5. Split `privilegeRouter.js` into domain sub-routers
   (`accountsRouter`, `fulfillmentRouter`, `systemRouter`,
   `moderationRouter`, `appealsRouter`, `observabilityRouter`) following the
   `opsRouter` pattern. Run Workstream A-2 test battery before and after.
6. Split `adminOpsService.js` along the domain lines (`platformReadinessService`,
   `reservationOpsService`, `backerOpsService`).

### Workstream C — strong-approval UX
7. **Typed-acknowledgement + required-reason** on platform-mode switches and
   blast commands. The intent issue payload already accepts `previewPayload`;
   bind the typed string and reason into it so the hash changes if the text
   changes.
8. **Two-person approval** on the highest-blast commands
   (`platform_kill_switch`, `export_audit`, `backfill_moderation`,
   `generate_backer_code_batch`). Design: intent issue requires one actor,
   `consumeIntent` requires a different actor with a corroborating intent;
   audit event ties both.

### Workstream D — invalidation fan-out
9. Route the following through `privilegeSafety.invalidatePrivilegedSessionsFor`:
   - `suspendAccount` / `revokeAccount`
   - `resetCredentials` (password + TOTP paths)
   - any future role-downgrade
10. Remove the ad-hoc `authService.invalidateAllSessions` call sites once the
    hook owns them; the hook is the only sanctioned invalidation surface.

### Workstream E — protection-mode truth depth
11. Extend `summarizeProtectionState` with:
    - **Verse pipeline health** (embedding queue depth, stale count, worker
      heartbeat) as a separate protection axis
    - **Session store shared-ness** (express-session backend actually
      configured vs. memory default)
    - **CIDR/IPv6 parser capability** (boolean — `false` until
      `privilegeAuthService.ipAllowed` is upgraded)
12. Upgrade `privilegeAuthService.js` IP matching to real CIDR + IPv6 via
    `ipaddr.js`. Flip the readiness flag once deployed.

### Workstream F — ops breadth
13. Build the UI for the ops run ledger (filter by command_key, actor, status;
    latest-first; click-through to audit events for the run).
14. Add 4–6 more curated ops commands (backfill moderation, recompute daily
    stats, retention cleanup, requeue embed jobs, release expired
    reservations, cleanup backer reservations). Each uses the new
    intent+ledger pattern.

### Deployment prerequisites (run once before Codex executes any of the above)
- Apply `backend-logic/migrations/056_user_case_notes.sql`
- Apply `backend-logic/migrations/057_privileged_execution_intents.sql`
- Mirror both to `supabase/migrations/`
- Set `REDIS_URL` in production env

---

## 11. Honest limits

**What this batch does NOT prove:**

- That `issueIntent`/`consumeIntent` behave correctly under concurrent
  consume. The SQL is racey-safe by design (`is('consumed_at', null)`), but
  no integration test yet exercises two simultaneous consumes against the
  same token.
- That the ledger lifecycle cleanly handles long-running commands. A 30-min
  operation that restarts the node process mid-run leaves a row in
  `running` status until manual cleanup — there is no background sweep yet.
- That the protection-mode rollup is complete. It covers the five inputs
  named in the instructions; Codex's Workstream E extends it. The `full`
  verdict means "all known inputs are healthy," not "nothing can be wrong."
- That the transitional step-up fallback in `requireExecutionIntentOrStepUp`
  is ever removed. The `execution_intent_fallback` audit events are the
  signal; Codex must watch and drop the fallback once they go to zero.

**What still blocks "fully trusted sole day-to-day production control plane":**

- Applying migrations 056 + 057 to production.
- Integration tests for the new DB paths (Workstream A-1).
- Fan-out to the remaining step-up routes (Workstream A-3).
- The nine still-paper permissions from the prior batch.
- Real CIDR/IPv6 parsing.
- Typed-ack + two-person approval on the highest-blast paths.
- Runbooks, incident drills, and portal self-monitoring.

This batch closes the architectural gaps in authorization, run history,
preflight safety, and readiness truth. It does not close the operational or
verification breadth gaps — by design, those are Codex's fan-out work.
