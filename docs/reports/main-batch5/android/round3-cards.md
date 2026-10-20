# Round 3 unit 1: Verse cards and display identity

Delta on R3 `c61133d3176fd063ba97c455ebded0f5de874ad4`. Kickoff #476 (`e7cab962-a477-4353-94eb-4cf9d62222a0`), execution `android-mvgayu4k-t0aoe`.

## Baseline and cause

Merged exact `353dd5bf82e13503482544d51290a98671d7a1ac` into the existing Android branch at `63fb92e8c` and pushed. `git diff --name-only c61133d3` was empty for src, iOS, Android, backend and admin portal. The pre-existing untracked output/ and rora-frontend/.playwright-cli/ were preserved. No Verse branch or checkout was used.

Physical Samsung R3 inspection reproduced the reported suspension: the Aesthetic Library card was 291.77 px tall and its row ended 20.87 px above the bottom; adjacent two-line descriptions reached the bottom (0.71 px border). Horizontal flex shelves stretched short-copy cards to the tallest neighbour. The body did not fill that height, and the hero background belonged to the whole article, exposing it below the row. Joined cards were not stretched by that shelf. The fix assigns the image to the hero only, uses one line for every description, and gives all phone cards the same hero and row geometry.

Descriptions had three separate client causes: Joined preferred built-in copy over row.description; Library prepended catalogIdentityLabel (slug and ID), preferred tagline and omitted built-in descriptions; desktop browse concatenated built-in and returned descriptions. They now use the actual description first, Rora built-ins for the four canonical verses, otherwise quiet grey “No description yet”. The full description appears alone in the card detail sheet. API coverage still needs the server: hub model currently reads builder_config.description, while discover projects only compiledName, recipe and heroUi; recipe-surface descriptions can be omitted. No backend file was edited here.

## Implemented in this unit

- B5-3.01.1–.4: consistent phone bottom row; removed redundant ellipsis; fixed 104 px Enter/Preview left, 24 px stat icons and counts right, vertically centred. Hero 202 px, row 60 px; the larger-layout design remains intact.
- B5-3.01.5 client projection: one-line descriptions without slug/recipe prefix, empty fallback, full detail description. Server description-source audit pending.
- B5-3.01.6: scarlet #FF2400 on Main card, post, profile, shared and recommendation liked states. Recipe-native likes outside Main still need the round-3 recipe inventory.
- B5-3.02.1–.3: transparent borderless 44 px star target, centred 24 px icon; 340 ms fill/stroke/scale transitions in both directions, reduced-motion support; confirmRora("Favourited") only on confirmed favourite, no unfavourite toast. Existing account fencing and pending-action guard retained.
- B5-3.03.1–.3: shared display-name projection; no slug hyphens as spaces. Cards, their detail sheets and comments use native title projection. NativeVerseTitle previously discarded the computed font class, and verseTitlePresentation discarded an explicit compiled family when a class existed; both are fixed. Display metadata travels with the engagement event without a per-row read. Card detail now has only name, full description and buttons.
- B5-3.03.2: removed Aesthetic sparkles from Hub/Overview/Look Into and shared card labels; only the preview page title keeps them. Preview info uses the plain name.
- B5-3.04.1: card entry labels follow membership on phone and larger layouts. Nonmembers preview even predefined/invite-only cards. Members of undeveloped verses have a grey, tappable Enter and failRora("This verse is in development. Coming soon."). Removed the hub's direct join mutation: joining is only on preview. Preview CTA and join-request state-machine changes remain the next contract unit.

## Native-font surface inventory

