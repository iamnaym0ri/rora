# Operator Actions — Private Data Plane Hardening

Actions that require a human, ordered by urgency. Each states **what**, **why**,
**expected output**, **verification** and **rollback**.

Nothing here should ever be pasted back into an agent session, and no action
below asks for a password in agent output or shell history.

---

## 0. URGENT — rotate the MANAGED PostgreSQL password (exposed 2026-08-31)

**What:** rotate the database password for the managed Supabase project
`tsghhaohnxlbdsrawsbc`, then update every runtime that uses it.

**Why:** during the pre-activation closure, a shell construct
(`set -a; . file` leaving a backgrounded job) caused bash to print its own
job-control line, which contained the full `DATABASE_URL` **including the managed
production PostgreSQL password**. It is in this session's transcript. Treat it as
compromised.

This is the **production primary** credential. It is a more serious exposure than
the two Tailscale keys, and it happened despite `infra/tools/safe_diag.py`
existing to prevent it — the secret was routed through a shell instead of being
read in-process. That guardrail gap is recorded in the closure report.

**Steps**

1. Supabase dashboard → project `tsghhaohnxlbdsrawsbc` → Settings → Database →
   **Reset database password**.
2. Update the Railway variable `DATABASE_URL` on **every** service that carries
   one. Measured consumers today:
   - `rora` (backend)
   - `adorable-analysis` (embed worker)
   - `builder` (aesthetic builder)

   Use the Railway dashboard, or the GraphQL `variableUpsert` with the payload in
   a file — **never** as a command-line argument.
3. Update `backend-logic/.env` locally. Note this file's `DATABASE_URL` is
   **already stale** — it fails authentication today — so local tooling pointing
   at managed is currently broken regardless.
4. Delete the stale backup `backend-logic/.env.bak-1788037261`, which carries an
   older copy of the same class of credential.

**Expected output:** the new password works from the Railway services; the old
one is rejected.

**Verification**

```bash
# from a Railway service, or locally after updating .env
node -e "const pg=require('pg');const fs=require('fs');
const e=Object.fromEntries(fs.readFileSync('backend-logic/.env','utf8').split('\n')
 .filter(l=>/^[A-Z0-9_]+=/.test(l)).map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1)]));
const c=new pg.Client({connectionString:e.DATABASE_URL,ssl:{rejectUnauthorized:false}});
c.connect().then(()=>c.query('select 1')).then(()=>{console.log('OK');return c.end()});"
```

**Rollback:** none — a rotated database password cannot be un-rotated. If a
service is missed it will fail closed with `password authentication failed`,
which is loud and safe.

**Note:** the earlier hardening brief said not to rotate managed credentials.
That instruction assumed the credential was not exposed. It now is, and rotation
is the correct response; the instruction protected against gratuitous churn, not
against incident response.

---

## 0b. BLOCKER — attach IPv6 to the OVH VPS instance

**What:** give the OVH Public Cloud instance `40.160.137.98` (`rora-data-vps`) a
working IPv6 address and default route.

**Why:** this is the single reason the data plane was moved off Windows/WSL. The
managed Supabase direct endpoint `db.<ref>.supabase.co` publishes **only an AAAA
record**, and a logical-replication subscription is opened by the PostgreSQL
server itself — so the `supabase-db` container needs its own IPv6 route.

The VPS currently has none, and it is not a host misconfiguration:

```
ip -6 addr show scope global   ->  (nothing)
ip -6 route show default       ->  (nothing)
rdisc6 -1 ens3                 ->  Timed out. Timed out. Timed out. No response.
```

Netplan already requests `dhcp6: true` and `accept-ra: true`, and the kernel's
`accept_ra` is 1. The host is asking correctly; nothing on the network answers.
This is an OpenStack Public Cloud instance, where IPv6 is attached to the
instance's network by the provider.

Docker is **already configured** for IPv6 on this host (`ipv6: true`,
`fixed-cidr-v6: fd00:d0c::/64`, `ip6tables`). It is waiting on a host route.

**Steps:** OVH Public Cloud console → the instance's network. Either attach a
network that carries an IPv6 subnet, or enable IPv6 on the existing one. The
exact control varies by OVH region and product tier; support can confirm whether
the tier offers IPv6 at all.

