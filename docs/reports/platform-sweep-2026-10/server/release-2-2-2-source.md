# Release 2.2.2 server-source: PS-FUNC-API-065, the server half (the review stage on post create)

- **Task:** `server-fix-release`, exec `server-mvyep9nu-qq5o3`, PLATFORM-SWEEP r3, 1 Nov 2026.
- **Input:** release-findings #1696 on R2.2.1 `e298456f`. The server's assignment there is exactly PS-FUNC-API-065. android owns the client half and R221-A2; iOS has nothing.
- **Coordinator approval:** one server-source delta on top of the live R2.2.1, additive only. The rules: never weaken a hold, never expose another user's moderation detail, and keep every existing field.
- **Base:** `server/platform-sweep-22-r` @ `93ff98f6`, which is R2.2.1 `e298456f` plus two docs-only commits (the 2.2 grant receipt `d2132d35` and the 2.2.1 release-source record). Every non-docs path equals `e298456f`. `server/platform-sweep-22` is fast-forwarded to the same line (it was `4f170af9`, an ancestor).
- **No migration, no dependency change, no client or iOS file.**

## 1. What changed and why

Live (release-receipt-2-2-1.md §3): posts 3494 and 3495 were automatic publication-gate holds, which the machine check released in seconds. Both phones still showed "Your post is in review…". The reason is that the create answered `review: { status, reason }` only, so the app could not tell an automated check from a person's queue.

