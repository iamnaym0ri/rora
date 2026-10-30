# Round 2: curator and Channel Hub profile refusal feedback

Task: android-fix-continue, execution android-mvv5vuu9-4222k.a1. Base: cfdefc74963acf7d563be86ab6864371f70b26ae (#1320), fetched from origin; all three input artifact hashes verified. This report belongs to its containing commit. The prior settings checkpoint was complete and was not repeated.

PS-SAFE-API-011 remains **open / partially implemented**, with PS-3.04 in_progress. This chunk implements the remaining two profile editors' refusal feedback and validates acknowledgements; it does not certify the whole text filter. Criterion: Apple App Review Guidelines 1.2, pinned 28 October 2026, and OWASP ASVS 5.0.0 L2. No new duplicate register entry; Android findings.json is unchanged.

## Changed client behavior

- Reader curator and Channel Hub member-profile editors show the exact `422/content_refused` message, “This message can't be sent”, with a fixed local community-guidelines link. The link opens separately to keep the editor present; native behavior still needs device review. A `503/text_screening_unavailable` displays the existing retry-later copy. Raw error text and server-supplied links are not rendered.
- Reader's profile PATCH and favourites PUT remain separate writes. The UI acknowledges each independently, preserves edits on a partial failure, and clears the editor only after both valid successful responses. A fulfilled 202 or malformed response is no longer treated as saved. The profile response must identify the current curator; an absent favourites response cannot become an empty saved list.
- Reader synchronously rejects a duplicate submit and ignores an acknowledgement after account retirement, unmount, or Verse generation change. The profile's staged avatar is retained after profile failure; only a confirmed profile save clears its staging marker.
- Channel Hub's existing controller and draft lifecycle remain in place. The transport recognizes exact screening outcomes and requires a normal 200 acknowledgement with a valid revision. Unexpected held/malformed responses retain the draft and say the save could not be confirmed. A contradictory error carrying committed/released evidence is not presented as refused or definitely unsaved. Existing keyed retries, revision conflicts, authority checks and accepted/replayed receipts remain intact.

Changed product files: `rora-frontend/src/blocks/features/reader/{curatorSaveOutcome.js,useReaderRuntime.js,parts/ReaderOverlays.jsx}` and `rora-frontend/src/blocks/features/channel-hub/profile/{profileTransport.js,profileController.js,ChannelHubProfileOverlay.jsx}`. Evidence verification.json binds their exact hashes.

## Server follow-up: curator screening precedes neither storage nor visibility

Source-only finding on merged server eeb1531515f5dc205f9dce9e617fa4d8968caf42, also unchanged in context-only server-work 7b988a028d2315ec7ddf108d9431c6d52a8edfbe:

1. `backend-logic/verseArch/recipes/readerRoutes.js:258` mounts curator PATCH with auth and rate limiting, without the text-screening gate. The member-profile PATCH at line196 does mount it.
2. `backend-logic/verseArch/recipes/readerRuntimeService.js:785` validates the owner and fields, then calls `updateProfileDataForSubAccId` at line866. It does not screen curator text before that write.
3. `backend-logic/verseArch/verseModel.js:614` writes the merged profile at line631, then calls `moderateVerseProfile` at line655 without awaiting it. Its documented fire-and-forget catch logs failures after storage.

This is an uncovered pre-write path under existing PS-SAFE-API-011, not a new feature or a production exploit claim. Server must fix or reconcile it and publish the resulting exact contract. `profile-screening-followup.json` records the evidence and requested integration seam. No server file was edited. No production test was attempted. The 422/503 curator UI proof uses mocked responses; it does **not** assert that this route currently emits those responses.

Channel Hub member profiles already use `textVerdict` before the write (`profileSaveService.js:276`, forwarded by `profileHandlers.js:100`). That service refuses the hold tier too; it does not expose a held-profile operation in contract .6. This chunk adds no invented held namespace. If the server adds either profile to held review, Android must incorporate its exact receipt/recovery contract before candidate publication. A surprising 202 is preserved as unknown, not a working review queue.

## Verification

- I / Node: **76 cases passed, zero failures**: 10 new classifier/transport/controller tests; 22 existing profile controller cases; 35 editing cases; 3 profile transport cases; 6 shared text-screening cases. Node's outer runner counts 19 entries because three contract scripts contain their own cases. Commands and output: `evidence/round2-profile-refusal/node-tests.txt`.
- I / actual-component Chromium: **86 assertions passed**, zero external requests, zero real API requests. Real Reader runtime/overlays and Channel Hub transport/controller/overlay, injected local Axios adapter. Covers exact refusal/unavailability, unrelated errors, invalid acknowledgement, both partial-save directions, duplicate-submit and late-account acknowledgement, canonical success and safe guideline destination.
- I / negative controls: the fixture loads exact base cfdefc749's Reader runtime and Channel Hub transport from git. Both lose refusal copy/link and treat mocked held fulfilment as success; current sources preserve the draft. These are isolated component controls, not an old complete-app build.
- C: eight-file ESLint, zero errors/warnings; diff checks; source/fixture hashes. No changes to backend/admin/shared/legal/server reports/iOS. Three Vercel guards remain disabled; legal activationAllowed remains false. Original twelve untracked entries preserved.
- check_go(android-build) permitted the local serve-only Vite fixture for this execution. No ordinary app build. Owned Vite4238 and Playwright sweep-profile sessions closed after verification.
- Skills used: playwright. Screenshot: `evidence/round2-profile-refusal/profile-refusal.png` (desktop fixture only). P2 / installed / live / D / O: none.

## Remaining work and preservation

MAIN UI TOUCHED: none. Only Verse profile editors changed. SWEEP-SOCIAL ledger delta: none. No phone use, install, real social mutation, environment change, migration, deploy or owner-acceptance claim. The existing phone checkpoint in context.md carries unchanged.

Curator and Channel Hub profile drafts remain editor-local; this chunk does not add restart persistence or a held status endpoint. Ordinary unknown curator PATCH has no existing keyed receipt; no automatic retry was added. Production screening coverage, complete held-review integration where required, independent review, ordinary build and both phones' physical checks remain prerequisites to closing 011. Five existing cumulative legal-binding mismatches remain; no changed file in this chunk is bound. No intermediate refresh requested.

Continue the 011 Channel Hub reliable composer/review, MainLookInto/VerseDM and legacy comments. The 904 request was received (#1316/#1318); server-work7b988a02 is context only, not a newly dispatched consumable source. Build its screens after the remaining011 chain and exact server-source. A client-source candidate still needs the one cumulative legal-binding refresh, ordinary guarded build and A16 proof, followed by server contract review and iPhone parity. No owner action is needed for this chunk.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ this containing commit.
