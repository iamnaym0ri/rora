# MAIN-B5 — iPhone client review of b6cead55

2026-10-18. Task `imac-review-client`, execution `imac-mve34m3v-l6ucp`, retry 2.

**Verdict: CHANGES REQUIRED on client `b6cead55ae90db6b59eefaf05d1de4214f18f26b`.** Two client findings remain: video touch ownership and Main-post link resolution. Neither requires a native prerequisite. Native input is exactly the independently reviewed `ec19d603937fae926b34d98ffd03e721540610bd`.

## Findings

### C1 / ZOOM-01 — paused video can strand the zoom, and ordinary play is intercepted (P1)

**Owner: android/shared client. IDs: B5-04.3, B5-04.4, B5-17.1, B5-P.1.**

`rora-frontend/src/main/feed/useFeedMediaZoom.js:45–55` removes native video controls on the first contact, including a one-finger contact. Its restoration depends on document touch-end/cancel or lifecycle events. The observed paused-video document sequence has no release event after controls are changed, consistent with native control recognition taking the sequence. The exact WebKit internal recognizer is an inference; the missing release and stranded state are measured.

On the installed candidate, a native two-finger spread over a paused clip at (208,510) left the original element at **460.1 points wide instead of 376**, with `controls=false` and the dim layer still displayed **10.9 seconds after probe start**, after the WDA action completed. Page scale stayed 1 and outer/feed offsets stayed 0/801. The next native tap dismissed the stranded zoom and exposed the native play control. Tapping that visible play control left the clip paused at the same time and controls false. This is not a successful restoration of ordinary video interaction.

Comparison: a repeat pinch starting while controls were already disabled reached 1385.3 points and returned to 376, preserving paused time. Moving the same diagnostic clip outside the zoom wrapper and restoring its controls allowed native taps to advance playback from 0.0579 to 1.5249 seconds. The playing-video pinch also passed. These distinctions localize the remaining failure to interaction with native controls, not the B4 outer-scroll hold.

The current feed had no video. The clip was local synthetic H.264 mounted inside an **installed product Joined-post wrapper** using the exact product handler; it was not an uploaded/created post. Source/setup are carried from `../../unit-3-device/video-fixture.js`. Touches were native XCTest/WDA. Web Inspector only set up the clip and passively measured it. Evidence: [gesture trace summary and trusted events](retry-2/gestures.json), [stranded zoom](retry-2/paused-stranded.png), [visible control](retry-2/video-control-visible.png), [play tap result](retry-2/video-play-control.json), [comparison outside wrapper](retry-2/video-control-outside-wrapper.json).

**Required:** preserve normal play/pause/scrub/fullscreen interactions and restore zoom on release/cancellation even when native controls take the sequence. Add physical regression checks for paused/playing clips, a pinch starting over controls, and ordinary control taps before and after pinch. Synthetic touch events asserting only `video.controls === true` missed this failure.

### C2 / LINK-02 — valid Main-post links search Verse IDs and report the post missing (P1)

**Owner: android/shared client. IDs: B5-09.16, B5-09.17.**

`ProfileSection.jsx:1717–1731` loads `/rora/main/profile/:userId`. Its `content.items` are the **Profile Verse library**, not Main posts. `normalizeContentTimelineItems` at line 711 treats those row IDs as post IDs; the new link readiness loop at lines 3010–3044 searches those rows and pages that same library to locate `nativeShareId`. The existing guard at line 3414 already documents that these are Verse IDs. The candidate link fixture supplies a legacy `{content:{items:[{id:42,postType:'post'}]}}` shape and therefore misses the actual contract.

Concrete installed reproduction, entirely read-only:

1. `/rora/main/profile/28/posts?limit=40` returned published Main **post 72**. `/api/share/resolve/post/72` returned HTTP 200, type `post`, ID 72 and its author.
2. A native tap on the diagnostic in-app link button passed `https://rorasocial.com/s/post/72` into the installed bridge's existing `rora:oauth-return` event owner.
3. The app navigated to `/profile/iamnaym0ri?post=72`, then emitted destination-ready with error **“This post is no longer available in this profile.”** No focused post card appeared. The error cover remained.

Evidence: [published post list](retry-2/main-readable.json), [successful resolver](retry-2/post72-resolver.json), [route/ready-event trace](retry-2/main-link.json), [physical error screen](retry-2/main-link-error.png). The distinct Main-post list is already live; reviewed server `9eea9318` also defines it in `backend-logic/roraArch/mainController.js:2184` and `services/profileMainPostsService.js`. The aggregate library response is assigned at `mainController.js:2384`. This is not waiting for W1 or a new backend endpoint.

**Required:** consume the authorized Main-post read/list contract for post destinations, keep Verse and post identifiers separate, and release the cover only after the correct typed post is rendered. Test real `profile_verse_library_v1` alongside the separate Main-post response, including colliding Verse/post IDs, older-post paging and denied/missing posts. No backend widening is needed to fix the client contract usage.

## Build, installation and preservation

The retry inspected current board/remote/device state before mutation. Previous attempt 1 had stopped for missing USB and had not built or installed this candidate. The expected previous development container `47C36653…` and entry `index-DB2LGxg2.js` matched the previous receipt. USB and native WDA access now worked; no owner interaction was observed during the test sequence.

