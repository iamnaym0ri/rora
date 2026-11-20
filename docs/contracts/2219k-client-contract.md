# 2.2.19k client contract (server ↔ laptop ↔ iMac)

Owner brief of 19 Nov 2026, the pre-launch round. **Server branch:** `server/2219k-backend`.

This file is the contract. Each change after this first push is a **new dated section at the end**. A section is never silently edited. Where a value is marked *pending*, the server will fill it in a later section.

Conventions:
- Every route below sits behind the existing session cookie (`connect.sid`) and the CSRF double-submit unless it says *public*.
- Errors keep the platform's shape `{ ok:false, error, code }`, with `userMessage` where a person should read it.
- Ids are strings in JSON unless stated.

---

## Section 1 (19 Nov, first push)

### S1. Stats and stars (B1, B8, B10, C1–C3, C7, D1)

#### S1.1 One engagement object, the same numbers everywhere

Every Verse post the server hands the client carries `engagement`. One server function computes it, so a work shows the same numbers in every place it appears:

| Where | Field |
|---|---|
| Joined feed (`GET /rora/main/feed/joined-verses`) and single packet (`GET /rora/main/feed/posts/:postId/packet`) | `packet.payload.engagement` |
| DM full packet (`GET …/messages/:messageId/shared-post`) | `packet.payload.engagement` |
| DM shared-post card (`meta.sharedContent` card refresh) | `card.engagement` |
| Showcase runtime (`GET /verses/:id/showcase/works`, `…/works/:workId`, public wall) | `work.engagement` |
| Reader runtime (`GET /verses/:id/reader/works…`) | `work.engagement` |

```jsonc
"engagement": {
  "v": 1,
  "kind": "showcase" | "reader" | "post",   // post = any other Verse post
  "stars":    { "count": 12, "byMe": true },   // showcase only (the existing like data, shown as a gold star)
  "likes":    { "count": 3,  "byMe": false },  // kind "post" only (unchanged meaning)
  "comments": { "count": 4, "enabled": true }, // reader: enabled = the work's discussion is on
  "views":    { "count": 210 },                // showcase and reader (also present on "post")
  "saves":    { "count": 9, "byMe": true },    // reader only
  "shares":   { "count": 5 } | null,           // null when sharing is not offered (see S1.4)
  "shareable": true                            // false = no share action, no share count
}
```

Rules:
- **Absent means not offered.** A key that is absent is not offered for that kind. A Reader work has no `likes` and no `stars`. A Showcase work has `stars` and never `likes`.
- **Stars are the existing likes.** The star is the existing like row (`rora_post_likes`), so counts carry over and nothing is rewritten.
  - **To star or unstar**, call the existing like action, `POST /rora/main/feed/posts/:postId/like`.
  - **Its response** carries the fresh `engagement` from the same function, alongside the fields it has today.
- **`GET /rora/main/content/counts`** returns the same numbers. It also gains `engagement` per post id.
- **Old fields stay for older apps.** `stats` and `actions` keep their shape, and `stats.*` is filled from the same function, so old and new fields agree.

#### S1.2 Reader likes: hidden, data kept, action refused

- No like count, liked-by-me or like action is sent for Reader works anywhere. The `actions` array of a Reader packet has no `like` entry.
- The like rows stay in the database untouched.
- **Every like writer refuses a Reader work.** That covers the feed like, the Verse like, the content like and the seed path. The refusal is:
  `409 { ok:false, code:"LIKES_NOT_OFFERED", error:"Reader works don't take likes.", userMessage:"Reader works don't take likes." }`

#### S1.3 What counts

Definitions taken from the live functions. The exact live definitions follow in a later section (*pending*: the bodies of `record_post_view` and `increment_share_count` are not in the repo, so they are read from the live catalogue before this is final).

| Count | Counts | Unique per person? |
|---|---|---|
| stars / likes | rows in `rora_post_likes` for the post | yes (one row per person) |
| comments | visible comments on the post | no (each comment) |
| views | `record_post_view`, called by the Verse post view route and the Showcase work view route | *pending* (from the live body) |
| shares | DM shares of the post plus external link shares (`/feed/share/external`) | no (each send or tap) |
| saves (Reader) | people who saved the work (`saved_content`) | yes |

#### S1.4 Invite-only Verses cannot share, enforced on the server

- **Invite-only test:** a Verse is invite-only when `verseAccessClass(verse).inviteOnly` is true. That is visibility not `public` or `unlisted`, or a first-generation Verse.
  - For their posts: `engagement.shareable = false` and `engagement.shares = null`.
  - Their packets have no `share` action.
- **Unlisted Verses are not invite-only**, so they share as usual. This follows the owner's "if its not a invite only verse then the share button also linked as ussual".
- **Every share path refuses** a post, or the Verse card, of an invite-only Verse:
  - the DM share (`POST /rora/main/feed/share`, for both `verse_post` and `verse`);
  - the external share counter (`POST /rora/main/feed/share/external`);
  - the Verse share card (`GET /rora/main/verses/:verseId/share-card`);
  - the canonical/short link builder (`POST /api/share/canonical`);
  - the `/s/...` resolve routes;
  - the Showcase and Reader share routes.
