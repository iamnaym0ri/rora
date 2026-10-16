# Reader access and media correction — server unit 2

2026-10-16. MAIN-B4 / `server-continue-after-source`, execution `server-mvanlaoz-tcmfz`, owner retry a2. Branch `server/main-batch4`; parent checkpoint `84b8831023a2e4cacf872bbd7f68f127bcbf91e8`, prior consumable source `b9921b889539d0bb18a279ab2a0ddeaa7bdf32a9`. The final publication's exact commit is bound by the relay handoff and server index.

**Partial backend implementation, ready for independent source review.** Joined Feed now withholds works that the current viewer cannot read, including first-page representatives. Reader legacy avatar strings use the existing canonical media projection. The route and mutation contracts are unchanged. Production and both installed apps remain on their prior sources; no fix is claimed deployed, installed or owner accepted.

## Retry reconciliation

Before mutations, fetched `origin/server/main-batch4` and the validated b9921b88 source, inspected remote role tips, current source/branch/status and this execution's board messages. Remote and local server tip were `84b88310`, clean, with only the historical blocker report/index added since b9921b88. No prior runtime or device mutation by this execution was found. Existing local dependencies now provide Vitest 4.1.11 under Node 24.14.1. The retry reused them; it did not run npm installation, a build, a device action, environment changes, deployment or a migration. [Original gate denial and resolution](test-dependency-blocker.md).

The earlier iMac review at `2a01cedcf5ebddeec71cf27840f31fa50e2240ef` passed **only** the b9921b88 investigation/contract source. It is not a review of this implementation.

## Fixed in source

| Finding | Correction and preserved boundary | Verification |
| --- | --- | --- |
| B4-S01: Joined Feed offers private Reader works that detail, discussion and likes refuse | Both candidate paths now reuse `visiblePostReferences`, then require `versePostParticipation`. Current rows supply the response; candidates concurrently moved to a different Verse/persona are withheld. Existing owner/private rights, exact native IDs, author privacy, lifecycle, moderation/blocks and age/classification are retained. | Actual handler + shared authority with isolated persistence/enrichment; member private refusal, owner allowance, duplicate names, exact routes, first-page representatives, archive/containment/hidden-owner/held-post/block/classification, fresh reads and authority errors. |
| B4-S01 continuation: filtering can exhaust a bounded scan before the collection ends | Retain a raw scan cursor at the five-iteration cap, including an empty result. Stop after the selected candidate when admitted remainder still exists. Representative packets never move global pagination. | Empty first page after ten private candidates with limit1, cursor advances to the next permitted works; equal-timestamp ID tie-break, final exhaustion, representative independence. |
| B4-S04: membership-named persona could belong to another self-Verse | `viewerSeatPersona` now accepts a named persona only when its `verse_id` matches the resolved Verse. Other predefined/owner semantics are unchanged. This is a connected isolated-fixture finding, not evidence of a corrupted owner membership. | The integration fixture failed on the old shared rule and passes with this check. Existing shared read/participation policy regressions remain passing. |
| B4-S02: Reader's legacy string avatar bypasses the R12 resolver | URL validation remains first, then `projectMediaUrl`. Curator and member projections keep the original Verse persona and stored descriptor. Resource Core resolution/denial and relative/external URLs remain unchanged. | Read, reply, create, edit, refreshed preview and exact owner-curator service projections; absence, denied resources and no Main-avatar substitution. Actual stored provenance and decoded gateway bytes below. |

Runtime files:

- `backend-logic/roraArch/services/contentDeliveryService.js`: replaces the obsolete privacy-only helper with current shared authority; corrects bounded pagination.
- `backend-logic/roraArch/contracts/versePostReadRule.js`: exact-Verse condition on the named self-Verse persona.
- `backend-logic/verseArch/recipes/readerRuntimeService.js`: validated string avatar uses `projectMediaUrl`.

No new endpoint, schema, configuration, stored descriptor, visibility value or membership was written. Private works3449–3452 in Verse303 remain private to their owner/author. Private works2932–2934 in Verse228 remain private. The correction removes their erroneous Feed admission for other members; it does not promise those viewers access. Verse219 and Verse228 remain distinct despite their equal display names. [Original exact-resource evidence](reader-investigation.md), [current contracts C-4.1–4.3 and C-5.1](../contracts.md).

The stricter admission adds existing batched authority reads ahead of packet enrichment. The global scan remains bounded at five candidate batches; Main authority chunks candidate IDs at 150 and reads each page's Verse facts together. Participation uses the already computed row-bound seat without another database query per post. The existing first-page representative queries (one per joined source, four candidates each) and final moderation annotation remain. No production latency claim is made; verify affected request timing on the combined deployment. This unit does not introduce an unbounded scan or a new permission cache.

## Media provenance and delivery

[Reproducible read-only capture](evidence/reader-avatar-media.mjs), [sanitized result](evidence/reader-avatar-media.json).

| Persona | Verse | Stored presentation | Canonical object | Candidate projection |
| --- | --- | --- | --- | --- |
| 315, account28 | 219 | Historical Rora Storage URL | `0f525528-38e1-43f4-964e-196c8173af16` | Becomes approved `/media/v1/o/:signedReference`, same bucket/object identity |
| 392, account28 | 303 | Already gated Rora URL | Same object | Unchanged |

The stored descriptors themselves identify that object; no identity substitution or row rewrite was used. Exact active `verse_sub_accounts` media references, registration/provenance, nondeleted storage metadata and `authorize_owned_media` results were read inside a repeatable-read READ ONLY transaction. Existing authority admitted anonymous, account28 and account30 to these specific bytes. The permission evaluations are admin-side reads of the authority function, **not** preserved-user-session HTTP tests.

