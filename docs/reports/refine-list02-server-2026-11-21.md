
## Follow-up 3 (#2512): stats for predefined-Verse posts; If-None-Match got 200

Commit `2a86997d7` (on `main` `1dfa1341a`). Ships with release 2.2.19t; nothing deployed.

**1. Predefined-Verse posts sent no `verse.stats` event.**
- Cause: a post in a predefined Verse (the Aesthetic one and the others) stores the Verse's key (`aesthetics`) in
  `verse_id`, not its number. `verseIdOf` read that as "no Verse" and dropped the post.
- Fix (`roraArch/services/verseStatsEvents.js` `predefinedVerseIdOf`): the builder resolves such a post exactly as
  every read does, through `contracts/versePostReadRule.js` `resolvePostVerse`:
  - the author's persona type, matched to the predefined Verse's template key;
  - the legacy context aliases.

  It then emits on that Verse's numeric id, the one the client subscribes to (`useVerse()`'s `verseId`). It costs
  one extra parallel read, only for such posts.
- Authority unchanged: subscribing still needs the Verse-level membership test (`authorizeVerseFeed`) that already
  accepted the A16. A reader of a predefined Verse who holds a seat but no membership row would still be refused
  and keep polling.
- Tests: an event on `verse.stats:88` for a like on a predefined post; nothing when the persona's type resolves to
  no Verse; an outsider refused.

**2. An avatar revalidated with `If-None-Match` got 200.**
- Cause (origin): the gateway passed `If-None-Match` to self-hosted Storage, which compares it byte for byte.
  - Measured in the live container through the 2.2.19s code (read-only, temporary key removed): 4 of 4 public
    avatars, on both `/media/v1/o` and `/media/owned`, answered the exact tag with 304 but the weak form
    `W/"<tag>"` with **200**.
  - RFC 9110 requires the weak comparison.
- Cloudflare is not the cause:
  - on cached paths it compares weakly itself (`"…"` and `W/"…"` both gave 304 on HIT and MISS);
  - the ETag is strong at both ends and images aren't compressed or transformed;
  - no setting needs to change.

  Anything that reaches the origin got Storage's strict answer: `/media/owned/*` (bypassed at the edge), and any
  `/media/v1/o/*` the edge passes through. The device's weak validator most likely came from such a path or from
  the WebView.
- Fix (`mediaArch/storageObjectStream.js`):
  - the tags are forwarded with `W/` stripped;
  - an upstream 200 is checked once more against the client's tags (weak comparison, `*`, lists) before a byte is
    streamed; a match answers 304 with the same headers;
  - authorization still runs first.
- Tests: 304 for `"…"`, `W/"…"`, a list and `*` on both routes; another tag still gets the bytes; a refused object
  still answers 404. Without the fix 2 of 3 fail.

Tests: `npx vitest run tests/list02WeakValidators.test.mjs tests/list02VerseStats.test.mjs tests/mediaGatewayCachePolicy.test.mjs tests/mediaPublicBeforeSession.test.mjs tests/mediaDeliveryRevocation.test.mjs tests/mediaCacheInvalidation.test.mjs tests/list02MediaCaching.test.mjs tests/list02WriteOnceNames.test.mjs`
47/47; legal integrity PASS (`storageObjectStream.js` re-recorded).

## Follow-up 4 (#2519): the Verse resource picture that stayed `no-store`

**Case: a different route.** It is a Verse listing picture (hero, background or banner) on the Main profile's Verse
cards. Those are stored as `/verses/:id/resources/:rid/content`
(`mediaArch/verseListingVisuals.js` `RESOURCE_ROUTE`), Resource Core's file route, not the rendition gate.
- `getResourceContent` always handed the streamer `CACHE_POLICY.PRIVATE` (`private, no-store`).
- The rendition gate (`/renditions/:key`) already kept write-once, unrestricted bytes for a day.
- Nothing on a profile can use the rendition gate: no active persona stores a managed `{ resourceId }` image
  (live read-only count: 0).

**Why caching is safe there:**
- a resource's object is set once when it is created and only cleared when it is deleted; no code ever replaces
  `storage_object_key`;
- every resource upload names its object `<uuid>` or `<ms time>-<uuid>`, both write-once;
- so `/resources/<rid>/content` names fixed bytes.

**Fix** (`verseArch/resources/verseResourceController.js` `deviceCachePolicy`): both routes share one rule.
- A write-once name and no restriction get `private, max-age=86400, immutable`.
- Anything else stays `private, no-store`.
- It is never a shared cache, and the full access check still runs on every request that reaches the API.

Tests: `npx vitest run tests/list02ResourceContentCache.test.mjs` 3/3, covering:
- `/content` write-once (`<uuid>`, `<time>-<uuid>`) gets immutable;
- a restricted object or a stable name gets no-store on both routes;
- the rendition gate is unchanged.

With the persona, resource-integrity and roster media suites: 75/75. Legal integrity PASS
(`verseResourceController.js` re-recorded).
