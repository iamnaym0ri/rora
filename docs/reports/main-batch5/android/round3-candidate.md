# MAIN-B5 round 3: shared-client candidate

Task `android-incorporate-server`, execution `android-mvgg4vro-x71gi`, 2026-10-20.

**The round-3 shared implementation is complete and integrated with the supplied server and iOS sources. This is a client candidate for independent review, not the final combined-R delivery.** Remaining physical limits are listed below rather than treated as implementation completion.

- Application source: **`361ef69204c4cee5bc6a6acfa486975ab009f9eb`**.
- Server input: **`703aa11895c888c48f3afc07916f732284d34a59`**, relay #523, fetched and merged as `42bf6fba543e49d55f9e77c339951b5032384f26`.
- iOS input: **`795bfbe491c300006012f844e9c46a626e6db6ab`**, already integrated, docs/findings only.
- Review baseline: accepted R3 **`c61133d3176fd063ba97c455ebded0f5de874ad4`**; all development work stays on `android/main-batch5`.
- Server e29 review #510 and d04 review #520 pass; iOS source review #489 passes. The supplied binding-only 703 delta and this client candidate still require their exact-source reviews. No later board result is assumed.
- [Development receipt](round3-candidate-evidence/receipt.json), [build verification](round3-candidate-evidence/build-verify.json), [offline preservation/observation verifier](round3-candidate-evidence/verify-preservation.py).

## This turn

The server corrected the stale `verseService.js` legal binding. No further client contract change was needed. The merged client binding remains intact; `checkLegalRelease` now reports only the four inherited readiness issues, with no source mismatch and legal activation still false.

The initial development build `42bf6fba5` installed successfully. Native Samsung inspection then found a narrow visual defect: the anchored generic support textarea retained its translucent background, allowing the sheet's controls to show through it. The only new application change this turn is **three CSS lines** making a keyboard-lifted field in a phone Main/Settings surface opaque black. The corrected source `361ef6920` was built and installed once in place, followed by a physical recheck.

There were therefore **two development installs this turn**, one per tested source, each behind fresh build/install GO gates and preservation checks. The second was necessary to verify the defect found during the first physical inspection; no reset or uninstall was used.

## Cumulative implementation and evidence

| IDs | Final implementation | Evidence and remaining limit |
| --- | --- | --- |
| B5-3.01.1–.4 | Uniform phone hero and bottom row, no redundant ellipsis, fixed-width Enter/Preview left, enlarged stats right. | Physical Joined and Library screenshots; final Library geometry on eight mounted cards ends at the card border. Owned has zero verses, confirmed after loading. Larger-layout card design retained. |
| B5-3.01.5 | Authoritative identity description, one line on cards, complete description in the detail sheet; quiet missing-description fallback. | Client/server source audit and fixtures. Old production can still return legacy copy until the integrated backend is released. |
| B5-3.01.6 | Scarlet `#FF2400` through shared liked icons and remaining generic/Aesthetic native states. | Source inventory and fixtures; no real like performed. |
| B5-3.02.1–.3 | Transparent top-right star; reorder-safe animation both ways; green “Favourited” on favourite only. | Physical resting appearance; sampled fixture animation and reduced-motion checks. No native favourite write. |
| B5-3.03.1–.3 | Native-font display names throughout the inventoried surfaces; Aesthetic decoration only in preview title; card detail contains name, description and actions. | Inventory in [unit 3](round3-contracts.md), including cards, comments, preview/info, notifications, share/DM, Look Into, Overview and larger layouts. Duplicate IDs remain distinct; actual authored uppercase names are preserved. |
| B5-3.04.1 | Enter for members, Preview otherwise; undeveloped members get greyed Enter with the owner's red-X text. | Cards/CTA fixtures; physical member cards and nonmember Anime Preview label. |
| B5-3.04.2 | Full and catalog-only previews consume authoritative join state; catalog omits stats and product detail. Correct member, public, invite-only, locked and development controls. | 93-assertion catalog/gutter/keyboard suite plus earlier 112 preview/inbox assertions. Catalog backend is not deployed; no live Anime catalog success claimed. |
| B5-3.04.3–.5 | Request/cancel state, no request toast, inline Accept/Decline, profile picture navigation, actor-less native-font acceptance notices in v1/v2. Conflicts and failed acceptance reconcile before explicit retry. | Client fixtures and integrated server contract. No real request or notification generated. |
| B5-3.04.6 | Server D11/D12 and fixture proofs integrated without modification. | Server-owned release work; no migration or production action by Android. |
| B5-3.05.1–.2 | Activity green unified; paper airplane on every inventoried recipe share button. | Source/fixture inventory; Reader open-view airplane physically observed. Minimal recipe imports declared below. |
| B5-3.06.1 | ShareSheetModal, MobileBottomSheet and MainSurfaceModal use anchored keyboard behavior. Main/Settings generic sheets escape contained sections; only active fields and Send islands lift. | Prior native Share/Comments evidence plus this turn's final-source generic support proof. No typed feedback. Settings host/focus switching additionally covered by fixtures. |
| B5-3.06.2–.4 | Profile search respects `canSend`, including non-friends; refused rows show “Can't receive”; ten-recipient cap/exact red-X refusal; successful Send briefly reads Sent. | Isolated client/server fixtures and larger-layout regression. C1 retained; no live send and no native Sent animation claimed. |
| B5-3.07.1–.3 | Feed's actual open renderer reused in Saved/DM; original controls, outside/Back closing; share child above the open post. | Reader physically opened from Saved and Joined Feed; nested Share/child-only Back/outside pass. Five-family renderer fixtures cover the wider matrix; other family/context combinations remain physically unverified. |
| B5-3.08.1 | Full-page left-edge following, threshold/flick completion and spring-back; narrow inset gutter accepted without opening sibling/overlay starts. | Samsung preview long/short/fast gutter, DM fast flick, Settings Account/root and settled external-profile return pass. Existing DM nonedge/short/long recording carried. Not every Settings subpage exercised. Phone Verse info is a half sheet under owner D2. |
| B5-3.08.2 | Outside tap closes ordinary centre overlays; dirty text and destructive choices remain guarded. | Native Reader outside close plus fixture/custom-dialog inventory in unit 3. Not every dialog has separate native evidence. |
| B5-3.09.1 | Rules carried across desktop/tablet without adopting the phone card design. | 106 larger-layout and 46 card assertions plus preview/contract checks. No physical tablet observation. |
| B5-3.P.1 | Motion paths and batched identity/reconciliation retained. | Native recordings saved for keyboard and preview gestures; star/Sent use browser RAF samples only. No frame-time certification; iPhone candidate evidence pending. |
| B5-3.R.1–.7 | Exact sources integrated, receipt/ledger/coexistence current; no production change. | Independent review, server assembly/release, deployment verification and same-R final installations/report remain separate. |

