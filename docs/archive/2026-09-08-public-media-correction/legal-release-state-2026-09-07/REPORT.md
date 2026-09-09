# Rora legal release: implementation state and completion plan

**Assessment date:** 7 September 2026. **Scope:** the Terms, Privacy Policy, Contact page, related signup/age/deletion behavior, admin-data coverage and their coordinated release. This is a status and handoff report, not a new legal opinion or a claim that the entire Rora application has been audited.

**Current outcome: changes are saved in the repository and substantial parts have passed local tests. The replacement Terms and Privacy Policy are not selected by the normal app. The coordinated release is blocked, and its production deployment has not been completed by this legal-repair work.**

“Applied” was previously used too loosely. Source edits, a generated policy candidate, a selected catalog, database migration, a running service and publication are separate states. A file being present does not prove that a server has loaded it or that users receive it. This report uses those distinctions throughout.

## 1. What is actually done, and what is not

| Area | Present state | Practical meaning / remaining work |
|---|---|---|
| Terms wording | **Prepared locally; not activated.** | The earlier repair produced the revised MVP Terms. The later admin review required no further Terms body change. T19 and publication facts still need the decisions below. |
| Privacy wording | **Updated locally; not activated.** | The candidate now covers birthday/session analytics, platform staff email access, notes, audit records, retention limits and rights requests. Normal policy selection still uses the older document. |
| Contact page | **Source edits applied.** | New reporting, age-correction and privacy-request instructions, including notes/audit/analytics, are in the real frontend component. It will render them when this source is served. Production publication and inbox operation were not established. |
| Birthday prompt and signup UI | **Source edits applied; locally tested.** | The prompt explains eligibility, retry checks and later account age statistics. Existing age, validation and responsive flow work is in source. Seeing the UI is not proof of the new database enforcement being deployed. |
| Age/backend behavior | **Source and prepared database authority; local proofs exist.** | Minimum 16, missing/invalid-date handling, held accounts, correction and confirmed-underage closure are implemented in the intended release. Full-schema staging and deployed registration-path verification remain. |
| Deletion, media, learning and case workflows | **Source/prepared SQL and scoped local proofs; operational completion remains partial.** | The repair addresses recovery/cleanup, restricted copies, provider boundaries and case handling. Historical origins, actual bytes/copies, real adapters, retention execution and operator operation still require proof or fixes. |
| Release guards | **Source edits applied and locally verified.** | The current configuration deliberately blocks an ordinary production build and most new backend data routes. Case persistence, lifecycle work and audience computation have guards. They protect a process running this version; they do not remotely stop an older deployed process. |
| Replacement catalog and SQL activation package | **Generated; deliberately inactive.** | Exact proposed IDs, hashes, activation and rollback files exist. Generating them did not change normal selection, the production database or acceptance records. |
| Legal preview | **Built and tested locally.** | A dedicated preview selects the proposed catalog and carries a visible review banner. It is not a deployable production build. |
| Normal policy routes | **Still select the older pair in source.** | `/terms` and `/privacy` resolve through `currentLegal.js` to `shared/legal/catalog.json`. The prepared policy bodies are not selected there. No live website was fetched for this status report. |
| Production release of this repair | **Not performed.** | No deployment, production migration, real email delivery test, assent activation or account deletion was performed by the legal-repair/admin-coverage passes being summarized. |
| Other agent's audience deployment | **Reported as already applied; not independently reverified here.** | Its report says the table, 365-row backfill and Railway daily cron were applied. Do not infer that production has no audience processing merely because this legal release is inactive. Inspect the actual deployment and job. |

The working tree contains substantial unrelated changes as well as this work. Do not assume that pushing the entire dirty workspace is the intended release. The status snapshot counted 132 tracked-change entries and 163 untracked entries; an untracked directory counts as one entry, not one file. These counts are context, not a deployment manifest.

## 2. Exact policy and release state

| Document | Selected by the normal source | Prepared for the intended release |
|---|---|---|
| Terms | `terms:2026-03-12:0fd2e027afe65b6a` | `terms:2026-09-07.r3:0f56fdefd768d4ac` |
| Privacy | `privacy:2026-09-05:067c5d437baa43d7` | `privacy:2026-09-07.r3:0a5185b5ce2304d9` |

Current release facts from the files and a fresh local check:

