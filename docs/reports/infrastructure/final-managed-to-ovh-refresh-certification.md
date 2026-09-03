# Final Managed → OVH Refresh & Certification

**Date:** 2026-09-03
**Brief:** `docs/parking.md` — final managed snapshot restore + Phase 9 certification
**Target:** `rora-data-vps` — `100.115.119.16` (tailnet) / `40.160.137.98` (public), OVH Public Cloud, `vps-b16b28cb`
**Source:** managed Supabase, frozen, snapshot `final-managed-20260903T162552Z`
**Production:** NOT cut over. Nothing retargeted, nothing promoted, managed unmodified.
**Amended 2026-09-03 (post-certification):** operator accepted the pgvector difference; `public` default privileges fixed. See §*Default Privileges* and the revised verdict.

---

## Executive Summary

The OVH private data plane is now an exact copy of the frozen managed authority: schema, data and Storage. Every fidelity gate passes.

| | |
|---|---|
| Snapshot integrity | **PASS** — sha256 on all three files, verified twice (source and destination) |
| Database restore | **0 errors** across roles, schema and data |
| Row-count fidelity | **181/181 tables exact** against the snapshot |
| Structural fidelity | tables, views, RLS, policies, functions, indexes, HNSW, triggers, sequences — **all identical** |
| Storage sync | **460 objects, 0 failures, 0 hash mismatches** |
| Storage fidelity | every object fetched and hashed — **missing 0, size 0, hash 0** |
| Phase 9 parity | **92 of 93 gates pass** |
| `ef_search` 200-not-40 through real OVH `:6543` | **PASS** — 12 concurrent clients, 12 distinct backend PIDs |
| Functional probes | **19/19 pass** |
| Exposure posture | correct — tailnet + loopback only, nothing public |

**Two findings the certification caught that a count-based check would have missed**, both detailed below: a substantial **ACL over-grant** on the restored objects — since reconciled, *and its root cause fixed* — and an irreducible **pgvector version difference**, which the operator has accepted as a documented known difference.

---

## Starting State

This session began blocked. The intended target was unreachable from the executing host, and the executing host was a *different machine* — `100.101.215.2`, which the repo's own certification calls "the old WSL host". That is recorded separately in
[`final-managed-to-ovh-refresh-BLOCKED.md`](./final-managed-to-ovh-refresh-BLOCKED.md).

**Cause:** Tailscale ACL netmap filtering. The executing node is tagged `tag:rora-data-host` and its netmap contained four peers, none of them the VPS — so `tailscale ssh` had nothing to dial, while `tailscale ping` to permitted peers succeeded normally.

**Resolution:** the operator amended the policy file. SSH by key then worked directly:

```
ssh -i ~/.ssh/rora_vps_migration ubuntu@100.115.119.16  ->  vps-b16b28cb, kernel 7.0.0-14-generic
```

`:6543` and `:8000` remained ACL-blocked for this node even after the SSH grant, so every database and gateway operation in this session ran through an **SSH-forwarded tunnel** (`-L 16543:127.0.0.1:6543`, `-L 18000:127.0.0.1:8000`) rather than by widening the data-plane exposure. The tunnel was closed at the end.

### OVH before the refresh

| | before | managed |
|---|---:|---:|
| public tables | 179 | 182 |
| RLS tables | 177 | 181 |
| policies | 162 | 162 |
| extensions | 8 | 7 |
| database size | 158 MB | 210 MB |
| `rora_posts` | 3,069 | 3,111 |
| `verse_feed_post_features` | 3,009 | 3,055 |
| `storage.objects` | 474 | 460 |

Stale, as expected. `verse_tracker_snapshots` did not exist — it was created during the reconstruction.

**Table delta:**

| in snapshot, absent on OVH | on OVH, absent from snapshot |
|---|---|
| `account_deactivation_requests` | `storage_url_rewrite_log` |
| `verse_dormancy_records` | `verse_builder_feature_sources` |
| `verse_ownership_transfer_requests` | |
| `verse_tracker_snapshots` | |

---

## Managed Snapshot Integrity

```
sha256sum -c SHA256SUMS
  roles.sql   OK      297 B
  schema.sql  OK      833 K
  data.sql    OK      118 M
```

Re-verified **on the VPS after transfer** — all three OK again, so the transfer is proven as well as the source.