The original suspended-row cause was shelf stretching combined with the image on the whole article and variable-height copy. Description errors came from placeholder precedence, recipe/slug prefixes and incomplete API projections. The details and fixes are in [unit 1](round3-cards.md) and [unit 3](round3-contracts.md).

Previous implementation reports remain the detailed source inventory: [cards](round3-cards.md), [overlays/share/gestures](round3-overlays.md), [contracts/identity/dialog audit](round3-contracts.md), [catalog/generic sheets/gutter/star correction](round3-final-contract-block.md). Their outstanding implementation notes are superseded by this candidate; their time-bound physical limits remain unless explicitly replaced here.

## Physical Samsung results

Initial-source observations below bind to `42bf6fba5`; final-source observations bind to `361ef6920`. Their application delta is only the three-line opaque-field rule.

| Journey | Observed result |
| --- | --- |
| Generic feedback textarea, final source | Native tap opens Samsung IME. Sheet remains **top 124.8, height 707.2, bottom 832 CSS px** before/during/after. Layer remains 832 px. Only the empty textarea lifts to bottom **466.49 px**, above keyboard top approximately 474 px. Computed background is `rgb(0, 0, 0)` and the screenshot confirms no bleed-through. Back restores the field; no text entered or submission. |
| Preview outer gutter, initial source | Device x12 is CSS x4.27, outside the page's x8 edge. Long drag returns to Verses; short slow drag springs back with cleared translation; 80 ms flick over 208 device pixels completes the return. Native command records and 40-second screen recording retained. |
| Settings, initial source | Account subpage → Settings root with fast flick; Settings root → previous Verses page with long edge drag. No setting changed. |
| DM, initial source | Existing conversation → list via fast edge flick. Prior unit-2 nonedge/short/long checks carried. No message sent. |
| External profile, final source | Waited for `/profile/…` and visible profile to settle, then native edge drag returned to `/main/messages`. The earlier probe ran before navigation settled and is **not** used as passing evidence. |
| Reader Saved, initial source | Full Feed open renderer and footer actions visible. Share z-index **2147483030** above parent **2147483001**; Back removes only Share. Native outside tap removes the post. |
| Reader Joined Feed, initial source | Original open view's Share works above it. Two Back actions close child then parent. No send, like, save, report or discussion write. |
| Cards, both sources | Joined/Library screenshots confirm anchored row, labels, icon arrangement and resting star. Eight final-source Library card rows end within **0.72 CSS px** of their card bottom, the border. Owned's settled state says the account owns no verses. An earlier loading screenshot is not card evidence. |

Screenshots/recordings remain private under `C:\rw\main-b4\output\main-b5-r3-candidate`; hashes are in the receipt. Their geometry supplements native inputs; JavaScript inspection is never treated as touch. The recordings preserve motion for review but do not certify frame timing.

## Build, checks and preservation

