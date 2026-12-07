# Rora data host installer v2

Installer v2 (#2968, 6 Dec 2026) moves Rora's data plane to a new machine in one command run over SSH. It
works on any provider; the first use is OVH VPS-3 to VPS-2. It supersedes the August kit
(`infra/vps/install-rora-data.sh` and `restore-*.sh`). It reuses the reviewed pieces: `bootstrap-host.sh`, the
recovery job, the uptime checker, and the bindings and private-DNS files.

```
infra/datahost/rora-datahost install  <host> [--old <old-tailnet-ip>] [--fresh] [--key-bundle <recovery-bundle.tar>]
infra/datahost/rora-datahost promote  <new-tailnet-ip> <old-tailnet-ip> [--plan]
infra/datahost/rora-datahost rollback <new-tailnet-ip> <old-tailnet-ip>
infra/datahost/rora-datahost first-point <host>
```

Run it from the operator workstation (rora-dev). Each step prints one JSON line and records it in the run
folder (`~/rora-datahost-runs/<stamp>/`). A finished run also leaves `receipt.json` there. Output holds
names, counts and times only, never secrets, object keys or row values.

## What the new host needs

- A fresh Ubuntu LTS image.
- SSH with the installer key (`RORA_DH_KEY`, default `~/.ssh/rora-datahost`) as the operator (`RORA_DH_USER`,
  default `ubuntu`, a sudo user), or as root on an image whose only login is root (Contabo). On first contact as
  root, the installer creates or adopts the operator: key login only, no password, sudo without one. Then:
  - a drop-in `/etc/ssh/sshd_config.d/00-rora-keys-only.conf` turns off password and keyboard-interactive login,
    and root login. It sorts first, so it wins over a cloud image's own drop-in (Contabo's turns passwords on);
  - the driver proves from the workstation that the server offers public keys only.
- Outbound internet.
- Two files the owner places. The installer checks them by mode and never prints them:
  - `/root/rora-secrets/tailnet-authkey`, root 0600: a tailnet auth key tagged `tag:rora-data-candidate`.
    It is not ephemeral and is pre-approved.
  - `/root/rora-secrets/recovery.key`, root 0600: the private key that opens recovery points (runbook §2).
    With `--key-bundle`, the driver streams it from the recovery bundle instead (`recipient.key`), after
    checking that it pairs with the bundle's certificate and, with `--old`, with the data host's
    `recipient.crt`. It is never printed and never lands in a temporary file.
- Before promote, the owner flips the candidate's tag to `tag:rora-data-host` in the admin console (or places
  a key tagged `tag:rora-data-host` in `/root/rora-secrets/tailnet-authkey-host`). Promote checks it at step 0,
  before any freeze, and measures the Railway bridges' latency from the new host (only a host-tagged node can
  see them).
- Tailnet policy: `tag:rora-data-candidate` in `tagOwners`, a `rora-wsl` grant on tcp:22, and an SSH accept rule
  for it. The candidate gets **no** data-port grant, so the Railway bridges cannot reach a half-restored node.
- With `--old`, four files are piped from the old host, root 0600: the recovery config, the off-site (R2)
  credential, the recipient certificate and the uptime alert file. They are never written to the workstation.
  Without `--old`, the operator places them.

## install

0. **First contact** (above): the operator, keys-only SSH proved, the owner's key from the bundle.
1. **Bootstrap.**
   - Docker at the live version where it is still offered (29.7.2, compose 5.5.0), held.
   - Tailscale 1.104.6, held.
   - `bootstrap-host.sh`: updates, keys-only sshd, Docker's IPv6 `daemon.json` as live, UFW
     (deny inbound, `tailscale0` allowed), unattended upgrades.
   - rclone, and 2 GB of swap.
   - **Reboot** when the image or the upgrade left a kernel or libc pending, before the join and the restore.
     The driver waits for a new boot id, then checks that the running kernel is the newest installed.
2. **Join** the tailnet as `rora-data-candidate`, with `tag:rora-data-candidate` and Tailscale SSH (as live).
   The host is marked `candidate` in `/etc/rora/datahost-role`.
3. **Host files and timers.**
   - The recovery config points at this host's tailnet address.
   - `rora-recovery.timer` and `rora-uptime.timer` are installed but stay **disabled until promote**.
   - The data-plane units are installed and enabled, as live.
