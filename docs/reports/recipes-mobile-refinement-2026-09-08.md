# Recipe layouts — phone and tablet refinement pass (2026-09-08)

Scope: the Reader (Ink Archive, Reading Room, Broadsheet), the Showcase (Home Rail, Promenade, Cabinet) and the Channel Hub (Switchboard, Stage Forward Rail, Community Map), at 390×844 and 768×1024. CSS only — no JSX, no runtime logic, no layout structure changed. Every rule is appended as a "Compact-band refinement" block at the end of the recipe's own stylesheet and is gated on a compact width or container band, so desktop values do not move.

Evidence: `docs/reports/assets/recipes-mobile-refinement-2026-09-08/{before,after}/` (26 paired frames). Reader and Showcase frames are the real product route with the existing Playwright fixtures; Channel Hub frames are the layouts harness `#chx-frame` (the harness draws no Command puck).

## What was measured, and what changed

### Shared finding: where the Command puck actually lands

The global Command launcher is `position: fixed` — 48px at top 74 / right 16 above 640px, 44px at top 64 / right 12 below. The Reading Room's 56px top bar and the Broadsheet's 52–56px ribbon both reserved a right gutter for it, but on every compact band the puck sits *below* those bars, over the first row of content. Measured effect: the work toolbar's trailing action was clipped under the puck ("Focus" at 390, "Archive" at 768), and the reserve starved the Verse name ("The Ink Arc…" at 390, a single "T…" at 768 with a work open). The same collision existed in every Showcase root's work-view toolbar ("Edit" at 390, "Share" at 768).

- Reading Room and Broadsheet (bands b4–b6): the bar reserve is removed; the reserve moves to `.rd-rv-topline .rd-rv-bar` (64px at b4, 56px at b5/b6). At b4 the Broadsheet ribbon also hides its crumb while a work or the composer is open, so the identity survives beside Back / Index / New work / Share.
- Showcase (≤1024): `.sw-wv-bar` reserves the launcher gutter in every root (56px on phones).
- The desktop bands were left alone on purpose; the same geometry likely applies there and is noted below.

### Reader (`verse-reader.css`, `-ink-archive`, `-reading-room`, `-broadsheet`)

- Dialogs (identity, curator profile, confirmations, note text) become bottom sheets on phones, with a grip and a 220ms rise; the centred 80vh card had put its close control under the puck. The summoned index keeps its side-sheet geometry.
- Identity editor: each note's remove control now sits beside its textarea instead of alone on the next line (≤1024).
- Curator card: action pills one notch denser so two share a row instead of three stacked rows.
- Topic rail: a fade at the scroll edge plus a trailing inset, so the cut chip reads as "more" and the last chip clears the fade at scroll end.
- Composer: the accepted-formats line wraps instead of truncating.
- Ink Archive mast: 2px tighter rhythm at ≤680, restored to the accepted rhythm at ≤380 (the 320 band already sits exactly under the puck's edge; `reader-responsive-a11y` guards it).
- Broadsheet phone: the discussion → "Next in the archive" gap reduced from ~130px to ~70px.
- Reading Room phone: shelf note 9.5px → 10px, looser tracking.

### Showcase (`verse-showcase.css`, `-promenade`, `-cabinet`)

- Home Rail phone mast: the 74px reserve on both sides left 210px for a centred title, breaking "Atelier North" into two lines and stacking the two compact actions. Reserve is now 42px each side and the title steps down one notch; a normal name holds one line and both actions share a row.
- Setup rail: on phones the opened rail is a stacked list that stays clear of the puck column (it was a one-line strip clipped under it); on tablets the tasks wrap instead of scrolling off.
- Composer: the 4:5 drop zone (450px tall on a 390 phone) is capped at `min(44vh, 360px)` while empty, so the required title field is above the fold.
- Promenade phone Works / Series rooms: a panel sized from the track height was 658px wide on a 390 phone and centred, parking its plaque off-screen. The panel is now capped at the room width and keeps its true ratio by height. Captions 9px → 10px.
- Cabinet: destination strip and setup-task strip get scroll-edge fades; the provenance statement takes its own line on purpose (no dangling separator); the inspection desk's front matter sits closer to its toolbar.

### Channel Hub (`switchboard.responsive.css`, `stageRail.css`, `communityMap.css`)

- Switchboard: ribbon scroll-edge fade (≤999); tighter island rhythm on phones; a paint-only scrim behind the phone context sheet (it is modal but read as a floating card); a 200ms settle-in when the phone swaps Floor ↔ channel (it was a hard `display` cut). Reduced motion removes both.
- Stage Rail phone: the current crumb keeps at least two fifths of the trail (it read as "FIXTURE-QUE…"); dock labels 8.5px → 9px.
- Community Map: the card mast's meta cluster wraps beneath the channel name instead of breaking it mid-word; a very long room tab is capped with an ellipsis so it no longer runs under the profile control; the room strip gets a scroll-edge fade.

## Verification

Playwright suites run one at a time after the change (the machine had ~2.4 GB free; parallel runs in one project also clobber each other's `test-results/`):

| suite | result |
| --- | --- |
| reader-responsive-a11y | 40 pass (after the ≤380 mast restore) |
| reader-layouts | 89 pass (one test updated, see below) |
| showcase-layouts | 64 pass |
| showcase-phase6 | 21 pass, 4 fail — pre-existing (fail identically with this pass's CSS stashed; `[data-role="empty-wall"]` missing at 1280) |
| channel-hub-alt-layouts | 84 pass |
| switchboard-responsive-parity | 137 pass, 1 fail — pre-existing copy assertion ("The wall keeps" vs the first-run setup guidance) |
| channelHubLayoutRegistry.contract | 80 pass |

Test change: `reader-layouts.spec.ts` "the launcher gutter is reserved on the chrome" asserted a ≥60px bar reserve at 390/320 for the two alternative roots. It now asserts the reserve where the puck lands on phones (the work toolbar, ≥56px) and keeps the chrome assertion at 1440 and for the Ink Archive. `reader-responsive-a11y` measures real launcher collisions and still passes.

## Left as found

- Desktop (b1–b3) Reading Room / Broadsheet bars and the Showcase desktop work view carry the same puck geometry; not touched because the brief was phone and tablet.
- The Switchboard scrim is paint-only (`pointer-events: none`); a tap-to-dismiss would need runtime wiring.
- The showcase-phase6 and Switchboard parity failures above predate this pass.

## Reproducing the captures

The temporary capture specs were deleted. To rebuild: drive `openReader` (`reader-stabilization.fixture.ts`) and `openShowcase` (`showcase-polish.fixture.ts`) at 390×844 and 768×1024, and the hub harness at `/channel-hub-layouts-harness.html?layout=<id>&scene=<scene>&vp=<w>&chrome=0` with a ≥900px page viewport, screenshotting `#chx-frame` and clicking Community Map nodes with `{ force: true }`. Give each parallel Playwright run its own `--output` directory.
