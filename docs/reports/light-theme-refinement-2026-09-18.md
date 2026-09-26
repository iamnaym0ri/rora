# Light theme refinement — Rora Main

Date: 2026-09-18 · Scope: `rora-frontend` (Rora Main chrome only; Verse surfaces untouched)
Status: **fixed**, verified. Not committed, not deployed.

## What was wrong

The first light theme was a mechanical mirror of dark: every achromatic literal
became a token, and each token got a light twin. Three things that mapping
cannot express produced almost everything in the bug report.

| # | Symptom reported | Root cause |
|---|---|---|
| 1 | Hero title / description invisible; orbit-card names unreadable; feed `@user` and timestamps invisible; black icon buttons with no icon | **Half-flip.** The codemod left "content" selectors alone (covers, slots, media, avatars) so their dark literal grounds stayed — but the text on them arrives by inheritance and through `--main-*` aliases, which a selector list cannot stop. Dark ground, theme-flipped dark text. It matched by *family* and by *grouped rule*, so one `.main-slot-edit-actions button` in a list froze the ground of every icon button in the shell. |
| 2 | "White tints where it doesn't make sense" — wallpaper fogged, covers washed out, white scrims behind modals | **Veils flip.** A black scrim's light twin is a white scrim at the same strength. Right for a panel tint; wrong over a photograph (fog) and wrong behind a dialog (bleaches the page the dialog needs to stand out from). |
| 3 | "Overly bright", flat; "some borders just disappear" | Page tone L\*97 vs lowest panel L\*97.2 — one point apart — and the shell's no-wallpaper veil bleached the page to ~L\*99, so panels read as *recessed*. Borders were solved for WCAG-ratio parity with dark, which under-serves light: the ratio's flare term hides how visible a faint line is on black. |
| 4 | "Activity markers" white | Offline/inactive presence grey was tokenised as a dark *surface* and mirrored to near-white. |

The existing `appearance-audit` could not see (1) or (2): it reads contrast from
CSS against the nearest *opaque colour* and explicitly skips cover / wallpaper /
avatar / hero classes. Cover art is not a colour.

## What light themes that work actually do

Looked at how shipping interfaces handle the same switch (iOS/macOS materials,
Windows Mica, Discord, Telegram, YouTube, Instagram, Material 3, GitHub):

1. **Media is theme-invariant.** Text and controls over a photo keep a dark
   scrim and white ink in both themes. A picture does not get lighter because
   the page did.
2. **A user's wallpaper is never fogged.** It is left close to itself, and
   legibility moves into *panels* — a bright frosted material — not into a
   full-screen wash. Anything bare on the wallpaper is treated as on-media.
3. **Scrims dim in both themes** (Material: 32% black in both schemes).
4. **Elevation = whiter than the page.** Page a clear step below cards
   (Apple `#f2f2f7`, Discord `#f2f3f5`, GitHub `#f6f8fa` under white).
5. **Separators at ~1.3–1.5:1 on white**, stronger than their dark twins score.
6. **Semantic colour (status) does not invert.**

## What changed

**On-media islands** (`src/theme/theme.css`, generator). The dark token block
already re-asserted itself on `.verse-surface`. The same mechanism now covers a
named list of chrome-on-picture roots — hero shell/box, orbit cards, membership
hero, feed media frame, post viewer, call room, profile verse hero / saved
strip / friend-verse entry / board card, and the profile activity deck when it
has a banner (`data-rora-surface="media"`, set in `ProfileActivityBar.jsx`).
These matter on pages WITHOUT a wallpaper (Overview, Feed, Messages); wallpaper
pages are covered wholesale by the glass canvas below. Inside an island *everything* resolves as in dark — tokens, inherited
colour, literals — so a half-flip is impossible by construction. The generator
copies the selector from the authored block (single source of truth) and emits a
reset for the two things that resolve early: inherited `color`, and aliases
declared above the island (`--main-*`, `--mobile-*`).

**Codemod taxonomy** (`scripts/migrateThemeTokens.mjs`). The content list is now
only true on/inside-media selectors; a grouped rule is content only if *every*
member is; text-carrying custom properties (`--vmw-muted`, `--*-text`) route to
the text family. Re-ran over `main.css`: ~100 literals tokenised (icon buttons,
avatar fallbacks, feed tile frame/actions/comments, slot editor). Re-running is a
no-op.

**Calibration** (`scripts/generateThemeLadder.mjs`, `theme.css`). Page
`#f5f6f9 → #eff1f5` (L\*95); surface band starts L\*98 and reaches white at the
dark stack's card tone; edges get a gain over ratio-parity (hairline .062→.085,
line .112→.135, strong .23→.25); text floor solved against the page less a wash,
so captions on stat tiles clear 4.5.

**The glass canvas** (revised same day, on review). Rora's chrome is blurred
glass — ~300 rules carry a backdrop blur: top bar, section dock, Verse Hub
containers, profile panels, friends rail. The first cut of this pass turned those
into near-opaque frosted-WHITE panels over a lightly dimmed wallpaper, which kept
text legible but hid the blur it was meant to show. Owner's call: anything with
the blur treatment must not be affected by the theme switch at all.

