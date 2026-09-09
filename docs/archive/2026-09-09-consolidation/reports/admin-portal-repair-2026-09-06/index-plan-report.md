# R5 — index plans, measured against an isolated database

**Date:** 6 September 2026 · **Phase:** R5 · **Status:** measured, migration prepared and deliberately **unapplied**

The brief was explicit that the recon's index claim must not be repeated as a
guarantee:

> Do not repeat the recon's index shortcut as a guarantee. An index on
> `lower(username)` does not automatically accelerate `username ILIKE 'q%'`; the
> expression, operator, collation and operator class must match a usable plan.

So it was measured.

## Method

* **Isolated, disposable database.** `supabase/postgres:17.6.1.136` in a
  container on port 55433 with a throwaway password, destroyed afterwards. No
  production connection, no production data, no production credentials. All
  objects in their own `r5` schema.
* **PostgreSQL 17.6**, matching production's major version.
* **Meaningful synthetic volume**, because a sequential scan on a tiny fixture
  is not itself a defect and proves nothing either way:

  | Table | Rows |
  |---|---|
  | `rora` (accounts) | 200,201 — including 201 all-numeric usernames |
  | `moderation_subject_state` | 300,040 |
  | `privilege_audit_log` | 500,000 |

* Every measurement is `EXPLAIN (ANALYZE, BUFFERS)` on the exact query shape the
  repaired code issues, before and after each candidate index, with `ANALYZE`
  run between.
* Harness: `harness/index-plans.sql` (schema + volume),
  `harness/index-plans-measure.sql`, `harness/index-plans-followup.sql`.
  Raw output: `harness/index-plans-output.txt`,
  `harness/index-plans-followup-output.txt`.

## The recon's claim, refuted

`create index rora_lower_username_idx on rora (lower(username))`, then the two
lookups again:

| Query | Before the index | After the index |
|---|---|---|
| `username ILIKE '%name_4242%'` | Seq Scan, cost 5361.51, 2,859 buffers | **Seq Scan, cost 5361.51, 2,859 buffers** |
| `username ILIKE 'user_4242%'` | Seq Scan, cost 5361.51, 2,859 buffers | **Seq Scan, cost 5361.51, 2,859 buffers** |

Identical. Not "slightly better" — unchanged, to the buffer.

Three independent reasons, each sufficient on its own:

1. **The expression does not match.** The index is on `lower(username)`; the
   predicate is on `username`. The planner has no rewrite that connects them.
2. **The operator class is wrong.** A default `text` b-tree gets `text_ops`,
   which orders by collation. `LIKE`/`ILIKE` prefix matching needs
   `text_pattern_ops`; substring matching needs a trigram index and cannot use a
   b-tree at all.
3. **The leading wildcard is fatal to a b-tree regardless.** `'%x%'` has no
   prefix to seek on.

`lower(username)` is not in the prepared migration.

## What actually works

### Username substring search — trigram GIN

`/users/search` matches `username ILIKE '%q%'`. Substring, not prefix, on
purpose: an operator investigating an account usually has a fragment, and the
route now states `matchMode: "contains"` rather than implying more.

| | Plan | Cost | Buffers |
|---|---|---|---|
| No index | Seq Scan | 5361.51 | 2,859 |
| `gin (username gin_trgm_ops)` | Bitmap Index Scan | **135.36** | **15** |

190× fewer buffers. The numeric-handle case the old search could not reach at
all (`@1100` → `username ILIKE '%1100%'`) lands at 22 buffers.

### Review queue — two composites

| Query | No index | With index |
|---|---|---|
| `decision_state` + order + limit 50 | parallel seq scan + top-N heapsort, cost 13033, 7,231 buffers | Index Scan, cost **7.17**, **52** buffers |
| `decision_state` + `origin_architecture` + order + limit 50 | cost 11129, 7,231 buffers | Index Scan, cost **16.52**, **8** buffers |