| Surface | This unit / remaining |
|---|---|
| Joined / Library / Owned phone cards | NativeVerseTitle, display name; compiled identity when supplied, recipe/class fallback otherwise |
| Card-tap overlay | Native title, full description, buttons only |
| Card comments | Originating display identity carried with event; no slug-only packet |
| Preview page and info | Native projection and plain info title; preview CTA next unit; exact API identity completeness pending server |
| Profile Verse posts / Verse share / DM Verse cards | Existing shared renderer now receives computed class + compiled family; shared-card packet retains identity |
| Joined-feed titles / post comments | Existing VerseName projector, normalized name and corrected family |
| Look Into rail / conversation | Native projector retained, Aesthetic decoration removed; remaining label audit pending |
| Overview | Existing native projector retained, Aesthetic decoration removed |
| Notifications | Round-3 accepted-request event and broader name/font audit pending server contract |
| Desktop / tablet | Hub labels, descriptions, title family, star animation, heart and toast carried; further overlay rules remain later units |

## Verification

- Isolated real-component browser fixture: 46 assertions at 360, 390, 900 and 1440 px pass (verification.json and browser-check.js). Phone-sized cards all 264 px, bottom gap equals border only, CTA 104 px, centres match and no overlap. Tests cover long/empty/built-in descriptions, compiled Georgia family in card and comments, simplified detail, favourite/unfavourite and one request per tap, scarlet heart, exact development refusal, membership labels, no redundant ellipsis, and no sparkles. Fixture mutations never contact production. Fixture envelope and stale favourite data were corrected during test development; no product workaround for invalid fixture data.
- 14 node tests pass: verse ordering, engagement batching/reconciliation and session-scoped title cache. Focused ESLint clean.
- Legal source bindings updated only for affected registered client files; activationAllowed=false. checkLegalRelease reports the four inherited prerequisites and zero source mismatches.
- Physical baseline: account30, 15 drafts, 0 actions; journal 5e762f3b2387ec260851e800f0a891045b10c68970b34859c5834c72b6e44dda. The dev receipt and expiry reconciliation below qualify preservation; this is not a claim that all 15 rows survived launch.

## Android development installation

Source built and installed once in place: `8f6a082747f217f888097f9ab50407e7812a611a`. Both android-build and android-install gates granted, under the owner's standing availability. Fresh device/account/draft/signing inspection preceded installation. Expected R3 was installed beforehand (APK `0562f1918de0bed43ace1fc182ed4990691705b205b94f619607b51379429322`).

- New APK SHA256: `20ef1be81f4206ffec111e3fb413e0aa3b5f5aac5010480205969957ef9b3286` (26,582,179 bytes).
- Signer unchanged: `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`.
- 160/160 packaged assets match the synced project; 158/158 distribution files match; all seven Firebase resources equal R3. The installed APK was pulled and its SHA256 equals the built APK. Loaded entry is `/assets/index-BhHr-AnY.js`.
- Mobile build and private-plane guard pass (67 text assets, zero forbidden matches). Capacitor sync and Gradle assembleDebug pass. Initial Gradle invocation lacked ANDROID_HOME and failed before installation; setting the existing local SDK path in that process and rerunning under a fresh build gate succeeded. No production environment changed.
- Installed at 2026-10-20 06:45:35Z, launched at 06:45:41.846Z. No uninstall, data clear, logout, account switch or real social mutation was performed. This is a development receipt, not the final combined-R receipt.

Evidence: [build verification](round3-cards-evidence/build-verify.json), [installation](round3-cards-evidence/install.txt), [preservation reconciliation](round3-cards-evidence/preservation-reconciliation.json), [private evidence manifest](round3-cards-evidence/private-evidence-manifest.json).

## Preservation finding: existing draft expiry, 15 to 12

Fresh preinstall inspection at 06:45:23Z still found account30, 15 drafts, zero actions and the baseline journal hash. After launch at 06:45:51Z it held 12 drafts, zero actions, hash `6bbde2451c2b1331d836924376edffbb232cd3219054f8eb0af253db227e022a`. Device interaction paused while this discrepancy was investigated read-only.

