# Aesthetic desktop activity fixes — 11 Nov 2026

## Scope

Fixed profile pictures and notification navigation in the Aesthetic Verse desktop Activity Inbox. The existing visual language, API contracts, phone/tablet components, backend and native shells are retained. No deployment, production configuration change, commit or push was made. Earlier workspace changes remain intact.

## Fixed

### Profile pictures

- Actor snapshots now accept direct and nested profile picture fields, including projected URL objects and relative media paths. Empty rollup arrays fall back to the individual actor.
- Missing or broken pictures recover through the existing authorized `GET /verses/users/subacc/:id` endpoint, scoped to the current verse. Reads are deduplicated per actor for the open overlay and limited to four concurrent requests.
- If recovery cannot provide a usable picture, the row displays a named initial fallback instead of a broken image or empty circle.
- Grouped pictures are no longer clipped inside the outer circular frame. Avatars retain their size; notification icons sit in a small badge within their row instead of overlapping the next row. Rows retain their natural height when the inbox scrolls.

### Notification destinations

The desktop resolver normalizes legacy type names, preserves identifiers as strings and resolves explicit payload targets before relevant object identifiers. It does not execute arbitrary action intents from notification payloads.

| Notification | Destination |
| --- | --- |
| `like_post`, legacy `like` | Referenced post, statistics view |
| `comment_post`, legacy `comment`, supported reply/mention variants | Referenced post, comments panel |
| `board_save`, legacy save aliases, with a post target | Referenced post, saves panel |
| Board-only activity | Authorized board in its owner's expanded profile; unavailable boards leave a visible error |
| `follow`, legacy `follow_user`, `follow_request`, `follow_request_result` | Referenced user's profile |
| `dm_message` | Exact conversation thread |
| Supported embedded room/profile/tracker navigation | Existing canonical destination in the current verse |
| Missing or unsupported target | Remains in the inbox with an explanatory status; no fabricated destination |

Browser testing exposed a navigation race: dispatching `CLOSE_OVERLAY` immediately before a destination persisted the previous route, whose state synchronization could overwrite the newly opened destination. The desktop inbox now dispatches only the destination intent, which already closes or replaces the overlay.

Selecting a row marks that notification read on a best-effort basis once a destination is available. Accept/Deny and selection controls no longer bubble Enter/Space into row navigation. Pending board navigation is cancelled when the inbox closes or its scope changes.

## Boundaries and limitations

- New presentation and helpers: `src/desktop/aesthetic/AestheticActivity.jsx`, `ActivityAvatar.jsx`, `activityModel.js`.
- Registration and scoped presentation changes: `src/desktop/aesthetic/AestheticBlock.jsx`, `aesthetic-desktop.css`.
- The only shared entry change in this pass is the activity-overlay rendering seam in `src/Verse.jsx`. It requires both compile-time exclusions and the existing `desktopAesthetic` runtime gate. Phone/tablet routes retain the original overlay.
- Shared `activityBlock.jsx`, `verseNav.jsx`, post viewers, all backend source and freeze references were not modified.
- Comments navigate to the target post's comments panel. This does not introduce scrolling to an individual comment ID; the current viewer has no such interface.
- Published post IDs are numeric strings. UUID seed assets retain their canonical viewer restrictions, including unavailable comment/save interaction. The resolver preserves opaque identifiers without changing those restrictions.
- Valid existing avatar snapshots are retained; current profile data is fetched when the picture is missing or fails. This is not continuous synchronization of every historical avatar snapshot.
- Tests use local API fixtures with external traffic blocked. They verify rendering, request coordinates and navigation, without changing hosted accounts. Live account-specific permissions and deleted content remain governed by the existing endpoints and destination screens.

## Verification

- Model tests: **17 passed**, covering legacy/current types, target precedence, identifier preservation, invalid destinations, verse scope and avatar formats.
- Activity browser suite: **6 passed**, exercising picture recovery/deduplication, fallback and grouped layout, actual post/comments/saves destinations, four follow types, exact DM thread, authorized board, missing targets and nested keyboard controls.
- Boundary regression suite: **8 passed**. Includes CSS scoping, desktop-to-phone resizing, a phone requesting a wide desktop site, touch-tablet isolation and exact phone screenshot comparisons.
- iPhone and Android portrait/landscape PNGs match existing references exactly. References were copied from prior evidence, never re-recorded.
- Existing composer/activity keyboard return-focus test: **1 passed**.
- Targeted ESLint: **PASS**, no warnings or errors.
- Local Vite Aesthetic route: **HTTP 200** on port 5173.
- Final desktop stylesheet scope check: **PASS**, every rule retains the desktop Aesthetic prefix.
- `phone:freeze-check`: **PASS** against release 2.2.13. App: 152 byte-identical files (`cacdad7a943aa6d5`); web-phone: 192 byte-identical files (`ee650808577419f7`). Native shells and locked dependencies unchanged.
- `phone:freeze-gate`: **PASS**, exit 0. The legal-document generation step emitted its documented transient Vite dependency-scan restart warnings; the final browser gate completed successfully.
- `git diff --check`: **PASS**.

## Evidence

`/home/iamnaym0ri/rora-maintenance/2026-11-11-aesthetic-activity/`

- `before/`: pre-change copies of the three existing product files changed in this pass.
- `avatars.png`: browser screenshot of direct, nested, recovered, fallback and grouped pictures.
- `model-tests.log`, `browser-tests.log`, `isolation-tests.log`, `focus-tests.log`, `lint.log`: verification results.
- Phone `*-before.png` and `*-after.png`: existing references and unchanged captures.
- `freeze-check.log`, `freeze-gate.log`: final frozen-build and runtime gate checks.

Preview: `http://100.70.158.44:5173/verse/aesthetics/feed`.
