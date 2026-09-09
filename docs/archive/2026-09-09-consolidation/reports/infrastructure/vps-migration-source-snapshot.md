# VPS Migration — Source-State Snapshot

**Captured:** 20260831T202723Z
**Source host:** `rora-data` — Windows 10 Pro / WSL2 / Ubuntu 24.04
**Purpose:** the reference the VPS candidate is verified against. Every count and
version here is what a correct restore must reproduce.

Secrets are redacted throughout. No value in this file is a credential.

---

## Platform

```
Windows host      Microsoft Windows 10 Pro, build 19045
WSL kernel        6.18.33.2-microsoft-standard-WSL2
distro            Ubuntu 24.04.4 LTS
docker            Docker version 29.7.2, build a7dcaa6
compose           5.5.0
tailscale         1.102.3
supabase pin      ref=self-hosted/v0.8.0
supabase-source   pristine checkout at 241bb11c, 0 local modifications
```

The Windows build number is the reason this migration exists: WSL2 on Windows 10
cannot provide the VM with IPv6, and the managed Supabase direct endpoint is
IPv6-only. See the pre-activation closure report.

## Container images and digests

A VPS that pulls these digests runs byte-identical software. Pin by digest, not
tag — the brief forbids combining a host migration with a version change.

| Container | Image | Digest |
|---|---|---|
| `realtime-dev.supabase-realtime` | `supabase/realtime:v2.102.3` | `sha256:aa1c92c0cf326007563641730ec9da9c60478caa6853887775365fa2c097a471` |
| `rora-private-dns` | `coredns/coredns:1.14.7` | `sha256:7efd3c635b03efd68c4e8398fc45f0d993d0e9ab016f72c1cefb0fd6d01aa286` |
| `supabase-auth` | `supabase/gotrue:v2.189.0` | `sha256:385184459f57569c54c25209f51f3b2be99ddd7c4ce9e3555b5d3eea8447b7cf` |
| `supabase-db` | `supabase/postgres:17.6.1.136` | `sha256:f371b5f3f2ac0a05703f33d6e6134515fb2498cab708fb948a0aeb7481467c00` |
| `supabase-edge-functions` | `supabase/edge-runtime:v1.74.0` | `sha256:2781daf92394db91f7e94129cc3d04ec474ad16a8fe64b3fbeef6e7d557ab120` |
| `supabase-envoy` | `envoyproxy/envoy:v1.39.0` | `sha256:d59f7f5fa10cff6d5892b6c5e7df5c9297ddfb2c3683e33fbfb82da24de4fa66` |
| `supabase-imgproxy` | `darthsim/imgproxy:v3.30.1` | `sha256:3b709e4a0e5e8e0e959b556b7031229202b4b8e7e7d955c517ea7abed68ee34d` |
| `supabase-meta` | `supabase/postgres-meta:v0.96.6` | `sha256:a84cc713585eea7b401e4a2561ec4a1e48c87083d1c7ecb4502f204bb4391300` |
| `supabase-pooler` | `supabase/supavisor:2.9.5` | `sha256:31c2f05b13b11069660fdfae2f6cfd37b509748d2710aca121cfee8b16cb8b07` |
| `supabase-rest` | `postgrest/postgrest:v14.12` | `sha256:54000f24847d01a2c2302e0041cf0618b875c57fb48507d743cfa9aaa50bf43c` |
| `supabase-storage` | `supabase/storage-api:v1.60.4` | `sha256:c8eb9858eafec891a97c27125470aaad54703c3f4eb4d55ca7f1bf6c6411febf` |
| `supabase-studio` | `supabase/studio:2026.08.03-sha-022b374` | `sha256:606aca9fdaa753b60968d5c304e2ada83869b76c9043684e63d5885aca9550e8` |

## Database

```
version          PostgreSQL 17.6
size             163 MB
public tables    179
RLS tables       177
policies         162
extensions       8
roles            31
```
Row totals by schema, from the exact per-table counts in
`database/row-counts-*.csv`:

