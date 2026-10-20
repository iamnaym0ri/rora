# Round 3 unit 2: keyboard, open posts and sharing

Task android-incorporate-ios, execution android-mvgbobqe-mxdgk; iMac source #481, 795bfbe491c300006012f844e9c46a626e6db6ab. Both supplied artifact hashes verified. Merged exact source at 7a2928d574fd7d286795aa699b5fb541a0074bf0; its change is reports only, no native implementation delta. Actual account30 baseline is now12 drafts per #485 and coordinator guidance. Unrelated output/ and .playwright-cli/ preserved.

## Changes and causes

- B5-3.06.1: both the profile-only layout effect and shared CSS sized the entire Share overlay to the visible keyboard viewport. Removed that behavior. useAnchoredSheetKeyboard keeps the surface at its resting height, anchors full-height coverage and floats only the field and Send island. Native keyboard reporting and visualViewport remain authoritative; no native iOS change. The generic native field reveal is explicitly delegated to this hook. Comments no longer expand their detent automatically when the keyboard opens; inner thread/recipient scrolling remains. Keyboard close must not replay entry animation, corrected during fixtures.
- B5-3.06.2: profile recipient selection already respected canSend independently of friendship. Disabled recipients now explicitly say “Can't receive”. Server #484 confirms endpoint/send fixtures; no server code imported or changed in this unit.
- B5-3.06.3/.4: post, Verse and profile multi-selection caps at10; an11th shows exactly failRora("You can share with up to 10 people at a time"). A completed successful batch briefly labels the green button Sent for1400ms, then Send; existing toast and reliable-operation payload/identity/status-first recovery are unchanged. Legacy pending single-share recovery remains intact.
- B5-3.07.1/.2: extracted the Joined feed's full open-view markup and lifecycle into PostOpenView. Feed, authorized DM/shared-post and Saved now use that component. SharedVersePostDialog retains its permission read and locked/joinable states, but member posts no longer wrap a collapsed card in black chrome with an extra round X. Existing Reader close/header/footer and other media presentation are retained. Outside press and Android Back close the view; child dismissal retains its parent. Media index is not reset by a child-sheet render.
- B5-3.07.3: Reader Share was already invoked but painted below its parent (iMac2147483001 vs3200). Phone Share now uses the shell layer base+30, above the Feed base+1; the same relationship serves the extracted Saved/chat view. No recipe action implementation was rewritten.
- B5-3.08.1: shared full-page swipe handler now requires the left32px edge, retaining vertical intent rejection, horizontal content/field exclusion, modal blocking, existing distance/flick thresholds and short-release spring-back. DM, external profile, Settings/subpages and preview already register this handler. Web's browser-owned left24px remains delegated. Full-page Verse-info routing and all-page native coverage remain to audit. Half overlays do not register the page handler. Tab and reply swipes are unchanged.
- B5-3.08.2: member shared/Saved centre outside close follows Feed; loading/locked/joinable outside close added. MainSurfaceModal retains ordinary outside close and now refuses it for nonempty typed fields and Delete/Leave/Block titles; explicit dismissOnOutside=false is also available. Full centre-overlay inventory remains open.
- B5-3.05.1/.2: active dots use existing #46d46f across Main Profile/Friends/Verse activity; idle/offline states retain their meaning. Main recipe action and Profile Verse share/stat icons use the paper airplane. Recipe icons change only their lucide import from Share2 to Send, preserving existing callbacks, exports and component contracts. Each touched file is listed below.

## Verification and limits

Meaningful fixtures exercise actual components with all network writes intercepted. Source-wide legal validation keeps activationAllowed=false. A previous Windows newline binding mismatch for VersesSection was found by comparing committed blobs and corrected to the canonical LF hash; no application change was required for that correction. Four inherited legal readiness issues remain, no source mismatch.

