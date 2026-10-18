# MAIN-B5 server contracts

Server-owned contracts for Rora Main Refinement Batch 5, with stable IDs. Each one names its routes, payloads, error mapping and limits. The source is on `server/main-batch5`; the commit implementing each contract is listed in [the server index section](index.md#server).

**Status:** implemented in source and covered by isolated tests. None is deployed: production runs R2 `4bc50183` until the owner applies the B5 release proposal. **C5-6.1 needs its migration applied before the backend deploy.**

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
  - Proven on disposable PostgreSQL 17.6 (7 checks). Rollback: `….rollback.sql`.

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
  - `200 { reportId, duplicate: true, message }`: the same account already reported this operation ID. Also show "Reported";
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
  | A private author's post | `403 share_recipient_post_access_denied` |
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
| `unavailable` | Gone or held; a member who may not read it; or the Verse is unavailable or contained | `{ contentId, contentType, unavailable: true, access: "unavailable" }`, body "Shared content is unavailable." |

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
| `400 invalid_post_id` · `503 post_packet_unavailable` (`Retry-After: 3`) | |

**B5-09.4 (why Reader posts showed no preview):**
- The share sheet asks the anonymous public resolver `GET /api/share/resolve/verse-post/:id`. Reader works are members-only (`visibility: followers`), so it answers 404, correctly, because the link is public.
- The sheet then falls back to the packet's `payload.text` and media. A Reader work carries its title and excerpt in `recipeContent` and has neither text nor media, so the sheet showed an empty card.
- **Fix:** render the native preview from the packet's `extra.recipeContent` (the feed already holds it), or fetch this endpoint where no packet is at hand (Profile, a DM, a deep link). This endpoint answers for the signed-in sender, so every Verse type gets its native preview.

## C5-15.8 Author on comment rows (B5-15.8)

Comment rows now carry an authoritative `isAuthor: boolean`:
- **Profile Verse post comments:** the rows of `GET` and `POST /rora/main/profile/verses/:verseId/comments`, the edit response and the library's comment previews. `isAuthor` is true when the commenter is the Verse's owner, who published it.
- **Joined-feed Verse comments:** the `projectVerseComments` rows used by the comment overlay, creates and edits. True only when the commenter is the post's author account **and** wrote with the post's own persona. It is never a display-name match.

---

## Not yet published (next server units)

| Contract | Requirement | Planned |
|---|---|---|
| C5-1.4 | Server receipts for comment **edits** and Profile Verse comment creates, so Retry can be status-first (android's open dependency) | next |
| C5-5.2 | Save for every Verse post type in the ellipsis menu | next |
| C5-8.1 | Native title font in the Joined-feed bundle payload | next |
| C5-9.15 / C5-9.16 / C5-10.1 | Link pages with Open Graph and Twitter Card data for posts and profiles, App Links and Universal Links association files, and the deep-link routes. Domain, hosting and DNS go in the release proposal | next |
| C5-10.3 | User search for profile share | next |
| C5-11.4 | Grouped multi-attachment messages, in order | next |
| C5-12.x | Library sections: Predefined → Public → Invite-only → First generation. Aesthetic becomes public (a sensitive data change) | next |
| C5-14.x | The Deactivate investigation and dormant semantics (sensitive) | next |
| C5-2.2 / C5-16.7 | Background-refresh contracts | next |
