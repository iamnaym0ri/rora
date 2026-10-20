# MAIN-B5 round 3: contracts, identity and overlay audit

Task `android-incorporate-server`, execution `android-mvgd2dkd-ojwcw`, 2026-10-20. This is **client-progress**. Application source and installed development build: **`9ef9345f4d3b2ee26007ebb381ac23c634c90de6`** on `android/main-batch5`. The publication after this source adds evidence and ledger/index documentation only.

Exact server source **`e29dfcce233c89ed31181e0d9df4b41f62de1e0b`** (#504, complete declaration #507) was fetched and merged as `6885e6b15`. No backend file was authored by Android. The existing iOS source `795bfbe491c300006012f844e9c46a626e6db6ab` remains integrated, with the server's docs-only review #489. The iMac's bounded server re-review and the independent shared-client review are not claimed here.

## Implemented

### Preview and inbox contracts: B5-3.04

`main/verses/useVerseJoinState.js` reads C5-3.04 and scopes responses to account, Verse and native session generation. It refreshes on open/focus and every 30 seconds while visible, suppresses overlapping reads during a mutation, rejects stale responses, and guards duplicate same-frame actions. Request and cancellation read status before writing; an uncertain response performs a read, never a blind resend.

`pages/VersePreviewPage.jsx` consumes `joinState`: Join, Request to join, Request sent, and Enter. Development and locked buttons remain tappable but greyed, with the exact red-X texts. Development members see the greyed Enter. First-generation members enter normally. Request sent opens **“Cancel your request?”** with explicit Keep request / Cancel request choices. Sending or cancelling a request produces no toast. Public joining follows the existing join contract and enters immediately after success. Invitation tokens and dormant-account handling remain intact.

`main/inbox/useMainInbox.js`, `MainInboxItem.jsx`, `inboxRows.js`, `inboxEventRegistry.js` and `InboxVerseText.jsx` implement the new request decisions and acceptance event:

- Requester picture opens their profile; Accept and Decline stay in the Requests item. Accept still sends the established `approve` action.
- Cards are removed only after a confirmed result. `409 join_request_accept_in_progress`, `409 join_request_superseded` and `503 join_request_accept_failed` re-read the inbox and retain an actionable card if it still exists. Retry is explicit; there is no automatic second POST.
- The client fences results by account/client/session and guards repeated clicks.
- Actor-less `verse_join_accepted` works for v1 and v2. The server's `verse_identity` supplies the native-font name in **“<verse name> invitation request accepted”** and the destination remains its Verse preview.
- Silent decline and immediate membership are the server's responsibilities, integrated unchanged. The server reports 25 join tests, 121 combined contract tests and nine disposable-Postgres checks. D11/D12 are **not applied** by this work; production application remains in the release proposal.

### Identity and descriptions: B5-3.01.5, B5-3.03, B5-3.09.1

`useVerseIdentity.js` consumes supplied complete identity or the existing viewer-scoped batched engagement store. `VerseDescription.jsx`, `useVersePresentation.js`, `NativeVerseTitle.jsx` and `VerseName.jsx` provide a shared projection. This adds no per-card identity fetch. Notifications use their supplied identity without a second lookup.

Server `identity.name` and `identity.description` now win, including an explicitly absent description. A withheld description stays withheld. Legacy built-in fallback remains for compatibility with the currently deployed API; once the new projection is available, the server's single built-in source wins. The unit-1 cause remains documented: recipe/slug prefixes, placeholder-first precedence and inconsistent API description projections.

| Surface | Implementation / audit result |
| --- | --- |
| Joined, Library and Owned cards, phone/tablet/desktop | Shared native title and authoritative one-line description; phone layout unchanged from unit 1 |
| Card-tap overlay | Native title, full description and actions; no member/details metadata |
| Preview and Verse info | Identity first, showcase fallback; Aesthetic sparkles only on preview title |
| Verse comments title and feed bundle | Shared native title retained |
| Profile Verse posts and summary renderers | Shared presentation/description |
| Notifications v1/v2 | `InboxVerseText`, server `verse_identity`, actor-less acceptance supported |
| Share preview and DM cards | Shared presentation; legacy post/board cards, join prompts and deep-link prompts now use native Verse labels |
| Look Into | Rail, Messages header and detail title all use shared presentation |
| Friends Activity / Overview / support labels | Native title or normalized display-name resolver, avoiding slug-as-name labels |

Duplicate names remain separate IDs. Display-name normalization changes presentation only; it does not rewrite identifiers. The actual user-authored uppercase “MY LIBLARY” is preserved.

### Scarlet hearts: B5-3.01.6

The shared `HeartI` default is `#FF2400`. The native generic post now passes its actual `liked` flag to that icon. Aesthetic phone feed/focus active-heart rules use scarlet instead of pink/accent; Main native-feed and recipe active-heart controls use the same colour. Existing Main post/card/overlay/comment controls inherit the shared icon or the unit-1 scarlet rules. No live like was performed.

### Outside closing and post closing: B5-3.07.2, B5-3.08.2

| Overlay group | Outside action |
| --- | --- |
| Shared `PostOpenView`, Saved focus, shared Verse post, Overview information/entry/slot, search, GIF and ordinary join prompts | Existing target-only dismissal retained |
| Legacy shared deep-link prompt and chat image viewer | Target-only dismissal added |
| VC centre view | Dismisses only if its chat input is empty |
| Profile editor; Group Create / Manage; Main composer; Report | Ignore outside taps while their local draft is dirty/nonempty |
| Main post delete, Profile single/batch delete, Block, Settings lifecycle/transfer | Outside dismissal removed; explicit buttons retained |
| Leave/deactivate and mandatory legal gates | Existing explicit-choice boundaries retained |
| MainSurfaceModal | Unit-2 nonempty-input and Delete/Leave/Block title guard retained |

Existing shared post closing retains the Feed renderer's own controls, Android Back and outside dismissal. Half overlays keep their bezel gestures. Full-page swipe registrations cover DM, external profiles, Settings and subpages, and preview. Phone Verse info is a bottom sheet, so it is excluded from horizontal page-back gestures under owner answer D2.

## Verification

- **44 Node tests passed:** inbox rows/API/action boundaries, Verse engagement and title cache.
- **31 inbox vocabulary checks passed** against the integrated backend/frontend registries.
- **112 isolated browser assertions passed** using actual preview/inbox components at widths 390, 834 and 1440: seven join states, exact refusals, public entry, request/cancel, uncertain-response reconciliation, unavailable status, duplicate clicks, retryable conflicts, both inbox versions, avatar/destination and batched identity.
- **11 additional browser assertions passed** for destructive, blank and dirty custom overlays, without any mutation.
- Focused ESLint: zero errors; one existing ProfileSection ref warning and three fixture fast-refresh warnings. `git diff --check` passed.
- Required mobile build checks passed: command-panel 18/18, freeze 9526/9526; Vite mobile/private-plane guard passed, 67 text assets and zero forbidden references. Gradle passed, 277 tasks.
- Legal source bindings were refreshed only for the three changed, already-bound client files. Activation remains false; the four inherited readiness issues remain, with no source-binding mismatch.

The browser fixture stubs all network access and uses invalid fixture origins. These are implementation checks, **not physical gesture or keyboard evidence**. Runnable browser probes and their structured results are in [the evidence directory](round3-contracts-evidence/). Prior unit-1/unit-2 checks are carried, not claimed as rerun.

## Development installation and physical observations

Both relay GO gates passed. The initial build attempt lacked the process-local backend URL; the next Gradle invocation lacked the SDK path. Those setup failures preceded installation. Corrected process-only configuration built the same committed source. **One in-place install** succeeded at 07:59:53Z.

- APK SHA256 **`66fa0892d53a53981f42e20e3eb6b903f5d4c4abfcad5098b384ec1bab83c329`**, 26,584,624 bytes; installed APK pulled afterward matches exactly.
- Original signer **`2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`**; all 160 packaged web assets match sync, and 158 dist files match. Seven Firebase resources match the prior build.
- Expected previous dev4068 APK was present (`06213800…`); no unexpected Verse-lane build. Entry now `/assets/index-DMXeoXpB.js`.
- Before, immediately preinstall, after launch and final snapshots: account **30**, **12 identical drafts, zero actions**, journal hash `6bbde2451c2b1331d836924376edffbb232cd3219054f8eb0af253db227e022a`. Session and push-cookie hashes remain unchanged. Aggregate cookie hashes can change with CSRF rotation.
- Android site origin remains `https://app.rorasocial.com`; API is `https://api.rorasocial.com`. No production configuration changed.

| Native observation on dev9ef9345f4 | Result / limit |
| --- | --- |
| Joined cards and Aesthetic card-tap overlay | Own descriptions and native names visible; overlay contains full description and buttons. No social action |
| Aesthetic preview and info | Enter displayed; preview title alone has sparkles, info title “Aesthetic”; original native font. Back closes info |
| Preview edge swipe starting at device x36 (CSS x12.8) | Returns from Aesthetic preview to Verses; screenshot and native-input record retained |
| Preview swipe starting at device x12 (CSS x4.3) | Does not start. The page begins at CSS x8, and `useSwipeBack` requires the touch target to be inside the page. **Outer gutter remains a known gap** |
| Anime Library Preview | Live `/verses/preview/anime` returns **404**; no button is rendered. **Not a successful development-refusal test** |
| Preservation and cleanup | Returned to Library with keyboard closed; lock and temporary forwards released. No real request, join, share, message, favourite, like, comment or report |

A 45-second native recording captures the Anime failure journey, not a smoothness certification. Screenshots and recordings remain private under `C:\rw\main-b4\output\main-b5-r3-contracts`; the receipt records hashes. `development-refusal.png` was an early misleading filename and has been renamed `anime-preview-404.png`. The Library final screenshot was captured during loading and is not used as card-layout proof.

## Remaining work and exact follow-ups

1. **B5-3.06.1:** generic phone `MainSurfaceModal` support forms still lack the anchored-input handling already implemented for Share and MobileBottomSheet/Comments. Finish this inventory and physically verify it. Prior Samsung keyboard evidence remains in unit 2.
2. **B5-3.08.1:** accept starts in the page's outer 8px left gutter while preserving modal isolation and horizontal-content ownership; verify full-page variants and fast flicks. The physical x12/x36 contrast above identifies the cause without a speculative CSS change.
3. **B5-3.04.2:** server/coordinator should investigate Anime's authenticated preview 404. At integrated e29dfcce, `getVersePreview` resolves the exact slug via `fetchVerseBySlug` and may also refuse preview access; the observed 404 alone does not distinguish these causes. Check built-in slug/access projections for Anime/Tech/Car. Do not infer that deploying e29 fixes this: the preview resolver is unchanged by that delta.
4. Complete larger-layout/card/shared-post regression coverage and all-family physical closing/nested-share checks. Native star/Sent motion must use isolated fixtures; no real writes are allowed. Independent iPhone/client review, combined R deployment verification and final same-R installs remain.
5. Tool-only issue: a failed JS-located tap exits before the phone helper's `finally`, leaving its own tcp9222 forward. This turn removed only the proven own stranded forward. The helper was not edited. Final status has no forward or lock.

Owner checks carried from round 2 remain: chat-app links cold/warm, unfurls, signed-out signup destination, admin portal appearance and H1. The already-recorded TTL drop from 15 to 12 is not a new loss this turn. No owner acceptance is claimed.

## Coexistence

VERSE-LANE FILES TOUCHED:

- `rora-frontend/src/blocks/features/postBlock.jsx` — B5-3.01.6, one prop passes actual liked state to the shared scarlet icon.
- `rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css` — B5-3.01.6, two active-heart colour rules only.

Main entry points changed minimally: `main/feed/useVersePresentation.js` (B5-3.03.1 authoritative identity), `main/sections/VersesSection.jsx` (B5-3.01.5 description component), `main/messages/MessagesSection.jsx`, `main/messages/components/LookIntoRail.jsx`, `MessageView.jsx`, `SharedPostCard.jsx`, `SharedPostOverlay.jsx`, `SharedBoardCard.jsx`, `JoinVerseModal.jsx` and `SharedPostDeepLinkPrompt.jsx` (B5-3.03.1 native labels; the deep-link prompt also B5-3.08.2 outside close). The sixteen prior share-icon-only recipe edits remain declared in [unit 2](round3-overlays.md); they were not edited again.

VERSE-LANE CONTACT: none. Only B5 branches and the managed worktree were used; the expected previous B5 APK was installed. Backend `verseArch` was read for contract/404 diagnosis only; no Android-authored backend or native iOS change.
