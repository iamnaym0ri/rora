# Migration 42 — canonical actor erasure, coordinator review only

Prepared above release receipt **213f9013757eb28a08b5a49463a4807e2567bd4d** on `server/platform-sweep-225-del-r`. The release is already complete: API/prod-pin **de00002de2cf7cd10b653de21d23417a1d5a6f54**, API deployment **24e6cfaa-e143-467f-8f03-fbc8590a59ad**; the pin-triggered build was **SKIPPED**. Worker/web remain on the owner-accepted **9f9cb210**. This candidate is **not applied or deployed** and no production deletion was retried. The exact candidate SHA and ten-job CI run IDs are supplied in the operator handoff after push.

## The canonical Verses and why the fixture owns them

Canonical means Config Core owns the configuration, with a frozen legacy builder and versioned history. It does not mean an official/system Verse. The three affected Verses are discarded, non-predefined outreach fixtures created on 23 September: **A2a check Reader dyx8**, **A2a check Showcase dyx8**, and **A2a check Channel Hub dyx8**. Their names, recipe trio and live creator/owner relationships match the ordinary authenticated outreach verification harness. Discard closes that draft; it does not remove ownership or configuration. The matching harness supports this provenance explanation; no private historical run file was read.

The read-only production census found **5 accounts** owning a canonical Verse across all statuses (**4** owning an active one); **69 canonical Verses** total. Only counts are reported. The frozen documents were previously inspected for the subject's identifiers and media and had no such matches. The additional read-only audit at **10:45:17Z** inspected **3 config rows, 6 revisions and 6 events**, excluding only the approved relational actor columns: **0 additional subject-data or owned-media findings**. The sealed address was compared in memory, never emitted or saved. See `history-audit.json` and the earlier `release-2-2-5-canonical-finalizer-review.md`.

## Narrow authority change

- The manifest classifies `verse_configs.updated_by`, `verse_config_revisions.actor_id` and `verse_events.actor_id` as **ANONYMISE**. Rows, content, hashes, revision numbers, parent links, event payloads and timestamps remain intact.
- The existing **VL018 function is byte-identical**. The finalizer leaves a canonical builder unchanged after the purge's content check and detaches/archive-finalizes ownership with the ordinary lifecycle behavior. Noncanonical Verse finalization stays byte-for-byte equivalent to its pre-42 result. Discarded drafts get no special deletion.
- **VL099** allows only an UPDATE on the exact revision/event tables where the old actor is the current deletion subject, the new actor is NULL, and every other row value is identical. Every DELETE and all other changes still raise VL099. A config trigger enforces the same actor-only rule on `updated_by` while that private erasure scope is active; normal Config Core writers outside the scope retain their existing authority.
- Only `purge_account_database_v2` creates the private scope, after acquiring a valid, due, unexpired claim and completing existing prerequisites. It surrounds only finalization and three fixed actor updates, then removes the scope before the generic manifest loop. Existing hold, staff disposition, media, sessions and verification behavior is carried unchanged. Wrong canonical columns or dispositions in the supplied manifest fail closed.
- The retained-content check reuses the reviewed text matcher and checks typed account/persona references and known owned-media pointers. A match raises `canonical_erasure_content_review_required` with a table name only; the whole transaction rolls back. It does not edit content or invent a retention exception. As with the earlier audit, this is a scoped identifier/media check, not a claim that arbitrary prose can be exhaustively classified as non-personal.

## Why the private context table is necessary

A custom `SET LOCAL` flag is caller-settable and cannot itself establish that a write came from the purge. The new **canonical_erasure_context** table holds an **uncommitted** random nonce tied to the backend PID, transaction ID, request and subject, plus a SHA-256 claim-token hash (no raw claim token or request content). The guard matches the transaction-local marker to that row and rechecks the live claim, due time and lease. API roles cannot insert, update, delete or truncate this table or execute the private helpers. A forged marker, even beside a valid claim, cannot create authority.

The row is inserted and deleted inside one function call; successful calls retain **0 rows**, errors roll back the row and actor changes together. No background pruner or new service is needed. RLS is enabled and forced; service_role has SELECT only for D-066. Both live runtime/owner roles have BYPASSRLS, confirmed by role metadata only; neither is superuser. Client roles have no table/function access. The new table contains no persistent identity ledger or user content. It is excluded from retained-account data because its rows never commit.

## Migration and rollback

Forward: `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_42_canonical_actor_erasure.sql`

SHA-256: **51fe31f5e9650c7a833bdabedd65b5d6d4ce4e50f93822ec2272b2f3be7b2269**

Rollback: `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_42_canonical_actor_erasure.rollback.sql`

SHA-256: **8ed93aa84640d1d5c2f724d61ee4f9b1c961d070693f133c8fb7d0fe1bcd4633**

Both are single transactions with **5-second lock_timeout**, locking the relevant request/config/history relations before changing authority. Forward pins the four live function preimages and exact enabled trigger shapes. It creates the private context/helper/trigger and replaces only the finalizer, purge and append-only guard. **No existing rows are rewritten by applying the migration.** Production table grants/RLS and existing function ACLs are otherwise unchanged. Candidate source/file hashes and captured preimages are included.

Rollback pins all seven postimage function definitions, requires the context to be empty, restores the exact three old functions and removes the added config-scope trigger. VL018 remains untouched throughout. It retains the empty context table and revoked internal helpers, and revokes the context read grant. It does **not** delete content/history or resurrect erased actor IDs. This one-time guarded forward CREATE is not a blind reapply after rollback; any reapplication must explicitly reconcile the retained empty object first under a reviewed plan.

## Disposable and local proofs

