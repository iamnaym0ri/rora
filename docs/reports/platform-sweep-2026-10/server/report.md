# PLATFORM-SWEEP: server report

Role: server (Claude Code, rora-Server). Branch `server/platform-sweep`, base `76f721a63c5261de555501afd6469f12a494b2bb`. That is the live API: `/health` `deployedSha` read at 22:54Z on 28 Oct, equal to the coordinator's named commit. The register is `findings.json` (Part 2 §4 format; IDs PS-…-001 to 399).

## Status by pinboard item

| Item | State | Where |
|---|---|---|
| PS-U.01 CHILD-SAFETY-L1 built, every entry point through Shield before storage | in progress (chunk 1 implemented on source) | `child-safety-l1.md` §1, §2 |
| PS-U.02 match handling | in progress: block, encrypted evidence, legal hold, suspension, alert, case, audit are implemented. Quarantining existing media is open (PS-SAFE-API-005) | `child-safety-l1.md` §4 |
| PS-U.03 fail closed and health | in progress: holds and `/health` are implemented; the platform heartbeat is open | `child-safety-l1.md` §2, §6 |
| PS-U.04 reviewed and released | not started (needs a server-source) | — |
| PS-U.05 backfill | not started (separate owner grant) | `child-safety-l1.md` §7 E |
| PS-1.01 to PS-1.06 Phase 1 audit | not started. The CHILD-SAFETY-L1 catalog reads already cover part of the RLS and grants work (PS-SEC-DB-003, PS-SEC-DB-004) | — |

## Production reads made (read-only, §1.3)

Every query is in the scripts beside its results, under `evidence/catalog/`:
- `l1-catalog.mjs`
- `l1-storage-catalog.mjs`
- `l1-modhist-guard.mjs`

Each ran in one `BEGIN … READ ONLY` transaction that was checked with `transaction_read_only=on` and rolled back. The scripts report names and counts only.
