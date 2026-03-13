# Visual Consistency Plan (Implemented)

Date: 2026-03-12

## 1) Shared dark tokens

Implemented global tokens in `rora-frontend/src/index.css`:

- `--bg-0`, `--bg-1`, `--bg-2`
- `--panel-0`, `--panel-1`
- `--border-0`, `--border-1`
- `--text-0`, `--text-1`, `--text-2`
- `--shadow-0`
- `--accent`
- `--focus-ring`

Main shell variables in `main.css` were mapped to these shared tokens to keep Main + Verse + App aligned.

## 2) Dark scheme enforcement

Applied global rendering defaults in `index.css`:

- `html { color-scheme: dark; }`
- `body { background: var(--bg-0); color: var(--text-0); }`
- dark-aware defaults for `input`, `select`, `textarea`, `button`

## 3) Translucency + blur stack reduction

Refactored repeated black translucent panel backgrounds toward solid tokenized surfaces (`--panel-0`, `--panel-1`) across:

- `rora-frontend/src/main/main.css`
- `rora-frontend/src/verse.css`
- `rora-frontend/src/App.css`

Backdrop blur policy was tightened:

- Removed blur from most nested surfaces.
- Kept blur only on top-level overlay containers (Main search/modal/composer/VC/inbox overlays and Verse overlay backdrop).

## 4) Border normalization

Standardized common border alpha variants to:

- `var(--border-0)` for baseline borders
- `var(--border-1)` for emphasized borders

Applied through recurring border and border-color declarations in Main + Verse + App styles.

## 5) rem-based core sizing

Converted core typography and shared spacing primitives from px to rem in high-impact shared zones:

- Main shell stage/chrome/quick-access/search modal primitives
- Verse layout primitives and core chat surfaces
- App shell baseline primitives

Also converted common px font sizes (`11/12/13/14/15/16/18/20/22px`) to rem values.

## 6) Desktop root-scale breakpoints

Added desktop-class root scaling in `index.css`:

- `<= 1366px` -> `15px`
- baseline (including `1440-1919`) -> `16px`
- `1920-2559` -> `17px`
- `2560-3439` -> `18px`
- `>= 3440` -> `19px`
- `>= 3840` -> `20px`

Layout structure remains unchanged; only global scale changes.

## 7) Wide-screen readability guards

Added conservative line-length limits for text-heavy areas (for example section headers/chat text) to prevent over-wide reading measures without changing region layout.

## 8) Visual regression (Playwright)

Added visual test infrastructure in `rora-frontend`:

- `playwright.config.ts`
- `tests/visual/helpers.ts`
- `tests/visual/auth.spec.ts`
- `tests/visual/main-shell.spec.ts`
- `tests/visual/messages.spec.ts`
- `tests/visual/profile.spec.ts`
- `tests/visual/verses.spec.ts`

Viewport matrix:

- `1366x768`
- `1440x900`
- `1536x864`
- `1920x1080`
- `2560x1440`
- `3440x1440`
- `3840x2160`

NPM scripts:

- `npm run test:visual`
- `npm run test:visual:update`

Route flows in specs:

- `auth.spec.ts`: `/login`
- `main-shell.spec.ts`: `/app`
- `messages.spec.ts`: `/app` then `Messages` section
- `profile.spec.ts`: `/app` then `Profile` section
- `verses.spec.ts`: `/app` then `Verse Hub` section

## 9) Notes on intentional visual changes

Changes are strictly consistency-focused:

- fewer stacked translucent black layers
- more stable panel surfaces
- normalized borders/text contrast
- reduced nested blur usage
- scale responsiveness via root font-size only

No desktop layout reflow/restructure was introduced.
