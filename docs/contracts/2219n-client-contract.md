# 2.2.19n client contract (server ↔ laptop ↔ iMac)

Owner list of 20 Nov 2026 (N1–N27), server brief S1–S10 plus addendum 1. **Server branch:** `server/2219n-backend`
(from `main` `e5da78c2`). **Client:** `laptop/2219n-client` `a8ec789d1`.

This file is the contract. Each change after this first push is a **new dated section at the end**. A section is never
silently edited. Where a value is marked *pending*, a later section fills it in.

Conventions (unchanged from 2.2.19k):
- Every route sits behind the session cookie (`connect.sid`) and the CSRF double-submit unless it says *public*.
- The phone app uses the same cookie session as the website (its own cookie jar). There is no app token anywhere below.
- Errors keep `{ ok:false, error, code }`, with `userMessage` where a person reads it.
- **A `null` count means "no answer"** (the client keeps its own number), never 0.

---

## Section 1 (20 Nov, first push)

Status key: **building** = these names are final and the server is building them now; the client can rely on them.
Each later section says when an item is built, and the receipt says when it is live.

### S1. Unread counts per account (N12–N14): building

`GET /rora/main/auth/accounts` (unchanged otherwise):

```jsonc
{ "ok": true, "cap": 5,
  "accounts": [{ "accountKey": "…", "username": "…", "displayName": "…", "pfp": "…", "active": true,
                 "signInRequired": false,
                 "unread": { "notifications": 3, "messages": 12 } }],   // NEW, on every account
  "full": true }                                                          // unchanged: present only at the cap
```

- `unread.notifications` = that account's unread inbox **activity** (no DMs): `unreadInboxV2(userId).activity`, the
  number its inbox badge shows minus messages.
- `unread.messages` = that account's unread **messages** (not threads), Main DMs plus Look Into, leaving out closed and
  muted DMs. It is computed by the same function as S5's `messageCount`, so the two are always equal.
- Both are filled for every account, the active one included. An account with `signInRequired` gets `0`s. A count the
  server could not read is `0` (logged, never a failed list).
- **Correction:** the route had **no rate limit** (not "one to fit"). It gets one now: **40 per 60 s per signed-in
  account** (`auth-accounts`), which covers focus + 60 s polling + 10 s polling while the sheet is open. Over it: 429
  `RATE_LIMITED` with `userMessage`; the client keeps the last list.
- Counts only, never content, and only for accounts already linked to this device.

### S2. Logout that switches (N15): building

`POST /rora/main/logout` with body `{ "switchToNext": true }`:

1. The current account is signed out **exactly as today** (session row deleted, push detached for this session, this
   device's link to the account ended).
2. The next account: this device's other **live** links (not `signInRequired`), **most recently used first**
   (`account_device_links.last_used_at`). The first that passes every gate the switch route applies (security stamp,
   ban/suspension, deactivation, pending deletion, region) is chosen; a refused one is skipped, not reported.
3. Its session starts on a **new session id** (a fresh `connect.sid` on this response, web and app alike).

Answers:
```jsonc
{ "ok": true, "switched": true, "account": { "accountKey": "…", "username": "…" }, "user": { /* the /me user */ },
  "message": "Successfully logged out :)" }
{ "ok": true, "switched": false, "message": "Successfully logged out :)" }   // no live account to go to
```
- `user` is included (the client need not read `/me`, but may).
- Without the flag (or `false`), the answer is unchanged: `{ "message": "Successfully logged out :)" }`.
- **Correction:** the switch route is `POST /rora/main/auth/accounts/switch { accountKey }` (not `/:key/switch`).
- A failed sign-out is unchanged (503 `logout_incomplete`, retry); nothing switches then.

### S3. "Create or log into existing account" adds the account (N9–N11): building

1. **`intent=add_account`** is accepted by:
   - the website's OAuth start routes (`/rora/main/auth/oauth/{google,discord,apple}/start?intent=add_account`):
     - an identity with a Rora account **signs in** to it;
     - a new identity **continues into account creation** exactly as `intent=signup` does (the same eligibility and
       country gates), even while another account is signed in on this device;
   - `POST /rora/main/auth/mobile-trial/attempt` (the app's browser hand-off): the same two outcomes, instead of today's
     400 `mobile_intent_unsupported`.

   Either way the new or existing account is **linked to this device** when its sign-in completes.
2. **`deviceLink`** on every sign-in and sign-up answer: `"linked" | "full" | "failed"`.
   - Answers that carry it: password login, two-factor verify, the state (region) confirm,
     `signup/complete-profile`, `oauth/complete-profile`, `mobile-trial/redeem`.
   - `"full"` = this device already holds 5 accounts (show "This phone already has 5 accounts"); `"failed"` = not linked
     for any other reason (restricted account, store error). The sign-in itself stands in every case.
   - An answer that is a step, not a completed sign-in (the 2FA challenge, the region question), has no `deviceLink`.
3. A test: with account A signed in on a device, account B signs up through the normal sign-up; the device list shows
   both, and switching works both ways (`tests/release2219nAddAccount.test.mjs`).

### S4. Mute a DM (N19); Close, Block and Report confirmed (N17, N18, N20): building

**Migration 65 (pre-approved):** `main_message_participants.muted_until timestamptz NULL`, per person per thread.
`NULL` = not muted; `'infinity'` = until I unmute. Plus a read for the totals that leaves muted threads out.

Routes (the caller's own seat only; the same limit as close, `msg-thread` 20 per 60 s):
- `POST /rora/main/messages/threads/:threadId/mute { "duration": "15m" | "1h" | "8h" | "1d" | "1w" | "forever" }`
  → `200 { "ok": true, "mutedUntil": "<ISO>" | "forever" }`
- `DELETE /rora/main/messages/threads/:threadId/mute` → `200 { "ok": true, "mutedUntil": null }`
- 404 `thread_not_found` when the caller has no seat; 400 `invalid_mute_duration` for another value.

Payloads: every thread the caller receives carries `mutedUntil: null | "<ISO>" | "forever"` (the list, one thread). A
mute whose time has passed reads `null`. **Correction:** realtime thread events carry no thread payload (they only
tell the client to re-read), so the field arrives with the re-read.

While muted:
- **No push** for messages in that thread to the muting person. Applied when the push is **sent** (the dispatcher's
  check), not when the notification is created, so the thread still appears in the inbox and a notification that
  arrived before the mute still opens. *Note:* the push dispatcher runs this check too, so it is redeployed with the API.
- **Left out of:** S5 `messageCount`, the push badge (`badgeTotal`) and S1 `unread.messages`.
- **Kept:** the thread's own `unreadCount` in the list, realtime delivery (the open chat updates), and calls.

Close, Block and Report, confirmed against the code (no server change):
- **Close:** hides the DM from the closer only; the other person keeps it and is not told. A new message from them or
  "Talk To" reopens it with its history. When both have closed it, it is deleted. *One gap found:* **forwarding** a
  message into a DM the other person closed does not reopen it for them (a new message does). Not changed here.
- **Block:** both ways: no messages (403 `blocked_user`), profile unavailable, hidden from each other's search,
  friendship ended both ways, no notifications either way, the blocked person is not told, and the DM stays in both
  lists with its history. All as the confirmation says.
- **Report (`user_profile`):** one per reporter (a second answers 409 `report_duplicate`); it neither blocks nor closes.
  *Note:* severe reasons or many reports can put the profile under review, which is moderation, not the reporter's
  action.
- *Existing gap, not changed here:* a **restricted** conversation's unread messages still count in the totals.

### S5. The Messages button's count (N6): building

`GET /rora/main/messages/unread-summary` gains `messageCount`; every other field is unchanged.
- **Correction:** the existing `direct` and `lookInto` already count **messages**, not threads (their functions are
  named for threads). `total = direct + lookInto`.
- `messageCount` = unread messages across Main DMs and Look Into, leaving out closed DMs (already) and **muted** ones.
  It equals S1's `unread.messages` for the active account. The client caps it at 99 ("+99").

### S6. Reader views at once (N2): building

- **Route confirmed:** `POST /verses/posts/:postId/view` works for Reader works from the Joined feed and from inside the
  Verse (the A16 proved it: 200, 0 → 1). No new route. It answers `{ ok, viewed, viewCount }` and counts once per
  person per post, ever.
- **`viewerViewed`:** `engagement.views` becomes `{ "count": 210, "viewerViewed": false }` everywhere the engagement
  object appears: the Joined feed packet `payload.engagement`, the single and DM packets, the Reader work, the Showcase
  work, and `/rora/main/content/counts`. It is left out for a signed-out reader (the public wall).
- Showcase works keep their own route too (`POST /verses/:id/showcase/works/:workId/view`); either counts once.

### S7. One true number everywhere (N3): building

1. **Outside shares** (addendum 1's body): `POST /rora/main/feed/share/external`
   `{ contentId: <post id>, contentType: "verse-post", channel: "copy_link" | "share_to" | "instagram" | "tiktok" | "x" | "discord" }`.
   - A post of a public Verse is counted once per person, post and channel in 10 minutes.
   - The increment is checked; a failed one answers 500 (and the dedupe is released).
   - Answers: `{ tracked: true, shareCount }`; a repeat within 10 minutes `{ tracked: false, deduped: true, shareCount }`.
     `shareCount` is the post's exact count after the call (or `null` if it could not be read).
   - Refusals unchanged: 403 `SHARE_NOT_ALLOWED` (invite-only or not public), 404 when the sender may not read it.
   - `contentType: "verse"` (a whole Verse) is unchanged.
2. **In-app share:** `POST /rora/main/feed/share` of a post also answers `shareCount` (the fresh count, or `null`).
3. **Comments, one definition:** every **visible** comment, replies included (a reply under a hidden comment is not
   counted). The same count in the Joined feed, the Reader runtime (`discussion.total` becomes this number too) and the
   Showcase runtime (migration 66, `post_engagement_v2`).
4. **The Aesthetic Verse's own feed** (`GET /verses/feed`) returns `like_count`, `comment_count`, `share_count` and
   `view_count` from the same read.
5. **`/rora/main/content/counts`:** per post, `engagement` with stars or likes, comments, shares, views (with
   `viewerViewed`) and saves, all from the canonical read, as the 2.2.19k object (contract 2.2.19k S1.1).

### S8. Verse Hub › Joined cards show their heroes (N4): building

`GET /rora/main/verses/hub` joined rows gain the same picture fields as `/verses/mine`'s joined rows:
`showcase: { heroImageUrl, backgroundImageUrl, … }`, `hero_type`, `hero_value`. Listed pictures follow 2.2.19k S4; a
picture no one could be served is `null`.

### S9. Link previews (N23–N25): building

- **The logo:** the official logo file with its black made **transparent** (each pixel's coverage recovered from the
  black, nothing redrawn), with a soft drop shadow, **no box**. Same place and size, every frame (square and wide),
  every type. The black image (a refusal) is unchanged: the star on black, no logo.
- **The profile model's `banner`** is resolved as the picture is, so a stored banner reaches the render page (still
  `null` when a stranger may not see it). The share payload's `bannerPicture` and `backgroundImage` are resolved the
  same way.
- `PREVIEW_RENDER_REVISION` = `"2219n"`: every cached preview redraws.

### S10. The Verse preview's info sheet (N26): building

`GET /verses/preview/:slug` → `preview.verse` gains:

| Field | Meaning |
|---|---|
| `recipe_key` | `"showcase_wall"`, `"reader"`, `"channel_hub"`, `"aesthetic"` (built-in Aesthetic Verse), … or `null` when unknown. From the Verse's compiled recipe, never `template_key` |
| `created_at` | ISO |
| `member_count` | active members |
| `post_count` | visible posts or works |
| `last_activity_at` | ISO or `null` |
| `like_count` | the Verse's **own** likes (the Verse engagement count), not the sum of post likes |
| `join_mode` | `"public"`, `"link"` (unlisted) or `"invite_only"` |

`visibility` is already there. `preview.stats` keeps its current fields.

### Legal

Mute stores one time per person per conversation. It is a setting about the user's own notifications and adds no new
data category, so the policy's messaging section covers it; no policy line is proposed. Any bound file the server
changes is re-recorded in `shared/legal/release.json` by the server.

---

## Section 2 (20 Nov, server: S1–S10 built on `server/2219n-backend`; migrations 65 and 66 applied)

Everything in Section 1 is built. **Live after the API deploy** (the receipt names it); until then the 2.2.19m API answers
as today, and the client's fallbacks hold.

**Migrations, applied to production 20 Nov 17:21Z** (pre-approved), each verified as the runtime identity and read
through the API's own client (D-066):
- **65** `main_message_participants.muted_until` (+ `main_unread_alert_count_v1`): 0 seats muted; with nothing muted the
  alert total equals today's total.
- **66** `post_engagement_v2` (v1 + `viewed_by_me`; comments with their visible replies): agrees with v1 on likes,
  shares and views for the newest posts. v1 stays for rollback.
- Both are additive: the 2.2.19m API live now is unaffected.

Corrections and details found while building:
1. **S4 404:** a thread the caller has no seat in answers `404 { message: "Thread not found" }` (the same answer as
   close), not `code: thread_not_found`. After the deploy, a 404 means "not your conversation", not "not deployed".
   Other refusals: `400 { ok:false, code:"invalid_mute_duration", userMessage }`; `500 { ok:false, userMessage }`.
2. **S4 answers** also carry `threadId`: `{ ok:true, threadId, mutedUntil }`.
3. **S4 group threads** can be muted too (the same per-seat rule); the client offers it for DMs only, which is fine.
4. **S2:** the answer's `user` is the `/me` user (media projected), the same object the switch route returns.
5. **S3 `deviceLink`** is present only when the sign-in reached the link step. A sign-in that stops at the 2FA
   challenge or the region question has none; the step that finishes it (2FA verify, region confirm) carries it.
6. **S3 OAuth `add_account` while signed in on the website:** an existing identity signs in to it (the session moves to
   that account and it is linked); a new identity goes to profile setup; the session moves only when the profile is
   completed (`oauth/complete-profile`, `deviceLink` there).
7. **S6:** `viewerViewed` is absent (not `false`) for a signed-out reader and when the server falls back to cached
   counts; `/rora/main/content/counts` also gives it per item as `viewerViewed` next to `engagement`.
8. **S7.1:** a repeat within 10 minutes answers `{ tracked:false, deduped:true, shareCount }`. A failed increment
   answers 500 and does not hold the 10 minutes, so a retry counts.
9. **S7.3:** `GET /verses/feed` items' `like_count`, `comment_count`, `share_count` and `view_count` come from the same
   read; when that read is unavailable the candidate query's own counts stay (never zeros).
10. **S8:** the hub's joined rows carry `showcase`, `hero_type`, `hero_value` for user-made Verses only (built-in Verses
    keep their template card's `visuals`).
11. **S10:** `recipe_key` is lowercase; for a built-in Verse it is `"aesthetic"` (any `aesthetic*` template) or its
    template key; for a user-made Verse without a compiled recipe it is `null` (the sheet says "A Verse").
    `post_count` is `null` when the count is unavailable (more than 5000 posts fails closed); `like_count` is `null`
    when the Verse engagement read fails.

---

## Section 3 (20 Nov, server: live)

Everything in sections 1 and 2 is **live**: API from 17:49Z (`4689ed29`), push dispatcher from 17:52Z, website from
17:54Z (`dpl_HfEVSQsG…`). Migrations 65 and 66 since 17:21Z. Phones build from `main` (`release/2.2.19n` + the freeze
record). Receipt: `docs/reports/release-2219n-2026-11-20.md` §4.
