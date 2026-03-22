# Feed Pagination Alignment — Brief
**Agent:** Codex (Frontend)
**Scope:** Verify the frontend feed correctly handles the new paginated backend response
and align if it doesn't. Nothing else.

---

## Context

The backend feed endpoint was updated. It now returns:
```json
{
  "posts": [...],
  "nextCursor": "2026-03-21T14:22:00.000Z|abc123"
}
```

Previously it returned either a flat array `[...]` or `{ posts: [...] }` with no cursor.

The frontend `FeedSection.jsx` needs to:
1. Read `posts` from the response correctly (not treat the whole object as the array)
2. Store `nextCursor` and send it as a query param on the next fetch
3. Know when there are no more posts (`nextCursor` is null or absent = end of feed)

---

## Steps

**1. Read these files first:**
- `src/main/sections/FeedSection.jsx` — find every place the feed API is called
  and where the response is consumed
- `src/main/hooks/useFeed.js` or equivalent feed hook if one exists
- `src/axios.jsx` — understand how requests are made

**2. Find the feed fetch call.** Look for the API call that hits the main feed
endpoint. It will be something like `/rora/main/feed` or `/rora/feed`.

**3. Check the response consumption.** Identify exactly how the response data is
being read. Is it expecting `response.data` as an array, or `response.data.posts`?

**4. Check if pagination is already handled.** Look for any existing `cursor`,
`nextCursor`, `page`, or `offset` logic. If it already exists and is correct, report
that and stop — do not change anything.

**5. If not handled — align the frontend:**

- Update the response destructuring to read `posts` and `nextCursor` from the response
- Add state for `nextCursor` (initial value `null`)
- On first load: fetch with no cursor param
- On "load more" trigger (scroll to bottom or button): fetch with
  `?cursor={nextCursor}` appended to the request
- Append the new posts to the existing list (do not replace)
- When `nextCursor` comes back as `null` or missing: set a `hasMore = false` flag
  and stop triggering further fetches
- If there is already an infinite scroll or load-more mechanism, wire it to this
  cursor rather than replacing the whole mechanism

**6. Smoke test mentally:** trace through the logic —
- First load: no cursor → gets posts 1–20 + nextCursor A
- Scroll to bottom: cursor A → gets posts 21–40 + nextCursor B
- Scroll to bottom again: cursor B → gets posts 41–60 + nextCursor null
- No more fetches triggered after that

---

## Constraints
- Do not change anything in `FeedSection.jsx` unrelated to the feed fetch and
  response handling
- Do not touch the backend
- Do not change the scroll or layout logic — only the data fetching and response
  consumption
- If the response shape already matches and pagination is already wired correctly,
  just report that — zero changes needed

## Output
Report back:
- What the feed fetch currently expects vs what the backend now returns
- What you changed (or that nothing needed changing)
- File and line numbers of every change made