Glass is only glass with something behind it, and here that is the wallpaper. So
while the shell has one (`.main-shell-root.has-shell-background` — Verse Hub
with a hero, a profile with a background image, a Verse preview) the full dark
token set is scoped to `<html>` via `:has()`, and the theme switch changes
nothing on that page: **0.000% of pixels move** on Verse Hub, Profile and phone
Profile. It sits on `<html>`, not the shell, so dialogs portalled to `<body>`
match the page they opened from; `color-scheme: dark !important` keeps native
scrollbars in step (the controller writes it inline). The scope follows
navigation: Verses → Feed drops the wallpaper and the page turns light, no reload.

Without a wallpaper the same elements have nothing to blur, and "unaffected" is
not physically available: 35% black glass over a light page is a grey bar
(white text ≈2.7:1), and the dock has no fill of its own — white icons on white.
There they follow the light palette and keep their blur for what scrolls beneath.

**Decisions no token can make** (`src/theme/lightRefinements.css`, new). Every
rule is prefixed "light AND not on the glass canvas", so none can leak onto a
wallpaper page: no-wallpaper shell veil removed; modal scrims stay dark
(`--rora-scrim`, blur untouched); slot-editor dialog a denser light glass (still
translucent, blur intact); offline presence `#8891a3`; empty "no verses"
showcase drawn as a quiet well instead of a black slab. The wallpaper dim,
frosted-panel veil remap, hub-heading shadows and dock fill from the first cut
are gone.

**Overview covers, against a light surround** (2026-09-19). Report: populated
orbit slots and the membership banner "appear darker than they should" in light.
Measured on the same DOM in both themes: the pixels inside them are *identical*
(per-card mean luma equal to two decimals; card column 23/28/14/13/3 of 255 in
both). The theme adds no tint. What is there, in both themes, is a DOUBLE scrim:
the hero's inline gradient (15→72/74% black, `verseHeroStyle`) under a second
veil (18/55/82% on cards; 14/18/90% + a 28% left scrim on the banner) — ~95%
black at the foot, cover at ~30% of itself overall. On a black page luma 22 reads
as "dim"; beside a page at L\*95 the same pixels read as a black slab.

Two light-only changes (owner's call: dark stays exactly as it is):

- *What the card casts onto the page.* The selected state is drawn OUTSIDE the
  card — a white ring and a 55% black drop shadow. On black the shadow is
  invisible and the ring is the affordance; on light the ring vanished and the
  shadow became a soot halo. Now a 2px page-gap + ink ring and a soft shadow.
  The card re-asserts dark tokens on itself, so the page's values are resolved
  one level up (on the slot) and inherited in as plain colours.
- *A window in the second veil*, over the band of the cover where no text sits.
  The name zone (0–26%) is reproduced stop for stop — it is the tightest text on
  the card, 3.1:1 over a pure-white cover before its text-shadow — and lower
  down only the surplus is spent (10.9→7.3 and 6.2→5.4 on pure white, still
  ≥5:1). Cover shown at mid-height: cards 33%→58%, banner 45%→57%. The fixture
  set gained a near-white cover so the gate tests that worst case: 0 regressions.

## Verification

| Check | Result |
|---|---|
| `npm run test:theme-dark-parity` | 9 files: dark output identical to `63e1c32c` |
| `npm run test:theme-contrast` | OK — 32 pairings |
| `npm run test:theme-onmedia` (**new**) | 12 tests: 7 surfaces 0 regressions; glass canvas 0.000% pixels moved ×3, Messages 99.3% (control); scope follows navigation |
| …same gate against the pre-refinement theme | **49 regressions** (9/7/4/5/5/9/10) — it gates |
| `appearance-audit` + `appearance-parity` + `appearance-theme` | all pass (37) + on-media (12) |
| `eslint` on changed JS | clean |
| `npx vite build` | builds |

`appearance-onmedia.spec.ts` measures on real pixels: records every glyph's
colour, hides all glyphs, screenshots the true ground (photos, blur, gradients
included), scores each glyph against the worst tenth of what is behind it, and
fails only where light is worse than the *same element* in dark. Fixtures with
real photo wallpapers/covers/banners: `appearanceMediaMocks.ts`.

Low-contrast groups across the six desktop surfaces: dark 5 · light before 29 ·
light after 5 — the same five in both modes (existing design, reported not
repainted: `Default` corner chip 2.7, empty-slot hint 2.6, "Coming soon" 2.35,
"Steam" 4.19, a substat label 4.4).

## Test changes (contract, not just colour)

- `appearance-theme.spec.ts` — "a post keeps its own surface…" asserted the whole
  feed tile stayed dark. That *was* the half-flip. Now: everything inside the
  media frame is unchanged between themes (ground **and** ink), and the tile
  header clears 4.5:1 in both.
- `appearance-parity.spec.ts` — element key ignored the controller's two-frame
  `rora-theme-switching` class, which made `<html>` flake as lost+gained under
  load. Not a theme change.

## Deferred / not covered

- Consequence of the glass-canvas rule, by design: with a wallpaper set, Verse
  Hub / Profile / Verse preview look the same in light and dark. Light mode is
  visible on Feed, Messages, Overview, Settings and any wallpaper-less state.
- The built-in Verse wallpapers are animated GIFs; the pixel-identity test serves
  a still in their place (two captures of the GIF differ ~4% on their own).

- Verified with mocked API + local photo assets, not against production data.
- Surfaces not driven: composer, share sheet, verse settings, GIF picker, call
  room, tablet layouts. They inherit the island / scrim / token fixes but were
  not individually screenshotted.
- `verseNav.css`, recipe stylesheets and Verse surfaces are out of scope by
  design (author-owned look).
- The five shared faint items above are dark-mode design decisions; changing
  them means changing dark too.
