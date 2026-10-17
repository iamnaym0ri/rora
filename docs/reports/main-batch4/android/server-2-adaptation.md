# S2 — native reply continuation and filtered Feed pages

2026-10-16. `android-incorporate-server`, execution `android-mvarnm92-hb2af`. Implementation `ee90daa363ddb7b77b563601fd09562301c3af49`, starting clean at `c07effa4b1b031ab254a7b304379f0b8abd885a2`. The following checkpoint adds documentation/evidence only. Source remains `android/main-batch4`; no main push, build, install or deployment.

## Exact source consumed

Fetched [`e321625bf7ec415829898bb4fd8d0d19c03be805`](https://github.com/iamnaym0ri/rora/commit/e321625bf7ec415829898bb4fd8d0d19c03be805) from origin, server #82 / `3c16fc05-4761-406d-8ca0-c8e0f7fcab04`. All five supplied artifacts match their SHA256 values in [the consumption receipt](server-2-consumption.json). Read C-3.2, the full current contracts, native-replies report and inherited Reader corrections. Server backend tree is `8f50339d4b1f4f4c8e5f6dcf9ff1d32bbd4bab7c`; its frontend is unchanged R12. This is a partial server candidate, not a deployment receipt.

The client branch retains its inherited backend tree `42a5b36b0708e8428afd36fa468943a7db7401fe`; no backend or iOS files were merged/authored here. Final assembly must take the reviewed server lineage, including these new routes. No client-only build source is offered for installation.

## Shared adaptation

C-3.2 adds `repliesComplete` and `repliesNextCursor` on native roots, plus exact per-root reply GETs. Existing normalization already preserves both fields; the new pure model tests prove that flattening/thread reconstruction preserves zero-row and legacy-unknown cases. Root `nextCursor` remains independent. No authoritative reply total is invented and no cursor is synthesized for older production.

`useCommentController.js`, `nativeReplyPage.js`, `ReplyContinuation.jsx`, `MainCommentsSheet.jsx` and `NativeWorkDiscussion.jsx` implement:

- Collapsed groups retain the loaded visible count and its current-view disclosure. A starved root has a reachable “View replies” disclosure and separate “Load more replies” control. Each explicit action performs one bounded GET with `limit:20`, the exact opaque reply cursor, and canonical Verse/work/root IDs. An empty filtered page advances only that root's cursor; another explicit action remains available.
- Responses must match the root and contain valid child IDs/ancestry, explicit completeness and a progressing cursor. Canonical IDs deduplicate replies; author projection, ownership and `editedAt` remain intact. The response cannot move another root's row or overwrite a newer acknowledged edit/delete. Root refresh supersedes in-flight reply pages.
- Transient failures retain rows/cursor and expose a real safe-read retry for that same GET. Malformed/access/rate-limited responses follow existing retry policy. Definitive401/403/404 withdraw cached discussion and capabilities; durable create/edit/delete evidence is retained. There is no generic-route fallback, server-cancel call or mutation replay.
- Reply requests have per-root locks, abort signals, visit generation, captured account ownership and current-root guards. Dismissal, unmount and root refresh retire them. Shared composer reset remains separate from root-read retirement so closing Profile's expanded sheet does not cancel its still-owned inline read.

Native Reader/Showcase sheets and standalone recipe consumers share this implementation, including existing Look Into work destinations that use those components. **Profile Verse-publication comments are a distinct Main resource** (`/rora/main/profile/verses/:verseId/comments`, body payload). C-3.2 cannot be applied by substituting a Verse ID for a native work ID. That adapter's160-row read cap/completeness and create-receipt gaps remain open, as documented in U3.

C-4.3/B4-S05: `FeedSection.jsx` now exposes “Load more posts” on an empty filtered page with continuation. It performs one GET per action, uses the server cursor, and stops at exhaustion. A failed empty-page continuation retries the same cursor. The empty state does not falsely declare completion while more candidates remain. Existing nonempty scrolling/sentinel behavior is retained.

C-4.1/4.2 and C-5.1 require no additional identity/media renderer change: S1's exact native coordinates and truthful denial copy remain. The server source now implements private-work Feed admission, exact-Verse persona validation and canonical Reader legacy-avatar projection. These do not grant members access to private works. Server's decoded anonymous approved-gateway JPEG evidence (736×736,60,474 bytes) is carried as server evidence, not an authenticated client/device read. No URL rewrite or Main-avatar substitution was added.

## Focused verification

- Seven changed JS/JSX/test files pass ESLint. FeedSection has the same four `no-unused-vars` findings as immutable starting commit c07effa4: `shareTargetsError`, `sharingFriendId`, `loadShareTargets`, `sharePacketToFriend`. [Exact comparison](server-2-lint.json), [baseline transcript](server-2-feed-lint-baseline.txt). No new lint errors; unrelated historical declarations were not removed.
- `node --test rora-frontend/src/main/feed/nativeReplyPage.test.mjs rora-frontend/src/main/feed/feedBatch.test.mjs rora-frontend/src/main/feed/commentReadFailure.test.mjs rora-frontend/src/main/feed/commentDelivery.test.mjs`: **19/19 pass**, five new meaningful reply-model boundaries plus existing identity/gesture/IME/delivery/read-error checks.
- `assertLegalArtifactIntegrity({verifySources:true})`: **306 bindings pass**, activation=false. Only the client FeedSection binding was rebound. Backend/native/source controls otherwise unchanged.

Browser fixtures use actual components, isolated Axios adapters, empty Vite environment, synthetic accounts/resources and blocked external requests. Simulated mutations never reach production. Chromium uses Playwright CLI; desktop WebKit uses the existing Windows fallback runner.

| Journey | Result |
|---|---|
| [Native continuation](native-reply-continuation.cjs) | Both Reader and Showcase, on sheet and standalone surfaces: collapsed start/reopen; empty visible page; zero-row starved root; explicit old-server unknown; duplicate row/edited projection; transient failure same-cursor retry; independent root/reply cursors. Four surface/recipe combinations pass in each browser. |
| [Reply boundaries](native-reply-boundaries.cjs) | Late response cannot overwrite acknowledged edit or resurrect deleted reply; dismissed old-work read cannot populate the new work; definitive denial withdraws content while preserving uncertain edit bytes. Exactly two isolated PATCHes and one DELETE; no POST/replay. Both browsers pass. |
| [Empty Feed](empty-feed-continuation.cjs) | Initial empty page → candidate-page-2 failure → same-cursor retry → candidate-page-3 → exhausted; four GETs, no automatic scan loop. Both browsers pass. |
| Existing affected WebKit regressions | Native authority/unknown deletion/lost-create receipt for both recipes; Joined Feed in-flight edit/newer draft/dismissal/error geometry; Profile full/inline expansion, canonical publication PATCH, one-controller/no-duplicate-read, IME, collapsed replies, ordinary draft and focus/scroll restoration. All pass. |

Results: [continuation WebKit](server-2-continuation.webkit.json), [boundary and Feed WebKit](server-2-boundaries-settled.webkit.json), [authority and sheet regression](server-2-regression.webkit.json), [final Profile/boundary regression](server-2-final-regression.webkit.json), and the parsed Chromium results in [consumption](server-2-consumption.json). No physical touch/keyboard/caret claim. Account-change rejection is source-scoped through the existing captured recovery owner; this unit did not perform an end-to-end phone account switch.

Server verification is carried, not rerun or promoted to our independent review:115/115 focused cases, Reader canonical16/16, Showcase discussion14/14. Showcase canonical35/36 retains the same R12 inline-RPC source assertion mismatch. Input artifacts retain that comparison. Context-only #90 review is not treated as a newly validated review receipt here.

## Retained failures and limits

`server-2-first.webkit.json` and `server-2-first.chromium.txt` retain a probe-selector timeout: substring `rd-thread` matched the inner `rd-thread-content` instead of the thread wrapper. Whole class-token selection fixes the harness. `server-2-boundaries.webkit.json` retains an assertion that released the held read while the edited text was only in the composer, before PATCH acknowledgment. Waiting for edit mode to exit proves the intended newer-commit race without changing the runtime merge semantics. An initial PowerShell/Python diagnostic print hit cp1252 while printing the lint cross symbol; the baseline transcript had already been saved and the structured UTF-8 comparison completed successfully.

B4-03.3 is locally implemented for these native paths only. Generic/Main completeness, Profile publication pagination/receipts, combined server deployment, independent complete-client review, phone observations and owner acceptance remain open. Existing private Reader restrictions, other avatar surfaces and broader batch units remain tracked. No changes to production data, schema, account sessions, signing or other checkouts. All phone preservation evidence remains historical and untouched.

Reproduce with `prepare-replies-probe.py`, serve Vite from the frontend on127.0.0.1:4194 using `output/playwright/main-batch4-replies/vite.config.mjs`, and run the three new CJS journeys using CLI or `run-comments-browser.mjs`. Existing Profile fixture preparation is needed for its regression. Named Vite/browser diagnostics stopped and CLI logs archived inside that ignored output directory.

Next independent unit remains section1 shared comments coverage/focus using I1, then Messages history, subject to validated peer dispatches. This checkpoint satisfies client-progress, not client-candidate.
