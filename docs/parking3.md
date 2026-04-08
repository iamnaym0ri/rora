You are implementing the FRONTEND / UX side of Rora’s desktop-first external share system.

The backend/public-contract pass is already complete.
You must build against the contracts that actually landed.
Do NOT invent backend semantics.
Do NOT widen scope into mobile-native sharing.
Do NOT redesign Rora’s style.

==================================================
0. SOURCE OF TRUTH
==================================================

Read and follow these first:

1. `agent_docs.doc_key = 'rora_share_backend_report'`
2. Existing Rora Main and Verse UI codebase
3. Existing validated Verse System V2 frontend patterns

If anything in older notes conflicts with the backend report, follow the backend report.

==================================================
1. WHAT YOU ARE BUILDING
==================================================

This is a desktop-first external share system for public Rora content.

Shareable object types in scope:
- Main post / tweet-like content
- Aesthetic Verse post
- Aesthetic board
- Rora Main profile page

Desktop-first share targets in scope:
- Copy Link
- Email
- Reddit
- X
- Discord-friendly share behavior
- existing internal "Send in Rora" should remain as a separate section

This pass must make the system feel polished and professional, like a real major-platform share flow, while still matching Rora’s existing style and architecture.

==================================================
2. BACKEND CONTRACTS YOU MUST CONSUME
==================================================

You must build against the backend report exactly.

### Canonical public route
Public share route:
- `/s/:type/:id/:slug?`

Types:
- `post`
- `verse-post`
- `board`
- `profile`

### Public landing payload API
Use:
- `GET /api/share/resolve/:type/:id`

This returns the public-safe payload for the landing page.

### Canonical URL builder
Use:
- `POST /api/share/canonical`

This is for in-app share button/link generation.
Do NOT rebuild canonical URLs manually from random window location state if the backend already gives you the right value.

### Auth redirect contract
The backend supports `next`-driven redirect flow.

Frontend responsibilities later in this brief:
- public share landing page should pass `next=<share-path>` into login / OAuth flows
- login page must respect `next`
- register-complete page must pass `next` through and honor the validated return value from backend

### Shareability truth
Only public/shareable objects should render working external share flows.
If the backend says an object is not shareable, frontend must fail gracefully.

### Unfurl architecture
The backend already handles:
- bot/crawler requests at `/s/...`
- OG/Twitter metadata
- human redirect to the SPA mirror route

Frontend does NOT need to solve unfurls.
Frontend needs to solve:
- the SPA route at `/s/:type/:id/:slug?`
- rendering the share landing page for humans

==================================================
3. PRODUCT / UX DOCTRINE
==================================================

The current "Share To Friend" modal is too internal, too narrow, and too weak for this feature.

The new share system should feel like:
- a serious external share surface
- easy to understand
- polished
- desktop-friendly
- aligned with the rest of polished Rora Main

It should not feel like:
- an internal-only forwarding popover
- a cheap utility modal
- a random generic share plugin
- a mobile-first social SDK hack

The system should clearly separate:

### A. Share outside Rora
- Copy Link
- Email
- Reddit
- X
- Discord-friendly action

### B. Share inside Rora
- Send in Rora / share to friend

Do not merge those into one messy undifferentiated list.

==================================================
4. STRICT STYLE / THEME RULES
==================================================

Do NOT change Rora’s style/theme.

Absolutely do NOT:
- add new bright accent colors not already justified by the surface
- add rainbow gradients
- add generic SaaS dashboard styling
- make the share flow look like a third-party widget
- use off-brand cards/buttons/fonts

Everything must match polished Rora Main.

Use the existing codebase as reference for:
- panel styling
- button hierarchy
- spacing rhythm
- blurred/dark shell language
- typography hierarchy
- subtle contrast and line weight

The share system should feel like it was always part of Rora.

==================================================
5. IMPLEMENTATION GOALS
==================================================

