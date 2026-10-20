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
- Physical baseline: account30, 15 drafts, 0 actions; journal 5e762f3b2387ec260851e800f0a891045b10c68970b34859c5834c72b6e44dda. Dev install and final observations will be appended below.

No independent round-3 review or owner acceptance is claimed. Desktop fixtures do not certify physical star animation or iPhone layout. B5-3.06 keyboard, .05 share icons/activity dots, .07 expanded recipe post, .08 gestures, .04 preview/request flow, .06 recipient policy/cap/Sent remain subsequent coherent units.

VERSE-LANE FILES TOUCHED: rora-frontend/src/main/sections/VersesSection.jsx (B5-3.01–.04.1 card wrapper and labels); main/feed/useVersePresentation.js (B5-3.03 native identity projection); main/messages/MessagesSection.jsx and main/messages/components/LookIntoRail.jsx (B5-3.03.2 remove Aesthetic title decoration). Other edits are Main/components utilities; no recipe internals or native project edits.

VERSE-LANE CONTACT: none observed; no verse/* source or worktree used. Device initially held expected R3 (update 2026-10-20 02:09:13Z). Server needs description/identity projection audit above.
