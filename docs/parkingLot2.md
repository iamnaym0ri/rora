Build a polished, mobile-first standalone landing page for the Rora waitlist.

Context:
- This page is NOT inside the main Rora app experience.
- It is a public marketing/waitlist page linked from Instagram.
- It will live on a custom subdomain such as `join.rorasocial.com`.
- The backend endpoint already exists at `POST https://api.rorasocial.com/waitlist`.
- This page should feel premium, branded, futuristic, and emotionally clean.
- The goal is simple: collect emails for early access.
- Primary audience is mobile users coming from Instagram, so mobile UX is the top priority.
- The page should still look excellent on tablets, laptops, ultrawide desktops, and weird aspect ratios.

Technical goal:
Create a production-ready responsive landing page with:
- one hero area
- one waitlist form
- one small supporting text section
- inline success/error handling
- a thank-you success state after submit

Design direction:
- Rora aesthetic: sleek, dark, elegant, futuristic, emotionally warm, high-end social/creative platform energy
- Avoid generic startup SaaS visuals
- Avoid clutter
- No huge walls of text
- The page should feel cinematic but lightweight
- Use subtle glow, gradients, depth, blur, and restrained motion
- No cheesy stock illustrations
- No heavy 3D requirement unless extremely light and performance-safe
- The page should look beautiful even on a 390px-wide phone

Visual structure:
1. Full-screen or near-full-screen hero section
2. Brand/title area
3. Short subheading that explains the waitlist
4. Waitlist form card
5. Tiny privacy/reassurance line under the form
6. Optional subtle background treatment or animated gradient/orbs
7. On success, swap the form for a polished thank-you state

Content copy:
Use this exact core messaging unless slight improvement is needed for flow:

Headline:
Rora is coming.

Subheadline:
A new kind of social platform built around identity, discovery, and worlds that actually feel alive.

Support line above or below form:
Join the waitlist for early access.

Form fields:
- email (required)
- name (optional)
- instagram_handle (optional)
- reason (optional)

Field labels should be clean and elegant.
Email should be the visual priority.
Optional fields should not overpower the main conversion goal.

Button text:
Join the waitlist

Success state copy:
You’re on the list.
We’ll reach out when early access opens.

Optional secondary line in success state:
Follow the journey on Instagram.

Behavior requirements:
- Submit to `POST https://api.rorasocial.com/waitlist`
- JSON body:
  {
    "email": string,
    "name": string,
    "instagram_handle": string,
    "reason": string
  }
- Trim all fields before submit
- If instagram handle starts with `@`, keep user input visually but send trimmed normalized value without leading `@`
- Handle these response cases:
  - `201 { success: true }` → show success state
  - `200 { already_registered: true }` → also show success state, do not shame user
  - `400 { error: ... }` → show friendly inline validation/error message
  - network/server failure → show calm retry message
- Disable submit button while loading
- Prevent double-submit spam
- Form must be keyboard accessible
- Proper input types and autocomplete:
  - email → `type="email"` and `autocomplete="email"`
  - name → `autocomplete="name"`
- Support Enter key submission
- Preserve values if submission fails
- Clear values only on success

Mobile-first UX requirements:
- Optimize first for widths 320px to 430px
- No horizontal scrolling at any breakpoint
- Respect iOS safe areas
- Inputs and button must feel comfortable on touch devices
- Use generous spacing, large tap targets, strong readability
- Form should fit naturally on screen without awkward squeezing
- Typography must scale smoothly with `clamp(...)`
- Card width should be fluid, not fixed
- Button should feel premium on mobile, not tiny
- Ensure virtual keyboard interaction does not break layout
- Avoid viewport height bugs on mobile; use modern viewport units safely

Responsive requirements:
- Must look excellent on:
  - small phones
  - large phones
  - tablets portrait
  - tablets landscape
  - laptops
  - large desktop monitors
  - ultrawide screens
- On larger screens, keep content centered with elegant max-widths
- Avoid stretched ugly empty layouts
- The composition should remain visually intentional at every breakpoint

Accessibility requirements:
- Sufficient text/background contrast
- Visible focus states
- Labels tied to inputs
- ARIA-friendly status messaging for success/error/loading
- Respect `prefers-reduced-motion`
- Do not rely on color alone for meaning

Performance requirements:
- Lightweight page
- No oversized assets
- No unnecessary libraries
- Smooth rendering on mid-range phones
- Animations must be subtle and cheap
- Avoid layout thrashing
- Avoid anything that makes mobile feel laggy

Implementation requirements:
- Use the project’s existing frontend stack if one already exists
- If no existing page structure exists, create this as a clean standalone page/component
- Use maintainable component structure
- Keep styles clean and production-ready
- Make the page easy to retheme later
- Extract constants for API URL and copy where sensible
- Do not overengineer with global state or complex abstractions

What to deliver:
1. The landing page implementation
2. Any supporting component/style files
3. Submission logic wired to the API
4. A clear thank-you success state
5. Responsive styling for all major breakpoints
6. Notes on where to mount/deploy the page
7. Any CORS/frontend env assumptions noted clearly

Important:
This page should feel branded and memorable, not like a generic form.
The emotional tone should make a user from Instagram feel:
“this is real, this is polished, and I want in.”

Do not produce a generic SaaS landing page. Prioritize mobile elegance, emotional atmosphere, and conversion clarity over feature explanation.