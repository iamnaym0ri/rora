# Release 2.2.19k, laptop helper h2, round 2: the client on the server's contract (S2, S3) and the link-preview render pages (S7) (19 Nov 2026)

**Contract:** `rora-coordinator\sweep\2219k-client-contract.md`, Section 1, items S2, S3 and S7.

**Branch:** `laptop/2219k-h2`, fast-forwarded to `laptop/2219k-client` `06e9737d2` first. Local commit, not pushed.

Round 1 is in `docs/reports/2219k-laptop-h2-client.md`.

## Status

| Part | Item | Status |
|---|---|---|
| 1 | Pins on S2: item flags, server order, `pinLimit`, refusal codes | **Fixed** |
| 1 | Account switch on S3: list, switch, remove, add without logging out | **Fixed (client)**; waits for the server's routes |
| 1 | Log in / Create account with a signed-in user | **Verified**: neither page redirects. **Fixed**: way back, identifier prefill |
| 1 | After a switch: realtime closed, account scope reloaded | **Verified** (native), **Fixed** (website) |
| 1 | A call in progress is confirmed and left first | **Fixed** |
| 1 | A push for another account: switch, then open the item | **Fixed (client)**; waits for the server's `acct` field |
| 1 | Single-account note only while the accounts route is missing | **Fixed** |
| 2 | Render pages for post, verse, profile and invite | **Fixed**; waits for the server's preview-model route and its capture |
| 2 | Ready signal; refused draws nothing | **Fixed**, unit-tested |
| 2 | Kept out of the phone app bundle | **Verified** (phone-mode build) |
| 2 | Playwright spec | **Written, not run** (coordinator) |

Nothing here was run on a device or in a browser.

## Part 1

### Pins (S2)

`src/main/profileLibrary/profilePins.js`:
- **Pinned state:** read from each library item's `pinned` flag (`pinnedAt` alone counts only when the flag is absent). A pin changed on screen wins.
- **Server answer:** `setVersePostPinned()` returns `{ pinned, pins }`. With the server's `pins` list, every post on screen follows it, so a pin the server dropped also shows as dropped (`overridesAfterPin`).
- **Limit:** `content.pinLimit` (passed in from `ProfileSection.jsx`, one line), else 3. The local check before asking uses the server's own words: "You can pin up to 3 Verse posts. Unpin one first."
- **Refusals:** the server's `userMessage` first. Then `PIN_LIMIT_REACHED`, `NOT_PUBLISHED`, `NOT_OWNER`, and a bare 404 ("Pinning isn't available yet."). All are 5-second toasts.
- **Order:** the server sends pins first on the first page and never repeats them, so the list keeps that order. The client's pinned-first sort (newest Verse first) is only the fallback for a pin changed here, and it agrees with the server. Verse id and `createdAt` rise together.

### Account switch (S3)

`src/platform/accountSwitch.js`, the one seam:
- **Routes:**
  - `GET` / `POST …/switch` / `DELETE` on **`/rora/main/auth/accounts`**. These sit beside every other `/auth/*` route, which all live under `/rora/main`. **Server: please confirm the prefix**; it is one constant.
  - Rows map `accountKey`, `active` and `signInRequired`; `cap` becomes the limit.
  - A 404 or 501 means today's single account, with its note. Other failures keep the signed-in account listed, without the note.
- **Switching** runs through one registered host, `src/platform/AccountSwitchHost.jsx`. It is mounted once in `main.jsx` inside `CallProvider`, so it works on every route. In order:
  1. A call in progress (`useCall().callSession`) is confirmed in Rora's sheet: "Leave the call?" / "Switching to @x ends the call you're in." / "Stay in the call", "Leave and switch". It uses the global moderation sheet's style, so it is styled on any route. Then the call is left (`leaveCurrentCall`).
  2. `POST …/switch`.
  3. The user is adopted with `setAuthedUser(user, "account-switch")`.
