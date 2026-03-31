# Admin Portal Remote Media CSP Fix

Date: 2026-03-28

## Summary

This pass fixes the admin portal case where seed-asset detail rows showed a valid remote image URL in the DOM but the image itself did not render.

The root cause was server-side CSP, not the React media component.

## Root Cause

The backend applies Helmet globally in `backend-logic/server.js`.

Before this change, the app relied on Helmet's default Content Security Policy. That default policy is restrictive for remote media:

- remote images are not broadly allowed
- remote video/media falls back to the default source restrictions unless explicitly opened up

The portal detail screen renders seed-asset media directly from remote source URLs such as:

- `https://images.pexels.com/...`

So the browser could see the `src` attribute, but CSP still blocked the fetch/render.

That is why the DOM looked correct while the preview area stayed blank.

## Fixed

Changed:

- `backend-logic/server.js`

What changed:

- replaced the bare `helmet({ hsts: false })` call with an explicit CSP config
- kept Helmet enabled
- kept HSTS behavior unchanged
- allowed remote media loading through:
  - `img-src 'self' data: blob: https:`
  - `media-src 'self' data: blob: https:`

This is the smallest surgical fix that allows the privileged portal to render externally hosted moderation media without adding a backend image proxy.

## Partially Fixed

This pass fixes CSP-based blocking for remote portal media.

It does not fix unrelated cases where the upstream image URL itself is dead, rate-limited, or hotlink-blocked by the source host.

If a specific image still fails after deploy, the next thing to check is the browser network tab for:

- `403`
- `404`
- source-host hotlink behavior

## Deferred

No backend media proxy was added in this pass.

That was intentional. A proxy would be a broader design and security change, while the current issue was caused by CSP policy and could be solved more directly.

## Audit Mismatch

No audit or moderation-state logic changed in this pass.

The issue was purely browser delivery policy for portal-rendered media.

## Files Changed

- `backend-logic/server.js`

## Verification

Ran:

- `npm --prefix backend-logic run check:syntax`

Result:

- passed

## Manual Verification

After deploy:

1. Open the admin portal.
2. Open a seed-asset detail item with an external image URL.
3. Confirm the image now renders in the inline preview grid.
4. Confirm the lightbox preview also renders.
5. If the old blank state persists, hard-refresh the page once and retest.
6. If a specific image still fails, inspect the browser network tab to see whether the source host itself is returning `403` or `404`.
