# Reader identity investigation — first consumable server unit

The two reported Reader failures correspond to real work-level restrictions, while Joined Feed omits that visibility check. There is no evidence here of failed membership completion or name-based substitution by the current comments adapter. The server must repair Feed admission without making private works readable. This publication is an investigation and contract checkpoint; no runtime fix is claimed.

## Evidence and exact fixtures

The [read-only capture](evidence/reader-inventory.json) records five exact Reader Verse rows, 14 work coordinates, memberships for accounts28/30 and comment-persona metadata. SQL ran in a repeatable-read, read-only transaction with bounded selects, then rolled back. No text bodies, credentials, sessions, signed URLs or social writes were collected. [Capture script](evidence/reader-inventory.mjs) writes only sanitized evidence inside this managed worktree. The API `/health` returned 200/`ok` and deployed S `79b56524cfd64e52d574a683a9f42fef4a7175e9`.

| Verse | Work IDs / state | Account28 | Account30 |
| --- | --- | --- | --- |
| 303 `MY LIBLARY`, public Verse | 3449–3452, private works, not archived | Active owner membership546/persona392. Existing pure work policy admits the owner. | Active member559/persona408, joined 2026-10-15. Exact persona belongs to account30/Verse303 and is neither deactivated nor purged. Work policy refuses private works. |
| 228 `Quiet Machines`, unlisted | 2932–2934, private works, not archived | Active member456/persona314; work policy refuses. | No active membership in captured rows. |
| 219 `Quiet Machines`, unlisted | 2919–2922, public works, not archived | Active member457/persona315; native work visibility permits. | No active membership in captured rows. |
| 222 `Quiet Machines`, unlisted | No works; Verse discarded | Not a substitute for 219 or 228. | Not a substitute for 219 or 228. |
| 218 `The Salt Line`, invite-only | 2916–2918, public works within restricted Verse | No active membership in captured rows. | No active membership in captured rows. |

No moderation-subject rows were returned for these captured work IDs. That observation does not override current moderation, age, lifecycle, containment or block checks at request time. A database snapshot with the pure policy is not authenticated endpoint proof.

## Findings and disposition

**B4-S01 — confirmed source mismatch, correction pending (B4-04.1/.3/.4/.5/.6).** `roraArch/services/contentDeliveryService.js:getJoinedVerseFeed` loads both global and representative candidates and passes them through `filterPrivateAccountPosts`. That function checks author-profile privacy/follow relations, not `rora_posts.visibility`, native Reader lifecycle or the full Main post-read rule. It then projects the work and generic action endpoints. `readerRuntimeService.js:fetchReaderWorkRow` uses `fetchAuthorizedSelfVersePost`; `mainPostAccess.js` applies `decideVersePost` to reads and likes. Both correctly deny private work to an unrelated member. This explains the symptom path in source; a retained isolated handler reproduction and correction are the next implementation unit. Do not broaden the detail/like permissions or rewrite the owner's private works.

**Exact identity is preserved in the inspected adapter.** `contentDeliveryService.js` sets `contentId:post.id` and native `verseId`; `commentModel.js:commentResource` uses those exact fields. Its resource key includes Verse, recipe and work. The reported three-work and four-work Quiet Machines are different IDs, slugs and instance UUIDs. `packetId` remains a composite UI identity. The pure existing adapter tests verify duplicate display names do not merge resource keys. Fresh phone request traces remain needed to exclude stale packets or a different entry path on each installed app.

**Membership completion is not missing for account30/Verse303.** The active seat and persona pair is present and consistent. Native authority reads it on each request. No cache reset, rejoin, account switch or membership manufacture was attempted. A stale UI cache may still offer a now-denied row; this evidence does not certify every client cache.

**B4-S02 — Reader avatar projection gap, correction/byte checks pending (B4-05.1/.4/.6).** `readerRuntimeService.js:safeAvatar` validates a historical string and returns `{src}` without invoking the R12 canonical projection. Resource descriptors take a separate authorized resolver. Current comment persona315 in Verse219 stores a historical Rora Storage reference, while persona392 in Verse303 already stores a Rora media-gate reference. These location classes match the reported difference without substituting Main identity. A future fix must reuse media provenance and the approved gateway, keep exact native identity and verify permitted decode plus denied/unavailable fixtures. No current byte or installed-rendering pass is claimed.

**B4-S03 — discovery-policy input, unresolved (B4-11).** Verse219/228 are explicitly `unlisted`, not public or invite-only. Verse222 is discarded despite an active recipe-instance record. The later discovery unit must audit actual unlisted promises before exposing catalog metadata, and preserve terminal-state exclusion. This evidence is not authorization to list unlisted records or restore discarded ones.

## Verification and limits

- Baseline evidence reconciliation: PASS; [report](baseline-reconciliation.md), [machine receipt](evidence/baseline-verification.json).
- `node backend-logic/tests/readerCanonicalRuntimeContract.mjs`: 16/16 PASS, including private/member/owner and archived boundaries.
- `node backend-logic/tests/joinedVerseFeedRecipeContract.mjs`: 20 assertions PASS, including exact instance identity and separate same-template bundles.
- `node --test --test-name-pattern='native comment identity|native recovery' rora-frontend/src/main/feed/feedBatch.test.mjs`: 2/2 PASS. Read-only affected-consumer checks; shared client was not edited.
- `assertLegalArtifactIntegrity({verifySources:true})`: PASS for all 306 bindings, `activationAllowed=false`.
- `node scripts/checkLegalRelease.mjs`: expected **not ready**, exit1, with existing `release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`. This checks future legal activation; no source-binding mismatch appeared and no activation is authorized.
- The first inventory calculation compared PostgreSQL bigint strings to numeric IDs and falsely marked memberships missing. The evidence script was corrected to normalize IDs and rerun before this publication. The final receipt agrees with its raw membership rows; the erroneous intermediate inference is not used.

No backend/shared/native/client code, migrations, environment, deployment or phone state changed. No build/install was performed. Physical keyboard/caret and device behavior remain outside this unit. The source is not the complete backend candidate.

Android can consume C-2.1/C-3.1 for composer and reply UI and C-4.1/C-4.2 for exact route/error handling. iMac can independently review these findings and use the exact coordinates for permitted read-only observations with its existing session. Server next: reproduce and correct Feed eligibility, verify Reader avatar provenance/projection, and publish the tested delta. The remaining server units are media surfaces, attachments, sorting/discovery, Overview projection and reporting persistence.