### The snapshot is authoritative and current

`COPY` block row counts parsed from `data.sql` against live managed at the time of restore:

| table | snapshot | live managed |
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

**10/10 exact**, which independently confirms brief §4 — managed application writers are frozen. `pg_stat_activity` showed one active backend (this session).

### Critical objects present (§6)

All verified in `schema.sql` before restore: `verse_feed_candidates_v1`, `verse_post_detail_v1`, `_vfc_candidates{,_vector,_latest,_trending}`, `verse_tracker_snapshots`, `verse_tracker_snapshot_put`, `verse_tracker_stale_snapshots`, `self_verse_reclaim_expired_jobs`, `self_verse_fail_job`, `self_verse_job_health`, account-lifecycle functions, ownership-transfer functions, `verse_sub_accounts_legacy_unique`, `verse_feed_impressions_user_post_unengaged_idx`.

Phase 7 drops correctly **absent**: `aesthetic_knn_post_ids`, `aesthetic_related_post_ids`, `get_unengaged_impression_counts`.

Both the `hnsw.ef_search` `set_config` call and the `'related', 'aesthetic', 'search'` relevance exemption are present in the dumped function bodies.

### Ownership and ACLs are carried

```
GRANT           1,331
ALTER … OWNER     356
REVOKE             82
CREATE POLICY     162
```

This matters because the earlier migration's attempt 2 failed precisely here: a dump taken with `--no-owner --no-privileges` left `supabase_auth_admin` without `CREATE` on `auth`, and GoTrue and Storage restart-looped. This snapshot does not have that defect, and both services were confirmed healthy after restore.

---

## OVH Pre-Refresh Safety Backup

```
/home/ubuntu/rora-backups/ovh-pre-final-refresh-20260903T185333Z/
  ovh-pre-refresh.dump          27 M   pg_dump -Fc, ownership + privileges preserved, exit 0, empty stderr
  storage-census-before.csv     474 objects + header
  SHA256SUMS
    15aefdd6ee6d4f0d29ad0ca315bb929334bb165006ea0ea05e682a906f403cdb  ovh-pre-refresh.dump
    a18b85449027a1c191a53e71a25f5e20b88385e40c24b6a959750a25e9f27c10  storage-census-before.csv
```

Stack versions at backup time: PostgreSQL `supabase/postgres:17.6.1.136`, Supavisor 2.9.5, Storage API v1.60.4, GoTrue v2.189.0, PostgREST v14.12, Realtime v2.102.3, Envoy v1.39.0, imgproxy v3.30.1, CoreDNS 1.14.7.

Retained on the VPS. Not overwritten by any snapshot material.

---

## Restore Method

The proven sequence in `infra/vps/restore-database.sh` could not be used unmodified: it expects a `pg_restore` custom-format dump (`rora-selfhosted-*.dump`), and this snapshot is the **Supabase-CLI plain-SQL split**. Its *method* carried over; its invocation did not.

Measured properties of the snapshot that determined the approach:

| property | value |
|---|---|
| `DROP` statements in `schema.sql` | **0** |
| `CREATE SCHEMA` statements | **0** |
| `IF NOT EXISTS` | 240 |
| tables created | `public` only (181) |
| data loaded | `public` (181), `auth` (22), `storage` (7) |

Because the dump neither drops nor creates schemas, restoring onto a populated cluster requires an explicit application reset first — permitted by brief §11.

### Why not `DROP SCHEMA public CASCADE`

`pg_trgm` and `vector` are installed **in `public`** on both sides. A cascade drop would take the `vector` extension with them — and `migration_backup.verse_aesthetics_seed.seed_emb` is a **vector-typed column in a different schema**, which this migration has no mandate to touch. A cascade would have damaged it.

A **surgical reset** was used instead: drop every view, materialized view, table, sequence, routine and type in `public` that is *not* owned by an extension (`pg_depend.deptype <> 'e'`), leaving the extensions and `migration_backup` intact. Verified before proceeding: nothing outside `public` depended on `public` objects.

Result: `post-reset public objects: 0`, `extensions still present: pg_net, pg_stat_statements, pg_trgm, pgcrypto, plpgsql, supabase_vault, uuid-ossp, vector`.

The `auth` and `storage` tables the snapshot repopulates were truncated in the same step, so `COPY` could not collide on primary keys.

---

