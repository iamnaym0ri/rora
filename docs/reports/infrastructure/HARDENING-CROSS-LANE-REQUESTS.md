# Hardening — Cross-Lane Requests (Opus → Codex)

Changes the hardening lane needs but does not own, per the ownership contract in
`docs/parkingLot.md`. Nothing here has been applied by Opus.

Status legend: **OPEN** — not yet actioned · **FYI** — no action, awareness only.

---

## 1. FYI — files Opus modified outside `infra/`

Two files were changed that are not in either lane's declared list. Both are
hardening fixes required by §28 of the brief, and both are recorded here so the
commit lane is not surprised by them.

### `backend-logic/shared/rateLimit.js`

Two related defects, one of them a real production bug:

- **Orphaned client on failed init.** `getRedis()` constructed an ioredis client,
  and if `await client.connect()` rejected it dropped the reference without
  calling `disconnect()`. ioredis keeps retrying, so the process ended up holding
  a reconnect loop that nothing could reach or stop. It kept the event loop alive
  and emitted `Unhandled error event` on a cycle. Fixed by disconnecting in the
  catch.
- **No error listener before `connect()`.** An `EventEmitter` with no `error`
  listener throws on emit; the listener was attached after the connect that could
  fail. Moved before.
- **Added `closeRateLimitRedis()`**, exported, idempotent, `quit()` with a
  `disconnect()` fallback.

Impact beyond tests: a Railway deploy that drains the backend previously could
not release this connection either. The fix is additive — no call site changes.

### `backend-logic/tests/*.liveproof.mjs`

`mediaGatewayPrivate` and `delegatedImageClosure` were killed by their runner at
240s with **every assertion already green**. Two causes, both now fixed:
`server.close()` waits on keep-alive sockets that `fetch` never released, and the
rate limiter's ioredis client was never closed. Both now exit 0 in 2–3 s.

`serviceTopology.liveproof.mjs` was updated to the final topology — see item 2.

---

## 2. FYI — the topology contract changed

`serviceTopology.liveproof.mjs` no longer exercises Supavisor **session mode**.
Six of its checks used to fail from Railway because `tag:rora-backend-egress`
is denied `:5432` — the ACL working exactly as designed, reported as red.

The session pool is now removed from the host entirely (no published port), so
those checks could not pass under any correct configuration. They are replaced by
one inverted assertion, **A6**, which fails if `:5432` ever becomes reachable.

Check count went 25 → 16. That is a contract change, not a regression.

---

## 3. OPEN — request: keep `infra/rora-perf/` out of the commit, or mark it clearly

`infra/rora-perf/` is the disposable throughput harness from the performance
phase (raw TCP source/sink + a tsnet client). It carries no credentials and its
temporary Tailnet grant has been removed.

Opus's classification: **ARCHIVE**, not delete. It is the only way to reproduce
the measurements behind the performance verdict, and re-deriving it cost most of
a phase. It should not sit in `infra/` as though it were production
infrastructure.

Suggested: `docs/archive/perf-harness-2026-08/` or `tools/diagnostics/`.
Codex owns the destination; Opus has not moved it.

---

## 4. OPEN — `.claude/settings.local.json` carries a credential-shaped value

`infra/tools/secret_scan.py --all` reports one `url-credential` in
`.claude/settings.local.json`. The file is git-ignored, so it is **not**
commit-eligible and this is not a leak.

Flagged because it sits next to files that people do commit, and because a future
`.gitignore` change would silently make it eligible.

---

## 5. OPEN — the report set has grown and needs archiving judgement

The hardening lane added:

```
docs/reports/infrastructure/OPERATOR-ACTIONS.md
docs/reports/infrastructure/HARDENING-FILE-MANIFEST.md
docs/reports/infrastructure/HARDENING-CROSS-LANE-REQUESTS.md   (this file)
docs/reports/infrastructure/private-data-plane-final-hardening-report.md
```

The first three are **living operational documents**, not phase records — they
should stay current rather than be archived by age. In particular
`OPERATOR-ACTIONS.md` has open items including a **credential to revoke**, and
must not be moved into an archive directory while anything in it is unactioned.

The dated phase reports (`…-pre-change-snapshot-20260831.md`, the private-DNS
report, the performance report) are ordinary archive candidates once superseded —
with one exception: the private-DNS report carries a **correction block** at the
top that the performance report depends on for context. Keep them together.

---

# Pre-Activation Closure — additional requests (2026-08-31, second pass)

