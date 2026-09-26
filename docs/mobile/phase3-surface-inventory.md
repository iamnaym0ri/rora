# Phase 3 surface inventory — the phone app, destination by destination

Track B, construction Phase 3 (Fable). This is the guide the implementation followed; the
completion column is a truthful state, not a target. "Local browser" means a Playwright viewport
against mocked APIs or the isolated staging stack; nothing below is native-device evidence.

Conventions used everywhere:

- **Entry** is how a phone reaches the surface: the five-destination dock (Feed, Messages, Verse
  Hub, Overview, Profile), the fixed top bar (search, inbox, menu), or a route.
- **Return** is what one back press does. Phase 3's rule: the most recently opened registered
  layer closes first (`platform/backStack.js`); then the topmost `aria-modal` dialog is sent
  Escape; only with nothing open does back mean one step of router history. Web history is
  untouched.
- **Overlays** name the primitive: `MobileBottomSheet` / `MobileActionSheet` / `MobileDrawer`
  (`main/mobile/MobileOverlayPrimitives.jsx`, now with focus-in, Tab containment, inert page,
  focus restore), or a bespoke dialog that registers through `useDismissLayer`.
- **Account / error states** are what the surface shows when the server refuses, is unreachable,
  or has nothing.

## Account gates and app entry

| Surface | Entry | Primary action | Return | Overlays | Account / error states | Phase 3 state |
| --- | --- | --- | --- | --- | --- | --- |
| Launch / session restore | Cold start, `/app` | Resolve the account, then the front door (hub or own profile) | — | — | `resolving` → loading; `backend_unavailable` cold → **offline screen with retry**, never the login page; warm → the screen stays and an inline retry strip appears (`ConnectivityBanner`); `anonymous` / `account_missing` → sign-in with `next` | **Implemented** (`pages/Components/protect.jsx` from `contracts/accountGate.js`). Local browser: offline cold start, retry recovers |
| Login | `/login`, or any redirect | Password login; Google / Discord / **Apple** via the same actions; 2FA code form inline | Router | Signup-closed overlay | `?session=expired` / `=true` notes; every OAuth error code has copy; suspended / banned copy on refusal | **Implemented.** Apple renders only when `VITE_AUTH_APPLE_ENABLED` is on; absent by default (local browser confirms absent) |
| Register | `/register` | Birthday → provider or email → complete profile | Router | Signup-closed overlay | Eligibility review blocks the form with copy | **Implemented.** Native provider signup now goes through the handoff after the birthday screen (was a refusing toast) |
| Complete profile | `/register/complete?token&via` | Choose username, accept legal | Router | — | Expired / missing token copy | Retained; Apple label added |
| Forgot / reset password | `/forgot-password` | Request code → reset | Router | — | Inline field errors | Retained |
| Birthday completion | Gate over any protected route | Save birthday | Log out only | Full-screen gate | Review-required copy + contact | Retained; gate registers a no-op layer so back cannot fall through |
| Legal acceptance | Gate | Accept | Log out only | Full-screen gate | Status-unavailable → retry | Retained; same no-op layer |
| Pending deletion | Gate (signed in) / `AccountStateScreen` (cold) | Restore | Log out | Full-screen gate | Window closed → contact | **Implemented** for the cold shape; signed-in shape retained |
| Suspended / banned / review-required (signed in) | `AccountStateScreen` | Appeal (when eligible) / contact / sign out | None (a gate) | Full-screen | Named from the server code; `suspended_until` shown | **Implemented.** Local browser: suspended and banned screens |
| Unavailable-backend, warm | Any protected screen | Retry | — | Bottom strip above the dock | — | **Implemented** (`ConnectivityBanner`), covered by the contract test; the browser cannot simulate a native foreground refresh, so the strip's live trigger is device evidence |

## Main