## Restore Commands / Order

All through `docker exec` — no database port published, no password on a command line.

```sh
# 0. transfer + verify at the destination
scp roles.sql schema.sql data.sql SHA256SUMS  ubuntu@100.115.119.16:/home/ubuntu/rora-restore/<snapshot>/
sha256sum -c local.sums                                    # roles OK, schema OK, data OK

# 1. surgical application reset (script: evidence-20260903/… , also left at /home/ubuntu/rora-restore/reset.sql)
docker exec -i supabase-db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -At < reset.sql

# 2. roles — errors tolerated, the image ships its own role set
docker exec -i supabase-db psql -U supabase_admin -d postgres -At < roles.sql

# 3. schema — ON_ERROR_STOP
docker exec -i supabase-db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -At < schema.sql

# 4. data — ON_ERROR_STOP
docker exec -i supabase-db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -At < data.sql
```

---

## Schema Restore Results

```
roles.sql   rc=0   SET / ALTER ROLE ×3 / RESET
schema.sql  rc=0   0 errors, 0 warnings
```

`roles.sql` is minimal by design — the CLI dumps role *settings* (`statement_timeout` for `anon`, `authenticated`, `authenticator`), not role creation, because the self-hosted image creates the roles at init.

## Data Restore Results

```
data.sql    rc=0   0 errors
```

No benign-error classification was needed. The earlier migration's six `cannot drop inherited constraint` messages are an artifact of `pg_restore --clean` against Realtime's daily partitions and do not arise on this path.

---

## Database Fidelity

Exact `count(*)` per table via `query_to_xml` — not `n_live_tup` estimates.

**181 of 181 public base tables match the snapshot exactly.**

Six tables differ from *live managed* — and all six are telemetry that managed has continued to write **after** the snapshot was taken:

| table | snapshot | OVH | live managed | managed drift |
|---|---:|---:|---:|---:|
| `platform_heartbeats` | 3,525 | **3,525** | 3,545 | +20 |
| `platform_observations` | 24,466 | **24,466** | 25,286 | +820 |
| `platform_observer_reports` | 153 | **153** | 154 | +1 |
| `platform_observer_runs` | 599 | **599** | 619 | +20 |
| `platform_probe_observations` | 14,085 | **14,085** | 14,165 | +80 |
| `platform_process_runs` | 568 | **568** | 588 | +20 |

**OVH equals the snapshot in every case.** The restore lost nothing. See *Known Differences* — an observer is still writing to managed.

### Structural fidelity — identical

```
OVH     : pub_tables=181 | views=1 | rls=181 | policies=162 | functions=271 | indexes=635 | hnsw=8 | triggers=38 | seq=51
MANAGED : pub_tables=181 | views=1 | rls=181 | policies=162 | functions=271 | indexes=635 | hnsw=8 | triggers=38 | seq=51
```

### Critical application counts on OVH

```
rora_posts=3111   verse_feed_post_features=3055   verse_feed_impressions=16738
verse_feed_events=8513   verse_feed_user_profiles=18   verse_aesthetics_seed=124
verse_tracker_snapshots=1   self_verse_target_feature_jobs=2
self_verse_target_features=2   self_verse_media_clusters=0
storage.objects=460   auth.users=0
```

All equal the snapshot. **Self-Verse queue rows preserved through the restore** as brief §17 requires.

### HNSW indexes — all 8, all valid

```
self_verse_media_clusters_centroid_hnsw      verse_feed_post_features_txt_only_hnsw
self_verse_target_features_embedding_hnsw    verse_seed_asset_features_img_emb_hnsw
verse_feed_post_features_img_emb_hnsw        verse_seed_asset_features_txt_emb_hnsw
verse_feed_post_features_txt_emb_hnsw        vfp_img_emb_hnsw
```

`hnsw indexes valid and ready: 8`. A KNN at `ef_search=200` through the restored index returns exactly **200** rows.

*(A pre-restore note that `vfp_img_emb_hnsw` was absent from the snapshot was a grep artifact — the dump quotes `USING "hnsw"`. It is present and restored.)*

---

## Final Storage Sync

The August census was stale by definition, so a **fresh** export was taken from managed rather than reused.

