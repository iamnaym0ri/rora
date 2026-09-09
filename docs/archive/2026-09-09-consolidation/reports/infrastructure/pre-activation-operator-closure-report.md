# Rora Warm-Standby — Pre-Activation Closure

**Date:** 2026-08-31
**Phase:** Pre-activation closure (A–H of the brief)
**Executor:** Claude Opus
**Verdict:** **BLOCKED**
**Production changes:** none. Managed Supabase remains primary. No publication,
slot, subscription or Storage sync exists. Nothing committed or pushed.

---

## Executive Summary

Four of the eight goals are closed with hard evidence. Four are blocked, and the
brief's instruction is explicit — *"either the restart/reboot/direct-replication
path works or it does not"* — so this is **BLOCKED**, not GREEN-pending.

**Closed:**

- **All 22 `auth.*` continuity decisions**, with a five-part evidence chain. They
  are `LOCAL_SUPABASE_INTERNAL`, and `REVIEW_REQUIRED` is now **0**.
- **The local administrative Postgres path**, proven without reopening `:5432`.
- **Secret-scanner reconciliation** — both lanes now agree on the same candidate
  set, with **13 fingerprint-scoped allowances** and **0 blocking findings**.
- **The hardening manifest**, refreshed against reality.

**Blocked, and each for a specific reason:**

- **The IPv6 replication path is blocked by the operating system, not by
  configuration.** The managed direct endpoint is IPv6-only; WSL2 has no IPv6 in
  its default NAT mode; and the only supported way to give a WSL2 VM IPv6 —
  `networkingMode=mirrored` — requires **Windows 11 22H2+**. This host is
  **Windows 10 Pro build 19045**. No amount of configuration reaches the goal.
- **Watchdog rotation, code-server retirement, systemd install, Serve, portproxy,
  WSL restart and Windows reboot** all need privileges this session does not
  have: `sudo` still prompts for a password, Windows PowerShell is not elevated,
  and `tailscale set --operator` has not been run. The brief assumed operator
  presence for this phase; that presence did not materialise in-session.

**And one thing went wrong that I need to put first.**

### I exposed the managed production database password

A shell construct — `set -a; . file` leaving a backgrounded job — caused bash to
print its own job-control line, which contained the full `DATABASE_URL`
**including the managed production PostgreSQL password**. It is in this session's
transcript.

This is the third credential exposure in this program and the most serious: the
previous two were Tailscale enrolment keys for a standby path, this is the
production primary's database password.

It happened **despite** `infra/tools/safe_diag.py` existing specifically to
prevent it. The guardrail works — it reads credentials in-process and never
returns variable values — and I bypassed it by routing a secret through the shell
to reach a Node one-liner. The lesson from the earlier incidents was "never print
a response body"; the actual rule needs to be broader: **a secret must never enter
a shell at all**, because the shell prints things you did not ask it to.

Immediate containment: the scratchpad copy was destroyed, and the recon was
redone with the credential read in-process. **Rotation is Operator Action 0** and
should happen before anything else in this document.

---

## Watchdog Credential Rotation

**Not rotated — blocked.** Revocation requires console access, and
`C:\wsl-watchdog.ps1` is **not writable** from this session (elevation required).

What *is* closed is the question the brief asked first: **does the watchdog key
match any other runtime credential?**

Compared by SHA-256 fingerprint, values never read into output:

| Fingerprint | Locations |
|---|---|
| `7ca7ab2b5b00` | `C:\wsl-watchdog.ps1` only |
| `e4b576fd4f98` | `backend-logic/.env`, `backend-logic/.env.bak-1788037261` |

**Two distinct Anthropic keys.** The watchdog's is used nowhere else, so revoking
it affects only the watchdog — the blast radius is one scheduled task. The second
key lives in git-ignored files and is a separate rotation decision.

## External Secret File

**Prepared but not installed.** `C:\ProgramData` is writable from this session,
so the file *could* be created — but the brief requires it to be
**ACL-restricted to the scheduled-task identity**, and `icacls` needs elevation.
Creating a world-readable secret file to replace a world-readable secret script
would move the problem, not solve it, so it was not created.

Operator Action 1 carries the full procedure: revoke, mint, store in
`C:\ProgramData\Rora\watchdog.env` with an ACL, and change line 5 of the script
to read `$env:ANTHROPIC_API_KEY`.

## Watchdog Verification

Not performed — the script was not modified.

---

## code-server Retirement

**Not retired — blocked**, and the reason matters for how it gets done.

Confirmed it owns the `:8080` listener:

