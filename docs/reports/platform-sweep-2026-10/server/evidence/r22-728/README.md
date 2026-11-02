# PS-FUNC-API-728 evidence (iMac review R1 of 069bd899)

- `composerStageConsumers-pgproof.txt`: `node backend-logic/tests/composerStageConsumers.pgproof.mjs` on a disposable postgres:17,
  14/14. Step 1 is the negative control (before migration 26: two racing creates both commit, R1 reproduced); then the fix,
  rollback-of-the-first, failed insert, same-parent edits, room replacement, unchanged multipart/forward stages, the shared
  finalizer's expiry refusal, the D-066 runtime identity, the stage cascade, the lock-first data-preserving rollback and re-apply.
- `imac-stage-consumption-probe.adapted.mjs`: the iMac's probe (`19e2bb4c`, sha256 `f34c3e6f…`) with exactly 6 lines marked
  ADAPTED: the Linux embedded-postgres binary path, a data directory under the OS temp dir, the three API roles and a minimal
  `verse_chat_messages`, and the candidate's migration 26 applied after the finalizer. Nothing else changed.
- `imac-stage-consumption-probe.run.txt`: on PostgreSQL 18.4 the probe now stops at its defect line (`await insert(b)`, line 87)
  with `media_upload_already_used`: the second post is refused, so the two-posts reproduction no longer happens. The temporary
  cluster and its data directory were removed.
