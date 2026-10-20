# MAIN-B5 round 2 final report: R3 `c61133d3` (batch verified)

**Status: BATCH VERIFIED** for R3 `c61133d3176fd063ba97c455ebded0f5de874ad4`.
- **Production runs R3.** The website deploys from R3. The API runs `52412cee`, whose backend code is identical to R3's. D8, D9 and D10 are applied and verified.
- **Both phones run R3,** each installed once, in place, with every legitimate draft preserved.
- **The R `52412cee` release findings are closed:** A1, A2 and the owner's extras pass physically on both phones.
- **What is not fully verified:** Android link-destination proof is partial (L1), and the owner's own checks are still due (§5).

**No agent claims owner acceptance.** The server agent wrote this at `server-verify` (execution `server-mvg3rova-ln0uj`, 2026-10-20). It supersedes the interim report for R `52412cee` (`ba2d33db`).

## 1. Production and installs, bound to R3

| Layer | Evidence (read-only, re-read 2026-10-20T03:09Z) | Bound to R3 |
|---|---|---|
| Combined R3 | `server/main-batch5-r` `c61133d3`. It is R `52412cee` (server `58fd97c7`, iOS `6a5282e0`, client `02929ff8`) plus client `04d828ef` (iMac pass #464: A1, A2, owner extras), with docs-only commits after it. #466. | — |
| Database | D8, D9 and D10 applied 2026-10-19 under the owner's grant ([receipt](server/evidence/release-application-round2.md)). The verify script reads 21/21 `t`, byte-identical at #454 and #469. The D9 and D10 function definitions are the reviewed result. | yes |
| API | Railway `446995f5` from `52412cee`, the only active deployment. `/health` reports `52412cee`, ok, 14/14 workers. `backend-logic`, `shared`, `infra`, `embed-worker` and the admin portal have **tree-identical** code at `52412cee` and R3 ([#469 verification](server/evidence/deploy-verify-r3/deploy-verification-r3.md)). | yes, by tree equality |
| Website | Vercel `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W`, with `gitSource.sha` = R3, on both hosts ([receipt](server/evidence/release-application-round2b.md), #469). The served build contains R3-only code. | yes |
| Android | One `adb install -r` at 02:09:13Z. APK `0562f191…` equals the pulled installed APK; signer `2883ac87…`; `com.rorasocial.app` 1.0.0/2. 160/160 synced assets and 158/158 mobile-dist files match. Source trees in `build-verify.json` equal R3's: `rora-frontend 03435257`, `src 1db2efc0`, `android 406850ec`, `ios 0ca57431`, `backend-logic c11fbb69`, `shared 64131196`. ([receipt](https://github.com/iamnaym0ri/rora/blob/c994a343920ca56d7577f3c9a7febeb5d41c2d3c/docs/reports/main-batch5/android/release-r3-c61133d3.md), #473) | yes |
| iPhone | One CoreDevice in-place install at 02:06:54–59Z. ZIP `5c43c0c2…`; original certificate `f71de1df…`; `com.rorasocial.app` 1.0.0/1. 160/160 installed files match. `inputs.json` trees equal R3's (`src`, `ios`, `backend-logic`, `shared`, `infra`, portal, `vercel.json`, `.well-known`). ([receipt](https://github.com/iamnaym0ri/rora/blob/fd1423a122bca43e331d1c5ee43afdd7a35e6e8a/docs/reports/main-batch5/ios/release-c61133d3/report.md), #472) | yes |

**The receipt artifacts re-hash as published:**
- Android report `ff8106e0…`, receipt `155165a2…`;
- iPhone report `9c82294c…`, receipt `a877b5c9…`.

**Same R3 on both phones.** The two mobile bundles share 104 of 160 files byte for byte: CSS, images, fonts and the vendor chunk. They differ in `index.html`, the entry chunk and the chunks hashed from it (Android `index-NQALGmRe.js`, iPhone `index-BbGsNwb8.js`). The cause is now identified in the published build environments: Android builds with `VITE_MOBILE_SITE_ORIGIN=https://app.rorasocial.com` and build number 2, while the iPhone builds with `https://rorasocial.com` and build number 1. The `app.` prefix (4 bytes per occurrence) is consistent with the 8-byte text-total difference (8,086,375 against 8,086,367). It is a configuration difference, not a source difference; see audit mismatch M1.

**Preservation.**

| Phone | Account | Drafts and actions | Unchanged across | Journal |
|---|---|---|---|---|
| iPhone | 28 | 31 drafts + 3 failed actions = 34 rows | 4 snapshots, 02:01–02:17Z | `c88680ff…`; equal to the previous release's |
| Android | 30 | 15 drafts | 4 snapshots, 02:06–03:01Z; whole rows, storage, session and push | `5e762f3b…` |

Neither phone was uninstalled, cleared, logged out or account-switched, and no social write was made.

## 2. The R `52412cee` release findings (#460): outcome on R3

| # | Outcome | Evidence |
|---|---|---|
| **A1** keyboard, B5-2.06.2 | **Fixed** (client `04d828ef`) | **Android (Samsung):** three 56 px rows in a 170 px list, Send visible, inner-only scroll 0→107.7 with the outer sheet fixed. **iPhone:** three 56 pt rows, Send bottom 498.109 inside a 508 viewport, inner scroll 0→108, outer fixed. Both on R3. |
| **A2** share-sheet stacking, B5-2.11.2/12.2 | **Fixed** | **Android:** the child sheet sits above its parent (z 3200 against 1900); the parent is inert, focus is in the child, and Back closes only the child. **iPhone:** the same for Reader and Aesthetic nested share. Both on R3. |
| **E1** owner extras | **Fixed, reviewed (#464), installed** | Round 40 px X with a 1 px white border and centred icon. Centre open/load-resize/close motion: 56 native frames on the iPhone, recorded on Android. Saved ellipsis opens Report/Unsave, observed without selecting either. Both phones. |
| **L1** Android link destinations | **Partially verified** (carried) | **Android, warm, from Samsung Notes:** `/s/profile/rora` → profile; `/s/verse-post/3449` → the Reader centre; `app.rorasocial.com/s/verse/303` → Verse preview. **Not exercised on Android:** Main `/s/post` links, the custom scheme (Samsung Notes leaves `roratrial://` as plain text), cold starts and chat apps. adb VIEW is blocked by policy and was not retried. **iPhone:** 8/8 warm and cold, including `/s/post/72` and `roratrial://link/s/profile/rora`. |
| **H1** Android draft drift | **Owner question** (carried) | The historical 16-draft baseline against the 15 found fresh: one Look Into Aesthetic draft was absent and two rows differed **before** the R `52412cee` install. Every install since preserved the actual 15. Nothing was restored or deleted. |

## 3. Result for every B5-2 ID

Key:
- **Status** is one of: **Fixed**; **Fixed (owner check due)**; **Partially verified** (implemented and reviewed, but verification incomplete); **Deferred**; **Audit mismatch**.
- **Rev** = independent review. Client: iMac #440, #446, #464. Server: iMac #417, #423, #428, #434. Native: server #427.
- **Android R3** and **iPhone R3** = installed R3 and observed physically on that phone. "Installed" = present in R3, not freshly exercised. "(R)" = observed on R `52412cee` (#458, #457) in code that R3 does not change.
- **Unverified / limits** = unverified, carried limits and owner checks.

| ID | Status | Implemented | Rev | Android R3 | iPhone R3 | Unverified / limits |
|---|---|---|---|---|---|---|
| 01.1 | Fixed | android `6f359a83` | client | Reader Share opens the common sheet; A2 fixed | A2 fixed (Reader, Aesthetic) | other renderers not re-observed on device |
| 01.2 | Fixed | android | client | static 1 like / 2 discussions | installed | — |
| 01.3 | Fixed | android | client | installed | installed | Aesthetic overlay not physically observed on R or R3 |
| 01.4 | Fixed | android | client | installed | installed | not physically observed |
| 02.1 | Fixed | android; server contract unchanged | client | not exercised (U3) | not exercised (U3) | live parallel send never run by design; isolated fixtures |
| 02.2 | Fixed | android | client | not exercised | not exercised | same |
| 02.3 | Fixed | android | client | installed | installed | not physically observed |
| 02.4 | Fixed | android | client | installed | installed | not physically observed |
| 03.1 | Fixed | android (official artwork) | client | six-button row (R) | installed | — |
| 03.2 | Fixed | android | client | paper airplanes (R) | installed | — |
| 03.3 | Fixed | android | client | installed | installed | not physically observed |
| 03.4 | Fixed (best effort) | shared JS `performExternalShare` copy-first on both phones; iOS native fallback `e42c4e4c` | client, native | absent IG/TikTok/Discord → chooser, cancelled; IG "Copied" (R) | IG, Discord, TikTok copied then opened, normal return; Share to cancelled (R, #457) | Android installed-app chat pickers unexercised (apps absent); X not exercised; no delivery claimed |
| 04.1 | **Partially verified** | server (crawler rule, `roratrial://link` contract) + android, imac | server; live #454, #469 (in-app UAs → app path) | **L1**: 3 warm Notes cases pass | **8/8 warm + cold** | L1 gaps; chat-app taps: owner |
| 04.2 | Fixed (owner check due) | server + android | client, server | installed | installed | signed-out sign-up holding the link: owner |
| 04.3 | Fixed (owner check due) | server (generated previews) | server; live cards and 1080² JPEG (#454, #469) | — | — | each chat app's unfurl rendering: owner |
| 04.4 | Fixed | server (G1/G2) | server #423 R4 and others | — | — | proved at the API with fixtures; no live private content created |
| 05.1 | Fixed | android | client | card share opens Verse sheet (R) | installed | — |
| 05.2 | Fixed | android + server | client, server | Rora star/name, 28 members, static stats, no Preview (R) | installed | anonymous variant: API only |
| 05.3 | Fixed | android | client | external first (R) | installed | — |
| 05.4 | Fixed (owner check due) | server + android | server; live Verse card | `app.rorasocial.com/s/verse/303` → preview | `/s/verse/303` → preview, warm + cold | chat-app unfurl and tap: owner |
| 05.5 | Fixed | android + server | client, server | installed | installed | DM Verse card not physically observed |
| 06.1 | Fixed | android | client | banner, external first (R) | installed | — |
| 06.2 | **Fixed** (A1) | android + imac | client #464 | **PASS** | **PASS** | — |
| 06.3 | Fixed | android + server | client | installed | installed | DM profile card not physically observed |
| 06.4 | Fixed (owner check due) | server + android | server; live profile card | `/s/profile/rora` → profile | warm + cold → profile | chat-app unfurl: owner |
| 07.1 | Fixed | android | client | Joined/Library layouts (R) | installed | Owned card not observed (none owned); tablet n/a |
| 07.2 | Fixed | android + server | client, server | stats, overlays open (R) | installed | like toggle not exercised (U3) |
| 07.3 | Fixed | android | client | Enter/Preview (R) | installed | — |
| 07.4 | Fixed | android | client | outline stars (R) | installed | favourite not toggled (U3) |
| 07.5 | Fixed | android | client | n/a (phone) | n/a | tablet/desktop: fixtures only |
| 08.1 | Fixed | server | server | live counts (R) | installed | reciprocal writes: API fixtures only (U3) |
| 08.2 | Fixed | server | server | Aesthetic engagement, read-only (R) | installed | writes: API fixtures |
| 08.3 | Fixed | server | server #417, #434 | installed | installed | API fixtures (member, non-member friend, non-friend, blocked); live read path `read_only` for a never-joined viewer (#454). **Decision:** banned members cannot write (server reading of "ever joined") |
| 08.4 | Fixed | server + android (+ Verse-lane command-panel mount) | client, server | installed | installed | not toggled on device (U3) |
| 08.5 | Fixed | server + android | client, server | installed | installed | one count per tap: isolated evidence |
| 09.1 | Fixed | server | server | installed | installed | API fixtures only |
| 09.2 | Fixed | server + android, imac | server #417, #423, #428, #434 | installed | installed | API fixtures only (no live anonymous fixture) |
| 09.3 | Fixed | android + server (D10 live) | client, server | installed | installed | no live upload (U3) |
| 10.1 | Fixed | server | server | Predefined → Public (R) | installed | live read path order (#454) |
| 10.2 | Fixed | server | server | Library read (R) | installed | — |
| 10.3 | Fixed | android + server | client, server | populated Library / empty Owned (R) | installed | — |
| 11.1 | Fixed | android | client | installed | installed | DM chat matrix not physically observed |
| 11.2 | **Fixed** (A2, E1) | android | client #464 | Reader centre via Saved, nested share PASS | Reader and Aesthetic centre, nested share PASS | DM-thread centre path not freshly observed |
| 11.3 | Fixed | android + server (D9 live; open seat only) | client, server #423, #428, #434 | installed | installed | DM Join/Preview/Cancel prompt not physically observed |
| 12.1 | Fixed | android + imac | client | installed | inner 0→106, outer fixed (R, #457) | Android not physically observed |
| 12.2 | **Fixed** (incl. E1) | android + imac | client #464 | Saved ellipsis Report/Unsave; tile swipes (R) | Saved ellipsis; swipe and centre (R) | — |
| 12.3 | Fixed | android + server | client, server | installed | installed | no settings write on device (U3) |
| 12.4 | Fixed | android + imac | client | own-profile pull (R) | own and other pull (R) | Android other-profile pull not exercised |
| 13.1 | Fixed | android | client #464 | Saved Report entry present (no report sent) | the same | report form opened in fixtures only (U3) |
| 14.1 | Fixed (no change) | android | client | unchanged | unchanged | — |
| P.1 | **Partially verified** | android + server, imac | client, server (preview cache and concurrency 2; batched card reads, no N+1) | motion recorded | 56 native frames, no jank observed | qualitative; no frame-time certification |
| R.1 | Fixed | server | client #440, #446, #464; server #417, #423, #428, #434; native #427 | — | — | — |
| R.2 | Fixed | server | #450, #466; owner-applied (`2d31d809`, `21d17b96`) | — | — | — |
| R.3 | Fixed | server | #454 (R), #469 (R3), before each install | — | — | — |
| R.4 | Fixed (with H1) | android, imac | — | exact R3 once; 15 preserved | exact R3 once; 31 + 3 preserved | **H1** (owner); brief counts 16/32 superseded by actual 15 / owner's 31 (M2) |
| R.5 | Fixed | all | — | no uninstall, clear, logout, switch or social write | the same | — |
| R.6 | Fixed | all | no Verse-lane commit in R3 (`origin` has no `verse/*`) | — | — | contacts in §4 |
| R.7 | Fixed | server | this report | — | — | — |

**Deferred (not in this batch, by owner direction):** sharing posts inside a Verse, and the extra in-Verse share section ("later on"). The X fallback question (whether X should fall back to Share to like the other apps) is deferred to the owner; round-1 behaviour is retained.

## 4. Audit mismatches and Verse-lane contacts

**Audit mismatches** (none blocks; each recorded for the owner):
- **M1, mobile site origin:** Android release builds use `VITE_MOBILE_SITE_ORIGIN=https://app.rorasocial.com`; the iPhone and `docs/mobile` use `https://rorasocial.com`. Both hosts serve the same site and are associated domains, and Android link taps reached the app from both hosts. It explains the cross-phone JS difference. Align the two, or record it as intentional, in a later batch.
- **M2, preservation baselines:** the brief's R.4 counts (Android 16, iPhone 32) are superseded. The iPhone count is 31 per the owner (#443). The Android count is the actual 15, with H1 open.
- **M3, receipt hashing:** the round-2 release receipt hashed the association files by its own method (`4dc11fc7`, `564ab15d`). The served raw bytes equal R's files (`ef68f6b2`, `25eec099`), and the R3 receipt uses raw bytes.

**Verse-lane contacts in R3** (declared; no Verse-lane branch, worktree or commit used):
- `backend-logic/verseArch/verseService.js` (B5-2.09.2): member-rail owner mask and preview author anonymity.
- `backend-logic/verseArch/verseModel.js` (B5-2.10): Library shelves.
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx` (B5-2.08.4): one import and one owner-only mount of the Main members-only setting.
- The Showcase cover route (B5-2.11.3): a Main route calling the Verse lane's exported `resolveDelegatedImageTarget`; no Verse file edited.
- The recipe renderers are reused through Main wrappers (B5-2.01, 2.11).
- The R3 client delta and the owner extras touch no Verse-lane file.

## 5. Owner checks still due (natural recheck)

1. Tap shared links **inside chat apps** (Discord, WhatsApp, Instagram, TikTok, Messages), **cold and warm**, on both phones: a post, a Verse post, a Verse and a profile. This also completes L1 on Android, including a Main `/s/post` link and a cold start.
2. Look at each chat app's **unfurl** for a profile, a Verse and a post link.
3. On the **website signed out**, open a shared link, sign up, and land on the content.
4. Decide the **X fallback**.
5. Look at the **admin portal** (unchanged in round 2).
6. Confirm **H1**: was the missing Android Look Into Aesthetic draft your own action?
7. Natural use of the round-2 surfaces on both phones:
   - share overlays and parallel sends;
   - Verse cards (like, comment, share, the star);
   - comment access and anonymous Verses, ideally with a second account;
   - the Library sections;
   - shared posts in DMs (centre, Join/Preview prompt);
   - the Saved tab (swipe, ellipsis, round X);
   - pull to refresh.

## 6. Rollback position

- **Website:** `vercel rollback dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT --scope joshua-nyamoris-projects --yes` returns to R `52412cee`.
- **API:** Railway `8877da0d` (R `28f1646a`), by the guarded method. **Never** `79b56524` or `4d2327da`.
- **Database:** D8, D9 and D10 stay. Their rollback order, only if the owner asks, is D10, D9, D8; D8's rollback deletes the stored settings.
