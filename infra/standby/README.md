# Rora warm-standby activation package

This directory contains the database manifest and SQL required to prepare
`rora-data` as a warm standby for the managed Supabase project. Managed Supabase
remains authoritative. Nothing in this package changes routing or promotes the
self-hosted stack.

The SQL is intentionally split by execution target:

- `managed-publication.sql`, `drop-publication.sql`, and
  `drop-replication-slot.sql` run on the managed direct PostgreSQL endpoint.
- `local-subscription.sql`, `disable-subscription.sql`, and
  `drop-subscription.sql` run on `rora-data` PostgreSQL.
- `promotion-sequence-sync.sql` runs on managed PostgreSQL and emits SQL that is
  reviewed and then applied to `rora-data` immediately before promotion.
- `schema-fingerprint.sql`, `status-primary.sql`, and `status-standby.sql` are
  read-only status inputs.

Activation is forbidden until every gate in
`docs/runbooks/standby/activation.md` is green. In particular, a pooler endpoint
is not a substitute for a direct replication-capable PostgreSQL endpoint.

## Environment contract

The shell tools use standard libpq fields with `MANAGED_` or `STANDBY_`
prefixes. Required secret values come from the operator environment or secret
manager; scripts do not read repository `.env` files.

```text
MANAGED_PGHOST
MANAGED_PGPORT=5432
MANAGED_PGDATABASE=postgres
MANAGED_PGUSER
MANAGED_PGPASSWORD
MANAGED_PGSSLMODE=require

STANDBY_PGHOST
STANDBY_PGPORT=5432
STANDBY_PGDATABASE=postgres
STANDBY_PGUSER
STANDBY_PGPASSWORD
STANDBY_PGSSLMODE=require

STANDBY_PUBLICATION_NAME=rora_app_publication
STANDBY_SLOT_NAME=rora_standby_slot
STANDBY_SUBSCRIPTION_NAME=rora_standby_subscription
STANDBY_SCHEMA_INCLUDE=public
```

Because the hardened `rora-data` topology intentionally does not publish host
port 5432, local tools may use `STANDBY_PSQL_CONTAINER=supabase-db` instead of
the `STANDBY_PG*` fields. The container must already contain its normal libpq
environment. This does not reopen the removed host listener.

Subscription creation additionally reads `MANAGED_REPLICATION_DSN` from the
environment inside `psql`. Never put that value in a command line, report, or
repository file.

`STANDBY_COPY_DATA` has no implicit default and must be set to literal `true` or
`false` after the bootstrap strategy is approved. `true` asks PostgreSQL to do
the initial table copy; `false` is valid only when a separately verified base
copy already exists.

Storage tools use two configless rclone S3 remotes:

```text
MANAGED_STORAGE_ENDPOINT
MANAGED_STORAGE_ACCESS_KEY_ID
MANAGED_STORAGE_SECRET_ACCESS_KEY
MANAGED_STORAGE_REGION=auto

STANDBY_STORAGE_ENDPOINT
STANDBY_STORAGE_ACCESS_KEY_ID
STANDBY_STORAGE_SECRET_ACCESS_KEY
STANDBY_STORAGE_REGION=auto

# Optional comma-separated allowlist; default is the union of visible buckets.
STANDBY_STORAGE_BUCKETS
```

Both endpoints must be Supabase Storage S3/object endpoints. Raw Docker-volume
copying is unsupported because self-hosted Storage must retain authority over
its own object-version metadata.

## Status commands

```bash
scripts/standby/status-db.sh
scripts/standby/status-storage.sh
scripts/standby/status-schema.sh
scripts/standby/status-all.sh
scripts/standby/check-direct-source.sh
scripts/standby/check-replication-manifest.sh
```

Pass `--json` for machine-readable output. The default WAL thresholds are 1 GiB
warning and 5 GiB critical; override them with
`STANDBY_WAL_WARNING_BYTES`/`STANDBY_WAL_CRITICAL_BYTES` only through an
approved operational change.
