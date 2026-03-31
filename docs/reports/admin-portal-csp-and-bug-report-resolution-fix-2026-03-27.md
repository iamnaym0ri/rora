# Admin Portal CSP And Bug Report Resolution Fix

Date: 2026-03-27

## Summary

This pass fixed three portal issues:

1. the shipped admin portal HTML violated CSP by relying on an inline bootstrap script
2. the moderation content detail screen could crash with React error `#310` because hook order changed between loading and loaded renders
3. bug reports could feel impossible to clear from the portal because the dedicated resolve control only appeared when a report was already `in_progress`

## Root Cause

### 1. CSP violation

The portal entry HTML at `rora-admin-portal/index.html` still contained an inline script that computed `window.__RORA_PORTAL_BASE_PATH__` and rewrote the `<base>` tag at runtime.

That script violated the production policy:

- `script-src 'self'`
- no hash
- no nonce

The backend route already rewrites the `<base>` tag server-side in `backend-logic/routes.js`, and the runtime URL helper already falls back to `window.location.pathname`, so the inline bootstrap was redundant.

### 2. React error `#310`

`rora-admin-portal/src/screens/ContentDetailScreen.jsx` was calling several hooks only after early returns for:

- `loading`
- `error || !payload`

That meant a loading render executed fewer hooks than a loaded render. Once the payload arrived, React saw a different hook order and threw the minified runtime error.

### 3. Bug report “clear” flow

The bug-report list and API already support hiding resolved items from the default active view, but the detail screen exposed the dedicated `Resolve bug` path only when `report.status === "in_progress"`.

That created an unnecessary hidden prerequisite:

- `open`, `needs_info`, or `escalated` bug reports could still be resolved by backend logic
- the portal UI simply did not surface that action

The result was a real usability bug: bug reports looked uncleareable unless moderators first changed status manually.

## Fixed

### CSP-safe portal entry

Changed:

- `rora-admin-portal/index.html`

What changed:

- removed the inline script entirely
- kept the static `<base data-portal-base="true" href="/" />`
- continued relying on:
  - backend server-side base-tag rewriting in `backend-logic/routes.js`
  - runtime path fallback in `rora-admin-portal/src/lib/runtime.js`

Result:

- the shipped portal bundle no longer contains an inline bootstrap block
- the built `backend-logic/priv-portal-dist/index.html` now loads only external assets

### Content detail hook-order fix

Changed:

- `rora-admin-portal/src/screens/ContentDetailScreen.jsx`

What changed:

- moved derived state and hook calls above the loading/error returns
- made payload-dependent derived values null-safe
- memoized the latest moderation note instead of deriving it after the early returns
- kept the existing back button and image-preview behavior intact

Result:

- loading and loaded renders now execute the same hook structure
- the detail screen no longer has the hook-order condition that triggers React error `#310`

### Bug report resolution flow

Changed:

- `rora-admin-portal/src/screens/BugReportDetailScreen.jsx`

What changed:

- added terminal-status detection for `resolved` and `closed`
- exposed `Resolve bug` for any non-terminal report when the actor has `mark_bug_resolved`
- removed the forced resolution-notes requirement so moderators can actually complete the action quickly

Result:

- bug reports can now be resolved directly from `open`
- bug reports can now be resolved directly from `needs_info`
- bug reports can now be resolved directly from `escalated`
- resolved items still drop out of the default `Active only` list view

## Partially Fixed

### Real authenticated browser-path verification

The crash and resolve-path fixes were verified through code inspection, production build output, and a local browser smoke test of the shipped bundle.

What was not fully exercised in this pass:

- an authenticated live moderation detail page from the deployed portal
- a live bug report resolve click against the production API

That means the code path is fixed and builds cleanly, but the final deployed interaction still needs a real moderator-session click check after deploy.

## Deferred

None in this pass.

## Audit Mismatch

The browser console sample included a second CSP-style message referencing `sandbox eval code`.

I did not find a matching inline/eval implementation in the portal source for that message. The concrete app-side violation was the inline bootstrap inside `index.html`, which is now removed.

If that sandbox/eval warning still appears after deploy, it is likely coming from:

- browser tooling
- an extension
- a non-portal injected context

and should be evaluated separately from the portal bundle.

## Files Changed

- `rora-admin-portal/index.html`
- `rora-admin-portal/src/screens/ContentDetailScreen.jsx`
- `rora-admin-portal/src/screens/BugReportDetailScreen.jsx`

## Verification

### Build verification

Ran:

- `npm --prefix rora-admin-portal run build`

Result:

- passed
- rebuilt `backend-logic/priv-portal-dist/`

### Bundle inspection

Checked:

- `backend-logic/priv-portal-dist/index.html`

Result:

- no inline bootstrap script remains
- only external module/css assets are referenced

### Local browser smoke check

Used Playwright CLI against a temporary local static server for `backend-logic/priv-portal-dist`.

Observed:

- page title loaded as `Privileged Access`
- no React runtime crash on initial render
- local console errors were only expected static-preview API misses:
  - `/csrf` 404
  - `/auth/me` 404
  - `/favicon.ico` 404

Those preview-only 404s are expected because the static server does not expose the portal API.

## Manual Post-Deploy Verification

1. Open the deployed admin portal.
2. Confirm the browser console no longer reports the inline-script CSP violation for the portal entry page.
3. Open a moderation queue detail item.
4. Confirm the detail screen renders without React error `#310`.
5. Open a bug report that is `open`, `needs_info`, or `escalated`.
6. Confirm the `Resolve bug` control is visible without first moving the report to `in_progress`.
7. Resolve the report.
8. Return to the default bug-report list (`Active only`) and confirm the resolved item is no longer shown.
