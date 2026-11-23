# 2.2.19y (server): live counts for the built-in Verses' posts: 23 Nov 2026 UTC

Request #2633. The Joined feed's top cards are often built-in Verse posts (Aesthetic, `verseKey` `aesthetics`). Their
packets carried no numeric Verse id, so the client subscribed to nothing for them. Not deployed; no migration, no
environment change.

## 1. The field: `packet.verse.statsVerseId`

- A numeric string: the `verses.verse_id` whose `verse.stats:<id>` topic carries this post's counts.
  - User Verse: equals `verse.verseId` (from the Verse row the packet is built from).
  - Built-in Verse: the predefined row's id, as the read rule resolved it when it admitted the post
    (`versePostReadRule.resolvePostVerse`: the author's persona type, the predefined Verse of that template, the
    legacy context aliases). This covers `verse_id` = `aesthetics`, a legacy alias such as `grunge`, and a numeric
    predefined id such as `1`.
- **Absent** (never null) when the Verse can't be resolved, i.e. for a row the access rule did not admit.
- `verse.verseId` and `isSelfVerse` are unchanged: a built-in card still has `verseId: null`, `isSelfVerse: false`.
- Built in `buildJoinedVersePackets`: the Joined feed, the single-post packet read, and the link-preview packet.

| File | Change |
|---|---|
| `roraArch/services/mainPostAccess.js` | `readableVersePosts` keeps the read decision (its `verseId` rode along unused); `visiblePostReferences` stores that id with the seat; new `admittedVerseIdOf(row)` (no read). No decision changes. |
| `roraArch/contracts/contentPacket.js` | `statsVerseId` in the verse block, only when it is a positive integer (`/^[1-9][0-9]{0,17}$/`, the topic id form) |
| `roraArch/services/contentDeliveryService.js` | `statsVerseId: selfRef?.verseId ?? admittedVerseIdOf(post)` |

Production data, read-only (the branch's four files overlaid on a `/tmp` copy of the deployed backend in the API
container): 28's Joined feed page 1 (no seed) = 42 packets.
- The 30 built-in cards have `verseId: null`, `isSelfVerse: false`, `statsVerseId: "1"`.
- The 12 user-Verse cards have `statsVerseId` = `verseId`.
- That makes 4 distinct topics on the page: 1, 340, 330, 334.

## 2. Publisher: already in place (List 02 follow-up 3), proven live

A stat change on a built-in Verse post already publishes on `verse.stats:<predefined id>`:
`verseStatsEvents.predefinedVerseIdOf` resolves the label (and aliases) by the same rule. Nothing changed here.

Live proof on the deployed API (2.2.19x), headless, through the real stream (`GET /rora/realtime/v1/stream`):
- 28 subscribed to `verse.stats:1` and `verse.stats:340`: `subscribed {topics: [both], refused: []}`.
- 30 starred post 55, a post by 28 with `verse_id` `grunge` (an alias of Aesthetic), through the app's like route
  (`POST /rora/main/feed/posts/55/like`). Only 28 is notified.

| UTC | What | Result |
|---|---|---|
| 08:41:34.561 | frame on `verse.stats:1` | `{"verseId":"1","postId":"55","surface":"verse_post","counts":{"likes":3,"comments":2,"views":1,"saves":0,"shares":0}}`, 230 bytes |
| 08:41:35.060 | the star's answer returned | 200, `liked: true`, likeCount 3 |
| 08:41:38.147 | frame on `verse.stats:1` | the same, `likes: 2` |
| 08:41:38.611 | the undo's answer returned | 200, `liked: false`, likeCount 2 |

The like count was 2 before and is 2 after; 30's like row is gone. Two test sessions were minted and removed.

## 3. Topic rule

`verse.stats:<id>` on a built-in (predefined) Verse admits the following, and refuses everything else as today:
- its owner (built-in Verses have none);
- an active membership with a canonical role (as before);
- **new:** whoever holds its seat. That is the read rule's `viewerSeatPersona`: an active, non-purged persona of the
  Verse's template (the `aesthetic` spelling is folded), unscoped or scoped to that Verse. It is the test that admits
  the Verse's posts to that user's Joined feed.

