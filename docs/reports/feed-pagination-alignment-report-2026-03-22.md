# Feed Pagination Alignment Report

Date: 2026-03-22
Scope: Verify whether the current frontend feed response handling is aligned with the new paginated feed contract described in `docs/parkingLot2.md`.

## Verdict

No frontend runtime change was made.

The current Main feed screen is already paginated correctly for the endpoint it actually uses, but that endpoint is not the `{ posts, nextCursor }` feed described in the brief.

## What The Frontend Currently Expects

### 1. Active Main feed in `FeedSection.jsx`

The active feed fetch in `FeedSection.jsx` calls `/rora/main/feed/joined-verses`, not `/rora/main/feed` or `/rora/main/posts`.

Evidence:
- `rora-frontend/src/main/sections/FeedSection.jsx:1084-1103`
- `backend-logic/roraArch/mainController.js:575-577`
- `backend-logic/roraArch/services/contentDeliveryService.js:24-40`
- `backend-logic/roraArch/services/contentDeliveryService.js:221-227`

Observed contract:
- Request query params: `limit`, then `before` when loading more
- Response shape: `{ packets, hasMore, nextCursor }`

The frontend handling is already wired correctly for that contract:
- stores `nextCursor` state
- mirrors it into `nextCursorRef`
- sends `before` only on append
- stops loading more when there is no cursor

Evidence:
- `rora-frontend/src/main/sections/FeedSection.jsx:968-970`
- `rora-frontend/src/main/sections/FeedSection.jsx:1024-1026`
- `rora-frontend/src/main/sections/FeedSection.jsx:1084-1103`

### 2. Friend posts side-panel in `FeedSection.jsx`

The friend-posts fetch already consumes a paginated `posts` contract.

Evidence:
- `rora-frontend/src/main/sections/FeedSection.jsx:1166-1187`

Observed contract:
- Request query params: `limit`, then `before` when loading more
- Response shape: `{ posts, hasMore, nextCursor }`

## What The Backend Currently Returns

### 1. Joined-verse feed used by the Main feed screen

`/rora/main/feed/joined-verses` returns:
- `{ packets: [], hasMore: false, nextCursor: null }` when empty
- `{ packets: filteredPackets, hasMore, nextCursor }` for populated pages

Evidence:
- `backend-logic/roraArch/services/contentDeliveryService.js:38-39`
- `backend-logic/roraArch/services/contentDeliveryService.js:223-227`

### 2. Legacy paginated posts endpoint

`/rora/main/posts` is paginated, but it does not return `{ posts, nextCursor }`.

It currently returns:
- `{ message, payload, nextCursor, meta }`

Evidence:
- `backend-logic/roraArch/mainController.js:431-432`
- `backend-logic/roraArch/services/feedService.js:112-143`

## Audit Mismatch

The brief in `docs/parkingLot2.md` describes a backend contract of:

```json
{
  "posts": [...],
  "nextCursor": "2026-03-21T14:22:00.000Z|abc123"
}
```

That does not match the active Main feed path in the current codebase:
- the Main feed screen uses `/rora/main/feed/joined-verses`
- that endpoint is packet-based, not post-array-based
- it already paginates with `nextCursor`
- it uses `before`, not `cursor`

It also does not match the current legacy `/rora/main/posts` backend response:
- backend still returns `payload`, not `posts`

## Fixed

None.

## Partially Fixed

None.

## Deferred

None.

## Why No Frontend Code Change Was Applied

Changing `FeedSection.jsx` to read `res.data.posts` would be incorrect for the active feed endpoint and would break the current joined-verse packet feed.

There is also no `src/main/hooks/useFeed.js` in this repo, and no current `FeedSection.jsx` call site for `/rora/main/posts`, `/rora/main/feed`, or `/rora/feed`.

`src/axios.jsx` is only transport setup and does not alter feed response shape handling.

Evidence:
- `rora-frontend/src/main/sections/FeedSection.jsx:1095-1103`
- `rora-frontend/src/axios.jsx:1-119`

## Recommended Next Decision

Pick one contract before changing frontend runtime code:

1. Keep the current packet-based Main feed.
   Then `docs/parkingLot2.md` should be updated because the active feed is already aligned with its real backend contract.

2. Migrate the Main feed to a post-array endpoint.
   Then backend and frontend need a coordinated contract decision first, because `/rora/main/posts` currently returns `payload`, not `posts`, and `FeedSection.jsx` currently renders packets rather than raw posts.

## Files Changed

Only this report file was added for this task:
- `docs/reports/feed-pagination-alignment-report-2026-03-22.md`

## Verification

Static verification only:
- traced every `axios` call in `rora-frontend/src/main/sections/FeedSection.jsx`
- confirmed route registration in `backend-logic/roraArch/mainController.js`
- confirmed response shapes in `backend-logic/roraArch/services/contentDeliveryService.js` and `backend-logic/roraArch/services/feedService.js`

No frontend runtime code was modified in this task.
