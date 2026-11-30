# Rora landing

Standalone React/Vite public landing. The page introduces Rora through real product imagery and local interactive examples. It is independent of the authenticated app in `rora-frontend`.

## Local review

```sh
npm install
npm run dev -- --strictPort
```

Run these commands from `rora-landing`. Preview: **http://localhost:4177/**. The server binds to `0.0.0.0` for the workspace preview. No `.env`, account, backend, or API credentials are needed.

```sh
npm run build
npm run test:visual
```

The browser suite starts its own Vite server on port 4178. Chromium must be installed for Playwright (`npx playwright install chromium`). The package has no separate lint/typecheck script.

## Implementation

- `src/App.jsx`: scene composition and product image inspection.
- `src/components/experience/`: opening, example Verses, creation and appearance, Main connections, Aesthetic beta, closing, and shared dialog/media primitives.
- `src/hooks/usePageMotion.js`: reduced motion, session pause preference, scene visibility, and bounded scroll transforms.
- `src/lib/transitionView.js`: the one vocabulary for changing the content in front of you (a browser view transition when motion is allowed and supported, an immediate update otherwise) and the origin-rectangle helper that lets a dialog grow from the card that opened it.
- `src/lib/experienceContent.js`: labeled example content (works, essays, rooms and their conversations, contextual personas) and verified public destinations.
- `src/index.css`: the landing's scoped app styling, motion tokens, responsive compositions, and reduced-motion treatment.
- `public/images/`: optimized derivatives of current screenshots in `docs/brand images/`.
- `public/fonts/`: locally served open font files (Space Grotesk, Cormorant Garamond, Pacifico, Spectral) and their OFL licenses.

### Motion vocabulary

Every movement on the page belongs to one of five kinds, each with a fixed duration and easing declared as tokens on `.landing`:

| Kind | Token | Where |
| --- | --- | --- |
| Immediate feedback | `--t-tap` 160 ms | hover, pressed, selected states |
| Content in front of you changes | `--t-view` 420 ms | archive ↔ story, wall ↔ work, room switch, example ↔ capture, beta screens |
| Entering a place | `--t-enter` 560 ms / `--t-leave` 240 ms | dialogs grow from the chosen card and return toward it |
| Rearranging | `--t-arrange` 650 ms | layout changes and series filters keep every work recognizable |
| Carrying between scenes | `--t-carry` 950 ms | a work travels from its Verse into Main |

The session pause control, the OS reduced-motion preference, offscreen scenes and hidden documents all stop passive motion; every example keeps the same controls and meaning without it.

Examples never call Rora's APIs, create accounts, or publish content. The prepared creation example has fixed name/address/description; access and optional cover are selectable. A Showcase Wall starts with zero works and gains a series only when an example work is explicitly added. Its kind stays fixed across arrangement/finish changes.

In the header, "Get started" opens account creation (`/register?next=/main/verses`) and "Log in" opens the Rora homepage (`https://rorasocial.com/`). "Find your place" and the closing "Get started with Rora" open the homepage; the footer "Log in" uses login with `next=/main/verses`. Creation then starts from the **Create** action in Verses. The beta Aesthetic destination uses login with `next=/verse/aesthetics/feed`. Auth, product routes, and production deployment are outside this package's redesign.

The header and footer marks are the Rora logo rendered as vector (`Logo` in `Primitives.jsx`): the wordmark in Pacifico and the original star's geometry and gradient traced from `src/assets/rora-logo.png`, so the mark stays crisp at any size; the 400 × 200 PNG remains the favicon and the reference.

Design rationale, source evidence, screenshot map, verification results, and before/after captures: `../docs/reports/rora-landing-redesign-2026-09-05.md` (the approved composition) and `../docs/reports/rora-landing-refinement-2026-09-06.md` (this refinement pass).

## Deployment

Since 2.2.19z.16 (owner, 30 Nov 2026) the rora website serves this page at `https://rorasocial.com/landing`, and
`landing.rorasocial.com` redirects there permanently (308); the separate `rora-landing-page` Vercel project is retired.
Vite builds with `base: "/landing/"` (image paths use `import.meta.env.BASE_URL`). `dist/` is committed: after a change,
run `npm ci && npx vite build` here and commit `dist/`. The website build copies it into its output
(`rora-frontend/scripts/staticSites.mjs`, run by `postbuild`) under the website's CSP (`'self'` only).
