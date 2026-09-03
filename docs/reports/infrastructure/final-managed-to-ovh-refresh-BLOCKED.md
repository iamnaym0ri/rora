# Final Managed → OVH Refresh — BLOCKED before Step A

**Date:** 2026-09-03
**Session brief:** `docs/parking.md` (final managed snapshot restore + Phase 9 certification)
**Status:** **BLOCKED** — no destructive action taken. Nothing on OVH or managed was modified.

---

## The issue

**The restore target is unreachable from the host this session runs on, and that host is not the target.**

| | |
|---|---|
| Intended target (brief §7) | `100.115.119.16` / `40.160.137.98` — `rora-data-vps` |
| This session's host | `100.101.215.2` — tailnet identity `rora-data`, tagged `tag:rora-data-host` |
| What the repo calls this host | *"the old WSL host's"* — `vps-direct-tailnet-bind-certification.md:68` |

### Root cause: Tailscale ACL netmap filtering

Not connectivity, not SSH configuration, and not the VPS being down.

```
tailscale ping 100.70.158.44   → pong from rora-server (23ms)            visible peer
tailscale ping 100.68.2.57     → pong from rora-rail-gateway-3 (369ms)   visible peer
tailscale ping 100.115.119.16  → no matching peer                        NOT IN NETMAP
```

This node's netmap contains exactly four peers:

| peer | tags |
|---|---|
| `rora-rail-gateway` | `tag:rora-backend-egress` |
| `rora-rail-pg` | `tag:rora-backend-egress` |
| `rora-Server` | *(untagged, user-owned)* |
| `JOSH-LAPTOP` | *(untagged, user-owned)* |

Self is `tag:rora-data-host`. Tailscale filters each node's netmap by ACL, so `rora-data-vps` is absent entirely — `tailscale ssh ubuntu@100.115.119.16` has nothing to dial and times out.

This is consistent with the node's designed role: `rora-data` is a **bridge destination**, not a client that needs outbound reach. The operator reaches the VPS successfully from `JOSH-LAPTOP` / `rora-Server`, which are untagged user devices with broader ACL access.

### The VPS itself is healthy

```
ICMP 40.160.137.98      → replies, 94–108 ms, 0% loss   (powered on, routed)
TCP  40.160.137.98:22   → timeout
TCP  40.160.137.98:8000 → timeout
TCP  40.160.137.98:6543 → timeout
MagicDNS rora-data-vps  → 100.115.119.16 (record persists)
```

Public TCP being closed is the **correct** posture per brief §7. Combined with the ACL gap, it leaves no administrative path from here.

### Why the local stack was not used

This host runs a complete, healthy self-hosted Supabase stack (12 containers, 37 h uptime, bound to `100.101.215.2:8000` / `:6543` + loopback). **It was deliberately not touched.** It is the superseded WSL data plane, not the certified OVH target; restoring onto it would destroy a reference stack without satisfying any objective in the brief.

---

## Verified before the block — all green

These are VPS-independent and remain valid for the next attempt.

### §5 Snapshot integrity — **PASS**

```
sha256sum -c SHA256SUMS
  roles.sql   OK      (297 B)
  schema.sql  OK      (833 K)
  data.sql    OK      (118 M)
```

### Snapshot is authoritative and current — **10/10 exact**

`COPY` block row counts in `data.sql` versus live managed:

| table | snapshot | live |
|---|---:|---:|
| `rora_posts` | 3,111 | 3,111 |
| `verse_feed_post_features` | 3,055 | 3,055 |
| `verse_feed_impressions` | 16,738 | 16,738 |
| `verse_feed_events` | 8,513 | 8,513 |
| `verse_feed_user_profiles` | 18 | 18 |
| `verse_aesthetics_seed` | 124 | 124 |
| `verse_tracker_snapshots` | 1 | 1 |
| `self_verse_target_feature_jobs` | 2 | 2 |
| `self_verse_target_features` | 2 | 2 |
| `self_verse_media_clusters` | 0 | 0 |

### §4 Managed quiescence — **CONFIRMED**

`pg_stat_activity` shows **1 active backend** (this session). The exact count match above independently proves no writes have occurred since the snapshot at `16:25:52Z`.

### §6 Critical objects — **all present in `schema.sql`**