The unchanged `rora-frontend/src/platform/recoveryStore.js` applies a seven-day TTL when reading drafts; `attachRecoveryBoundary` calls retainAccount during launch and persists that filtered read. Recovery source is identical to R3. A private read-only IndexedDB LevelDB archive retains the exact preinstall 15-row journal and the new 12-row journal. Their hashes match the observed snapshots. Metadata comparison proves the only missing rows were already past the TTL:

| Draft key | Last saved UTC | Expired UTC |
|---|---|---|
| `draft:comment:/rora/main/feed/posts/3444/interaction` | 2026-10-13 03:48:57.757 | 2026-10-20 03:48:57.757 |
| `draft:comment:/rora/main/feed/posts/3444/interaction:reply` | 2026-10-13 03:48:57.757 | 2026-10-20 03:48:57.757 |
| `draft:message:main:209` | 2026-10-13 03:50:20.650 | 2026-10-20 03:50:20.650 |

All 12 remaining rows retain their complete metadata and value hashes. The session cookie is unchanged; only the CSRF cookie rotated. No row was restored or deleted by the agent and no expiry behavior was changed. The private archive remains outside Git; the published [metadata](round3-cards-evidence/journal-history-metadata.json) and reconciliation contain hashes, keys and times only, not draft contents.

Final inspection at 06:51:43Z still shows account30, the same 12 drafts, zero actions and the same post-launch journal hash. Future checks must inspect this actual state and must not manufacture the brief's old count of 15. This newly explained expiry is separate from carried round-2 H1 (16 to 15, owner reconciliation still due). The coordinator must carry both facts into release preservation; no owner acceptance of the changed count is claimed.

## Physical observations on dev8f6a0827

- Native taps and swipes opened Joined and Library and scrolled to Aesthetic. Cards are 263.422 px tall on the Samsung's fractional CSS pixel grid, with 60 px rows and 104 px CTAs; bottom gap is only the 0.711 px border. The previously suspended Aesthetic Library row now reaches the bottom. Larger stat icons, no ellipsis, one-line descriptions, and the transparent centred star are visible.
- Native fonts are observed for Aesthetic (`Edu AU VIC WA NT Pre`), Tech (`IBM Plex Mono`) and Anime (`Sora`). Tapping Aesthetic opens its native-font title, full description and buttons only. Android Back closes it. The native comments-button tap shows “Aesthetic comments” with the native title font; the screenshot captures loading content and certifies the title only.
- Owned is empty on this account, recorded by screenshot. Owned card layout has isolated fixture evidence, not physical evidence from an owned card.
- No real favourite, like, join, share or comment was completed. Star fill/revert, exact success/refusal toasts and liked colour have isolated component evidence only; physical animation and iPhone observations remain unverified.
- Twelve seconds of native recording were captured, but gesture timing is not established within the clip, so it is not motion or frame-time certification. Layout and ordinary opening/closing were judged by eye. Broader B5-3.P.1 remains open.
- Returned to Library with keyboard hidden. Diagnostics, ADB forwarding and the exclusive phone lock are released; [final device status](round3-cards-evidence/final-status.json). The private screenshots/recording/APKs/archive are outside Git and listed with hashes in the evidence manifest.

No independent round-3 review or owner acceptance is claimed. Desktop fixtures do not certify physical star animation or iPhone layout. B5-3.06 keyboard, .05 share icons/activity dots, .07 expanded recipe post, .08 gestures, .04 preview/request flow, .06 recipient policy/cap/Sent remain subsequent coherent units.

VERSE-LANE FILES TOUCHED: rora-frontend/src/main/sections/VersesSection.jsx (B5-3.01–.04.1 card wrapper and labels); main/feed/useVersePresentation.js (B5-3.03 native identity projection); main/messages/MessagesSection.jsx and main/messages/components/LookIntoRail.jsx (B5-3.03.2 remove Aesthetic title decoration). Other edits are Main/components utilities; no recipe internals or native project edits.

VERSE-LANE CONTACT: none observed; no verse/* source or worktree used. Device initially held expected R3 (update 2026-10-20 02:09:13Z). Server needs description/identity projection audit above.