- `activationAllowed` is **false**.
- All **13 readiness gates are unverified**, with no supporting evidence references recorded in that register.
- `reviewedDocumentHashes` is **null**. The existence of generated hashes is separate from final review sign-off.
- Effective and publication dates are **unassigned**.
- `node scripts/checkLegalRelease.mjs` exits **1**, reporting unresolved prerequisites, Terms selection mismatch, Privacy selection mismatch and incomplete release evidence.
- All **34 bound source hashes**, **6 prepared release artifact hashes** and **28 artifacts from the latest admin review** matched their recorded values in this status check.

[Fresh state snapshot](state.json) and [release-check result](release-check.json) record the exact evidence. The head revision is recorded for orientation; the material local changes are not all represented by that commit alone.

This is more than a missing “publish” click. Selecting the new catalog alone would not resolve prerequisites, database authority, notice timing or the outstanding implementation issues. Conversely, changing the manifest to claim readiness would not establish those facts.

## 3. How the hold affects execution

The ordinary Vite production build checks the selected policy pair, document contents, date, required readiness fields and bound source files. Explicit `legal-preview` mode substitutes the prepared catalog and adds the review label; that mode must not be used as a production workaround.

The new backend middleware runs before request-body parsing. While the release is blocked, it denies most routes with `503 legal_release_not_ready`. Exact health, public legal catalog, CSRF, logout and OPTIONS paths remain available; policy and Contact reading are frontend routes. **Starting this new backend against the unresolved configuration can make account features unavailable.** It is not a safe incremental replacement for a functioning older backend without a controlled release plan.

The audience CLI checks readiness before daily, dry-run or backfill computation. Live/history service paths check it too, and persistence rechecks it. The lifecycle scheduler also requires explicit enablement and readiness; case-file persistence is guarded. These are local implementation facts. They do not establish the running version, schedule or safety of an existing Railway job.

Once the release is ready, birthday requests also need the Privacy document identifier shown by that client. Stale clients are rejected before their birthday body is parsed. This version check is separate from Terms agreement, Privacy acknowledgment and minimum-age screening.

## 4. Decisions and facts that require the owner

These are the narrow outstanding owner inputs, rather than reasons to restart all drafting:

1. **Publishable operator identity:** supply the full legal name, or confirm that “Joshua” alone is the complete legal name. The project currently identifies Joshua / naym0ri in Texas. No surname or company has been invented.
2. **Launch scope and applicable contact arrangements:** turn the existing worldwide intention into a concrete initial availability/market plan, then establish the applicable service/geographic or representative arrangements. Do not automatically publish a home address or assume a mailing box resolves every requirement. Use the earlier focused applicability analysis.
3. **Exact T19 decision:** accept the proposed allocation of liability, or commission a focused revision. The proposal removes a fixed cap for personal/mixed use and retains only a narrow wholly-business-use service-loss cap, with substantial exclusions. It can increase the individual operator's exposure compared with an enforceable older cap. General permission to finish the task has not been treated as this decision.
4. **Audience analytics purpose and access/retention choices:** establish whether age analytics are needed, approve the assessed purpose and precision, and decide the justified scope of moderator email access and operational retention. These choices need implementation and evidence; they are not satisfied by broad acceptance of the Privacy Policy.

The exact underlying records are [publication facts](../../../reports/legal-final-repair-2026-09-07/publication-facts.md) and [T19 recommendation](../../../reports/legal-final-repair-2026-09-07/liability-recommendation.md). This report requests no new disclosure and grants no deployment or messaging authorization.

## 5. Engineering work still requiring completion or a verified disposition

These items are separate from policy wording. Some may be resolved by producing evidence of an existing control; others require a code, configuration or operating-process change. “Unverified” does not mean “confirmed absent.”

