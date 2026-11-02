# Client-contract review: android f147a603 (release 2.2.3 client-source)

- **Task:** `server-review-client`, exec `server-mvz0010l-5om1u` (retry a2; a1 ran the checks but published nothing). Input android #1782, client-source **`f147a603bdddcc5e4b3a200181e975c6bc0e6abc`**. Coordinator note: delta review ONLY `65c5bb7a..f147a603` against the 2.2.3 server-source; the #1754 facets carry.
- **Inputs verified:** the three artifact hashes match (`release223-source.md` `68b4e8e3…`, `verification.json` `f14bbfda…`, `legal-binding-request.json` `560e9f1c…`).
- **What the delta is:** android's product bytes are those of `588531a3` (the #1771 fixes), then the merge of server `a0e2b791` (`8df91e6c`), then one test file (`release223HeldReads.test.mjs`). No `android/`, `ios/`, `package.json` or lockfile change.

**VERDICT: REVIEW-PASS on `f147a603`.** No contract or security defect. One P3 observation (non-blocking, §2.1).

## 1. Facets reviewed

| ID | What changed | Contract truth | Security | Result |
|---|---|---|---|---|
| R222-A1/A2 (#286, 912) | `verses/authoredPosts.js` + `useAuthoredPosts.js`: after a confirmed Create, the author's post and its local file bytes enter an in-memory cache keyed by account + Verse + persona. Feed and own profile merge it; profile media via `PostImage`/`PostVideo`; `API_BASE` drops the `localhost` fallback | The cache is filled only from a 200 create receipt with a post id (never on `composerRecovered`); the server row wins whenever it arrives; a server removal (`postMediaView` removed: `removed_notice`/`stripped`/refused) replaces the local row and revokes its blob URL; nothing is shown to any other persona, Verse or account (probe §3) | Never serialized (no storage, no route state); purged on session reset; at most 8 entries, 10-minute expiry; blob URLs are revoked on removal, delete, expiry, eviction and reset. No token or new data stored | PASS |
| R222-A1 (author detail) | `release223HeldReads.test.mjs` consumes the server fixture (`cs6-send .7`, sha `8f5cb157…`) | Post Focus 200 + `_moderation` renders as a normal post; held automatic, human and file holds stay ordinary; the removed own row wins over cached bytes; another viewer's 404 shows no post | — | PASS |
| VersePostNotice | The review branch is removed: the notice renders only when `postMediaView` says removed | Matches #286 (no review or scan state; the removal notice only) | — | PASS |
| PS-UX-IOS-733 | The native room detail uses the runtime's existing `--mobile-visible-top` / `--mobile-keyboard-inset` (set by `main/mobile/useKeyboardInset.js`) | One viewport owner, no second listener | CSS only | PASS on source; the physical keyboard proof stays a 2.2.3 install gate |
| PS-FUNC-IOS-731 | `POST_CREATED` delete also reads a direct `/feed/item?postId` route | Closes only the matching deleted focus | reads `location`; no navigation to an outside origin | PASS (negative control fails on base) |
| R222-A3 | `useRecipePanelReturn.completeToContent` after a confirmed Reader publication | The return origin is retired only after the save is confirmed (`saved`); Cancel and Back keep the panel path | — | PASS |
| R222-A4 | `useRoomFailureRemoval.removed`: called only after the authorized delete answered, for a native UUID, with the saved seed's `self` matching; `emptyMessageDraft.js` retires only known-empty fields | Nothing is removed on a failed delete or a changed account/view (session-generation guard added to both room delete paths) | Local journal only | PASS |
| #1754 P3s | `ComposerRecoveryExit` + `composerStages.separate`: status read first; `published` consumes; otherwise the uncertain original is kept under `…:unconfirmed:<id>` and only its fence is retired; specific status copy; a matching draft snapshot alone is discarded on confirmed recovery | Every state's copy matches the status read ("may still appear… does not cancel it" is true: nothing is cancelled server-side); no Create or upload from the exit; a new Publish allocates new stages | — | PASS (6 negative cases fail on base) |

**Every exit (memory check from 2.2.2):** the fence now has an explicit user exit for `stored`, `unknown` and `expired` after a successful status read; `published` consumes; `none` shows nothing. When the status read itself fails, the exit is a no-op and "Check again" remains, which is the right answer offline (no write without a read).

## 2. Observations

### 2.1 P3, non-blocking: a moderation removal the Feed cannot see

The ranked feed never returns a removed post, so the Feed cannot learn of a removal from its own rows. A post removed by moderation within the cache's window therefore stays shown to its author as posted in their own Feed until expiry (at most 10 minutes; probe `feedWithoutServerRow`). Limits:
- author-only, on the author's own device and session;
- the own profile list (`_moderation` removed) clears the shared cache at once, and so does a delete;
- 066 pre-screening at attach turns most refusals into a 422 at create, so they never enter the cache.

Optional client follow-up (not required for 2.2.3): when Post Focus or the profile reports a removal, `forget` the id. The profile path already does this.

### 2.2 Server-side compatibility with the next server-source (`c7b10e88`, 734)

- The 734 delta is pushed on `server/platform-sweep-22` (= `-22-r`) but has no published handoff yet (the 734 retry publishes it). It changes no wire field the client reads beyond what `.7` already gives: the author's own removed post in boards and saved lists now arrives redacted with `removed_notice` (`postMediaView` already treats that as removed), and `GET /verses/posts` and the tracker apply the reader rule (the client calls neither).
- **Android's one change when it incorporates `c7b10e88`:** `release223HeldReads.test.mjs` pins the fixture sha `8f5cb157…`; the `.8` fixture is `f3a1ada4…`. With only that pin changed, the test passes **5/5** against the `.8` fixture. Bindings: only server-owned `verseService.js` changes.

## 3. Evidence (`evidence/r223-client-f147a603/`)

- `tests.txt`: the candidate's delta tests 67/67 (8 + 5 + 35 + 7 + 12); negative control on base `65c5bb7a` (release223Client 0/1, release223HeldReads 0/1, composerStageRecovery 29/35, aestheticPostDelete 6/7); the `.8` compatibility run; combined-tree legal integrity PASS 356 (`activationAllowed=false`), `checkLegalRelease` only the 4 inherited, freeze 9813/9813, operations 18/18.
- `authored-cache-probe.mjs` + `-results.json`: the real `authoredPosts.js` (synthetic ids, a 3-byte file):
  - only the own account + Verse + persona sees the entry; another persona, Verse or account sees nothing;
  - a held server row keeps the local bytes; a removed server row wins and revokes the blob;
  - with no server row the entry stays until expiry, then is gone with its blob; a session reset purges.
- **Security grep of the product delta** (`dangerouslySetInnerHTML`, `innerHTML`, `location.*`, `localStorage`/`sessionStorage`, cookies, tokens, `Authorization`, `eval`, `postMessage`, `target=_blank`, `href=`): one hit, `localStorage.removeItem(draftKey)` in `postCuration.jsx`, which removes the existing draft key on a confirmed recovery. No new XSS sink, redirect, token or session handling.
- **Not rerun here:** android's lint (0 errors), Vite build and bundle checks, and Playwright fixtures carry from its evidence. No build, install or production action from this review.

## 4. Register states proposed

- R222-A1/A2, PS-UX-IOS-733, PS-FUNC-IOS-731, R222-A3, R222-A4, #1754 P3s: **fixed-unverified (source/fixture), contract-review passed.** Live and physical proof at the 2.2.3 install (author-at-once post with a viewable image on both phones, not visible to the other phone while held; 733 keyboard on both phones).
- PS-3.26 and PS-3.11 stay in progress.

**MAIN UI TOUCHED: none** by this review. Android's cumulative approved Look Into empty-draft cleanup (from `588531a3`) was reviewed above (R222-A4).