This pass must deliver all of the following:

A. redesigned share sheet
B. public landing pages in the SPA
C. guest-view but interaction-gated behavior
D. login + OAuth `next` handling on frontend
E. register-complete `next` handling
F. share entry points on all in-scope object types
G. professional desktop share actions
H. polished UX and route flow

==================================================
6. IMPLEMENTATION ORDER
==================================================

Work in this exact order.

--------------------------------------------------
F1 — BUILD THE NEW SHARE SHEET
--------------------------------------------------

Replace / upgrade the current share modal/popover behavior.

### Target behavior
The share sheet must be broader and more capable than the current “Share To Friend” modal.

Structure it into two clear sections:

#### Section 1 — Share outside Rora
Include:
- Copy Link
- Email
- Reddit
- X
- Discord-friendly action

#### Section 2 — Send in Rora
Retain internal user-to-user share behavior as a distinct secondary section.

### Object types that must expose share entry
Add the share entry point for:
- Main posts / tweets
- Aesthetic Verse posts
- Aesthetic boards
- Rora Main profile page

### Rules
- use backend canonical builder contract where appropriate
- do not fabricate URLs
- if object is not shareable, surface graceful disabled/error behavior
- keep the sheet polished and desktop-first
- do not let internal-share UI dominate the surface anymore

### Discord-friendly behavior
For desktop v1, do not pretend you have a deep Discord-native integration.
The practical flow should be link-first.
A good implementation is:
- Copy Link as the primary reliable action
- optionally a "Copy for Discord" or "Copy link" action styled/referenced appropriately
- do not build fragile fake deep integration

### Email / Reddit / X
Implement proper desktop share intent behavior for these.
Do it cleanly and consistently.

--------------------------------------------------
F2 — SPA PUBLIC SHARE ROUTE
--------------------------------------------------

Implement the SPA route:
- `/s/:type/:id/:slug?`

This is the human-facing route the backend already redirects to.

This route must:
- call `GET /api/share/resolve/:type/:id`
- render the correct public landing page
- work for logged-out users
- degrade gracefully on 403/404/not-shareable states

Do NOT create four entirely separate unconnected pages if a unified shell with per-type rendering is cleaner.
A shared “ShareLandingPage” with typed renderer branches is acceptable and preferred if it stays clean.

--------------------------------------------------
F3 — PUBLIC LANDING PAGE RENDERING
--------------------------------------------------

Build the logged-out / public landing experience for each object type.

### Shared UX truth
A visitor from outside Rora should be able to:
- view the shared object
- understand what it is
- understand who posted/shared it
- feel invited into Rora

But they should NOT be able to fully interact until logged in.

### Interaction gating
Logged-out users may:
- read/view the public object
- scroll and inspect the public presentation

Logged-out users may NOT:
- like
- reply
- save
- board-add
- follow where blocked
- perform deep app-native actions

If they attempt interaction:
- show a clean prompt to sign in / create account
- preserve `next` so they return to this exact shared object after auth

### Per-type rendering requirements

#### post
Render:
- creator identity
- public text/body
- media if present
- counts if backend payload includes them
- clean CTA to sign in for interaction

#### verse-post
Render:
- creator identity
- verse context label
- text/media
- content-family appropriate display if backend exposes enough
- clean CTA to sign in for interaction

#### board
Render:
- board title
- board description
- owner identity
- preview/collage images
- item count if present
- sign-in CTA

#### profile
Render:
- profile identity
- bio/tagline
- avatar / banner
- safe public counts if present
- maybe recent public content preview if returned
- CTA to sign in / join Rora

The landing pages should feel premium, not like a stripped raw JSON card.

--------------------------------------------------
F4 — LOGIN PAGE `next` HANDLING
--------------------------------------------------

The backend report explicitly says password login stayed SPA-owned.

You must implement frontend login handling so that:

- if user is on `/login?next=/s/...`
- and they successfully log in
- frontend navigates to that `next` path