- Both guarded builds passed command-panel **18/18**, freeze **9526/9526**, Vite/private-plane assertions (**67 text assets, zero forbidden findings**), Android sync and Gradle (**277 tasks**).
- The prior **443 browser assertions** and focused lint (zero errors) carry from the same application code except the final opaque-field CSS, which was checked physically. Unchanged suites were not rerun.
- `git diff --check` and the new offline preservation/observation verifier pass.
- Legal source integrity is restored. The four inherited readiness issues remain; activation is not enabled.
- Final APK: **`66b1acc067afa13b537b56316136b8f5401bd23a4dc8c6d7d1d36aeca2b45954`**, 26,585,457 bytes.
- Original signer: **`2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`**.
- **160/160** packaged assets equal sync; **158/158** distribution files match; seven Firebase resources match the prior B5 APK. Pulled installed APK matches exactly; loaded entry `/assets/index-DpqJ5Z7l.js`.
- Initial install: merge42bf APK `3238ffcd…`, 08:56:05Z. Corrected install: source361ef APK `66b1acc0…`, 09:04:50Z. Both were in-place, with fresh GO gates.
- Six snapshots: **account 30, all 12 identical drafts, zero durable actions**, full journal hash `6bbde2451c2b1331d836924376edffbb232cd3219054f8eb0af253db227e022a`. Session and push-cookie hashes unchanged; aggregate cookie hashes vary with CSRF rotation.
- Final Library, keyboard closed, lock and temporary forwards released. No reset, logout, switch, data clearing or real social write. Original untracked folders preserved.
- Android API/site process configuration remains `https://api.rorasocial.com` / `https://app.rorasocial.com`. No production environment or deployment changed.

## Explicit limits for review and release

1. **Native star/Sent motion:** no isolated mutation fixture is packaged in the installed app. Toggling or sending on account 30 would be a prohibited real write. Browser fixture frame samples pass; native smoothness remains unverified.
2. **Family/context matrix:** existing Reader content was available in Saved and Feed. The observed Feed window contained Reader, Aesthetic media and generic cards, not an exerciseable sample of every renderer/context. No content was created, shared, joined or saved to manufacture samples. Five-family Feed/DM and Saved fixtures remain the broader proof.
3. **Catalog/join flows:** the new backend and D11/D12 are not deployed. The accepted production API's Anime preview 404 remains a release dependency, not a new client failure. Request/accept/decline/cancel and non-friend send proofs remain isolated.
4. **Other hardware and exhaustive gestures:** current iPhone candidate review, physical tablet, every Settings subpage and every custom centre overlay remain unverified. Representative shared paths and fixture boundaries are identified above.
5. **Delivery:** this is a development candidate. Server assembly, the owner's production grant, read-only deploy verification, exact combined-R installs on both phones and final reconciliation remain.
6. **Owner checks carried from round 2:** chat-app links cold/warm, unfurls, signed-out signup landing, admin portal appearance and H1. The previously reconciled Android TTL change from 15 to 12 is not a new loss this turn.

No independent client review, owner acceptance, production fix or final delivery is claimed.

## Coexistence

VERSE-LANE FILES TOUCHED: **none newly authored this turn**; only `rora-frontend/src/main/main.css` changed. Cumulative round-3 Android Verse-territory changes are:

| Path | ID and reason |
| --- | --- |
| `rora-frontend/src/blocks/features/aestheticTrackerCard.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/collection-atlas/atlasKit.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/discovery-loop/discoveryLoopKit.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/overlays/aestheticTrackerOverlay.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/reader/ReaderView.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/reader/parts/ReaderParts.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/reader/roots/ReaderBroadsheetRoot.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/reader/roots/ReaderInkArchiveRoot.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/reader/roots/ReaderReadingRoomRoot.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/showcase/ShowcaseAbout.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/showcase/ShowcaseWorkView.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/showcase/presentation/ShowcaseLayoutParts.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/showcase/roots/ShowcaseCabinetRoot.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/showcase/roots/ShowcaseHomeRailRoot.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/showcase/roots/ShowcasePromenadeRoot.jsx` | B5-3.05.2: share-icon import only |
| `rora-frontend/src/blocks/features/postBlock.jsx` | B5-3.01.6: pass actual liked state to shared scarlet icon |
| `rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css` | B5-3.01.6: two active-heart colour rules |

Main entry-point edits remain minimal and are inventoried in the unit reports: FeedSection/open renderer and RecipePacketCards, VersesSection, useVersePresentation, MainCommentsSheet, Verse catalog/identity helpers, Messages/Look Into/share adapters. No recipe callback/state/layout rewrite was made for sharing. The supplied server history includes its declared `backend-logic/verseArch/verseService.js` catalog adapter; no Android-authored backend or iOS source edit.

VERSE-LANE CONTACT: none. Only B5 branches and the managed worktree were used. Expected prior B5 APK was present; this turn's two B5 development APKs replaced it in place. No Verse branch, worktree, commit or session was used.
