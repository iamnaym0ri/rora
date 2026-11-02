# Release 2.2.3, server half: server-source (server-fix-release)

- **Task:** `server-fix-release`, exec `server-mvyw2q0i-htwhd`, PLATFORM-SWEEP r3, 2 Nov 2026. Input: my release-findings #1766 on R2.2.2 `a69e9868` (`release-receipt-2-2-2.md`). Coordinator approval: the server half of 2.2.3 as ONE server-source, a delta from R2.2.2.
- **Base:** `server/platform-sweep-22` fast-forwarded to the R2.2.2 head `c0ec4b4a` (R2.2.2 `a69e9868` plus the grant receipt, docs only). The 2.2.2 line was built the same way, on the live R. **Delta from `a69e9868`:** everything below; no client (`rora-frontend`) or iOS byte changes.
- **Nothing was applied or deployed.** No production write, variable, deploy or user email. Production reads were catalog-only and counts-only, as the audit role (`evidence/release-2-2-3/`).

## 1. PS-FUNC-IOS-732 (P1): migration 28, predefined-Verse room media

**Cause (#1766 §3.1):** `authorize_owned_media_v4`'s room branch joined the channel on the sender persona's raw `verse_id` (`c.verse_id=a.verse_id`). A predefined-Verse seat has `verse_id` NULL, so every room image in Verses 1-4 was refused to everyone, the sender included, whatever the upload path or client.

**Sibling audit** (`evidence/release-2-2-3/sibling-audit.mjs`, live catalog, names and counts only):

| Live function | Raw persona `verse_id` comparison | Disposition |
|---|---|---|
| `authorize_owned_media_v4` | the room join (1) and the legacy channel-key branch's **viewer** clause (2: `m.verse_id=a.verse_id`, `a.verse_id=r.verse_id`); a 4th hit is a false positive (`x.verse_id=s.verse_id`, engagement settings) | **patched by 28** |
| `authorize_owned_media_v2`, `_v3` | same text | no caller (`authorize_owned_media` calls v4 only; 0 callers in the catalog and in code): left as is |
| `lifecycle_hidden_existing_subjects` | joins `verses` on the sender's `verse_id` only to hide content of an archived Verse | not a refusal (NULL = "not hidden by Verse status"; predefined Verses are never archived): unchanged |
| `media_resolve_verse_v1` | the resolver itself | unchanged |

**Migration 28** (`PLATFORM_SWEEP_2026-11-02_28_room_media_seat_binding.sql`, sha256 `83414ca8…`; rollback `a90c92ec…`):
- **Guard:** guarded live-md5 patch: the v4 md5 must be `1592aaed…` (= 19 on the 31 Oct capture) and each of 3 anchors must occur exactly once.
- **Patch:**
  - the room join binds `c.verse_id = coalesce(a.verse_id, media_resolve_verse_v1(a.versetype, a.id, a.user_id))`;
  - the legacy branch's viewer must hold an active membership in the **message's** Verse, with a persona that resolves to it.
- **For any persona with a `verse_id` every predicate is unchanged.** The viewer rule is not widened: it is the API's room read (active `verse_memberships`, channel read policy, private-room membership, channel grants). Every earlier guard, including the migration 19 owner view, is unchanged.
- **Data:** function only; no lock on a table, no row change. Patched md5 **`24efe4de…`**.
- **Rollback:** restores `1592aaed` exactly, and refuses on drift.

**Proof:** `tests/roomMediaSeatBinding.pgproof.mjs` (new, in CI): **10/10** on disposable postgres:17, on the exact live v4.
- **S1, before:** the defect, both ways.
- **S2:** a drift refusal, then apply once and a no-op re-run.
- **S3:** the predefined room serves the sender, member and mod. It refuses an anonymous viewer, a seat with no membership, a left member, a blocked member and a member of another Verse, and refuses a foreign-Verse, deactivated or untyped sender.
- **S4:** the mod channel serves only the mod and a granted member; the private room serves only room members.
- **S5:** removed, held (sender only), fenced, erased, copyright-restricted and contained content stay refused.
- **S6:** the legacy key needs chat membership AND Verse membership.
- **S7:** **78 custom-Verse (object, viewer) answers are identical before and after.**
- **S8:** SECURITY DEFINER, EXECUTE for service_role only. **D-066:** `service_role` calls `authorize_owned_media`.
- **S9:** the rollback restores the md5; a second rollback is a no-op; re-apply works.

**Live proof (2.2.3 install):** one benign room image renders from the server URL on both phones.

## 2. PS-FUNC-API-070 (P2): migration 29, resource deletion completes

**Cause found (live catalog, `evidence/release-2-2-3/resource-catalog.mjs`):**
- `verse_resources_content_chk` (June 2026) requires every file, image or pdf row to keep a non-empty `storage_object_key`, every link row a `url`, and every text row a description or `metadata.body`, **whatever its status**.
- `completeResourceMediaRemoval`'s final scrub (26 Aug) nulls exactly those. So the scrub fails with 23514 on every attempt, and **no resource deletion has ever completed**: the three on R2.2.2 are the first to reach the step.
- The bytes step comes first and succeeds:
  - a deleted row's reference is inactive (`media_reference_row_v1`), so `begin_media_storage_removal_v1` answers `removing`;
  - no "Storage deletion remains pending" line was logged;
  - 5 attempts reached the purge checkpoint.

**Do the 3 open removals' bytes remain?**
- **Not countable under the audit role.** `media_storage_fences.state` is free text, not on the countable list, and the storage schema isn't granted. `owned_media_objects` doesn't track resource objects: since the grant, 9 objects were marked deleted and 9 object cleanups completed, and none of them is a resource.
- **The fences of the open resources are touched on every retry:** 4 fence rows were updated since 06:00Z, so the removal gate runs each time.
- **From source and logs:** removed. Every attempt passes the byte step and fails only at the scrub.
- **The grant session confirms it with one privileged read-only count:** for the 3 open steps' keys, the storage objects present (expect 0) and their fence states (expect `removed`). It is in §6.

**How the grant completes them:** migration 29 alone does it. The scheduler's next claim of each step repeats the idempotent byte step; the checkpoint is already reached, there are no links, and the scrub now passes. Then `finish_media_removal_v1` records completion. No manual write, under the R2.2.2 API or later.

**Migration 29** (`PLATFORM_SWEEP_2026-11-02_29_resource_deletion_completes.sql`, sha256 `6c0e95a3…`; rollback `7361df0e…`):
1. **The CHECK swap.** `verse_resources_content_chk` becomes `<live expression> OR (status = 'deleted')`: the live rule for every live row, and a content-free deleted row is allowed.
   - Guard: the live def md5 must be `e3cc54e4…`; a NOT VALID restore is accepted. Validated in the same step.
   - Lock: ACCESS EXCLUSIVE on `verse_resources` briefly (lock_timeout 5s).
2. **The settle trigger** (069 extension, §3): `settle_deleted_resource_admission_v1`.
3. **The backfill (SENSITIVE, listed separately):** settles the already-deleted operational holds. Expected live: exactly 1.

**Rollback:** lock first; drop the trigger and function; restore the live CHECK, VALIDATED when no row violates it and otherwise NOT VALID, so scrubbed rows are kept. Cancelled admissions stay cancelled.

**Code (no wire change):**
- `verseArch/resources/resourceCleanupPatch.js` (new) is the one scrub patch and its step codes.
- `completeResourceMediaRemoval` names each failing step: `resource_state_invalid`, `resource_bytes_remain`, `resource_links_remain` or `resource_row_scrub_failed`, plus a SQLSTATE only.
- `runMediaRemovalTask` logs `{kind, code, step, pgCode}`: codes only, never a message or value.

**Proofs:**
- `tests/resourceDeletionCompletes.pgproof.mjs` (new, in CI): **9/9**. It runs the live CHECK shapes and the LIVE `media_admissions` write guard (captured read-only, `tests/fixtures/mediaAdmissionWriteGuardLive-2026-11-02.sql`, md5 `48e02fa4…`), and **the API's own scrub patch**:
  - **C1:** 070 reproduced: 23514 for file, image, pdf, link and text;
  - **C2:** a drift refusal changes nothing; apply once; no-op re-run;
  - **C3:** the scrub passes for every deleted type, while active and archived rows still refuse to be content-free;
  - **C4 to C8:** the settle matrix, the guard, the backfill, D-066 and the rollback, below.
- `tests/resourceDeletionCompletes.test.mjs` (new): **8/8**. The live failure is reproduced as the logged step (`resource_row_scrub_failed`, `23514`, no message), the scrub completes, a re-run is safe, and each step code is right. It also pins both pgproofs in CI.

## 3. PS-FUNC-ADMIN-069 (P3) and its extension

**The stage:**
- `holdStageOf` (`publicationGate.js`) treats a pure files hold (`awaiting_attached_file`, no reason codes, no gate error) as `automated`. So the owner and moderator views show it as checking (`readFilter` → admission `checking`).
- New constant `FILE_CHECK_HOLD_REASONS`. `AUTOMATED_HOLD_REASONS` (the worker's SQL auto-release mirror) is unchanged: the worker never releases a files hold; 27's rule does.
- The portal (`rora-admin-portal/src/lib/mediaSafety.js` `admissionStageOf`) agrees (`checking`), and `QueueScreen.jsx` labels the reason "Waiting for its attached file check". The panel then says "the automated check has not answered yet".
- **The portal build is rebuilt from reviewed source** (`check_go admin-portal-build`: GO): `backend-logic/priv-portal-dist` `index-BLFM0ZT-.js` → **`index-DYLFmCtH.js`**. A rebuild of R2.2.2's own portal source reproduces `index-BLFM0ZT-.js` exactly, so the new bundle differs only by these two source changes. `privPortalMount` 10/10.
- Proofs: `modMediaSafetyPublicationGate.contract` 11/11 (+4 cases, and "never a worker reason"); `resourceDeletionCompletes.test` (the server and portal stages).

**The extension, corrected attribution:**
- The one live stale admission (`awaiting_review` / `screening_unavailable`) was admitted **04:51:56–04:52:03Z** (`evidence/release-2-2-3/stale-admission.mjs`). That is **grant smoke S5's Reader stage**, staged at 04:51:56.9Z and discarded at 04:52:02.1Z. It is **not S6's work 3499**, as #1760 and #1766 said: S6's work was released by 27's rule and left no open admission.
- **Cause:** the discard removed the file before the check could screen it, and nothing settles a deleted resource's admission. For messages, the release function cancels a missing subject.
- **Fix:** migration 29's trigger. When a resource becomes `deleted`, its admission is cancelled and its pending jobs are skipped, provided it is still `checking`, or `awaiting_review` only for an operational reason (`screening_unavailable`, `required_capability_unavailable`, `coverage_incomplete`, `unsupported_media_class`, `external_media_unverified`) with no person's decision, and it is not child-safety restricted.
- **Untouched:** classifier holds (e.g. `adult_policy_violation`), a person's hold, refusals and restricted checks. It writes as the database's `release` writer.
- **The backfill settles the one live row.** Proof C4 to C6: every case both ways, the writer restored, the live guard still refusing direct writes (RMS02), and the backfill exact.

## 4. R222-A1 / R222-A2 (android's #286 author-at-once): the server cross-check

**Answer for android: no server read refuses or omits the author's new held post, except the ranked feed, which was never an author path.**

| Author read | Result | Evidence |
|---|---|---|
| The create response | the full post (content, media, projected URL) | `createAestheticPost` and `projectVersePostForResponse` (source) |
| Post Focus | content for the author (read filter owner view) | carried (#286, cs6-send .5) |
| The persona profile list (`GET /verses/users/subacc/:id/posts`, the Aesthetic profile) | returns every own post with `media` and `mediaUrl` projected | `getSubAccountPosts` → `listSubAccountPosts` + `projectVersePostForResponse` (source); live: Android's own card for 3501 appeared at 05:44:14 |
| Media bytes during the automated hold | served to the author (G1 owner view) | `cs6OwnerHeldMedia.pgproof` G6, re-run **10/10** on this tree. Live: **no 404 near 05:44:14Z**, so A2's viewer made no failing byte request (#1766 §3.3) |
| **The ranked Verse feed** (`GET /verses/feed`) | **not an author path** | a candidate and ranking feed ("the bounded candidate path IS the feed"): a new post isn't a candidate until its feature row exists (live: 3501's embedding repair was queued 100 s after create) |

- **Contract `cs6-send-2026-11-02.6`:** `posts.authorFeedback.authorRead` is corrected (the .5 text named the feed). The author's new post comes from the create response, which the client inserts into the author's own feed state until the ranked feed returns it or it is refused or removed. Wire unchanged.
- **For android:**
  - **A1:** insert the create response's post into the author's feed state.
  - **A2:** the profile viewer must render from the item's `media`/`mediaUrl`. The server returns it; no byte request was refused.

## 5. Docs: the 2.2.2 receipt residue amendment

`evidence/release-2-2-2-application.md` gains an Amendment section: 2 Reader stages, 2 Reader resource rows, 4 orphan subject-state rows, S5's stale admission (settled by 29's backfill), and the 2 (+1 Android) open removal steps (completed by 29). It also carries the S5/S6 correction.

## 6. Release-proposal inputs (for the 2.2.3 assembly; nothing applied here)

**Migrations (both SENSITIVE, pre-approved class A3), in this order before or with the API:**
- **28**, `83414ca8…`:
  - prereq read: v4 md5 = `1592aaed`;
  - verify: v4 md5 = `24efe4de`, marker ×3, EXECUTE service_role only;
  - D-066: a benign room image from the phones.
- **29**, `6c0e95a3…`:
  - prereq reads (read-only, counts only): the constraint md5 = `e3cc54e4`; `media_removal_steps` open = 3; deleted resources' operational `awaiting_review` admissions = 1; the 3 open keys' storage objects present (expect 0) and their fence states;
  - verify: the new constraint def; the trigger and function (SECURITY DEFINER, no API EXECUTE); the NOTICE backfill count = 1; open removal steps 0 after the scheduler's next runs;
  - D-066: the API's own scheduler completes them.
- **Rollbacks:** 28 `a90c92ec…` and 29 `7361df0e…` are independent of the API. They come after an API rollback, or alone.

**Other units:**
- **API:** guarded SHA deploy of the 2.2.3 R. Backend bytes change, including `priv-portal-dist`.
- **Web:** only if android's 2.2.3 client-source changes the web tree.
- **Phones:** android's client-source (733, R222-A1/A2, P3s) → both rebuild.
- **No variable, worker or dependency change.**

## 7. New finding (delta 1): PS-SEC-API-071, fixed in delta 2 (§9, directive #292)

- **PS-SEC-API-071 (P1, privacy; proof label: source).** `GET /verses/users/subacc/:subAccId/posts` (`getSubAccountPosts`, the Aesthetic profile grid and the user overlay) returns `listSubAccountPosts` (`verseModel.js:3220`), which selects **every** post of the persona with **no visibility, moderation or lifecycle filter**. The only gate is the account-private check.
  - **Effect:** another viewer of the profile receives the persona's **Only-me** posts, **held** posts (before their checks clear) and **moderation-removed** posts, with their text (`caption` = `text_content`) and media references. The bytes stay refused to them by the byte authority.
  - This contradicts Only-me and #286 ("everyone else sees nothing until it clears"). It is pre-existing (Feb 2026).
- **Proposed fix (small, server only):**
  - for a viewer who isn't the persona's owner, apply the post read filter: visibility (public, or `verse_only`/`followers` with membership; never `private`), moderation (only `visible`) and lifecycle;
  - the owner keeps every own post (the owner view);
  - prove it on fixtures both ways.
- **Recommendation:** add it to 2.2.3 before assembly.

## 8. Checks on this tree

| Check | Result |
|---|---|
| whole backend vitest (placeholder env) | **271 files, 3910/3910** (assembly 3902 + 8 new) |
| CI pgproofs (the workflow's list, now 19) | **19/19 pass** (new: `roomMediaSeatBinding` 10/10, `resourceDeletionCompletes` 9/9); also `cs6OwnerHeldMedia` 10/10 |
| `infra/release/ciGate.test.mjs` | 11/11 |
| command-panel freeze / operations | 9813/9813 / 18/18 |
| `modMediaSafetyPublicationGate.contract` | 11/11 |
| legal | bindings refreshed for exactly the 2 changed bound files (`mediaInvalidation.js` → `ee965797…`, `verseResourceService.js` → `dd23c557…`); `assertLegalArtifactIntegrity` **352**, `activationAllowed=false`; `checkLegalRelease`: only the 4 inherited issues |
| portal | rebuilt (GO); mount 10/10 |
| CI on the exact head | **not readable here.** The heavy jobs run on `-22-r`, and `rel.mjs ci` gates the grant at P0 |

**MAIN UI TOUCHED: none** (server, portal and docs only).

## 9. Delta 2: the #1771 fold, PS-SEC-API-071 and the held-post reads (server-contract-request)

- **Task:** `server-contract-request`, exec `server-mvyxipa1-v3xhy` (retry a2 after the interrupted a1 pushed nothing), input android #1775 (= #1771, client `588531a3`). Coordinator note: ONE ff server-source on `server/platform-sweep-22` from `73bce26d` (iMac PASS #1772): (1) the fold, (2) PS-SEC-API-071 with its sibling audit, (3) the held-post read fixtures android needs.
- **Start state:** worktree clean at `73bce26d`, both branches at `73bce26d`, no partial local work, the SSH agent holds the key.
- **No client byte on the server branch, no SQL, no migration, no production write, deploy, variable or user email.** Production reads: catalog only, as the audit role (§9.6).

### 9.1 The fold (android `588531a3`, request sha `4a88e013…`)

- **Four changed bindings**, each equal to its blob at `588531a3`: `verseNav.jsx` `95a9ed3e` → `8aed18b7`, `AestheticPhonePostFocus.jsx` `082cdc32` → `048b5edc`, `composerStages.js` `92d7955b` → `250ff885`, `useComposerStages.js` `cc16f8cd` → `cd4e1817`.
- **Four new bindings** (android's `newFiles`, blob-verified): `platform/ComposerRecoveryExit.jsx` `ec78fc89…`, `platform/emptyMessageDraft.js` `e5bb5317…`, `verses/authoredPosts.js` `44085f10…`, `verses/useAuthoredPosts.js` `80fb479a…`.
- The other 16 request entries already equal our bindings. The three CRLF working-tree differences android names are NOT rebound (Git blobs used).
- **Freeze:** `tests/commandPanelFreeze/frozen/intent-surface.json` POST_CREATED `bodyHash` `db683bd781e7c9ad` → `14969fcfa376221a`, nothing else.
- **Server bindings refreshed** for exactly the two bound files this delta changes: `verseService.js` → `c85fb4c5…`, `verseModel.js` → `51d2ac45…`. **356 bindings**, `activationAllowed=false`.

### 9.2 PS-SEC-API-071 (P1): the reader rule

**One rule, `verseArch/services/postReaderAccess.js` (new):** for a post list another person can open, the post's author keeps every own post; anyone else gets a post only when
- its moderation state is visible and not waiting for a decision (removed, quarantined, soft_hidden and pending_review are withheld: the read filter's normal-viewer rule and the byte authority's);
- its visibility admits them: on a self-Verse the central membership rule (`filterSelfVersePostsByVisibility`: public; members/followers for active members; owner_only/private for the author and the Verse owner; a Reader soft-archive hidden), on the predefined path only public or NULL (exactly `verse_post_detail_v1`'s predicate);
- the post still exists.
Lifecycle, blocks and account privacy stay with `filterPostsByPrivateAccess`; the age rule with `applyContentAccess`. **Fails closed:** an unreadable moderation state or post row throws, so the route answers an error, never an unfiltered list.

**`GET /verses/users/subacc/:id/posts`, another viewer:** the access keys of the persona's whole list (newest first, id tie-break; at most 5,000) pass the rule, then lifecycle/contact/privacy, BEFORE the page is cut. The page, its offset and the first page's `total` therefore count readable posts only, so the clients' "offset = items received" paging stays exact and the "Posts" stat never counts a hidden post. Then the age rule (as `GET /verses/posts`). Beyond 5,000 posts the total is not claimed.

**The author's own list:** every own post, through the read filter's owner view (`_moderation`, as on Main lists and messages): held posts keep their content (#286: rendered as posted), a removed own post is redacted with `removed_notice` and `mediaUrl: null`. Total: the raw count, unchanged.

**Sibling audit (every list that returns another persona's posts):**

| Endpoint | Before | Now |
|---|---|---|
| `GET /verses/users/subacc/:id/posts` | no visibility/moderation/lifecycle/contact/age filter | the rule (above) |
| `GET /verses/users/subacc/:id` `acc_settings.posts_count` | raw COUNT (counted Only-me, held, removed) | another viewer: readable released posts (lifecycle and blocks applied; account privacy deliberately not, so a private account's count stays its public count); the author: raw COUNT |
| `GET /verses/users/subacc/:id/saved` | lifecycle, contact, privacy, age; **no moderation or visibility** | + the rule (the viewer's own posts kept) |
| `GET /verses/boards` (preview items) | same gap | + the rule, once over all previews |
| `GET /verses/boards/:id` (items) | same gap | + the rule |
| `GET /verses/posts` (self-Verse pool), `/verses/feed`, `/verses/feed/item` | filtered (SQL moderation + visibility; Node privacy) | unchanged. **CORRECTED in §10.2: true for `/verses/feed` and `/verses/feed/item` only; the `GET /verses/posts` pools read no moderation state (fixed in delta 3)** |
| `GET /rora/main/overview/subaccount/:id/content`, overview panel `verse.feed.recent` | owner-only (ownership checked) | unchanged: not a gap |
| Showcase/Reader recipe lists | `filterRecipePublicationRows` + `evaluateSelfVersePostVisibility` | unchanged: not a gap |

Not changed, recorded: `listProfileBoards` `itemCount` and `postIds` (when requested) still count/name every item of a board (ids and counts only, no content; P3); Verse-level aggregate stats (`countVersePosts`, `sumVersePostLikes`) count every post of a Verse (P3).

### 9.3 The held-post reads android asked for (R222-A1/A2, #286; cs6-send `.7`)

| Author read | Before | Now | Proof |
|---|---|---|---|
| Post Focus `GET /verses/feed/item` of the author's own held post | **404**: `verse_post_detail_v1` keeps visible rows only (live md5 `335defae…`), so the cs6-send .5/.6 "Post Focus" author read was not true | the author (own persona, same Verse scope) gets the row through the read filter's owner view, with `_moderation`; related empty until features exist; a removed post stays 404; everyone else unchanged (404) | `heldPostReads.test` |
| Own persona profile list | raw rows, no annotation | owner view (§9.2) | `heldPostReads.test` |
| Feed insertion from the create response | (the response is the stored row, projected) | unchanged; proven | `publicationGateEdits.test` (+1) |
| Media bytes during the automated hold | G1 owner view (migration 19) | unchanged | `cs6OwnerHeldMedia.pgproof` 10/10 (G6: members, strangers, anonymous refused) |
| Non-author | (leaked on the list and boards) | withheld everywhere | `heldPostReads.test` |

**Fixture for android:** `backend-logic/tests/fixtures/heldPostReads-2026-11-02.json`, generated by the real handlers on the fixture world (the test fails if the handlers' answers drift from it).

**Contract `cs6-send-2026-11-02.7`:** `posts.authorFeedback.authorRead` corrected (Post Focus and the persona list now true, with their shapes), `posts.authorFeedback.readerRule` added, `changes` and `forAndroid` entries. Request shapes, routes and status codes unchanged.

### 9.4 Tests

- **`tests/heldPostReads.test.mjs` (new): 12/12.** The real handlers (`getSubAccountPosts`, `getFeedItem`, `getVerseUserProfile`, `getSubAccountSavedPosts`, `listBoards`, `getBoard`), the real model queries and the real rule, over an in-memory table double modelling the `verse_post_detail_v1` predicate. Persona, membership and settings lookups and the related strip are doubled. Cases: predefined other viewer (only 5007, 5001; total 2; paging 1/1/0 exact); a raw-list negative control; self-Verse member, Verse owner and non-member; a block; a private account (403 unchanged); fail closed (500, no text); postsCount (2 vs 8, private account 2); saved; boards and board detail; the author's own list; Post Focus both ways (author 200 on held, a person's review and own Only-me; 404 on removed; other viewers 404 on held, review, Only-me and removed; an ordinary post unchanged); the fixture.
- **Negative control on base `73bce26d`:** 11 of 12 fail, each for the defect itself (raw lists with the hidden posts, count 8, author focus 404, fail-open 200); only the raw-model control passes (`evidence/release-2-2-3-071/negative-control-73bce26d.txt`).
- `publicationGateEdits.test` **80/80** (+1: the create response is the author's post); `cs6SendContract` 4/4 (version `.7`); `profileMainPostsReviewStage` 6/6 (unchanged); `pipelineReconstructionPhase3.contract` 60/60 (the focus shell's contract).

### 9.5 Checks on this tree

| Check | Result |
|---|---|
| whole backend vitest (placeholder env) | **272 files, 3923/3923** (3910 + 13 new) |
| CI pgproofs (the workflow's 19) + `cs6OwnerHeldMedia` | **20/20 pass** (`evidence/release-2-2-3-071/pgproofs.txt`) |
| `infra/release/ciGate.test.mjs` | 11/11 |
| freeze | **combined (android `588531a3` + this tree) 9813/9813**; server-only 9812/9813, the one line being POST_CREATED (the server tree carries the old client) |
| operations (combined) | isolation ok; contract 18/18 |
| legal | **combined `assertLegalArtifactIntegrity` PASS, 356**, `checkLegalRelease` only the 4 inherited issues; server-only: exactly android's 8 files (4 `source_mismatch`, 4 `source_missing`) + the 4 inherited |
| CI on the exact head | not readable on rora-Server. Expected per #282/#283 (same root cause, now 8 files plus the freeze line): the server-only head is red only in Legal Artifact Integrity and Frontend Lint And Build (Vite legal guard, freeze prebuild); every other job green. The combined 2.2.3 assembly must be green on every job |

### 9.6 Production reads (audit role `rora_audit_ro`, READ ONLY transaction, names/md5/counts only)

- `persona-sizes.mjs`: posts per persona: **refused** (42501, the audit role has no `rora_posts` grant), so the 5,000 scan cap is a bound, not a measured size.
- `detail-fn.mjs`: `verse_post_detail_v1` md5 `335defae…` contains `visibility_state = 'visible'`; `rora_post_publication_hold_v1` writes `soft_hidden`; `get_verse_post` has no moderation or visibility filter.
- `getpost-fn.mjs`: `get_verse_post(p_user_id integer, p_post_id bigint) RETURNS rora_posts`.

### 9.7 Release-proposal inputs (adds to §6)

- **API:** backend bytes change (`verseService.js`, `verseModel.js`, new `postReaderAccess.js`). Same guarded SHA deploy as §6; no migration, variable or worker change.
- **Live proof at the 2.2.3 install:** the author opens their own fresh post in Post Focus (200); the other phone does not see a held/Only-me post on that persona's profile (read-only observation).
- **Rollback:** the API rollback alone restores the earlier reads; nothing to undo in the database.

### 9.8 For android (one incorporation)

- **Bindings and freeze:** exactly as requested; nothing else in `release.json`.
- **No new client field to build.** Post Focus of the author's own held post now answers 200 with `_moderation`: render it as a normal post (#286); `postMediaView` already reads `_moderation`. The author's own Verse profile list items carry `_moderation`; a removed own post arrives redacted (`removed_notice`): your removal-wins merge applies. Another viewer's lists omit unreadable posts and page/total count readable posts only.
- **Fixtures:** `tests/fixtures/heldPostReads-2026-11-02.json` (the handlers' own answers) and the contract `.7`.

**MAIN UI TOUCHED: none** (server, contract and docs only).

## 10. Delta 3: PS-FUNC-API-734 and the 071 pool correction (server-address-review)

- **Task:** `server-address-review`, exec `server-mvyzss5c-nnymp`, input iMac #1780 (CHANGES-REQUIRED on `a0e2b791`, review `server-review-a0e2b791.md` sha `6857ae47…`). Coordinator note: ONE ff delta on `server/platform-sweep-22` fixing 734 in all three paths, both ways, with negative controls; audit other paths that return an author's own posts. Every other facet the iMac accepted (071 persona list, the fold, the Post Focus fallback, #1772) carries.
- **Start state:** clean tree at `a0e2b791` = both remote refs; SSH agent holds the key.
- **No SQL, no migration, no client byte, no production write, deploy, variable or user email.**

### 10.1 PS-FUNC-API-734 (P2): one owner projection for every list

**Cause (confirmed):** `a0e2b791` gave board previews, board detail and saved posts the reader rule for OTHER viewers but returned the author's own items as the model shaped them (`_boardPostToItem`: original caption, `mediaUrl`, `media`), with no `_moderation`. So the author's own removed post showed its original content and no removal notice (#286).

**Fix (`verseService.js`):**
- `projectOwnPosts(items, viewerUserId)`: the author's own items through the read filter's owner view (`filterPosts`), in ONE shape. Every own item carries `_moderation`; a held post keeps its content (`under_review_notice`: it renders as posted); a removed post is redacted: caption/text `[This content has been removed]`, `media: []`, `mediaUrl: null` where the item has that key, `viewerVisibility: "removed_notice"`. It supplies `user_id` for the owner check when an item shape lacks it, and removes it again.
- `readablePostItemsForViewer(items, viewerSubAcc)`: the reader rule (`postReaderAccess.js` `readPostItemsForViewer`, which now also names the viewer's own readable items), then `projectOwnPosts` for those. Order and per-item fields (`boardItemId`, `postId`, `savedAt`…) are kept.
- **The persona profile list now uses the same `projectOwnPosts`**, so all four paths answer one shape. The fixture proves it (the "one shape" case).
- Applied to board previews (`listBoards`: one pass over every preview; each item keeps its board through a private Symbol tag), board detail (`getBoard`) and saved posts (`getSubAccountSavedPosts`).

**For android: nothing to change.** `postMediaView` already reports `removed_notice` as removed, so the generic notice appears. Own held items arrive with content and `_moderation`, as on the profile list. Other viewers' items are unchanged from `.7`.

### 10.2 071 correction: the Verse post pools were unfiltered

Auditing "every path that returns posts" found that §9.2 was **wrong about `GET /verses/posts`**. The live pool RPCs `all_verse_posts_with_users_and_likes` and `_v2` read **no moderation state**, and on the predefined path no visibility (catalog read §10.4). So:
- `GET /verses/posts?verseId=1` (predefined Aesthetic) returned the whole template pool to any signed-in member: other members' Only-me, held and removed posts with their text and media references;
- on a self-Verse, the visibility rule applied but moderation did not (held and removed posts of others);
- the aesthetic tracker (`GET /verses/aesthetic/tracker`, `buildTrackerDetails`) ranks community posts from the same template pool and returns their `post` objects.
- The current client calls neither route (no caller in android `588531a3`). Both are reachable by any signed-in account, so the leak is real at the API.

**Fix:** both pool consumers pass the pool through `readablePostItemsForViewer` before `filterPostsByPrivateAccess` (the reader rule; the viewer's own posts get the owner projection). It is the same 071 class, under directive #292 ("fix any found").

### 10.3 Audit: other paths that return an author's own posts

| Path | Own removed post | Disposition |
|---|---|---|
| persona profile list, board previews, board detail, saved, `GET /verses/posts`, tracker | owner projection (one shape) | **fixed here** |
| Post Focus (`/verses/feed/item`) | 404 (the detail RPC and the held fallback both refuse removed) | unchanged: no content |
| `GET /verses/aesthetic/posts/get` | read-filter owner view on the raw row (`text_content`, `media` redacted; no `mediaUrl` key) | unchanged: already projected |
| Reader/Showcase recipe lists (`filterRecipePublicationRows`) | own removed **and quarantined** works are dropped, not shown with a notice | unchanged here; **decided and fixed in §11.3 (PS-FUNC-API-736)** |
| Main Overview panel `verse.feed.recent` (`overviewService` → `listSubAccountPosts`) | raw: original caption and media, no `_moderation` (owner-only read) | not changed here; **fixed in §11.2 (PS-FUNC-API-735)** |
| Main Overview subaccount content (`subaccountContentService`) | read-filter owner view, but a removed item keeps `mediaUrl` | not changed here; **fixed in §11.2 (735). CORRECTION: its `contentType=boards` branch was NOT owner-only: it returned other authors' saved posts unfiltered (PS-SEC-API-737, P1, fixed in §11.1)** |

### 10.4 Production reads (audit role `rora_audit_ro`, READ ONLY, catalog only)

- `pool-fn.mjs`: `all_verse_posts_with_users_and_likes` and `_v2` mention neither `moderation_subject_state` nor `visibility_state`; `verse_feed_candidates_v1` does.
- `pool-cols.mjs`: both pool RPCs return `(id, user_id, verse_subaccount_id, post_type, text_content, media, hashtags, created_at, counts, liked_by_me, user_profile, feed fields)`: no `visibility`, no `verse_id`, so the rule reads the access columns by id.
- The pool WHERE clauses were read from the function definitions (code only): `p_verse_id_filter IS NULL OR p.verse_id = p_verse_id_filter` and no other predicate.

### 10.5 Tests

- **`tests/heldPostReads.test.mjs`: 18/18** (12 carried; 6 new). The new cases:
  - board previews, board detail and saved posts, each both ways: own removed redacted (no original caption or image key anywhere in the item); own held keeps content and `under_review_notice`; Only-me kept for the author; another viewer gets only 5001 with no `_moderation`; board fields survive;
  - "one shape": the board, saved and profile items for the same removed post agree;
  - `GET /verses/posts`, both ways on both paths: predefined other viewer gets only 5001, 5007 and its own 8001; the author gets the projection and never B's held post; a self-Verse member gets 6001 and 6002; a non-member gets nothing;
  - the tracker's pool read (source assertion; the tracker handler itself is not driven).
  - The in-memory double models the pool RPCs exactly as read from the catalog (no moderation or visibility predicate). The fixture gains `authorBoardPreviews`.
- **Negative control on `a0e2b791`:** 7 of 18 fail: the three 734 paths and "one shape" (no `_moderation`, original content), `GET /verses/posts` (all 9 raw posts to another viewer), the tracker source, the fixture. The 11 carried cases pass (`evidence/release-2-2-3-734/negative-control-a0e2b791.txt`).
- `cs6SendContract` 4/4 (`.8`), `publicationGateEdits` 80/80, `profileMainPostsReviewStage` 6/6, `pipelineReconstructionPhase3.contract` 60/60.

### 10.6 Checks on this tree

| Check | Result |
|---|---|
| whole backend vitest (placeholder env) | **272 files, 3929/3929** (3923 + 6 new) on a run with nothing else on the host. A first run, concurrent with the combined-tree checks, missed one real-time case (`essentialScheduler`: it sleeps 62 s for a 60 s retry tick; got 1 run, expected 2); this delta does not touch that file or the scheduler (`evidence/release-2-2-3-734/vitest-whole.txt`) |
| CI pgproofs (19) + `cs6OwnerHeldMedia` | **20/20 pass** (`evidence/release-2-2-3-734/pgproofs.txt`) |
| `infra/release/ciGate.test.mjs` | 11/11 |
| combined (android `588531a3` + this tree) | freeze 9813/9813; operations 18/18; legal integrity PASS 356; `checkLegalRelease` only the 4 inherited |
| server-only | legal: exactly android's 8 files; freeze 9812/9813 = POST_CREATED only (unchanged from §9.5) |
| bindings touched | `backend-logic/verseArch/verseService.js` `c85fb4c5` → `081dd53f` (only). `postReaderAccess.js` is unbound; `verseModel.js` unchanged. 356; `activationAllowed=false` |

**Contract `cs6-send-2026-11-02.8`:** `authorRead` (3b) names the four own-post list paths and their one shape; `readerRule` adds `GET /verses/posts` and the tracker; `changes` and `forAndroid` entries.

**Release inputs (adds to §9.7):** backend bytes only. At the install, a read-only check: the author's removed post (if one exists) shows the notice on a board.

**MAIN UI TOUCHED: none.** MAIN UI CHANGE PROPOSED: the two Main Overview projections in §10.3 (for the coordinator and owner).

## 11. Delta 4: PS-SEC-API-737, PS-FUNC-API-735, PS-FUNC-API-736 and the redone 071 audit (server-address-review)

- **Task:** `server-address-review`, exec `server-mvz0ycgs-bsppi`, input iMac #1791 (CHANGES-REQUIRED on `c7b10e88`; review `server-review-c7b10e88.md` sha `cd776230…`). Coordinator note: ONE ff delta on `server/platform-sweep-22`: 737 (P1), 735, 736, and the 071 sibling audit redone across ALL readers that return posts, fixing every gap. The accepted 734, 071-pool, #1772 and #1780 facets carry.
- **Start state:** clean tree at `c7b10e88` = both refs; SSH agent holds the key; only this relay session running.
- **No SQL, no migration, no client byte, no production write, deploy, variable or user email.**

### 11.1 PS-SEC-API-737 (P1): Overview board previews

**Cause (as the iMac found):** `GET /rora/main/overview/subaccount/:id/content?contentType=boards` (`subaccountContentService.js`) checks that the viewer owns the persona, then returned `listProfileBoards`' preview items as they came. Owning a board is not owning the posts saved to it, so another author's held, Only-me, removed or blocked post saved there came back with its caption and media references.

**Fix:**
- Every preview passes `readPostItemsWithAuthority`, a new `verseService.js` export. It is the full Verse reader authority: the reader rule (moderation, visibility), then the viewer's own items through `projectOwnPosts`, then lifecycle, blocks and account privacy (`filterPostsByPrivateAccess`), in one pass over all previews. A private Symbol keeps each preview on its board, and it is removed before the response.
- Ownership comes from the post rows. A mixed-author list never reaches `projectOwnPosts`.
- The persona row now selects `acc_settings`, so account privacy has the persona's follow graph.
- Main services import the export dynamically, at call time. The static `verseService` graph doesn't reach them (checked), and `overviewPollEfficiency` keeps importing the Overview service without the Verse graph.

### 11.2 PS-FUNC-API-735: the Overview's own-post reads (approved Main correction, 08:40Z directive, #286)

- `verse.feed.recent` (`overviewService.js` panel resolver): the owner's persona posts go through `projectOwnPosts`. Both callers check that the subaccount is the viewer's (the poll through the viewer's own cockpit, the direct route through ownership). `loadPanelData` now carries `userId`; with no viewer the resolver returns no posts.
- `contentType=posts`: `projectOwnPosts` replaces the plain read filter. A removed post now also gets `mediaUrl: null`.
- `contentType=boards`: §11.1. The owner's own previews get the owner projection; others' readable previews stay as they were.
- **One shape everywhere:** a removed own post is redacted (`[This content has been removed]`, `media: []`, `mediaUrl: null`, `viewerVisibility: "removed_notice"`); a held own post stays normal with `_moderation`. The owner-only 403 gates are unchanged.

### 11.3 PS-FUNC-API-736: Reader/Showcase author holds

- `recipePublicationRead.js` `filterRecipePublicationRows` dropped every `quarantined` row, the author's included, after the read filter had already given the author the owner view.
- Now a quarantined row is kept only when it carries the read filter's owner view (`under_review_notice` / `own_content`). Every other viewer still gets nothing, because the read filter returns no row to a normal viewer of a held work. Removed, `removed_notice` and `stripped` stay absent for everyone, the author included, so no removed metadata becomes recipe prose.
- Membership, visibility and lifecycle are unchanged at the callers: Reader `fetchReaderWorkRow`; Showcase `fetchWorkRow` (`evaluateSelfVersePostVisibility`, then this filter); the public wall; saved works; and Look Into discussion targets, which authorize through the same work reads.
- `tests/recipePublicationRead.test.mjs` pinned the old rule ("quarantined … even to author"). It is updated to the decided rule: the author keeps the work, others and anonymous viewers get nothing, removed still absent.

### 11.4 The 071 audit, redone: every reader that returns posts

Method: each handler's source, the authority it calls (moderation, visibility, lifecycle, blocks, privacy, age), and the live SQL it relies on (catalog read, §11.6). **Gaps found are fixed here**, each with a real-handler regression and a negative control (§11.5).

| Route | Authority before | Result |
|---|---|---|
| `GET /verses/feed` (ranked) | SQL: moderation; visibility on the **predefined path only**. Node: privacy, age | **GAP, fixed.** On a self-Verse the SQL applies no visibility (it defers to Node), but Node ran only `filterPostsByPrivateAccess`, which never applies the self-Verse rule. Another member's `owner_only` / Reader-archived post reached the feed. Candidates now pass the reader rule (`readableCandidateRows`) first |
| `GET /verses/feed/item` (Post Focus) | `verse_post_detail_v1` (same instance clause) + privacy | **GAP, fixed:** another member opened an `owner_only`/archived post by id. Reader rule before privacy. The author's held fallback is unchanged |
| related strip, trending, explore emergent seeds | candidates + privacy (the emergent pool had **no** pass at all; its seeds expose a cover image and post id) | **GAP, fixed:** reader rule; the emergent pool also gets the privacy pass |
| `GET /verses/feed/item/board-matches` | detail + privacy | **fixed:** reader rule (a 200 vs 404 answer revealed an `owner_only` post) |
| `GET /verses/posts/:id/watch` | `resolvePostPrivateAccess` only (no moderation; predefined: no visibility) | **GAP (latent), fixed:** reader rule, removed → 404, age guard. Latent because every allowed read already answers 500: see PS-FUNC-API-072 below. No content was ever served |
| `GET /verses/aesthetic/posts/get` | `resolvePostPrivateAccess` + read filter + age | **GAP, fixed:** another account opened a predefined Only-me post by id (the privacy helper skips predefined visibility). Reader rule first; the author's owner view unchanged |
| `GET /rora/main/posts` (legacy Main feed) | `restrictMainPostQuery(includeVerse)`: EVERY Verse post, then moderation only | **GAP, fixed:** Verse posts of Verses the viewer doesn't belong to, Only-me included. Verse rows now pass the Main-side Verse authority (`mainPostAccess.visiblePostReferences`); Main rows unchanged; an authority error answers 500 |
| `GET /rora/main/overview/subaccount/:id/content` (posts, boards), overview panel `verse.feed.recent` | §11.1, §11.2 | **fixed (737, 735)** |
| overview panel `verse.boards.list` | board rows only, no post items | no gap |
| `GET /verses/posts`, `GET /verses/aesthetic/tracker` | fixed in `c7b10e88` | carries |
| persona list, profile `posts_count`, saved, board previews, board detail | fixed in `a0e2b791` / `c7b10e88` | carries |
| Reader works/list/saved/profiles; Showcase member and public wall/works | self-Verse rule + `filterRecipePublicationRows` | **736 fixed**; otherwise no gap |
| Look Into discussion targets | the recipe work authority (`requireDiscussionWork` / `fetchWorkRow`) | no gap |
| Main `content/list`, `content/:id`, `friends-corner/:id/posts` | `restrictMainPostQuery` / `canReadMainPost` + read filter (+ age) | no gap (Main posts) |
| Main `profile/:id/posts` | B5 owner/viewer projection with contact, lifecycle, moderation | no gap |
| Main `feed/posts/:id/packet`, DM shared post, `feed/joined-verses`, `saved` | `visiblePostReferences` / `sharedVersePostAccess` (Verse seat, visibility, lifecycle, blocks, moderation, age) | no gap |
| Main `profile/:id/activity` | field-level privacy; the friend stream filters post references (`filterPostReferences`, `filterVerseEventAccess`) | no gap |
| `/verses/aesthetic/discovery`, `/verses/feed/seed-item`, `/verses/discover`, `/verses/activity`, user/verse searches | no user post bodies (taste data with `posts: []`, curated seed assets, Verses, the viewer's own notifications, people/Verses) | not post readers |

**New, NOT fixed here (outside this delta's authority scope, for the coordinator):**
- **PS-FUNC-API-072 (P2, functional, proof: fixture).** `getWatchPostItem` calls `pickUserHandle` and `pickCaption`, which are local to `getFeedItem`. So every read that passes the watch page's access checks answers **500** (`ReferenceError`). The client uses the route (`verseWatchBlock.jsx`, the long-video watch view), so that view fails today. One-line fix: use the module-level `pickUserHandleFromPost` / `pickCaptionFromPost`. Safe now that the reader rule runs first.
- **P3 observation:** `GET /verses/posts/:id/comments` gates the post only by `resolvePostPrivateAccess`, so comments on a post the viewer may not read stay readable by id. Comments are their own moderated subjects and no post body is returned.

### 11.5 Tests

- **`tests/heldPostReads.test.mjs`: 35/35.**
  - **737:** 4 foreign-author cases (another author's held / Only-me / removed post saved to the owner's board, and a blocked author), the owner-projection shape on own previews with a readable foreign preview left unprojected and no leaked Symbol, and fail closed.
  - **735:** the feed panel, `contentType=posts` and `contentType=boards` own-removed shapes, and the 403 owner gates.
  - **736:** the author keeps 5003 and 5005 and never 5004; others get none; a released work is unchanged; a failed moderation read returns nothing.
  - **The audit gaps:** self-Verse Post Focus, the watch page, `getAestheticPost`, and the ranked self-Verse feed. The candidate double follows the live predicate.
- **`tests/legacyMainFeedVerseAuthority.test.mjs` (new): 4/4.**
- **`tests/recipePublicationRead.test.mjs`:** updated to the 736 rule.
- **`tests/essentialScheduler.test.mjs`:** de-flaked, test only. The fixed 62 s sleep for the 60 s DB retry missed the tick twice under whole-suite load (1 run seen, 2 expected). It now polls, with an 80 s bound, and newly asserts that the second run started at least 55 s after the failure, so an early retry still fails.
- **The iMac's reviewer extension**, appended unchanged to a copy of this harness: **56/56**, including its 8 cases that failed on `c7b10e88` (`evidence/release-2-2-3-737/reviewer-extension-run.txt`).
- **Negative control on `c7b10e88`:** 18 of 47 fail, every new fix case. The 29 carried and control cases pass. The watch page there answers 500 rather than 404 on a denial (the 072 ReferenceError), so it never returned content (`negative-control-c7b10e88.txt`).
- **The fixture is unchanged** (`heldPostReads-2026-11-02.json`, sha `f3a1ada4…`), so android's pin stays valid.

### 11.6 Production reads (audit role `rora_audit_ro`, READ ONLY, catalog only)

- `vfc-vis.mjs`: the live `verse_feed_candidates_v1` (md5 `e581b499…`) carries the only `p.visibility` predicates (`= 'public'`, `IS NULL`), in the predefined-only branch; the `_vfc_candidates*` helpers carry none.
- §10.4's pool reads carry.

### 11.7 Checks on this tree

| Check | Result |
|---|---|
| whole backend vitest (placeholder env, nothing else running) | **273 files, 3950/3950** on a run with nothing else on the host (`evidence/release-2-2-3-737/vitest-whole.txt`; the earlier run's two failures are the two test files updated in §11.5) |
| CI pgproofs (19) + `cs6OwnerHeldMedia` | **20/20 pass** (`evidence/release-2-2-3-737/pgproofs.txt`) |
| `infra/release/ciGate.test.mjs` | 11/11 |
| combined (android `f147a603` + this tree) | freeze 9813/9813; operations 18/18; legal integrity PASS 356; `checkLegalRelease` only the 4 inherited |
| server-only | legal: exactly android's 8 files; freeze 9812/9813 = POST_CREATED (unchanged from §9.5) |
| bindings touched | `backend-logic/verseArch/verseService.js` `081dd53f` → `36875228` (only). `subaccountContentService.js`, `overviewService.js`, `feedService.js`, `recipePublicationRead.js` and the tests are unbound. 356; `activationAllowed=false` |

**Contract `cs6-send-2026-11-02.9`:** `authorRead` (3c) adds the Overview and recipe author reads; `readerRule` adds the Overview previews, every candidate consumer, the watch page and the legacy Main feed; `changes` and `forAndroid` entries. The fixture is unchanged.

**For android: nothing to build.** Observable effects:
- **Main Overview:** the owner's own removed Verse post now arrives redacted with `removed_notice` and `mediaUrl: null` (`postMediaView` reports it removed), and others' unreadable posts no longer appear in Overview board previews.
- **Reader/Showcase:** lists may include the author's own quarantined work; render it as posted.
- **Self-Verses:** feeds no longer return another member's `owner_only` or archived posts, and Post Focus answers 404 for them.

**MAIN UI TOUCHED (server data, approved by the 08:40Z directive):** the Main Overview's own removed posts show the removal projection, and foreign unreadable posts leave its board previews. No client change.

## 12. Delta 5: PS-TEST-API-738, PS-FUNC-API-072, comments by post id, PS-TEST-API-739 (server-address-review)

- **Task:** `server-address-review`, exec `server-mvz693zt-dwgrz`, input iMac #1795 (CHANGES-REQUIRED on `ad09d856`, only PS-TEST-API-738; review `server-review-ad09d856.md` sha `f65ff944…`). Coordinator note (2.2.3 decisions, directive 09:21Z): ONE ff delta on `server/platform-sweep-22` with (1) 738, (2) PS-FUNC-API-072, (3) comments of a post the viewer may not read refused by id with the post's reader rule. The accepted 735, 736, 737, 071, #1772, #1780 and #1791 facets carry.
- **Start state:** clean tree at `ad09d856` = both refs.
- **No SQL, no migration, no client byte, no production read or write, no deploy, variable or user email.**

### 12.1 PS-TEST-API-738 (P2, test only): the scheduler proof waits for the durable completion

**Cause (iMac #1795, reproduced here):** `essentialScheduler.test.mjs` waited until `runs === 2`. The synthetic job counts a run when it STARTS; the scheduler then still awaits the job's work and writes the `succeeded` lease transition (`accountLifecycleScheduler.js:70-73`). Under whole-suite load the next query saw the second claim with `last_succeeded_at` still null (CI job `125191381282`, `:31:145`). The first phase had the same shape: a fixed 500 ms sleep before reading the failure.

**Fix (test only; the scheduler is unchanged):**
- Both waits read the persisted row (`essential_worker_state` for `essential.synthetic`), bounded: the failure transition (`first_failed_at` set, 20 s bound), then the success transition (`last_succeeded_at` set, 90 s bound). The bound is an upper limit that throws on expiry, never a retry.
- Every fixture promise the schedulers start (lease calls, job runs) is tracked. After the restart and in `finally`, the in-flight work settles before the database closes.
- Kept: one run with two schedulers (claim exclusion), two runs, persisted `runs = 2`, the ≥55 s backoff gap, the cleared failure, next-due after success, the anon/authenticated EXECUTE grants, crash-holder exclusion, expiry-only re-claim and `worker_claim_lost`.
- **New boundary test (no database):** the actual scheduler with a deferred job and an in-memory lease. The counter reaches its target while nothing is persisted, and the durable wait holds through 600 ms of job work. It returns only after the job resolves and the transition is written.

**Proof:**
- `essentialScheduler.test.mjs` **2/2**, alone and beside the iMac's `scheduler-boundary.txt` fixture run unchanged on this tree (3/3).
- **Negative control** (`evidence/release-2-2-3-738/slow-job-control.txt`): the second job made slow (3 s after it starts) in both versions. The `ad09d856` wait fails exactly as CI did (`expected null to be truthy`, `:31:145`); this delta's wait passes in the same run.

### 12.2 PS-FUNC-API-072 (P2): the watch page answers on every allowed read

`getWatchPostItem` called `pickUserHandle` / `pickCaption`, which are local to `getFeedItem`, so every read that passed its checks answered 500 (`ReferenceError`). It now calls the module-level `pickUserHandleFromPost` / `pickCaptionFromPost` (the same functions). The reader rule, the removed-post 404 and the age rule run first, unchanged (§11.4).

**Real-handler test, both ways (`heldPostReads.test.mjs`):**
- **200:** another viewer on a released public post (with its comment), on legacy NULL visibility, and on self-Verse public/members posts; the Verse owner on `owner_only`; the author on their own held and Only-me posts.
- **404:** held, removed, review, pending and Only-me posts for another viewer; the author's own removed post; a member on `owner_only`; a non-member.

### 12.3 Comments of a post follow the post's reader rule (read and create, by post id)

**Gap (§11.4 P3 observation):** `GET /verses/posts/:postId/comments` and `POST /verses/posts/:postId/comments` gated the post only by `resolvePostPrivateAccess`, which applies no moderation state and, on the predefined path, no visibility. So another viewer could read, by post id, the comments of a held, removed, under-review or Only-me post, and could comment on it. A 200 confirms that the post exists, and the comment notifies its author.

**Fix:** `viewerMayReadPost` runs the reader rule of `postReaderAccess.js` (`filterPostItemsForReader`) on the one post, after the existing privacy gate, in both handlers. A viewer who may not read the post gets the same `404 Post not found` those routes already answer for a post outside the viewer's audience. They get no comment and nothing is written. The author and every permitted reader are unchanged. An unreadable moderation state answers 500 (fails closed).

**Left unchanged, on purpose:**
- Editing or deleting one's own comment (`PATCH`/`DELETE …/comments/:commentId`): the user keeps control of their own comment, and the answer carries only that comment.
- An archived Reader post's comments stay refused to its author: the existing privacy gate already refused them on `ad09d856` (checked with the new rule removed). That behaviour is unchanged, neither narrowed nor widened.

**Sibling check of the other comment-by-post routes:**

| Route family | Authority | Result |
|---|---|---|
| Main `/rora/main/{content,posts,feed/posts}/:postId/interactions` (read, create) | `accessiblePostReference` → `visiblePostReferences` (the Main-side post authority: Verse seat, visibility, lifecycle, blocks, moderation) | no gap |
| Reader/Showcase discussion and replies | the recipe work authority | no gap (accepted #1795) |
| Verse card comments (`/profile/verses/:verseId/comments`, `/verses/:verseId/comments`) | Verse cards, not post comments | not this class |
| `feedService.getPostInteractions` / `createPostInteraction` | no access check, but **no route mounts them** (dead code) | none live; P3 note: delete or gate them if anyone wires them |
| the watch page's comment list | behind the reader rule (§12.2) | no gap |

**Real-handler tests, both ways:**
- **404 and no comment** for another viewer on held, removed, review, pending, Only-me and `followers` posts; on a self-Verse for `owner_only`, its alias and an archived post; and for a non-member.
- **Unchanged for the permitted:** the author keeps all 5 own posts' comments; others keep released public posts, legacy NULL, members posts and the Verse owner's `owner_only`.
- **Fails closed:** 500, no comment.
- **Create:** 6 refusals with no `createInteraction` call; fail-closed with no write; 3 allowed creates (another viewer on a released post, the author on their own held post, the Verse owner).
- **Negative control:** the comment rows carry no reader rule of their own.

**Harness:** the in-memory lifecycle/contact doubles now resolve comment subjects against the comment rows (they treated every non-post id as deleted). `getInteractionsForPost` returns the world's comment rows, which stay empty unless a test seeds them, so earlier cases are unchanged.

### 12.4 PS-TEST-API-739 (P2, new, test only): a fixture expiry that went off this morning

The first whole run of this delta failed 4 tests in `composerStagedMedia.test.mjs` ("This upload expired. Pick the file again."). Its "live" stage expiry was the fixed `2026-11-02T10:00:00.000Z`. From that moment **every tree's** whole suite, `ad09d856` and the 2.2.3 CI included, has 4 red tests here. This is not a product defect.

**Fix:** `FUTURE` is now 7 days after the clock. Expired stages keep their fixed 2020 date, so the expiry rule is still tested both ways. Result: 42/42 on the real clock, and 42/42 with `Date` faked to 2027-01-15.

**Class probe** (`evidence/release-2-2-3-738/clock-probe.txt`). Every other test carrying a near-future date was run with only `Date` faked to 2027-01-15:
- `cs6RoomRetry`, `heldTextRelease`, `heldTextPortal`: all pass;
- `pushDispatch`, `pushAccountBoundaries`, `pushNotificationsV2` (node:test, not in CI): all pass;
- `readerWorkFileStages.pgproof`: its date is never read by the SQL.

No other test depends on the clock this way.

### 12.5 Checks on this tree

| Check | Result |
|---|---|
| whole backend vitest (placeholder env) | **273 files, 3958/3958** (+8 = this delta's new cases; the first run before §12.4 was 3954/3958, the 4 in `composerStagedMedia`) (`evidence/release-2-2-3-738/vitest-whole.txt`) |
| focused: `essentialScheduler` 2/2, `heldPostReads` 42/42, `composerStagedMedia` 42/42, `cs6SendContract` 4/4 | pass |
| negative control: the new `heldPostReads` on `ad09d856` | **4 of 42 fail**: 072 and the 3 comment read/fail-closed/create cases. The self-Verse comment case passes there (the privacy gate already handled self-Verse visibility), so it is a carried control (`negative-control-ad09d856.txt`) |
| `infra/release/ciGate.test.mjs` | 11/11 |
| CI pgproofs | carried: no SQL changed, and none of the 19 CI proofs imports a changed file (the exact-head Security Node Suites job passed on `ad09d856`, iMac #1795) |
| combined (android `f147a603` + this tree) | legal integrity PASS 356; `checkLegalRelease` only the 4 inherited; freeze 9813/9813; operations 18/18 |
| server-only | legal: exactly android's 8 files plus the 4 inherited; freeze 9812/9813 = POST_CREATED (the #282/#283 pattern, unchanged) |
| bindings touched | `backend-logic/verseArch/verseService.js` `36875228` → `17c2a9a0` (only). The tests and the contract are unbound. 356; `activationAllowed=false` |
| exact-head GitHub CI | **not readable from rora-Server** (no token). The iMac reads it on the pushed head: every job green except the excepted Legal Artifact Integrity and Frontend Lint And Build legal guards for android's fold |

**Contract `cs6-send-2026-11-02.10`:**
- `readerRule` gains the comment routes and the working watch page;
- new `changes` and `forAndroid` entries;
- the fixture is unchanged (`f3a1ada4`), and android keeps its pin.

**For android: nothing to build.** Two observable effects:
- the long-video watch view loads on every post the viewer may read (it answered 500);
- the comment list and comment create of a post the viewer may not read answer `404 Post not found`. That is the answer these routes already give for a post outside the viewer's audience, so the client's existing 404 handling applies.

**MAIN UI TOUCHED: none.** The Main comment routes are unchanged (§12.3: already under the Main-side authority).

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-3-source.md