**Verification**

```bash
ssh rora-vps 'ip -6 route show default'          # expect a default route
ssh rora-vps 'docker exec supabase-db psql "host=db.tsghhaohnxlbdsrawsbc.supabase.co \
  port=5432 user=postgres dbname=postgres sslmode=verify-full" -c "select 1"'
```

**If OVH cannot provide it on this product,** the alternatives are the ones the
previous phase costed: buy Supabase's IPv4 add-on for the direct endpoint
(cheapest, changes nothing else), move to an instance type or provider that does
IPv6, or accept a relay in the replication path. **Do not** disable certificate
verification to work around it.

**Rollback:** none needed — this adds connectivity.

---

## 1. URGENT — Revoke the Anthropic API key hardcoded in `C:\wsl-watchdog.ps1`

**What:** revoke and rotate the Anthropic API key stored in plaintext at
`C:\wsl-watchdog.ps1` (line 5, `$ANTHROPIC_API_KEY = "sk-ant-api03…"`, 108
characters).

**Why:** it is a live credential in a world-readable file on the production data
host, checked into no vault and protected by nothing. The file is executed by the
`Rora Watchdog` scheduled task at every logon, so the key is also present in any
process dump or backup of that machine. It was read during this hardening pass,
which means it has now also passed through an agent transcript. Treat it as
compromised.

**Steps**

1. https://console.anthropic.com → **API Keys** → revoke the key beginning
   `sk-ant-api03-vS0DVfNo`.
2. Mint a replacement.
3. Do **not** paste the replacement back into this session.
4. Store it outside the script — a machine-scoped environment variable is the
   least-effort improvement:

   ```powershell
   [Environment]::SetEnvironmentVariable("ANTHROPIC_API_KEY", "<new key>", "Machine")
   ```

5. Edit `C:\wsl-watchdog.ps1` line 5 to read the variable instead of embedding a
   value:

   ```powershell
   $ANTHROPIC_API_KEY = $env:ANTHROPIC_API_KEY
   ```

**Expected output:** the old key disappears from the console key list; the
watchdog still runs.

**Verification**

```powershell
Select-String -Path C:\wsl-watchdog.ps1 -Pattern 'sk-ant-'   # expect: no matches
[Environment]::GetEnvironmentVariable("ANTHROPIC_API_KEY","Machine").Length  # expect: >0
```

**Rollback:** none needed — a revoked key cannot be un-revoked, and the script
functions without the key for everything except its Claude-assisted recovery path.

**Note:** the watchdog also posts to the public ntfy topic `rora-watchdog`. Anyone
who knows that topic name can read those notifications and publish to it. See
Action 5.

---

## 2. Grant the Tailscale operator role (one-time, unblocks Tailscale Serve)

**What:**

```
sudo tailscale set --operator=iamnaym0ri
```

**Why:** `tailscale serve` writes privileged state. Without this, `:8000` and
`:6543` must be published by binding Docker directly to the Tailscale address,
which is the alternative the brief permits but not the intended final shape. This
grant also enables `tailscale debug netmap`, used by the health tooling.

**Where to run it:** a real WSL terminal on `rora-server`. It cannot be run from
this session — `sudo` needs a TTY, and running it through the agent's shell
returns *"a terminal is required to read the password"*. Do not type the password
into an agent prompt.

**Expected output:** no output. The command is silent on success.

**Verification**

```bash
tailscale debug prefs | grep -i operator     # expect: "OperatorUser": "iamnaym0ri"
tailscale serve status                        # expect: it runs without "Access denied"
```

**After it succeeds,** the agent (or you) can run:

```bash
/home/iamnaym0ri/projects/rora/infra/tailnet/publish-data-ports.sh
```

**Rollback:**

```
sudo tailscale set --operator=
```

---

## 3. Delete the `rora-tail-probe` Railway service

**What:** delete the Railway service `rora-tail-probe`
(`011c2173-e1f3-4014-a029-d6d30f0ef0b4`) in project `reasonable-integrity`.

