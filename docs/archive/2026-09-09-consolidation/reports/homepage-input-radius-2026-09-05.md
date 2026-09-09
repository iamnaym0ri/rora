# Homepage input corner radius — 2026-09-05

## Implemented

Increased the homepage login input border radius from 10px to 16px using `.login-page .auth-entry-field input` in `rora-frontend/src/pages/auth/login-layout.css`. The email/username and password fields share the rounder corners across desktop, tablet, and phone. The same rule applies to the login verification-code field when displayed.

## Verification

A browser check against the local homepage passed and exited 0 at 1920×950, 834×1194, and 390×844. Both displayed inputs resolve to a 16px radius, including the focused password field. The password visibility control works, and none of these layouts has horizontal or vertical document overflow.

Evidence: [computed style and interaction results](assets/homepage-input-radius-2026-09-05/verification.json), [desktop screenshot](assets/homepage-input-radius-2026-09-05/homepage-1920.png), [tablet screenshot](assets/homepage-input-radius-2026-09-05/homepage-834.png), and [phone screenshot](assets/homepage-input-radius-2026-09-05/homepage-390.png).

## Status and scope

Complete; nothing deferred or partially implemented. This is a stylesheet change scoped to the login page. No authentication logic or backend contracts changed.
