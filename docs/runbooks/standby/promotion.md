# Standby promotion draft

This is a Phase 4 input, not authorization to fail over. Promotion is forbidden
until a synchronized standby exists and failover/recovery certification has
been completed.

## Preconditions

- an incident commander has made an explicit promotion decision;
- managed-source write availability is understood and split-brain prevention is
  in place;
- database, Storage, and schema status evidence has a timestamp;
- the runtime failover manifest is complete for every reader/writer;
- self-hosted JWT/key requirements are provisioned through the secret manager;
- rollback/failback ownership and communications are assigned.

## Sequence-safe cutover

1. Quiesce or fence every managed writer in the order recorded by
   `infra/standby/runtime-failover-manifest.yaml`.
2. Wait for subscriber catch-up and record the final managed/standby LSN and
   table counts.
3. Run `scripts/standby/prepare-promotion-sequences.sh --dry-run` against the
   quiesced managed source and review every generated `setval` statement.
4. With `STANDBY_PROMOTION_APPROVED=YES`, run the same command with `--apply`.
   The tool takes the greater of the source high-water mark and the highest
   replicated target ID, preventing duplicate IDs after promotion.
5. Disable the subscription before accepting local writes. Do not allow the
   original primary and promoted standby to accept writes simultaneously.
6. Change runtime targets one service at a time following the manifest,
   verifying reads and writes after each change.
7. Route object access only after the final no-delete Storage catch-up and
   verification complete.
8. Record RPO/RTO, missing data, sequence evidence, and every changed secret or
   runtime target.

If the managed source cannot be queried for its final sequence state, promotion
requires a new incident decision. Do not infer safe sequence values from the
standby's current sequence counters alone.
