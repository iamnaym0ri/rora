# Mobile legal navigation, footer rows, and touch galaxy — September 6, 2026

Status: complete.

## Legal reader

On screens below 1200px, `InfoPageFrame.jsx` now keeps the header outside a dedicated scrolling body. Back, the centered Rora logo, and the Terms/Privacy/History/Contact links stay visible throughout the document. Header links occupy one row. The logo box increases to 180×52px on phones and 200×58px on tablets and is centered independently of the Back button.

The body contains the title, continuous document, and bottom footer. Sections remain together on phone/tablet; the footer follows the document rather than overlapping it. Desktop still uses the section rail and reading pane. Print retains the full document.

`LegalContentsDropdown.jsx` replaces the expanding Contents disclosure with a black popup positioned over the document. Opening it does not move the page. The menu fits available viewport space, can open upward when appropriate, and scrolls vertically for long section lists. It supports section selection, outside dismissal, Escape, arrow keys, Home/End, and focus transfer to the selected heading. Selecting a section already represented in the URL still scrolls to it.

## Footer and actions

In `login-layout.css`, authentication footer links and copyright share one nonwrapping row. Phone text size and horizontal padding adapt to fit the available width, and authentication action labels do not wrap. At 320px, the signup footer measured 285px wide with 8px text, without clipping or horizontal scrolling.

## Touch interaction

`Galaxy.jsx` uses the same normalized interaction coordinates for mouse movement and single-finger dragging. Passive touch listeners keep tracking during native panning, when browsers may stop sending pointer moves. Releasing/cancelling touch clears the interaction; multiple simultaneous touches do not drive the stars. Listeners are cleaned up on unmount, and reduced-motion mode retains its static behavior. The implementation does not cancel normal touch gestures or intercept form input.

## Verification

- Legal reader checks passed at 320, 390, 834, and 1024px for both policies: fixed header bounds during scrolling, centered/enlarged logo, one-row links, popup positioning without layout movement, keyboard selection/focus, document/footer order, no global page overflow, and accessibility checks.
- Desktop section-reader and print checks passed. Navigation checks preserved homepage state, signup fields, OAuth birthday/consent values, and returning-user birthday gating. Contact remained accessible and fit the tested sizes.
- Both standalone proposed-policy reader checks passed with the new dropdown, including mobile selection, print, and no acceptance/API activity.
- A real Chromium touch sequence changed the galaxy shader's interaction coordinates and strength, settled after release, and left input tapping/typing usable. Reduced-motion touch stayed inactive. The existing carousel swipe check passed.
- Footer/action checks passed for login and signup at 320, 390, 600, and 834px, verifying one visual text row, no clipped labels, and no horizontal/global overflow.
- Targeted ESLint and whitespace checks passed. Visual review caught and resolved a body flex-shrink issue that initially placed the document footer too early; final checks verify it follows the document.

Screenshots: [phone header](assets/mobile-legal-touch-2026-09-06/phone-header.png), [tablet dropdown](assets/mobile-legal-touch-2026-09-06/tablet-dropdown.png), [phone footer](assets/mobile-legal-touch-2026-09-06/phone-footer.png).

No partial or deferred work. No audit mismatch. Legal content, backend contracts, and account policies were unchanged. Browser verification used Chromium touch emulation; physical-device testing was not performed.
