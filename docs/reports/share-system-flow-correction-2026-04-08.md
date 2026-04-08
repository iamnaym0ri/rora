# Share System Flow Correction — 2026-04-08

## Scope

Targeted implementation pass for the share-entry behavior described in `docs/parking3.md`.

This pass was intentionally limited to:

- shared Rora Main content links
- shared Aesthetic Verse post links
- shared Rora profile links
- validation of existing external unfurl metadata behavior

It did **not** redesign the broader share architecture or change shareability rules.

---

## Fixed

### 1. Shared content links now auth-gate first

Current public content landing behavior was removed for:

- `post`
- `verse-post`

New behavior:

- unauthenticated visitor: share route resolves, then immediately redirects to `/login` with a `next` target that points to the real in-app destination
- authenticated visitor: share route resolves, then immediately deep-links into the actual in-app content destination

Implementation:

- `rora-frontend/src/pages/ShareLandingPage.jsx`

Details:

- main posts resolve to `/profile/:username?post=:id`
- verse posts resolve to `/verse/:verseType/feed?focusPostId=:id`
- `next` is now derived from the resolved in-app target instead of the public `/s/...` share URL
- OAuth pending intent now also stores the resolved in-app target instead of the share landing path

Result:

- shared content is no longer publicly viewable before auth
- post-auth continuation lands on the actual content destination instead of bouncing users back to the public share page

### 2. Shared profile links now render as a profile-like Rora surface

New unauthenticated profile-share behavior:

- profile is viewable
- page is scrollable
- public content feed is visible
- page visually follows the real Rora profile structure instead of the old public card microsite

Implementation:

- `rora-frontend/src/pages/ShareLandingPage.jsx`
- `rora-frontend/src/main/main.css`

Profile-share page now includes:

- top-left Rora profile brand island
- top-right auth island with `Sign Up` and `Log In`
- profile header with avatar, display name, username, bio
- profile counts row
- profile-style activity strip
- tabs area with `content` active and `Saved` locked
- public Main content feed rendered in a profile-style timeline

### 3. Profile share interactions are now auth-locked

The public profile share page allows viewing but blocks actual interaction.

Locked interactions now trigger an auth prompt:

- follow
- message
- saved tab
- clicking content cards
- clicking tweet/media actions inside the feed

Implementation:

- `rora-frontend/src/pages/ShareLandingPage.jsx`
- `rora-frontend/src/main/main.css`

### 4. Profile share payload now includes the public data the new page needs

Added share payload support for:

- `backgroundImage`
- public count set:
  - `contentCount`
  - `friendCount`
  - `joinedVerseCount`
  - `subaccountCount`
- public Main content slice for the profile feed

Implementation:

- `backend-logic/shareArch/shareModel.js`
- `backend-logic/shareArch/shareService.js`

### 5. Profile-share public content is now privacy-safe

Public content/count queries were tightened so the public share view only uses public Main content rows.

Implementation:

- `backend-logic/shareArch/shareModel.js`

Behavior:

- public content query filters to Main content only
- public content query excludes verse posts
- public content query only includes `visibility = public` rows, while tolerating legacy null visibility rows

---

## Partially Fixed

### 1. External preview/unfurl behavior was validated in code, not reworked

No frontend changes were made for preview unfurling because the existing backend share metadata pipeline already emits:

- `og:title`
- `og:description`
- `og:image`
- `twitter:card`
- `twitter:title`
- `twitter:description`
- `twitter:image`

Relevant backend files:

- `backend-logic/shareArch/shareController.js`
- `backend-logic/shareArch/shareMetaHtml.js`

What was validated:

- bot/crawler traffic still receives metadata HTML
- human traffic still redirects into the SPA share route
- content payloads still provide preview images where available

What was **not** done in this pass:

- live external-platform validation against Discord, X, or other preview caches

So this requirement is only partially closed: the metadata path is preserved and validated in code, but no live external unfurl test was performed during this pass.

---

## Deferred

### 1. Board share flow remains on the public board landing path

`board` shares were intentionally left on the existing public share-view path.

Reason:

- `docs/parking3.md` explicitly scoped the content-share change to:
  - Rora Main content
  - Aesthetic Verse posts
- the image references and behavior requirements only covered:
  - main post share
  - verse post share
  - profile share

What remains unchanged for boards:

- public board preview page
- copy/open utility row
- board interaction auth prompt behavior

This was kept unchanged to avoid broadening scope beyond the brief.

---

## Audit Mismatch / Notable Decisions

### 1. Public profile shares do not mount the real authenticated profile APIs

The new public profile view is **profile-like**, not the actual authenticated profile route.

Reason:

- the real profile APIs are auth-protected
- the brief required unauthenticated viewing for shared profile links

Chosen approach:

- keep the public `/s/profile/...` route
- reshape it to behave and look like the profile page
- drive it from the public share payload instead of protected profile endpoints

This matches the product requirement without weakening existing auth boundaries.

### 2. Profile activity middle strip is representative, not live

The public profile share page includes a profile-style activity section so the structure matches the real profile page more closely.

However:

- it does not fetch live private/profile activity feeds
- it communicates public-view limitations instead

This was deliberate to preserve auth/privacy boundaries.

---

## Files Changed

### Frontend

- `rora-frontend/src/pages/ShareLandingPage.jsx`
- `rora-frontend/src/main/main.css`

### Backend

- `backend-logic/shareArch/shareModel.js`
- `backend-logic/shareArch/shareService.js`

---

## Verification

Executed:

- `node --check backend-logic/shareArch/shareModel.js`
- `node --check backend-logic/shareArch/shareService.js`
- `npm run build` in `rora-frontend`

Results:

- both backend share files passed syntax check
- frontend production build passed successfully
- existing Vite chunk-size warning remains, but no new build errors were introduced

---

## Outcome Summary

### Fixed

- content shares now auth-gate before viewing
- content shares now preserve exact post-auth deep-link targets
- profile shares now render as a real profile-like public view
- profile-share interactions are auth-locked behind a modal
- profile share payload now contains the public data needed for that experience

### Partially Fixed

- external rich preview/unfurl behavior was validated in code, but not live-tested against third-party preview platforms

### Deferred

- board share behavior was intentionally left unchanged because it was outside the explicit scope of `parking3.md`
