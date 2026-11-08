# Round 2.2.7: canonical image-post recovery

Task android-incorporate-server / android-mw7m3nzt-57q3d, input #2238 cf71f166-3ae2-4b13-8810-7e09ed408a8d. One merge of reviewed bdb7840f89aa1a6c3337fe2edb2416acdc8cbf33 over701c2366ca61bedc8a1c95f558b8d3db810b194d. This is intermediate client-work, not final client-source, installed evidence or owner acceptance.

## Implemented

PS-FUNC-WEB-492 / supersedes PS-FUNC-APP-119: composer-stage-2026-11-01.3 consumer receipts now identify a lost Create without guessing from content or time. The parser checks the version, stored source/slot, canonical integer ID and allowed outcome. Every frozen selected slot must agree on the parent and outcome. A held author's post reads posted and stays normal. Consumed stages after their upload window also recover the canonical post.

A removed or deleted committed parent produces the generic removal/unavailable error island, keeps the original draft and durable terminal receipt, and never sends again on Try again. Explicit Edit draft retires only that exact terminal operation. Other edits, unknown responses and other accounts/destinations cannot unlock it. Legacy published stages without a parent ID and conflicting/incomplete consumption receipts stay fenced. Existing .2 servers remain compatible for same-stage/key retry from stored. An absent row is not a receipt, and a versionless410 can come from an older server for consumed media; neither automatically erases a dispatched request.

Late read/Create answers cannot overwrite a newer local operation. A slow posted answer cannot replace a saved removal. Canonical adoption is durable before the UI accepts it; failed storage leaves recovery protected. Existing same-key/stagedMedia replay and no blind resend remain.

Client unknown-outcome diagnostics use the EXISTING aggregated POST /rora/main/platform/client-errors collector (mainController's mounted route). Only surface pattern, static errorClass/message and build ID are sent, once per UI job. The request never contains the Error, user, operation ID, caption, file name, bytes, URL or provider reason; an account change before dispatch cancels it. Definite refused/removed outcomes do not generate this diagnostic. The client never writes Verse owner logs; server outcomes remain authoritative.

Three input SHA256s match exact Git blobs: composer-stage-contract.json b213fa638201c890a39ab026ea49c9017d40b99a234f111851206a601146db35; migration47 forward9ce11d0d473ccead0306766a3f074aa5e36904476290ea9da7fcd9db210a88b6; server round-227.md6286af56239e3afe0e2c6b8943325612e6bb949d0cea1c62d5bd02011f6e4396. iMac #2241 accepted exactbdb7840f. All backend/admin/shared/iOS/workflow/lockfile bytes are the incoming source's; no Android-written migration or live apply.

## Verification: source and isolated fixtures

- All261 tracked frontend Node test files:2797pass,4existing platform skips,0fail. Final two race guards then pass in132focused cases (overlap, not additive). All15 contract consumer fixtures are exercised, including identical concurrent content with different parents, held/removed/deleted, legacy, expiry, failed reads, wrong account/Verse, disagreement and malformed coordinates. Source/fixture proof, never live WORKS.
- Full tracked frontend ESLint:1961files,0errors,137inherited warnings. Final six edited product modules:0errors/0warnings.
-22actual browser scenarios:10new Aesthetic consumer/unmounted/full-document reload;6existing Aesthetic posting/progress/retry/account;6Aesthetic/Showcase refusal/reload. Zero page errors, external requests or real capture/RTC. Generated one-pixel colour images only. The first run tried composer controls under the persistent island; the final test uses its actual Dismiss control before reopening. One initial in-memory count was invalidated by fixture HMR while editing; the complete stable rerun passes. No forced click or weakened product refusal.
- Real server tests/aestheticStagedCreate117.test.mjs15/15. Actual browser Aesthetic FormData/benign image replay through real stage/create1/1, with in-memory tables and mocked providers. Two parent-module controls fail as expected on exact701c2366, pass here, and never reset/replace the worktree.
- Evidence consumer-full-node.json and batch logs, consumer-final-delta-node.txt, consumer-full-lint.json, consumer-final-lint.json, consumer-browser.json, consumer-posting-regression.json, consumer-refusal-regression.json, consumer-server-fixtures.txt, consumer-aesthetic-payload.txt, consumer-negative-controls.json and consumer-verification.json.

## Remaining limits

492 remains partial/open: after successful acknowledgement, recovered() still consumes the journal and retires its matching draft, and authoredPosts retains only an8-row/10-minute memory cache. Later asynchronous removal/deletion and cache expiry need durable account/destination-scoped reconciliation, retained original draft and a generic error island. The .3 input resolves the server dependency; this is now independent client work. Showcase uses its separate authoritative work receipt/read route. No claim of full492 closure or final client readiness.

Six intermediate binding mismatches remain;351/357 match. Cumulative legal-binding-request.json contains current staged Git hashes. BOUND FILES FINAL:no; no intermediate fold request. activationAllowed=false. Final mobile/Android builds and full required hosted CI await completion and one final binding fold. Historical482/483 and physical results carry as unverified. Server migrations46/47 remain in the future owner-granted release, not applied by Android. iOS766 remains a separate assembly input.

MAIN UI TOUCHED: approved posting island generic removed/unavailable wording only. SWEEP-SOCIAL ledger delta0. Skills:Playwright. No phone, production action, deploy, environment change, email, upload or subagent. Owned fixture Vite5246 is command-verified and stopped before handoff.38 inherited unrelated untracked status rows preserved. All three deployment guards remain false; intermediate commit uses[skip ci].

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release227-consumer-recovery.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release227-client/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
