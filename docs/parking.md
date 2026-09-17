Rora — targeted closure before owner rollout

For the same Codex agent · September 14, 2026

Continue from your Growth, recoverable backups and staged encryption — completion report, September 14, 2026 and its existing handoff. Complete the three items below, verify the resulting changes and commit them. This is a narrow implementation and verification pass, not a new platform audit.

The owner will perform the remaining owner actions after this pass. Do all available engineering first. Do not ask again about backup location, recovery-key generation, age, operator identity or previously settled decisions.

Scope and established boundaries

Same-VPS encrypted backups are authorized and now operating. Preserve the working schedule, actual recovery bundle, restore tooling and seven-daily-point MVP configuration. No off-host purchase or new key-generation prerequisite.

Preserve the completed encryption, Growth, Hub/Discord, media and A01–A10 work; desktop/mobile design and layout remain unchanged.

Preserve current policy selection, Terms/T19, notice history and the existing application deployment boundary. Privacy wording remains a candidate for owner review. Do not publish it or invent an approval/effective date.

Apply any necessary backward-compatible migrations through the existing ledger to the verified current VPS. Integrate code-dependent transitions into the existing handoff for the matching application rollout. Do not push or deploy application code without separate authorization.

Use the current checkout and actual HEAD. Preserve unrelated edits. Work in small batches, one heavy job at a time, with short progress updates. Reuse the working isolated PostgreSQL/restore setup rather than creating another full checkout or infrastructure project.

1. Close the account-deletion coverage finding

Your report records accountDeletionManifest.pgproof.mjs at 3/5, including these unclassified fields:

privacy_choices.user_id

learning_cleanup_state.user_id

account_restore_restrictions.user_id

media_storage_references.owner_user_id

It also records 21 manifest columns that the name-based census does not find. Resolve every entry in this specific failure. Classification and verification are part of this task; do not assign them to an unspecified “manifest owner.”

Determine actual behavior

Trace the current schema, foreign keys, lifecycle code, purge jobs and manifest entries. For each flagged field or relationship, establish whether it is:

Deleted with the account;

Anonymized or detached in a way that meets its intended purpose;

Temporarily retained for a documented operational/legal purpose, with restricted access and an applicable expiry/review rule; or

A demonstrably obsolete manifest entry or census false positive.

Distinguish a genuine missing cleanup path from stale test assumptions. Reconcile renames, indirect relationships and justified retained records. Update the manifest and census where warranted, but prove the underlying behavior. Do not shrink coverage or add blanket exclusions simply to pass the test.

Repair and prove the lifecycle

Fix actual gaps while preserving the approved recovery period, immediate hiding, Verse handover/archive rules, restoration restrictions, deletion holds and durable media purge obligations. Do not delete a queue/reference prematurely if doing so loses the identity needed to complete removal or prevent resurrection.

Use synthetic accounts in the isolated current schema, including the candidate sealed representation. Exercise the real lifecycle entry point and worker path. Demonstrate the expected disposition of the four named relationships and all genuinely affected records after processing. Include a justified-hold case and a retry/restart case where relevant.

Resolve the related scheduler assertion that expected a sweep after two seconds of fake time. Check the actual configured interval and clock behavior. Fix a stale test if appropriate, or repair a real scheduling problem; do not shorten the production recovery period or call a cleanup function directly and describe that as proof of scheduling.

Run the relevant retention and media deletion/purge proofs that previously failed before executing because their proof database was unavailable. Point them at the working isolated database with synthetic fixtures and the correct configuration. Limit reruns to this affected lifecycle boundary. A setup error is an unexecuted check, not a pass or proof of harmlessness.

Required result: a short disposition table for the flagged fields/columns, working cleanup or justified retention behavior, passing corrected manifest checks and evidence that the affected scheduler/purge path actually runs. No real-user deletion drill in production.

2. Close the messaging-reopening permission finding

Your report records messagingCloseGroupsRestrict.pgproof.mjs at 14/15, failing “reopening one seat does not reopen the other.” Determine whether this is a real permission defect or an outdated assertion against the established contract.

Trace the smallest relevant set of group/seat state, reopening commands, authorization functions and delivery paths. Preserve the intended independent choices of each participant. One person's reopening action must not silently clear another person's closure, block, membership restriction or independent safety/lifecycle restriction where the contract preserves it.

If behavior is defective, fix the implementation. If the assertion is obsolete, document the correct contract and replace it with a meaningful behavioral test. Do not weaken the requirement merely because the failure predates this encryption work.

Use a focused two-participant fixture and an outsider. Verify:

Normal authorized conversation still works.

Closing and reopening each participant's seat changes only the state it is authorized to change.

Reopening one participant does not bypass the other participant's remaining restriction.

Explicit block, membership and lifecycle restrictions remain effective.

API/RPC sends and relevant realtime delivery follow the same authority. Preserve intentional access to existing history according to the contract.

Relevant concurrent reopen/send operations cannot bypass the restriction.

Dual/sealed message handling and representation-only maintenance updates do not change participation permissions.

