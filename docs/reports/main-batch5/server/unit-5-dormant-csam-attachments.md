# MAIN-B5 server unit 5: the three owner decisions of 2026-10-18 (B5-14.2, B5-06.7, B5-11.6)

**Branch:** `server/main-batch5`. This continues server-source #345 (`f9cbc636`).
**Status:** consumable **server-source**. It is a **candidate for server-complete pending the iMac re-review**. Nothing is deployed, migrated or installed. This report claims no review or owner acceptance.

**Commits:** `fc36233b` (code, SQL, tests, portal, legal bindings), then the documentation and evidence commit. Its exact ID is in the board handoff.

The owner decisions are recorded in the coordinator's standing directives (2026-10-18 ~01:15Z, ~01:20Z, ~01:30Z):
- **B5-14.2:** P1–P4 approved, P3 = no duration;
- **D4** approved for the release grant;
- **B5-11.6:** the attachment limit goes from 3 to 5;
- **B5-06.7:** the CSAM path, option A.

Contracts: [C5-14.2, C5-6.7, C5-11.6](../contracts.md). Production steps: [release-steps-draft.md](release-steps-draft.md).

## B5-14.2: Deactivate makes a persona dormant (C5-14.2, migration D5)

**Before:** Deactivate called the **leave** function, which sets a 30-day purge timer ([investigation](deactivate-investigation.md)).

**Now:**
- **P1:** `set_self_verse_identity_dormant_v1` (D5, new). One atomic write:
  - membership `inactive`;
  - `deactivated_at`;
  - **no `purge_after`**;
  - `acc_settings.deactivation = { mode: "dormant", reason, deactivatedAt }`;
  - default and pin cleared.

  It refuses the owner, a **banned** membership (marking it `inactive` would quietly lift the ban) and a persona that has **left**. It is idempotent. Leave is untouched and keeps its purge.
- **The API:**
  - calls D5 and maps each refusal to a truthful code (`409 subaccount_already_left`, `403 verse_membership_banned`);
  - answers `503 deactivate_unavailable` without D5, and **never** falls back to Leave;
  - predefined personas are marked dormant the same way.
- **P2:** reactivating the caller's **own dormant, unpurged** persona is admitted in a first-generation Verse. It used to answer `403 VERSE_INVITE_ONLY` for Tech, Anime and Car. Only reactivation passes the new `dormantSubaccountId`; every join surface is unchanged. Reactivation also clears the dormant marker, which `ensure_self_verse_identity_v1` keeps on an unpurged persona.
- **P3:** no duration. A sent `duration` is ignored and not stored.
- **P4:** the two overdue leave-flow personas aren't touched. D5 refuses any persona with a purge timer.
- A foreign or missing persona now answers `404` on Reactivate too; it used to answer success.

**Evidence:**
- D5 on disposable PostgreSQL, beside the **live** leave and restore definitions (`tests/fixtures/mainBatch5LivePersonaLifecycle.sql`): **10/10**. The checks cover:
  - dormant state, no timer, and the purge never selecting it;
  - idempotence, and restore through the live `ensure_`;
  - Leave unchanged, then refused;
  - banned, owner, predefined and bad input refused;
  - `service_role`-only EXECUTE, proved by running as that role;
  - re-run and rollback.

  [Log](evidence/d5-dormant-pgproof-unit5.txt).
- Route tests, using the exact `mainController.js` route source (`tests/mainBatch5Deactivate.test.mjs`, 10): deactivate, then reactivate, for a self-Verse persona, a first-generation self-Verse (145) and first-generation predefined (Tech), plus the refusals and the D5-missing 503.
- **The two first-generation restores fail without the `firstGenerationAdmission.js` change.** I ran them against the unwidened file.

**Verse-lane file (minimal, declared):** `verseArch/shared/firstGenerationAdmission.js` (+27/−6). The optional `dormantSubaccountId` and the own-dormant-persona check; the existing body is unchanged, renamed as `hasActiveFirstGenerationAccess`.

