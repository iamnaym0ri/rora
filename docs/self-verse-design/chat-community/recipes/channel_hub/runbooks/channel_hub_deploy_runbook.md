# Channel Hub Recipe — Deploy Runbook

**Audience:** the person actually pushing this branch and watching it land in Rora live.
**Branch under deployment:** `phase11ux/chat-community`
**Live database:** Supabase project `tsghhaohnxlbdsrawsbc`

---

## 1. State as of 2026-05-09

| Component                           | Status                                                     |
|-------------------------------------|------------------------------------------------------------|
| `verse_chat_channels` migration     | ✅ **Applied** to live Supabase. No further DB action needed. |
| Backend service / model code        | ⏳ **Uncommitted** on `phase11ux/chat-community`.           |
| Frontend block + reducer + create UI| ⏳ **Uncommitted** on `phase11ux/chat-community`.           |
| Branch ahead of `origin`            | 2 commits (the v1 ingestion + implementation)              |
| CI                                  | `.github/workflows/rora-baseline.yml` runs on PRs to main  |
| Hosting                             | Backend `.env` references `redis.railway.internal` → Railway is the likely deploy target for the API. Confirm before you push. |

The migration was applied directly via `pg` against `DATABASE_URL` (the project does not currently ship a CLI migration runner). Re-applying is idempotent — the SQL is `CREATE … IF NOT EXISTS` throughout.

---

## 2. Pre-flight (do these before pushing)

1. **Inspect the diff** to make sure nothing unrelated rides along.
   ```
   git status
   git diff --stat
   ```
2. **Confirm the migration file is committed.** It should appear in `git status` as untracked — stage it:
   ```
   git add supabase/migrations/20260508000063_verse_chat_channels.sql
   ```
3. **Stage the v2 code:**
   ```
   git add backend-logic/verseArch/verseModel.js \
           backend-logic/verseArch/verseService.js \
           backend-logic/verseArch/schemas/verseChatSendSchema.js \
           rora-frontend/src/verseNav.jsx \
           rora-frontend/src/pages/VerseCreatorFlow.jsx \
           rora-frontend/src/blocks/features/channelStageBlock.jsx \
           rora-frontend/src/blocks/features/channelListBlock.jsx \
           rora-frontend/src/blocks/features/chatBlock.jsx
   ```
4. **Stage the docs:**
   ```
   git add docs/self-verse-design/chat-community/recipes/channel_hub/
   ```
5. **Local sanity:**
   - `cd rora-frontend && npm run lint && npm run build`
   - `cd ../backend-logic && npm run check:syntax`

---

## 3. Push + open the PR

```
git commit -m "Channel hub v2: first-class channels + write enforcement + recipe picker"
git push origin phase11ux/chat-community
gh pr create --base main --head phase11ux/chat-community \
  --title "Channel hub v2 — promote channels to first-class data" \
  --body  "See docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_v2_consolidated_report.md"
```

CI (`rora-baseline.yml`) will:

- Lint + build the frontend (`rora-frontend`).
- Run `check:syntax` on the backend.

Both must be green before merge.

---

## 4. Post-merge (live verification)

The migration is already live, so the only remaining surface to confirm is the
runtime code paths.

### 4.1 Backend smoke

```
# As an authenticated owner, hit the create endpoint:
curl -X POST $RORA_API/verses/create \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "template_key":"aesthetic_club",
    "builder_config":{
      "archetype":"chat_community",
      "slug":"channel-hub-smoke",
      "name":"Channel Hub Smoke",
      "hero":{"type":"palette","value":"#7c5cff"},
      "tone":"expressive","privacy":"invite_only","accent_color":"#7c5cff",
      "recipe":"channel_hub","recipeStarter":"topic_network"
    }
  }'
```

Expect `201`. Then:

```
# Confirm rooms came back with embedded channels:
curl $RORA_API/verses/$VERSE_ID/rooms -H "Authorization: Bearer $TOKEN"
# Each room should have a non-empty `channels[]` array.

# Confirm a member can write to a free channel:
curl -X POST $RORA_API/verses/chat/send -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"verseType":"self_verse","verseId":'$VERSE_ID',"channelKey":"community:general","room_id":'$ROOM_ID',"channel_id":'$CHANNEL_ID',"content":"hi"}'

# Confirm a non-owner is rejected from an announcements channel:
# (use an announcements channel id; expect 403 with code CHANNEL_WRITE_DENIED)
```

### 4.2 Frontend smoke (browser)

1. Open the verse creator. On stage 4 with archetype = **Chat Community**, a "Room recipe" section should appear with **Manual rooms / Room Network**. Selecting Room Network reveals the three starter cards.
2. Pick a starter, finish creation, navigate to the verse's Messages surface.
3. Layout should be the 5-region `chat_hub` shell (rooms rail | channels list | conversation | members).
4. Click a different channel in the left list → conversation re-renders, message list refetches, header reflects the new channel name.
5. Click an announcements channel as a non-owner → composer is replaced by the "Announcements only" notice.

### 4.3 RLS sanity

```
# In SQL editor, run as a non-owner JWT:
SELECT id, slug, read_policy FROM public.verse_chat_channels
WHERE verse_id = $VERSE_ID;
-- Owner-only rows should not appear (read_policy = 'owner').
```

---

## 5. Rollback

The v2 work has three safe rollback levers:

1. **Frontend only:** revert the FE commits. The backend continues to accept legacy callers with no `channel_id`. No data loss.
2. **Backend only:** revert the backend commits. The new table sticks around but no code reads or writes to it. Channels are dormant data.
3. **Schema-level:** the migration is purely additive (new table + nullable column). To roll back the schema:
   ```
   DROP TABLE public.verse_chat_channels CASCADE;  -- cascades to channel_id FK
   ALTER TABLE public.verse_chat_messages DROP COLUMN channel_id;
   DROP INDEX IF EXISTS idx_verse_chat_messages_channel;
   ```
   Only do this if you also revert the backend commits — otherwise live writes will fail when the channel-aware code path tries to use the missing column.

---

## 6. Watchpoints in the first 24h

- **Non-channel chat regression:** legacy callers send no `channel_id`. Watch `400` rate on `POST /verses/chat/send` — should not change.
- **`CHANNEL_WRITE_DENIED` rate:** expected to be > 0 on announcement / staff channels. A spike indicates the role resolver is misclassifying mods or owners.
- **Slow channel-list load:** the new `listVerseRooms` does an extra Supabase round trip for `listVerseChannelsForVerse`. The try/catch makes a failure invisible. Verify with one explicit query that the channel join completes in < 50ms p95.
- **Owner-side leakage:** an owner-only channel returned to a non-owner client would indicate either RLS misuse (direct table read) or `isReadAllowedForChannel` regression. Both are gate-failures — page on it.

---

## 7. Useful files for the on-call

| Need                                | Path                                                                                                                |
|-------------------------------------|---------------------------------------------------------------------------------------------------------------------|
| Schema reference                    | `docs/self-verse-design/chat-community/recipes/channel_hub/references/channel_hub_db_contract.md`                   |
| API reference + error codes         | `docs/self-verse-design/chat-community/recipes/channel_hub/references/channel_hub_api_contract.md`                  |
| Mint loop transcript                | `docs/self-verse-design/chat-community/recipes/channel_hub/qa/channel_hub_mint_acceptance.md`                       |
| Consolidated v2 report              | `docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_v2_consolidated_report.md`           |
| Implementation report (incremental) | `docs/self-verse-design/chat-community/recipes/channel_hub/implementation/channel_hub_implementation_report_v2.md`  |
| Compiler / manifest contract        | `docs/self-verse-design/chat-community/recipes/channel_hub/implementation/channel_hub_implementation_report.md` (v1)|