| File | Change |
|---|---|
| `backend-logic/moderationArch/moderation/publicationReview.js` | Adds `publicationReviewFromState(state)` (pure) and `publicationReviewForHeldBlock(block)`. The second describes exactly the state the publication-gate insert trigger materialises for a held block (`TRACK_B_2026-09-23_publication_gate.sql`: `soft_hidden`/`pending_review`, the block's reason codes, `metadata.publicationGate` = the block), so the create response equals every later read. It is computed from the block and not read back, so a committed create can never turn into a failure because a follow-up read failed. `getPostPublicationReview` now delegates to `publicationReviewFromState` and **uses the owner view** (`describeAdmission(state, { privileged: false })`). It answers only authors (Main create, Reader/Showcase replays, edits), so a restricted child-safety code that the worker wrote is never named (MAIN-B5 C5-6.7). Before, it used the privileged default |
| `backend-logic/verseArch/verseService.js` (`createAestheticPost`) | `review: publicationReviewForHeldBlock(gateBlock)` instead of `{ status, reason }`. This covers Aesthetic, Reader, Collection Atlas and Discovery Loop creates |
| `backend-logic/verseArch/recipes/showcaseRuntimeService.js` (`createShowcaseWork`) | the same |
| `backend-logic/roraArch/services/profileMainPostsService.js` | a held item's `review` = `publicationReviewFromState(state)`, guarded by `isOwnProfile`. Other viewers already skip held (unreadable) rows; the guard makes that explicit |
| `docs/…/contracts/cs6-send-contract.json` | `cs6-send-2026-11-01.4`: `posts.authorFeedback` (shape, where, render rule, owner-safe, unchanged), examples `postAutomated` / `postHuman`, a `forAndroid` line and a change entry |
| `shared/legal/release.json` | exactly the two bound sources: `verseService.js` `e84645e9…` → `5fbcda21…`, `showcaseRuntimeService.js` `c6000f84…` → `d57e37f7…`. 349 bindings; `activationAllowed=false` |

**The wire shape** (additive; `status` and `reason` keep their values):

```
review: { status: "in_review", reason, stage: "automated" | "human",
          admission: { state: "checking" | "awaiting_review", since, reasonCode? } }
```

- `stage: "automated"` / `admission.state: "checking"` comes only from a gate hold `holdStageOf` calls automated: `uncertain_result`, `provider_unavailable` or `unsupported_format`, with no reason codes and no operational error.
- A gate error, a required check switched off, any reason code, a quarantine or a moderator's touch is `human` / `awaiting_review`.
- If the stage or admission is missing, the client keeps the notice (contract `.4` render rule).
- **Nothing about the hold changes:** the stored `moderationGate` block, the trigger and the read filter are untouched, and everyone else still sees nothing until the post clears.

## 2. Tests (both ways, with negative controls)

| Proof | Result |
|---|---|
| `tests/publicationGateEdits.test.mjs`: 9 new tests through the real `createAestheticPost` / `createShowcaseWork`, the real gate (plus a switchable fixed verdict for the automated media case, which the harness cannot stage; null = the real gate) and the real review builder | **62/62** (53 existing + 9 new). Automated hold → `automated` / `checking` with `since` = the block's `heldAt`, and the stored block is still `hold: true`. Text hold → `human` / `awaiting_review` / `targeted_harassment`. A restricted code in the block → `human`, with no `reasonCode` in the review. Gate error and required-check-off → `human`. Approved → no review. Showcase: the same for automated, human, restricted and approved. **Every held case's create review equals `getPostPublicationReview` of the trigger-materialised row.** The read path names no restricted code the worker wrote, and an ordinary code stays visible |
| `tests/profileMainPostsReviewStage.test.mjs` (new): the real `listProfileMainPosts` with its authorities doubled | **4/4**: owner automated → `automated`/`checking`, still `in_review`/unavailable; owner human → `human` with the owner-safe code; owner escalated (quarantined, restricted code) → `human` with no code; a visible post has no review; another viewer gets only the visible post and no review word |
| `tests/cs6SendContract.test.mjs` | **4/4**: version `.4`; the `postAutomated` / `postHuman` examples equal `publicationReviewForHeldBlock` |
| **Negative control:** the new tests against R2.2.1's sources (`git archive e298456f backend-logic shared`) | **11 of the 13 new tests fail** on the old code (stage/admission absent; the restricted code named by `getPostPublicationReview`). The 2 that pass on both are the unchanged-behaviour controls (an approved create; a visible post and other viewers) |
| Whole backend vitest (placeholder env, as CI) | **3800/3800**, 266 files (R2.2.1: 3786 in 265 files; +14 new) |
| `infra/release/ciGate.test.mjs` | **11/11** |
| Command Panel isolation / operations / freeze | 17 files clean / 18/18 / **9813/9813** |
| Legal | `assertLegalArtifactIntegrity({verifySources: true})` PASS, 349 bindings, `activationAllowed=false`; `checkLegalRelease` = the 4 inherited issues |
| Secret scan (`scan-secrets.mjs --path`, the 10 changed files) | 0 findings |
| `tests/profileMainPosts.pgproof.mjs` | its exact `review` assertion was updated to the additive shape (`stage: human`, `admission.state: awaiting_review`, a valid `since`). **Not run here:** it needs the production-schema proof template and PostgREST in Docker (`RORA_PROOF_STATE`); it is not in CI |
| GitHub CI on the head | pushed to `server/platform-sweep-22-r`, where every job runs; **results not readable from rora-Server** (no token in relay turns) |

## 3. For android (client half; same release)

Contract `cs6-send-2026-11-01.4` `posts.authorFeedback`:
- keep `review.stage` and `review.admission` through the create-response sanitizer and the normalized post and author-feed records;
- `stage: "automated"` renders a normal post for the author, with no "Your post is in review" notice and no Done step;
- `stage: "human"`, `admission.state: "awaiting_review"`, or no stage/admission keeps today's notice.

The fields arrive on the Verse post create (Aesthetic/Reader/Atlas/Discovery Loop), the Showcase create and the profile posts list. Main create, replays and edits already carried them. R221-A2 (clear a deleted post's focus) is android's.

## 4. Observation (not changed; out of this scope)

**PS-SEC-API-067 (P3, new): the create response echoes the stored gate block.** `projectVersePostForResponse` returns `post.metadata.moderationGate` (hold reason, reason codes, and check counts such as the number of terms or patterns) to the author on create.
- Today the gate only ever writes non-restricted codes into a block: `ILLEGAL_CONTENT` is the refuse path and is never stored; restricted codes come from L1 admission (a refusal) and from worker results (subject state).
- So no child-safety code reaches the author this way.
- Removing or reshaping that field is not additive, so it was not done here. Proposed post-launch: an owner-safe projection of `metadata.moderationGate` in author responses, after checking which clients read it.

## 5. Release

- **2.2.2 = this server-source plus android's client half.** One API deploy by the guarded SHA method; the web and both phones rebuild for the client half.
- No migration, no variable, no worker change: `embed-worker` is unchanged.
- Rollback: API to `e5fde932` (R2.2.1).
- The assembly and proposal come after the iMac's delta review of `e298456f..head` (non-docs) and android's client-source.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-2-source.md
