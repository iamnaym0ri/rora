# Release 2.2.5 W-06: shared and Android link aliases

Phase 3 client-work; base `53d49f457d1f556aa2a915886e7625e5b7861e4e` (#1896). Execution `android-mw1eeqf1-ebe8r.a1`. Current source is the commit containing this report. Criteria: owner walkthrough 2026-11-03 W-06, directive #308 and the W-06 www follow-up to iMac #1869; carried PS-SEC-ANDROID-417 / R-020 (MASVS v2.1.0, ASVS 5.0.0 applicability).

## Result and scope

**Implemented, fixture verified:** the shared bundled client accepts the exact `https://www.rorasocial.com` origin alongside bare and app hosts. Android declares www in the existing auto-verified website product-path filter. The new alias now reaches the existing document-owned cold/warm delivery pipeline. Five focused fixture failures reproduce the missing alias on the unchanged base and pass after the fix.

**Still partial overall:** Android and iPhone physical cold/warm opening, the final release identity and association response verification remain pending. This does not claim installed behavior, independent review or owner acceptance. PS-SEC-ANDROID-417 stays fixed-unverified, including its older packaging limitation; supersedes R-020 is carried, not closed. PS-3.11 stays in_progress.

## Changes

- `rora-frontend/src/platform/native.js`: one exact associated origin added. Existing configured-origin support and duplicate removal remain. No hostname replacement or wildcard domain was introduced.
- `rora-frontend/android/app/src/main/AndroidManifest.xml`: www shares `/app` and `/s/`, `/p/`, `/verse/`, `/join/`, `/profile/`, `/main/`, `/showcase/` with the configured website host. HTTPS, VIEW/DEFAULT/BROWSABLE, autoVerify and singleTask remain. The existing custom-scheme OAuth/content handoffs remain.
- `src/platform/appLinks.test.mjs`: executes native.js with fixture build env and the actual URL policy/link owner/dispatcher. Exercises all three origins, exact-origin and route refusals, query filtering, cold and warm delivery, duplicate events, intentional later taps, account/target acknowledgement and browser escape.
- `scripts/mobile/config.test.mjs`: checks the Android www intent declaration and its bounded paths. Gradle also merged the actual manifest successfully.

The existing URL parser was inspected before the edit and is unchanged. It still refuses non-HTTPS aliases, credentials, API/untrusted/lookalike origins, nonstandard ports, hashes, malformed numeric post IDs, duplicate post query values and encoded traversal. Consequential query keys are removed by the existing allowlist. `rora_web=1` remains a browser escape, canonicalized to the configured site origin. Native content reads still require the existing session/target acknowledgement and server authority; tests do not grant content access. NativePlatformBridge, nativeLinkOwner, OAuth, request/response contracts and Main rendering did not change.

## Verification (I/C)

| Check | Result | Limit |
|---|---|---|
| Exact input fetch + artifact hashes | 7/7 match at 53d49f457 | Remote commit fetched; prior handoff delivered |
| New runtime fixture before fix | 5 failed, 1 passed | Missing www reproduced; negative URL controls already passed |
| Focused Node tests | 36/36 pass, 0 skips | appLinks, nativeBoundaries, nativeLinkOwner, contentLinks, mobile/config |
| Focused ESLint | 0 errors, 0 warnings | native.js and the two changed test files |
| Android manifest build | check_go allowed; Gradle exit 0 | `:app:processDebugMainManifest --offline --no-daemon --console=plain`; default debug identity com.rorasocial.trial, not a release artifact |
| Merged XML inspection | www exact HTTPS host, autoVerify=true, all seven prefixes + /app, singleTask | Actual merged XML, not the OS resolver or installed verified-domain state |
| Legal source integrity | 356/357 exact; activationAllowed=false | Only inherited FeedSection mismatch; no new bound-file edit |
| Dependency lock/deploy guards | Lock unchanged; all three git.deploymentEnabled=false | No dependency, persistent environment or deployment changes |

The local toolchain setup applied only inside the build process. Gradle's existing deprecation warning is retained in the committed log (line endings and trailing spaces normalized; raw local output hashes recorded in verification.json). The single-use Gradle task finished. No APK or AAB was produced, signed or installed. The ordinary frontend build was not repeated: #1896 already stopped at the intact FeedSection legal guard, and its sole mismatch remains exactly unchanged. No new ordinary bundle or exact-head CI result is claimed. The cumulative binding request carries the required FeedSection SHA-256 `a41e52ffbc37518c2b0adca33702475fc2721970ddf40a19ed952317ec12617b`; no intermediate fold requested. **BOUND FILES FINAL: no** for the whole 2.2.5 package.

## Server and release dependencies

Grouped updates #1894/#1895 were read once with the delivered #1896 receipt. Server checkpoint `33fc8a054aacfbb04d5e8fa3a8ee87f7eb751490` is partial W-10 Hub GIF staging, with no new W-06 contract needed here. No server merge. `HUB_PROVIDER_GIF_RELEASE.enabled=false` remains until reviewed combined incorporation.

Server's scheduled W-06 work must serve `/.well-known/assetlinks.json` (and AASA) directly as 200 JSON on www as well as bare/app hosts; current www response is not newly observed in this turn. Certificate facts carried from committed evidence, not a fresh key read:

- Android package for release: `com.rorasocial.app`.
- A16/dev certificate SHA-256: `28:83:AC:87:42:82:3C:A3:E6:4E:99:75:97:C4:C6:DE:5F:CA:8B:08:05:2B:01:18:07:84:17:44:A2:8B:15:56` (`evidence/release224-installed/signature.txt`).
- Upload certificate SHA-256: `8A:CE:A3:D4:E8:0E:7B:72:88:CA:83:3F:50:3F:B9:AF:E1:32:F0:82:31:EA:E7:BC:AE:5B:2B:A7:E5:80:23:72` (`evidence/social/signature-coverage.json`, Phase 1 AAB receipt).
- Current local public assetlinks source contains the dev certificate but not this upload certificate. The scheduled server W-06 association update must include the upload certificate too. Android did not edit the server-owned association delivery in this chunk.
- Play App Signing certificate: **UNKNOWN (owner supplies at store time)**. Upload signing is not Play's signing identity; no console step requested now.

The iMac's native d2c298e7 contribution and server review #1874 carry. Its ONE physical parity on the final fix client-source still covers cold/warm frames; Android physical App Links checks await the final approved install and matching server association files. No early iPhone action.

## Preservation and next work

MAIN UI TOUCHED: W-06 approved Main-to-app link routing seam only; no visual, copy or control edit. SWEEP-SOCIAL ledger delta: 0. No device access, phone lock, social mutation, upload, production read/write, install, user email or reversal. Historical A16 R2.2.4 session/drafts/recovery evidence remains untouched; future device work requires fresh preservation. All 16 pre-existing untracked paths preserved; explicit staging only.

Skills used: none; source/configuration/runtime fixtures only. Next: W-13/W-14 preview-author/creator controls, then remaining walkthrough and carried checks. W-18 call UI stays last, after the final fix client-source; no live calls/video.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-links.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-links/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