`verse_feed_candidates_v1`, `verse_post_detail_v1`, `_vfc_candidates{,_vector,_latest,_trending}`, `verse_tracker_snapshots`, `verse_tracker_snapshot_put`, `verse_tracker_stale_snapshots`, `self_verse_reclaim_expired_jobs`, `self_verse_fail_job`, `self_verse_job_health`, account-lifecycle functions, ownership-transfer functions, `verse_sub_accounts_legacy_unique`, `verse_feed_impressions_user_post_unengaged_idx`.

Phase 7 drops correctly **absent**: `aesthetic_knn_post_ids`, `aesthetic_related_post_ids`, `get_unengaged_impression_counts`.

Both the `hnsw.ef_search` `set_config` call and the `'related', 'aesthetic', 'search'` relevance exemption are present in the dumped function body.

### Ownership and ACLs are carried — the earlier failure mode is avoided

```
GRANT          1,331
ALTER … OWNER    356
REVOKE            82
CREATE POLICY    162
```

The earlier migration's attempt 2 failed because its dump used `--no-owner --no-privileges`, leaving `supabase_auth_admin` without `CREATE` on `auth` and restart-looping GoTrue and Storage. This snapshot does not have that defect.

### Restore shape determined

This is the **Supabase-CLI split** (`roles.sql` / `schema.sql` / `data.sql`), not a `pg_restore` custom-format dump, so `infra/vps/restore-database.sh` cannot run as-is — its *method* carries over, not the script.

| property | value |
|---|---|
| `DROP` statements in `schema.sql` | **0** |
| `CREATE SCHEMA` statements | **0** |
| `IF NOT EXISTS` | 240 |
| tables created | `public` only (181) |
| data loaded | `public` (181), `auth` (22), `storage` (7) |

Because the dump neither drops nor creates schemas, restoring onto the existing OVH cluster requires a **`public`-only application reset that preserves platform schemas** (`auth`, `storage`, `realtime`, `_realtime`, `_supabase`, `extensions`, `graphql`) — brief §11 explicitly permits this. Order remains roles → schema → data, no `--single-transaction`, every message captured and classified, gated on row counts.

### Known difference to carry into fidelity

Live managed has **8** HNSW indexes; the snapshot has **7**. The absentee is `vfp_img_emb_hnsw`, a *partial* index (`WHERE verse_type='aesthetics' AND top_aesthetic IS NULL AND img_emb IS NOT NULL`) with **0 scans** recorded, versus **259** on the full `verse_feed_post_features_img_emb_hnsw` which *is* in the snapshot. Benign; belongs in "Known Differences" rather than treated as a fault.

### Managed baseline captured for the fidelity comparison

```
PostgreSQL 17.6 · public tables 182 · RLS 181 · policies 162
extensions 7 · database size 210 MB
storage.objects 460 across 3 buckets
  channel-hub-attachments (private) · rora-media (public) · rora-resource-private (private)
```

---

## Unblock options

1. **Tailscale ACL grant** (preferred — keeps public TCP closed):

```json
"acls": [
  { "action": "accept",
    "src": ["tag:rora-data-host"],
    "dst": ["rora-data-vps:22,8000,6543"] }
],
"ssh": [
  { "action": "accept",
    "src":   ["tag:rora-data-host"],
    "dst":   ["rora-data-vps"],
    "users": ["ubuntu"] }
]
```

Substitute the VPS's actual tag/host reference — it is filtered out of this node's view and cannot be read from here.

Verify with:

```sh
tailscale ssh ubuntu@100.115.119.16 'hostname; docker ps --format "{{.Names}}\t{{.Status}}"'
```

2. **Open `40.160.137.98:22`** to this host's public address in the OVH firewall. `~/.ssh/config` already defines `rora-vps` with `~/.ssh/rora_vps_migration`, so `ssh rora-vps` would then work unchanged.

3. **Run the session from a host that already reaches the VPS** — `rora-Server` or `JOSH-LAPTOP`.

---

## State at handoff

| | |
|---|---|
| Managed Supabase | frozen, quiescent, unmodified |
| Final snapshot | integrity verified, confirmed current |
| OVH VPS | untouched, unreachable from this host |
| Local WSL stack | untouched |
| Steps performed | §1, §4, §5, §6 (read-only verification only) |
| Steps blocked | §9 safety backup, §11 restore, §13 Storage sync, §15 Phase 9, §16 probes |

**Database/storage verdict:** not applicable — the refresh did not begin.
**Cutover readiness:** `NOT_READY_FOR_PROMOTION`.

No `OVH_REFRESH_*` verdict is issued, because issuing one would imply a restore was attempted. None was.
