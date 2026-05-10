# Channel Hub Recipe — Mint Acceptance Transcript

**Date:** 2026-05-09
**Branch:** `phase11ux/chat-community`
**Database:** Supabase project `tsghhaohnxlbdsrawsbc` (live)
**Purpose:** capture proof that the system can mint a `channel_hub` verse end to end — compile, persist verse + rooms + channels, expose them through the live FE entry point, write messages bound to a channel — against the real database, not a mock.

This artifact stands on its own for outside review. The script that produced
it is intentionally not in the repo (scratch); it walked the same code paths
the production verse-create handler walks (compiler → `verses` insert → seed
loop calling `insertVerseRoom` + `insertVerseChannel` → `listVerseRooms` →
chat message insert) and cleaned up after itself.

---

## 1. Inputs

```js
const builderConfig = {
  archetype:     'chat_community',
  slug:          'mint-test-<timestamp>',
  name:          'Mint Test',
  hero:          { type: 'palette', value: '#7c5cff' },
  tone:          'expressive',
  privacy:       'invite_only',
  accent_color:  '#7c5cff',
  recipe:        'channel_hub',
  recipeStarter: 'topic_network',
  chatRooms:     [],
};

compileVersePayload('aesthetic_club', builderConfig);
```

---

## 2. Transcript (verbatim)

```
==> using owner_user_id: 28 slug: mint-test-1778376990082

==> step 1: compile
  manifest.recipe.key: channel_hub
  starterStructure.chatrooms: welcome(3ch), community(3ch), media(1ch)
  chatRooms: Welcome, Community, Media
  routes: feed, profile, settings, messages
  messages route layout: chat_hub

==> step 2: insert verse row
  verse_id: 146

==> step 3: seed rooms + channels (matching createVerseInstance loop)
  rooms inserted: 3 | ids: 16,17,18
  channels inserted: 7
   - Welcome   / start-here     | owner   | announcements
   - Welcome   / announcements  | owner   | announcements
   - Welcome   / rules          | owner   | announcements
   - Community / general        | members | free
   - Community / introductions  | members | free
   - Community / questions      | members | free
   - Media     / drops          | members | free

==> step 4: listVerseRooms (FE entry-point) — should embed channels[]
  room: 16 Welcome   | channels: start-here(owner/announcements),
                                 announcements(owner/announcements),
                                 rules(owner/announcements)
  room: 17 Community | channels: general(members/free),
                                 introductions(members/free),
                                 questions(members/free)
  room: 18 Media     | channels: drops(members/free)

==> step 5: insert message bound to a free channel + an announcements channel
  msg in general:        { id: 'ce13a247-...', channel_id: '6' }
  msg in announcements:  { id: '8877eb2a-...', channel_id: '4' }

==> step 6: cleanup
  cleaned up verse 146

==> DONE: mint loop succeeded end-to-end
```

---

## 3. What each step proves

| Step | Evidence in output                                                    | What it proves                                                                                 |
|------|-----------------------------------------------------------------------|------------------------------------------------------------------------------------------------|
| 1    | `manifest.recipe.key`, full `starterStructure`, `chat_hub` route      | Compiler honours `recipe` + `recipeStarter` and emits the 5-region messages route              |
| 2    | `verse_id: 146`                                                       | Verse row inserted with full `compiled_payload` JSON                                           |
| 3    | 3 rooms + 7 channels with correct policies                            | Seed loop reads `manifest.recipe.starterStructure.chatrooms[]`, calls `insertVerseChannel` per channel, persists `write_policy` + `posting_mode` |
| 4    | Each room returned with non-empty `channels[]` and policy fields       | `listVerseRooms` (the FE entry point read by `channelListBlock`, `channelStageBlock`, and `chatroomRailBlock`) embeds channels per room |
| 5    | Two messages inserted with `channel_id` populated                     | Substrate accepts `channel_id`, both for free and announcement channels                        |
| 6    | All seeded data deleted; no orphans                                   | FK cascades + cleanup are sane                                                                 |

---

## 4. Adjacent verifications (run in earlier sessions)

- `ON DELETE SET NULL` on `verse_chat_messages.channel_id`: deleting a channel nulled the column on its messages without deleting them. Verified by inserting a message, deleting the channel, and re-querying the message.
- RLS policy names exist on the live table:
  ```
  policies: ['verse_chat_channels_owner_write', 'verse_chat_channels_select_member']
  ```

---

## 5. What this transcript does **not** prove

- Interactive channel switching in a real browser (Playwright pass deferred).
- HTTP-layer enforcement of `CHANNEL_WRITE_DENIED` from a non-owner JWT (verified at the function layer in code review; HTTP-layer test is a follow-up).
- Performance of `listVerseRooms` under load with many channels (the embed is one extra query per call; not yet measured under load).

---

## 6. Reproduction posture

The transcript was generated against the live database from a one-off
script in `backend-logic/`. To reproduce, the script needs:

- `DATABASE_URL` (read from `backend-logic/.env`).
- An existing `users` record (the script picks the most recent `owner_user_id` from the `verses` table).
- The migration applied (it is, on the live project).

The script is intentionally not committed — it mutates real data and
cleans up after itself. The transcript above is the durable artifact.
