# C0 Main surfaces review — 2026-10-05

This second integration slice imports the reviewed C0 Main profile, settings,
feed, hub, overview, and overlay behavior. It follows the composer/menu slice
`153028bc629b0d3bc7064499afd13600e8ccc3b7`. All 32 production files and three
contract test files in this slice match source candidate
`32b75fb04eb02180e64c8ecc354af0eda4b9a2e6` byte-for-byte. Two existing browser
fixtures also receive the matching title/filter expectations; the Verse creator
heading change is excluded because that inner creation surface is deferred.

The source, parent commit, per-file hashes, dependencies, and check results are
in `phase8b-c0-main-surfaces-review-2026-10-05-evidence/receipt.json`. The original
non-truncated candidate inventory and committed Android C0 status remain in
the first review's evidence directory. No Android branch, native project,
server route, schema, migration, production record, or deployment is changed.

## Reviewed behavior

- The installed-client declaration now includes the actual persisted keys
  `reader`, `showcase_wall`, and `channel_hub`, alongside their families.
  The existing backend parser accepts those keys; server compatibility verdicts
  still take precedence, and retired recipes remain unsupported. This corrects
  an existing installed Main entry guard, without opening a new Verse phase.
- Profile phone actions expose existing friend-request, Block, and Report
  controls. After a 403, only the signed-in viewer's own `/settings/blocks`
  result can identify a profile as blocked by that viewer and offer Unblock.
  The other user's block decisions remain undisclosed. Guest paths do not make
  the signed-in block-list request. The route's generation check still guards
  asynchronous lookup results.
- Existing Verse-library profiles stop fetching post interactions using Verse
  IDs, and hide a nonfunctional Main-post selection action on that library.
  The same patch improves profile sheet reset, friend navigation, card sizing,
  count names, tabs, and phone stream gestures.
- Own-profile and Verse-hub snapshots are in-memory and keyed to the current
  account, with fresh reads on return. Other people's profiles load fresh.
  They are not persisted storage or the new persistent Main-posts feature.
  Canonical media access and backend permissions remain the authorities.
- Main Feed secondary actions move into the existing phone card menu; comment
  overlays escape paint containment, gain dialog focus/back behavior, and retain
  the existing comment/report mutation routes. Generic packet Like/Comment
  controls are wired to the existing packet action handlers. The imported
  renderer changes concern Main's presentation of existing content.
- Phone hub filters/Friends Corner move into Main's shared top-bar slot; the
  top bar names the current hub tab. Overview's subaccount selection follows
  the settled rail card. These require the lead-owned shell/context/CSS changes
  listed below and should land together.
- Settings controls gain accessible names and row-description/error linkage;
  disabled notification explanations and asynchronous status remain readable.
  Lifecycle dialogs gain focus containment without weakening their busy guard.
  Settings' swipe/hardware Back closes the open phone section before leaving.
- Shared mobile overlays add scroll-aware sheet gestures and reduced-motion
  timing, the keyboard hook accepts the reviewed native keyboard report, and
  focus return uses the surviving trigger/ancestor when a menu item unmounts.
  The first slice's inert-parent guard remains in the exact C0 focus helper.
- Safe navigation accepts the configured trusted iOS bundled host while
  retaining scheme, host, port, credential, and same-origin checks. It does
  not add a wildcard opaque-origin allowance.

## Required combined-tree dependencies

This is a dependency-coherent part of the lead's combined C0 integration, not
a standalone full-application candidate on its older worktree base:

| Owner's reviewed area | Required contract |
| --- | --- |
| Lead MainShell/MainContext | `setVerseTopbarLabel`; `#main-mobile-topbar-slot`; matching phone route/back behavior |
| Lead Main/CSS changes | Main card menus, profile/hub/overview layout, sheet motion, swipe-back classes and shared text styles |
| Platform helper | `platform/motionPreference.js`: `exitMs`, `prefersReducedMotion`; `platform/nativeKeyboard.js`: `nativeKeyboardCover`, `nativeKeyboardReports`, `onNativeKeyboard` |
| Messaging helper | `components/threadActions/menuFocus.js`: `isTextEntry` used by Feed comment confirmations |

`mobile/swipeGestures.js` is supplied by this slice for the other reviewed
messaging/navigation work. MainShell and the shared CSS files are intentionally
not modified again here. The exact C0 `useModalFocus` does not touch the first
slice's corrected Escape handling in `MainComposerOverlay` and
`MainPostDeleteConfirm`; preserve those two corrections when combining sources.

The final legal source manifest must bind the integrated bytes. Four existing
bindings change in this slice: `FeedSection.jsx`, `VersesSection.jsx`,
`SettingsPage.jsx`, and `SettingsDangerZone.jsx`. The manifest is left to the
lead; no C0 release manifest is copied and no activation is claimed.

## Validation and limits

- **12/12 contract tests passed**: installed-client actual keys and backend
  parser compatibility, retired-key rejection, server-verdict precedence,
  profile phone actions, and viewer-owned block provenance. Profile checks are
  source-contract assertions, not live relationship mutations.
- Existing iOS opaque-origin navigation regression: **1/1 passed**.
- Direct actual-module navigation probe: configured iOS and ordinary web
  relative destinations preserved; ten foreign-host, port, credential, scheme,
  or origin cases rejected.
- Actual React server render of three changed Settings controls passed:
  accessible names, all three referenced description/helper/error IDs present,
  error alert markup, and disabled switch semantics preserved. This is rendered
  markup evidence, not VoiceOver/TalkBack testing.
- ESLint over changed production files introduced **zero new findings**.
  Four unused legacy Feed share-state/functions and two hook warnings remain;
  the same symbols/warnings were reproduced against the pre-slice base. The
  check does not claim an overall clean lint exit.
- All 35 original selected source/test blobs match C0. The additional Overview
  browser fixture matches C0; the hub fixture imports only applicable Main
  expectations. `git diff --check` passed.

No heavy build or full-application browser run was repeated in this helper:
the lead is integrating the required shell/platform/messaging dependencies
and owns the final combined build and runtime check. The updated existing
browser fixtures are provided for that check, not reported as passed here.

Still pending from the committed C0 receipt: inbox v2 consumption, the durable
Main posts surface using the new profile-posts contract, DM history across a
participant-profile round trip, and named larger-text/reduced-motion gaps.
This slice does not implement or close those C1 items. Inner Verse blocks,
creation flow, and Aesthetic-phone changes remain outside the current phase.
These concrete omissions do not imply that the other reviewed Main fixes must
wait for C1.
