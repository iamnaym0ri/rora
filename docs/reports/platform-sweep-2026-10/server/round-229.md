# Round 2.2.9: PS-FUNC-API-501 (server)

`server-fix-release` / `server-mw8udvpz-d7edz`, on the release finding #2328 (R2.2.8 `dd94c0f1`).
- **Branch:** `server/platform-sweep-229`, from `dd94c0f1`, fast-forward only. Also pushed as `-229-r` for Backend Suites.
- **Proposal:** `release-proposal-2-2-9.md` (API only).
- **Status:** source + fixtures only. Nothing was applied, deployed or installed.

## 1. The defect

- **The rpc:** live `get_verse_post(p_user_id, p_post_id)` (SECURITY DEFINER, md5 `2943e622`) returns only the caller's
  own post. Anyone else gets the NULL composite, which PostgREST answers as a row of NULLs.
- **What fails:** the viewer routes looked the post up through it (`verseModel.getVersePost`). Since `e5e33529` put the
  contact gate at the head of `resolvePostPrivateAccess`, that NULL row has been refused, so every action on another
  person's post answered 404. That includes every @rora Pexels post (the 2.2.8 smoke).
- **Why tests missed it:** the two in-memory doubles looked the post up by id.

## 2. The fix (code only; no SQL; `get_verse_post` untouched)

**Lookup:**
- `verseModel.getVersePostById({ postId })` reads `rora_posts` by id (`scope = 'verse'`, as `get_verse_post`) and
  answers null when the post does not exist. It grants nothing.
- `verseService.loadPostForViewer(postId)` adds the lifecycle rule the feed applies (`filterLifecycleContent`): a post
  whose author is hidden (pending deletion, erased, restore-restricted) is not found.

**The viewer call sites switched to it** (R2.2.8 line numbers):
- like 15400 (and its activity read 15428);
- comments read 15602, create 15665, edit/delete 15819;
- view 15877; watch 13965;
- board save 17559; saves reads 17695 and 17736;
- the seed-event like 13119;
- the taste fallbacks 12717, 12751, 12809, 13181.

**Gates kept, and the reader rule added where it was missing.** A real row now reaches routes that never saw one for
another viewer:
- **Already on every route:** `resolvePostPrivateAccess` (contact blocks, self-Verse membership, account privacy:
  private 403, otherwise 404).
- **Reader rule** (`viewerMayReadPost`: held, removed, under review, Only-me, a self-Verse audience):
  - already present on comments read and create, watch (with its age guard) and the seed-event like;
  - **added** to like, comment edit/delete, view, board save and both saves reads.
  - Another viewer never acts on a post they may not read; the author keeps every own post.

**Unchanged:**
- The author-only paths: `fetchAuthorHeldPostDetail`, `projectTextOperationPost`, `updateAestheticPost` (×3), and
  `getAestheticPost` (the composer's edit read) still use `get_verse_post`.
- `removePostFromBoard` never loaded the post (it removes from the viewer's own board), so it already worked.

## 3. Proofs

| Proof | Result |
|---|---|
| `tests/viewerPostRoutes229.test.mjs` (real handlers; the `get_verse_post` double is the LIVE author-only body) | **12/12**. As another member, on a member's public post and an @rora Pexels post: like then unlike, comment, edit and delete the own comment, read, board save then unsave, saves reads, view (exactly the expected writes). Another member's comment stays theirs. Refused with no write: private account 403 (the like route's body); Only-me, held, removed, blocked author, hidden author: 404 on all 9 routes; a missing post: 404. Author: likes their own held post; the composer's edit read stays author-only. The source check pins the 6 author-only and 12 viewer call sites |
| The two doubles now model the live rpc | `heldPostReads` 78/78, `pexelsAsPosts228` 24/24. One `heldPostReads` expectation corrected to the live truth: `GET /verses/aesthetic/posts/get` (the composer's edit read) answers 404 to another account even for a public post. It said 200 only under the old by-id double |
| Negative control: R2.2.8's `verseService.js`, live-faithful doubles | `viewerPostRoutes229` **10/12 fail**, `pexelsAsPosts228` **9/24 fail**, `heldPostReads` **4/78 fail**. These suites were green on the old code only because of the wrong double |
| Whole backend vitest, node:test, the CI pgproof chain, ciGate, baseline (incl. the Command Panel prebuild chain), worker, legal | `evidence/round-229/ci-local.txt` |

## 4. Register

PS-FUNC-API-501: open → **fixed-unverified** (source + fixtures; live after the 2.2.9 grant).

MAIN UI TOUCHED: none. SWEEP-SOCIAL delta 0.

## 5. Assembly (`server-assemble` / `server-mw8v7185-43jqk`)

- **R2.2.9** = server-source `bd44b3e7` (iMac PASS #2332; hosted 10/10) + one docs commit, on
  `server/platform-sweep-229-r`.
- **Unchanged from R2.2.8:** the client, worker, portal, native and lockfiles.
- **Proposal:** `release-proposal-2-2-9.md` (API only; no migration).
- **Evidence:** `evidence/release-2-2-9-assembly/`.
- **Not done:** nothing deployed, applied or installed.

## 6. Release and deploy verification

- **Live:** the owner's grant applied R2.2.9 `4b679c6d` (receipt `evidence/release-2-2-9-application.md` at
  `1292cdef`): API `3a0d981b`, prod-pin = R. The smoke passed and was reversed.
- **Deploy-verified read-only:** `release-2-2-9-verification.md` (`server-verify-deploy` / `server-mw8xp28y-87guj`).
- PS-FUNC-API-501 → **verified** (live positive paths; refused cases source + fixture).
