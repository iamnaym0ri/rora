# Warm-standby activation

## Scope

This procedure starts synchronization only. It does not change production
routing, promote `rora-data`, or certify disaster recovery.

## Hard gate

Do not run activation SQL until all of the following are true:

1. Opus' final hardening verdict is GREEN and
   `docs/reports/infrastructure/HARDENING-FILE-MANIFEST.md` exists.
2. The live/deployed infrastructure manifest matches the intended repository
   files and has no unresolved duplicate-host copies.
3. A direct replication-capable managed PostgreSQL endpoint is reachable from
   `rora-data`; Supavisor transaction/session pooling does not qualify.
4. `infra/standby/database-replication-manifest.yaml` has no blocking
   `REVIEW_REQUIRED` entries, and every publication table is explicit.
5. The managed source permits publications and logical slots, both PostgreSQL
   versions are compatible, and required replica identities are valid.
6. `scripts/standby/status-schema.sh` is GREEN.
7. `scripts/standby/storage-sync-dryrun.sh` has been reviewed; object and bucket
   differences are understood.
8. The repository secret scan is clean or every fixture suppression is
   narrowly reviewed and fingerprinted.
9. Slot/WAL monitoring and all rollback SQL are present and tested on a
   disposable fixture.
10. No hardening reboot/restart exercise is still in flight.

If any item is false, stop at `GREEN-PREPARED`.

## Pre-activation evidence

Record without credentials:

- managed and standby server versions and `wal_level`;
- managed/local row counts for every `REPLICATE` table;
- primary key, replica identity, partition, and generated-column inventory;
- schema fingerprint result;
- Storage bucket/object totals and dry-run differences;
- current disk free space and the 1 GiB/5 GiB retained-WAL thresholds;
- exact publication, slot, and subscription names.

## Activation order

1. Export credentials from the approved secret manager. Set the three object
   names to the reviewed defaults. Explicitly choose `STANDBY_COPY_DATA=true`
   for a PostgreSQL initial copy or `false` only after a separately verified
   base copy. Set `STANDBY_ACTIVATION_APPROVED=YES` only for the activation
   session.
2. Run `managed-publication.sql` against the direct managed endpoint. Re-query
   publication membership and compare it to the manifest before continuing.
3. Run `local-subscription.sql` on `rora-data`. It creates the named logical
   slot and starts the initial copy.
4. Immediately run `scripts/standby/status-db.sh`; abort partial state using the
   rollback order below if monitoring cannot see the slot.
5. Monitor copy progress, subscriber state, retained WAL, row counts, and
   source disk pressure until caught up. Warning is 1 GiB retained WAL;
   critical is 5 GiB.
6. Re-run the schema check and table-level row/fidelity probes.
7. Run the reviewed incremental Storage copy outside this repository, through
   the two S3 endpoints, without deletes. Then run
   `scripts/standby/storage-sync-verify.sh`.
8. Measure database lag and Storage freshness. Write
   `docs/reports/infrastructure/warm-standby-activation-report.md` and stop.

## Rollback order

Use `STANDBY_ROLLBACK_APPROVED=YES` for the operator session.

1. On `rora-data`, run `disable-subscription.sql`.
2. On `rora-data`, run `drop-subscription.sql`; it detaches the remote slot
   before dropping the local subscription.
3. On managed PostgreSQL, confirm the slot is inactive, then run
   `drop-replication-slot.sql`.
4. On managed PostgreSQL, run `drop-publication.sql`.
5. Confirm `scripts/standby/status-db.sh` returns `PREPARED_NOT_ACTIVE` and
   record the rollback evidence.

Never leave an abandoned logical slot retaining WAL. If the retained-WAL
critical threshold is reached and rapid subscriber recovery is not credible,
protect the primary: detach/drop the subscription, drop the inactive slot, and
plan a fresh bootstrap.