| Schema | Tables | Rows |
|---|---|---|
| `auth` | 22 | 76 |
| `storage` | 10 | 524 |
| `public` | 178 | 97826 |

The ten largest tables, which a restore must reproduce exactly:

```
  public.verse_operational_events               46778
  public.platform_probe_observations             8861
  public.verse_feed_events                       7967
  public.moderation_subject_state                6738
  public.verse_seed_embedding_jobs               3140
  public.verse_seed_assets                       3140
  public.verse_operational_rollups               3130
  public.rora_posts                              3069
  public.verse_seed_asset_features               3059
  public.verse_feed_post_features                3009
```

`vault.secrets` holds **0 rows** — there is no encrypted secret material to
transfer separately.

## Storage

| Bucket | Visibility | Objects | Bytes |
|---|---|---|---|
| `rora-media` | public | 448 | 50,965,695 |
| `rora-resource-private` | private | 4 | 531,643 |
| `channel-hub-attachments` | private | 8 | 4,096,259 |
| **total** | | **460** | **55,593,597** |

Exported with **0 failures** and 0 size disagreements against
the database metadata.

## Listeners

```
State  Recv-Q Send-Q               Local Address:Port  Peer Address:PortProcess
LISTEN 0      4096                 100.101.215.2:8000       0.0.0.0:*
LISTEN 0      4096                 127.0.0.53%lo:53         0.0.0.0:*
LISTEN 0      4096                 100.101.215.2:6543       0.0.0.0:*
LISTEN 0      4096                       0.0.0.0:4367       0.0.0.0:*
LISTEN 0      4096                     127.0.0.1:8000       0.0.0.0:*
LISTEN 0      4096                     127.0.0.1:6543       0.0.0.0:*
LISTEN 0      4096                    127.0.0.54:53         0.0.0.0:*
LISTEN 0      4096                 100.101.215.2:53         0.0.0.0:*
```

`:5432` is absent by design. `:8000` and `:6543` are bound to loopback and the
Tailscale address only — no wildcard binds.

## Tailnet policy at capture time

```
hosts:
  josh-laptop    100.110.63.1
  rora-server    100.70.158.44
grants:
  ['autogroup:member']                     -> ['autogroup:self']       ['*']
  ['josh-laptop']                          -> ['tag:rora-data-host']   ['tcp:4367']
  ['josh-laptop', 'rora-server']           -> ['tag:rora-data-host']   ['tcp:53', 'udp:53']
  ['tag:rora-backend-egress']              -> ['tag:rora-data-host']   ['tcp:8000']
  ['tag:rora-backend-egress']              -> ['tag:rora-data-host']   ['tcp:6543']
tests: ['tag:rora-backend-egress', 'josh-laptop', 'rora-server']
```

The VPS joins as a **candidate** under `tag:rora-data-candidate`, which appears
nowhere above — it must be added before the candidate can be reached, and the
production grants continue to point at the WSL node throughout.

## Data-node health at capture time

```
  [publication]
    warn  tailscale serve              not configured; direct tailnet bind in use
    ok    funnel disabled              no public configuration

  [containers]
    ok    core containers              12 running
    ok    none unhealthy               all healthy

  [host]
    ok    disk free                    897.6 GiB free (89%)
    ok    memory available             2.9 GiB of 7.7 GiB (37%)
    ok    load                         0.86 over 8 cpus
    ok    internet reachable           15ms to 1.1.1.1:443

  [bridges]
    ok    rora-tail-gateway            SUCCESS since 2026-08-31T16:56:59
    ok    rora-tail-pg                 SUCCESS since 2026-08-31T16:57:00

  [credential]
    ok    bridge auth key              kvRgotEoon11CNTRL expires in 89 days (2026-11-29)

  DEGRADED — 23 ok, 1 warn, 0 fail
```
