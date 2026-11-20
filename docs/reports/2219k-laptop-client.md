# Release 2.2.19k: laptop client (19 Nov 2026)

**Owner, 19 Nov:**
- The full pre-launch list: `rora-coordinator\sweep\owner-message-2026-11-19.md`, verbatim.
- The task list: `rora-coordinator\sweep\2219k-task-list.md` (v2, with an independent line-by-line check).
- His decisions:
  - Showcase likes are kept as stars;
  - invite-only Verse pictures are shown to non-members where the Verse is listed;
  - previews of anything non-public are black with the star;
  - "It should be impossible to send a post from an invite only server";
  - push goes to all accounts, labelled.

**Branch:** `laptop/2219k-client`, from `main` `98b0ee7e`. It includes two helper worktrees (`laptop/2219k-h1`, `-h2`) and `imac/2219k-ios` (213fa4ea). **Server:** `server/2219k-backend`, contract `docs/contracts/2219k-client-contract.md` sections 1–7. Laptop contract notes 1–5 are in `rora-coordinator\sweep\contract-notes-2219k-laptop-*.md`.

## Status by task (IDs from the task list)

| ID | Status | Notes |
|---|---|---|
| A1–A5 Joined feed variety | **Done, device-checked** | `main/feed/joinedVerseBundles.js` + a FeedSection keep ref. On the A16: 17 bundles cycled showcase → aesthetic → reader. A Verse came back after only one other Verse just once, at the end, when only two Verses had posts left. Tests: `platform/joinedFeedVariety2219k` (8, including 300 random feeds) and the existing `joinedBundleSeed` (6). |
| B0–B12 Showcase | **Done**, the A16 feed card checked | Star = like data (S1), golden star burst, feed controls star · comment · share (public) · Enter, Verse colour (S1.5), work view (title above, stats bottom-left, bigger icons and gaps, white view overlay, compact numbers), no black band, glass ⋯ and X. |
| C1–C8 Reader | **Done**, the A16 feed card checked | No like; view · comment (when on) · share (public) · save with counts; Ink/Paper in ⋯, Focus at the top, view stat first; colour. |
| D1–D2 DMs and other surfaces | **Done** | DMs render the feed card; the fallback card, Saved, opened post and share preview follow. |
| E8 short links, client | **Done (fixed 20 Nov)** | `platform/shareLinks.js`; feed, shared-post dialog, Verse targets and profile share. **Fix:** the share-link check only accepted `rorasocial.com` and `app.rorasocial.com`, so every external share of a short link (Copy link, Share to, Instagram, TikTok, X, Discord) failed with "Could not share this link". It also applied to the server's short `shareUrl`/`wallUrl`/`archiveUrl` once they go live. The three hosts are now accepted in `platform/sharePolicy.js` (`SHARE_URL_HOSTS`, from `SHARE_HOSTS`), Android `RoraSharePlugin.java` and iOS `RoraSharePolicy.swift` (+ `SharePolicyFixtures`). Found by `desktop-ui.spec.ts:105`, which now passes with the short link. |
| E12 app links | **Done (Android + iOS)** | Android: manifest intent filter for the three hosts plus `urlPolicy.shortLinkPath`, and native share passes short links as they are. iOS: the iMac's entitlements. |
| E2–E5 render pages | **Done** | `/__preview/*` (website only), the real components, the ready signal. They also accept phone-width sizes, 360×360 and 400×209 CSS at device-pixel-ratio 3 (laptop note 2). Renders: `rora-coordinator\sweep\2219k-preview-renders\`. |
| E15 client | **Done** | Only a public Verse offers Share, for its posts in every recipe and for the Verse itself (Verse Hub cards, preview page, desktop Library, profile Verse card), matching section 6 (`9575e573`). `verseAccess` reads the server's `inviteOnly`/`joinMode` before the stored visibility, so first-generation Verses have no Share. The server refuses the rest (S1.4, section 6). |
| F1, F2 iPhone | **Done (iMac)** | Share sheet inside a Verse: `useMain` preview scope. Comment sheets: the rise is held until first paint. |
| G1 | **Done** | Joined and Library cards read the Showcase hero. The server's S4 makes dead links `null`. |
| H1–H3 | **Done** | Pull to refresh (Showcase, Reader), auto refresh on the S5 events plus quiet polling, a "Processing" state. |
| J0–J4 account switch UI | **Done, device-checked** | The A16 shows the nav island profile picture, the title chevron, and the sheet (handle, X, check, Add account). It closes with the X. "Add account" shows whenever the accounts route answers; it hides only on 404 (an older API) or 501 (migration 64 missing). |
| J5/J6 multi-account | **Done** | Server S3 is always on (sections 5–7; owner: no switch). Routes `/rora/main/auth/accounts`, push `acct` as a JSON string, push handoff, call confirm. |
| K1–K3 | **Done, device-checked** | Row aligned, button label centred, "Preview" removed. |
| P2–P4 pins | **Done, device-checked (menu)** | Pin is the first option under Profile post controls. Server S2 is built. |
| R1, R3 | **Done, device-checked (bug form)** | Modern forms; the server accepts every category (S6). R2: the server's end-to-end test exists, and the owner sends one real report at recheck. |
| Z3 | Not done | Not requested. |

## Checks
- `npm run test:mobile`: **793 / 0 / 4**, at `7f2881aa` and again after the iMac merge. **794 / 0 / 4** after the short-link host fix (one new test).
- **Unit and contract tests:** `recipeStats` 16/16, `sharePolicy` 8/8, `tests/contracts/sweep225Sharing` 24/24.
- **Android:** `:app:compileDebugJavaWithJavac` passes with the `RoraSharePlugin` change. **iOS:** not built here (the iMac builds it).
- **Playwright:**
  - `link-preview-render` **26/26**, including the new phone-width x3 renders;
  - `verse-create-2219e` 4/4.
  - **`desktop-ui`, `profile-preview-mutual-friends`, `imac-2218/cards-2218`:** 21 passed, 13 failed.
    - 12 of the 13 also fail on `main` (`98b0ee7e`, the same run in a base worktree), so they predate this release.
    - The 13th was `desktop-ui:105`, the short-link share bug above. It now passes.
  - **Older failures:**
    - `reader-work-header` at 390 px: 3 tests fail on **`main` too**, so they predate this release.
    - `verse-b6-reader-operations` and `verse-b6-showcase-operations`: failed already in the 2.2.19h base run, because they need a local API.
- `vite build`: OK. ESLint: 0 errors on changed files.
- **Legal bindings re-recorded:**
  - FeedSection, VersesSection, AestheticPhonePostFocus, MainShell, main.jsx, Login.jsx;
  - integrity OK;
  - no legal wording changed.
- **A16:** a test build of `7f2881aa` (entry `index-mNw6WGIo.js`), installed in place.
  - Feed, Profile, the account sheet, Friends activity, the pin menu and the bug form were checked, read-only.
  - Drafts were unchanged (5/0/1) and the phone was restored to Verse Hub › Joined.
  - **The A16 runs this test build until the release install.**

## Open (needs the server, the iMac or the owner)
- **Server (laptop notes 5):**
  - re-merge `laptop/2219k-client` into the release head;
  - make the Verse engagement row's `viewer.canShare` follow the share rule (today it is `true` for every Verse).
  - Notes 1–4 are answered in sections 5–7: public-only share, phone-width capture, no colour topic, the account switch always on, Privacy Policy r16.
- **iMac:** build with the `RoraSharePolicy.swift` change and run `ios/App/Tests/SharePolicyFixtures`.
- **Owner:**
  - at the recheck, one Copy link of a post on each phone (it counts one share);
  - approval of the profile preview card;
  - one real test bug report and feedback.
  - DNS for the three hosts is done and valid.