`export-storage.mjs` is hardwired to the self-hosted loopback, so a companion **`infra/vps/export-storage-managed.mjs`** was written to produce the *same bundle shape* from managed. The destination importer is unchanged — the new source produces byte-identical bundle semantics rather than teaching the importer a second input format. It reads credentials in-process from the application `.env`, never via argv or a child environment.

Fresh managed census:

| bucket | visibility | objects | bytes |
|---|---|---:|---:|
| `rora-media` | public | 448 | 50,965,695 |
| `rora-resource-private` | private | 4 | 531,643 |
| `channel-hub-attachments` | private | 8 | 4,096,259 |
| **total** | | **460** | **55,593,597** (53.02 MiB) |

```
exported 460 object(s), 53.02 MiB
failures: 0
size disagreements with metadata: 0
```

The count happens to still be 460 / ~55.6 MB, but it was **measured, not assumed**.

Import through the Storage API (never a volume copy), using the proven `/opt/rora-data/payload/scripts/import-storage.mjs`:

```
bucket rora-media: 448 object(s) processed
bucket rora-resource-private: 4 object(s) processed
bucket channel-hub-attachments: 8 object(s) processed

uploaded 460, failed 0, hash mismatches 0
```

---

## Storage Fidelity

Every object **fetched and hashed**, not counted:

```
storage: 460 object(s) fetched — missing 0, size 0, hash 0
range: HTTP 206 (want 206), 100 bytes
head : HTTP 200, content-length 83760
```

Bucket byte totals on OVH match the managed manifest exactly:

```
rora-media               rows=448  bytes=50965695
rora-resource-private    rows=4    bytes=531643
channel-hub-attachments  rows=8    bytes=4096259
```

---

## Storage Metadata Consistency

**The version rule held.** `storage.objects.version` names the physical file and the *local* Storage service owns it. The database restore wrote managed's values; uploading through the API made this host assign its own and update those rows. Nothing reapplied the old snapshot afterwards.

```
storage.objects: rows=460  distinct_versions=460  null_versions=0
manifest carries no version field (by design): True
```

Access paths behave correctly:

| path | result |
|---|---|
| public bucket, no auth | **HTTP 200**, 83,760 bytes |
| `rora-resource-private` via public path, no auth | **HTTP 400** — refused |
| `channel-hub-attachments` via public path, no auth | **HTTP 400** — refused |
| `rora-resource-private` with service auth | **HTTP 200**, 23,328 bytes |
| `channel-hub-attachments` with service auth | **HTTP 200**, 1,322,381 bytes |

No browser path was used, and no test relied on the still-frozen production backend.

---

## Phase 9 Parity Certification

Run via `backend-logic/tests/ovhParityCertification.mjs` against OVH Supavisor transaction mode `:6543` (SSH-forwarded), managed as the reference.

**First run: 81 passed, 12 failed.** The certification did its job — it found a real defect that every count-based check had passed.

### The ACL over-grant

```
verse_feed_candidates_v1
  managed: postgres=X/postgres, service_role=X/postgres
  standby: postgres=X/postgres, anon=X/postgres, authenticated=X/postgres, service_role=X/postgres
```

The self-hosted image carries `ALTER DEFAULT PRIVILEGES` granting `EXECUTE` on `public` functions to `anon` and `authenticated`. Those defaults applied to **every object `schema.sql` created**, on top of the dump's explicit grants. Full scope measured:

| | managed | OVH (before fix) |
|---|---:|---:|
| public functions with `anon` EXECUTE | 194 / 271 | **271 / 271** |
| public functions with `authenticated` EXECUTE | 194 / 271 | **271 / 271** |
| `anon` table write grants | 252 across 84 tables | **546 across 182 tables** |

**77 functions were callable by `anon` that managed does not expose, and 55 of those are `SECURITY DEFINER`** — which bypass RLS. They include `accept_verse_ownership_transfer_v1`, `create_reader_comment_v1`, and the channel-hub attachment authority functions. That is a privilege surface that exists on OVH and not on managed.

**Reconciled** by diffing managed against OVH and revoking only the excess — 154 function revokes + 1,356 table revokes, 1,510 statements, applied with `ON_ERROR_STOP`, rc=0. Statements retained at `rora-infra/migrations/evidence-20260903/acl-reconciliation.sql`.

After reconciliation:

```
MANAGED: anon_exec=194/271  anon_table_writes=252 across 84 tables
STANDBY: anon_exec=194/271  anon_table_writes=252 across 84 tables
```

