# MAIN-B5 round 2 — physical iPhone findings

Physical checks on accepted R reproduce the profile-share keyboard clipping and swallowed inline-comment scrolling. One Saved Aesthetic tile switches tabs correctly. Pulling the profile at the top produces bounce without a refresh. Instagram, TikTok and Discord open from the isolated native bridge fixture after copy acknowledgement; the system sheet additionally reaches Instagram and Discord recipient pickers. No recipient was selected and nothing was sent.

This is an **ios-source for implementation and native review**, not ios-complete, a client/backend review, or a round-2 installation receipt. The only product-code delta remains native commit `e42c4e4ce2da9657c382107dee90316765625704`, described and tested in the [start report](../round2-start/report.md). This turn adds physical findings and evidence only.

Task `imac-start`, execution `imac-mvfm5pew-sq53w`, attempt 4, manifest revision 2. Observations: 2026-10-19 19:23–19:40 UTC.

## Exact source, device and preservation

- Resumed clean `ios/main-batch5` at `fbdc40d2d46c0caabb53a85708290c16574111e9`, matching origin. Read the execution's board context. The accepted merge `a3198c69` already contains exact `cee77187`; no merge, build or installation was repeated. Final pre-push remote inspection still finds own branch at `fbdc40d2` and combined branch at `cee77187`.
- The initial merge's four-tree equality receipt remains valid. Current application delta from R is exactly `RoraSharePlugin.swift`, `RoraSharePolicy.swift`, and `SharePolicyFixtures/main.swift`. Shared frontend, backend, portal and `SceneDelegate.swift` remain equal to accepted R. No other role's current source was reviewed or incorporated.
- Physical iPhone 11, iOS 27.0, 414×896 points, native XCTest/WebDriverAgent 16.15.0 input under the exclusive `imac-managed` lock. Web Inspector measurements are labeled separately; they are not simulated touch evidence.
- Installed app: accepted R `28f1646a64f980bfbb9711d3cdc1727168102e94`, retained signed ZIP SHA-256 `324dab3c8661637b3d8b3edc18be2de29bffaac47bca95ae7808d5f4ed3689b7`, unchanged container `C7F56E01-1C50-4464-9401-B92C60A880CA`, freshly observed web entry `index-dX3aYcOV.js`. The artifact hash is carried from the retained archive; the current binary was not re-extracted.
- Fresh authenticated reads before and after: account **28**, **31 drafts + 3 failed actions**, zero mutation rows. Entire working journal, every row, durable copy and push-state hashes match. Journal SHA-256 `c88680ff67180bc91fb1dfb3d909ced6bce04bd26cf00e9f77d352244b893bbc`. [Comparison](evidence/preservation-comparison.json), [before](evidence/before.json), [after](evidence/after.json).
- The difference from the historical 32-draft receipt was established **before this turn** in [retry 3](../round2-start/retry-3.md): one previously empty draft was absent. Preserved the actual 34 rows; did not recreate or delete anything.
- No install, uninstall, data clear, logout, account switch, server write, report, like, join, comment or message. The share fixture calls only the native bridge, bypassing product send/count endpoints. No recipient selection or external send.

## B5-2.06.2 — keyboard failure reproduced

Native dock tap → own Profile → Share → focus the username field → type the temporary query `a`. The installed sheet returns 17 candidates. No candidate was selected.

With the keyboard open, the visual viewport is 508 points high, scale 1, offsetTop 0; document scrollY stays zero. The search field is at y405–449. The recipient list extends from y460 to y739.5, and Send from y755.5 to y818.5: **Send and almost all results are behind the keyboard**. The screenshot shows only a partial first result. The measured list is 279.39 points high with 68.58-point rows and 10-point gaps: its own bounds contain three complete rows and part of a fourth, rather than exactly three. Focused search border remains translucent white (`rgba(255,255,255,0.14)`), not the requested thin white highlight.

Native swipe inside the exposed list changes its scrollTop from 0 to 430 while the sheet body remains at scrollTop 161. Thus the native outer hold does not prevent this nested list from scrolling; the failing part is the shared sheet geometry/focus reveal.

