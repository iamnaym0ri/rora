# Aesthetic Verse Data Outage — Diagnosis

**Date:** 2026-05-19
**Investigated by:** Codebase + live database audit
**Symptom:** Aesthetic Verse displays no feed data and no profile post data
**Status:** Root cause identified. Fix is a single SQL migration apply.

---

## TL;DR

**Migration `059_self_verse_feed_v2.sql` was never applied to the live database.** The Postgres function `all_verse_posts_with_users_and_likes_v2` does not exist. Every Aesthetic Verse feed/posts path goes through this RPC and currently returns HTTP 500.

To fix: apply the migration. The data is intact (1028 aesthetic posts, 28 aesthetic subaccounts, 6 active memberships). The code is correct. The DB is just missing one function.

A secondary, smaller issue exists: only 6 of 28 aesthetic subaccount holders have a `verse_memberships` row, so even after the RPC is restored, 22 users will 404 with "No subaccount found for verseType." This is a Mode-2 membership-backfill issue separate from the RPC outage.

---

## Evidence

Live database state, captured via `backend-logic/scripts/_diag_aesthetic_verse.mjs` and `_diag_v2_final.mjs`:

### Data integrity — all good

| Table | Count | Notes |
|---|---|---|
| `rora_posts` total | 1,095 | |
| `rora_posts` where `verse_id='aesthetics'` | 1,028 | Aesthetic post pool is full |
| `rora_posts` where `verse_type='aesthetics'` | 1,062 | |
| `verse_sub_accounts` total | 40 | |
| `verse_sub_accounts` where `versetype='aesthetics'` | 28 | |
| `verse_memberships` total | 13 | |
| `verse_memberships` active for `verse_id=1` | 6 | All 6 have `subaccount_id NOT NULL` |
| `verses` row `verse_id=1` | exists | `is_predefined=true`, slug=`aesthetics` |

Data is fine. The pool exists. Subaccounts exist. The compiled payload for the predefined Aesthetic Verse is present and renders.

### RPC presence — the smoking gun

```
all_verse_posts_with_users_and_likes      → returns 1000 rows (works)
all_verse_posts_with_users_and_likes_v2   → "Could not find the function public.all_verse_posts_with_users_and_likes_v2(...) in the schema cache" (PGRST202)
```

The v2 RPC referenced by `backend-logic/verseArch/shared/verseContentSubstrate.js:112` does not exist in the live database.

---

## Why this breaks every Aesthetic Verse surface

When the user enters the Aesthetic Verse, `runtime.verseId = 1` (the verse instance id of the predefined Aesthetic Verse). Every feed-shaped path passes this through to `fetchSelfVerseFeedPool({ verseId: 1, ... })`, which decides:

```js
// verseContentSubstrate.js — fetchSelfVerseFeedPool
if (numericVerse == null) {
  return verseModel.getVersePostsForSubaccount(...); // legacy RPC — works
}
// verseId is set → go through v2 RPC
const { data, error } = await supabase.rpc(
  "all_verse_posts_with_users_and_likes_v2",        // ← does not exist
  { p_user_id, p_verse_subaccount_id, p_verse_id_filter: String(numericVerse) }
);
if (error) throw error;                              // ← thrown here
return data || [];
```

The `verseId !== null` branch is taken because the predefined Aesthetic Verse is a real verse row (`verses.verse_id = 1`). The verseId middleware (`buildVerseRuntimeContext`) sets `mode = "self-verse"` whenever a numeric verseId is present, which is always for the predefined Aesthetic Verse.

The throw bubbles up through:

| Surface | Endpoint | Result |
|---|---|---|
| Aesthetic Verse main feed | `GET /verses/feed?verseType=aesthetics&verseId=1` | 500 — "Internal server error" |
| Verse post fetch | `GET /verses/posts?verseType=aesthetics&verseId=1` | 500 — "Failed to load verse posts" |
| Explore overlay | `GET /verses/aesthetics/explore?verseType=aesthetics&verseId=1` | 500 — "Failed to build explore" |

Every Aesthetic Verse content surface lands on the same missing RPC.

---

## Why the migration was written but not applied

The repo has duplicate migration prefixes at the `058` and `059` slots:

```
058_system_settings_updated_by_uuid.sql
058_verse_sub_accounts_instance_identity.sql
059_moderation_policy_versions_created_by_uuid.sql
059_self_verse_feed_v2.sql
```

The Supabase `supabase/migrations/` directory has the correctly timestamped versions:

```
20260425000058_verse_sub_accounts_instance_identity.sql
20260425000059_self_verse_feed_v2.sql
```

…but those evidently haven't been pushed to the live project. There's no `schema_migrations` / `supabase_migrations` tracking table visible to PostgREST, so we can't read the deployed migration ledger directly from the JS client. The duplicate numbering in `backend-logic/migrations/` is the most likely explanation for why this particular function escaped a manual apply pass.

---

## Why profile posts also appear empty