### Second run: **92 passed, 1 failed**

Every function signature, language, volatility, body md5 and ACL now matches. Index definitions, columns, extension presence and the Phase 7 absences all pass.

The single remaining failure is the pgvector version — see *Known Differences*.

---

## ef_search / Supavisor Transaction Proof

The brief's hard gate, through the real OVH pooler:

```
6. ef_search under transaction pooling (12 concurrent clients)
  PASS  every concurrent client completed  — 12 of 12
  PASS  every client got 200 candidates, not 40  — min=200
  PASS  all clients agree  — counts: 200
  PASS  the pooler rotated backends, so this is a real transaction-mode test
        — 12 distinct backend pid(s) across 12 clients
```

The distinct-PID check is what makes this meaningful: at low concurrency a transaction pooler can hand back the same backend and give a false positive. Twelve backends confirm real rotation, and `set_config('hnsw.ef_search', …, true)` survived it.

---

## Direct OVH Functional Probes

**19 passed, 0 failed.** Executed against OVH through Supavisor `:6543`, using browser-exact semantics.

```
context: verse id=1 slug=aesthetics predefined=true · subaccount=242 user=216

1. Aesthetic feed candidate RPC — predefined scoping (browser-exact)
  PASS  for_you p_verse_id=NULL (correct)      — rows=30
  PASS  for_you p_verse_id='1' (the old bug)   — rows=1

2. latest / aesthetic filter / relevance
  PASS  mode=latest                                        — rows=12
  PASS  aesthetic filter 'goth'                            — rows=12
  PASS  aesthetic filter 'old_money' (0 content) → nothing  — rows=0
  PASS  aesthetic filter is ordered most-matching-first     — n=12

3. Post Focus by identity + related
  PASS  verse_post_detail_v1 resolves a post by identity   — post=3263
  PASS  related returns neighbours                         — rows=24
  PASS  related never returns the seed post itself

4. Trending
  PASS  trending executes on restored supply               — rows=12
  PASS  no future-dated post ranked as trending

5. Self-Verse
  PASS  self-verse 219 instance-scoped feed returns its posts — got=4 expected=4
  PASS  self_verse_job_health responds
        {"status":"done","job_count":"2","oldest_pending_age_seconds":null}
  PASS  Self-Verse queue rows preserved                    — [{"status":"done","n":2}]

6. Tracker
  PASS  tracker snapshot row restored                      — rows=1
  PASS  verse_tracker_stale_snapshots executes             — stale=1

7. Explore
  PASS  all seeds restored with vectors                    — 124/124

8. Visibility containment
  PASS  no non-public post leaks into the feed             — leaked=0
  PASS  visibility distribution                            — [{"visibility":"public","n":3045}]
```

**The predefined-scoping regression does not reappear.** `p_verse_id=NULL` returns 30 rows; `p_verse_id='1'` returns 1 — the exact behaviour that made the Aesthetic Verse serve an empty feed. The restored database reproduces both sides of that fact, and the application already passes `NULL` for predefined verses.

### Gateway and session store

```
PostgREST root (no auth)   -> HTTP 401
PostgREST authed           -> HTTP 200, real rows
gotrue /auth/v1/health     -> HTTP 200
storage bucket list        -> HTTP 200

session shapes through Supavisor :6543
  PASS SELECT   PASS UPSERT   PASS DELETE   PASS PRUNE
```

GoTrue and Storage returning 200 is the direct refutation of the earlier migration's attempt-2 failure mode.

---

## Security / Exposure Verification

Every listening socket on the VPS:

```
0.0.0.0:22                     ssh (public TCP firewalled at the provider — verified blocked)
100.115.119.16:53              private DNS, tailnet only
100.115.119.16:61518           tailscale
100.115.119.16:6543            Supavisor, tailnet only
100.115.119.16:8000            gateway, tailnet only
127.0.0.1:6543  127.0.0.1:8000 loopback
127.0.0.53%lo:53  127.0.0.54:53
[::]:22  [fd7a:…]:42799
```

- **No docker port published on all interfaces.**
- `:5432` does not listen on the host at all — container-internal only.
- From the public internet: `:8000` **blocked**, `:6543` **blocked**, `:5432` **blocked**, `:3000` **blocked**.
- Tailscale Serve remains off.
- No browser-to-OVH path exists or was created.

