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
strip / friend-verse entry / board card, the profile activity deck when it has a
banner (`data-rora-surface="media"`, set in `ProfileActivityBar.jsx`), and on a
wallpaper: the Verse Hub heading row, the watermark, and the whole phone profile
canvas. Inside an island *everything* resolves as in dark — tokens, inherited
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

**Decisions no token can make** (`src/theme/lightRefinements.css`, new, every
rule scoped to `[data-rora-theme="light"]`): no-wallpaper shell veil removed;
wallpaper gets a light neutral dim (26–44%) instead of 56–78% white, full dark
scrim on phone; veil ladder remapped to frosted-light inside
`.has-shell-background` (generated `WALLPAPER FROST` block); dock gets a frosted
ground over wallpaper; modal scrims stay dark (`--rora-scrim`); slot-editor
dialog opaque; offline presence `#8891a3`; empty "no verses" showcase drawn as a
quiet well instead of a black slab.

## Verification

| Check | Result |
|---|---|
| `npm run test:theme-dark-parity` | 9 files: dark output identical to `63e1c32c` |
| `npm run test:theme-contrast` | OK — 32 pairings |
| `npm run test:theme-onmedia` (**new**) | 7/7 surfaces, 0 regressions |
| …same gate against the pre-refinement theme | **49 regressions** (9/7/4/5/5/9/10) — it gates |
| `appearance-audit` + `appearance-parity` + `appearance-theme` | all pass (44 tests incl. on-media) |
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

- Verified with mocked API + local photo assets, not against production data.
- Surfaces not driven: composer, share sheet, verse settings, GIF picker, call
  room, tablet layouts. They inherit the island / scrim / token fixes but were
  not individually screenshotted.
- `verseNav.css`, recipe stylesheets and Verse surfaces are out of scope by
  design (author-owned look).
- The five shared faint items above are dark-mode design decisions; changing
  them means changing dark too.
