# List 02 follow-up (iMac): a persistent per-account media cache for the app

Request #2513 (owner, 22 Nov 2026). Branch `imac/refine`, from origin/main 1dfa1341a (new list); code 338fefdc0.
It ships in release 2.2.19t. iPhone 11 measured on the owner's account (read-only): a test build of 338fefdc0 was
installed in place.

## What changed

**Storage: CacheStorage.** The iOS WebView offers it under the app's own origin: `capacitor://app.rorasocial.com`
is a secure context and `caches` exists (checked on the iPhone with Web Inspector). Android's `https://localhost`
is also a secure context.

`platform/persistentMediaCache.js` (new):

- **Layout.** Each body is a `Response` under a synthetic key. The index (account, URL, type, size, saved,
  expires, last used) is one JSON entry beside the bodies, written 400 ms after it changes.
- **What is kept.** Only answers whose `Cache-Control` is `immutable` with a `max-age`; never `no-store`. The
  header is CORS-safelisted, so the app can read it.
- **Per account.** Entries are keyed by URL under the account, public ones too, so nothing is shared between
  accounts.
- **Lifetime.** The server's max-age, capped at 1 day for a private answer and 7 days for a public one.
- **Bound.** 150 MB; least recently used goes first. A single object over a quarter of the bound is not kept.
- **Clearing.** The session boundary's reset for logout, restriction or the account going away clears that
  account's entries and bodies. A plain launch or an account switch keeps each account's own.
- **Wrong kind.** An answer of the wrong kind (a video asked for as a picture) is remembered without its bytes.
- **The website** never creates the store (native only), so the browser's own cache keeps working there.

`platform/nativeMedia.js`:

- `loadProtectedMedia` checks the store first. A hit makes **no request** and hands back an object URL.
- A miss fetches as before, then:
  - stores the answer when it is immutable;
  - refuses a labelled wrong kind from its `Content-Type` before reading the body (the body is cancelled);
  - drops the entry on a 404/410 re-check.
- `installNativeImageRouting`: in the app, a plain `<img>` whose `src` is Rora media is resolved through the
  shared loader before the browser sees the URL (the `src` property and `setAttribute('src')` of images), so
  avatars rendered as plain `<img>` hit the store too. A failure hands the element its original URL, so it fails
  or loads as before. Anything else passes straight through: blob:, data:, bundled assets, other sites.

`platform/useProtectedMedia.js` installs that routing in the app only. ProtectedImage, ProtectedAvatar and
ChatImageAttachment needed no change (they already use the loader).

**Video.** Range streaming is unchanged; a poster goes through the loader, so it is kept when it is immutable.
No first frame is captured.

## iPhone acceptance (read-only)

- **Install.** One in-place install of the test build: `index-Bv3352WR.js` → `index-DfaipplB.js`, 5/5 assets
  match. Journal, durable copy, push keys, IndexedDB, cookies and Verse drafts identical before and after; only
  the app's own resource-cache entries were refreshed.
- **Priming.** The same DM as #2510, the hub and the profile, opened once. The store then held 12 entries
  (11 JPEG, 1 PNG), 1.06 MB.
- **Measured run.** Kill (devicectl terminate), cold start, then the DM, the hub and the profile. Web Inspector's
  Network domain (read-only) gave each response's own `source`.

| After the cold start | API media from the network | Not 0 |
|---|---|---|
| DM (same thread) | **1** | the video range (206): avatars 0, message image 0 |
| Verse hub | **0** | — |
| Own profile | **2** | the profile background (CSS); one Verse resource rendition (`no-store` by the server) |

- **External media** (not the API): 1 GIPHY image in the DM, and 4 Pexels images on the Joined feed.
- **Before (#2510, API 2.2.19s):** the DM made 6 API media requests from the network (4 avatars, 1 message image,
  1 video).
- **Storage after the run:** 1.06 MB in the store (12 entries, 1 account). The origin's whole usage is 11.6 MB.

## Unresolved

- **The profile background:** a CSS `background-image` with the raw API URL in `main/MainShell.jsx` (shell
  background layers; a legal-bound file) and `main/profileActivity/ProfileActivityBar.jsx` (connections
  background). Routing it through the store needs those call sites to resolve the URL with `useProtectedMedia`,
  which is outside this turn's files.
- **Verse resource renditions** (`/verses/:id/resources/:id/renditions/...`) are served
  `private, no-store, max-age=0, must-revalidate`, so by rule they are never kept. Server: versioned renditions
  could be marked immutable.
- **First frame:** a stored picture shows after the store's async read (a few ms after mount), not on the very
  first frame after a cold start; within a session the shared loader's held bytes still give the first frame.
- **Logout** is not testable on the owner's account; it is covered by the unit test.

## Tests

- `node --test src/platform/persistentMediaCache.test.mjs src/platform/protectedMedia.test.mjs`: 19/19 pass.
  - Lifetimes and caps; miss, hit and expiry.
  - `no-store` and non-immutable answers refused.
  - The LRU bound.
  - Per-account scoping; logout and account-missing clear that account only, bodies included.
  - The index survives a relaunch.
  - The loader: a hit makes no request; a 404 drops the entry; a wrong kind is refused without its body and then
    with no request; `no-store` is never kept.
  - Image routing (API URL never reaches the element; other URLs pass; one load per URL; installs once).
- Related contracts:
  - inboxRows 18/18, c6MessagesPolish 7/7, nativeAttachmentActions 17/17, postAdmission 12/12,
    mainImageViewers 10/10;
  - accountSwitchShell 9 pass / 2 fail, the same 2 on the base without this change.
- `npx vite build`: passes.

Evidence: `/Users/josh/Projects/rora-refine-list02-media-evidence/` (build receipts and snapshots in `build/private`;
`iphone/net-cold.json`, `steps.txt`, `store-after.json`, screenshots).
