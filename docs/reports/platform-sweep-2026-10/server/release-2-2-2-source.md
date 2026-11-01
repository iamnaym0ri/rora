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

## 6. Part 2 (exec `server-mvyf8d2m-1r32t`, android #1700): the fold, owner rule #286, 066 and Look Into

**Input:** android's contract-request #1700 at `75d567ee`, plus the coordinator's part-2 approval and owner directives #286–#290. The delta is from `4ab7a75d`. No migration.

### 6.1 The fold (#1700)

| Item | Change | Verified |
|---|---|---|
| R222-FREEZE | `backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json`: `POST_CREATED` `bodyHash` `8a061a50839579a5` → **`db683bd781e7c9ad`** (only that field) | the freeze on a combined tree (this server tree + android `75d567ee`'s `rora-frontend`): **9813/9813**. The server tree alone: 9812/9813, as expected until android's client-source |
| R222-BINDING | `shared/legal/release.json` `rora-frontend/src/verseNav.jsx` `373856b7…` → **`95a9ed3e…`** (= the file at `75d567ee`) | combined tree (android's `verseNav.jsx` overlaid): `assertLegalArtifactIntegrity` **PASS**, 349, the 4 inherited issues. Server tree alone: exactly `source_mismatch:rora-frontend/src/verseNav.jsx` |

**CI on the server-only head (the #283 pattern):** Legal Artifact Integrity fails on exactly `verseNav.jsx`, and Frontend Lint And Build fails on exactly the same file (its Vite legal guard) plus the freeze's `POST_CREATED`. Both come from the bindings and baseline now pointing at android's `75d567ee` bytes. No client file is carried on the server branch. The 2.2.2 assembly (with android's client-source) must be green on every job.

### 6.2 Owner rule #286: every hold renders to its author as posted

- **Contract `cs6-send-2026-11-01.5`:**
  - `posts.authorFeedback.render`: EVERY hold (automated or human, any stage or none) is a normal posted post for its author. There is never a review notice, Done step or scan state; only a refusal or removal shows the generic removal notice.
  - `posts.authorFeedback.authorRead` (new) records where the author reads their held post.
  - The examples now render as a normal post, with a `forAndroid` line.
- **Server, the profile posts list** (`profileMainPostsService.js`): the author's own held post (`in_review`, access allowed) now returns its content and `unavailable: false`. Before, it was a notice shell.
- **Unchanged:**
  - A removed or unavailable post stays a shell.
  - Other viewers still receive nothing until it clears.
  - `publication.status` and `review` are kept, which is truthful and additive.
- **The other author read paths already return content:**
  - the Verse feed and Post Focus (the read filter's owner view);
  - the media bytes (the G1 owner view, migration 19).

### 6.3 PS-FUNC-API-066: stage-on-attach for Verse posts, Main posts and native rooms (contract `composer-stage-2026-11-01.1`)

- **No migration.** The stages are `media_upload_stages` rows (the prescreen surface `message_stage` means any such stage; the worker does not read `surface`).
- **`shared/composerStagedMedia.js`** (new):
  - **Kinds:**
    - `verse_post`: folder `verse/<verseType>/posts/<user>`, the multipart create's folder; types `post`; 8 MiB; slots 0..5.
    - `main_post`: folder `shell/posts/<user>`.
    - `verse_room`: folder `verse/<verseType>/chat/staged-v1/<user>`, under the room media prefix; types `chat`; 12 MiB; slot 0.
  - **The stage key** is the ONE `uploadRegistryKey(owner, 'owned', folder, 'composer-stage-v1:<kind>:<op>:slot:<n>')`. `intended_use` binds the declared source identity.
  - **Staging:** the upload step is the multipart path's `uploadToBucket`, now taking `intendedUse` from server code only. So it gets the same L1 on the original bytes, the same safe decoder, CS-1 parts and alias registration. The stored bytes are then queued for the per-(owner, sha256) prescreen.
  - **Consumption:** only this account's stages, for this kind, Verse, operation and source, still `stored`. A `published` stage is never reused.
- **Routes** (`shared/composerStageHttp.js`, authority before multer and again after; `verseArch/media/composerStageAuthority.js`: an active account with a persona in that Verse, or an active Main account):
  - `POST /verses/aesthetic/posts/uploads/:op/:slot[/status]`
  - `POST /verses/chat/uploads/:op/:slot[/status]`
  - `POST /rora/main/content/uploads/:op/:slot[/status]`
- **Consumers (no multipart re-upload; never mixed: 400 `staged_media_mixed`):**
  - **`createAestheticPost`:** `meta.stagedMedia` produces the same media item shape. The real publication gate then runs on those media.
  - **`createContent` (Main):** `stagedMedia`, re-emitted by `createContentSchema`'s transform into the keyed fingerprint. The media policy is applied to the declared sources, and resolution happens after the receipt check.
  - **`sendChatMessage`:** `stagedMedia`, declared in `verseChatSendSchema`. It goes through the same admission readiness and the same message admission, and is resolved after the complete authority boundary and the keyed receipt check. A committed key replays without reading any stage. `stagedMedia` is part of the keyed fingerprint. A staged file with no text is a message.
- **Showcase** keeps its own pre-Work staging (already admitted at selection).
- **`cs6-presend-2026-11-01.3`:** rooms and posts are now pre-staged; nothing is left unstaged.

### 6.4 Look Into (#290): confirmed wired end to end

- **Stage:** `lookIntoMessageAttachments.js` calls `stageMessageAttachmentUpload`, which runs L1 at stage, then queues the prescreen of the stored bytes (`surface: 'message_stage'`).
- **Send:** `stagedLookIntoMessage.js` builds the message admission from the stage's stored object (`admissionObjectFromUpload`), so the subject's L2 screening reuses the answer for the same owner and bytes.
- No gap was found and no code changed; this is pinned in `composerStagedMedia.test.mjs`. **The live proof is the 2.2.2 phone install:** attach one generated image in an existing Look Into conversation, show the upload starts at pick and the prescreen answer is reused on Send, then reverse it.

### 6.5 Tests (both ways) and checks

| Proof | Result |
|---|---|
| `tests/composerStagedMedia.test.mjs` (new) | **39/39**: bindings, keys and folders per kind; strict parsing; staging (bytes ≠ source → refused before upload; the prescreen on the stored bytes); inspection; consumption (display order, `published` never reused, missing → 410, hidden → 403, another account's stage never found); route, schema, Look Into and ordering pins |
| `tests/composerStageRoomSend.test.mjs` (new; the real `sendChatMessage`, the cs6RoomRetry harness) | **8/8**: a keyed staged send writes the stage's object with its admission and uploads nothing; staged without text; mixed refused; malformed 400; expired 410; **a committed key replays without reading a stage**; the fingerprint covers `stagedMedia`; the unstaged send is unchanged |
| `tests/publicationGateEdits.test.mjs` | **67/67** (+5): a staged Verse post's media item; mixed, malformed and expired refused; verseType normalisation |
| `tests/profileMainPostsReviewStage.test.mjs` | **6/6** (+2): #286 (every held own post carries its content; others get none); a removed post stays a shell |
| contract tests | `cs6SendContract` (.5) and `cs6PresendContract` (.3): **13/13** |
| **Negative control** (the new tests on `4ab7a75d`'s sources) | **fail on the old code**: the composer module doesn't load; post tests 5/5 fail; room tests 5/8 fail; #286 2/2 fail; the contract pins fail. Passing on both: the unchanged-behaviour controls (replay, fingerprint, unstaged send) |
| Whole backend vitest | **3854/3854**, 268 files (+54) |
| ciGate / Command Panel phase 6 / syntax gate | 11/11 / parity 7/7 and contract 51/51 / exit 0 |
| pgproofs (disposable postgres:17) | `mediaPrescreen` and `verseChatOperations` pass (the surfaces reused); no SQL changed, so the other 13 carry from `4ab7a75d` |
| Freeze | combined 9813/9813; server-only 9812/9813 (the fold) |
| Legal | combined integrity PASS, 349, `activationAllowed=false`, the 4 inherited issues. Bindings refreshed for exactly the touched bound files: `mainController.js` `35d2b8a0…`, `mainContentService.js` `7822504c…`, `mediaUpload.js` `f32f4fde…`, `verseController.js` `f80bac0c…`, `verseService.js` `5097eb12…`, plus the `verseNav.jsx` fold |
| Secret scan | 0 findings on all 23 changed/new files |
| `profileMainPosts.pgproof` | assertions updated for #286; **not run** (Docker proof-template stack) |

### 6.6 For android (one client-source)

1. **#286 (`cs6-send` .5):** every held post renders to its author as posted; only refusal or removal shows the notice.
2. **066 (`composer-stage` .1):** each Verse post composer, the Main post composer and the room composer get one `operationId` per post/message at first attach, and stage on pick with `source`. Send/Create carries `stagedMedia` (display order) and no files. A room uses the `operationId` as its `Idempotency-Key`; a replacement stages under its own operation. Nothing about staging is shown.
3. **Look Into:** no change; the phone proof is required.
4. **R221-A2:** yours.

### 6.7 Release 2.2.2

- **Deploy:** API only (the guarded SHA method); web and both phones rebuild for the client half.
- **Unchanged:** no migration, no variable, no worker change.
- **Rollback:** API `e5fde932` (R2.2.1). Stages written under 2.2.2 expire harmlessly with an older API.

## 7. Correction (exec `server-mvygjk9s-kw8jt`): iMac review R1 of `069bd899` — PS-FUNC-API-728, one consuming parent per stage

**Finding (P2, iMac #1705):** `resolveComposerMedia` only *reads* a stage. Two creates that both resolve the same `stored` stage before either inserts both commit. The shared `finalize_media_upload_reference_v1` publishes the stage for the first and lets the second through (`published` → `CONTINUE`).

**The fix is in the database, atomic with the parent insert:**
- **Migration 26** `PLATFORM_SWEEP_2026-11-01_26_composer_stage_consumers.sql`, sha256 `5a23d17e4a6c366ebccbcda77a5809a0affc49405a4be19f1dc3631785168d58`; rollback `…rollback.sql` `688677d8114a8747d699f8160172cc51f61c67c1220d1ab0eaaf3a40850fa088`.
- **Objects:**
  - table `composer_stage_consumers`: stage PK, cascades with its stage, RLS on, no API role privilege;
  - function `composer_stage_single_parent_v1()`: SECURITY DEFINER, pinned `search_path`, no API EXECUTE;
  - AFTER INSERT OR UPDATE row triggers `composer_stage_single_parent` on `rora_posts` and `verse_chat_messages`.
- **How it works:** the first parent row that references a **composer** stage (intent `verse_post|main_post|verse_room-media-v1:`) records itself under the stage's primary key. Any other parent is refused with `media_upload_already_used` in its own transaction, so nothing of it is written.
  - A concurrent second insert waits on the first's key; it is refused if the first commits, or becomes the consumer if the first rolls back.
  - The same parent (an edit) passes.
  - An update that keeps its media returns early.
- **Not changed:** the shared finalizer, multipart stages, forwards (a server copy is a new object) and every other parent.
- **Sensitivity:** SENSITIVE (a trigger on two existing write-path tables). Pre-approved (#289). No backfill.
- **Order:** before the API deploy. It is inert for R2.2.1, which has no composer stages.
- **Rollback:** lock-first and data-preserving. Roll the API back first; then the rollback drops the triggers and function, drops the table only when it is empty, and otherwise keeps it with the guard off.

**API:** `composerStageConsumedError` maps the refusal to the definite `409 media_upload_key_conflict` (reason `media_upload_already_used`: stage the file again).
- Each consumer first reads **its own receipt**. If the same key committed meanwhile (a lost-response retry raced its original), it answers that committed result:
  - Reader `recoverReaderCreate`;
  - room `sendRoomOperationReplay`;
  - Main `readOperationResult` → 201.
- **This is sound:** the database raises only after the holder committed, and a keyed create commits its receipt with its parent.
- An unreadable receipt keeps the surface's uncertain answer, never a resend.
- Contract `composer-stage-2026-11-01.2` (`rules.consume`, `rules.raceAnswer`, `migration`); the client needs no new field.

| Proof | Result |
|---|---|
| `tests/composerStageConsumers.pgproof.mjs` (new; in CI) | **14/14** on disposable postgres:17 (the real 26, its rollback, the real finalizer, real transactions; narrow reference doubles):<br>- **negative control first:** before 26, two racing creates both commit (R1 reproduced);<br>- **the fix:** with 26 the second is refused and nothing of it is written;<br>- **controls:** a later or cross-table second parent is refused; the first rolls back → the racing second consumes; a failed insert leaves nothing; same-parent edits; room replacement (own stage commits, reusing the original's is refused); multipart and forward stages are unchanged; the finalizer's expiry refusal comes first;<br>- **D-066:** service_role writes, the guard records through its definer, and no API role reads the table;<br>- **lifecycle:** the cascade; the lock-first rollback waits for an in-flight consumption and keeps the table; re-apply; empty rollback drops it; a second rollback refuses; a double apply refuses |
| the iMac's probe, ADAPTED (6 marked lines: Linux binary, temp dir, roles + `verse_chat_messages`, migration 26) | on **PostgreSQL 18.4** it stops at its defect line (`await insert(b)`) with `media_upload_already_used`: the two-posts reproduction no longer happens (`evidence/r22-728/`) |
| vitest | `composerStagedMedia` 42/42 (+3: the mapping, receipt-first pins, the CI pin); `composerStageRoomSend` 11/11 (+3: unkeyed 409, keyed same-key race replays, keyed no-receipt 409); `publicationGateEdits` 68/68 (+1: unkeyed Aesthetic 409) |
| negative control (the new tests on `069bd899`) | **7/7 fail**; the 114 carried tests pass |
| whole backend vitest | **3861/3861**, 268 files |
| other gates | ciGate 11/11; syntax ok; Phase 6 7/7 + 51/51; `mediaPrescreen` and `verseChatOperations` pgproofs pass; freeze combined 9813/9813 (server-only 9812/9813, the accepted fold); secret scan 0 |
| legal | combined integrity PASS, 349, 4 inherited; bindings refreshed for exactly `verseService.js` `17f47d43…` and `mainContentService.js` `cadfde0c…`; server-only head only `verseNav.jsx` (accepted); `activationAllowed=false` |

**2.2.2 grant addition:** migration 26, applied before the API with its catalog check and the D-066 read (an API insert records consumption; no API role reads the table).

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-2-source.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/contracts/composer-stage-contract.json
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/r22-728/
