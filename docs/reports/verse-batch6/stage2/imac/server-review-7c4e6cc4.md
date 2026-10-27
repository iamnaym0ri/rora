# Final cumulative server review: 7c4e6cc4 — changes required

27 October 2026. Task `imac-review-server`, execution `imac-mvq7plw4-mpd5l`, input #971 / `2b85aeb6-3f40-4874-86a2-86ea22606761`.

**CHANGES REQUIRED on `7c4e6cc45c8d5ab65874c657125518112866cdb1`: one P2 completion gap in SR-CHANNEL-KIND-01.** The rest of the cumulative server delta passes within the evidence limits below. Fix the policy alias precedence in the next server correction source, with its focused negative proof; carry all unrelated passes. This does not require owner action, a phone, a contract expansion, a migration or a freeze regeneration.

Scope is the cumulative delta from last independent pass `ca65adb0097007a05613f67f26c7d18d42aa09a6` (#924), through S2-25–S2-28. Product backend tree equals `7fee5a87`; consumer composition uses exact client `02a61e7bdfe86b416e817beea5ac01bd928b51a7`. Seven supplied artifact hashes match. Own report parent `10ade4c987839e8f8f47b502498c1caaf4a77af8`. No product edits; only review reports, probes, context and iMac index.

Evidence codes: **C** source; **I** isolated tests/fixtures; **D** disposable PostgreSQL, not deployed persistence. No new **P2** phone evidence or **O** owner observation.

## Required correction — SR-CHANNEL-KIND-01, alias precedence (P2)

**Trigger:** authenticated owner, valid Verse and room, valid slug, with an empty snake-case policy and an invalid camel-case alias. For example:

```json
{"slug":"boundary","kind":"text","read_policy":"","readPolicy":"everyone"}
```

The same issue occurs for `write_policy:"" / writePolicy:"everyone"` and `posting_mode:"" / postingMode:"broadcast"`.

**Expected:** `400 CHANNEL_FIELD_INVALID`, the effective field and its allowed values, before any insertion attempt. This is the S2-28 contract and the purpose of the new validation.

**Observed:** `channelCreateFieldRefusal()` uses `snake ?? camel` and then skips `""`; insertion uses `snake || camel || default`. The value checked is therefore different from the value written. The three requests bypass validation and reach `insertVerseChannel`. Source: `verseService.js:20433` (insertion inputs) and `:20483` (validation); `verseModel.js:4381` (insert). The real controller mounts this handler after `requireAuth` without another body schema (`verseController.js:414`).

**Independent D proof:**

| Database fixture | Result for each of the three bodies | Meaning |
|---|---|---|
| Published PW harness, unchanged table shape | 201; invalid policy stored; channel update/audit follow | The harness omits the three existing policy CHECKs and cannot model production refusal for this boundary. This is **not** a claim that production stores these values. |
| Same harness with the three vocabularies recorded in `verseModel.js:4754–4786` installed as CHECKs | **500**, `Failed to create channel`; attempted INSERT; all channel rows and `xmin` unchanged | Field-specific refusal is bypassed. Database enforcement still protects rows. No privilege expansion or data-loss claim. |

Both independent runs are **108 passed / 3 failed**, including the unchanged 104 published assertions. Four additional boundaries pass: ordinary invalid read policy, invalid posting mode, invalid camel-only write policy each return typed400 with zero writes/full rows unchanged; a moderator is refused403 before field details. The original failed logs are retained separately. The constrained fixture reproduces the repository's documented policy vocabulary; no live catalog was accessed.

This is P2: the declared phone form sends one ordinary policy key, so its successful path passes; crafted/mixed clients receive a misleading server failure. It is a narrow source-review correction, not an urgent production or owner action. **Do not mark the whole SR-CHANNEL-KIND-01 complete yet.**

**Requested repair:** resolve each effective policy value once, preserving supported aliases/defaults, and validate exactly what insertion will receive. Add cases for all three empty-snake/invalid-camel combinations, plus valid aliases/defaults, with no attempted writes for refusals. Include realistic policy CHECKs in this part of the PW fixture or otherwise prove database refusal behavior explicitly. No change to owner authority, allowed vocabulary or declared form is requested. Re-review only this delta and its consumers.

## Reviewed cumulative contracts and behavior

**S2-25, information and declarations (C/I):**

- Insights uses the real serializer. Reader/Showcase hide generic Posts via `not_applicable`, retain their own work counts excluding archived works, label Likes on works, and omit chat-space metrics. Hub keeps its applicable metrics and Channel requests waiting. No telemetry authority code changed.
- `setup_summary` is additive and owner-only; others get null. Deduplicated declared steps, observed true/false/null and recorded completion fallback remain distinct; unknown is excluded from remaining. Real owner/mod handler checks and client-provider tests pass. The database recipeState read remains the published G18 gap.
- Hub removes only two `autoFocus` declarations. Showcase exposes six already-existing wall commands under identity, works/series/featured and materials. Reader is unchanged. Applied declarations reverse-compare cleanly; recipe hashes unchanged; old stored projections differ only within the two allowed refresh paths. **14/14 declaration checks**.

**S2-26, held uploads and refresh diagnostics (C/I/D):**

- `pendingMine` adds admission state only when the admission read is available: queued, not_queued, decided, withdrawn. Partial reads omit the state. The classifier is consistent with RES-OPS; no new queue/release write occurs on this read.
- Resource proof **80/80** includes G10: only the uploader sees their held rows and states; other manager/member lists omit them. G12 refuses byte reads without URLs or writes; allowed private reads return the approved API path. G16 remove/restore alone leaves the decided report/history untouched. Earlier managed-resource and narrowing passes carry and remain covered by this proof's setup.
- Item14 now surfaces its own safe abort reason while retaining the existing logger. Unexpected failures publish only an error code. Real script **9/9** on disposable Config Core: read-only plan, no-yes refusal, exact two-path refresh and paired stamps, predefined/archived preservation, idempotence, unrelated stored value retained, stale-stamp all-or-none abort. No production plan/apply occurred.

**S2-27, freeze and test reconciliation (C/I):**

- Independent freeze comparison retains the declared About route changes and legacy-intent mapping; operation authority remains in the destination/API. Setup contexts now use the real serializer rather than an invented unfinished `setup_tasks` row. No generator was run.
- Exact consumer composition: isolation17, operations18/18, freeze9813/9813, execution150/150, Phase4 18/18, interpretation36/36, Setup8/8.
- The earlier four execution pins, one Phase4 pin and scheduler timing assertion were explicitly replaced with current guarantees: shared access decision helper plus grant confirmation, attention result signal, three byte-cleanup dispositions, and bounded scheduler settlement. Their original failures remain historical; this review accepts the source-backed classifications, not a renaming to PASS.

**S2-28/G23 (C/D):**

- Published PW **104/104** passes. Private room persistence includes owner seat; channel slug/kind/topic/policies read back exactly; edit changes supported fields and leaves create-only slug/kind; bad ordinary kind/policy refuses before writes. Declared kind vocabulary equals server vocabulary. Owner gate unchanged.
- G1–G8 additionally cover roster/history/notes privacy, custom-role assignment through schema, report target context, review/escalation and restricted channels. These cumulative new proof links are reviewed; their auth middleware and REST adapter limits remain explicit.
- The alias boundary above is the only required correction found in this complete review.

## Release proposal and complete statement

All **five forward SQL and five rollback hashes** match proposal §2 and are byte-identical to the last reviewed source. No migration proof is rerun merely because this is the final review. Prior migration/runtime-identity evidence carries. All remain **unapplied until the owner's release grant**, in order before the API.

Sensitivity is named: widening attachment CHECKs and function changes (#1); role/auth semantics and draft overload removal (#2); irreversible note/id erasure during account purge, no backfill (#3); invoker report-decision RPC with restricted execution (#4); additive resource operation columns/index (#5). API-only rollback retains the schema/data; optional schema rollbacks lose operation metadata, refuse multi-attachment loss, or cannot undo prior erasure as documented. Existing production RLS/grants are not changed by this cumulative delta. Item14 remains an owner-run row rewrite after deployment.

**Legal merge reproduced:** only three binding paths differ between client02a61 and server7c4: client `verseNav.jsx` LF hash9e10b7e9, server `verseService.js`4170d787 and `verseModel.js`40ef8252. The review composition keeps each owning branch's binding. All349 source bindings match. Exact `checkLegalRelease` exits1 with **only four inherited readiness issues**, and `activationAllowed=false`; this is not release activation approval.

The complete statement distinguishes D/I/C from phones and production. Deferred G11, G13–G15, G17–G22, SR-ORPHAN-VIS-01, legacy info delegation and review-only attention count remain named and open. They are evidence/implementation dispositions, not whole-setting or batch closure. Item14 live counts, E1/E2, W-2 enabling and migration runtime receipts remain release prerequisites. Standby after installs is preserved; nobody closes the batch or claims owner acceptance.

## Tests, failures and limits

| Run | Result |
|---|---|
| Increment4 + ResourcesAndHealth | 31/31 |
| Declaration delta | 14/14 |
| Published PW / RI | 104/104 and80/80 |
| Independent alias tests, original PW shape | 108/111; three genuine failed expected-refusal assertions |
| Independent alias tests, constrained shape | 108/111; same three failed expected-refusal assertions |
| Item14 actual script | 9/9 |
| Consumer freeze / isolation / operations | 9813/9813;17 clean;18/18 |
| Consumer execution / Phase4 / interpretation / Setup | 150/150;18/18;36/36;8/8 |
| Legal | Four inherited issues, exit1;349 bindings match |

Initial review harness failures are retained: item14 Git archive from a nested snapshot could not locate R's projection; explicit local `GIT_DIR`/`GIT_WORK_TREE` corrected it. Its next run failed SQL_ASCII; setting the review process locale to en_US.UTF-8 corrected the ephemeral initialization. An initial legal command used backend/scripts instead of root/scripts; corrected invocation gives the four inherited issues. No production environment changed. The corresponding raw failures are not PASS results.

PostgreSQL is embedded18.4 on this machine, versus the server's17 proofs. PW/RI use real SQL with the existing REST subset and injected request identity; auth/rate middleware and production storage are not exercised. Item14 uses the actual script over the repository's Config Core chain. No live DB, tokens, deploy, phone/build/install or shared-daemon action. Engines exited. Original backend files are unchanged after tests; additional probes are review-only. Five inherited untracked groups remain.

Broad vitest **2925/2931 with six inherited failures** is supplied evidence, not rerun and not called green. It is separate from the six source-contract assertions classified above. Historical resource/registry failures and their dispositions are not reclassified by this review. Phase6/Phase8/parity supplied passes carry by source equality; no new assertion is claimed from those suites.

## Register proposals and next action

- S2-25–S2-27 server portions, CP03-FREEZE-07, SR-PENDINGMINE-ADMISSION-01 and G1–G8/G10/G12/G16/G23 D links: **reviewed within stated scope**.
- SR-CHANNEL-KIND-01: nominal paths reviewed; **additional alias boundary reproduced P2**, complete source review withheld until corrected.
- CP0607-LEGAL-EOL-01: composition binding merge reviewed; no installed claim.
- CP09/CP10, M53/M55/M38: coordinator records scoped evidence; no milestone state is changed by the reviewer. Server-complete needs a corrected source and renewed exact-source declaration.
- iPhone CP09 and finalios-source still await the existing XCTest owner action from #974; this server task has no owner blocker. No phone state was touched.

Skills: Impeccable08d5b470, `harden` input/error boundaries and `clarify` state/result meaning, text-only. These led to validating the effective policy value, checking both unconstrained and recorded-policy-constrained fixtures, and preserving refusal versus server uncertainty. Evidence: independent failures and source comparison. Kit123/123 verification from this session carries; no launcher/hooks.

**MAIN UI TOUCHED:none. VERSE DIRECTION:none this source review.** Implemented server delta reviewed with the one finding above; installed/production/owner acceptance unclaimed.

CONTEXT FILE: /Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md at the report commit in relay.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-7c4e6cc4.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-7c4e6cc4-evidence/
