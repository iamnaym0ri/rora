# 2.2.19y (android): built-in Verse live counts, client side (23 Nov 2026)

Request #2634. Branch `android/refine`. Base 042b5710b (= origin/main 9bab41a39 + d0453ac37 + its receipt).
No install (phone freeze); d0453ac37 (hold + tap no longer stars) rides along unchanged.

## Fixed

1. **Feed card** `rora-frontend/src/main/sections/FeedSection.jsx` (the `data-count-verse-id` line in the packet shell):
   it now reads `packetStatsVerseId(packet)`. That helper (`rora-frontend/src/main/feed/postCounts.js`) takes
   `packet.verse.statsVerseId` first, as a numeric string or a number matching `^[1-9]\d{0,18}$`, then the
   identity's `verseId`, and returns null otherwise.
   `getPacketVerseIdentity` is untouched: its `verseId` and `isSelfVerse`, and the bundle keys, stay a user-Verse reading.
2. **Open post (overlay)** `rora-frontend/src/main/feed/PostOpenView.jsx`: `useVerseLiveStats` used the identity's
   `verseId`. A built-in post opened from the feed would have subscribed to nothing, and the feed behind it drops its
   own subscriptions while it is covered. It now uses the same helper. User-Verse posts get the same id as before.

## Checked: the other verse.stats consumers

| Consumer | Id it subscribes with | Built-in Verse |
|---|---|---|
| Verse page `src/Verse.jsx:178`, Aesthetic phone shell `src/verses/aestheticPhone/AestheticPhoneShell.jsx:159` | the runtime's `verseId` = `resolvedVerseId` (`src/verseNav.jsx`, `/verses/enter/<id>`), a numeric `verses.id` for every Verse | OK (it is the predefined row's id; the server's topic rule decides) |
| Showcase host, Reader archive, work discussion (`blocks/features/**`, `components/discussion/**`) | the Verse page's numeric `verseId` / resource `verseId` | OK |
| Hub `src/verses/verseLiveStats.js` | any id matching `^[1-9]\d{0,18}$`; confirm = first resync, then `onConfirm` re-reads the count store; refusal = `CHANNEL_ERROR` sets live false, so `covering()` is false and the post stays on 30 s | id-agnostic |
| Adapter `subscribeToVerseStats` (`src/main/lib/roraRealtimeAdapter.js:280`) | drops an event whose `data.verseId` differs from the topic id | the server must send `data.verseId` = the topic's id (or omit it) on the built-in topic |
| Feed counts hook `src/main/feed/useVisiblePostCounts.js` | the card attribute; `covering(verse)` | covered once confirmed |

No other consumer assumes a user Verse. One point for the server, not a client change: built-in topic events must
carry the same `verseId` as the topic, as user-Verse events already do.

## Tests

- `node --test src/main/contracts/refine2219yAndroid.test.mjs`: 6/6. It covers:
  - a built-in packet with `statsVerseId` is subscribed;
  - one without it, or with an unusable value, is not, and stays on 30 s;
  - user Verse packets are unchanged (`verse.verseId`, `nav.params`, `payload.extra`), and the identity and bundle keys are unchanged;
  - the 8-Verse cap holds with built-in and user Verses mixed;
  - the cadence is 60 s when confirmed and 30 s when refused;
  - the source pins.
- Also run: `refineList04Android.test.mjs` 20/20 (its attribute pin is updated), `feed/postCounts.test.mjs` 23/23,
  `feed/postOpenMediaFit2219p.test.mjs` 5/5, `refineList01Imac.test.mjs` 9/9, `profileLibrary/profilePostCounts.test.mjs` 27/27.
- eslint on the 4 changed files: 0 errors. The one warning, react-refresh at `PostOpenView.jsx:22`, was already there.
- Bindings: the `FeedSection.jsx` binding is re-recorded; `checkBindingsAtRef.mjs C:/rw/refine HEAD`: 355 files checked, 0 problems.

## Deferred

- On-device proof waits for the 2.2.19y release, which needs the server's `statsVerseId`, the publisher and the topic rule.
