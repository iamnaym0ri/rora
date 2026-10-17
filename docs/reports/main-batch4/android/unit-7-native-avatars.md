# U7 / I4 — native persona avatar delivery and decode fallback

2026-10-16. Task `android-incorporate-ios`, execution `android-mvaurzia-ps0st`.

Implemented and locally verified; corrected device rendering remains unverified. No independent complete-client review or owner acceptance claimed.

## Sources and iPhone evidence consumed

Clean start `1c570473b0d106f20758d23c7848929b4032569e`. Implementation [`d85c52005a84b50c61a1dd1015fe6485236eadc7`](https://github.com/iamnaym0ri/rora/commit/d85c52005a84b50c61a1dd1015fe6485236eadc7); subsequent checkpoint adds evidence/report/index/ledger only. The relay handoff pins that checkpoint.

Fetched exact iOS [`b52f373197f1717c21525c644f62a67ce4f393b8`](https://github.com/iamnaym0ri/rora/commit/b52f373197f1717c21525c644f62a67ce4f393b8), message #116 / `c257da51-c980-433a-befb-9ec369b15386`. All four supplied artifact hashes match. [Integrity receipt](unit-7-integrity.json), [verifier](verify-unit-7.mjs), [exact iMac report](https://github.com/iamnaym0ri/rora/blob/b52f373197f1717c21525c644f62a67ce4f393b8/docs/reports/main-batch4/ios/unit-7-avatars.md). Input frontend and backend remain R12; it contains no native runtime contribution to merge.

I4 is native WDA observation on installed R12, iPhone11/iOS27, account28. It establishes:

- Verse303 My Library book/info creator Main28 image fails decode at76pt; credentialed preview GET200 retains the historical descriptor.
- Verse219/work2920/comment151/persona315 fails decode in Look Into44pt and Feed40pt. Native Look Into used a plain image; Feed used ProtectedImage reporting `ready` despite natural0×0. This is account28's persona beyond My Library, not another person's persona.
- Four-work Verse219 remains distinct from three-work Verse228. My Library303/work3452 is a working comparison: one blob decodes736×736 across six mounted nodes, including two collapsed replies/offscreen rows. Six mounted images does not mean six visible comments.
- Historical descriptor hash `d6ad7ae69b030e60c6aff23ea5f586850b26e53e16e8a7f5110acdaf6545408e` matches the prior server Main creator28 and Reader persona315 evidence. Equal media does not merge these identities. Corrected gateway bytes were not fetched on the phone.
- iMac reports24 draft values and full journal/binding hashes preserved, actions0; its published verifier checks sanitized source/provenance consistency, not private screenshots or raw HTTP. Those limits carry here. This turn performed no phone access.

## Shared changes

Added small `ProtectedAvatar` presentation helper over the unchanged `ProtectedImage` loader. It uses the supplied permitted descriptor, marks it as avatar media for existing HTTP-error defaults, handles actual image decode failures with the caller's existing fallback, and clears old decode failure when the source changes. No hostname rewrite, signed URL minting, identity lookup or automatic retry was added.

ReaderDiscussionEntry and ShowcaseDiscussionComment now use it. Those same renderers serve Joined Feed and standalone native discussions, so the native comment adapter, canonical IDs, permissions, edit/reply controls and stores remain unchanged. Existing persona labels/initials and40px Feed avatar boxes are preserved.

LookIntoNativeConversation replaces its plain avatar image with protected delivery and decode fallback, preserving44px phone sizing, sender persona label and attachment rendering. The avatar helper also applies to the component's Channel Hub rows. This unit's browser journeys exercise Reader and Showcase discussion rows; Channel Hub rendering remains an affected-consumer device check.

A connected identity bug was found while tracing this path: MessagesSection passed the viewer's **Main** picture as `selfAvatar`, and a native row without `senderPfp` substituted that picture. Removed both the prop and substitution. Only the native sender projection supplies the picture; missing/withheld self pictures retain the existing `You` initial. Other person's missing persona and former-member states do not borrow a Main identity. A synthetic fixture deliberately passes the obsolete Main picture prop and proves that it is not fetched.

C-5.3 preview creator delivery was already implemented and verified in [S4](server-4-adaptation.md); no additional preview change is needed. Its Main profile navigation remains distinct from native persona navigation. C-5.1 server Reader projection consumed with S2 remains required in the combined backend. The client never repairs historical URLs by rewriting hosts.

## Verification and retained diagnostics

- Focused ESLint passed all five changed runtime files.
- `node --test src/platform/protectedMedia.test.mjs src/main/contracts/lookIntoReturnRefresh.test.mjs`: **32/32 pass**, including native return authority, stale account/Verse reads, mutation gates, protected fetch/abort and shared-media lifetime.
- [Chromium CLI](unit-7-final.chromium.txt) and [desktop WebKit](unit-7-final.webkit.json) pass four journeys each: Look Into Reader/Showcase and actual Joined Feed Reader/Showcase sheets. Nine image/identity cases per journey: permitted protected PNG,403,404, corrupt protected bytes, permitted external PNG, corrupt external bytes, missing self picture, former author and malformed descriptor. [Fixture](unit-7-avatar-fixture.jsx), [probe](unit-7-avatars.cjs).
- Actual PNG decode120×60, correct default/initial fallbacks, phone44px Look Into/40px Feed sizing, source-change recovery on an existing row, native sender names, no Main-image request, exact native discussion GET coordinates and no mutations pass. Four discussion GETs plus two safe recipeState GETs;18 credentialed/no-store protected byte reads. Ten blobs created and purged through the session boundary across the four closed views. External images retain browser caching behavior:26 total byte requests in Chromium and23 in WebKit. No alternate-host or decode retry loop.
- All306 legal source bindings match, activation=false; none covers the changed files, so no binding changed. All112 ledger IDs preserved. CSS, native API normalizer, shared media loader, prior preview fix, backend/native/shared files are unchanged. `git diff --check` passes.

The fixture's failed runs are retained, not app regressions: [initial missing phone ancestry](unit-7-first.webkit.json) used the45px desktop style; [stale fixture response](unit-7-stale-fixture.webkit.json) repeated it because Vite cached a module inside ignored output. The fixture now includes actual phone Messages ancestry and app marker; its own dev server was restarted. [Session mismatch](unit-7-session-fixture.webkit.json) changed the synthetic boundary account without changing AuthContext, correctly preventing Feed reads from committing; the fixture now starts a new generation for its consistent synthetic account. [Row-order assumption](unit-7-order-fixture.webkit.json) expected the same order as Look Into, while Feed intentionally sorts roots; checks now bind each avatar to its comment text. [External-cache assertion](unit-7-cache-fixture.webkit.json) expected26 requests; WebKit reused permitted external bytes, so the final bounded assertion separates the18 protected reads. Matching Chromium failures are retained beside each WebKit artifact. No product runtime change was made in response to these harness issues. Chromium's passing evidence precedes only the final cache-count assertion refinement; all its result values satisfy that assertion too.

To reproduce: copy the fixture to ignored `rora-frontend/output/playwright/main-batch4-native-avatars/fixture.jsx`, use an HTML root loading it, and a local empty-env Vite config with `VITE_MOBILE_BUNDLED=1`, `VITE_BACKEND_URL=https://b4-media.invalid`. Serve Vite dev at127.0.0.1:4197. Run the probe with the existing Playwright CLI, or `node docs/reports/main-batch4/android/run-comments-browser.mjs webkit <label> unit-7-avatars.cjs` for the existing Windows WebKit CLI startup limitation. The probe intercepts `.invalid` byte routes, supplies a tiny PNG, and aborts unrelated external traffic; its Axios adapter refuses mutations. No build/backend service required. Named browser/dev-server diagnostics are stopped and archived after verification.

## Open checks and next work

B4-05.1/.3/.4/.6 remain locally verified only. Installed corrected Reader/preview responses and image decoding, actual other-person persona coverage, friend31 authenticated decode, Channel Hub avatar observation, complete-client independent review and owner acceptance remain open. I4 is recorded only as installed **R12 baseline failure/positive-control evidence**, never as this candidate's proof. Initial caret, keyboard/root isolation, broader affected performance and other incomplete batch units remain open.

Latest consumed server stays `99b30458`; latest consumed iOS is `b52f3731` for this unit's evidence. No backend or native code merged; final assembly must preserve the server's current lineage and legal bindings. No build/install/deploy, phone access or real social action occurred. Next independent work remains shared comments coverage/focus, then Messages history, subject to newly validated dispatches. This is `client-progress`, not `client-candidate`.