Evidence: [keyboard screenshot](evidence/search-keyboard.png), [measurements](evidence/search-keyboard.json), [native focus](evidence/search-focus-native.json), [native typing](evidence/search-type-native.json), [native list swipe](evidence/search-scroll-native.json), [after swipe](evidence/search-scrolled.json). Deleted only the temporary `a`, verified the query empty, dismissed the keyboard and closed the sheet.

**Android action:** reserve the exact three-row viewport and Send island inside the keyboard-visible sheet, including the empty state. Reuse the sheet's DOM scroll owner. Keep B4's native hold unchanged. Repeat this physical check on the corrected candidate.

## B5-2.12.1 — inline comments lose touch ownership

Used the existing **MY LIBLARY** profile verse post with five comments; no fixture comments or real comments were created. Native tap opens its inline comment list. The actual list has clientHeight 357 and scrollHeight 463.

A native swipe entirely within the visible list, `(215,727) → (215,614)` over 450 ms, leaves inner scrollTop **0 → 0**. Instead its screen top moves **590.05 → 482.05**, shifting the card upward 108 points. Profile outer scrollTop stays 554; the enclosing `.main-profile-stream-shell.is-scroll-active` ends at scrollTop 619. Document scrollY stays zero and viewport scale stays one.

This directly reproduces the owner's complaint: the stream moves while the inner comments do not. Earlier measurements named `.main-profile-stream`, which is not the active scrolling shell; the separate [owner inventory](evidence/profile-scroll-owners.json) records the actual shell. Do not interpret the earlier zero for that selector as proof that the stream stayed still.

Evidence: [before](evidence/comments-before.json), [native swipe](evidence/comments-swipe-native.json), [after](evidence/comments-after.json), [before screenshot](evidence/comments-before.png), [after screenshot](evidence/comments-after.png).

**Android action:** give a gesture begun in `.main-profile-comments-compact .main-comments-threads` ownership until release, including at its bounds. The existing non-passive profile-stream touch router is the source-level interception point described in the start report. Native WKWebView scrolling need not be enabled.

## B5-2.12.2 — one Saved image case passes on R

Native tap Saved, then a deliberate horizontal swipe `(78,552) → (334,552)` over 500 ms across an Aesthetic tile image. The image occupies x24–390, y477.95–601.95. The selected tab changes from Saved to the user's Verses, no centre viewer opens, document scrollY remains zero, scale remains one.

Evidence: [tile geometry](evidence/saved-before.json), [native swipe](evidence/saved-swipe-native.json), [result](evidence/saved-after.json), [before](evidence/saved-before.png), [after](evidence/saved-after.png).

This is a narrow positive observation on accepted R, not certification of every tile, multi-image slideshow, swipe threshold, or the round-2 centre renderer. The source exclusions identified earlier still need the shared-client owner's review. The full ID remains in progress.

## B5-2.12.4 / B5-2.P.1 — pull at top does not refresh

Set the two DOM scroll positions to zero as **test setup only**, then performed the real native pull `(205,245) → (205,595)` over 850 ms on the own profile. A read-only resource/geometry observer sampled 187 times over approximately nine seconds.

The profile DOM outer scrollport bounces as far as -145 and settles to zero. The stream stays zero. No refresh indicator was observed by the probe and no `/main/` resource request was recorded in that window. The installed source has no profile pull-refresh behavior. This proves the baseline gap, not a performance pass. Other people's profiles and corrected spinner/animation behavior remain unverified.

Evidence: [setup](evidence/refresh-setup.json), [native pull](evidence/refresh-pull-native.json), [observer](evidence/refresh-probe.json), [screen](evidence/refresh-after.png), [probe source](refresh-probe.js). Probe, observer and timer were removed.

**Android action:** implement one bounded refresh through the existing DOM scroll owner at the top, preserve settled scroll/drafts/focus, and retain the native hold. New parallel-send, favourite-star and settings animations were not installed, so their iPhone performance remains pending.

## B5-2.03.4 — actual iOS handoff matrix

