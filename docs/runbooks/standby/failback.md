# Failback draft

Failback is not certified by the preparation phase. A promoted `rora-data`
instance will contain writes that logical replication never sent back to the
old managed primary, so merely re-enabling the old subscription direction is
unsafe.

## Required design before use

1. Choose a new authority and fence the other side against writes.
2. Snapshot both databases and both Storage namespaces.
3. Produce a table-by-table divergence report, including deletes, identity
   values, generated data, and non-replicated/internal schemas.
4. Rebuild a clean target from the chosen authority, or create a separately
   reviewed reverse publication/subscription. Never form a replication loop.
5. Reconcile Storage through object APIs. Preserve the local
   `storage.objects.version` invariant and retain tombstones until recovery is
   certified.
6. Re-run schema drift, row fidelity, sequence sync, and runtime verification.
7. Move services in the runtime manifest order, then observe before removing
   the fallback.

The safe default after emergency promotion is to treat the promoted system as
the sole source and rebuild the former primary. Any bidirectional merge needs a
separate data-conflict design.