- **Refusals:** the server's `userMessage` as a 5-second toast. `SIGN_IN_REQUIRED` (or 409) opens Log in for that account. 404 `ACCOUNT_NOT_ON_DEVICE`, 403 gate codes and 429 `RATE_LIMITED` have fallback wording.
- **Account scope after a switch:**
  - Native, verified in `Auth.jsx` and `NativeAccountScope.jsx`: an account change closes realtime and resets the session boundary (tap journal, push binding, working copies). `accountDocumentDestination` then reloads the document to `/app`, and `NativeAccountScope` keys the tree by user id.
  - Website: the host reloads to `/app` itself (`window.location.replace`). Without this, the website would keep the old account's screens mounted.
- **Sheet** (`AccountSwitchSheet.jsx`):
  - Rows from the server.
  - "Sign in again" under an account whose link needs it; tapping that row opens Log in for it.
  - Results go through the host.
  - The single-account note shows only when the route answered 404 or 501.
- **Adding an account:**
  - Verified: `/login` and `/register` do not redirect a signed-in user. `Auth.jsx` only treats them specially for OAuth retries, and neither page reads the user to leave. So `?account=add` already shows the form without logging out.
  - The host shows a small round "Back to @user" button over the top-left corner, only on those screens with `account=add` while signed in. The page itself is untouched; an iPhone has no Back key.
  - `Login.jsx` (**bound**, one line plus an import): Log in starts with the username when opened with `?account=add&identifier=<username>`, for a sign-in-required account. No wording, legal, age or consent logic changed.
- **Push** (`pushTap.js`, `NativePlatformBridge.jsx`):
  - **Reading `acct`:** `readTapPayload` reads `acct` as an object, a JSON string (FCM data is all strings) or flat `acct_key`/`acct_username`, validated. Held taps keep it in the journal.
  - **Switching:** a push whose `acct.username` is not the signed-in user switches first, through the host (so a call is confirmed), then opens the item.
  - **Across the reload:** the native document reloads on an account change, so the tap waits in a one-shot handoff (`rora.push.switch-tap.v1`, 2 minutes, only for the account it switched to). The next document replays it as an ordinary tap once that account and its push binding are known. Every session, binding and destination check still runs, so nothing ever opens for another account.
  - **Same account after all:** if the server says the push's account is the active one, it opens as an ordinary tap.
  - **Failed or cancelled switch:** a held tap whose switch was cancelled or refused is not replayed on every resume.
  - **What the server must send:** `acct` on each push. Whether `a` (the binding tag) is per account decides whether the item opens after the switch. If tags differ the tap is safely ignored and the person lands on `/app` as the switched-to account.

## Part 2: link-preview render pages (S7)

- **Routing:** `src/main.jsx` (**bound**) branches before any provider. On the website, a `/__preview/…` path lazy-loads `src/linkPreview/LinkPreviewApp.jsx` and renders it alone: no Auth, gates, router shell, dock or notices. The display scale is undone.
  - **Phone bundle:** `import.meta.env.VITE_MOBILE_BUNDLED !== '1'` makes the branch dead code in the phone build. Measured in a phone-mode build: no `LinkPreview` files, and no `rora-preview-root`, `__preview/` or `preview-model` strings.
  - **Website hosting:** the website serves it through its existing catch-all rewrite (no `vercel.json` change).
- **Data:** `fetch(<VITE_BACKEND_URL>/api/share/preview-model/<type>/<id>?v=…, { credentials: "omit" })`. Anything but `{ ok: true, type, model }` of the right shape is refused.
- **Frame:** `#rora-preview-root` is fixed at the top-left, exactly w×h (1080×1080 or 1200×628; anything else draws the square). It is pure black with no scrollbars, the page has no logo, and the dark theme is forced.
- **What it draws:**
  - **Post:** its picture fills the frame (object-fit cover). It is chosen the way the feed does: `mediaPresentation.mediaItems`, else `payload.media`; first picture, else a video poster.
  - **Reader work, or a post without a picture:** `SharePacketPreview`, the share overlay's own post card (`JoinedFeedPost` → `ReaderWorkCard`), fed the model as the packet.
  - **Verse and invite:** `SharedVerseCard`, the exact component the share overlay shows, fed the share-card model.
  - **Profile:** new `ProfilePreviewCard`. The banner covers the frame (pure black without one, or if it fails to load) behind a left-to-right shade. The big picture (40% of the shorter side) has the display name and the @username below it, on the left, centred top to bottom. A long name is drawn smaller, never cut. A missing picture is the black default avatar.