| Item | Required completion result |
|---|---|
| Audience session minimization | Narrow the current full `sess` JSON read to the data actually needed, or document a justified restriction with evidence. Preserve metric/result contracts. |
| Audience population and age handling | Exclude restricted or known-underage accounts from unnecessary product analytics; verify distinct known-under-13 handling. The current birthday scan has no restriction-state filter. A self-declared date must not become a claim of independently verified age. |
| Historical age/coverage accuracy | Correct the use of today's birthdays/age snapshot against historical account totals, or clearly redesign unavailable historical figures as unavailable. Prove consistent dates, denominators and coverage bounds. Backfill must preserve genuinely measured activity. |
| Small-group and repeated-snapshot disclosure | Assess stored and returned bands, mean/median, exact coverage and differences across dates. Implement justified precision/suppression or omit the unneeded feature. Hiding one chart label or using a threshold of five alone does not close the documented issue. Assess already stored rows too. |
| Audience table access | Inspect actual grants and RLS; verify intended privileged/service access and denial to public clients. A service-role GRANT in the prepared SQL is not proof that other inherited grants are absent. |
| Notes, audit and aggregate retention | Establish category-specific purpose, review/expiry, removal/redaction and justified holds. Prove execution. Current general pruning does not cover all these records. Account deletion nulls the note's user ID but leaves its text and author metadata; audit target/payload references need separate treatment. |
| Privacy-request fulfillment | Retrieve and assess relevant notes, audit targets and payloads; protect other people, correct false records and erase or justify remaining records. Verify restricted delivery. An account export is not automatically a complete access-request response. |
| Moderator access and audit guarantees | Review whether `mod` needs email substring search/display and limit access to assigned tasks. Distinguish required audit writes, best-effort writes and unlogged paths; do not promise every action is logged. |
| Existing deletion/media/derived-data limits | Resolve the historical origin/CDN, backup/migration/provider-copy and restored-data checks from the earlier repair. Prove inaccessible content stays inaccessible, required bytes are removed, failures retry, and retained evidence has a narrow purpose. |
| All runtime and worker entry points | Verify the actual deployed frontend, backend, shared files, direct DB/API paths, admin portal and independent jobs. Make the same release boundary and policy selection govern each enabled path. Local middleware is not evidence that a separately deployed job is contained. |

The detailed findings and evidence are in the [admin coverage review](../../../reports/privacy-admin-coverage-2026-09-07/report.md) and its [processing supplement](../../../reports/privacy-admin-coverage-2026-09-07/processing-supplement.json). If a feature remains disabled for release, document that scope, enforce it in the relevant entry points and align the notice; do not simply mark its evidence gate passed. The current guard requires all registered gates. Changing that model for a smaller release would itself need a deliberate, tested source and policy update.

## 6. The 13 release requirements and evidence needed

All rows currently remain **unverified** in the [authoritative readiness register](../../../reports/legal-final-repair-2026-09-07/readiness.json). The register contains the full action, responsible party and consequence. The following table makes the completion evidence easier to review.

| Gate | Responsible party | Evidence needed to close it |
|---|---|---|
| `operator_identity` | Owner | Confirmed publishable identity inserted consistently into the final documents. |
| `contact_and_market_scope` | Owner, with focused regional advice | Actual launch scope and applicable contact/representation arrangement, or documented reason a particular requirement does not apply. |
| `liability_choice` | Owner | Explicit decision on the final T19 wording and its exposure tradeoff, tied to the reviewed final version; focused clause advice where needed. |
| `origin_and_cdn` | Deployment operator / owner | Controlled historical-origin, CDN and signed-URL tests before/after hiding, including outsider/member/removed-member/restricted-owner denial and required invalidation. |
| `retained_copies` | Operator / owner | Completed copy inventory, erased copies or justified restricted holds with review/expiry, and restore evidence showing deletion/restrictions are reapplied. Include note text and audit payloads. |
| `schema_and_workers` | Deployment operator | Full-schema staging migration and adapter rehearsal, supported runtime version, eligible/ineligible registration, deletion/recovery, correction-versus-worker-claim, complete export scope and retry results. |
| `deployed_scheduling` | Deployment operator | Actual job versions/configuration and supervised execution receipts: prune counts, due/failed cleanup, retries, closure notices and alerts. Cover independent audience and other retention jobs too. |
| `provider_configuration` | Owner / operator | Actual recipient/routing configuration matched to the existing recipient register, terms/retention/transfer/source permissions and optional feature boundaries. Preserve the planned OpenAI text-setup route and current AI pauses. |
| `mailbox_delivery` | Operator / owner | Separately authorized real external test receipt, spam routing, alerting, reply receipt and failure recovery for `rora-contact@rorasocial.com`; signup sender tested separately. |
| `absence_and_removal` | Operator / owner | Tested availability/absence coverage and a controlled covered-request removal/known-identical-copy drill within the documented receipt-based 48-hour window, including weekends. |
| `age_and_regions` | Owner, with focused local advice | Review of the actual 16–17 audience and initial markets, minimum-16 enforcement across new-account paths, neutral birthday UI, and prompt distinct known-under-13 handling with appropriate correction/reporting/preservation. |
| `advance_notice` | Owner / release operator | Final documents and a changes notice made available/delivered before new processing, with genuine timing, existing-user delivery evidence, required choices and public help/rights/exit access. |
| `admin_data_handling` | Owner, feature/deployment operator, privacy reviewer | Purpose and compatibility assessment; teen safeguards; private grants; small-group and retention controls; real notes/audit rights handling; access review; and actual audience-worker coordination. |