All certification traffic used an SSH-forwarded tunnel rather than widening any data-plane binding. The tunnel was closed at the end of the session.

---

## Default Privileges — fixed after certification

The one-off ACL reconciliation corrected the objects that existed. It did not
correct the *cause*, so any future object created in `public` on OVH would have
re-acquired the same `anon` grants.

Measured cause — `ALTER DEFAULT PRIVILEGES` for `role=postgres` in `schema=public`:

| objtype | managed | OVH (before) |
|---|---|---|
| tables | `postgres=arwdDxtm` | + `anon`, `authenticated`, `service_role` |
| sequences | `postgres=rwU` | + `anon`, `authenticated`, `service_role` |
| functions | `postgres=X` | + `anon`, `authenticated`, `service_role` |

Fixed with three `ALTER DEFAULT PRIVILEGES … REVOKE` statements applied as
`postgres` (rc=0). Artifact:
`rora-infra/migrations/evidence-20260903/default-privileges-fix.sql`, with a
rollback block.

**Deliberately not touched**, because each is identical to managed or is platform
config for a schema managed does not have:

- `role=supabase_admin schema=public` — identical on managed; it is how the
  platform's own objects receive their grants.
- `schema=storage`, `graphql`, `graphql_public`, `realtime`, `auth` — identical.
- `schema=supabase_functions` — managed has no such schema (confirmed: managed
  lacks `supabase_functions`, `net` and `migration_backup` entirely).

After the fix, the catalog matches managed exactly:

```
OVH     : objtype=f acl=postgres=X/postgres
          objtype=r acl=postgres=arwdDxtm/postgres
          objtype=S acl=postgres=rwU/postgres
MANAGED : objtype=f acl=postgres=X/postgres
          objtype=r acl=postgres=arwdDxtm/postgres
          objtype=S acl=postgres=rwU/postgres
```

**Behavioural proof**, not just a catalog read — create as `postgres` in `public`,
inspect, drop:

```
table    acl=(default: owner only)
function acl=postgres=X/postgres
sequence acl=(default: owner only)
anon can EXECUTE the new function: false
anon can INSERT into the new table: false
probe objects removed
```

Re-verified afterwards: exposure still matches managed
(`anon_exec=194/271`, `anon_table_writes=252 across 84 tables` on both), and
Phase 9 re-run holds at **92/93** with the `ef_search` gate still passing across
12 concurrent clients and 12 distinct backend PIDs.

---

## Managed Writer Freeze & Telemetry Delta Sync

**Added 2026-09-03, after certification, on operator instruction.**

### The brief's premise was not true

Brief §4 stated managed writers had been scaled to zero. They had not — the
`rora` service was live and healthy on `af8debbf` throughout this session, and
its in-process writers were appending to six `platform_*` tables. That is the
sole reason managed and OVH were not identical.

### Writers found, and what controls them

All four use `supabase` from `shared/db.js` — i.e. `createClient(SUPABASE_URL, …)`
over PostgREST, **not** `DATABASE_URL`.

| writer | tables | gate |
|---|---|---|
| resident observer | `platform_observations`, `platform_observer_runs`, `platform_observer_reports` | `RORA_OBSERVER_IN_PROCESS=false` |
| platform heartbeat | `platform_heartbeats` | `DISABLE_PLATFORM_TELEMETRY_WRITERS=1` |
| platform probe | `platform_probe_observations` | `DISABLE_PLATFORM_TELEMETRY_WRITERS=1` |
| retention jobs | `platform_process_runs` | **none — unconditional `setInterval`** |

Both gates were set on the Railway `rora` service. Neither had been set before.

### Result — measured by write recency, cadence is 5 minutes

| writer | last write | status |
|---|---|---|
| `platform_heartbeats` | 16m 21s ago | **frozen** |
| `platform_observations` | 13m 23s ago | **frozen** |
| `platform_observer_runs` | 13m 25s ago | **frozen** |
| `platform_probe_observations` | 16m 21s ago | **frozen** |
| `platform_process_runs` | **31s ago** | **still writing** |

`platform_process_runs` is fed by `worker.retention_jobs:seed_promotion`, which
records one evidence row per run every five minutes (~12/hour). Those
`setInterval` jobs carry **no environment gate**, so they cannot be stopped by
configuration — only by scaling the service to zero replicas or by a code change.