**Why:** it was a temporary diagnostic service. It has carried, at various points,
the self-hosted Supabase service-role key, the self-hosted PostgreSQL password and
a Tailscale auth key. Its variables have been stripped by this lane (see
verification), but the service itself must go.

**Why you and not the agent:** `BUILD_RAILWAY_TOKEN` is a **project** token, and
`serviceDelete` returns *Not Authorized* for it. Account-level access is required.

**Steps:** Railway dashboard → project `reasonable-integrity` → `rora-tail-probe`
→ Settings → Delete Service.

**Verification:** the service disappears from the project; `railway status` no
longer lists it.

**Rollback:** none needed. Its source is reproducible from
`infra/rora-perf/client/` and `backend-logic/tests/`.

---

## 4. Windows reboot certification (operator-presence gate)

**What:** one real reboot of `rora-server`, with you at the console.

**Why:** a standby data host must recover without human intervention. Boot
ordering has been made deterministic (see the final hardening report), but
"survives a reboot" is not a claim that can be made without performing one.

**Before rebooting**, confirm you can reach the machine locally — physical console
or keyboard/monitor — because if WSL auto-start fails, Tailnet SSH will not come
back on its own.

**Steps**

1. Note the time.
2. Reboot Windows normally.
3. Log in (the current auto-start mechanisms are **logon**-triggered; see the
   report's *Windows Startup* section).
4. Run the readiness probe:

   ```bash
   /home/iamnaym0ri/projects/rora/infra/standby-health/standby-health.py
   ```

**Expected:** every check reports OK with no manual service commands, and
time-to-ready is recorded.

**Rollback:** if WSL does not start, `wsl -d Ubuntu` from a Windows terminal
starts it manually; the recovery commands are in the report's
*Controlled WSL Restart* section.

---

## 5. Optional — replace the public ntfy topic

**What:** `C:\wsl-watchdog.ps1` posts alerts to `https://ntfy.sh/rora-watchdog`.

**Why:** ntfy.sh topics are unauthenticated. Anyone who guesses or learns the
topic name can read every alert and publish false ones. Alert content currently
includes host state and recovery actions.

**Steps:** either move to a topic name with high entropy, or use an
authenticated ntfy instance / a different sink. Update the script's `$NTFY_TOPIC`.

**Verification:** publish a test message and confirm delivery to the new topic.

**Rollback:** restore the previous topic name.

---

## 6. URGENT-ish — the Tailscale API token expires 2026-09-01 03:53 UTC

**What:** mint a new Tailscale API access token and replace
`API_ACCESS_TOKEN_TAILSCALE` in `backend-logic/.env`.

**Why:** the current token (`kXxEV3HBYN11CNTRL`, described as `tempAccessToken`)
was created 2026-08-31 03:53 and expires **24 hours later**. Every Tailscale
operation this program relies on goes through it: applying the ACL policy,
rotating the bridge enrolment key, reading DNS configuration, and the
`credential` section of `standby-health.py`. When it expires those stop working —
silently, as WARN rows rather than failures.

This is **not** the bridge enrolment key, which is healthy and expires
2026-11-29.

**Steps:** https://login.tailscale.com/admin/settings/keys → Generate access
token → set a deliberate expiry (90 days) and a description that says what it is.
Replace the value in `backend-logic/.env`. Do not paste it into an agent session.

**Verification**

```bash
python3 infra/standby-health/standby-health.py | grep -A2 credential
# expect: ok  bridge auth key  kvRgotEoon11CNTRL expires in NN days
```

**Rollback:** none needed; the old token expires on its own.

---

## 7. Install the private data plane boot units

**What:**

```
sudo /home/iamnaym0ri/projects/rora/infra/systemd/install.sh --start
```

**Why:** three things do not currently survive a reboot deterministically.

1. The private DNS container and the Supabase data ports bind a **specific**
   Tailscale address. At boot, Docker and `tailscaled` start in parallel, so the
   bind can happen before the address exists. Docker's `unless-stopped` recovers
   it by retry, but a standby should not depend on winning a race.
2. `ssh.service` is **`disabled`** — operator SSH does not come back on its own.
   The existing `WSL2 SSH Start` scheduled task tries `sudo service ssh start`
   and fails with result=2, because sudo needs a password it cannot supply. The
   installer enables the unit properly.
3. Tailscale Serve, once Action 2 is done, needs re-asserting after boot.

The installer is idempotent, does not tear down running containers, and has an
`--uninstall`.

**Expected output:** three units installed; `rora-tailscale-address` and
`rora-data-plane` enabled; `rora-tailscale-serve` enabled only if the operator
grant from Action 2 exists; `ssh.service` enabled if it was not.

**Verification**

```bash
systemctl list-unit-files 'rora-*'
systemctl is-enabled ssh.service                # expect: enabled
python3 infra/standby-health/standby-health.py  # expect: READY (or DEGRADED only on Serve)
```

**Rollback:** `sudo infra/systemd/install.sh --uninstall`

---

## 8. Retire the obsolete Windows portproxy rules

**What:** remove two of the four `netsh` portproxy rules. **Requires an elevated
PowerShell** — this session is not elevated and cannot do it.

Current rules, all `0.0.0.0 → 172.25.123.66` (the WSL address), and what is
actually behind each:

| Port | Backend | Classification |
|---|---|---|
| 5000 | **nothing listening** | **OBSOLETE — remove** |
| 5173 | Vite dev server (`rora-frontend`) | **OBSOLETE for a data host — remove** |
| 8080 | **code-server** (VS Code in the browser) | **REPLACE with Tailnet access — see below** |
| 4367 | sshd | **KEEP until Action 4 passes**, then retire |

**Capture the rollback first:**

```powershell
netsh interface portproxy show v4tov4 > C:\rora-portproxy-backup.txt
```

**Remove the two obsolete rules:**

```powershell
netsh interface portproxy delete v4tov4 listenport=5000 listenaddress=0.0.0.0
netsh interface portproxy delete v4tov4 listenport=5173 listenaddress=0.0.0.0
```

**Rollback:**

```powershell
netsh interface portproxy add v4tov4 listenport=5000 listenaddress=0.0.0.0 connectport=5000 connectaddress=172.25.123.66
netsh interface portproxy add v4tov4 listenport=5173 listenaddress=0.0.0.0 connectport=5173 connectaddress=172.25.123.66
```

### 8a. code-server on :8080 is currently open to the whole LAN

Measured from Windows: `192.168.88.209:8080` → **OPEN**. That is browser-based
VS Code, with a terminal, on the machine that holds the standby data plane. Any
device on the home network can reach it; whether it then demands a password
depends on code-server's own configuration, which is a weaker boundary than not
being reachable at all.

The data-plane lockdown did not cover this, because :8080 is not a data port.

Recommended: delete the portproxy rule and reach code-server over Tailscale
instead — it already listens on `0.0.0.0:8080` inside WSL, so
`http://100.101.215.2:8080` works from any authorised Tailnet device once a
grant exists, and nothing on the LAN can reach it.

```powershell
netsh interface portproxy delete v4tov4 listenport=8080 listenaddress=0.0.0.0
```

Then add a grant for the operator devices in `infra/tailnet/policy.hujson`
(`josh-laptop`, `rora-server` → `tag:rora-data-host:8080`) and re-apply. **Do
this only when you are ready** — removing the rule before the grant exists means
losing browser IDE access until it is added.

### 8b. SSH — last, and only after Action 4

Do not remove the `:4367` rule until a full Windows reboot has been certified and
`josh-laptop → 100.101.215.2:4367` over Tailscale has been shown to work
afterwards. It is the recovery path; retiring it early on a machine that fails to
boot cleanly is how a remote host becomes an in-person visit.

```powershell
# ONLY after Action 4 passes and Tailnet SSH is verified:
netsh interface portproxy delete v4tov4 listenport=4367 listenaddress=0.0.0.0
```

---

## 9. Note — `backend-logic/.env` also holds an Anthropic key

The secret scan found an `anthropic-key` class in `backend-logic/.env` (and in
`backend-logic/.env.bak-1788037261`). Both files are git-ignored, so they are not
commit-eligible and this is not a leak. It is listed because if it is the *same*
key as Action 1, revoking that key also breaks whatever reads it here, and you
should update both in the same pass.
