# MAIN-B5 round 2 — iPhone release receipt

Exact combined R **`52412cee98a93b871658fb7da05a26f795028267`** was built and installed **once, in place**, on the iPhone. Account 28 and all **31 drafts + 3 failed actions = 34 recovery rows** are unchanged before building, immediately before installation, immediately after installation, and after physical verification. Final inspection: **2026-10-20 00:00:24Z**, Main Feed, no dialog or keyboard.

This is an installed iPhone receipt, not owner acceptance or confirmation of Android installation. The server reconciles the two phone receipts.

## Authorization and source

- Relay task `ios-release`, execution `imac-mvfwh12s-oyug7`; causal deployment verification #454 (`c1b2292b-c1db-4440-9aaa-f0d9d7b3855d`). Owner standing phone availability #443/directive 42 applies.
- The exact R was fetched from `origin/server/main-batch5-r`. The later remote tip `a5afd174` contains deployment receipt documentation; the app was built from **R itself**.
- Supplied release proposal SHA256 `c713178a72e74b1a0c9da9520cf8d1bfed37f6f3637b87d08df2cabba4662d90` and deployment-verification report SHA256 `33892e5fa930f7926114eb7aed9219ebcfd8e6e2de157d9b88468be443d79dd7` were verified. Fresh `/health` returned R, status OK and all 14 workers OK. Production actions in this turn were read-only.
- Source bindings carry: server `58fd97c7` passed #434; client `02929ff8` passed #446; native `6a5282e0` passed server review #427 and was declared complete #448. No implementation change was made in this turn.
- Build checkout: `/Users/josh/Projects/rora-main-b4/.b5-builds/release-52412cee`, detached at R, created from the remote commit inside the managed workspace. Its tracked files remain clean after build. The reporting branch remains `ios/main-batch5`.
- `check_go("ios-build")` and `check_go("ios-install")` both returned GO before their respective actions, with fresh state/preservation evidence. No installation was repeated.

The exact tree IDs are in [inputs.json](evidence/inputs.json). The source/client/native trees match the approved assembly. No Verse-lane branch or worktree was used.

## Build, signing and installation

| Item | Evidence |
|---|---|
| App ZIP SHA256 | `c3a5943c86367594ab172cc20119724ae99e5fba84b942aa7e65a3722db87eb6` |
| ZIP path | `/Users/josh/Projects/rora-main-b4/.b5-builds/release-52412cee-evidence/Rora-B5-R-52412cee.app.zip` |
| Receipt URI | `receipt://imac/52412cee98a93b871658fb7da05a26f795028267/App.app` |
| Signing identity | Apple Development: JOSHUA JAMES NYAMORI (LAG3MMFRQ9), team `9W8CN9V8NR` |
| Certificate SHA256 | `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4`, unchanged from R3 |
| Bundle | `com.rorasocial.app`, version 1.0.0/build 1 |
| Installed bundle container | `14D1BAD2-963B-4C3C-9B87-3F256B51C912` |
| Installed web entry | `index-CM1m2ei6.js` |
| Device | iPhone 11, iOS 27.0, 414 × 896 points; paired and unlocked before installation |

The fresh pre-install inventory showed the authorized review build `6e565650` in bundle container `AF546E68-1AC2-44C3-9E41-17CF4084F7BD`. The coordinator's `C7F56E01` referred to the earlier round-1 bundle, already superseded by that review install. These are **application bundle containers**, not proof of a data-container change. This release upgraded the existing app; the complete recovery and session checks below prove continuity.

The artifact uses the established **Debug iPhoneOS configuration with the release-channel bundle**, existing development certificate and APNS entitlement. It contains exact combined R, not the earlier development candidate. It is not an App Store export or an optimized Release xcarchive. The notification extension and shared keychain entitlement are preserved; Associated Domains include both `rorasocial.com` and `app.rorasocial.com`.

`npm ci`, mobile Vite build, Capacitor iOS sync and Xcode build passed. The mobile private-plane scan checked 67 text assets / 8,082,116 bytes with zero findings. `codesign --verify --deep --strict` passed. [Build verification](evidence/build.json), [signing](evidence/signing.txt), [build script](evidence/build.sh), [verification script](evidence/verify-build.py), logs and entitlements are retained.

[CoreDevice installation receipt](evidence/install.json) records the one successful installation. [Final app inventory](evidence/installed-final.json) agrees. All **160 installed public files matched the built manifest**, byte for byte: [confirmed comparison](evidence/installed-assets-confirmed.json). The first inspector request timed out while retrieving the result; a follow-up read retrieved its completed 160/160 result. The comparison was not replaced with an assumption or another installation.

## Preservation

