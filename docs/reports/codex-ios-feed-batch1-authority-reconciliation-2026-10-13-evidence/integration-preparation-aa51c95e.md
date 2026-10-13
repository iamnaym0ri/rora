# Feed Batch 1 — corrected inputs and conditional production authority

Status: integration inputs verified; matching corrected-client and remaining scoped backend reviews pending. No combined candidate has been assembled or published. This supersedes the earlier waiting-for-corrected-source and unapproved-production states; neither review nor rollout is complete.

## Exact inputs

| Input | Exact identity / state |
| --- | --- |
| Corrected complete C | `6f92e43e3b5f703d8e726baa83a579eb84454ae2`, `android/feed-repair-batch1` |
| C root / frontend | `4b87fd33650c21198a7359f31d8b73c90ef20911` / `9c9689710c1edf2d2449b132795d74adc63ee2ba` |
| Server S | `ad5159af8b7157ff8a38319a364ca6b833403191` |
| S root / backend | `c4a6e106115c7c8c95c54e32ed0c8aeca403a8ac` / `c465ff15d117db7ffdea2b479044f6c2019c3a27` |
| Latest independent review read | `272164e8d0cbac7ddfcb4c96b0c8bfaa3264c69d`: final Reader Saved delta passes; does not approve corrected C or remaining server scope |
| Production authority | Exact handoff `a80e631389fb5068175eac92b2029e6d5bb6f999`, conditional on required source reviews passing |

Android's report at exact C records IR-FB1-01/02/03 source-fixed, affected-consumer checks and final server compatibility. Author evidence does not replace iMac's pending exact-source review. Android retains shared-client ownership and the single requirement ledger; iMac owns client/scoped-server review; server owns assembly and rollout records.

Read-only Git checks confirmed the supplied complete root/frontend. Relative to R7, C changes only `docs`, `rora-frontend` and `shared`: 71 documents/evidence files, 30 frontend files and one legal manifest. C still contains R7 backend; integration must retain S's backend. Both native trees, dependency manifests/locks and deployment guards are unchanged. Legal changes are only MainShell/FeedSection source bindings; documents, requirements and activationAllowed=false are unchanged. [Input receipt](feed-batch1-integration-inputs-2026-10-13.json) records paths/blob IDs. These checks do not substitute for assembled-source validation.

## Authorization received

Owner's instruction in this thread after the corrected-C relay:

> I authorize the exact additive comment RPC and API-only rollout described in handoff a80e6313, using source ad5159af8b7157ff8a38319a364ca6b833403191, after the required source reviews pass. Verify prerequisites and rollout results; restore the verified prior API deployment if needed, retaining the additive function and all data. Proceed through combined assembly and coordinated phone installations under the existing authority. No unrelated deployments.

No repeated readiness or rollout approval is required for this exact scope once its review conditions pass. Source and SQL hashes remain pinned in the [rollout brief](feed-batch1-proposal/rollout.md). No environment change or unrelated deployment is included. Dropping the function is not authorized; API rollback retains it and all data. The prior API deployment still needs verification at the execution boundary. No production prerequisite read or mutation occurred during this preparation.

## Prepared integration sequence

1. Consume matching review of exact corrected C and the remaining scoped review of exact S; resolve concrete findings before proceeding. Review272164 covers only the final Reader Saved delta and predates corrected C.
2. Follow the existing two-parent integration workflow: server lineage plus exact C. Preserve C's complete frontend/legal bindings, S's complete backend and both sides' reports. Preserve website W separately. Reject unexpected overlaps. Proposed next revision is8, not yet assigned to a published candidate.
3. Verify assembled frontend `9c9689710c1edf2d2449b132795d74adc63ee2ba`, backend `c465ff15d117db7ffdea2b479044f6c2019c3a27`, and legal manifest blob `fa4a78979ec748bae3791f50b70cabf21785a4fc`. Run only necessary assembly integrity/legal/source guards and affected integration checks; carry applicable matching evidence without restarting unaffected tests/builds.
4. After required reviews pass, execute the authorized additive RPC → API-only rollout, verifying prerequisites, actual rollback target, catalog/runtime role, health/deployed source and bounded affected reads. Publish the real rollout receipt; no synthetic comment/notification, destructive inbox action or protected replay is included.
5. Publish exact combined R/C/revision/root/frontend, review references and rollout receipt. Coordinate phone builds/installations at a safe owner stopping point with separate platform artifacts/signing and fresh account/session/draft/pending inspections. Reconcile each phone independently. Installation cannot precede the dependency receipt and does not establish owner acceptance.

No tests/builds were repeated; no corrected source was edited or assembled. An initial comparison parser split the space in `Rora Vault`; corrected tab/NUL parsing verified that tree unchanged. No actual source mismatch was found.

## Preserved state

Android pr-18/account30 and iPhone account28 remain R7 R `6da463d5717148160dd05c243ae3f38c6b3d2b39`, C `b4ebb0e42bbcc9f11955b65dedf21989d805a4e6`. Old three-draft receipts do not replace fresh inspection; preserve legitimate intervening data.

Website W `deddcfb937bbd2327cf7d319259a76a187b6f057`, frontend `a9860352cdfd0eca600cde3681f6b31b84d02264`, Aesthetic `1c37a9ed053d366d28723897a6038185245cf548`, deployment `dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t` remain untouched. Automatic deployments remain disabled. No device polling, collectors, SQL, deployment or installation occurred. Photo312, Video323/event1928 and closed recovery proof remain intact; operations `0947aa67` / `20dcb1ce` were not replayed.

Current wait: matching corrected-C and scoped-S reviews. No owner retry or new approval question is needed.