Reuse existing message guard proofs for unchanged cases. Exercise the actual mutation and delivery boundary, not only a mocked permission helper.

Required result: the original failure has a precise cause and verified resolution, with positive and negative behavioral evidence. Mark it as a test correction only if the implementation was genuinely correct under the existing contract.

3. Tighten Privacy r8 against verified behavior

Start from candidate privacy:2026-09-13.r8:6514b3ab595a06aa and its actual canonical source. Preserve unrelated wording. Focus on sections P10 and P12; change another sentence only if necessary to avoid a direct contradiction.

P10 — normal retention and backup failure behavior

The candidate says copies are kept for seven days and that removed information remains for “up to that period.” The implementation also preserves an older usable backup when a replacement fails. Check whether these statements agree in every supported retention path.

Inspect what keepDaily: 7 actually means: calendar-age limit, seven distinct backup days, number of points, or another rule. Test multiple runs on one day, skipped days, repeated failures and the next successful replacement with a controlled clock. Do not assume seven retained daily points always means no point is older than seven calendar days.

Make the wording accurately describe normal retention and any real temporary exception for retaining the last usable recovery point during failures. State its purpose and the actual review/pruning condition. Do not make a strict seven-day maximum promise unless the implementation enforces it. Do not erase the only usable backup merely to fit an inaccurate sentence, or use unlimited “we may retain anything” wording to excuse a gap.

If the failure path lacks a defined review/escalation and replacement-pruning behavior, add the minimal mechanism using the existing backup status/alert system. Treat the existing retention setting as the baseline; do not create a new routine retention duration or ask the owner to choose another backup product.

Keep the same-VPS limitation and recovery-key separation truthful. Preserve the distinction between restricting restored data before service resumes and physically removing information from an older encrypted backup. Existing external plaintext copies must remain accurately tracked until their actual disposition; do not imply the backup paragraph alone establishes their erasure.

P12 — encryption coverage and publication state

Replace reliance on the vague phrase “as this protection is rolled out” with a precise statement appropriate to the candidate's intended publication state.

Prepare wording describing the verified completed rollout, and explicitly associate that coverage claim with the handoff's successful sealed/live/retirement checks before it can become active. If the notice is to be shown before those checks, its text must instead describe the actual partial coverage. An unpublished candidate may describe its intended final state; the report must clearly identify that dependency.

Keep the distinctions between encrypted values, hashed verification values, authorized server-side decryption, end-to-end encryption and remaining readable metadata. Do not describe verification-code generation as decryption of a stored hash, or imply encryption alone supplies consent or access control.

Update the candidate identity/hash and affected source bindings correctly. Preserve current selection, approved history and Terms/T19. Do not make technical protection or essential deletion depend on fabricating policy approval.

Required result: include the final P10/P12 paragraphs verbatim in the main report, the exact redline, and the complete revised candidate as a companion file. State that it awaits owner wording approval and the applicable publication/notice process. Never reuse an old digest for changed wording.

4. Verification and commit

Run the focused tests above and the relevant existing regression gates. Reuse valid evidence for untouched source. Once the concrete risks are resolved, stop broad optional testing and complete the handoff.

Verify the ordinary build and legal source-integrity checks affected by the edits. If a release guard still reports “four existing prerequisites,” name each in the report and identify whether it affects application rollout, policy activation or an unrelated scope. Do not hide a relevant blocker behind “pre-existing,” and do not turn an unrelated policy prerequisite into a new encryption implementation gate.

Apply safe compatible migrations if needed. Rehearse changed code-dependent steps in isolation and update the existing HANDOFF.md rather than creating a competing rollout process. Preserve recovery and rollback compatibility. Keep production data conversion tied to matching code.

Commit all scoped fixes, meaningful tests, candidate wording and concise evidence. Exclude recovery keys, environment secrets, raw user material, dumps and large restore artifacts from Git. Preserve unrelated changes.

5. Return a short, decisive closure report

Lead with a three-row table:

Item

Cause / wording issue

Change

Verification

Remaining owner dependency

Account deletion and affected scheduler/purge checks

Actual finding

Exact repair or justified test correction

Behavioral evidence

Only if genuinely unavoidable

Messaging seat reopening

Actual finding

Exact repair or justified test correction

Permission evidence

Only if genuinely unavoidable

Privacy P10/P12

Verified mismatch or ambiguity

Verbatim final paragraphs and redline

Code/retention/rollout mapping

Review and publication decision

Then provide commit IDs, applied migration receipts if any, and the single existing rollout sequence with any changes highlighted.

Carry forward the already known owner actions once: secure recovery-bundle retrieval, review of the included wording, any still-unresolved disposal authorization for the inventoried old copies, and application rollout. Do not execute unapproved disposal in this narrow pass or reopen settled decisions.

Do not leave any of these three assigned items as “a later pass” or “another code owner's responsibility.” If access genuinely prevents an essential step, finish all independent work and identify the exact missing capability and prepared next command. Do not invent a green result.

Closure means these specific deletion, access and wording issues are resolved and committed, with the owner able to proceed through the existing handoff. It does not claim that an unperformed deployment, policy activation or owner key retrieval has already happened.