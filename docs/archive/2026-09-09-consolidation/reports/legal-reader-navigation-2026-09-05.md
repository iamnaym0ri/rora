# Legal reader, contact page, and return navigation — September 5, 2026

## Implemented

- Privacy Policy and Terms of Service now use a shared, full-width desktop reader. A numbered section rail selects the body displayed on the right; previous/next buttons also move between sections. The active section is reflected in the URL fragment and survives reload. Reading panes and long rails scroll independently inside the desktop viewport.
- Below 1200 pixels, including the tested phone and tablet widths, the reader becomes one continuous document. Every section is rendered in order, separated by a rule and generous spacing. There is no nested reading-pane scroll or section rail. A Back button at the end avoids having to scroll to the top.
- Print layout includes every policy section, even when only one section is visible on desktop.
- A new `/contact` page provides the existing Rora support email and links to both policies. The footer’s Contact us link opens this page; its email link opens the user’s mail client.
- The shared header and footer retain Rora’s black surfaces, white typography, pink interaction accents, wordmark, and copyright.

## Returning to the source

The old policy Back links guessed a destination from a limited `from` query value, falling back to registration or the app. Footer links did not provide that source, and unmounting a signup page discarded fields held only in memory.

`InfoLink` now records the original router location, history index, scroll position, and triggering link. `InfoRouteHost` keeps the originating screen mounted but hidden and inert while an information page is open. This preserves the homepage’s selected view/carousel slide, form values, signup step, and the mounted settings screen. Passwords and birthdays are not copied into history, local storage, or session storage for this purpose.

Both the page’s Back action and browser Back return to the original location, including its query string. Section changes and switches between the information pages replace the reader’s current history entry, so Back still returns to the originating screen. Focus returns to the triggering link for preserved routed screens. Legacy `from` links and direct entry have local route fallbacks.

Signup consent links, auth footer links, settings policy links, and the legal-consent overlay all use this navigation. The returning-user birthday form remains mounted while a public information page is being read, retaining its entered date on return. Protected app screens are not mounted behind an outstanding birthday or legal-consent requirement.

## Policy content and acceptance

All 12 privacy sections and 14 terms sections are retained. An automated comparison of paragraphs and list items confirms no policy body changes beyond the already-existing birthday disclosure from the earlier signup work. Dates remain September 5, 2026 for privacy and March 12, 2026 for terms.

Acceptance status and the accepted timestamp remain available to signed-in users. Acceptance uses the existing `acceptLegalPolicies` action and API payload. Errors are shown in the reader; successful “Accept and Continue” returns to the originating screen. No backend or database changes were made for this task.

## Verification

- **22 legal/navigation browser tests passed.** They cover all desktop section selections, URL fragments and reload, full-document print output, phone/tablet scrolling, browser and page Back, original homepage view/slide, signup fields, OAuth birthday and consent, returning-user birthday gating, settings preservation, direct-link fallbacks, acceptance failures/success, mobile end-of-document Back, and contact-page responsiveness.
- **48 existing login/signup browser tests passed** after the routing change, including signup through automatic login, OAuth completion, returning-user birthdays, form validation, carousel behavior, and viewport fit.
- Axe WCAG A/AA checks pass for the tested desktop and phone policies and phone/tablet/desktop contact pages. Responsive document checks cover 320, 390, 834, and 1024 pixel widths; the desktop reader is checked at 1440 × 900.
- Targeted ESLint on the changed auth/router/legal components passed with no errors. SettingsPage retains its previously existing hook-dependency warning. `git diff --check` passed for the edited tracked files.
- Production build passed, including the command-panel contract checks and private-data-plane bundle assertion.
- The policy-body preservation comparison passed for both documents.

Visual evidence: [privacy desktop](assets/legal-reader-2026-09-05/privacy-desktop.png), [terms desktop](assets/legal-reader-2026-09-05/terms-desktop.png), [privacy tablet](assets/legal-reader-2026-09-05/privacy-tablet.png), [full terms on a phone](assets/legal-reader-2026-09-05/terms-phone.png), [phone reading view](assets/legal-reader-2026-09-05/terms-phone-top.png), [contact on a phone](assets/legal-reader-2026-09-05/contact-phone.png).

Logs: `/tmp/rora-legal-final-tests.log`, `/tmp/rora-legal-login-final.log`, `/tmp/rora-legal-signup-final.log`, `/tmp/rora-legal-final-build.log`. The combined auth run reported all 48 tests passing but subsequently exited with signal 143; separate login and signup batches were used for final verification.

## Limits and unchanged work

- Form preservation applies to normal navigation in the same tab. Reloading a page preserves the return URL and existing draft behavior; it does not preserve in-memory passwords or birthdays.
- The app has not been deployed. API calls in browser checks are mocked, including acceptance and signup.
- The existing settings hook-dependency lint warning and Vite large-chunk warning remain outside this change.
- Existing brand screenshots, parking documents, and previous auth/backend work are preserved. The older `.legal-doc-*` CSS remains because the Appeal page still uses it.
