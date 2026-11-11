# Rora website development

Use Node.js 22, matching CI. From this directory:

```sh
npm ci
npm run dev -- --port 5173 --strictPort
```

Open http://localhost:5173. Vite updates the page as website files change.
Run `npm ci` after dependency changes: the shared frontend imports Capacitor
packages even when running in a desktop browser.

To use the hosted backend, add this to the gitignored `.env.development.local`:

```dotenv
VITE_DEV_BACKEND_URL=https://api.rorasocial.com
```

Restart Vite after changing environment files. With this setting, the browser
sends API, realtime, and media requests to the local dev server, which forwards
them to the configured backend. This avoids cross-origin browser requests and
keeps session/CSRF cookies on the local host. `localhost` and `127.0.0.1` work
with the backend's secure cookie attributes in Chromium browsers. Hosted data
is live, so actions taken in the local UI affect the same accounts and data.

For HTTP access over your trusted Tailscale connection, add the exact address
used by the browser (without scheme or port) to the same gitignored file. Here
the browser reaches the Windows host, which forwards port 5173 into WSL:

```dotenv
VITE_DEV_HTTP_COOKIE_HOSTS=100.70.158.44
```

Then open http://100.70.158.44:5173 and reload after restarting Vite. Browsers
reject `Secure` cookies on an HTTP IP address. For explicitly listed HTTP hosts,
the development proxy removes `Secure` and changes `SameSite=None` to `Lax`
only on the session and CSRF cookies. Cookie values, session `HttpOnly`, expiry
and backend CSRF validation are preserved. Other hosts and HTTPS requests keep
the original attributes; the upstream connection still verifies HTTPS. Only
list trusted development hosts. This setting never affects production builds.

The development server also supplies `crypto.randomUUID()` when the HTTP IP
origin lacks it, using the browser's cryptographic `getRandomValues()` API.
It runs before the application loads and preserves an existing native UUID
implementation. This fixes the comment/Verse-card startup crash on HTTP IPs
without changing shared application code or production/native bundles.

Sign in separately in the local browser. Provider OAuth callbacks are configured
on the hosted backend; this proxy does not reconfigure them to return to localhost.
Use account/password sign-in for local work.

`npm run dev` uses `vite.website.config.mjs`, which extends the released Vite
configuration. The override applies only to `vite serve`. Production web and native builds keep
their existing `VITE_BACKEND_URL` and `VITE_API_BASE_URL` values. No backend or phone
UI changes are needed. Remove the local override to restore the existing direct
API configuration; the default local proxy target remains `http://127.0.0.1:5000`.

## Vite template notes

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