Also:
- when the share landing page offers Google/Discord OAuth sign-in
- pass `next=<current share path>` through to the OAuth start URL exactly as the backend expects

Do not invent a new auth flow.
Use the backend contract exactly.

--------------------------------------------------
F5 — REGISTER COMPLETE `next` HANDLING
--------------------------------------------------

The backend report says:
- the OAuth new-signup flow forwards `next`
- `oauthCompleteProfile` accepts `next`
- it returns a validated `next` in the response

Frontend must now implement the missing half:

- RegisterComplete page reads `next` from query
- sends it in the `oauthCompleteProfile` request body
- on success, navigates to the returned validated `next`

This is required for the share feature to feel complete.
Do not leave signup users stranded on a generic post-auth page.

--------------------------------------------------
F6 — OBJECT-SPECIFIC SHARE ENTRY POINTS
--------------------------------------------------

Add or upgrade share buttons/entry points in all in-scope surfaces:

### Main posts / tweets
- share button opens the new share sheet

### Aesthetic Verse posts
- share button opens the new share sheet
- preserve current Verse styling and interaction conventions

### Boards
- add a proper external share entry point if missing
- use board canonical share contract

### Rora Main profile page
- add external share entry point
- it should feel natural in the profile shell, not bolted on
- do not disturb the rest of the profile page layout

Make sure the object passed into the share sheet carries:
- correct `type`
- canonical id
- slug or slug-safe label if needed
- enough context to request the canonical share URL cleanly

--------------------------------------------------
F7 — UX / COPY / FEEDBACK POLISH
--------------------------------------------------

Polish all user-facing feedback states.

Required:
- success feedback on copy link
- error feedback if share link resolution fails
- disabled/unavailable state if object is not publicly shareable
- clean loading state in public landing pages
- graceful 403 / 404 / non-shareable public page states
- clear sign-in CTA copy that explains "view is public, interaction requires account"

The result should feel professional and intentional.

--------------------------------------------------
F8 — REGRESSION / FLOW ALIGNMENT
--------------------------------------------------

Do a final sanity pass so this new share feature does not regress:
- existing internal “Send in Rora” share
- main post UI
- aesthetic post UI
- board surfaces
- profile page layout
- login flow
- OAuth flow
- register-complete flow

Do not break current polished Rora Main just to cram the share feature in.

==================================================
7. IMPLEMENTATION RULES
==================================================

- Do not invent backend contracts.
- Do not build mobile-native sharing.
- Do not flatten external and internal sharing into one messy interaction.
- Do not restyle Rora.
- Do not use fake URLs when backend provides canonical ones.
- Do not leave the public landing page looking raw or unfinished.
- Do not break existing login / OAuth / register-complete flows.
- Prefer one strong shared landing architecture with typed renderers over many scattered one-off pages.

==================================================
8. VERIFICATION
==================================================

After implementation, verify at minimum:

1. Main post share entry opens the new share sheet
2. Aesthetic verse post share entry opens the new share sheet
3. Board share entry opens the new share sheet
4. Profile page share entry opens the new share sheet
5. Copy Link uses the canonical backend-generated URL
6. `/s/:type/:id/:slug?` route renders a public landing page in the SPA
7. Logged-out users can view but not deeply interact
8. Login page honors `next`
9. OAuth start URLs preserve `next`
10. RegisterComplete honors returned validated `next`
11. Public 403/404/shareability failures render cleanly
12. Build passes

If any backend contract is missing in practice despite the report, document it precisely rather than faking around it.

==================================================
9. REPORTING
==================================================

Write a report to `agent_docs`:

```js
await supabase
  .from('agent_docs')
  .upsert({
    doc_type: 'report',
    doc_key: 'rora_share_frontend_report',
    content: reportContent,
    updated_at: new Date().toISOString()
  }, { onConflict: 'doc_key' });