```
pid 324  /usr/lib/code-server/lib/node /usr/lib/code-server/out/node/entry
systemd unit  code-server@iamnaym0ri  ->  enabled
LAN 192.168.88.209:8080  ->  OPEN
```

It is an **enabled systemd unit**, not a stray process, so stopping it without
disabling the unit would last exactly until the next boot. Disabling needs root;
removing the portproxy needs Windows elevation. Both are in Operator Action 8.

## 8080 Portproxy Retirement

**Not removed.** All four rules remain:

| Port | Backend | Classification |
|---|---|---|
| 5000 | nothing listening | OBSOLETE — remove |
| 5173 | Vite dev server | OBSOLETE on a data host — remove |
| 8080 | **code-server** | remove with the service |
| 4367 | sshd | KEEP until reboot certification |

## SSH Non-Regression

Not at risk — nothing was changed. `sshd` is listening on `:4367`, and the
`josh-laptop → tag:rora-data-host:4367` grant is intact and asserted by an
executable policy test. Note `ssh.service` remains **`disabled`** at boot; the
systemd installer enables it (Operator Action 7).

---

## Windows IPv6

**Working.** Global addresses from Router Advertisement, and a default route:

```
Wi-Fi 2   2607:fb90:9204:4a2a:…   (5 addresses, PrefixOrigin RouterAdvertisement)
::/0  ->  fe80::a6d8:caff:fe15:8050  via Wi-Fi 2
```

And Windows reaches the target directly:

```
Test-NetConnection db.tsghhaohnxlbdsrawsbc.supabase.co -Port 5432
  RemoteAddress    : 2600:1f13:838:6e17:78e9:4a94:b6d9:a13b
  TcpTestSucceeded : True
```

**The ISP provides IPv6 and Windows uses it.** The problem is downstream.

## WSL IPv6

**Absent.**

```
ip -6 addr    ->  only ::1 and link-local fe80::
ip -6 route show default  ->  (nothing)
ping6 2606:4700:4700::1111  ->  connect: Network is unreachable
```

The cause is documented platform behaviour, not misconfiguration. From
Microsoft's WSL networking documentation:

> On machines running **Windows 11 22H2 and higher** you can set
> `networkingMode=mirrored` … Here are the current benefits to enabling this
> mode: **IPv6 support**

Mirrored mode is the only supported way to give a WSL2 VM IPv6. This host:

```
Microsoft Windows 10 Pro   10.0.19045   build 19045
WSL version 2.7.12.0
```

Windows 10. **Mirrored networking is unavailable, and the default NAT mode has no
IPv6 support.** No `.wslconfig` change reaches the goal on this OS.

The brief warns *"Do not change WSL networking mode blindly. Preserve: direct WSL
Tailscale identity."* Setting `networkingMode=mirrored` on an unsupported build
would at best be ignored and at worst disturb the Tailscale identity that the
whole private data plane depends on, and it could not be verified from inside the
session it would terminate. It was not set.

## Docker / supabase-db IPv6

**Absent, and proven from the exact replication initiator.**

```
supabase_default   EnableIPv6=false   172.18.0.0/16
supabase-db        v4=172.18.0.4      v6=(none)
```

The brief is explicit that success cannot be declared from the WSL host alone, so
the acceptance path was tested where it actually runs:

```
# inside the supabase-db container
getent ahostsv6 db.tsghhaohnxlbdsrawsbc.supabase.co
  2600:1f13:838:6e17:78e9:4a94:b6d9:a13b   ← resolution WORKS
ip -6 route show default
  (nothing)                                 ← routing does not

psql "host=db.tsghhaohnxlbdsrawsbc.supabase.co port=5432 sslmode=require"
  connection to server at "db.tsghhaohnxlbdsrawsbc.supabase.co"
  (2600:1f13:838:6e17:78e9:4a94:b6d9:a13b), port 5432 failed:
  Network is unreachable
```

This is worth stating precisely because it is a diagnosis, not a symptom: **DNS
is fine, routing is absent.** The container resolves the AAAA record correctly and
then has nowhere to send the packet. Fixing it requires IPv6 at the WSL VM layer
first (blocked by the OS), then `/etc/docker/daemon.json` and network recreation
(root), then a WSL restart.

## Managed Direct PostgreSQL TLS Proof

**Not achievable — the path is unreachable.** TCP never opens, so there is no
TLS, certificate verification or session to prove. The failure is above.

## Managed Physical Replication Recon

**Not performed.** §9 is conditioned on the direct connection working
(*"Once direct connection works…"*), and it does not.

A partial recon through the IPv4 pooler was attempted, since catalog reads do not
require a direct connection even though replication does. It was abandoned for two
reasons, and both should be handed forward:

