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

## 7. New finding, NOT fixed here (outside the approved scope): coordinator decision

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

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-3-source.md
