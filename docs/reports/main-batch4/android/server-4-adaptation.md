# S4 — Verse preview creator avatar contract

2026-10-16. Task `android-incorporate-server`, execution `android-mvatsvq8-tch0g`.

Implemented and locally verified. No complete-client independent review, installed correction, deployment or owner acceptance is claimed.

## Exact sources

- Clean start: `175c8c0745da13e2b5ce9078366b059f4e43b679`, `android/main-batch4`.
- Implementation: [`78e9ac7304a260f1adc7dd9599d92a56b07d5409`](https://github.com/iamnaym0ri/rora/commit/78e9ac7304a260f1adc7dd9599d92a56b07d5409). The following checkpoint adds reports/evidence/ledger only; its exact commit is pinned by the relay handoff.
- Consumed server #105, message `8803e11a-b39a-4572-9198-b462d3fdb3d7`: fetched exact [`99b30458b3574cf52412f2976a231bba22259b4c`](https://github.com/iamnaym0ri/rora/commit/99b30458b3574cf52412f2976a231bba22259b4c). All five supplied artifact hashes match; [consumption receipt](server-4-consumption.json), [offline verifier](verify-server-4.mjs).
- C-5.3 in [exact contracts](https://github.com/iamnaym0ri/rora/blob/99b30458b3574cf52412f2976a231bba22259b4c/docs/reports/main-batch4/contracts.md); [server investigation](https://github.com/iamnaym0ri/rora/blob/99b30458b3574cf52412f2976a231bba22259b4c/docs/reports/main-batch4/server/preview-avatar.md). Input implementation `55760459417c14598216eb47204d874d8af2cb49`.

## Result and boundaries

`VersePreviewPage.jsx` previously rendered the creator picture using a plain image. It now uses the existing `ProtectedImage` credentialed fetch/blob delivery in the bundled app. This is the creator/owner's permitted **Main profile** picture from `author.avatarUrl`, not a Verse persona. The existing `/profile/:username` navigation is preserved, including encoding. No name-based lookup, object rewriting, alternate host or new API request was introduced.

The local helper retains the existing initial-letter fallback for missing/non-string URLs and additionally uses it after actual decode failure, including external-image errors. Protected HTTP denial/missing-byte failures use the existing default profile avatar. The helper is keyed by current preview scope, author identity and descriptor, so old decode state does not follow a new source. Entire-author absence remains absence. CSS is unchanged: a circular 76px image on phone layouts and 38px on desktop, with `object-fit: cover`.

The existing account/Verse/invite request guards remain intact. Synthetic delayed GETs confirm that a prior Verse response, or an older account response to the same Verse, cannot restore the old author or begin fetching its image. Existing shared media ownership remains unchanged: unused blobs have a 60-second cache grace period, and account changes immediately purge that cache. This unit does not redefine media authority, preview admission, invite behavior, ranking, other avatar surfaces or social mutations.

## Verification

- `npx --no-install eslint src/pages/VersePreviewPage.jsx`: passed.
- `node --test src/platform/protectedMedia.test.mjs src/main/contracts/phoneShellMenu.test.mjs`: **14/14 passed**. Includes byte denial/type, one fetch shared across consumers, abort/release/account boundaries and unchanged preview actions.
- [Chromium final CLI journey](server-4-final.chromium.txt) and [desktop WebKit journey](server-4-second.webkit.json): passed. Both run the real preview page against a synthetic Axios adapter and intercepted `.invalid` byte origins; other external traffic is aborted. [Fixture](server-4-fixture.jsx), [probe](server-4-preview.cjs).
- Eight image cases per browser: permitted protected PNG, 403, 404, corrupt protected bytes, permitted external PNG, corrupt external bytes, null and malformed descriptor. Actual rectangular PNG decode succeeds at 120×60. Every phone image/fallback remains 76×76 and circular; permitted bytes retain cover crop. There are seven byte requests before the two separate layout checks, with no alternate host or retry loop. Protected fetches use `credentials: include` and `cache: no-store`.
- Main-profile navigation, no-author/404-preview, duplicate display names with distinct IDs, stale Verse/account GETs, recovery from prior decode failure, three created blobs purged on synthetic account reset, embedded/standalone phone and desktop dimensions all pass. All synthetic API calls are GETs. These account changes affect only the isolated browser fixture.
- All **306 legal source bindings match**, activation remains false. No client binding covers this file; none changed. `git diff --check` passes; all 112 ledger IDs preserved. Backend, both native projects, shared files, media loader and CSS unchanged.

Retained harness corrections: [first Chromium timeout](server-4-first.chromium.txt) expected immediate release after unmount, overlooking the existing 60-second shared-cache grace; the final check uses the account purge boundary. [First WebKit assertion](server-4-first.webkit.json) and [diagnostic](server-4-diagnostic.webkit.json) exposed SVG natural-size variation (148px rather than 120px at the current CSS size); the fixture now supplies a deterministic PNG. [Second Chromium pass](server-4-second.chromium.txt) contains duplicate instrumentation records because CLI init scripts accumulated; the final run uses a fresh browser and a recorder guard. [Reused desktop viewport failure](server-4-viewport-harness.chromium.txt) was a harness precondition error; the probe now explicitly sets its initial phone viewport. No runtime code changed in response to these harness issues.

To reproduce locally, copy `server-4-fixture.jsx` to ignored `rora-frontend/output/playwright/main-batch4-preview/fixture.jsx`, serve an HTML root with that module using Vite dev on `127.0.0.1:4196`, and use a local empty-env config extending the repository Vite config with `VITE_MOBILE_BUNDLED=1`, `VITE_BACKEND_URL=https://b4-media.invalid`. Run the probe via Playwright CLI `run-code --filename=../docs/reports/main-batch4/android/server-4-preview.cjs`, or the existing `run-comments-browser.mjs webkit <label> server-4-preview.cjs` fallback for Windows WebKit startup. No app build or backend service is needed. The probe generates its small PNG in memory; it sends no files or mutations. Named local diagnostics are stopped after verification.

## Carried server evidence, assembly and open checks

Server evidence is carried from the exact source, not independently rerun here: 45/45 focused cases; permitted creator28 object `0f525528-38e1-43f4-964e-196c8173af16` decoded as JPEG 60474 bytes, 736×736; Verse303 maps to creator28, Verses219/228 to creator50 with no configured Main picture; anonymous Verse218 preview is denied. Server read-only production observations used deployed `79b56524cfd64e52d574a683a9f42fef4a7175e9`, not its new candidate. See the input report for authority and exact fixture details. Context-only #112 review-pass is not a new validated review artifact in this task.

Final assembly must take the current server backend lineage, including this input's tree `0a35cda367195c2df4b9fd131878f5b99168ceb0`, and its two backend legal binding changes (shared tree `e60586eaf14175d12d0a8b3f01cfa9ce32d4cf1f`). This client branch deliberately retains its inherited backend tree `42a5b36b0708e8428afd36fa468943a7db7401fe`; it must never replace the server candidate. No backend/native/shared merge or authoring occurred here.

B4-05.3/.4/.6 are locally verified only. Authenticated installed creator projection/decode, both-phone book/info rendering, denied phone behavior and independent complete-client review remain open. Profile31 authenticated Share decode remains open from S3. Physical keyboard/root isolation/initial caret, other incomplete units and owner acceptance are unchanged. No phone access, install/build/deploy or real social action occurred.

Latest consumed server is now `99b30458`; latest consumed iOS remains `0f5dcf68`. Next independent unit is the remaining shared comments coverage/focus work, then Messages history, subject to validated peer-source dispatches. This is `client-progress`, not a complete client candidate.