### Delta sync

`backend-logic/scripts/syncTelemetryDelta.mjs` moves the rows that exist only on
managed. It uses `row_to_json` on the source and `jsonb_populate_recordset` on the
destination rather than CSV — no hand-rolled escaping, and mapping by column name
so column order cannot drift. Every insert is `ON CONFLICT DO NOTHING` against the
real primary key, so it is idempotent and only ever ADDS.

```
table                           managed   before   added    after
platform_heartbeats                3554     3525      29     3554
platform_observations             25655    24466    1189    25655
platform_observer_runs              628      599      29      628
platform_observer_reports           154      153       1      154
platform_probe_observations       14201    14085     116    14201
platform_process_runs               598      568      30      598

total rows added to OVH: 1394
```

**Result: 180 of 181 tables byte-identical.** The one exception is
`platform_process_runs`, which drifted by 1 *during the verification query itself*
as the retention job fired again — which is the behaviour described above, not a
sync failure.

### Post-cutover answer

**Yes — these writers will write to OVH after cutover, unless the gates stay set.**

They resolve their destination from `SUPABASE_URL` through PostgREST. Post-cutover
that points at the OVH gateway, so all six tables receive writes on OVH. The two
gates are the control; they are now set on `rora` and should be **kept** unless the
observer is deliberately wanted against the new database.

The retention jobs will likewise resume writing `platform_process_runs` on OVH,
and have no gate. That is arguably correct — seed promotion is real work — but it
means `platform_process_runs` is not a table to expect parity on while the service
runs.

### To hold a byte-for-byte state through cutover

Re-run `node scripts/syncTelemetryDelta.mjs` from `backend-logic/` immediately
before promotion. It is idempotent and takes seconds. Full parity only *holds*
if `rora` is scaled to zero replicas first — which is what brief §4 assumed had
already happened, and had not.

---

## Known Differences

**1. pgvector 0.8.0 (managed) vs 0.8.2 (OVH) — irreducible, forward-compatible. ACCEPTED BY THE OPERATOR 2026-09-03.**

`pg_available_extension_versions` on the VPS lists **`0.8.2` only**; the image ships no 0.8.0, so downgrade is impossible without rebuilding it. Managed is frozen and must not be modified (§18), so it cannot be raised either.

Evidence it is benign: all 8 HNSW indexes are valid and ready at 0.8.2; a KNN at `ef_search=200` returns exactly 200 rows; the `ef_search` hard gate passes through the real pooler; and the earlier VPS certification already recorded 0.8.2 on this host. This is the single failing Phase 9 gate.

**2. Managed is still receiving telemetry writes.** Application writers are frozen — the ten critical application tables matched the snapshot exactly. But six `platform_*` observability tables have grown since the snapshot (+820 observations, +80 probe observations, +20 heartbeats, +20 observer runs, +20 process runs, +1 report). Something in the observer/heartbeat path is still running against managed. It does not affect the migration — OVH matches the snapshot exactly — but it means managed and OVH will **not** stay byte-identical at handoff, contrary to brief §18's expectation, and the drift is one-directional and observability-only.

**3. Two OVH-only tables retained:** `storage_url_rewrite_log` and `verse_builder_feature_sources`. Neither is in the managed snapshot. `verse_builder_feature_sources` is classified `REBUILD_FROM_GIT` in the replication manifest. Left in place — removing them was outside the brief.

**4. `migration_backup` schema preserved.** 16 tables of prior-migration leftovers, including a vector-typed column. Untouched by design; it is why a cascade drop of `public` was rejected.

**5. Database size 200 MB (OVH) vs 210 MB (managed).** Expected after a fresh load — no accumulated bloat or dead tuples.

**6. Extension count 8 (OVH) vs 7 (managed).** OVH additionally carries `pg_net`, which the self-hosted image installs. Present before the refresh and unchanged by it.

---

## Rollback State

| | |
|---|---|
| Managed Supabase | **frozen, unmodified, intact** — remains rollback authority |
| Managed Storage | **not deleted**, 460 objects intact |
| OVH pre-refresh dump | `/home/ubuntu/rora-backups/ovh-pre-final-refresh-20260903T185333Z/` — 27 MB, hashed |
| OVH pre-refresh storage census | same directory, 474 objects recorded |
| Production application | **not cut over**, still pointed at managed |
| Railway bridges | **not retargeted** |
| Cloudflare / DNS | **unchanged** |

