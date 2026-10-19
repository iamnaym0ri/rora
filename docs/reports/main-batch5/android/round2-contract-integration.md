# MAIN-B5 round 2: source integration and iPhone finding corrections

Implementation: `9b97bcfe3015e562dd8e17e625ff3993922813d1`, on `android/main-batch5`, delta from client `8c4de81ee` and accepted R `28f1646a`. Task `android-incorporate-ios`, execution `android-mvfnztpz-6uqpw`. **Client progress, not a complete candidate.** Nothing installed or deployed in this unit.

## Exact inputs and ownership

- Server #418 `7e2350aca7cb52f8923fa4f8348fbd0ce32f8b0f` (includes #413 `8fd1c40c`) fetched and merged at `c5763ea73`.
- iMac #415 `6a5282e00e3e999ee7dad1f399ee8a0a54f89a49` fetched and merged at `4a0137bf2`. Physical report hash matched `e55804c928e7cd85eee1fcd4807259d1cad3c1e6e2a74095a275eeae48095f4f`. This includes native fallback `e42c4e4c` without Android-authored iOS changes.
- Server privacy review #417 requests R1/R2 corrections. These remain open at the integrated server source; this report does not claim a server review pass. D8/D9 are server release inputs, not applied by this agent.
- iMac observations were on installed R, not this client. Account 28 evidence is **31 drafts + 3 failed actions**, with the absent empty draft predating that unit; do not relabel this as a new 32-draft receipt.

## Implemented in this unit

| IDs | Change and evidence |
|---|---|
| B5-2.03.4 | Integrated native iOS absent/failed-app sheet fallback. Shared JS `performExternalShare` copies, emits Copied, paints, then opens **all four** social targets on both platforms. X keeps its prefilled app/web composer. Android retains targeted intent, copy-before-launch fallback, then system sheet. Fixture result `completed:true` means handoff only, never delivered. Per-app Android physical observations remain due. |
| B5-2.04.1–04.2 | Separate bounded `roratrial://link/s/...` parser, Android `link` host filter, native four-type dispatch and Verse-preview completion acknowledgement. OAuth remains separate. New content landing gates post/Verse-post/Verse/profile before content lookup: signed-out → `/register?next=/s/...`; signed-in → authorized destination. Website pages expose a user-activated Open in Rora handoff if a chat browser suppresses App/Universal Links. No signed-out profile card or blue unavailable landing in these four paths. Existing board/tracker paths retained. Registration/login/OAuth next propagation was already present and is reused. |
| B5-2.05.2 / 05.4 / 05.5 | Canonical `/s/verse/<id>` links. Share overlay reads `/rora/main/verses/:id/share-card`; DM reads server `sharedContent.card`. Both reuse the actual profile Verse presentation with static stats/member count. Rora uses the star and Rora name. Anonymous author has no profile action; permitted owner author uses server `profilePath`. DM retains Preview; overlay omits it. External generated cards remain server-owned and release/real-unfurl proof is pending. |
| B5-2.06.2 | Focused profile picker binds to visualViewport, caps the sheet and brings the actual body scroll to its end. Exactly three 56px rows remain, with Send above the keyboard boundary. The iOS native outer-scroll hold is unchanged. |
| B5-2.08.3 / 09.2 (partial) | Profile comment controller now honors server `commentAccess` on initial read **and** background refresh; only `read_write` enables new comment/reply. Missing access fails closed for profile Verse comments. Anonymous comment authors no longer fall back to username profile navigation. Remaining Verse-card access integration and anonymous surfaces are pending. |
| B5-2.10.1–10.3 | Server `libraryShelves` determines order/titles; row `library_shelves` determines membership. The client no longer infers shelves from visibility/recipe. Empty shelves hidden; names sorted within each. Missing new contract is a truthful read failure, not an empty Library. |
| B5-2.11.1 / 11.3 | Visible DM Verse-post cards fetch the participant-bound thread/message shared-post endpoint and render through `JoinedFeedPost`, inside inert feed chrome. No copied renderer. The centre view rereads the same message binding; no by-ID fallback if a binding is malformed. Nonmembers get Preview/Cancel, plus Join only when `canSelfJoin === true`; member actions retain server authorization. Reads abort when the card/session changes. |
| B5-2.11.2 / 12.2 (partial) | Centre uses the message-bound read and correct profile-opening helper. The initial Joined renderer is retained. Its secondary expanded content renderer and full all-family interaction parity are still incomplete; Saved physical/all-family checks remain due. |
| B5-2.12.1 | Native DOM listeners contain touch/wheel events in the inner comment list. Native scrolling owns the middle; boundary moves prevent chaining until finger release. Parent capture cancels existing momentum without routing the inner gesture. |
| B5-2.12.4 | Own and other profile pages share a bounded pull gesture on their actual DOM root, enabled only at the top and outside editors/dialogs/inner comments. One read per pull, a small spinner, silent profile refresh, retained DOM/drafts/focus, and an in-place retry message on failure. Physical smoothness is unverified. |

