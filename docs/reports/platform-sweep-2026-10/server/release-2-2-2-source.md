# Release 2.2.2 server-source: PS-FUNC-API-065, the server half (the review stage on post create)

- **Task:** `server-fix-release`, exec `server-mvyep9nu-qq5o3`, PLATFORM-SWEEP r3, 1 Nov 2026.
- **Input:** release-findings #1696 on R2.2.1 `e298456f`. The server's assignment there is exactly PS-FUNC-API-065. android owns the client half and R221-A2; iOS has nothing.
- **Coordinator approval:** one server-source delta on top of the live R2.2.1, additive only. The rules: never weaken a hold, never expose another user's moderation detail, and keep every existing field.
- **Base:** `server/platform-sweep-22-r` @ `93ff98f6`, which is R2.2.1 `e298456f` plus two docs-only commits (the 2.2 grant receipt `d2132d35` and the 2.2.1 release-source record). Every non-docs path equals `e298456f`. `server/platform-sweep-22` is fast-forwarded to the same line (it was `4f170af9`, an ancestor).
- **No migration, no dependency change, no client or iOS file** in this part (065). Superseded for the release: see the consolidation note below.

> **Consolidated at assembly (2 Nov, exec `server-mvynne3i-829vz`):** the "no migration" statements in §1-§6 below describe each part when it was written. **Release 2.2.2 as assembled carries two migrations: 26 (§7) and 27 (§8, §9, §11), both applied BEFORE the API.** It has no variable, dependency or worker change. The order and checks are in `release-proposal-2-2-2.md` §3.3, and the rollback order (27, then the API, then the web, then 26) is in its §5.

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
- No migration, no variable, no worker change in this part: `embed-worker` is unchanged. (Superseded: 2.2.2 carries migrations 26 and 27; see the consolidation note.)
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
- **Unchanged in part 2:** no migration, no variable, no worker change. (Superseded: migrations 26 (§7) and 27 (§8-§11) came later.)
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

## 8. Part 3 (exec `server-mvyh2y03-3pxog`, android #1709): R222-READER-RESOURCE-STAGE and the staging-module bindings

- **Task:** `server-contract-request`, input android #1709 (`57bb2008`, request `release222-incorporation-request.json` sha256 `fc8c4adb…`, binding request sha256 `3780e01f…`). Coordinator approval: ONE server-source delta on top of `5872dd53` (the 728 fix, in the iMac's review).
- **Delta:** `5872dd53..<this commit>`. Contract `reader-work-file-stage-2026-11-01.1` (new; `contracts/reader-work-file-stage-contract.json`). Migration 27 (new). `composer-stage-2026-11-01.2` is **unchanged** (android pins that exact string): only a doc pointer `readerWorkFile` was added to its JSON.

### 8.1 The binding fold (#1709)

- android's cumulative request (base `9b6e919c`, merged server `069bd899`): **17/17** existing entries have current = required = the file at `57bb2008` = our binding (no change). The **two new staging modules are added as bindings exactly as requested**: `rora-frontend/src/platform/composerStages.js` `9d453f5f…` and `rora-frontend/src/platform/useComposerStages.js` `53a04334…` (both verified against the blobs at `57bb2008`).
- Assessment: both are the client's upload path for content the served privacy text describes (every image and video is checked before it is stored), so binding them is consistent with the other bound composer files. **351 bindings**, `activationAllowed=false`.
- Server files refreshed (touched this turn): `verseService.js` `1aad016d…`, `verseResourceService.js` `6925b772…`, `verseResourceModel.js` `4ff18a33…`. `readerRuntimeService.js` and `readerRoutes.js` are not bound.

### 8.2 R222-READER-RESOURCE-STAGE: a private Reader work-file stage (Resource Core)

**What android asked:** Reader work files (PDF, text, Markdown, CSV, JSON, images; 12 MiB) go through Resource Core and are linked by `reader.resourceIds`. The posts/rooms composer stage can't carry a Resource identity, and the existing resource upload can't move to pick because it publishes to the library at once.

