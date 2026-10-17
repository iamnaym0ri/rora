# S3 — Share avatar contract consumption and decode fallback

2026-10-16. Task `android-incorporate-server`, execution `android-mvasuaju-pxvmh`. Clean start `5fbba5a504bae3fa99c3ed017443ecea2375ebeb`, branch `android/main-batch4`. Implementation [`00776850c5e3504b477a48b20097ec46349889bc`](https://github.com/iamnaym0ri/rora/commit/00776850c5e3504b477a48b20097ec46349889bc); the following checkpoint adds evidence and ledger/index updates only.

## Exact input and compatibility

Fetched server [`59f9d63cee96d30a45591f7d521707f9b9cb038f`](https://github.com/iamnaym0ri/rora/commit/59f9d63cee96d30a45591f7d521707f9b9cb038f), message #94 / `60b2c654-07b3-4717-927e-ed9bceac7980`. All six supplied artifact hashes match [the consumption receipt](server-3-consumption.json). [C-5.2](https://github.com/iamnaym0ri/rora/blob/59f9d63cee96d30a45591f7d521707f9b9cb038f/docs/reports/main-batch4/contracts.md#c-52--share-recipients-permitted-main-profile-pictures-b4-s07) retains the authenticated recipient GET, response envelope, search/ranking, cursors, recipient identity and send protections. `profilePicture` changes from hardcoded null to a permitted Main-profile URL string or null.

The existing `VerseShareRecipients` read and `mergeRecipients` already preserve that string/null field and server order by numeric user ID. U5 already renders both Share friend paths through `ProtectedImage` and the42px circular styles. No route, request payload, mutation, identity substitution or URL rewrite is needed. The general Share path keeps its existing Friends/threads endpoint; this server correction applies to the Verse-post recipient GET.

Final assembly must take the latest reviewed server backend, including this publication's tree `163db0235fe21e42252b81be4becff2e84f13ab5`. This client branch intentionally retains inherited backend `42a5b36b0708e8428afd36fa468943a7db7401fe`; no server runtime was merged or edited here.

## Connected client defect and correction

Contract tracing exposed an unhandled image-decode failure in both Share paths. `ProtectedImage` handles refused protected fetches, but a successful fetch of invalid image bytes yields a blob URL that cannot decode. External image failures also bypass its fetch-state fallback. The global `installMediaFallback` only handles approved-origin `/media/v1/o/` or `/media/owned/` paths, so it does not cover a blob URL or an external origin.

The isolated browsers reproduced `naturalWidth=0` broken images for a protected200 invalid-image body and an external404 invalid-image body. Retained failures: [Chromium](server-3-before.chromium.txt), [WebKit](server-3-before.webkit.json).

`ShareRecipientAvatar.jsx` is a small shared presentation component used by `ShareRecipientPicker.jsx` and the general Share friends/threads rows in `ShareSheetModal.jsx`. It retains `ProtectedImage` and its credentialed delivery. An actual image error replaces the image with the existing circular initials; a new descriptor resets failure state. Unmounting the image uses the existing protected-loader release path. No retry loop, raw-storage fallback or extra identity lookup is added. Null pictures remain initials; protected403/404 responses retain the decoded default-avatar behavior unless that asset itself fails. CSS, search/ranking/pagination, four-row measurement and send/recovery code are unchanged.

## Focused verification

- ESLint passes for all three changed JSX files. `node --test src/platform/protectedMedia.test.mjs src/main/feed/feedBatch.test.mjs`:18/18 pass, including credentialed delivery, refusal/MIME checks, shared fetches, release and account-boundary revocation.
- Three focused journeys pass in each of Chromium CLI and desktop WebKit: the new decode probe; the existing protected avatar probe; the existing recipient-picker probe. These use real client components with isolated API adapters, synthetic media, simulated Capacitor native mode and blocked external traffic. No production requests or social writes.
- New probe verifies valid decoded bytes, protected denial, invalid blob bytes, external failure, null initials, fixed42×42/50% circles, server order and eight total image requests across the two surfaces. No error retry loops. Existing avatar probe verifies six credentialed/no-store requests, allowed bytes and403/404 fallback decoding. Existing picker probe verifies0/1/4/5/27 rows, four-row budget, server search beyond page1, continuation, stale-query isolation and simulated keyboard reveal.
- [Final decode WebKit](server-3-settled.webkit.json); [affected WebKit regression results](server-3-final.webkit.json), whose earlier decode geometry assertion failed before the final probe correction. Successful Chromium results: [decode](server-3-decode.chromium.txt), [avatars](server-3-avatars.chromium.txt), [picker](server-3-picker.chromium.txt). [Verifier](verify-server-3.mjs) asserts the three final passing cases per engine and all exact inputs/source hashes.
- Official `assertLegalArtifactIntegrity({verifySources:true})`:306 bindings match, activation=false. No binding changes required. Backend, both native trees and shared files unchanged. Prior U5 transition/pixel and isolated send/recovery evidence carries; those unchanged paths were not broadly rerun.

Reproduce: run `prepare-share-search-probe.py`, serve the existing empty-env Vite fixture on127.0.0.1:4194, then run `server-3-share-decode.cjs`, `share-avatars.cjs` and `unit-5-share-picker.cjs` through Playwright CLI. The existing Windows WebKit runner accepts the same probes. Run `node docs/reports/main-batch4/android/verify-server-3.mjs` for source/evidence integrity.

### Retained fixture failures

The first external404 fixture returned a valid SVG body; browsers decoded it despite HTTP404, so its error-event wait timed out. Both [Chromium](server-3-fixture-first.chromium.txt) and [WebKit](server-3-fixture-first.webkit.json) runs are retained; the fixture now returns invalid bytes for that failure case. No runtime change was made to force an error from a valid image.

A reused Chromium session registered the initial error recorder twice and sampled before the second image settled ([output](server-3-decode-first.chromium.txt)). The recorder is now guarded, counts unique sources, and waits for React's fallback rendering; a fresh session was used. An exact42px assertion also rejected a fractional transform measurement around41.99994px during sheet entry ([Chromium](server-3-geometry-first.chromium.txt), [WebKit](server-3-final.webkit.json)). The final probe uses the existing avatar probe's0.01px geometry tolerance. The source fix did not change in response to these fixture corrections.

## Server evidence carried, with limits

The server report states77/77 focused service/HTTP/media-consumer tests plus4/4 revocation tests pass. These were read and hash-verified, not rerun or independently reviewed by Android. Its database runtime-role reads and original-media identity checks are distinct from an authenticated recipient API call.

Approved anonymous gateway bytes decoded for Main profiles28 (JPEG60474 bytes736×736),30 (JPEG25315 bytes514×483) and54 (PNG7837 bytes625×313). Profile31 is friends-only: authority allows28 and denies anonymous/30; authenticated bytes were not fetched. Profiles72/74 lack configured pictures and correctly remain null. The server's observed health SHA remains `79b56524cfd64e52d574a683a9f42fef4a7175e9`; the new recipient projection was not deployed by this work.

B4-05.2/.4/.6 now record combined source/local evidence only. Profile31 authenticated phone decode, deployed recipient responses, both phones' crop/fallback observations, preview book/info author avatar and the remaining avatar surfaces stay open. Context-only #100 review news is not promoted to an exact review receipt. No complete-client review, installed correction, owner acceptance, caret or iPhone isolation closure claimed.

No build/install, phone access, production action, protected replay or dependency installation. Named browser/Vite processes stopped and CLI diagnostics archived under the ignored fixture output inside this worktree. Latest consumed server is now59f9d63c; iOS remains71fab499. Next independent client unit remains section1 shared comments coverage/focus using I1, then Messages history, subject to validated peer inputs. This is `client-progress`, not a release candidate.
