# Round 2 — ChatBlock held DM and room submissions

Task android-fix-continue; execution android-mvuejiyu-9zocv.a1; causation #1299 / 30733070-31ab-42b5-a2e1-548a7aed5e87. Exact fetched base: 7aba1f5fea9f9c1bed580d2ca788d07bad69da6d. This containing commit is client-work, not a client-source candidate.

## Disposition and source

PS-SAFE-API-011 remains **open P0**, criterion Apple App Review Guidelines 1.2 / Google Play UGC, pinned 28 October 2026. Its visible ChatBlock direct-acknowledgement/read facet is implemented and fixture verified; PS-3.04 stays in_progress. Android findings.json states remain unchanged because 011 is the server's canonical record.

Start check read context first and confirmed #1299 complete. The original twelve untracked entries remain. Group updates #1297/#1298 were read together. Exact server de0dae8a0e5e246c455c953cc41ed3e87edc679c was fetched to inspect the new .5 contract as context; **not merged and not deployed**. Current product backend/shared tree stays at the input base (f8835044's server territory). No migrations authored or applied.

## Implemented

- ChatBlock's visible DM, named-room and numeric-channel paths parse `202 content_held` with existing strict Verse/thread/room/channel/message identities. Creates appear in a sender-only review panel, not the delivered list; held edits leave the existing message projection intact.
- Own held-list reads survive reload. Removed review entries cause an authorized conversation read; the client does not construct a delivered message from a review decision. Foreign context, malformed/unknown 202, wrong kind and impossible attachment holds cannot clear a draft or manufacture a receipt.
- The submitted text/files/reply stay in the editor while the request runs. Only a confirmed direct response clears those exact selections; ambiguous responses keep them. Fixed refusal copy and a local community-guidelines link use the existing screening outcome helper. Unknown outcomes say delivery/edit is unconfirmed, with no automatic resend.
- Session generation and account/conversation identity fence delayed send/edit callbacks. Reset aborts pending reads and removes cached text for the retired session. A delayed edit cannot reopen a cancelled editor or alter a newly selected conversation.
- The shared headless edit action now refuses to report a held acknowledgement as a saved edit or replace the canonical row. Channel Hub's separate composer and full review presentation still need adaptation; this limited guard returns false and preserves its existing editor. Ordinary headless edits continue to return true.

Only product file changed: `rora-frontend/src/blocks/features/chatBlock.jsx`. Existing routes, mutation payloads, cookie/CSRF handling, authorization and Verse styling stay in use. Tests add a serve-only fixture using the actual ChatBlock; its realtime subscription is replaced with a local inert adapter. Fixture selection does not enter product source or ordinary routes.

## Verification

- **I (fixture):** 19 focused Node tests pass: `node --test src/platform/verseHeldMessages.test.mjs src/platform/heldText.test.mjs src/platform/textScreeningOutcome.test.mjs`.
- **I (browser fixture):** 185 assertions on the actual ChatBlock, using `playwright-cli -s=sweep-chatblock run-code --filename tests/fixtures/platform-sweep-held-chatblock.browser.mjs`. Tests cover all three visible contexts, held creates/edits, reload, release/refusal via canonical reread, read outage/denial, stale read vs newly accepted hold, media refusal, invalid receipts, refused/unavailable/transport-failed edits, late account/conversation responses, ordinary send, and held/ordinary headless edits. Cookie and CSRF presence checked without recording values. Zero external or real API requests. Synthetic account 999 and benign canary text only.
- **C:** four-file lint: zero errors, zero warnings. `git diff --check` passes. Verification script pins all five frontend source/fixture hashes, four prior input artifact hashes, unchanged server/iOS territories, false deploy/legal guards, and retained untracked records.
- **C:** legal guard still rejects exactly Auth.jsx, Login.jsx and oauthErrorCopy.js. No newly bound source changed. Cumulative legal-binding-request.json unchanged; submit only with client-source.
- Screenshot is a **browser fixture**, 1024×768, with the existing verse-surface wrapper and a screenshot-only body background to supply the outer canvas (screenshot.txt); no physical/tablet-device certification. Initial fixture screenshot lacked that wrapper; the final complete run uses it. In the partial shell, the header intercepted a pointer click on the menu (browser-pointer-limit.txt). Final edit checks use the real Tab/Enter menu path. This is an unresolved fixture/pointer-layout observation, not a full-shell regression verdict or a touch pass; carry to physical proof.
- **P2 / D / O:** no new physical, disposable-DB, live, release, store or owner-acceptance proof. No ordinary bundle/APK/install or backend tests claimed. Prior unaffected evidence carries.

Evidence: `evidence/round2-held-chatblock/{node.txt,browser.txt,browser-pointer-limit.txt,screenshot.txt,eslint.json,held-chatblock.png,verification.json,verify.mjs,cleanup.json}`. The final verification also records owned browser/Vite cleanup.

## Unresolved and next

1. Incorporate corrected server .5 at de0dae8a when dispatched, subject to iMac delta review. It proposes exact operation-scope GET, committed/unknown cancellation semantics, final-state metadata, deliveryUnconfirmed, context/cursor reads and no blind replay. This turn adds no withdrawal control or same-key native replay. The current unkeyed lost response remains ambiguous, and surface-only max-50 reads cannot establish complete inventory.
2. Complete Channel Hub's reliable composer/review UI, Reader/Verse profile metadata, Main Look Into/Verse DM and remaining legacy comments; adapt existing clients to .5. No end-to-end 011 claim.
3. Native message editing still needs keyed durable recovery after corrected contracts are incorporated. Returning false for a headless held edit prevents false success but is not its final user experience.
4. Owner's 30 October 904 mutual-consent parent-link decision is recorded. Await server-owned contract first; no invented endpoint, parent verification or new vendor here.
5. Candidate-only binding refresh; independent contract/parity reviews, guarded ordinary build, fresh A16 preservation/install and physical proof remain.

MAIN UI TOUCHED: none. Verse ChatBlock only; headless edit action shared with Channel Hub.
SWEEP-SOCIAL ledger delta: zero. Phone untouched; no fresh preservation read or phone claim.
Skills used: playwright (CLI, snapshots before UI actions, isolated real browser).

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-held-chatblock.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-held-chatblock/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