`tests/helpers/disposablePostgres.mjs` starts an isolated PG17 container. The proof loads the **full Config Core migration chain**, exact captured live VL018/VL099/finalizer definitions, real claim/lifecycle functions and real migration41 purge/staff/verification SQL. Supporting unrelated tables use the same minimal fixture approach as migration41; this is not a full production-data clone. All rows, identities, claims and mutations in the proof are synthetic.

**14 regression checks pass**, including:

1. Both pre-fix blockers reproduced using real guards: VL018 first, then VL099 when only the frozen-builder assignment is omitted in a disposable savepoint.
2. Migration preserves existing ACLs/security settings and VL018 exactly; backend runtime SELECT passes D-066, while public/client reads, private helper calls and API context writes are denied.
3. Valid claims plus forged markers cannot mutate/delete history outside the purge. Wrong, expired, missing-lease, not-yet-due or rotated claims fail closed; the child-safety hold still defers.
4. Subject text, typed account/persona fields and owned media in retained content block erasure without changing that content; unrelated numeric counts are not treated as identity references.
5. Inside a valid purge, injected attempts to modify the frozen builder, event payload, revision chain, config content, another actor or delete history are refused. Full before/after row snapshots prove only the subject's allowed actor columns change.
6. A deliberate failure after an actor write rolls back actors, ownership and context. The stuck case then completes via service_role, preserves all history and frozen builders, and creates completion verification through the existing finish function.
7. The marker cannot be reused after return. Ordinary Verse results match the real pre-42 finalizer; discarded outreach rows remain unchanged. Rollback restores exact function hashes and refusal behavior while preserving the anonymised rows.

Local whole backend: **298 files / 4,690 tests passed**. All **29** workflow-listed security/SQL proofs passed. The final canonical proof was rerun after strengthening its BEFORE-trigger probe so config content equality is tested while its old actor still belongs to the subject: **14/14 passed**. See `local-vitest.json`, `local-security-proofs.json`, `canonical-proof-final.json`.

Before coordinator handoff, `rel.mjs ci <candidate>` must show all **10 required jobs green on the exact pushed SHA**, including Legal Artifact Integrity. No skipped/missing job substitutes for success.

## Exact supporting-file changes

- `.github/workflows/backend-suites.yml:129`: the existing automatic-deletion proof line now ends with a continuation backslash.
- `.github/workflows/backend-suites.yml:130`: added `tests/canonicalActorErasure.pgproof.mjs; do` to the existing proof loop. **No push-filter or Legal Artifact Integrity condition change.**
- `shared/legal/release.json:62`: only the existing `backend-logic/roraArch/contracts/accountDeletion.js` source hash changes from `7d88dfbbde754d0d91ffa061e1ecdcb90ca2fab8ff66786542c0e4bf1ea69fb3` to `065f614a36649bce26881843ea45a53d0ae4c5a16660513c441ba410e17de7fd`. **357 bindings; activationAllowed=false; public legal documents unchanged.**

Other changed files are the manifest, forward/rollback, the canonical PG proof, its fixture helper/captured SQL, and this review/evidence directory. No portal, frontend, worker or dependency change. No portal rebuild is needed.

## Scope note and public text

As instructed, discarded outreach drafts are handled as ordinary closed Verses; their records are not specially deleted. The previously identified `verse_outreach_drafts.created_by_user_id` references are **unchanged**: this candidate is limited to the three explicitly approved Config Core actor columns, and does not silently resolve that separate logical-reference classification gap. The complete-purge proof establishes completion of the existing database lifecycle under that scope, not erasure of every unclassified historical field.

Public text was not edited. The earlier addendum review lists the current Privacy's “beta: manual processing” wording (`shared/legal/catalog.json:219`, with historical copies in the archive), upcoming Privacy p10 and Terms t16 pre-erasure records/copies review wording (`shared/legal/catalog.json:1374,1693`), and `/delete-account`'s separate emailed-request/identity-verification and moderation-record wording (`DeleteAccount.jsx:50–52,70`). These remain the owner's separate editorial decision; the in-app recovery component adds no manual pre-purge gate. This migration creates no new public retention claim.

## Least-redeploy proposal — requires later approval

1. Recheck the approved candidate's ten-job gate, current API/rollback, exact migration hashes and catalog/ACL/RLS preimages. Recheck the subject-content audit read-only. Apply42 unedited and prove the new context's empty read through the backend identity. Do not trigger a deletion.
2. Deploy **only the API** from the reviewed candidate through the SHA guard, with the then-live API as prior (currently24e6cfaa atde00002d). The old API sends the old canonical PURGE manifest, which42 deliberately refuses; in the short SQL→API interval deletions defer safely until the new manifest arrives. This limitation is explicit rather than relaxing the manifest check.
3. Keep worker/web at9f9cb210 if the owner accepts that component alignment. Their source and public documents are unchanged. The shared release.json does have the one backend-source binding refresh, so do **not** describe every build input as byte-identical. Existing deployments remain internally consistent with their recorded source; no metadata or variable is changed to relabel them.
4. Observe the scheduled deletion sweep read-only: completion, verification and accepted alert by counts only. After successful checks and explicit approval, prod-pin may fast-forward from its **current de00002d** to the reviewed candidate, preserving ddfbe34e,9f9cb210 and the published receipt. Observe the expected skip and write a separate application receipt. No second pin move is performed by this preparation.
5. If a rollback is approved, restore the compatible de00002d API and use the guarded42 rollback; this restores the known canonical-deletion blocker but cannot restore erased actor identities. Returning further to77f4db66 still requires the separate keyed-create traffic fence.

**STOP for review after exact-head CI. Migration42 remains unapplied; prod-pin and live deployments remain at their completed-release values.**
