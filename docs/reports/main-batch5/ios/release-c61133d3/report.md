# MAIN-B5 round 2: R3 iPhone release receipt

**Installed exactly `c61133d3176fd063ba97c455ebded0f5de874ad4` once in place, replacing the `04d828ef` development candidate.** Account 28, its session, 31 drafts and 3 failed actions remain unchanged. All 160 installed web files match the R3 build. The scoped physical checks and eight warm/cold Notes link cases pass. This is an installation and observation receipt; owner acceptance and both-phone reconciliation remain separate.

## Source and authorization

Execution `imac-mvg1db7l-s80k0`, task `ios-release`, follows deploy verification #469 (`94306ec1-925e-409e-852d-3fd4a8a67cc8`) and standing phone availability #443/directive 42. Both `check_go("ios-build")` and `check_go("ios-install")` returned GO before their respective actions. No production changes were made.

Fetched the remote and built a detached clean checkout of exact R3 under `.b5-builds/release-c61133d3`. The managed branch remained `ios/main-batch5`. `evidence/inputs.json` binds the fetched proposal and deployment receipt hashes, reviewed ancestors and eight code trees. The shared source tree equals reviewed client `04d828ef`; native, backend and deployment configuration remain equal to the preceding combined R. Client #464, server #434 and native #427/#448 evidence carries where unchanged.

R3 is the website-only follow-up to `52412cee`. Server #469 verified website deployment `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W` from R3 and the unchanged API deployment. Our fresh read-only `/health` independently returns `deployedSha=52412cee98a93b871658fb7da05a26f795028267`, status OK and 14/14 healthy workers. This older API SHA is expected because the backend tree is identical. No deployment or SQL was repeated.

## Build and installed artifact

| Item | Result |
|---|---|
| Source | `c61133d3176fd063ba97c455ebded0f5de874ad4` |
| Archive | `Rora-B5-R3-c61133d3.app.zip` |
| Archive SHA256 | `5c43c0c2664959268b986a6385a2e95505ba6c5da6c7c815bac77ae206e0946f` |
| Receipt artifact | `receipt://imac/c61133d3176fd063ba97c455ebded0f5de874ad4/App.app` |
| Identity | Apple Development: JOSHUA JAMES NYAMORI (LAG3MMFRQ9), team `9W8CN9V8NR` |
| Certificate SHA256 | `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4`, unchanged original R3 certificate |
| App | `com.rorasocial.app`, version 1.0.0, build 1 |
| Install | One CoreDevice in-place install, 2026-10-20 02:06:54–02:06:59Z |
| Installed bundle | `7FD5D1E7-DD47-4732-AB58-3BE4D27BABCB`, replacing executable bundle `6093B61A-133D-458C-90B3-ABAC3CBA5D8C` |
| Installed files | 160/160 matching hashes, zero mismatches |
| Entry | `index-BbGsNwb8.js` |

Bundle UUIDs above identify executable installation directories, not data-container identities. Data continuity is independently established by the preservation snapshots below. The matching entry and 160-file manifest are also identical to the reviewed development candidate because R3 carries the same application code; this receipt nevertheless comes from a fresh exact-R3 build and install.

Used the established **Debug iPhoneOS configuration with release-channel bundled assets and development signing**, not an App Store or optimized Release archive. `npm ci`, `build:mobile`, Capacitor sync and Xcode build succeeded. Vite processed 2,828 modules; private-data-plane scan checked 67 text assets / 8,086,367 bytes with zero findings. Strict signature, original certificate, notification extension, keychain groups and both Associated Domains checks passed. Build commands, logs, public defines, signature evidence and manifests are under `evidence/`. The build checkout remains clean.

The ZIP is retained at `/Users/josh/Projects/rora-main-b4/.b5-builds/release-c61133d3-evidence/Rora-B5-R3-c61133d3.app.zip`. `receipt.json` records the full hashes and bindings.

## Preservation

| Snapshot (UTC, 2026-10-20) | Account | Drafts | Failed actions | Total rows |
|---|---:|---:|---:|---:|
| Before build, 02:01:24.197 | 28 | 31 | 3 | 34 |
| Immediately before install, 02:06:29.760 | 28 | 31 | 3 | 34 |
| Immediately after install, 02:07:05.897 | 28 | 31 | 3 | 34 |
| Final, 02:17:19.566 | 28 | 31 | 3 | 34 |

All snapshots have authenticated `/me` status 200, zero mutation rows, and equal complete row/hash records, journal hash, durable state and push state. They also equal the preceding candidate's final preservation snapshot. Journal hash: `c88680ff67180bc91fb1dfb3d909ced6bce04bd26cf00e9f77d352244b893bbc`. No uninstall, data clear, logout, account switch or retry of a failed action occurred. Snapshot files contain hashes rather than draft bodies or credentials.

## Fresh physical observations on R3

