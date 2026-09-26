# Phase 4 handoff — native integration (camera, files, sharing, links, private video)

Lead for Phase 4: Astra. Base this work on the Phase 3 tip of `track-b/p3-mobile-experience`.
Phase 3 built the mobile shell, the account screens, the back stack, the protected-media boundary
and the update-required screen. Phase 4 supplies the native capabilities those surfaces are
already shaped for. **Do not re-derive an authorization decision in an adapter** — every media
byte, every upload and every link is authorized by the backend on the request that carries it.

Paths are under `rora-frontend/` unless marked backend.

## Standing operator instruction — carried into this phase

We do not currently have the hardware or external accounts needed for end-to-end validation.
**Complete code, architecture, configuration templates, setup instructions and available local
checks in this phase.** Physical iPhone/Android testing, live provider verification, signing,
external configuration and release validation are the **Phase 8 gate**. Missing access must not
stop construction — consolidate anything needing hardware, provider consoles, credentials or
unavailable tooling into the deferred register (`docs/mobile/deferred-evidence.md`) and carry this
instruction into the next handoff. Construction completion does not imply verified native
operation.

---

## 1. Media — the boundary Phase 4 fills

### 1.1 What exists

| Piece | Module | Contract |
| --- | --- | --- |
| `nativeMediaMode(kind)` | `src/platform/nativeMedia.js` | `direct` on web; `blob` for native images; **`unsupported` for native video** |
| `isProtectedMediaUrl(url)` | same | true for any URL on the API origin (or a relative path); external, `blob:` and `data:` URLs stay plain |
| `loadProtectedMedia(url, { signal })` | same | credentialed `fetch` → revocable `blob:` URL. Never called by renderers directly |
| `createProtectedMediaController({ boundary })` | same | one held blob per consumer; releases on the next request, on `release()`, and on **account change** through `nativeSessionBoundary`; a late response from the previous account is revoked, never shown |
| `useProtectedMedia(src, { kind })` | `src/platform/useProtectedMedia.js` | `{ state: ready \| loading \| error \| unsupported, url, retry, gated }` |
| `ProtectedImage` | `src/components/media/ProtectedImage.jsx` | a drop-in `<img>`: identical on web; native fetch → blob → fade in; `aspectRatio` / `width` / `height` reserve the box; failure shows `/media-unavailable.svg` |
| `ProtectedVideo` | `src/components/media/ProtectedVideo.jsx` | a drop-in `<video>` on web; **on native it renders an honest "not available in the app yet" state** in the box the video would take. This is the seam for §1.3 |

Every server-minted image in Main (feed cards, post focus, packet cards, avatars, banners, inbox,
search, thread list, shared-post cards, saved content, activity cards) and in the three recipes
(Showcase work plates / work view / about / discussion, Reader avatars, Channel Hub avatars and
banners) now renders through `ProtectedImage`. Video in the feed, post focus, profile posts and
saved content renders through `ProtectedVideo`. Channel Hub attachments keep their own
`attachmentAccessController` blob path, which is the same shape.

Unit proof: `src/platform/protectedMedia.test.mjs` (gating, revoke-once, fail-closed, release on
re-request, account-change revocation and late-response drop, abort on release).

### 1.2 What Phase 4 must NOT do

- Do not download a whole video into a blob "to make it play". A blob cannot serve Range and
  holds the whole file in memory.
- Do not weaken `Cross-Origin-Resource-Policy` on the byte routes, make objects public, or copy a
  session credential into JavaScript storage or a native plugin.
- Do not add a second fetch/credential path beside `useProtectedMedia`; extend it.

### 1.3 Private video and authenticated Range streaming — **unfinished software, assigned here**

The gap is architectural and is recorded in the Phase 2 closure: a bundled document
(`https://localhost` / `capacitor://localhost`) is not same-site with the API, so `<video src>` to a
private byte route is dropped by CORP before any cookie is considered, and a credentialed fetch
cannot stream. Options the closure named:

1. **A dedicated authenticated media route with its own resource policy** — e.g. a short-lived,
   per-viewer, per-object token minted by the API after the same audience check the byte route
   runs, redeemable exactly once per playback session on a route that answers
   `Cross-Origin-Resource-Policy: cross-origin` **only** for that token, supports `Range`, and never
   appears in a payload (so no capability URL is stored). The WebView's `<video>` then streams it.
2. **A native streaming adapter** — a Capacitor plugin that performs the credentialed request
   natively and serves bytes to the WebView through a local scheme handler with Range support.

Whichever is chosen, wire it behind `useProtectedMedia({ kind: "video" })` so `ProtectedVideo`
switches from the "not available" state to a playing element with no consumer change, and keep
`nativeMediaMode("video")` honest until it works. Keep the "unavailable" state reachable for the
failure paths (refused, expired token, offline). Mark this **incomplete in engineering evidence**
until a device plays a private video; user-facing copy stays plain (`ProtectedVideo.jsx`).

### 1.4 Uploads, camera, photos, files

Action locations (all existing, all reached on a phone):

| Surface | Control | Accepted (server) | Notes |
| --- | --- | --- | --- |
| Main composer | `src/main/composer/*` (media grid picker, video editor, publish step) | 8 MiB × 6; JPEG/PNG/WebP/GIF, MP4/WebM | The composer's own previews are local object URLs and stay plain |
| Messages | `src/main/messages/components/AttachmentPicker.jsx` | 12 MiB × 3; image/video/audio/PDF/text | Per-body idempotency key on every upload already |
| Reader | `reader/ReaderComposer.jsx` (`data-role="reader-work-file-input"`) | resources 12 MiB × 1 | inline composer |
| Showcase | `showcase/ShowcaseComposer.jsx` (`#sw-compose-file`, drop zone capped on phone) | image | inline composer |
| Channel Hub | `switchboard/SwitchboardComposerFrame.jsx` (attach + GIF, chips with retry/remove) | 10 MiB × 1 | strongest existing retry/receipt contract; reuse it |
| Profile | edit sheet in `ProfileSection.jsx` (avatar / banner) | image | — |
| Channel Hub profile | `profile/profileEditParts.jsx` | image | — |