**What the server now does (existing machinery, one new authority):**
- **Stage on pick:** `POST /verses/:id/reader/work-files/:operationId` (multipart `file`, optional `title`). The Reader owner's authority runs **before multer reads any bytes**; the service re-proves it; Resource Core re-checks its create authority. The stage is a `verse_resources` row of the new managed authority **`reader.work_file`** (`bindingStatus: staged`, `metadata.stage = {kind, operationId, expiresAt}`), in **private storage**, visibility `owner_only`. Its id is deterministic from (Verse, account, persona, operationId).
- **The same checks as today's Publish path, now at pick:** `uploadResourceObject` → `stageMediaUpload` (type/size/signature, **L1** on the original bytes, the safe decoder, **CS-1 PDF parts**), then the Resource admission (**L2** for images and PDFs with parts; a person for text/Markdown/CSV/JSON and PDFs without parts). Nothing is added or skipped.
- **Never readable or linkable before publication:** the authority is in `MANAGED_RESOURCE_AUTHORITIES` (listed nowhere: library, `pendingMine`, scope shelves; attach/edit/archive/delete answer 409 `RESOURCE_MANAGED_ELSEWHERE`) and in the generic-route gate (`workGatedResource`: detail, access, content, renditions and operations answer **404 to everyone, its uploader included**). `stage` is a reserved metadata key. The Atlas and Discovery Loop resolvers (and Reader's ordinary resolver) see the library without stage rows.
- **Status:** `GET …/work-files/:operationId`: `absent` (only when proven) | `in_flight` | `expired` | `staged` (`review` clear/pending/refused) | `consumed` (`workId`) | `discarded` (`cleanupStatus`); an unreadable stage or check is **503**, never absent. Same vocabulary as upload-status `.2`.
- **Discard:** `DELETE …/work-files/:operationId` removes only a still-staged row (row kept as `deleted`, bytes removed, idempotent retry); a consumed one is 409 `STAGE_ALREADY_CONSUMED`. A stage lives 7 days; the owner's expired, unconsumed stages are swept when they stage again in that Verse.
- **Recovery:** the same operationId + same bytes replays the stage (and re-queues a check whose first answer was 503 from the **stored** bytes); other bytes are 409 `STAGE_KEY_REUSED`. A same-key race that loses the primary key replays the winner and **never removes the winner's shared bytes** (both requests share one storage stage).
- **Consume at Publish:** the client puts the stage's `file.resourceId` in `reader.resourceIds` (no multipart file). The server recognises the owner's own stages and claims them in the server-owned `metadata.reader.stageClaims` (a client-sent `stageClaims` is refused: 400 on create, 400 on edit).
  - **Create** accepts a stage still being checked: the work posts at once (#286), the gate records it as pending gated media (as a Showcase work image), and the file serves to readers once its own check clears.
  - **Edit** goes through the unchanged `mutate_reader_work_v1` (live body byte-identical to `TRACK_B_2026-10-03_publication_gate_edits.sql`, read-only catalog check), which requires clean references: a still-checking stage is 409 `READER_WORK_FILE_PENDING` (retryable; nothing written).
  - Typed refusals before any write: refused (409 `READER_WORK_FILE_REFUSED`), another's or discarded (409 `READER_WORK_FILE_UNAVAILABLE`), expired (410 `UPLOAD_EXPIRED`).
- **One consumer per stage, atomic with the work write (the migration-26 pattern):** migration 27 `reader_work_file_stage_consume_v1` (AFTER INSERT OR UPDATE OF metadata on `rora_posts`, definer, no API EXECUTE). For each claim a write ADDS, it locks the stage row and, only if it is still a stage of the same account in the same Verse, active, and clean or in its first check, promotes it **in the same transaction** to an ordinary library Resource: authority removed, visibility from the work (public → public, private → owner_only, else members: the upload-at-Publish mapping), `consumedBy` recorded. Private storage stays private (opened through the access endpoint). A second work claiming it waits and is refused (`reader_work_file_stage_used` → API 409 `READER_WORK_FILE_STAGE_USED`, receipt first: a same-key create retry replays its committed receipt); a rollback of the first lets the second consume. An unclaimed reference to a stage, or a claim that isn't a usable referenced stage, refuses the whole write. The persona match is checked in the API; the database binds the stage to the account and Verse, so a persona lookup difference can't block a legitimate Publish.
- **After publication:** the same Resource Core id, title, type and Reference Shelf behaviour as an upload-at-Publish file; the owner audit `resource_created` event is emitted at publication.

### 8.3 Migration 27 (SENSITIVE, pre-approved #289; applied only by the owner's 2.2.2 grant, before the API)

| | |
|---|---|
| File | `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-01_27_reader_work_file_stages.sql`, sha256 `451e4913cc07c12737a2dbbf1442996e3e0247eb33dfb2f92ef9b5d09b44235c` |
| Rollback | `…_27_reader_work_file_stages.rollback.sql`, sha256 `799e0495ad216df2e01cdf95d9de9d8a388ec93e3ca0cb88e77d69b2884dfac2` |
| Objects | function `public.reader_work_file_stage_consume_v1()` (SECURITY DEFINER, `search_path=pg_catalog, public`, EXECUTE revoked from PUBLIC/anon/authenticated/service_role); trigger `reader_work_file_stage_consume` on `rora_posts` (AFTER INSERT OR UPDATE OF metadata, row). No table, no column, no backfill. |
| Locks | SHARE ROW EXCLUSIVE on `rora_posts` and `verse_resources` while the trigger is created (lock_timeout 5s) |
| Compatibility | inert for R2.2.1 (no stage rows exist; it never writes `stageClaims`); independent of migration 26 |
| Live catalog read before writing it (audit role, ONE READ ONLY tx) | the existing triggers on `rora_posts`/`verse_resources` (names and definitions), the columns it reads, the `verse_resources` CHECK constraints, and `mutate_reader_work_v1`'s live body (= the repo file); no value read |
| Rollback | lock-first; run only after the API rollback (`e5fde932`). Consumed files are untouched. Never-published stages are retired as their owner's Remove does (status `deleted`, removal queued by the existing `queue_deleted_resource_media_v1`; rows of an account pending deletion are left to the purge), because the older API does not know the authority and would list them to the Verse's managers once clear. **That is the one non-preserving effect:** only never-published picks lose their bytes, and their count is reported first. Backup: the daily database backup before the grant (036). Then the trigger and function are dropped. |
| D-066 | no new table. The proof writes every work as `service_role` (no EXECUTE on the function) and the rule works through the definer: the backend's own identity. At the grant: the catalog check (function, owner, definer, config, ACL, trigger type and column list) and one read-only probe that a `service_role` session sees the trigger. |

### 8.4 Tests (both ways, with negative controls) and checks

| Proof | Result |
|---|---|
| `tests/readerWorkFileStages.pgproof.mjs` (new; in CI) | **15/15** on disposable postgres:17 with the real 27 and its rollback:<br>- **negative control first:** before 27, two works claiming one stage both commit and it stays a stage;<br>- **the rule:** consume in the same transaction; visibility mapping; a stage in its first check is consumable and stays held; of two racing works the second is refused (nothing written); a rolled-back first lets the second consume;<br>- **refusals:** another account's, another Verse's, discarded, refused, unreferenced, null or malformed claims, a library row claimed;<br>- **never an ordinary reference:** unclaimed in Reader, Atlas, Discovery Loop or as a cover;<br>- ordinary references and later references to a consumed file pass; edit adds consume, re-saves don't; discard vs publish both orders;<br>- **rollback:** lock-first; it waits for an in-flight write, retires never-published stages, skips a hidden account's, keeps consumed files and drops the rule |
| `tests/readerWorkFileStage.test.mjs` (new) | **24/24** (the real Resource service over in-memory tables): the stage row and upload call; types and refusals before storage; authority; replay, 409 on other bytes; re-queue from the stored bytes; the shared-bytes race; 404 on every generic route for owner/mod/member; library, `pendingMine`, attach/edit/archive/delete refusals; the reserved key; an ordinary Resource after consumption; every status state incl. 503; discard (idempotent, consumed refused, other accounts); the sweep; claims (pending/clean/refused/unavailable/expired/consumed/503); the database refusal mapping; route order (owner authority before multer); the contract's version, routes and migration digests; the CI entry |
| `tests/publicationGateEdits.test.mjs` | **76/76** (+8): create claims a pending stage (stageClaims written, gated as pending, events after); no stages = unchanged; typed refusals write nothing; the database refusal is a definite 409; edit offers only added ids, keeps earlier claims, one RPC write; edit pending is 409 with no write; the RPC refusal is 409; a client-sent `stageClaims` is refused on create and edit |
| **Negative controls** | the new handler tests on `5872dd53`'s sources: **6/8 fail**; the 2 that pass there are unchanged-behaviour controls ("no stages = unchanged" and "a client-sent `stageClaims` is refused", which the existing field lists already refused). The 68 carried tests pass on both. Mutations on this tree: the generic-route gate, the managed authority, the claim ownership check, the edit pending refusal and the shared-bytes guard are each caught (1-2 failures each); on the SQL, removing the account check or the unclaimed-reference check is caught by the proof |
| Whole backend vitest | **3893/3893**, 269 files, with CI's fixture env (`SUPABASE_URL=http://127.0.0.1:9`; `backend-logic/.env` is no longer on rora-Server, so a run without it fails 59 files on "supabaseUrl is required", identically to any other tree) |
| Other gates | ciGate 11/11; syntax ok; Phase 6 39/39 + 51/51 + parity 7/7; Command Panel operations 18/18; freeze combined (android `57bb2008` client) **9813/9813**, server-only 9812/9813 (the accepted `POST_CREATED` fold); secret scan 0 on 14 files |
| Legal | combined tree (android `57bb2008` client): integrity **PASS, 351**, `activationAllowed=false`, `checkLegalRelease` = the 4 inherited issues. Server-only head: exactly `verseNav.jsx` (accepted #283/#1700) **plus `source_missing` for the two new android modules** (the bindings point at android's bytes; same root cause; no client file on the server branch) |
| Carried, not caused here | 10 older node contracts outside CI (Resource R1 core 129/131, private storage, moderation, end-to-end, Reader canonical runtime, Reader participation 11/14, Atlas/Discovery packs, Hybrid Club adapters, channel cleanup) fail **identically on `5872dd53`** (they need a live database or network) |

### 8.5 For android (one client-source)

- Reader composer: create an operationId on pick, persist it with the draft before the request, stage silently, keep `file.resourceId`. Show nothing about staging or checks (#286).
- Publish: `file.resourceId` in `reader.resourceIds`, **no multipart work file, never `stageClaims`**. On any 409/410 above, keep the draft and mark only that file (add it again under a new operationId); never resend blindly.
- Edit: same; on 409 `READER_WORK_FILE_PENDING` keep the edit, read status until `review: clear`, then save again.
- Reload: status first; `absent` → re-stage the same bytes under the same id; `in_flight` → retry the same request; `consumed` → reconcile with `workId`; `discarded`/`expired`/`refused` → add the file again; 503 → ask again later.
- Remove/replace before Publish: DELETE the stage (a replacement gets a new operationId); never DELETE a consumed one.
- Other readers: a work file still in its first check isn't served yet; render nothing for it.
- Bindings: the two staging modules are bound at the `57bb2008` bytes. If your Reader integration changes them, send them in your cumulative binding request with the client-source.

### 8.6 Limits and open points

- **CI on this head: not readable from rora-Server (no token).** Expected on the server-only `-22-r` head: Legal Artifact Integrity and Frontend Lint And Build's Vite legal guard fail on exactly `verseNav.jsx` and the two missing android modules, and the freeze on `POST_CREATED`, all from bindings that point at android's bytes (#283 pattern, extended by these two files). Every other job should be green. The 2.2.2 assembly must be green on every job.
- **Edit with a still-checking file waits** (409 pending). Making it post at once like create would mean changing `mutate_reader_work_v1` (sensitive). It is not done; the coordinator may ask for it.
- Text/Markdown/CSV/JSON files (and PDFs without parts) wait for a person, as today. On create the work now posts at once and the file follows when cleared.
- An owner who never stages again keeps their expired, never-published stages until they remove them or the account is deleted (bytes private, readable by nobody). A scheduled sweep would be a later item.
- `profileMainPosts.pgproof` is still not run here (it needs the Docker proof-template stack).

## 9. Correction (exec `server-mvyj31y0-2im91`): iMac review of `79172fd4` — R1 / PS-FUNC-API-729 and R2 / PS-FUNC-DB-730

- **Input:** iMac #1715 CHANGES-REQUIRED on `79172fd4` (review `imac/server-review-79172fd4.md` @ `51a8aadf`, sha256 `1936336e…`). Delta `79172fd4..<this commit>`; the accepted facets (#1705, #1711 and the #1715 list) carry. Contract `reader-work-file-stage-2026-11-01.2`.

### 9.1 R1 / PS-FUNC-API-729 (P1): a still-checking file now holds its whole work

**The defect:** a Reader create with a claimed file still being checked was approved by the gate (pending Resources never hold), so the work was visible to everyone while its file was unchecked.

**The fix, in two places that agree:**
- **API (`createAestheticPost`):** when a claimed file is pending, the work's gate block is a hold **for its files**: `{hold: true, holdReason: "awaiting_attached_file", reasonCodes: [], awaitingResources}`. It is written in the same insert, so `rora_post_publication_hold_v1` materialises it in that transaction (soft_hidden / pending_review). There is never a visible intermediate parent.
  - The author gets the work as posted (#286; `review.reason` `awaiting_attached_file`, never shown).
  - The hold is enforced in every gate mode.
  - If the gate itself also held the work (text for a person), that hold stays, waits for the person, and names the files too.
  - A create with post media AND a still-checking file is 409 `READER_WORK_FILE_PENDING` (retryable). Otherwise the worker's media release, which knows nothing of the files, could publish the work first. The Reader composer sends no post media, so this is a guard, not a flow change.
- **Database (migration 27 .2):** `reader_work_file_parent_v1` decides such a work from the verdicts of the files it claims and still references: the latest `media_admissions` state, or a clean row.
  - **Any file refused, failed, cancelled or gone:** the work is removed (removed / actioned, reason code `attached_file_refused`, a system `auto_removed` event). The author sees the ordinary removal notice; others get a stripped shell. This applies in any state except already removed.
  - **Every file released, and the hold is still exactly the files hold** (no reason codes, no person, no later edit hold): the work is released (visible / clean, system `cleared` event).
  - **Otherwise** it stays held. Any other hold waits for a person.
  - **It runs** at the end of every work write that carries claims, and after every decided admission of a consumed file (new trigger `reader_work_file_verdict` on `media_admissions`).
  - **Ordering:** the post trigger is renamed `rora_posts_reader_work_files`, so it fires after `rora_posts_publication_hold` and the hold row exists when the files decide it.
  - **Races:** both paths lock the stage row first and the post's state row second, so a verdict racing a Publish is always applied.
  - **Failure:** deciding the work never fails the write or the verdict. An error leaves it held (fail closed) and raises a WARNING.

### 9.2 R2 / PS-FUNC-DB-730 (P2): the rollback preserves every never-published pick

- **New order:** 27's rollback runs **before** the API rollback (27 rollback, then API `e5fde932`, then 26's rollback).
  1. It **closes staging:** a trigger refuses any new `reader.work_file` row, or a move back into a Verse.
  2. It **fences** every never-published stage, whatever its status: `verse_id` becomes negative and `metadata.stageFence` records the Verse.
     - **Nothing else changes:** status, bytes, storage stage, admission and media reference are untouched, and nothing is queued for removal. No backup is needed.
     - **Out of reach:** every API read is Verse-scoped, and the public byte authority joins `verses`. So no route of any API version, no list, resolver or byte path can reach a fenced stage, and the older API can't show it to managers.
     - **Exceptions:** an account pending deletion is skipped; the lifecycle filter already hides it and its purge erases it.
  3. It decides each work still held for its files once more: released when all cleared, removed when one was refused. One still waiting stays held for a person.
  4. It drops the consumption and verdict rules. The closing guard stays.
- **Re-applying 27** reopens staging and puts every fenced stage back in its Verse (section 3 of the migration); a restored pick publishes normally.

### 9.3 Migration 27 (.2) for the 2.2.2 grant (replaces §8.3's rows)

| | |
|---|---|
| File | `PLATFORM_SWEEP_2026-11-01_27_reader_work_file_stages.sql`, sha256 `7b6b1b1980aceed981b651bbcfce0dfb10f4dac5ea6e39af9927b3778b4ef18a` |
| Rollback | `…_27_reader_work_file_stages.rollback.sql`, sha256 `03a2b7bb04c01080f860a2b621f3881337910744234d64978f73c520bea951a5`. **Run BEFORE the API rollback.** Data-preserving (fence, no deletion) |
| Objects | functions `reader_work_file_stage_consume_v1()`, `reader_work_file_parent_v1(bigint)`, `reader_work_file_settle_v1(bigint)`, `reader_work_file_verdict_v1()` (all SECURITY DEFINER, `search_path=pg_catalog, public`, EXECUTE revoked from PUBLIC/anon/authenticated/service_role); triggers `rora_posts_reader_work_files` (AFTER INSERT OR UPDATE OF metadata on `rora_posts`) and `reader_work_file_verdict` (AFTER INSERT OR UPDATE OF state on `media_admissions`). No table, no column, no backfill |
| Locks | SHARE ROW EXCLUSIVE on `rora_posts`, `verse_resources`, `media_admissions` (lock_timeout 5s) |
| Sensitivity | SENSITIVE (triggers on a post write path and on the admission ledger that update `verse_resources` and `moderation_subject_state` through definer functions); pre-approved #289; before the API |
| Grant checks | the catalog check (4 functions: definer, config, ACL; 2 triggers: type, column list, enabled; trigger order on `rora_posts`), then the D-066 read: a `service_role` session sees both triggers and has no EXECUTE |
| Inert for R2.2.1 | yes (no stage rows; the older API writes neither `stageClaims` nor the files hold) |

### 9.4 Tests (both ways) and checks

| Proof | Result |
|---|---|
| `tests/readerWorkFileStages.pgproof.mjs` (in CI) | **28/28** on disposable postgres:17. It uses the real 27 and its rollback, the real `rora_post_publication_hold_v1` (= live) and the live `media_safety_release_guard_v1`; writes and verdicts run as `service_role` with no privilege on the moderation tables. 13 carried consumption steps, plus:<br>- **729:** automated pending (held, then cleared with a `cleared` event); human pending; all clear (no hold); one refused among three (released + refused + released; and failed / cancelled); a verdict before the write (released and refused); both race orders; other holds never released by files (the gate's own, a later edit hold, a person's action), and a refused file still removes; an edit dropping the file releases; fail closed with a WARNING (audit insert forced to fail: the verdict commits, the work stays held); unrelated verdicts;<br>- **730:** fence preserves (row, status, bytes key and admission unchanged, nothing queued; a hidden account skipped; consumed untouched; held works settled; rules dropped); closed (insert and move-back refused; the fenced file's own check still completes); re-apply restores and a restored pick publishes;<br>- the rollback lock comes first; a double apply refuses |
| `tests/publicationGateEdits.test.mjs` | **79/79** (+3, 1 changed): the files hold on create (block and `review`); a clean file writes none; the gate's own hold stays and names the files; enforced in observe mode; post media + pending is 409 with nothing written |
| `tests/readerWorkFileParentRead.test.mjs` (new) | **4/4**: the real `filterContentList` / `filterSingleItem` over the exact held / released / removed states. Held: another reader gets nothing, the author gets the body. Released: full to all. Removed: the author gets a removal notice without the body, another reader a stripped shell. Plus the no-state control (the reviewer's case reads full) |
| Negative controls | the new proof on `79172fd4`'s migration: **14/28 fail** (every 729 and 730 behaviour step; the 2 passing 729 steps are unchanged-path controls). SQL mutations caught: verdict without the row lock (both races), no edit-hold condition, post trigger before the hold trigger. The changed handler tests on `79172fd4`'s sources: **4/4 fail** |
| The iMac's probe | EXACT: `hold` now `true` (was `null`), but its empty state map still reads `full`. It doesn't model the insert trigger. ADAPTED (+1 marked line, the trigger's state): `recipientRows: 0`; clean control 1 (`evidence/r22-reader-stage-729-730/`) |
| Whole backend vitest | **3900/3900**, 270 files (CI env) |
| Other gates | ciGate 11/11; syntax ok; Phase 6 39/39 + 51/51 + parity 7/7; operations 18/18; freeze combined (android `57bb2008`) 9813/9813; legal combined PASS **351**, 4 inherited, `activationAllowed=false`; bindings refreshed for exactly `verseService.js` `c8f69787…` and `verseResourceService.js` `2eab5e63…`. Server-only head: `verseNav.jsx` + the two new modules (accepted pattern) |

### 9.5 For android

- No new field. A Publish with a still-checking file now returns `review {status: in_review, reason: awaiting_attached_file}`; render the work as posted, like every own held post (#286).
- Other readers get nothing until its files clear. A later removal arrives as the ordinary removal notice.
- Never send post media together with a still-checking work file. If it happens: 409 `READER_WORK_FILE_PENDING`; publish again when status reads clear.
- While rolled back, the stage routes return a retryable error (2.2.2 API) or don't exist (older API), and a fenced stage reads as not found: keep the local file and add it again later.

### 9.6 Limits

- ~~A person may still release a work held for its files from the moderation queue before its file clears.~~ Closed in §11: a release guard now refuses that.
- If deciding the work fails in a rare race (deadlock or serialization), the work stays held until the next verdict or edit, or a person. That is fail closed.
- CI on this head isn't readable here. The expected server-only failures are the accepted pattern.

## 10. Binding fold (exec `server-mvyjdqtc-7ux4h`, android #1717): bindings only, on top of §9

- **Input:** android #1717, checkpoint `02be939b`, cumulative `legal-binding-request.json` (sha256 `c3e1f7c4…`; base `9b6e919c`, merged server `79172fd4`). Coordinator: fold it ON TOP of the 729/730 corrections; bindings only.
- **Verified against the blobs at `02be939b`:** 17 of 18 entries already equal (current = required = blob = our binding).
- **Changed:**
  - **Refreshed:** `rora-frontend/src/platform/composerStages.js` `9d453f5f…` → **`9692dd8c…`** (the client now consumes composer-stage .2).
  - **Added:** `rora-frontend/src/blocks/features/reader/readerWorkFileStage.js` **`13fbec63…`** (the Reader client's private work-file stage, the client half of `reader-work-file-stage`). It's bound for the same reason as the composer staging modules: it is the upload path the served privacy text describes (every file checked before it is stored).
- **Count: 352** (351 + the new Reader module). `activationAllowed=false`. Nothing else changed: no product, test, contract or migration file.
- **Checks:**
  - **Combined tree** (this head + android `02be939b`'s `rora-frontend`): integrity **PASS 352**; `checkLegalRelease` = the 4 inherited issues; freeze 9813/9813.
  - **Server-only head:** `verseNav.jsx` (accepted) plus `source_missing` for exactly android's three staging modules. Same root cause as #283; no client file on the server branch.
  - Whole backend vitest 3900/3900 (CI env); secret scan 0.
- **For android:** your next build on this head passes the legal guard with the `02be939b` bytes. Android `02be939b` was built against `79172fd4`; also incorporate §9 (contract `reader-work-file-stage-2026-11-01.2`; no new field: a Publish with a still-checking file answers `review.reason` `awaiting_attached_file`, render as posted). If that changes a bound file again, send it in the cumulative request with the client-source.

## 11. Correction (exec `server-mvykkckt-tzeka`): the rest of R1 / PS-FUNC-API-729 (iMac #1723 on `e9bbc8a4`, #1725 on `3a0ffaad`)

- **The finding:** the database decided a held Reader work from its files' verdicts, but nothing stopped any other path from releasing it first. The iMac showed that the moderator's ordinary reviewed Clear (`decide_reviewed_post_v1`, its no-post-admission branch) makes the work visible while its file is still `checking`. The existing release guard checks only the post's own admissions, not the files it claims. §9.6 recorded this as a limit; it conflicts with #286.
- **The fix (database, every path at once):** migration 27 now also installs `reader_work_file_release_guard` (BEFORE UPDATE on `moderation_subject_state`, function `reader_work_file_release_guard_v1` with helper `reader_work_file_waiting_v1`).
  - **The rule:** it refuses ANY write that makes a post readable by other people (`visible` and not `pending_review`, the read filter's rule) while a work file the post claims and still references hasn't cleared (latest admission `released`, or a clean row).
  - **Paths covered:** the reviewed Clear, Restore and Overturn, the portal's guarded decisions, the worker's media release and appeals. The rule's own release only runs when every file cleared, so it passes.
  - **The refusal:** SQLSTATE `RMS01` (the existing admission guard's code), message `reader_work_file_release_required`. Every caller already turns `RMS01` into a typed 409. The reviewed path maps it to 409 `reader_work_file_release_required`, with copy telling the moderator to decide the file first (`reviewedPostService.js`; not a bound file).
  - **Unchanged:** a person's authority once the files have cleared, and a refused file still removes the work.
  - **Serialisation:** the guard runs while the write holds the post's state row; a verdict decides the parent only after taking the same row; and a release is final. It takes no further lock, so it can't deadlock with a verdict.
  - **Rollback:** the rollback KEEPS the guard (together with the closing guard), so a work published under 2.2.2 is never made readable before its files cleared, even on the older API. Re-applying 27 replaces it.
- **Not guarded:** deleting a state row. No code path deletes post state rows, and guarding DELETE could block an account-deletion purge.

| Proof | Result |
|---|---|
| `tests/readerWorkFileStages.pgproof.mjs` (in CI) | **32/32** (+4) on disposable postgres:17. The real `decide_reviewed_post_v1` and `post_review_version_v1` (= live) run as `service_role`, with the iMac's fixture for its branches:<br>- **Clear refused** while a file is `checking` or `awaiting_review`: RMS01, no state change, no audit row;<br>- **allowed** once the file cleared, and a refused file still removes the work;<br>- **direct writes** (visible/clean, flagged, actioned) and the restore of a removed work are refused; visible + pending_review and ordinary posts are unaffected;<br>- **a verdict racing a Clear** serialises: readable only after the file cleared;<br>- the guard is in the catalog pin, survives the rollback (still refuses) and is recreated on re-apply |
| Negative controls | the proof on `3a0ffaad`'s migration: **6/32 fail** (catalog pin, reviewed Clear reproduces #1723, person's Clear, other paths, the 2 guard-kept 730 checks; the race step is a control). Mutations: letting a removed work be restored (1 step fails); counting a file as cleared by its row only (5 steps fail: the verdict's own release would be refused) |
| vitest | `readerWorkFileStage` 26/26 (+2: the reviewed path's 409 and copy; RMS01 → the generic 409); whole backend **3902/3902**, 270 files (CI env) |
| Other | ciGate 11/11; syntax ok; no bound file changed (352, `activationAllowed=false`; combined PASS carries from §10); secret scan 0 |

- **Migration 27 for the grant:** sha256 `73112ee452d45d2104e2301d12e4e839999155d5b2c91df67226a7d8496ecb21`, rollback `ebfd23aea116d6327e2149a535e05f08e5925913bc23b3a5b743db21e0632023`.
  - **Objects:** 6 functions, plus triggers `rora_posts_reader_work_files`, `reader_work_file_verdict` and `reader_work_file_release_guard`.
  - **Locks:** SHARE ROW EXCLUSIVE on `rora_posts`, `verse_resources`, `media_admissions` and `moderation_subject_state`.
  - **Grant catalog check:** add the guard (BEFORE UPDATE, row, every column, enabled) and its two functions (definer, config, no API EXECUTE).
  - **Order unchanged:** 27's rollback BEFORE any API rollback.
- **Contract:** `reader-work-file-stage-2026-11-01.2` gains a `moderation` paragraph and updated digests. There's no version change, because nothing changes for the client.
- **For android:** nothing.

## 12. Binding fold (exec `server-mvylkymk-6md3d`, android #1733 = the reissued #1727): bindings only, on top of §11

- **Base:** `6923ae85` (the 729 release guard; iMac **REVIEW-PASS #1731**).
- **Input:** android checkpoint `145ef353`'s cumulative `legal-binding-request.json` (sha256 `2339a4e0…`, unchanged since #1727; merged server `3a0ffaad`).
- **The interrupted turn:** it applied exactly this one change locally and pushed nothing. This turn re-verified it and committed it.
- **The change:** `rora-frontend/src/blocks/features/reader/readerWorkFileStage.js` `13fbec63…` → **`66f2bbae…`**, because the client now uses `reader-work-file-stage .2`.
  - Verified: the new hash equals the blob at `145ef353`.
  - **19/19** request entries now equal the blob and our binding.
  - Nothing else changed: 352 bindings, `activationAllowed=false`, contract `.2` unchanged, no product, test or migration file.
- **Checks:**
  - **Combined tree** (this head + android `145ef353`'s `rora-frontend`): integrity **PASS 352**; `checkLegalRelease` = the 4 inherited issues; freeze 9813/9813; `tests/legalArtifactGuard.test.mjs` (a node:test file, outside vitest) **2/2** under `node --test`.
  - **Server-only head:** `verseNav.jsx` (accepted) plus `source_missing` for android's 3 staging modules (#283 pattern).
- **For android:** your next ordinary build on this head passes the legal guard with the `145ef353` bytes. Publish the one final cumulative client-source.

## 13. Binding fold (exec `server-mvynabnw-o2nk1`, android #1745, PS-FUNC-WEB-068): bindings only, on top of §12

- **Base:** `700de4fb` (iMac **REVIEW-PASS #1738**; android's client-source `7dfa382b` was built on it, client-contract #1742 found PS-FUNC-WEB-068, iPhone parity #1744 passed).
- **Input:** android #1745, checkpoint `b5fa62d1` (`android/platform-sweep`), the 068 fix in the shared composer staging modules.
  - `legal-binding-request.json` sha256 `3b31aba4db59e811df36c60000d239ae7b1787f9e7bd9cff34402c53a2111a33`, `ps068-stage-recovery.md` `4e097ebd…`, `evidence/ps068/checks.json` `ccfaa680…`: all three equal the supplied hashes.
  - Request: base `9b6e919c`, merged server `700de4fb`, 20 entries, `boundFilesFinal: true`, `activationAllowed: false`.
- **Verified against the blobs at `b5fa62d1`:** 18 of 20 entries already equal (required = blob = our binding). The 2 that differ are exactly the two the coordinator named.
- **Changed (bindings only):**

| Bound file | Was | Now (= blob at `b5fa62d1`) |
|---|---|---|
| `rora-frontend/src/platform/composerStages.js` | `9692dd8c…` | **`92d7955bc1c75756acb422ada8b850df131cac6c0ffbbaa563aa10523ef6617b`** |
| `rora-frontend/src/platform/useComposerStages.js` | `53a04334…` | **`cc16f8cd1bf9853706441ab555261250123a0f17ebb67a27aa84504466545085`** |

- **Count: 352**, unchanged: two hashes replaced, nothing added or removed. `activationAllowed=false`. No product, API, test, contract or migration byte changed (`git diff 700de4fb..` = `shared/legal/release.json` 2 lines plus this report and the context file). Contracts unchanged: android states that no wire contract changed (068 reads the existing composer-stage `.2` status per original operation, slot and source).
- **Checks:**

| Check | Tree | Result |
|---|---|---|
| Legal integrity (`assertLegalArtifactIntegrity({verifySources:true})`, the CI Legal Artifact Integrity step) | combined: this head + android `b5fa62d1`'s `rora-frontend` | **PASS**, `{"bound":352,"activationAllowed":false}` |
| `scripts/checkLegalRelease.mjs` | combined | the 4 inherited issues only (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`): the legal release is correctly not active before the activation grant |
| Command Panel phase 2 (isolation, operations, freeze) | combined | operations **18/18**, freeze **9813/9813** |
| `tests/legalArtifactGuard.test.mjs` (node:test) | combined | **2/2** |
| `tests/riskPolicyRelease.test.mjs` (vitest) | combined and server-only | 1/1 each |
| Legal integrity | server-only head | `source_mismatch` `verseNav.jsx` (accepted) plus `source_missing` for android's 3 staging modules (`composerStages.js`, `useComposerStages.js`, `readerWorkFileStage.js`): the #283 pattern, unchanged; no client file on the server branch |

- **Not rerun:** the whole backend vitest (no backend byte changed; §11's 3902/3902 carries) and the pgproofs (no SQL changed; migrations 26 `5a23d17e…`/rollback `688677d8…` and 27 `73112ee4…`/rollback `ebfd23ae…` are byte-identical to §11).
- **For android:** your next guarded ordinary build on this head passes the legal guard with the `b5fa62d1` bytes. Publish the delta client-source from `7dfa382b` for the 068-only re-review (server client-contract; iMac parity).
- **For the iMac:** review `700de4fb..head`: bindings only (the two lines above).
