# Contact page section layout

## Fixed

Contact us now uses the same `LegalDocument` reader as Terms and Privacy. Desktop users select one of five sections in the left navigation and read its content in the right pane, with Previous/Next controls. Phones and tablets receive the complete document, a collapsible contents menu, and the existing return navigation. Printing includes every section.

The previous centered card grid caused unreachable content. At 1440 × 900 with its scroll position at zero, the scroll area began at approximately y=204 while the first card began at y=-666. Centering an oversized grid pushed its beginning above the reachable scroll range. The card grid and its unused styles have been removed.

All 17 existing paragraph/list blocks are preserved, as are the email address, removal-request subject, policy links, and the `intimate-image-removal`, `privacy-requests`, and `copyright` section anchors. This is a presentation change; the reporting instructions and deadlines were not rewritten.

Source: [Contact.jsx](../../rora-frontend/src/pages/Contact.jsx), [shared reader stylesheet](../../rora-frontend/src/pages/legal/legal-document.css).

## Verification and audit mismatch

The earlier contact browser check tested horizontal overflow and accessibility, but did not detect content positioned above its scroll area. The existing check now exercises section selection by keyboard, top-of-section reachability, the end of every desktop section, narrow/short layouts, mobile contents and focus, direct removal links after reload, and print visibility.

The pending-deletion help test now selects the removal section through the new navigation before checking its content. The remaining origin/Back behavior is exercised by the existing contact, signup, and birthday tests.

Commands from `rora-frontend`:

```sh
npx playwright test tests/visual/legal-pages.spec.ts tests/visual/legal-completion.spec.ts -g 'contact|Contact us|full-width desktop|pending deletion'
npx eslint src/pages/Contact.jsx
npm run build
```

All seven selected browser tests passed, along with targeted lint, the production build, and whitespace checks. Contact was checked at 320 × 568, 834 × 1194, 1280 × 600, and 1440 × 900, with zero Axe violations. The bundle check examined 65 text assets with zero forbidden findings; the existing large-chunk warning remains.

The desktop reader and full mobile document screenshots were visually inspected. Saved evidence: [before](assets/contact-section-layout-2026-09-06/before.png), [desktop](assets/contact-section-layout-2026-09-06/desktop.png), [short desktop](assets/contact-section-layout-2026-09-06/short-desktop.png), [mobile](assets/contact-section-layout-2026-09-06/mobile.png), [browser results](assets/contact-section-layout-2026-09-06/browser.log), and [build output](assets/contact-section-layout-2026-09-06/build.log).

No backend changes or deferred implementation items are part of this layout fix. The previous legal completion packet remains a historical checkpoint; this report records the subsequent Contact presentation change.
