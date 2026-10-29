# Command Panel UX round 2: owner and member views (Android, realtime)

27 Oct 2026, laptop coordinator as the temporary client writer (directive #157).
Branch `android/verse-b6-s2-ux`, on top of round 1 (`e73137ef`). The branch is local and has not been pushed.
Final build `s2-ux2k`, sha256 `484a9794d83692c09a51b3efd60b481fa670724b335522f977d18553f2f52aaf`. It was installed in place on the A16 with account 30, 4 drafts and journal `54b653cb…` preserved.

The owner asked for this round in one message (BroadR as the owner example, HANGOUT and caser as member examples). Every item is listed below with its status. The iPhone receives the same change through the relay once the owner accepts the round. That port is described at the end.

## Status by item

`Fixed` means the change was seen on the A16 in build 2k or earlier in the round, and later builds did not touch it. `Implemented, not exercised` means the code is in place but the test Verses had no data to show it.

### Member view and global

| # | Owner ask | Status | What changed |
|---|---|---|---|
| 1 | Space after the slash: "Command Panel/ {Section}" | Fixed | Header crumb `Command Panel<span>/ {section}</span>` (`commandPanelBlock.jsx`). |
| 2 | Member Resources subtitle "Shared Resources Available" | Fixed | Read-only createbar subtitle; "Your Resources" on the mine view. |
| 3 | Centre the empty state | Fixed | `[data-role=resource-library-empty]` centred in the list area (`commandResources.css`). |
| 4 | Smaller filter button inside the field, not touching its walls | Fixed | A 30px circle 8px from the edge. A phone rule `.v-command-panel[data-phone-page] :is(button, …, input:not():not():not())` scores 0,5,1 and was forcing 44px. A 0,6,0 override resets min-width/min-height, and the circle's `::after` keeps the 44px touch target. |
| 5 | ">" on clickable resource rows | Implemented, not exercised | `v-command-panel-resource-row-chevron`. BroadR and HANGOUT have no resources, so no row was on screen. |
| 6 | Every settings page subtitle carries its section icon | Fixed | `CommandPanelPageContext` carries the section icon; `CommandTaskPage verseScoped` draws it after "{Verse} {page}". |
| 7 | Report page at Verse quality, "not html like" | Fixed | `ReportTargetSheet`: a one-sentence intro, reason pills in a radiogroup, the panel's own skin (`.rd-command-sheet`), full screen. A Verse report reads "this Verse" (the recipe's label was "this verse"). |
| 8 | Cancel or × returns to the previous page, not out of the panel | Fixed | `Verse.jsx` remembers the panel page that opened a sheet and reopens it on close. `ActionSheetBlock` resets its close latch when the sheet changes; without that, the second Cancel did nothing. Verified for Cancel, ×, the sheet's Close and native Back, four times in a row. |
| 9 | Request access needs a channel picker | Fixed | `RequestAccessSheet` uses a Rora picker (`CommandChoice`) over the Verse's channels when there is more than one. |
| 10 | Member "Report" becomes "Settings"; Report, request access and pinned rules live there | Fixed | New `CommandMemberSettingsPage` with groups Channel access, Pinned, Report and Membership. Request access and Rules and pinned emit their sheet intents directly. Run through the panel's command runner, the pinned command had landed on Overview with its result at the bottom (seen in 2f, fixed in 2g). |
| 11 | "Leave this Verse" at the bottom of Settings, as data, gone from Overview | Fixed | A plain row with a red label (2k). Removed from the audience Overview. A shared hub rule had boxed every `button[data-tone=danger]`; the row now opts out. The leave logic moved to `useVerseLeave`, unchanged. |
| 12 | Report a channel gets a channel picker | Fixed | Same picker inside `ReportTargetSheet` for channel reports. |

### Owner view