## Verification

[Machine evidence and repeatable browser scripts](round2-contract-evidence/verification.json).

- **29 focused Node tests pass** across content links/native ownership/share policy/catalog, comment access/background reads and profile comment normalization.
- **52 server-authored UA/link fixtures pass** against the integrated Vercel configuration and HTML helpers, including human in-app browsers and real crawlers. No network or live content needed.
- Isolated Chromium: actual Reader DM renderer; private/public prompt gates; no social writes; sign-up retains profile link with zero pre-auth reads; handoff href; return to content; actual ProfileSection pull issues exactly one read and retains its DOM.
- Keyboard simulation at 390×844 / visible height508: inner height168, three rows56 each, Send bottom490.203, body bottom491, remaining body scroll0. [Screenshot](round2-contract-evidence/b5r2-keyboard.png).
- Actual compact comment component: top/bottom moves prevented, middle native move allowed, zero moves escaped; list313/scroll633. Public read-only response still shows six fixture comments and removes the write composer. **Synthetic browser events are not physical touch evidence.**
- Targeted ESLint: zero errors; two inherited warnings (mixed component export and ProfileSection ref cleanup). New comment/gesture files have zero diagnostics.
- Final Vite build: **2,819 modules**, pass. Private-plane bundle: **69 text assets / 8,017,936 bytes / 0 forbidden findings**. First build caught stale source bindings; updated only the two affected client hashes, then final build passed.
- Android `:app:processDebugMainManifest`: **27 tasks, pass** under GO. New content filter merges correctly. No APK built/installed. Debug push configuration warning remains a packaging limitation, not a new delivery result.
- Legal activation remains false. `checkLegalRelease.mjs` reports only the four inherited readiness issues, no source mismatches.
- Owned browser and Vite server stopped. No phone access, real sends/shares/likes/comments/joins/reports, account changes, storage clear, or production writes. Preexisting untracked directories preserved.

## Outstanding work for the next client unit

1. Finish Verse-card engagement/actions for phone **and desktop/tablet** (07), share entry point (05.1), shared counts/comments and the members-only settings in both owner surfaces (08.1–08.5). External tap count is not yet wired in `ExternalShareRow`.
2. Integrate all remaining anonymous author surfaces and owner pencil editor (09); image upload contract is still pending in this server source. Carry server privacy R1/R2 review and member-list/media contact findings forward.
3. Finish centre-view U6 parity and all-family Saved/DM interactions (11.2/12.2). The secondary expanded renderer is still a partial implementation, not an exact Joined renderer.
4. Complete physical Android/iPhone keyboard, scrolling, swipe, refresh, app handoff, and cold/warm content-link observations on a new build. This unit makes **no phone preservation or installation claim**. iMac Safari unlock/normal app-return retest prerequisites remain as #415 states; owner chat-app taps remain final checks.
5. Consume subsequent reviewed server corrections and complete client review/release assembly. Website preview generation, production SQL and both deploys belong in the server's single release proposal.

## Coexistence

VERSE-LANE FILES TOUCHED: `rora-frontend/src/main/sections/VersesSection.jsx` (B5-2.10, consume authoritative shelves); `rora-frontend/src/main/utils/verseCatalog.js` (B5-2.10, shelf adapter); `rora-frontend/src/main/feed/MainCommentsSheet.jsx` (B5-2.08.3/09.2, permission presentation/anonymous navigation); `rora-frontend/src/main/messages/MessagesSection.jsx`, `messages/components/SharedPostCard.jsx`, new `messages/components/SharedFeedPost.jsx`, new `messages/lib/sharedPostRead.js` (B5-2.05.5/11, message-bound read and Main wrapper reuse). `pages/VersePreviewPage.jsx` is a Main/Verse handoff contact (B5-2.04.1, exact destination acknowledgement). No recipe renderer internals edited. Integrated server-owned `backend-logic/verseArch/verseController.js` and `verseModel.js` changes remain attributed to #413/#418, not Android edits.

VERSE-LANE CONTACT: No Verse-lane branches/worktrees or commits used. Carried server #418 observations: in-Verse anonymous member-list owner identity and Showcase shared-image authorization still need server/Verse-lane coordination. No live schema or installed build inspected/changed in this unit.