Adapter requirements: a system picker (one photo does not need full library permission), camera
capture only where the surface offers it, HEIC → JPEG conversion or a clear refusal (the backend
allowlist has no HEIC and must not be widened without decoder review), bounded temporary files
cleared on completion / cancel / logout / account switch (`nativeSessionBoundary.register`),
progress and cancellation states matching the Channel Hub chip contract. **Never add an automatic
retry that could duplicate a write**; the idempotency key is already minted per body.

Downloads: message attachment **links** (`MessageView.jsx`, `<a href target=_blank>`) currently
open the raw API URL in the system browser, where there is no session. Replace with a controlled
authenticated save (`components/threadActions/attachmentSave.js` is the existing seam) that fetches
with credentials, writes to a bounded cache path and hands the file to the OS share/save sheet.
Disclose that a saved copy cannot be recalled.

## 2. Sharing and links

- `shareCanonicalLink(url, title)` (`src/platform/native.js`) already opens the system share sheet
  for an allowed canonical site URL. `ShareSheetModal.jsx` is the one share surface; add the
  system-share action there for native, keep clipboard and in-app targets.
- Inbound links: `parseInternalDestination` (`src/platform/urlPolicy.js`) is the only allowlist.
  Track A's `/p/:token` stays read-only. Universal/app-link association files are still empty
  (Phase 4 config, Phase 8 verification). Opening a link never mutates.
- External links: `openExternal` (HTTPS only). Nothing else may leave the app.

## 3. Back and lifecycle ownership

| Concern | Owner | Where |
| --- | --- | --- |
| Hardware back | Phase 3 (done) | `NativePlatformBridge.jsx`: `dismissNativeTop()` → `escapeTopModal()` → history → minimize |
| Registering a layer | Any overlay | `useDismissLayer(open, onDismiss)` (`src/platform/useDismissLayer.js`); sheets/drawers register themselves; gates register a no-op |
| Focus contract for sheets | Phase 3 (done) | `src/main/mobile/useModalFocus.js` |
| Foreground / background | Phase 2 (done) | bridge: suspend/resume realtime, re-validate the account; Phase 6 owns wider interruption recovery |
| Account change | Phase 2 (done) | `nativeSessionBoundary`; Phase 3 media releases blobs through it |

Do not add a second back listener or a swipe handler that competes with scrolling or the system
edge gesture.

## 4. Account screens Phase 4 inherits (do not rebuild)

`pages/Components/protect.jsx` renders from `contracts/accountGate.js` → `AccountStateScreen`
(offline cold start, suspended, banned, review, cold deletion) and `ConnectivityBanner` (warm
offline). Apple sign-in / sign-up buttons exist on Login and Register; they render only when
**both** the build flag `VITE_AUTH_APPLE_ENABLED` and the server's `GET /rora/main/auth/providers`
say so (`contracts/authProviderVisibility.js`). The server answers `available: true` for Apple only
when the strategy is registered **and** the token-storage column exists
(`backend roraArch/contracts/appleReadiness.js`); the Apple start routes and the Settings connect
list enforce the same readiness. The native handoff accepts `apple`
(`backend mobileArch/handoffProviders.js`). Live Apple enablement remains deferred: the storage
migration is the prerequisite (see the register), and until it is applied Apple is unavailable
everywhere it could be offered.

## 5. Unsupported recipes

`src/verses/VerseUpdateRequired.jsx`, rendered by `verseNav.jsx` when
`recipeCompatibilityForBuild(manifest.recipe.key, { declared: isNativeTrial(), serverVerdict })`
is not supported. **Wired end to end (closure pass):**

- `POST /verses/enter/:verseId` carries `compatibility` (`verseArch/shared/recipeCompatibilityGate.js#compatibilityFor`),
  derived from the row's persisted `compiled_payload.manifest.recipe.key` and the header the client
  declared; the frontend prefers it and keeps its own derivation as the fallback.
- `recipeCompatibilityGate()` is mounted in `verseController.js` before the recipe routers: a
  declared build that cannot render the persisted recipe is refused with `409 update_required` on
  recipe-specific writes (`/:id/reader/…`, `/:id/showcase/…`, `/:id/channel-hub/…`,
  `/:id/design-studio/…`, `/:id/config-core/…`) before any side effect. Reads and non-recipe
  writes (leave, report, resources, lifecycle) are untouched. A client that declares nothing pays
  no lookup. An explicit empty `caps=` is now parsed as a real, empty declaration.
- Nothing here grants: the gate only lets through, and every handler's own authorization runs as
  before.

The legacy `/chat/send` lane (body-supplied Verse id, used by predefined chats that have no recipe
key) is not gated; a Channel Hub self-Verse sends through `/:id/channel-hub/messages/send`, which is.

## 6. Local checks to keep green

```sh
cd rora-frontend
npm run test:mobile            # platform boundaries, back stack, protected media
npm run test:account-state     # account state, gate decision, installed-client verdict
npx playwright test --config playwright.phase3.config.ts   # phone evidence on port 4187
npm run build && npm run build:mobile                       # web + native bundle, both guarded
cd ../backend-logic && node --test mobileArch/tests/*.test.mjs
```

The legal source-binding guard fails `vite build` after editing a bound file; re-record bindings
(bindings only) as the final commit, and again after any rebase.
