# MAIN-B5 client candidate

**Current correction:** [C1/C2 corrected candidate](review-corrections.md), codea39edec94, supersedes the video-ownership and Main-post resolver implementation below. Same server9eea9318/nativeec19d603 bindings; bounded re-review pending.

**Latest binding:** [server-source rebind](server-rebind.md) supersedes the backend input/review status below: server9eea9318, unchanged nativeec19d603 and application source. The original implementation inventory and labelled evidence below remain unchanged.

Task `android-incorporate-ios`, owner retry `android-mvd6n8h1-2edgh.a2`. The pause checkpoint is superseded: the remaining build completed, and this source is submitted as **client-candidate for independent review**. No independent client pass, combined R, final installation or owner acceptance is claimed.

Implementation remains **35a7daafa7c4813995ce0241085a16d3fbf17261**. Built exact **abd102d7ef4872be21c7b508c3365a75c82580f2**; this publication adds reports/ledger only, with identical application source. Review the exact publication commit in the relay handoff against base `ce477fc694f2805db541b2a8eec67dae869cd584`.

## Resumed state and build

[Retry state](candidate-evidence/retry-state.json) records fresh remote/HEAD, board and physical-device reads before side effects. Local and remote client were both abd102d7e. The existing APK was still acff4c346e0ba85f5244d5109b8978be132ec1e67c3f550f98ad886f0d51dd3e, matching development66999753e. Account30 had16 drafts and0 actions, with journal5078843572e45e98fe2534268ca9f19d20d5d121e68f21a397bb19edd3de8dbd unchanged. No prior build/install was repeated: #361 and the artifact hashes confirmed the first attempt stopped before building.

`check_go(android-build)` accepted the supplied retry state and returned GO. Existing JDK21/release-profile scripts were used; no production environment was changed. [Build receipt](candidate-evidence/build-receipt.json):

- Mobile bundle, private-data-plane guard and Capacitor Android sync: PASS. Guard checked67 text assets/8,035,539 bytes, zero forbidden findings.
- Gradle assembleDebug: PASS,277 tasks (27 executed,250 up-to-date). Build-required command-panel freeze9526/9526 and operations18/18 also passed. No recipe source was changed by the build.
- APK SHA256: **48d88bfeb482baa7397f4dcfe9be7c18cc5952704082c36f047c72ddf4390a2d**.
- Signing SHA256: `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`, unchanged. App ID `com.rorasocial.app`; top-level Capacitor `zoomEnabled=false`.
- All159 packaged web assets byte-match the synced assets; zero mismatches. Receipt generation initially looked under android.zoomEnabled; inspection corrected that receipt lookup to the existing top-level setting. No app correction/rebuild was required.
- Logs: [mobile](candidate-evidence/mobile-build.txt), [sync](candidate-evidence/cap-sync.txt), [Gradle](candidate-evidence/gradle.txt), [signing](candidate-evidence/signing.txt). Existing bundle-size/flatDir/Gradle deprecation warnings remain.

No development install was needed to complete this resumed build/publication step. The phone's existing Inbox overlay on Feed was left as found; no touch navigation, text, social action, account/session change or new row occurred. Read-only inspection and screenshot only; device lock released, forwards empty. Screenshot remains private in `output/main-b5-candidate-before.png`. Current installed artifact is the old acff4c… build, **not this candidate**. Existing and future physical evidence remain separately labelled.

## Candidate scope and evidence

All current integration inputs are consumed: server #353 **c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0**, iMac #350/#352 **ec19d603937fae926b34d98ffd03e721540610bd**. [Input hashes](candidate-evidence/inputs.json) verify all supplied iMac artifacts. Native/backend contributions are not merged into the Android branch; server assembly must include their exact reviewed sources.

The full implementation, fixture results and remaining limits are recorded in:

- [Comment cluster](comment-cluster.md): optimistic delivery presentation, edited suffix, common ages, background refresh, Profile comment layout/keyboard handling.
- [Post chrome](post-chrome.md): every-post wrapper/ellipsis, report portal root-cause fix, reason overlay, outcome toasts, native title fonts.
- [Media and sections](media-sections.md): Main pinch wrapper, attachment preview/reorder, Library/Create/Connections changes.
- [Share integration](share.md): native share/app handoff/App Links, recipe preview/internal share identity, DM member/public/locked handling, Profile share/search, keyed Main/Profile edits and bug metadata.
- [Integration5](integration.md): authoritative shelves/fonts; five files and original-operation refused retry; native Look Into grouped pending delivery/bug reporting; shared-post parity; actual creator gesture and share-handle fixes. Its physical Android receipt remains valid for the exact older development sources it names.
- [Final integration checkpoint](candidate-checkpoint.md): explicit dormant metadata/predefined Reactivate and friendly403/404/409/503; ZOOM-01 first-touch video controls; LINK-01 one document-lifetime listener/launch snapshot and content/token/account readiness; LINK-02 exact post query and rora_web retention; restored explicit Main-post Profile renderer and bounded older-post lookup. Pause notes in that historical report are superseded by this successful build.

Unchanged evidence carried forward, without rerunning tests already passed:69/69 [focused tests](candidate-evidence/node-tests.txt),38 [browser assertions](candidate-evidence/browser-proof.json) at360/390/430px, zero lint errors/two pre-existing warnings. The browser fixture uses actual ShareLanding/Profile/shared-post components with all external requests blocked. Paused/playing video gesture restoration passes there; it is not iOS native-control certification. Legal activation remains false, with no source-binding mismatch and four inherited release-readiness issues.

## Independent review status

