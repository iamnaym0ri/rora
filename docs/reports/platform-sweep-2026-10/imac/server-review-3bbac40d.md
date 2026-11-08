# Round 2.2.7 migration verifier correction review

**REVIEW-PASS** — source correction and exact-head CI accepted.
Fetched server-source `3bbac40da93789b631ed4b9cf3172bb4903d8c20`,
`server/platform-sweep-227`, source-ready #2230. Task `imac-review-server`,
execution `imac-mw7kquly-ef06s`, 8 November 2026. Review is limited to the delta
from `04d43b917a28967488c997d7e150aa5ffd6ef2a7` and the verifier's touched guards.
Earlier passes carry from #2228.

## PS-SEC-DB-769 correction

The migration 46 verifier now rejects both states that previously emitted a false
success:

- Each required comparison uses `IS NOT TRUE`. A missing fixed search path,
  including NULL `proconfig` after RESET, fails. The function must be SECURITY
  DEFINER, with exactly the expected configuration and no PUBLIC EXECUTE.
- Both unique indexes are constrained by `pg_index.indrelid` to the owner-log
  table. Full index definitions also include that relation. A same-named index on
  a decoy table fails, even when it has the expected columns and predicate.
- Missing tables and missing/disabled/wrong-function triggers fail. The trigger
  function lookup is bound to its public schema, exact name and zero arguments;
  default ACL handling uses the function owner and treats PUBLIC EXECUTE as a
  failure. The verifier remains a read-only transaction.

The updated PostgreSQL proof preserves all 13 accepted checks and adds two
regression groups. Its archived old verifier is byte-identical to `04d43b91`:
the old SQL accepts NULL configuration and the decoy index, whereas the new SQL
rejects both. The proof also rejects a different fixed path and a removal-index
decoy. Restoring the correct objects passes.

No remaining source defect was found in this delta. Register 769 is
**fixed-unverified**: independently accepted on source and disposable databases;
the production post-apply receipt remains release-grant work. This does not claim
that migration 46 has been applied or that the owner accepted the release.

## Evidence

| Proof | Result and boundary |
| --- | --- |
| Exact diff | Six paths: verify SQL, proof, old-verifier fixture and three server documentation/evidence files. No application product or contract change. |
| Artifact hashes | 5/5 match: corrected verifier `9a900d6f…`, report `284abc39…`, unchanged forward `f68c8987…`, unchanged rollback `b5a602dd…`, exact superseded-verifier fixture `95fcdf47…`. |
| Independent migration proof | 15/15 on disposable native PostgreSQL **18.4** on the iMac. Exact migration SQL, real API writer/reader through pgRestSubset, concurrency, Reader removal, rollback and reapply. |
| Independent reviewer controls | 7/7: valid state, invoker rejection, PUBLIC EXECUTE rejection, NULL-path rejection, wrong-table-index rejection, restored-index success and disabled-trigger rejection. |
| Hosted PG17/security proof | Run **42463351309**, job **128677199517**: ciGate 11/11; all **33** PostgreSQL proof files reached in the fail-fast chain; migration46 **15/15**, including both old-red/new-green controls; job success. This is hosted PG17 evidence, separate from local PG18.4. |
| Boundaries carried by identity | Forward/rollback, runtime logging writer/reader, moderation repository, worker mapping and legal release bytes unchanged. 357 bindings; activationAllowed=false. |

Exact-head CI is recorded separately in `evidence/server-review-3bbac40d/hosted-ci.json`
and evaluated using this source's `infra/release/ciGate.mjs`: **evaluateCi=true**.
All ten required jobs pass, without exceptions. Baseline run42463351313, Secret
Scan run42463351366 and Backend Suites run42463351309 are completed/success.
The hosted whole backend suite passed **4818/4818 tests in 310 files**. The
nonrequired Public Schema Exposure job was skipped; it is not part of the ten.

The review used an exact git-archive export, lockfile-identical dependencies and
no .env. The first adapted reviewer control left its intentionally broken index
in place before checking a disabled trigger, so the corrected verifier rejected
the earlier index defect first. The reviewer fixture was corrected to restore the
index between independent controls; final 7/7 passes. This was fixture sequencing,
not a candidate defect; its initial log is retained. Owned disposable servers and
data directories were cleaned up. No historical Vitest or worker suites were
rerun locally because their product bytes did not change.

## Carried release limits and next step

Accepted 117/120/487/123/490, 767/768 and 124 source/fixture results carry. Migration46
is still a sensitive audit/moderation change: pre-approved within the batch, but
production apply and post-apply checks occur only under the owner's release grant.
No new table was introduced; D-066's new-table requirement is not triggered, while
the real writer/reader runtime-identity proof carries. Run the corrected verifier
with sha256 `9a900d6fa6fdb54df1cf6263feaabebe1fd4aaf137770a82f2e58fdb8b567264`
after applying the unchanged forward migration.

Worker policy pin and exact affected holds remain UNKNOWN until the prescribed
owner-release reads. No held content was cleared. Call push remains backlog
PS-FEAT-CALL-PUSH; 490 covers in-app Answer only. Native source ba8ca5cab and its
server review #2215 carry. Phone behavior and owner acceptance remain separate.

This server source is ready for the coordinator's combined-release assembly
chain; its exact-head CI gate has passed. Android needs no API-shape change
for this verifier-only correction; assembly must include the corrected verifier.

MAIN UI TOUCHED: none. Skills used: none. No product edit, build, install, phone,
production SQL, deploy, environment change, user email or social action. The five
inherited untracked paths remain preserved.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-3bbac40d.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-3bbac40d/
