# MAIN-B5 server unit 3: review R1–R5 corrections, Library shelves and Aesthetic, Deactivate

**Branch:** `server/main-batch5`. This continues server-source #334 (`b4595f0a`).
**Status:** consumable **server-source**, not the complete backend candidate. Nothing is deployed, migrated or installed. This report claims no review or owner acceptance.

**Implementation commits:**

| Commit | Contents |
|---|---|
| `7a2d710e` | R1–R5 corrections |
| `56eab4f2` | C5-12 Library and Aesthetic |
| `a00eee0d` | C5-14 |

The documentation and legal-binding commit follows them. Contracts: [contracts.md](../contracts.md). Production steps: [release-steps-draft.md](release-steps-draft.md).

## iMac review of `bf9bbc79` (#332): every finding corrected

Each regression test was shown to fail with its fix disabled, and to pass with it.

| Finding | Correction | Regression evidence |
|---|---|---|
| **R4 P1:** the packet built a post whose outreach-draft Verse the guard excluded | `sharedVersePostAccess` applies the draft guard (with `owner_user_id` for its operator fallback) to every position. The packet, DM cards and link cards become `unavailable` for a hidden Verse. The packet also refuses outright when the guard drops its Verse. | `mainBatch5ShareAccess.test.mjs` R4, using the real guard factory: member and non-member, excluded Verse, failed draft-set read (operator fallback), and an unrelated exclusion |
| **R1 P2:** bug-report dedup wasn't atomic | The unique partial index `bug_reports_failure_operation_uidx` (migration **D3**) makes the write the claim. A concurrent copy loses with `23505` before any event and is answered with the winning report. | `mainBatch5BugReport.test.mjs` R1: the review's paused-snapshot race gives 201 + 200, one row, two events. D3 proof 5/5 on disposable PostgreSQL, including two concurrent inserts leaving one row. |
| **R2 P2:** a stale Remove overrode a completed Keep | Remove claims the report (a guarded transition out of undecided) **before** any effect. The loser gets `409 report_already_decided` and does nothing. A failed removal gives the claim back. A stale Keep also gets `report_already_decided`. | `mainBatch5Reports.test.mjs` R2: stale Remove after Keep, stale Keep after Remove, failed removal releasing its claim and a retry succeeding |
| **R3 P2:** the private-author refusal was lost for a viewer without a seat | Author privacy is checked independently of seat state, as the read rule's own `authorPrivacyAllows`. A no-seat recipient gets `unavailable/author_private`, and the send answers `403 share_recipient_post_access_denied`. | `mainBatch5ShareSendBoundary.test.mjs`, at the **real send boundary** (real `shareContent`, read rule, resolver, blocks and friendship): a private author is refused; a public post still reaches the friend as a join prompt |
| **R5 P3:** the lock-duration text was inaccurate | D1 validation runs in its own transaction under SHARE UPDATE EXCLUSIVE; the text is corrected; D2's locking is documented | D1 proof 9/9: after transaction 1 the CHECK is enforced and NOT VALID; during validation another session sees only `ShareUpdateExclusiveLock` and can insert |

## C5-12: Library shelves and Aesthetic public (B5-12.2–12.4)

**Live catalog read first:**
- verses 1–4 are predefined, active and `invite_only`, with no recipe or recipe instance;
- `verse_metadata` `aesthetics` has `is_public` true and status `beta`;
- 28 active Aesthetic memberships and 33 Aesthetic seats, **5 of them without a membership row**;
- 0 signups since R2;
- the `verses` triggers were inspected.

**Implemented:**
- `library_section` (Predefined = 2 `tech`, 3 `anime`, 4 `car`) and `librarySections` order on the catalog;
- the `section` filter selects one exclusive shelf;
- a data-conditional Aesthetic exception: it is not first generation **once its row is public**;
- starter onboarding selects `visibility`.

**Finding:** since R2, new users are **not** auto-joined to Aesthetic, because starter onboarding skips first-generation Verses and B4 made Aesthetic one. Nobody has signed up since, so no one has been affected yet. With D4 and the B5 backend, auto-join resumes.

**Sensitive data step D4** (`MAIN_B5_2026-10-18_aesthetic_public.sql`, guarded single-row reverse of B4 step 5): proof 4/4. Only verse 1 changes; re-running is a no-op; identity or visibility drift refuses and changes nothing; the rollback is guarded.

**Tests:**
- `mainBatch4CatalogMedia.test.mjs`: a new C5-12 test (shelves, order, A–Z, Aesthetic before and after D4). Two B4 assertions were updated to the exclusive-shelf filter semantics.
- `mainBatch4FirstGeneration.test.mjs`: its fixture now models B4's real production state (Aesthetic `invite_only`). Three new B5-12.2 tests: a public Aesthetic is not first generation while Tech stays first generation; an outsider may join it; starter onboarding joins new users to it; restoring a persona is allowed.

**Verse-lane files touched (minimal):**

| File | Change |
|---|---|
| `verseArch/shared/legacyVerseCatalog.js` | +7 lines: the Aesthetic exception |
| `verseArch/shared/firstGenerationAdmission.js` | One token: the fallback lookup selects `visibility` |
| `verseArch/verseModel.js` | +6/−2: `library_section`, the filter, `librarySections` |

The shelf rule itself is the Main helper `roraArch/contracts/librarySections.js`.

## C5-14: Deactivate (B5-14.1, 14.2, 14.3)

[deactivate-investigation.md](deactivate-investigation.md) has the file and data evidence. Deactivate is the leave function for self-Verse personas (30-day purge timer, run by a manual script). It only marks predefined personas. The chosen duration is ignored. First-generation personas can't be restored. The owner refusal was a 500 and a foreign persona returned success.

- **Implemented (14.3 server):** `403 verse_owner_cannot_deactivate` and `404 subaccount_not_found`. Covered by `mainBatch5Deactivate.test.mjs`, 4 tests.
- **14.2 (dormant semantics):** written as a **sensitive proposal** (P1–P4) for the owner. Not implemented.

## Verification

- **Vitest:** 37 files, **804 tests pass**, and `privPortalMount` 10/10. [Log](evidence/vitest-unit3.txt).
- **Disposable PostgreSQL 17.6:** D1 9/9, D2 10/10, D3 5/5, D4 4/4. Logs: `evidence/*-pgproof-unit3.txt`.
- **Legal:** 349 bindings, `activationAllowed=false`. Nine changed bound files were refreshed and three new access-related files bound. Only the four inherited readiness items remain.

No production write was made. The catalog and data reads used READ ONLY transactions; the Railway read was limited to the deployment list. The inherited test-environment notes from units 1 and 2 still apply.

## Open

- **C5-14.2:** awaiting the owner's decision.
- **C5-2.2 / C5-16.7:** refresh contracts.
- **C5-8.1:** confirm the title fonts.
- **Then:** server-complete and assembly.