- **Reused cards:**
  - **Size:** each is drawn at its width on Rora: 838px, the desktop share overlay's widget column; 560px for a feed card. Their viewport units read a pinned 1440×900 desktop viewport (the `--rora-vw/vh` tokens every `vw` compiles to), so the square and the wide frame show the same card. It is then fitted whole into the frame on black, at 92% of it.
  - **Stubs, never a session:** where a card asks for context it gets a read-only signed-out stub: `MainContext {user:null}` for `RecipeActions`, `AuthContext` and `MemoryRouter`.
  - **No session requests:** the Verse widget's `identity` carries `descriptionState`, so it makes no engagement request.
- **Ready signal** (`linkPreviewReady.js`), in this order:
  1. Every `<img>` in the root has loaded or failed. Lazy pictures are asked for at once, and pictures that appear while waiting are waited for too.
  2. `document.fonts.ready`.
  3. The pictures again.
  4. The card is fitted.
  5. Two frames.
  6. `data-preview-ready="1"`.

  A refused, missing or malformed model sets `"refused"` and draws nothing.

**Owner's eye (Part 2):** Rora's phone-only card rules sit inside `@media (max-width: 599.98px)`, which cannot apply in a ≥1080px page. Iframes are blocked by the site's CSP (`frame-src 'none'`). So the Verse widget and the Reader card render in their **desktop** form (the desktop share overlay's widget), scaled up. If the owner wants the phone form instead, the server could capture a 360-wide viewport at device scale factor 3; that would be a contract change. The profile layout needs his look before go-live (S7, E5).

## Verification

Tests:
- **New:**
  - `src/main/contracts/linkPreview.test.mjs` (8): ready signal, refused, routes and sizes, media choice, fit, website-only entry.
  - `src/platform/pushTapAccountSwitch.test.mjs` (7).
- **Rewritten for the contract:**
  - `src/platform/accountSwitch.test.mjs` (11)
  - `src/main/contracts/profilePins.test.mjs` (9)
- **Suites:** `node --test src/platform/*.test.mjs src/main/contracts/*.test.mjs` plus related: **1269 of 1272 pass**. The 3 failures are pre-existing: identical on `06e9737d2` with every change stashed (`savedPostEnter`, `sweep226 S10`, `verseEntryPresentation Preview`).
- **Not run (written for the coordinator):** `tests/visual/link-preview-render.spec.ts`, Playwright. It covers each case at both sizes (ready, root box 0,0,w,h, no scroll, no chrome, no cookie on the model request, a PNG per render for the owner), refused, 500 and unknown type.

Lint: `npx eslint` on every changed source file: **0 errors, 0 warnings**.

Build:
- **`npx vite build` stops at the legal guard** on `source_mismatch:` for `src/main.jsx` and `src/pages/Login.jsx`. Both are bound and need the usual re-record; `shared/legal/release.json` was not touched.
- **Without only that guard** (scratch config outside the repo), the website build passes (16.8s) with `LinkPreviewApp-*.js/.css` as their own chunk.
- **A phone-mode build** of the same tree passes (16.4s) without any link-preview code.
- **Clean-up:** scratch outputs deleted; nothing written to the worktree, android or ios.

## Bound files changed

- `rora-frontend/src/main.jsx`: the link-preview branch and the `AccountSwitchHost` mount. Routing and display only.
- `rora-frontend/src/pages/Login.jsx`: the identifier's starting value in add-account mode. Display only; no wording, legal, age or consent logic.

## Assumptions for the server

1. The accounts routes are at `/rora/main/auth/accounts`.
2. `acct` may be an object or a JSON string (FCM), and is read with `key` matching `[A-Za-z0-9_-]{1,128}` and `username` matching `[A-Za-z0-9._]{1,30}`.
3. Preview-model `type` names equal the route's (`post`, `verse`, `profile`, `invite`).
4. The models:
   - **post:** the Joined-feed packet, with its recipe in `verse.recipeKey` or `payload.extra.feedPresentation.recipeKey`, as the feed has it.
   - **verse and invite:** the share-card projection, including `identity.descriptionState`.
   - **profile:** `{ username, displayName, pfp, banner }`; `display_name`, `profilePicture` and `bannerUrl` are accepted too.