[Fixture source](native-share-fixture.js) uses the accepted `sharePolicy.js` functions verbatim with only `export` removed, the real installed `Capacitor.Plugins.RoraShare`, and native taps on temporary buttons. It calls no product network endpoint and does not increment a Rora share count. Its copied callback records the message rather than rendering the product toast; a two-animation-frame paint barrier remains. Thus these observations prove bridge ordering and app/sheet behavior, **not the complete product overlay or its toast appearance**.

Fixture URL: `https://rorasocial.com/s/profile/rora`. On iOS, **shared JavaScript** awaits native `copyLink`, invokes the copied callback, waits for paint and then calls `openApp`. Native `copyLink` writes `UIPasteboard.general.string` before acknowledging. The fixture records that acknowledgement before each app-open call. Actual clipboard paste was not separately exercised.

| Button/path | Installed version | Physical result | Delivery claim |
|---|---|---|---|
| Instagram button | 451.0.0 | Copy acknowledged, then `instagram://app` opened Instagram; native result `destination:app`. Launch screenshot retained. | No directed recipient picker from this scheme; no send. |
| TikTok button | 47.1.0 | Copy acknowledged, then iOS “Rora Wants to open TikTok”; accepted the authorized Open action. TikTok's normal For You feed appeared. | No chat picker observed. Completion callback was not captured after the subsequent automation timeout; no send. |
| Discord button | 349.0 | Copy acknowledged, then `discord://` opened normal Messages. Foreground bundle independently recorded; returned via the iOS Back to Rora control. | No directed recipient picker from this scheme; no send. |
| Share to → Instagram | Installed extension | System URL sheet → Instagram **Share link** picker, with Rora preview, search, unchecked recipient circles and Share control. Cancelled with zero selections. | Picker accepts this link. Delivery not tested. |
| Share to → Discord | Installed extension | System URL sheet → Discord **Share to** recipient/channel picker, with Rora preview and canonical URL prefilled; Send disabled with zero selections. Closed. | Picker accepts this link. Delivery not tested. |
| Share to → TikTok | Not established | Did not establish a URL-compatible TikTok activity or recipient picker. | Unverified, not claimed unsupported globally. |
| X | App absent in installed inventory | Encoded app/web composer remains source-audited only. Browser authentication blocked web testing. | No send or composer claim. |
| Missing/failed social app | New native fallback `e42c4e4c` | Policy tests/typecheck passed previously; the corrected bridge is **not installed**. All three named apps exist on this phone. | Physical fallback verification pending. |

Ordering traces: [Instagram](evidence/instagram-trace.json), [TikTok](evidence/tiktok-trace.json), [Discord](evidence/discord-trace.json). [Instagram launch](evidence/instagram-launch.png), [Discord foreground](evidence/discord-active.json), [Instagram picker dismissal control](evidence/instagram-extension-targets.json), [Discord picker dismissal control](evidence/discord-extension-targets.json), [observation record and local capture hashes](evidence/social-observations.json). External recipient/chat screenshots were inspected locally and are not published; only filtered app/dismissal accessibility records and native input logs are retained.

**Important result:** the system bridge resolves `completed:true, cancelled:false` when Instagram/Discord accepts the handoff, even though the downstream picker is later cancelled without selecting or sending. [Instagram trace](evidence/share-to-instagram-trace.json), [Discord trace and cleanup](evidence/social-cleanup.json). This agrees with the native contract: completion is an activity acknowledgement, never delivery. Do not label recipients delivered, retry a send, or count an extra product share based on that result.

The scheme-based app buttons and chooser-based recipient pickers are distinct. No public API to force a chosen third-party activity extension was established here; no private activity identifier or undocumented chat scheme was added. The guaranteed implemented app-button path remains copy-and-open, with the pending native sheet fallback. The supported picker route observed on this phone is **Share to, then choose Instagram or Discord**. Direct app-button picker delivery remains a limitation to report, not a claimed implementation.

**Android copy location:** in the accepted R baseline, `sharePolicy.js` skips Android copy and `RoraSharePlugin.java.openApp` starts a package-targeted `ACTION_SEND` without calling its native `copyLink`. Therefore copy-before-open exists in neither part of that baseline Android app-button path. Android must implement/prove the current round-2 behavior in shared JS or native code and name the location in its handoff. This is not a review of Android's newer unpublished candidate. iOS X also bypasses the baseline copy branch; Android should reconcile the latest “and the rest” directive in shared policy while retaining X's link-bearing composer.

