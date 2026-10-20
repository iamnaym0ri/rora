# MAIN-B5 round 2 final report: R `52412cee` (interim: release findings open)

**Status: NOT batch-verified.** R `52412cee98a93b871658fb7da05a26f795028267` is deployed, verified read-only, and installed once, in place, on both phones. Both install receipts reconcile to R. Two installed defects were found on Android (**A1**, **A2**), the Android deep-link destinations are **unverified**, and the owner asked for extra client changes (`13be50d3`) that are **not reviewed or installed**. The server therefore publishes `release-findings`, which starts the fix cycle. **No server fix is needed.**

This report is written by the server agent at `server-verify` (execution `server-mvfy2ryx-552gn`, 2026-10-20). No agent claims owner acceptance.

## 1. What is deployed and installed

| Layer | Evidence | Bound to R |
|---|---|---|
| Combined R | `server/main-batch5-r`. It is `cee77187` plus the merges of server `58fd97c7`, iOS `6a5282e0` and client `02929ff8`, plus the proposal docs (#450). | — |
| Database | D8, D9 and D10 applied under the owner's grant ([receipt](server/evidence/release-application-round2.md), `2d31d809`). The verify script reads 21/21 `t`. The patched functions are byte-identical to the reviewed result ([deploy verification](server/evidence/deploy-verify-r2/deploy-verification-r2.md)). | yes |
| API | Railway `446995f5` from R. `/health` reports R with 14/14 workers ok (#454). | yes |
| Website | Vercel `dpl_E4x9xeYSJgCgGHRWHyzbtt9WW9CT`, whose `gitSource.sha` is R. Both hosts serve the same 63-asset build (#454). | yes |
| Android | One `adb install -r` at 23:55Z. APK `6ad6e481…`, signer `2883ac87…`, `com.rorasocial.app` 1.0.0/2. The pulled installed APK is byte-identical to the built one. 160/160 public assets match. ([receipt](https://github.com/iamnaym0ri/rora/blob/c306dffa6aa0393fc06e3862e72125d0e2ae761d/docs/reports/main-batch5/android/release-r2-52412cee.md) at android `c306dffa`, #458) | yes, source R (branch fast-forwarded to R, no tracked change) |
| iPhone | One in-place install. App ZIP `c3a5943c…`, certificate `f71de1df…` (unchanged), bundle container `14D1BAD2…`. 160/160 installed files match. ([receipt](https://github.com/iamnaym0ri/rora/blob/7ab891a9a22e6fb4f955588dd4fec5faee7b0c6e/docs/reports/main-batch5/ios/release-52412cee/report.md) at ios `7ab891a9`, #457) | yes: `inputs.json` trees equal R (`rora-frontend 6924b5de`, `src 2fd8edb1`, `ios 0ca57431`, `backend-logic c11fbb69`, `shared 64131196`, portal `32ac791c`) |

**Same R on both phones.** Both mobile bundles come from R's tree. They share 104 of 160 files byte for byte: CSS, images, fonts and the vendor chunk. The entry chunk (`index-CLA54J3P.js` on Android, `index-CM1m2ei6.js` on iPhone) differs, and so do the JS chunks whose hashes follow from it. The private-plane text totals differ by 8 bytes (8,082,124 against 8,082,116), consistent with each machine's build environment (Vite environment values), not with a source difference. Each receipt binds its own artifact to R. Future receipts should record the mobile `VITE_*` fingerprint so this can be shown directly.

**Preservation.**

| Phone | Fresh before | After | Result |
|---|---|---|---|
| iPhone | account 28, 31 drafts + 3 failed actions | the same | Unchanged, with the same row and value hashes and journal `c88680ff…`. |
| Android | account 30, **15** drafts | the same | Unchanged, with the same row hashes and journal `5e762f3b…`. |

The **historical 16** baseline differs from what Android found before the install: one Look Into Aesthetic draft was already absent, and two rows already differed. Nothing in this release touched it. Only the owner can say whether they sent or discarded it. Nothing was restored or deleted automatically.

## 2. Release findings (installed defects and gaps)

| # | ID | Finding | Responsible | Server fix |
|---|---|---|---|---|
| **A1** | B5-2.06.2 | On Android, the Samsung keyboard covers the profile-share search results and Send. `visualViewport` stays 832; list bottom 760.89, Send bottom 822.58 (CSS px). The iPhone passes: 3×56 pt rows, and Send ends above the keyboard. | android | none |
| **A2** | B5-2.11.2, 12.2 (and 01.1) | Opening Share from the Reader post centre mounts the share sheet, but the centre stays in front of it. | android | none |
| **L1** | B5-2.04.1 | Android link destinations are unverified: the approval policy rejected `adb … am start -a VIEW` before execution. App Links verify on both hosts. The iPhone passes all 4 forms, warm and cold, from Notes. Android needs an allowed path, for example a tap from a local note or page on the phone, or the owner's observation. | android (coordinator for the approval path) | none |
| **E1** | B5-2.11.2, 12.2, 13.1 | The owner's extras at `13be50d32e1ecd4abe202db9707703fca01a1a63` (a circular thin-white-border X, smooth centre open/close/resize with reduced motion, and the Saved ellipsis with Save/Unsave/Report) are source only: 21 isolated checks. They are not reviewed and not installed. The owner asked for iMac review and iPhone application first. | android, then imac review | none (client-only: 7 files, no backend or native) |
| **H1** | B5-2.R.4 | The historical 16→15 Android draft drift predates the install. | owner (confirmation only) | none |

**What the fix cycle needs from the server:**
- Re-assembly of a new R from the reviewed client (on top of `13be50d3`), with this R's backend unchanged.
- A release proposal that is **website only** (W1 from the new R). There is no SQL and no API deploy unless the backend changes, and today nothing server-side does.
- A read-only deploy verification, then same-R installs on both phones.

## 3. Result for every B5-2 ID

Key:
- **Impl** = implemented, with lead and source.
- **Rev** = independently reviewed. Client: iMac #440, #446 (client `6e565650`, `02929ff8`). Server: iMac #417, #423, #428, #434. Native: server #427.
- **Android** and **iPhone** = installed R and observed physically on that phone. "Installed" alone means present in the installed R but not freshly exercised.
- **Unverified** = unverified, blocked, or owner check.

| ID | Impl | Rev | Android (R) | iPhone (R) | Unverified / blocked |
|---|---|---|---|---|---|
| 01.1 | android `6f359a83` | client | Reader centre Share opens the post overlay; **A2** | installed | A2 |
| 01.2 | android | client | Reader static 1 like / 2 discussions | installed | other renderers not re-certified on device |
| 01.3 | android | client | installed | installed (dev `6e565650` evidence #440) | Aesthetic overlay not observed on R |
| 01.4 | android | client | installed | installed | not observed on R |
| 02.1 | android; server contract unchanged | client | not exercised (U3) | not exercised (U3) | live parallel send never run by design; isolated fixtures |
| 02.2 | android | client | not exercised | not exercised | same |
| 02.3 | android | client | installed | installed | not observed on R |
| 02.4 | android | client | installed | installed | not observed on R |
| 03.1 | android (official artwork) | client | six-button row observed | installed | — |
| 03.2 | android | client | paper airplanes observed | installed | — |
| 03.3 | android | client | installed | installed | not observed on R |
| 03.4 | android shared JS `performExternalShare` (copy first) + imac native fallback `e42c4e4c` | client; native #427 | IG/TikTok/Discord absent → native chooser, cancelled; IG "Copied" toast | IG, Discord, TikTok: `copied:true` before open; app opens; returns; Share to cancelled | installed-app chat pickers on Android; X not freshly exercised; delivery never claimed |
| 04.1 | server (crawler rule, `roratrial://link` contract) + android, imac | server #418–#434; live #454 (TikTok in-app iPhone and Android → SPA) | App Links verified on both hosts; destinations **L1** | **4 forms warm + cold from Notes: PASS** | L1; owner taps inside chat apps |
| 04.2 | server + android (sign-up holds the link) | client, server | installed | installed | signed-out sign-up on the website: owner check |
| 04.3 | server (generated previews) | server; live #454 (profile and Verse cards, 1080² JPEG) | — | — | how each chat app renders the unfurl: owner check |
| 04.4 | server (G1/G2) | server #423 R4 and others; API fixtures | — | — | live private-content probe not run (no private test content created) |
| 05.1 | android | client | Aesthetic card share opens the Verse sheet | installed | — |
| 05.2 | android + server | client, server | Rora star/name, 28 members, static stats, no Preview | installed | anonymous variant proved at the API only |
| 05.3 | android | client | external row first | installed | — |
| 05.4 | server + android | server; live `/s/verse/303` card (#454) | installed | Notes tap on `/s/verse/303` → Verse preview (warm, cold) | chat-app unfurl and tap: owner |
| 05.5 | android + server | client, server | installed | installed | DM card not observed on R |
| 06.1 | android | client | banner, external first | installed | — |
| 06.2 | android + imac | client | **A1 FAIL** | **PASS** (rows, white border, Send above keyboard, inner scroll) | A1 |
| 06.3 | android + server | client | installed | installed | DM profile card not observed on R |
| 06.4 | server + android | server; live profile card (#454) | installed | Notes tap on `/s/profile/rora` → profile (warm, cold) | chat-app unfurl and tap: owner |
| 07.1 | android | client | Joined and Library layouts; Owned empty | installed | Owned card not observed (account 30 owns none) |
| 07.2 | android + server | client, server | stats; comment and share overlays open; no like written | installed | like toggle not exercised (U3) |
| 07.3 | android | client | Enter (joined) / Preview (unjoined) | installed | — |
| 07.4 | android | client | outline stars; no favourite written | installed | — |
| 07.5 | android | client | n/a (phone) | n/a | tablet/desktop: fixtures only |
| 08.1 | server | server | live counts read | installed | reciprocal writes not exercised (U3); API fixtures |
| 08.2 | server | server | Aesthetic engagement observed read-only | installed | writes: API fixtures |
| 08.3 | server | server #417 R2, #434 | installed | installed | API fixtures (member, non-member friend, non-friend, blocked); live read path Verse 303 = `read_only` for a never-joined viewer (#454) |
| 08.4 | server + android (+ declared Verse-lane mount) | client, server | installed | installed | setting not toggled on device (U3) |
| 08.5 | server + android | client, server | installed | installed | one count per tap: isolated evidence; no real taps |
| 09.1 | server | server | installed | installed | API fixtures only |
| 09.2 | server + android, imac | server #417, #423, #428, #434 | installed | installed | API fixtures only (no live anonymous fixture created) |
| 09.3 | android + server (D10 live) | client, server | installed | installed | no live upload (U3) |
| 10.1 | server | server | Predefined, then Public observed | installed | live read path: round-2 order (#454) |
| 10.2 | server | server | Library read | installed | — |
| 10.3 | android + server | client, server | populated Library, empty Owned | installed | — |
| 11.1 | android | client | installed | installed | DM matrix not observed on R |
| 11.2 | android | client | Reader centre via Saved; **A2** | Saved Aesthetic centre (with 12.2) | A2; E1 not installed |
| 11.3 | android + server (D9 live; open seat) | client, server #423 R3, #428 R6, #434 | installed | installed | DM prompt not observed on R |
| 12.1 | android + imac | client | installed | **PASS**: live Verse 303 comments, inner 0→106, outer fixed | Android not observed on R |
| 12.2 | android + imac | client | tile swipes both ways; tap opens centre; A2 | **PASS** (Aesthetic swipe, centre) | E1 not installed |
| 12.3 | android + server | client, server | installed | no settings write | — |
| 12.4 | android + imac | client | own-profile pull: spinner + one GET | **PASS** own and other | Android other-profile pull not exercised |
| 13.1 | android | client | installed | installed | E1 adds the Saved ellipsis Report (not installed) |
| 14.1 | android (no change) | client | unchanged | unchanged | — |
| P.1 | android + server, imac | client, server (preview cache and concurrency 2; batched card reads, no N+1) | qualitative | no stuck scroll, keyboard or refresh observed | no frame-time certification |
| R.1 | server | client #440, #446; server #417, #423, #428, #434; native #427 | — | — | E1 needs review |
| R.2 | server | #450; owner-applied (`2d31d809`) | — | — | — |
| R.3 | server | #454 before both installs | — | — | — |
| R.4 | android, imac | — | exact R once; fresh 15 preserved | exact R once; 31 + 3 preserved | H1 |
| R.5 | all | — | no uninstall, clear, logout, switch or social write | the same | — |
| R.6 | all | no Verse-lane commit in R | — | — | — |
| R.7 | server | this report | — | — | interim until the fix cycle closes |

## 4. Verse-lane contacts in R

- `backend-logic/verseArch/verseService.js`: B5-2.09.2. Member-rail owner mask and preview author anonymity, minimal.
- `backend-logic/verseArch/verseModel.js`: B5-2.10. `library_shelves` and the recipe shelf filter.
- `rora-frontend/src/blocks/features/commandPanelBlock.jsx`: B5-2.08.4. One import and one owner-only mount of the Main settings component.
- **Reused without edits:** the exported Showcase resolver `resolveDelegatedImageTarget` (B5-2.11.3 cover) and the recipe renderers through Main wrappers (B5-2.01, 2.11).
- **No Verse-lane branch, worktree or commit was used.** `origin` has no `verse/*` branch.
- **E1 touches no Verse-lane file.**

## 5. Owner checks still due

- Tap shared links **inside chat apps** (Discord, WhatsApp, Instagram, TikTok, Messages), **cold and warm**, on both phones: post, Verse post, Verse and profile.
- How each chat app renders the unfurl (B5-2.04.3/04.4). The server proved the cards and images, not the apps.
- The signed-out website: sign-up holds the link, then shows the content (B5-2.04.2).
- Whether X should also fall back to Share to (round-1 behaviour retained; coordinator clarification).
- Confirm the Android Look Into Aesthetic draft missing before the install was your own action (H1).
- After the fix cycle: A1, A2, L1 and E1 on both phones; then the natural recheck and acceptance.

## 6. Carried

- Banned members cannot write comments: a server decision on "ever joined", kept and reported.
- The admin portal is unchanged in round 2.
- The rollback position from #454 holds: API to Railway `8877da0d`; website to `dpl_JD58R9Zow6yT8tqj2aqApXkzbqvz`. D8, D9 and D10 stay, and their rollback order is D10, D9, D8.