4. **Restore** (`host/rora_restore.py`):
   - `fetch`: the newest off-site point, by name.
   - `decrypt`: with the owner's key. Every file is checked against `hashes.json`.
   - `census`: per-table row counts read from the dump's own data.
   - `configure`: `/opt/rora-data` from the point's configuration. The files the point does not carry come from
     the repository: bindings, the IPv6 override, the private-DNS compose, Corefile and zone, and the upstream
     `self-hosted/v0.8.0` functions. All of them are byte-identical to the live host on 6 Dec. Only
     `RORA_TAILNET_IP` and the zone's A record change.
     Modes are set as on the live host, because the point keeps none: files 0644, scripts 0755, directories 0755,
     `.env` 0600. The containers read these files as their own users. With 0600, the image's init stopped at
     `98-webhooks.sql` and its migrations never ran (#2977, caught by the fingerprint). `restore-db` now refuses a
     database whose image init did not print `PostgreSQL init process complete`.
   - `images`: every image is pulled **by digest** and tagged as compose expects (`stack/images.lock`).
   - `restore-db`, the August lesson:
     - Roles are applied first: create-if-missing, then every attribute and membership.
     - The image's `postgres` database is dropped, and the point's is restored with
       `pg_restore --create --exit-on-error`. That brings the database's own owner, ACL and settings too.
     - No error is tolerated.
5. **Verifiers.** Every role password verifier is piped from the old host. The point has none, by design
   (`--no-role-passwords`). Without them `rora_session_store` and `rora_audit_ro` could not log in through
   the pooler.
6. **Stack up**, then **storage**:
   - Every object is re-uploaded through the Storage API, so this host assigns its own `version`
     (the version rule: never copy the volume, never reapply an old version).
   - Each object keeps its Cache-Control.
   - Every other column is then put back from a pre-upload snapshot: id, owner, times, metadata.
7. **Verify** (all of these must pass):
   - census = exact counts for every table;
   - every object fetched byte-level (size and sha256), plus a Range request returning 206;
   - no data port on a wildcard address;
   - every container on its pinned digest;
   - with `--old`, the catalog fingerprint (`host/fingerprint.sql`) equals the old host's in every category:
     roles, memberships, password verifiers, schemas, relations, effective grants, column grants, RLS,
     policies, functions, default privileges, triggers, event triggers, extensions, publications, the
     database ACL and settings.
8. **Key proof** (runbook §4). `keyRecoveryTested` is set in the recovery config with its evidence: point,
   sha256, time, files verified.
9. **Cleanup and SSH.**
   - The decrypted point and the ciphertext are shredded.
   - Once SSH over the tailnet is proved from the workstation, public SSH closes (marker
     `/etc/rora/public-ssh-closed`, which `bootstrap-host.sh` honours on a re-run).

`--fresh` first wipes a **candidate**: stack, volumes and data, including any container or volume of a Rora
compose project that `compose down` missed. It refuses a host tagged `tag:rora-data-host` or marked anything but
`candidate`.

**Ubuntu 24.04 (first use: Contabo, 6 Dec).** The same pinned stack runs unchanged. The noble repositories offer
Docker 29.7.2, Compose 5.5.0 and Tailscale 1.104.6, and `rclone` is 1.60.1 as on the live host. The differences
from 26.04:
- Python 3.12 and OpenSSL 3.0.13 (the live host has 3.5.5). Both decrypt and verify the point.
- `systemd-timesyncd` instead of chrony.
- A static address instead of DHCP.
- `ssh` is socket-activated.
- The image's cloud-init drop-in turns SSH passwords on, which the `00-` drop-in overrides.

## promote

See `PROMOTE-PLAN.md` (`rora-datahost promote ... --plan` prints it). In short:

1. Freeze writes on the old host. Tailnet packets to :8000 and :6543 are dropped in `raw PREROUTING`, ahead of
   Tailscale's `ts-forward` (a `DOCKER-USER` rule would never see them). The driver proves the ports closed.
2. Take a fresh point with the recovery job itself.
3. Restore and verify it on the new host. Exact counts must equal the frozen old host's.
4. Switch. The old host stops (nothing deleted) and is renamed `rora-data-old`. The new host takes
   `tag:rora-data-host` and the name `rora-data-vps`.
5. Timers switch over. The new host shreds the owner's key.
6. The new host's own recovery job makes one point (sealed, copied off-site, verified). The run reports done
   only if it succeeds (#2989). A failure stops the run without a rollback: fix the point on the new host, then
   run `rora-datahost first-point <new>`.

The Railway bridges dial `rora-data-vps.tail3e8e6b.ts.net`, so nothing changes on Railway.

If promote stops before the switch, the old host simply serves again. If it stops after the switch began,
`rollback` runs on its own.

## rollback

- The new host is frozen, stopped (nothing deleted), renamed `rora-data-retired`, and its timers are disabled.
- The old host takes the name `rora-data-vps` back, starts its stack, and re-enables its timers.
- Writes made on the new host after the switch are **not** carried back. A rollback is meant for the
  smoke-test minutes.

## Not covered

- Point-in-time recovery between points.
- A restore from a point older than the old host's current state. That needs the privacy authority overlay
  (`exportRestorePrivacy.mjs`, runbook §4). A planned move does not: its point is taken under the freeze.
- Without `--old` (old host lost), the role password verifiers cannot be carried. Reset those roles and have
  the owner update the matching Railway variables.
- The tailnet split-DNS entry for `data.rorasocial.com` names the old host's address. Only operator machines
  use it; the API does not.
