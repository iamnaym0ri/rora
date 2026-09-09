# Returning-account birthday and legal update UI

Date: 2026-09-09

Scope: the returning-account birthday prompt and Terms/Privacy acceptance modal on desktop, tablet, and phone. Local UI implementation and verification are complete; pushing and deployment remain with the owner.

## Implemented

- `rora-frontend/src/components/LegalConsentOverlay.jsx` now renders the same `Galaxy` component and default configuration used by the homepage and signup screens behind its black card.
- `rora-frontend/src/App.css` gives the modal an explicit background/content stacking order and increases its maximum width from 520px to 600px.
- The four document/contact links occupy one row. Phones show compact Terms/Privacy labels; all links retain descriptive accessible names and their existing destinations.
- Accept and Continue / Log out share one row. Links and action buttons have a minimum height of 44px, without wrapping or horizontal scrolling at the checked viewport sizes.
- The agreement/acknowledgment checkbox is grouped immediately above the action row at the bottom of the card. Loading and error messages appear before that group, including logout failures.
- The modal still locks document scrolling. Its card can scroll internally on short landscape screens or when extra messages increase its height. Removing the document-wide touch-action prohibition allows native scrolling inside that card while the shared Galaxy touch handlers remain active.

## Existing birthday behavior verified

`BirthdayCompletion.jsx` already uses `SignupLayout.jsx`, which renders the homepage Galaxy background. No birthday component, validation, API, or age-handling changes were needed. Browser checks confirmed the background fills the viewport on all tested sizes, including after reading the Privacy Policy and returning with the selected birthday preserved.

The transition from birthday completion to required legal acceptance was exercised with synthetic responses. The legal gate displays Galaxy after the birthday screen unmounts.

## Verification

Local Chromium checks used mocked account/API responses; no production accounts, birthday records, or acceptance records were changed.

| Viewport | Birthday and legal Galaxy | Link/action rows fit | Modal fits; no page overflow | Policy return navigation |
| --- | --- | --- | --- | --- |
| 320 × 568 | Passed | Passed | Passed | Passed |
| 390 × 844 | Passed | Passed | Passed | Passed |
| 834 × 1194 | Passed | Passed | Passed | Passed |
| 1024 × 768 | Passed | Passed | Passed | Passed |
| 1440 × 900 | Passed | Passed | Passed | Passed |

Additional checks:

- Each of Terms, Privacy, History, and Contact returns to the acceptance prompt through Back, with a visible Galaxy canvas.
- Acceptance stays disabled until the checkbox is checked; clicking it sends the existing acceptance request. Simulated acceptance and logout failures keep feedback above the bottom confirmation/action group.
- Emulated touch dragging updates the legal Galaxy shader's mouse coordinates and active-interaction uniform.
- At 844 × 390, the constrained card scrolls to its action buttons while the background stays in place.
- Reduced-motion rendering retains the starfield; screenshots were visually reviewed at phone and desktop sizes.
- No uncaught browser errors occurred in the completed viewport checks.
- Focused ESLint check for `LegalConsentOverlay.jsx`: passed.
- `assertLegalArtifactIntegrity()`: passed without changing source bindings or legal document identities.
- `npm run build`: passed, including the required Command Panel prebuild checks and private-data-plane bundle assertion (66 text assets, zero forbidden findings). Vite reported its large-chunk advisory.

## Boundaries

No partially implemented or deferred items remain within this UI request. Birthday rendering was already present in the current checkout; the missing Galaxy layer was in the legal acceptance overlay. Legal wording, policy versions, consent payloads, and backend enforcement remain unchanged.

Device verification used browser emulation rather than physical phones/tablets. The shared Galaxy component retains its existing static-star fallback when WebGL is unavailable and its reduced-motion behavior. This report does not claim a production deployment or a new legal-policy audit.