Two distinct causes depending on which "profile" we mean:

**Main user profile (`GET /rora/profile/:userId`)**
This route filters `rora_posts` with `.is("verse_type", null)`. Only **32 posts** in the entire database have `verse_type IS NULL`. Most users have posted exclusively into the Aesthetic Verse (`verse_type='aesthetics'`), so their main profile content list is empty *by design*. This is not a bug per se — it's a product decision that Verse posts don't surface on the Main profile feed. But if "profile post data" means the main profile, restoring the Aesthetic Verse won't fix it.

**Aesthetic-verse subaccount profile / verse-scoped post lists**
Any verse-scoped post fetch (the subaccount's posts inside the Aesthetic Verse) routes through `/verses/posts` or `/verses/feed`, both of which use `fetchSelfVerseFeedPool` with verseId=1 → v2 RPC missing → 500. This is the same root cause as the feed outage.

---

## Secondary issue — partial membership backfill

After the migration is applied, the feed will work for users with both:
- a `verse_sub_accounts` row with `versetype='aesthetics'` AND
- a `verse_memberships` row with `verse_id=1` AND `status='active'` AND `subaccount_id NOT NULL`.

Today only **6 of 28** aesthetic subaccount holders satisfy all three. The other 22 will hit the Phase 10B fence in `fetchSubAccountUser`:

```js
// verseModel.js — fetchSubAccountUser Mode-2
if (!membership) return null;                  // 22 users hit this — no membership row
// then later:
if (!membership.subaccount_id) {
  logger.warn(...);                            // 0 users hit this currently
  return null;
}
```

For users without a `verse_memberships` row, the handler returns 404 "No subaccount found for verseType." That's a separate backfill — for every active `verse_sub_accounts` row where `versetype='aesthetics'` and the user has no membership in verse_id=1, insert a membership row pointing back at the subaccount. Recommended as a one-time backfill SQL after the migration is applied.

---

## Recommended fix sequence

**1. Apply migration 059 to the live database (immediate).**

The migration is at `backend-logic/migrations/059_self_verse_feed_v2.sql` (mirror) and `supabase/migrations/20260425000059_self_verse_feed_v2.sql` (canonical). It's idempotent (`DROP FUNCTION IF EXISTS` then `CREATE OR REPLACE`). Apply via your normal Supabase migration tool, or paste into the SQL editor in the Supabase dashboard. After apply, re-run `node backend-logic/scripts/_diag_v2_final.mjs` — the three v2 RPC probes should all return `{ok:true, rows: <number>}`.

**2. Verify all three surfaces in the browser.**

- Aesthetic Verse main feed (top route)
- Explore overlay
- A user's subaccount post list inside the Aesthetic Verse

All three should populate immediately once the function exists.

**3. Backfill `verse_memberships` for orphan aesthetic subaccounts (one-time).**

Suggested SQL (review before running — this is a paste-into-SQL-editor recommendation, not an auto-applied migration):

```sql
INSERT INTO verse_memberships (user_id, verse_id, subaccount_id, status, role, joined_at)
SELECT vsa.user_id, 1, vsa.id, 'active', 'member', vsa.created_at
FROM verse_sub_accounts vsa
WHERE vsa.versetype = 'aesthetics'
  AND vsa.deactivated_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM verse_memberships vm
    WHERE vm.user_id = vsa.user_id
      AND vm.verse_id = 1
      AND vm.status = 'active'
  );
```

This should insert ~22 rows. Re-run the legacy/v2 probes for a couple of those users to confirm 404 turns into populated feed data.

**4. Resolve the duplicate-numbered migrations (housekeeping).**

The `058_*` and `059_*` collisions in `backend-logic/migrations/` should be renumbered or merged so a future re-apply pass doesn't skip the same file again. This isn't urgent — it's a paper-cut prevention task — but it's the underlying reason this outage happened in the first place.

---

## Tests that did not catch this

- `rora-frontend/tests/visual/channel-hub.spec.ts` mocks all API responses, so it never saw a 500.
- No backend integration test calls `all_verse_posts_with_users_and_likes_v2` against a fresh DB.
- No CI step asserts that all functions referenced by `backend-logic/**` Supabase RPC calls exist in the deployed schema.

The last bullet is the highest-leverage gap to close. A simple script that greps for `supabase.rpc("<name>"` strings and probes each name with a minimal-args call would have caught this on the same day it shipped to the branch.

---

## Files created during this investigation

- `backend-logic/scripts/_diag_aesthetic_verse.mjs` — table-level + RPC sanity probe
- `backend-logic/scripts/_diag_v2_rpc.mjs` — v2 RPC + membership state probe
- `backend-logic/scripts/_diag_v2_final.mjs` — definitive v2 vs legacy comparison

These are read-only diagnostic scripts. Safe to keep around for future debugging, or delete after the migration lands. They prefix with `_diag_` so they don't get confused with the production scripts in that directory.