Both are needed; neither serves the other's case. Removing the plain composite
sends the unfiltered queue straight back to 7,231 buffers.

The origin composite **also serves the exact `count(*)`** the repaired list
endpoints ask for, as an Index Only Scan (cost 4154, 615 buffers over 80,000
matching rows). That is what makes returning a real total affordable instead of
a second full scan for every page — the concern that made adding
`count: "exact"` in R3 worth checking.

### Reason codes — the GIN earns its place, but only for selective codes

This one the measurement decided, and it decided it twice.

| Predicate | Plan chosen | Buffers |
|---|---|---|
| Common code (`doxxing`, ~1 in 7 rows), GIN available | **ignores the GIN**, walks `(decision_state, updated_at desc, id desc)` and filters 302 rows | 16 |
| Rare code (`csam_suspected`, 40 of 300,040), GIN available | Bitmap Index Scan on the GIN | **43** |
| Rare code, GIN dropped | parallel seq scan | **7,509** |

The planner is right in both directions: with `ORDER BY … LIMIT 50`, walking an
ordered index and filtering beats a bitmap scan plus a full sort when the
predicate is not selective. The GIN earns its 464 kB on the selective case —
which is the one an operator runs during an incident.

### Audit log — three composites, three shapes

| Query | No index | With index |
|---|---|---|
| `action_type` + time window, ordered | cost 12330, 6,837 buffers | cost **112.64**, **13** buffers |
| exact `(target_type, target_id)`, ordered | cost 10874, 6,749 buffers | cost **8.50**, **3** buffers |
| `correlation_id`, ordered ascending | cost 10354, 6,749 buffers | cost **20.26**, **4** buffers |

No `actor_account_id` index is proposed. The `view_own_audit` scope is already
bounded by one actor's own activity, and `view_full_audit` rarely filters by
actor alone. An index nobody's query reaches is write amplification with no
reader; add one when a measured plan asks for it.

## Disposition

`backend-logic/scripts/sql/PREPARED_2026-09-06_privileged_search_indexes.sql`
holds the seven justified indexes, each annotated with the measurement that
justifies it, with `CONCURRENTLY`, an ordering note, and a rollback.

**It is deliberately unapplied.** Two reasons, both from the brief:

* Production migrations are outside this local repair execution.
* *"The absence of an index does not mean every MVP query requires a
  migration."* Every query here is **correct** without an index. On tables of a
  few thousand rows a sequential scan is the right plan and these indexes would
  be pure write cost. Whether production is at the volume where the plans above
  matter is an operator's judgement about their data, not a consequence of this
  code change.

No search engine was added. These are bounded lookups over three tables; a
separate index service would be a new operational dependency for a problem
seven b-tree and GIN indexes solve.

## Reproducing this

```bash
cd docs/reports/admin-portal-repair-2026-09-06/harness
docker run -d --rm --name rora-r5-plans \
  -e POSTGRES_PASSWORD=throwaway-local-only -e POSTGRES_DB=plans \
  -p 55433:5432 supabase/postgres:17.6.1.136
# wait for the SECOND startup: the image's init runs a temporary server first,
# and pg_isready answers true during it
docker exec rora-r5-plans psql -U supabase_admin -d plans -c 'create schema r5;'
docker cp index-plans.sql rora-r5-plans:/tmp/
docker exec rora-r5-plans psql -U supabase_admin -d plans -f /tmp/index-plans.sql
docker cp index-plans-measure.sql rora-r5-plans:/tmp/
docker exec rora-r5-plans psql -U supabase_admin -d plans -f /tmp/index-plans-measure.sql
docker stop rora-r5-plans
```

Two traps worth recording:

* **The image's init phase runs a temporary server**, and `pg_isready` answers
  true against it. A load script that connects during that window dies with
  *"the database system is shutting down"*. Wait for the second startup.
* **`supabase/postgres` denies `postgres` create rights on `public`.** Use
  `supabase_admin`, and put the measurement in its own schema.