Native XCTest touches, keyboard input, screenshots and frame captures were performed on the iPhone 11 / iOS 27 under the exclusive device lock. DOM probes provide measurements alongside physical evidence; they are not a substitute for native input. DOM scrolling was used only to place the Saved tile and profile top for subsequent native touches.

| Requirement / area | Observation and evidence |
|---|---|
| Owner Saved ellipsis / B5-2.12.2 | Native Reader ellipsis opens `Report / Unsave` without opening the centre. Only the menu was opened and dismissed; no action selected. `saved-menu.json/png`. |
| Owner round X | Reader close control is 40×40, radius 50%, 1px white border, with its 20×20 icon exactly centred. Native tap closes it. `reader-open.json/png`, `reader-close-tap.json`. |
| Owner centre motion / B5-2.P.1 | Native open and close frame captures, 56 frames total; load height passes through intermediate values from about 108 to 237; close opacity passes through intermediate values and the centre is removed. `reader-open.json`, `reader-closed.json`, `native-frame-manifest.json`. Fourteen representative frames are published, all frame hashes recorded; full captures retained locally. Qualitative evidence, not an FPS benchmark. |
| A2 / Reader nested share | Native share tap opens z-index 3200 sheet above the centre; parent inert, focus inside child. Dismiss restores centre focus and interactivity. `reader-share.json/png`, `reader-restored.json`. |
| A2 / Aesthetic nested share | Native share tap reaches the topmost sheet, z-index 3200, with parent inert and focus in child. `aesthetic-share.json/png`. |
| A1 / B5-2.06.2 | Native profile search focus and typing open keyboard. Exactly three 56px rows fit in the 168px list; Send bottom 498.109 is above viewport bottom 508. Native list swipe moves inner scroll 0→108 while outer remains 304 and sheet geometry stays fixed. `keyboard-before.json`, `keyboard-scroll.json/png`, `keyboard.png`. |
| B5-2.04.1 | Eight actual Notes link taps, warm and cold, reach the expected content. Matrix below and `links-verification.json`. |

### Notes link matrix

| Link tapped | Destination | Warm | Cold |
|---|---|---|---|
| `https://rorasocial.com/s/post/72` | `/profile/iamnaym0ri?post=72`, one focused post | Pass | Pass |
| `https://rorasocial.com/s/verse/303` | `/main/my-liblary/preview` | Pass | Pass |
| `https://rorasocial.com/s/profile/rora` | `/profile/rora` | Pass | Pass |
| `roratrial://link/s/profile/rora` | `/profile/rora` | Pass | Pass |

All landings were visible content with no auth, unavailable or native-opening intermediary. Warm cases used the existing Rora process; WebKit time-origin rounding varied by 1ms. The warm custom-scheme case was additionally repeated from a confirmed Feed origin to prove a real route change. Each cold case terminated only Rora's exact installed process, confirmed app state 1 before the native Notes tap, and produced a distinct new time origin. Per-case native screenshots, termination records and route probes are published.

No Safari or chat app was used. The temporary Notes fixture contained only the four test links. After verifying its exact text, it was deleted through Notes; the original note's text matched its pre-test hash. Private original-note screenshots remain local and are excluded from this report. No other note was changed or purged.

## Verification, cleanup and limits

`python3 evidence/verify-evidence.py` passes all source/archive, preservation, installed-assets, X, load-resize/close, nested-share, keyboard, eight-link, Notes-cleanup and health assertions; results are in `final-verification.json`. The 56 isolated source/browser assertions from client review #464 carry unchanged and were not rerun as new evidence here. Expanded Reader sizing, Saved swipe, inline-comment scroll and own/other pull-to-refresh evidence carries from the prior candidate/release reports; this turn's fresh checks are limited to the table above.

Copy-before-open remains in shared JS on both iOS and Android; the unchanged iOS native `e42c4e4c` fallback opens Share to when an app open fails. Prior release #457 physically proved IG/Discord/TikTok copy-open and normal return without sending. Those paths were not re-exercised this turn. External chat-app cold/warm taps, preview/unfurl behavior, signed-out sign-up continuity and X/Safari-specific behavior remain separate owner checks. No delivery to a recipient is claimed. Reduced-motion source/isolated evidence carries from #464; no system accessibility preference was changed today.

One initial Web Inspector asset request timed out; its completed result was subsequently retrieved and all 160 hashes matched. The initial unbounded Python health connection was interrupted, then bounded curl succeeded. Neither diagnostic transport retry repeated an installation or changed production.

Final phone state is Main Feed, scale 1, no dialog or keyboard. Temporary search text and all injected probes were removed, and the device lock was released. No real social mutations were created. No blocking installed defect was found in this scope. Server must reconcile the Android R3 receipt, its L1/H1 evidence and remaining owner checks before final batch conclusions; owner acceptance is not claimed.

VERSE-LANE FILES TOUCHED: none (only iMac report files and the iMac index section authored).
VERSE-LANE CONTACT: none (no Verse branch/worktree used).