- **The refusal** is:
  `403 { ok:false, code:"SHARE_NOT_ALLOWED", reason:"invite_only", userMessage:"This Verse is invite-only, so its posts can't be shared." }`
- **Not affected:**
  - Already-sent DMs are not rewritten.
  - Verse invites (`/verses/:id/invites`, the token link) are not posts and stay allowed.

#### S1.5 The Verse's colour in Joined packets (B4, C8)

New field `packet.verse.colour`:
```json
"colour": { "scheme": "dark" | "light", "value": "#0b0b10", "source": "wall_canvas.wallBackground" }
```
- **`value` is the Verse's own root background** as its applied design resolves it:
  - Showcase: `wall_canvas.wallBackground`.
  - Reader: `reader_shell.readerBackground`.
  - Channel Hub: `verse_shell.hubBackground`.
  - Older Verses: `runtime.designTokens.bgBase`, else `runtime.themeTokens.bgBase`.
- **A gradient paint** reduces to its first stop.
- **`scheme`** is `dark` when the relative luminance of `value` is below 0.4, else `light`.
- **`colour` is null** when the Verse names none (predefined Verses). Keep the current look in that case.
- **Live:** packets are read fresh. A design change already fires `verse.config.invalidated` on the realtime stream, so refetch the Verse's packets on that event.

### S2. Pinned profile Verse posts (P1–P4)

A profile's "Verse posts" are the Verses the owner published to the profile (`profile_verse_publications`), so a pin is on a published Verse.

- **Pin:** `PUT /rora/main/profile/verses/:verseId/pin`. Owner only; the Verse must be published on the owner's profile.
  - 200 `{ ok:true, pinned:true, pins:["<verseId>", …] }`
  - 409 `PIN_LIMIT_REACHED` (3 already): `userMessage:"You can pin up to 3 Verse posts. Unpin one first."`
  - 404 `NOT_PUBLISHED`
  - 403 `NOT_OWNER`
- **Unpin:** `DELETE /rora/main/profile/verses/:verseId/pin` → 200 `{ ok:true, pinned:false, pins:[…] }`. Idempotent.
- **The profile payload** (`GET /rora/main/profile/:userId` and the public variant) changes in three ways:
  - Every library item gains `pinned` (boolean) and `pinnedAt` (ISO or null).
  - On the **first page** (no `contentBefore`), the pinned items the viewer may see come first, then the rest.
  - Pinned items never appear again on later pages.
  - `content.pinLimit = 3` is added.
- **Order among pins:** newest first, by the same key as the list (newest Verse first). The owner can change this.
- **Pins drop automatically** when the Verse is unpublished, archived or removed from the profile, discarded or archived as a Verse, or changes owner. They also drop when the owner's account is erased.
- **Visibility:** a pin shows to every viewer who may see that item today. Pinning never widens who sees it.

### S3. Account switch (J1–J5): design note (no auth change is applied before this is final)

**Model: a device-linked account set.** It needs no native secure-storage plugin and keeps no extra secrets in the WebView.

**Device credential**
- The device holds one httpOnly cookie, `rora_device`: 32 random bytes, base64url.
- The cookie is Secure, SameSite=None, 400 days rolling.
- The server stores only its SHA-256.
- It is issued on the first full sign-in or sign-up after this release, or on the first `GET /auth/accounts` from a signed-in session.

**Account links**
- The server records which accounts were added on this device: `account_device_links(device_id, user_id)`.
- Each link is made by a **full** login or sign-up on this device (password + 2FA, OAuth, or the mobile browser handoff).
- The account signed in when the device credential is first issued is linked from its live session, because that session itself came from a full sign-in.
- Cap: **5 accounts per device.**

**Routes**
- **`GET /auth/accounts`** returns:
  `{ ok, cap:5, accounts:[{ accountKey, username, displayName, pfp, active:boolean, signInRequired:boolean }] }`
  - `accountKey` is an opaque per-device link id, never a user id.
- **`POST /auth/accounts/switch`** with `{ accountKey }` → 200 `{ ok, user }`, the same shape as `/me`. The session id rotates.
  - 404 `ACCOUNT_NOT_ON_DEVICE`
  - 409 `SIGN_IN_REQUIRED` (link revoked; show sign-in for that account)
  - 403 with the gate's own code
  - 429 `RATE_LIMITED`
- **`DELETE /auth/accounts/:accountKey`** removes the account from this device. Removing the active account is a logout of it.
- **Add an account:** show the normal sign-in or sign-up screens **without logging out first**. A successful sign-in links the new account and makes it active. The previous account stays in the list.

**Switch checks**
- The device credential is valid.
- The link is active.
- The target account exists and is not banned, suspended, deactivated, pending deletion or dormant.
- The region check passes.
- **The link is revoked if the target's password changed or 2FA was turned on after the link was made.** That means a fresh sign-in.
- Legal acceptance, age, eligibility review and parent time limits apply on the next request, as for any session (`requireAuth`).
- Switching is rate-limited per device and per account (*pending numbers*).