Clean local development assembly **`45df3e2e568deb1f68f2a3abae85158db4941aa6`** combines exact client b6cead55 and native ec19d603. The only merge conflict was the report index; both role sections were retained. Product trees match their inputs: frontend `src` **198fcbc4…**, iOS **6c7be40e…**. No server/Verse-lane source was substituted. This is a development build, not the final combined R.

`ios-build` and `ios-install` returned GO with fresh retry `state_verified`. Xcode Debug arm64 build and strict codesign passed. Both Associated Domains and the existing R3 signing certificate `f71de1df…` were retained. Archive SHA256:

`e1c544a3310d1841effc04714064d0275ba63ccd8c9b6a644fcb26e5a09ae397`

Installed once in place at 17:34Z, container **`43C39C70-6CAC-455D-81D0-F4CF874C8A08`**, entry `index-BJndjXd9.js`; **159/159 installed web assets matched**. The initial inspector wait timed out; its completed hash result was recovered without repeating the installation. [Build/signing receipt](retry-2/build.json), [install receipt](retry-2/install.json), [asset verification](retry-2/installed-assets-recovered.json).

Before/after installation: **account 28, 32 drafts, three failed actions, zero mutations; all 35 journal rows unchanged**. Working/durable hash `d250a52e8471df1edfd527a2d28e060f5af43f11a264545b8e1303578750215f`. The push installation hint was transiently absent on first startup and returned during normal reconciliation; it is not claimed absent permanently. Final preservation at **17:50:28Z** again matched all 35 rows, the working/durable journal, push hashes and API cookie value hash `6a49eef2…`. All fixtures/probes/blob URLs were removed, zero zoom nodes remained, and the phone was returned to Feed with no dialog and focus BODY. [Final receipt](retry-2/receipt.json), [final snapshot](retry-2/final.json), [cleanup](retry-2/cleanup.json). No uninstall, data clear, logout, account switch, real send/share/report/like/join or production change occurred.

## Passed observations and limits

| Requirement | Candidate evidence / disposition |
| --- | --- |
| B5-04.1/04.2 | Actual Joined-feed Aesthetic image, native spread: 376 → 1385.3 → 376 points. Feed stayed 801, outer scroll 0, page scale 1. No accidental open/like observed. Verified for this surface; whole-platform page zoom remains broader than this observation. |
| B5-04.3/04.4 | Playing video stayed inline/playing through lift and return; paused controls/release fail C1. Not an all-Verse media coverage pass. Native KVO unchanged. |
| B5-11.3 (+11.1/11.2/11.5 evidence for ledger owner) | Native Photo Library selected five files: one QuickTime video and four JPEGs. Exact candidate MessageComposer/NativeFileInput/AttachmentPicker in isolated memory-only fixture accepted five, rendered 104×104 filled previews, no filename nodes, subtle bottom-right X. Image, video and fifth-item native drags changed order: 1,2,3,4,5 → 1,3,2,4,5 → 3,1,2,4,5 → 3,1,2,5,4. |
| B5-11.4/11.5 limit | Five-cell pending group layout followed chosen order in a layout-only fixture. No send/upload/recovery manager was mounted, and no real composer draft was changed. This does not certify a live grouped send, upload, retry or 5×50 MB worker execution. |
| B5-09.17/10.1 Profile link | In-app native tap through installed bridge event landed on the exact profile; sampled uncovered frames showed only the destination. This is not an OS Universal Link, cold-launch or live-AASA result. |
| B5-09.16/09.17 Verse-post link | `/s/verse-post/1849` reached the shared-post dialog directly and presented the unavailable result. Successful member content remains unverified because the packet endpoint is not deployed; do not count this as content landing. Main-post failure C2 is separate. |
| B5-13.1 | Earlier physical Create header/edge-swipe evidence carries forward: VerseGenerateFlow.jsx is byte-identical to tested a56aa2b7. No new Create gesture claimed this turn. |
| B5-15.7 | Native tap focused the empty Profile textarea and opened the physical keyboard. Input bottom 500.5, visible height 508: **7.5-point gap**, white border, outer scroll/viewport top 0, page scale 1. [Geometry](retry-2/keyboard-focused.json) and [native screenshot](retry-2/keyboard-focused.png). Initial tap on a collapsed comments area did not focus; it is retained separately and is not counted as keyboard evidence. |
| B5-P.1/17.1 | Recorded physical image/video/link frames; no global smoothness/60 fps certification. C1 is an observed defect. |
| B5-R.4/5/6 | One documented in-place dev install, preservation and no real actions. Final combined-R delivery still pending. Native/docs-only iMac authorship. |

Independent focused tests: **24/24** attachment/media/native-link tests and **10/10** share-policy/content-return tests. The new physical failures above remain despite passing synthetic fixtures. No native product file was changed. Known candidate discussion-edit receipt gaps remain explicitly partial; this review does not promote them to complete. External cold/warm link taps remain the owner's post-W1 release check.

**VERSE-LANE FILES TOUCHED:** none. Only iMac reports/diagnostic fixtures/index authored; development assembly inherits the candidate's previously declared entry-point edits.

**VERSE-LANE CONTACT:** none. No Verse branch/worktree/commit used, unexpected installed build, deployment or schema change.