Only the already permitted anonymous approved-gateway GET was used for actual bytes. Both paths returned HTTP 200, JPEG, 60,474 bytes, SHA256 `4b2ee91073952b0b029893631e11117613b9b709c7adf924195540d09c6f1285`; full Sharp decode yielded 736×736 RGB. The script never fetches a private storage endpoint, creates a session or saves raw signed references. The diagnostic's local process uses the approved API origin explicitly; no production environment variable changed. Its first run stopped before any fetch because the local operator env lacks the public media origin; the bounded script now refuses unexpected origins/routes and records a skipped result if they recur.

`/health` stayed 200/ok with deployedSha `79b56524cfd64e52d574a683a9f42fef4a7175e9`. This confirms the preexisting media gate works; it does not imply the new Reader projection is live. Unavailable/denied Resource Core behavior is covered in isolated fixtures. Other Reader personas and phone rendering still need affected observations after release.

## Verification and historical failures

The first executable reproduction on unchanged runtime failed 19 of 51 focused assertions, including private Feed admission and four Reader avatar response paths; [negative transcript](evidence/reader-fixes-before.txt). Tests were then extended for replies, curator identity and concurrent resource rebinding. Mock fixture corrections used the real archive metadata path, nested privacy settings and the existing numeric curator-ID response type; no runtime contract was changed to satisfy those fixtures.

| Command from repository root unless stated | Result |
| --- | --- |
| In `backend-logic`: `node node_modules/vitest/vitest.mjs run tests/mainBatch4JoinedFeed.test.mjs tests/feedBatch2NativeAvatar.test.mjs tests/versePostReadRule.test.mjs tests/feedBatch3PersonaMedia.test.mjs --maxWorkers=1 --no-file-parallelism` | **77/77 PASS**, four files; [transcript](evidence/reader-fixes-tests.txt) |
| `node backend-logic/tests/readerCanonicalRuntimeContract.mjs` | **16/16 PASS** |
| `node backend-logic/tests/joinedVerseFeedRecipeContract.mjs` | **20 assertions PASS** |
| `node scripts/audits/mainInstanceNativeContract.mjs` | **41/41 PASS** |
| `node backend-logic/tests/readerParticipationContract.mjs` | **11/14; three inherited frontend source-pattern failures**, reproduced with R12 source bytes; [comparison](evidence/reader-participation-baseline.json) |
| `assertLegalArtifactIntegrity({verifySources:true})` | **PASS 306 bindings**, `activationAllowed=false`; [receipt and runtime hashes](evidence/reader-fixes-legal.json) |
| `git diff --check` | PASS |

The three historical checks look for Reader profile editor/owner-identity controls and the former inline discussion shape in files that R12 already reorganized. The comparison loads each explicitly inspected source from immutable R12 via `git show`, without a checkout/reset. The test and its imported helpers are unchanged; the same three checks fail in both runs. They are reported as an **audit mismatch**, not fixed or suppressed here. Frontend source remains Android-owned.

The service tests use real handler/projection/access code and synthetic data. DB calls, moderation responses, unrelated enrichment and writes are isolated; they do not certify live middleware, phone requests, latency or gestures. Existing source-binding manifest entries do not include these three changed runtime files, so **no binding entry needed a hash update**. All 306 existing bindings still validate; the receipt records hashes of the changed runtime files separately. Future legal activation remains disabled; no legal release selection or readiness change was made.

## Remaining work and ledger handoff

- **B4-S05, Android dependency:** R12's FeedSection stores continuation but removes its scroll surface/sentinel in the empty-packets branch. Make an empty filtered page with `hasMore:true` continuable without an unbounded request loop. Add the shared-client case for C-4.3. No client-owned file was edited here.
- **B4-04.1/.2/.3/.4/.5:** exact fixtures and the server-side mismatch are investigated/implemented; preserved-session endpoint observations, shared-client denial wording and installation remain open. B4-04.6 restrictions are preserved by source/tests and no production row changes.
- **B4-05.1/.4/.6:** Reader projection corrected, original identity/provenance and permitted decoded bytes verified, isolated denied/absent behavior passing. Independent review, deployment and installed rendering remain open. Share friend avatars, preview book/info author avatars and circular cropping are separate unfinished paths; the curator regression does not close all preview entrypoints.
- **B4-03.3:** native reply completeness/continuation remains a server dependency; this unit's Feed cursor is a separate collection contract.
- Remaining server units: other avatar paths; every attachment 50 MB limit layer; full-collection joined/owned sorting and catalog policy/discrepancy inventory; Overview banner projection; Report Post persistence; final reviewed assembly/release proposal/deployment receipt reconciliation. Unlisted/hidden catalog promises still need audit. No `server-complete` declaration yet.
- iPhone caret/root isolation and native keyboard gestures remain with platform/shared-client owners. Existing independent review of b9921b88 and R12 installation receipts do not certify this new source.

Next: Android consumes C-4.3/C-5.1 and updates its live ledger; iMac independently reviews this exact new source, particularly admission, persona scope, pagination, media identity and evidence limits. Server continues the remaining contract units after the relay wakes it.

## Release boundary

These changes require the eventual combined, independently reviewed backend release. No deploy/push-to-main/build/install was attempted. This unit has no schema/storage/configuration change. The final assembly must retain current backend lineage and bind all reviewed client/native contributions. Operator verification should compare the deployed source to that final proposal, re-read exact account/resource fixtures, and confirm approved media delivery. Rollback is the operator's previous accepted backend source; no data reversal is needed. Earlier production grants do not authorize this new source.