| Surface | Entry | Primary action | Return | Overlays | Account / error states | Phase 3 state |
| --- | --- | --- | --- | --- | --- | --- |
| Feed | Dock → `/main/feed` | Read, like, save, share, open a post | Dock | Friends sheet (`MobileBottomSheet`), share sheet, **post focus overlay (registered)** | Loading, load-more, friends error + retry, "Media unavailable" | Retained; **post focus now on the back stack**; media through `ProtectedImage` / `ProtectedVideo` with reserved aspect ratio when the payload knows it |
| Post detail (focus) | Tap a card | Swipe media, read | **Back closes the overlay and the stream keeps its scroll position** (the feed never unmounts) | Portal into the shell root | Empty media state | **Implemented** (registered on the back stack) |
| Messages list | Dock → `/main/messages` | Open a thread; DM ↔ Look Into | Dock | Group create/manage (sheet on phone, dialog on wider) | Empty state | Retained; dialogs registered on the back stack |
| Thread | Tap a row | Compose, send, attach | Top-bar back button, swipe | Details sheet, GIF picker (registered), conversation menu, close-DM confirm (registered) | — | Retained; composer padding follows `--mobile-keyboard-inset`; attachments through `ProtectedImage`. Attachment **links** still open the raw API URL in the system browser (no session) — Phase 4 native files |
| Verse Hub | Dock → `/main/verses` | Enter / create / discover | Dock; rail switch | Detail `MobileBottomSheet`, `MobileActionSheet`, create flow inline | Hub error + retry, loading | Retained; `aria-current` on the active dock item |
| Overview | Dock → `/main/overview` | Pick a subaccount | Dock | Panel sheet, action sheet | Loading / error | Retained |
| Profile (own / other) | Dock → `/profile/:username` | View, edit, open a post | Top-bar back (captured return path) | Action sheet, friends sheet, edit sheet, **phone full-image viewer (registered)** | Limited / private / loading | Retained; avatar, banner and post media through the protected path |
| Search | Top bar | Search users / Verses | Escape / back / swipe closes the top sheet; focus returns to the search button | `MobileBottomSheet placement="top"` | Searching, errors, "No results" | Retained; **focus contract proven in the browser** |
| Inbox | Top bar | Open an event's destination | Back closes the sheet | Bespoke phone sheet, **registered** | Loading, error + retry, empty per filter, load more | Retained; registered |
| Menu | Top bar ⋮ | Settings, Verse settings, tour, feedback, bug, log out | Back / Escape closes | `MobileActionSheet` | — | Retained; browser-proven close |
| Settings | Menu → `/settings` | Two-level drill-down | Clears the section, then history | Danger-zone dialogs | Load error banner | Retained; Apple connect row already server-gated |
| Verse settings | Menu → drawer → `/verse-settings` | Edit mutable settings | Back closes the drawer (**registered**), then route | Bespoke edge drawer | Unavailable / error | Retained; drawer registered |

## Verse runtime

| Surface | Entry | Primary action | Return | Overlays | Account / error states | Phase 3 state |
| --- | --- | --- | --- | --- | --- | --- |
| Verse host | `/verse/:slug/*` | Enter the recipe | Router; every recipe overlay closes first | Command Panel, Design Studio, action sheets (**registered** through `Verse.jsx`) | Entry error with retry; **unsupported recipe → update-required screen** with Back and Open on the web | **Implemented** (`verses/VerseUpdateRequired.jsx`; verdict from the build's declared families, or the server's when it sends one) |
| Reader (Ink Archive, Reading Room, Broadsheet) | Verse entry | Read, compose, curator | Dialogs close first | `ReaderDialog` (**registered**), reading focus mode | Held / failed / empty works states from the fixtures | Retained CSS treatment from the September 8 pass; avatars through the protected path |
| Showcase (Home Rail, Promenade, Cabinet) | Verse entry | Browse, open a work, compose | `ShowcaseDialog` and its sheet variant close first (**registered**) | Rooms / index sheets, notes, confirms | Image unavailable tombstone | Retained; **plate overlay visible without hover**; every work image through the protected path with reserved size when the server recorded it |
| Channel Hub (Switchboard, Stage Rail, Community Map) | Verse entry | Floor ↔ channel, send, context | Context sheet, navigator drawer, room-map dialog close first (**registered** via `SwitchboardContextPane` and `useModalSurface`) | Profile overlay (**registered**, unsaved-change protection kept) | Attachment retry/remove states retained | Retained; legacy hover-only menu and reply action visible on touch; avatars and banners through the protected path |

## Invites, previews, shares, unavailable destinations

| Surface | Entry | Primary action | Return | Overlays | States | Phase 3 state |
| --- | --- | --- | --- | --- | --- | --- |
| Invite | `/join/:token` | Enter (explicit) | Home | — | Revoked / expired / exhausted / not found | Retained; `next` carries through login and signup |
| Verse preview | `/main/:slug/preview` | Join / enter | Back to the origin, swipe | Details sheet (embedded) or drawer (standalone, **registered**) | Loading, dormant | Retained |
| Share landing | `/s/:type/:id` | Resolve and forward | — | — | 403 / 404 headings | Retained |
| Outreach preview (Track A) | `/p/:token` | Read only | — | — | Unavailable | Not on this branch (Track A merged it to `main` after the Phase 2 base); the OS-link allowlist entry is preserved |
| Unsupported recipe | Verse entry on an installed build | Back / Open on the web | Back | — | — | **Implemented** |

## What is deliberately unchanged

- The dock stays icon-only with accessible names (and now `aria-current`); labels would fight the
  pill and the star anchor, and every destination already has a spoken name.
- Composers stay inline in all three recipes; the keyboard inset is one hook feeding one CSS
  variable, and nothing else listens for resize.
- Web index.html is untouched; `viewport-fit=cover` is injected only into the bundled build, where
  the safe-area tokens are read.
- Reader row hover tints are left as hover cues; on touch the rows are already tappable and the
  compact bands style them as such.