| # | Owner ask | Status | What changed |
|---|---|---|---|
| 13 | Icons on subtitles and on groups | Fixed | Overview: Needs your attention, Create, Manage. Content groups are keyed on the manifest key: publishing (pen), access (key), reporting (flag), identity (ID card), anything else (settings). Also Your rooms, Roles (shield), Verse images and Comments on Main. |
| 14 | Overview links go back to Overview | Fixed | `sectionOrigin` stack in `commandPanelBlock.jsx`: a section opened from a section page returns to it. |
| 15 | "In this Verse" and refresh in one row; animated, with a toast | Fixed | `CommandRefreshButton` ("Overview refreshed"). A hub rule stacks this head under 680px; the phone rule now sets `flex-direction: row`. |
| 16 | Insights: refresh opposite "{Verse} Insights"; space between "History window" and its filter; a narrower filter with an icon in the Verse colours; a larger "Over time" with a down chevron | Fixed | Insights is a `CommandTaskPage` with the refresh action. `CommandPanelWindowPicker` is now a `CommandChoice` pill with a funnel icon. Over time is a full-width summary whose chevron turns when open. |
| 17 | Charts: bigger numbers taller; "Year: 2026" top right; dates as 10/23; green rise, red fall; value in white plus "+2"/"-4" under each bar | Fixed | One scale across every chart in the section, so a bigger number is taller in any of them. The scale counts only the fields drawn as bars: a timestamp metric and fields no chart shows had made every bar 3% (seen in 2d and 2e, fixed in 2f: 79 at 80%, 4 at 4%). Five points fill the card's width and the rest scroll in whole; a wide delta wraps under its value. |
| 18 | Resources: one "+ Add" opposite the title with the info button to its right; Add opens a centred overlay (Link, Text, File, Import starter pack); old buttons gone; Back returns to Resources; centred empty state; smaller filter | Fixed | `cp-resource-add-sheet`. Link → Add link → native Back → Resources was checked on the A16. |
| 19 | Content and identity: Danger zone inline; "Archive identity" title matches the rest | Fixed | `CommandVerseLifecyclePage inline`. The archive row now names the Verse by its display name ("Archive BroadR", not the route name "broadr"). |
| 20 | Members: rows right below the field; at most 5 rows, then the list scrolls; owner first, then roles by power, everywhere; Roles refined on its own page; no "Invite someone" | Fixed (cap implemented, not exercised) | Sorted by power: owner, then custom roles by capability count, then moderators. The 5-row cap scrolls internally (`cp-member-list[data-scrolls]`), but no test Verse has more than 2 members. Roles is its own titled group leading to its own page, with a centred empty state and a full-width "Create role". The Invite row is removed (Create invite link stays under Access controls). |
| 21 | Moderation | No change | Owner: "never mind". |
| 22 | Design: "Choose image" icon and label in one row, rounded; rounded previews | Fixed | Also found and fixed: the design section added a 10px inset, so its content sat 24px further in than every other page. |
| 23 | Health: refresh opposite the title; picker like Insights; Technical details untouched | Fixed | `CommandTaskPage` "Health" with "Health refreshed". The toast was seen at about 1.06 s after the tap. |

## Checks

- **Freeze gate.** `backend-logic/tests/commandPanelFreeze.contract.mjs` passed 9813/9813 after every edit, with no regeneration. New logic stays outside the frozen destination bodies' imported calls: icons are props, sheet intents go through `useVerse().emitIntent`, and the shared scale is local.
- **Lint.** No errors on every edited file. Two warnings (`actionSheetBlock.jsx` fast-refresh export, `commandPanelTelemetrySections.jsx` useMemo dependency) also exist at `HEAD`.
- **Contracts.**
  - Passed: Verse Resources R4 reporting (29), Channel Resources R3 (15), Resource Packs (31) and the request-access sheet contract (4/4).
  - **Audit mismatch, pre-existing:** `verseResources.contract.mjs` fails one case, "503 table-absent maps to unavailable state". Commit 67587ac92 changed `resourceErrorInfo`'s copy to "unavailable right now", but the test still looks for "not available". Neither file changed in this round.
  - **Not run:** `commandPanelPhase4.contract.mjs` imports `shared/db.js`, which needs the backend's Supabase environment. It was not run rather than loading live credentials for a UI round.
- **A16 pass on 2d–2k** (screens in `cp-ux-round2-evidence/`):
  - BroadR owner: Overview, Insights and its charts, Activity, Resources and Add, Content and identity, Members and Roles, Design and Hero image, Health.
  - HANGOUT member: Settings and its three sheets, Resources, People, About, Overview.
  - Every sheet was opened and closed; nothing was sent, saved, archived or left.
- **Preservation.** After every install, account 30, 4 drafts and journal `54b653cbd44b` were the same (receipt: `cp-ux-round2-evidence/android-install-receipt.json`).

## Not in the list, noticed on the way (not changed)

- The Add link page's Visibility field is a native `<select>`, so Android shows the system picker. The owner's rule is Rora-styled pickers; it is a one-component change (`CommandChoice`) if wanted.
- "Verse-specific design tools" on Design keeps its older card style.
- Long section names wrap the header crumb to two lines ("Command Panel/ Content and identity"). It stays centred.
- With one shared scale, a chart of small counts (4 topics next to 99 actions) draws short bars. That is what "bigger numbers taller" asked for; the values under the bars still read.

## Server follow-ups (unchanged from round 1, nothing here needs the server)

- The members route returns stale legacy storage paths for some avatars (the client falls back to the default picture).
- The declared request-access control surface has no channel option source, so the Settings row opens the request sheet with its picker instead.

## Port to the iPhone

The iPhone runs the same React client. The port is these two commits (round 1 `e73137ef` and this round) applied to the iOS branch as they are, built and installed on the iPhone, followed by the same page walk. Points to watch on iOS:

1. Panel sheets now take the panel's own full-screen host: `v-overlay-panel--command-panel` on the overlay panel when a panel page opened the sheet (`Verse.jsx`). Check the top and bottom safe areas on the sheet heads.
2. The native `<select>` above would show the iOS wheel.
3. The 0,6,0 filter-button override is phone-page scoped and should apply unchanged.

## Files

Changed:

- `rora-frontend/src/Verse.jsx`: panel-sheet origin, return and host class.
- `rora-frontend/src/blocks/features/`:
  - `actionSheetBlock.jsx`, `commandPanelAudienceSections.jsx`, `commandPanelBlock.jsx`
  - `commandPanelDesignSection.jsx`, `commandPanelInsightsSection.jsx`, `commandPanelMembersSection.jsx`
  - `commandPanelOperationalSections.jsx`, `commandPanelResourcesSection.jsx`, `commandPanelTelemetrySections.jsx`
  - `commandPanelWindowPicker.jsx`
- `rora-frontend/src/commands/pages/`:
  - `CommandChoice.jsx`, `CommandCommentsSetting.jsx`, `CommandRefreshButton.jsx`
  - `CommandRolesPage.jsx`, `CommandSetupPage.jsx`, `CommandTaskPage.jsx`
  - `CommandVerseLifecyclePage.jsx`, `ModerationReportsPage.jsx`
  - `commandChoice.css`, `commandResources.css`, `commandTaskPage.css`
- `rora-frontend/src/verse-reader-phone.css`, `rora-frontend/src/verse.css`

New:

- `rora-frontend/src/commands/pages/CommandMemberSettingsPage.jsx`
- `rora-frontend/src/commands/pages/commandPanelPageContext.js`
- `rora-frontend/src/commands/pages/useVerseLeave.js`

No Main file, legal-bound file (`verseNav.jsx`), backend file, migration, environment variable or deploy was touched.

## Follow-up, 28 Oct: member pictures

The owner asked why pictures were missing in People in older Verses (Another Lay and others).

- **Cause and fix: server.** The members roster sent stored direct Storage URLs that no longer load. The fix is R2a `87ede232`, deployed by the server session. Report: `docs/reports/verse-batch6/stage2/server/roster-pictures-fix.md` on `server/verse-b6-s2-pfp`.
- **After the deploy, on the A16:**
  - all 22 previously broken pictures in 11 Verses load, out of 18 Verses checked;
  - the 17 retired Pinterest defaults now draw Rora's default;
  - People in anShow and Another Lay show both members' pictures.
- **Client fix in this round.** `MemberAvatar` remembered a failed picture for as long as the row was mounted, so a refreshed roster with a working URL still drew the default. The failure is now tied to that picture's URL. Built as `s2-ux2l` (sha256 `3b4e7313…`), installed in place with account 30, 4 drafts and journal `54b653cb…` preserved. Freeze 9813/9813, lint clean.

## iPhone port, first pass (#1024): fixes

The iMac installed `f9f3b6e0` on the iPhone and reported changes-required (`docs/reports/verse-batch6/stage2/imac/ux-f9f3b6e0-review.md` on `ios/verse-b6-s2` @ `5071453b`).

| iMac finding | Status | Change |
|---|---|---|
| CP-UX-IOS-FILTER-01: the filter's target was 42pt, not 44 | Fixed | The `::after` inset counts from inside the 1px border: `-8px`, not `-7px` (`commandResources.css`). A16: a tap 21px from the centre hits on all four sides, 23px misses. |
| CP-UX-IOS-SHEET-BACK-02: edge Back ignored on a full-screen panel sheet | Fixed in source, iPhone check pending | Main's swipe Back stays off under every modal, by design. `Verse.jsx` now listens for a left-edge swipe on a full-screen panel sheet only, using the shared `trackSidewaysSwipe`. The sheet follows the finger, and a long or quick swipe runs the same dismiss as Android Back and Cancel. It does nothing while a layer sits above the sheet, such as a nested picker. `main/mobile/swipeGestures.js` is unchanged. Android has its system Back, so the iPhone is where this is proven. |
| CP-UX-IOS-SCROLL-03: Members heading hidden after Insights → index → Members | Fixed | Reproduced on the A16. On phone pages the scroller is `.v-command-panel-content`, and nothing reset it between pages. Every page change now starts at the top. The Setup return goes back to its saved place, which it now reads from the element that actually scrolls (it read 0 before). A16: `scrollTop 0`, "BroadR Members" visible. |
| Add link Visibility native select (carried) | Fixed | Resources' three native selects (upload Type, Visibility when adding, Visibility when editing) are now the Rora picker (`CommandChoice`), styled like the fields beside them. Picker rows are full width everywhere (`commandChoice.css`). A16: opened and closed, value unchanged. |

