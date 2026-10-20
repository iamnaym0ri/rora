# MAIN-B5 server contracts

Server-owned contracts for Rora Main Refinement Batch 5, with stable IDs. Each one names its routes, payloads, error mapping and limits. The source is on `server/main-batch5`; the commit implementing each contract is listed in [the server index section](index.md#server).

**Status:** implemented in source and covered by isolated tests. None is deployed: production runs R2 `4bc50183` until the owner applies the B5 release proposal. **C5-6.1, C5-1.4 and C5-1.5 need their migrations (D1, D2, D3) applied before the backend deploy, as do C5-14.2 (D5, sensitive, owner-approved), C5-6.7 (D6, sensitive) and C5-11.6 (D7). C5-12's Aesthetic change is the sensitive data step D4, owner-approved for the release grant. C5-9.15 and C5-9.16 need the website deployed from R. The C5-6.3 and C5-1.5 portal screens need `backend-logic/priv-portal-dist` rebuilt from `rora-admin-portal` before R is cut (see release step A1).**

**Review corrections (iMac review of `bf9bbc79`, #332):** R1 is in C5-1.5, R2 in C5-6.3, R3 in C5-9.1/9.2, R4 in C5-9.2/9.3 and R5 in C5-6.1 (D1). Each is noted inline.

**Conventions:**
- Every error body keeps its existing `error` text. `code` fields are additive and stable.
- IDs are never interchangeable: post IDs are `rora_posts.id`, comment IDs are `rora_comments.id`, report IDs are UUIDs, and Verse IDs are `verses.verse_id`.
- U3 applies: test only with isolated fixtures.

---

## C5-6.1 Report reasons (B5-06.3)

`GET /rora/main/moderation/report-reasons` (signed in) returns `200` with `Cache-Control: private, max-age=300`:

```json
{ "reasons": [ { "code": "spam", "label": "Spam", "detailsRequired": false }, … ],
  "detailsMinLength": 4, "detailsMaxLength": 2000 }
```

The reasons, in the owner's order:

| # | Label | `code` | Notes |
|---|---|---|---|
| 1 | Spam | `spam` | |
| 2 | Harassment or bullying | `targeted_harassment` | |
| 3 | Hate speech | `hate_speech` | **new** |
| 4 | Violence or gore | `violent_content` | **new**. Not hard policy: it does not quarantine on arrival. |
| 5 | Nudity or sexual content | `adult_policy_violation` | |
| 6 | Child sexual abuse material (CSAM) | `csam` | Hard policy (unchanged): the subject is quarantined at once |
| 7 | Self-harm or suicide | `self_harm` | |
| 8 | Copyright or intellectual property | `copyright` | |
| 9 | Misinformation | `misinformation` | |
| 10 | Other | `other` | `detailsRequired: true`, at least 4 non-blank characters |

- Older codes (`credible_threat`, `doxxing`, `illegal_content`, `impersonation`, `coordinated_abuse`) stay valid for existing callers and moderators. Main simply doesn't offer them.
- **Schema dependency:** `backend-logic/scripts/sql/MAIN_B5_2026-10-17_report_reason_categories.sql` widens `content_reports_reason_code_check` to accept the two new codes.
  - Apply it **before** the backend deploy. If the backend is deployed first, a report in those two categories returns `503 report_unavailable` and is not stored.
  - Proven on disposable PostgreSQL 17.6 (9 checks). Rollback: `….rollback.sql`.
  - **R5:** the catalog change commits first; validation runs in a second transaction under `SHARE UPDATE EXCLUSIVE`, so writers aren't blocked. The proof observes the lock mode.

## C5-6.2 Submit a report (B5-06.3/06.4/06.6, B5-06.1 server side)

`POST /rora/main/moderation/report`. The body is unchanged: `{ subject_type, subject_id, origin_architecture, verse_type?, reason_code, details?, subaccount_id? }`. Every Main item with a Report action uses this one route (B5-06.6).

| Status | `code` | Meaning, and the suggested client outcome |
|---|---|---|
| 201 | — | `{ reportId (UUID string), status: "open", autoActioned, reviewAutomationPending? }`. Toast "Report sent" and close the overlay |
| 400 | `validation_error` | Schema refusal (unknown subject type, oversize details). Keep the input |
| 400 | `invalid_report_reason` | Unknown reason code |
| 400 | `report_details_required` | Other with fewer than 4 non-blank characters. The server enforces what the overlay already shows |
| 400 | `invalid_report_target` | Malformed post ID |
| 400 | `report_own_content` | The reporter's own content |
| 404 | `report_target_not_found` | The content no longer exists |
| 409 | `report_duplicate` | Already reported by this account. `error` is still exactly "You have already reported this content", so existing clients keep working |
| 429 | `report_rate_limited` | 10 reports per 5 minutes per account, with `Retry-After: 300` |
| 503 | `report_unavailable` | Lookup failure, or the release-order CHECK case. Safe to retry; nothing was stored |
| 500 | `report_failed` | Unexpected. Nothing is claimed as stored |

**B5-06.1 (server side):** the route does bounded, awaited work only:
- a target read, a duplicate check, a state read and one insert;
- then the threshold automation, which can't fail the report once it is stored.

It has no streaming, polling or unbounded loop, so it can't hold the app. The freeze on tapping Report is client-side (android leads). Server evidence: the route tests in `mainBatch5Reports.test.mjs` and `mainBatch4Reports.test.mjs`.

## C5-6.3 Admin portal Reports (B5-06.5)

`GET /reports` (the portal API) gains:
- **`groupBy=reason`:** adds `reasonCounts: [{ reasonCode, count | null }]` for every reportable code, under the same `status` and `subjectType` filters. `null` means unread, never zero.
- **`context` on every row:** `{ post: { id, postType, createdAt } | null, comment: { id, postId } | null, verse: { verseId, name, slug, isPredefined } | null, author: { userId, username } | null, reporter: { userId, username } | null }`.
  - Coordinates only: no post text, caption or media.
  - A context lookup failure gives `context: null`, never a failed list.

`POST /reports/:reportId/decide` takes `{ decision: "remove" | "keep", note?: string ≤ 1000 }`:

- **remove** (needs `remove_content`):
  - removes the reported post or comment through the same path as `/actions/remove`: guards, held admissions, the `removed` moderation event and the `content_removed` decision audit;
  - uses the report's reason code;
  - if the subject has no moderation state yet, one is created first, never replacing a concurrent row;
  - then resolves **every** undecided report on that subject as `resolved_action`.
  - Allowed for posts and comments only; other subjects return `400 report_subject_not_removable`.
- **keep** (needs `resolve_report`):
  - resolves only this report as `resolved_no_action`; the content stays;
  - refuses with `409 child_safety_workflow_required` for a `csam` report;
  - refuses with `409 subject_held_decide_in_queue` when the subject is currently held. Clearing a hold stays on the queue item and its guards.
- **Errors:**
  - `400 invalid_report_decision | invalid_note`;
  - `404 report_not_found | report_subject_not_found`;
  - `409 report_already_decided` (guarded update: a decided report is never rewritten);
  - plus the removal guard's own codes (`child_safety_case_open`, `child_safety_restricted`, `child_safety_state_unavailable`).
- **Response:** `200 { decision, report, updated?, resolvedReportIds }`.
- **Claimed first (R2):**
  - **Remove** transitions the report out of its undecided status (a guarded update) **before** any effect. A concurrent or stale Remove or Keep that loses gets `409 report_already_decided` and does nothing.
  - If the removal then fails, the claim is given back and the report is undecided again.
  - **Keep** is a single guarded transition. A stale Keep whose content a concurrent Remove took down also gets `409 report_already_decided`.
- **Recorded:** `content_reports.status`, `resolved_by` and `resolved_at`, plus the privileged audit `report_resolved` with `{ decision, reasonCode, subjectType, subjectId, resolvedReportIds, note }`.

**Fix included:** the portal route allowlist only admitted numeric report IDs. Since `content_reports.id` is a UUID, the portal's existing Resolve and Escalate on a real report never reached the router. UUIDs and `decide` are now admitted.

**Portal UI (`rora-admin-portal`):**
- reason chips with counts that filter the list, and counts in the reason select;
- columns: Reason · Reported content (with author) · Verse · Reporter · Status · Reported · Actions;
- Remove and Keep with a confirm dialog and a decision note; Escalate is kept;
- Action Taken and No Action remain for non-post subjects;
- the new reason labels.

## C5-1.5 Report bug on a failed delivery (B5-01.5)

`POST /rora/main/moderation/bug-report` with only `{ failure: {…} }`. The ordinary report, with `title`, `description` and `category` required, is unchanged.

| Field | Rule |
|---|---|
| `operationType` | `comment_create`, `comment_edit`, `reply_create`, `reply_edit`, `discussion_message`, `main_message`, `message_attachments`, `share` or `other` |
| `operationId` | `[A-Za-z0-9_.:-]{1,128}`, the reliable-action operation ID of the failed attempt. **Idempotency key** |
| `surface` | `[A-Za-z0-9_.:-]{1,64}`, for example `joined_feed.comments`, `profile.comments` or `messages.thread` |
| `errorClass` | `network`, `timeout`, `offline`, `server`, `rejected`, `uncertain` or `client` |
| `outcome`? | `failed` or `uncertain` |
| `httpStatus`? | 100–599 |
| `errorCode`? | token ≤ 64 |
| `attempts`? | 0–50 |
| `appVersion` | token ≤ 32 |
| `buildId`? | token ≤ 64 |
| `platform` | `ios`, `android` or `web` |
| `targetType`? | `post`, `comment`, `reply`, `message`, `thread` or `work` |
| `targetId`? | token ≤ 64 |
| `occurredAt`? | ISO-8601 UTC |

- The object is strict: an unknown field gives `400 validation_error`.
- **Content policy:** the existing bug-report policy keeps client context to shapes and bounded identifiers. No comment, reply or message text is accepted: every field is a closed vocabulary, an identifier or a number.
- **Server-composed report:**
  - title `Delivery failed: <operation> (<surface>)`;
  - a structured description;
  - category `dm_failure` for message and share operations, `feature_broken` otherwise;
  - `affected_area` = the surface;
  - `attachments.failure` = the object.

  Typed `title`/`description`/`category` fields, if sent, take precedence.
- **Responses:**
  - `201 { reportId, message }`: show the toast "Reported";
  - `200 { reportId, duplicate: true, message }`: the same account already reported this operation ID, including a **concurrent** copy (R1). Also show "Reported".
    - One report per account and operation ID is enforced **at the write**, by the unique index `bug_reports_failure_operation_uidx` (migration D3).
    - The losing copy hits that index before any event is written and is answered with the winning report.
  - `400 validation_error | invalid_bug_report`;
  - `429 bug_report_rate_limited` (`Retry-After: 3600`; 5 per hour per account, shared with ordinary bug reports);
  - `500 bug_report_failed`.
- Bug Reports in the admin portal shows a "Failed delivery" panel with these fields.

## C5-9.1 Send a Verse post to friends (B5-09.5/09.6)

`POST /rora/main/feed/share`. The body is unchanged: `{ friendId, contentId, contentType: "verse_post" }` plus the `Idempotency-Key` operation header.

**Why only Aesthetic worked:** the route refused every recipient who didn't hold a seat in the post's Verse (`403 share_recipient_verse_access_denied`). Every account holds an Aesthetic seat, but almost no friend holds a seat in anyone's other Verses. Read-only evidence, 2026-10-17:
- account 28: 4 of 5 friends hold an Aesthetic seat; in 45 of its 46 other Verses, 0 or 1 of 5 do;
- account 30: 2 of 2 in Aesthetic, 1 of 2 in Verses 140, 303 and 306.

**Now:**
- Any current friend may receive a Verse post. A friend without a seat gets a card for their position (C5-9.2).
- **Still refused:**

  | Who | Response |
  |---|---|
  | A recipient who holds a seat but may not read the post (held, blocked, mature for a minor) | `404 { error: "Content not found" }` |
  | A private author's post, whether or not the recipient holds a seat (R3) | `403 share_recipient_post_access_denied` |
  | A non-friend | `403 share_recipient_not_friend` |
  | A block between sender and recipient | `403 blocked_user` |
  | A sender who can't read the post | `404` |
  | A group thread | `400 share_friend_required` (unchanged) |

- **Multi-select:** one reliable send per recipient, each with its own operation ID and the exact original body. Show "Sent" when every selected recipient is acknowledged; report a failure per recipient (§1 pattern). The server stores only a reference: the message body is "Shared a post with you." and the meta never copies text or media.
- **Profile Verse shares** (`contentType: "verse"`) keep their recipient access gate.

## C5-9.2 The DM post card per viewer (B5-09.7/09.8/09.9/09.10)

Every message read builds the card again for the reader, through the Verse read rule. `meta.sharedContent.access` is one of the four values below.

| `access` | Who | `sharedContent` |
|---|---|---|
| `member` | Holds a seat and may read the post | The full post card, as before (`contentId`, `text`, `media`, `recipeKey`, `recipeContent`, `verseSlug`, `enterVerseUrl`, `navTarget`, …) |
| `joinable` | No seat, and the Verse is **public** | `contentId`, `readable`, `verse: { verseId, slug, name, templateKey, recipeKey, isPredefined, heroImageUrl }`, `join: { verseType, verseId }` and `previewPath` (`/main/<slug>/preview`). Post content fields appear **only** when `readable: true`, that is, when the rule already lets this viewer read the post (a public post). |
| `locked` | No seat, and the Verse is invite-only, first generation or unlisted | **Exactly** `{ contentType: "verse_post", source: "verse", access: "locked", lockReason: "invite_only" }`. No post ID, Verse ID, name, slug, image or text |
| `unavailable` | Gone or held; anyone who may not read it because of a **private author** (R3); a member who may not read it otherwise; the Verse is unavailable or contained; or the Verse is an **outreach draft** (R4: the draft guard, including its operator fallback, applies to every share surface) | `{ contentId, contentType, unavailable: true, access: "unavailable" }`, body "Shared content is unavailable." |

**Client actions:**
- **member:** open the centered overlay from `GET /rora/main/feed/posts/:id/packet` (C5-9.3). Like, comment, share and the Report/Save menu use the packet's existing endpoints.
- **joinable:** show Join · Cancel · Preview.
  - **Join** is `POST /rora/main/verses/join` with `join`:
    - `201` joined: show the celebratory toast, then open the packet;
    - `200 { alreadyJoined: true }`: open the packet;
    - `403` "This Verse requires an invite" or `VERSE_INVITE_ONLY`: show it.
  - **Preview** navigates to `previewPath`.
- **locked:** "This Verse is invite-only", with Close only.

Main post shares are unchanged. A thread preview (`lastMessage`) uses the same projection.

## C5-9.3 One Verse post as its Joined-feed packet (B5-09.4/09.8, groundwork for 09.16)

`GET /rora/main/feed/posts/:postId/packet` (signed in) uses `Cache-Control: private, no-store`.

| Response | Meaning |
|---|---|
| `200 { access: "member", packet }` | The same packet builder as `GET /rora/main/feed/joined-verses`: actions, saved/liked state, `enterVerseUrl`, `recipeContent` |
| `200 { access: "joinable", readable, packet \| null, verse, join, previewPath }` | `packet` is present only when `readable`. Its interaction endpoints refuse a non-member with `403 VERSE_MEMBERSHIP_REQUIRED`, so show Join instead |
| `200 { access: "locked", lockReason: "invite_only" }` | Nothing else |
| `404 { code: "post_unavailable", access: "unavailable" }` | Also returned for a Main (non-Verse) post |

**R4:** a post in an outreach-draft Verse returns `404 post_unavailable` for everyone, its operator included, exactly as the Joined feed drops it. The whole packet is refused, never built without its Verse. When the draft set can't be read, the guard's operator fallback reads the Verse's `owner_user_id`.
| `400 invalid_post_id` · `503 post_packet_unavailable` (`Retry-After: 3`) | |

**B5-09.4 (why Reader posts showed no preview):**
- The share sheet asks the anonymous public resolver `GET /api/share/resolve/verse-post/:id`. Reader works are members-only (`visibility: followers`), so it answers 404, correctly, because the link is public.
- The sheet then falls back to the packet's `payload.text` and media. A Reader work carries its title and excerpt in `recipeContent` and has neither text nor media, so the sheet showed an empty card.
- **Fix:** render the native preview from the packet's `extra.recipeContent` (the feed already holds it), or fetch this endpoint where no packet is at hand (Profile, a DM, a deep link). This endpoint answers for the signed-in sender, so every Verse type gets its native preview.

## C5-15.8 Author on comment rows (B5-15.8)

Comment rows now carry an authoritative `isAuthor: boolean`:
- **Profile Verse post comments:** the rows of `GET` and `POST /rora/main/profile/verses/:verseId/comments`, the edit response and the library's comment previews. `isAuthor` is true when the commenter is the Verse's owner, who published it.
- **Joined-feed Verse comments:** the `projectVerseComments` rows used by the comment overlay, creates and edits. True only when the commenter is the post's author account **and** wrote with the post's own persona. It is never a display-name match.

## C5-9.16 Link grammar, origins and association files (B5-09.16, B5-10.1)

**Origins:**
- **Canonical:** `https://rorasocial.com`. Production builds links on `FRONTEND_ORIGIN`, and no environment change is needed.
- **Accepted alias:** `https://app.rorasocial.com`. It is the same Vercel site with the same association files.
- **No other host.** Links never use `api.rorasocial.com`.

**Grammar** (the server builds links; clients never construct IDs):

| Path | Target |
|---|---|
| `/s/verse-post/<postId>[/<slug>]` | A Verse post of **every** Verse type: Aesthetic, Reader and Showcase works, Channel Hub posts and pre-recipe Verses. `postId` is always `rora_posts.id`: the Joined-feed packet's `contentId`, which also equals Reader's `workId`. It is never a Verse ID, comment ID or other table's ID. |
| `/s/post/<postId>[/<slug>]` | A Main post (`verse_type IS NULL`) |
| `/s/profile/<username>[/<slug>]` | A profile. A numeric user ID is also accepted. The match is case-insensitive and literal (`%` and `_` are characters, not patterns). |
| `/s/board/…`, `/s/tracker/…` | Existing, unchanged, not B5 |

- `postId` matches `^[1-9][0-9]{0,18}$`. The slug is cosmetic and every resolver ignores it.
- The query `rora_web=1` means "this copy opens on the web". Universal Links exclude it and the crawler rewrite never proxies it.
- **Outreach drafts (review R4 follow-up):** anonymous resolution (`GET /api/share/resolve/:type/:id`, `GET /s/:type/:id`, with or without `card=1`) refuses a post, or any payload, in an outreach-draft Verse with the same `404` a missing item gets. That includes when the draft set can't be read and the operator-owner fallback hides it. The crawler then gets only the generic Rora card, and nothing confirms the draft exists.
- **Where links come from:** `canonicalUrl` from `GET /api/share/resolve/:type/:id`, or `POST /api/share/canonical` (existing; needs the web CSRF token).

**Opening a link in the app** (one dispatcher; direct landing, B5-09.17):

| Path | What the app does |
|---|---|
| `verse-post` | `GET /rora/main/feed/posts/:postId/packet` (C5-9.3), then: **member** opens the post in Main's centered overlay; **joinable** shows Join · Cancel · Preview; **locked** shows the invite-only card with Close only; **404** shows a link-specific "This post isn't available". |
| `post` | The existing Main destination `/main/feed?post=<id>`, with Main post visibility rules |
| `profile` | `/profile/<username>` |

**Opening a link on the web** (no app):
- **Signed in:** the same resolution as the app.
- **Signed out:** `GET /api/share/resolve/:type/:id` returns only public payloads (404/403 otherwise). A non-public item shows "Open in Rora / Sign in" with no content.
- `ShareLandingPage.jsx` currently calls only the anonymous resolver. Android should call the packet endpoint when signed in.

**Association files** (served by the website from `rora-frontend/public/.well-known/`, on both hosts):

| File | Content |
|---|---|
| `apple-app-site-association` | appID `9W8CN9V8NR.com.rorasocial.app`. The existing components are unchanged, plus one leading exclusion: `/s/*` with `?rora_web=1`. |
| `assetlinks.json` | Package `com.rorasocial.app`. Fingerprints: the existing release `4B:7C:F5:6F:…:4C:A6`, **plus the installed debug signer `28:83:AC:87:42:82:3C:A3:E6:4E:99:75:97:C4:C6:DE:5F:CA:8B:08:05:2B:01:18:07:84:17:44:A2:8B:15:56`**. Both phones run debug-signed builds with this certificate (B4 install receipts), so App Links could not verify before. |

**What the native builds need:**
- **Android:** the App Links `autoVerify` filter must declare **both** `rorasocial.com` and `app.rorasocial.com` with `pathPrefix="/s/"`. Today it declares only `${webLinkHost}` (`app.rorasocial.com` from `VITE_MOBILE_SITE_ORIGIN`) and the optional `RORA_LINK_HOST`, so links built on `rorasocial.com` don't open the app.
- **iPhone:** already declares both hosts; no entitlement change.

## C5-9.15 Link previews that unfurl (B5-09.15, B5-10.1)

**Why links unfurl bare today:** `https://rorasocial.com/s/...` returns the SPA shell to crawlers as well (title "Rora", no Open Graph tags), so shared links show as bare links. The backend's card route existed only on the API host.

**The fix:**
- The website rewrites crawler user agents on `/s/:path*` (and only without `rora_web`) to `https://api.rorasocial.com/s/:path*?card=1` (`rora-frontend/vercel.json`).
- `card=1` forces the card, so it doesn't depend on the forwarded user agent. People still get the SPA, or the app through Universal Links and App Links.

**Cards:**

| Case | Card |
|---|---|
| A readable public post or profile | The full card: `og:title`, `og:description`, `og:image` (an absolute public media URL), `og:type` (`article` or `profile`), `twitter:card` `summary_large_image` when there's an image, `og:site_name` Rora, `theme-color` black, and `al:ios:url`, `al:android:url`, `al:android:package` and `al:web:url` App Links data |
| A **public** Verse's members-only post | That Verse's card: its name, hero image and `noindex`. Never the post. |
| Anything else (missing, private, held, invite-only, first generation, unlisted, hidden account) | One identical generic Rora card, `noindex`. It never confirms what exists. |

- **Images:**
  - A video is represented by its poster or thumbnail only, never the video file.
  - With no image, the card uses Rora's mark `https://rorasocial.com/favi1.png` (a summary card).
- **Profiles:** a hidden (deleted, banned, suspended) account's profile doesn't resolve.
- **Web link:** the card carries no meta refresh. A person who reaches it gets a link and a script redirect to the `?rora_web=1` copy, which can't loop.

## C5-1.4 Receipted, idempotent comment edits and Profile comment creates (B5-01.4)

**Keyed requests:** send header `Idempotency-Key: <uuid>` (the existing operation format) with the **exact** original body on every attempt.

| Route | Kind |
|---|---|
| `PATCH /rora/main/{content,posts,feed/posts}/:postId/interactions/:commentId` with `{ text }` | `main_comment_edit` |
| `POST /rora/main/profile/verses/:verseId/comments` with `{ body, parentCommentId? }` | `profile_verse_comment` |
| `PATCH /rora/main/profile/verses/:verseId/comments/:commentId` with `{ body }` | `profile_verse_comment_edit` |

- **Responses:** add `committed: true` and `operationId`. A retry of a committed operation returns the committed comment with `replayed: true` and changes nothing: no second edit, insert or notification. A Profile create returns 201 the first time and 200 on replay.
- **Status first:** `GET /rora/main/actions/<kind>/<operationId>` returns:

  | Response | Meaning |
  |---|---|
  | `200 { state: "committed", result: { interaction } }` or `result: { comment }` | Committed |
  | `404 operation_not_found` | Never committed. Retry with the **same** key and body. |
  | `409 idempotency_conflict` | Same key, different body or target |
  | `410 operation_committed_unavailable` | Committed, but no longer visible to you |
  | `410 operation_expired` | Older than 30 days |
  | `503 operation_status_unavailable` | `Retry-After: 3` |

  A later edit never makes an earlier committed operation look uncommitted.
- **Fails closed:** a keyed request before the migration returns `503 reliable_operation_unavailable` and nothing changes.
- **Unchanged:** unkeyed requests and deletes.
- **Not covered:** native Reader and Showcase discussion edits (`verseArch` routes, Verse-lane territory). They stay unkeyed with read-only reconciliation.
- **Migration:** `MAIN_B5_2026-10-18_comment_operation_receipts.sql`. Apply it before the deploy.

## C5-10.3 Share a profile within Rora (B5-10.3, B5-10.1)

**Search:** `GET /rora/main/share/profile/recipients?q=<username>&limit=1..20`. Rate limit 120 per minute; `Cache-Control: private, no-store`.
- Returns `{ query, users: [{ userId, username, displayName, profilePicture, isFriend, canSend, unavailableReason? }] }`.
- Matching is main Search's: ranked, case-insensitive, literal.
- **Excluded:** the viewer, blocks in either direction, deactivated (dormant) and hidden accounts.
- **`canSend`** follows the recipient's messaging policy, the same rule a new DM follows. Show `canSend: false` candidates disabled.
- **Errors:** `503 share_recipients_unavailable` (`Retry-After: 3`). An invalid or empty query returns no users.

**Send:** `POST /rora/main/feed/share` with `{ friendId: <recipient user id>, contentId: "<profile user id>", contentType: "profile" }` and `Idempotency-Key`. Send one reliable request per selected person; show "Sent" when all are acknowledged.
- **Success:** `200 { shared, committed, messageId, threadId, deliveredToUserId, operationId }`.
- **Refusals:** `403 dm_policy_blocked` (with `policy`), `403 blocked_user`, `404 share_profile_unavailable` (hidden, or a profile you may not open), `400 share_recipient_invalid` (yourself).
- A profile share is not limited to friends. Every other share keeps its friend-only rule, including the database guard.

**DM card, built for each reader:** `sharedContent` is one of:
- `{ contentType: "profile", profileUserId, username, displayName, profilePicture, bannerPicture (null unless the reader may open the profile), canOpenProfile, profilePath }`;
- `{ contentType: "profile", unavailable: true, access: "unavailable" }` for a hidden, blocked or missing account.

## C5-11.4 Grouped multi-attachment messages (B5-11.4, B5-11.5)

There is no server change; this confirms the B4 contract (C-8.2a): `POST /rora/main/messages/send-staged` with `stagedAttachments`.
- **Order:** the array order is the display order. Slots 0–2 are only stage identity, so a drag-reorder only reorders the array.
- **One message:** up to three images and videos, mixed, as **one** message whose `attachments` keep that order. Proven by "three stored files resolve in selected order" in `mainBatch4MainMessageAttachments.test.mjs`.
- **Retries:** the operation fingerprint binds the order, so a retry with a reordered list returns `409 idempotency_conflict`. Persist the order before uploading.
- **Optimistic group:** show the grid at once; a failure follows §1 (Retry with the same operation; Report bug with `operationType: "message_attachments"`). Status via `/rora/main/actions/main_message/:operationId`.
- **Limit:** **3 per message** is unchanged. The worker's memory margin at 2/2 slots is thin, so allowing more per message is an owner decision, not part of this source.

## C5-5.2 Save on every Joined-feed post (B5-05.2)

| Post type | Route |
|---|---|
| Aesthetic, Showcase, Channel Hub, pre-recipe Verses | `POST /rora/main/saved/toggle` with `{ contentId, contentType }` = the packet's save identity (`<verse_type>_post`, for example `self_verse_post` or `aesthetics_post`). Returns `{ saved: true \| false }`, or `404 Content not found` when the saver may not read the post. |
| Reader works | Native `PUT /verses/:verseId/reader/works/:workId/save` (`workId` = the post ID). For a new Reader save, `/saved/toggle` answers `409 native_save_required`; unsave through it is allowed. |

**Fixed:** `<verse_type>_post` identities skipped the access check on save, and saved lists showed them from client snapshots. Live data had no such rows yet (10 `post` and 4 `reader_work` saves), so the gap was latent until the B5 ellipsis Save.

## C5-12 Verse Library shelves (B5-12.2, 12.3, 12.4)

**Catalog:** `GET /verses/discover` (the Library's existing catalog). Every row gains **`library_section`**, one of `predefined`, `public`, `invite_only` or `first_generation`, and each Verse is on **exactly one** shelf. The page gains **`librarySections: ["predefined", "public", "invite_only", "first_generation"]`**, the owner's order. Rows within a shelf are already A–Z (`compareVerseNames`).

| Shelf | Rule |
|---|---|
| `predefined` | The Car, Tech and Anime Verses, by immutable audited ID with the slug pinned: 2 `tech`, 3 `anime`, 4 `car`. Their admission is unchanged: `join_mode` stays `invite_only`. |
| `first_generation` | Every other `catalog_generation: "first_generation"` Verse |
| `public` / `invite_only` | Otherwise from `catalog_section` |

- **The `section` filter now selects one shelf.** `?section=predefined|public|invite_only|first_generation`. `invite_only` no longer also returns first-generation Verses. This is a contract change, and B4's two catalog tests were updated to match.
- **Existing fields** (`catalog_section`, `join_mode`, `catalog_generation`) keep their meaning. Admission is still `join_mode` plus the join and preview guards; `library_section` is shelf placement only.
- **Aesthetic (B5-12.2):** once its row is public (sensitive data step **D4**), it is neither catalogued nor admitted as first generation:
  - `library_section: "public"`, `catalog_section: "public"`, `join_mode: "public"`;
  - a non-member may join it from a share prompt or its preview;
  - restoring a deactivated Aesthetic persona works again;
  - **starter onboarding joins new users to it again**. B4 had stopped this, because onboarding skips first-generation Verses; no account has signed up since that deploy.

  Before D4, B4's behaviour stands, so no deploy order strands the 5 Aesthetic seat holders who have no membership row.
- **Verse-lane files touched (minimal, declared):**
  - `verseArch/shared/legacyVerseCatalog.js`: the data-conditional Aesthetic exception;
  - `verseArch/shared/firstGenerationAdmission.js`: its fallback lookup now selects `visibility`;
  - `verseArch/verseModel.js`: the `library_section` field, the shelf filter and `librarySections`. The shelf rule itself lives in Main: `roraArch/contracts/librarySections.js`.

## C5-14 Deactivate (B5-14.1, 14.2, 14.3)

- **What Deactivate does today (14.1):** see [deactivate-investigation.md](server/deactivate-investigation.md). For self-Verse personas it is the **leave** function, which starts a 30-day purge timer. It only marks predefined personas. The chosen duration is never enforced. First-generation personas can't be restored. Refusals were a 500, or a false success.
- **Server enforcement (14.3), implemented:** `POST /rora/main/cockpit/deactivate` answers:
  - **`403 { code: "verse_owner_cannot_deactivate" }`** for a Verse the caller owns;
  - **`404 { code: "subaccount_not_found" }`** for someone else's or a missing persona;
  - otherwise unchanged.

  **Client:** hide Deactivate where the cockpit row has `role: "owner"` (all 76 live owners carry it).
- **Dormant semantics (14.2): implemented (owner decision 2026-10-18, P1–P4, P3 = no duration).** See **C5-14.2** below.

---

## C5-2.2 / C5-16.7 Background refresh (B5-02.2, B5-16.7; B5-12 Library)

**There's no new route.** A background refresh re-reads the surface's existing read route, and the server makes an unchanged re-read cheap with HTTP revalidation: a weak `ETag` on the 200, and **`304` with no body** when the request's `If-None-Match` still matches. No banner and no "new items" notice: the client swaps rows in place.

**What the server answers (confirmed against android `5a4dbd26`, which polls with `useBackgroundRefresh`):**

| Surface (android user of `useBackgroundRefresh`) | Route it re-reads | Unchanged re-read |
|---|---|---|
| Open Main comment window (`useCommentController`, Main surfaces) | Main posts: `GET /rora/main/feed/posts/:postId/interactions`. Profile Verse: `GET /rora/main/profile/verses/:verseId/comments`. Reader and Showcase posts: the native `GET /verses/:verseId/reader\|showcase/works/:workId/discussion` | `304` (Express weak ETag over the body; no per-request field in any of them) |
| Library (`VersesSection`) | `GET /verses/discover?limit=100&offset=…` (optional `section`) | **`304`, new in B5.** The body carries a per-request `traceId`, which made every 200 differ. The route now sets a content ETag `W/"c5-…"` computed **without** `traceId`. |
| Profile and Connections activity deck (`ProfileActivityBar`) | `GET /rora/main/profile/:userId/activity` | `304` (Express weak ETag) |

**Client cost and throttle (android's, confirmed as sufficient):**
- polling every 30 s, only while the surface is visible;
- focus, visibility and app resume each refresh, coalesced to at most one read every 5 s;
- reads never overlap and are skipped while the app is hidden;
- the activity deck backs off to a 5-minute floor while the realtime `profile.activity` topic is live.

At 2 reads a minute per open surface, every route stays far below its existing per-route rate limit (Profile Verse comments 60/min; Reader and Showcase reads 120/min).

**How the 304 reaches the client:**
- None of these reads sends `Cache-Control: no-store`, and the API sets no `Cache-Control` on them. The WebView's HTTP cache therefore stores each 200 with its ETag and revalidates the next identical GET with `If-None-Match` by itself.
- On a 304, the transfer has no body, and axios still sees `200` with the cached body. No client change is needed.
- **Don't hand-roll `If-None-Match`.** Under CORS, `ETag` is not in `exposedHeaders`, so JavaScript can't read it. If a client needs explicit conditional reads, request a contract and the server will expose the header.
- The server still runs the read to compare the ETag, so the saving is the response transfer on a mobile connection, not the database read. A since-cursor would save the read too, but none of these lists has a stable change cursor, and at this polling rate it isn't needed.

**Not a refresh target:** `GET /rora/main/feed/posts/:postId/packet` is `private, no-store` by design (C5-9.3), so it never revalidates.

**Realtime:** no comment or Library topic exists. Polling is the refresh path for those surfaces; the existing topics (inbox, messages, Look Into, profile activity, Verse config, chat and presence) are unchanged.

**Errors:** a refresh is a read. It inherits the route's existing truthful service-error, offline and access-denied answers, so the client's read-recovery path applies unchanged. A refresh failure must not replace rows already on screen.

## C5-8.1 Native title font in the Joined-feed payload (B5-08.1)

Every Joined-feed packet (`GET /rora/main/feed/joined-verses`, and the single packet `GET /rora/main/feed/posts/:postId/packet`) now carries:

```json
"verse": { "...": "...", "fontClass": "verse-font-aesthetics" | null, "identity": { "nativeFontFamily": "\"Source Serif Pro\", Georgia, serif" | null } }
```

- **`verse.identity.nativeFontFamily`** is the CSS `font-family` of the Verse's own display (title) typography. It is read in this order:
  1. `designFontDisplay`;
  2. `themeFontDisplay`;
  3. the compiled manifest's `runtime.designTokens.fontDisplay`;
  4. `runtime.themeTokens.fontDisplay`.

  It is `null` when the Verse defines none.
- The rule is the shared helper `roraArch/contracts/verseNativeFont.js`. The Verse membership payload has always used the same rule, so a post's title font matches its Verse's native screens.
- **Predefined Verses** (Aesthetic, Tech, Anime, Car) keep using the existing `verse.fontClass` (for example `verse-font-aesthetics`). Their `nativeFontFamily` is `null`.
- **Client rule:** use `fontClass` when present, else `nativeFontFamily`, else the Main font. Apply it to the post title only; body text keeps the reading font. The font name comes from Verse configuration, so set it as a style value, never as markup.
- This field is additive. No existing packet field changes.

**C5-12 correction (route):** `GET /verses/discover?section=predefined` used to answer `400 Invalid catalog section`, because the route allow-list predated the Predefined shelf. It now accepts exactly the four `librarySections` values. Any other value still gets `400`.

---

## C5-14.2 Deactivate makes a persona dormant (B5-14.2, owner decision 2026-10-18)

`POST /rora/main/cockpit/deactivate { subaccountId, reason? }`. A `duration` may still be sent; it is ignored (P3: dormant until the user reactivates). Migration **D5** (sensitive, owner-approved) must be applied before the API.

| Persona | Effect |
|---|---|
| Self-Verse persona (not owned) | `set_self_verse_identity_dormant_v1`, one atomic write: membership `inactive`, `deactivated_at`, **no `purge_after`**, `acc_settings.deactivation = { mode: "dormant", reason, deactivatedAt }`, default and pin cleared. **Leave** is a different action and keeps its 30-day purge. |
| Predefined persona | `deactivated_at` and `acc_settings.deactivation = { mode: "dormant", reason, deactivatedAt }`. It never had a purge timer. |

**Responses:**

| Response | When |
|---|---|
| `200 { success: true }` | Dormant, or already dormant (idempotent: the first time and reason are kept) |
| `403 { code: "verse_owner_cannot_deactivate" }` | The caller owns the Verse (C5-14.3) |
| `404 { code: "subaccount_not_found" }` | Not the caller's persona, or missing |
| `409 { code: "subaccount_already_left" }` | The persona has left (a purge timer is set). P4: the two overdue leave-flow personas stay untouched. |
| `403 { code: "verse_membership_banned" }` | A banned membership: dormancy would mark it `inactive` and quietly lift the ban |
| `503 { code: "deactivate_unavailable" }`, `Retry-After: 60` | D5 not applied. It never falls back to the leave function. |

**Reactivate:** `POST /rora/main/cockpit/reactivate { subaccountId }`.
- Restores through the existing `ensure_self_verse_identity_v1` (self-Verse) or by clearing `deactivated_at` (predefined), and clears the dormant marker.
- **P2:** the caller's **own dormant, unpurged** persona may be restored in a first-generation Verse (Tech, Anime, Car and the other audited first-generation Verses). That used to answer `403 VERSE_INVITE_ONLY`.
- A persona from the Leave flow (purge timer set, no dormant marker) is not dormant, so first-generation Verses still require an invite for it. Every other self-join surface is unchanged.
- `404 subaccount_not_found` for someone else's or a missing persona (this used to answer success).

**Client (android):** the cockpit row already carries `state: "deactivated"`, `deactivatedAt` and `deactivationMeta`, which is now `{ mode: "dormant", reason, deactivatedAt }`. Show such a persona as dormant and offer Reactivate. Don't ask for a duration. Keep hiding Deactivate where `role` is `"owner"`, and show the `409`/`403`/`503` refusals truthfully.

**Verse-lane file (minimal, declared):** `verseArch/shared/firstGenerationAdmission.js`. `hasExistingFirstGenerationAccess` and `assertFirstGenerationSelfJoin` take an optional `dormantSubaccountId`, which only reactivation passes.

## C5-6.7 CSAM reports in admin Reports (B5-06.7, owner decision 2026-10-18, option A)

**Reports list** (`GET …/reports`, portal):
- `childSafetyReports` is returned on the first page. These are reports whose reason is a child-safety code (`csam`, plus the system codes `csam_match`, `csam_uncertain`, `csam_suspected_derived`, `child_safety_review_priority`), newest first. Each row carries:

  ```json
  "childSafety": { "pinned": true, "mediaBlurred": true, "revealTier": "root",
    "case": { "caseReference", "state", "openedAt", "externalReportStatus", "externalReportReference", "externalReportedAt" } | null,
    "preservation": { "preserveUntil", "mediaCount" } | null }
  ```
- `childSafetyCount` gives the total. These rows are **never** in `reports`, `page` or `reasonCounts`. A `reasonCode=csam` filter shows only the pinned section.
- **Its own page (review R8):** `childSafetyOffset` and `childSafetyLimit` (default 50, at most 100) page the CSAM section independently of the ordinary `offset`/`limit`. `childSafetyPage` (`returned`, `total`, `offset`, `limit`, `hasMore`) describes it, so every CSAM report stays reachable. The section is returned on every ordinary page. The portal shows its own pager above the ordinary table.

**Media:** blurred by default.
- `GET …/reports/:reportId/media` answers `{ available: false, reason: "child_safety_blurred", revealTier: "root" }` for a CSAM report.
- With `?reveal=child_safety`:
  - **root** (the portal's highest tier) gets the review descriptor;
  - anyone else gets `403 child_safety_reveal_restricted`.
- The bytes come from the existing review route `…/queue/item/:type/:id/media/:index?reveal=child_safety`, and only while a CSAM report on the subject is open or its child-safety case is open.
- Every byte request writes a `subject_media_reviewed` audit row (`childSafetyReveal: true`, no dedupe window) **before** any byte. No audit means no bytes.
- Without the flag, child-safety media is still refused at every tier, root included.
- The portal fetches nothing until root clicks Reveal, then shows it blurred and greyscale until a second click.

**Remove** (`POST …/reports/:reportId/decide { decision: "remove" }`) on a CSAM report:
- **The workflow follows the subject, not the report clicked (review R6).** Before any effect, the route reads the subject's undecided CSAM reports, its moderation state and its open child-safety cases. Both history reads filter in the query **before** their limits (review of f7b06040), so no history of other reports or closed cases hides one. A Remove is a child-safety removal when any of these holds:
  - an undecided CSAM report exists on the subject;
  - its state carries a restricted child-safety code;
  - a child-safety case is open.

  This applies even when the report clicked is Spam. Then:
  - a mod gets `403 child_safety_restricted`;
  - the preservation is anchored on the oldest open CSAM report (the selected one if it is CSAM);
  - a restricted subject with **no** open CSAM report to anchor a preservation gets `409 child_safety_workflow_required` and is decided from its child-safety case.

  An ordinary removal never closes a CSAM report, including one filed while it ran: it stays open and pinned.
- Requires a **safety operator (admin or root)**. A mod gets `403 child_safety_restricted`.
- Order:
  1. a fail-closed intent audit;
  2. open or reuse the subject's child-safety case;
  3. `preserve_child_safety_report_subject_v1`: a **one-year** restricted snapshot of the post or comment row, the author's account metadata (no password or birth date) and the upload metadata of every referenced object, plus a byte-deletion hold on those objects (migration **D6**);
  4. the ordinary removal (visibility `removed`; the `csam` code is kept).
- No preservation means no removal: `503 child_safety_preservation_unavailable`, `Retry-After: 5`, the claim given back, the content still up.
- **An original whose deletion already began (review R7)** can't be preserved. Under the storage fence, the preservation refuses and writes nothing (earlier objects included). Remove then answers `409 child_safety_preservation_incomplete`, with nothing removed and nothing claimed as preserved. Quarantine it from its queue item and note it on the case.
- Response adds `childSafety: { caseReference, preservedUntil }`.
- Nothing is hard-deleted. Every deletion through the shared byte-removal gate refuses a preserved object (account purge, thread cleanup and unreferenced objects all pass through it), and nothing prunes the preservation. A returned `preservedUntil` therefore means every referenced original was live and is now held.
- **Keep** on a CSAM report is still `409 child_safety_workflow_required`.

**NCMEC CyberTipline number and date:** the existing field on the child-safety case (`external_report_reference`, `external_reported_at`). It is recorded through `POST …/safety/cases/:caseReference/record-report { externalReference, reportedAt }`, root-only. That route now writes a **fail-closed audit before** recording, plus the completion row. The Reports row shows it. Recording never submits anything.

**Uploader:** no notification is sent (the removal path has none). A child-safety reason code is never shown to the content's owner:
- `removalReasonCode` and `admission.reasonCode` read `null` for the owner and stay visible to privileged viewers;
- the same applies to owner media-admission views (`csam_match` and the other codes).

## C5-11.6 Five attachments per message (B5-11.6, owner decision 2026-10-18)

- **Limit:** up to **5** files per message, in slots `0`–`4`. The 50,000,000-byte per-file limit is unchanged.
- **Where it applies:**
  - Main (`POST /rora/main/messages/threads/:threadId/uploads/:operationId/:slot`, then `POST /rora/main/messages/send-staged`);
  - Look Into (`…/look-into/:verseKey/threads/:threadId/uploads/:uploadId/:slot`, then `…/look-into/operations/:operationId/send`).
- **Order:** the commit keeps `stagedAttachments` in the order sent. The order is part of the operation fingerprint: the same five in the same order is the same request, and a reorder is a different request.
- **Refusals:** slot 5 gives `400 invalid_attachment_identity`, and 6 files give `400`. These checks run before any stage read.
- **Look Into commit:** needs migration **D7**, which widens the stage check from 1–4 to 1–6 (5 files plus the optional GIF).
- **Legacy route:** the legacy multipart send (`files: 3`, 12 MiB) is unchanged and unused by B5 clients.
- **Worker:** no configuration change.
  - Each screening job handles one object, and peak memory follows the 2/2 slots (the 2.5 GiB headroom rule), not the message size.
  - A 5 × 50 MB message is five queued jobs, which take about 3 rounds instead of 2. So a full message stays held a little longer before release.
  - Storage per message goes up to 250 MB. Staging is still one file per request, under the existing `msg-upload` limit of 30 a minute.

---

## Not yet published (round 1)

Nothing. The owner decided C5-14.2 and the 5-attachment limit on 2026-10-18, and both are implemented above.

---

# Round 2 (manifest revision 2)

**Base:** R `28f1646a` (deployed on Railway `8877da0d`, installed on both phones). Everything below is a delta on R, on `server/main-batch5`. **Status:** implemented in source and covered by isolated tests (`tests/mainBatch5R2VerseEngagement.test.mjs`, `tests/mainBatch5ShareAccess.test.mjs`, `tests/mainBatch5ShareSend.test.mjs`, `tests/mainBatch4PreviewAvatar.test.mjs`, `tests/mainBatch4CatalogMedia.test.mjs`, and the D8 proof `tests/mainBatch5R2EngagementSettings.pgproof.mjs`). Nothing is deployed. **D8** (one new table) must be applied before the API that reads it; until then the API reads defaults and the settings routes answer `503`.

**Fixtures used to prove U10 at the API:** the owner, a member, a non-member friend of the owner, a non-friend, a user the owner blocked, a member who left, a dormant persona with no membership row, a banned member, and (where a route allows it) a signed-out viewer. All synthetic, in memory.

## C5-2.08 One set of engagement per Verse (B5-2.08.1–08.5)

**One store, keyed by `verses.verse_id`.** A Verse's card and its owner's profile Verse post read and write the same rows:

| What | Store | Note |
|---|---|---|
| Likes | `profile_verse_likes` | Rora's own Verses (Aesthetic 1, Tech 2, Anime 3, Car 4: predefined, no owner) keep `verse_likes`, keyed by template (`aesthetics`, `tech`, …), as B5-2.08.2 says |
| Comments | `profile_verse_comments` | Every Verse, Rora's included. This is the "new home" for Rora's comments: the table is keyed by `verse_id` and needs no schema change. Nothing about the comment functions depends on a publication. |
| Shares | `profile_verse_shares` | One row per DM recipient (`channel: "internal"`) and one per external tap (`channel` = the tap). Rora's Verses included. |

**Routes (new, the card's view):**

| Route | Answer |
|---|---|
| `GET /rora/main/verses/engagement?ids=1,2,…` (1–50 ids) | `200 { items: [ … ] }`, one item per card the viewer can see; any other id is simply absent (no per-id 404 to probe). `400 invalid_verse_ids`; `503 verse_engagement_unavailable` (`Retry-After: 3`). `Cache-Control: private, no-store` |
| `GET /rora/main/verses/:verseId/comments` | `200 { comments, commentAccess }`, or, counts only, `200 { comments: [], commentAccess: "counts_only", commentCount }`. `404` when the card is not visible |
| `POST /rora/main/verses/:verseId/comments` `{ body, parentCommentId? }` + `Idempotency-Key` | As the profile route (C5-1.4 receipts): `201 { comment, committed, operationId }`, replay `200 … replayed`. `403 verse_comment_join_required` (never joined), `403 verse_comment_not_allowed` (banned) |
| `PATCH` / `DELETE /rora/main/verses/:verseId/comments/:commentId` | Your own comment. An edit is a write (same `403`s); removing your own stays open |
| `POST /rora/main/verses/:verseId/like` | `200 { liked, likeCount }` |
| `GET` / `PATCH /rora/main/verses/:verseId/engagement-settings` | Owner only, see C5-2.08.4 |
| `GET /rora/main/verses/:verseId/share-card` | C5-2.05 |

**Engagement item:**

```
{ verseId, slug, isRoraVerse,
  stats: { likeCount, commentCount, shareCount, memberCount, viewerLiked },
  viewer: { isOwner, everJoined, activeMember, commentAccess, canReadComments, canWriteComments, canLike: true, canShare: true },
  commentsMembersOnly, anonymous, author,             // C5-2.09
  ownerTools?: { commentsMembersOnly, anonymousAuthor: { name, picture, displayedName, editable } } }   // the owner only
```

**The profile post's routes follow the same rules.** `GET/POST/PATCH/DELETE /rora/main/profile/verses/:verseId/comments…` and `POST …/like` keep their paths and responses; the comment list gains `commentAccess`, a counts-only viewer gets `{ comments: [], commentAccess: "counts_only", commentCount }`, and a write by someone who never joined answers the same `403`. Each item of the profile Verse library gains `viewer: { commentAccess, canReadComments, canWriteComments }` and `commentsMembersOnly`, and a counts-only viewer gets **no `commentPreview` rows** (U10).

**B5-2.08.3 who reads and who writes** (owner answers C5, C9, C13, C14):

| Viewer | Public Verse | Public, members-only on | Invite-only or First generation |
|---|---|---|---|
| Ever joined: the owner, current members, people who left, dormant personas (a `verse_sub_accounts` row survives Leave's purge, so "ever" holds) | read + write | read + write | read + write |
| Never joined | read only | counts only | counts only |
| A banned member | read only | counts only | counts only |

- Unlisted Verses follow the Public column (the Library's shelf rule).
- **Banned is a server decision, flagged for the owner:** the owner's rule says "ever joined, regardless of anything"; we kept a ban (a Verse owner's moderation action) as the one exception, so a ban cannot be bypassed through the card. Say so if a banned member should still write.
- **Likes and shares:** anyone who can see the card. "Can see the card" = the Verse is active, not an outreach draft, not contained (unless the viewer is a member), and there is no block between the viewer and its owner (a blocked user gets `404`, and the engagement batch omits that Verse).

**B5-2.08.4 "Comments: members only":** `PATCH /rora/main/verses/:verseId/engagement-settings { commentsMembersOnly: true|false }`. Off by default (no row). It is **one row per Verse** (`verse_engagement_settings`, D8): the profile post's settings sheet and the Verse's own owner settings call this same route, so changing it in one place is the change in the other. `GET` answers `{ verseId, commentsMembersOnly, anonymousAuthor }`. Non-owners and Rora's Verses get `404`; `400 invalid_setting` / `nothing_to_update`; `503 verse_settings_unavailable` before D8.

**B5-2.08.5 share count:** every send and every external tap counts.
- Sends: `POST /rora/main/feed/share { friendId, contentId: <verseId>, contentType: "verse" }` with its own `Idempotency-Key` per recipient. One recipient, one row. Sending to 3 friends adds 3.
- Taps: the existing `POST /rora/main/feed/share/external { contentId: <verseId>, contentType: "verse", channel }`, with `channel` one of `copy_link`, `share_to`, `instagram`, `tiktok`, `x`, `discord`. One tap, one row. Send it once per tap; it is a count and is never retried.
- Both now accept anyone who can see the card, Rora's Verses included (before: only someone who could open the profile post).

**Notifications:** a comment on Rora's own Verse notifies no owner. Replies and @mentions notify as before (see C5-2.09 for what they carry).

## C5-2.09 Anonymous Verses (B5-2.09.1–09.3)

**When:** a Verse is anonymous to a viewer whenever that viewer is outside the audience of the owner's profile Verse post: not published (archived, removed), audience `self`, audience `friends` and the viewer is not the owner's friend, the owner's profile is not openable by the viewer, or a block. Per viewer: hiding the post from one person makes the Verse anonymous to that person only. The owner never sees their own Verse as anonymous.

**`author`** (every place below sends exactly this, decided by the server):

| `kind` | When | Fields |
|---|---|---|
| `owner` | The viewer can see the post | `userId`, `username`, `displayName`, `profilePicture`, `profilePath` (`/profile/<username>`), `tappable: true` |
| `anonymous` | Anonymous to this viewer | `userId: null`, `username` = `displayName` = the owner's anonymous name or literally `"username"`, `profilePicture` = the anonymous picture or `null` (show the black default avatar), `profilePath: null`, `tappable: false` |
| `rora` | Rora's own Verses (F1) | `username` = `displayName` = `"Rora"`, `profilePicture: null` (show the Rora star), `tappable: false` |

**Where it is enforced now (U10):**
- the engagement batch and the share card (`author`, `anonymous`);
- a Verse shared in a DM (C5-2.05: rebuilt per reader);
- the Verse preview (`GET /verses/preview/:slug`): `author` becomes `{ userId: null, username, displayName, avatarUrl, description: null, anonymous: true }`. It fails closed: when the rule cannot be read, the creator is not shown. **Verse-lane file, declared** (`verseArch/verseService.js`, minimal);
- comment lists from both views: the owner's own comment carries the anonymous author (`userId: null`, `isAuthor: true`, `anonymousAuthor: true`) to a viewer the Verse is anonymous to;
- notifications: a reply or @mention on a Verse comment sent to someone the Verse is anonymous to (and every one on Rora's Verses) carries `navTarget.route: "verse_card"` / `focusTarget.surface: "verse_card"` with **no** `userId` / `profileUserId`. Open the Verse card's comments for it.

**Still to do (next unit, said plainly):** Friends Activity, Verse Activity, and the preview's member, founder and owner-badge lists. The external link card (C5-2.04, next unit).

**B5-2.09.3 the owner edits the anonymous author:** `PATCH /rora/main/verses/:verseId/engagement-settings { anonymousName: "Night Owl" | null, removeAnonymousPicture?: true }`. 1–30 characters after collapsing spaces; `null` or empty returns to `"username"`. `400 invalid_anonymous_name`. The owner's `ownerTools.anonymousAuthor.editable` (engagement batch, settings `GET`, and the preview's `anonymousAuthor` for the owner) is **true only while the post is hidden from someone**: not published, narrower than public, or on a profile that is not public. Show the pencil only then. **The picture upload with image moderation is the next unit**; the field exists and can be removed now.

## C5-2.05 The Verse share card (B5-2.05.2, 05.5; DM; F1)

`GET /rora/main/verses/:verseId/share-card` → `200 { card }`, or `404 verse_not_found` (not visible: gone, a draft, a block), `503 verse_share_card_unavailable`.

```
card = { verseId, slug, name, tagline, description, templateKey, recipeKey, visibility,
         isRoraVerse, anonymous, author,
         heroImageUrl, backgroundImageUrl, heroImagePosition, backgroundImagePosition, accentColor, heroPalette,
         memberCount,                                   // where the profile post says "Follows Verse visibility"
         stats: { likeCount, commentCount, shareCount }, // static
         viewer: { … as the engagement item },
         previewPath: "/main/<slug>/preview" }
```

- It is the profile Verse post's own shape (`fetchProfileVerseLibrary` item fields), so the overlay renders it with the profile post's renderer and swaps the visibility line for `memberCount`, with no Preview button and static stats.
- The owner's own images reach the owner, members and a public Verse's viewers only (the media authority's rule, as on profile cards); others get the template's stock art. `tagline` and `description` are withheld for catalog-only listings (unlisted, Verse 139) from non-members.
- **A Verse shared in a DM** (`contentType: "verse"`): the stored message names the Verse by id and its snapshot is never returned. Each read sends `sharedContent = { contentId, contentType: "verse", source: "profile_verse_library", access: "available", verseId, verseSlug, verseName, heroImageUrl, text, card }` built for that reader (anonymous where it is, Rora for Rora's Verses), or `{ contentId, contentType: "verse", unavailable: true, access: "unavailable" }`. The round-1 fields stay for older clients.
- **Sending one:** any friend who can see the card may receive it (was: only someone with access to the profile post). `403 share_recipient_verse_access_denied` when a recipient cannot see the card. Rora's Verses can be sent; they notify no owner.

## C5-2.11.3 A Verse post shared in a DM, for a viewer who never joined (supersedes C5-9.2 `locked`)

**DM reads (`refreshSharedPostMessages`, every thread read and preview):** the post shows **in full** for every Verse, invite-only and first generation included, because it was shared to this reader. Only the audience step is satisfied by the share; the Verse's availability and containment, the post's own tier, a private author, moderation (held, quarantined, removed) and age all still apply, and refuse as `unavailable`.

`sharedContent` for a non-member: the full card (`contentId`, `text`, `media`, `recipeKey`, `recipeContent`, `likeCount`, `commentCount`, `enterVerseUrl`, `navTarget`, …) plus `access: "joinable"`, `readable: true`, `verse: { verseId, slug, name, templateKey, recipeKey, isPredefined, heroImageUrl }`, `join: { verseType, verseId }`, **`canSelfJoin`** and `previewPath`.
- **Show Join only when `canSelfJoin` is true** (a Public Verse that admits self-join). Invite-only and first-generation Verses: Preview and Cancel only. `join` stays for older clients; joining an invite-only Verse answers `403 VERSE_INVITE_ONLY` anyway.
- `verse.heroImageUrl` is `null` for a non-public Verse (its owner's image is members-only); use the template art.
- `access: "locked"` is no longer produced.

**The centred view** (U6, exact Joined-feed render): `GET /rora/main/messages/threads/:threadId/messages/:messageId/shared-post`.
- Bound to the message: the caller must be a participant of that thread, and the message must be fully visible to them (the forward rule). An id alone never reaches this read.
- `200 { access: "member", packet }`: the live Joined-feed packet, every button works.
- `200 { access: "joinable", readable: true, readOnly: true, packet, verse, join, canSelfJoin, previewPath }`: the same packet, read-only (its like, comment and share routes still need a seat, `403 VERSE_MEMBERSHIP_REQUIRED`). Tapping shows Join (if `canSelfJoin`) · Preview · Cancel.
- `404 post_unavailable`, `400 invalid_message_id`, `503 post_packet_unavailable` (`Retry-After: 3`). `Cache-Control: private, no-store`.

**By id, outside a DM** (`GET /rora/main/feed/posts/:postId/packet`, deep links): unchanged for members and public posts. A non-member of a non-public Verse now gets `200 { access: "joinable", readable: false, readOnly: true, packet: null, verse, join, canSelfJoin: false, previewPath }` instead of `locked`: the Verse and Preview, never the post.

**Sending:** each recipient is judged as they will read it in the DM; one who could not (held, private author, mature for a minor, …) is refused before the send, as before.

**Known gap (next unit, sensitive):** images and video of a members-only post in a non-public Verse are served by the media authority to members only, so a non-member sees the text and native content but the media would 404. The fix is a message-bound grant in `authorize_owned_media_v4` (a v5), an authorization change that goes into the release proposal as a sensitive step.

## C5-2.02 Parallel internal sends (B5-2.02.1/02.2): no server change

- Send one `POST /rora/main/feed/share` per selected recipient, **all at once**, each with **its own** `Idempotency-Key` and the exact body. The requests are independent: one refusal never affects another (test: two concurrent sends, one refused, one committed).
- A row is done on `200 { shared: true, committed: true, deliveredToUserId, operationId }`.
- A failed row's retry (the red X) re-sends **the same operation ID and body**. After an uncertain outcome, read `GET /rora/main/actions/main_message/:operationId` first (status-first, U4); never mint a new ID for a retry.
- Profiles: `contentType: "profile"` (C5-10.3), the same pattern.

## C5-2.06.3 A profile shared in a DM: no server change

The per-reader profile card (C5-10.3) already has what the round-2 card needs: `username`, `displayName`, `profilePicture`, `bannerPicture` (only when this reader may open the profile; otherwise `null`: use the overlay's fallback), `canOpenProfile` and `profilePath` (the "View profile" pill).

## C5-2.10 Library shelves (B5-2.10.1–10.3)

`GET /verses/discover` (unchanged otherwise):
- Every row gains **`library_shelves`**: every shelf it is on, in order. A Public or Invite-only Verse is also on its recipe's shelf (`["public", "recipe:channel_hub"]`); Predefined (Tech, Anime, Car) and First generation stand alone. `library_section` is unchanged (one value), so round-1 clients keep working.
- The page gains **`libraryShelves`**: `[{ key, kind, recipeKey, title }]` in the owner's order: `predefined` "Predefined", `public` "Public", `invite_only` "Invite-only", then `recipe:channel_hub` "Channel Hub Recipe Verses", `recipe:collection_atlas` "Collection Atlas Recipe Verses", `recipe:discovery_loop` "Discovery Loop Recipe Verses", `recipe:hearth` "Hearth Recipe Verses", `recipe:open_hours` "Open Hours Recipe Verses", `recipe:reader` "Reader Recipe Verses", `recipe:showcase_wall` "Showcase Wall Recipe Verses" (A–Z by title), and `first_generation` "First generation" last. These are the seven recipes live today (`verse_recipe_instances`, 2026-10-19).
- `?section=` also takes a recipe shelf key (`recipe:reader`). Verses stay A–Z within each shelf.
- **B5-2.10.3:** hide a shelf with no row visible to the viewer (the catalog already lists only what the viewer may see).
- Placement only: admission (`join_mode`, the join and preview guards) does not change.
- **Verse-lane files touched (minimal, declared):** `verseArch/verseModel.js` (the `library_shelves` field, the shelf filter, `libraryShelves`) and `verseArch/verseService.js` (the `section` value check). The shelf rule itself is in Main: `roraArch/contracts/librarySections.js`.

## C5-2.12.3 The verse post settings sheet: verified, no server change

Every setting the sheet sends is proved at the API (`PATCH /rora/main/profile/verses/:verseId/publication`): audience `public`, `friends`, `self` and `inherit` ("Follows Verse visibility"), status `archived`, `removed` and `published`; owner only (`404` otherwise, Rora's Verses included); the database guard answers `400` "Profile visibility cannot be broader than this Verse's access." Turning the post off makes the Verse anonymous to everyone but its owner, and back on reverses it. The sheet's "Comments: members only" toggle uses C5-2.08.4.

## D8 `verse_engagement_settings` (new table)

`backend-logic/scripts/sql/MAIN_B5R2_2026-10-19_verse_engagement_settings.sql`, rollback `….rollback.sql`. One row per Verse: `comments_members_only` (default false), `anonymous_name` (NULL or 1–30 trimmed characters), `anonymous_picture` (NULL or a URL up to 2,048 characters), `updated_by`, `updated_at`. RLS on with no policy; only `service_role` is granted. **Sensitivity: low** (a new empty table; nothing existing changes). Proven on disposable PostgreSQL (6 checks, including the runtime identity's read and write). Applied only under the owner's release grant.

## C5-2.04.1 App first: in-app browsers are people, and a bounded app handoff (part 1)

**Why the tap inside a chat app did not open the app (iMac finding #402, HTTP proof):** the website's crawler rewrite matched any user agent containing `TikTok`, `Snapchat`, `Pinterest`, `Tumblr` or `WhatsApp`. A chat app's in-app browser carries its app's name in its user agent (an iPhone TikTok browser: `… Mobile/15E148 TikTok/47.1.0`), so a person's tap got the crawler card, whose script sends people to the `?rora_web=1` web copy, and that copy is excluded from Universal Links by design. The person never reached a path that opens the app.

**Now (`rora-frontend/vercel.json`, website deploy):**

| User agent | `/s/…` without `rora_web` |
|---|---|
| A definite crawler token: `Discordbot`, `Twitterbot`, `facebookexternalhit`, `Facebot` (iMessage), `Slackbot`, `LinkedInBot`, `TelegramBot`, `SkypeUriPreview`, `Pinterestbot`, `redditbot`, `Applebot`, `Googlebot`, `bingbot`, `DuckDuckBot`, `Iframely`, `Embedly`, `Bytespider`, `TikTokBot`, `TikTokSpider`, `Snap URL Preview`, `vkShare`, `Mastodon`, `Cardyb`, `Bluesky` | the preview card (as before) |
| An app name that is ALSO an in-app browser (`TikTok`, `Snapchat`, `Pinterest`, `Tumblr`, `WhatsApp`) | the card **only** when the agent is not a mobile in-app browser (`Mobile/<build>`, `; wv)`, `Mobile Safari/`, `musical_ly`, `BytedanceWebview`); otherwise the website, like any person |
| Everything else (Safari, Chrome, Instagram, Facebook, X and other in-app browsers) | the website (`/index.html`, the share landing page) |

`?rora_web=1` is never proxied. Proof: the real rewrite list evaluated in order against 13 people and 19 crawler fixtures (`tests/mainBatch5R2LinkRouting.test.mjs`). The live check is the owner's chat-app tap after the website deploy.

**The bounded content handoff** (for in-app browsers that keep an https tap inside themselves):

- Exactly `roratrial://link/s/<type>/<id>`, where `<type>/<id>` is `post/<postId>`, `verse-post/<postId>`, `verse/<verseId>` (ids `^[1-9][0-9]{0,18}$`) or `profile/<username as URL-encoded, ≤192 characters>`. No query, no fragment, no other host or path. It is **separate from the OAuth return** (`roratrial://oauth/return`), which keeps its own rule.
- The app maps it to the canonical `https://rorasocial.com/s/<type>/<id>` and opens it through the same dispatcher as App Links and Universal Links (C5-9.16 table). Anything else is ignored.
- The server builds it (`appHandoffUrl(canonical)` in `shareArch/shareMetaHtml.js`) for canonical share URLs on `rorasocial.com` and `app.rorasocial.com` only. The card page now shows **"Open in the Rora app"** (the handoff) above the web link; its script still sends a person to the web copy, so nothing auto-launches an app that may not be installed.
- **Native and client work (not server):** the shared parser in `rora-frontend/src/platform/urlPolicy.js` (android) accepts this exact shape; Android adds an intent filter for `roratrial` host `link` (path prefix `/s/`) beside the OAuth one; iOS already registers the `roratrial` scheme and forwards it (imac confirms). The share landing page (android) offers the same handoff as an "Open in Rora" button, then the sign-up path that holds the link (B5-2.04.2).
- `verse` links (`/s/verse/<verseId>`) are reserved here; their resolver and card arrive with C5-2.04 part 2.

## C5-2.04 part 2: Verse links, the person path, preview images and preview privacy (B5-2.04.2–04.4, 2.05.4, 2.06.4)

**Verse links (B5-2.05.4).** A new share type `verse`:
- `https://rorasocial.com/s/verse/<verseId>[/<slug>]`. `verseId` is `verses.verse_id`, `^[1-9][0-9]{0,9}$`.
- The share card's `shareUrl` (C5-2.05) is this link; `POST /api/share/canonical { type: "verse", id }` also builds it.
- `GET /api/share/resolve/verse/<id>` (anonymous) answers `{ type: "verse", id, canonicalUrl, title: "<name> on Rora", description, verse: { verseId, slug, name, tagline, description, recipeKey, visibility, isRoraVerse, anonymous, author, heroImageUrl, accentColor, memberCount, stats, previewPath }, destination: { inAppPath: "/main/<slug>/preview" } }`. The same card rule as C5-2.05, for a signed-out visitor: an anonymous Verse shows its anonymous author (G2), Rora's Verses show Rora. A draft, a contained Verse or a missing one is `404`.
- **App dispatch:** `verse` opens the Verse's preview (`/main/<slug>/preview`), where a viewer joins. The handoff `roratrial://link/s/verse/<id>` (C5-2.04.1) carries it too.

**The person path (B5-2.04.2).** `GET /s/<type>/<id>[/<slug>]` on the API host now sends every person straight to the website's share page (`302 https://rorasocial.com/s/…`) without resolving, so it never answers a person with an error page. The website's share page decides what to show: open the app (handoff), or the sign-up that holds the link, or the content when signed in (android). **The link held through sign-up and login, server side:** an OAuth start with `next=/s/…` returns to that same-origin path after the provider (`resolveFrontendRedirectTarget`; another origin falls back to `/app`, proved). Email sign-up and login keep `next` in the website (android).

**Preview images (B5-2.04.3).** The crawler card's `og:image` is now Rora's own generated image, for everything that is described:

| Link | Image (`og:image:width` × `height`) |
|---|---|
| A public post or Verse post | 1200 × 630: its image (or text on black), the author, the Rora star |
| A Verse | 1080 × 1080: the Verse's profile post card: hero, name, description, author row, **member count** where the profile says "Follows Verse visibility", static likes · comments · shares |
| A public profile | 1200 × 630: the banner under a tinted layer, the picture, display name, `@username`, the Rora star and a "View profile" pill |
| Anything not described | the brand image, as before |

- Route: `GET https://api.rorasocial.com/api/share/preview/<type>/<id>.jpg?v=<content hash>`, anonymous, `image/jpeg`, `Cache-Control: public, max-age=900`. `v` changes when what the image shows changes.
- **Which apps show it, and how:** apps that unfurl Open Graph or Twitter Cards are expected to show it: iMessage, WhatsApp, Telegram, Discord, Slack, X, Facebook, LinkedIn, Bluesky, Mastodon and Reddit. Each fetches the card through the website's crawler rewrite (C5-2.04.1) and shows the image with the title and description; every one of those crawler user agents is in the routing fixtures. Instagram and TikTok DMs preview links only where their own previewer does. The live unfurl in each app is the owner's check after the website deploy; no agent sends a real link.
- **Cost (B5-2.P.1):** rendered only when an image URL is fetched, at most two at a time, each source fetch bounded (4 s, 8 MB, https only, Rora's own media and site origins only, no credentials), with an in-memory cache of 48 renders. Measured locally: 50–230 ms per render. API routes never wait for it.
- Fonts: DejaVu Sans (Bitstream Vera licence, bundled in `backend-logic/shareArch/previewFonts/` with its licence), because the API container's fonts are not guaranteed.

**Preview privacy (B5-2.04.4, U10).** The card text and the image come from one model, built only from what an anonymous visitor may see:
- A public post or Verse post: the real post.
- **G1:** a Verse post the visitor may not read (invite-only, first generation, or a members-only post in a public Verse) whose Verse is listed: that Verse's generic card: its name, the template's art (an invite-only Verse's own image is members-only), member count, the anonymous or real author by the Verse's own rule, and **"Join to see this post"** as the description and on the image. Never the post's text, title or media. `noindex`.
- **G2:** a Verse anonymous to a visitor (its profile post is not public) shows the anonymous author, on the Verse card and as a post's creator when its owner wrote the post (the resolver's `creator` becomes `{ userId: null, username, displayName, profilePicture, anonymous: true }`).
- Missing, private, held, a private author, an outreach draft, a contained Verse, a non-public or hidden profile: the generic Rora card, identical for all. A non-public profile is not described (the DM card, C5-10.3, is where friends see it).
- Each source image is fetched like a visitor would fetch it (no credentials), so the media gateway's anonymous rule applies to the bytes too.

## C5-2.09, the rest of anonymity (B5-2.09.2)

- **Friends Activity:** an "entered" or "joined" event whose actor is the Verse's owner reaches a viewer only inside the owner's profile post audience (public, or friends for a friend). "Created" events already followed the post's audience. Other people's activity in the Verse is unchanged.
- **Verse Activity (a profile's activity bar):** a Verse the profile's user owns appears only to viewers inside its profile post audience, whatever the Verse's own visibility. Other Verses keep their rule.
- **The preview's member, founder and owner-badge lists:** the preview payload carries none (stats only; `founding_at` is a date, not a person), and its author row follows C5-2.09. Nothing further to hide there.
- **Not changed (Verse-lane route, reported):** the in-Verse member rail `GET /verses/:id/members` returns each member's Main account id (the owner's included, with `owner_user_id`) to members. A member the Verse is anonymous to could match the owner's id there. Changing that rail is a Verse-lane change.
- **Still to do:** the anonymous picture upload. It must pass image moderation (C16), and the media-safety release path can install only into its allow-listed targets, so it needs one more target (`verse_engagement_settings.anonymous_picture`): a widened `media_admissions` subject check plus two patched media-safety functions, proven on disposable Postgres. That is the next server unit.

## C5-2.11.3 media of a shared post for a viewer who never joined (D9)

- With D9 applied, the media authority (`authorize_owned_media_v4`) lets the participant of a DM read the images and video of a Verse post shared into that DM. That holds only when:
  - their seat in the thread is open;
  - the shared-post message is released and not moderated;
  - there is no block with its sender;
  - the post's tier is one a member could read (self-Verse `public`, `verse_only` or `followers`; a predefined Verse's `public`).
- Every earlier refusal still wins: copyright, moderation and pending review, Verse availability and containment, the Reader archive rule, author privacy, and blocks with the owner.
- Proven against the live function body (captured read-only) on disposable Postgres: 9 checks, including a byte-for-byte rollback and a refusal when the live function has drifted.
- **Not covered by D9 (Verse lane):** a Showcase work's cover is served by the Verse lane's work-image route (`/verses/:id/showcase/works/:postId/image`), which needs membership. A non-member DM recipient sees a Showcase work without its cover until that route accepts the DM grant.

## C5-2.10 owner answers F5 and F6: confirmed

`library_shelves` puts a first-generation Verse only on `first_generation`, and Tech, Anime and Car only on `predefined` (tests in `mainBatch4CatalogMedia` and `mainBatch5R2VerseEngagement`). Aesthetic (public since D4) is on `public`.

## C5-2.08.3 / C5-2.09 notifications on Verse comments (iMac review #417 R1, R2)

**When written** (the reply and mention emitters, for each recipient, from that recipient's own card facts):
- A recipient who may not read the Verse's comments gets **no event at all**: counts only (never joined an invite-only or first-generation Verse; members-only on), a block with the Verse's owner, a draft or a contained Verse. No comment text, no body preview, no push.
- When the **actor is the Verse's owner and the Verse is anonymous to the recipient**, the event carries the anonymous author everywhere:
  - `actorId: null`;
  - `actorUsername`, `actorDisplayName` and `actorPfp` from the anonymous author;
  - the message starts with the anonymous name;
  - `navTarget.anonymousActor: true`.

  The comment row keeps its real author for moderation, and the idempotency key still dedupes.
- Navigation never names the owner to someone the Verse is anonymous to: `route: "verse_card"`, with no `userId` or `profileUserId` (unit 1).

**When read** (`GET /rora/main/inbox/v2` and `GET /rora/main/inbox`; one batched card read per page):
- Every event with `target_type: "verse_post"` is re-checked against the reader's **current** card:
  - gone or not visible: withheld;
  - a reply, mention or comment event while the reader may see only counts: withheld;
  - the Verse anonymous to the reader: owner ids are stripped from navigation and focus;
  - when the owner is the actor (or the event was written for an anonymous actor): `actor_id: null`, the anonymous author's name, display name and picture, `identityState: "anonymous"`, and the message's leading handle replaced.
- So older events, and access that changed after an event was written, follow the current rule.
- **Push:** non-DM pushes carry only the policy's generic title and body (no actor, no text), and a recipient without access gets no event to push.
- **No server-only fields (#428 R1):** neither response carries `idempotency_key`, for any event, new or stored before this change. The stored key is unchanged, so a retried emission still dedupes.
- **v1 paging (#428 R7):** `GET /rora/main/inbox` filters during the scan, so a page is filled from events the reader may see. The scan is bounded (5 pages of 100 rows); when it stops short, `hasMore: true` comes with a usable `nextCursor` past what was withheld. `hasMore: true` always has a `nextCursor`, and a page may be shorter than `limit` (even empty) when everything scanned was withheld.

Proved with the real emitters and both read paths (`tests/mainBatch5R2NotificationPrivacy.test.mjs`, 11 tests), and with the iMac's own probe from #417 run unchanged against this source (9/9).

## C5-2.09 the in-Verse member rail (Verse-lane file, minimal)

`GET /verses/:id/members` (`verseArch/verseService.js` `listVerseMembershipsHandler`) asks Main whether the Verse is anonymous to the requester (`loadVerseCard`); if the answer can't be read, it hides.
- If anonymous, the owner's row has `id: null` and its default identifier `ch-<verseId>-<ownerId>` becomes `ch-<verseId>-owner`, and the response has `owner_user_id: null`.
- The owner's Verse persona (name, avatar) and `role: "owner"` stay, as the Verse itself shows them.
- Members inside the audience, and the owner, see the rail as before.

## C5-2.11.3 a shared Showcase work's cover for a non-member

- `GET` (and `HEAD`) `/rora/main/messages/threads/:threadId/messages/:messageId/shared-post/cover` streams the cover image.
- Every request re-proves the work:
  - the caller holds an **open** seat in the thread (`closed_at` null; D9's seat rule, #428 R6). This also holds for `GET …/shared-post` (the packet). Closing the conversation ends both; a new message reopens the seat, and the share reads again;
  - the message is fully visible to them;
  - the post is readable through the DM rule, with moderation and age checked;
  - the work is not archived.
- The Verse lane's exported resolver then checks the image resource: this Verse, the Showcase work authority, active, moderation-clean. Bytes stream `private, no-store`.
- No Verse-lane route or file was edited.
- A non-member's DM card media and the message-bound packet now point at this path; members keep `/verses/<id>/showcase/works/<postId>/image`. Other media of shared posts reach non-members through D9.

## C5-2.09.3 the anonymous author's picture (D10)

`POST /rora/main/verses/:verseId/anonymous-author/picture`, multipart `picture`:
- One image, the profile-image limits (8 MB, image types), for the Verse's owner only (`404` otherwise).
- `202 { verseId, commentsMembersOnly, anonymousAuthor, pendingPicture }`.
- The picture is staged privately and admitted to media safety as a `verse_visual` slot (`<verseId>:anonymous_picture`, target `verse_engagement_settings.anonymous_picture`). It shows only after image moderation releases it (owner answer C16: light checks, length plus image moderation).
- Until then the anonymous author keeps its current picture.
- `GET …/engagement-settings` adds `pendingPicture` while one is being checked.
- `PATCH … { removeAnonymousPicture: true }` (unit 1) clears it.
- Released, the picture is viewable by anyone who can see the Verse (D10's media-authority branch). Blocks with the owner, an unavailable Verse and copyright restrictions still refuse.
- Errors use the media-safety vocabulary (`unsupported_media_type`, `media_uploads_paused`, `temporarily_unavailable`).

## iMac review #423 of `7e2350ac`: corrections

- **R3 (D9):** a shared-post DM message whose moderation state is `pending_review` grants no media, even while its visibility reads `visible`, matching the moderation read filter. D9 sha256 is now `903772d8…e15ad4`. The proof has the case, and the iMac's own probe passes 10/10.
- **R4 (G2):** the anonymous-owner projection runs before anything is derived from a Verse post's creator. A Verse post's slug no longer comes from its creator for anyone: recipe title, then text, then `<verse>-post-<id>`. So neither an anonymous owner nor a link copied inside the owner's audience carries the owner's name into the JSON, `canonicalUrl`, `og:url`, App Links or web URLs.
- **R5 (preview image fetch):** the 8 MB source cap is enforced while streaming. A missing or false `Content-Length` cannot make the server buffer more, and the body is cancelled on overflow.

## iMac review #428 of `00f5ff39`: corrections

- **R1 follow-up:** inbox responses (v1 and v2) omit the server-only `idempotency_key` for every event, legacy rows included, through one response projection (`presentableInboxEvent`). The stored key is unchanged.
- **R6:** the shared-post packet and the Showcase cover read the message through a dedicated open-seat lookup (`findMessageForOpenParticipant`). `findMessageForParticipant` keeps its contract for its other callers (forward, reply).
- **R7:** v1 filters during a bounded scan and always returns a usable cursor.
- **Audit:** the release draft's D8 row now lists rollback `67c22fce…990ec`.

## Round 2: not yet published

Nothing in the server's round-2 scope. Kept and reported: banned members cannot write comments (a server decision on "ever joined").

---

# Round 3 (manifest revision 3)

**Base:** R3 `c61133d3` (deployed: API Railway `446995f5` from `52412cee`, tree-identical backend; installed on both phones). Everything below is a delta on R3, on `server/main-batch5` (`353dd5bf` merged first). **Status:** implemented in source and covered by isolated tests:
- `tests/mainBatch5R3JoinRequests.test.mjs` (14, the join-request flow at the API);
- `tests/mainBatch5R3ShareIdentity.test.mjs` (9);
- the D11 proof `tests/mainBatch5R3JoinAccepted.pgproof.mjs` (8 checks, disposable PostgreSQL 17.6).

Nothing is deployed. **D11** (one additive CHECK change) must be applied before the API that writes `verse_join_accepted`. Until then an accept still makes the member, but the requester's notice is refused by the CHECK. That failure is logged, never fails the accept, and is the reason D11 goes first.

**Fixtures used at the API (all synthetic, in memory):**
- people: the requester, the Verse's author (owner), another member, a non-member, a blocked user, a banned member, and an account hidden after asking;
- Verses: an invite-only recipe Verse, a public Verse, a first-generation Verse, Tech (in development) and Aesthetic.

## C5-3.04 Join requests (B5-3.04.2–04.6; owner answers B1–B5, E1)

**Who decides:** the Verse's owner, who is the one person who receives the request today. This is enforced in two places:
- the card is a row in the owner's own inbox, so anyone else acting on it gets `404` (another member and the requester are both tested);
- ownership is re-checked at the moment of the action (`403` if it changed).

### Routes

| Route | Answer |
|---|---|
| `GET /rora/main/verses/:verseId/join-request` | `200 { request, joinState, inDevelopment, firstGeneration }`, `Cache-Control: private, no-store`. `404` when the viewer cannot see the Verse (missing, inactive, an outreach draft, or a block either way). `451 verse_contained` when contained. **This is the status-first read** for every request, cancel and accept outcome. |
| `POST /rora/main/verses/:verseId/join-request` `{ message? }` (10 per hour per user) | `201 { request, joinState: "requested" }` for a new ask. `200 { request, alreadyPending: true, joinState: "requested" }` for an open ask, a double tap, or a silent decline still in its cool-down: no new row, and nothing reaches the owner. |
| `DELETE /rora/main/verses/:verseId/join-request` (20 per minute) | `200 { cancelled: true }`: the open ask is withdrawn and the owner's card is dismissed, or a silent decline is withdrawn. `200 { cancelled: true, alreadyCancelled: true }`: nothing was open. `409 { code: "join_request_decided", joinState: "member" }`: the owner already accepted. |
| `POST /rora/main/inbox/action { eventId, action: "approve" }`, the owner's **Accept** on the `verse_join_requested` card | `200 { resolved: true, action: "approve", membershipCreated, requester: { userId, username }, verse: { verse_id, slug, name, template_key, visibility, routes, manifest, defaultSurface } }`. Errors are below. |
| `POST /rora/main/inbox/action { eventId, action: "decline" }`, the owner's **Decline** | `200 { resolved: true, action: "decline", dismissed: true }`. The card disappears and the requester is told nothing. |

**`POST …/join-request` refusals** (the `code` fields are new):

| Status | `code` | `error` | When |
|---|---|---|---|
| `400` | — | You already own this Verse. | the owner asks |
| `400` | `VERSE_NOT_REQUESTABLE` | This Verse can be joined directly. | public, unlisted or Aesthetic: use Join |
| `403` | `VERSE_LOCKED` | This verse is locked | first generation, or a member the owner banned |
| `403` | `VERSE_IN_DEVELOPMENT` | This verse is in development. Coming soon. | Tech, Anime, Car |
| `403` | `join_request_refused` | You cannot request to join this Verse. | a block either way |
| `409` | `ALREADY_MEMBER` | — | already a member |
| `451` | — | — | the Verse is contained |
| `404` | — | — | the Verse is missing |

**Accept errors:**
- `409 join_request_unavailable`: the ask can no longer become a membership (first generation, a block, a ban, or the requester's account is gone or hidden). It is closed as a silent decline and the card is dismissed.
- `503 join_request_accept_failed`: the membership write failed. The request goes back to pending and the card stays, so Accept can be pressed again.
- `451`: the Verse is contained. Nothing is decided and the card stays.
- `404`: the card is no longer actionable (already handled, withdrawn, or hidden by a block).
- `200 { alreadyDecided }`: someone else decided first.

### `joinState`: one value for the preview button

| `joinState` | Button | Toast on tap |
|---|---|---|
| `member` | **Enter**. Greyed when `inDevelopment` (Tech, Anime and Car members, account 28's case) | greyed: `failRora("This verse is in development. Coming soon.")` |
| `joinable` | **Join** (public, and Aesthetic). It uses the existing `POST /rora/main/verses/join`. | — |
| `requestable` | **Request to join** | none (B5) |
| `requested` | **Request sent**. A tap asks "Cancel your request?" and confirming sends `DELETE`. | none |
| `locked` | greyed **Join** (first generation, or banned) | `failRora("This verse is locked")` |
| `in_development` | greyed **Join** (Tech, Anime, Car) | `failRora("This verse is in development. Coming soon.")` |

First-generation **members** read `member` and enter normally (E1).

### Silent decline and cool-down (owner answer B2)

The cool-down is **24 hours** from the decline (`JOIN_REQUEST_DECLINE_COOLDOWN_MS`). During it:
- the requester's `GET` reads `requested`, with `request.status: "pending"` and `decidedAt: null`. The word "declined" never appears in their responses;
- asking again answers `200 alreadyPending`, creates nothing and reaches no one;
- `DELETE` answers `cancelled`, then `GET` reads `requestable`, and asking again reads `requested`, still silently.

After the cool-down, a new ask is a new card in the owner's inbox. The decline itself (status, decider, time) is never rewritten. Only `metadata.requester_withdrew_at` moves.

### Inbox events

- **Owner card `verse_join_requested`** (bucket `requests`, actionable, `actions: ["approve", "decline"]`). The **labels are now `{ approve: "Accept", decline: "Decline" }`**; the action keys are unchanged.
  - The actor is the requester: `actor_id`, `actor_username` (tap the picture to open `/profile/<username>`), `actor_pfp` and `actor_display_name`.
  - `action_payload`: `{ requestId, requesterId, verseId, verseSlug, verseName, requestMessage, actions }`.
  - The old note "Approving sends them an invitation they can accept." is no longer true.
- **Requester notice `verse_join_accepted`** (new; bucket `social`; gated by `verseMembership`; not actionable).
  - `message`: `"<Verse name> invitation request accepted"`.
  - It is **actor-less**: `actor_id: null` and `actor_display_name` = the Verse name, so an anonymous Verse never names its owner (C5-2.09).
  - `nav_target`: `{ route: "verse_preview", verseId, slug, verseSlug, verseName }`, which opens the preview, now reading Enter.
  - `action_payload`: `{ requestId, verseId, verseSlug, verseName }`.
  - The push is "Join request" / "Your request to join a Verse was accepted." and is re-checked against the requester's membership before sending.
  - For the **native font** (U11), every inbox row carries it (next bullet).
- **`verse_identity` on every Verse notification (unit 3, U11).** Both inbox reads (`GET /rora/main/inbox` and `/inbox/v2`) add `verse_identity: { verseId, name, fontClass, nativeFontFamily }` to every event about a Verse (`target_type` `"verse"` or `"verse_post"`), when the reader can see that Verse as a card.
  - It covers `verse_join_requested`, `verse_join_accepted`, `verse_member_joined`, invites, lifecycle, and Verse-post likes, comments and replies.
  - Render "<name> invitation request accepted" with `name` in `fontClass`, else `nativeFontFamily`, else the Rora default.
  - The data comes from the same one card read per page (no per-row query), and the snapshot is never stored, so a font change shows on the next read.
  - A `"verse"` event whose card the reader can't see (for example `verse_removed`) is passed through unchanged, with no `verse_identity`. Withholding is exactly as in round 2.
  - The description is never included.
- **`verse_join_declined`** is retired: never written again, and old rows still render.
- **The frontend registry must mirror this** (`tests/inboxEventVocabulary.contract.mjs` checks it). The exact entry is below; with it the contract passes 31/31 (proved on a scratch copy):

```diff
-    actionLabels: { approve: "Approve", decline: "Decline" },
+    actionLabels: { approve: "Accept", decline: "Decline" },
   },
-  verse_join_declined: { label: "Join request", icon: "DoorClosed", bucket: "social" },
+  verse_join_accepted: { label: "Join request", icon: "DoorOpen", bucket: "social" },
+  verse_join_declined: { label: "Join request", icon: "DoorClosed", bucket: "social", retired: true },
```

### Accept is one reconcilable operation (iMac review #496 R1)

An Accept **claims** the request (`pending` to `approved`, single winner) together with `metadata.acceptance = { state: "in_progress", attempt, startedAt }`. Until the membership exists, nothing is decided:
- The requester's `GET` reads `requested` (`request.status: "pending"`, `decidedAt: null`), and `POST` answers `200 alreadyPending`.
- The requester's `DELETE` answers `409 { code: "join_request_accept_in_progress", joinState: "requested" }`, so a cancel cannot win half-way.
- A **duplicate Accept**, or a Decline, answers `409 { code: "join_request_accept_in_progress" }`, and **the card stays actionable**.

**When the attempt ends:**
- **Success:** `acceptance.state` becomes `done`, the requester gets one `verse_join_accepted`, and the card resolves.
- **Failure** (`503 join_request_accept_failed`): the request is released back to `pending` (no decision recorded) and the card stays actionable. Only the attempt holding the claim can release it, and nothing is resent.
- **The attempt died** (the process stopped):
  - **Status first:** the next Accept reads the membership. If it exists, the acceptance is finished (`200 { reconciled: true, membershipCreated: false }`, one notice, card resolved).
  - If it doesn't exist and the attempt is older than **2 minutes**, the Accept takes it over with a new attempt id and completes.
  - Inside that window the Accept answers `409 join_request_accept_in_progress`.

**The membership itself (iMac review #502 R1, D12).** The membership is written by `accept_verse_join_request_v1` (D12) in **one transaction**. That transaction locks the request row `FOR UPDATE`, and acts only while the request is still **this attempt's** acceptance in progress and the caller still owns the Verse. It then creates the membership (the live `ensure_self_verse_identity_v1`, idempotent; it refuses a banned member) **and** marks the acceptance `done`.
- Otherwise it changes nothing and answers `superseded`, `missing` or `not_owner`.
- An attempt that was taken over, or whose request was cancelled, released or decided meanwhile, can therefore never create a membership afterwards.

**The service honours the outcome:**
- Only `accepted` sends the notice and a `200`.
- Any other outcome answers `409 join_request_superseded` (or `join_request_accept_in_progress` if another attempt holds the request now). There is no notice and no success, and on `not_owner` the attempt's hold is released.
- A raise or a transport failure: the hold is released, guarded, and the answer is `503`.
- **Lost response:** D12 committed but the card is still actionable. The next Accept reads status first (`approved` + `done`), sends the notice once (idempotency key) and resolves the card (`200 { reconciled: true, alreadyDecided: "approved" }`).

There is no table or column change: `approved` plus the metadata, every metadata step guarded on the attempt id (`contains`), and the commit itself guarded under the row lock (D12).

### v2 inbox presentation (iMac review #496 R2)

`verse_join_accepted` (and the retired `verse_join_declined`) are actor-less by design. In `/inbox/v2` they are presented **as the Verse**:
- `actor_id: null`, `actor_username: null`, `actor_pfp: null`;
- `actor_display_name`: the Verse's name (from `verse_identity`, or the stored label);
- `identityState: "verse"` (a new value);
- the stored `message` ("<name> invitation request accepted") is kept.

They are never "Unavailable account", and they never name the person who accepted.

### Reliability, rate limits and what stays

- **Reliability (U4):**
  - One open ask per (Verse, person), enforced by the live pending-unique index.
  - `POST` is idempotent and returns the same request.
  - Accept and Cancel race through the `status = 'pending'` guard, and exactly one wins.
  - On an uncertain outcome the client reads `GET` first, and never blindly resends.
- **Limits:** request 10 per hour per user, cancel 20 per minute, inbox actions 30 per minute (all existing), plus the decline cool-down. No per-row queries: each call reads a fixed set of rows for one Verse.
- **Unchanged:**
  - invitation links and tokens (`/verses/join/:token`, `verse_invite_received`);
  - the owner's queue `GET /rora/main/verses/:verseId/join-requests`;
  - public joins (`POST /rora/main/verses/join`).
- **Accept records** the owner audit `MEMBER_JOINED` (`joinPath: "join_request_accept"`) and refreshes the requester's Verse hub.

## C5-3.01 Card identity: own description, display name, native font (B5-3.01.5, B5-3.03.1, U11)

### Why cards showed placeholders

**Server causes (fixed at the source here):**
1. **Recommended cards:** the API replaced an empty description with the text **"No verse description yet"** (`recommendationV2Service`). It now sends `""`.
2. **Joined hub and recommended cards** read `builder_config`. That is frozen at cutover for canonical Verses (VL018), so later edits only reach `compiled_payload`. Both now read the Verse's authoritative surface (`effectiveBuilderSurface`).
   - Production today (read-only, 2026-10-20): descriptions agree for all 63 active Verses, and only the taglines of 183 and 213 differ. So nothing changes visibly today, and future edits will show.

**Client causes (android; file evidence at R3):**
- `VersesSection.jsx` Joined (~2234) puts `PLACEHOLDER_VERSE_DESCRIPTIONS[key]` **before** `row.description`.
- The Library (~2354) prefixes `` `${catalogIdentityLabel(row)} — ` ``, prefers `tagline` over `description`, and falls back to "No verse description yet". Rora's own Verses have no builder description, which is why Aesthetic differs between Library and Joined.
- The card-tap overlay (`browseDescription`, ~1171) glues the placeholder to the base description.

**Hyphens ("My-Liblary"):** every server card source returns the **display name** (`compiled_payload.name`, which all 63 active Verses have). Verse 303 is `MY LIBLARY`, slug `my-liblary`. The hyphenated form comes from client fallbacks to the slug (`titleCaseVerse(key)`, `row.slug`).

### The new field

**One server source for every card.** Each item of `GET /rora/main/verses/engagement?ids=…` (the batch every card already calls for its stats) and each Verse share card (`GET /rora/main/verses/:verseId/share-card`, and the DM Verse card built from it) now carries:

```
identity: {
  name,               // the display name, never the slug. Rora's own Verses: the registry name ("Aesthetic Verse", "Tech Verse")
  description,        // the Verse's OWN description, exactly; Rora's own Verses: their built-in one; null when none
  descriptionState,   // "present" | "none" | "withheld"
  fontClass,          // Rora's own Verses (e.g. "verse-font-aesthetics"), else null
  nativeFontFamily    // the Verse's compiled display font (C5-8.1 rule), else null
}
```

**The own-description rule, amended in unit 2** (android's audit request #485): one helper, `roraArch/contracts/verseOwnDescription.js`, is the rule the **Verse preview's info already uses**: `showcase.description`, then the surface `description`, both from the authoritative surface. Rora's own Verses fall back to their built-in description.
- It is used by `identity.description`, the Joined hub's `description`, recommended cards and the share/DM card.
- The share card previously put the surface description first. In production (read-only, 63 active Verses), **18 canonical Verses have a showcase description that differs from the surface one** (for example 158, 230–236), so the card's one line now matches the start of what verse info shows in full.
- **The audit android asked for, answered:**
  1. The hub's `builder_config.description` is replaced by this rule (unit 1 moved it to the authoritative surface; unit 2 adds showcase-first).
  2. The Library's `GET /verses/discover` (`verseArch`, left untouched) returns `description` = the surface description, plus the full `showcase` object, `showcase.description` included, for every row except catalog-only ones. Its projection does carry the authoritative surface for canonical Verses; it just doesn't apply showcase-first. No other location holds a description (production read, all 63 active Verses: 0 under the feed hero `ui`, the payload root, the manifest root or the recipe).
  3. **Use `identity.description`** (the engagement batch) for every card, and don't recombine catalog fields.

**Client rule:**
- **Name:** `identity.name`, in `fontClass` if present, else `nativeFontFamily`, else the Rora default. Never the slug.
- **Description:** `identity.description` on one line with an ellipsis, with nothing in front of it.
  - `descriptionState: "none"` shows the quiet grey **"No description yet"**.
  - `"withheld"` is a catalog-only listing seen by a non-member. Under the owner decision of 2026-10-17 it shows identification metadata only. The server does not send the text; how the card shows that is the client's call, and it is not "No description yet" (the Verse has one).
- **Rora's own Verses** keep their built-in description. The server's is the `verse_metadata` one; the client's richer `VERSE_RICH_DESCRIPTIONS` also exists. **Use one source on every surface** (the client chooses).
- **Additive:** no existing field changed.

**Every card source and its fields:**

| Card | Route | Name | Description |
|---|---|---|---|
| Joined | `GET /rora/main/verses/hub` `joined[]` | `title` (display name) | `description` (own; Rora's: built-in), now from the authoritative surface |
| Library | `GET /verses/discover` | `name` | `description` (own); `null` for Rora's own and for catalog-only rows. Use `identity` |
| Owned | `GET /verses/mine?scope=owned` | `name` | `description` (the database RPC reads `builder_config`, which equals the surface for every Verse today) |
| Recommended | `GET /rora/main/verses/hub` `recommended[]` | `title` | `description` (own, `""` when none: **no placeholder**) |
| Any card | `GET /rora/main/verses/engagement?ids=` | `identity.name` | `identity.description` + `descriptionState` (**preferred**) |

`verseArch` (the Library and Owned routes) is untouched; `identity` covers both without a Verse-lane edit.

## C5-3.06 Profile share to anyone, and the 10-recipient cap (B5-3.06.2, B5-3.06.3): no server change

### Profile share to non-friends

C5-10.3 already allows it. The search finds anyone, and `canSend` follows the **recipient's own** message setting. The send path (`POST /rora/main/feed/share`, `contentType: "profile"`) accepts a non-friend whose setting allows them, and answers `403 dm_policy_blocked` otherwise.

Proved again with the real policy code (`tests/mainBatch5R3ShareIdentity.test.mjs`):
- a stranger who accepts "everyone" can be selected;
- a friend with "friends only" can be selected;
- a stranger with "friends only" is greyed, `unavailableReason: "messaging_policy"`;
- a friend with "nobody" is greyed;
- a stranger with no stored setting is greyed: friends only, under the 2026-09-12 privacy repair A01–A10 ("a missing settings row is not an adult default").

**Fact for the owner (production, read-only aggregate, 2026-10-20):** of 43 accounts, **36 store `friends`**, 5 `everyone`, 0 `none`, and 2 have none. So most non-friends will show greyed with "Can't receive". That is their own setting, which the owner's rule keeps. Changing anyone's stored setting would be a data change outside the recorded answers, so it is **not** done. It is listed for the owner's decision in the release draft.

### The 10-recipient cap

No send path takes several recipients at once. `shareContentSchema` is strict and names **exactly one** destination (`friendId` or `threadId`); a list (`friendIds`, an array `friendId`, `recipients`) is refused with `400`, so 11 can never go in one request (tested). The client sends one reliable request per selected person, so the cap of 10 per send is the client's selection rule (B5-3.06.3).

## C5-3.04.2 Every Verse can be previewed (android contract request #513; B5-3.04.1, 04.2, E1)

**Cause** (production, read-only, 2026-10-20: [diagnosis](server/evidence/r3-unit6/production-diagnosis-anime-preview.md)):
- `GET /verses/preview/anime` resolved Verse 3 (active, invite-only, Rora's own, first generation).
- The access contract denied the signed-in non-member (account 30 has no Anime persona), and the handler answered 404.
- The same 404 met every non-member preview of an invite-only Verse.

**Contract.** `GET /verses/preview/:slug` (the route and its `versePreviewAccess` decision are unchanged):

| Viewer | Answer |
|---|---|
| Owner or member (Tech, Anime and Car members: account 28) | The **full** preview, as before. Read `GET /rora/main/verses/:id/join-request` for `joinState: "member"` + `inDevelopment: true` (greyed Enter). |
| Public or unlisted, or a valid invite | As before (full, or the invitation card). |
| **Signed in, full preview refused** (invite-only, first generation, Tech/Anime/Car) | **`200` card-only preview**, `access: "catalog"`. See below. |
| Signed out, or the Verse is not visible as a card (blocked by its owner, a draft, contained, not active) | `404`, as before. U9: no signed-out content view. |

**The card-only preview:**

```
{ access: "catalog",
  verse: { verse_id, slug, name, template_key, visibility, status, is_predefined },
  identity: { name, description, descriptionState, fontClass, nativeFontFamily },
  showcase: { title, tagline, description, heroImageUrl, backgroundImageUrl, heroImagePosition, backgroundImagePosition, stats: [] },
  author,                                   // the card's author (anonymity rules), or null
  viewer: { authenticated: true, isMember: false, isOwner: false, cta: "invite_required",
            joinState: "in_development" | "requestable" | "requested" | "locked", inDevelopment } }
```

- **Nothing new is disclosed.** This is the Verse's card exactly as this viewer may already get it (C5-2.05 share card: active, not a draft, not contained, no block with the owner, anonymity, owner-image and catalog-only rules), plus their join state. The Library already lists these Verses.
- **What it never includes:** member, room or activity counts, routes, a manifest, contents, or owner tools.
- **For each Verse:**
  - Tech, Anime and Car show the registry name and built-in description, and `joinState: "in_development"`: a greyed Join with `failRora("This verse is in development. Coming soon.")`.
  - An invite-only Verse shows `requestable` or `requested`.
  - A first-generation Verse shows `locked` ("This verse is locked").
  - Aesthetic stays public and complete (the full preview, `joinable`).
- **Client:** render the hero, the name (native font) and the description from this payload, and the button from `viewer.joinState`, which `GET …/join-request` also answers. Show no stats.
- **Files:**
  - `roraArch/services/verseCatalogPreview.js` (Main);
  - **`verseArch/verseService.js` `getVersePreview`: a minimal Verse-lane edit**, 8 lines in the `denied` branch only.

## C5-3.L1 Legal source binding for the round-3 backend (android #521)

`shared/legal/release.json` binds the sha256 of source files to the legal release, and the guarded mobile build stops on a mismatch (`source_mismatch`).
- **The one stale binding:** among the files the round-3 server delta changes (`353dd5bf..d04f0099`), only `backend-logic/verseArch/verseService.js` is bound (C5-3.04.2).
- **Refreshed** from the R3 blob `176fc094…593b` to the exact `d04f0099` blob `adb937b307f8abfbe8128e690b0c1d613c8161297aef5da92d9c55aa511c6137` (equal to the working tree; not a newline conversion). Nothing else changed.
- `activationAllowed` stays `false`.
- **`node scripts/checkLegalRelease.mjs`:** only the four inherited readiness issues remain (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`). They are untouched, as in R3.
- **Tests:** `legalArtifactGuard` 2/2; `legalRelease` passes.
- [Evidence](server/evidence/r3-unit7/legal-binding-refresh.txt).

## D11 `verse_join_accepted` (inbox event type)

- **Files:**
  - `backend-logic/scripts/sql/MAIN_B5R3_2026-10-20_verse_join_accepted_event.sql` (sha256 `4d1aecd2599c3f17899e42310d47cb108b988584781f6b799ee6b16a9ea02e9f`);
  - its rollback `…event.rollback.sql` (sha256 `5afba3a75830fe489091b483279a009319cc26b4f23ed8015401ed7c8b3c7ba6`).
- **Change:** extends the live `inbox_events_valid_event_type` CHECK with `verse_join_accepted`. It is additive and widening only: no row is rewritten (adding the CHECK validates the existing rows under a brief lock), and no grant, policy, index or table changes. It is idempotent, and it preserves any value another track added (it extends the live expression).
- **Sensitivity: low.** It is pre-approved under E3 as implementing B1. No new table, so no D-066 runtime read applies.
- **`verse_join_requests` needs nothing:** its live status CHECK already allows pending, approved, declined and cancelled, and there are 0 rows today.
- **Rollback:** narrows the CHECK back only while no `verse_join_accepted` row exists; otherwise it stops and deletes nothing. It is not needed to roll the API back.

## D12 `accept_verse_join_request_v1` (the one-transaction accept)

- **Files:**
  - `backend-logic/scripts/sql/MAIN_B5R3_2026-10-20_accept_verse_join_request.sql` (sha256 `09213bbe0c57e5037cccfcdcd17f6855e9bfa7262cbc63fac856da921b740b26`);
  - its rollback `…accept_verse_join_request.rollback.sql` (sha256 `1c98b123aba96a4dd5bca1c140d180ec4413313f09312d3e7014e9f88e08567c`).
- **Change:** one new function. `SECURITY DEFINER`, `search_path` pinned to `public, pg_temp`, `EXECUTE` for `service_role` only (`PUBLIC`, `anon` and `authenticated` are revoked). No table, row, grant or policy of an existing object changes.
- **Sensitivity: high by kind** (it creates memberships). It is pre-approved under E3 as the implementation of B1.
- **Risk:** low.
  - It acts only on a request this attempt holds.
  - It reuses the live identity function in the same transaction, so ban refusal and its per-coordinate advisory lock still apply.
  - Each call holds a row lock on one request for the length of one membership write.
- **Proof:** disposable PostgreSQL 17.6, **9/9**, with the live identity function verbatim (`tests/fixtures/ensure_self_verse_identity_v1.live-2026-10-20.sql`, sha256 `60f8bd08…20eb`). It covers:
  - the grants;
  - the runtime-identity call;
  - the happy path and its replay;
  - **the review case** (taken over, released, cancelled, then the old attempt arrives: nothing);
  - a newer attempt finished first;
  - **a real two-connection lock race**;
  - a ban rolling everything back;
  - an ownership change;
  - non-approved statuses;
  - the rollback and re-apply.
- **D-066-style runtime-identity call** (no new table; included for the new function): as the backend's runtime identity (`service_role`, through the API's PostgREST client), `rpc accept_verse_join_request_v1 { p_request_id: -1, p_attempt: "probe", p_owner_user_id: -1, p_profiledata: {} }` answers `{ "outcome": "missing" }`. It locks and writes nothing.
- **Rollback:** roll the API back **first**, then drop the function. Memberships it created stay; they are real members.

## Round 3: not yet published

- **Server-side items not in this source:**
  - the release proposal (at assembly);
  - reviews of iOS sources as they arrive.
- **Judgment calls recorded:**
  - a banned member's preview reads `locked`;
  - accept-time refusals close as a silent decline;
  - Rora's own Verse names come from the registry.