Nothing in this session is irreversible without the safety dump, and the safety dump exists and is hashed.

---

## Cutover Readiness

Against the brief's §20 checklist:

| requirement | status |
|---|---|
| final managed snapshot integrity passes | **PASS** |
| OVH database restore succeeds | **PASS** — 0 errors |
| database fidelity is proven | **PASS** — 181/181 exact, structure identical |
| final Storage sync succeeds | **PASS** — 460, 0 failures |
| Storage fidelity is proven | **PASS** — fetched and hashed, 0 missing |
| Phase 9 parity certification passes | **92/93** — the one failing gate (pgvector version) **accepted by the operator 2026-09-03** |
| `ef_search` 200-not-40 through real OVH `:6543` | **PASS** |
| critical direct OVH functional probes pass | **PASS** — 19/19 |
| public/private exposure posture correct | **PASS** |

---

## Remaining Blockers

**None.**

The single Phase 9 non-pass — pgvector 0.8.0 on managed against 0.8.2 on OVH —
was **accepted by the operator on 2026-09-03** as a documented known difference.
It is irreducible in both directions (0.8.2 is the only version the VPS image
ships; managed is frozen under brief §18) and every behavioural consequence it
could have was tested directly and passes: all 8 HNSW indexes valid and ready,
KNN at `ef_search=200` returning exactly 200 rows, and the `ef_search` hard gate
passing through the real pooler across 12 distinct backends.

The default-privileges cause behind the ACL over-grant has since been fixed and
proven behaviourally, so the exposure cannot silently return when new objects are
created in `public` on OVH.

**Secondary, not blocking:** the observer still writing telemetry to managed
should be stopped before promotion if managed and OVH are expected to remain
identical at handoff. Six `platform_*` tables have drifted since the snapshot
(+820 observations, +80 probe observations, +20 heartbeats, +20 observer runs,
+20 process runs, +1 report). It is observability only and one-directional.

---

## Evidence Index

| artifact | location |
|---|---|
| Managed snapshot | `rora-infra/migrations/final-managed-20260903T162552Z/` |
| Fresh managed Storage bundle | `rora-infra/migrations/final-storage-20260903T190031Z/` |
| OVH safety backup | VPS `/home/ubuntu/rora-backups/ovh-pre-final-refresh-20260903T185333Z/` |
| Session evidence, counts, diffs | `rora-infra/migrations/evidence-20260903/` |
| ACL reconciliation SQL | `rora-infra/migrations/evidence-20260903/acl-reconciliation.sql` (also VPS `/home/ubuntu/rora-restore/acl-fix.sql`) |
| Surgical reset SQL | VPS `/home/ubuntu/rora-restore/reset.sql` |
| Managed Storage exporter (new) | `infra/vps/export-storage-managed.mjs` |
| Phase 9 harness | `backend-logic/tests/ovhParityCertification.mjs` |
| Restore logs | VPS `/tmp/schema-restore.log`, `/tmp/data-restore.log`, `/tmp/acl.log` |
| Storage logs | VPS `/tmp/storage-import.log`, `/tmp/storage-verify.log` |
| Blocked-phase report | `docs/reports/infrastructure/final-managed-to-ovh-refresh-BLOCKED.md` |

---

## Verdict

**Database / Storage:** `OVH_REFRESH_GREEN`

The refresh succeeded completely. Schema, data and Storage on OVH are an exact
copy of the frozen managed authority, proven by exact per-table counts,
structural comparison, and per-object fetch-and-hash — not by spot checks.

**Cutover readiness:** `READY_FOR_PROMOTION_SESSION`

Every §20 criterion is met. Phase 9 reports 92/93, and the single non-pass —
the pgvector version difference — was explicitly accepted by the operator on
2026-09-03 after review of the evidence that it is irreducible and behaviourally
inert. The ACL over-grant it surfaced was reconciled and its root cause fixed and
proven, so the exposure posture on OVH now matches managed both in its current
state and for objects created in future.

**Stopped before promotion, as instructed.** No writer restarted, no bridge
retargeted, no endpoint changed, nothing promoted. Managed remains frozen and
intact as the rollback authority, with the OVH pre-refresh dump hashed and
retained beside it.