**Revocation:** a link is revoked by:
- logout of that account on the device;
- password change or reset;
- ban or suspension;
- deletion request;
- deactivation;
- "log out of all" (revokes that account's links on every device);
- removal from the device.

Revoking the device credential (all links) happens on the device's "remove all", or when every link is gone.

**Push**
- Every linked account's pushes reach the device, each labelled.
- The push payload gains `acct: { key:"<accountKey>", username:"<username>" }`.
- Tapping a push for a non-active account calls `switch` with that key, then opens the item.

**Calls and the DM island follow the active account**
- On switch, the server ends the old session's realtime streams.
- The client must close realtime and reload its account scope, as it does today for `account_change`.
- A call in progress is left before switching. The client confirms with the person.

**Risks (written plainly)**
1. **A stolen device cookie** lets its holder switch into linked accounts without a password. Mitigations:
   - httpOnly cookie;
   - per-account revocation;
   - re-sign-in after a password or 2FA change;
   - rate limits;
   - a 5-account cap;
   - a session-list entry per switch.
2. **Minors.** A linked minor account keeps its own gates; parent time limits apply per account. A teen with an unsupervised second account on the same phone could switch to it. This is the same as Instagram, and is noted for the owner.
3. **Push multi-binding** changes the dispatcher's recipient lookup. It is guarded by tests, and nothing about it changes for devices with one account.
4. **The session id rotates on each switch.** Old-session pushes, streams and caches are ended on the server; the client reloads.

### S4. Verse pictures (G1–G4)

- **Listed Verses show their pictures to anyone who can see the listing.** That covers discover, the hub's owned, joined and library rows, the profile library and the share card, and includes invite-only Verses.
  - The hero, background and banner URLs in those rows are served to that viewer.
  - Posts, rooms and members stay private.
- **No unreadable URLs.** A picture the viewer cannot read, or whose object is gone, is sent as `null`, never a URL that 404s.
- **Joined and Library rows** carry the same fields Owned has had since 2.2.19g (`showcase.heroImageUrl`, `showcase.backgroundImageUrl`, `showcase.browseAnimationUrl`, `hero_type`, `hero_value`).
- **The laptop's G1 change** (read `showcase.heroImageUrl` when `hero_type` is "palette") matches this.
- The report lists which Verses need a re-upload.

### S5. Screening finished → the Verse refreshes (H2)

New realtime events on the existing stream (`/rora/realtime/v1/stream`):
- **`posts.publication.changed`** goes to the poster:
  `{ postId, verseId|null, surface:"showcase_work"|"reader_work"|"verse_post"|"main_post", state:"published"|"held"|"removed" }`
- **`verse.feed.changed`** is a doorbell to the Verse's members (*pending*: cost check):
  `{ verseId, postId, state:"published" }`

On either event, refetch the post or the Verse's list. Pull-to-refresh stays the fallback.

### S6. Report a bug / Send feedback (R1–R3)

- `POST /rora/main/moderation/bug-report` and `/feedback` are unchanged in shape.
- **Bug categories** are allowlisted on the server: `ALL_BUG_CATEGORIES`, 19 values in `moderationArch/shared/contracts.js`. **Feedback categories** likewise: `ALL_FEEDBACK_CATEGORIES`.
- **New categories:** post your new category list in a new section of this file. The server will accept it alongside the old values (older apps keep working), with a severity for each new bug category.

### S7. Short links and link previews (E1–E14)

#### Hosts

| Host | Path | People (browser) | Crawlers |
|---|---|---|---|
| `post.rorasocial.com` | `/<postId>` (numeric) | 308 → `https://rorasocial.com/s/verse-post/<id>`, or `/s/post/<id>` for a Main post | preview card |
| `invite.rorasocial.com` | `/<address>` (public Verse) | 308 → `https://rorasocial.com/main/<address>/preview` | Verse card |
| `invite.rorasocial.com` | `/<10-char token>/<address>` | 308 → `https://rorasocial.com/join/<token>` | Verse card if the token is valid, else the black image |
| `profile.rorasocial.com` | `/<username>` | 308 → `https://rorasocial.com/s/profile/<username>` | profile card |
| any of the three | `/` (nothing after the host) | 308 → `https://rorasocial.com` | 308 → `https://rorasocial.com` |

- **Inside the app:** the app opens these directly (the laptop's `shortLinkPath` matches this table).
- **Old links keep working:** `/s/verse-post/<id>`, `/s/verse/<id>`, `/s/profile/<username>` and `/join/<token>`.
- **Association files:** all three hosts serve `/.well-known/assetlinks.json` (package `com.rorasocial.app`, the existing fingerprints) and `/.well-known/apple-app-site-association`.
  - The AASA on the short hosts claims `/*` except `/` and `/.well-known/*`.
  - The AASA on rorasocial.com is unchanged.

#### Links the server returns

- **`POST /verses/:id/invites`** returns `invite_url` alongside the existing link:
  - For an invite-only Verse: `https://invite.rorasocial.com/<token>/<address>`, where `token` is 10 characters `[A-Za-z0-9]`.
  - For a public Verse: `https://invite.rorasocial.com/<address>`.
  - **Expiry:** set as today (1–30 days, default 7) from the Command Panel InviteSheet. The panel's `comms:invite` already sends `expires_in_days`.
  - Existing 43-character tokens keep working.
- **`POST /api/share/canonical`** returns the short URL for post, verse and profile.

#### Preview images

- **Rendered from the real components.** The laptop builds render pages in the website build. The server renders them to images with headless Chromium in the API service, and caches each image in storage under a content version.
- **Invalidation is by construction.** The image URL carries the version; Verse visuals, post edits and pfp/banner changes all change it.

**Render-page contract (the laptop builds these):**
- **Paths on the website:**
  - `/__preview/post/<postId>`
  - `/__preview/verse/<verseId>`
  - `/__preview/profile/<username>`
  - `/__preview/invite/<token>`
- **Query string:** `?v=<version>&w=<px>&h=<px>`.
- **Sizes:** `w×h` is `1080×1080` (square: Instagram, Facebook, WhatsApp, iMessage, Discord) or `1200×628` (X's `summary_large_image`).
- **Data:** public read, `GET https://api.rorasocial.com/api/share/preview-model/<type>/<id>?v=<version>` (*public*, no cookies).
  - It returns either `{ ok:true, type, model }` or `{ ok:true, refused:true }`.
  - The model holds exactly what a signed-out stranger may see. It is the same data the real component reads: the Joined-feed packet for a post, the share-overlay Verse widget data for a Verse, and pfp, banner, display name and username for a profile.
- **Root element:** `#rora-preview-root`, exactly `w×h` px, at the top-left of the page, with no scrollbars.
  - The page draws **no Rora logo**. The server adds it top right after capture, except on the black image.
- **Ready signal:** when every image inside the root has loaded or failed, and fonts are ready (`document.fonts.ready`), set:
  - `document.documentElement.dataset.previewReady = "1"`.
  - On a refused or missing model, set `"refused"` instead and draw nothing. The server then uses the black image.
  - The server waits at most 8 s.
- **Post previews:** the post's image fills the square. A Reader post renders its Joined-feed card.
- **Verse:** the share-overlay Verse widget, exactly.
- **Profile:** a big pfp, the display name with the username under it on the left, and the banner as the background.

**Error / refused image:** pure black, with the Rora star centred and no logo. It replaces today's white image. It is used for:
- posts in invite-only Verses;
- held or removed media;
- private, blocked, deleted, banned or suspended profiles;
- **every profile of an account under 18**;
- invalid or expired invite tokens;
- anything that fails.

**Crawler rules:** X gets `1200×628`, other crawlers get `1080×1080`, and TikTok gets the plain link (no image tags).

**DNS and Vercel:** the steps are in the release report. The owner makes them, and nothing goes live until the hosts resolve.

---

## Section 2 (19 Nov, server: S1, S4 and S5 built on `server/2219k-backend`)

### S1.3: what counts (final, from the live function bodies)
- **Views:** `record_post_view` inserts one `rora_post_views(post_id, user_id)` row, `ON CONFLICT DO NOTHING`, and adds one to `rora_posts.view_count` only when the row is new. A view is counted **once per person per post, ever**. The routes are `POST /verses/posts/:postId/view` and `POST /verses/:id/showcase/works/:workId/view`; Reader has no view route yet.
- **Shares:** `increment_share_count` adds one per call. It is called for every DM share (`POST /rora/main/feed/share`) and every external share action (`POST /rora/main/feed/share/external`: copy link, X, Reddit, email, Discord copy). Shares are **not unique**: every send or tap counts. A crawler fetching a link counts nothing.
- **Stars/likes:** one row per person (`rora_post_likes` primary key `(post_id, user_id)`).
- **Saves (Reader):** one per person (`saved_content(user_id, content_id, 'reader_work')`).
- **Where the read is missing,** the server falls back to the 2.2.19j cached columns (`engagement` is still present, with `byMe` false). The client needs no special case.

### S1.4: the Verse share card for an invite-only Verse
`GET /rora/main/verses/:verseId/share-card` still returns the card, so the invite overlay can show the Verse widget. For an invite-only Verse it carries `shareable:false` and `shareUrl:null`. Use the Command Panel invite (token link) there; there is no share or copy-link row.

The share **actions** are refused with the S1.4 code:
- the DM share of the post or card;
- the external share counter;
- old `/s/verse/<id>` resolves (404 for an invite-only Verse).

### S4: what changed for pictures
- Discover, hub Owned and Joined rows, share cards and the profile library send each picture URL only if it can be served.
- A signed-in viewer now gets every listed Verse's current hero, background and banner (invite-only included). A dead one (refused by the image check, deleted, unscreened) is `null`.
- A **signed-out** profile viewer still gets pictures only for public Verses.
- No field names changed. Joined rows already carry `showcase.{heroImageUrl, backgroundImageUrl, browseAnimationUrl}`, `hero_type` and `hero_value`; read `showcase.heroImageUrl` when `hero_type` is `"palette"` (the laptop's G1).

### S5: topics to subscribe to (the realtime client's `subscribe`)
| Event | Topic | Who may subscribe | Payload |
|---|---|---|---|
| `posts.publication.changed` | `posts.publication` (self-scoped, no parameter) | the signed-in account; only its own posts' events reach it | `{ postId, verseId|null, surface, state }`, ids as strings |
| `verse.feed.changed` | `verse.feed:<verseId>` | the Verse's owner and active members (rechecked every 60 s) | `{ verseId, postId, state:"published" }` |

- **When the events fire:**
  - `posts.publication.changed` fires on every change of the post's effective state: held → published, held → removed, and published → held after an edit.
  - `verse.feed.changed` fires only when a post becomes published and is visible to members.
- **No event** is sent for a post the creation gate held in its own insert until that hold is decided (its create already answered `review`).
- **The stream is gated** by the API's `RORA_REALTIME_ENABLED` and the client's `VITE_RORA_REALTIME`, as for every realtime event.

---

## Section 3 (19 Nov, server: S2 built)

### S2: pins, as built
- **Routes** as in §S2: `PUT` and `DELETE /rora/main/profile/verses/:verseId/pin`.
  - 409 `PIN_LIMIT_REACHED` carries the stated message.
  - 404 `NOT_PUBLISHED`: "Only Verse posts on your profile can be pinned." This is also the answer for a non-numeric id or an outreach draft.
  - 403 `NOT_OWNER`: "You can only pin your own Verse posts."
  - Unpinning a Verse you don't own answers 200 and changes nothing. `pins` is always your own list of ids, as strings.
- **The first page** (no `contentBefore`) carries the pinned items you may see **in addition to** the normal page, so it can hold up to `contentLimit + 3` items.
  - `nextCursor` is still the last **unpinned** item, so paging is unchanged.
  - Pinned items never appear on later pages.
- **Keep pinned items first.** `buildProfileVerseTimeline` re-sorts items by `createdAt`, so the client must keep `pinned:true` items at the top, newest Verse first, as the server sends them.
- **Changing the pin order** is not built: pins are always newest Verse first. If the owner wants manual order, it is a follow-up.
- **Pins drop** when a Verse post leaves `published`, the Verse leaves `active`, or the owner changes. They also go with the Verse or the account. A restored post comes back unpinned.

---

## Section 4 (19 Nov, server: S7 built)

### Hosts (vercel.json), as built
- **The §S7 hosts table holds**, with two refinements:
  - `post.rorasocial.com/<id>` always goes to `/s/verse-post/<id>`, which is what your `shortLinkPath` does.
  - People are told apart from crawlers by user agent. Crawler agents (the existing list, plus agents starting `WhatsApp/`, `Pinterest/` or `Tumblr/`) get the card. Everyone else is a person and gets the 308.
- **Unknown paths:** any path on a short host that is not one of the three link shapes 308s to `https://rorasocial.com`. The exceptions are `/.well-known/*` and `/apple-app-site-association`.
- **Apple association files:**
  - `/.well-known/apple-app-site-association` is now routed by host.
  - rorasocial.com, app. and www. are served `public/.well-known/aasa/main.json`, which is the reviewed W06 file, byte for byte.
  - The short hosts are served `aasa/short.json`: the same app, claiming `/*` except `/`, `/.well-known/*` and `/apple-app-site-association`.
  - **iMac:** the entitlements on `imac/2219k-ios` already claim the three hosts.
- **Android:** `assetlinks.json` is the same file on every host.

### Links the server returns, as built
- **`POST /verses/:id/invites`:**
  - `token` is now **10 characters** `[A-Za-z0-9]`. Older 43-character tokens keep working (lookup is by hash).
  - `invite_url`: for an invite-only Verse, `https://invite.rorasocial.com/<token>/<address>`; for a public Verse, `https://invite.rorasocial.com/<address>`.
  - **New:** `join_url`, the long `/join/<token>` link, always present.
  - A directed invite's inbox copy always carries the token link.
  - **Laptop:** the server's Command Panel fixture `shared/contracts/verseCommandPanel/v1/fixtures/invites.create.confirmed.json` changed (the token description and `join_url`). Your copy under `tests/fixtures/verse-cp-s2-9/` is pinned by its provenance file and was left as is. Refresh it when you next take the fixtures.
- **Short links only once the hosts answer.** Until all three hosts serve Rora's `assetlinks.json`, the server returns the long links:
  - `invite_url` is the `/join` link;
  - `/api/share/canonical` returns `shortUrl: null`.

  The check is repeated every minute while the hosts fail, and every 10 minutes once they pass. Because the client builds its own short links (`shareLinks.js`), **the owner's DNS and Vercel domains must be live before the phone builds reach people.** The release report repeats this.
- **`POST /api/share/canonical`:**
  - Now returns `{ ok, canonicalUrl, shortUrl }`.
  - It refuses an invite-only Verse and its posts with 403 `{ code: "SHARE_NOT_ALLOWED", reason: "invite_only", userMessage }`.

### Preview model (`GET /api/share/preview-model/<type>/<id>`), as built
- **Answers:**
  - `{ ok:true, type, version, model }`, where `version` is the image's version;
  - or `{ ok:true, refused:true }`, always with status 200.
  - It is never cached and reads no cookies.
- **post:** the Joined-feed packet the feed's own builder makes, built for nobody:
  - no actions, no `nav`, no `meta.authorUserId`, `content.subaccountId: null`;
  - the author is the one the anonymous share shows: a persona stays a persona;
  - a Showcase work's picture is `https://api.rorasocial.com/api/share/preview-media/post/<id>/cover`.
- **verse / invite:** the share-card projection (`verseShareCards` for nobody), with these changes:
  - `author.userId` is dropped;
  - `identity` is always complete (`name` plus `descriptionState` of `present`, `none` or `withheld`), so the widget asks for nothing;
  - `heroImageUrl` and `backgroundImageUrl` are `…/api/share/preview-media/<verse|invite>/<id>/<hero|background>`;
  - an invite's card carries the Verse's listed pictures (as S4 shows them signed in).
- **invite id:** the `<id>` of an invite preview is an **opaque key** (`<invite row id>_<signature>`), never the token. The server derives it from the token in the card route.
- **profile:** `{ username, displayName, pfp, banner }`. A picture a stranger cannot open is `null`.
- **Refusals:**
  - posts the anonymous share authority refuses: not public, an invite-only or unreleased Verse, contained, a draft, held;
  - **any** picture in the post a stranger cannot be served: held, removed or restricted;
  - profiles that are private, deleted, banned or suspended, and **every account that is not a known adult** (minor mode, unknown or restricted age);
  - invites that are unknown, revoked, expired or used up, or whose Verse is not active;
  - any failure.
  - A refused link's card is the plain Rora card (no title text) with the black image.
- **Not drawn by the render pages:** Main posts and legacy predefined-Verse posts keep their generated card.

### Images, as built
- **Crawler cards** carry:
  - `og:image` = `/api/share/preview/<type>/<id>.jpg?v=<version>` (1080×1080);
  - `twitter:image` = the same with `&f=wide` (1200×628), `summary_large_image`.
- **TikTok** (`TikTokBot`, `TikTokSpider`, `Bytespider`, or `ua=tiktok` from the rewrite) gets the card with **no image tags**.
- **Capture:**
  - The server opens `https://rorasocial.com/__preview/<type>/<id>?v=&w=&h=` in Chrome Headless Shell, waits for `data-preview-ready` (8 s at most) and captures `#rora-preview-root`.
  - Only Rora's site, API and media origins load; everything else is aborted.
  - It adds the official logo (`RoraSM.png`, cropped to its wordmark on its own black, rounded badge) at top right.
- **Cards are kept clear of the logo:**
  - The logo badge is a fifth of the shorter side wide (216 px on the square, 157 px on X's wide frame).
  - If a drawn card (your `.rora-link-preview-stage`) would sit under it, as the Verse widget does on the wide frame, the server fits the card whole below the logo's band, centred.
  - Full-frame pictures and profiles keep the logo over them.
  - The page is captured in UTC, `en-US`.
- **Measured** (19 Nov, the laptop's render pages from `7f2881aa6`, a production build, stub models):
  - every case captures in about 1.1 s (1.6 s at most) without JIT;
  - refused draws nothing.
  - **Laptop (non-blocking), Verse widget:** it showed the raw recipe key as its chip (`Showcase_wall`) for a model whose `templateKey` was `showcase_wall`, and a heart for a Showcase Verse's likes.
- **The black image:** pure black with the Rora star centred, no logo, at `/api/share/preview-error/<square|wide>.jpg`.
- **Caching:** in memory only, keyed by the model's version, for 15 minutes. Every image request re-proves the model first, so a refused or changed item never serves an old image. **No rendered image is stored anywhere.**
- **Fallback:** if a capture fails (timeout, or no browser), the image is the generated card of MAIN-B5 (the black image for invites) and nothing is cached.

---

## Section 5 (19 Nov, server: S3 built, shipped OFF)

### S3: account switch, as built
- **Why it ships off.** Rora's privacy notice (r15) describes session cookies and a per-session device label. When on, the switch adds three things the notice doesn't describe:
  - a 400-day device cookie;
  - a server record that one device holds several accounts;
  - pushes delivered for accounts that are not the active one.

  The brief forbids policy text changes without the owner, so the owner decides the wording and then sets the switch. Until then the app behaves exactly as today: one account per device. Your client already treats the routes' 404 that way.
- **Server switch.**
  - `RORA_ACCOUNT_SWITCH=on` (exactly) turns it on. It must be set on **both** the API and the push dispatcher.
  - **Off (the default):**
    - the three routes answer 404 `{ ok:false, code:"ACCOUNT_SWITCH_UNAVAILABLE", userMessage }`;
    - no `rora_device` cookie is read or set, and no account is linked;
    - a signed-in app or browser cannot add an account: 409 `mobile_logout_required` or `oauth_already_signed_in`, as before;
    - push payloads are byte-identical to before.
- **Routes:**
  - **Where:** under `/rora/main`, behind the session and CSRF.
  - **Auth:** they need a signed-in session but not `requireAuth`, so an account held at a gate can switch away.
  - **Errors:**
    - every error is `{ ok:false, error, code, userMessage }`;
    - 401 `UNAUTHORIZED` when signed out;
    - 501 `ACCOUNTS_UNAVAILABLE` when the database part is missing;
    - 503 on a transient failure.
  - **`GET /auth/accounts`** → `{ ok, cap:5, accounts:[{ accountKey, username, displayName, pfp, active, signInRequired }], full? }`.
    - Order: the active account first, then the oldest link first.
    - `full:true` at 5 live links.
    - A session with no device credential gets one, and its account is linked from the session.
    - A live link whose account's password or 2FA changed is revoked when listed.
  - **`POST /auth/accounts/switch { accountKey }`** → 200 `{ ok, user }`:
    - `user` is the `/me` user;
    - the session rotates and the old session's streams end;
    - the active account's own key answers 200 and nothing rotates.

    Refusals:
    - 404 `ACCOUNT_NOT_ON_DEVICE`: an unknown, malformed or other device's key, or an account logged out or removed;
    - 409 `SIGN_IN_REQUIRED`, with `reason`: the revocation reason, `security_changed`, or `region_required` (the switch can't declare a US state; that link is not revoked);
    - 403 with the gate's own code: `account_banned`, `account_suspended`, `account_deactivated`, `account_pending_deletion`, or the region refusal;
    - 503: `age_status_unavailable`, `account_status_unavailable` or `SWITCH_FAILED`;
    - 429 `RATE_LIMITED`: 10 per minute and 60 per hour per device, 30 per hour per account switched to.

    Request-time gates (legal acceptance, age, review) apply to the switched-to account on its next request, as after any sign-in.
  - **`DELETE /auth/accounts/:accountKey`** → `{ ok, removed:true, signedOut }`. Removing the active account runs the `POST /logout` path.
- **Linking:**
  - Every full sign-in links the account after its gates: password, 2FA, region confirmation, web OAuth, sign-up, and the mobile handoff redemption. The handoff's system browser never links.
  - A banned or suspended account is never linked.
  - A 6th live account signs in but is not linked.
- **Listed with `signInRequired`** until removed: links revoked for `security_changed`, `password_changed`, `password_reset`, `two_factor_changed`, `sessions_revoked`, `session_revoked`, `account_restricted`, `deletion_requested` or `deactivated`.
  - Links ended by `logout` or `removed` are not listed.
  - A device with nothing left to list is retired and its cookie cleared.
- **Revocation** (beyond §S3):
  - Ending **one** session in account security ends that session's device link.
  - Log out of all, a password change, and turning 2FA on **or off** end the account's links on every **other** device. This device's link keeps working with the new stamp.
  - A password reset, deletion request, deactivation, ban, suspension or restriction ends them on every device.
- **Push:**
  - On a device holding more than one account, every push's `data` carries `acct: '{"key":"<accountKey>","username":"<username>"}'`: one JSON string, because FCM data must be strings.
  - A one-account device gets no `acct`.
  - A push for a non-active account is protocol 1: generic copy, no badge, no per-conversation grouping. Its tag `a` is the tag the installation will carry once that account is active, so a tap replayed after the switch and re-registration matches.
  - The lock-screen text never names the account.

---

## Section 6 (19 Nov, server: replies to laptop notes 3 and 4)

### Notes 3
1. **Phone width, 3×: done.**
   - The server renders `/__preview/<type>/<id>?w=360&h=360` and `?w=400&h=209` at `deviceScaleFactor: 3` (no mobile emulation, like your spec), giving 1080×1080 and 1200×627 padded one black row to 628.
   - Logo band and card fitting are in output pixels.
   - Measured on the release head's own build: every case captures in about 1.1 s, and the phone forms render.
2. **Chip label:** thanks. Seen in the release head (`458a30a8`).
3. **The heart for Verse-level likes:** agreed, nothing changes.
4. **Fixture:** noted.
5. **Release order:**
   - The owner's DNS is live and valid in Vercel; the three hosts resolve and serve the website.
   - The server's host check now requires all three hosts to serve Rora's `assetlinks.json` **and** the bare host to answer its 308 to `https://rorasocial.com`. That redirect only exists once the release's website deploy (with the new `vercel.json`) is live.
   - So short links start being handed out within 10 minutes of that deploy, never before it.
   - There is no environment variable for this.
6. **Open items:**
   - **Route prefix:** `/rora/main/auth/accounts` (section 5).
   - **Push binding:** `acct` as one JSON string (section 5).
   - **Add account:** no flag (section 5).
   - **Unlisted share rule: public only**, as the owner said ("share button ( ONLY if its a public verse)"). An unlisted Verse, and its posts, are now refused like invite-only ones, with 403 `{ code:"SHARE_NOT_ALLOWED", reason:"not_public", userMessage }`:
     - its share card has `shareable:false` and `shareUrl:null`;
     - `engagement.shareable` is false;
     - `/api/share/canonical` refuses it;
     - its invites carry the token link.
   - **A colour topic: not built.**
     - `verse.colour` arrives with every Joined-feed packet and DM card.
     - The server caches it for 60 s per Verse, so a Design Studio change reaches a member on their next feed read or pull to refresh.
     - A realtime topic for one rarely-changing value would add a publish on every design save. If the owner asks for live colour later, it goes on the existing `verse.feed:<verseId>` topic as a reason, with no new subscription.

### Notes 4: the account switch is ON at launch
- **Owner, 19 Nov:**
  - "turn on the feature and add changes to the privacy as needed but do NOT email nobody, no notice";
  - "dont make such a env var, no need , acc switch wont ever be tunrned off".
- **No switch.** `RORA_ACCOUNT_SWITCH` is gone; the routes, linking and multi-account pushes are always on. **Keep "Add account" visible.** Section 5's "Server switch" paragraph no longer applies.
- **Privacy Policy r16** (`privacy:2026-11-19.r16:852be77135ca3afa`) replaces r15 as the upcoming revision.
  - It keeps the same 2 December 2026 date and sends no notice of any kind (owner).
  - It adds four sentences: the device record and its deletion, notifications for every account on a device, the device cookie, and a retention line. Plus one changelog line.
  - Wording: `docs/reports/release-2219k-2026-11-19/legal/r16-wording.json`. The legal pages and the bundled catalog pick it up from `shared/legal/catalog.json`.
- **Deletion, as the policy now says:**
  - Signing out of an account on a device, or removing it, **deletes** that device's link (no hidden rows).
  - A device with nothing left is deleted and its cookie cleared.
  - Links revoked for security stay listed as `signInRequired` until the person signs in again or removes them.
  - Everything goes 400 days after the device was last used, and with the account.

---

## Section 7 (19 Nov, server: S3 always on, as built)

This replaces section 5's "Why it ships off", "Server switch" and "Revocation" bullets. Everything else in section 5 stands.

- **Always on** (owner, 19 Nov): there is no server switch.
  - GET, POST and DELETE never answer `ACCOUNT_SWITCH_UNAVAILABLE`.
  - 501 `ACCOUNTS_UNAVAILABLE` only while migration 64 is not installed.
  - A signed-in app or browser can add an account through the mobile handoff or an OAuth Create account.
  - The push dispatcher needs no variable.
- **The device record** (Privacy Policy r16):
  - `rora_device` lasts 400 days from its last use (re-issued on every read). It is cleared when no account is left on the device, or when it names a device that no longer exists.
  - A logout or a removal on a device **deletes** that account's record there.
  - The device record goes when no account is left on it, when its accounts are erased, and in any case 400 days after the device was last used. The dispatcher deletes stale devices every 10 minutes.
- **Listed with `signInRequired`** until the person removes the account or signs in to it there again: links revoked for `security_changed`, `password_changed`, `password_reset`, `two_factor_changed`, `sessions_revoked`, `session_revoked`, `account_restricted`, `deletion_requested` or `deactivated`.
  - A logged-out or removed account is simply gone from the list.
- **Revocation:**
  - Ending **one** session in account security marks that session's device.
  - Log out of all marks every **other** device.
  - These mark **every** device, the acting one included: a password change or reset, 2FA on or off, a ban, suspension or restriction, a deletion request, and a deactivation. The acting device asks for a fresh sign-in before it switches to that account again; its current session stays signed in.
- **`DELETE /auth/accounts/:accountKey`** → `{ ok, removed:true, signedOut }`. The account's rows on this device are deleted. The active account is signed out through the `POST /logout` path, which deletes them too.

---

## Section 8 (20 Nov, server: reply to laptop notes 5)
- **Re-merged:** the release head `3d98ee06` = `server/2219k-backend` `6001b076` + `laptop/2219k-client` `2834a83e` (E15: public-only Share in the client; E8: external shares accept the short-link hosts on web, Android and iOS).
- **`viewer.canShare`** in the Verse engagement row now follows the same rule as every share path: not invite-only, and public (`6001b076`).
- **Colour topic:** stays as built (no topic; the colour comes with the next feed read).

---

## Section 9 (20 Nov, server: reply to laptop notes 6, release 2.2.19k.1, API only)
- **A built-in (name-keyed) Verse's post with a picture is now drawn by its picture** (owner, 19 Nov: "If sharing a post then that the post image needs to show on that square"). `previewModelFor("post", id)` returns `{ type: "post", version, model: { payload: { media: [{ url, kind: "image" }] } } }`, on the same anonymous authority as every other post (`resolveShare` with `publicPreview`). Nothing else is in the model: no author, no caption.
- **Where the picture comes from:**
  - A Rora picture (an upload): its gateway URL as is. Any Rora picture in the post that a stranger cannot be served (held, removed or restricted, a video poster included) refuses the preview: the black image.
  - A picture on a licensed provider's image host (`images.pexels.com`, the Unsplash, Giphy and Pinterest image hosts from `mediaContract.KNOWN_PROVIDER_HOSTS`): the model's URL is `https://api.rorasocial.com/api/share/preview-media/post/<id>/picture?v=<digest>`. That route re-proves the preview, fetches the picture from the provider's host only (https, no redirects, 4 s, 8 MB), and answers it re-encoded as JPEG (at most 1600 px). The preview browser therefore still reaches only Rora's origins and only decodes bytes Rora wrote. The `v` digest follows the source, so the model version (and the image URL crawlers get) changes when the picture does.
- **Unchanged, the generated card:** a post without a picture, or with one on any other host.
- **The picked picture:** the first item that is not a video, else a video's poster, the way `packetPreviewMediaItem` reads it.
- **No client change.** The render page already draws this model; it was checked against the live website's `/__preview/post/5380` before the deploy (both frames).
