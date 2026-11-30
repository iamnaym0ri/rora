# Rora Waitlist

Standalone public landing page for the Rora waitlist.

## Local development

- `npm install`
- `npm run dev`

The app runs on `http://127.0.0.1:4175/waitlist/` and proxies `POST /waitlist` to `http://127.0.0.1:5000` by default.

## Environment

- `VITE_WAITLIST_API_URL`
  - Optional explicit endpoint for submissions.
  - Defaults to `/waitlist` in dev and `https://api.rorasocial.com/waitlist` otherwise.
- `VITE_WAITLIST_INSTAGRAM_URL`
  - Optional Instagram destination shown only in the success state.
- `VITE_BACKEND_PROXY_TARGET`
  - Optional local dev proxy override for `/waitlist`.

## Deployment notes

- Since 2.2.19z.16 (owner, 30 Nov 2026) the rora website serves this page at `https://rorasocial.com/waitlist`, and
  `join.rorasocial.com` redirects there permanently (308). The separate `rora-waitlist` Vercel project is retired.
- Vite builds with `base: "/waitlist/"`. `dist/` is committed: after a change, run `npm ci && npx vite build` here and
  commit `dist/`. The website build copies it into its output (`rora-frontend/scripts/staticSites.mjs`, run by
  `postbuild`); `rora-frontend/vercel.json` rewrites `/waitlist` and `/waitlist/` to `/waitlist/index.html`.
- The page runs under the website's CSP: fonts, scripts and styles from `'self'` only. Domine is self-hosted
  (`public/fonts`, SIL OFL 1.1); never add a third-party font or script.
- The form posts to `https://api.rorasocial.com/waitlist` (`email`, `name`, `instagram_handle`, `reason`); the API
  allows the origin `https://rorasocial.com`.
