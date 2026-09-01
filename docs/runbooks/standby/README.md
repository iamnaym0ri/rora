# Warm-standby runbooks

Managed Supabase is the production authority. `rora-data` is only a standby
candidate until the activation gate is explicitly passed, and it remains a
standby after synchronization begins. These runbooks do not authorize failover.

Proposed, not-yet-demonstrated objectives:

- database replication lag: less than 60 seconds in normal operation;
- Storage freshness: less than 15 minutes in normal operation;
- schema drift: zero unapproved differences;
- recovery time after a certified operator decision: less than 30 minutes.

The targets become claims only after activation measurements and Phase 4
failover/recovery certification exist.

Runbooks:

- `activation.md`: gate and safe activation ordering;
- `promotion.md`: draft promotion sequence for Phase 4;
- `failback.md`: draft rejoin/failback procedure;
- `development-fallback.md`: isolated development use of the standby.

Operational state is obtained with `scripts/standby/status-all.sh`. The command
does not replace review of the hardening manifest, replication manifest, or
current incident context.