A16 build `s2-ux2o` (sha256 `e7beb86f…`), installed in place with account 30, 4 drafts and journal `54b653cb…` preserved. Checks:
- freeze 9813/9813, without regeneration;
- execution contract 150/150;
- operations isolation: 17 files clean;
- lint clean.

## iPhone port, second pass (#1035)

The iMac checked `d93fdbea` (`ux-d93fdbea-review.md` on `ios/verse-b6-s2` @ `eeaf4baf`):
- **Pass:** SHEET-BACK-02 (a long edge swipe and a fast flick return to Settings, a short one stays, and the swipe does nothing while the picker is open), SCROLL-03 (Members starts at 0; the Setup return comes back to 204 exactly) and the Visibility picker.
- **Residual: FILTER-01.** A native tap 21.5pt right of centre landed on the filter, but iOS then focused the search field. The enlarged `::after` doesn't count for iOS's tap targeting.
- **Fix:** the button itself is now 44×44 and transparent, and the 30px circle is drawn by its `::before`, behind the icon, in the same place. A16 `s2-ux2p` (sha256 `678e67ce…`), preservation exact:
  - the box is 44×44;
  - ±21.5px hits on all four sides;
  - a physical tap at +21.5px opens Filter resources with no keyboard.

## iPhone port, third pass (#1038)

The iMac checked `76f18436` (`ux-76f18436-review.md` on `ios/verse-b6-s2` @ `8a8fd6ee`):
- **Unchanged:** the 44×44 button is in place, and the left, top and bottom edges pass.
- **Still failing:** the exact right edge (+21.5pt, 0.5pt inside the button), twice. The search field took focus.

**Cause and fix.** The filter button sat inside the `<label>` that wraps the search input. Past the button's right edge there is only the label's own edge, and iOS gave the tap to the label, whose activation focuses the input. On the left, the input itself lies past the button and the button wins, which fits this reading.

The search row is now a `<div>`. The input keeps its `aria-label`.

A16 `s2-ux2q` (sha256 `f36ef351…`), preservation exact:
- a physical tap at the right edge (+21.5px) opens Filter resources, with no keyboard;
- a tap in the middle of the field focuses search, as before.

## iPhone port, fourth pass (#1041)

The iMac checked `7da3332d` (`ux-7da3332d-review.md` on `ios/verse-b6-s2` @ `f4895769`):
- **Still failing:** the right edge, twice. The left, top and bottom edges pass, and a tap mid-field focuses search.
- **Mechanism, measured with trusted events:**
  - pointerdown, touchstart, pointerup and touchend arrive on the filter button at x394.5;
  - mousedown, focusin, mouseup and click then arrive at x395 (a rounded coordinate) on the search input;
  - the button's right edge was exactly 395.
- **Label:** removing it was sound, but it wasn't the cause.

**Fix (the iMac's proposed geometry).** The button is now 46×46, flush with the field's right edge (`right: 0`), and the circle is inset 8px. The centre and the 30px circle don't move, and x395 now falls inside the button.

A16 `s2-ux2r` (sha256 `46caa42f…`), preservation exact:
- the button spans 320–366 with its centre unchanged at 343;
- ±22px hits on all four sides;
- physical taps at +21.5 and +22.5px open Filter resources, with no keyboard.

Freeze 9813/9813.

## Port result: REVIEW PASS (#1044)

The iMac passed `ccee4b3f` on the iPhone 11 (`ux-ccee4b3f-review.md` on `ios/verse-b6-s2` @ `1023f9a1`):
- **Build:** ZIP `527312c1…`, installed in place, with account 28, its journal and every preserved row exact.
- **FILTER-01:** a native tap at right +21.5pt opens Filter resources twice, with no keyboard, and the other three edges pass. Trusted events show the rounded click at x395 now targets the button. The circle's pixels match the previous build.
- **Every earlier pass carries:** all 23 round rows (#1024), sheet edge Back and its isolation, Members starting at the top, the Setup return, and the Rora Visibility picker.
- **Limits that stay open:**
  - no write proofs were added;
  - the lit filter state and populated resource rows are checked in source only, because the test data was empty;
  - the 18 earlier partial rows stay partial.

**State:** Command Panel UX rounds 1 and 2 are on both phones. Android runs `s2-ux2r` and the iPhone runs ZIP `527312c1`, both from `ccee4b3f`. All relay roles are on standby (directive #158).

| Fix after acceptance | Commit |
|---|---|
| Member picture retry | `c7ad8ee7` |
| Filter target, sheet edge Back, page scroll reset, Rora pickers | `d93fdbea` |
| Filter button is the 44px target itself | `76f18436` |
| Search row is a div | `7da3332d` |
| 46px filter button flush with the field | `ccee4b3f` |

**Server:** R2a `87ede232`, member pictures through the Media Gateway.
