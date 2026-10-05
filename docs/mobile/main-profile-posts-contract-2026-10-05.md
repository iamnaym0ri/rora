# Main profile posts — additive contract r1

5 October 2026. Server helper for replacement brief §6 / §10.2.1. This contract is usable source for integration, not a production deployment receipt. The server lead publishes the tested implementation pin and actual rollout in `docs/mobile/product-readiness/server-status.json`.

## Inventory and scope

The current profile payload is `profile_verse_library_v1`; the default profile library and joined-Verse Feed remain unchanged. Existing routes are:

| Route | Existing purpose |
| --- | --- |
| `GET /rora/main/content/list?authorUserId=<id>` | Main-only list, with persisted audience filtering. It does not gate the profile's privacy and has no durable owner publication-state contract. Filtering after the candidate page can leave paging without a usable cursor. |
| `GET /rora/main/content/:postId` | Canonical Main detail, with its existing viewer/audience/moderation/age checks. |
| `POST /rora/main/content/create` | Existing composer create and operation-ID replay. |
| `DELETE /rora/main/content/:postId` | Existing owner-only Main deletion; returns `{ "deleted": true, "postId": 123 }`. |
| `POST /rora/main/content/delete-batch` | Existing owner-only Main batch deletion. |
| `GET /rora/main/posts` | Deprecated feed-shaped Main list. |
| `GET /rora/main/friends-corner/:friendId/posts` | Legacy friend-specific list, not an own-profile management surface. |
| `POST /rora/main/feed/share` | Existing authorized conversation share, source resolved again on read. |
| `POST /api/share/canonical`, `GET /api/share/resolve/post/:id`, `GET /s/post/:id/:slug` | Existing external share system. External Main shares require public, currently readable content. Canonical Main in-app destination is `/main/feed?post=<id>`. |

The added route below is the narrow profile discovery/management projection. No Main editing route, new audience, schema migration, media capability, timeline replacement, or second deletion authority is introduced.

## Request

`GET /rora/main/profile/:userId/posts?limit=20&before=<URL-encoded nextCursor>`

Requires the normal authenticated Main session and its existing account/legal/age gates. The route has its own per-account `profile-posts` rate bucket: 60 requests / 60 seconds.

- `userId`: positive safe integer, the profile's account ID (from existing profile/resolve).
- `limit`: positive integer 1–40, default 20. Invalid values return 400; they are not silently truncated.
- `before`: optional composite cursor returned by this route. Pass it unchanged with normal URL encoding. Order is newest `created_at`, then highest post ID. Equal timestamps preserve six fractional digits. Empty/absent starts at the newest page.
- `since`, `type`, and `authorUserId` are not supported on this profile route and return 400 if supplied. The path determines the author; both Main posts and Main tweets are included. Verse rows are excluded.

## Response

```json
{
  "profileUserId": 28,
  "isOwnProfile": true,
  "items": [
    {
      "id": 123,
      "postType": "tweet",
      "author": {
        "userId": 28,
        "username": "example",
        "displayName": "Example",
        "pfp": "",
        "profileVisibility": "public"
      },
      "textContent": "A Main post",
      "caption": null,
      "media": [],
      "counters": { "likeCount": 0, "commentCount": 0, "shareCount": 0, "viewCount": 0, "saveCount": 0 },
      "likedByMe": false,
      "contentPolicy": { "allowLikes": true, "allowComments": true, "replyPermission": "everyone" },
      "mentions": [],
      "videoMeta": null,
      "contentWarning": false,
      "createdAt": "2026-10-05T12:00:00.123456Z",
      "cursor": "2026-10-05T12:00:00.123456|123",
      "sensitive": false,
      "publication": { "status": "published", "canDelete": true },
      "unavailable": false
    }
  ],
  "hasMore": false,
  "nextCursor": null,
  "restricted": false
}
```

Each item retains the existing `MainContentRow` shape from `mainContentContract.js`. The additions are:

| Field | Meaning |
| --- | --- |
| `publication.status = "published"` | Currently readable by this viewer under the existing post audience and policies. This does **not** mean publicly visible: an author's private post can have this status. |
| `publication.status = "in_review"` | Owner only. Current canonical moderation state is pending review and soft-hidden or quarantined. |
| `publication.status = "removed"` | Owner only. Current canonical moderation disposition is removed, while the post row still exists for management. |
| `publication.status = "unavailable"` | Owner only. Another current hold, classification, or viewer-age restriction withholds this content. |
| `publication.canDelete` | True only on one's own profile; existing DELETE still independently checks current ownership. |
| `unavailable` | True for an owner management notice. Do not render content actions or navigate it as a readable post. Confirmed Delete remains available. |
| `review` | Present only for canonical pending review: `{ "status": "in_review", "reason": "<current hold reason or awaiting_human_review>" }`. Omitted after clearance. Do not reuse a stale create receipt as review authority. |

A withheld owner notice has `textContent: null`, `caption: null`, `media: []`, `mentions: []`, `videoMeta: null`, zero counters, `likedByMe: false`, and `sensitive: false`. Its `contentPolicy` is the normal default shape, **not** a grant to interact. No original metadata, copied body, media reference or internal moderation packet is serialized. Its ID, type, author and timestamp remain so the owner can identify/manage the stored post. The author receives ordinary content/media for readable public, friends and private posts.

Other viewers receive only readable rows; they never receive owner review/removed/restricted notices. The post audience is the persisted Main rule: public, mutual accepted friendship for `friends`/`followers`, or author-only private. Profile privacy additionally applies using the existing Main Settings authority and legacy fallback. Contact block, lifecycle, ban, canonical moderation disposition, enforced classification and request age apply on every request. Mature material requires known eligible age; prohibited content is withheld even from adult authors. Restrict alone is not Block.

Images/video/avatar references use the existing canonical media projection. The byte gateway remains authoritative on every request and does not gain an owner bypass for held media. Revoke/delete/review changes are resolved on refresh; this list grants no durable permission.

## Paging, empty and restricted states

`restricted: true` with empty items, `hasMore: false`, and `nextCursor: null` means the profile privacy rule denies this viewer. It discloses no post count or owner states. A missing, blocked, deactivated-other-account, lifecycle-hidden or banned profile returns 404 instead.

For permitted profiles, `restricted` is false. An empty terminal page means no currently eligible remaining Main posts; do not label it as a promise that the account has never posted. There is no total count.

The server examines at most 400 audience-eligible candidate rows per request in 80-row batches, filtering before selecting the returned visible page. If a long withheld run exhausts that budget, a response may have empty `items`, `hasMore: true`, and a non-null advancing `nextCursor`. Continue using that cursor to reach older eligible content; do not treat empty items alone as terminal. `hasMore` means candidates remain, not a promise of another readable row. Always use the response's `nextCursor`, which may differ from the last returned item's cursor when it passes withheld candidates. Refresh starts without a cursor. Clear old rows/cursors on account or profile changes.

## Failure semantics and existing actions

| HTTP | Body / behavior |
| --- | --- |
| 200 | Envelope above, including truthful restricted/empty states. |
| 400 | `{ "error": "Invalid profile posts query" }`. |
| 401 / existing auth gate refusal | Existing Main authentication/lifecycle/legal middleware contract. |
| 404 | `{ "error": "Profile not available" }`; no distinction between unavailable causes. |
| 429 | `{ "error": "Too many requests" }`. |
| 500 | `{ "error": "Failed to list profile posts" }`; required policy/database lookup failed. Keep a retry state, not an empty-success message. |

Readable items can use the existing canonical detail and interaction routes. External sharing must still use the existing shareability resolver; `published` is not an external-share permission. Unavailable owner items stay as notices and use existing confirmed DELETE. After successful delete, remove the row and refresh as needed. A later 404 can reflect deletion or revoked access; never resurrect a stored body/media snapshot. A list does not edit, acknowledge, delete or otherwise mutate content.

## Evidence and limits

`backend-logic/tests/profileMainPosts.pgproof.mjs` drives the actual Main router, handlers/models and current-schema PostgREST with isolated synthetic accounts. Sign-in alone is replaced by fixture sessions; age is derived from real fixture account rows. Tests cover actual create/new-session retrieval/delete, mutual audience, private profile/friends profile, bidirectional block versus restrict, minor/unknown age, hold/clear/removal/prohibited notices, current lifecycle/ban, canonical held/private media authorization, equal-time paging, a 405-row restricted run and required lookup failures.

This is server stack evidence. Android owns the persistent profile Posts UI; device restart/navigation/confirmation, matching application source and live rollout acceptance remain with their assigned leads. The existing detail/share/delete APIs are reused; this change does not claim a new audit or redesign of those legacy APIs.