## B5-06.7: CSAM path, option A (C5-6.7, migration D6)

**What already existed and is reused:**
- `child_safety_cases`: one open case per subject, opened by admin or root;
- the NCMEC reference and date (`record_child_safety_report_v1`, root at the gate);
- the decision guard (restricted codes are kept, lowering is refused);
- the rule that child-safety bytes are never served.

| Owner requirement | Implementation |
|---|---|
| (1) Pinned first, flagged, never grouped | `GET /reports` returns `childSafetyReports`, flagged with `childSafety`, on the first page, plus `childSafetyCount`. They are excluded from `reports`, `page` and `reasonCounts`. The portal shows them as a red pinned panel above the table. |
| (2) Media blurred; viewing restricted to the highest role, which is **root** | `GET /reports/:id/media` gives a blurred placeholder. `?reveal=child_safety` is root-only, and anyone else gets 403. The byte route serves child-safety media **only** to root, only with the explicit flag, and only while a CSAM report or case is open. Each byte request is audited fail-closed (no dedupe window). Without the flag it is still never served at any tier. The portal fetches nothing until root clicks Reveal, then shows it blurred and greyscale until a second click. |
| (3) Remove hides but preserves; no hard delete or purge; one year | Remove on a CSAM report needs admin or root (mod: 403). In order: fail-closed intent audit, open or reuse the case, `preserve_child_safety_report_subject_v1`, then the ordinary removal. The preservation is a written-once restricted snapshot of the post or comment row, the author's account metadata (no password or birth date) and the upload metadata of every referenced object, kept at least one year. It is held in two RLS-on tables the API **cannot read** (no privilege for `service_role`). The byte-removal gate, which every deletion passes including the account purge, refuses preserved objects. **Corrected in [unit 6](unit-6-review-c27eca4c.md) (review R7):** as published here, an object whose deletion had already begun was still recorded as preserved. Unit 6 refuses that case. Nothing prunes preservations. If preservation fails, nothing is removed: 503 with Retry-After, and the claim is given back. |
| (4) NCMEC CyberTipline number and date, audited | The existing case field. `record-report` now writes a **fail-closed audit before** recording, plus the completion row. The Reports row shows the case and the NCMEC status, and offers root an inline record form. |
| (5) No notification to the uploader | The removal path sends none, and a test asserts no notification, inbox or push table is touched. **A finding fixed here:** the owner's own view showed `removalReasonCode: "csam"` (and admission `reasonCode`) on removed or held content, which works as a notice. Child-safety codes now read `null` for the owner in `readFilter` and in the owner media-admission views; privileged viewers still see them. |

**Evidence:**
- D6 on disposable PostgreSQL, beside the **live** `begin_media_storage_removal_v1`, `touch_media_fence_v1`, `open_child_safety_case_v1` and `record_child_safety_report_v1` (`tests/fixtures/mainBatch5LiveMediaRemovalGate.sql`): **10/10**. The checks cover:
  - the gate's exact one-check-twice patch, with ACL and SECURITY DEFINER kept;
  - the snapshot contents and one-year window;
  - written once, never overwritten;
  - the gate refusing preserved objects (account-purge path) while others remain removable;
  - evidence surviving deletion of the post row;
  - refusals for a mod, a non-CSAM report, a mismatched subject and a closed case;
  - `service_role` can run the functions but not read the tables;
  - the NCMEC field is untouched;
  - re-run, rollback refusing while evidence exists, an exact restore, and drift refusing.

  [Log](evidence/d6-child-safety-preservation-pgproof-unit5.txt).
- Router tests (`tests/mainBatch5ChildSafety.test.mjs`, 9): listing; mod refused; the exact order audit → case → preservation → removal; no notification; preservation failure 503 with the claim released; audit failure refusing before any case; Keep refused; media placeholder and 403; NCMEC audited fail-closed and root-only.
- Owner-view tests (`tests/mainBatch5ChildSafetyOwnerView.test.mjs`, 4).
- Media-review tests (`tests/subjectMediaReview.test.mjs`, 15 including 2 new): root-only explicit reveal, per-request audit, no flag means no bytes, no audit means no bytes.
- Portal: `ChildSafetyReports.jsx` and the `ReportsScreen.jsx` wiring compile (esbuild JSX transform). It goes live only with the **A1** portal rebuild.

