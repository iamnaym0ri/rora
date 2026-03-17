# Rora Waitlist

Standalone public landing page for the Rora waitlist.

## Local development

- `npm install`
- `npm run dev`

The app runs on `http://127.0.0.1:4175` and proxies `/waitlist` to `http://127.0.0.1:5000` by default.

## Environment

- `VITE_WAITLIST_API_URL`
  - Optional explicit endpoint for submissions.
  - Defaults to `/waitlist` in dev and `https://api.rorasocial.com/waitlist` otherwise.
- `VITE_WAITLIST_INSTAGRAM_URL`
  - Optional Instagram destination shown only in the success state.
- `VITE_BACKEND_PROXY_TARGET`
  - Optional local dev proxy override for `/waitlist`.

## Deployment notes

- Deploy this app independently from `rora-frontend`, intended for a public origin such as `https://join.rorasocial.com`.
- The backend must allow that origin in CORS via `FRONTEND_ALLOWED_ORIGINS` or equivalent environment configuration.
- The live waitlist API contract remains `POST /waitlist` with `email`, `name`, `instagram_handle`, and `reason`.