11 Node tests pass (shareDelivery, sharedContentReturn, historyBack). Focused lint has zero errors and10 warnings: existing mixed-component exports/hooks plus the new shared open-state helper export. 74 browser assertions pass at390px: all share variants and generic comment sheet keyboard geometry; policy-refused rows,10cap/exact refusal/Sent transitions; five-family exact open DOM; actual Saved Reader/Aesthetic/Showcase entry; Reader nested stacking; outside close/unsaved/destructive protections; edge gate. An isolated Vite server had stale transforms after file updates; restarted only our5197 process with polling, then reran against fresh source. Development installation evidence follows below.

B5-3.06.1 input-overlay inventory: ShareSheetModal profile/post/Verse/forward (one hook); MainCommentsSheet/CommentsComposer through MobileBottomSheet (one hook); GroupCreateModal, GroupManageModal and other MobileBottomSheet consumers inherit it. No-field action/info sheets remain content-sized. Custom profile edit, message edit and report surfaces still need bounded inventory/physical checks; report and editor draft/destructive safeguards must remain. Inline profile comments are full-page inputs, not half sheets, and their existing reveal path remains.

B5-3.08.2 inventory: PostOpenView; shared-post read/locked/joinable wrapper; MainSurfaceModal. Other specialized centre dialogs remain an explicit audit, not blanket certification. No iPhone result or owner acceptance is claimed. Final combined-R delivery is pending.

Server #484/525ec276 contracts read as context: joinState, accepted event registry and identity projection await the next contract unit. Source not merged here. Card identity/description and remaining native-title audit from unit1 remain. No new production action, schema write or deploy.

## Android development receipt

Source **4068bbb8dad43152b119890c01784605519a603e** was pushed before building and installed once in place after both successful relay GO gates. The publication after this source adds only documentation/evidence. No native/backend source changed.

- APK SHA256: `062138000fde7db8ba26e99835f31afd76e5dd0aeb66ce4aff3e89bcb0a9892d`, 25,619,496 bytes. Pulled installed base.apk matches exactly.
- Signer SHA256: `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`, unchanged. 160/160 packaged assets match the synced web project; 158 dist files match. Seven Firebase resources unchanged.
- Entry: `/assets/index-9NeRwZqd.js`. Release configuration retains API `https://api.rorasocial.com` and Android site origin `https://app.rorasocial.com`. Build environment was process-local; no production configuration changed.
- Mobile Vite build/private-plane guard passed (67 text assets, zero forbidden references); Gradle assembleDebug passed (277 tasks). See build-verify.json and build logs.
- Fresh preservation at 07:03:57Z, 07:16:12Z immediately before install, 07:16:56Z after launch, 07:21:27Z after observations and 07:25:21Z final: account30, **12 identical draft rows and zero actions**. Full journal hash remained `6bbde2451c2b1331d836924376edffbb232cd3219054f8eb0af253db227e022a`. connect.sid and rora_push_install hashes are unchanged. The CSRF cookie rotated normally; an aggregate-cookie hash therefore differs and is not evidence of a session reset.
- Returned to the initial Library surface, keyboard closed; exclusive device lock and temporary WebView forwards released. No real social write, typing into drafts, reset, logout or account switch.

[Machine receipt](round3-overlays-evidence/receipt.json) and [offline evidence verifier](round3-overlays-evidence/verify-observations.py) distinguish native input from read-only DOM geometry. Screenshots and recordings stay private under `C:\rw\main-b4\output\main-b5-r3-overlays`; the receipt records their hashes.