**Risk, stated for the owner:**
- **Viewing.** Root viewing of suspected CSAM is the deliberate exception the owner chose. Legal practice limits review to what reporting needs; counsel should confirm the reviewer procedure.
- **Retention.** Preservation is at least one year with no automatic pruning. Longer retention, deletion after the period and any law-enforcement export procedure are later owner and counsel decisions.

## B5-11.6: five attachments per message (C5-11.6, migration D7)

**Changes:**
- One shared limit, `MESSAGE_ATTACHMENT_MAX_FILES = 5` (slots 0–4). It applies to:
  - the staged schema (Main send-staged and Look Into);
  - both stage-slot bindings (Main, Look Into);
  - the send check in `messagingService`.
- The order and the fingerprint are unchanged in mechanism: the canonical request body keeps array order, so the same five in the same order is one request and a reorder is another (tests for Main and Look Into).
- **Database:** Main has no count check. Look Into's `commit_staged_verse_dm_v1` allowed 1–4 stages (3 files plus a GIF). **D7** widens exactly that token to 1–6, patched from the live definition; drift refuses.
- The legacy multipart route (3 × 12 MiB) is unchanged and unused by B5 clients.

**Worker:** no configuration change.
- Peak memory follows the 2/2 slots, because each job screens one object. A 5 × 50 MB message is five queued jobs, about three rounds instead of two, so the risk is release latency under bursts, not memory.
- Storage per message is up to 250 MB. Staging stays one file per request (`msg-upload` 30 a minute).

**Evidence:**
- D7 inside the B4 native-commit proof: **19/19**, including:
  - 6 stages refused before and committed in order after;
  - 7 refused;
  - the definition differing by exactly the token;
  - ACL kept;
  - re-run, rollback and drift.

  [Log](evidence/d7-native-commit-pgproof-unit5.txt).
- Vitest:
  - `mainBatch5Attachments.test.mjs` (3);
  - five-file order tests in `mainBatch4MainMessageAttachments` and `mainBatch4StagedLookIntoMessage`;
  - boundaries updated (slot 5 and 6 files refused) in the B4 attachment and Look Into suites.

## Verification

- **B5 Vitest set:** 43 files, **917 tests pass** ([log](evidence/vitest-unit5.txt)).
- **`node:test` suites touching changed modules:** media review 15, portal mount 10, chat limits 31, message media safety 23, publication hold 6, report escalation 2, report race 1, realtime revocation 12. All pass ([log](evidence/node-test-unit5.txt)).
- **Whole backend Vitest run vs base `ce477fc6`:** no file or test fails on B5 that passes on base ([comparison](evidence/vitest-full-vs-base-unit5.txt)). Two B4/B5 tests were updated for the intended contract changes (slot 3 is now valid; `reasonCounts` excludes CSAM).
- **Disposable PostgreSQL 17.6:** D5 10/10, D6 10/10, D7 19/19.
- **Live catalog (READ ONLY):**
  - the lifecycle, child-safety, gate and commit functions were read before writing;
  - 2 child-safety cases and 0 holds exist live, and **no CSAM report** exists;
  - `MAIN_B5_verify_readonly.sql` (now D1–D7) reads `f` for every step and `t` for the invariants ([baseline](evidence/verify-readonly-pre-release.txt)).
- **Legal:** 12 changed bound files refreshed; only the 4 inherited readiness issues remain; `activationAllowed=false`.

No production write was made. The A1 portal build stays in the assembly or grant phase, as the coordinator directed.

## Open

- **iMac re-review** of the bundle (`f9cbc636` and this unit).
- **Then** `server-complete` and assembly: A1 portal build, combined R, and the final release proposal.
