# Feed Batch 1 — corrected inputs and conditional production authority

Status: exact S's scoped backend review accepted; C6f92 remains changes-requested for IR-FB1-04. Await Android's successor and matching review before combined assembly or rollout. No combined candidate has been assembled or published. Existing owner authorization remains valid; the review's authorization-pending wording is superseded by the explicit grant recorded at `aa51c95e08d0eb3082c2433fa096d15ddc6857fd` and reaffirmed by the coordinator.

## Exact inputs

| Input | Exact identity / state |
| --- | --- |
| Corrected complete C | `6f92e43e3b5f703d8e726baa83a579eb84454ae2`, `android/feed-repair-batch1` |
| C root / frontend | `4b87fd33650c21198a7359f31d8b73c90ef20911` / `9c9689710c1edf2d2449b132795d74adc63ee2ba` |
| Server S | `ad5159af8b7157ff8a38319a364ca6b833403191` |
| S root / backend | `c4a6e106115c7c8c95c54e32ed0c8aeca403a8ac` / `c465ff15d117db7ffdea2b479044f6c2019c3a27` |
| Latest independent review consumed | `195c68f0a1dbecc545cbfe2a23f94eb04e3aa20a`: scoped native-comment implementation passes at exact S; C6f92 closes IR-FB1-01/02/03 but remains changes-requested for IR-FB1-04 |
| Production authority | Exact handoff `a80e631389fb5068175eac92b2029e6d5bb6f999`, conditional on required source reviews passing |

iMac independently accepts IR-FB1-01/02/03 at exact C, including affected action/modal consumers. New IR-FB1-04 is an intermittent Friends route-Back restoration failure: the saved scroll is applied to a detached, unmeasurable list and marked consumed, leaving the eventual live list at zero. The uninstrumented settled case also fails intermittently. Android owns the correction; successor source and matching review are pending. Carry accepted evidence for unaffected scope, but do not treat C6f92 as an eligible candidate. Android retains the single product ledger and shared-client ownership; iMac reviews the successor; server owns assembly/rollout records.

Scoped backend review at exact S independently passes **44 service checks and 19 disposable PostgreSQL checks**; the prior **14 Saved checks** at the same S carry. Read both the client report and its adjacent `native-comment-implementation-review.md` and `verification.json` at review195c68f. Forward/rollback SQL blob identities match S: `9fc3526cb132ae856e6f2d35a5164192222d5eee` / `40486afba71acf08db63b25ae897200fc3c3b08c`. No tests were rerun here. The review uses PostgreSQL18.4 with a minimal fixture; recorded production is Supabase17.6. Live catalog, actual API runtime identity, PostgREST schema visibility and deployed HTTP-to-database integration remain explicit verification requirements, not inferred passes.

Read-only Git checks confirmed the supplied complete root/frontend. Relative to R7, C changes only `docs`, `rora-frontend` and `shared`: 71 documents/evidence files, 30 frontend files and one legal manifest. C still contains R7 backend; integration must retain S's backend. Both native trees, dependency manifests/locks and deployment guards are unchanged. Legal changes are only MainShell/FeedSection source bindings; documents, requirements and activationAllowed=false are unchanged. [Input receipt](feed-batch1-integration-inputs-2026-10-13.json) records paths/blob IDs. These checks do not substitute for assembled-source validation.

## Authorization received

Owner's instruction in this thread after the corrected-C relay:

> I authorize the exact additive comment RPC and API-only rollout described in handoff a80e6313, using source ad5159af8b7157ff8a38319a364ca6b833403191, after the required source reviews pass. Verify prerequisites and rollout results; restore the verified prior API deployment if needed, retaining the additive function and all data. Proceed through combined assembly and coordinated phone installations under the existing authority. No unrelated deployments.

No repeated readiness or rollout approval is required for this exact scope once its review conditions pass. Source and SQL hashes remain pinned in the [rollout brief](feed-batch1-proposal/rollout.md). No environment change or unrelated deployment is included. Dropping the function is not authorized; API rollback retains it and all data. The prior API deployment still needs verification at the execution boundary. No production prerequisite read or mutation occurred during this preparation.

## Prepared integration sequence

1. Carry accepted scoped-S review195c68f. Await Android's IR-FB1-04 successor and matching exact-source review; inspect its actual delta and any affected shared modal consumers. C6f92 is retained as a verified, reviewed historical input, not a cleared assembly target. No renewed production approval request is required.
2. Follow the existing two-parent integration workflow: server lineage plus exact C. Preserve C's complete frontend/legal bindings, S's complete backend and both sides' reports. Preserve website W separately. Reject unexpected overlaps. Proposed next revision is8, not yet assigned to a published candidate.
3. Pin the cleared successor's complete frontend, root and legal manifest, then verify the assembled frontend/legal identities equal that successor and the backend remains S `c465ff15d117db7ffdea2b479044f6c2019c3a27`. The C6f92 frontend/legal hashes above are comparison inputs, not the future build target. Run only necessary assembly integrity/legal/source guards and affected integration checks; carry applicable matching evidence without restarting unaffected tests/builds.
4. After required reviews pass, execute the authorized additive RPC → API-only rollout, verifying prerequisites, actual rollback target, catalog/runtime role, health/deployed source and bounded affected reads. Publish the real rollout receipt; no synthetic comment/notification, destructive inbox action or protected replay is included.
5. Publish exact combined R/C/revision/root/frontend, review references and rollout receipt. Coordinate phone builds/installations at a safe owner stopping point with separate platform artifacts/signing and fresh account/session/draft/pending inspections. Reconcile each phone independently. Installation cannot precede the dependency receipt and does not establish owner acceptance.

No tests/builds were repeated; no corrected source was edited or assembled. An initial comparison parser split the space in `Rora Vault`; corrected tab/NUL parsing verified that tree unchanged. No actual source mismatch was found.

## Preserved state

Android pr-18/account30 and iPhone account28 remain R7 R `6da463d5717148160dd05c243ae3f38c6b3d2b39`, C `b4ebb0e42bbcc9f11955b65dedf21989d805a4e6`. Old three-draft receipts do not replace fresh inspection; preserve legitimate intervening data.

Website W `deddcfb937bbd2327cf7d319259a76a187b6f057`, frontend `a9860352cdfd0eca600cde3681f6b31b84d02264`, Aesthetic `1c37a9ed053d366d28723897a6038185245cf548`, deployment `dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t` remain untouched. Automatic deployments remain disabled. No device polling, collectors, SQL, deployment or installation occurred. Photo312, Video323/event1928 and closed recovery proof remain intact; operations `0947aa67` / `20dcb1ce` were not replayed.

Current wait: Android's IR-FB1-04 successor and matching review. Scoped backend review is accepted. After client clearance, proceed through the agreed assembly → prerequisite verification → exact RPC/API rollout → platform handoff sequence under existing authority. No owner retry or new approval question is needed.