| ID | Native Samsung observation on dev4068 | Remaining limit |
| --- | --- | --- |
| B5-3.06.1 | Profile and Saved Reader Share: native empty search focus opens Samsung keyboard; overlay stays 832px high, card remains top124.8/height707.2/bottom832, title unchanged. Search and Send alone move above keyboard top474; Send bottom465.69. Closing keyboard restores resting geometry. Reader comments remain top434/height398/bottom832 while the empty field rises to bottom466.42. | Other custom input overlays, fresh inner-scroll coverage and iPhone remain. |
| B5-3.07.1 | Existing Saved Reader opens Feed's full reading view, original header and footer actions, without the collapsed-card/extra-X wrapper. | Other families have fixtures; no physical all-family/DM post matrix claimed. |
| B5-3.07.2/.3 | Reader Share opens above the post (2147483030 versus2147483001), parent inert; Back closes only Share. Reader discussion still opens afterward. Native outside tap closes the post. | No live send; Works and other recipe-native action paths still need physical review. |
| B5-3.08.1 | Existing DM: non-edge swipe stays in chat; short edge drag moves then returns; long edge drag reveals the list. Captured in native screen recording. | Other registered pages, fast-flick matrix, Verse info and iPhone pending. |
| B5-3.08.2 | Native outside tap closes Saved Reader. Fixture checks protect typed input and Delete/Leave/Block MainSurfaceModal. | Specialized centre-dialog inventory remains open. |
| B5-3.P.1 | Two approximately28-second native recordings retained. Sampled DM frames show displacement, return and completed navigation. Keyboard recording shows field relocation without card movement; screenshots establish actual Samsung IME placement. | Motion is qualitative, not a frame-time/jank certification. Star/Sent native animation and iPhone pending. |

The first DM completion probe incorrectly tested whether the Back element existed, which also counts hidden DOM. The contemporaneous screenshot shows the list; dm-long-settled.json checks visibility and confirms the chat hidden/list visible. No code change or repeat gesture was needed.

This is **client-progress**, not the complete round-3 candidate. Next: integrate server525ec276 for preview/join requests and identity projections, finish title/like and overlay inventories, then obtain independent client/iPhone checks. Round-2 owner checks remain carried.

## Coexistence inventory

Each recipe file below changes exactly one icon import for B5-3.05.2; callbacks/layout/state are untouched:

- `rora-frontend/src/blocks/features/aestheticTrackerCard.jsx`
- `rora-frontend/src/blocks/features/collection-atlas/atlasKit.jsx`
- `rora-frontend/src/blocks/features/discovery-loop/discoveryLoopKit.jsx`
- `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx`
- `rora-frontend/src/blocks/features/overlays/aestheticTrackerOverlay.jsx`
- `rora-frontend/src/blocks/features/reader/ReaderView.jsx`
- `rora-frontend/src/blocks/features/reader/parts/ReaderParts.jsx`
- `rora-frontend/src/blocks/features/reader/roots/ReaderBroadsheetRoot.jsx`
- `rora-frontend/src/blocks/features/reader/roots/ReaderInkArchiveRoot.jsx`
- `rora-frontend/src/blocks/features/reader/roots/ReaderReadingRoomRoot.jsx`
- `rora-frontend/src/blocks/features/showcase/ShowcaseAbout.jsx`
- `rora-frontend/src/blocks/features/showcase/ShowcaseWorkView.jsx`
- `rora-frontend/src/blocks/features/showcase/presentation/ShowcaseLayoutParts.jsx`
- `rora-frontend/src/blocks/features/showcase/roots/ShowcaseCabinetRoot.jsx`
- `rora-frontend/src/blocks/features/showcase/roots/ShowcaseHomeRailRoot.jsx`
- `rora-frontend/src/blocks/features/showcase/roots/ShowcasePromenadeRoot.jsx`

Other entry points: rora-frontend/src/main/sections/FeedSection.jsx (B5-3.07, extract existing open renderer); rora-frontend/src/main/components/renderers/RecipePacketCards.jsx (B5-3.05.2 airplane); rora-frontend/src/main/messages/components/SharedPostOverlay.jsx (B5-3.05.2 airplane). No backend or native project edit.

VERSE-LANE FILES TOUCHED: every path above with its requirement and reason.
VERSE-LANE CONTACT: none; only B5 sources used. Expected dev8f6a was installed at first read. No Verse branch/worktree/session was used.