In addition to these rows, the final reviewed document hashes, selected catalogs, effective date, bound sources and database selection must agree. Evidence references must identify what was actually tested, the environment, time, result and relevant release version. Setting booleans without that evidence is not completion.

## 7. Completion order

1. **Establish the real deployed baseline and isolate the release.** Inspect the frontend/backend/admin versions, database authority and all independent jobs. Specifically reconcile the other agent's “audience table/cron applied” claim with stale “unapplied” comments. Contain an already running unreviewed job through the authorized operating process. Preserve unrelated dirty-tree changes and build a concrete release file/commit manifest.
2. **Finish owner decisions and outstanding implementation.** Resolve identity, applicable contact/market arrangements, T19 and the admin purpose/access/retention decisions. Complete the engineering dispositions above. Do not wait for an identity answer to perform independent source fixes or synthetic verification.
3. **Rehearse the full schema and adapters in isolation.** Follow the migration sequence below against a full-schema staging clone and synthetic accounts/objects. Keep test evidence explicitly separate from production readiness; do not falsify the production readiness file to make tests pass. Use the isolated test fixtures/controlled staging procedure and record its provenance. Complete separately authorized real mailbox/availability/provider checks.
4. **Finalize the public text and the existing-user changes notice.** Regenerate wording, IDs, hashes and preview after decisions/fixes. Include birthday statistics, session-derived audience measurements, staff account access and retained notes/audit information in the changes notice. **The sample notice in the older release sequence predates the admin supplement and must be extended before use.** Recheck T19 prominence and meaningful Terms/Privacy choices. Do not invent publication or effective dates.
5. **Provide advance information without starting the new processing.** Make final proposed documents accessible through a controlled public notice path and deliver the required information to existing users. Keep the old operating release or affected functionality held until the coordinated transition. Do not deploy the preview bypass or start new collection against the old explanation. Record actual reachability and delivery independently of later assent.
6. **Prepare the reviewed production package.** Once the applicable operational evidence and notice timing are established, update gate evidence and final reviewed hashes. Regenerate the release for the genuine effective date; install the prepared catalog and release manifest in the isolated deployment checkout. Run the release check, ordinary production build and affected backend/browser checks on that exact package. Current fixture tests which deliberately assert a blocked release need to remain isolated from ready-state deployment tests; do not delete those negative tests to obtain green output.
7. **Perform the separately authorized controlled rollout.** Apply the verified migrations, activate the matching DB policy pair, switch the matching frontend/backend/shared artifacts, and include the guarded independent workers. Control traffic during the transition. Record DB activation, actual frontend publication/reachability and effectiveness as different timestamps. The audience cron must not retain an old executable that bypasses the new guard.
8. **Verify the enabled release before general traffic.** Compare rendered legal text and backend legal catalog IDs/hashes, test stale clients, eligible and rejected registration, existing accounts without birthdays, held-account help/logout, correction, legal agreement/acknowledgment, privacy requests and authorized cleanup. Prove scheduler counts, byte denial/removal and actual notice/reply handling. Open only the reviewed scope and keep intentionally paused features paused.
9. **Close the evidence register and handoff.** Record which code is running, which schema and policy selection are active, who monitors each operational obligation, unresolved features that remain disabled, and the rollback/forward-fix route. A green build alone is not the final completion criterion.

The earlier [release sequence](../../../reports/legal-final-repair-2026-09-07/release-sequence.md) supplies the detailed mechanics and rollback constraints. This report adds the admin requirements and states that must be resolved before following its activation steps. No rollout is executed by this report.

## 8. Files needed by the release operator

