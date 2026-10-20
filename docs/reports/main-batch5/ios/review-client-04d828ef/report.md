# MAIN-B5 r2 — bounded iPhone client review, 04d828ef

**REVIEW PASS** on exact client candidate **`04d828ef2e0606d8c1128870f0678163665768bb`**, delta from reviewed `02929ff8504badd805316a9df5fdaf63407088c9` (#446). No new blocking finding in this delta. The owner extras and A1/A2 corrections are independently checked, and this candidate is now installed once, in place, on the iPhone. This is a development candidate receipt; the next combined R still requires assembly, deployment verification and both-phone delivery.

Task `imac-review-client`, execution `imac-mvfzufjb-901wm`, causal source #462 (`f2bc0e5f-64a8-4590-9b6f-6e385825939a`). Owner availability #443/directive 42 and this task authorize the in-place review install. No production change or social test mutation was made.

## Source review

The candidate was fetched from `origin/android/main-batch5`; all four supplied artifact hashes were checked. Six application files change from the previously passed client: `ShareSheetModal.jsx`, `SharedVersePostDialog.jsx`, `JoinedPostChrome.jsx`, `main.css`, `ProfileVerseLibrary.jsx` and new `savedPostAction.js`. All are under `src/main/`. Backend, native and admin trees match installed R `52412cee`. The command-panel/recipe internals are untouched by this delta.

| Change | Review result |
|---|---|
| Circular centre X | 40-point equal dimensions, 50% radius, one-point white border; 20-point icon centred on both axes. Native touch closes the centre. |
| Centre entry/exit/resize | Continues to use `JoinedFeedPost` for initial and expanded content. Inner flow-root measurement and `ResizeObserver` drive height; dismiss retains focus/scroll ownership until animation completion, with a bounded fallback timer and one close callback. Reduced-motion CSS removes height/transform motion while preserving the short fade. |
| Saved work ellipsis | Reuses `JoinedPostChrome` around the existing tile. Static preview disables the media-zoom binding. The menu is outside the inert preview and does not open the centre when tapped. Report uses the existing form. |
| Save/Unsave | `changeSavedPost` reads and validates the current viewer's packet before any write, checks membership and boolean save state, suppresses duplicate in-flight taps and checks session ownership after awaits. Reader uses its desired-state PUT; other recipes use the existing toggle payload. An uncertain acknowledgement makes the next tap a read-only reconciliation. A profile owner's Saved snapshot is not trusted as another viewer's state. |
| A1 profile share sizing | The profile sheet takes the smaller visible bottom from the existing Android keyboard cover and `visualViewport`. It retains the bound while the field blurs but the keyboard remains; keyboard hide/close cleans up. Contained input reveal avoids a second outer reveal. iPhone uses its real viewport resize. |
| A2 stacking | Share overlay z-index 3200 is above the centre families at 1900. Existing modal focus/inert handling isolates the child sheet and restores the centre on dismissal. |

Unchanged evidence carries from [client #440](../review-client-6e565650/report.md), [C1 re-review #446](../review-client-02929ff8/report.md), [server #434](../review-server-58fd97c7/report.md), and native review #427/completion #448 at `6a5282e0`. No further native change is required. Copy-before-open remains in the shared JavaScript on both phones; native iOS fallback remains `e42c4e4c`. Those paths were not re-exercised for this six-file delta.

## Independent isolated checks

[Browser runner](evidence/browser-review.mjs) and [results](evidence/browser-results.json): **56 assertions pass** on actual candidate components/functions with remote network blocked and mutation responses held in memory.

- 25 A1/A2 assertions: simulated Android cover/iOS viewport, three rows, Send position, inner scroll, blur/keyboard-hide cleanup, and nested-share order/focus/inert for seven centre renderer families.
- 21 owner-extra assertions: menus, Report form, Reader desired-state Unsave, another viewer's Save, uncertain acknowledgement followed by GET-only recovery, X geometry, entry/height growth/close/Escape and reduced motion.
- 10 additional review assertions: already-saved viewer needs no write; non-member, missing state, wrong ID and denied reads refuse writes; duplicate taps produce one write; session changes during GET or mutation suppress stale write/callback effects; uncertain retry only reads; Reader uses the exact desired-state PUT route.

The first harness attempt omitted `VITE_MOBILE_BUNDLED=1`, so the Android simulation could not activate the native keyboard path. That harness mode was corrected. A second run completed all 25 A1/A2 checks, but the owner animation fixture's 240 ms sampling window ended while the host was also building. Only that fixture's sampling windows were enlarged to 900 ms; its intermediate/end-state assertions were retained. The 21 owner assertions then passed. Both initial results are retained, and this review does not interpret the adjusted test as frame-rate certification. The ten extra checks passed separately. Owned browser/Vite processes were stopped.

Targeted ESLint: zero errors, one inherited React-refresh export warning. The requested CSS file is explicitly ignored by this ESLint configuration; CSS behavior is covered by source/browser/device checks, not a claimed lint pass. No shared application file was edited by this review.

## Build and one in-place installation

The exact candidate was built in the clean detached checkout `.b5-builds/client-04d828ef`, inside the managed workspace. The reporting branch stayed `ios/main-batch5`. Its tracked source remains clean after the build.

`check_go("ios-build")` and `check_go("ios-install")` returned GO before their respective actions, after fresh source/device/preservation inspection. `npm ci`, mobile Vite build, Capacitor iOS sync and Xcode build passed. Private-plane check: 67 text assets, 8,086,367 bytes, zero findings. `codesign --verify --deep --strict` passed; existing notification extension/keychain and both Associated Domains are retained.

| Item | Receipt |
|---|---|
| Source | `04d828ef2e0606d8c1128870f0678163665768bb` |
| ZIP SHA256 | `a3092bd2789c2c2b49eda433e33e3175874cb0731a5062a6e2725d9599d3d115` |
| Local ZIP | `/Users/josh/Projects/rora-main-b4/.b5-builds/client-04d828ef-evidence/Rora-B5-client-04d828ef.app.zip` |
| Signing | Apple Development: JOSHUA JAMES NYAMORI (LAG3MMFRQ9), team `9W8CN9V8NR` |
| Certificate SHA256 | `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4`, unchanged R3 certificate |
| Configuration | Established Debug iPhoneOS configuration; release-channel bundled web assets; development APNS entitlement |
| Bundle/version | `com.rorasocial.app`, 1.0.0 / 1 |
| Prior bundle | R524, `14D1BAD2-963B-4C3C-9B87-3F256B51C912` |
| New bundle | `6093B61A-133D-458C-90B3-ABAC3CBA5D8C` |
| Installed entry | `index-BbGsNwb8.js` |
| Installed web files | **160/160 byte-for-byte matches**, no mismatch |

These UUIDs describe application **bundle** containers; the upgrade did not uninstall or clear the data container. The full preservation proof below establishes data continuity. This is not an App Store archive or optimized Release export.

[Build details](evidence/build.json), [script](evidence/build.sh), [verification script](evidence/verify-build.py), logs, [CoreDevice install](evidence/install.json), [installed asset comparison](evidence/installed-assets.json) and [final inventory](evidence/installed-final.json) are retained. The asset probe initially returned `started`; its completed result was subsequently retrieved without restarting the comparison or installing again.

[Mobile build defines](evidence/mobile-defines.json) record the public build-input fingerprint `efc7e343a057e4dc76d943f3f0229cbc4e965700d35e007003d2aca394d6d277`. The established iOS `siteOrigin` is `rorasocial.com`, while Android records `app.rorasocial.com`; differing platform chunk hashes are therefore not treated as source drift.

## Physical iPhone observations

Native XCTest input and captures used the [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md), under the exclusive device lock. Device: iPhone 11 / iOS 27, 414 × 896 points. Inspector measurements and DOM scroll setup are supporting evidence, separately labelled; they are not substituted for native input.

| Scope / ID | Installed result |
|---|---|
| Owner Saved ellipsis; B5-2.12.2 | Native tap on a live Saved Reader tile's ellipsis shows Report and Unsave, without opening a centre. Menu dismissed; neither action selected. [Menu capture](evidence/saved-reader-menu.png) and [state](evidence/saved-reader-menu.json). |
| Owner X/centre; B5-2.12.2 / P.1 | Native Reader tile opens the live Reader centre. Native content tap enters its expanded renderer state; this short Reader's height remains 237 points. X is circular/centred with the intended border. Native X dismissal animates then removes the centre. [Open](evidence/reader-open.png), [expanded](evidence/reader-expanded.json), [close](evidence/reader-closed.json). |
| Content-driven resize; B5-2.P.1 | During actual Reader load, height progresses through multiple intermediate values from about 108 to 237 points. Native open/close recordings contain 28 frames each; close samples show intermediate opacity then absence. This is qualitative observed animation, not an FPS or all-device performance guarantee. [Frame hashes and selected native frames](evidence/native-frame-manifest.json). |
| A2 nested sheet; B5-2.12.2 | Native share-overlay opening passes for both live Reader and Aesthetic centres. The sheet is topmost at 3200, the parent centre is inert, and focus is in the sheet. Closing Reader's child restores the parent and focus; Aesthetic child also dismisses cleanly. [Reader](evidence/reader-share.png), [Aesthetic](evidence/aesthetic-share.png), measurements and native input receipts adjacent. No external button, recipient or Send selected. |
| A1 regression; B5-2.06.2 | Native focus/type opens the keyboard. Exactly three 56-point rows occupy a 168-point scroll client. Send bottom 498.109 is above viewport bottom 508. Native swipe changes inner scroll 0→110 while the sheet/body stays fixed at 304. Search border is visibly white. Clearing text/dismissing keyboard restores viewport896. [Keyboard](evidence/keyboard.png), [scroll](evidence/keyboard-scroll.json). |

A non-Rora mail-account reminder interrupted the first keyboard capture. It was cancelled without entering credentials or opening settings, then the real keyboard check was repeated successfully. Its screenshot, containing an unrelated account identifier, is kept only in the local build-evidence folder, not published. The interrupted geometry is retained separately and is not counted as keyboard evidence.

Reduced motion and all seven renderer families were covered in isolated browser fixtures. No system accessibility setting was changed, and physical coverage is Reader/Aesthetic on this phone. Unchanged inline-comment scrolling, Saved swipe, pull-to-refresh, app handoff and link observations carry from the [R524 receipt](../release-52412cee/report.md); this review does not reopen or claim a new exhaustive physical matrix for them.

## Preservation and cleanup

Fresh checkpoints before build, immediately before install, immediately after install and after all physical checks all show **account28, 31 drafts + 3 failed actions = 34 rows, zero mutations**. Full row/value hashes, working/durable journal and push records are identical across all checkpoints and to the prior R524 final receipt. Authenticated `/rora/main/me` returns 200/account28. No credential is logged, and no login/logout/account-switch operation was used.

Journal/durable SHA256: **`c88680ff67180bc91fb1dfb3d909ced6bce04bd26cf00e9f77d352244b893bbc`**.

[Executable assertions](evidence/verify-evidence.py) and [final verification](evidence/final-verification.json) pass. Final inspection **2026-10-20 01:34:01Z**: Main Feed, no dialog/keyboard, scale1, temporary text cleared, diagnostic observers/globals removed. Shared device tooling was not restarted. No real message, share, save, like, comment, join or report was created; browser writes were isolated in memory.

## Remaining delivery work

No further fix is requested for this candidate. Server may reassemble with reviewed client04d and unchanged server58/native6a, then follow the website-only proposal/deployment-verification and exact combined-R delivery chain. The current iPhone runs this **development candidate**, not a new combined release. Existing external-chat-app/L1 and owner-acceptance limits remain as recorded in the batch's final reconciliation; this review does not claim to close them.

VERSE-LANE FILES TOUCHED: none. Reporting/evidence only; the reviewed six-file delta is Main-owned.

VERSE-LANE CONTACT: none. Expected B5 R524 was present before upgrade; no Verse-lane branch, worktree, build or session was used.