## B5-2.04.1 — browser prerequisite and carried diagnosis

Prepared a disposable local page containing approved canonical links to Main post 72, Verse post 1849 and the owner's profile. Opening that local page through iOS encountered Safari's **Enter passcode to unlock Private Browsing** prompt. Cancelled the prompt without entering credentials or changing browser settings. No link on the page was tapped. The local HTTP server was stopped after testing.

[Prompt evidence](evidence/local-page-ready.png), [local page source](local-link-page.html), [cancel input](evidence/browser-auth-cancel-native.json). The [iPhone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) says: “If the phone is locked or shows an OS passcode/trust prompt, stop and request that one owner prerequisite.” Only this browser test requires the owner to unlock Private Browsing or leave an unlocked ordinary local-page tab available. No phone-security setting was changed. No actual cold/warm Universal Link destination is certified this turn, and post 1849's recipe type was not freshly established.

The [previous read-only HTTP/source diagnosis](../round2-start/report.md#b5-2041--concrete-link-findings-for-server-and-android) remains actionable: a **constructed** iPhone UA containing `TikTok/47.1.0` is treated as a crawler, redirected to `rora_web=1`, and excluded by AASA. It is not a captured TikTok UA or a real chat tap. The signed-out resolver/unavailable/login/profile branches and missing bounded content-scheme grammar remain the shared/server owners' work. No native association or SceneDelegate edit is justified by the observations here. Owner cold/warm taps inside chat apps remain the final check.

## External return issue, cleanup and remaining work

One automation `activate Rora` after TikTok timed out and left a black Rora scene. WDA status remained ready while active-app inspection timed out. A [native DVT screenshot](evidence/black-return.png) confirmed the black screen; CoreDevice still reported unlocked and Rora PID 85179 in the accepted container. Stopped the queued checks before they could tap an uncertain screen. A cold reopen with `--terminate-existing` failed to return a process; a fresh read then confirmed Rora was absent. One normal launch succeeded. It recovered the same account and exact journal. Later native iOS Back to Rora taps from Discord and Instagram succeeded. [Recovery receipt](evidence/recovery.json).

This is an observed **baseline external-return/automation issue of uncertain cause**, not attributed to the uninstalled fallback change and not claimed fixed. Retest normal app switching and cold/warm content links on the reviewed candidate. No shared daemon was restarted. No new UI Automation authorization was needed during this turn; the owner had already authorized it before the relay retry.

All temporary search text, fixture elements/globals and refresh probes were removed; every external picker was cancelled without recipient selection. The task-owned local server stopped. Device lock released. Final screen is [Main Feed](evidence/after.png), `/main/feed`, BODY focused, zero dialogs, viewport scale 1. Before/after journal and durable/push hashes match exactly.

| Classification | Result |
|---|---|
| Implemented | Native missing/failed-app sheet fallback in carried `e42c4e4c`; no new product code this turn. |
| Independently reviewed | No round-2 source verdict yet; server should review this exact ios-source delta from R. |
| Installed/observed | Accepted R only: keyboard clipping, comment interception, one successful Saved-image tab swipe, absent profile refresh, app opens, two system recipient pickers. |
| Pending/unverified | Corrected-client phone checks; absent/failed-app fallback installation; direct targeted-picker API; clipboard paste; TikTok URL picker; X composer; browser/auth/content-link flow; other-profile refresh; round-2 motion; privacy API fixtures; final combined-R delivery. |
| Owner accepted | Round 1 only. No round-2 acceptance claimed. |

No new build or install required a gate this turn. Carried native verification remains 37 Swift policy checks plus real iPhoneOS SDK typecheck and plist validation, as recorded beside `e42c4e4c`. Evidence JSON/preservation consistency and `git diff --check` were checked for this documentation publication.

VERSE-LANE FILES TOUCHED: none. Only iMac reports/index authored this turn; native delta remains the three declared iOS files from the start checkpoint.

VERSE-LANE CONTACT: none. No Verse branch/worktree used, no foreign build installed, and accepted R container/assets remain observed.