The seat costs one read (`verse_sub_accounts`, six columns, the user's active non-purged rows), made only when
ownership and membership don't already admit on a built-in Verse.

Unchanged:
- `verse.feed` (no seat rule);
- every user Verse (owner or member; a persona scoped to it is not enough);
- the 48-topic cap.

The authorizer reads 2 more Verse columns (`is_predefined, template_key`; 5 in all).

On production data (overlay, read-only): 4 accounts hold an Aesthetic seat with no membership row. The deployed rule
admits 0 of them to `verse.stats:1`; the branch admits 4. `verse.feed:1` is unchanged for them (0 → 0), and 28's and
30's verdicts are unchanged.

## 4. Volume

Measured on production, 7 days to 23 Nov 08:40Z: stat writes that publish (likes, comments, counted views, shares).

| | likes | comments | counted views | shares | total | busiest hour |
|---|---|---|---|---|---|---|
| Aesthetic (built-in, Verse 1) | 2 | 0 | 7 | 2 | **11** (≈ 1.6 / day) | ≤ 2 of one kind |
| every user Verse together | 4 | 5 | 29 | 3 | 41 | ≤ 11 views |
| Tech / Anime / Car | 0 | 0 | 0 | 0 | 0 | |

- **Now:** a phone on `verse.stats:1` gets about 1.6 frames a day, a few in the busiest hour, at 230 bytes each.
- **At 200 phones (model):** the client records a view only on interaction (open, like, save, comments), so assume
  about 1 stat write per active phone-minute, half of them on Aesthetic posts, with all 200 phones active.
  - The topic carries about **100 events / min**, and every subscribed phone gets them all: about 1.7 frames/s,
    about 23 KB/min, about 1.4 MB/h.
  - Server: about 20,000 frames/min fanned out, and about 100 event builds/min (3 round trips each).
  - A user Verse of ~10 members at the same rates: about 5 events/min.
  - So the built-in topic is **about 20× heavier**, because its audience is every seat holder (32 Aesthetic seats
    today), and over 99% of its frames concern posts not on that phone's screen.
- Post age at the stat write (built-in posts, 30 days, 32 writes): 16 within a day of posting, 18 within 7 days.

**Proposal (not implemented):**
1. **Now:** nothing (measured: a few frames a day).
2. **Cheap cut, no new topic kind** (one condition in the publisher): built-in Verse events only for posts younger
   than 7 days. Older posts keep the 30 s read. It would have kept 18 of the last 30 days' 32 writes.
3. **At scale (a NEW topic kind, needs a yes):** `post.stats:<postId>` for the built-in cards on screen (≤ 8), so a
   phone receives only its visible posts' frames. Cost: one per-post re-authorization each sweep minute.
   - Suggested trigger: `verse.stats:1` above about 20 events/min, sustained.

## 5. Smoke posts (no post created)

| Use | Post | Why |
|---|---|---|
| Built-in Verse | **55** (by 28, Aesthetic, label `grunge`); alternatives 54, 52, 51, and 1417 (`verse_id` `1`) | 30 holds an Aesthetic seat (participant) and hasn't starred them; a star notifies only the author, 28. They are from Jan–Jun 2026, so they are deep in the feed: the phone must scroll to the card or open it. |
| Verse 340 | **none that 30 can star** | 340's only member is 28 (owner); 30 would have to join. The only user Verse 28 and 30 share is 216, where 28 has no posts. Alternative without a join: a headless star **by 28 on its own post** (e.g. 5275 or 5274, the newest in 340): a self-star notifies no one. Then undo it. |

## Tests

- `npx vitest run tests/builtInVerseStats2219y.test.mjs tests/admittedVerseId2219y.test.mjs` (new): 12 + 2 pass.
- The 45 vitest files that import the changed modules (`contentDeliveryService`, `contentPacket`, `mainPostAccess`,
  `realtimeTopics`), including the updated `verseStatsTopicAccess` and `list02VerseStats`: **708 / 708 pass**.
  - `verseStatsTopicAccess`: the column list now has 5 entries.
  - `list02VerseStats`: `verse.stats` gives the feed's verdicts on a user Verse; a seat holder may subscribe to a
    built-in one; the fake query builder learned `.is()`.
- `node tests/joinedVerseFeedRecipeContract.mjs`: 20/20.
- `node tests/realtimeGateway.contract.mjs`: 33/33.
- `node tests/commandPanelFreeze.contract.mjs`: 9813/9813.
- `node tests/verseLifecycleReadPaths.mjs`: 11 passed, 3 failed. The same 3 fail on HEAD without these changes
  (pre-existing).

## Access

A temporary Railway SSH key (`rora-2219y-ops`) for the read-only probes, the overlay run and the proof. It was removed
at 08:43Z, with its local files and the container's temporary folder (the overlay copy included).
