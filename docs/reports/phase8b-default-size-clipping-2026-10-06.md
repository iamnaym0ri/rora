# Default-size clipping: Overview, profile at 360 px, Settings index (2026-10-06)

Branch `helper/clip-default`, based on C5 (`be3ba72d`). Changes are confined to shared CSS (`rora-frontend/src/main/main.css`) plus one contract test. No legally bound file is touched (306 ok). Nothing was pushed, and no phone was used.

**How it was measured:**
- Playwright Chromium in phone emulation (`isMobile`, dpr 2.625), at the default text size, using the repo's `mockAuthenticatedApi` fixtures.
- A clipped-text detector walks each text node's clipping ancestors. Text counts as clipped only when no scrolling ancestor can reach it.
- **Identical-layout proof:** the box of every rendered element in DOM order, plus a viewport screenshot, captured before and after on Overview, Profile, Settings, Verse Hub and Feed at 360/384/412/414.
  - Two baseline runs gave identical boxes.
  - Their screenshots were byte-identical too, except Overview at 384 and 412, where the PNGs differ from run to run. Overview is therefore proven with boxes only.

| Commit | Element (selector) | Cause | Fix | Clipped at 360 / 384 / 412 px, before → after |
|---|---|---|---|---|
| cd802d5e | Overview "Live structure and content": `.main-shell-root.is-phone .main-vmw-preview-heading small` | `nowrap` + ellipsis in the glance's narrow left column | The heading becomes a size container (its width is its grid column's, so nothing changes). The subtitle takes `min(.55rem, (100cqi − 34px) / 13.5)`: it is never larger than before and fits on one line. It keeps its old line box (`min-height`), so nothing moves. It wraps only as a last resort | 23 / 21 / 9 → 0 (A16 at 384: 20 → 0). Size 8.8 px → 6.5 / 7.1 / 8.0 px |
| 58fc8162 | Overview "Aesthetics Verse" chip title: `.main-shell-root.is-phone .main-overview-mobile-slot-chip-copy strong.verse-font-aesthetics` | `overflow: hidden` (for the ellipsis) on a 1.15 line box, and the script font draws past it | `padding-block: 7px; margin-block: -7px`. The clip box grows; the font, the size and the layout do not. The room scales under the larger-text mark | 5 / 5 / 5 px vertical → 0 (A16: 5-6 → 0) |
| b49171dd | "Edit profile": `.main-profile-mobile-action span` | `nowrap` + ellipsis in a flex-shrunk pill | May take a second line inside the same 36 px pill (`white-space: normal`, centred) | 9.6 / 0 / 0 → 0. Two lines (28 px tall) at 360 only |
| b49171dd | "Connections" deck tab: `.profile-activity-deck-tab` | Equal thirds with `min-width: 0`, so the label's ellipsis cut it | `min-width: auto`. Thirds are kept while every label fits; otherwise the tab is never narrower than its label | 10.5 / 2.5\* / 0 → 0 |
| 94262c10 | Settings index: `.main-settings-shell.is-phone-settings:not(.is-phone-settings-detail) .main-settings-body` | `overflow: hidden` around a content-sized rail, so rows under the fold could not be reached | `overflow-y: auto` at every text size; the larger-text-only copy of the rule is removed. Identical at rest | Rows out of reach: 3 / 1\* / 0 → 0 |

\* In emulation only. The A16 at 384 px shows neither the deck-tab clip nor the unreachable Settings row, so on it these fixes do not engage.

**Identical where nothing clips (default size, before → after):**
- **Settings, Verse Hub, Feed:** identical boxes and byte-identical screenshots at all four widths.
- **Profile:** identical boxes and screenshots at 412 and 414.
  - At 360 only the "Edit profile" label and the three deck tabs change.
  - At 384 only the deck tabs change (the emulation's font cuts "Connections" there).
- **Overview, at every width:** only the subtitle and the Aesthetics title change.
  - The subtitle's text column is also 1.6 px narrower; the title beside it does not move.
  - The subtitle clips at every width in emulation (9 px even at 412), so it changes everywhere.

**Trade-off for the owner.**
- At 384 the subtitle now renders at 7.1 px instead of 8.8 px.
- Wrapping it at 8.8 px instead (measured) adds a line and makes the glance row 7.4 px taller and the hero above it 7.4 px shorter, at every width. In this fixture the facts column showed "unmeasured"; with a full facts grid the row would not grow.
- Switching to wrapping is a one-property change in `.main-vmw-preview-heading small`.

**Not changed.** The other Verse fonts (Anime, Car, Tech, the hero `h3`) and the Verse Hub "✨ Aesthetics Verse ✨" title overflow their line box by about 2 px. That is empty font metrics with no visible cut, it is present before and after, and the A16 did not flag it.

**Tests run:**
- `test:account-state`: 211/211, including the new `defaultTextFit.test.mjs` (4).
- `test:mobile`: 165 pass + 3 skipped.
- ESLint is clean on the new test.
- Legal guard: 306 ok.
- Detector after the change: Profile and Settings have nothing clipped at 360/384/412/414 × 100/135/200 %.
- Overview at 100 % keeps only the ~2 px font-metric overflow of the other titles described above. Its larger-text-only hero clip at 360/384 and 200 % is unchanged (reported earlier).

**Integrator decision (Android track, after review).** The subtitle wraps at its designed size instead of shrinking.
Measured read-only on the A16 (C5, real data, 384 px): the glance row is 66 px, its facts column 48 px (two facts),
the heading 27 px; wrapped, the heading is about 34 px (title 12.1 + gap 2 + two 10.1 px lines), still inside the
facts column, so the row and the hero do not move. The 7.4 px cost measured above came from the fixture's
"unmeasured" facts; a Verse without measured facts would still grow the row by about that. Shrinking would have set
the type at 6.5-8.0 px. The size container on the heading is dropped (it existed only for the shrink), so the text
column no longer narrows by 1.6 px. The contract test asserts the designed size and the wrap.