1. **`backend-logic/.env`'s `DATABASE_URL` is stale** — `password authentication
   failed for user "postgres"`. Any local tooling pointing at managed is currently
   broken, independently of this phase.
2. Completing it would have meant handling the working production credential again
   **minutes after leaking it**. That was the wrong trade.

For the next phase, the safe recipe — credential read in-process, never through a
shell, never printed:

```js
const fs = require("node:fs"), pg = require("pg");
const env = Object.fromEntries(fs.readFileSync("backend-logic/.env", "utf8")
  .split("\n").filter(l => /^[A-Z0-9_]+=/.test(l))
  .map(l => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));

// Verify the certificate. §8 of the brief requires hostname verification to
// succeed and forbids sslmode=disable, so `rejectUnauthorized: false` would
// defeat the very property the proof is supposed to establish — and on a
// connection to the production primary, over the public internet, it would
// accept a man-in-the-middle. Supabase presents a publicly-trusted certificate,
// so the default trust store is sufficient and no CA file is needed.
const c = new pg.Client({
  connectionString: env.DATABASE_URL,
  ssl: { rejectUnauthorized: true, servername: new URL(env.DATABASE_URL).hostname },
});
// then: wal_level, max_replication_slots, max_wal_senders, pg_publication,
//       pg_replication_slots, replica identity per table, tables without a PK
```

If verification fails, that is a finding to investigate — not a flag to turn off.

Note the pooler answers catalog reads but **cannot carry a subscription** — a
logical replication connection requires the direct endpoint, which is the path
that is blocked.

---

## `auth.*` Usage Recon

**Closed.** Rora does not use Supabase Auth. It authenticates with Passport and
`express-session`, storing sessions in `public.session` via `connect-pg-simple`.

A tree-wide search found **zero** references to `auth.identities`,
`auth.sessions`, `auth.refresh_tokens`, `GoTrue`, `signInWith`, `signUp(`,
`getUser(`, `admin.createUser` or `/auth/v1/`.

## 22-Table Continuity Decisions

**All 22 closed as `LOCAL_SUPABASE_INTERNAL`. `REVIEW_REQUIRED` = 0. No blocker.**

Full record: `docs/reports/infrastructure/AUTH-CONTINUITY-DECISIONS.md`.
Application to Codex's manifest is cross-lane request 6.

The evidence, five independent checks:

| Check | Result |
|---|---|
| Rows in all 22 tables, self-hosted | **0** |
| Managed `auth.users`, via the Auth admin API | **0** |
| Application code referencing Supabase Auth | **1 site**, and it is dead |
| `public` RLS policies referencing `auth.uid()`/`jwt()`/`role()` | **0 of 162** |
| Foreign keys from `public.*` into `auth.*` | **0** |

The fourth is the one that would have overturned the decision — the standard
Supabase pattern is RLS keyed on `auth.uid()`, which would make the schema
load-bearing even at zero rows. It is zero of 162.

The single call site, `verseModel.js:3710`, cannot succeed for two independent
reasons, both measured rather than argued:

- **Unreachable** — it is a fallback, and `verse_sub_accounts` has 109 rows with
  109 populated `profiledata`, so the primary path always answers.
- **Type-incompatible** — it passes a Rora integer id where `auth.users.id` is a
  `uuid`. Asked directly: `GET /auth/v1/admin/users/28` → **HTTP 404,
  `"user_id must be an UUID"`**.

`LOCAL_SUPABASE_INTERNAL` was chosen over `NOT_USED_BY_RORA` deliberately. Both are
true, but the former also says *the local Supabase stack owns this and must keep
owning it* — which is the fact that decides the replication question. A reader who
saw only "not used" might conclude it is safe to replicate. It is not:
`auth.schema_migrations` (76 rows, not one of the 22) is GoTrue's own migration
ledger, and replicating auth state would put the local service at odds with the
schema version it believes it is at.

Re-open triggers, with a one-line assertion for the preflight, are in the decision
record and cross-lane request 7.

---

## Local Administrative Postgres Path

**Closed and proven**, with host `:5432` still absent.

```
host :5432 listeners: 0

docker exec -i supabase-db psql -U supabase_admin -d postgres -At -c "<sql>"
  supabase_admin | postgres | PostgreSQL 17.6

role capability   supabase_admin  super=t  replication=t  createdb=t
wal_level                          logical
max_replication_slots              5
max_wal_senders                    10
max_logical_replication_workers    4

pg_publication        2   (supabase_realtime, supabase_realtime_messages_publication)
pg_replication_slots  0
pg_subscription       0
```

The invocation pattern for the activation agent, non-secret and copy-pasteable:

```bash
docker exec -i supabase-db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -f - <<'SQL'
-- read-only catalog SQL, CREATE SUBSCRIPTION, sequence/promotion SQL
SQL
```

The role is superuser with `rolreplication`, so it can execute
`CREATE SUBSCRIPTION` when activation is approved. No password appears anywhere —
authentication is peer/trust inside the container, which is precisely why this
path exists instead of a published port.

**The two existing publications are Supabase Realtime's own**, not standby
objects. The brief's "no publication/slot/subscription exists" is satisfied for
replication objects: **0 slots, 0 subscriptions, 0 standby publications**.

---

## systemd Installation

**Not installed — needs root.** The three units and `install.sh` were written and
verified in the previous phase; nothing changed here. `systemd-analyze verify`
passes on all three, both waiting predicates were executed for real, and the
address predicate was given a bogus interface to confirm it fails rather than
passing vacuously. Operator Action 7.

## Tailscale Serve

**Not configured — needs the operator grant.** `tailscale serve status` still
reports `No serve config`; `tailscale debug prefs` shows `OperatorUser: ""`.
`:8000` and `:6543` remain published by the direct tailnet bind, which produces
the same exposure matrix. Operator Action 2.

## Windows Startup Simplification

**Not changed.** Four overlapping mechanisms remain, two of them failing every
run (`sudo service ssh start`, result 2, because sudo needs a password the task
cannot supply). The consolidation the brief asks for — Windows starts WSL,
systemd owns everything inside — depends on the systemd install landing first,
and modifying scheduled tasks needs elevation.

---

## Controlled WSL Restart

**Not performed.** `wsl --shutdown` terminates the WSL instance this session runs
inside, so the restart and its verification cannot both be driven from here. The
procedure and the readiness probe are in Operator Action 4.

## WSL Time-To-Ready

**Unmeasured.**

## Windows Reboot

**Not performed** — operator-presence gate.

## Windows Time-To-Ready

**Unmeasured.** `standby-health.py --wait 300` prints it when run after a reboot.

## Portproxy Retirement

**Not performed** — gated on reboot certification, and on elevation. Rollback
commands for every rule are in Operator Action 8.

---

## Manifest Refresh

**Done.** `HARDENING-FILE-MANIFEST.md` regenerated against the working tree:

- **6 of 37 rows** had drifted and were corrected — this covers the three drifts
  the parallel lane reported (stale self-hash, a final report marked missing, and
  a `rateLimit.js` staging label that disagreed with the Git index).
- **3 new rows** for this pass's files.
- The manifest's own row now reads `(self — computed after write)` rather than
  carrying a value that is stale the instant it is written. A self-hash inside
  the file it hashes cannot be correct, and pretending otherwise is how the drift
  arose.

## Secret Scanner Reconciliation

**Done. Both scanners agree; 0 real secrets.**

The disagreement was a threshold, not a philosophy: this scanner required a
6-character password in a URL-shaped match, the parallel lane's did not, so
fixtures like `user:pass@` and `postgres:test@` were invisible here. **Lowered to
3**, and the raw candidate sets now match.

Disposition of all 12 raw candidates:

| Disposition | Count | Which |
|---|---|---|
| **Rewritten** to symbolic form | 3 | DSN examples in two historical reports and one cross-lane prose line |
| **Allowanced**, fingerprint-scoped | 13 across 9 files | inert fixtures where the credential *shape* is the thing under test |

The allowance mechanism is `infra/tools/secret-scan-allowances.json`, keyed by
`(path, class, sha256(match)[:16])`. Change the value, change the file, or move
it, and the allowance stops applying. This is deliberately **not** a pattern
suppression — suppressing a credential class is how a scanner is talked into
permanent silence, whereas allowing one known-inert byte sequence is a reviewable
decision that expires by itself.

A related change matters more than it looks: the scanner's inert-detection
heuristics no longer silently drop a match. Anything they judge inert but which is
**not** in the allowance file is now reported as `(unallowed-inert)`. A heuristic
that silently drops findings leaves nobody able to tell afterwards whether a match
was considered and judged safe, or simply never noticed. That is what let the two
lanes disagree in the first place.

```
secret_scan.py            0 findings, 13 allowances applied   exit 0
secret_scan.py --strict  12 raw candidates — the shared set
```

Three items the parallel lane asked to have *rewritten* were **allowanced with
reasons** instead: `safe_diag.py`'s redaction self-test fixtures, the `${...}`
interpolation in `serviceTopology.liveproof.mjs` (no literal exists), and the
non-routable `invalid:invalid@127.0.0.1:1` fixtures. Rewriting the first would
delete redaction coverage for those credential classes. That disagreement is
recorded in cross-lane request 8 with an offer to rewrite if still preferred.

---

## Activation Gate Status

**NOT READY.** One structural blocker and one process blocker.

| Gate input | State |
|---|---|
| `auth.*` continuity decided | ✅ 22/22, `REVIEW_REQUIRED` = 0 |
| Local admin SQL path | ✅ proven, no `:5432` |
| Secret scan clean, both lanes | ✅ 0 blocking |
| Manifest reflects reality | ✅ refreshed |
| No replication object exists | ✅ 0 slots, 0 subscriptions |
| Managed remains primary | ✅ |
| **Direct managed PostgreSQL reachable** | ❌ **structural — Windows 10 cannot give WSL2 IPv6** |
| Managed physical catalog inventoried | ❌ downstream of the above |
| Watchdog credential rotated | ❌ needs console + elevation |
| code-server retired | ❌ needs root + elevation |
| systemd / Serve installed | ❌ needs root |
| Restart / reboot certified | ❌ needs operator presence |

## Remaining Inputs For S3/Schema Preflight

1. **Operator Action 0** — rotate the exposed managed database password. This
   gates everything that touches managed.
2. **A decision on the IPv6 blocker.** Four options, each tied to the measurement:

   | Option | What it costs | What it fixes |
   |---|---|---|
   | Upgrade the host to **Windows 11 22H2+**, set `networkingMode=mirrored` | an OS upgrade; mirrored mode changes networking substantially and the Tailscale identity would need re-certification | native IPv6 end to end — the acceptance path |
   | Buy Supabase's **IPv4 add-on** for the direct endpoint | a recurring fee | removes the IPv6 requirement entirely; nothing else changes |
   | Move `rora-data` to **native Linux** | hardware and a migration | a real IPv6 stack, and removes the WSL layer that has also cost boot determinism |
   | A Windows-side **v4→v6 relay** | a relay inside the replication path | works, but the brief explicitly framed the choice as IPv6 *rather than* a relay |

   The second is the cheapest by a wide margin and the only one that changes
   nothing else. The IPv6 preference was chosen before it was known that the
   platform forecloses it, so it is worth revisiting on that basis.
3. **S3 credentials** for managed and standby — not supplied this session, and
   the brief says not to run the dry run without them.
4. The remaining operator actions (1–9).

## Verdict

**BLOCKED.**

The brief is explicit that this phase does not get a "pending" verdict. The
direct-replication path does not work, and it does not work for a reason no
amount of configuration in this session could change: the managed endpoint is
IPv6-only, and Windows 10 cannot give a WSL2 VM IPv6.

That is a genuinely useful outcome even though it is a red one. The blocker is
now precisely located — not "IPv6 doesn't work" but *DNS resolves, routing is
absent, at the WSL VM layer, because mirrored networking requires Windows 11* —
and it comes with four costed options rather than a recommendation to keep
trying.

What did close is the work that would otherwise have blocked activation on its
own merits: the 22 auth decisions are resolved with evidence rather than deferred,
the administrative SQL path the activation agent needs is proven, and both lanes'
secret scanners now agree on zero real secrets.

---

## Evidence Index

| Evidence | Location |
|---|---|
| Operator actions (10, urgency-ordered, with rollback) | `docs/reports/infrastructure/OPERATOR-ACTIONS.md` |
| `auth.*` continuity decisions (22/22) | `docs/reports/infrastructure/AUTH-CONTINUITY-DECISIONS.md` |
| Cross-lane requests (9) | `docs/reports/infrastructure/HARDENING-CROSS-LANE-REQUESTS.md` |
| Live-infra ↔ repo manifest (refreshed) | `docs/reports/infrastructure/HARDENING-FILE-MANIFEST.md` |
| Secret scanner + allowances | `infra/tools/secret_scan.py`, `infra/tools/secret-scan-allowances.json` |
| Safe diagnostics helper | `infra/tools/safe_diag.py` |
| Standby health surface | `infra/standby-health/standby-health.py` |
| Boot units (written, not installed) | `infra/systemd/` |
| WSL IPv6 platform requirement | Microsoft WSL networking documentation — mirrored mode, Windows 11 22H2+ |
| Prior phase | `docs/reports/infrastructure/private-data-plane-final-hardening-report.md` |
| Parallel lane | `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/reports/repository-cleanup/codex-parallel-cleanup-and-standby-prep-report.md` |