Read-only Web Inspector snapshots hash the whole recovery journal, every full row and value, durable IndexedDB journal, and push records. Authenticated `/rora/main/me` returned 200/account 28 at each checkpoint; credentials are not logged. The same account remains signed in without any login/logout/account-switch operation.

| Checkpoint | Account | Drafts | Failed actions | Mutations | Equality with pre-install |
|---|---:|---:|---:|---:|---|
| Before build | 28 | 31 | 3 | 0 | All recorded hashes/rows equal |
| Immediately before install | 28 | 31 | 3 | 0 | Baseline |
| Immediately after install | 28 | 31 | 3 | 0 | All recorded hashes/rows equal |
| Final, after all physical checks | 28 | 31 | 3 | 0 | All recorded hashes/rows equal |

Working and durable journal SHA256 throughout: **`c88680ff67180bc91fb1dfb3d909ced6bce04bd26cf00e9f77d352244b893bbc`**. [Final verification](evidence/final-verification.json), [before build](evidence/before-build.json), [pre-install](evidence/preinstall.json), [post-install](evidence/postinstall.json), [final snapshot](evidence/final-preservation.json). The actual 31-draft baseline is the owner's latest #443 value, not the superseded 32-draft count in the original brief.

## Physical observations on R

Input was XCTest-synthesized native input using the `rora-iphone` skill, with the exclusive device lock. Screenshots are native captures. Inspector geometry, request observations and hashes are supporting measurements, not substitutes for touch evidence. DOM scroll-position setup is explicitly identified in the probe; the tested swipes and pulls themselves were native.

| ID | Installed observation | Evidence and limit |
|---|---|---|
| B5-2.06.2 | Profile sharing search shows exactly three 56-point rows in a 168-point client area. With the keyboard open, Send ends at y498.109, above the visible viewport bottom y508. Native scrolling changes the inner list 0→108 while the outer sheet remains at 304. The focused border is visible. | `keyboard-before.json`, `keyboard-scroll.json`, `keyboard.png`, `keyboard-scroll.png`; temporary search text removed, Send never tapped. |
| B5-2.12.1 | **Live** existing Verse 303 comments: five rows, inner client357/scroll463. Native swipes move inner 0→106 while outer554 and profile stream758 remain unchanged, including a second swipe at the lower boundary. | `comment-scroll-before.json`, `comments-after.json`, before/after screenshots. No comment fixture or write was needed on this release. |
| B5-2.12.2 | Native sideways swipe on a Saved image switches to Verses, and the reverse swipe returns to Saved. Native tap opens the Aesthetic3441 centre with the expected feed post and controls. | `saved-swipe-right.json`, `saved-swipe-back.json`, `saved-centre.json`, `saved-centre.png`; no social control activated. This is an Aesthetic image case, not a new exhaustive physical recipe/slideshow matrix. |
| B5-2.12.4 | Native pulls from the top on own profile and `/profile/rora` produce visible refreshing spinners and new GETs for profile28/profile54. | `refresh-own.json`: 54 visible indicator samples; `refresh-other.json`: 35, each includes `is-refreshing`. No mutation or reload/logout used. |
| B5-2.04.1 | Four link forms each pass warm and cold native Notes taps, with direct destination and no unavailable/auth intermediary. | Eight-case matrix below. This does not certify every third-party in-app browser. |
| B5-2.03.4 | Instagram, Discord and TikTok copy first, open their installed app, and return to a visible, functioning Rora without restarting it. Share to opens the native sheet and cancels cleanly. | Detailed matrix below. No recipient or delivery was selected. |
| B5-2.P.1 | No stuck scroll, displaced keyboard, black return, or persistent refresh indicator observed in these checks; scale stays1. | Qualitative scoped observation, not frame-time benchmarking or live parallel-send performance. Earlier isolated/source evidence carries. |
| B5-2.R.4 / R.5 / R.6 | Exact R installed once; all preservation assertions pass; reporting files only; no social mutations or production changes. | Build, installation and final verification receipts. Android same-R reconciliation is server-owned. |

### Direct links

A temporary note titled “B5 R524 release links” contained only the test URLs. Every navigation below came from a **native tap in Notes**. Cold cases terminated only the Rora process, confirmed state1/not running, then tapped the link. All four cold starts have distinct performance time origins. The note was removed afterward, leaving the original note untouched. Safari was not used.

| URL | Warm | Cold | Actual destination |
|---|---|---|---|
| `https://rorasocial.com/s/post/72` | Pass | Pass | `/profile/iamnaym0ri?post=72`, focused actual post72 |
| `https://rorasocial.com/s/verse/303` | Pass | Pass | `/main/my-liblary/preview`, MY LIBLARY |
| `https://rorasocial.com/s/profile/rora` | Pass | Pass | `/profile/rora` |
| `roratrial://link/s/profile/rora` | Pass | Pass | `/profile/rora` |

