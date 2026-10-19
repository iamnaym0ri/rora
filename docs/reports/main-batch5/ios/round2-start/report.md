# MAIN-B5 round 2 — iMac start checkpoint

The accepted release was merged and the native social-app fallback was corrected. **Physical findings are blocked by the locked iPhone**, not reported as passes. This checkpoint is neither ios-complete nor a reviewed/installed round-2 source.

Execution `imac-mvfm5pew-sq53w`, task `imac-start`, manifest revision 2, 2026-10-19. Code: [`e42c4e4ce2da9657c382107dee90316765625704`](https://github.com/iamnaym0ri/rora/commit/e42c4e4ce2da9657c382107dee90316765625704).

## Starting point and device prerequisite

- Read the round-2 outcome, requirements and owner answers, AGENTS.md, iPhone skill/tooling instructions, relay injection template, release receipt and current group-board context. Round 1 remains accepted; its open pinboard entries are not reopened.
- Fetched origin. Stayed in the clean managed `ios/main-batch5` checkout. Merged exactly `cee77187d219166edc7f3749c1e32ef6496a9236` as `a3198c69c08ac274d970bcd4d03f393b85f69707` and pushed. No conflicts; all three index sections retained.
- At that merge, all four requested code trees equal accepted R `28f1646a64f980bfbb9711d3cdc1727168102e94`, including the entire backend tree: frontend src `985f658f`, iOS `6c7be40e`, backend `1c1e8484`, admin `32ac791c`. [Baseline receipt](evidence/baseline.json).
- Fresh CoreDevice inventory finds Rora 1.0.0 (1) in `C7F56E01-1C50-4464-9401-B92C60A880CA`, exactly the round-1 release container. The retained signed app ZIP hashes to `324dab3c8661637b3d8b3edc18be2de29bffaac47bca95ae7808d5f4ed3689b7`. This is container continuity plus retained artifact evidence; the installed binary/assets were not freshly extracted.
- At 18:57:25Z CoreDevice reported `passcodeRequired: true`, `unlockedSinceBoot: true`. WDA was unreachable; its idempotent start ended `ok:false, started:{}`. No runner or shared daemon was restarted. Device lock holder is null.
- **Account 28, 32 drafts and three failed actions are carried from the accepted receipt, not freshly inspected.** No touch, keyboard, clipboard, session operation, app navigation or install was attempted after detecting the lock. No real social action or production mutation occurred.

Required owner action: **unlock the connected iPhone, acknowledge a device-test authorization prompt if shown, leave Rora idle on Feed and available for checks, then run:**

```sh
relay admin retry imac imac-mvfm5pew-sq53w
```

This is a device prerequisite, not the one-time `iphone-observation` gesture request. The [rora-iphone SKILL.md](/Users/josh/.codex/skills/rora-iphone/SKILL.md) explicitly says: “If the phone is locked or shows an OS passcode/trust prompt, stop and request that one owner prerequisite.” Retry must recover this checkpoint, freshly inspect account/session/all 35 recovery rows, and continue the pending physical unit. Do not redo the merge or claim preservation from this container check alone. No install occurred, so no revision-2 phones-available terms were exercised.

## B5-2.03.4 — native correction and app matrix

The installed R bridge copies the link, shows the existing copy toast, then opens Instagram/TikTok/Discord by an allowlisted scheme. When no candidate opens, it opens that service's website. Round-2 A6 requires the native share sheet instead.

The native-only correction uses an explicit fallback policy: Instagram, TikTok and Discord use `shareSheet`; X retains its encoded app/web composer. The existing `share` method and app fallback now use the same guarded `UIActivityViewController` implementation, with URL-only payload, iPad anchor, cancellation and error handling. Both busy flags and foreground/modal checks remain. URL validation and trusted local-document checks are unchanged. The fallback creates no second product request or share-count operation.

Bridge contract for Android: `openApp({target,url})` still resolves `{opened:true,destination:"app"}` on app opening. A fallback now resolves `{destination:"share",completed,cancelled}` after sheet dismissal. Completion is an activity acknowledgement, never proof of recipient delivery. Cancellation is not an exception. The caller must not blindly repeat the share or count it twice. `share()` retains its prior completion shape. The current copy → toast → paint → open sequence works unchanged.

| Target | Fresh installed inventory | Current intended iOS path | Physical proof this turn |
|---|---|---|---|
| Instagram | 451.0.0, `com.burbn.instagram` | Copy, `instagram://app`; sheet if absent/failed | Blocked |
| TikTok | 47.1.0, `com.zhiliaoapp.musically` | Copy, `snssdk1233://` then `snssdk1180://`; sheet if both fail | Blocked |
| Discord | 349.0, `com.hammerandchisel.discord` | Copy, `discord://`; sheet if absent/failed | Blocked |
| X | Not present in full installed-app inventory | Encoded `twitter://post`, then HTTPS composer | Blocked |
| Share to | Native bridge installed with R | System URL activity sheet; cancel without sending | Blocked |

`LSApplicationQueriesSchemes` already includes all five schemes. Their presence is configuration evidence, not proof that a particular installed version accepts them. No undocumented chat-picker URL was invented. A directed URL-plus-recipient-picker contract has not been established for these three iOS app buttons. [TikTok's official Share Kit](https://developers.tiktok.com/doc/share-kit-ios-quickstart-v2/) describes media sharing; it is not evidence of arbitrary-link DM handoff. [Apple's UIActivityViewController](https://developer.apple.com/documentation/uikit/uiactivityviewcontroller) is the supported system handoff; actual app extension availability and recipient UI need inspection on this phone. Do not claim chat-picker support or absence from this source audit.

## B5-2.04.1 — concrete link findings for server and Android

[Read-only public probes](evidence/public-link-probes-curl.json) establish:

1. Both origins and both Apple CDN AASA copies return HTTP 200 application/json without redirect, with identical SHA-256 `ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2`. They identify `9W8CN9V8NR.com.rorasocial.app`, claim `/s/*`, and explicitly exclude `/s/*?rora_web=1`. The accepted artifact has both matching Associated Domains entitlements. No evidence here supports blaming stale **CDN** data; the phone's own association state remains unmeasured.
2. For the same public `/s/profile/rora` URL, an iPhone browser UA gets the SPA. A deliberately constructed iPhone UA containing `TikTok/47.1.0` gets crawler OG HTML and `window.location.replace` to the web copy. This is a real HTTP routing reproduction, **not a captured TikTok UA or physical TikTok tap**. `rora-frontend/vercel.json` matches any `TikTok` substring as a crawler. `backend-logic/shareArch/shareMetaHtml.js` adds `rora_web=1`; AASA excludes it, and the shared `linkDelivery.js` also forces it to the browser. A person classified as a crawler therefore has no app-first recovery. Server should distinguish actual preview fetchers from human in-app browsers while preserving OG delivery and avoiding loops.
3. `ShareLandingPage.jsx` resolves shares before signed-out post authentication. A resolver denial renders the unavailable card. Resolved post/Verse-post links go to login, while signed-out profiles go to `?share=1`. These source branches explain the reported classes of web result, but do not identify the owner's exact URL or chat app. Android/server should route signed-out people to sign-up with the original typed canonical link retained through authentication, preserving membership/error authority.
4. The installed `roratrial` scheme is registered, but `urlPolicy.js` only accepts its OAuth `/return` form. A website `roratrial://...content...` button will currently be ignored. An explicit app-opening CTA needs a reviewed, bounded content-link grammar in the shared parser, kept separate from OAuth and limited to the approved HTTPS hosts/types/IDs. Existing cold/warm SceneDelegate forwarding can be reused; no native URL-delegate change is justified by current evidence. A different associated host may also be useful for browser intent, but needs physical testing.

[Apple's Universal Link troubleshooting guidance](https://developer.apple.com/documentation/technotes/tn3155-debugging-universal-links) explains browser intent and same-domain behavior; [Apple's link guidance](https://developer.apple.com/documentation/xcode/allowing-apps-and-websites-to-link-to-your-content/) describes same-domain Safari navigation remaining in-browser. Correct AASA hosting alone cannot prove a tap from an embedded browser will open Rora. Required next evidence: cold and warm physical taps from Notes or a disposable local page for a Main post, Aesthetic/Verse post, Verse and profile. No real chat send. Owner cold/warm chat-app taps remain the final check.

## Profile findings for Android — source analysis, not physical results

- **B5-2.06.2:** `ShareRecipientPicker.jsx` measures four rows even for `profile=true`. Its focus reveal targets only the first result row, and the empty state is outside the list. This cannot establish the new exactly-three-row bordered container with its bottom/Send island above the keyboard. Implement that in the shared sheet using its DOM scrollport and visual viewport. Keep native outer-scroll hold and keyboard insets intact. Physical keyboard placement is pending.
- **B5-2.12.1:** `ProfileSection.jsx` registers non-passive `touchmove` on the stream, routes vertical deltas into outer/stream scrollTop and calls preventDefault. Its start/move handlers do not reserve gestures begun in a nested comment scrollport. This is a strong source candidate for the reported swallowed inner scroll, independent of native WKWebView hold. Android should keep touch ownership in the comment scrollport through release/bounds and suppress outer inertia for that gesture. Verify the actual component with more than three isolated comments; never create real comments.
- **B5-2.12.2:** tab-swipe admission excludes buttons, `[data-profile-carousel=true]`, focused-media descendants and horizontally scrollable ancestors. Review the Saved tile path against these exclusions; tiles must reserve sideways gestures for tabs while the centre viewer retains slideshow interaction. Existing intentional swipe distance/velocity thresholds should remain. No physical Saved-swipe reproduction yet.
- **B5-2.12.4 / B5-2.P.1:** current Profile gesture routing unwinds the stream/outer DOM scrollports and stops at zero. New pull-to-refresh should use that DOM owner at the top, not turn the native WKWebView scroll view back on. Keep refresh bounded and preserve drafts, focus and settled layout. Spinner/motion performance needs real touch. No native scroll changes were made.

## Verification and remaining work

- `check_go("ios-build")`: GO before tooling readiness and again before compiler work. No full app build or installation.
- Swift Foundation `SharePolicyFixtures`: **37 checks pass**, including invalid URL rejection, target allowlist, all social fallback policies and nested X URL encoding. The existing test was updated for the changed fallback contract.
- `xcrun swiftc -typecheck -target arm64-apple-ios15.0`, real iPhoneOS SDK, changed bridge and policy: **PASS**. Used the accepted R checkout's compiled Capacitor framework read-only; no build checkout modified.
- Plist syntax and `git diff --check`: PASS. `SceneDelegate.swift` remains byte-identical to R.
- Legal tool: the same four inherited readiness issues; no affected binding, `activationAllowed=false` unchanged. [Verification receipt](evidence/verification.json).
- The first concurrent urllib probe stalled and was terminated; only the bounded successful curl probe is evidence. No service or device daemon was stopped.

Implemented: native missing/failed-app fallback only. Independently reviewed: none of this delta yet. Installed/physically observed: none of round 2. Blocked: all requested phone interactions, fresh account/draft/session verification, app matrix and link tap proof. Anonymous identity/API privacy review remains for the exact server source; no claim on B5-2.09.2. Final combined-R build/install remains a later relay task. No owner acceptance claim.

VERSE-LANE FILES TOUCHED: none. Only iOS-native files/tests and iMac reports/index were authored; the mandated accepted-B5 merge carries its already-reviewed files unchanged.

VERSE-LANE CONTACT: none. No Verse-lane branch, checkout or service used; installed Rora container matches accepted B5 R.
