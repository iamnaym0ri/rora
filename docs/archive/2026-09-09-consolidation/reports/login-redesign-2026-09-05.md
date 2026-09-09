# Login and public homepage redesign — 2026-09-05

The subsequent [signup and birthday report](signup-birthday-redesign-2026-09-05.md) records the final responsive refinements and supersedes this initial layout description.

## Result

Implemented the requested login redesign on both `/` and `/login`. Desktop uses equal screen halves: the existing Rora logo and login form are centered together on the left; product copy and five desktop screenshots sit on the right. The whole page has the supplied React Bits Galaxy background adapted to Rora's pink/purple star gradient on black. A thin black footer pill provides Terms of Service, Privacy Policy, and Contact us links.

Production-build previews: [desktop](assets/login-redesign-2026-09-05/desktop.png) and [mobile](assets/login-redesign-2026-09-05/mobile.png).

## Implemented

- `rora-frontend/src/pages/auth/LoginLayout.jsx` and `login-layout.css` provide the split layout, logo treatment, and footer. Below 801px, the form, product introduction, carousel, and footer stack in that order. Short desktop screens receive tighter spacing. Footer links turn white on hover and have visible keyboard focus.
- `LoginShowcase.jsx` introduces Rora with “Discover or create a Verse for your niche.” Supporting copy explains that Verses bring people together to share interests and create their own communities.
- The five previews show Verses, Feed, Messages, Overview, and Profile. They crossfade every six seconds and loop indefinitely. Hover or keyboard focus temporarily pauses rotation. Arrows, section dots, arrow keys, Home/End, and horizontal swipes allow manual selection, which pauses rotation until Resume is selected. Vertical touch scrolling remains available.
- `Galaxy.jsx` adapts the shader supplied in `docs/parking2.md`, using `ogl@1.0.11`. Star colors interpolate between `#d41988` and `#663b78`, with softened highlights, glow intensity 0.16, slow rotation, and gentle pointer repulsion. Pointer listening does not intercept controls.
- GPU rendering is capped at 30 frames per second and a 1600px maximum canvas dimension. Hidden tabs stop rendering and carousel rotation. Reduced-motion preferences produce a static star field and manually controlled previews. Missing WebGL or context loss leaves a static CSS star field and a usable form. Cleanup releases observers, listeners, frame callbacks, geometry, and the WebGL context.
- The existing public `/terms` and `/privacy` routes are linked directly. Contact us uses `mailto:[operator personal address, redacted — unredacted copy kept privately]`, the address already present in both policy documents. Footer links are defined in one list for future additions.

## Existing behavior preserved

`Login.jsx` only changes its layout import and enclosing component. Password login, Google and Discord actions, signup availability handling, OAuth notices, two-factor authentication, error handling, and redirect behavior retain their existing code and request contracts. Registration, password recovery, and policy pages keep their existing shared `AuthShell`.

No backend code or live data was changed. The user's existing edits to `docs/parking.md`, `docs/parking2.md`, and untracked product-context reports were left intact.

## Image and component provenance

The Feed, Overview, Verses, and Profile screenshots are copies of the corresponding desktop assets in `docs/brand images/`, served from `rora-frontend/public/images/login/`. The Messages screenshot was captured from the actual `/main/messages` UI at 1440 × 1000 using the repository's `mockAuthenticatedApi` helper with `useDefaultTabletMessages: true` and its sample conversation. The Messages content is demo data; the screenshot did not read private messages.

The supplied Galaxy shader is adapted from [React Bits](https://github.com/DavidHDev/react-bits). Its [license](https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md) is retained at `rora-frontend/public/licenses/react-bits.txt` and referenced in the component. Rendering uses [OGL](https://github.com/oframe/ogl).

## Verification

| Check | Result |
| --- | --- |
| Targeted ESLint on Login and all new JavaScript/JSX files | Passed |
| `npm run build` | Passed, including required prebuild contract checks and postbuild private-data-plane assertion |
| `npx playwright test tests/visual/login-landing.spec.ts` | 11 passed |
| `npx playwright test tests/visual/auth.spec.ts --grep 'login-' --update-snapshots` | Seven desktop captures passed; new Linux baselines recorded |
| WCAG A/AA scan using axe | No violations reported on the login page |
| Production preview | Desktop and mobile screenshots captured and visually inspected |
| `git diff --check -- rora-frontend` from repository root | Passed |

The browser suite covers 1920×1080, 1366×768, 834×1194, 390×844, and 320×568 layouts; centered desktop form geometry; footer clearance; all image loads; autoplay, wraparound, pause and resume; keyboard and swipe controls; reduced motion; unavailable WebGL and context loss; public policy navigation; and an intercepted password-login request with the unchanged payload and displayed error. Desktop snapshot capture additionally covers widths through 3840px.

An initial 1366×768 check found vertical overflow; tighter spacing and a height-dependent preview width corrected it. The touch test initially needed a complete synthetic Touch object; the corrected test now exercises horizontal selection and preservation of vertical scrolling.

## Limits and deferred items

- Deployment was not part of this local implementation. Production OAuth provider round trips were not exercised; the UI uses the existing provider actions.
- This change implements the visible branding, app description, and policy-link requirements shown in the request. Domain ownership and OAuth consent-screen URL configuration were not inspected or changed.
- Linux screenshots reflect the new design. Existing Windows login baselines still show the previous design and should be regenerated on a Windows runner before comparing that platform's screenshots.
- Vite continues to report large bundle chunks. The build and private-data-plane check still pass; unrelated bundle restructuring was outside this change.

All requested page features are implemented. No page feature is partially implemented or deferred.