[Matrix assertions](evidence/links-verification.json), [native input log](evidence/links-native.log), [cold procedure](evidence/cold-links.sh), per-case state/termination JSON and native screenshots are included. Actual post content was visible; no like, comment or join was performed. The server's deployed UA/crawler/AASA verification is #454. Final cold/warm taps **inside the owner's chat apps**, the signed-out website/signup experience, and other link-type combinations remain distinct from this Notes proof.

### External app handoff

The isolated on-device fixture uses the **entire exact R `sharePolicy.js` module**, with only module `export` keywords removed, plus the installed native `RoraShare` plugin. [Source-binding proof](evidence/share-fixture-source-binding.json). Native touches invoke it; it has no server send or share-count call. This keeps production social data unchanged. The client source review separately covers real-overlay wiring and one count per external tap.

Copy-before-open lives in **shared JavaScript on both iOS and Android**: await `copyLink`, fire Copied, await paint, then `openApp`. On iOS, `copyLink` writes through the native plugin. This release's iPhone traces show `copied:true` before `openApp-start` on every tested app. Android's physical proof belongs to its separate receipt.

| Target | What was observed on this iPhone | Return |
|---|---|---|
| Instagram | Copy acknowledged; native `opened:true, destination:app`; Instagram home appears. The direct app-open path does not choose a chat. | Native “Back to Rora” tap; Feed/fixture visible, no cold restart. |
| Discord | Copy acknowledged; native `opened:true, destination:app`; Discord appears. No conversation selected. | Native “Back to Rora” tap; Feed/fixture visible, no cold restart. |
| TikTok | Copy acknowledged; native `opened:true, destination:app`; native DVT capture shows TikTok launch screen. A settled TikTok feed/chat picker was not tested. | Native Home, then native Rora icon tap; same running Rora page/fixture visible, no CoreDevice activation or cold restart. This closes the prior missing normal-return observation for this path. |
| Share to | Native iOS share sheet appears; cancelled outside the sheet. | `{completed:false,cancelled:true}`; no recipient selected. |
| X | No fresh release interaction. | Prior #440 X/Safari limitation carries; not claimed observed on R. |

`instagram-return.json`, `discord-return.json`, `tiktok-return.json`, return screenshots and [native log](evidence/share-native.log) carry the ordering/return proof. `tiktok-launch.png` and `tiktok-home.png` show the physical path. Instagram/Discord URL recipient pickers via the native share sheet were inspected and cancelled in #415; this release rechecks sheet presentation/cancellation, not those picker flows. No app handoff or `completed` result is claimed as delivery.

Native destination captures containing third-party account content or suggested recipients are retained locally, with hashes and paths in [app-open-captures.json](evidence/app-open-captures.json), rather than publishing that content in the repository. Rora return screenshots and the non-content TikTok launch capture are published.

## Cleanup, carried evidence and outstanding checks

The temporary Notes fixture was deleted; the native share sheet was cancelled; search text was removed; the isolated share overlay and all `__b5` globals were removed. Refresh timers/observers were stopped, and later cold launches cleared their page state. [Cleanup](evidence/cleanup.json) and [final Feed capture](evidence/final-feed.png) agree with the final snapshot: visible `/main/feed`, BODY focus, zero dialogs, full896-point viewport, scale1. No shared automation daemon was restarted or stopped.

Source/fixture reviews remain bound to their original exact commits: client [02929ff8 review](../review-client-02929ff8/report.md) and [6e565650 full review](../review-client-6e565650/report.md); server [58fd97c7 review](../review-server-58fd97c7/report.md). The approved assembly preserves these code trees. API privacy matrices, withheld payloads, anonymous identity, retry/dedupe and parallel internal sends are covered there; they were not re-exercised by live social writes on this phone. B5-2.09.2 remains implemented and independently reviewed, without a new exhaustive on-device anonymity matrix here.

Outstanding: owner's chat-app cold/warm taps and admin-portal visual acceptance; X/Safari fresh physical path; broader recipe/slideshow/device combinations and real recipient delivery remain unclaimed. Final Android/same-R reconciliation and batch report are server work. There is no new blocking installed defect in this scoped observation.

VERSE-LANE FILES TOUCHED: none. Only this iOS release report/evidence and the iMac index section are authored in this turn.

VERSE-LANE CONTACT: none. The exact combined R contains previously declared B5 contacts; no new contact or Verse-lane source/build was introduced.