## 6. OPEN — apply the 22 `auth.*` continuity decisions to the replication manifest

**File Codex owns:** `infra/standby/database-replication-manifest.yaml`
**Decision record:** `docs/reports/infrastructure/AUTH-CONTINUITY-DECISIONS.md`

All 22 `REVIEW_REQUIRED` entries resolve to **`LOCAL_SUPABASE_INTERNAL`**.
`REVIEW_REQUIRED` should become **0**, and the `exclude_classifications` list
already contains `LOCAL_SUPABASE_INTERNAL`, so the effective publication set does
not change — only the accuracy of the manifest does.

Requested edit: move the 22 entries from the `REVIEW_REQUIRED` block to
`LOCAL_SUPABASE_INTERNAL`, and cite the decision record.

Evidence summary, all measured this session:

- 0 rows in all 22, self-hosted; managed `auth.users` total **0** via the Auth
  admin API.
- **0 of 162** `public` RLS policies reference `auth.uid()`/`auth.jwt()`/`auth.role()`.
- **0** foreign keys from `public.*` into `auth.*`.
- The single `supabase.auth` call site is dead code — unreachable (109/109 rows
  covered by the primary path) and type-incompatible (`getUserById(28)` →
  HTTP 404 `user_id must be an UUID`).
- Rora authenticates with Passport + `express-session` + `connect-pg-simple`
  (`public.session`).

Note `auth.schema_migrations` (76 rows) is **not** one of the 22 and must remain
local — it is GoTrue's own migration ledger, and replicating it would make the
standby misreport its own schema version.

## 7. OPEN — add two continuous assertions to the standby preflight

Both are one-liners and both are the trigger conditions that would re-open
request 6. `scripts/standby/check-schema-drift.sh` is the natural home.

```sql
-- must stay 0: an RLS policy adopting Supabase Auth changes the auth decision
select count(*) from pg_policies where schemaname='public'
  and (qual::text like '%auth.uid()%' or with_check::text like '%auth.uid()%');
```

```
# must stay 0: a managed user appearing changes the auth decision
GET {SUPABASE_URL}/auth/v1/admin/users?page=1&per_page=1  ->  total == 0
```

## 8. FYI — secret-scanner reconciliation is done; the policy is fingerprint-scoped

`infra/tools/secret_scan.py` now carries
`infra/tools/secret-scan-allowances.json`: **13 allowances across 9 files**, each
keyed by `(path, class, sha256(match)[:16])`. Change the value, the file, or move
it, and the allowance stops applying.

Both lanes' candidate sets are now aligned — the password-length threshold was
lowered from 6 to 3 so this scanner sees the same fixtures yours does.

- `secret_scan.py` → **0 blocking findings** (exit 0)
- `secret_scan.py --strict` → **12 raw candidates**, the set to compare against

Two remediations you requested were applied rather than allowanced: the DSN
examples in `private-data-plane-embed-worker-runtime-closure-report.md` and
`private-data-plane-railway-tailnet-integration-report.md` are now symbolic
(a `postgresql://` DSN with symbolic role and password placeholders).

Three were allowanced with reasons rather than rewritten, because the credential
*shape* is the thing under test and removing it would remove coverage:
`safe_diag.py`'s redaction self-test fixtures, `serviceTopology.liveproof.mjs`'s
`${...}` interpolation (no literal exists), and the non-routable
`invalid:invalid@127.0.0.1:1` fixtures. If you would still prefer these rewritten,
say so and I will — but note the redaction tests lose their coverage for that
credential class.

## 9. FYI — files Opus touched in this closure pass

```
infra/tools/secret_scan.py                    allowance system, threshold aligned
infra/tools/secret-scan-allowances.json       new
infra/tools/safe_diag.py                      Accept: application/json on GET
docs/reports/infrastructure/AUTH-CONTINUITY-DECISIONS.md              new
docs/reports/infrastructure/pre-activation-operator-closure-report.md new
docs/reports/infrastructure/OPERATOR-ACTIONS.md                       extended
docs/reports/infrastructure/private-data-plane-embed-worker-runtime-closure-report.md   DSN made symbolic
docs/reports/infrastructure/private-data-plane-railway-tailnet-integration-report.md    DSN made symbolic
docs/reports/infrastructure/private-data-plane-final-hardening-report.md                fixture reference made symbolic
```

No `infra/standby/`, `scripts/standby/`, `tools/standby/`, `docs/archive/` or
`/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/reports/repository-cleanup/` file was modified.