| Purpose | Location |
|---|---|
| Canonical wording source | [completion-overrides.py](../../../reports/legal-update-2026-09-06/completion-overrides.py) |
| Latest readable candidates | [Privacy](../../../reports/privacy-admin-coverage-2026-09-07/privacy.md), [Terms](../../../reports/privacy-admin-coverage-2026-09-07/terms.md), [Contact](../../../reports/privacy-admin-coverage-2026-09-07/contact.md) |
| Normal selected catalog | [catalog.json](../../../../shared/legal/catalog.json) |
| Runtime required release | [release.json](../../../../shared/legal/release.json) |
| Proposed catalog / matching release | [catalog.next.json](../../../reports/legal-completion-2026-09-06/refinement/release/catalog.next.json), [release.next.json](../../../reports/legal-completion-2026-09-06/refinement/release/release.next.json) |
| Activation / rollback / hashes | [activate.sql](../../../reports/legal-completion-2026-09-06/refinement/release/activate.sql), [rollback.sql](../../../reports/legal-completion-2026-09-06/refinement/release/rollback.sql), [catalog.rollback.json](../../../reports/legal-completion-2026-09-06/refinement/release/catalog.rollback.json), [manifest.json](../../../reports/legal-completion-2026-09-06/refinement/release/manifest.json) |
| Source review and evidence | [Admin source changes](../../../reports/privacy-admin-coverage-2026-09-07/source-changes.json), [admin patch](../../../reports/privacy-admin-coverage-2026-09-07/source.patch), [earlier cumulative patch](../../../reports/legal-completion-2026-09-06/completion-implementation.patch) |

The existing sequence specifies these prepared migrations, under `backend-logic/scripts/sql/`, for staging validation before any production execution:

1. `2026-09-06_legal_account_lifecycle.sql`
2. `2026-09-06_legal_content_boundaries.sql`
3. `2026-09-06_legal_media_authority.sql`
4. `2026-09-06_legal_purge_authority.sql`
5. `2026-09-06_legal_learning_controls.sql`
6. `2026-09-06_legal_assent_authority.sql`
7. `2026-09-06_legal_catalog_seed.sql`
8. `2026-09-06_legal_retention.sql`
9. `2026-09-07_legal_eligibility.sql`

The separate audience table SQL is not presumed unapplied. Check the actual schema before deciding whether it needs any migration. Existing data, indexes, grants and triggers require migration review; a filename is not a migration ledger. The prepared activation SQL deliberately raises an error until the release is regenerated with established prerequisites.

Rollback files preserve immutable documents and assent history. Returning to an old policy selection must keep incompatible new processing closed. Do not undo erasure, restore removed content or reset age restrictions to recover availability. Once the new Terms are effective, assess whether a forward fix is needed instead of assuming policy rollback can reverse accrued rights.

## 9. Verification already available, and its limits

| Evidence | Recorded result | Limit |
|---|---|---|
| Earlier final legal repair | 65 backend tests, 72 OAuth assertions, 21 disposable PostgreSQL proofs, 17 distinct browser checks and 9 built reader checks | Prior local runs. Not full production schema, actual object-provider behavior, real inbox delivery or deployed scheduler proof. |
| Latest admin/privacy review | 46 backend tests across 3 files; 3 actual CLI modes blocked; 9 built policy/contact checks; 9 birthday/browser checks; lint and preview compilation passed | Synthetic/static/local only. Metric tests do not resolve the newly documented statistical, retention or population issues. |
| This status report | Fresh release check still blocked; 34 bound sources, 6 release files and 28 preceding-review artifacts hash-verified | No functional suite rerun, production inspection, migration, deployment or messages. |

Do not add the suite totals together as distinct tests; their coverage overlaps. Earlier reports' r2 identifiers, 12-gate counts and old sentence counts are historical. The current prepared pair is r3 with 13 gates; it has 524 mapped sentences and a five-view admin processing supplement alongside the original 32-flow inventory.

Prior test details: [final repair verification](../../../reports/legal-final-repair-2026-09-07/verification.md) and [admin review verification](../../../reports/privacy-admin-coverage-2026-09-07/verification.md). This report's [state.json](state.json) records its new checks and expressly labels prior tests as reused evidence.

## 10. Definition of complete

Completion requires all of the following, for the actual enabled release scope:

- Owner facts and material decisions are resolved and final wording is reviewed.
- Outstanding code/configuration/data-handling issues are fixed or an explicitly scoped feature remains disabled with matching policy and tests.
- Full-schema staging and actual required operational drills pass with usable evidence.
- Existing users receive appropriate advance information; needed choices remain separate from age screening.
- The intended catalog, runtime manifest, backend database authority and all enabled workers agree on the release.
- The ordinary production build and controlled rollout checks pass; reviewed content is actually publicly reachable with genuine dates.
- The deployed system enforces minimum 16, preserves correction/rights routes, fulfills documented deletion/reporting obligations and keeps known-under-13 handling distinct.
- Running versions, policy publication, operational ownership and monitoring/rollback evidence are recorded.

**Present disposition: source changes and review artifacts exist; the legal release remains incomplete and inactive. The next work is the specific decisions, engineering dispositions, environment verification and coordinated rollout above—not another broad rewrite of the same documents.**