Server #358 (`d5cacbf6-bf4e-4aa3-97f8-5ca80bb66588`) is **ios-review PASS** on exact ec19d603. It confirms the B4 KVO hold is byte-identical, Profile scope is bounded, share bridge origins/targets are restricted, and native links/entitlements match the contract. Native source is unchanged by the later iMac review-doc commit5ae80bc5b6c3234a7b23c830ec72770220185823.

iMac #359 (`4c501bae-e9b0-446b-a129-5153756b80fe`) is **server-review CHANGES REQUIRED** on c27eca4c. Server owns the pending R4 public JSON/HTML outreach exclusion, R6 authoritative mixed-report safety preservation, R7 deletion-first preservation fence race, R8 safety pagination, and D2 runtime-role proof correction. These are not fixed or approved by this client publication. Server #360/#363 reports work underway. No new server-source has been consumed in this turn; a later source may require another client publication.

## Required review and remaining gaps

1. iMac: review the exact complete client candidate, then physically retest significant changes, especially ZOOM-01 video pinch **and normal video controls/play-pause taps**. First-touch controls suppression is source/fixture-tested; prior native-fullscreen conflict is not yet physically certified fixed. Preserve the native B4 outer-scroll hold.
2. LINK-01/02: verify native event/launch arrival, remount, resolver errors and account/token ownership on the candidate. Android cold/warm frame proof moves to release observation by owner tap after W1. The prior explicit-package VIEW command was rejected by automatic approval review (`blocked by policy`), did not execute, and was not retried/circumvented. Current publication makes no new physical link claim.
3. B5-01.2/01.4 remain **partial for native Reader/Showcase discussion edits**: no keyed edit receipt contract exists there. Retry remains read-only reconciliation; the client never invents a new-ID resend. Keyed Main/Profile paths are implemented and fixture-proven. This limitation must stay visible in candidate review and the final per-ID report.
4. B5-09.14: no social apps were installed at the prior Android check. Installed-app targeting is unverified; website fallback is implemented but no new physical fallback observation was performed in this build/publication turn. Never complete an external share to test.
5. Backend review corrections, sensitive production D/B/W steps, W1 links/OG hosting, read-only deployment verification, same-combined-R installs and final read-only observations remain separate gates. Server-backed recipient search is not live until deployment. All-family physical media coverage and frame-time performance certification remain incomplete.

The ledger keeps source, independent review, Android/iPhone observations and owner acceptance separate. iMac350's physical image3.684x/page1/outer0/feed641, five-preview component reorder, actual Create header/edge return and35-row preservation are carried with their original development assembly; they do not certify this candidate.

## Coexistence

VERSE-LANE FILES TOUCHED: none in this retry (reports only). Cumulative candidate declarations below remain in force; all are B5-scoped. No Verse branches/worktrees, commits or sessions used. No backend/admin/iOS source authored.

| Candidate boundary path (under rora-frontend/src/) | Requirement and reason |
|---|---|
| blocks/features/reader/ReaderView.jsx | B5-01.6/03: optional timestamp/edited-suffix presentation props only; standalone defaults retained |
| blocks/features/showcase/ShowcaseDiscussion.jsx | B5-01.6/03: same minimal optional props |
| main/feed/MainCommentsSheet.jsx | B5-01/02/03/15.8: Main presentation/controller and receipt adapter |
| main/feed/useVersePresentation.js | B5-08: supplied font precedence/native fallback without extra title reads |
| main/sections/FeedSection.jsx | B5-01.6/03/05/08/09: Main wrapper, timestamp, title and authorized share packet |
| main/sections/VersesSection.jsx | B5-07.2/12.1: confirmed join toast/background Library refresh |
| main/utils/verseCatalog.js | B5-12: authoritative exclusive shelves, retaining admission |
| main/messages/MessagesSection.jsx | B5-07/09/10/11: Main share routing and grouped reliable attachment delivery |
| main/messages/components/LookIntoWorkDiscussion.jsx | B5-02/03: Main discussion timestamps/refresh/controller opt-in |
| main/messages/components/AttachmentPicker.jsx | B5-11: square previews/five-item order |
| main/messages/components/MessageComposer.jsx | B5-11: picker count/order and send grouping |
| main/messages/components/MessageView.jsx | B5-11: grouped media presentation |
| main/messages/components/LookIntoNativeConversation.jsx | B5-11: native DM grouped pending delivery |
| main/messages/components/NativeSubmissionRows.jsx | B5-11: original-operation pending/failure/retry/report rows |
| main/messages/components/SharedPostCard.jsx | B5-09.7/09.10/10.1: access-aware post/profile cards |
| main/messages/components/useAttachmentDrag.js | B5-11.3: scoped preview drag |
| main/messages/lib/attachmentTypes.js | B5-11.6: five-file admission, unchanged per-file50MB |
| main/messages/lib/mainAttachmentActions.js | B5-11.4/11.6: same-ID ordered staged sends |
| main/messages/lib/nativeAttachmentActions.js | B5-11.4/11.6: native DM staged operation identity |
| main/messages/lib/reorderAttachments.js | B5-11.3: preserve file identities through ordering |
| pages/VerseCreatorFlow.jsx | B5-13: close gesture/maroon button |
| pages/VerseGenerateFlow.jsx | B5-13: actual Main creator root-edge gesture/maroon button |
| pages/VersePreviewPage.jsx | B5-07.2: confirmed join toast only |
| pages/ShareLandingPage.jsx | B5-09.17/10.1: minimal destination/token handoff at Verse-entry boundary |

VERSE-LANE CONTACT: none. Fresh installed APK matches the expected B5 development receipt. No live schema or other-lane work was inspected or changed.
